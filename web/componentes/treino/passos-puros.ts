// =====================================================================
// A conferência por passos: as contas, sem tela
// =====================================================================
// Saíram de `conferencia-por-passo.tsx` (que as reexporta) para a regra da
// bancada pintada (`regra-da-bancada.ts`) poder ser testada em Node, pela
// API (`api/testes/regra-da-bancada.test.ts`), como a planta: aqui não entra
// React nem caminho com `@/` fora de `import type`.
// =====================================================================

import type { EtapaDoLanche } from '@/lib/api';

import { chaveDoIngrediente } from '../fichas/chave-do-ingrediente';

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
