// GERADO por api/scripts/copiar-regra-da-bancada.mjs a partir de web/componentes/treino/regra-da-bancada.ts — não editar aqui.
// Mudou lá: rodar `node api/scripts/copiar-regra-da-bancada.mjs` (o teste copia-da-regra.test.ts reprova a cópia velha).

// =====================================================================
// A bancada pintada (B1): a regra, sem tela
// =====================================================================
// O protótipo aprovado pelo dono em 17/12/2026 (`mockups/farol-bancada-pintada.html`,
// "Gaveta do lanche", decisões BA-1 a BA-10). Aqui fica o que a tela decide:
//
//   • a COR de cada ingrediente (BA-3): a paleta fixa de 12. Desde a B2 a
//     API manda a cor de cada um (`cores`: a escolhida na gaveta do
//     ingrediente, senão a automática — `api/src/cor-e-meta.ts`); sem ela,
//     a ordem do cadastro, como na B1. O pão, o papel, o lanche fechado e o
//     "não é ingrediente" têm cor fixa;
//   • o que o Farol VIU no lanche: o nome de cada passo (a resposta de quem
//     confere, senão a leitura), em chaves de ingrediente das fichas;
//   • o que BATE com os pedidos abertos no KDS: o item bate quando o que o
//     Farol viu é exatamente a ficha dele, sem o que o cliente mandou tirar e
//     com o que pediu a mais — só o que se vê de cima, e sem o pão (BA-7);
//   • o "Certo" de UM TOQUE (BA-1): vale quando um só pedido bate, com um só
//     lanche. Lanches que só a quantidade separa (BA-10: o Numero 10, o 01 e
//     o 11) são famílias diferentes com a mesma lista de ingredientes: com
//     dois abertos e batendo, a pessoa escolhe;
//   • o corpo da conferência do "Certo": todos os passos aceitos como o
//     Farol leu (ou como a pessoa corrigiu), e o pão pela ficha (BA-7);
//   • o treino AUTOMÁTICO (B3, `treinoAutomatico`): o lanche que cabe num só
//     dos pedidos que ficaram PRONTOS logo depois de ele fechar, com 40% da
//     ficha vista e nenhum passo em dúvida, vai sozinho, com o mesmo corpo do
//     "Certo" — se a leitura não serve em lanches demais da noite
//     (`semCoincidencia`, ERR-185). Roda na NUVEM, quando o lanche
//     chega da loja: a API tem uma cópia deste arquivo e do `passos-puros.ts`
//     (`api/src/bancada/`, feita por `api/scripts/copiar-regra-da-bancada.mjs`;
//     um teste reprova a cópia velha). Mudou aqui: rodar o script.
//
// A chave do ingrediente é a mesma da API (`chave-do-ingrediente.ts`).
// =====================================================================

// Só caminho relativo fora de `import type`: a regra é testada em Node pela API (`api/testes/regra-da-bancada.test.ts`).
import type { ConferenciaPorEtapa, EtapaDoLanche, ItemAbertoNoKds, LancheParaConferir, PedidoAbertoNoKds } from './tipos.js';

import { chaveDoIngrediente } from '../ingredientes.js';

import {
  certezaDa,
  comecos,
  conferiveis,
  corpoPorPasso,
  ehPao,
  fnv1a,
  paoPelasPecas,
  semRespostas,
  type RespostaDoPasso,
  type RespostasPorPasso,
} from './passos-puros.js';

const chave = chaveDoIngrediente;
const ehPaoK = (k: string) => k.startsWith('pao');

// ───────────────────────── as cores (BA-3) ─────────────────────────

/** `c`: a cor; `t`: a tinta da etiqueta sobre ela (contraste de 4,6:1 ou mais, medido no protótipo). */
export type Cor = { c: string; t: string };

export const PALETA: ReadonlyArray<Cor & { id: string; nome: string }> = [
  { id: 'vermelho', nome: 'Vermelho', c: '#D62D20', t: '#FFFFFF' },
  { id: 'laranja', nome: 'Laranja', c: '#F47A1F', t: '#17150F' },
  { id: 'ambar', nome: 'Âmbar', c: '#C98A00', t: '#17150F' },
  { id: 'amarelo', nome: 'Amarelo', c: '#FFD43B', t: '#17150F' },
  { id: 'lima', nome: 'Lima', c: '#9BCB2E', t: '#17150F' },
  { id: 'verde', nome: 'Verde', c: '#1A7A34', t: '#FFFFFF' },
  { id: 'turquesa', nome: 'Turquesa', c: '#14B8A6', t: '#17150F' },
  { id: 'ciano', nome: 'Ciano', c: '#38BDF8', t: '#17150F' },
  { id: 'azul', nome: 'Azul', c: '#2563EB', t: '#FFFFFF' },
  { id: 'anil', nome: 'Anil', c: '#3A2C9E', t: '#FFFFFF' },
  { id: 'violeta', nome: 'Violeta', c: '#9333EA', t: '#FFFFFF' },
  { id: 'magenta', nome: 'Magenta', c: '#DB2777', t: '#FFFFFF' },
];

/** Fora da paleta: o papel e a caixa, o pão (pela ficha), o lanche fechado e o "não é ingrediente". Caixa tracejada. */
export const FIXA = {
  papel: { nome: 'grafite', c: '#4B5563', t: '#FFFFFF' },
  pao: { nome: 'trigo', c: '#E8C27A', t: '#17150F' },
  lanche: { nome: 'facho', c: '#F2B300', t: '#17150F' },
  nada: { nome: 'cinza', c: '#6B7280', t: '#FFFFFF' },
} as const satisfies Record<string, Cor & { nome: string }>;

// ───────────────────────── o vocabulário do lanche ─────────────────────────

