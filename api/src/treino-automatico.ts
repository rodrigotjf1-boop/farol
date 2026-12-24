// =====================================================================
// O treino automático (B3 da bancada pintada; migration 067)
// =====================================================================
// O protótipo aprovado pelo dono em 17/12/2026 (`mockups/farol-bancada-pintada.html`,
// BA-5, BA-6, BA-9 e BA-10) e o plano de 19/12 (`docs/decisoes.md`, B3-1 a
// B3-9). Nasce DESLIGADO; quem liga é a diretoria. Ligado:
//
//   • a loja manda todos os lanches da noite (até 200 por canal): o agente
//     pergunta quantos em `GET /v1/agentes/treino/envio` (B3-2);
//   • cada lanche que chega passa pela MESMA regra do "Certo" do console
//     (`bancada/regra-da-bancada.ts`, a cópia), com os pedidos que ficaram
//     PRONTOS no KDS até 90 s depois de ele fechar — a fila que a nuvem guarda
//     (B1). Um par só, 40% da ficha visto, nenhum passo em dúvida e uma
//     leitura que não serve em lanches demais da noite (ERR-185): o Farol
//     confirma sozinho, pelo mesmo caminho da conferência da pessoa
//     (`conferencia-do-lanche.ts`); 1 em 20 desses fica para a pessoa (B3-3
//     a B3-5);
//   • com os pedidos desta bancada escolhidos (migration 069), só contam os que
//     ficaram prontos no KDS dela, de 30 s antes a 30 s depois de ele fechar
//     (`pedidos-da-bancada.ts`);
//   • sem a fila da noite, nada sozinho: fica para a pessoa a amostra de 20
//     por canal (a loja manda as dúvidas primeiro); o resto sai como "pulado",
//     sem as fotos (B3-7);
//   • o que espera a pessoa por mais de 7 dias sai (pulado, sem as fotos —
//     B3-8), pela rotina da API;
//   • o confirmado sozinho ensina mas não mede (B3-6): as contas do acerto, a
//     meta da B2, as sugestões e os conferidos que descem para a loja deixam
//     de fora `pelo_farol = 'sozinho'`;
//   • a regra ficou mais exigente (`REGRA_DO_TREINO`): o que a anterior
//     confirmou sozinha passa pela de agora — o que não passa volta para a
//     pessoa e deixa de ensinar (`reverOsConfirmados`).
//
// A regra lê a fila e as fichas pelo pool, ANTES da transação do lanche
// (V136); a marca do lanche se grava dentro dela.
// =====================================================================

import type pg from 'pg';

import { ehPao } from './bancada/passos-puros.js';
import { semCoincidencia, treinoAutomatico, type ComboDaBase, type DecisaoDoTreino, type LancheDoTreino } from './bancada/regra-da-bancada.js';
import type { FichasDaLoja } from './conferencia-do-lanche.js';
import {
  leituraDaFila,
  pedidosComCaminho,
  pedidosEmVolta,
  pedidosProntosLogoDepois,
  type LeituraDaCozinha,
  type PedidoComOCaminho,
} from './cozinha-guardada.js';
import { estudarFichas } from './estudo-das-fichas.js';
import { lerBase, type Base } from './fichas.js';
import { chaveDoIngrediente, ingredientesDaBase } from './ingredientes.js';
import { outrosNomesDaLoja } from './outros-nomes.js';
import { familiasDoEstudo, ondeCadaIngredienteEntra } from './para-rever.js';
import { bancadaDaCamera, diaDaNoite, prontoNaBancada, type Bancada } from './pedidos-da-bancada.js';
import type { EtapaLida } from './treino.js';

