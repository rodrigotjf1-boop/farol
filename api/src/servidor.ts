// =====================================================================
// Farol · API do console — ponto de entrada
// =====================================================================
// Só sobe o servidor. Quem monta as rotas é `app.ts`, para o teste poder
// construir a aplicação sem abrir porta.
// =====================================================================

import { criarApp, VERSAO } from './app.js';
import { carregarCatalogo } from './catalogo.js';
import { pool } from './db.js';
import { conferirEsquema } from './preflight.js';
import { despacharAgentesCaidos, vigiaPodeAcusar } from './despacho.js';
import { instalarGuarda, type Subida } from './guarda.js';
import { apagarPedidosVencidos, voltaDaCozinha, type MemoriaDaCozinha } from './cozinha-guardada.js';
import { voltaDaLeitura, type MemoriaDaRotina } from './leitura.js';
import { migrarNaSubida } from './migracao.js';
import { configDoRegem } from './regem.js';
import { apagarRecortesVencidos } from './rotas/marcar.js';
import { apagarRecortesDoCaixaVencidos } from './rotas/recorte.js';
import { apagarQuadrosVencidos } from './rotas/treino.js';
import { reverOsConfirmados, tirarOsQueEsperamDemais } from './treino-automatico.js';

const PORTA = Number(process.env.PORT ?? 3000);

// O que a subida fez com as migrations. A rota de saúde lê daqui.
const subida: Subida = { migracao: null };

// Como falar com o Regem, lido do ambiente UMA vez: as rotas e a rotina de
// leitura usam o mesmo.
const regem = configDoRegem(process.env, VERSAO);

const app = criarApp(pool, { subida, regem });

async function encerrar(sinal: string) {
  app.log.info(`${sinal} recebido, encerrando`);
  // Nada aqui pode rejeitar: `void promessa` num handler de sinal vira
  // unhandled rejection e o contêiner morre sujo em vez de sair limpo.
  await app.close().catch((e) => app.log.error(e, 'falha ao fechar o servidor'));
  await pool.end().catch((e) => app.log.error(e, 'falha ao fechar o pool'));
  process.exit(0);
}

for (const sinal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sinal, () => void encerrar(sinal));
}

// ─────────────── o catálogo de equipamentos ───────────────
// A fonte é `catalogo/`, que veio na imagem; o banco guarda a cópia. Copia
// a cada subida, e de novo quando a guarda de esquema se cura — é assim que
// um modelo novo chega ao banco sem ninguém rodar nada.
//
// Nunca rejeita e nunca segura a subida: catálogo desatualizado é orçamento
// desatualizado; API fora do ar é loja sem auditoria.
function copiarCatalogo(): void {
  void carregarCatalogo(pool)
    .then((r) => {
      if (r.ok) {
        app.log.info(
          { equipamentos: r.equipamentos, usos: r.usos, foraDoCatalogo: r.foraDoCatalogo },
          'catálogo de equipamentos copiado para o banco',
        );
      } else {
        app.log.warn({ motivo: r.motivo }, 'catálogo de equipamentos NÃO foi copiado para o banco');
      }
    })
    .catch((e) => app.log.error(e, 'a carga do catálogo falhou'));
}

// ─────────────── o treino automático com a regra de agora (ERR-185) ───────────────
// A regra que confirma sozinha ficou mais exigente: o que a anterior confirmou passa pela de agora, e o que não passa
// volta para a pessoa e deixa de ensinar. Na subida (a regra nova chega com ela) e de hora em hora, para o que não deu
// para ver na subida. Sem nada confirmado pela anterior, é uma consulta que não acha nada. Nunca rejeita.
function reverAsConfirmacoes(): void {
  void reverOsConfirmados(pool, { aoFalhar: (e, lanche) => app.log.error({ err: e, lanche }, 'a revisão de um lanche confirmado sozinho falhou') })
    .then((r) => {
      if (r.vistos > 0) app.log.info(r, 'lanches confirmados sozinhos pela regra anterior REVISTOS pela de agora');
    })
    .catch((e) => app.log.error(e, 'a revisão dos lanches confirmados sozinhos falhou'));
}

// Antes de abrir a porta: pôr o banco em dia. A guarda aplica as
// migrations pendentes e confere; se o banco ainda ficar atrás do código,
// recusa os pedidos com 503 dizendo o que falta (ver guarda.ts).
//
// `MIGRAR_NA_SUBIDA=nao` volta ao jeito antigo: o serviço só confere, e
// quem aplica é o `npm run migrar` no console.
const MIGRAR_NA_SUBIDA = process.env.MIGRAR_NA_SUBIDA !== 'nao';

// O que o vigia precisa saber sobre a porta: se ela está recusando pedidos
// (e portanto o sinal de vida dos agentes), e desde quando está aceitando.
const { porta } = await instalarGuarda(app, {
  conferir: () => conferirEsquema(pool),
  migrar: MIGRAR_NA_SUBIDA ? () => migrarNaSubida(process.env.DATABASE_URL, app.log) : null,
  subida,
  aoFicarEmDia: () => {
    copiarCatalogo();
    reverAsConfirmacoes();
  },
});

