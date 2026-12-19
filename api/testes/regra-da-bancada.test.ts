// =====================================================================
// A bancada pintada (B1): a regra da tela, sem tela
// =====================================================================
// `web/componentes/treino/regra-da-bancada.ts` e `passos-puros.ts` são
// contas puras (o protótipo aprovado em 17/12/2026, BA-1 a BA-10): a cor
// de cada ingrediente, o que o Farol viu, o que bate com os pedidos
// abertos no KDS e o "Certo" de um toque. Testadas aqui, em Node, como a
// planta (`planta.test.ts`): sem banco.
// =====================================================================

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  certezaDa,
  comecos,
  conferiveis,
  ehPao,
  semRespostas,
  type RespostasPorPasso,
} from '../../web/componentes/treino/passos-puros.ts';
import {
  avaliarItem,
  avaliarPedido,
  comparar,
  corDoIngrediente,
  esperadoDoProduto,
  FIXA,
  ingredienteDaEscolha,
  ingredienteDoNome,
  lista,
  maisPertoPelasFichas,
  nomeFalado,
  PALETA,
  paoDaFicha,
  passosLidos,
  produtoDoItem,
  respostasDoCerto,
  resultadoDoKds,
  vistosDosPassos,
  vocabularioDo,
  type Visto,
} from '../../web/componentes/treino/regra-da-bancada.ts';
import type { EtapaDoLanche, ItemAbertoNoKds, PedidoAbertoNoKds } from '../../web/lib/api.ts';

// ── a base de fichas do teste ──
const fichas = (...produtos: string[]) => ({ fichas: produtos, adicional: [] as string[] });
const BASE = {
  // a ordem do cadastro: a das cores (BA-3); o "Blend 90 g" é o mesmo ingrediente do "Blend 90g"
  ingredientes: ['Pão brioche', 'Blend 90g', 'Sal', 'Queijo cheddar', 'Bacon', 'Blend 90 g', 'Cebola caramelizada', 'Alface', 'Pão australiano', 'Molho barbecue', 'Molho verde'],
  outrosNomes: { hamburguer: 'Blend 90g', 'carne fantasma': 'Picanha' },
  naoSeVe: ['sal'],
  lanchesDoIngrediente: {
    'Pão brioche': fichas('Numero 08', 'Numero 10', 'Numero 01'),
    'Blend 90g': fichas('Numero 08', 'Numero 10', 'Numero 01', 'Numero 13'),
    'Blend 90 g': fichas('Numero 08'),
    'Queijo cheddar': fichas('Numero 08', 'Numero 10', 'Numero 01', 'Numero 13'),
    Bacon: fichas('Numero 08'),
    Sal: fichas('Numero 08'),
    'Pão australiano': fichas('Numero 13'),
    'Cebola caramelizada': fichas('Numero 13'),
    'Molho barbecue': fichas('Numero 13'),
    Alface: fichas('Numero 20'),
    'Molho verde': fichas('Numero 20'),
  },
  produtos: [
    { id: 'p08', nome: 'Numero 08' },
    { id: 'p10', nome: 'Numero 10' },
    { id: 'p01', nome: 'Numero 01' },
    { id: 'p13', nome: 'Numero 13' },
    { id: 't13', nome: 'TRIO 13' },
    { id: 'p20', nome: 'Numero 20' },
    { id: 'p08x', nome: 'NUMERO 08' },
  ],
  // o grupo da família: o primeiro que é um produto vira o lanche (o "Combo fantasma" não é produto)
  familias: [['Combo fantasma', 'Numero 13', 'TRIO 13']],
};
const v = vocabularioDo(BASE);

const BLEND = 'blend 90g';
const QUEIJO = 'queijo cheddar';
const BACON = 'bacon';
const CEBOLA = 'cebola caramelizada';
const BARBECUE = 'molho barbecue';

let segundo = 0;
function etapa(tipo: EtapaDoLanche['tipo'], leu: string | null, candidatos: string[] = leu ? [leu] : [], nota?: number): EtapaDoLanche {
  segundo += 1;
  return {
    hora: new Date(Date.UTC(2026, 11, 18, 20, 0, segundo)).toISOString(),
    lado: 'outro',
    inicio: false,
    leu,
    candidatos,
    vezes: 1,
    quadro: null,
    quadroId: null,
    tipo,
    ...(nota === undefined ? {} : { nota }),
  };
}

