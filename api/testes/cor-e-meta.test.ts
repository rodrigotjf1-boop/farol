// =====================================================================
// A cor e a meta de cada ingrediente na bancada (B2): as regras, sem banco
// =====================================================================
// O protótipo aprovado pelo dono em 17/12/2026 (BA-3 e BA-4). A API
// (`src/cor-e-meta.ts`) e a tela (`web/componentes/treino/meta-do-ingrediente.ts`,
// `regra-da-bancada.ts`, `passos-puros.ts`) têm a mesma régua: aqui as duas
// lado a lado, em Node, como a planta — sem banco. As rotas, com o banco, em
// `ingredientes.test.ts` e `treino.test.ts`.
// =====================================================================

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { faltamPorPasso, semRespostas } from '../../web/componentes/treino/passos-puros.ts';
import {
  detalheDoIngrediente,
  exemplosDaMeta,
  passosNaMeta,
  REGUA_PADRAO,
  situacaoDoIngrediente,
  sorteadoParaConferir,
} from '../../web/componentes/treino/meta-do-ingrediente.ts';
import { corDaPaleta, PALETA, vocabularioDo } from '../../web/componentes/treino/regra-da-bancada.ts';
import type { EtapaDoLanche } from '../../web/lib/api.ts';
import {
  ACERTO_NA_JANELA,
  CONFERE_UM_EM,
  CORES,
  coresDosIngredientes,
  ehCor,
  JANELA,
  juntarItens,
  META_PADRAO,
  metaQueVale,
  METAS,
  naMeta,
  type FotoNaLista,
  type ItemDoBanco,
} from '../src/cor-e-meta.js';
import { chaveDoIngrediente, type IngredienteDaLoja } from '../src/ingredientes.js';

/** Um ingrediente das fichas e os produtos em que entra (pela ficha; `+id` = pelo adicional). */
const ing = (nome: string, ...produtos: string[]): IngredienteDaLoja => ({
  nome,
  produtos: produtos.map((p) => ({ produtoId: p.replace(/^\+/, ''), produto: p.replace(/^\+/, ''), adicional: p.startsWith('+') })),
});
const semRegistro = () => null;

describe('a cor e a meta: a API e a tela com a mesma régua', () => {
  it('as 12 cores são as da paleta da tela, na mesma ordem', () => {
    assert.deepEqual([...CORES], PALETA.map((p) => p.id));
    assert.equal(CORES.length, 12);
    for (const c of CORES) assert.ok(corDaPaleta(c), c);
    assert.equal(corDaPaleta('rosa'), null);
    assert.ok(ehCor('anil') && !ehCor('Anil') && !ehCor(null) && !ehCor(3));
  });

  it('a régua da tela sem a API é a da API', () => {
    assert.deepEqual(REGUA_PADRAO, { janela: JANELA, acerto: ACERTO_NA_JANELA, confereUmEm: CONFERE_UM_EM, metaPadrao: META_PADRAO });
    assert.deepEqual([...METAS], [50, 100, 120, 150, 200]);
    assert.ok((METAS as readonly number[]).includes(META_PADRAO));
    assert.equal(metaQueVale(null), 100);
    assert.equal(metaQueVale(undefined), 100);
    assert.equal(metaQueVale(150), 150);
  });

  it('"na meta" na API é "na meta" na tela, em toda a grade', () => {
    let vistos = 0;
    for (const exemplos of [1, 49, 50, 99, 100, 101, 120, 200, 250]) {
      for (const meta of METAS) {
        for (const presente of [0, 10, 49, 50]) {
          for (const reconheceu of [0, 44, 45, 46, 50]) {
            if (reconheceu > presente) continue;
            const x = { visivel: true, exemplos, meta, presente, reconheceu };
            const api = naMeta(x);
            const tela = situacaoDoIngrediente(x, REGUA_PADRAO).id === 'meta';
            assert.equal(tela, api, JSON.stringify(x));
            if (api) vistos += 1;
          }
        }
      }
    }
    assert.ok(vistos > 0, 'a grade passa por quem está na meta');
  });
});