// ─────────────── o vigia do vigia ───────────────
// Agente sem bater não é só uma máquina parada: é uma loja que PAROU DE
// SER AUDITADA enquanto o console segue mostrando a última tela verde.
// Um produto de auditoria que fica cego sem avisar é pior que não ter
// produto, porque alguém confiou.
//
// Roda em TODA réplica da API sem medo de duplicar: `envio.chave` é única
// e o insert é `on conflict do nothing`. Coordenar réplicas por lock
// custaria mais do que a idempotência que já existe por outro motivo.
const INTERVALO_VIGIA_MS = 60_000;

// Enquanto a migration do alerta não rodou, as tabelas do vigia não
// existem. Dizer isso UMA vez e calar é obrigatório: um erro por minuto
// até alguém abrir o console é a mesma enxurrada que afogou o log do
// agente em 06/10 (ERR-014), e ela esconde a falha de verdade.
let avisouTabelaFaltando = false;

const vigia = setInterval(() => {
  // O vigia não acusa o agente de um silêncio que a própria API impôs:
  // com a guarda de esquema recusando tudo, o sinal de vida também é
  // recusado. Sem isto, demorar mais de cinco minutos entre o deploy e o
  // `npm run migrar` mandaria um falso "o agente caiu" a quem cuida da loja.
  if (!vigiaPodeAcusar(porta, Date.now())) return;

  // `void` com a promessa tratada DENTRO: uma rejeição aqui seria
  // unhandled e derrubaria o processo — e derrubar a API porque o aviso
  // falhou seria trocar um problema pequeno por um grande.
  void despacharAgentesCaidos(pool)
    .then((r) => {
      avisouTabelaFaltando = false;
      if (r.criados > 0) {
        app.log.warn(
          { agentes: r.agentes, avisos: r.criados },
          'agente(s) sem bater: loja não está sendo auditada',
        );
      }
    })
    .catch((e) => {
      // 42P01 = undefined_table. Pelo CÓDIGO, nunca pela mensagem: o
      // Postgres traduz o texto conforme o locale do servidor (ERR-017).
      if ((e as { code?: string }).code === '42P01') {
        if (!avisouTabelaFaltando) {
          avisouTabelaFaltando = true;
          app.log.warn(
            'o vigia de agentes caídos está parado: falta rodar `npm run migrar`. ' +
            'Enquanto isso, a queda de um agente NÃO é avisada.',
          );
        }
        return;
      }
      app.log.error(e, 'o vigia de agentes caídos falhou');
    });
}, INTERVALO_VIGIA_MS);
// Sem isto o contêiner não sai no SIGTERM e o orquestrador o mata à força.
vigia.unref();

// ─────────────── a leitura das fichas ───────────────
// As fichas de cada loja ligada ao Regem são lidas ao ligar, uma vez por dia
// (de madrugada, no relógio da loja) e a pedido. Este relógio só olha, a
// cada minuto, se chegou a hora de alguma — a consulta usa um índice e, na
// imensa maioria das voltas, não acha nada.
//
// É um relógio À PARTE do vigia, de propósito: cada um guarda o seu passo, e
// mexer num não muda o ritmo do outro.
//
// Em toda réplica, sem coordenar: cada leitura pega a vez da loja numa
// instrução só, e de duas réplicas uma leva.
const INTERVALO_DA_LEITURA_MS = 60_000;
const memoriaDaLeitura: MemoriaDaRotina = { avisouQueFaltaMigrar: false };

const leitura = setInterval(() => {
  // `voltaDaLeitura` nunca rejeita: trata por dentro o que der errado.
  void voltaDaLeitura(pool, regem, app.log, () => !porta.recusando, memoriaDaLeitura);
}, INTERVALO_DA_LEITURA_MS);
leitura.unref();

// ─────────────── a fila da cozinha guardada (BA-8) ───────────────
// A nuvem guarda a fila do KDS de cada loja ligada (migration 065): de 30 em
// 30 segundos com a cozinha em movimento, de 5 em 5 minutos parada. Este
// relógio só olha, a cada 10 segundos, quais lojas chegaram na hora — cada
// loja guarda a própria hora em `cozinha_leitura.proxima_em`, e a vez é pega
// numa instrução só (`for update skip locked`), em qualquer réplica.
const INTERVALO_DA_COZINHA_MS = 10_000;
const memoriaDaCozinha: MemoriaDaCozinha = { avisouQueFaltaMigrar: false };
const cozinha = setInterval(() => {
  // `voltaDaCozinha` nunca rejeita: trata por dentro o que der errado.
  void voltaDaCozinha(pool, regem, app.log, () => !porta.recusando, memoriaDaCozinha);
}, INTERVALO_DA_COZINHA_MS);
cozinha.unref();