export type Vocabulario = {
  /** A chave → o nome nas fichas (o da primeira vez que aparece). */
  nomeDe: Map<string, string>;
  /** Os outros nomes que quem configura juntou a um ingrediente: chave → o ingrediente. */
  outrosNomes: Record<string, string>;
  /** As chaves do que não se vê de cima. */
  naoSeVe: Set<string>;
  /** A cor de cada ingrediente que se vê (não o pão): chave → cor. */
  cor: Map<string, Cor>;
  /** A chave do produto → as chaves dos ingredientes da ficha dele, na ordem da base. */
  fichaDe: Map<string, string[]>;
  produtoPorId: Map<string, string>;
  produtoPorChave: Map<string, string>;
  /** A chave do produto → o lanche da família (a mesma ficha vista de cima: o Número e o Trio). */
  lancheDe: Map<string, string>;
  /** Um produto por família, na ordem da base: os lanches das fichas. */
  lanches: string[];
};

type DoLanche = Pick<LancheParaConferir, 'ingredientes' | 'outrosNomes' | 'naoSeVe' | 'lanchesDoIngrediente' | 'produtos' | 'familias' | 'cores'>;

/** A cor da paleta pela id (a que a API guarda); nula = id que a paleta não tem. */
export const corDaPaleta = (id: string | null | undefined): (Cor & { id: string; nome: string }) | null => PALETA.find((p) => p.id === id) ?? null;

export function vocabularioDo(d: DoLanche): Vocabulario {
  const nomeDe = new Map<string, string>();
  for (const n of d.ingredientes) if (!nomeDe.has(chave(n))) nomeDe.set(chave(n), n);
  const naoSeVe = new Set(d.naoSeVe.map(chave));
  // BA-3: a cor que a API manda (B2: a escolhida, senão a automática, que evita a dos ingredientes dos mesmos lanches).
  // Sem ela (a API de antes da B2), a paleta na ordem do cadastro; passou de 12, repete. O pão e o que não se vê, nunca
  const daApi = d.cores ? new Map(Object.entries(d.cores).map(([n, id]) => [chave(n), corDaPaleta(id)])) : null;
  const cor = new Map<string, Cor>();
  for (const k of nomeDe.keys()) {
    if (ehPaoK(k) || naoSeVe.has(k)) continue;
    const p = daApi ? daApi.get(k) : PALETA[cor.size % PALETA.length]!;
    if (p) cor.set(k, { c: p.c, t: p.t });
  }
  const fichaDe = new Map<string, string[]>();
  for (const [ingrediente, onde] of Object.entries(d.lanchesDoIngrediente ?? {})) {
    const ki = chave(ingrediente);
    for (const produto of onde.fichas) {
      const kp = chave(produto);
      const lista = fichaDe.get(kp) ?? [];
      if (!lista.includes(ki)) lista.push(ki);
      fichaDe.set(kp, lista);
    }
  }
  const produtoPorId = new Map(d.produtos.map((p) => [p.id, p.nome]));
  const produtoPorChave = new Map<string, string>();
  for (const p of d.produtos) if (!produtoPorChave.has(chave(p.nome))) produtoPorChave.set(chave(p.nome), p.nome);
  const lancheDe = new Map<string, string>();
  for (const grupo of d.familias ?? []) {
    // a API põe na frente o produto com o nome da ficha; fica o primeiro que é um produto com ficha
    const cabeca = grupo.find((n) => produtoPorChave.has(chave(n))) ?? grupo[0];
    if (!cabeca) continue;
    for (const n of grupo) if (!lancheDe.has(chave(n))) lancheDe.set(chave(n), cabeca);
  }
  const lanches: string[] = [];
  const vistos = new Set<string>();
  for (const p of d.produtos) {
    const l = lancheDe.get(chave(p.nome)) ?? p.nome;
    if (vistos.has(chave(l))) continue;
    vistos.add(chave(l));
    lanches.push(l);
  }
  return { nomeDe, outrosNomes: d.outrosNomes ?? {}, naoSeVe, cor, fichaDe, produtoPorId, produtoPorChave, lancheDe, lanches };
}

/** O ingrediente das fichas de um nome (o da ficha, ou um outro nome juntado a ele). Nulo = fora das fichas. */
export function ingredienteDoNome(v: Vocabulario, nome: string): string | null {
  const k = chave(nome);
  if (v.nomeDe.has(k)) return k;
  const outro = v.outrosNomes[k];
  return outro && v.nomeDe.has(chave(outro)) ? chave(outro) : null;
}

export const corDoIngrediente = (v: Vocabulario, k: string | null): Cor => (k ? v.cor.get(k) : undefined) ?? FIXA.nada;

/** O nome como se fala ("queijo cheddar"); o fora das fichas, como foi lido. */
export function nomeFalado(v: Vocabulario, k: string, lido?: string): string {
  const nome = v.nomeDe.get(k) ?? lido ?? k.replace(/^fora:/, '');
  return nome.toLocaleLowerCase('pt-BR');
}

/** "a, b e c" — com `nem`: "a, b nem c". */
export function lista(nomes: string[], e = 'e'): string {
  if (nomes.length <= 1) return nomes[0] ?? '';
  return `${nomes.slice(0, -1).join(', ')} ${e} ${nomes[nomes.length - 1]}`;
}

// ───────────────────────── o que o Farol viu ─────────────────────────

