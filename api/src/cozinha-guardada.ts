// =====================================================================
// A fila da cozinha guardada (BA-8)
// =====================================================================
// B1 da bancada pintada (protótipo aprovado pelo dono em 17/12/2026). A
// nuvem lê a fila da cozinha do Regem (`GET /integracao/producao`, a mesma
// leitura da rota do agente — `rotas/fila-da-cozinha.ts`) e GUARDA cada
// pedido, com os itens e a hora em que entrou e saiu, por 30 dias. É o que
// deixa a gaveta do lanche mostrar "Pedidos abertos no KDS às HH:MM" sem
// pacote novo na loja (migration 065).
//
// QUANDO. De 30 em 30 segundos enquanto a cozinha tem movimento (pedido em
// produção que entrou há menos de 60 minutos, ou a fila mudou nos últimos
// 30 minutos); de 5 em 5 minutos com a cozinha parada. Não se perde nada
// no ritmo lento: o Regem devolve os concluídos e cancelados das últimas 2
// horas, com a hora de cada um, e a hora de entrada é a do Regem, não a da
// leitura. O Regem aceita 60 chamadas por minuto por acesso; aqui são 2.
//
// UMA LEITURA POR LOJA DE CADA VEZ, entre réplicas: a rotina pega a vez da
// loja numa instrução só (`for update skip locked`) e só quem tem a vez
// grava o estado — a vez é conferida pelo instante exato em que foi pega,
// em texto, com o microssegundo do banco (o `Date` do JavaScript corta no
// milissegundo e nunca bateria). Leitura presa há mais de 2 minutos pode
// ser pega de novo.
//
// O QUE ACONTECE em cada desfecho:
//   lida         a fila mudou: os pedidos foram gravados (um por id; ler de
//                novo atualiza a mesma linha) e a versão andou;
//   nada_mudou   o Regem disse que nada mudou: só a hora da leitura anda;
//   sem_regem    a loja não está mais ligada, ou o Regem tirou o acesso (a
//                regra do acesso tirado é a da leitura das fichas, chamada
//                aqui); volta a olhar em 1 hora;
//   sem_escopo   a autorização não tem a fila (`producao.ler`): 1 hora;
//   falhou       sem resposta, recusa ou resposta fora do contrato: tenta
//                de novo em 2 minutos. Os pedidos guardados continuam.
//
// Junto do pedido vai o CAMINHO dele nos KDS (migration 068): por quais já
// passou, a hora do "Pronto" de cada um e o lado da tela dividida. O pedido
// que veio sem isso (o Regem numa versão anterior) não apaga o que já se
// sabia dele.
//
// Sem dado de cliente: o Regem nem manda (`fila-da-cozinha.ts`).
// =====================================================================

import type pg from 'pg';

import { decifrar } from './cifra.js';
import {
  caminhosDaFila,
  filaParaOAgente,
  type CaminhoDoPedido,
  type FilaDaCozinha,
  type ItemDaFila,
  type KdsDaCozinha,
  type PassagemNoKds,
  type PedidoDaFila,
} from './fila-da-cozinha.js';
import { lerEmSegundoPlano } from './leitura.js';
import type { PedidoNosKds } from './pedidos-da-bancada.js';
import { contextoDoAcesso, ErroDoRegem, lerRetrato, type ConfigDoRegem } from './regem.js';

/** Os tempos da fila guardada. Mutável só para os testes. */
export const COZINHA = {
  /** Com movimento na cozinha: ler de novo em 30 s. */
  comMovimentoMs: 30_000,
  /** Com a cozinha parada: ler de novo em 5 min. */
  paradaMs: 5 * 60_000,
  /** Depois da última mudança da fila, segue no ritmo de movimento por este tempo. */
  movimentoMin: 30,
  /** Depois de uma falha, tentar de novo em 2 min. */
  depoisDaFalhaMs: 2 * 60_000,
  /** Sem a ligação ou sem o escopo da fila: olhar de novo em 1 hora. */
  semAcessoMs: 60 * 60_000,
  /** Leitura presa há mais que isto pode ser pega por outra volta. */
  leituraMortaMin: 2,
  /** Quantas lojas uma volta da rotina lê. */
  lojasPorVolta: 20,
  /** Quanto tempo o pedido fica guardado, contado da entrada. */
  guardaDias: 30,
  /** BA-5: o pedido que nunca saiu do KDS deixa de contar como aberto 60 min depois de entrar. */
  semSaidaMin: 60,
};

