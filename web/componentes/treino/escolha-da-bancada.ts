// =====================================================================
// Os pedidos desta bancada: as frases e as contas da tela (migration 069)
// =====================================================================
// O protótipo aprovado pelo dono em 30/12/2026 (`mockups/farol-pedidos-da-bancada.html`,
// decisões PB-1 a PB-9). Aqui só o que é conta, sem React: o resumo da
// escolha ("Segunda a quinta: Montagem balcão e Montagem delivery"), o
// rascunho da gaveta e o tempo de cada pedido até o "Pronto" ("pronto 8 s
// depois"). Os dias seguem a API: 1 = segunda … 7 = domingo.
// =====================================================================

import type { KdsDaBancada, LadoDaBancada } from '@/lib/api';

/** Os dias da semana, na ordem da API: o número, o curto do botão e o nome inteiro (o do leitor de tela e das frases). */
export const DIAS: ReadonlyArray<readonly [number, string, string]> = [
  [1, 'seg', 'segunda'],
  [2, 'ter', 'terça'],
  [3, 'qua', 'quarta'],
  [4, 'qui', 'quinta'],
  [5, 'sex', 'sexta'],
  [6, 'sáb', 'sábado'],
  [7, 'dom', 'domingo'],
];
export const TODOS_OS_DIAS: readonly number[] = DIAS.map((d) => d[0]);

export const LADOS: ReadonlyArray<readonly [LadoDaBancada, string]> = [
  ['todos', 'Todos os pedidos'],
  ['par', 'Só os pares'],
  ['impar', 'Só os ímpares'],
];

/** "a, b e c". */
export function lista(itens: readonly string[]): string {
  if (itens.length <= 1) return itens[0] ?? '';
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

const maiuscula = (s: string) => s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1);
const nomeDoDia = (d: number) => DIAS.find((x) => x[0] === d)?.[2] ?? String(d);

/** Uma linha do resumo: o "quando" em negrito e o resto. */
export type LinhaDoResumo = { quando: string; texto: string };

/**
 * O resumo da escolha, como o cartão e o "Como fica" escrevem: os dias seguidos com os mesmos KDS juntos ("Segunda a
 * quinta: Montagem balcão e Montagem delivery", "Sexta a domingo: só Montagem balcão") e, depois, o lado da tela
 * dividida. A ordem dos KDS é a de `ordem` (a da lista da loja); o que não está nela vem no fim, na ordem da escolha.
 */
export function resumoDaEscolha(escolha: readonly KdsDaBancada[], ordem: readonly string[] = []): LinhaDoResumo[] {
  const posicao = (id: string) => {
    const i = ordem.indexOf(id);
    return i < 0 ? ordem.length + escolha.findIndex((k) => k.kdsId === id) : i;
  };
  const ks = escolha.filter((k) => k.dias.length).sort((a, b) => posicao(a.kdsId) - posicao(b.kdsId));
  if (!ks.length) return [];
  const doDia = TODOS_OS_DIAS.map((d) => ks.filter((k) => k.dias.includes(d)));
  const grupos: Array<{ ks: KdsDaBancada[]; de: number; ate: number }> = [];
  doDia.forEach((daqui, i) => {
    const g = grupos[grupos.length - 1];
    const mesma = (a: KdsDaBancada[], b: KdsDaBancada[]) => a.length === b.length && a.every((k, j) => k.kdsId === b[j]!.kdsId);
    if (g && mesma(g.ks, daqui)) g.ate = i;
    else grupos.push({ ks: daqui, de: i, ate: i });
  });
  const quando = (g: { de: number; ate: number }) => {
    if (g.de === 0 && g.ate === DIAS.length - 1) return 'Todos os dias';
    const de = nomeDoDia(TODOS_OS_DIAS[g.de]!);
    const ate = nomeDoDia(TODOS_OS_DIAS[g.ate]!);
    return maiuscula(g.de === g.ate ? de : g.ate === g.de + 1 ? `${de} e ${ate}` : `${de} a ${ate}`);
  };
  const linhas: LinhaDoResumo[] = grupos.map((g) => ({
    quando: quando(g),
    texto: g.ks.length ? `${g.ks.length === 1 && ks.length > 1 ? 'só ' : ''}${lista(g.ks.map((k) => k.nome))}` : 'nenhum pedido',
  }));
  for (const [lado, nome] of [
    ['impar', 'só os ímpares'],
    ['par', 'só os pares'],
  ] as const) {
    const deste = ks.filter((k) => k.lado === lado);
    if (deste.length) linhas.push({ quando: 'Com a tela dividida', texto: `${nome}${ks.length > 1 ? ` (${lista(deste.map((k) => k.nome))})` : ''}` });
  }
  return linhas;
}

/** A escolha num formato que se compara: sem o nome, dias em ordem, KDS em ordem. */
export function chaveDaEscolha(escolha: ReadonlyArray<Pick<KdsDaBancada, 'kdsId' | 'dias' | 'lado'>>): string {
  return JSON.stringify(
    escolha.map((k) => [k.kdsId, [...k.dias].sort((a, b) => a - b), k.lado] as const).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)),
  );
}

/**
 * "pronto 8 s depois", "pronto 52 s antes", "pronto 1 min 10 s depois", "pronto na hora" — do fim do lanche ao "Pronto"
 * na bancada (`segundos` < 0 = antes).
 */
export function tempoAteOPronto(segundos: number): string {
  if (segundos === 0) return 'pronto na hora em que fechou';
  const s = Math.abs(Math.round(segundos));
  const min = Math.floor(s / 60);
  const resto = s % 60;
  const quanto = min ? `${min} min${resto ? ` ${resto} s` : ''}` : `${resto} s`;
  return `pronto ${quanto} ${segundos < 0 ? 'antes' : 'depois'}`;
}