/** Os números do treino automático. Mutável só para os testes. */
export const TREINO_AUTOMATICO = {
  /** B3-2: ligado, a loja manda todos os lanches da noite, até este teto por canal (o mesmo do agente). */
  porNoiteLigado: 200,
  /** B3-7: sem a fila da noite, a amostra que fica para a pessoa, por canal (a gravação da noite). */
  amostraSemFila: 20,
  /** B3-8: o que espera a pessoa há mais que isto sai (pulado, sem as fotos). */
  diasParaConferir: 7,
  /** A noite vira às 6 h no relógio da loja: o lanche da 1 h é da noite de antes. */
  viradaDaNoiteH: 6,
  /**
   * B3-3: o pedido que entrou no KDS até este tempo DEPOIS do começo do lanche também está na fila dele (a cozinha às
   * vezes começa antes de o pedido aparecer; a prova de 16/12 usou 1 min).
   */
  entradaDepoisDoComecoS: 60,
  /**
   * ERR-185: o lanche só pode ser de um pedido que ficou PRONTO no KDS do fim dele até este tempo depois. Medido nas noites
   * reais de 21 e 22/12/2026 (347 lanches, 628 pedidos): o pedido em que a leitura cabe fica pronto de 15 a 60 s depois de
   * o lanche fechar, de 2 a 14 vezes mais do que o acaso; passados os 90 s, tanto quanto o acaso.
   */
  prontoDepoisDoFimS: 90,
  /**
   * PB-4: com os pedidos desta bancada escolhidos, a hora é a do "Pronto" de quem montou, e ela fica junto do fim do lanche:
   * de tanto antes a tanto depois. Medido nas mesmas duas noites: 5 vezes mais do que o acaso de 30 s antes a 15 s depois.
   */
  naBancada: { prontoAntesDoFimS: 30, prontoDepoisDoFimS: 30 },
  /** ERR-185: a noite do lanche, para a chance de coincidência: os pedidos que entraram até tantas horas antes ou depois. */
  horasDaNoite: 12,
};

/**
 * A versão da regra que confirma sozinha (vai na marca, `pelo_farol_detalhe.regra`; a marca sem ela é da 1). Subir quando
 * a regra ficar MAIS exigente: o que a anterior confirmou passa pela nova na subida da API (`reverOsConfirmados`).
 *   1 — os pedidos abertos no KDS no começo do lanche (19 a 23/12/2026);
 *   2 — os que ficaram prontos logo depois de ele fechar, e a chance de coincidência (ERR-185).
 */
export const REGRA_DO_TREINO = 2;

/**
 * Como o lanche passou pelo treino automático (`treino_lanche.pelo_farol`): `sozinho` = o Farol confirmou; `revisto` =
 * confirmado sozinho e conferido de novo por alguém; `auditoria` = passou na regra e é o 1 em 20 da pessoa; `para_voce`
 * = a regra não confirmou (o porquê no detalhe); `sem_ingrediente` = nenhum ingrediente visto; `sem_fila` = a amostra
 * da noite sem a fila; `fora_da_amostra` = sem a fila, além da amostra (pulado, sem as fotos).
 */
export const PELO_FAROL = ['sozinho', 'revisto', 'auditoria', 'para_voce', 'sem_ingrediente', 'sem_fila', 'fora_da_amostra'] as const;
export type PeloFarol = (typeof PELO_FAROL)[number];

/**
 * O lanche que o treino automático TIROU (pulado, sem as fotos): sem a fila, além da amostra (B3-7), ou esperou a pessoa
 * demais (B3-8, a marca `saiuEm`). O que a pessoa pulou não é este: continua na lista e volta com o reenvio, como sempre.
 * `l` = o prefixo da tabela na consulta (`'l.'` ou `''`). Nunca dá nulo (vai negado no `where`: com `pelo_farol` nulo,
 * um `=` dava nulo e tirava da lista o lanche que a pessoa pulou — LIC-845).
 */
export const TIRADO_PELO_FAROL = (l: 'l.' | ''): string =>
  `(${l}situacao = 'pulado' and (${l}pelo_farol is not distinct from 'fora_da_amostra' or coalesce(${l}pelo_farol_detalhe ? 'saiuEm', false)))`;

/** Ligado na loja? Sem a linha, desligado (de fábrica). */
export async function automaticoLigado(c: pg.Pool | pg.PoolClient, lojaId: string): Promise<boolean> {
  try {
    const r = await c.query<{ ligado: boolean }>('select ligado from treino_automatico where loja_id = $1', [lojaId]);
    return r.rows[0]?.ligado === true;
  } catch (e) {
    // sem a migration 067 (a tabela não existe): desligado — o lanche entra como sempre entrou
    if ((e as { code?: string }).code === '42P01') return false;
    throw e;
  }
}