export type PassoLido = {
  /** O índice da etapa. */
  i: number;
  etapa: EtapaDoLanche;
  tipo: 'ingrediente' | 'pao' | 'nada' | 'sem-leitura';
  /**
   * As chaves possíveis do ingrediente: uma = ele; várias = a leitura ficou entre elas; `fora:<chave>` = um nome fora
   * das fichas (nunca é esperado por um item, então não bate).
   */
  opcoes: string[];
  /** O nome como a tela mostra: o da ficha, o lido ou o que a pessoa disse. */
  nome: string;
  /** Sem resposta da pessoa e o Farol com pouca certeza (ou entre nomes): a etiqueta leva "?". */
  duvida: boolean;
  /** A pessoa já respondeu este passo (no cartão do passo). */
  respondido: boolean;
};

/** A resposta de verdade: "Era outro" ainda sem o nome não conta. */
const respondida = (x: RespostaDoPasso | undefined) => !!x?.v && !(x.v === 'outro' && !x.nome.trim());

/** Os passos que a pessoa confere, cada um com o que vale agora: a resposta dela, senão a leitura. */
export function passosLidos(etapas: EtapaDoLanche[], r: RespostasPorPasso, v: Vocabulario): PassoLido[] {
  return conferiveis(etapas).map((i) => {
    const e = etapas[i]!;
    const x = r.passos[i];
    const respondido = respondida(x);
    const base = { i, etapa: e, respondido };
    const lido = (nome: string, candidatos: string[], duvida: boolean): PassoLido => {
      if (ehPao(nome)) return { ...base, tipo: 'pao', opcoes: [], nome, duvida };
      const k = ingredienteDoNome(v, nome);
      let opcoes = k ? [k] : [...new Set(candidatos.map((c) => ingredienteDoNome(v, c)).filter((c): c is string => !!c))];
      if (!opcoes.length) opcoes = [`fora:${chave(nome)}`];
      return { ...base, tipo: 'ingrediente', opcoes, nome: k ? v.nomeDe.get(k)! : nome, duvida: duvida || opcoes.length > 1 };
    };
    if (respondido && x!.v === 'nada') return { ...base, tipo: 'nada', opcoes: [], nome: 'não é ingrediente', duvida: false };
    if (respondido && x!.v === 'outro') return lido(x!.nome.trim(), [], false);
    if (e.tipo === 'vazio') return { ...base, tipo: 'nada', opcoes: [], nome: 'não é ingrediente', duvida: false };
    if (!e.leu) return { ...base, tipo: 'sem-leitura', opcoes: [], nome: 'não deu para ver', duvida: !respondido };
    const c = certezaDa(e);
    return lido(e.leu, e.candidatos, !respondido && (c === 'baixa' || c === 'sem'));
  });
}

/** O que o Farol viu, para comparar com as fichas: os ingredientes que se veem, sem o pão (BA-7), sem repetir. */
export type Visto = { opcoes: string[]; nome: string };

export function vistosDosPassos(passos: PassoLido[], v: Vocabulario): Visto[] {
  const saida: Visto[] = [];
  const ja = new Set<string>();
  for (const p of passos) {
    if (p.tipo !== 'ingrediente') continue;
    const opcoes = p.opcoes.filter((o) => !v.naoSeVe.has(o));
    if (!opcoes.length) continue;
    const k = opcoes.join('|');
    if (ja.has(k)) continue;
    ja.add(k);
    saida.push({ opcoes, nome: p.nome });
  }
  return saida;
}

// ───────────────────────── o que bate ─────────────────────────

export type Comparacao = {
  /** Visto e não esperado. */
  sobra: Array<{ k: string; nome: string }>;
  /** Esperado e não visto. */
  falta: string[];
  dif: number;
  bate: boolean;
};

export function comparar(vistos: Visto[], esperado: Set<string>): Comparacao {
  const cobertos = new Set<string>();
  const sobra: Comparacao['sobra'] = [];
  for (const x of vistos) {
    const hit = x.opcoes.find((o) => esperado.has(o) && !cobertos.has(o)) ?? x.opcoes.find((o) => esperado.has(o));
    if (hit) cobertos.add(hit);
    else if (!sobra.some((s) => s.k === x.opcoes[0])) sobra.push({ k: x.opcoes[0]!, nome: x.nome });
  }
  const falta = [...esperado].filter((k) => !cobertos.has(k));
  return { sobra, falta, dif: sobra.length + falta.length, bate: sobra.length === 0 && falta.length === 0 };
}

/** O que só se vê de cima: nem o pão (vai pela ficha, BA-7), nem o que não se vê. */
const seVe = (v: Vocabulario, k: string) => !ehPaoK(k) && !v.naoSeVe.has(k);

/** O ingrediente de uma escolha do item ("Sem cebola", "+ 2x Bacon", "Adicional ovo"). Nulo = não é um ingrediente. */
export function ingredienteDaEscolha(v: Vocabulario, nome: string, tipo: 'adicionar' | 'remover', dentro: string[] | null): string | null {
  let k = chave(nome).replace(/^\d+\s*x\s+/, '');
  k =
    tipo === 'remover'
      ? k.replace(/^(?:sem|tirar|tira|retirar|s)\s+/, '')
      : k.replace(/^(?:adicional|adicionar|add|extra|mais|acrescentar)\s+/, '').replace(/\s+(?:extra|adicional)$/, '');
  if (!k) return null;
  if (v.nomeDe.has(k)) return k;
  const outro = v.outrosNomes[k];
  if (outro && v.nomeDe.has(chave(outro))) return chave(outro);
  // "Sem molho" na ficha com "Molho da casa": o único da lista que começa assim (ou que o nome começa)
  const candidatos = (dentro ?? [...v.nomeDe.keys()]).filter((x) => x.startsWith(`${k} `) || k.startsWith(`${x} `));
  return candidatos.length === 1 ? candidatos[0]! : null;
}