function item(descricao: string, escolhas: Array<['adicionar' | 'remover', string]> = [], extra: Partial<ItemAbertoNoKds> = {}): ItemAbertoNoKds {
  return {
    id: null,
    produtoId: null,
    fichaId: null,
    descricao,
    quantidade: 1,
    variacao: null,
    escolhas: escolhas.map(([tipo, nome]) => ({ tipo, nome, vezes: 1 })),
    escolhasEmTexto: null,
    observacao: null,
    removido: false,
    ...extra,
  };
}

function pedido(id: string, itens: ItemAbertoNoKds[]): PedidoAbertoNoKds {
  return {
    id,
    numero: null,
    origem: null,
    canal: null,
    consumo: null,
    etapa: 'preparo',
    alterado: false,
    entrouEm: '2026-12-18T20:00:00.000Z',
    saiuEm: null,
    canceladoEm: null,
    itens,
  };
}

const vistos = (...ks: string[]): Visto[] => ks.map((k) => ({ opcoes: [k], nome: k }));
const resumo = (ps: ReturnType<typeof passosLidos>) =>
  ps.map((p) => ({ i: p.i, tipo: p.tipo, opcoes: p.opcoes, nome: p.nome, duvida: p.duvida, respondido: p.respondido }));

describe('a conferência por passos: as contas puras', () => {
  it('a certeza pela nota do juiz: alta de 0,60, média de 0,52, sem leitura sem a nota', () => {
    assert.equal(certezaDa(etapa('passo', 'Bacon', ['Bacon'], 0.6)), 'alta');
    assert.equal(certezaDa(etapa('passo', 'Bacon', ['Bacon'], 0.5999)), 'media');
    assert.equal(certezaDa(etapa('passo', 'Bacon', ['Bacon'], 0.52)), 'media');
    assert.equal(certezaDa(etapa('passo', 'Bacon', ['Bacon'], 0.5199)), 'baixa');
    assert.equal(certezaDa(etapa('passo', 'Bacon', ['Bacon'])), 'sem');
    assert.equal(certezaDa(etapa('passo', null, [], 0.9)), 'sem');
  });

  it('os passos que se conferem (passo, provisório e vazio), os começos e o pão pelo nome', () => {
    const es = [etapa('comeco', 'Pão brioche'), etapa('passo', 'Bacon'), etapa('transitorio', 'Bacon'), etapa('provisorio', 'Alface'), etapa('fechou', null), etapa('vazio', null), etapa('saiu', null), etapa(undefined, 'Bacon')];
    assert.deepEqual(conferiveis(es), [1, 3, 5]);
    assert.deepEqual(comecos(es), [0]);
    assert.equal(ehPao('Pão de Brioche'), true);
    assert.equal(ehPao('Pães australianos'), true);
    assert.equal(ehPao('Queijo cheddar'), false);
    assert.deepEqual(semRespostas(), { pao: { v: null, nome: '' }, passos: {} });
    assert.notEqual(semRespostas().passos, semRespostas().passos, 'cada lanche começa com as respostas dele');
  });
});

