// =====================================================================
// A fila da cozinha guardada e os pedidos abertos no KDS (B1, BA-8)
// =====================================================================
// A nuvem lê a fila do Regem e guarda cada pedido por 30 dias; o console
// pergunta "o que estava aberto no KDS às HH:MM". O Regem de teste responde
// o `doRegem` de `contratos/fila-da-cozinha.json` e a rota tem de devolver
// a `resposta` de `contratos/pedidos-abertos-no-kds.json`, campo a campo.
//
// A rotina roda aqui só sobre as contas deste arquivo (`contas`): o banco
// do CI é dividido, e as lojas ligadas dos outros testes apontam para
// Regens de teste que já fecharam.
// =====================================================================

import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';

import type { FastifyInstance } from 'fastify';
import pg from 'pg';

import { criarApp } from '../src/app.js';
import { cifrar } from '../src/cifra.js';
import {
  apagarPedidosVencidos,
  COZINHA,
  DESFECHOS_GRAVADOS,
  instante,
  lerAsCozinhasDaVez,
  pedidosParaGuardar,
  proximaEspera,
  voltaDaCozinha,
  type PedidoAberto,
} from '../src/cozinha-guardada.js';
import { caminhosDaFila, filaParaOAgente } from '../src/fila-da-cozinha.js';
import { semLeituraEmCurso } from '../src/leitura.js';
import { novoPedido, trocarCodigo, type ConfigDoRegem } from '../src/regem.js';
import { subirRegemFalso, type RegemFalso } from './regem-falso.js';

const FILA = JSON.parse(readFileSync(new URL('../../contratos/fila-da-cozinha.json', import.meta.url), 'utf8')) as {
  doRegem: {
    kds: Array<{ id: string; nome: string; ativo: boolean; canal: string | null; vai_para: string | null }>;
    pedidos: Array<Record<string, any>>;
  };
};
const CONTRATO = JSON.parse(readFileSync(new URL('../../contratos/pedidos-abertos-no-kds.json', import.meta.url), 'utf8')) as {
  rota: string;
  exemplo: { em: string };
  resposta: { em: string; leitura: Record<string, unknown>; pedidos: PedidoAberto[] };
  casos: Array<{ em: string; numeros: number[] }>;
  semLeitura: { resposta: { leitura: Record<string, unknown>; pedidos: unknown[] } };
  chaves: { daResposta: string[]; daLeitura: string[]; doPedido: string[]; doItem: string[]; daEscolha: string[]; desfechos: string[] };
  recusas: Array<{ status: number; erro: string }>;
};

/** O caminho dos pedidos do exemplo como a nuvem guarda: o KDS em que está e os que ficaram para trás. */
const [DESPACHO, MONTAGEM] = ['Despacho', 'Montagem'].map((nome) => FILA.doRegem.kds.find((k) => k.nome === nome)!.id) as [string, string];
const CAMINHOS = {
  39: { kds_id: DESPACHO, passagens: [{ kdsId: MONTAGEM, prontoEm: '2026-10-15T22:27:40.000Z', lado: 'impar', forcado: false }] },
  41: { kds_id: MONTAGEM, passagens: [] },
  42: { kds_id: DESPACHO, passagens: [{ kdsId: MONTAGEM, prontoEm: '2026-10-15T22:39:20.000Z', lado: null, forcado: true }] },
};
/** …e os KDS da loja: o mesmo que veio, com o seguinte pelo nome daqui. */
const guardados = (kds: typeof FILA.doRegem.kds) => kds.map(({ vai_para, ...k }) => ({ ...k, vaiPara: vai_para }));