export type DesfechoDaCozinha = 'lida' | 'nada_mudou' | 'sem_regem' | 'sem_escopo' | 'falhou' | 'ocupada';
export const DESFECHOS_GRAVADOS = ['lida', 'nada_mudou', 'sem_regem', 'sem_escopo', 'falhou'] as const;

type Registro = { warn: (o: object, m: string) => void; info: (o: object, m: string) => void; error: (o: object, m: string) => void };

/** As etapas em que o pedido ainda está sendo feito. */
const EM_PRODUCAO = new Set<PedidoDaFila['etapa']>(['recebido', 'preparo']);

/**
 * O instante em UTC, só quando vem com o fuso escrito (Z ou ±hh:mm). Sem fuso, nulo: supor UTC é gravar errado
 * em silêncio (V29).
 */
export function instante(v: string | null | undefined): string | null {
  if (typeof v !== 'string' || !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(v.trim())) return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

/** Um pedido como a tabela guarda. */
export type PedidoGuardado = {
  id: string;
  numero: number | null;
  origem: string | null;
  canal: string | null;
  consumo: string | null;
  etapa: PedidoDaFila['etapa'];
  alterado: boolean;
  entrou_em: string;
  iniciado_em: string | null;
  pronto_em: string | null;
  saiu_em: string | null;
  cancelado_em: string | null;
  itens: ItemDaFila[];
  /** O KDS em que ele está, ou terminou. Só vale com `passagens` não nulo. */
  kds_id: string | null;
  /** Os KDS que ficaram para trás. Nulo = o Regem não disse: o que já estava guardado fica. */
  passagens: PassagemNoKds[] | null;
};

/**
 * Os pedidos da fila como a tabela guarda: um por id (se o Regem mandar o mesmo duas vezes, vale o último — o
 * `on conflict` de uma instrução não aceita a mesma chave duas vezes), com os instantes em UTC. O pedido sem a hora
 * de entrada com fuso fica de fora e é contado; a passagem num KDS sem a hora com fuso também fica de fora.
 */
export function pedidosParaGuardar(
  fila: Pick<FilaDaCozinha, 'pedidos'>,
  caminhos: Map<string, CaminhoDoPedido> = new Map(),
): { pedidos: PedidoGuardado[]; semHora: number } {
  const porId = new Map<string, PedidoGuardado>();
  let semHora = 0;
  for (const p of fila.pedidos) {
    const entrou = instante(p.criadoEm);
    if (!entrou) {
      semHora += 1;
      continue;
    }
    const caminho = caminhos.get(p.id);
    porId.delete(p.id);
    porId.set(p.id, {
      id: p.id,
      numero: p.numero,
      origem: p.origem,
      canal: p.canal,
      consumo: p.consumo,
      etapa: p.etapa,
      alterado: p.alterado,
      entrou_em: entrou,
      iniciado_em: instante(p.iniciadoEm),
      pronto_em: instante(p.prontoEm),
      saiu_em: instante(p.entregueEm),
      cancelado_em: instante(p.canceladoEm),
      itens: p.itens,
      kds_id: caminho?.kdsId ?? null,
      passagens: caminho
        ? caminho.passagens.flatMap((x) => {
            const prontoEm = instante(x.prontoEm);
            return prontoEm ? [{ ...x, prontoEm }] : [];
          })
        : null,
    });
  }
  return { pedidos: [...porId.values()], semHora };
}

/** Quanto esperar até a próxima leitura de uma loja que respondeu. */
export function proximaEspera(movimento: { emProducao: number; mudouHaPouco: boolean }): number {
  return movimento.emProducao > 0 || movimento.mudouHaPouco ? COZINHA.comMovimentoMs : COZINHA.paradaMs;
}

/**
 * O movimento da cozinha pelo que está guardado, no relógio do banco (V144): quantos pedidos estão sendo feitos
 * (em produção e com menos de 60 min de entrada — o esquecido não conta, BA-5) e se a fila mudou há menos de 30 min.
 */
async function movimentoGuardado(
  cliente: pg.Pool | pg.PoolClient,
  lojaId: string,
): Promise<{ emProducao: number; mudouHaPouco: boolean }> {
  const r = await cliente.query<{ em_producao: number; mudou_ha_pouco: boolean }>(
    `select (select count(*)::int from pedido_da_cozinha p
              where p.loja_id = $1 and p.etapa = any($2::text[])
                and p.entrou_em > now() - make_interval(mins => $3)) as em_producao,
            coalesce((select c.mudou_em > now() - make_interval(mins => $4)
                        from cozinha_leitura c where c.loja_id = $1), false) as mudou_ha_pouco`,
    [lojaId, [...EM_PRODUCAO], COZINHA.semSaidaMin, COZINHA.movimentoMin],
  );
  const l = r.rows[0];
  return { emProducao: l?.em_producao ?? 0, mudouHaPouco: l?.mudou_ha_pouco === true };
}

/** A loja que esta volta pegou: a vez (o instante exato, em texto) e o que a leitura de antes deixou. */
type DaVez = {
  loja_id: string;
  vez: string;
  conexao: string | null;
  versao_do_regem: string | null;
};

/**
 * Fecha a leitura de uma loja: grava o estado só se a vez ainda é desta volta. Devolve se gravou.
 * `cliente` pode ser o da transação dos pedidos: aí, sem a vez, quem chama desfaz tudo.
 */
async function fechar(
  cliente: pg.Pool | pg.PoolClient,
  l: DaVez,
  desfecho: Exclude<DesfechoDaCozinha, 'ocupada'>,
  esperaMs: number,
  mudou?: { conexao: string; versao: string; emProducao: number; guardou: boolean; kds?: KdsDaCozinha[] | null },
): Promise<boolean> {
  const r = await cliente.query(
    `update cozinha_leitura
        set lendo_desde = null,
            proxima_em = now() + make_interval(secs => $3::double precision / 1000),
            desfecho = $4::text, desfecho_em = now(),
            lida_em = case when $4::text in ('lida', 'nada_mudou') then now() else lida_em end,
            conexao = coalesce($5::text, conexao),
            versao_do_regem = coalesce($6::text, versao_do_regem),
            em_producao = coalesce($7::int, em_producao),
            mudou_em = case when $4::text = 'lida' then now() else mudou_em end,
            guardando_desde = case when $8::boolean then coalesce(guardando_desde, now()) else guardando_desde end,
            kds = coalesce($9::jsonb, kds)
      where loja_id = $1 and lendo_desde = $2::timestamptz`,
    [
      l.loja_id,
      l.vez,
      esperaMs,
      desfecho,
      mudou?.conexao ?? null,
      mudou?.versao ?? null,
      mudou?.emProducao ?? null,
      mudou?.guardou ?? false,
      mudou?.kds ? JSON.stringify(mudou.kds) : null,
    ],
  );
  return (r.rowCount ?? 0) > 0;
}

/** Grava os pedidos de uma leitura (uma instrução, todos de uma vez). */
async function gravarPedidos(cliente: pg.PoolClient, lojaId: string, pedidos: PedidoGuardado[]): Promise<void> {
  if (pedidos.length === 0) return;
  await cliente.query(
    `insert into pedido_da_cozinha as p
            (loja_id, regem_pedido_id, numero, origem, canal, consumo, etapa, alterado,
             entrou_em, iniciado_em, pronto_em, saiu_em, cancelado_em, itens, kds_id, passagens)
     select $1, x.id, x.numero, x.origem, x.canal, x.consumo, x.etapa, coalesce(x.alterado, false),
            x.entrou_em, x.iniciado_em, x.pronto_em, x.saiu_em, x.cancelado_em, coalesce(x.itens, '[]'::jsonb),
            x.kds_id, x.passagens
       from jsonb_to_recordset($2::jsonb) as x(
              id text, numero integer, origem text, canal text, consumo text, etapa text, alterado boolean,
              entrou_em timestamptz, iniciado_em timestamptz, pronto_em timestamptz, saiu_em timestamptz,
              cancelado_em timestamptz, itens jsonb, kds_id text, passagens jsonb)
     on conflict (loja_id, regem_pedido_id) do update
        set numero = excluded.numero, origem = excluded.origem, canal = excluded.canal, consumo = excluded.consumo,
            etapa = excluded.etapa, alterado = excluded.alterado, entrou_em = excluded.entrou_em,
            iniciado_em = excluded.iniciado_em, pronto_em = excluded.pronto_em, saiu_em = excluded.saiu_em,
            cancelado_em = excluded.cancelado_em, itens = excluded.itens, visto_por_ultimo_em = now(),
            -- o Regem não disse o caminho (versão anterior): fica o que já se sabia
            kds_id = case when excluded.passagens is null then p.kds_id else excluded.kds_id end,
            passagens = coalesce(excluded.passagens, p.passagens)`,
    [lojaId, JSON.stringify(pedidos)],
  );
}

/** Lê a fila de UMA loja que esta volta pegou, guarda o que mudou e fecha a vez. */
export async function lerFilaDaLoja(pool: pg.Pool, cfg: ConfigDoRegem, l: DaVez, log: Registro): Promise<DesfechoDaCozinha> {
  if (cfg.chave === null) {
    await fechar(pool, l, 'falhou', COZINHA.semAcessoMs);
    return 'falhou';
  }
  const { rows } = await pool.query<{ id: string; tenant_id: string; regem_loja_id: string; acesso_cifrado: string }>(
    'select id, tenant_id, regem_loja_id, acesso_cifrado from regem_loja where loja_id = $1 and acesso_tirado_em is null',
    [l.loja_id],
  );
  const linha = rows[0];
  if (!linha) {
    return (await fechar(pool, l, 'sem_regem', COZINHA.semAcessoMs)) ? 'sem_regem' : 'ocupada';
  }
  const conexao = `${linha.id}:${linha.regem_loja_id}`;
  const acesso = decifrar(linha.acesso_cifrado, cfg.chave, contextoDoAcesso(linha.tenant_id, linha.regem_loja_id));
  if (!acesso) {
    log.error({ regemLoja: linha.id }, 'fila guardada: o acesso guardado não abre com a chave desta instalação');
    return (await fechar(pool, l, 'falhou', COZINHA.semAcessoMs)) ? 'falhou' : 'ocupada';
  }
  // A versão do Regem só vale para a mesma conexão: ligada de novo (ou a outra loja de lá), lê inteira.
  const versaoQueTenho = l.conexao === conexao ? l.versao_do_regem : null;
  try {
    const r = await lerRetrato(cfg, acesso, 'producao', versaoQueTenho);
    if (!r.mudou) {
      const movimento = await movimentoGuardado(pool, l.loja_id);
      return (await fechar(pool, l, 'nada_mudou', proximaEspera(movimento), {
        conexao,
        versao: r.versao,
        emProducao: movimento.emProducao,
        guardou: false,
      }))
        ? 'nada_mudou'
        : 'ocupada';
    }
    const fila = filaParaOAgente(r.corpo);
    if (!fila) {
      log.warn({ regemLoja: linha.id }, 'fila guardada: o Regem respondeu fora do contrato');
      return (await fechar(pool, l, 'falhou', COZINHA.depoisDaFalhaMs)) ? 'falhou' : 'ocupada';
    }
    const { kds, porPedido } = caminhosDaFila(r.corpo);
    const { pedidos, semHora } = pedidosParaGuardar(fila, porPedido);
    if (fila.foraDoFormato > 0 || semHora > 0) {
      log.warn({ regemLoja: linha.id, foraDoFormato: fila.foraDoFormato, semHora }, 'fila guardada: pedidos ou itens fora do contrato ficaram de fora');
    }
    const cliente = await pool.connect();
    try {
      await cliente.query('begin');
      await gravarPedidos(cliente, l.loja_id, pedidos);
      const { emProducao } = await movimentoGuardado(cliente, l.loja_id);
      // Mudou agora: o ritmo de movimento vale pelos próximos 30 min.
      const gravou = await fechar(cliente, l, 'lida', proximaEspera({ emProducao, mudouHaPouco: true }), {
        conexao,
        versao: r.versao,
        emProducao,
        guardou: true,
        kds,
      });
      if (!gravou) {
        // Outra volta pegou a loja (esta ficou presa mais de 2 min): ela grava a leitura dela.
        await cliente.query('rollback');
        return 'ocupada';
      }
      await cliente.query('commit');
      return 'lida';
    } catch (e) {
      await cliente.query('rollback').catch(() => {});
      throw e;
    } finally {
      cliente.release();
    }
  } catch (e) {
    if (!(e instanceof ErroDoRegem)) {
      // Erro do banco ou do programa: não segura a loja para sempre; quem chama registra.
      await fechar(pool, l, 'falhou', COZINHA.depoisDaFalhaMs).catch(() => {});
      throw e;
    }
    if (e.motivo === 'acesso_tirado') {
      // A regra do acesso tirado (a base sai na hora) é a da leitura das fichas: ela confirma e aplica.
      log.warn({ regemLoja: linha.id }, 'fila guardada: o Regem disse que o acesso da loja não vale mais');
      lerEmSegundoPlano(pool, cfg, [linha.id], log);
      return (await fechar(pool, l, 'sem_regem', COZINHA.semAcessoMs)) ? 'sem_regem' : 'ocupada';
    }
    if (e.motivo === 'recusado' && e.status === 403) {
      log.warn({ regemLoja: linha.id }, 'fila guardada: a autorização da loja não tem o escopo da fila (producao.ler)');
      return (await fechar(pool, l, 'sem_escopo', COZINHA.semAcessoMs)) ? 'sem_escopo' : 'ocupada';
    }
    log.warn({ regemLoja: linha.id, motivo: e.motivo, status: e.status }, 'fila guardada: a leitura no Regem falhou');
    return (await fechar(pool, l, 'falhou', COZINHA.depoisDaFalhaMs)) ? 'falhou' : 'ocupada';
  }
}

/**
 * Uma volta: dá estado às lojas ligadas que ainda não têm, pega as da vez e lê cada uma. Uma loja com defeito não
 * segura as outras.
 */
export async function lerAsCozinhasDaVez(
  pool: pg.Pool,
  cfg: ConfigDoRegem,
  log: Registro,
  /** `contas`: só as lojas destas contas. Ausente = todas — é assim que o servidor chama. */
  opcoes: { limite?: number; contas?: string[] } = {},
): Promise<{ lidas: number; desfechos: Partial<Record<DesfechoDaCozinha, number>> }> {
  const contas = opcoes.contas ?? null;
  await pool.query(
    `insert into cozinha_leitura (loja_id)
     select r.loja_id from regem_loja r
      where r.loja_id is not null and r.acesso_tirado_em is null
        and ($1::uuid[] is null or r.tenant_id = any($1::uuid[]))
     on conflict (loja_id) do nothing`,
    [contas],
  );
  const { rows } = await pool.query<DaVez>(
    `with da_vez as (
       select c.loja_id
         from cozinha_leitura c
         join regem_loja r on r.loja_id = c.loja_id and r.acesso_tirado_em is null
        where c.proxima_em <= now()
          and (c.lendo_desde is null or c.lendo_desde < now() - make_interval(mins => $2))
          and ($3::uuid[] is null or r.tenant_id = any($3::uuid[]))
        order by c.proxima_em, c.loja_id
        limit $1
        for update of c skip locked)
     update cozinha_leitura c
        set lendo_desde = clock_timestamp()
       from da_vez
      where c.loja_id = da_vez.loja_id
     returning c.loja_id, c.lendo_desde::text as vez, c.conexao, c.versao_do_regem`,
    [opcoes.limite ?? COZINHA.lojasPorVolta, COZINHA.leituraMortaMin, contas],
  );
  const desfechos: Partial<Record<DesfechoDaCozinha, number>> = {};
  for (const l of rows) {
    let d: DesfechoDaCozinha;
    try {
      d = await lerFilaDaLoja(pool, cfg, l, log);
    } catch (e) {
      log.error({ err: e, loja: l.loja_id }, 'fila guardada: a leitura da loja quebrou');
      d = 'falhou';
    }
    desfechos[d] = (desfechos[d] ?? 0) + 1;
  }
  return { lidas: rows.length, desfechos };
}

/** O que a rotina lembra de uma volta para a outra. */
export type MemoriaDaCozinha = { avisouQueFaltaMigrar: boolean };

/**
 * O que o relógio do servidor chama a cada 10 segundos. Nunca rejeita.
 *
 * Fica quieta quando a porta do serviço está recusando (o banco atrás do código), quando a instalação não tem a
 * chave dos acessos e quando as tabelas ainda não existem — isso dito UMA vez (ERR-014).
 */
export async function voltaDaCozinha(
  pool: pg.Pool,
  cfg: ConfigDoRegem,
  log: Registro,
  podeRodar: () => boolean,
  memoria: MemoriaDaCozinha,
): Promise<void> {
  if (!podeRodar() || cfg.chave === null) return;
  try {
    const r = await lerAsCozinhasDaVez(pool, cfg, log);
    memoria.avisouQueFaltaMigrar = false;
    const { lida, falhou, sem_escopo, sem_regem } = r.desfechos;
    if (lida || falhou || sem_escopo || sem_regem) log.info({ lojas: r.lidas, ...r.desfechos }, 'fila guardada: leitura das cozinhas da vez');
  } catch (e) {
    // 42P01 = a tabela não existe; 42703 = a coluna não existe. Pelo CÓDIGO, nunca pela mensagem (ERR-017).
    const codigo = (e as { code?: string }).code;
    if (codigo === '42P01' || codigo === '42703') {
      if (!memoria.avisouQueFaltaMigrar) {
        memoria.avisouQueFaltaMigrar = true;
        log.warn({}, 'a fila da cozinha guardada está parada: falta a migration 065 ou a 068. Enquanto isso, nenhuma fila é guardada');
      }
      return;
    }
    log.error({ err: e }, 'fila guardada: a rotina falhou');
  }
}

/** Apaga os pedidos que entraram há mais de 30 dias. Devolve quantos saíram. */
export async function apagarPedidosVencidos(pool: pg.Pool, agora: Date = new Date()): Promise<number> {
  const r = await pool.query(
    'delete from pedido_da_cozinha where entrou_em < $1::timestamptz - make_interval(days => $2)',
    [agora.toISOString(), COZINHA.guardaDias],
  );
  return r.rowCount ?? 0;
}

/** Um item como a gaveta do lanche mostra. */
export type ItemAberto = {
  id: string | null;
  produtoId: string | null;
  fichaId: string | null;
  descricao: string;
  quantidade: number;
  variacao: string | null;
  escolhas: Array<{ tipo: 'adicionar' | 'remover'; nome: string; vezes: number }>;
  escolhasEmTexto: string | null;
  observacao: string | null;
  removido: boolean;
};

/** Um pedido aberto no KDS num instante. */
export type PedidoAberto = {
  id: string;
  numero: number | null;
  origem: string | null;
  canal: string | null;
  consumo: string | null;
  etapa: PedidoDaFila['etapa'];
  alterado: boolean;
  entrouEm: string;
  saiuEm: string | null;
  canceladoEm: string | null;
  itens: ItemAberto[];
};

/** A leitura da fila de uma loja, como a tela diz ("guardando desde", "última leitura", o desfecho). */
export type LeituraDaCozinha = {
  ligada: boolean;
  guardandoDesde: string | null;
  lidaEm: string | null;
  desfecho: (typeof DESFECHOS_GRAVADOS)[number] | null;
};

function itemAberto(bruto: unknown): ItemAberto | null {
  if (typeof bruto !== 'object' || bruto === null) return null;
  const i = bruto as Partial<ItemDaFila>;
  if (typeof i.descricao !== 'string') return null;
  return {
    id: i.id ?? null,
    produtoId: i.produtoId ?? null,
    fichaId: i.fichaId ?? null,
    descricao: i.descricao,
    quantidade: typeof i.quantidade === 'number' ? i.quantidade : 1,
    variacao: i.variacao?.nome ?? null,
    escolhas: (i.escolhas ?? []).map((e) => ({ tipo: e.tipo, nome: e.nome, vezes: e.vezes })),
    escolhasEmTexto: i.escolhasEmTexto ?? null,
    observacao: i.observacao ?? null,
    removido: i.removido === true,
  };
}

/** Um pedido com o caminho dele nos KDS. `caminho` nulo = o Regem não disse (a versão de lá é anterior). */
export type PedidoComOCaminho = { pedido: PedidoAberto; caminho: PedidoNosKds | null };

/** Um pedido guardado como a consulta o traz. */
type LinhaDoPedido = {
  id: string;
  numero: number | null;
  origem: string | null;
  canal: string | null;
  consumo: string | null;
  etapa: PedidoDaFila['etapa'];
  alterado: boolean;
  entrou_em: Date;
  saiu_em: Date | null;
  cancelado_em: Date | null;
  itens: unknown[];
};
const COLUNAS_DO_PEDIDO = 'regem_pedido_id as id, numero, origem, canal, consumo, etapa, alterado, entrou_em, saiu_em, cancelado_em, itens';

const pedidoAberto = (p: LinhaDoPedido): PedidoAberto => ({
  id: p.id,
  numero: p.numero,
  origem: p.origem,
  canal: p.canal,
  consumo: p.consumo,
  etapa: p.etapa,
  alterado: p.alterado,
  entrouEm: p.entrou_em.toISOString(),
  saiuEm: p.saiu_em ? p.saiu_em.toISOString() : null,
  canceladoEm: p.cancelado_em ? p.cancelado_em.toISOString() : null,
  itens: (Array.isArray(p.itens) ? p.itens : []).map(itemAberto).filter((x): x is ItemAberto => x !== null),
});

/** A leitura da fila de uma loja: ligada ou não, desde quando a nuvem guarda, a última vez que leu e o desfecho. */
export async function leituraDaFila(pool: pg.Pool, lojaId: string): Promise<LeituraDaCozinha> {
  const r = await pool.query<{ ligada: boolean; guardando_desde: Date | null; lida_em: Date | null; desfecho: LeituraDaCozinha['desfecho'] }>(
    `select exists (select 1 from regem_loja r where r.loja_id = $1 and r.acesso_tirado_em is null) as ligada,
            c.guardando_desde, c.lida_em, c.desfecho
       from (select 1) um
       left join cozinha_leitura c on c.loja_id = $1`,
    [lojaId],
  );
  const l = r.rows[0]!;
  return {
    ligada: l.ligada,
    guardandoDesde: l.guardando_desde ? l.guardando_desde.toISOString() : null,
    lidaEm: l.lida_em ? l.lida_em.toISOString() : null,
    desfecho: l.desfecho,
  };
}

/**
 * Os pedidos abertos no KDS de uma loja num instante (a gaveta da pessoa, `contratos/pedidos-abertos-no-kds.json`):
 * entraram até ele e ainda não tinham saído nem sido cancelados. O que nunca saiu deixa de contar 60 min depois de entrar
 * (BA-5). Na ordem de entrada. O treino automático não usa esta: ele olha os que ficaram PRONTOS logo depois do lanche
 * (`pedidosProntosLogoDepois`, ERR-185).
 */
export async function pedidosAbertos(pool: pg.Pool, lojaId: string, em: Date): Promise<{ pedidos: PedidoAberto[]; leitura: LeituraDaCozinha }> {
  const [abertos, leitura] = await Promise.all([
    pool.query<LinhaDoPedido>(
      `select ${COLUNAS_DO_PEDIDO}
         from pedido_da_cozinha
        where loja_id = $1
          and entrou_em <= $2::timestamptz
          and entrou_em > $2::timestamptz - make_interval(days => 1)
          and coalesce(saiu_em, cancelado_em, entrou_em + make_interval(mins => $3)) > $2::timestamptz
        order by entrou_em, regem_pedido_id`,
      [lojaId, em.toISOString(), COZINHA.semSaidaMin],
    ),
    leituraDaFila(pool, lojaId),
  ]);
  return { pedidos: abertos.rows.map(pedidoAberto), leitura };
}

/**
 * De quem um lanche pode ser, para o treino automático (ERR-185): os pedidos que já tinham entrado quando ele começou (com
 * uma folga em segundos: a cozinha às vezes começa antes de o pedido aparecer no KDS) e que ficaram PRONTOS logo depois de
 * ele fechar — do fim até `prontoAteS` segundos depois, as duas pontas valendo. O cancelado antes de o lanche fechar não é
 * de ninguém. O pedido sem "Pronto" no KDS nunca entra. Na ordem de entrada; `horas` limita o quanto antes ele entrou.
 */
export async function pedidosProntosLogoDepois(
  pool: pg.Pool,
  lojaId: string,
  l: { comecou: Date; fechou: Date; folgaDaEntradaS: number; prontoAteS: number; horas: number },
): Promise<PedidoAberto[]> {
  const r = await pool.query<LinhaDoPedido>(
    `select ${COLUNAS_DO_PEDIDO}
       from pedido_da_cozinha
      where loja_id = $1
        and entrou_em <= $2::timestamptz + make_interval(secs => $4)
        and entrou_em >= $2::timestamptz - make_interval(hours => $6)
        and pronto_em between $3::timestamptz and $3::timestamptz + make_interval(secs => $5)
        and (cancelado_em is null or cancelado_em > $3::timestamptz)
      order by entrou_em, regem_pedido_id`,
    [lojaId, l.comecou.toISOString(), l.fechou.toISOString(), l.folgaDaEntradaS, l.prontoAteS, l.horas],
  );
  return r.rows.map(pedidoAberto);
}

/** Todos os pedidos que entraram no KDS até tantas horas antes ou depois de um instante: a noite do lanche (ERR-185). */
export async function pedidosEmVolta(pool: pg.Pool, lojaId: string, em: Date, horas: number): Promise<PedidoAberto[]> {
  const r = await pool.query<LinhaDoPedido>(
    `select ${COLUNAS_DO_PEDIDO}
       from pedido_da_cozinha
      where loja_id = $1
        and entrou_em between $2::timestamptz - make_interval(hours => $3) and $2::timestamptz + make_interval(hours => $3)
      order by entrou_em, regem_pedido_id`,
    [lojaId, em.toISOString(), horas],
  );
  return r.rows.map(pedidoAberto);
}

/**
 * Os pedidos que entraram num período, cada um com o caminho dele nos KDS — para a regra só com os pedidos desta bancada
 * (migration 069). `naoSaiuAntesDe` = os que naquela hora ainda estavam na cozinha: nem prontos no último KDS, nem entregues,
 * nem cancelados. A hora do "Pronto" DESTA bancada quem acha é `prontoNaBancada`; a dos outros KDS do caminho vem antes.
 */
export async function pedidosComCaminho(
  pool: pg.Pool,
  lojaId: string,
  l: { entrouDe: Date; entrouAte: Date; naoSaiuAntesDe?: Date },
): Promise<PedidoComOCaminho[]> {
  const r = await pool.query<LinhaDoPedido & { pronto_em: Date | null; kds_id: string | null; passagens: PassagemNoKds[] | null }>(
    `select ${COLUNAS_DO_PEDIDO}, pronto_em, kds_id, passagens
       from pedido_da_cozinha
      where loja_id = $1
        and entrou_em between $2::timestamptz and $3::timestamptz
        and ($4::timestamptz is null or least(pronto_em, saiu_em, cancelado_em) is null or least(pronto_em, saiu_em, cancelado_em) >= $4::timestamptz)
      order by entrou_em, regem_pedido_id`,
    [lojaId, l.entrouDe.toISOString(), l.entrouAte.toISOString(), l.naoSaiuAntesDe?.toISOString() ?? null],
  );
  return r.rows.map((p) => ({
    pedido: pedidoAberto(p),
    caminho: p.passagens && { origem: p.origem, prontoEm: p.pronto_em ? p.pronto_em.toISOString() : null, kdsId: p.kds_id, passagens: p.passagens },
  }));
}