/** O produto da base de um item do pedido: pelo id (as fichas do Regem), pelo nome, ou — no combo — pelo lanche escolhido. */
export function produtoDoItem(v: Vocabulario, item: ItemAbertoNoKds): { nome: string; pelaEscolha: number | null } | null {
  const porId = item.produtoId ? v.produtoPorId.get(item.produtoId) : undefined;
  if (porId) return { nome: porId, pelaEscolha: null };
  const porNome = v.produtoPorChave.get(chave(item.descricao));
  if (porNome) return { nome: porNome, pelaEscolha: null };
  const j = item.escolhas.findIndex((e) => e.tipo === 'adicionar' && v.produtoPorChave.has(chave(e.nome)));
  return j >= 0 ? { nome: v.produtoPorChave.get(chave(item.escolhas[j]!.nome))!, pelaEscolha: j } : null;
}

export type ItemAvaliado = {
  item: ItemAbertoNoKds;
  indice: number;
  /** O produto da base, com ficha. Nulo = o item não tem ficha na base: nunca bate. */
  produto: string | null;
  /** O lanche da família (o nome da ficha): o "lanche: Numero 13" do "TRIO 13". */
  lanche: string | null;
  esperado: Set<string>;
  /** O que o cliente mandou tirar (chaves da ficha) e o que pediu a mais. */
  sem: string[];
  com: string[];
  /** Nulo: sem ficha, ou tirado do pedido. */
  c: Comparacao | null;
};

/** O que a ficha do produto pede de cima, sem escolha nenhuma. */
export function esperadoDoProduto(v: Vocabulario, produto: string): Set<string> {
  const lanche = v.lancheDe.get(chave(produto)) ?? produto;
  const ficha = v.fichaDe.get(chave(produto)) ?? v.fichaDe.get(chave(lanche)) ?? [];
  return new Set(ficha.filter((k) => seVe(v, k)));
}

export function avaliarItem(v: Vocabulario, item: ItemAbertoNoKds, indice: number, vistos: Visto[]): ItemAvaliado {
  const achado = produtoDoItem(v, item);
  if (!achado) return { item, indice, produto: null, lanche: null, esperado: new Set(), sem: [], com: [], c: null };
  const produto = achado.nome;
  const lanche = v.lancheDe.get(chave(produto)) ?? produto;
  const ficha = v.fichaDe.get(chave(produto)) ?? v.fichaDe.get(chave(lanche)) ?? [];
  const esperado = new Set(ficha.filter((k) => seVe(v, k)));
  const sem: string[] = [];
  const com: string[] = [];
  item.escolhas.forEach((e, j) => {
    if (j === achado.pelaEscolha) return;
    if (e.tipo === 'remover') {
      const k = ingredienteDaEscolha(v, e.nome, 'remover', ficha);
      if (k && ficha.includes(k) && !sem.includes(k)) {
        sem.push(k);
        esperado.delete(k);
      }
    } else {
      const k = ingredienteDaEscolha(v, e.nome, 'adicionar', null);
      if (k && seVe(v, k) && !com.includes(k)) {
        com.push(k);
        esperado.add(k);
      }
    }
  });
  return { item, indice, produto, lanche, esperado, sem, com, c: item.removido ? null : comparar(vistos, esperado) };
}

export type PedidoAvaliado = {
  pedido: PedidoAbertoNoKds;
  itens: ItemAvaliado[];
  /** Os itens que batem. */
  batem: ItemAvaliado[];
  /** O item mais perto do que o Farol viu (o que vale na escolha do pedido que não bate). */
  perto: ItemAvaliado | null;
  bate: boolean;
  dif: number;
};

export function avaliarPedido(v: Vocabulario, pedido: PedidoAbertoNoKds, vistos: Visto[]): PedidoAvaliado {
  const itens = pedido.itens.map((it, j) => avaliarItem(v, it, j, vistos));
  const vivos = itens.filter((x) => x.c);
  const batem = vivos.filter((x) => x.c!.bate);
  const perto = [...vivos].sort((a, b) => a.c!.dif - b.c!.dif)[0] ?? null;
  return { pedido, itens, batem, perto, bate: batem.length > 0, dif: perto?.c?.dif ?? Number.POSITIVE_INFINITY };
}

/** O lanche confirmado: de um pedido (com o item), ou escolhido fora da lista do KDS. */
export type Alvo = {
  pedido: PedidoAbertoNoKds | null;
  item: ItemAvaliado | null;
  /** O produto que vai na conferência: o lanche da família, quando ele é um produto com ficha. */
  produto: string;
  /** O nome do item no pedido, quando é outro produto da mesma família ("TRIO 13"). */
  doItem: string | null;
  esperado: Set<string>;
};

/** O que a pessoa escolheu: "É este" (o pedido, ou o item quando o pedido tem mais de um lanche), ou um lanche fora da lista. */
export type EscolhaNoKds = { pedidoId: string; item: number | null } | { fora: string } | null;

export type ResultadoDoKds = {
  /** Os que batem primeiro; depois, os mais perto. */
  avaliados: PedidoAvaliado[];
  /** Quantos pedidos batem. */
  pedidosQueBatem: number;
  /** Os pares (pedido, lanche) que batem: mais de um = a pessoa escolhe (BA-1, BA-10). */
  paresQueBatem: number;
  /** Os pares que batem estão todos num pedido só (dois lanches do mesmo pedido). */
  mesmoPedido: boolean;
  alvo: Alvo | null;
  manual: boolean;
};

function alvoDoItem(v: Vocabulario, pedido: PedidoAbertoNoKds, x: ItemAvaliado): Alvo | null {
  if (!x.produto || !x.lanche) return null;
  const produto = v.produtoPorChave.get(chave(x.lanche)) ?? x.produto;
  return { pedido, item: x, produto, doItem: chave(x.produto) !== chave(produto) ? x.produto : null, esperado: x.esperado };
}

