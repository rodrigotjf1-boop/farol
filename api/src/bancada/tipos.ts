// =====================================================================
// Os tipos da regra da bancada, do lado da API (B3)
// =====================================================================
// A cópia da regra do console (`regra-da-bancada.ts` e `passos-puros.ts`,
// feita por `api/scripts/copiar-regra-da-bancada.mjs`) importa os tipos
// daqui, no lugar de `web/lib/api.ts`. Os mesmos campos da tela — só os que a
// regra lê —, montados dos tipos da própria API quando ela já os tem.
// =====================================================================

import type { ItemAberto, PedidoAberto } from '../cozinha-guardada.js';
import type { EtapaLida } from '../treino.js';

/** O item de um pedido aberto no KDS (a fila guardada). */
export type ItemAbertoNoKds = ItemAberto;

/** Um pedido aberto no KDS num instante (a fila guardada). */
export type PedidoAbertoNoKds = PedidoAberto;

/** A etapa do lanche como a tela recebe: a lida, com o id do quadro (nulo = sem quadro guardado). */
export type EtapaDoLanche = EtapaLida & { quadroId: string | null };

/** A resposta de uma etapa no corpo da conferência (o mesmo de `POST /v1/treino/lanches/:id/conferencia`). */
export type RespostaDaEtapa = { v: 'certo' | 'outro' | 'nada'; nome?: string | null } | null;

/** O corpo da conferência por etapa: o que `lerConferencia` lê, venha da pessoa ou do treino automático. */
export type ConferenciaPorEtapa = {
  produto: string | null;
  etapas: RespostaDaEtapa[];
  faltas: Record<string, 'cliente' | 'faltou' | 'naoviu'>;
  aMais: Record<string, 'adicional' | 'amais'>;
};

/** O lanche, com o que a regra lê (os mesmos campos de `GET /v1/treino/lanches/:id`). */
export type LancheParaConferir = {
  id: string;
  porPassos: boolean;
  pecas: number | null;
  etapas: EtapaDoLanche[];
  produtos: Array<{ id: string; nome: string }>;
  ingredientes: string[];
  lanchesDoIngrediente: Record<string, { fichas: string[]; adicional: string[] }>;
  familias?: string[][];
  outrosNomes: Record<string, string>;
  naoSeVe: string[];
  cores?: Record<string, string>;
};
