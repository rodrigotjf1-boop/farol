// =====================================================================
// O recorte do caixa — a escolha da área, a câmera sem imagem e a porta
// =====================================================================
// A conta sem banco; e o caminho inteiro contra Postgres real: o Regem
// pede, a batida leva o comando, a loja responde, o Regem busca e apaga.
// O formato é o de `contratos/recorte-do-caixa.json`, lido também pelo
// programa da loja e pelo Regem.
// =====================================================================

import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';

import type { FastifyInstance } from 'fastify';
import pg from 'pg';

import { criarApp } from '../src/app.js';
import { hashDoToken } from '../src/auth.js';
import {
  AREA_MAIOR,
  areaDoCaixa,
  imagemDaCamera,
  LADO_MAIOR,
  lugarProibido,
  MAX_DA_IMAGEM,
  MOTIVOS,
  nomeParaComparar,
  parteDaImagem,
  SABE_RECORTE,
  VIDA_DA_IMAGEM_H,
  type AreaDaLoja,
} from '../src/recorte-do-caixa.js';
import { apagarRecortesDoCaixaVencidos } from '../src/rotas/recorte.js';

const CONTRATO = JSON.parse(readFileSync(new URL('../../contratos/recorte-do-caixa.json', import.meta.url), 'utf8'));
const SABERES = JSON.parse(readFileSync(new URL('../../contratos/o-que-o-agente-sabe.json', import.meta.url), 'utf8'));

const quadro = (x0: number, y0: number, x1: number, y1: number) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const area = (a: Partial<AreaDaLoja>): AreaDaLoja => ({
  zonaId: 'z1', zonaNome: 'Caixa 1', poligono: quadro(0.1, 0.1, 0.5, 0.5), papel: 'caixa', principal: false,
  pontoId: 'p1', pontoNome: 'Balcão', canal: 2, setor: 'Atendimento', ...a,
});

describe('a área do caixa, sem banco', () => {
  it('o contrato diz os mesmos motivos, limites e a palavra que o programa da loja declara', () => {
    assert.deepEqual(CONTRATO.motivos, MOTIVOS);
    assert.deepEqual(CONTRATO.limites, { areaMaior: AREA_MAIOR, ladoMaior: LADO_MAIOR, bytesDaImagem: MAX_DA_IMAGEM, vidaDaImagemHoras: VIDA_DA_IMAGEM_H });
    assert.ok(SABE_RECORTE in SABERES.saberes);
  });

  it('acha pelo nome do caixa, com ou sem acento, maiúscula e traço', () => {
    assert.equal(nomeParaComparar('  CAIXA-1 '), 'caixa 1');
    const r = areaDoCaixa([area({ zonaNome: 'caixa 2', zonaId: 'z2' }), area({ zonaNome: 'Caixa-1' })], 'CAIXA 1');
    assert.equal(r.ok && r.area.zonaId, 'z1');
  });

  it('sem a área, diz quais estão marcadas, e a imagem completa nunca serve', () => {
    const r = areaDoCaixa([area({ zonaNome: 'Caixa 2' }), area({ zonaNome: 'Caixa 1', principal: true }), area({ zonaNome: 'Caixa 1', papel: 'livre' })], 'Caixa 1');
    assert.deepEqual(r, { ok: false, motivo: 'falta_a_area', areasMarcadas: ['Caixa 2'] });
    assert.equal(!areaDoCaixa([], 'Caixa 1').ok && (areaDoCaixa([], 'Caixa 1') as { motivo: string }).motivo, 'sem_camera');
  });

  it('a área que pega quase a imagem toda é recusada, e entre duas câmeras vale a mais fechada', () => {
    const larga = area({ poligono: quadro(0, 0, 0.9, 0.9) });
    const r = areaDoCaixa([larga], 'Caixa 1');
    assert.equal(!r.ok && r.motivo, 'area_larga');
    const duas = areaDoCaixa([larga, area({ zonaId: 'z8', poligono: quadro(0.1, 0.1, 0.6, 0.6) }), area({ zonaId: 'z9', poligono: quadro(0.2, 0.2, 0.4, 0.4) })], 'Caixa 1');
    assert.equal(duas.ok && duas.area.zonaId, 'z9');
    assert.equal(parteDaImagem('torto'), 1, 'desenho torto não vira recorte');
    assert.equal(parteDaImagem([[0, 0], [1, null], [1, 1]]), 1);
  });

  it('câmera de banheiro, vestiário, provador ou dormitório não entra, nem com a área marcada', () => {
    for (const nome of ['Banheiro', 'Vestiário feminino', 'PROVADOR 2', 'Dormitório', 'W.C. lavabo']) assert.equal(lugarProibido(nome), true, nome);
    for (const nome of ['Balcão', 'Caixa', 'Corredor do fundo']) assert.equal(lugarProibido(nome), false, nome);
    const r = areaDoCaixa([area({ pontoNome: 'Vestiário' })], 'Caixa 1');
    assert.equal(!r.ok && r.motivo, 'sem_camera');
  });
});