export function resultadoDoKds(v: Vocabulario, pedidos: PedidoAbertoNoKds[], vistos: Visto[], escolha: EscolhaNoKds): ResultadoDoKds {
  const avaliados = pedidos.map((p) => avaliarPedido(v, p, vistos));
  // um par por pedido e lanche: dois "Numero 08" no mesmo pedido são um lanche só; o Numero 10 e o 01 (BA-10), dois
  const pares = new Map<string, { pa: PedidoAvaliado; x: ItemAvaliado }>();
  for (const pa of avaliados) for (const x of pa.batem) if (x.lanche) pares.set(`${pa.pedido.id}|${chave(x.lanche)}`, pares.get(`${pa.pedido.id}|${chave(x.lanche)}`) ?? { pa, x });
  const pedidosQueBatem = avaliados.filter((a) => a.bate).length;
  const ordem = avaliados
    .map((a, j) => ({ a, j }))
    .sort((p, q) => Number(q.a.bate) - Number(p.a.bate) || p.a.dif - q.a.dif || p.j - q.j)
    .map((p) => p.a);
  let alvo: Alvo | null = null;
  let manual = false;
  if (escolha && 'fora' in escolha) {
    const produto = v.produtoPorChave.get(chave(escolha.fora));
    if (produto) {
      const lanche = v.lancheDe.get(chave(produto)) ?? produto;
      const p = v.produtoPorChave.get(chave(lanche)) ?? produto;
      alvo = { pedido: null, item: null, produto: p, doItem: null, esperado: esperadoDoProduto(v, produto) };
      manual = true;
    }
  } else if (escolha) {
    const pa = avaliados.find((a) => a.pedido.id === escolha.pedidoId);
    const x = pa ? (escolha.item !== null ? (pa.itens[escolha.item] ?? null) : (pa.batem[0] ?? pa.perto)) : null;
    if (pa && x) {
      alvo = alvoDoItem(v, pa.pedido, x);
      manual = !!alvo;
    }
  }
  if (!alvo && pares.size === 1) {
    const [{ pa, x }] = [...pares.values()] as [{ pa: PedidoAvaliado; x: ItemAvaliado }];
    alvo = alvoDoItem(v, pa.pedido, x);
  }
  const pedidosDosPares = new Set([...pares.values()].map((p) => p.pa.pedido.id));
  return { avaliados: ordem, pedidosQueBatem, paresQueBatem: pares.size, mesmoPedido: pares.size > 1 && pedidosDosPares.size === 1, alvo, manual };
}

/** Sem a fila: os lanches das fichas mais perto do que o Farol viu (o protótipo mostra os 2). */
export function maisPertoPelasFichas(v: Vocabulario, vistos: Visto[], quantos = 2): Array<{ lanche: string; c: Comparacao }> {
  return v.lanches
    .map((lanche, j) => ({ lanche, j, c: comparar(vistos, esperadoDoProduto(v, lanche)) }))
    .sort((a, b) => a.c.dif - b.c.dif || a.j - b.j)
    .slice(0, quantos)
    .map(({ lanche, c }) => ({ lanche, c }));
}

// ───────────────────────── o "Certo" de um toque ─────────────────────────

/** O pão da ficha do lanche confirmado (BA-7): o primeiro pão da ficha, pelo nome das fichas. */
export function paoDaFicha(v: Vocabulario, produto: string): string | null {
  const lanche = v.lancheDe.get(chave(produto)) ?? produto;
  const ficha = v.fichaDe.get(chave(produto)) ?? v.fichaDe.get(chave(lanche)) ?? [];
  const k = ficha.find(ehPaoK);
  return k ? (v.nomeDe.get(k) ?? null) : null;
}

const certoOuOutro = (e: EtapaDoLanche, nome: string): RespostaDoPasso =>
  e.candidatos.length === 1 && chave(e.candidatos[0]!) === chave(nome) ? { v: 'certo', nome: '' } : { v: 'outro', nome };

/**
 * As respostas do "Certo": o que a pessoa já respondeu fica; cada passo sem resposta vai como o Farol leu — o
 * ingrediente que o lanche confirmado espera, quando a leitura ficou entre nomes; o "não é ingrediente" do juiz, como
 * "não era". O passo sem leitura, e o que ficou entre nomes que o lanche não decide, ficam sem resposta (não ensinam).
 * O pão vai pela ficha do lanche (BA-7); sem pão na ficha, o das peças.
 */
export function respostasDoCerto(
  etapas: EtapaDoLanche[],
  r: RespostasPorPasso,
  passos: PassoLido[],
  alvo: Pick<Alvo, 'produto' | 'esperado'>,
  v: Vocabulario,
  paoLido: string | null,
): { r: RespostasPorPasso; pao: string | null; passos: number } {
  const novo: RespostasPorPasso = { pao: { ...r.pao }, passos: { ...r.passos } };
  const pao = paoDaFicha(v, alvo.produto);
  if (!r.pao.v) {
    if (pao) novo.pao = paoLido && chave(paoLido) === chave(pao) ? { v: 'certo', nome: '' } : { v: 'outro', nome: pao };
    else if (paoLido) novo.pao = { v: 'certo', nome: '' };
  }
  for (const p of passos) {
    if (p.respondido) continue;
    const e = p.etapa;
    if (p.tipo === 'nada') novo.passos[p.i] = { v: 'nada', nome: '' };
    else if (p.tipo === 'pao') novo.passos[p.i] = pao ? certoOuOutro(e, pao) : { v: 'certo', nome: '' };
    else if (p.tipo === 'ingrediente') {
      const k = p.opcoes.find((o) => alvo.esperado.has(o)) ?? (p.opcoes.length === 1 ? p.opcoes[0]! : null);
      if (!k) continue;
      // o nome fora das fichas vai como foi lido (a API faz dele uma sugestão para as fichas)
      novo.passos[p.i] = k.startsWith('fora:') ? { v: 'certo', nome: '' } : certoOuOutro(e, v.nomeDe.get(k)!);
    }
  }
  const respondidos = passos.filter((p) => respondida(novo.passos[p.i])).length;
  // o pão conta quando vai na conferência: com o começo das peças lido (é nele que o pão ensina)
  const paoVai = !!novo.pao.v && comecos(etapas).length > 0 ? (novo.pao.v === 'certo' ? paoLido : novo.pao.nome.trim() || null) : null;
  return { r: novo, pao: paoVai, passos: respondidos };
}