/** As fichas da loja e o que "não se vê de cima" (a mesma leitura da tela, pela loja do token do agente). */
export async function fichasDaLoja(c: pg.Pool | pg.PoolClient, lojaId: string): Promise<FichasDaLoja> {
  const r = await c.query<{ conteudo: unknown; invisiveis: string[] }>(
    `select f.conteudo,
            coalesce((select array_agg(lower(btrim(b.nome))) from base_conhecimento b
                       where b.loja_id = l.id and b.tipo = 'item' and not b.visivel), '{}') as invisiveis
       from loja l
       left join fichas_da_loja f on f.loja_id = l.id
      where l.id = $1`,
    [lojaId],
  );
  const linha = r.rows[0];
  return { base: linha ? lerBase(linha.conteudo) : null, invisiveis: new Set(linha?.invisiveis ?? []) };
}

/**
 * B3-3: a fila guardada vale para o lanche — a loja está ligada ao Regem, a nuvem já guardava a fila antes do lanche
 * e leu de novo, com sucesso, depois de `ate`: o último instante em que o pedido dele ainda podia ficar pronto.
 */
export function filaValeParaOLanche(leitura: LeituraDaCozinha, em: Date, ate: Date): boolean {
  if (!leitura.ligada || !leitura.guardandoDesde || !leitura.lidaEm) return false;
  return Date.parse(leitura.guardandoDesde) <= em.getTime() && Date.parse(leitura.lidaEm) >= ate.getTime();
}

/** O lanche que chegou da loja, como a regra precisa. */
export type LancheRecebido = {
  /** A câmera, para os pedidos da bancada dela. Nulo = a loja não disse, ou a escolha não vale para este lanche (a revisão). */
  pontoId: string | null;
  /** A chave da gravação e a do lanche: o sorteio de 1 em 20 é por elas (as mesmas a cada envio). */
  gravacao: string;
  chave: string;
  abertoEm: string | null;
  fechouEm: string | null;
  etapas: EtapaLida[];
  pecas: number | null;
  /** Quantos quadros chegaram (o recorte de cada etapa é um deles). */
  quadros: number;
};

/** O lanche como a regra lê: o vocabulário das fichas de hoje, o mesmo que a gaveta recebe (`GET /v1/treino/lanches/:id`). */
export async function lancheParaARegra(c: pg.Pool | pg.PoolClient, lojaId: string, fichas: FichasDaLoja, l: LancheRecebido): Promise<LancheDoTreino> {
  const outros = await outrosNomesDaLoja(c, lojaId);
  return {
    id: `${l.gravacao}/${l.chave}`,
    porPassos: l.etapas.some((e) => e.metade !== undefined),
    pecas: l.pecas,
    etapas: l.etapas.map((e) => ({ ...e, quadroId: e.quadro !== null && e.quadro < l.quadros ? `quadro-${e.quadro}` : null })),
    produtos: (fichas.base?.produtos ?? []).filter((p) => p.ficha && p.cozinha).map((p) => ({ id: p.id, nome: p.nome })),
    ingredientes: ingredientesDaBase(fichas.base).map((i) => i.nome),
    lanchesDoIngrediente: ondeCadaIngredienteEntra(fichas.base),
    familias: familiasDoEstudo(estudarFichas(fichas.base, fichas.invisiveis), fichas.base),
    outrosNomes: Object.fromEntries(outros),
    naoSeVe: [...fichas.invisiveis],
    combos: combosDaBase(fichas.base),
    // a lata aberta no KDS não é lanche nenhum: não segura o "sozinho" como o item que a base não conhece
    foraDaCozinha: foraDaBancada(fichas.base),
  };
}

/**
 * O que a base conhece e não é lanche da bancada: não segura o "sozinho" como o item que a base não conhece (B3, a prova
 * com a noite real de 21/12/2026 — a primeira com o balcão no KDS). É o que a base diz que não passa pela cozinha (a lata)
 * e o produto SEM ficha numa categoria sem lanche nenhum: nenhum produto dela tem ficha com pão, leva um combo pela
 * composição ou oferece um lanche nas opções (a bebida, o sorvete, a porção, o molho). Na loja em que o Regem manda tudo
 * para o KDS, a Coca, o milk-shake e a batata chegavam "passando pela cozinha" e seguravam quase todo lanche, como se
 * pudessem ser qualquer lanche. O produto sem ficha numa categoria de lanche — o trio kids sem ficha, o combo que escolhe
 * o lanche na opção e os outros combos da mesma categoria — continua segurando: pode ser o lanche que a câmera vê. A loja
 * sem categorias (a planilha) fica toda numa categoria só, a dos lanches: nada muda nela.
 */
