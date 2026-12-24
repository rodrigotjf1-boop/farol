// Os pedidos desta bancada (migration 069): a escolha por câmera e o treino automático só com eles.
//
// Sem banco: a escolha que a tela manda; o dia da noite (vira às 6 h, no relógio da loja); QUANDO o pedido ficou pronto nesta
// bancada — a passagem pelo KDS escolhido, o lado da tela dividida, o pedido que terminou nele e o pedido sem KDS —; a contagem
// por KDS da gaveta.
// Com o Postgres real, pela rota: quem vê e quem muda; duas pessoas salvando juntas; o lanche comparado só com os pedidos desta
// bancada, pela hora da montagem (as pontas da janela, os dias, o lado, o delivery sem KDS); o Regem que ainda não diz o caminho;
// a coincidência pelos pedidos da bancada; a revisão do que já estava confirmado (PB-9); a lista de quem confere (PB-8).

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';

import type { FastifyInstance } from 'fastify';
import pg from 'pg';

import { criarApp } from '../src/app.js';
import { fnv1a } from '../src/bancada/passos-puros.js';
import { AUDITORIA_UM_EM } from '../src/bancada/regra-da-bancada.js';
import type { KdsDaCozinha, PassagemNoKds } from '../src/fila-da-cozinha.js';
import { contarBase, impressaoDaBase, type Base } from '../src/fichas.js';
import { diaDaNoite, kdsNaTela, lerEscolha, prontoNaBancada, type KdsDaBancada, type PedidoNosKds } from '../src/pedidos-da-bancada.js';
import { REGRA_DO_TREINO, reverOsConfirmados } from '../src/treino-automatico.js';
import type { EtapaLida } from '../src/treino.js';

const TODOS_OS_DIAS = [1, 2, 3, 4, 5, 6, 7];
const MONTAGEM = 'kds-montagem';
const DESPACHO = 'kds-despacho';
const FRITADEIRA = 'kds-fritadeira';
const DELIVERY = 'kds-delivery';
const ANTIGO = 'kds-antigo';
/** Os KDS da loja: a montagem do balcão manda para o despacho; o delivery não é separado em estações. */
const KDS: KdsDaCozinha[] = [
  { id: MONTAGEM, nome: 'Montagem', ativo: true, canal: 'balcao', vaiPara: DESPACHO },
  { id: DESPACHO, nome: 'Despacho', ativo: true, canal: 'balcao', vaiPara: null },
  { id: FRITADEIRA, nome: 'Fritadeira', ativo: true, canal: 'balcao', vaiPara: null },
  { id: DELIVERY, nome: 'Montagem delivery', ativo: true, canal: 'delivery', vaiPara: null },
  { id: ANTIGO, nome: 'Antigo', ativo: false, canal: null, vaiPara: null },
];
const POR_ID = new Map(KDS.map((k) => [k.id, k]));
const escolhido = (kdsId: string, mais: Partial<KdsDaBancada> = {}): KdsDaBancada => ({ kdsId, nome: POR_ID.get(kdsId)?.nome ?? kdsId, dias: TODOS_OS_DIAS, lado: 'todos', ...mais });
const passagem = (kdsId: string, prontoEm: string, mais: Partial<PassagemNoKds> = {}): PassagemNoKds => ({ kdsId, prontoEm, lado: null, forcado: false, ...mais });

