// =====================================================================
// O que o treino automático diz de cada lanche (B3)
// =====================================================================
// O protótipo aprovado pelo dono em 17/12/2026 (`mockups/farol-bancada-pintada.html`,
// "Treino automático"): em "Para conferir", cada lanche diz por que o Farol não
// confirmou sozinho ("dois pedidos batem: 53 e 54", "nenhum pedido bate", "teve
// dúvida no passo 3", "conferir o Farol: 1 em 20"); em Conferidos, o confirmado
// sozinho diz que foi o Farol. O porquê vem guardado com a marca
// (`pelo_farol_detalhe`, `api/src/treino-automatico.ts`).
//
// Sem a marca (desligado, ou a API de antes da B3) e na amostra sem a fila,
// a linha fica como sempre foi: o palpite e o motivo da fila.
// =====================================================================

import type { Tom } from '@/componentes/ui/pecas';
import type { AlvoDoFarol, LancheNaFila } from '@/lib/api';

export type ChipDoFarol = { tom: Tom; texto: string };

const EXTENSO = ['nenhum', 'um', 'dois', 'três', 'quatro', 'cinco'];
const quantos = (n: number) => EXTENSO[n] ?? String(n);
const numeroDoPedido = (n: number | null) => (n === null ? 'sem número' : String(n));