describe('a situação e o andamento do ingrediente na tela', () => {
  const r = REGUA_PADRAO;
  const base = { visivel: true, exemplos: 30, meta: 100, presente: 14, reconheceu: 12 };

  it('não se vê de cima, sem exemplo, aprendendo e na meta', () => {
    assert.deepEqual(situacaoDoIngrediente({ ...base, visivel: false }, r), { id: 'naove', tom: 'neutro', texto: 'não se vê de cima' });
    assert.deepEqual(situacaoDoIngrediente({ ...base, exemplos: 0 }, r), { id: 'semex', tom: 'critico', texto: 'sem exemplo' });
    assert.deepEqual(situacaoDoIngrediente(base, r), { id: 'aprendendo', tom: 'atencao', texto: 'aprendendo' });
    assert.deepEqual(situacaoDoIngrediente({ ...base, exemplos: 100, presente: 50, reconheceu: 45 }, r), {
      id: 'meta',
      tom: 'ok',
      texto: 'na meta — não pergunto mais (confiro 1 em 20)',
    });
    // os exemplos da meta, mas a leitura ainda erra: continua aprendendo
    assert.equal(situacaoDoIngrediente({ ...base, exemplos: 100, presente: 50, reconheceu: 44 }, r).id, 'aprendendo');
    // reconhece, mas faltam exemplos
    assert.equal(situacaoDoIngrediente({ ...base, exemplos: 99, presente: 50, reconheceu: 50 }, r).id, 'aprendendo');
    // a meta escolhida vale: 50 exemplos bastam com a meta 50
    assert.equal(situacaoDoIngrediente({ ...base, exemplos: 50, meta: 50, presente: 50, reconheceu: 45 }, r).id, 'meta');
  });

  it('a linha de baixo: o que falta, pela janela', () => {
    assert.equal(detalheDoIngrediente({ ...base, visivel: false }, r), 'não entra na meta');
    assert.equal(detalheDoIngrediente({ ...base, exemplos: 0 }, r), 'ganha exemplo quando um lanche com ele for conferido');
    assert.equal(detalheDoIngrediente(base, r), 'reconhece 12 de 14');
    assert.equal(detalheDoIngrediente({ ...base, presente: 50, reconheceu: 46 }, r), 'reconhece 46 dos últimos 50');
    assert.equal(detalheDoIngrediente({ ...base, exemplos: 100, presente: 50, reconheceu: 40 }, r), 'reconhece 40 dos últimos 50: falta chegar a 9 em 10');
    assert.equal(detalheDoIngrediente({ ...base, exemplos: 120, presente: 20, reconheceu: 20 }, r), 'reconhece 20 de 20: falta chegar a 9 em 10');
    assert.equal(detalheDoIngrediente({ ...base, exemplos: 100, presente: 50, reconheceu: 47 }, r), 'reconhece 47 dos últimos 50');
  });

  it('os exemplos que contam para a meta, e o total quando passa dela', () => {
    assert.deepEqual(exemplosDaMeta({ exemplos: 30, meta: 100 }), { contam: 30, meta: 100, aoTodo: null, parte: 0.3 });
    assert.deepEqual(exemplosDaMeta({ exemplos: 100, meta: 100 }), { contam: 100, meta: 100, aoTodo: null, parte: 1 });
    assert.deepEqual(exemplosDaMeta({ exemplos: 133, meta: 100 }), { contam: 100, meta: 100, aoTodo: 133, parte: 1 });
    assert.deepEqual(exemplosDaMeta({ exemplos: 0, meta: 0 }), { contam: 0, meta: 1, aoTodo: null, parte: 0 }, 'meta zero não divide por zero');
  });
});

