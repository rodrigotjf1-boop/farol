// =====================================================================
// A meta de cada ingrediente na bancada (B2): a regra, sem tela
// =====================================================================
// O protótipo aprovado pelo dono em 17/12/2026 (`mockups/farol-bancada-pintada.html`,
// "Ingredientes", decisão BA-4). O ingrediente está NA META quando tem os
// exemplos da bancada da meta dele (o padrão é 100) e a leitura o
// reconheceu em 9 de cada 10 dos últimos 50 lanches conferidos com ele.
//
// Na meta, o Farol "não pergunta mais": na conferência por passos, o passo
// lido como ele, com certeza alta e um nome só, deixa de ser cobrado (não
// entra no "Faltam N respostas" e leva a marca "na meta"); 1 em cada 20
// desses passos continua sendo cobrado — o sorteio é pelo lanche e pelo
// passo, sempre igual. Nada vira exemplo sem alguém responder: confirmar
// sozinho é a B3, que nasce desligada.
//
// A API tem a mesma régua (`api/src/cor-e-meta.ts`, `naMeta`): o teste
// `api/testes/cor-e-meta.test.ts` confere as duas lado a lado.
// =====================================================================

// Só caminho relativo fora de `import type`: a regra é testada em Node pela API.
import type { EtapaDoLanche, ReguaDaMeta } from '@/lib/api';

import { chaveDoIngrediente } from '../fichas/chave-do-ingrediente';

import { certezaDa, conferiveis } from './passos-puros';

/** A régua quando a API ainda não a manda: a mesma de `api/src/cor-e-meta.ts`. */
export const REGUA_PADRAO: ReguaDaMeta = { janela: 50, acerto: 45, confereUmEm: 20, metaPadrao: 100 };

export type AndamentoDoIngrediente = {
  visivel: boolean;
  /** Os exemplos da bancada (todos). */
  exemplos: number;
  /** Os exemplos que a meta pede. */
  meta: number;
  /** Nos últimos `janela` lanches conferidos com ele: em quantos estava, e em quantos a leitura o reconheceu. */
  presente: number;
  reconheceu: number;
};

export type SituacaoDoIngrediente = {
  id: 'naove' | 'semex' | 'meta' | 'aprendendo';
  tom: 'neutro' | 'critico' | 'ok' | 'atencao';
  texto: string;
};

/** "9 em 10", da régua. */
const nove = (r: ReguaDaMeta) => `${Math.round((r.acerto / r.janela) * 10)} em 10`;

const reconheceNaJanela = (i: AndamentoDoIngrediente, r: ReguaDaMeta) => i.presente >= r.janela && i.reconheceu >= r.acerto;

export function situacaoDoIngrediente(i: AndamentoDoIngrediente, r: ReguaDaMeta): SituacaoDoIngrediente {
  if (!i.visivel) return { id: 'naove', tom: 'neutro', texto: 'não se vê de cima' };
  if (i.exemplos === 0) return { id: 'semex', tom: 'critico', texto: 'sem exemplo' };
  if (i.exemplos >= i.meta && reconheceNaJanela(i, r)) {
    return { id: 'meta', tom: 'ok', texto: `na meta — não pergunto mais (confiro 1 em ${r.confereUmEm})` };
  }
  return { id: 'aprendendo', tom: 'atencao', texto: 'aprendendo' };
}

/** A linha de baixo do andamento: "reconhece 46 dos últimos 50", "reconhece 12 de 14: falta chegar a 9 em 10". */
export function detalheDoIngrediente(i: AndamentoDoIngrediente, r: ReguaDaMeta): string {
  if (!i.visivel) return 'não entra na meta';
  if (i.exemplos === 0) return 'ganha exemplo quando um lanche com ele for conferido';
  const rec = `reconhece ${i.reconheceu}${i.presente >= r.janela ? ` dos últimos ${r.janela}` : ` de ${i.presente}`}`;
  if (i.exemplos >= i.meta && !reconheceNaJanela(i, r)) return `${rec}: falta chegar a ${nove(r)}`;
  return rec;
}

/** "Exemplos: 100 de 100 (133 ao todo)": o que conta para a meta, e o total quando passa dela. */
export function exemplosDaMeta(i: Pick<AndamentoDoIngrediente, 'exemplos' | 'meta'>): { contam: number; meta: number; aoTodo: number | null; parte: number } {
  const meta = Math.max(1, i.meta);
  return { contam: Math.min(i.exemplos, meta), meta, aoTodo: i.exemplos > meta ? i.exemplos : null, parte: Math.min(1, i.exemplos / meta) };
}

// ───────────────────────── na conferência ─────────────────────────

/** FNV-1a de 32 bits: o mesmo texto dá sempre o mesmo número, em qualquer navegador. */
function hash(texto: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** O passo que, mesmo na meta, continua sendo cobrado: 1 em cada `umEm`, pelo lanche e pelo passo. */
export const sorteadoParaConferir = (lancheId: string, passo: number, umEm: number): boolean => umEm > 0 && hash(`${lancheId}:${passo}`) % umEm === 0;

/**
 * Os passos que a conferência não cobra: lidos como um ingrediente na meta, com certeza alta e um nome só, fora do
 * sorteio. `outrosNomes`: o nome juntado a um ingrediente das fichas conta como ele.
 */
export function passosNaMeta(
  lancheId: string,
  etapas: EtapaDoLanche[],
  naMeta: string[],
  umEm: number,
  outrosNomes: Record<string, string> = {},
): Set<number> {
  const saida = new Set<number>();
  if (!naMeta.length) return saida;
  const chaves = new Set(naMeta.map(chaveDoIngrediente));
  for (const i of conferiveis(etapas)) {
    const e = etapas[i]!;
    if (e.tipo === 'vazio' || !e.leu || certezaDa(e) !== 'alta' || e.candidatos.length > 1) continue;
    const k = chaveDoIngrediente(e.leu);
    const doIngrediente = chaves.has(k) || (outrosNomes[k] !== undefined && chaves.has(chaveDoIngrediente(outrosNomes[k]!)));
    if (!doIngrediente || sorteadoParaConferir(lancheId, i, umEm)) continue;
    saida.add(i);
  }
  return saida;
}