describe('a bancada pintada: as cores (BA-3) e o vocabulário', () => {
  it('a paleta fixa de 12 cores, cada uma com a tinta da etiqueta', () => {
    assert.equal(PALETA.length, 12);
    assert.equal(new Set(PALETA.map((p) => p.c)).size, 12);
    assert.deepEqual(PALETA[0], { id: 'vermelho', nome: 'Vermelho', c: '#D62D20', t: '#FFFFFF' });
  });

  it('a cor na ordem do cadastro, só do que se vê de cima e não é pão; o mesmo ingrediente escrito de outro jeito não gasta cor', () => {
    assert.deepEqual([...v.cor.keys()], [BLEND, QUEIJO, BACON, CEBOLA, 'alface', BARBECUE, 'molho verde']);
    [...v.cor.values()].forEach((cor, j) => assert.deepEqual(cor, { c: PALETA[j]!.c, t: PALETA[j]!.t }));
    assert.equal(v.nomeDe.get(BLEND), 'Blend 90g', 'o nome é o da primeira vez');
  });

  it('passou de 12 ingredientes, a paleta repete do começo', () => {
    // números: "Item a", "Item e" e "Item o" seriam a mesma chave (a chave tira as palavras que só ligam)
    const muitos = vocabularioDo({ ...BASE, ingredientes: Array.from({ length: 14 }, (_, j) => `Item ${j + 1}`), naoSeVe: [] });
    assert.equal(muitos.cor.size, 14);
    assert.deepEqual(muitos.cor.get('item 13'), { c: PALETA[0]!.c, t: PALETA[0]!.t });
    assert.deepEqual(muitos.cor.get('item 14'), { c: PALETA[1]!.c, t: PALETA[1]!.t });
  });

  it('o ingrediente pelo nome da ficha ou por um outro nome juntado a ele; fora das fichas, nulo e a cor do "não é"', () => {
    assert.equal(ingredienteDoNome(v, 'QUEIJO CHEDDAR'), QUEIJO);
    assert.equal(ingredienteDoNome(v, 'Hambúrguer'), BLEND);
    assert.equal(ingredienteDoNome(v, 'Carne fantasma'), null, 'o outro nome de um ingrediente que não está nas fichas');
    assert.equal(ingredienteDoNome(v, 'Picles'), null);
    assert.deepEqual(corDoIngrediente(v, BACON), { c: PALETA[2]!.c, t: PALETA[2]!.t });
    assert.deepEqual(corDoIngrediente(v, null), FIXA.nada);
    assert.deepEqual(corDoIngrediente(v, 'picles'), FIXA.nada);
  });

  it('o nome falado e a lista em português', () => {
    assert.equal(nomeFalado(v, QUEIJO), 'queijo cheddar');
    assert.equal(nomeFalado(v, BACON, 'BACON CROCANTE'), 'bacon', 'o da ficha vence o lido');
    assert.equal(nomeFalado(v, 'fora:picles', 'Picles Doce'), 'picles doce');
    assert.equal(nomeFalado(v, 'fora:picles'), 'picles');
    assert.equal(lista([]), '');
    assert.equal(lista(['a']), 'a');
    assert.equal(lista(['a', 'b']), 'a e b');
    assert.equal(lista(['a', 'b', 'c']), 'a, b e c');
    assert.equal(lista(['a', 'b', 'c'], 'nem'), 'a, b nem c');
  });

  it('as fichas sem repetir, o produto pelo nome (o primeiro) e o lanche da família', () => {
    assert.deepEqual(v.fichaDe.get('numero 08'), ['pao brioche', BLEND, QUEIJO, BACON, 'sal']);
    assert.equal(v.produtoPorChave.get('numero 08'), 'Numero 08');
    assert.equal(v.lancheDe.get('trio 13'), 'Numero 13');
    assert.equal(v.lancheDe.get('combo fantasma'), 'Numero 13');
    assert.deepEqual(v.lanches, ['Numero 08', 'Numero 10', 'Numero 01', 'Numero 13', 'Numero 20']);
    assert.deepEqual(esperadoDoProduto(v, 'Numero 08'), new Set([BLEND, QUEIJO, BACON]), 'sem o pão e sem o que não se vê');
    assert.deepEqual(esperadoDoProduto(v, 'TRIO 13'), new Set([BLEND, QUEIJO, CEBOLA, BARBECUE]), 'o Trio pela ficha do lanche');
  });
});