describe('a cor automática', () => {
  const nome = (m: Map<string, string | null>, n: string) => m.get(chaveDoIngrediente(n));

  it('na ordem das fichas, a que menos aparece nos mesmos lanches; fora deles, pode repetir', () => {
    const cores = coresDosIngredientes(
      [ing('Blend da casa', 'p1'), ing('Queijo prato', 'p1'), ing('Bacon fatiado', 'p1'), ing('Alface', 'p2'), ing('Cebola roxa', 'p2', 'p1')],
      semRegistro,
    );
    assert.equal(nome(cores, 'Blend da casa'), 'vermelho');
    assert.equal(nome(cores, 'Queijo prato'), 'laranja');
    assert.equal(nome(cores, 'Bacon fatiado'), 'ambar');
    assert.equal(nome(cores, 'Alface'), 'vermelho', 'outro lanche: o vermelho não confunde');
    // no p1: vermelho, laranja e âmbar; no p2: vermelho — a primeira que nenhum dos dois tem
    assert.equal(nome(cores, 'Cebola roxa'), 'amarelo');
  });

  it('o adicional também é o mesmo lanche', () => {
    const cores = coresDosIngredientes([ing('Blend da casa', 'p1'), ing('Ovo frito', '+p1')], semRegistro);
    assert.equal(nome(cores, 'Ovo frito'), 'laranja');
  });

  it('a escolhida vale, e escolher a de um nunca muda a de outro', () => {
    const lista = [ing('Blend da casa', 'p1'), ing('Queijo prato', 'p1'), ing('Bacon fatiado', 'p1')];
    const escolheu = (n: string) => (chaveDoIngrediente(n) === 'queijo prato' ? { visivel: true, corSalva: 'vermelho' as const } : null);
    const cores = coresDosIngredientes(lista, escolheu);
    assert.equal(nome(cores, 'Queijo prato'), 'vermelho', 'a escolhida, mesmo igual à de um vizinho');
    assert.equal(nome(cores, 'Blend da casa'), 'vermelho');
    assert.equal(nome(cores, 'Bacon fatiado'), 'ambar', 'a mesma de antes da escolha');
  });

  it('o pão e o que não se vê de cima: sem cor, e não gastam cor', () => {
    const naoVe = (n: string) => (chaveDoIngrediente(n) === 'sal' ? { visivel: false, corSalva: 'azul' as const } : null);
    const cores = coresDosIngredientes([ing('Pão brioche', 'p1'), ing('Sal', 'p1'), ing('Blend da casa', 'p1')], naoVe);
    assert.equal(nome(cores, 'Pão brioche'), null);
    assert.equal(nome(cores, 'Sal'), null, 'nem a escolhida antes de virar "não se vê"');
    assert.equal(nome(cores, 'Blend da casa'), 'vermelho');
  });

  it('passou de 12 no mesmo lanche: a menos usada, a primeira da paleta no empate', () => {
    const lista = Array.from({ length: 14 }, (_, j) => ing(`Item ${j + 1}`, 'p1'));
    const cores = coresDosIngredientes(lista, semRegistro);
    assert.deepEqual(lista.slice(0, 12).map((i) => nome(cores, i.nome)), [...CORES]);
    assert.equal(nome(cores, 'Item 13'), 'vermelho');
    assert.equal(nome(cores, 'Item 14'), 'laranja');
  });

  it('o mesmo ingrediente escrito de dois jeitos é um só', () => {
    const cores = coresDosIngredientes([ing('Blend da casa', 'p1'), ing('Blend  da Casa', 'p1'), ing('Queijo prato', 'p1')], semRegistro);
    assert.equal(cores.size, 2);
    assert.equal(nome(cores, 'Queijo prato'), 'laranja');
  });
});

describe('os registros do ingrediente: quem manda na cor e na meta', () => {
  let n = 0;
  const foto = (): FotoNaLista => ({ id: `f${++n}`, largura: 10, altura: 10, legenda: null, criadoEm: '2026-12-18T00:00:00Z' });
  const item = (nome: string, x: Partial<ItemDoBanco> = {}): ItemDoBanco => ({
    id: `i-${nome}`,
    nome,
    tipo: 'item',
    visivel: true,
    cor: null,
    meta: null,
    fotos: [],
    exemplos: 0,
    ...x,
  });
  const fichas = [ing('Queijo prato', 'p1'), ing('Blend da casa', 'p1')];

  it('o registro com o nome da ficha manda, mesmo com menos fotos; fotos e exemplos somados', () => {
    assert.equal(chaveDoIngrediente('Queijo de prato'), chaveDoIngrediente('Queijo prato'), 'a mesma chave');
    const j = juntarItens(
      fichas,
      [item('Queijo de prato', { cor: 'azul', meta: 200, fotos: [foto(), foto()], exemplos: 9 }), item('Queijo prato', { cor: 'verde', meta: 150, exemplos: 1 })],
      new Map(),
    )('Queijo prato')!;
    assert.deepEqual([j.id, j.corSalva, j.metaSalva, j.fotos.length, j.exemplos], ['i-Queijo prato', 'verde', 150, 2, 10]);
  });

  it('sem o nome da ficha, o que tem mais fotos e exemplos', () => {
    const j = juntarItens(
      fichas,
      [item('Queijo de prato', { cor: 'azul', exemplos: 1 }), item('Queijos  prato', { cor: 'anil', fotos: [foto()], exemplos: 3 })],
      new Map(),
    )('Queijo prato')!;
    assert.equal(j.corSalva, 'anil');
  });

  it('a cor fora da paleta não vale; sem registro, a meta é a padrão', () => {
    const j = juntarItens(fichas, [item('Queijo prato', { cor: 'rosa' })], new Map())('Queijo prato')!;
    assert.equal(j.corSalva, null);
    assert.equal(metaQueVale(j.metaSalva), 100);
    assert.equal(juntarItens(fichas, [], new Map())('Blend da casa'), null);
  });

  it('o outro nome soma no ingrediente das fichas; o nome escrito à mão nunca manda', () => {
    const outros = new Map([[chaveDoIngrediente('Hambúrguer'), 'Blend da casa']]);
    const j = juntarItens(
      fichas,
      [item('Hambúrguer', { exemplos: 4 }), item('Blend da casa', { tipo: 'fora', cor: 'magenta', exemplos: 2 })],
      outros,
    )('Blend da casa')!;
    assert.equal(j.exemplos, 6);
    assert.equal(j.id, 'i-Hambúrguer');
    assert.equal(j.corSalva, null, 'o tipo "fora" soma exemplos, não escolhe cor');
  });

  it('o nome escrito à mão que não está em nenhuma ficha fica de fora (nem vira ingrediente, nem soma)', () => {
    const juntos = juntarItens(
      fichas,
      [item('Picles', { tipo: 'fora', cor: 'verde', exemplos: 3, fotos: [foto()] }), item('Queijo prato', { exemplos: 2 })],
      new Map(),
    );
    assert.equal(juntos('Picles'), null, 'o "fora" sem ficha não aparece');
    assert.equal(juntos('Queijo prato')!.exemplos, 2, 'e não soma em outro');
  });
});

