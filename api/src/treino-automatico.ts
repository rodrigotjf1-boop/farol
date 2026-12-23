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
//     (`bancada/regra-da-bancada.ts`, a cópia), com os pedidos abertos no
//     KDS no instante dele — a fila que a nuvem guarda (B1). Um par só, 40% da
//     ficha visto, nenhum passo em dúvida: o Farol confirma sozinho, pelo
//     mesmo caminho da conferência da pessoa (`conferencia-do-lanche.ts`);
//     1 em 20 desses fica para a pessoa (B3-3 a B3-5);
//   • sem a fila da noite, nada sozinho: fica para a pessoa a amostra de 20
//     por canal (a loja manda as dúvidas primeiro); o resto sai como "pulado",
//     sem as fotos (B3-7);
//   • o que espera a pessoa por mais de 7 dias sai (pulado, sem as fotos —
//     B3-8), pela rotina da API;
//   • o confirmado sozinho ensina mas não mede (B3-6): as contas do acerto, a
//     meta da B2, as sugestões e os conferidos que descem para a loja deixam
//     de fora `pelo_farol = 'sozinho'`.
//
// A regra lê a fila e as fichas pelo pool, ANTES da transação do lanche
// (V136); a marca do lanche se grava dentro dela.
// =====================================================================

import type pg from 'pg';

import { ehPao } from './bancada/passos-puros.js';
import { treinoAutomatico, type ComboDaBase, type DecisaoDoTreino, type LancheDoTreino } from './bancada/regra-da-bancada.js';
import type { FichasDaLoja } from './conferencia-do-lanche.js';
import { pedidosAbertos, type LeituraDaCozinha } from './cozinha-guardada.js';
import { estudarFichas } from './estudo-das-fichas.js';
import { lerBase, type Base } from './fichas.js';
import { chaveDoIngrediente, ingredientesDaBase } from './ingredientes.js';
import { outrosNomesDaLoja } from './outros-nomes.js';
import { familiasDoEstudo, ondeCadaIngredienteEntra } from './para-rever.js';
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
};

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
 * e leu de novo, com sucesso, depois que ele fechou.
 */
export function filaValeParaOLanche(leitura: LeituraDaCozinha, em: Date, fechou: Date): boolean {
  if (!leitura.ligada || !leitura.guardandoDesde || !leitura.lidaEm) return false;
  return Date.parse(leitura.guardandoDesde) <= em.getTime() && Date.parse(leitura.lidaEm) >= fechou.getTime();
}

/** O lanche que chegou da loja, como a regra precisa. */
export type LancheRecebido = {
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
};

/** Ligado: a regra do lanche, pela fila do instante dele. Desligado: nulo (o lanche fica como sempre foi). */
export async function decidirPeloFarol(pool: pg.Pool, lojaId: string, lanche: LancheRecebido): Promise<DecididoPeloFarol | null> {
  if (!(await automaticoLigado(pool, lojaId))) return null;
  const fichas = await fichasDaLoja(pool, lojaId);
  const d = await lancheParaARegra(pool, lojaId, fichas, lanche);
  const em = lanche.abertoEm ?? lanche.fechouEm;
  // a fila do começo do lanche, com o pedido que entrou logo depois (B3-3) e sem o que já ficou pronto (ERR-184); ela
  // vale se a nuvem leu depois disso tudo
  const ate = em ? new Date(Date.parse(em) + TREINO_AUTOMATICO.entradaDepoisDoComecoS * 1000) : null;
  const fila = em ? await pedidosAbertos(pool, lojaId, new Date(em), ate!, { ateOPronto: true }) : null;
  const fechou = em ? new Date(Math.max(Date.parse(lanche.fechouEm ?? em), ate!.getTime())) : null;
  const vale = !!fila && filaValeParaOLanche(fila.leitura, new Date(em!), fechou!);
  return { fichas, regra: treinoAutomatico(d, vale ? fila.pedidos : []), semFila: !vale, em, leitura: fila?.leitura ?? null };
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

/** O porquê guardado com a marca (`pelo_farol_detalhe`): o instante, o lanche que a regra achou, o porquê e a fila. */
export function detalheDaMarca(d: DecididoPeloFarol, problema: string | null = null): Record<string, unknown> {
  const r = d.regra;
  return {
    em: d.em,
    ...(r.decisao === 'para_voce' ? { motivo: r.motivo, pares: r.pares, numeros: r.numeros, passo: r.passo } : {}),
    ...(r.decisao !== 'sem_ingrediente' && r.alvo ? { alvo: r.alvo } : {}),
    ...(d.semFila ? { semFila: d.leitura ? { ligada: d.leitura.ligada, guardandoDesde: d.leitura.guardandoDesde, lidaEm: d.leitura.lidaEm } : null } : {}),
    ...(problema ? { problema } : {}),
  };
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
