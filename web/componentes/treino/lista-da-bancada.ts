// =====================================================================
// A lista de quem confere, pela proximidade (PB-8)
// =====================================================================
// O protótipo aprovado pelo dono em 30/12/2026 (`mockups/farol-pedidos-da-bancada.html`,
// "Conferir um lanche"): com a escolha da bancada, a lista começa pelos
// pedidos que ficaram prontos NESTA bancada mais perto do fim do lanche, com
// o tempo escrito, e os outros (os da bancada ao lado, com a tela dividida, e
// os abertos no começo) ficam num "ver os outros". Nada vem marcado só pela
// hora: o destaque continua sendo o que bate com o que o Farol viu, e o que
// bate se decide entre os prontos desta bancada — como a regra do treino
// automático na nuvem (`api/src/treino-automatico.ts`).
//
// Fica fora de `regra-da-bancada.ts` de propósito: aquele arquivo tem uma cópia
// na API, e a lista é só da tela.
// =====================================================================

import type { PedidoAbertoNoKds, PedidosDoLanche, ProntoPerto } from '@/lib/api';

import { avaliarPedido, resultadoDoKds, type EscolhaNoKds, type PedidoAvaliado, type ResultadoDoKds, type Visto, type Vocabulario } from './regra-da-bancada';

/** Os pedidos de um lanche, pela bancada: os prontos aqui (o mais perto primeiro) e os outros, com a hora do pronto quando há. */
export type ListaDaBancada = { aqui: ProntoPerto[]; outros: Array<{ pedido: PedidoAbertoNoKds; pronto: ProntoPerto | null }> };

/**
 * A lista pela bancada. Nulo = a câmera não tem escolha, ou o Regem não disse o caminho dos pedidos: a lista de sempre. Com
 * `aqui` vazio, nenhum pedido ficou pronto nesta bancada por volta do fim do lanche: a tela avisa e mostra os abertos.
 */
export function listaDaBancada(r: PedidosDoLanche): ListaDaBancada | null {
  if (!r.prontos) return null;
  const aqui = r.prontos.filter((p) => p.onde === 'aqui');
  const aoLado = r.prontos.filter((p) => p.onde === 'ao_lado');
  const vistos = new Set([...aqui, ...aoLado].map((p) => p.pedido.id));
  return {
    aqui,
    outros: [...aoLado.map((p) => ({ pedido: p.pedido, pronto: p })), ...r.pedidos.filter((p) => !vistos.has(p.id)).map((pedido) => ({ pedido, pronto: null }))],
  };
}

export type ResultadoNaBancada = ResultadoDoKds & {
  /** Os outros pedidos, avaliados um a um (não contam para "quantos batem"). */
  outros: PedidoAvaliado[];
};

/**
 * O que bate, entre os prontos nesta bancada, na ordem da proximidade (não a do "bate primeiro": o destaque já diz). A
 * escolha de quem confere vale também para um dos outros pedidos: o lanche de um pedido com mais lanches só fica pronto
 * no último, e pode ter vindo da bancada ao lado.
 */
export function resultadoNaBancada(v: Vocabulario, l: ListaDaBancada, vistos: Visto[], escolha: EscolhaNoKds): ResultadoNaBancada {
  const aqui = l.aqui.map((p) => p.pedido);
  const posicao = new Map(aqui.map((p, i) => [p.id, i]));
  const deFora = !!escolha && 'pedidoId' in escolha && !posicao.has(escolha.pedidoId) ? escolha : null;
  const r = resultadoDoKds(v, aqui, vistos, deFora ? null : escolha);
  const avaliados = [...r.avaliados].sort((a, b) => posicao.get(a.pedido.id)! - posicao.get(b.pedido.id)!);
  const outros = l.outros.map((o) => avaliarPedido(v, o.pedido, vistos));
  if (deFora) {
    const pedido = l.outros.find((o) => o.pedido.id === deFora.pedidoId)?.pedido;
    const escolhido = pedido ? resultadoDoKds(v, [pedido], vistos, deFora) : null;
    if (escolhido?.alvo) return { ...r, avaliados, outros, alvo: escolhido.alvo, manual: true };
  }
  return { ...r, avaliados, outros };
}

/** O resultado veio pela bancada (tem os outros pedidos). */
export const ehDaBancada = (r: ResultadoDoKds | ResultadoNaBancada | null): r is ResultadoNaBancada => !!r && 'outros' in r;