describe('a câmera sem imagem, sem banco', () => {
  const agora = new Date('2026-12-27T12:30:00.000Z');
  const h = (horasAtras: number, capturas: number, semImagem: number) => ({ hora: new Date(Date.UTC(2026, 11, 27, 12 - horasAtras)), capturas, semImagem });

  it('sem olhada não é "com imagem": é não sei', () => {
    assert.deepEqual(imagemDaCamera([], agora), { imagem: 'nao_sei', vistaEm: null, semImagemDesde: null, quedas: [] });
    assert.equal(imagemDaCamera([h(0, 3, 3)], agora).imagem, 'nao_sei', 'poucas olhadas não decidem');
    assert.equal(imagemDaCamera([h(30, 20, 0)], agora).imagem, 'nao_sei', 'a última olhada tem mais de um dia');
  });

  it('a queda vai até a imagem voltar, e a madrugada sem olhada não parte uma queda em duas', () => {
    const r = imagemDaCamera([h(40, 20, 20), h(39, 20, 0), h(20, 20, 20), h(3, 20, 19), h(1, 20, 20)], agora);
    assert.equal(r.imagem, 'sem');
    assert.equal(r.semImagemDesde, h(20, 0, 0).hora.toISOString());
    assert.deepEqual(r.quedas, [h(20, 0, 0).hora.toISOString(), h(40, 0, 0).hora.toISOString()]);
    assert.equal(r.vistaEm, h(1, 0, 0).hora.toISOString());
  });

  it('a câmera que voltou está com imagem, e a queda fica contada', () => {
    const r = imagemDaCamera([h(5, 20, 20), h(1, 20, 2)], agora);
    assert.deepEqual([r.imagem, r.semImagemDesde, r.quedas.length], ['com', null, 1]);
  });
});

const URL_DO_BANCO = process.env.DATABASE_URL;
const marca = `teste-recorte-${randomUUID().slice(0, 8)}`;
const JPEG = Buffer.from(CONTRATO.resultadoPronto.imagemBase64, 'base64');