describe('a conferência: o passo na meta não é cobrado', () => {
  const etapa = (x: Partial<EtapaDoLanche>): EtapaDoLanche => ({
    hora: '2026-12-18T20:00:00Z',
    lado: 'esquerda' as EtapaDoLanche['lado'],
    inicio: false,
    leu: null,
    candidatos: [],
    vezes: 1,
    quadro: null,
    quadroId: null,
    tipo: 'passo',
    nota: 0.9,
    ...x,
  });
  const QUEIJO = ['Queijo prato'];
  const ETAPAS = [
    etapa({ tipo: 'comeco', leu: null }), // 0: o pão
    etapa({ leu: 'Queijo prato', candidatos: QUEIJO }), // 1: alta, um nome → na meta
    etapa({ leu: 'Queijo prato', candidatos: QUEIJO, nota: 0.55 }), // 2: certeza média → cobra
    etapa({ leu: 'Queijo prato', candidatos: [...QUEIJO, 'Queijo cheddar'] }), // 3: dois nomes → cobra
    etapa({ tipo: 'vazio', leu: 'Queijo prato', candidatos: QUEIJO }), // 4: o juiz tirou → cobra
    etapa({ leu: 'Bacon fatiado', candidatos: ['Bacon fatiado'] }), // 5: fora da meta → cobra
    etapa({ leu: 'Hambúrguer', candidatos: ['Blend da casa'] }), // 6: o outro nome do Blend, na meta
    etapa({ tipo: 'provisorio', leu: 'QUEIJO PRATO', candidatos: QUEIJO }), // 7: provisório também
    etapa({ tipo: 'fechou', leu: 'Queijo prato', candidatos: QUEIJO }), // 8: não se confere
  ];
  const NA_META = ['Queijo prato', 'Blend da casa'];
  const OUTROS = { [chaveDoIngrediente('Hambúrguer')]: 'Blend da casa' };

  it('só o lido com certeza alta e um nome só, de um ingrediente na meta (ou de um outro nome dele)', () => {
    assert.deepEqual([...passosNaMeta('lanche-1', ETAPAS, NA_META, 0, OUTROS)], [1, 6, 7]);
    assert.deepEqual([...passosNaMeta('lanche-1', ETAPAS, NA_META, 0)], [1, 7], 'sem o outro nome, o "Hambúrguer" é cobrado');
    assert.deepEqual([...passosNaMeta('lanche-1', ETAPAS, [], 0, OUTROS)], [], 'ninguém na meta');
    assert.deepEqual([...passosNaMeta('lanche-1', ETAPAS, ['Bacon fatiado'], 0)], [5]);
  });

  it('1 em 20 continua cobrado: o sorteio é pelo lanche e pelo passo, sempre igual', () => {
    let sorteados = 0;
    const total = 4000 * 5;
    for (let l = 0; l < 4000; l++) for (let p = 1; p <= 5; p++) if (sorteadoParaConferir(`lanche-${l}`, p, 20)) sorteados += 1;
    const taxa = sorteados / total;
    assert.ok(taxa > 0.04 && taxa < 0.06, `1 em 20: ${taxa}`);
    assert.equal(sorteadoParaConferir('lanche-7', 3, 20), sorteadoParaConferir('lanche-7', 3, 20));
    assert.ok(sorteadoParaConferir('x', 1, 1), 'um em um: sempre');
    assert.ok(!sorteadoParaConferir('x', 1, 0), 'zero: nunca');

    // o lanche em que o passo 1 sai sorteado: ele volta a ser cobrado; o 7 continua de fora (se não saiu também)
    let id = '';
    for (let l = 0; !id && l < 100_000; l++) if (sorteadoParaConferir(`l${l}`, 1, 20) && !sorteadoParaConferir(`l${l}`, 7, 20) && !sorteadoParaConferir(`l${l}`, 6, 20)) id = `l${l}`;
    assert.ok(id, 'há lanche em que só o passo 1 sai sorteado');
    assert.deepEqual([...passosNaMeta(id, ETAPAS, NA_META, 20, OUTROS)], [6, 7]);
    assert.deepEqual([...passosNaMeta(id, ETAPAS, NA_META, 20, OUTROS)], [6, 7], 'de novo, o mesmo');
  });

  it('"Faltam N respostas" não conta o passo na meta sem resposta; respondido pela metade, conta', () => {
    const r = semRespostas();
    const todos = faltamPorPasso(ETAPAS, r);
    assert.equal(todos, 8, 'os 7 passos conferíveis e o pão');
    const naMeta = passosNaMeta('lanche-1', ETAPAS, NA_META, 0, OUTROS);
    assert.equal(faltamPorPasso(ETAPAS, r, naMeta), 5);
    // "era outro" sem o nome, num passo na meta: a pessoa começou, conta
    const meio = { ...r, passos: { 1: { v: 'outro' as const, nome: ' ' } } };
    assert.equal(faltamPorPasso(ETAPAS, meio, naMeta), 6);
    // respondido, não falta — na meta ou não
    const certo = { ...r, pao: { v: 'certo' as const, nome: '' }, passos: { 1: { v: 'certo' as const, nome: '' }, 2: { v: 'nada' as const, nome: '' } } };
    assert.equal(faltamPorPasso(ETAPAS, certo, naMeta), 3);
  });
});

