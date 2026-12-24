// O treino automático da bancada (B3; migration 067), de ponta a ponta na API, com Postgres real:
//
//   - desligado (de fábrica), o lanche entra como sempre entrou;
//   - o cartão: quem vê, quem liga (a diretoria), a loja sem o pacote novo (409), o resumo da noite — desta vez: o que
//     chegou depois de ligar, também a noite guardada que sobe logo depois (ERR-181);
//   - a loja pergunta quantos lanches mandar (`contratos/envio-do-treino.json`), e a pergunta fica anotada;
//   - ligado, o lanche que bate com UM dos pedidos que ficaram prontos no KDS logo depois dele (ERR-185: do fim do lanche
//     até 90 s, as duas pontas) é conferido pelo Farol, pelo mesmo caminho da pessoa, sem pessoa; o confirmado sozinho fica
//     fora das contas, da meta, das sugestões e dos conferidos que descem (B3-6) — e a pessoa que confere de novo faz dele
//     um "revisto", que volta a contar;
//   - a leitura que serve em lanches demais da noite fica para a pessoa: pode ser coincidência (ERR-185);
//   - a regra ficou mais exigente: o que a anterior confirmou sozinha passa pela de agora, e o que não passa volta para a
//     pessoa e deixa de ensinar;
//   - dois pedidos com o mesmo lanche: para a pessoa, com os números; 1 em 20 dos que passam também (o sorteio);
//   - sem a fila da noite: a amostra para a pessoa, o resto pulado e sem as fotos, e o reenvio não o traz de volta;
//   - a fila só vale com a loja ligada ao Regem, guardada desde antes do começo e lida depois do último instante em que o
//     pedido do lanche ainda podia ficar pronto;
//   - a conferência que a regra montou e não passa fica para a pessoa, com o porquê;
//   - o que espera a pessoa há mais de 7 dias sai, sem as fotos; o que a pessoa pulou fica na lista (e o reenvio não o
//     decide de novo); o que chegou com o treino desligado nunca sai.
// Sem banco: a fila que vale, os combos da base e o lanche como a regra lê.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';

import type { FastifyInstance } from 'fastify';
import pg from 'pg';

import { criarApp } from '../src/app.js';
import { fnv1a } from '../src/bancada/passos-puros.js';
import { AUDITORIA_UM_EM } from '../src/bancada/regra-da-bancada.js';
import type { LeituraDaCozinha } from '../src/cozinha-guardada.js';
import { contarBase, impressaoDaBase, type Base, type Produto } from '../src/fichas.js';
import {
  combosDaBase,
  decidirPeloFarol,
  filaValeParaOLanche,
  foraDaBancada,
  lancheParaARegra,
  REGRA_DO_TREINO,
  resumoDaNoite,
  reverOsConfirmados,
  TIRADO_PELO_FAROL,
  tirarOsQueEsperamDemais,
  TREINO_AUTOMATICO,
  type LancheRecebido,
} from '../src/treino-automatico.js';
import { lerLancheDeTreino, type EtapaLida } from '../src/treino.js';

const ler = (arquivo: string) => JSON.parse(readFileSync(new URL(`../../contratos/${arquivo}`, import.meta.url), 'utf8'));
const BASE = (ler('fichas-da-loja.json') as { resposta: { base: Base } }).resposta.base;
/** A base da loja do teste: a do contrato e o X-Frango — o blend e o queijo que o Farol viu não cabem nele. */
const BASE_DA_LOJA = ((): Base => {
  const b = JSON.parse(JSON.stringify(BASE)) as Base;
  const xb = b.produtos.find((p) => p.nome === 'X-Burger')!;
  const [pao, , queijo, cebola] = xb.ficha!.ingredientes;
  b.produtos.push({
    ...xb,
    id: randomUUID(),
    nome: 'X-Frango',
    codigo: null,
    variacoes: [],
    adicionais: [],
    ficha: { ...xb.ficha!, id: randomUUID(), nome: 'X-Frango', ingredientes: [pao!, { ...queijo!, nome: 'Frango grelhado' }, cebola!] },
  });
  return b;
})();
const ENVIO = ler('envio-do-treino.json') as {
  rota: string;
  chaves: string[];
  ligado: { status: number; corpo: { ligado: boolean; porNoite: number | null } };
  desligado: { status: number; corpo: { ligado: boolean; porNoite: number | null } };
};
type Corpo = {
  gravacao: { chave: string; pontoId: string | null; inicio: string; fim: string; origem: string };
  lanche: { chave: string; abertoEm: string; fechouEm: string; etapas: EtapaLida[] } & Record<string, unknown>;
  quadros: Array<{ imagemBase64: string }>;
};
const POR_PASSOS = (ler('lanche-de-treino.json') as { porPassos: { corpo: Corpo } }).porPassos.corpo;

const URL_DO_BANCO = process.env.DATABASE_URL;
const marca = `teste-b3-${randomUUID().slice(0, 8)}`;
const ADMIN = 'admin-de-teste-b3';
const SENHA = 'uma senha longa o bastante';

/** A noite do dia `dia` (21 = a do contrato), com a gravação da noite e o lanche às 20:12. */
function corpo(chave: string, { dia = 21, etapas }: { dia?: number; etapas?: (e: EtapaLida[]) => EtapaLida[] } = {}): Corpo {
  const c = JSON.parse(JSON.stringify(POR_PASSOS)) as Corpo;
  const d = String(dia).padStart(2, '0');
  const seguinte = String(dia + 1).padStart(2, '0');
  c.gravacao.chave = `ao-vivo-canal-04-2026-10-${d}`;
  c.gravacao.inicio = `2026-10-${d}T19:00:00-03:00`;
  c.gravacao.fim = `2026-10-${seguinte}T03:00:00-03:00`;
  c.lanche.chave = chave;
  c.lanche.abertoEm = `2026-10-${d}T20:12:37-03:00`;
  c.lanche.fechouEm = `2026-10-${d}T20:15:47-03:00`;
  if (etapas) c.lanche.etapas = etapas(c.lanche.etapas);
  return c;
}
/** O lanche do contrato com o queijo também visto: blend + queijo de blend, queijo e cebola (o sal não se vê) = 2/3. */
const comQueijo = (e: EtapaLida[]): EtapaLida[] => [
  e[0]!,
  e[1]!,
  { ...e[1]!, metade: 1, leu: 'Queijo prato', candidatos: ['Queijo prato'], nota: 0.71, quadro: 2, hora: '2026-10-21T20:13:30-03:00' } as EtapaLida,
  ...e.slice(2),
];
/** Uma chave de lanche cujo sorteio dá (ou não) o 1 em 20 da pessoa — o sorteio é pela gravação e pela chave. */
function chaveDoSorteio(gravacao: string, auditoria: boolean, prefixo: string): string {
  for (let i = 0; ; i += 1) {
    const chave = `${prefixo}-${i}`;
    if ((fnv1a(`${gravacao}/${chave}`) % AUDITORIA_UM_EM === 0) === auditoria) return chave;
  }
}

