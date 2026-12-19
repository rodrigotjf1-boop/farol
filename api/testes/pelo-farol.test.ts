// O que o treino automático diz de cada lanche no console (B3; `web/componentes/treino/pelo-farol.ts`), sem banco:
//
//   - o confirmado sozinho, o 1 em 20 e o "sem ingrediente" têm os chips do protótipo aprovado em 17/12/2026;
//   - cada porquê do "para você" vira a frase da linha, com os números dos pedidos que a API guardou;
//   - "dois lanches do pedido 19" (um pedido só) não é "dois pedidos batem" — também na marca sem os pares (ERR-179);
//   - o item que o Farol não sabe qual lanche é aponta os OUTROS pedidos, não o que bate;
//   - o "pouco visto" nunca diz que viu a parte que pede (a parte guardada vem arredondada);
//   - o revisto e a amostra sem a fila ficam com os chips de sempre;
//   - a noite vira às 6 h no relógio da loja, como na API.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { chipsDoFarol, confirmadoSozinho, diaDaNoite, noiteDoInstante, textoDoAlvoDoFarol } from '../../web/componentes/treino/pelo-farol.ts';
import type { AlvoDoFarol, DetalheDoFarol, PeloFarol } from '../../web/lib/api.ts';

const alvo = (numero: number | null, extra: Partial<AlvoDoFarol> = {}): AlvoDoFarol => ({
  pedidoId: `p${numero}`,
  numero,
  item: 0,
  produto: 'X-Burger',
  doItem: null,
  parte: 0.67,
  ...extra,
});
const chips = (peloFarol: PeloFarol | null, detalhe: Partial<DetalheDoFarol> | null = {}, parte?: number) =>
  chipsDoFarol({ peloFarol, peloFarolDetalhe: detalhe === null ? null : (detalhe as DetalheDoFarol) }, parte);
const paraVoce = (motivo: DetalheDoFarol['motivo'], extra: Partial<DetalheDoFarol> = {}) =>
  chips('para_voce', { motivo, pares: 0, numeros: [], passo: null, alvo: null, ...extra });

