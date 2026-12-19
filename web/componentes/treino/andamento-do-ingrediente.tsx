// =====================================================================
// A cor e o andamento de um ingrediente, na lista e na gaveta (B2)
// =====================================================================
// O protótipo aprovado pelo dono em 17/12/2026 (`mockups/farol-bancada-pintada.html`,
// "Ingredientes"): a amostra da cor, a etiqueta como ela aparece no vídeo,
// "Exemplos: N de M" com a barra e a linha do reconhecimento. As contas
// moram em `meta-do-ingrediente.ts`.
// =====================================================================

import type { ReguaDaMeta } from '@/lib/api';

import { detalheDoIngrediente, exemplosDaMeta, situacaoDoIngrediente, type AndamentoDoIngrediente } from './meta-do-ingrediente';
import type { Cor } from './regra-da-bancada';

/** O quadradinho da cor; sem cor (não se vê, o pão), o tracejado. */
export function AmostraDaCor({ cor, tamanho = 'normal' }: { cor: Cor | null; tamanho?: 'normal' | 'grande' }) {
  const lado = tamanho === 'grande' ? 'h-[22px] w-[22px]' : 'h-[14px] w-[14px]';
  return cor ? (
    <span className={`${lado} inline-block shrink-0 rounded-[4px] shadow-[inset_0_0_0_1px_rgb(0_0_0/.25)]`} style={{ backgroundColor: cor.c }} aria-hidden />
  ) : (
    <span className={`${lado} inline-block shrink-0 rounded-[4px] border border-dashed border-farol-borda-forte`} aria-hidden />
  );
}

/** O nome como a etiqueta dele aparece no vídeo. */
export function EtiquetaDaCor({ nome, cor, tracejada = false }: { nome: string; cor: Cor; tracejada?: boolean }) {
  return (
    <span
      className={`inline-block max-w-full break-words rounded-md border-2 px-[7px] py-0.5 text-xs font-semibold leading-[1.3] ${tracejada ? 'border-dashed' : 'border-transparent'}`}
      style={{ backgroundColor: cor.c, color: cor.t, ...(tracejada ? { borderColor: cor.t } : {}) }}
      data-etiqueta-da-cor
    >
      {nome}
    </span>
  );
}

/** "Exemplos: 64 de 100", a barra e a linha do reconhecimento. */
export function AndamentoDaMeta({ a, regua }: { a: AndamentoDoIngrediente; regua: ReguaDaMeta }) {
  const ex = exemplosDaMeta(a);
  const ok = situacaoDoIngrediente(a, regua).id === 'meta';
  return (
    <span className="flex min-w-0 flex-col gap-1" data-andamento>
      <span className="text-[13px]">
        Exemplos:{' '}
        <b className="font-mono font-semibold" data-exemplos-da-meta>
          {ex.contam} de {ex.meta}
        </b>
        {ex.aoTodo !== null && <small className="text-farol-suave"> ({ex.aoTodo} ao todo)</small>}
      </span>
      <span
        role="img"
        aria-label={`${ex.contam} de ${ex.meta} exemplos`}
        className="relative block h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-farol-realce"
      >
        <i className={`block h-full rounded-full ${ok ? 'bg-farol-ok' : 'bg-farol-marca'}`} style={{ width: `${Math.max(1.5, ex.parte * 100).toFixed(1)}%` }} />
      </span>
      <small className="break-words text-xs text-farol-suave" data-detalhe-da-meta>
        {detalheDoIngrediente(a, regua)}
      </small>
    </span>
  );
}