describe('os pedidos desta bancada (sem banco)', () => {
  const nomes = new Map(KDS.map((k): [string, string] => [k.id, k.nome]));

  it('a escolha da tela: a lista inteira, com os dias em ordem e o nome que o Regem deu', () => {
    assert.deepEqual(lerEscolha([], nomes), { escolha: [] }, 'vazia = comparar com todos de novo');
    assert.deepEqual(lerEscolha([{ kdsId: DELIVERY, dias: [4, 1, 3, 2], lado: 'todos' }, { kdsId: MONTAGEM, dias: TODOS_OS_DIAS, lado: 'impar' }], nomes), {
      escolha: [
        { kdsId: DELIVERY, nome: 'Montagem delivery', dias: [1, 2, 3, 4], lado: 'todos' },
        { kdsId: MONTAGEM, nome: 'Montagem', dias: TODOS_OS_DIAS, lado: 'impar' },
      ],
    });
    const boa = { kdsId: MONTAGEM, dias: [1], lado: 'par' };
    const ruins: Array<[string, unknown]> = [
      ['não é lista', { [MONTAGEM]: boa }],
      ['nula', null],
      ['um KDS que não é objeto', [MONTAGEM]],
      ['campo a mais (o nome não vem da tela)', [{ ...boa, nome: 'Outro nome' }]],
      ['KDS de outra loja', [{ ...boa, kdsId: 'kds-da-vizinha' }]],
      ['o mesmo KDS duas vezes', [boa, boa]],
      ['sem dia nenhum', [{ ...boa, dias: [] }]],
      ['dia repetido', [{ ...boa, dias: [1, 1] }]],
      ['dia que não existe', [{ ...boa, dias: [0] }]],
      ['dia por extenso', [{ ...boa, dias: ['segunda'] }]],
      ['sem o lado', [{ kdsId: MONTAGEM, dias: [1] }]],
      ['lado que não existe', [{ ...boa, lado: 'esquerda' }]],
    ];
    for (const [caso, bruto] of ruins) assert.ok('problema' in lerEscolha(bruto, nomes), caso);
  });

  it('a noite conta no dia em que começou, até as 6 h no relógio da loja (PB-5)', () => {
    // 24/12/2026 é quinta (4) e 25/12, sexta (5)
    assert.equal(diaDaNoite(new Date('2026-12-24T21:30:00-03:00'), 'America/Sao_Paulo', 6), 4);
    assert.equal(diaDaNoite(new Date('2026-12-25T05:59:59-03:00'), 'America/Sao_Paulo', 6), 4, 'a madrugada de sexta é a noite de quinta');
    assert.equal(diaDaNoite(new Date('2026-12-25T06:00:00-03:00'), 'America/Sao_Paulo', 6), 5);
    assert.equal(diaDaNoite(new Date('2026-12-25T06:30:00-03:00'), 'America/Manaus', 6), 4, 'em Manaus ainda são 5 h 30');
    assert.equal(diaDaNoite(new Date('2026-12-28T01:00:00-03:00'), 'America/Sao_Paulo', 6), 7, 'a madrugada de segunda é a noite de domingo');
  });

  it('quando o pedido ficou pronto nesta bancada (PB-2 a PB-4)', () => {
    const [cedo, meio, tarde] = ['2026-12-23T21:00:00.000Z', '2026-12-23T21:03:00.000Z', '2026-12-23T21:07:00.000Z'];
    const pedido = (p: Partial<PedidoNosKds>): PedidoNosKds => ({ origem: 'balcao', prontoEm: tarde, kdsId: DESPACHO, passagens: [], ...p });
    const pelaMontagem = (mais: Partial<PassagemNoKds> = {}) => pedido({ passagens: [passagem(MONTAGEM, cedo, mais)] });
    const aqui = (em: string, kdsId: string, lado: PassagemNoKds['lado'] = null) => ({ onde: 'aqui', em, kdsId, lado });
    const casos: Array<[string, PedidoNosKds, KdsDaBancada[], unknown]> = [
      ['a hora é a da montagem, não a do despacho', pelaMontagem(), [escolhido(MONTAGEM)], aqui(cedo, MONTAGEM)],
      ['passou por dois KDS desta bancada: vale o último', pedido({ passagens: [passagem(FRITADEIRA, cedo), passagem(MONTAGEM, meio)] }), [escolhido(FRITADEIRA), escolhido(MONTAGEM)], aqui(meio, MONTAGEM)],
      ['passou duas vezes pelo mesmo: vale a última', pedido({ passagens: [passagem(MONTAGEM, cedo), passagem(MONTAGEM, meio)] }), [escolhido(MONTAGEM)], aqui(meio, MONTAGEM)],
      ['passou só por KDS de outra bancada', pedido({ passagens: [passagem(FRITADEIRA, cedo)] }), [escolhido(MONTAGEM)], null],
      ['o despacho liberou no lugar da montagem: a hora não é de quem montou', pelaMontagem({ forcado: true }), [escolhido(MONTAGEM)], null],
      ['tela dividida, do lado desta bancada', pelaMontagem({ lado: 'impar' }), [escolhido(MONTAGEM, { lado: 'impar' })], aqui(cedo, MONTAGEM, 'impar')],
      ['tela dividida, do outro lado: a bancada ao lado', pelaMontagem({ lado: 'par' }), [escolhido(MONTAGEM, { lado: 'impar' })], { onde: 'ao_lado', em: cedo, kdsId: MONTAGEM, lado: 'par' }],
      ['tela inteira (ou o Regem não disse o lado): conta', pelaMontagem(), [escolhido(MONTAGEM, { lado: 'impar' })], aqui(cedo, MONTAGEM)],
      ['os dois lados são desta bancada', pelaMontagem({ lado: 'par' }), [escolhido(MONTAGEM)], aqui(cedo, MONTAGEM, 'par')],
      [
        'do outro lado num KDS, e desta bancada no outro',
        pedido({ passagens: [passagem(FRITADEIRA, cedo, { lado: 'par' }), passagem(MONTAGEM, meio)] }),
        [escolhido(FRITADEIRA, { lado: 'impar' }), escolhido(MONTAGEM)],
        aqui(meio, MONTAGEM),
      ],
      ['terminou no KDS escolhido', pedido({ passagens: [passagem(MONTAGEM, cedo)] }), [escolhido(DESPACHO)], aqui(tarde, DESPACHO)],
      ['ainda está no KDS escolhido', pedido({ prontoEm: null, passagens: [passagem(MONTAGEM, cedo)] }), [escolhido(DESPACHO)], null],
      ['delivery sem KDS: conta no KDS do delivery', pedido({ origem: 'delivery', kdsId: null }), [escolhido(DELIVERY)], aqui(tarde, DELIVERY)],
      ['delivery sem KDS e sem o "Pronto"', pedido({ origem: 'delivery', kdsId: null, prontoEm: null }), [escolhido(DELIVERY)], null],
      ['delivery sem KDS não é do balcão', pedido({ origem: 'delivery', kdsId: null }), [escolhido(MONTAGEM), escolhido(FRITADEIRA)], null],
      ['balcão sem KDS: a montagem manda para outro, então não terminou nela', pedido({ kdsId: null }), [escolhido(MONTAGEM)], null],
      ['balcão sem KDS: a fritadeira não manda para ninguém', pedido({ kdsId: null }), [escolhido(FRITADEIRA)], aqui(tarde, FRITADEIRA)],
      ['mesa e totem são do balcão', pedido({ origem: 'mesa', kdsId: null }), [escolhido(DELIVERY)], null],
      ['o KDS dos dois canais recebe os dois', pedido({ origem: 'delivery', kdsId: null }), [escolhido(ANTIGO)], aqui(tarde, ANTIGO)],
      ['sem KDS, mas já passou por um: não é pedido do canal sem estação', pedido({ origem: 'delivery', kdsId: null, passagens: [passagem(FRITADEIRA, cedo)] }), [escolhido(DELIVERY)], null],
      ['o KDS escolhido que o Regem não manda mais', pedido({ origem: 'delivery', kdsId: null }), [escolhido('kds-que-saiu')], null],
      ['nenhum KDS neste dia', pelaMontagem(), [], null],
    ];
    for (const [caso, p, doDia, espera] of casos) assert.deepEqual(prontoNaBancada(p, doDia, POR_ID), espera, caso);
  });

  it('a contagem por KDS é a da regra: a última noite que terminou, e os últimos dias', () => {
    const p = (noite: string, mais: Partial<PedidoNosKds>) => ({ origem: 'balcao', prontoEm: '2026-12-23T23:00:00.000Z', kdsId: DESPACHO, passagens: [passagem(MONTAGEM, '2026-12-23T22:58:00.000Z')], noite, ...mais });
    const pedidos = [
      p('2026-12-21', {}),
      p('2026-12-22', {}),
      p('2026-12-22', {}),
      p('2026-12-22', { origem: 'delivery', kdsId: null, passagens: [] }),
      p('2026-12-22', { origem: 'delivery', kdsId: null, passagens: [], prontoEm: null }), // saiu sem o "Pronto"
      p('2026-12-23', {}), // a noite de agora
    ];
    const conta = (agora: string, lista = pedidos) => Object.fromEntries(kdsNaTela(KDS, [escolhido('kds-que-saiu')], lista, agora).map((k) => [k.id, [k.ativo, k.naUltimaNoite, k.nosUltimosDias]]));
    assert.deepEqual(conta('2026-12-23'), {
      [MONTAGEM]: [true, 2, 4],
      [DESPACHO]: [true, 2, 4],
      [FRITADEIRA]: [true, 0, 0],
      [DELIVERY]: [true, 1, 1],
      [ANTIGO]: [false, 1, 1], // atende os dois canais e não manda para outro
      'kds-que-saiu': [false, 0, 0], // só na escolha: aparece, desligado
    });
    assert.deepEqual(conta('2026-12-23', pedidos.slice(5))[MONTAGEM], [true, 1, 1], 'no primeiro dia, a noite de agora');
  });
});