describe('os chips do treino automático (o console)', () => {
  it('confirmado sozinho: pelo Farol, com o pedido — sem número, só o primeiro', () => {
    assert.deepEqual(chips('sozinho', { alvo: alvo(41) }), [
      { tom: 'ok', texto: 'confirmado pelo Farol' },
      { tom: 'neutro', texto: 'pelo pedido 41' },
    ]);
    assert.deepEqual(chips('sozinho', { alvo: alvo(null) }), [{ tom: 'ok', texto: 'confirmado pelo Farol' }]);
  });

  it('o 1 em 20: o que o Farol leu (o sanduíche do combo) e o convite para conferir', () => {
    assert.deepEqual(chips('auditoria', { alvo: alvo(71, { doItem: 'Combo da casa' }) }), [
      { tom: 'neutro', texto: 'o Farol leu: X-Burger do Combo da casa (pedido 71)' },
      { tom: 'vazado', texto: 'conferir o Farol: 1 em 20' },
    ]);
    assert.equal(textoDoAlvoDoFarol(alvo(null)), 'o Farol leu: X-Burger');
  });

  it('nenhum ingrediente visto', () => {
    assert.deepEqual(chips('sem_ingrediente'), [{ tom: 'neutro', texto: 'nenhum ingrediente visto: era um lanche?' }]);
  });

  it('o revisto, a amostra sem a fila, o que saiu sem conferir e o sem marca ficam com os chips de sempre', () => {
    for (const p of ['revisto', 'sem_fila', 'fora_da_amostra', null] as const) assert.equal(chips(p, { alvo: alvo(42) }), null, String(p));
    assert.equal(chips(null, null), null);
  });

  it('a conferência montada que não passou vence o porquê', () => {
    assert.deepEqual(chips('para_voce', { motivo: 'duvida', passo: 3, alvo: alvo(90), problema: 'a resposta não bate' }), [
      { tom: 'neutro', texto: 'o Farol leu: X-Burger (pedido 90)' },
      { tom: 'atencao', texto: 'a conferência do Farol não passou' },
    ]);
  });

  it('sem o vídeo e nenhum pedido', () => {
    assert.deepEqual(paraVoce('sem_video'), [{ tom: 'neutro', texto: 'sem o vídeo dos passos: confira pela ficha' }]);
    assert.deepEqual(paraVoce('nenhum_cabe'), [{ tom: 'atencao', texto: 'nenhum pedido bate' }]);
  });

  it('mais de um: os pedidos, e os lanches do MESMO pedido (BA-10)', () => {
    assert.deepEqual(paraVoce('mais_de_um', { pares: 2, numeros: [53, 54] }), [{ tom: 'atencao', texto: 'dois pedidos batem: 53 e 54' }]);
    assert.deepEqual(paraVoce('mais_de_um', { pares: 3, numeros: [53, 54, null] }), [
      { tom: 'atencao', texto: 'três pedidos batem: 53, 54 e sem número' },
    ]);
    assert.deepEqual(paraVoce('mais_de_um', { pares: 2, numeros: [19] }), [{ tom: 'atencao', texto: 'dois lanches do pedido 19 batem' }]);
    // três lanches iguais no mesmo pedido: quantos a regra contou, não o mínimo
    assert.deepEqual(paraVoce('mais_de_um', { pares: 3, numeros: [19] }), [{ tom: 'atencao', texto: 'três lanches do pedido 19 batem' }]);
    // a marca sem os pares (ou com eles zerados) e um número só ainda é "mais de um": nunca "dois pedidos batem: 19" nem
    // "um lanches" (ERR-179)
    assert.deepEqual(chips('para_voce', { motivo: 'mais_de_um', numeros: [19] }), [{ tom: 'atencao', texto: 'dois lanches do pedido 19 batem' }]);
    assert.deepEqual(paraVoce('mais_de_um', { numeros: [19] }), [{ tom: 'atencao', texto: 'dois lanches do pedido 19 batem' }]);
    // dois pares em dois pedidos que perderam o número na fila: nunca "um pedido"
    assert.deepEqual(paraVoce('mais_de_um', { pares: 2, numeros: [] }), [{ tom: 'atencao', texto: 'dois pedidos batem' }]);
    // a marca antiga sem os pares: pelos números
    assert.deepEqual(chips('para_voce', { motivo: 'mais_de_um', numeros: [7, 8] }), [{ tom: 'atencao', texto: 'dois pedidos batem: 7 e 8' }]);
  });

  it('o item que o Farol não sabe qual lanche é: os OUTROS pedidos, nunca o que bate', () => {
    assert.deepEqual(paraVoce('item_sem_ficha', { pares: 1, numeros: [49, 50], alvo: alvo(49) }), [
      { tom: 'neutro', texto: 'o Farol leu: X-Burger (pedido 49)' },
      { tom: 'atencao', texto: 'o pedido 50 tem um item que o Farol não sabe qual lanche é' },
    ]);
    assert.deepEqual(paraVoce('item_sem_ficha', { numeros: [49, 50, 51], alvo: alvo(49) })?.[1], {
      tom: 'atencao',
      texto: 'os pedidos 50 e 51 têm um item que o Farol não sabe qual lanche é',
    });
    // nenhum par: todos os números são dos incertos
    assert.deepEqual(paraVoce('item_sem_ficha', { numeros: [12, 13] }), [
      { tom: 'atencao', texto: 'os pedidos 12 e 13 têm um item que o Farol não sabe qual lanche é' },
    ]);
    // o próprio pedido que bate também tinha o item incerto (o número uma vez só na lista)
    assert.deepEqual(paraVoce('item_sem_ficha', { numeros: [49], alvo: alvo(49) })?.[1], {
      tom: 'atencao',
      texto: 'um pedido aberto tem um item que o Farol não sabe qual lanche é',
    });
  });

  it('o passo sem leitura e a dúvida, contados de 1 como a gaveta', () => {
    assert.deepEqual(paraVoce('sem_leitura', { passo: 2, alvo: alvo(74) }), [
      { tom: 'neutro', texto: 'o Farol leu: X-Burger (pedido 74)' },
      { tom: 'atencao', texto: 'o passo 2 ficou sem leitura' },
    ]);
    assert.deepEqual(paraVoce('duvida', { passo: 3, alvo: alvo(66) })?.[1], { tom: 'atencao', texto: 'teve dúvida no passo 3' });
    assert.deepEqual(paraVoce('duvida', { passo: null }), [{ tom: 'atencao', texto: 'teve dúvida num passo' }]);
  });

  it('pouco visto: a parte vista e a que precisa — nunca a mesma', () => {
    assert.deepEqual(paraVoce('pouco_visto', { alvo: alvo(80, { parte: 0.33 }) })?.[1], { tom: 'atencao', texto: 'viu 33% da ficha (precisa de 40%)' });
    // a regra viu 39,5% (ficou para você) e o alvo guardou 0,40: a linha diz 39%
    assert.deepEqual(paraVoce('pouco_visto', { alvo: alvo(80, { parte: 0.4 }) })?.[1], { tom: 'atencao', texto: 'viu 39% da ficha (precisa de 40%)' });
    assert.deepEqual(chips('para_voce', { motivo: 'pouco_visto', alvo: alvo(80, { parte: 0.45 }) }, 0.5)?.[1], {
      tom: 'atencao',
      texto: 'viu 45% da ficha (precisa de 50%)',
    });
    assert.deepEqual(paraVoce('pouco_visto'), [{ tom: 'atencao', texto: 'viu pouco da ficha (precisa de 40%)' }]);
  });

  it('o porquê que esta tela não conhece: o que o Farol leu, ou nada', () => {
    assert.deepEqual(chips('para_voce', { motivo: 'outro' as DetalheDoFarol['motivo'], alvo: alvo(5) }), [{ tom: 'neutro', texto: 'o Farol leu: X-Burger (pedido 5)' }]);
    assert.equal(chips('para_voce', { motivo: 'outro' as DetalheDoFarol['motivo'] }), null);
  });

  it('confirmado sozinho, para o filtro: também o que alguém conferiu de novo', () => {
    assert.deepEqual(
      (['sozinho', 'revisto', 'auditoria', 'para_voce', null] as const).map((p) => confirmadoSozinho({ peloFarol: p })),
      [true, true, false, false, false],
    );
  });

  it('a noite vira às 6 h no relógio da loja', () => {
    assert.equal(diaDaNoite('2026-12-16'), '16/12');
    // 05:59 em São Paulo (08:59 UTC) ainda é a noite do dia 16; 06:00 já é a do 17
    assert.equal(noiteDoInstante('2026-12-17T08:59:00Z', 'America/Sao_Paulo'), '2026-12-16');
    assert.equal(noiteDoInstante('2026-12-17T09:00:00Z', 'America/Sao_Paulo'), '2026-12-17');
    // 23 h de São Paulo já é o dia seguinte em UTC: a noite é a do relógio da loja
    assert.equal(noiteDoInstante('2026-12-17T02:00:00Z', 'America/Sao_Paulo'), '2026-12-16');
    // em Manaus (UTC−4) a virada é uma hora depois em UTC
    assert.equal(noiteDoInstante('2026-12-17T09:59:00Z', 'America/Manaus'), '2026-12-16');
    assert.equal(noiteDoInstante('2026-12-17T10:00:00Z', 'America/Manaus'), '2026-12-17');
  });
});