describe('o treino automático (B3): a fila que vale, os combos e o lanche como a regra lê (sem banco)', () => {
  // o lanche do contrato: começou 20:12:37 e fechou 20:15:47 (−03:00)
  const em = new Date('2026-10-21T23:12:37Z');
  const fechou = new Date('2026-10-21T23:15:47Z');
  const boa: LeituraDaCozinha = { ligada: true, guardandoDesde: '2026-10-21T21:00:00Z', lidaEm: '2026-10-22T06:00:00Z', desfecho: 'lida' };

  it('a fila vale com a loja ligada ao Regem, guardando desde antes do começo e lida depois do fim — as bordas valem', () => {
    assert.equal(filaValeParaOLanche(boa, em, fechou), true);
    assert.equal(filaValeParaOLanche({ ...boa, guardandoDesde: em.toISOString(), lidaEm: fechou.toISOString() }, em, fechou), true);
    const naoVale: Array<[string, LeituraDaCozinha]> = [
      ['a loja desligada do Regem', { ...boa, ligada: false }],
      ['a nuvem nunca guardou a fila', { ...boa, guardandoDesde: null }],
      ['a nuvem nunca leu', { ...boa, lidaEm: null }],
      ['guardando desde um segundo depois do começo', { ...boa, guardandoDesde: '2026-10-21T23:12:38Z' }],
      ['lida um segundo antes do fim', { ...boa, lidaEm: '2026-10-21T23:15:46Z' }],
    ];
    for (const [caso, leitura] of naoVale) assert.equal(filaValeParaOLanche(leitura, em, fechou), false, caso);
  });

  it('os combos da base: o que cada um leva pelo nome de hoje; o produto que saiu da base fica pelo nome gravado', () => {
    const b = JSON.parse(JSON.stringify(BASE)) as Base;
    b.produtos.find((p) => p.nome === 'X-Burger')!.nome = 'X-Burger da casa';
    const combo = b.produtos.find((p) => p.combo.length > 0)!;
    combo.combo.push({ produtoId: 'sumiu-da-base', nome: 'Batata média', quantidade: 1 });
    assert.deepEqual(combosDaBase(b), [{ id: combo.id, nome: 'Combo da casa', leva: ['Refrigerante lata', 'X-Burger da casa', 'Batata média'] }]);
    assert.deepEqual(combosDaBase(null), []);
  });

  it('o lanche como a regra lê: por passos só com as metades, o recorte só do quadro que chegou, a cozinha pela base', async () => {
    const b = JSON.parse(JSON.stringify(BASE)) as Base;
    // o X-Burger congelado (para levar): tem ficha, mas não passa pela cozinha — não é um lanche da bancada
    b.produtos.push({ ...b.produtos.find((p) => p.nome === 'X-Burger')!, id: 'xb-congelado', nome: 'X-Burger congelado', cozinha: false });
    const semBanco = { query: async () => ({ rows: [] }) } as unknown as pg.Pool;
    const fichas = { base: b, invisiveis: new Set(['sal']) };
    // chegaram 2 quadros: o recorte do vazio (o quadro 2) não veio
    const recebido: LancheRecebido = { gravacao: 'g', chave: 'c', abertoEm: null, fechouEm: null, etapas: POR_PASSOS.lanche.etapas, pecas: null, quadros: 2 };
    const d = await lancheParaARegra(semBanco, 'loja', fichas, recebido);
    assert.equal(d.id, 'g/c');
    assert.equal(d.porPassos, true);
    assert.deepEqual(d.etapas.map((e) => e.quadroId), ['quadro-0', 'quadro-1', null, null, null]);
    assert.deepEqual(d.produtos.map((p) => p.nome), ['X-Burger']);
    assert.deepEqual(d.foraDaCozinha?.map((p) => p.nome), ['Refrigerante lata', 'X-Burger congelado']);
    // sem as metades (o lanche lido antes dos passos): não é por passos
    const semMetades = POR_PASSOS.lanche.etapas.map((e) => {
      const { metade: _metade, ...resto } = e;
      return resto as EtapaLida;
    });
    assert.equal((await lancheParaARegra(semBanco, 'loja', fichas, { ...recebido, etapas: semMetades })).porPassos, false);
  });

  it('o que não é lanche da bancada: a lata, e o produto sem ficha numa categoria sem lanche (a noite real de 21/12)', async () => {
    const b = JSON.parse(JSON.stringify(BASE)) as Base;
    const xb = b.produtos.find((p) => p.nome === 'X-Burger')!;
    const semFicha = (id: string, nome: string, categoria: string | null, mais: Partial<Produto> = {}): Produto => ({
      ...xb,
      id,
      nome,
      categoria,
      ficha: null,
      combo: [],
      adicionais: [],
      cozinha: true,
      ...mais,
    });
    const lancheNaOpcao = [{ nome: 'O lanche', tipo: 'adicionar' as const, opcoes: [{ id: null, nome: 'X-Burger - com bacon', codigo: null, efeito: { tipo: 'nada' as const } }] }];
    b.produtos.push(
      // na loja em que o Regem manda tudo ao KDS, a bebida, o sorvete e a porção "passam pela cozinha", sem ficha
      semFicha('coca', 'Coca-Cola 1,5 L', 'Bebidas'),
      semFicha('shake', 'Milk-shake 500 ml', 'Sorvetes'),
      semFicha('porcao', 'Batata com cheddar', 'Porções'),
      // sem ficha, na categoria do X-Burger: pode ser o lanche que a câmera vê
      semFicha('kids', 'Trio kids', 'Burgers'),
      // o combo que escolhe o lanche na opção, e o outro combo da mesma categoria, sem lanche nas opções
      semFicha('familia', 'Combo família', 'Combos', { adicionais: lancheNaOpcao }),
      semFicha('dois', 'Dois burgers + batata', 'Combos'),
      // a porção com ficha (sem pão) não é "sem ficha": a regra a lê pela ficha, como antes
      { ...semFicha('aneis', 'Anéis de cebola', 'Porções'), ficha: { id: 'f-aneis', nome: 'Anéis de cebola', ingredientes: [{ ...xb.ficha!.ingredientes[1]!, nome: 'Cebola empanada' }] } },
    );
    assert.deepEqual(foraDaBancada(b).map((p) => p.nome), ['Refrigerante lata', 'Coca-Cola 1,5 L', 'Milk-shake 500 ml', 'Batata com cheddar']);
    const semBanco = { query: async () => ({ rows: [] }) } as unknown as pg.Pool;
    const recebido: LancheRecebido = { gravacao: 'g', chave: 'c', abertoEm: null, fechouEm: null, etapas: POR_PASSOS.lanche.etapas, pecas: null, quadros: 2 };
    const d = await lancheParaARegra(semBanco, 'loja', { base: b, invisiveis: new Set(['sal']) }, recebido);
    assert.deepEqual(d.foraDaCozinha?.map((p) => p.id), foraDaBancada(b).map((p) => p.id));
    // a planilha, sem categorias: tudo cai na categoria dos lanches — só a lata fica de fora, como antes
    const semCategorias = { ...b, produtos: b.produtos.map((p) => ({ ...p, categoria: null })) };
    assert.deepEqual(foraDaBancada(semCategorias).map((p) => p.nome), ['Refrigerante lata']);
    assert.deepEqual(foraDaBancada(null), []);
  });
});