/** "53 e 54", "53, 54 e 55". */
function emLista(itens: string[]): string {
  if (itens.length <= 1) return itens.join('');
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

/** "o Farol leu: Numero 07 do Combo da casa (pedido 46)". */
export function textoDoAlvoDoFarol(a: AlvoDoFarol): string {
  return `o Farol leu: ${a.produto}${a.doItem ? ` do ${a.doItem}` : ''}${a.numero !== null ? ` (pedido ${a.numero})` : ''}`;
}

/** Os pedidos com o item que o Farol não sabe qual lanche é: os números sem o do pedido que bate (quando há um). */
function pedidosIncertos(numeros: Array<number | null>, alvo: AlvoDoFarol | null | undefined): Array<number | null> {
  if (!alvo) return numeros;
  const i = numeros.indexOf(alvo.numero);
  return i < 0 ? numeros : [...numeros.slice(0, i), ...numeros.slice(i + 1)];
}

/**
 * Os chips da linha do lanche pelo treino automático. Nulo = sem marca, ou a amostra sem a fila (`sem_fila`): a linha fica
 * como sempre (o palpite e o motivo da fila). `parteDaFicha` e `coincidencia`: as travas dos 40% e dos 20% (as mesmas da
 * API, no cartão).
 */
export function chipsDoFarol(l: Pick<LancheNaFila, 'peloFarol' | 'peloFarolDetalhe'>, parteDaFicha = 0.4, coincidencia = 0.2): ChipDoFarol[] | null {
  const d = l.peloFarolDetalhe ?? {};
  const leu: ChipDoFarol[] = d.alvo ? [{ tom: 'neutro', texto: textoDoAlvoDoFarol(d.alvo) }] : [];
  switch (l.peloFarol) {
    case 'sozinho':
      return [{ tom: 'ok', texto: 'confirmado pelo Farol' }, ...(d.alvo?.numero != null ? [{ tom: 'neutro' as Tom, texto: `pelo pedido ${d.alvo.numero}` }] : [])];
    case 'auditoria':
      return [...leu, { tom: 'vazado', texto: 'conferir o Farol: 1 em 20' }];
    case 'sem_ingrediente':
      return [{ tom: 'neutro', texto: 'nenhum ingrediente visto: era um lanche?' }];
    case 'para_voce':
      break;
    default:
      // `revisto` fica com os chips de quem conferiu (a linha junta "o Farol tinha confirmado"); `sem_fila`, com os de sempre
      return null;
  }
  if (d.problema) return [...leu, { tom: 'atencao', texto: 'a conferência do Farol não passou' }];
  const numeros = d.numeros ?? [];
  switch (d.motivo) {
    case 'sem_video':
      return [{ tom: 'neutro', texto: 'sem o vídeo dos passos: confira pela ficha' }];
    case 'nenhum_pronto':
      return [{ tom: 'atencao', texto: 'nenhum pedido ficou pronto no KDS logo depois dele' }];
    case 'nenhum_cabe':
      return [{ tom: 'atencao', texto: 'nenhum pedido bate' }];
    case 'mais_de_um': {
      // "mais de um" são dois pares ou mais: a regra grava quantos; a marca sem eles conta pelos números — nunca menos de
      // dois (sem isto, a marca sem os pares e com um número só dizia "dois pedidos batem: 19")
      const pares = Math.max(d.pares ?? numeros.length, 2);
      // dois lanches do mesmo pedido batem (o pedido com um Numero 10 e um Numero 01): um número só
      if (numeros.length === 1) return [{ tom: 'atencao', texto: `${quantos(pares)} lanches do pedido ${numeroDoPedido(numeros[0]!)} batem` }];
      return [{ tom: 'atencao', texto: `${quantos(Math.max(numeros.length, 2))} pedidos batem${numeros.length ? `: ${emLista(numeros.map(numeroDoPedido))}` : ''}` }];
    }
    case 'item_sem_ficha': {
      const incertos = pedidosIncertos(numeros, d.alvo).map(numeroDoPedido);
      const texto = incertos.length > 1
        ? `os pedidos ${emLista(incertos)} têm um item que o Farol não sabe qual lanche é`
        : incertos.length === 1
          ? `o pedido ${incertos[0]} tem um item que o Farol não sabe qual lanche é`
          : 'um pedido aberto tem um item que o Farol não sabe qual lanche é';
      return [...leu, { tom: 'atencao', texto }];
    }
    case 'sem_leitura':
      return [...leu, { tom: 'atencao', texto: d.passo ? `o passo ${d.passo} ficou sem leitura` : 'um passo ficou sem leitura' }];
    case 'duvida':
      return [...leu, { tom: 'atencao', texto: d.passo ? `teve dúvida no passo ${d.passo}` : 'teve dúvida num passo' }];
    case 'pouco_visto': {
      // a regra decide pela parte sem arredondar e o alvo guarda duas casas: 0,395 ficou para você e chega 0,40 — a linha
      // nunca diz que viu a parte que pede ("viu 40%… precisa de 40%"), fica um ponto abaixo dela
      const precisa = Math.round(parteDaFicha * 100);
      const viu = d.alvo ? Math.min(Math.round(d.alvo.parte * 100), precisa - 1) : null;
      return [...leu, { tom: 'atencao', texto: `viu ${viu !== null ? `${viu}%` : 'pouco'} da ficha (precisa de ${precisa}%)` }];
    }
    case 'coincidencia': {
      // como no "pouco visto": a chance arredondada nunca diz que é a do limite ("20%… o limite é 20%")
      const limite = Math.round(coincidencia * 100);
      const chance = d.coincidencia ? Math.max(Math.round(d.coincidencia.chance * 100), limite + 1) : null;
      return [...leu, { tom: 'atencao', texto: chance !== null ? `${chance}% de chance de ser coincidência (o limite é ${limite}%)` : 'pode ser coincidência' }];
    }
    default:
      return leu.length ? leu : null;
  }
}

/** O lanche foi confirmado sozinho pelo Farol (também o que alguém conferiu de novo). */
export const confirmadoSozinho = (l: Pick<LancheNaFila, 'peloFarol'>) => l.peloFarol === 'sozinho' || l.peloFarol === 'revisto';

/**
 * "16/12": a data da noite (`AAAA-MM-DD`, a noite vira às 6 h no relógio da loja, pela API) como o cartão a escreve. Qual
 * noite o cartão resume é da API: a mais nova do que chegou depois de ligar — não a noite do instante em que ligaram,
 * que escondia as noites guardadas que sobem logo depois (ERR-181).
 */
export function diaDaNoite(noite: string): string {
  const [, m, d] = noite.split('-');
  return `${d}/${m}`;
}