describe('a cor que a API manda pinta a bancada', () => {
  const fichas = (...produtos: string[]) => ({ fichas: produtos, adicional: [] as string[] });
  const DO_LANCHE = {
    ingredientes: ['Pão brioche', 'Blend da casa', 'Queijo prato', 'Bacon fatiado', 'Sal'],
    outrosNomes: {},
    naoSeVe: ['sal'],
    lanchesDoIngrediente: {
      'Pão brioche': fichas('X'),
      'Blend da casa': fichas('X'),
      'Queijo prato': fichas('X'),
      'Bacon fatiado': fichas('X'),
      Sal: fichas('X'),
    },
    produtos: [{ id: 'x', nome: 'X' }],
    familias: [],
  };
  const de = (n: string) => PALETA.find((p) => p.id === n)!;

  it('a escolhida ou a automática pela id; id que a paleta não tem e quem não veio ficam sem cor', () => {
    const v = vocabularioDo({ ...DO_LANCHE, cores: { 'Blend da casa': 'azul', 'QUEIJO PRATO': 'azul', 'Bacon fatiado': 'rosa', 'Pão brioche': 'vermelho', Sal: 'verde' } });
    assert.deepEqual(v.cor.get('blend casa'), { c: de('azul').c, t: de('azul').t });
    assert.deepEqual(v.cor.get('queijo prato'), { c: de('azul').c, t: de('azul').t }, 'pela chave');
    assert.equal(v.cor.has('bacon fatiado'), false, 'id fora da paleta');
    assert.equal(v.cor.has('pao brioche'), false, 'o pão nunca');
    assert.equal(v.cor.has('sal'), false, 'o que não se vê nunca');
    const semNada = vocabularioDo({ ...DO_LANCHE, cores: {} });
    assert.equal(semNada.cor.size, 0, 'a API da B2 sem cor nenhuma: ninguém pintado');
  });

  it('a API de antes da B2 (sem `cores`): a paleta na ordem do cadastro, como na B1', () => {
    const v = vocabularioDo(DO_LANCHE);
    assert.deepEqual([...v.cor.keys()], ['blend casa', 'queijo prato', 'bacon fatiado']);
    assert.deepEqual(v.cor.get('bacon fatiado'), { c: PALETA[2]!.c, t: PALETA[2]!.t });
  });
});