describe('o treino automático (B3, Postgres real)', { skip: !URL_DO_BANCO && 'sem DATABASE_URL' }, () => {
  let pool: pg.Pool;
  let app: FastifyInstance;
  let adminAntes: string | undefined;
  let lojaId = '';
  let tenantId = '';
  let token = '';
  let cookie = ''; // a diretoria (presidente)
  let cookieGerente = '';
  let cookieVizinho = '';
  const amostraAntes = TREINO_AUTOMATICO.amostraSemFila;

  async function entrar(tenant: string, email: string, nivel: string) {
    await app.inject({ method: 'POST', url: '/v1/distribuicao/usuarios', headers: { 'x-farol-admin': ADMIN }, payload: { tenantId: tenant, nome: `Pessoa ${nivel}`, email, senha: SENHA, nivel } });
    const r = await app.inject({ method: 'POST', url: '/v1/sessao', payload: { email, senha: SENHA } });
    const b = r.headers['set-cookie'];
    return (Array.isArray(b) ? b[0]! : String(b)).split(';')[0]!;
  }
  async function novoAgente(loja: string, quem: string) {
    const a = (await app.inject({ method: 'POST', url: '/v1/distribuicao/agentes', headers: { 'x-farol-admin': ADMIN }, payload: { lojaId: loja, nome: `PC ${quem}` } })).json();
    const ativar = await app.inject({ method: 'POST', url: '/v1/agentes/ativar', headers: { authorization: `Bearer ${a.token}` }, payload: { fingerprint: `fp-${quem}-${randomUUID().slice(0, 6)}` } });
    assert.equal(ativar.statusCode, 200, ativar.body);
    return a.token as string;
  }
  const mandar = (c: unknown) => app.inject({ method: 'POST', url: '/v1/agentes/treino/lanches', headers: { authorization: `Bearer ${token}` }, payload: c as object });
  const cartao = (comCookie = cookie, loja = lojaId) => app.inject({ method: 'GET', url: `/v1/lojas/${loja}/treino/automatico`, headers: { cookie: comCookie } });
  const ligar = (corpoDoPut: unknown, comCookie = cookie, loja = lojaId) =>
    app.inject({ method: 'PUT', url: `/v1/lojas/${loja}/treino/automatico`, headers: { cookie: comCookie }, payload: corpoDoPut as object });
  const envio = (comToken: string | null = token) =>
    app.inject({ method: 'GET', url: '/v1/agentes/treino/envio', headers: comToken ? { authorization: `Bearer ${comToken}` } : {} });
  const lista = () => app.inject({ method: 'GET', url: `/v1/lojas/${lojaId}/treino`, headers: { cookie } });
  const doLanche = async (id: string) =>
    (await pool.query('select situacao, produto, conferido_por, pelo_farol, pelo_farol_detalhe, resposta from treino_lanche where id = $1', [id])).rows[0];
  const quadros = async (id: string) => (await pool.query('select count(*)::int as n from treino_quadro where lanche_id = $1', [id])).rows[0].n as number;
  /**
   * Um pedido da fila guardada, com um item: entrou às 20:10 (ou `hora`) da noite `dia` e ficou pronto às 20:16:20 (ou
   * `pronto`) — 33 s depois de o lanche destes testes fechar (20:15:47).
   */
  async function pedido(id: string, numero: number, descricao: string, dia = 21, hora = '20:10:00', pronto = '20:16:20') {
    const em = (h: string) => `2026-10-${String(dia).padStart(2, '0')}T${h}-03:00`;
    await pool.query(
      `insert into pedido_da_cozinha (loja_id, regem_pedido_id, numero, origem, canal, consumo, etapa, entrou_em, pronto_em, itens)
       values ($1, $2, $3, 'pdv', 'balcao', 'local', 'pronto', $4, $5, $6)`,
      [lojaId, id, numero, em(hora), em(pronto), JSON.stringify([{ id: `${id}-1`, descricao, quantidade: 1, escolhas: [] }])],
    );
  }

  before(async () => {
    adminAntes = process.env.FAROL_ADMIN_TOKEN;
    process.env.FAROL_ADMIN_TOKEN = ADMIN;
    pool = new pg.Pool({ connectionString: URL_DO_BANCO });
    app = criarApp(pool, { logger: false });
    await app.ready();
    const conta = (await app.inject({ method: 'POST', url: '/v1/distribuicao/lojas', headers: { 'x-farol-admin': ADMIN }, payload: { tenant: { nome: marca }, loja: { nome: 'Matriz' }, setores: [{ nome: 'Cozinha' }] } })).json();
    lojaId = conta.loja.id;
    tenantId = conta.tenantId;
    cookie = await entrar(tenantId, `pres-${marca}@e.com`, 'presidente');
    cookieGerente = await entrar(tenantId, `ger-${marca}@e.com`, 'gerente');
    token = await novoAgente(lojaId, marca);
    const { produtos, comFicha } = contarBase(BASE_DA_LOJA);
    await pool.query(
      `insert into fichas_da_loja (loja_id, tenant_id, fonte, conteudo, impressao, produtos, com_ficha) values ($1, $2, 'planilha', $3, $4, $5, $6)`,
      [lojaId, tenantId, JSON.stringify(BASE_DA_LOJA), impressaoDaBase(BASE_DA_LOJA), produtos, comFicha],
    );
    // os outros pedidos da noite de 21/10, antes do lanche: 20 X-Frango (a leitura não serve neles)
    for (let i = 0; i < 20; i += 1) {
      const minuto = String(20 + i).padStart(2, '0');
      await pedido(`outro-${marca}-${i}`, 100 + i, 'X-Frango', 21, `18:${minuto}:00`, `19:${minuto}:00`);
    }
    // o sal não se vê de cima: a ficha do X-Burger, para a bancada, é blend, queijo e cebola
    await pool.query(`insert into base_conhecimento (loja_id, tipo, nome, visivel) values ($1, 'item', 'Sal', false)`, [lojaId]);
    // a loja ligada ao Regem, e a fila guardada desde antes da noite de 21/10 até depois dela
    await pool.query(
      `insert into regem_loja (tenant_id, loja_id, regem_loja_id, regem_loja_nome, regem_empresa_nome, acesso_cifrado, ligado_em)
       values ($1, $2, $3, 'Matriz', 'Empresa', 'cifrado-de-teste', now())`,
      [tenantId, lojaId, randomUUID()],
    );
    await pool.query(
      `insert into cozinha_leitura (loja_id, guardando_desde, lida_em, desfecho) values ($1, '2026-10-21T18:00:00-03:00', '2026-10-22T03:00:00-03:00', 'lida')`,
      [lojaId],
    );
    const vizinha = (await app.inject({ method: 'POST', url: '/v1/distribuicao/lojas', headers: { 'x-farol-admin': ADMIN }, payload: { tenant: { nome: `${marca}-vizinha` }, loja: { nome: 'Vizinha' }, setores: [{ nome: 'Cozinha' }] } })).json();
    cookieVizinho = await entrar(vizinha.tenantId, `pres-${marca}-viz@e.com`, 'presidente');
  });

  after(async () => {
    TREINO_AUTOMATICO.amostraSemFila = amostraAntes;
    if (adminAntes === undefined) delete process.env.FAROL_ADMIN_TOKEN;
    else process.env.FAROL_ADMIN_TOKEN = adminAntes;
    await app?.close();
    await pool?.query('delete from tenant where nome like $1', [`${marca}%`]);
    await pool?.end();
  });

  it('desligado (de fábrica), o lanche entra como sempre entrou', async () => {
    const r = await mandar(corpo('desligado-1', { etapas: comQueijo }));
    assert.equal(r.statusCode, 201, r.body);
    assert.equal(r.json().peloFarol, undefined);
    assert.equal(r.json().conferido, false);
    const l = await doLanche(r.json().lancheId);
    assert.deepEqual([l.situacao, l.pelo_farol], ['conferir', null]);
  });

  it('o cartão: quem vê, quem liga, e a loja sem o pacote novo não liga', async () => {
    const c = await cartao();
    assert.equal(c.statusCode, 200, c.body);
    const b = c.json();
    assert.deepEqual([b.ligado, b.lojaPerguntou, b.podeLigar, b.noite, b.mudouEm], [false, false, true, null, null]);
    assert.deepEqual(b.regra, {
      parteDaFicha: 0.4,
      notaSemDuvida: 0.55,
      auditoriaUmEm: 20,
      prontoAteS: 90,
      coincidencia: 0.2,
      amostraSemFila: TREINO_AUTOMATICO.amostraSemFila,
      diasParaConferir: 7,
      porNoite: 200,
    });
    assert.equal((await cartao(cookieGerente)).json().podeLigar, false, 'o gerente vê, mas não liga');
    assert.equal((await cartao(cookieVizinho)).statusCode, 404, 'outra conta nem sabe que a loja existe');

    assert.equal((await ligar({ ligado: true }, cookieGerente)).statusCode, 403);
    assert.equal((await ligar({ ligado: true }, cookieVizinho)).statusCode, 404);
    for (const torto of [{}, { ligado: 'sim' }, { ligado: true, porNoite: 10 }, [true], null]) {
      assert.equal((await ligar(torto)).statusCode, 422, JSON.stringify(torto));
    }
    const semPacote = await ligar({ ligado: true });
    assert.equal(semPacote.statusCode, 409);
    assert.equal(semPacote.json().erro, 'loja_sem_pacote');
    // desligar o que já está desligado não precisa do pacote, e não muda nada
    assert.equal((await ligar({ ligado: false })).statusCode, 200);
    assert.equal((await cartao()).json().mudouEm, null);
  });

  it('a loja pergunta quantos lanches mandar (o contrato), e a pergunta fica anotada', async () => {
    assert.equal(ENVIO.rota, 'GET /v1/agentes/treino/envio');
    assert.equal((await envio(null)).statusCode, 401);
    const r = await envio();
    assert.equal(r.statusCode, ENVIO.desligado.status, r.body);
    assert.deepEqual(r.json(), ENVIO.desligado.corpo);
    assert.deepEqual(Object.keys(r.json()).sort(), [...ENVIO.chaves].sort());
    assert.equal(r.headers['cache-control'], 'no-store');
    assert.equal((await cartao()).json().lojaPerguntou, true);
  });

  it('a diretoria liga: o "Ligado em" é de quando ligou, e a loja passa a mandar a noite inteira', async () => {
    const r = await ligar({ ligado: true });
    assert.equal(r.statusCode, 200, r.body);
    const c1 = (await cartao()).json();
    assert.deepEqual([c1.ligado, c1.mudouPor], [true, 'Pessoa presidente']);
    assert.ok(c1.mudouEm);
    assert.equal((await ligar({ ligado: true })).statusCode, 200);
    assert.equal((await cartao()).json().mudouEm, c1.mudouEm, 'o segundo clique não muda a hora');
    const e = await envio();
    assert.deepEqual(e.json(), ENVIO.ligado.corpo);
    assert.equal(ENVIO.ligado.corpo.porNoite, TREINO_AUTOMATICO.porNoiteLigado);
  });

  let sozinhoId = '';
  it('um pedido só com o lanche: o Farol confere sozinho, pelo caminho da pessoa, sem pessoa', async () => {
    await pedido(`p-${marca}-1`, 41, 'X-Burger');
    const chave = chaveDoSorteio('ao-vivo-canal-04-2026-10-21', false, 'sozinho');
    const r = await mandar(corpo(chave, { etapas: comQueijo }));
    assert.equal(r.statusCode, 201, r.body);
    assert.deepEqual([r.json().peloFarol, r.json().conferido, r.json().quadros], ['sozinho', true, 3]);
    sozinhoId = r.json().lancheId;
    const l = await doLanche(sozinhoId);
    assert.deepEqual([l.situacao, l.produto, l.conferido_por, l.pelo_farol], ['conferido', 'X-Burger', null, 'sozinho']);
    assert.deepEqual(l.pelo_farol_detalhe.alvo, { pedidoId: `p-${marca}-1`, numero: 41, item: 0, produto: 'X-Burger', doItem: null, parte: 0.67 });
    assert.equal(l.pelo_farol_detalhe.em, '2026-10-21T20:12:37-03:00');
    // a versão da regra e a conta da coincidência: 1 dos 21 lanches da noite, e um só pedido olhado
    assert.equal(l.pelo_farol_detalhe.regra, REGRA_DO_TREINO);
    assert.deepEqual(l.pelo_farol_detalhe.coincidencia, { serveEm: 0.048, olhados: 1, chance: 0.048 });
    // a resposta é a do "Certo" (os passos como o Farol leu); os exemplos entram, sem pessoa
    assert.equal(l.resposta.produto, 'X-Burger');
    const ex = await pool.query(
      `select b.nome, f.criado_por from base_frame f join base_conhecimento b on b.id = f.base_id where f.lanche_id = $1 and f.origem = 'bancada' and b.tipo = 'item' order by b.nome`,
      [sozinhoId],
    );
    assert.deepEqual(ex.rows.map((x) => x.nome), ['Blend da casa', 'Pão brioche', 'Queijo prato']);
    assert.ok(ex.rows.every((x) => x.criado_por === null));
  });

  it('o confirmado sozinho ensina, mas não mede (B3-6): fora das contas e dos conferidos que descem', async () => {
    const d = (await lista()).json();
    assert.deepEqual(d.contas, { conferidos: 0, eramLanche: 0, acertou: 0, sozinhos: 1, revistos: 0 });
    const g = d.gravacoes.find((x: { chave: string }) => x.chave === 'ao-vivo-canal-04-2026-10-21');
    assert.deepEqual([g.conferidos, g.sozinhos, g.eramLanche, g.acertou], [1, 1, 0, 0], 'o andamento conta; a medida não');
    const naLista = d.lanches.find((x: { id: string }) => x.id === sozinhoId);
    assert.equal(naLista.peloFarol, 'sozinho', 'fica em Conferidos, com a marca');
    assert.equal(naLista.peloFarolDetalhe.alvo.numero, 41);
    const desce = await app.inject({ method: 'GET', url: '/v1/agentes/treino/conferidos', headers: { authorization: `Bearer ${token}` } });
    assert.ok(!desce.json().lanches.some((x: { id: string }) => x.id === sozinhoId));
    // mandar de novo o lanche conferido: nada muda
    const de = await mandar(corpo((await pool.query('select chave from treino_lanche where id = $1', [sozinhoId])).rows[0].chave, { etapas: comQueijo }));
    assert.deepEqual([de.statusCode, de.json().conferido, de.json().quadros], [200, true, 0]);
  });

  it('a pessoa que confere de novo faz dele um "revisto", que volta a contar', async () => {
    const antes = await doLanche(sozinhoId);
    const r = await app.inject({ method: 'POST', url: `/v1/treino/lanches/${sozinhoId}/conferencia`, headers: { cookie: cookieGerente }, payload: antes.resposta });
    assert.equal(r.statusCode, 200, r.body);
    const l = await doLanche(sozinhoId);
    assert.equal(l.pelo_farol, 'revisto');
    assert.ok(l.conferido_por);
    const d = (await lista()).json();
    assert.deepEqual(d.contas, { conferidos: 1, eramLanche: 1, acertou: 1, sozinhos: 0, revistos: 1 });
  });

  it('dois pedidos com o mesmo lanche: para a pessoa, com os números (BA-10)', async () => {
    await pedido(`p-${marca}-2`, 42, 'X-Burger');
    const r = await mandar(corpo('dois-pedidos', { etapas: comQueijo }));
    assert.equal(r.statusCode, 201, r.body);
    assert.deepEqual([r.json().peloFarol, r.json().conferido, r.json().quadros], ['para_voce', false, 3]);
    const l = await doLanche(r.json().lancheId);
    assert.equal(l.situacao, 'conferir');
    assert.deepEqual([l.pelo_farol_detalhe.motivo, l.pelo_farol_detalhe.pares, l.pelo_farol_detalhe.numeros], ['mais_de_um', 2, [41, 42]]);
    await pool.query('delete from pedido_da_cozinha where loja_id = $1 and regem_pedido_id = $2', [lojaId, `p-${marca}-2`]);
  });

  it('1 em 20 dos que passam fica para a pessoa, com o pedido marcado (B3-5)', async () => {
    const chave = chaveDoSorteio('ao-vivo-canal-04-2026-10-21', true, 'auditoria');
    const r = await mandar(corpo(chave, { etapas: comQueijo }));
    assert.deepEqual([r.json().peloFarol, r.json().conferido], ['auditoria', false]);
    const l = await doLanche(r.json().lancheId);
    assert.deepEqual([l.situacao, l.pelo_farol_detalhe.alvo.numero], ['conferir', 41]);
  });

  it('pouco da ficha visto e nenhum ingrediente visto: para a pessoa', async () => {
    const pouco = await mandar(corpo('pouco-visto'));
    assert.equal(pouco.json().peloFarol, 'para_voce');
    assert.equal((await doLanche(pouco.json().lancheId)).pelo_farol_detalhe.motivo, 'pouco_visto');
    const nada = await mandar(corpo('sem-ingrediente', { etapas: (e) => [e[0]!, ...e.slice(2)] }));
    assert.equal(nada.json().peloFarol, 'sem_ingrediente');
    assert.equal((await doLanche(nada.json().lancheId)).situacao, 'conferir');
  });

  it('sem a fila da noite: a amostra para a pessoa, o resto pulado e sem as fotos (B3-7)', async () => {
    TREINO_AUTOMATICO.amostraSemFila = 2;
    // a noite de 23/10: a nuvem não leu a fila depois dela (lida_em ficou em 22/10)
    const ids: string[] = [];
    for (const n of [1, 2, 3]) {
      const r = await mandar(corpo(`sem-fila-${n}`, { dia: 23, etapas: comQueijo }));
      assert.equal(r.statusCode, 201, r.body);
      ids.push(r.json().lancheId);
    }
    const marcas = await Promise.all(ids.map(async (id) => [(await doLanche(id)).pelo_farol, (await doLanche(id)).situacao, await quadros(id)]));
    assert.deepEqual(marcas, [['sem_fila', 'conferir', 3], ['sem_fila', 'conferir', 3], ['fora_da_amostra', 'pulado', 0]]);
    assert.ok((await doLanche(ids[2]!)).pelo_farol_detalhe.semFila);
    // o reenvio não traz de volta o que saiu, nem as fotos; e o da amostra continua na amostra
    const de = await mandar(corpo('sem-fila-3', { dia: 23, etapas: comQueijo }));
    assert.deepEqual([de.statusCode, de.json().quadros, de.json().peloFarol], [200, 0, 'fora_da_amostra']);
    assert.equal(await quadros(ids[2]!), 0);
    const outra = await mandar(corpo('sem-fila-1', { dia: 23, etapas: comQueijo }));
    assert.equal(outra.json().peloFarol, 'sem_fila');
    const d = (await lista()).json();
    assert.ok(!d.lanches.some((x: { id: string }) => x.id === ids[2]), 'o que o Farol tirou não é lista');
    assert.ok(d.lanches.some((x: { id: string }) => x.id === ids[0]));
    // a gravação da noite conta à parte o que o Farol tirou: ele não espera conferência (a linha e o "apagar imagens")
    const g = d.gravacoes.find((x: { chave: string }) => x.chave === 'ao-vivo-canal-04-2026-10-23');
    assert.deepEqual([g.lanches, g.conferidos, g.pulados, g.tirados], [3, 0, 1, 1]);
    const apagar = () => app.inject({ method: 'POST', url: `/v1/treino/gravacoes/${g.id}/apagar-imagens`, headers: { cookie } });
    const antes = await apagar();
    assert.deepEqual([antes.statusCode, antes.json().mensagem], [409, 'ainda há 2 lanches para conferir nesta gravação'], 'o tirado não conta');
  });

  it('o resumo da noite (o cartão)', async () => {
    const noite = (await cartao()).json().noite;
    assert.deepEqual(noite, { noite: '2026-10-23', lidos: 3, sozinhos: 0, paraVoce: 2, auditoria: 0, semIngrediente: 0, semConferir: 1, semFila: true, esperando: 2 });
    const de21 = await resumoDaNoite(pool, lojaId);
    assert.equal(de21?.noite, '2026-10-23', 'a mais nova');
    // a noite sem a fila também pelo que saiu sem conferir, sem nenhum da amostra
    await pool.query(`update treino_lanche set pelo_farol = 'para_voce' where loja_id = $1 and chave in ('sem-fila-1', 'sem-fila-2')`, [lojaId]);
    assert.deepEqual((await cartao()).json().noite, { noite: '2026-10-23', lidos: 3, sozinhos: 0, paraVoce: 2, auditoria: 0, semIngrediente: 0, semConferir: 1, semFila: true, esperando: 2 });
    await pool.query(`update treino_lanche set pelo_farol = null where loja_id = $1 and chave like 'sem-fila-%'`, [lojaId]);
    const n = (await cartao()).json().noite;
    // 21/10: revisto, para_voce ×2 (dois pedidos, pouco visto), auditoria, sem_ingrediente
    assert.deepEqual(n, { noite: '2026-10-21', lidos: 5, sozinhos: 1, paraVoce: 3, auditoria: 1, semIngrediente: 1, semConferir: 0, semFila: false, esperando: 4 });
  });

  it('o resumo é desta vez (ERR-181): a noite guardada que sobe depois de ligar conta; o que a regra decidiu antes de ligar, não', async () => {
    // as noites destes testes são de outubro e o treino foi ligado hoje: são as noites que a loja ainda guardava e mandou
    // logo depois de ligar (em 19/12, ligado às 06:18 com a loja fechada, subiram as de 15/12 em diante) — o cartão
    // resume a mais nova delas, e não espera a noite do instante em que ligaram
    const agora = (await cartao()).json();
    assert.ok(Date.parse(agora.mudouEm) > Date.parse('2026-10-22T06:00:00-03:00'), 'ligado depois da noite de 21/10');
    assert.equal(agora.noite?.noite, '2026-10-21');
    // o que a regra decidiu numa vez anterior (chegou antes de ligar desta vez) não entra
    const chegou = (quando: string) =>
      pool.query(
        `update treino_lanche set recebido_em = (select mudou_em from treino_automatico where loja_id = $1) + $2::interval
          where loja_id = $1 and pelo_farol is not null`,
        [lojaId, quando],
      );
    await chegou('-1 second');
    assert.equal((await cartao()).json().noite, null, 'nada desta vez: o cartão espera o primeiro lanche');
    assert.equal(await resumoDaNoite(pool, lojaId), null);
    // na borda: o que chegou no instante em que ligaram já é desta vez
    await chegou('0 seconds');
    assert.equal((await cartao()).json().noite?.noite, '2026-10-21');
    // como estava: chegou agora
    await pool.query(`update treino_lanche set recebido_em = now() where loja_id = $1 and pelo_farol is not null`, [lojaId]);
    assert.equal((await cartao()).json().noite?.lidos, 5);
  });

  it('nenhum ingrediente visto numa noite sem a fila: "sem ingrediente", sem gastar a amostra da noite', async () => {
    // a noite de 25/10 (a fila foi lida pela última vez em 22/10): depois do resumo, que olha a noite mais nova
    const r = await mandar(corpo('sem-ingrediente-sem-fila', { dia: 25, etapas: (e) => [e[0]!, ...e.slice(2)] }));
    assert.equal(r.statusCode, 201, r.body);
    assert.deepEqual([r.json().peloFarol, r.json().quadros], ['sem_ingrediente', 3]);
    const l = await doLanche(r.json().lancheId);
    assert.equal(l.situacao, 'conferir');
    assert.ok(l.pelo_farol_detalhe.semFila, 'a noite sem a fila fica anotada');
  });

  it('a fila do lanche (a prova com a noite real de 16/12): o pedido que entrou logo depois do começo também conta', async () => {
    // o lanche começa às 20:12:37; o #41 (X-Burger) entrou às 20:10
    await pedido(`p-${marca}-3`, 43, 'X-Burger', 21, '20:13:07'); // 30 s depois: na fila
    await pedido(`p-${marca}-4`, 44, 'X-Burger', 21, '20:13:38'); // 61 s depois: fora
    const r = await mandar(corpo('logo-depois', { etapas: comQueijo }));
    assert.equal(r.statusCode, 201, r.body);
    const l = await doLanche(r.json().lancheId);
    assert.deepEqual([l.pelo_farol, l.pelo_farol_detalhe.motivo, l.pelo_farol_detalhe.numeros], ['para_voce', 'mais_de_um', [41, 43]]);
    await pool.query('delete from pedido_da_cozinha where loja_id = $1 and regem_pedido_id = any($2::text[])', [lojaId, [`p-${marca}-3`, `p-${marca}-4`]]);
  });

  it('só o pedido que ficou PRONTO no KDS logo depois do lanche conta (ERR-185): do fim dele até 90 s, as duas pontas', async () => {
    // o lanche vai das 20:12:37 às 20:15:47; o #41 (X-Burger) fica pronto às 20:16:20
    const id = `p-${marca}-pronto`;
    await pedido(id, 49, 'X-Burger', 21, '20:05:00');
    try {
      const em = (hora: string | null) => (hora ? `2026-10-21T${hora}-03:00` : null);
      const pronto = (hora: string | null, cancelado: string | null = null, qual = id) =>
        pool.query(`update pedido_da_cozinha set etapa = $3, pronto_em = $4, cancelado_em = $5 where loja_id = $1 and regem_pedido_id = $2`, [
          lojaId,
          qual,
          hora ? 'pronto' : 'preparo',
          em(hora),
          em(cancelado),
        ]);
      const decide = async (prefixo: string) => {
        const r = await mandar(corpo(chaveDoSorteio('ao-vivo-canal-04-2026-10-21', false, prefixo), { etapas: comQueijo }));
        assert.equal(r.statusCode, 201, r.body);
        const l = await doLanche(r.json().lancheId);
        return [l.pelo_farol, l.pelo_farol_detalhe.motivo ?? null, l.pelo_farol_detalhe.numeros ?? null, l.pelo_farol_detalhe.alvo?.numero ?? null];
      };
      const so41 = ['sozinho', null, null, 41];
      const osDois = ['para_voce', 'mais_de_um', [49, 41], null];
      const casos: Array<[string, string | null, string | null, unknown]> = [
        ['pronto antes de o lanche começar', '20:12:00', null, so41],
        ['pronto um segundo antes de ele fechar', '20:15:46', null, so41],
        ['pronto no instante em que ele fechou', '20:15:47', null, osDois],
        ['pronto 90 s depois', '20:17:17', null, osDois],
        ['pronto 91 s depois', '20:17:18', null, so41],
        ['sem "Pronto" no KDS', null, null, so41],
        ['cancelado até ele fechar', '20:16:00', '20:15:47', so41],
        ['cancelado depois: chegou a ser feito', '20:16:00', '20:15:48', osDois],
      ];
      for (const [i, [caso, hora, cancelado, espera]] of casos.entries()) {
        await pronto(hora, cancelado);
        assert.deepEqual(await decide(`pronto-${i}`), espera, caso);
      }
      // nenhum pedido ficou pronto logo depois: não é "nenhum bate"
      await pronto(null);
      await pronto(null, null, `p-${marca}-1`);
      assert.deepEqual(await decide('nenhum-pronto'), ['para_voce', 'nenhum_pronto', [], null]);
      await pronto('20:16:20', null, `p-${marca}-1`);
      // a gaveta da pessoa (B1) não muda: o que estava aberto no começo, até a saída, com o pronto marcado
      await pronto('20:12:00');
      const gaveta = await app.inject({
        method: 'GET',
        url: `/v1/lojas/${lojaId}/cozinha/abertos?em=${encodeURIComponent('2026-10-21T20:12:37-03:00')}`,
        headers: { cookie },
      });
      assert.equal(gaveta.statusCode, 200, gaveta.body);
      assert.deepEqual(
        gaveta.json().pedidos.map((p: { numero: number; etapa: string }) => [p.numero, p.etapa]),
        [[49, 'pronto'], [41, 'pronto']],
      );
    } finally {
      await pool.query('delete from pedido_da_cozinha where loja_id = $1 and regem_pedido_id = $2', [lojaId, id]);
    }
  });

  it('a leitura que serve em lanches demais da noite pode ser coincidência (ERR-185): para a pessoa, com a conta', async () => {
    const decide = async (prefixo: string) => {
      const r = await mandar(corpo(chaveDoSorteio('ao-vivo-canal-04-2026-10-21', false, prefixo), { etapas: comQueijo }));
      assert.equal(r.statusCode, 201, r.body);
      return doLanche(r.json().lancheId);
    };
    const outros = (quantos: number) =>
      pool.query(`update pedido_da_cozinha set itens = jsonb_set(itens, '{0,descricao}', to_jsonb(case when numero < 100 + $2 then 'X-Burger' else 'X-Frango' end)) where loja_id = $1 and regem_pedido_id like 'outro-%'`, [lojaId, quantos]);
    try {
      // 4 X-Burger nos 21 lanches da noite: 19% — um pedido só olhado, no limite; com 5 (23,8%), passou dele
      await outros(3);
      assert.deepEqual([(await decide('no-limite')).pelo_farol], ['sozinho']);
      await outros(4);
      const l = await decide('coincidencia');
      assert.deepEqual([l.situacao, l.pelo_farol, l.pelo_farol_detalhe.motivo], ['conferir', 'para_voce', 'coincidencia']);
      assert.deepEqual(l.pelo_farol_detalhe.coincidencia, { serveEm: 0.238, olhados: 1, chance: 0.238 });
      // o que ele achou vai junto, para a pessoa
      assert.deepEqual([l.pelo_farol_detalhe.alvo.numero, l.pelo_farol_detalhe.numeros], [41, [41]]);
      // a noite é a de 12 h antes e depois: o pedido de outra noite não conta (nem para diluir)
      await outros(0);
      await pool.query(`update pedido_da_cozinha set entrou_em = entrou_em - interval '1 day' where loja_id = $1 and regem_pedido_id like 'outro-%'`, [lojaId]);
      assert.deepEqual((await decide('so-ele')).pelo_farol_detalhe.coincidencia, { serveEm: 1, olhados: 1, chance: 1 });
    } finally {
      await pool.query(`update pedido_da_cozinha set entrou_em = pronto_em - interval '1 hour' where loja_id = $1 and regem_pedido_id like 'outro-%'`, [lojaId]);
      await outros(0);
    }
  });

  it('a fila lê a base: o combo pelo que leva, a lata fora da cozinha, e o item desconhecido segura', async () => {
    await pedido(`p-${marca}-lata`, 45, 'Refrigerante lata');
    await pedido(`p-${marca}-combo`, 46, 'Combo da casa');
    const combo = await doLanche((await mandar(corpo('com-combo', { etapas: comQueijo }))).json().lancheId);
    assert.deepEqual([combo.pelo_farol_detalhe.motivo, combo.pelo_farol_detalhe.numeros], ['mais_de_um', [41, 46]], 'o combo leva um X-Burger');
    await pool.query('delete from pedido_da_cozinha where loja_id = $1 and regem_pedido_id = $2', [lojaId, `p-${marca}-combo`]);
    await pedido(`p-${marca}-incerto`, 47, 'Lanche do dia');
    const incerto = await doLanche((await mandar(corpo('com-incerto', { etapas: comQueijo }))).json().lancheId);
    assert.deepEqual(
      [incerto.pelo_farol, incerto.pelo_farol_detalhe.motivo, incerto.pelo_farol_detalhe.numeros, incerto.pelo_farol_detalhe.alvo?.numero],
      ['para_voce', 'item_sem_ficha', [41, 47], 41],
    );
    await pool.query('delete from pedido_da_cozinha where loja_id = $1 and regem_pedido_id = any($2::text[])', [lojaId, [`p-${marca}-lata`, `p-${marca}-incerto`]]);
  });

  it('a fila que vale (B3-3), na decisão: a loja desligada do Regem, a fila guardada depois do começo, lida antes de dar tempo do pronto', async () => {
    const lido = lerLancheDeTreino(corpo(chaveDoSorteio('ao-vivo-canal-04-2026-10-21', false, 'janela'), { etapas: comQueijo }));
    if ('problema' in lido) throw new Error(lido.problema);
    const decidir = async () => {
      const recebido: LancheRecebido = {
        gravacao: lido.gravacao.chave,
        chave: lido.lanche.chave,
        abertoEm: lido.lanche.abertoEm,
        fechouEm: lido.lanche.fechouEm,
        etapas: lido.lanche.etapas,
        pecas: lido.lanche.pecas,
        quadros: lido.quadros.length,
      };
      const d = await decidirPeloFarol(pool, lojaId, recebido);
      assert.ok(d, 'ligado');
      return { semFila: d.semFila, regra: d.regra, ligada: d.leitura?.ligada };
    };
    // sem a fila, a regra não olha pedido nenhum (nem o #41, pronto na fila guardada)
    const semPedido = { decisao: 'para_voce', motivo: 'nenhum_pronto', pares: 0, numeros: [], passo: null, alvo: null };
    // como está: o #41 pronto logo depois, a fila guardada desde as 18 h e lida às 3 h — vale, e o Farol confirma sozinho
    const comFila = await decidir();
    assert.deepEqual([comFila.semFila, comFila.regra.decisao, comFila.ligada], [false, 'sozinho', true]);
    try {
      await pool.query('update regem_loja set acesso_tirado_em = now() where loja_id = $1', [lojaId]);
      assert.deepEqual(await decidir(), { semFila: true, regra: semPedido, ligada: false }, 'a loja desligada do Regem');
    } finally {
      await pool.query('update regem_loja set acesso_tirado_em = null where loja_id = $1', [lojaId]);
    }
    try {
      await pool.query(`update cozinha_leitura set guardando_desde = '2026-10-21T20:12:38-03:00' where loja_id = $1`, [lojaId]);
      assert.deepEqual(await decidir(), { semFila: true, regra: semPedido, ligada: true }, 'guardando desde um segundo depois do começo');
      // o lanche fechou às 20:15:47: o pedido dele ainda pode ficar pronto até 20:17:17, e a leitura tem de vir depois disso
      await pool.query(
        `update cozinha_leitura set guardando_desde = '2026-10-21T18:00:00-03:00', lida_em = '2026-10-21T20:17:16-03:00' where loja_id = $1`,
        [lojaId],
      );
      assert.equal((await decidir()).semFila, true, 'lida um segundo antes do último pronto que vale');
      await pool.query(`update cozinha_leitura set lida_em = '2026-10-21T20:17:17-03:00' where loja_id = $1`, [lojaId]);
      assert.equal((await decidir()).semFila, false, 'lida no último instante do pronto que vale');
    } finally {
      await pool.query(
        `update cozinha_leitura set guardando_desde = '2026-10-21T18:00:00-03:00', lida_em = '2026-10-22T03:00:00-03:00' where loja_id = $1`,
        [lojaId],
      );
    }
  });

  it('a conferência que a regra montou e não passa (o nome do produto com mais de 160 letras): para a pessoa, com o porquê', async () => {
    // o caminho de defesa da rota: o corpo do "Certo" que a regra monta passa na conferência, salvo o nome longo demais
    const longo = `X-Burger ${'da casa com tudo '.repeat(10)}`.trim();
    assert.ok(longo.length > 160);
    const xb = BASE.produtos.find((p) => p.nome === 'X-Burger')!;
    const comLongo = JSON.parse(JSON.stringify(BASE_DA_LOJA)) as Base;
    comLongo.produtos.push({
      ...(JSON.parse(JSON.stringify(xb)) as Base['produtos'][number]),
      id: randomUUID(),
      nome: longo,
      codigo: null,
      variacoes: [],
      adicionais: [],
      // sem a cebola: outra família (na do X-Burger, a conferência iria com o nome dele)
      ficha: { ...xb.ficha!, id: randomUUID(), nome: longo, ingredientes: xb.ficha!.ingredientes.filter((i) => i.nome !== 'Cebola roxa') },
    });
    const trocarBase = async (b: Base) => {
      const { produtos, comFicha } = contarBase(b);
      await pool.query('update fichas_da_loja set conteudo = $2, impressao = $3, produtos = $4, com_ficha = $5 where loja_id = $1', [
        lojaId,
        JSON.stringify(b),
        impressaoDaBase(b),
        produtos,
        comFicha,
      ]);
    };
    try {
      await trocarBase(comLongo);
      // o #41 ficou pronto antes de o lanche fechar: só o pedido do nome longo ficou pronto logo depois
      await pool.query(`update pedido_da_cozinha set pronto_em = '2026-10-21T20:11:00-03:00' where loja_id = $1 and regem_pedido_id = $2`, [lojaId, `p-${marca}-1`]);
      await pedido(`p-${marca}-longo`, 48, longo);
      const r = await mandar(corpo(chaveDoSorteio('ao-vivo-canal-04-2026-10-21', false, 'nome-longo'), { etapas: comQueijo }));
      assert.equal(r.statusCode, 201, r.body);
      assert.deepEqual([r.json().peloFarol, r.json().conferido, r.json().quadros], ['para_voce', false, 3]);
      const l = await doLanche(r.json().lancheId);
      assert.deepEqual([l.situacao, l.produto, l.conferido_por, l.pelo_farol], ['conferir', null, null, 'para_voce']);
      assert.equal(l.pelo_farol_detalhe.problema, 'produto: o nome de um produto da loja, ou nulo');
      assert.deepEqual([l.pelo_farol_detalhe.alvo.produto, l.pelo_farol_detalhe.alvo.numero], [longo, 48]);
    } finally {
      await trocarBase(BASE_DA_LOJA);
      await pool.query(`update pedido_da_cozinha set pronto_em = '2026-10-21T20:16:20-03:00' where loja_id = $1 and regem_pedido_id = $2`, [lojaId, `p-${marca}-1`]);
      await pool.query('delete from pedido_da_cozinha where loja_id = $1 and regem_pedido_id = $2', [lojaId, `p-${marca}-longo`]);
    }
  });

  it('a regra ficou mais exigente (ERR-185): o que a anterior confirmou passa pela de agora, e o que não passa volta para a pessoa', async () => {
    const exemplos = async (id: string) =>
      (await pool.query(`select id from base_frame where lanche_id = $1 and origem = 'bancada' order by id`, [id])).rows.map((x) => x.id as string);
    const confirmado = async (prefixo: string) => {
      const r = await mandar(corpo(chaveDoSorteio('ao-vivo-canal-04-2026-10-21', false, prefixo), { etapas: comQueijo }));
      assert.deepEqual([r.statusCode, r.json().peloFarol], [201, 'sozinho'], r.body);
      return r.json().lancheId as string;
    };
    const [segue, foraDaHora, outroLanche, semFotos, quebrado, revisto] = [
      await confirmado('rever-segue'),
      await confirmado('rever-fora-da-hora'),
      await confirmado('rever-outro-lanche'),
      await confirmado('rever-sem-fotos'),
      await confirmado('rever-quebrado'),
      await confirmado('rever-revisto'),
    ];
    const todos = [segue, foraDaHora, outroLanche, semFotos, quebrado, revisto];
    try {
      const conferiu = await app.inject({ method: 'POST', url: `/v1/treino/lanches/${revisto}/conferencia`, headers: { cookie: cookieGerente }, payload: (await doLanche(revisto)).resposta });
      assert.equal(conferiu.statusCode, 200, conferiu.body);
      // como a regra 1 os deixou: sem a versão na marca. Um lanche fechou 10 min depois (nenhum pedido ficou pronto ali), outro
      // tinha sido confirmado como outro produto, outro já perdeu as fotos e outro tem uma leitura que não se abre
      await pool.query(`update treino_lanche set pelo_farol_detalhe = pelo_farol_detalhe - 'regra' - 'coincidencia' where id = any($1::uuid[])`, [todos]);
      await pool.query(`update treino_lanche set aberto_em = aberto_em + interval '10 minutes', fechou_em = fechou_em + interval '10 minutes' where id = $1`, [foraDaHora]);
      await pool.query(`update treino_lanche set produto = 'Combo da casa' where id = $1`, [outroLanche]);
      await pool.query('delete from treino_quadro where lanche_id = $1', [semFotos]);
      await pool.query(`update treino_lanche set leitura = '{"etapas": 5}' where id = $1`, [quebrado]);
      const antes = await exemplos(segue);
      assert.equal(antes.length, 4, 'os três ingredientes e o "não é ingrediente"');

      const falhas: string[] = [];
      const rever = (lojas = [lojaId]) => reverOsConfirmados(pool, { lojas, aoFalhar: (_e, id) => falhas.push(id) });
      const situacoes = () => Promise.all(todos.map(async (id) => [(await doLanche(id)).situacao, (await doLanche(id)).pelo_farol]));
      const comoEstava = await situacoes();
      // a loja desligada do Regem: não dá para ler a fila — nada muda (não saber não é "não bate")
      try {
        await pool.query('update regem_loja set acesso_tirado_em = now() where loja_id = $1', [lojaId]);
        assert.deepEqual(await rever(), { vistos: 0, voltaram: 0 });
        assert.deepEqual(await situacoes(), comoEstava);
      } finally {
        await pool.query('update regem_loja set acesso_tirado_em = null where loja_id = $1', [lojaId]);
      }
      assert.deepEqual(await rever([randomUUID()]), { vistos: 0, voltaram: 0 }, 'só as lojas pedidas');

      falhas.length = 0;
      assert.deepEqual(await rever(), { vistos: 3, voltaram: 2 });
      assert.deepEqual(falhas, [quebrado], 'o defeito de um lanche não segura os outros');
      assert.deepEqual(await situacoes(), [
        ['conferido', 'sozinho'],
        ['conferir', 'para_voce'],
        ['conferir', 'para_voce'],
        ['conferido', 'sozinho'],
        ['conferido', 'sozinho'],
        ['conferido', 'revisto'],
      ]);
      // o que segue: a versão nova na marca, a mesma conferência e os mesmos exemplos
      const s = await doLanche(segue);
      assert.deepEqual([s.pelo_farol_detalhe.regra, s.produto, s.pelo_farol_detalhe.alvo.numero], [REGRA_DO_TREINO, 'X-Burger', 41]);
      assert.deepEqual(await exemplos(segue), antes);
      // o que voltou: sem conferência nenhuma, com o porquê, sem ensinar — e com as fotos para a pessoa conferir
      const f = await doLanche(foraDaHora);
      assert.deepEqual([f.produto, f.resposta, f.pelo_farol_detalhe.motivo, f.pelo_farol_detalhe.regra], [null, null, 'nenhum_pronto', REGRA_DO_TREINO]);
      assert.deepEqual([(await exemplos(foraDaHora)).length, await quadros(foraDaHora)], [0, 3]);
      const vazio = (await pool.query('select palpite, acertou, conferido_em from treino_lanche where id = $1', [foraDaHora])).rows[0];
      assert.deepEqual(vazio, { palpite: null, acertou: null, conferido_em: null });
      // a regra de agora acha outro lanche: volta, dizendo qual
      const o = await doLanche(outroLanche);
      assert.deepEqual([o.pelo_farol_detalhe.motivo, o.pelo_farol_detalhe.alvo.produto, (await exemplos(outroLanche)).length], [undefined, 'X-Burger', 0]);
      // os que ficaram seguem ensinando
      assert.equal((await exemplos(semFotos)).length, 4);
      // de novo: só o quebrado ainda é da regra anterior
      falhas.length = 0;
      assert.deepEqual([await rever(), falhas], [{ vistos: 0, voltaram: 0 }, [quebrado]]);
      // o que voltou a pessoa confere, e ele volta a ensinar
      const deNovo = await app.inject({ method: 'POST', url: `/v1/treino/lanches/${foraDaHora}/conferencia`, headers: { cookie: cookieGerente }, payload: s.resposta });
      assert.equal(deNovo.statusCode, 200, deNovo.body);
      assert.equal((await exemplos(foraDaHora)).length, 4);
    } finally {
      await pool.query('delete from treino_lanche where id = any($1::uuid[])', [todos]);
    }
  });

  it('o que espera a pessoa há mais de 7 dias sai, sem as fotos; o que a pessoa pulou fica (B3-8)', async () => {
    const espera = (await pool.query(`select id from treino_lanche where loja_id = $1 and chave = 'pouco-visto'`, [lojaId])).rows[0].id as string;
    const pulado = (await pool.query(`select id from treino_lanche where loja_id = $1 and chave = 'sem-ingrediente'`, [lojaId])).rows[0].id as string;
    assert.equal((await app.inject({ method: 'POST', url: `/v1/treino/lanches/${pulado}/pular`, headers: { cookie } })).statusCode, 200);
    await pool.query(`update treino_lanche set recebido_em = now() - interval '8 days' where id = any($1::uuid[])`, [[espera, pulado]]);
    // o de 7 dias menos um minuto fica
    const quase = (await pool.query(`select id from treino_lanche where loja_id = $1 and chave = 'dois-pedidos'`, [lojaId])).rows[0].id as string;
    await pool.query(`update treino_lanche set recebido_em = now() - interval '7 days' + interval '1 minute' where id = $1`, [quase]);
    // o que chegou com o treino desligado (sem a marca) espera a pessoa como sempre: nunca sai sozinho
    const deAntes = (await pool.query(`select id from treino_lanche where loja_id = $1 and chave = 'desligado-1'`, [lojaId])).rows[0].id as string;
    await pool.query(`update treino_lanche set recebido_em = now() - interval '8 days' where id = $1`, [deAntes]);
    assert.ok((await tirarOsQueEsperamDemais(pool)) >= 1);
    assert.deepEqual([(await doLanche(deAntes)).situacao, await quadros(deAntes)], ['conferir', 3]);
    const l = await doLanche(espera);
    assert.equal(l.situacao, 'pulado');
    assert.ok(l.pelo_farol_detalhe.saiuEm);
    assert.equal(l.pelo_farol, 'para_voce', 'a marca fica (o resumo da noite)');
    assert.equal(await quadros(espera), 0);
    assert.equal((await doLanche(quase)).situacao, 'conferir');
    assert.ok(await quadros(quase));
    const d = (await lista()).json();
    assert.ok(!d.lanches.some((x: { id: string }) => x.id === espera));
    assert.ok(d.lanches.some((x: { id: string }) => x.id === pulado), 'o que a pessoa pulou continua em Pulados');
    // a pessoa pulou: o reenvio troca a leitura, como sempre; o que o Farol tirou, não
    const de = await mandar(corpo('pouco-visto'));
    assert.deepEqual([de.statusCode, de.json().quadros], [200, 0]);
    assert.equal((await tirarOsQueEsperamDemais(pool)), 0, 'idempotente');
    // e o reenvio do que a pessoa pulou não o decide de novo (agora com o queijo, que o Farol confirmaria): fica como ela deixou
    const pulou = await mandar(corpo('sem-ingrediente', { etapas: comQueijo }));
    assert.deepEqual([pulou.statusCode, pulou.json().peloFarol, pulou.json().conferido], [200, undefined, false]);
    assert.deepEqual([(await doLanche(pulado)).situacao, (await doLanche(pulado)).pelo_farol], ['pulado', 'sem_ingrediente']);
  });

  it('"o Farol tirou" nunca dá nulo: vai negado no where (LIC-845)', async () => {
    const r = await pool.query(
      `select x.caso, ${TIRADO_PELO_FAROL('')} as tirado
         from (values ('pulado pela pessoa, antes do B3', 'pulado', null::text, null::jsonb),
                      ('pulado pela pessoa, com a marca', 'pulado', 'para_voce', '{"motivo":"duvida"}'::jsonb),
                      ('fora da amostra', 'pulado', 'fora_da_amostra', null::jsonb),
                      ('esperou demais', 'pulado', 'para_voce', '{"saiuEm":"2026-10-30T00:00:00Z"}'::jsonb),
                      ('a conferir', 'conferir', null::text, null::jsonb)) as x(caso, situacao, pelo_farol, pelo_farol_detalhe)`,
    );
    assert.deepEqual(
      Object.fromEntries(r.rows.map((x) => [x.caso, x.tirado])),
      {
        'pulado pela pessoa, antes do B3': false,
        'pulado pela pessoa, com a marca': false,
        'fora da amostra': true,
        'esperou demais': true,
        'a conferir': false,
      },
    );
  });

  it('desligado de novo: o lanche entra como sempre, e a loja volta à conta dela', async () => {
    assert.equal((await ligar({ ligado: false })).statusCode, 200);
    assert.deepEqual((await envio()).json(), ENVIO.desligado.corpo);
    const r = await mandar(corpo('depois-de-desligar', { etapas: comQueijo }));
    assert.equal(r.json().peloFarol, undefined);
    assert.equal((await doLanche(r.json().lancheId)).pelo_farol, null);
    // o reenvio do que a regra decidiu antes de desligar: a rota grava `recebido_em = now()` e a marca fica — chegou
    // depois do clique, e mesmo assim não é "desta vez" (ERR-181)
    const reenvio = await mandar(corpo('logo-depois', { etapas: comQueijo }));
    assert.equal(reenvio.statusCode, 200, reenvio.body);
    assert.equal((await doLanche(reenvio.json().lancheId)).pelo_farol, 'para_voce');
    assert.equal(await resumoDaNoite(pool, lojaId), null, 'desligado, o reenvio do que a regra decidiu não volta ao resumo');
    assert.equal((await cartao()).json().noite, null, 'desligado, não há resumo desta vez (ERR-181)');
  });
});
