// GERADO por api/scripts/copiar-regra-da-bancada.mjs a partir de web/componentes/treino/passos-puros.ts — não editar aqui.
// Mudou lá: rodar `node api/scripts/copiar-regra-da-bancada.mjs` (o teste copia-da-regra.test.ts reprova a cópia velha).

// =====================================================================
// A conferência por passos: as contas, sem tela
// =====================================================================
// Saíram de `conferencia-por-passo.tsx` (que as reexporta) para a regra da
// bancada pintada (`regra-da-bancada.ts`) poder ser testada em Node, pela
// API (`api/testes/regra-da-bancada.test.ts`), como a planta: aqui não entra
// React nem caminho com `@/` fora de `import type`.
// =====================================================================

import type { ConferenciaPorEtapa, EtapaDoLanche, RespostaDaEtapa } from './tipos.js';

import { chaveDoIngrediente } from '../ingredientes.js';

/** FNV-1a de 32 bits: o mesmo texto dá sempre o mesmo número, em qualquer navegador e na API (os sorteios de 1 em 20). */
export function fnv1a(texto: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** A certeza pela nota do juiz: alta de 0,60 para cima, média de 0,52; abaixo, pouca (a API põe abaixo de 0,55 na dúvida). */
export const NOTA_ALTA = 0.6;
export const NOTA_MEDIA = 0.52;
export type Certeza = 'alta' | 'media' | 'baixa' | 'sem';
export const certezaDa = (e: EtapaDoLanche): Certeza =>
  !e.leu || e.nota === undefined ? 'sem' : e.nota >= NOTA_ALTA ? 'alta' : e.nota >= NOTA_MEDIA ? 'media' : 'baixa';

/** Os passos que a pessoa confere: o passo, o provisório e o vazio (o que o juiz tirou). */
const CONFERIVEIS = new Set(['passo', 'provisorio', 'vazio']);
export const conferiveis = (etapas: EtapaDoLanche[]): number[] => etapas.flatMap((e, i) => (CONFERIVEIS.has(e.tipo ?? '') ? [i] : []));
export const comecos = (etapas: EtapaDoLanche[]): number[] => etapas.flatMap((e, i) => (e.tipo === 'comeco' ? [i] : []));
export const ehPao = (nome: string) => chaveDoIngrediente(nome).startsWith('pao');

export type RespostaDoPasso = { v: 'certo' | 'outro' | 'nada' | null; nome: string };
export type RespostasPorPasso = { pao: { v: 'certo' | 'outro' | null; nome: string }; passos: Record<number, RespostaDoPasso> };
export const semRespostas = (): RespostasPorPasso => ({ pao: { v: null, nome: '' }, passos: {} });

/**
 * Quantas respostas faltam: cada passo sem resposta (ou "era outro" sem o nome) e o pão. `naMeta`: os passos que a
 * conferência não cobra (B2, `passosNaMeta`) — sem resposta, não faltam.
 */
export function faltamPorPasso(etapas: EtapaDoLanche[], r: RespostasPorPasso, naMeta: ReadonlySet<number> = new Set()): number {
  const passos = conferiveis(etapas).filter((i) => {
    const x = r.passos[i];
    if (!x?.v && naMeta.has(i)) return false;
    return !x?.v || (x.v === 'outro' && !x.nome.trim());
  }).length;
  const pao = comecos(etapas).length > 0 && !(r.pao.v === 'certo' || (r.pao.v === 'outro' && r.pao.nome.trim())) ? 1 : 0;
  return passos + pao;
}

/**
 * O pão pelas peças (o protótipo): 3 peças é o pão de dois cortes — o único com a fatia do meio —, quando a loja tem um
 * pão com esse nome; com outro número de peças, o Farol não diz (por cima, ele ainda não separa o de 1 corte do
 * brioche) e pergunta.
 */
export function paoPelasPecas(pecas: number | null, paes: string[]): string | null {
  if (pecas !== 3) return null;
  // pelo nome sem acento e sem maiúscula (a chave do ingrediente põe no singular: "dois" vira "doi")
  const simples = (n: string) => n.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const doisCortes = paes.filter((n) => /\b(dois|2) cortes?\b/.test(simples(n)));
  return doisCortes.length === 1 ? doisCortes[0]! : null;
}

/** O pão que a resposta diz: o lido (pelas peças) confirmado, ou o que a pessoa escolheu. */
export const paoDaResposta = (r: RespostasPorPasso, paoLido: string | null): string | null =>
  r.pao.v === 'certo' ? paoLido : r.pao.v === 'outro' ? r.pao.nome.trim() || null : null;

/**
 * A conferência POR ETAPA que vai para a API: cada começo (a janela de cada peça) ensina o pão; cada passo, o nome — o
 * "certo" só onde a leitura disse um nome só (senão vai como "outro", com o nome lido); "não era ingrediente" é `nada`.
 * O treino automático (B3) monta o corpo por aqui também, na API.
 */
export function corpoPorPasso(
  etapas: EtapaDoLanche[],
  r: RespostasPorPasso,
  paoLido: string | null,
  produto: string | null,
  faltas: ConferenciaPorEtapa['faltas'],
  aMais: ConferenciaPorEtapa['aMais'],
): ConferenciaPorEtapa {
  const respostas: RespostaDaEtapa[] = etapas.map(() => null);
  const pao = paoDaResposta(r, paoLido);
  if (pao) {
    for (const i of comecos(etapas)) {
      const e = etapas[i]!;
      respostas[i] = e.candidatos.length === 1 && chaveDoIngrediente(e.candidatos[0]!) === chaveDoIngrediente(pao) ? { v: 'certo' } : { v: 'outro', nome: pao };
    }
  }
  for (const i of conferiveis(etapas)) {
    const e = etapas[i]!;
    const x = r.passos[i];
    if (!x?.v) continue;
    if (x.v === 'nada') respostas[i] = { v: 'nada' };
    else if (x.v === 'certo') respostas[i] = e.candidatos.length === 1 ? { v: 'certo' } : e.leu ? { v: 'outro', nome: e.leu } : null;
    else if (x.nome.trim()) respostas[i] = { v: 'outro', nome: x.nome.trim() };
  }
  return { produto, etapas: respostas, faltas, aMais };
}