describe('a bancada pintada: o que o Farol viu', () => {
  const etapas = [
    etapa('comeco', 'Pão brioche'),
    etapa('passo', 'Queijo cheddar', ['Queijo cheddar'], 0.9),
    etapa('passo', 'Hambúrguer', ['Blend 90g'], 0.5),
    etapa('provisorio', 'molho laranja', ['Queijo cheddar', 'Picles', 'QUEIJO CHEDDAR', 'Cebola caramelizada'], 0.7),
    etapa('passo', 'Picles', [], 0.8),
    etapa('vazio', 'sombra', [], 0.3),
    etapa('passo', null, []),
    etapa('passo', 'Pão brioche', ['Pão brioche'], 0.9),
    etapa('transitorio', 'Bacon', ['Bacon'], 0.9),
    etapa('passo', 'Bacon', ['Bacon']),
  ];

  it('sem resposta: o que a leitura disse, com a dúvida na pouca certeza e entre nomes', () => {
    assert.deepEqual(resumo(passosLidos(etapas, semRespostas(), v)), [
      { i: 1, tipo: 'ingrediente', opcoes: [QUEIJO], nome: 'Queijo cheddar', duvida: false, respondido: false },
      { i: 2, tipo: 'ingrediente', opcoes: [BLEND], nome: 'Blend 90g', duvida: true, respondido: false },
      { i: 3, tipo: 'ingrediente', opcoes: [QUEIJO, CEBOLA], nome: 'molho laranja', duvida: true, respondido: false },
      { i: 4, tipo: 'ingrediente', opcoes: ['fora:picle'], nome: 'Picles', duvida: false, respondido: false },
      { i: 5, tipo: 'nada', opcoes: [], nome: 'não é ingrediente', duvida: false, respondido: false },
      { i: 6, tipo: 'sem-leitura', opcoes: [], nome: 'não deu para ver', duvida: true, respondido: false },
      { i: 7, tipo: 'pao', opcoes: [], nome: 'Pão brioche', duvida: false, respondido: false },
      { i: 9, tipo: 'ingrediente', opcoes: [BACON], nome: 'Bacon', duvida: true, respondido: false },
    ]);
  });

  it('com resposta: a da pessoa vale; "Era outro" sem o nome não conta', () => {
    const r: RespostasPorPasso = {
      pao: { v: null, nome: '' },
      passos: {
        1: { v: 'outro', nome: ' Bacon ' },
        2: { v: 'certo', nome: '' },
        3: { v: 'outro', nome: 'Pão australiano' },
        4: { v: 'outro', nome: '   ' },
        6: { v: 'certo', nome: '' },
        7: { v: 'nada', nome: '' },
        9: { v: 'outro', nome: ' Molho especial ' },
      },
    };
    assert.deepEqual(resumo(passosLidos(etapas, r, v)), [
      { i: 1, tipo: 'ingrediente', opcoes: [BACON], nome: 'Bacon', duvida: false, respondido: true },
      { i: 2, tipo: 'ingrediente', opcoes: [BLEND], nome: 'Blend 90g', duvida: false, respondido: true },
      { i: 3, tipo: 'pao', opcoes: [], nome: 'Pão australiano', duvida: false, respondido: true },
      { i: 4, tipo: 'ingrediente', opcoes: ['fora:picle'], nome: 'Picles', duvida: false, respondido: false },
      { i: 5, tipo: 'nada', opcoes: [], nome: 'não é ingrediente', duvida: false, respondido: false },
      { i: 6, tipo: 'sem-leitura', opcoes: [], nome: 'não deu para ver', duvida: false, respondido: true },
      { i: 7, tipo: 'nada', opcoes: [], nome: 'não é ingrediente', duvida: false, respondido: true },
      { i: 9, tipo: 'ingrediente', opcoes: ['fora:molho especial'], nome: 'Molho especial', duvida: false, respondido: true },
    ]);
  });

  it('o visto para comparar: sem o pão, sem o que não se vê, sem repetir', () => {
    const es = [
      etapa('passo', 'Queijo cheddar', ['Queijo cheddar'], 0.9),
      etapa('passo', 'Sal', ['Sal'], 0.9),
      etapa('passo', 'grão branco', ['Sal', 'Bacon'], 0.7),
      etapa('passo', 'Queijo cheddar', ['Queijo cheddar'], 0.8),
      etapa('passo', 'Pão brioche', ['Pão brioche'], 0.9),
      etapa('vazio', null, []),
      etapa('passo', null, []),
      etapa('passo', 'Bacon', ['Bacon'], 0.9),
    ];
    assert.deepEqual(vistosDosPassos(passosLidos(es, semRespostas(), v), v), [
      { opcoes: [QUEIJO], nome: 'Queijo cheddar' },
      { opcoes: [BACON], nome: 'grão branco' },
    ]);
  });
});