export function foraDaBancada(base: Base | null): Array<{ id: string; nome: string }> {
  const produtos = base?.produtos ?? [];
  const temPao = (p: (typeof produtos)[number]) => !!p.ficha?.ingredientes.some((i) => ehPao(i.nome));
  const lanches = new Set(produtos.filter(temPao).map((p) => chaveDoIngrediente(p.nome)));
  // "Numero 07 - Bacon": o nome antes do " - " é o do lanche (como a fila do treino lê as opções)
  const ehLanche = (nome: string) => lanches.has(chaveDoIngrediente(nome)) || lanches.has(chaveDoIngrediente(nome.split(/\s+-\s+/)[0]!));
  const deLanche = new Set(
    produtos
      .filter((p) => temPao(p) || p.combo.length > 0 || p.adicionais.some((g) => g.opcoes.some((o) => ehLanche(o.nome))))
      .map((p) => p.categoria),
  );
  return produtos.filter((p) => !p.cozinha || (!p.ficha && !deLanche.has(p.categoria))).map((p) => ({ id: p.id, nome: p.nome }));
}

/** B3: os combos da base e o que cada um leva (pelos nomes da base; o produto que sumiu da base fica pelo nome gravado). */
export function combosDaBase(base: Base | null): ComboDaBase[] {
  const nomeDe = new Map((base?.produtos ?? []).map((p) => [p.id, p.nome]));
  return (base?.produtos ?? [])
    .filter((p) => p.combo.length > 0)
    .map((p) => ({ id: p.id, nome: p.nome, leva: p.combo.map((c) => nomeDe.get(c.produtoId) ?? c.nome).filter((n): n is string => !!n) }));
}

/** O que o treino automático decidiu, antes da transação: a regra (com a fila, ou sem pedido nenhum), e a fila. */
export type DecididoPeloFarol = {
  fichas: FichasDaLoja;
  regra: DecisaoDoTreino;
  /** A fila não valia para o lanche (ou ele não tem hora): a amostra da noite. */
  semFila: boolean;
  /** O instante do lanche em que a fila foi lida. */
  em: string | null;
  leitura: LeituraDaCozinha | null;
  /** Só os pedidos desta bancada entraram na conta: os KDS dela no dia da noite. Ausente = os da loja inteira. */
  bancada?: string[];
};

/** Ligado: a regra do lanche, pela fila do instante dele. Desligado: nulo (o lanche fica como sempre foi). */
export async function decidirPeloFarol(pool: pg.Pool, lojaId: string, lanche: LancheRecebido): Promise<DecididoPeloFarol | null> {
  if (!(await automaticoLigado(pool, lojaId))) return null;
  return decidirOLanche(pool, lojaId, lanche);
}

/**
 * A regra de um lanche, com a fila que a nuvem guardou: os pedidos que ficaram prontos logo depois de ele fechar e, para o
 * que passou, a chance de ser coincidência na noite inteira (ERR-185).
 */