// ─────────────────────────────────────────────────────────────────────────────────────────────

const ler = (arquivo: string) => JSON.parse(readFileSync(new URL(`../../contratos/${arquivo}`, import.meta.url), 'utf8'));
const BASE = ((): Base => {
  const b = JSON.parse(JSON.stringify((ler('fichas-da-loja.json') as { resposta: { base: Base } }).resposta.base)) as Base;
  const xb = b.produtos.find((p) => p.nome === 'X-Burger')!;
  const [pao, , queijo, cebola] = xb.ficha!.ingredientes;
  b.produtos.push({ ...xb, id: randomUUID(), nome: 'X-Frango', codigo: null, variacoes: [], adicionais: [], ficha: { ...xb.ficha!, id: randomUUID(), nome: 'X-Frango', ingredientes: [pao!, { ...queijo!, nome: 'Frango grelhado' }, cebola!] } });
  return b;
})();
type Corpo = {
  gravacao: { chave: string; pontoId: string | null; inicio: string; fim: string; origem: string };
  lanche: { chave: string; abertoEm: string; fechouEm: string; etapas: EtapaLida[] } & Record<string, unknown>;
  quadros: Array<{ imagemBase64: string }>;
};
const POR_PASSOS = (ler('lanche-de-treino.json') as { porPassos: { corpo: Corpo } }).porPassos.corpo;
const CONTRATO = ler('pedidos-da-bancada.json') as {
  estado: { resposta: Record<string, unknown> & { kds: object[]; cameras: object[]; regra: object } };
  salvar: { pergunta: { escolha: object[]; mudouEm: null }; resposta: { camera: object } };
  mudouNoMeio: { status: number; resposta: object };
  doLanche: { resposta: { prontos: object[]; pedidos: object[] } };
};
const chaves = (o: object) => Object.keys(o).sort();

const URL_DO_BANCO = process.env.DATABASE_URL;
const marca = `teste-bancada-${randomUUID().slice(0, 8)}`;
const ADMIN = 'admin-de-teste-bancada';
const SENHA = 'uma senha longa o bastante';
/** A quarta-feira do contrato: o lanche vai das 20:12:37 às 20:15:47. */
const GRAVACAO = 'ao-vivo-canal-04-2026-10-21';
const QUARTA = 3;
const as = (hora: string, dia = '2026-10-21') => `${dia}T${hora}-03:00`;