describe('a bancada pintada: o que bate com o pedido', () => {
  it('comparar: sobra o visto e não esperado, falta o esperado e não visto', () => {
    assert.deepEqual(comparar(vistos(BLEND, QUEIJO), new Set([BLEND, QUEIJO])), { sobra: [], falta: [], dif: 0, bate: true });
    assert.deepEqual(comparar(vistos(BLEND), new Set([BLEND, QUEIJO])), { sobra: [], falta: [QUEIJO], dif: 1, bate: false });
    assert.deepEqual(comparar([{ opcoes: [BACON], nome: 'Bacon' }], new Set()), { sobra: [{ k: BACON, nome: 'Bacon' }], falta: [], dif: 1, bate: false });
  });

  it('comparar: a leitura entre nomes cobre o esperado que ainda falta; a sobra não repete', () => {
    const entre = [{ opcoes: [QUEIJO], nome: 'Queijo cheddar' }, { opcoes: [QUEIJO, CEBOLA], nome: 'molho laranja' }];
    assert.equal(comparar(entre, new Set([QUEIJO, CEBOLA])).bate, true);
    const repetida = [{ opcoes: [BACON], nome: 'Bacon' }, { opcoes: [BACON, 'alface'], nome: 'folha' }];
    assert.deepEqual(comparar(repetida, new Set()).sobra, [{ k: BACON, nome: 'Bacon' }]);
  });

  it('a escolha do cliente vira o ingrediente: tirar, pôr, a quantidade, o outro nome e o nome que começa igual', () => {
    const ficha13 = v.fichaDe.get('numero 13')!;
    assert.equal(ingredienteDaEscolha(v, 'Sem bacon', 'remover', null), BACON);
    assert.equal(ingredienteDaEscolha(v, 'Tirar o bacon', 'remover', null), BACON);
    assert.equal(ingredienteDaEscolha(v, 's/ bacon', 'remover', null), BACON);
    assert.equal(ingredienteDaEscolha(v, '+ 2x Bacon', 'adicionar', null), BACON);
    assert.equal(ingredienteDaEscolha(v, 'Adicional bacon', 'adicionar', null), BACON);
    assert.equal(ingredienteDaEscolha(v, 'Bacon extra', 'adicionar', null), BACON);
    assert.equal(ingredienteDaEscolha(v, 'Adicional bacon crocante', 'adicionar', null), BACON, 'o nome que começa pelo do ingrediente');
    assert.equal(ingredienteDaEscolha(v, 'Sem hambúrguer', 'remover', null), BLEND);
    assert.equal(ingredienteDaEscolha(v, 'Hambúrguer extra', 'adicionar', null), BLEND, 'o "extra" do fim sai antes do outro nome');
    assert.equal(ingredienteDaEscolha(v, 'Sem cebola', 'remover', ficha13), CEBOLA);
    assert.equal(ingredienteDaEscolha(v, 'Sem molho', 'remover', ficha13), BARBECUE, 'na ficha só há um molho');
    assert.equal(ingredienteDaEscolha(v, 'Sem molho', 'remover', null), null, 'entre todos, dois molhos: não decide');
    assert.equal(ingredienteDaEscolha(v, 'Sem bacon', 'adicionar', null), null, 'o "sem" só se tira de quem tira');
    assert.equal(ingredienteDaEscolha(v, 'Coca-Cola', 'adicionar', null), null);
    assert.equal(ingredienteDaEscolha(v, '', 'adicionar', null), null);
  });

  it('o produto do item: pelo id, pelo nome (o primeiro) e, no combo, pelo lanche escolhido', () => {
    assert.deepEqual(produtoDoItem(v, item('qualquer', [], { produtoId: 'p08' })), { nome: 'Numero 08', pelaEscolha: null });
    assert.deepEqual(produtoDoItem(v, item('numero 08')), { nome: 'Numero 08', pelaEscolha: null });
    assert.deepEqual(produtoDoItem(v, item('Combo do dia', [['adicionar', 'Coca-Cola'], ['adicionar', 'TRIO 13']], { produtoId: 'zz' })), { nome: 'TRIO 13', pelaEscolha: 1 });
    assert.equal(produtoDoItem(v, item('Combo do dia', [['remover', 'Numero 13']])), null);
    assert.equal(produtoDoItem(v, item('Batata frita')), null);
  });

  it('o item: a ficha sem o que mandou tirar e com o que pediu a mais, só o que se vê de cima', () => {
    const x = avaliarItem(
      v,
      item('Numero 08', [
        ['remover', 'Sem bacon'],
        ['adicionar', '+ 2x Cebola caramelizada'],
        ['remover', 'Sem alface'],
        ['adicionar', 'Sal extra'],
        ['adicionar', 'Adicional pão brioche'],
        ['remover', 'sem bacon'],
        ['adicionar', 'Cebola caramelizada extra'],
      ]),
      3,
      vistos(BLEND, QUEIJO, CEBOLA),
    );
    assert.equal(x.indice, 3);
    assert.equal(x.produto, 'Numero 08');
    assert.equal(x.lanche, 'Numero 08');
    assert.deepEqual(x.sem, [BACON]);
    assert.deepEqual(x.com, [CEBOLA]);
    assert.deepEqual(x.esperado, new Set([BLEND, QUEIJO, CEBOLA]));
    assert.equal(x.c?.bate, true);
  });

  it('o Trio pela ficha do lanche, com "sem cebola" e "sem molho" da ficha dele', () => {
    const x = avaliarItem(v, item('TRIO 13', [['remover', 'Sem cebola'], ['remover', 'Sem molho']]), 0, vistos(BLEND, QUEIJO));
    assert.equal(x.lanche, 'Numero 13');
    assert.deepEqual(x.sem, [CEBOLA, BARBECUE]);
    assert.equal(x.c?.bate, true);
  });

  it('no combo, o lanche escolhido não conta como um ingrediente a mais', () => {
    const w = vocabularioDo({
      ingredientes: ['Cheddar', 'Bacon'],
      outrosNomes: {},
      naoSeVe: [],
      lanchesDoIngrediente: { Cheddar: fichas('Cheddar bacon'), Bacon: fichas('Cheddar bacon') },
      produtos: [{ id: 'cb', nome: 'Cheddar bacon' }],
      familias: [],
    });
    const x = avaliarItem(w, item('Combo da casa', [['adicionar', 'Cheddar bacon']]), 0, vistos('cheddar', 'bacon'));
    assert.equal(x.produto, 'Cheddar bacon');
    assert.deepEqual(x.com, []);
    assert.equal(x.c?.bate, true);
  });

  it('o item tirado do pedido e o item sem ficha nunca batem', () => {
    const tirado = avaliarItem(v, item('Numero 08', [], { removido: true }), 0, vistos(BLEND, QUEIJO, BACON));
    assert.equal(tirado.produto, 'Numero 08');
    assert.equal(tirado.c, null);
    const semFicha = avaliarItem(v, item('Batata frita'), 0, vistos(BLEND));
    assert.equal(semFicha.produto, null);
    assert.equal(semFicha.c, null);
    assert.equal(semFicha.esperado.size, 0);
  });

  it('o pedido: os itens que batem e o mais perto', () => {
    const vs = vistos(BLEND, QUEIJO, BACON);
    const a = avaliarPedido(v, pedido('A', [item('Numero 20'), item('Numero 08')]), vs);
    assert.equal(a.bate, true);
    assert.equal(a.dif, 0);
    assert.deepEqual(a.batem.map((x) => x.indice), [1]);
    const b = avaliarPedido(v, pedido('B', [item('Numero 13'), item('Numero 10')]), vs);
    assert.equal(b.bate, false);
    assert.equal(b.perto?.produto, 'Numero 10', 'o de menos diferença, não o primeiro');
    assert.equal(b.dif, 1);
    const c = avaliarPedido(v, pedido('C', [item('Numero 08', [], { removido: true })]), vs);
    assert.equal(c.perto, null);
    assert.equal(c.dif, Number.POSITIVE_INFINITY);
  });
});