async function decidirOLanche(pool: pg.Pool, lojaId: string, lanche: LancheRecebido): Promise<DecididoPeloFarol> {
  const fichas = await fichasDaLoja(pool, lojaId);
  const d = await lancheParaARegra(pool, lojaId, fichas, lanche);
  const em = lanche.abertoEm ?? lanche.fechouEm;
  if (!em) return { fichas, regra: treinoAutomatico(d, []), semFila: true, em, leitura: null };
  const comecou = new Date(em);
  const fechou = new Date(Math.max(Date.parse(lanche.fechouEm ?? em), comecou.getTime()));
  // a leitura ANTES dos pedidos: o que ela diz que a nuvem já leu está neles
  const leitura = await leituraDaFila(pool, lojaId);
  const bancada = lanche.pontoId ? await bancadaDaCamera(pool, lojaId, lanche.pontoId) : null;
  if (bancada) {
    const pelaBancada = await decidirPelaBancada(pool, lojaId, d, bancada, { comecou, fechou, leitura });
    if (pelaBancada) return { fichas, em, leitura, ...pelaBancada };
  }
  const { entradaDepoisDoComecoS, prontoDepoisDoFimS, horasDaNoite } = TREINO_AUTOMATICO;
  const vale = filaValeParaOLanche(leitura, comecou, new Date(fechou.getTime() + prontoDepoisDoFimS * 1000));
  if (!vale) return { fichas, regra: treinoAutomatico(d, []), semFila: true, em, leitura };
  const olhados = await pedidosProntosLogoDepois(pool, lojaId, {
    comecou,
    fechou,
    folgaDaEntradaS: entradaDepoisDoComecoS,
    prontoAteS: prontoDepoisDoFimS,
    horas: horasDaNoite,
  });
  const regra = treinoAutomatico(d, olhados);
  // a noite inteira só para o que passou: são poucos lanches por noite
  const passou = regra.decisao === 'sozinho' || regra.decisao === 'auditoria';
  return {
    fichas,
    regra: passou ? semCoincidencia(d, regra, olhados, await pedidosEmVolta(pool, lojaId, comecou, horasDaNoite)) : regra,
    semFila: false,
    em,
    leitura,
  };
}

/**
 * A regra só com os pedidos desta bancada (PB-2 a PB-5): os que ficaram prontos no KDS dela, no lado dela, por volta do fim
 * do lanche. A chance de coincidência é a de um lanche qualquer da noite DESTA bancada. Nulo = o Regem não disse o caminho de
 * algum pedido por perto (a versão de lá é anterior): não dá para saber de quem ele é, e vale a regra da loja inteira.
 */
async function decidirPelaBancada(
  pool: pg.Pool,
  lojaId: string,
  d: LancheDoTreino,
  b: Bancada,
  l: { comecou: Date; fechou: Date; leitura: LeituraDaCozinha },
): Promise<Pick<DecididoPeloFarol, 'regra' | 'semFila' | 'bancada'> | null> {
  const { entradaDepoisDoComecoS, naBancada, horasDaNoite, viradaDaNoiteH } = TREINO_AUTOMATICO;
  const dia = diaDaNoite(l.comecou, b.fuso, viradaDaNoiteH);
  const doDia = b.escolha.filter((k) => k.dias.includes(dia));
  const bancada = doDia.map((k) => k.kdsId);
  const emVolta = (instante: Date, s: number) => new Date(instante.getTime() + s * 1000);
  const de = emVolta(l.fechou, -naBancada.prontoAntesDoFimS);
  const ate = emVolta(l.fechou, naBancada.prontoDepoisDoFimS);
  if (!filaValeParaOLanche(l.leitura, l.comecou, ate)) return { regra: treinoAutomatico(d, []), semFila: true, bancada };
  const entrouDe = emVolta(l.comecou, -horasDaNoite * 3600);
  // a fila deste lanche: quem entrou até logo depois do começo dele e, quando ele fechou, ainda não tinha saído
  const naFila = await pedidosComCaminho(pool, lojaId, { entrouDe, entrouAte: emVolta(l.comecou, entradaDepoisDoComecoS), naoSaiuAntesDe: de });
  if (naFila.some((x) => !x.caminho)) return null;
  const prontoAqui = (x: PedidoComOCaminho) => {
    const pronto = x.caminho && prontoNaBancada(x.caminho, doDia, b.kds);
    return pronto?.onde === 'aqui' ? new Date(pronto.em) : null;
  };
  const olhados = naFila.filter((x) => { const t = prontoAqui(x); return t !== null && t >= de && t <= ate; }).map((x) => x.pedido);
  const regra = treinoAutomatico(d, olhados);
  if (regra.decisao !== 'sozinho' && regra.decisao !== 'auditoria') return { regra, semFila: false, bancada };
  // a noite inteira só para o que passou: são poucos lanches por noite
  const daNoite = await pedidosComCaminho(pool, lojaId, { entrouDe, entrouAte: emVolta(l.comecou, horasDaNoite * 3600) });
  const daBancada = daNoite.filter((x) => prontoAqui(x) !== null).map((x) => x.pedido);
  return { regra: semCoincidencia(d, regra, olhados, daBancada), semFila: false, bancada };
}