// ───────────────────────── o treino automático (B3) ─────────────────────────

/**
 * B3-3: o Farol precisa ter visto ao menos esta parte dos ingredientes (de cima) da ficha do lanche. O lanche "cheio",
 * como o Numero 08, cabe em quase toda leitura: sem a parte mínima, ele engole a leitura errada de outro lanche (a prova
 * de 16/12/2026).
 */
export const PARTE_DA_FICHA = 0.4;
/** B3-3: o passo com a nota do juiz abaixo desta está em dúvida — a mesma da API (`NOTA_DE_DUVIDA`) e da prova de 16/12. */
export const NOTA_SEM_DUVIDA = 0.55;
/** B3-5: 1 em cada 20 dos que passam na regra fica para a pessoa, com o pedido marcado (o sorteio pelo lanche). */
export const AUDITORIA_UM_EM = 20;
/**
 * ERR-185: acima desta chance de a leitura caber por acaso num dos pedidos olhados, o lanche fica para a pessoa. A leitura
 * pobre ("blend e queijo") serve em um de cada três lanches da noite: achar UM pedido em que ela cabe não prova nada. Nas
 * noites reais de 21 e 22/12/2026, a regra sem isto (e com os pedidos abertos) confirmava 17 lanches — e 16 com os itens
 * EMBARALHADOS entre os pedidos: quase tudo era coincidência. Com os prontos logo depois e este teto, 18 contra 2,6.
 */
export const CHANCE_DE_COINCIDENCIA = 0.2;

/**
 * Por que o lanche ficou para a pessoa (o porquê que a lista mostra): `sem_video` = não é lido por passos com os
 * recortes; `nenhum_pronto` = nenhum pedido ficou pronto no KDS logo depois dele (ERR-185); `nenhum_cabe` = o que o Farol
 * viu não cabe em nenhum lanche desses pedidos; `mais_de_um` = cabe em mais de um par (pedido, lanche — BA-10);
 * `item_sem_ficha` = um desses pedidos tem um item que o Farol não sabe qual lanche é (o combo sem o sanduíche achado: pode
 * ser ele); `sem_leitura` = um passo ficou sem leitura; `duvida` = o juiz teve dúvida num passo; `pouco_visto` = menos de
 * 40% da ficha visto; `coincidencia` = o que ele viu serve em lanches demais da noite (ERR-185).
 */
export type MotivoParaVoce =
  | 'sem_video'
  | 'nenhum_pronto'
  | 'nenhum_cabe'
  | 'mais_de_um'
  | 'item_sem_ficha'
  | 'sem_leitura'
  | 'duvida'
  | 'pouco_visto'
  | 'coincidencia';

/** B3: um combo da base e os produtos que ele leva, pelos nomes da base (o "Dois Mr 02" leva o "Numero 02"). */
export type ComboDaBase = { id: string; nome: string; leva: string[] };
/** B3: um produto da base pelo id e pelo nome (o que não passa pela cozinha: a lata de refrigerante). */
export type ProdutoDaBase = { id: string; nome: string };

/** O item da fila do treino automático: o item que deu origem (o índice no pedido do KDS) e o nome dele. */
type ItemDoTreino = ItemAbertoNoKds & { origem: number; doCombo: string | null };

/**
 * B3: os lanches de cada item aberto, para o treino automático (a prova com a noite real de 16/12/2026). O item que a regra
 * liga a um produto pelo id ou pelo nome fica como está. O combo vira um item por sanduíche: pela composição do combo na
 * base (o "Dois Mr 02" leva o "Numero 02") e pelas opções escolhidas ("Numero 07 - Bacon" = o "Numero 07"; cada
 * sanduíche do combo é um lanche). O produto que a base diz que não passa pela cozinha (a lata) não é lanche nenhum. O
 * item que não se liga a produto nenhum fica `incerto`: pode ser qualquer lanche, e segura o "sozinho" (o "qualquer um"
 * da prova). O item tirado do pedido não entra.
 */