describe('os pedidos desta bancada (Postgres real)', { skip: !URL_DO_BANCO && 'sem DATABASE_URL' }, () => {
  let pool: pg.Pool;
  let app: FastifyInstance;
  let adminAntes: string | undefined;
  let lojaId = '';
  let tenantId = '';
  let pontoId = '';
  let pontoVizinho = '';
  let token = '';
  let cookie = '';
  let cookieGerente = '';
  let cookieVizinho = '';
  let n = 0;

  async function entrar(tenant: string, email: string, nivel: string) {
    await app.inject({ method: 'POST', url: '/v1/distribuicao/usuarios', headers: { 'x-farol-admin': ADMIN }, payload: { tenantId: tenant, nome: `Pessoa ${nivel}`, email, senha: SENHA, nivel } });
    const r = await app.inject({ method: 'POST', url: '/v1/sessao', payload: { email, senha: SENHA } });
    const b = r.headers['set-cookie'];
    return (Array.isArray(b) ? b[0]! : String(b)).split(';')[0]!;
  }
  const novaCamera = async (loja: string, canal: number) =>
    (await pool.query<{ id: string }>(`insert into ponto (setor_id, nome, canal) select id, 'Bancada ' || $2::int, $2 from setor where loja_id = $1 limit 1 returning id`, [loja, canal])).rows[0]!.id;
  const estado = (comCookie = cookie, loja = lojaId) => app.inject({ method: 'GET', url: `/v1/lojas/${loja}/treino/bancada`, headers: { cookie: comCookie } });
  const salvar = (corpo: unknown, { com = cookie, ponto = pontoId, loja = lojaId } = {}) =>
    app.inject({ method: 'PUT', url: `/v1/lojas/${loja}/treino/bancada/${ponto}`, headers: { cookie: com }, payload: corpo as object });
  const listaDoLanche = (id: string, com = cookie, loja = lojaId) => app.inject({ method: 'GET', url: `/v1/lojas/${loja}/treino/lanches/${id}/pedidos`, headers: { cookie: com } });
  /** A escolha direto no banco: a prova da regra não passa pela tela. */
  const comEscolha = (escolha: KdsDaBancada[]) =>
    pool.query(
      `insert into bancada_da_camera (ponto_id, loja_id, escolha) values ($1, $2, $3) on conflict (ponto_id) do update set escolha = excluded.escolha`,
      [pontoId, lojaId, JSON.stringify(escolha)],
    );
  /** Um pedido de um lanche só. `montagem` = a hora do "Pronto" na montagem (nula = não passou por ela). */
  async function pedido(
    numero: number,
    descricao: string,
    o: { montagem?: string | null; pronto?: string | null; origem?: string; kdsId?: string | null; lado?: 'par' | 'impar' | null; semCaminho?: boolean; entrou?: string; cancelado?: string | null } = {},
  ) {
    const passagens = o.montagem ? [passagem(MONTAGEM, new Date(as(o.montagem)).toISOString(), { lado: o.lado ?? null })] : [];
    await pool.query(
      `insert into pedido_da_cozinha (loja_id, regem_pedido_id, numero, origem, canal, consumo, etapa, entrou_em, pronto_em, cancelado_em, itens, kds_id, passagens)
       values ($1, $2, $3, $4, null, 'local', $5, $6, $7, $8, $9, $10, $11)`,
      [
        lojaId,
        `${marca}-${numero}`,
        numero,
        o.origem ?? 'balcao',
        o.pronto ? 'pronto' : 'preparo',
        as(o.entrou ?? '20:05:00'),
        o.pronto ? as(o.pronto) : null,
        o.cancelado ? as(o.cancelado) : null,
        JSON.stringify([{ id: `${numero}-1`, descricao, quantidade: 1, escolhas: [] }]),
        o.semCaminho ? null : o.kdsId === undefined ? DESPACHO : o.kdsId,
        o.semCaminho ? null : JSON.stringify(passagens),
      ],
    );
  }
  const tirar = (...numeros: number[]) => pool.query('delete from pedido_da_cozinha where loja_id = $1 and numero = any($2::int[])', [lojaId, numeros]);
  /** Manda um lanche (o blend, o queijo e a cebola do X-Burger) e devolve o que o Farol decidiu. O sorteio do 1 em 20 fica fora. */
  async function lanche(mais: (c: Corpo) => void = () => {}) {
    const c = JSON.parse(JSON.stringify(POR_PASSOS)) as Corpo;
    c.gravacao = { ...c.gravacao, chave: GRAVACAO, pontoId, inicio: as('19:00:00'), fim: as('03:00:00', '2026-10-22') };
    do { n += 1; } while (fnv1a(`${GRAVACAO}/bancada-${n}`) % AUDITORIA_UM_EM === 0);
    c.lanche.chave = `bancada-${n}`;
    c.lanche.abertoEm = as('20:12:37');
    c.lanche.fechouEm = as('20:15:47');
    const e = c.lanche.etapas;
    c.lanche.etapas = [e[0]!, e[1]!, { ...e[1]!, metade: 1, leu: 'Queijo prato', candidatos: ['Queijo prato'], nota: 0.71, quadro: 2, hora: as('20:13:30') } as EtapaLida, ...e.slice(2)];
    mais(c);
    const r = await app.inject({ method: 'POST', url: '/v1/agentes/treino/lanches', headers: { authorization: `Bearer ${token}` }, payload: c });
    assert.equal(r.statusCode, 201, r.body);
    const id = r.json().lancheId as string;
    const l = (await pool.query('select pelo_farol, pelo_farol_detalhe as d from treino_lanche where id = $1', [id])).rows[0];
    return { id, decidiu: [l.pelo_farol, l.d.motivo ?? null, l.d.alvo?.numero ?? null], detalhe: l.d };
  }

  before(async () => {
    adminAntes = process.env.FAROL_ADMIN_TOKEN;
    process.env.FAROL_ADMIN_TOKEN = ADMIN;
    pool = new pg.Pool({ connectionString: URL_DO_BANCO });
    app = criarApp(pool, { logger: false });
    await app.ready();
    const criar = async (nome: string) =>
      (await app.inject({ method: 'POST', url: '/v1/distribuicao/lojas', headers: { 'x-farol-admin': ADMIN }, payload: { tenant: { nome }, loja: { nome: 'Matriz' }, setores: [{ nome: 'Cozinha' }] } })).json();
    const conta = await criar(marca);
    lojaId = conta.loja.id;
    tenantId = conta.tenantId;
    cookie = await entrar(tenantId, `pres-${marca}@e.com`, 'presidente');
    cookieGerente = await entrar(tenantId, `ger-${marca}@e.com`, 'gerente');
    const vizinha = await criar(`${marca}-vizinha`);
    cookieVizinho = await entrar(vizinha.tenantId, `pres-${marca}-viz@e.com`, 'presidente');
    pontoId = await novaCamera(lojaId, 4);
    pontoVizinho = await novaCamera(vizinha.loja.id, 4);
    const agente = (await app.inject({ method: 'POST', url: '/v1/distribuicao/agentes', headers: { 'x-farol-admin': ADMIN }, payload: { lojaId, nome: 'PC' } })).json();
    await app.inject({ method: 'POST', url: '/v1/agentes/ativar', headers: { authorization: `Bearer ${agente.token}` }, payload: { fingerprint: `fp-${marca}` } });
    token = agente.token;
    const { produtos, comFicha } = contarBase(BASE);
    await pool.query(`insert into fichas_da_loja (loja_id, tenant_id, fonte, conteudo, impressao, produtos, com_ficha) values ($1, $2, 'planilha', $3, $4, $5, $6)`, [lojaId, tenantId, JSON.stringify(BASE), impressaoDaBase(BASE), produtos, comFicha]);
    await pool.query(`insert into base_conhecimento (loja_id, tipo, nome, visivel) values ($1, 'item', 'Sal', false)`, [lojaId]);
    await pool.query(
      `insert into regem_loja (tenant_id, loja_id, regem_loja_id, regem_loja_nome, regem_empresa_nome, acesso_cifrado, ligado_em) values ($1, $2, $3, 'Matriz', 'Empresa', 'cifrado-de-teste', now())`,
      [tenantId, lojaId, randomUUID()],
    );
    await pool.query(`insert into cozinha_leitura (loja_id, guardando_desde, lida_em, desfecho) values ($1, $2, $3, 'lida')`, [lojaId, as('18:00:00'), as('03:00:00', '2026-10-22')]);
    await pool.query(`insert into treino_automatico (loja_id, ligado, mudou_em, envio_perguntado_em) values ($1, true, now() - interval '1 hour', now())`, [lojaId]);
    // os outros pedidos da noite, prontos antes do lanche: 20 do balcão e 8 do delivery, todos X-Frango (a leitura não serve neles)
    for (let i = 0; i < 28; i += 1) {
      const m = String(20 + i).padStart(2, '0');
      const doDelivery = i >= 20;
      await pedido(100 + i, 'X-Frango', { entrou: `18:${m}:00`, montagem: doDelivery ? null : `19:${m}:00`, pronto: `19:${m}:40`, ...(doDelivery ? { origem: 'delivery', kdsId: null } : {}) });
    }
  });

  after(async () => {
    if (adminAntes === undefined) delete process.env.FAROL_ADMIN_TOKEN;
    else process.env.FAROL_ADMIN_TOKEN = adminAntes;
    await app?.close();
    await pool?.query('delete from tenant where nome like $1', [`${marca}%`]);
    await pool?.end();
  });

  it('o estado: quem vê, a câmera que ainda não mandou lanche, e a loja cujo Regem não mandou os KDS', async () => {
    const r = await estado();
    assert.equal(r.statusCode, 200, r.body);
    assert.deepEqual([r.json().podeMudar, r.json().kds, r.json().ladoChega, r.json().cameras], [true, null, false, []]);
    assert.equal((await estado(cookieGerente)).json().podeMudar, false, 'a gerência vê e não muda');
    assert.equal((await estado(cookieVizinho)).statusCode, 404, 'a loja é de outra conta');
    assert.equal((await estado('')).statusCode, 401);
    assert.equal((await estado(cookie, 'nao-e-uuid')).statusCode, 404);
    // sem os KDS, não há o que escolher
    assert.equal((await salvar({ escolha: [{ kdsId: MONTAGEM, dias: [1], lado: 'todos' }], mudouEm: null })).statusCode, 422);
  });

  it('o primeiro lanche da câmera a põe na lista, sem escolha; e, com os KDS, a contagem de cada um', async () => {
    await pedido(41, 'X-Burger', { montagem: '20:14:00', pronto: '20:16:20' });
    // sem escolha, a regra é a da loja inteira: o "Pronto" do despacho, até 90 s depois
    const l = await lanche();
    assert.deepEqual([...l.decidiu, 'bancada' in l.detalhe], ['sozinho', null, 41, false]);
    await pool.query('update cozinha_leitura set kds = $2 where loja_id = $1', [lojaId, JSON.stringify(KDS)]);
    // a contagem é dos últimos 7 dias: o pedido de ontem
    await pool.query(`insert into pedido_da_cozinha (loja_id, regem_pedido_id, numero, origem, etapa, entrou_em, pronto_em, itens, kds_id, passagens) values ($1, $2, 900, 'balcao', 'pronto', now() - interval '1 day', now() - interval '23 hours', '[]', $3, $4)`, [
      lojaId,
      `${marca}-ontem`,
      DESPACHO,
      JSON.stringify([passagem(MONTAGEM, new Date(Date.now() - 23.5 * 3_600_000).toISOString())]),
    ]);
    const j = (await estado()).json();
    assert.deepEqual(chaves(j), chaves(CONTRATO.estado.resposta), 'o contrato');
    assert.deepEqual(chaves(j.kds[0]), chaves(CONTRATO.estado.resposta.kds[0]!));
    assert.deepEqual(chaves(j.regra), chaves(CONTRATO.estado.resposta.regra));
    assert.deepEqual(j.kds.map((k: { id: string; ativo: boolean; nosUltimosDias: number }) => [k.id, k.ativo, k.nosUltimosDias]), [
      [MONTAGEM, true, 1],
      [DESPACHO, true, 1],
      [FRITADEIRA, true, 0],
      [DELIVERY, true, 0],
      [ANTIGO, false, 0],
    ]);
    assert.deepEqual(j.cameras, [{ pontoId, nome: 'Bancada 4', canal: 4, escolha: [], mudouEm: null, mudouPor: null }]);
    await tirar(41);
  });

  it('salvar: só a diretoria, só a câmera e os KDS da loja, e a mesma escolha de novo não escreve nada', async () => {
    const corpo = CONTRATO.salvar.pergunta;
    const minha = { escolha: [{ kdsId: MONTAGEM, dias: [5, 1], lado: 'impar' }], mudouEm: null };
    assert.equal((await salvar(minha, { com: cookieGerente })).statusCode, 403);
    assert.equal((await salvar(minha, { com: cookieVizinho })).statusCode, 404);
    assert.equal((await salvar(minha, { ponto: pontoVizinho })).statusCode, 404, 'a câmera é de outra loja');
    assert.equal((await salvar(minha, { ponto: 'nao-e-uuid' })).statusCode, 404);
    assert.deepEqual(chaves(corpo), ['escolha', 'mudouEm'], 'o contrato');
    for (const ruim of [null, [], { escolha: [] }, { ...minha, por: 'eu' }, { ...minha, mudouEm: 'ontem' }, { ...minha, escolha: [{ kdsId: 'kds-da-vizinha', dias: [1], lado: 'todos' }] }]) {
      assert.equal((await salvar(ruim)).statusCode, 422, JSON.stringify(ruim));
    }
    const r = await salvar(minha);
    assert.equal(r.statusCode, 200, r.body);
    const { camera } = r.json();
    assert.deepEqual(chaves(camera), chaves(CONTRATO.salvar.resposta.camera));
    assert.deepEqual([camera.escolha, camera.mudouPor], [[{ kdsId: MONTAGEM, nome: 'Montagem', dias: [1, 5], lado: 'impar' }], 'Pessoa presidente']);
    // de novo, a mesma (com os dias noutra ordem): fica o "Escolhido em" de antes
    const deNovo = await salvar({ escolha: [{ kdsId: MONTAGEM, dias: [1, 5], lado: 'impar' }], mudouEm: camera.mudouEm });
    assert.deepEqual(deNovo.json().camera, camera);
    // quem abriu antes não passa por cima: recebe a de agora
    const atrasado = await salvar({ escolha: [], mudouEm: null });
    assert.deepEqual([atrasado.statusCode, atrasado.json().erro, atrasado.json().camera], [CONTRATO.mudouNoMeio.status, 'mudou_no_meio', camera]);
    assert.deepEqual(chaves(atrasado.json()), chaves(CONTRATO.mudouNoMeio.resposta));
    // o KDS escolhido que o Regem desligou ou não manda mais segue na escolha, pelo nome guardado
    await pool.query('update cozinha_leitura set kds = $2 where loja_id = $1', [lojaId, JSON.stringify(KDS.filter((k) => k.id !== MONTAGEM))]);
    const semEle = (await estado()).json().kds.at(-1);
    assert.deepEqual([semEle.id, semEle.nome, semEle.ativo], [MONTAGEM, 'Montagem', false]);
    assert.equal((await salvar({ escolha: [{ kdsId: MONTAGEM, dias: [1], lado: 'impar' }], mudouEm: camera.mudouEm })).statusCode, 200);
    await pool.query('update cozinha_leitura set kds = $2 where loja_id = $1', [lojaId, JSON.stringify(KDS)]);
    await pool.query('delete from bancada_da_camera where loja_id = $1', [lojaId]);
  });

  it('duas pessoas salvando juntas: uma grava, a outra é avisada', async () => {
    for (const vez of [1, 2]) {
      const vista = (await estado()).json().cameras[0].mudouEm as string | null;
      const rs = await Promise.all([1 + vez, 3 + vez].map((dia) => salvar({ escolha: [{ kdsId: MONTAGEM, dias: [dia], lado: 'todos' }], mudouEm: vista })));
      assert.deepEqual(rs.map((r) => r.statusCode).sort(), [200, 409], vez === 1 ? 'a primeira escolha' : 'mudando a que já havia');
      const valeu = rs.find((r) => r.statusCode === 200)!.json().camera;
      assert.deepEqual(rs.find((r) => r.statusCode === 409)!.json().camera, valeu, 'o 409 traz a que valeu');
      assert.deepEqual((await estado()).json().cameras[0], valeu);
    }
    await pool.query('delete from bancada_da_camera where loja_id = $1', [lojaId]);
  });

  it('o lanche é do pedido que ficou pronto NA MONTAGEM por volta do fim dele, mesmo que o despacho demore', async () => {
    // 41: pronto na montagem 8 s depois, e no despacho só 6 minutos depois; 42: no despacho 20 s depois, mas montado muito antes
    await pedido(41, 'X-Burger', { montagem: '20:15:55', pronto: '20:22:00' });
    await pedido(42, 'X-Burger', { montagem: '20:09:00', pronto: '20:16:07' });
    try {
      assert.deepEqual((await lanche()).decidiu, ['sozinho', null, 42], 'sem escolha: a hora do despacho');
      await comEscolha([escolhido(MONTAGEM)]);
      const l = await lanche();
      assert.deepEqual([...l.decidiu, l.detalhe.bancada, l.detalhe.regra], ['sozinho', null, 41, [MONTAGEM], REGRA_DO_TREINO]);
      // de 30 s antes a 30 s depois do fim (20:15:47), as duas pontas
      for (const [hora, espera] of [['20:15:16', 'nenhum_pronto'], ['20:15:17', null], ['20:16:17', null], ['20:16:18', 'nenhum_pronto']] as const) {
        await pool.query(`update pedido_da_cozinha set passagens = $2 where loja_id = $1 and numero = 41`, [lojaId, JSON.stringify([passagem(MONTAGEM, new Date(as(hora)).toISOString())])]);
        const { decidiu } = await lanche();
        assert.deepEqual(decidiu, espera ? ['para_voce', espera, null] : ['sozinho', null, 41], `pronto na montagem às ${hora}`);
      }
    } finally {
      await tirar(41, 42);
      await comEscolha([]);
    }
  });

  it('os dias e o lado: o que não é desta bancada fica fora, e o delivery sem KDS entra só no dia dele', async () => {
    await pedido(41, 'X-Burger', { montagem: '20:15:55', pronto: '20:22:00', lado: 'impar' });
    await pedido(52, 'X-Burger', { montagem: '20:15:50', pronto: '20:20:00', lado: 'par' });
    await pedido(63, 'X-Burger', { origem: 'delivery', kdsId: null, pronto: '20:15:40' });
    try {
      const casos: Array<[string, KdsDaBancada[], unknown[], unknown]> = [
        ['só os ímpares da montagem', [escolhido(MONTAGEM, { lado: 'impar' })], ['sozinho', null, 41], undefined],
        ['só os pares', [escolhido(MONTAGEM, { lado: 'par' })], ['sozinho', null, 52], undefined],
        ['os dois lados', [escolhido(MONTAGEM)], ['para_voce', 'mais_de_um', null], [41, 52]],
        ['a montagem e o delivery, que é da quarta', [escolhido(MONTAGEM, { lado: 'impar' }), escolhido(DELIVERY, { dias: [1, 2, QUARTA, 4] })], ['para_voce', 'mais_de_um', null], [41, 63]],
        ['o delivery noutros dias', [escolhido(MONTAGEM, { lado: 'impar' }), escolhido(DELIVERY, { dias: [5, 6, 7] })], ['sozinho', null, 41], undefined],
        ['só o delivery', [escolhido(DELIVERY)], ['sozinho', null, 63], undefined],
        ['nada nesta noite: para a pessoa', [escolhido(MONTAGEM, { dias: [6] })], ['para_voce', 'nenhum_pronto', null], []],
      ];
      for (const [caso, escolha, espera, numeros] of casos) {
        await comEscolha(escolha);
        const l = await lanche();
        assert.deepEqual([l.decidiu, l.detalhe.numeros?.sort()], [espera, numeros], caso);
      }
      await comEscolha([escolhido(MONTAGEM, { dias: [6] })]);
      assert.deepEqual((await lanche()).detalhe.bancada, [], 'nesta noite, nenhum KDS');
      assert.equal((await estado()).json().ladoChega, true, 'já chegou pedido com o lado');
    } finally {
      await tirar(41, 52, 63);
      await comEscolha([]);
    }
  });

  it('o Regem que não diz o caminho de um pedido por perto: não dá para saber de quem é, e vale a regra da loja inteira', async () => {
    await pedido(41, 'X-Burger', { montagem: '20:15:55', pronto: '20:22:00' });
    await pedido(42, 'X-Burger', { semCaminho: true, pronto: '20:16:07' });
    await comEscolha([escolhido(MONTAGEM)]);
    try {
      const l = await lanche();
      assert.deepEqual([...l.decidiu, 'bancada' in l.detalhe], ['sozinho', null, 42, false]);
      // o que já tinha saído quando o lanche fechou não atrapalha
      await pool.query('update pedido_da_cozinha set pronto_em = $2 where loja_id = $1 and numero = 42', [lojaId, as('20:15:16')]);
      assert.deepEqual((await lanche()).decidiu, ['sozinho', null, 41]);
    } finally {
      await tirar(41, 42);
      await comEscolha([]);
    }
  });

  it('a chance de coincidência é a dos pedidos desta bancada, e a fila tem de ter sido lida depois da janela', async () => {
    await pedido(41, 'X-Burger', { montagem: '20:15:55', pronto: '20:16:07' });
    // 8 X-Burger que não são desta bancada (só passaram pela fritadeira): na loja inteira, 9 em 37 (24%); nesta bancada, 1 em 21
    for (let i = 0; i < 8; i += 1) await pedido(200 + i, 'X-Burger', { entrou: '19:00:00', pronto: '19:30:00', kdsId: FRITADEIRA });
    try {
      assert.deepEqual((await lanche()).decidiu, ['para_voce', 'coincidencia', 41], 'sem escolha, a loja inteira');
      await comEscolha([escolhido(MONTAGEM)]);
      const l = await lanche();
      assert.deepEqual([l.decidiu, l.detalhe.coincidencia], [['sozinho', null, 41], { serveEm: 0.048, olhados: 1, chance: 0.048 }]);
      // lida às 20:16:17, 30 s depois do fim: vale; um segundo antes, não
      const lida = (hora: string) => pool.query('update cozinha_leitura set lida_em = $2 where loja_id = $1', [lojaId, hora]);
      await lida(as('20:16:17'));
      assert.deepEqual((await lanche()).decidiu, ['sozinho', null, 41]);
      await lida(as('20:16:16'));
      assert.deepEqual((await lanche()).decidiu.slice(0, 1), ['sem_fila']);
      await lida(as('03:00:00', '2026-10-22'));
    } finally {
      await tirar(41, 200, 201, 202, 203, 204, 205, 206, 207);
      await comEscolha([]);
    }
  });

  it('PB-9: o que foi confirmado antes da escolha segue pela loja inteira, e o de depois, pela bancada', async () => {
    await pedido(41, 'X-Burger', { montagem: '20:09:00', pronto: '20:16:07' });
    const antiga = (id: string) => pool.query(`update treino_lanche set pelo_farol_detalhe = jsonb_set(pelo_farol_detalhe, '{regra}', '1') where id = $1`, [id]);
    const agora = async (id: string) => (await pool.query('select pelo_farol, pelo_farol_detalhe as d from treino_lanche where id = $1', [id])).rows[0];
    try {
      const antes = await lanche();
      assert.deepEqual(antes.decidiu, ['sozinho', null, 41]);
      await comEscolha([escolhido(MONTAGEM)]); // por ela, o 41 não é deste lanche: foi montado 7 minutos antes
      await pedido(43, 'X-Burger', { montagem: '20:15:50', pronto: '20:25:00' });
      const depois = await lanche();
      assert.deepEqual(depois.decidiu, ['sozinho', null, 43]);
      await antiga(antes.id);
      await antiga(depois.id);
      assert.deepEqual(await reverOsConfirmados(pool, { lojaId }), { vistos: 2, voltaram: 0 });
      const [a, d] = [await agora(antes.id), await agora(depois.id)];
      assert.deepEqual([a.pelo_farol, a.d.alvo.numero, 'bancada' in a.d], ['sozinho', 41, false]);
      assert.deepEqual([d.pelo_farol, d.d.alvo.numero, d.d.bancada], ['sozinho', 43, [MONTAGEM]]);
    } finally {
      await tirar(41, 43);
      await comEscolha([]);
    }
  });

  it('PB-8: a lista de quem confere, o mais perto do fim primeiro e os da bancada ao lado no fim', async () => {
    await pedido(41, 'X-Burger', { montagem: '20:16:47', pronto: '20:22:00', lado: 'impar' }); // 60 s depois
    await pedido(43, 'X-Frango', { montagem: '20:15:27', pronto: '20:18:00', lado: 'impar' }); // 20 s antes
    await pedido(44, 'X-Burger', { montagem: '20:15:48', pronto: '20:18:00', lado: 'par' }); // 1 s depois, na bancada ao lado
    await pedido(45, 'X-Burger', { montagem: '20:17:18', pronto: '20:22:00', lado: 'impar' }); // 91 s depois: longe
    await pedido(47, 'X-Burger', { entrou: '20:13:30', montagem: '20:15:50', pronto: '20:18:00' }); // entrou 53 s depois do começo
    try {
      const { id } = await lanche();
      const semEscolha = (await listaDoLanche(id)).json();
      assert.deepEqual([semEscolha.prontos, semEscolha.pedidos.map((p: { numero: number }) => p.numero)], [null, [41, 43, 44, 45]], 'sem escolha, a lista de sempre');
      await comEscolha([escolhido(MONTAGEM, { lado: 'impar' })]);
      const r = await listaDoLanche(id, cookieGerente);
      assert.equal(r.statusCode, 200, r.body);
      const j = r.json();
      assert.deepEqual(chaves(j), chaves(CONTRATO.doLanche.resposta), 'o contrato');
      assert.deepEqual(chaves(j.prontos[0]), chaves(CONTRATO.doLanche.resposta.prontos[0]!));
      assert.deepEqual(
        j.prontos.map((p: { pedido: { numero: number }; onde: string; segundos: number; lado: string | null }) => [p.pedido.numero, p.onde, p.segundos, p.lado]),
        [[47, 'aqui', 3, null], [43, 'aqui', -20, 'impar'], [41, 'aqui', 60, 'impar'], [44, 'ao_lado', 1, 'par']],
      );
      assert.deepEqual([j.em, j.fechouEm], [new Date(as('20:12:37')).toISOString(), new Date(as('20:15:47')).toISOString()]);
      assert.equal((await listaDoLanche(id, cookieVizinho)).statusCode, 404);
      assert.equal((await listaDoLanche(randomUUID())).statusCode, 404);
      // o Regem que ainda não diz o caminho: a lista de sempre
      await pool.query('update pedido_da_cozinha set passagens = null where loja_id = $1 and numero = 41', [lojaId]);
      assert.equal((await listaDoLanche(id)).json().prontos, null);
    } finally {
      await tirar(41, 43, 44, 45, 47);
      await comEscolha([]);
    }
  });
});