/**
 * A marca do lanche, dentro da transação: a decisão da regra; sem a fila, a amostra de 20 da gravação (a gravação está
 * travada pela transação: dois lanches da mesma noite não passam juntos) — o resto sai sem as fotos.
 */
export async function marcaDoLanche(cliente: pg.PoolClient, gravacaoId: string, lancheId: string, d: DecididoPeloFarol): Promise<PeloFarol> {
  if (d.regra.decisao === 'sem_ingrediente') return 'sem_ingrediente';
  if (!d.semFila) return d.regra.decisao;
  const r = await cliente.query<{ n: number }>(
    `select count(*)::int as n from treino_lanche where gravacao_id = $1 and id <> $2 and pelo_farol = 'sem_fila'`,
    [gravacaoId, lancheId],
  );
  return r.rows[0]!.n < TREINO_AUTOMATICO.amostraSemFila ? 'sem_fila' : 'fora_da_amostra';
}

const comTresCasas = (n: number) => Math.round(n * 1000) / 1000;

/**
 * O porquê guardado com a marca (`pelo_farol_detalhe`): o instante, a versão da regra, o lanche que ela achou, o porquê, a
 * chance de ser coincidência e a fila.
 */
export function detalheDaMarca(d: DecididoPeloFarol, problema: string | null = null): Record<string, unknown> {
  const r = d.regra;
  const c = r.decisao === 'sem_ingrediente' ? undefined : r.coincidencia;
  return {
    em: d.em,
    regra: REGRA_DO_TREINO,
    ...(d.bancada ? { bancada: d.bancada } : {}),
    ...(r.decisao === 'para_voce' ? { motivo: r.motivo, pares: r.pares, numeros: r.numeros, passo: r.passo } : {}),
    ...(r.decisao !== 'sem_ingrediente' && r.alvo ? { alvo: r.alvo } : {}),
    ...(c ? { coincidencia: { serveEm: comTresCasas(c.serveEm), olhados: c.olhados, chance: comTresCasas(c.chance) } } : {}),
    ...(d.semFila ? { semFila: d.leitura ? { ligada: d.leitura.ligada, guardandoDesde: d.leitura.guardandoDesde, lidaEm: d.leitura.lidaEm } : null } : {}),
    ...(problema ? { problema } : {}),
  };
}

/** O lanche (`l`) que uma regra anterior à de agora (`$1`) confirmou sozinha. A marca sem a versão é da primeira. */
const DA_REGRA_ANTERIOR = `l.situacao = 'conferido' and l.pelo_farol = 'sozinho' and coalesce((l.pelo_farol_detalhe ->> 'regra')::int, 1) < $1`;

/**
 * ERR-185: a regra ficou mais exigente, e o que a anterior confirmou SOZINHA passa pela de agora. O que passa, com o mesmo
 * lanche, fica confirmado (com a versão nova na marca); o resto volta para a pessoa, com o porquê, e os exemplos que ele
 * ensinou saem da base — a loja baixa a base nova na próxima vez que pedir. O que alguém já conferiu de novo (`revisto`)
 * não se mexe. Fica para outra vez o lanche cuja fila não dá para ler agora (a loja desligada do Regem: não saber não é
 * "não bate"), e fica como está o que já perdeu as fotos (30 dias): ninguém teria o que conferir.
 *
 * Roda na subida da API e de hora em hora, em qualquer réplica: cada lanche se decide fora da transação e se grava numa
 * instrução só, se ainda estiver confirmado pela regra anterior. O defeito de um lanche não segura os outros.
 */