export function filaDoTreino(
  v: Vocabulario,
  pedidos: PedidoAbertoNoKds[],
  combos: ComboDaBase[],
  foraDaCozinha: ProdutoDaBase[] = [],
): { pedidos: Array<Omit<PedidoAbertoNoKds, 'itens'> & { itens: ItemDoTreino[] }>; incertos: Array<{ id: string; numero: number | null }> } {
  const porId = new Map(combos.map((c) => [c.id, c]));
  const porNome = new Map(combos.map((c) => [chave(c.nome), c]));
  const foraId = new Set(foraDaCozinha.map((p) => p.id));
  const foraNome = new Set(foraDaCozinha.map((p) => chave(p.nome)));
  // "Numero 07 - Bacon": o nome antes do " - " é o do produto (o resto, o apelido da opção)
  const produtoDoNome = (nome: string) => v.produtoPorChave.get(chave(nome)) ?? v.produtoPorChave.get(chave(nome.split(/\s+-\s+/)[0]!)) ?? null;
  const incertos = new Map<string, number | null>();
  const fila = pedidos.map((pedido) => ({
    ...pedido,
    itens: pedido.itens.flatMap((it, origem): ItemDoTreino[] => {
      if (it.removido) return [];
      const achado = produtoDoItem(v, it);
      if (achado && achado.pelaEscolha === null) return [{ ...it, origem, doCombo: null }];
      const combo = (it.produtoId ? porId.get(it.produtoId) : undefined) ?? porNome.get(chave(it.descricao));
      const pelaComposicao = (combo?.leva ?? []).map((n) => v.produtoPorChave.get(chave(n)) ?? null);
      const pelasOpcoes = it.escolhas.map((e) => (e.tipo === 'adicionar' ? produtoDoNome(e.nome) : null));
      const sanduiches = [...new Set([...pelaComposicao, ...pelasOpcoes].filter((n): n is string => !!n))];
      if (!sanduiches.length) {
        const naCozinha = !((it.produtoId && foraId.has(it.produtoId)) || foraNome.has(chave(it.descricao)));
        if (naCozinha) incertos.set(pedido.id, pedido.numero);
        return [];
      }
      // as outras escolhas (o adicional do combo) valem para cada sanduíche dele
      const resto = it.escolhas.filter((e, j) => !pelasOpcoes[j]);
      return sanduiches.map((s) => ({ ...it, produtoId: null, descricao: s, escolhas: resto, origem, doCombo: it.descricao }));
    }),
  }));
  return { pedidos: fila, incertos: [...incertos].map(([id, numero]) => ({ id, numero })) };
}

/** O lanche que a regra achou, como fica guardado: o pedido, o item, o lanche e a parte da ficha vista (0 a 1). */
export type AlvoDoTreino = { pedidoId: string; numero: number | null; item: number; produto: string; doItem: string | null; parte: number };

/**
 * ERR-185: quanto a leitura prova. `serveEm` = a parte dos lanches pedidos na noite em que ela cabe (0 a 1); `olhados` =
 * quantos lanches havia nos pedidos que a regra olhou; `chance` = a de ela caber em ao menos um deles por acaso.
 */
export type Coincidencia = { serveEm: number; olhados: number; chance: number };

export type DecisaoDoTreino =
  | { decisao: 'sem_ingrediente' }
  | {
      decisao: 'para_voce';
      motivo: MotivoParaVoce;
      pares: number;
      /** Os números dos pedidos que batem ("dois pedidos batem: 53 e 54"), na ordem da fila; sem repetir. */
      numeros: Array<number | null>;
      /** O passo da dúvida ou sem leitura, contado de 1 como a gaveta ("Passo 3 de 7"). */
      passo: number | null;
      alvo: AlvoDoTreino | null;
      coincidencia?: Coincidencia;
    }
  | { decisao: 'sozinho' | 'auditoria'; pares: 1; alvo: AlvoDoTreino; conferencia: ConferenciaPorEtapa; coincidencia?: Coincidencia };

export type LancheDoTreino = DoLanche &
  Pick<LancheParaConferir, 'id' | 'etapas' | 'pecas' | 'porPassos'> & {
    /** Os combos da base (o que cada um leva): sem eles, o combo sem o sanduíche nas opções fica incerto. */
    combos?: ComboDaBase[];
    /** Os produtos da base que não passam pela cozinha: sem eles, a lata aberta no KDS fica incerta. */
    foraDaCozinha?: ProdutoDaBase[];
  };

/** O passo que segura o treino automático: o "?" da tela (também o sem leitura), ou o ingrediente e o pão com nota abaixo de 0,55. */
// (sem a nota, o passo já está em dúvida pela tela: `certezaDa` dá "sem")
const segura = (p: PassoLido) => p.duvida || ((p.tipo === 'ingrediente' || p.tipo === 'pao') && p.etapa.nota! < NOTA_SEM_DUVIDA);

/**
 * B3: o que o Farol faz sozinho com um lanche, pelos pedidos que ficaram prontos no KDS logo depois de ele fechar (quem
 * chama escolhe os pedidos e confere se a fila vale — ERR-185). O item CABE quando tudo o que o Farol viu está na ficha
 * dele (sem o que o cliente tirou, com o que pediu a mais); um par por pedido e lanche, como no "Certo" — o combo, um par
 * por sanduíche (`filaDoTreino`). Vai sozinho só com um par só, nenhum item que não se sabe qual lanche é, nenhum passo em
 * dúvida ou sem leitura e 40% da ficha visto; 1 em 20 desses fica para a pessoa (`auditoria`). O lanche só com o pão
 * (nenhum passo além do começo) é `sem_ingrediente`. O corpo é o do "Certo" da B1, sem resposta de ninguém.
 *
 * O `sozinho` e a `auditoria` daqui ainda passam por `semCoincidencia`, com os pedidos da noite: é ela que dá a última
 * palavra.
 */