describe('a bancada pintada: o "Certo" de um toque (BA-1, BA-10)', () => {
  const vs08 = vistos(BLEND, QUEIJO, BACON);

  it('um pedido só bate: o lanche dele é o alvo; os que batem vêm primeiro, depois os mais perto', () => {
    const r = resultadoDoKds(v, [pedido('A', [item('Numero 20')]), pedido('B', [item('Numero 13')]), pedido('C', [item('Numero 10')]), pedido('D', [item('Numero 08')]), pedido('E', [item('Numero 01')])], vs08, null);
    assert.deepEqual(r.avaliados.map((a) => a.pedido.id), ['D', 'C', 'E', 'B', 'A']);
    assert.equal(r.pedidosQueBatem, 1);
    assert.equal(r.paresQueBatem, 1);
    assert.equal(r.mesmoPedido, false);
    assert.equal(r.manual, false);
    assert.equal(r.alvo?.pedido?.id, 'D');
    assert.equal(r.alvo?.produto, 'Numero 08');
    assert.equal(r.alvo?.doItem, null);
    assert.deepEqual(r.alvo?.esperado, new Set([BLEND, QUEIJO, BACON]));
  });

  it('dois pedidos batem: a pessoa escolhe', () => {
    const r = resultadoDoKds(v, [pedido('A', [item('Numero 08')]), pedido('B', [item('Numero 08')])], vs08, null);
    assert.equal(r.pedidosQueBatem, 2);
    assert.equal(r.paresQueBatem, 2);
    assert.equal(r.mesmoPedido, false);
    assert.equal(r.alvo, null);
  });

  it('dois do mesmo lanche no mesmo pedido são um lanche só', () => {
    const r = resultadoDoKds(v, [pedido('A', [item('Numero 08'), item('numero 08')])], vs08, null);
    assert.equal(r.paresQueBatem, 1);
    assert.equal(r.alvo?.item?.indice, 0);
  });

  it('BA-10: o Numero 10 e o 01 têm a mesma lista; com os dois abertos, a pessoa escolhe', () => {
    const vs = vistos(BLEND, QUEIJO);
    const junto = resultadoDoKds(v, [pedido('A', [item('Numero 10'), item('Numero 01')])], vs, null);
    assert.equal(junto.paresQueBatem, 2);
    assert.equal(junto.mesmoPedido, true);
    assert.equal(junto.alvo, null);
    const separado = resultadoDoKds(v, [pedido('A', [item('Numero 10')]), pedido('B', [item('Numero 01')])], vs, null);
    assert.equal(separado.mesmoPedido, false);
    assert.equal(separado.alvo, null);
  });

  it('o Trio bate pela ficha do lanche: a conferência vai como o lanche, com o nome do item ao lado', () => {
    const r = resultadoDoKds(v, [pedido('A', [item('TRIO 13')])], vistos(BLEND, QUEIJO, CEBOLA, BARBECUE), null);
    assert.equal(r.alvo?.produto, 'Numero 13');
    assert.equal(r.alvo?.doItem, 'TRIO 13');
  });

  it('"É este": o pedido escolhido (o item que bate, senão o mais perto, ou o item apontado)', () => {
    const dois = [pedido('A', [item('Numero 08')]), pedido('B', [item('Numero 08')])];
    const a = resultadoDoKds(v, dois, vs08, { pedidoId: 'B', item: null });
    assert.equal(a.alvo?.pedido?.id, 'B');
    assert.equal(a.manual, true);
    const longe = resultadoDoKds(v, [pedido('A', [item('Numero 20'), item('Numero 13')]), pedido('B', [item('Numero 08')])], vs08, { pedidoId: 'A', item: null });
    assert.equal(longe.alvo?.produto, 'Numero 13', 'o mais perto do pedido que não bate');
    const apontado = resultadoDoKds(v, [pedido('A', [item('Numero 08'), item('Numero 20')])], vs08, { pedidoId: 'A', item: 1 });
    assert.equal(apontado.alvo?.produto, 'Numero 20');
  });

  it('a escolha que não serve volta ao que bate sozinho', () => {
    const ps = [pedido('A', [item('Batata frita'), item('Numero 08')])];
    const outroPedido = resultadoDoKds(v, ps, vs08, { pedidoId: 'Z', item: null });
    assert.equal(outroPedido.alvo?.produto, 'Numero 08');
    assert.equal(outroPedido.manual, false);
    const semFicha = resultadoDoKds(v, ps, vs08, { pedidoId: 'A', item: 0 });
    assert.equal(semFicha.alvo?.produto, 'Numero 08');
    assert.equal(semFicha.manual, false);
    const foraQueNaoExiste = resultadoDoKds(v, ps, vs08, { fora: 'Cachorro-quente' });
    assert.equal(foraQueNaoExiste.alvo?.produto, 'Numero 08');
    assert.equal(foraQueNaoExiste.manual, false);
  });

  it('um lanche fora da lista do KDS: sem pedido, pela ficha do lanche da família', () => {
    const r = resultadoDoKds(v, [], vs08, { fora: 'trio 13' });
    assert.equal(r.manual, true);
    assert.equal(r.alvo?.pedido, null);
    assert.equal(r.alvo?.item, null);
    assert.equal(r.alvo?.produto, 'Numero 13');
    assert.deepEqual(r.alvo?.esperado, new Set([BLEND, QUEIJO, CEBOLA, BARBECUE]));
  });

  it('sem a fila: os lanches das fichas mais perto do que o Farol viu, o empate na ordem da base', () => {
    assert.deepEqual(maisPertoPelasFichas(v, vs08).map((x) => [x.lanche, x.c.dif]), [['Numero 08', 0], ['Numero 10', 1]]);
    assert.deepEqual(maisPertoPelasFichas(v, vs08, 3).map((x) => x.lanche), ['Numero 08', 'Numero 10', 'Numero 01']);
  });
});