export async function reverOsConfirmados(
  pool: pg.Pool,
  /** `lojas`: só estas. Ausente = todas — é assim que o servidor chama. */
  opcoes: { lojas?: string[]; aoFalhar?: (erro: unknown, lancheId: string) => void } = {},
): Promise<{ vistos: number; voltaram: number }> {
  const contas = { vistos: 0, voltaram: 0 };
  let depoisDe = '00000000-0000-0000-0000-000000000000';
  for (;;) {
    const { rows } = await pool.query<{
      id: string;
      loja_id: string;
      gravacao: string;
      chave: string;
      ponto_id: string | null;
      aberto_em: Date | null;
      fechou_em: Date | null;
      leitura: { etapas?: EtapaLida[]; pecas?: number | null } | null;
      produto: string | null;
      quadros: number;
    }>(
      // PB-9: o que foi confirmado antes de escolherem a bancada segue comparado com a loja inteira
      `select l.id, l.loja_id, g.chave as gravacao, l.chave, case when l.pelo_farol_detalhe ? 'bancada' then g.ponto_id end as ponto_id,
              l.aberto_em, l.fechou_em, l.leitura, l.produto, q.n as quadros
         from treino_lanche l
         join treino_gravacao g on g.id = l.gravacao_id
         join lateral (select count(*)::int as n from treino_quadro where lanche_id = l.id) q on q.n > 0
        where ${DA_REGRA_ANTERIOR} and l.id > $2 and ($3::uuid[] is null or l.loja_id = any($3::uuid[]))
        order by l.id
        limit 100`,
      [REGRA_DO_TREINO, depoisDe, opcoes.lojas ?? null],
    );
    if (!rows.length) return contas;
    for (const l of rows) {
      depoisDe = l.id;
      try {
        const d = await decidirOLanche(pool, l.loja_id, {
          pontoId: l.ponto_id,
          gravacao: l.gravacao,
          chave: l.chave,
          abertoEm: l.aberto_em ? l.aberto_em.toISOString() : null,
          fechouEm: l.fechou_em ? l.fechou_em.toISOString() : null,
          etapas: l.leitura?.etapas ?? [],
          pecas: l.leitura?.pecas ?? null,
          quadros: l.quadros,
        });
        if (d.semFila) continue;
        const r = d.regra;
        const passou = r.decisao === 'sozinho' || r.decisao === 'auditoria';
        const segue = passou && l.produto !== null && chaveDoIngrediente(r.alvo.produto) === chaveDoIngrediente(l.produto);
        const marca: PeloFarol = segue ? 'sozinho' : r.decisao === 'sem_ingrediente' ? 'sem_ingrediente' : 'para_voce';
        if (!(await gravarARevisao(pool, l.id, marca, detalheDaMarca(d)))) continue;
        contas.vistos += 1;
        if (!segue) contas.voltaram += 1;
      } catch (e) {
        opcoes.aoFalhar?.(e, l.id);
      }
    }
  }
}

/** Grava o que a regra de agora disse de um lanche confirmado pela anterior. Falso = ele já não estava assim. */
async function gravarARevisao(pool: pg.Pool, lancheId: string, marca: PeloFarol, detalhe: Record<string, unknown>): Promise<boolean> {
  if (marca === 'sozinho') {
    const r = await pool.query(`update treino_lanche l set pelo_farol_detalhe = $3 where l.id = $2 and ${DA_REGRA_ANTERIOR}`, [
      REGRA_DO_TREINO,
      lancheId,
      JSON.stringify(detalhe),
    ]);
    return (r.rowCount ?? 0) > 0;
  }
  const r = await pool.query<{ n: number }>(
    `with volta as (
       update treino_lanche l
          set situacao = 'conferir', resposta = null, produto = null, palpite = null, acertou = null,
              conferido_por = null, conferido_em = null, pelo_farol = $4, pelo_farol_detalhe = $3
        where l.id = $2 and ${DA_REGRA_ANTERIOR}
       returning l.id
     ), exemplos as (
       delete from base_frame b using volta v where b.lanche_id = v.id and b.origem = 'bancada' returning 1
     )
     select (select count(*) from volta)::int as n`,
    [REGRA_DO_TREINO, lancheId, JSON.stringify(detalhe), marca],
  );
  return r.rows[0]!.n > 0;
}