describe('fila guardada: o contrato e as contas', () => {
  it('as chaves do exemplo são as do contrato, e os desfechos são os da rotina', () => {
    assert.deepEqual(Object.keys(CONTRATO.resposta), CONTRATO.chaves.daResposta);
    assert.deepEqual(Object.keys(CONTRATO.resposta.leitura), CONTRATO.chaves.daLeitura);
    assert.deepEqual(Object.keys(CONTRATO.semLeitura.resposta.leitura), CONTRATO.chaves.daLeitura);
    for (const p of CONTRATO.resposta.pedidos) {
      assert.deepEqual(Object.keys(p), CONTRATO.chaves.doPedido);
      for (const i of p.itens) {
        assert.deepEqual(Object.keys(i), CONTRATO.chaves.doItem);
        for (const e of i.escolhas) assert.deepEqual(Object.keys(e), CONTRATO.chaves.daEscolha);
      }
    }
    assert.deepEqual(CONTRATO.chaves.desfechos, [...DESFECHOS_GRAVADOS]);
  });

  it('o instante só vale com o fuso escrito', () => {
    assert.equal(instante('2026-10-15T19:40:00-03:00'), '2026-10-15T22:40:00.000Z');
    assert.equal(instante('2026-10-15T22:40:00Z'), '2026-10-15T22:40:00.000Z');
    assert.equal(instante('2026-10-15T22:40:00.123+0000'), '2026-10-15T22:40:00.123Z');
    for (const sem of ['2026-10-15T22:40:00', '2026-10-15 22:40', '22:40', 'ontem Z', '', null, undefined]) {
      assert.equal(instante(sem as string), null, String(sem));
    }
  });

  it('um pedido por id (o último vence) e o pedido sem hora de entrada com fuso fica de fora, contado', () => {
    const fila = filaParaOAgente(FILA.doRegem)!;
    const [a, b] = fila.pedidos;
    const r = pedidosParaGuardar({ pedidos: [a!, b!, { ...a!, numero: 99 }, { ...b!, id: 'outro', criadoEm: '2026-10-15T22:30:00' }] });
    assert.deepEqual(
      r.pedidos.map((p) => [p.id, p.numero]),
      [
        [b!.id, b!.numero],
        [a!.id, 99],
      ],
    );
    assert.equal(r.semHora, 1);
  });

  it('o caminho nos KDS: os do exemplo do contrato, com os KDS da loja', () => {
    const { kds, porPedido } = caminhosDaFila(FILA.doRegem);
    assert.deepEqual(kds, guardados(FILA.doRegem.kds));
    assert.deepEqual(kds!.map((k) => [k.nome, k.canal, k.vaiPara]), [
      ['Despacho', null, null],
      ['Fritadeira delivery', 'delivery', null],
      ['Montagem', null, DESPACHO],
    ]);
    const { pedidos } = pedidosParaGuardar(filaParaOAgente(FILA.doRegem)!, porPedido);
    assert.deepEqual(Object.fromEntries(pedidos.map((p) => [p.numero, { kds_id: p.kds_id, passagens: p.passagens }])), CAMINHOS);
  });

  it('o caminho nos KDS: o que está torto fica de fora, e "o Regem não disse" não é "não passou por nenhum"', () => {
    for (const nada of [null, [], 'fila', {}]) assert.deepEqual(caminhosDaFila(nada), { kds: null, porPedido: new Map() }, JSON.stringify(nada));
    const [p39, p41, p42] = structuredClone(FILA.doRegem.pedidos);
    delete p42!.kds_id;
    delete p42!.passagens;
    const boa = { kds_id: 'k1', pronto_em: '2026-10-15T22:00:00-03:00', lado: 'par', forcado: false };
    p39!.passagens = [
      boa,
      null,
      { ...boa, kds_id: '' },
      { ...boa, pronto_em: 'agora' },
      { ...boa, kds_id: 'k2', pronto_em: '2026-10-15T22:05:00' },
      { ...boa, kds_id: 'k3', lado: 'esquerda', forcado: 'sim' },
    ];
    p41!.kds_id = 7;
    const { kds, porPedido } = caminhosDaFila({
      kds: [
        { id: 'k1', nome: 'Montagem', canal: 'balcao' },
        { id: 'k1', nome: 'Montagem nova', ativo: false },
        { id: 'k2', nome: 'Chapa', canal: 'salao', vai_para: 7 },
        { id: 'k3', nome: 'Fritadeira', canal: 'balcao', vai_para: 'k1' },
        { id: 'k4', nome: ' ' },
        { nome: 'Sem id' },
        3,
      ],
      pedidos: [p39, p41, p42, 'um pedido', { passagens: [] }],
    });
    const semCanal = { canal: null, vaiPara: null };
    assert.deepEqual(kds, [
      { id: 'k1', nome: 'Montagem nova', ativo: false, ...semCanal }, // um KDS por id: o último vence
      { id: 'k2', nome: 'Chapa', ativo: true, ...semCanal }, // canal e destino que não se conhecem: não disse
      { id: 'k3', nome: 'Fritadeira', ativo: true, canal: 'balcao', vaiPara: 'k1' },
    ]);
    assert.deepEqual([...porPedido.keys()], [p39!.id, p41!.id], 'o pedido sem a lista não está no mapa');
    const { pedidos } = pedidosParaGuardar(filaParaOAgente({ pedidos: [p39, p41, p42] })!, porPedido);
    assert.deepEqual(
      pedidos.map((p) => [p.numero, p.kds_id, p.passagens]),
      [
        [
          39,
          DESPACHO,
          [
            { kdsId: 'k1', prontoEm: '2026-10-16T01:00:00.000Z', lado: 'par', forcado: false },
            { kdsId: 'k3', prontoEm: '2026-10-16T01:00:00.000Z', lado: null, forcado: false },
          ],
        ],
        [41, null, []],
        [42, null, null],
      ],
      'a hora vai em UTC; a passagem sem fuso (22:05) fica de fora; o 42 é "não disse"',
    );
  });

  it('o ritmo: 30 s com a cozinha em movimento, 5 min parada', () => {
    assert.equal(proximaEspera({ emProducao: 1, mudouHaPouco: false }), COZINHA.comMovimentoMs);
    assert.equal(proximaEspera({ emProducao: 0, mudouHaPouco: true }), COZINHA.comMovimentoMs);
    assert.equal(proximaEspera({ emProducao: 0, mudouHaPouco: false }), COZINHA.paradaMs);
    assert.equal(COZINHA.comMovimentoMs, 30_000);
    assert.equal(COZINHA.paradaMs, 300_000);
    assert.equal(COZINHA.depoisDaFalhaMs, 120_000, 'depois de uma falha, 2 min');
    assert.equal(COZINHA.semAcessoMs, 3_600_000, 'sem a ligação ou sem o escopo, 1 hora');
    assert.equal(COZINHA.semSaidaMin, 60, 'BA-5');
    assert.equal(COZINHA.guardaDias, 30, 'BA-8');
  });

  it('o relógio: quieto com a porta recusando ou sem a chave; a tabela que falta é dita UMA vez', async () => {
    let consultas = 0;
    const avisos: string[] = [];
    const erros: string[] = [];
    const log = { warn: (_o: object, m: string) => void avisos.push(m), info: () => {}, error: (_o: object, m: string) => void erros.push(m) };
    const semTabela = (code: string) =>
      ({
        query: async () => {
          consultas += 1;
          throw Object.assign(new Error('não existe'), { code });
        },
      }) as unknown as pg.Pool;
    const comChave = { chave: randomBytes(32) } as unknown as ConfigDoRegem;
    const memoria = { avisouQueFaltaMigrar: false };

    await voltaDaCozinha(semTabela('42P01'), comChave, log, () => false, memoria);
    await voltaDaCozinha(semTabela('42P01'), { chave: null } as unknown as ConfigDoRegem, log, () => true, memoria);
    assert.equal(consultas, 0, 'porta recusando ou sem a chave: nem consulta');

    await voltaDaCozinha(semTabela('42P01'), comChave, log, () => true, memoria);
    await voltaDaCozinha(semTabela('42703'), comChave, log, () => true, memoria);
    assert.equal(consultas, 2);
    assert.equal(avisos.length, 1, JSON.stringify(avisos));
    assert.match(avisos[0]!, /falta a migration 065 ou a 068/);
    assert.deepEqual(erros, [], 'coluna que falta (42703) também é "falta migrar", não erro');
    assert.equal(memoria.avisouQueFaltaMigrar, true);
  });
});