describe('a porta do recorte (Postgres real)', { skip: !URL_DO_BANCO && 'sem DATABASE_URL' }, () => {
  let pool: pg.Pool;
  let app: FastifyInstance;
  const regemLoja = randomUUID();
  const outraRegemLoja = randomUUID();
  const token = `fart_${randomUUID().replace(/-/g, '')}${randomUUID().replace(/-/g, '')}`;
  const tokenDeAlerta = `fart_${randomUUID().replace(/-/g, '')}${randomUUID().replace(/-/g, '')}`;
  const tokenDoAgente = `tok-${randomUUID()}`;
  const tokenDoOutro = `tok-${randomUUID()}`;
  const ids = { tenant: '', outroTenant: '', loja: '', outraLoja: '', agente: '', balcao: '', cozinha: '', vestiario: '', zona: '' };
  const hora = new Date(Date.now() - 3 * 3_600_000);
  hora.setUTCMilliseconds(0);

  const um = async (sql: string, v: unknown[]) => (await pool.query(sql, v)).rows[0].id as string;
  const pedir = (payload: object, chave = randomUUID(), t = token) =>
    app.inject({ method: 'POST', url: '/v1/integracao/recortes', headers: { authorization: `Bearer ${t}`, 'idempotency-key': chave }, payload });
  const corpo = (extra: object = {}) => ({ loja_regem_id: regemLoja, caixa: 'Caixa 1', hora: hora.toISOString(), ...extra });
  const buscar = (id: string, loja = regemLoja, metodo: 'GET' | 'DELETE' = 'GET') =>
    app.inject({ method: metodo, url: `/v1/integracao/recortes/${id}?loja_regem_id=${loja}`, headers: { authorization: `Bearer ${token}` } });
  const bater = async () =>
    (await app.inject({ method: 'POST', url: '/v1/agentes/heartbeat', headers: { authorization: `Bearer ${tokenDoAgente}` }, payload: { versao: 't' } })).json()
      .comandos as { id: string; tipo: string; pontoId: string; parametros: Record<string, unknown> }[];
  const entregar = (comando: string, payload: object, t = tokenDoAgente) =>
    app.inject({ method: 'POST', url: `/v1/agentes/comandos/${comando}/resultado`, headers: { authorization: `Bearer ${t}` }, payload });

  before(async () => {
    pool = new pg.Pool({ connectionString: URL_DO_BANCO });
    app = criarApp(pool, { logger: false });
    await app.ready();
    ids.tenant = await um('insert into tenant (nome) values ($1) returning id', [marca]);
    ids.outroTenant = await um('insert into tenant (nome) values ($1) returning id', [`${marca}-outro`]);
    ids.loja = await um('insert into loja (tenant_id, nome) values ($1, $2) returning id', [ids.tenant, 'Loja de teste']);
    ids.outraLoja = await um('insert into loja (tenant_id, nome) values ($1, $2) returning id', [ids.outroTenant, 'Outra loja de teste']);
    for (const [tenant, loja, regem] of [[ids.tenant, ids.loja, regemLoja], [ids.outroTenant, ids.outraLoja, outraRegemLoja]]) {
      await pool.query(
        `insert into regem_loja (tenant_id, loja_id, regem_loja_id, regem_loja_nome, regem_empresa_nome, acesso_cifrado, ligado_em)
         values ($1, $2, $3, 'Loja de teste', 'Empresa de teste', 'x', now())`,
        [tenant, loja, regem],
      );
    }
    const setor = await um('insert into setor (loja_id, nome) values ($1, $2) returning id', [ids.loja, 'Atendimento']);
    ids.balcao = await um(`insert into ponto (setor_id, nome, canal) values ($1, 'Balcão', 2) returning id`, [setor]);
    ids.cozinha = await um(`insert into ponto (setor_id, nome, canal) values ($1, 'Cozinha', 5) returning id`, [setor]);
    ids.vestiario = await um(`insert into ponto (setor_id, nome, canal) values ($1, 'Vestiário', 6) returning id`, [setor]);
    await pool.query(`insert into zona (ponto_id, nome, poligono, principal) values ($1, 'Quadro inteiro', $2, true)`, [ids.balcao, JSON.stringify(quadro(0, 0, 1, 1))]);
    ids.zona = await um(`insert into zona (ponto_id, nome, poligono, papel) values ($1, 'Caixa 1', $2, 'caixa') returning id`, [ids.balcao, JSON.stringify(quadro(0.1, 0.2, 0.5, 0.7))]);
    ids.agente = await um(
      `insert into agente (loja_id, nome, fingerprint, estado, token_hash, ultimo_heartbeat, sabe)
       values ($1, 'pc', $2, 'ativo', $3, now(), array['estados']) returning id`,
      [ids.loja, `${marca}-pc`, hashDoToken(tokenDoAgente)],
    );
    await pool.query(
      `insert into agente (loja_id, nome, fingerprint, estado, token_hash, ultimo_heartbeat) values ($1, 'pc', $2, 'ativo', $3, now())`,
      [ids.outraLoja, `${marca}-outro-pc`, hashDoToken(tokenDoOutro)],
    );
    await pool.query(
      `insert into transporte (nome, tipos, token_hash) values ($1, array['recorte'], $2), ($3, array['kds'], $4)`,
      [`${marca}-recorte`, hashDoToken(token), `${marca}-alerta`, hashDoToken(tokenDeAlerta)],
    );
  });

  after(async () => {
    await app?.close();
    await pool?.query('delete from tenant where id = any($1::uuid[])', [[ids.tenant, ids.outroTenant].filter(Boolean)]);
    await pool?.query('delete from transporte where nome like $1', [`${marca}%`]);
    await pool?.end();
  });

  const chaves = (v: object) => Object.keys(v).sort();

  it('só o token com o tipo "recorte" entra: o que entrega alertas leva 403, e o do agente, 401', async () => {
    for (const [t, status, erro] of [[tokenDeAlerta, 403, 'credencial_sem_recorte'], [tokenDoAgente, 401, 'credencial_invalida'], [`${token}x`, 401, 'credencial_invalida']] as const) {
      const r = await pedir(corpo(), randomUUID(), t);
      assert.equal(r.statusCode, status);
      assert.equal(r.json().erro, erro);
      assert.match(String(r.headers['content-type']), /application\/problem\+json/);
      assert.ok(CONTRATO.porta.recusas.some((x: { status: number; erro: string }) => x.status === status && x.erro === erro), erro);
    }
    assert.equal((await pool.query('select 1 from recorte_do_caixa where loja_id = $1', [ids.loja])).rowCount, 0);
  });

  it('o pedido torto é recusado antes de gravar, com o motivo', async () => {
    const casos: [object, string, RegExp][] = [
      [corpo({ caixa: '' }), 'x', /caixa/],
      [corpo({ hora: '2026-12-26T21:14:20' }), 'x', /fuso/],
      [corpo({ hora: new Date(Date.now() + 3_600_000).toISOString() }), 'x', /ainda não chegou/],
      [corpo({ camera: 2 }), 'x', /campo desconhecido: camera/],
    ];
    for (const [c, chave, frase] of casos) {
      const r = await pedir(c, chave);
      assert.equal(r.statusCode, 400, r.body);
      assert.match(r.json().detail, frase);
    }
    const semChave = await app.inject({ method: 'POST', url: '/v1/integracao/recortes', headers: { authorization: `Bearer ${token}` }, payload: corpo() });
    assert.equal(semChave.statusCode, 400);
    const r = await pedir(corpo({ loja_regem_id: randomUUID() }));
    assert.deepEqual([r.statusCode, r.json().erro], [404, 'loja_nao_ligada']);
  });

  it('o programa antigo, o desligado e a falta da área são resposta, não erro — e nada é gravado', async () => {
    const antigo = (await pedir(corpo())).json().recorte;
    assert.deepEqual([antigo.situacao, antigo.motivo, antigo.camera], ['sem_recorte', 'programa_antigo', 'Balcão']);
    await pool.query(`update agente set sabe = array['estados', 'recorte'] where id = $1`, [ids.agente]);

    const semArea = await pedir(corpo({ caixa: 'Caixa 7' }));
    assert.equal(semArea.statusCode, 200);
    const { recorte } = semArea.json();
    assert.deepEqual(chaves(recorte), chaves(CONTRATO.porta.respostas.sem_recorte.recorte));
    assert.deepEqual([recorte.motivo, recorte.frase, recorte.areas_marcadas], ['falta_a_area', CONTRATO.motivos.falta_a_area, ['Caixa 1']]);

    await pool.query(`update agente set ultimo_heartbeat = now() - interval '20 minutes' where id = $1`, [ids.agente]);
    assert.equal((await pedir(corpo())).json().recorte.motivo, 'programa_desligado');
    await pool.query('update agente set ultimo_heartbeat = now() where id = $1', [ids.agente]);
    assert.equal((await pool.query('select 1 from recorte_do_caixa where loja_id = $1', [ids.loja])).rowCount, 0);
  });

  it('o caminho inteiro: pede, a batida leva, a loja manda, o Regem busca e apaga', async () => {
    const chave = randomUUID();
    // Dois toques no mesmo instante: um recorte só, e um comando só.
    const [a, b] = await Promise.all([pedir(corpo(), chave), pedir(corpo(), chave)]);
    assert.deepEqual([a.statusCode, b.statusCode].sort(), [200, 202], a.body + b.body);
    const id = a.json().recorte.id as string;
    assert.equal(b.json().recorte.id, id);
    assert.deepEqual(chaves(a.json().recorte), chaves(CONTRATO.porta.respostas.pedido.recorte));

    const outro = await pedir(corpo({ caixa: 'caixa 1 ' }), chave);
    assert.deepEqual([outro.statusCode, outro.json().erro], [422, 'chave_reutilizada']);

    const comandos = (await bater()).filter((c) => c.tipo === 'recortar_caixa');
    assert.equal(comandos.length, 1);
    const [c] = comandos;
    assert.deepEqual(chaves(c!.parametros), chaves(CONTRATO.comando.parametros));
    assert.deepEqual([c!.pontoId, c!.parametros.zonaId, c!.parametros.hora], [ids.balcao, ids.zona, hora.toISOString()]);

    const pronto = { ...CONTRATO.resultadoPronto, instante: hora.toISOString() };
    assert.equal((await entregar(c!.id, pronto, tokenDoOutro)).statusCode, 404, 'o computador de outra loja não entrega neste pedido');
    const r = await entregar(c!.id, pronto);
    assert.deepEqual([r.statusCode, r.json()], [200, { ok: true, bytes: JPEG.length }]);
    assert.deepEqual((await entregar(c!.id, pronto)).json(), { ok: true, jaConcluido: true }, 'a repetição da loja não é erro');

    const buscado = (await buscar(id)).json().recorte;
    assert.deepEqual(chaves(buscado), chaves(CONTRATO.porta.respostas.pronto.recorte));
    assert.deepEqual(chaves(buscado.imagem), chaves(CONTRATO.porta.respostas.pronto.recorte.imagem));
    assert.equal(buscado.imagem.base64, CONTRATO.resultadoPronto.imagemBase64);
    assert.equal(buscado.imagem.marca, createHash('sha256').update(JPEG).digest('hex'));
    assert.equal(buscado.imagem.marca, CONTRATO.porta.respostas.pronto.recorte.imagem.marca);
    assert.equal(buscado.relogio.adiantado_s, 420);

    // A imagem não fica no comando nem na câmera: só no recorte.
    const sobra = await pool.query(`select c.resultado, p.preview from comando_agente c join ponto p on p.id = c.ponto_id where c.id = $1`, [c!.id]);
    assert.deepEqual(sobra.rows[0], { resultado: null, preview: null });

    assert.equal((await buscar(id, outraRegemLoja)).statusCode, 404, 'outra loja não vê');
    assert.equal((await buscar(id, outraRegemLoja, 'DELETE')).statusCode, 404, 'nem apaga');
    const apagado = (await buscar(id, regemLoja, 'DELETE')).json().recorte;
    assert.deepEqual(chaves(apagado), chaves(CONTRATO.porta.respostas.apagado.recorte));
    assert.deepEqual((await buscar(id, regemLoja, 'DELETE')).json().recorte, apagado, 'apagar de novo responde igual');
    assert.equal((await buscar(id)).json().recorte.situacao, 'apagado');
    const linha = await pool.query('select imagem from recorte_do_caixa where id = $1', [id]);
    assert.equal(linha.rows[0].imagem, null);
  });

  it('a loja que diz por que não deu, e a imagem que a API recusa', async () => {
    const umPedido = async () => {
      const id = (await pedir(corpo())).json().recorte.id as string;
      const [c] = (await bater()).filter((x) => x.tipo === 'recortar_caixa');
      return { id, comando: c!.id };
    };
    const sem = await umPedido();
    assert.equal((await entregar(sem.comando, CONTRATO.resultadoSemRecorte)).statusCode, 200);
    const lido = (await buscar(sem.id)).json().recorte;
    assert.deepEqual([lido.situacao, lido.motivo, lido.frase, lido.relogio.adiantado_s], ['sem_recorte', 'hora_apagada', CONTRATO.motivos.hora_apagada, 420]);

    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]).toString('base64');
    const tortas: object[] = [
      { ...CONTRATO.resultadoPronto, rostoApagado: false },
      { ...CONTRATO.resultadoPronto, rostoApagado: undefined },
      { ...CONTRATO.resultadoPronto, imagemBase64: png },
      { ...CONTRATO.resultadoPronto, largura: 1920 },
      { ...CONTRATO.resultadoPronto, imagemBase64: Buffer.concat([JPEG, Buffer.alloc(MAX_DA_IMAGEM)]).toString('base64') },
    ];
    for (const t of tortas) {
      const p = await umPedido();
      const r = await entregar(p.comando, t);
      assert.deepEqual([r.statusCode, r.json().erro], [422, 'recorte_recusado']);
      const depois = (await buscar(p.id)).json().recorte;
      assert.deepEqual([depois.situacao, depois.motivo, depois.imagem], ['sem_recorte', 'falhou', null]);
    }
  });

  it('o pedido que a loja não pegou termina sozinho, e a resposta atrasada não ressuscita a imagem', async () => {
    const id = (await pedir(corpo())).json().recorte.id as string;
    await pool.query(
      `update comando_agente set expira_em = now() - interval '1 second' where id = (select comando_id from recorte_do_caixa where id = $1)`, [id]);
    assert.equal((await buscar(id)).json().recorte.motivo, 'programa_desligado');

    const outro = (await pedir(corpo())).json().recorte.id as string;
    const [c] = (await bater()).filter((x) => x.tipo === 'recortar_caixa');
    await pool.query(`update comando_agente set entregue_em = now() - interval '10 minutes' where id = $1`, [c!.id]);
    assert.equal((await buscar(outro)).json().recorte.motivo, 'falhou');
    assert.equal((await entregar(c!.id, CONTRATO.resultadoPronto)).statusCode, 200);
    const depois = await pool.query('select situacao, imagem from recorte_do_caixa where id = $1', [outro]);
    assert.deepEqual(depois.rows[0], { situacao: 'sem_recorte', imagem: null });
  });

  it('a imagem que ninguém mandou apagar sai em 24 horas, e antes da limpeza já não é entregue', async () => {
    const id = (await pedir(corpo())).json().recorte.id as string;
    const [c] = (await bater()).filter((x) => x.tipo === 'recortar_caixa');
    await entregar(c!.id, CONTRATO.resultadoPronto);
    await pool.query(`update recorte_do_caixa set vence_em = now() - interval '1 minute' where id = $1`, [id]);
    assert.equal((await buscar(id)).json().recorte.situacao, 'apagado');
    assert.ok((await apagarRecortesDoCaixaVencidos(pool)).imagens >= 1);
    assert.equal((await pool.query('select imagem from recorte_do_caixa where id = $1', [id])).rows[0].imagem, null);
    await pool.query(`update recorte_do_caixa set pedido_em = now() - interval '8 days' where id = $1`, [id]);
    await apagarRecortesDoCaixaVencidos(pool);
    assert.equal((await pool.query('select 1 from recorte_do_caixa where id = $1', [id])).rowCount, 0);
  });

  it('as câmeras: o relógio só depois de medido, a sem imagem desde quando, e o vestiário nunca', async () => {
    const regra = await um(
      `with nova as (
         insert into regra (loja_id, nome, tipo, criterio, ativa) values ($1, 'Fila no balcão', 'estado', 'há fila', true) returning id
       ), alvo as (
         insert into regra_alvo (regra_id, zona_id) select id, $2 from nova
       )
       select id from nova`, [ids.loja, ids.zona]);
    const cameras = async () =>
      (await app.inject({ method: 'GET', url: `/v1/integracao/cameras?loja_regem_id=${regemLoja}`, headers: { authorization: `Bearer ${token}` } })).json();
    await pool.query('delete from relogio_do_gravador where loja_id = $1', [ids.loja]);
    const antes = await cameras();
    assert.deepEqual(chaves(antes), chaves(CONTRATO.porta.respostas.cameras));
    assert.deepEqual(chaves(antes.cameras[0]), chaves(CONTRATO.porta.respostas.cameras.cameras[0]));
    assert.deepEqual(antes.cameras.map((c: { nome: string }) => c.nome), ['Balcão', 'Cozinha'], 'o vestiário não aparece');
    assert.deepEqual([antes.cameras[0].relogio, antes.cameras[0].imagem, antes.cameras[0].caixas], [null, 'nao_sei', ['Caixa 1']]);
    assert.deepEqual(antes.cameras.map((c: { confere: string[] }) => c.confere), [['Fila no balcão'], []]);
    assert.equal(antes.programa.manda_recorte, true);
    assert.equal(JSON.stringify(antes).includes('base64'), false);

    const relogios = (payload: object, t = tokenDoAgente) =>
      app.inject({ method: 'POST', url: CONTRATO.relogios.caminho, headers: { authorization: `Bearer ${t}` }, payload });
    const medida = { relogios: [{ pontoId: ids.balcao, adiantadoS: -65 }, { pontoId: ids.cozinha, adiantadoS: 0 }] };
    assert.deepEqual(chaves(medida.relogios[0]!), chaves(CONTRATO.relogios.corpo.relogios[0]));
    assert.deepEqual((await relogios(medida, tokenDoOutro)).json(), { ok: true, guardados: 0 }, 'a câmera de outra loja não muda');
    assert.deepEqual((await relogios(medida)).json(), { ok: true, guardados: 2 });
    assert.equal((await relogios({ relogios: [{ pontoId: ids.balcao, adiantadoS: 1.5 }] })).statusCode, 422);

    // Até onde vai a gravação: nunca medida é nula; medida sem nenhuma diz que não há; e quem só conta o relógio não apaga.
    assert.deepEqual((await cameras()).cameras.map((c: { gravacao: unknown }) => c.gravacao), [null, null]);
    const antiga = new Date(Math.floor((Date.now() - 15 * 3_600_000) / 1000) * 1000);
    const comGravacao = { relogios: [
      { pontoId: ids.balcao, adiantadoS: -65, gravacaoMaisAntiga: antiga.toISOString() },
      { pontoId: ids.cozinha, adiantadoS: 0, gravacaoMaisAntiga: null },
    ] };
    assert.deepEqual(chaves(comGravacao.relogios[0]!), chaves(CONTRATO.relogios.corpoComAGravacao.relogios[0]));
    assert.deepEqual((await relogios(comGravacao, tokenDoOutro)).json(), { ok: true, guardados: 0 });
    assert.deepEqual((await relogios(comGravacao)).json(), { ok: true, guardados: 2 });
    for (const volta of ['medida', 'só o relógio, depois']) {
      const lidas = (await cameras()).cameras as { gravacao: { mais_antiga: string | null; medida_em: string } }[];
      assert.deepEqual(lidas.map((c) => c.gravacao.mais_antiga), [antiga.toISOString(), null], volta);
      assert.ok(lidas.every((c) => Math.abs(Date.now() - Date.parse(c.gravacao.medida_em)) < 60_000), volta);
      assert.deepEqual(chaves(lidas[0]!.gravacao), chaves(CONTRATO.porta.respostas.cameras.cameras[0].gravacao));
      assert.deepEqual((await relogios(medida)).json(), { ok: true, guardados: 2 });
    }
    for (const torta of ['ontem', '2026-12-26T18:10:00', 7, new Date(Date.now() + 3_600_000).toISOString()]) {
      const r = await relogios({ relogios: [{ pontoId: ids.balcao, adiantadoS: -65, gravacaoMaisAntiga: torta }] });
      assert.equal(r.statusCode, 422, String(torta));
    }

    await pool.query(
      `insert into resumo_hora (tenant_id, loja_id, agente_id, regra_id, zona_id, hora, capturas, sem_quadro)
       select $1, $2, $3, $4, $5, date_trunc('hour', now()) - make_interval(hours => x), 20, case when x < 3 then 20 else 0 end from generate_series(1, 5) x`,
      [ids.tenant, ids.loja, ids.agente, regra, ids.zona],
    );
    const depois = await cameras();
    assert.deepEqual([depois.cameras[0].relogio.adiantado_s, depois.cameras[1].relogio.adiantado_s], [-65, 0]);
    assert.equal(depois.cameras[0].imagem, 'sem');
    assert.equal(depois.cameras[0].quedas.length, 1);
    assert.equal(depois.cameras[0].sem_imagem_desde, depois.cameras[0].quedas[0]);
  });
});