export function treinoAutomatico(d: LancheDoTreino, pedidos: PedidoAbertoNoKds[]): DecisaoDoTreino {
  const paraVoce = (motivo: MotivoParaVoce, pares = 0, alvo: AlvoDoTreino | null = null, numeros: Array<number | null> = [], passo: number | null = null) =>
    ({ decisao: 'para_voce', motivo, pares, numeros, passo, alvo }) as const;
  if (!d.porPassos) return paraVoce('sem_video');
  const conf = conferiveis(d.etapas);
  // só o começo (o pão): nada além dele para ver — o "sem ingrediente" da prova de 16/12, não o "sem vídeo"
  if (!conf.length) return { decisao: 'sem_ingrediente' };
  if (!conf.some((i) => !!d.etapas[i]!.quadroId)) return paraVoce('sem_video');
  const v = vocabularioDo(d);
  const passos = passosLidos(d.etapas, semRespostas(), v);
  const vistos = vistosDosPassos(passos, v);
  if (!vistos.length) return { decisao: 'sem_ingrediente' };
  if (!pedidos.length) return paraVoce('nenhum_pronto');
  const fila = filaDoTreino(v, pedidos, d.combos ?? [], d.foraDaCozinha ?? []);
  type Par = { pedido: (typeof fila.pedidos)[number]; x: ItemAvaliado };
  const pares = new Map<string, Par>();
  for (const pedido of fila.pedidos) {
    pedido.itens.forEach((it, j) => {
      const x = avaliarItem(v, it, j, vistos);
      // a ficha sem nada que se veja sobra tudo o que foi visto
      if (!x.c || x.c.sobra.length) return;
      const k = `${pedido.id}|${chave(x.lanche!)}`;
      if (!pares.has(k)) pares.set(k, { pedido, x });
    });
  }
  const numeros = [...new Map([...pares.values()].map(({ pedido }) => [pedido.id, pedido.numero])).values()];
  if (pares.size > 1) return paraVoce('mais_de_um', pares.size, null, numeros);
  const um = [...pares.values()][0] as Par | undefined;
  const alvoDe = ({ pedido, x }: Par): AlvoDoTreino => {
    const certo = alvoDoItem(v, pedido as PedidoAbertoNoKds, x)!;
    const it = x.item as ItemDoTreino;
    return {
      pedidoId: pedido.id,
      numero: pedido.numero,
      // o item do pedido no KDS (o combo inteiro), não o sanduíche que saiu dele
      item: it.origem,
      produto: certo.produto,
      doItem: it.doCombo ?? certo.doItem,
      parte: Math.round(((x.esperado.size - x.c!.falta.length) / x.esperado.size) * 100) / 100,
    };
  };
  if (fila.incertos.length) {
    // pode ser o item que não se sabe qual lanche é: os números deles junto
    const todos = [...new Map([...(um ? [[um.pedido.id, um.pedido.numero] as const] : []), ...fila.incertos.map((p) => [p.id, p.numero] as const)]).values()];
    return paraVoce('item_sem_ficha', pares.size, um ? alvoDe(um) : null, todos);
  }
  if (!um) return paraVoce('nenhum_cabe');
  const { pedido, x } = um;
  const certo = alvoDoItem(v, pedido as PedidoAbertoNoKds, x)!;
  const alvo = alvoDe(um);
  // a conta sem arredondar (o alvo guarda com duas casas): 0,395 não passa nos 40%
  const parte = (x.esperado.size - x.c!.falta.length) / x.esperado.size;
  const k = passos.findIndex(segura);
  if (k >= 0) return paraVoce(passos[k]!.tipo === 'sem-leitura' ? 'sem_leitura' : 'duvida', 1, alvo, numeros, k + 1);
  if (parte < PARTE_DA_FICHA) return paraVoce('pouco_visto', 1, alvo, numeros);
  const paoLido = paoPelasPecas(d.pecas, d.ingredientes.filter(ehPao));
  const { r } = respostasDoCerto(d.etapas, semRespostas(), passos, certo, v, paoLido);
  const conferencia = corpoPorPasso(d.etapas, r, paoLido, certo.produto, {}, {});
  return { decisao: fnv1a(d.id) % AUDITORIA_UM_EM === 0 ? 'auditoria' : 'sozinho', pares: 1, alvo, conferencia };
}

/**
 * ERR-185: a chance de a leitura do lanche caber por ACASO num dos pedidos olhados. `noite` = os pedidos da noite toda (os
 * olhados estão entre eles). Conta os lanches como a fila do treino os vê: o combo, um por sanduíche; a bebida e o item que
 * não se sabe qual lanche é, fora. Sem lanche nenhum na noite não há o que comparar: a chance é inteira.
 */
export function coincidenciaDoLanche(d: LancheDoTreino, olhados: PedidoAbertoNoKds[], noite: PedidoAbertoNoKds[]): Coincidencia {
  const v = vocabularioDo(d);
  const vistos = vistosDosPassos(passosLidos(d.etapas, semRespostas(), v), v);
  const lanches = (pedidos: PedidoAbertoNoKds[]) => filaDoTreino(v, pedidos, d.combos ?? [], d.foraDaCozinha ?? []).pedidos.flatMap((p) => p.itens);
  const daNoite = lanches(noite);
  const cabem = daNoite.filter((it, j) => {
    const { c } = avaliarItem(v, it, j, vistos);
    return !!c && c.sobra.length === 0;
  }).length;
  const quantos = lanches(olhados).length;
  const serveEm = daNoite.length ? cabem / daNoite.length : 1;
  return { serveEm, olhados: quantos, chance: 1 - (1 - serveEm) ** quantos };
}

/**
 * ERR-185: a última palavra sobre o que passou na regra. O lanche cuja leitura serve em tantos lanches da noite que caber
 * num dos olhados pode ser acaso fica para a pessoa (`coincidencia`), com o lanche que a regra achou; os outros seguem como
 * estavam, com a conta guardada.
 */
export function semCoincidencia(d: LancheDoTreino, r: DecisaoDoTreino, olhados: PedidoAbertoNoKds[], noite: PedidoAbertoNoKds[]): DecisaoDoTreino {
  if (r.decisao !== 'sozinho' && r.decisao !== 'auditoria') return r;
  const coincidencia = coincidenciaDoLanche(d, olhados, noite);
  if (coincidencia.chance <= CHANCE_DE_COINCIDENCIA) return { ...r, coincidencia };
  return { decisao: 'para_voce', motivo: 'coincidencia', pares: 1, numeros: [r.alvo.numero], passo: null, alvo: r.alvo, coincidencia };
}