describe('a bancada pintada: as respostas do "Certo" e o pão pela ficha (BA-7)', () => {
  const etapas = [
    etapa('comeco', 'Pão brioche'),
    etapa('passo', 'Blend 90g', ['Blend 90g'], 0.9),
    etapa('passo', 'molho laranja', ['Queijo cheddar', 'Cebola caramelizada'], 0.7),
    etapa('vazio', null, []),
    etapa('passo', null, []),
    etapa('passo', 'Picles', [], 0.8),
    etapa('passo', 'grão', ['Alface', 'Molho verde'], 0.7),
    etapa('passo', 'Pão australiano', ['Pão australiano'], 0.9),
    etapa('passo', 'Bacon', ['Bacon'], 0.4),
    etapa('passo', 'Alface', ['Alface'], 0.9),
    etapa('passo', 'Hambúrguer', ['Hambúrguer'], 0.9),
  ];
  const alvo08 = { produto: 'Numero 08', esperado: new Set([BLEND, QUEIJO, BACON]) };

  it('o pão da ficha: o primeiro pão dela, também no Trio; sem pão, nulo', () => {
    assert.equal(paoDaFicha(v, 'Numero 08'), 'Pão brioche');
    assert.equal(paoDaFicha(v, 'TRIO 13'), 'Pão australiano');
    assert.equal(paoDaFicha(v, 'Numero 20'), null);
  });

  it('cada passo como o Farol leu, o que ficou entre nomes pelo lanche; sem leitura e o que o lanche não decide ficam sem resposta', () => {
    const r = semRespostas();
    const s = respostasDoCerto(etapas, r, passosLidos(etapas, r, v), alvo08, v, 'Pão brioche');
    assert.deepEqual(s.r.passos, {
      1: { v: 'certo', nome: '' },
      2: { v: 'outro', nome: 'Queijo cheddar' },
      3: { v: 'nada', nome: '' },
      5: { v: 'certo', nome: '' },
      7: { v: 'outro', nome: 'Pão brioche' },
      8: { v: 'certo', nome: '' },
      9: { v: 'certo', nome: '' },
      10: { v: 'outro', nome: 'Blend 90g' },
    });
    assert.equal(s.passos, 8);
    assert.deepEqual(s.r.pao, { v: 'certo', nome: '' });
    assert.equal(s.pao, 'Pão brioche');
    assert.deepEqual(r, semRespostas(), 'as respostas de antes não mudam');
  });

  it('o pão lido diferente da ficha vai como o da ficha; sem leitura do pão, também', () => {
    const r = semRespostas();
    const ps = passosLidos(etapas, r, v);
    const outro = respostasDoCerto(etapas, r, ps, alvo08, v, 'Pão australiano');
    assert.deepEqual(outro.r.pao, { v: 'outro', nome: 'Pão brioche' });
    assert.equal(outro.pao, 'Pão brioche');
    const semLer = respostasDoCerto(etapas, r, ps, alvo08, v, null);
    assert.deepEqual(semLer.r.pao, { v: 'outro', nome: 'Pão brioche' });
  });

  it('sem pão na ficha: o pão lido fica; nada lido, o pão fica sem resposta', () => {
    const r = semRespostas();
    const ps = passosLidos(etapas, r, v);
    const alvo20 = { produto: 'Numero 20', esperado: new Set(['alface', 'molho verde']) };
    const lido = respostasDoCerto(etapas, r, ps, alvo20, v, 'Pão australiano');
    assert.deepEqual(lido.r.pao, { v: 'certo', nome: '' });
    assert.equal(lido.pao, 'Pão australiano');
    assert.deepEqual(lido.r.passos[7], { v: 'certo', nome: '' }, 'o passo do pão vai como lido');
    assert.deepEqual(lido.r.passos[6], { v: 'outro', nome: 'Alface' }, 'entre nomes, o que o lanche espera');
    const nada = respostasDoCerto(etapas, r, ps, alvo20, v, null);
    assert.deepEqual(nada.r.pao, { v: null, nome: '' });
    assert.equal(nada.pao, null);
  });

  it('sem o começo das peças, o pão não vai na conferência', () => {
    const semComeco = etapas.slice(1);
    const r = semRespostas();
    const s = respostasDoCerto(semComeco, r, passosLidos(semComeco, r, v), alvo08, v, 'Pão brioche');
    assert.deepEqual(s.r.pao, { v: 'certo', nome: '' });
    assert.equal(s.pao, null);
  });

  it('o que a pessoa já respondeu fica, também o pão; só conta o passo respondido de verdade', () => {
    // o passo 2 o "Certo" mandaria como "outro: Queijo cheddar"; a pessoa disse "certo" e fica
    const antes = { 2: { v: 'certo', nome: '' }, 6: { v: 'outro', nome: '' }, 8: { v: 'outro', nome: '' } } as const;
    const r: RespostasPorPasso = { pao: { v: 'outro', nome: 'Pão australiano' }, passos: structuredClone(antes) };
    const s = respostasDoCerto(etapas, r, passosLidos(etapas, r, v), alvo08, v, 'Pão brioche');
    assert.deepEqual(s.r.pao, { v: 'outro', nome: 'Pão australiano' });
    assert.equal(s.pao, 'Pão australiano');
    assert.deepEqual(s.r.passos[2], { v: 'certo', nome: '' });
    assert.deepEqual(s.r.passos[8], { v: 'certo', nome: '' }, '"Era outro" sem o nome não é resposta: vai como lido');
    assert.deepEqual(s.r.passos[6], { v: 'outro', nome: '' }, 'o lanche não decide: fica como estava');
    assert.equal(s.passos, 8, 'o "Era outro" sem o nome que ficou não conta');
    assert.deepEqual(r.passos, antes);
  });
});