const URL_DO_BANCO = process.env.DATABASE_URL;
const marca = `teste-cozinha-${randomUUID().slice(0, 8)}`;
const ADMIN = 'admin-de-teste-cozinha-guardada';
const SENHA = 'senha-de-teste-cozinha-1';
const mudo = { warn: () => {}, info: () => {}, error: () => {} };

describe('fila guardada: a rotina e a rota do console', { skip: !URL_DO_BANCO && 'sem DATABASE_URL' }, () => {
  let pool: pg.Pool;
  let app: FastifyInstance;
  let falso: RegemFalso;
  let cfg: ConfigDoRegem & { segredo: string; chave: Buffer };
  let adminAntes: string | undefined;
  const contas: string[] = [];
  let n = 0;

  async function admin(url: string, payload: object) {
    const r = await app.inject({ method: 'POST', url, headers: { 'x-farol-admin': ADMIN }, payload });
    assert.equal(r.statusCode, 201, r.body);
    return r.json();
  }
  /** Uma conta nova com uma loja e uma pessoa de cada nível pedido. */
  async function conta(niveis: string[] = ['gerente']) {
    n += 1;
    const c = await admin('/v1/distribuicao/lojas', { tenant: { nome: `${marca}-${n}` }, loja: { nome: `Loja ${n}` }, setores: [{ nome: 'Cozinha' }] });
    contas.push(c.tenantId);
    const cookies: Record<string, string> = {};
    for (const nivel of niveis) {
      const email = `${nivel}-${n}-${marca}@e.com`;
      await admin('/v1/distribuicao/usuarios', { tenantId: c.tenantId, nome: `Pessoa ${nivel}`, email, senha: SENHA, nivel });
      const r = await app.inject({ method: 'POST', url: '/v1/sessao', payload: { email, senha: SENHA } });
      const b = r.headers['set-cookie'];
      cookies[nivel] = (Array.isArray(b) ? b[0]! : String(b)).split(';')[0]!;
    }
    return { tenantId: c.tenantId as string, lojaId: c.loja.id as string, cookies };
  }
  /** A loja ligada a uma loja do Regem de teste, que responde a fila dada. */
  async function ligada(l: { tenantId: string; lojaId: string }, pedidos: unknown[], kds?: unknown[]) {
    const regemLojaId = randomUUID();
    const p = novoPedido();
    const codigo = falso.autorizar({ lojas: [{ id: regemLojaId, nome: 'Loja de lá' }], desafio: p.desafio, redirectUri: cfg.retornoUrl });
    const [d] = await trocarCodigo(cfg, { codigo, verificador: p.verificador });
    await pool.query(
      `insert into regem_loja (tenant_id, loja_id, regem_loja_id, regem_loja_nome, regem_empresa_nome, acesso_cifrado, ligado_em)
       values ($1, $2, $3, 'Loja de lá', 'Empresa de lá', $4, now())`,
      [l.tenantId, l.lojaId, regemLojaId, cifrar(d!.acesso, cfg.chave, `acesso:${l.tenantId}:${regemLojaId}`)],
    );
    falso.fila(regemLojaId, pedidos, kds);
    return { regemLojaId, acesso: d!.acesso };
  }
  const volta = (quais = contas) => lerAsCozinhasDaVez(pool, cfg, mudo, { contas: quais });
  const agora = (lojaId: string) => pool.query('update cozinha_leitura set proxima_em = now() where loja_id = $1', [lojaId]);
  async function estado(lojaId: string) {
    const r = await pool.query(
      `select desfecho, em_producao, versao_do_regem, guardando_desde, lida_em, mudou_em,
              extract(epoch from (proxima_em - desfecho_em))::int as espera_s, lendo_desde
         from cozinha_leitura where loja_id = $1`,
      [lojaId],
    );
    return r.rows[0];
  }
  const abertos = (lojaId: string, cookie: string, em?: string) =>
    app.inject({
      method: 'GET',
      url: `/v1/lojas/${lojaId}/cozinha/abertos${em === undefined ? '' : `?em=${encodeURIComponent(em)}`}`,
      headers: cookie ? { cookie } : {},
    });
  const lidasDaFila = () => falso.chamadas.filter((c) => c.caminho.startsWith('/integracao/producao'));

  before(async () => {
    adminAntes = process.env.FAROL_ADMIN_TOKEN;
    process.env.FAROL_ADMIN_TOKEN = ADMIN;
    pool = new pg.Pool({ connectionString: URL_DO_BANCO });
    falso = await subirRegemFalso();
    cfg = {
      apiUrl: falso.url,
      appUrl: 'https://regem.exemplo',
      retornoUrl: 'https://console.exemplo/api/regem/retorno',
      consoleUrl: 'https://console.exemplo',
      segredo: falso.segredo,
      chave: randomBytes(32),
      buscar: fetch,
      prazoMs: 400,
      agente: 'farol-api/teste (+https://monitorfarol.com.br)',
    };
    app = criarApp(pool, { logger: false, regem: cfg });
    await app.ready();
  });

  after(async () => {
    if (adminAntes === undefined) delete process.env.FAROL_ADMIN_TOKEN;
    else process.env.FAROL_ADMIN_TOKEN = adminAntes;
    falso?.soltar();
    await semLeituraEmCurso();
    await app?.close();
    await falso?.fechar();
    await pool?.query('delete from tenant where nome like $1', [`${marca}%`]);
    await pool?.end();
  });

  beforeEach(() => {
    falso.modo = 'normal';
    falso.filaSemEscopo = false;
    falso.leituraTorta = null;
    falso.chamadas.length = 0;
  });
  afterEach(async () => {
    falso.soltar();
    await semLeituraEmCurso();
  });

  it('a rotina guarda a fila e a rota devolve exatamente o exemplo do contrato; os casos do contrato valem', async () => {
    const l = await conta();
    await ligada(l, FILA.doRegem.pedidos);
    const r = await volta();
    assert.ok((r.desfechos.lida ?? 0) >= 1, JSON.stringify(r));

    const res = await abertos(l.lojaId, l.cookies.gerente!, CONTRATO.exemplo.em);
    assert.equal(res.statusCode, 200, res.body);
    const corpo = res.json();
    assert.deepEqual(Object.keys(corpo), CONTRATO.chaves.daResposta);
    assert.equal(corpo.em, CONTRATO.resposta.em);
    assert.deepEqual(corpo.pedidos, CONTRATO.resposta.pedidos, 'mudou o que a rota devolve: mude o contrato junto');
    assert.equal(corpo.leitura.ligada, true);
    assert.equal(corpo.leitura.desfecho, 'lida');
    assert.ok(instante(corpo.leitura.guardandoDesde) && instante(corpo.leitura.lidaEm));

    for (const caso of CONTRATO.casos) {
      const c = await abertos(l.lojaId, l.cookies.gerente!, caso.em);
      assert.equal(c.statusCode, 200, c.body);
      assert.deepEqual(
        c.json().pedidos.map((p: PedidoAberto) => p.numero),
        caso.numeros,
        caso.em,
      );
    }

    // Antes da hora dela, a loja não é lida de novo.
    falso.chamadas.length = 0;
    await volta();
    assert.equal(lidasDaFila().length, 0, 'a próxima leitura é só daqui a 30 s');
  });

  it('o pedido que entrou mais de 24 horas antes do instante não é procurado', async () => {
    const l = await conta();
    await pool.query(
      `insert into pedido_da_cozinha (loja_id, regem_pedido_id, numero, etapa, entrou_em, saiu_em)
       values ($1, 'velho', 1, 'entregue', '2026-10-14T21:00:00Z', '2026-10-15T23:00:00Z'),
              ($1, 'novo', 2, 'entregue', '2026-10-14T23:00:00Z', '2026-10-15T23:00:00Z'),
              ($1, 'aaa', 3, 'entregue', '2026-10-15T21:00:00Z', '2026-10-15T23:00:00Z')`,
      [l.lojaId],
    );
    const r = (await abertos(l.lojaId, l.cookies.gerente!, '2026-10-15T22:00:00Z')).json();
    assert.deepEqual(r.pedidos.map((p: PedidoAberto) => p.numero), [2, 3], 'na ordem de entrada, não na do id');
  });

  it('ler de novo sem mudança: "nada mudou" pela versão; mudou: atualiza o MESMO pedido, sem repetir', async () => {
    const l = await conta();
    const { regemLojaId } = await ligada(l, FILA.doRegem.pedidos);
    await volta();
    const primeira = await estado(l.lojaId);
    assert.equal(primeira.desfecho, 'lida');
    // Mudou agora: o ritmo de movimento (30 s), mesmo sem pedido em produção há menos de 60 min.
    assert.equal(primeira.espera_s, 30);
    assert.equal(primeira.em_producao, 0, 'os pedidos do exemplo entraram há mais de 60 min');

    await agora(l.lojaId);
    falso.chamadas.length = 0;
    await volta();
    const segunda = await estado(l.lojaId);
    assert.equal(segunda.desfecho, 'nada_mudou');
    assert.match(lidasDaFila()[0]!.caminho, /\?versao=[0-9a-f]+$/, 'perguntou com a versão que tinha');
    assert.equal(segunda.versao_do_regem, primeira.versao_do_regem);
    assert.equal(segunda.espera_s, 30, 'mudou há menos de 30 min: segue no ritmo de movimento');
    assert.ok(segunda.lida_em > primeira.lida_em, '"nada mudou" também é leitura que deu certo');
    assert.equal(segunda.mudou_em.getTime(), primeira.mudou_em.getTime(), '"nada mudou" não mexe na hora da mudança');

    // A fila parada há mais de 30 min e nenhum pedido em produção recente: 5 min.
    await pool.query(`update cozinha_leitura set mudou_em = now() - interval '31 minutes', proxima_em = now() where loja_id = $1`, [l.lojaId]);
    await volta();
    assert.equal((await estado(l.lojaId)).espera_s, 300);

    // O 39 saiu, o 42 foi cancelado; o 41 aparece duas vezes na resposta (o último vence — V135).
    const [p39, p41, p42] = FILA.doRegem.pedidos;
    falso.fila(regemLojaId, [
      { ...p39, status: 'entregue', entregue_em: '2026-10-15T22:45:00.000Z' },
      { ...p41, status: 'recebido' },
      { ...p41, status: 'pronto', pronto_em: '2026-10-15T22:44:00.000Z', itens: [{ ...p41!.itens[0], observacao: 'sem sal' }] },
      { ...p42, status: 'cancelado', cancelado_em: '2026-10-15T22:41:00.000Z' },
    ]);
    await agora(l.lojaId);
    await volta();
    const terceira = await estado(l.lojaId);
    assert.equal(terceira.desfecho, 'lida');
    assert.equal(terceira.guardando_desde.getTime(), primeira.guardando_desde.getTime(), '"guardando desde" é a PRIMEIRA leitura');
    assert.ok(terceira.mudou_em > primeira.mudou_em);
    const linhas = await pool.query(
      'select numero, etapa, saiu_em, cancelado_em from pedido_da_cozinha where loja_id = $1 order by numero',
      [l.lojaId],
    );
    assert.deepEqual(
      linhas.rows.map((x) => [x.numero, x.etapa, x.saiu_em?.toISOString() ?? null, x.cancelado_em?.toISOString() ?? null]),
      [
        [39, 'entregue', '2026-10-15T22:45:00.000Z', null],
        [41, 'pronto', null, null],
        [42, 'cancelado', null, '2026-10-15T22:41:00.000Z'],
      ],
    );
    const depois = (await abertos(l.lojaId, l.cookies.gerente!, '2026-10-15T22:42:00Z')).json();
    assert.deepEqual(depois.pedidos.map((p: PedidoAberto) => p.numero), [39, 41], 'o 42 foi cancelado às 22:41');
    const maisTarde = (await abertos(l.lojaId, l.cookies.gerente!, '2026-10-15T22:46:00Z')).json();
    assert.deepEqual(maisTarde.pedidos.map((p: PedidoAberto) => p.numero), [41], 'o 39 saiu às 22:45');
    assert.equal(maisTarde.pedidos[0].itens[0].observacao, 'sem sal', 'os itens são os da leitura mais nova');
    assert.equal(maisTarde.pedidos[0].etapa, 'pronto');
    const naSaida = (await abertos(l.lojaId, l.cookies.gerente!, '2026-10-15T22:45:00Z')).json();
    assert.deepEqual(naSaida.pedidos.map((p: PedidoAberto) => p.numero), [41], 'no instante da saída já não está aberto');
  });

  it('o caminho nos KDS fica guardado com o pedido e anda com ele; o Regem que não o diz não apaga o que já se sabia', async () => {
    const l = await conta();
    const caminhos = async () => {
      const r = await pool.query('select numero, kds_id, passagens from pedido_da_cozinha where loja_id = $1', [l.lojaId]);
      return Object.fromEntries(r.rows.map((x) => [x.numero, { kds_id: x.kds_id, passagens: x.passagens }]));
    };
    const osKds = async () => (await pool.query('select kds from cozinha_leitura where loja_id = $1', [l.lojaId])).rows[0].kds;
    const [p39, p41, p42] = FILA.doRegem.pedidos;

    // O Regem de antes da v2.2: nem os KDS nem o caminho. Nulo, e não "nenhum".
    const semCaminho = (p: Record<string, any>) => {
      const { kds_id: _k, passagens: _p, ...resto } = p;
      return resto;
    };
    const { regemLojaId } = await ligada(l, FILA.doRegem.pedidos.map(semCaminho));
    await volta([l.tenantId]);
    const naoDisse = { kds_id: null, passagens: null };
    assert.deepEqual(await caminhos(), { 39: naoDisse, 41: naoDisse, 42: naoDisse });
    assert.equal(await osKds(), null);

    // A v2.2: o caminho de cada um e os KDS da loja.
    falso.fila(regemLojaId, [p39, p41, p42], FILA.doRegem.kds);
    await agora(l.lojaId);
    await volta([l.tenantId]);
    assert.deepEqual(await caminhos(), CAMINHOS);
    assert.deepEqual(await osKds(), guardados(FILA.doRegem.kds));

    // O 41 ficou pronto na montagem e seguiu para o despacho: a etapa volta a "recebido", e a passagem entra. Um KDS foi desligado.
    const seguiu = { kds_id: MONTAGEM, pronto_em: '2026-10-15T22:43:00.000Z', lado: 'impar', forcado: false };
    const kds = FILA.doRegem.kds.map((k) => (k.id === DESPACHO ? { ...k, ativo: false } : k));
    falso.fila(regemLojaId, [p39, { ...p41, status: 'recebido', kds_id: DESPACHO, passagens: [seguiu] }, p42], kds);
    await agora(l.lojaId);
    await volta([l.tenantId]);
    const seguido = { kds_id: DESPACHO, passagens: [{ kdsId: MONTAGEM, prontoEm: '2026-10-15T22:43:00.000Z', lado: 'impar', forcado: false }] };
    assert.deepEqual(await caminhos(), { ...CAMINHOS, 41: seguido });
    assert.deepEqual(await osKds(), guardados(kds));

    // O Regem voltou à versão de antes: o pedido anda, e o caminho e os KDS ficam como se sabia.
    falso.fila(regemLojaId, [{ ...semCaminho(p41!), status: 'pronto', pronto_em: '2026-10-15T22:44:30.000Z' }]);
    await agora(l.lojaId);
    await volta([l.tenantId]);
    assert.equal((await estado(l.lojaId)).desfecho, 'lida');
    const etapa = await pool.query('select etapa from pedido_da_cozinha where loja_id = $1 and numero = 41', [l.lojaId]);
    assert.equal(etapa.rows[0].etapa, 'pronto');
    assert.deepEqual(await caminhos(), { ...CAMINHOS, 41: seguido });
    assert.deepEqual(await osKds(), guardados(kds));
  });

  it('religada a outra loja do Regem: lê a fila inteira, sem a versão da ligação de antes', async () => {
    const l = await conta();
    await ligada(l, FILA.doRegem.pedidos);
    await volta();
    await pool.query('delete from regem_loja where loja_id = $1', [l.lojaId]);
    await ligada(l, FILA.doRegem.pedidos);
    await agora(l.lojaId);
    falso.chamadas.length = 0;
    await volta();
    assert.equal(lidasDaFila().length, 1);
    assert.doesNotMatch(lidasDaFila()[0]!.caminho, /versao=/);
    assert.equal((await estado(l.lojaId)).desfecho, 'lida');
  });

  it('a volta que perdeu a vez no meio da leitura não grava nada', async () => {
    const l = await conta();
    await ligada(l, FILA.doRegem.pedidos);
    falso.segurar();
    const emCurso = volta([l.tenantId]);
    const fim = Date.now() + 3000;
    while (falso.seguradas() < 1) {
      assert.ok(Date.now() < fim, 'a leitura não chegou ao Regem');
      await new Promise((ok) => setTimeout(ok, 20));
    }
    // Outra volta pegou a loja (esta passou do tempo da vez).
    await pool.query('update cozinha_leitura set lendo_desde = clock_timestamp() where loja_id = $1', [l.lojaId]);
    falso.soltar();
    const r = await emCurso;
    assert.equal(r.desfechos.ocupada, 1, JSON.stringify(r));
    const guardados = await pool.query('select count(*)::int as n from pedido_da_cozinha where loja_id = $1', [l.lojaId]);
    assert.equal(guardados.rows[0].n, 0, 'os pedidos voltaram junto');
    const e = await estado(l.lojaId);
    assert.equal(e.desfecho, null);
    assert.notEqual(e.lendo_desde, null, 'a vez continua com quem a pegou');
  });

  it('a loja com a vez de outra volta fica de fora; a vez esquecida há mais do prazo volta a ser lida', async () => {
    const l = await conta();
    await ligada(l, FILA.doRegem.pedidos);
    // Outra volta pegou a loja agora (a vez ainda vale), e ela já está na hora de ser lida.
    await pool.query(
      `insert into cozinha_leitura (loja_id, proxima_em, lendo_desde) values ($1, now(), clock_timestamp())
       on conflict (loja_id) do update set proxima_em = now(), lendo_desde = clock_timestamp()`,
      [l.lojaId],
    );
    const r = await volta([l.tenantId]);
    assert.equal(r.lidas, 0, JSON.stringify(r));
    assert.equal(lidasDaFila().length, 0, 'ninguém pediu a fila da loja que outra volta está lendo');
    assert.notEqual((await estado(l.lojaId)).lendo_desde, null, 'a vez continua com quem a pegou');

    // A vez passou do prazo (a volta que a pegou morreu): a loja volta para a fila.
    await pool.query(`update cozinha_leitura set lendo_desde = now() - make_interval(mins => $2) - interval '1 second' where loja_id = $1`, [
      l.lojaId,
      COZINHA.leituraMortaMin,
    ]);
    const r2 = await volta([l.tenantId]);
    assert.equal(r2.lidas, 1, JSON.stringify(r2));
    const e = await estado(l.lojaId);
    assert.equal(e.desfecho, 'lida');
    assert.equal(e.lendo_desde, null, 'a vez foi devolvida');
  });

  it('pedido em produção que entrou agora: ritmo de 30 s e contado; o esquecido há mais de 60 min não conta', async () => {
    const l = await conta();
    const [, p41] = FILA.doRegem.pedidos;
    const agoraIso = new Date().toISOString();
    const velho = new Date(Date.now() - 61 * 60_000).toISOString();
    await ligada(l, [
      { ...p41, id: randomUUID(), numero: 1, criado_em: agoraIso },
      { ...p41, id: randomUUID(), numero: 2, criado_em: velho },
    ]);
    await volta();
    const e = await estado(l.lojaId);
    assert.equal(e.em_producao, 1);
    await pool.query(`update cozinha_leitura set mudou_em = now() - interval '31 minutes', proxima_em = now() where loja_id = $1`, [l.lojaId]);
    await volta();
    const e2 = await estado(l.lojaId);
    assert.equal(e2.desfecho, 'nada_mudou');
    assert.equal(e2.espera_s, 30, 'há pedido em produção recente');
    const agoraAberto = (await abertos(l.lojaId, l.cookies.gerente!)).json();
    assert.deepEqual(agoraAberto.pedidos.map((p: PedidoAberto) => p.numero), [1], 'sem "em": agora; o esquecido não conta');
  });

  it('sem escopo, Regem fora, resposta torta e acesso tirado: cada um com o seu desfecho e a sua espera, e a fila guardada fica', async () => {
    const l = await conta();
    const { acesso } = await ligada(l, FILA.doRegem.pedidos);
    await volta();

    falso.filaSemEscopo = true;
    await agora(l.lojaId);
    await volta();
    let e = await estado(l.lojaId);
    assert.equal(e.desfecho, 'sem_escopo');
    assert.equal(e.espera_s, COZINHA.semAcessoMs / 1000);
    falso.filaSemEscopo = false;

    falso.modo = 'fora';
    await agora(l.lojaId);
    await volta();
    e = await estado(l.lojaId);
    assert.equal(e.desfecho, 'falhou');
    assert.equal(e.espera_s, COZINHA.depoisDaFalhaMs / 1000);
    assert.equal(e.lendo_desde, null, 'a vez foi devolvida');
    falso.modo = 'normal';

    falso.leituraTorta = (qual, corpo) => (qual === 'producao' ? { ...corpo, versao: 'nao-e-versao' } : corpo);
    await agora(l.lojaId);
    await volta();
    assert.equal((await estado(l.lojaId)).desfecho, 'falhou');
    falso.leituraTorta = null;

    falso.tirar(acesso);
    await agora(l.lojaId);
    await volta();
    e = await estado(l.lojaId);
    assert.equal(e.desfecho, 'sem_regem');
    assert.equal(e.espera_s, COZINHA.semAcessoMs / 1000);
    await semLeituraEmCurso();
    const tirado = await pool.query('select acesso_tirado_em from regem_loja where loja_id = $1', [l.lojaId]);
    assert.notEqual(tirado.rows[0].acesso_tirado_em, null, 'a regra do acesso tirado (a das fichas) foi aplicada');

    const guardados = await pool.query('select count(*)::int as n from pedido_da_cozinha where loja_id = $1', [l.lojaId]);
    assert.equal(guardados.rows[0].n, 3, 'nenhuma falha apaga o que já foi guardado');
  });

  it('duas voltas ao mesmo tempo: cada loja é lida uma vez só', async () => {
    const a = await conta();
    const b = await conta();
    await ligada(a, FILA.doRegem.pedidos);
    await ligada(b, FILA.doRegem.pedidos);
    falso.chamadas.length = 0;
    falso.segurar();
    const [r1, r2] = [volta([a.tenantId, b.tenantId]), volta([a.tenantId, b.tenantId])];
    // A segunda volta não espera a primeira: as duas lojas já estão com a vez da primeira.
    await new Promise((ok) => setTimeout(ok, 100));
    falso.soltar();
    const [x, y] = await Promise.all([r1, r2]);
    assert.equal(x.lidas + y.lidas, 2, JSON.stringify({ x, y }));
    assert.equal(lidasDaFila().length, 2);
  });

  it('uma loja não vê a fila da outra; quem não confere o treino não vê; "em" sem fuso é recusado', async () => {
    const a = await conta(['gerente', 'execucao']);
    const b = await conta();
    await ligada(a, FILA.doRegem.pedidos);
    await ligada(b, [{ ...FILA.doRegem.pedidos[0], id: randomUUID(), numero: 777 }]);
    await volta([a.tenantId, b.tenantId]);

    const recusa = (status: number) => CONTRATO.recusas.find((r) => r.status === status)!.erro;
    const deB = (await abertos(b.lojaId, b.cookies.gerente!, CONTRATO.exemplo.em)).json();
    assert.deepEqual(deB.pedidos.map((p: PedidoAberto) => p.numero), [777]);
    const outra = await abertos(b.lojaId, a.cookies.gerente!, CONTRATO.exemplo.em);
    assert.equal(outra.statusCode, 404);
    assert.equal(outra.json().erro, recusa(404));
    assert.ok(!outra.body.includes('777'));

    const semSessao = await abertos(a.lojaId, '');
    assert.equal(semSessao.statusCode, 401);
    assert.equal(semSessao.json().erro, recusa(401));
    const execucao = await abertos(a.lojaId, a.cookies.execucao!);
    assert.equal(execucao.statusCode, 403);
    assert.equal(execucao.json().erro, recusa(403));
    for (const ruim of ['2026-10-15T22:40:00', '22:40', 'ontem']) {
      const r = await abertos(a.lojaId, a.cookies.gerente!, ruim);
      assert.equal(r.statusCode, 422, ruim);
      assert.equal(r.json().erro, recusa(422));
    }
    assert.equal((await abertos('nao-e-uuid', a.cookies.gerente!)).statusCode, 422);
  });

  it('loja sem Regem: leitura "não ligada" e nenhum pedido', async () => {
    const l = await conta();
    const r = await abertos(l.lojaId, l.cookies.gerente!, CONTRATO.exemplo.em);
    assert.equal(r.statusCode, 200, r.body);
    const { leitura, pedidos } = r.json();
    assert.deepEqual({ leitura, pedidos }, CONTRATO.semLeitura.resposta);
  });

  it('a limpeza apaga o pedido 30 dias depois da entrada, e só ele', async () => {
    const l = await conta();
    const [p39, p41, p42] = FILA.doRegem.pedidos;
    await ligada(l, [p39, { ...p42, criado_em: '2026-10-15T22:20:00.000Z' }, { ...p41, criado_em: '2026-10-25T22:30:00.000Z' }]);
    await volta();
    // 30 dias e um minuto depois do 39 (22:18 de 15/10): ele sai; o 42 (22:20, um minuto depois do corte) e o 41 ficam.
    const saiu = await apagarPedidosVencidos(pool, new Date('2026-11-14T22:19:00.000Z'));
    assert.ok(saiu >= 1);
    const ficou = await pool.query('select numero from pedido_da_cozinha where loja_id = $1 order by numero', [l.lojaId]);
    assert.deepEqual(ficou.rows.map((x) => x.numero), [41, 42]);
  });
});