/** B3-8: o que espera a pessoa há mais de 7 dias sai — pulado, sem as fotos. Devolve quantos lanches saíram. */
export async function tirarOsQueEsperamDemais(pool: pg.Pool, agora: Date = new Date()): Promise<number> {
  const r = await pool.query<{ n: number }>(
    `with saem as (
       update treino_lanche
          set situacao = 'pulado',
              pelo_farol_detalhe = coalesce(pelo_farol_detalhe, '{}'::jsonb) || jsonb_build_object('saiuEm', $1::timestamptz)
        where situacao = 'conferir' and pelo_farol is not null
          and recebido_em < $1::timestamptz - make_interval(days => $2)
        returning id
     ), fotos as (
       delete from treino_quadro q using saem where q.lanche_id = saem.id returning 1
     )
     select (select count(*) from saem)::int as n`,
    [agora.toISOString(), TREINO_AUTOMATICO.diasParaConferir],
  );
  return r.rows[0]!.n;
}

/**
 * O resumo da última noite com o treino automático (o cartão do console) — DESTA VEZ: só o que chegou da loja e passou
 * pela regra depois que ligaram (`recebido_em >= mudou_em`). Pela hora em que o lanche CHEGOU, não pela data da noite:
 * ligado com a loja fechada, ela manda na volta seguinte as noites dos últimos dias que ainda guarda (`GUARDA_DIAS` do
 * agente; em 19/12 subiram de 15/12 em diante), e a mais nova delas é a do resumo; o que a regra decidiu numa vez
 * anterior não entra (ERR-181).
 */
export type ResumoDaNoite = {
  /** A data da noite, no relógio da loja (a noite vira às 6 h). */
  noite: string;
  lidos: number;
  /** Confirmados sozinhos, também os que alguém conferiu de novo. */
  sozinhos: number;
  /** Para a pessoa: os que a regra não confirmou, o 1 em 20 e a amostra sem a fila. */
  paraVoce: number;
  auditoria: number;
  semIngrediente: number;
  /** Sem a fila, além da amostra: saíram sem conferir. */
  semConferir: number;
  /** Algum lanche da noite chegou sem a fila valendo. */
  semFila: boolean;
  /** Ainda esperando alguém conferir. */
  esperando: number;
};

export async function resumoDaNoite(c: pg.Pool | pg.PoolClient, lojaId: string): Promise<ResumoDaNoite | null> {
  const r = await c.query<{
    noite: string;
    lidos: number;
    sozinhos: number;
    para_voce: number;
    auditoria: number;
    sem_ingrediente: number;
    sem_conferir: number;
    sem_fila: number;
    esperando: number;
  }>(
    `select to_char(((coalesce(l.aberto_em, l.fechou_em) at time zone lo.timezone) - make_interval(hours => $2))::date, 'YYYY-MM-DD') as noite,
            count(*)::int as lidos,
            (count(*) filter (where l.pelo_farol in ('sozinho', 'revisto')))::int as sozinhos,
            (count(*) filter (where l.pelo_farol in ('para_voce', 'auditoria', 'sem_fila')))::int as para_voce,
            (count(*) filter (where l.pelo_farol = 'auditoria'))::int as auditoria,
            (count(*) filter (where l.pelo_farol = 'sem_ingrediente'))::int as sem_ingrediente,
            (count(*) filter (where l.pelo_farol = 'fora_da_amostra'))::int as sem_conferir,
            (count(*) filter (where l.pelo_farol in ('sem_fila', 'fora_da_amostra')))::int as sem_fila,
            (count(*) filter (where l.situacao = 'conferir'))::int as esperando
       from treino_lanche l
       join loja lo on lo.id = l.loja_id
       join treino_automatico t on t.loja_id = l.loja_id and t.ligado and l.recebido_em >= t.mudou_em
      where l.loja_id = $1 and l.pelo_farol is not null and coalesce(l.aberto_em, l.fechou_em) is not null
      group by 1
      order by 1 desc
      limit 1`,
    [lojaId, TREINO_AUTOMATICO.viradaDaNoiteH],
  );
  const n = r.rows[0];
  if (!n) return null;
  return {
    noite: n.noite,
    lidos: n.lidos,
    sozinhos: n.sozinhos,
    paraVoce: n.para_voce,
    auditoria: n.auditoria,
    semIngrediente: n.sem_ingrediente,
    semConferir: n.sem_conferir,
    semFila: n.sem_fila > 0,
    esperando: n.esperando,
  };
}