// ─────────────── os quadros do treinamento ───────────────
// Decisão do dono (15/10/2026): o quadro de cada etapa sobe para conferir e
// sai 30 dias depois da conferência. Uma vez por hora basta — a conta é por
// dia —, e o `delete` é uma instrução só, idempotente em toda réplica.
// Enquanto a migration 049 não rodou, a tabela não existe: dizer UMA vez.
const INTERVALO_DOS_QUADROS_MS = 3600_000;
let avisouQuadrosSemTabela = false;
let avisouRecortesSemTabela = false;
let avisouPedidosSemTabela = false;
let avisouCaixaSemTabela = false;
let avisouTreinoSemColuna = false;
const quadros = setInterval(() => {
  if (porta.recusando) return;
  void apagarQuadrosVencidos(pool)
    .then((n) => {
      avisouQuadrosSemTabela = false;
      if (n > 0) app.log.info({ quadros: n }, 'quadros do treinamento vencidos APAGADOS (30 dias depois da conferência)');
    })
    .catch((e) => {
      if ((e as { code?: string }).code === '42P01') {
        if (!avisouQuadrosSemTabela) {
          avisouQuadrosSemTabela = true;
          app.log.warn('a limpeza dos quadros do treinamento está parada: falta a migration 049');
        }
        return;
      }
      app.log.error(e, 'a limpeza dos quadros do treinamento falhou');
    });
  // os recortes para marcar (migration 055): a imagem do marcado sai em 30 dias; o que ninguém marcou sai inteiro
  void apagarRecortesVencidos(pool)
    .then((n) => {
      avisouRecortesSemTabela = false;
      if (n.imagens > 0 || n.recortes > 0) app.log.info(n, 'recortes para marcar vencidos APAGADOS (30 dias)');
    })
    .catch((e) => {
      if ((e as { code?: string }).code === '42P01') {
        if (!avisouRecortesSemTabela) {
          avisouRecortesSemTabela = true;
          app.log.warn('a limpeza dos recortes para marcar está parada: falta a migration 055');
        }
        return;
      }
      app.log.error(e, 'a limpeza dos recortes para marcar falhou');
    });
  // o recorte do caixa (migration 070): a imagem que o Regem não mandou apagar sai em 24 horas; a linha, em 7 dias
  void apagarRecortesDoCaixaVencidos(pool)
    .then((n) => {
      avisouCaixaSemTabela = false;
      if (n.imagens > 0) app.log.info(n, 'recortes do caixa vencidos APAGADOS (24 horas)');
    })
    .catch((e) => {
      if ((e as { code?: string }).code === '42P01') {
        if (!avisouCaixaSemTabela) {
          avisouCaixaSemTabela = true;
          app.log.warn('a limpeza dos recortes do caixa está parada: falta a migration 070');
        }
        return;
      }
      app.log.error(e, 'a limpeza dos recortes do caixa falhou');
    });
  // a fila da cozinha guardada (migration 065): o pedido sai 30 dias depois de entrar (BA-8)
  void apagarPedidosVencidos(pool)
    .then((n) => {
      avisouPedidosSemTabela = false;
      if (n > 0) app.log.info({ pedidos: n }, 'pedidos da fila da cozinha vencidos APAGADOS (30 dias depois da entrada)');
    })
    .catch((e) => {
      if ((e as { code?: string }).code === '42P01') {
        if (!avisouPedidosSemTabela) {
          avisouPedidosSemTabela = true;
          app.log.warn('a limpeza da fila da cozinha guardada está parada: falta a migration 065');
        }
        return;
      }
      app.log.error(e, 'a limpeza da fila da cozinha guardada falhou');
    });
  reverAsConfirmacoes();
  // B3-8 (migration 067): o que espera a pessoa há mais de 7 dias, com o treino automático, sai (pulado, sem as fotos)
  void tirarOsQueEsperamDemais(pool)
    .then((n) => {
      avisouTreinoSemColuna = false;
      if (n > 0) app.log.info({ lanches: n }, 'lanches do treino automático que esperavam demais TIRADOS (7 dias, sem as fotos)');
    })
    .catch((e) => {
      const codigo = (e as { code?: string }).code;
      if (codigo === '42P01' || codigo === '42703') {
        if (!avisouTreinoSemColuna) {
          avisouTreinoSemColuna = true;
          app.log.warn('a saída dos lanches que esperam demais está parada: falta a migration 067');
        }
        return;
      }
      app.log.error(e, 'a saída dos lanches que esperam demais falhou');
    });
}, INTERVALO_DOS_QUADROS_MS);
quadros.unref();

try {
  // 0.0.0.0 é obrigatório no contêiner: ouvindo só em localhost, o
  // serviço sobe e o EasyPanel nunca consegue falar com ele.
  await app.listen({ port: PORTA, host: '0.0.0.0' });
} catch (erro) {
  app.log.error(erro, 'não consegui subir');
  process.exit(1);
}
