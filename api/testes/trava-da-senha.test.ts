// A trava por conta das senhas (AG0, A21), contra Postgres real.
//
// O que tem de ficar provado:
//
//   - a migration 064: a tabela e as regras no banco, a conta apagada leva
//     as linhas junto, e a segunda vez não muda nada (num esquema à parte);
//   - a régua de cada porta: na entrada, 10 erradas seguidas travam 15
//     minutos e, passado o prazo sem acerto, cada errada trava de novo; na
//     confirmação, 5 erradas em 15 minutos travam 15 minutos, e a conta
//     recomeça quando a última errada passou da janela;
//   - a corrida: vinte tentativas ao mesmo tempo numa conta a uma errada do
//     teto — UMA é conferida, e a conta trava (outra conexão segura a linha,
//     as vinte param na trava, solta-se);
//   - a entrada pelo caminho HTTP inteiro: travada, a senha CERTA recebe a
//     mesma resposta da errada e não abre sessão; o acerto zera; o e-mail
//     que não existe não cria nada; a conta desativada com a senha certa
//     devolve a vez; o mesmo e-mail em duas empresas conta numa conta só.
//
// A confirmação dentro da sessão (criar e renovar o acesso de outro sistema)
// é provada pelas rotas em `rota-acessos.test.ts`.

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';

import type { FastifyInstance } from 'fastify';
import pg from 'pg';

import { criarApp } from '../src/app.js';
import {
  REGUA_DA_CONFIRMACAO,
  REGUA_DA_ENTRADA,
  devolverTentativa,
  minutosQueFaltam,
  recusaDaConfirmacaoTravada,
  reservarTentativa,
  zerarTentativas,
} from '../src/trava-da-senha.js';

const URL_DO_BANCO = process.env.DATABASE_URL;
const marca = `teste-trava-${randomUUID().slice(0, 8)}`;
const ADMIN = 'admin-de-teste-trava';
const SENHA = 'uma senha longa o bastante';
const ERRADA = 'outra senha qualquer';
const MIGRATION = readFileSync(new URL('../../database/migrations/064_trava_da_senha.sql', import.meta.url), 'utf8');
const MIN = 60_000;

describe('a trava por conta das senhas (Postgres real)', { skip: !URL_DO_BANCO && 'sem DATABASE_URL' }, () => {
  let pool: pg.Pool;
  let app: FastifyInstance;
  let tenantId: string;
  let outraEmpresa: string;
  let adminAntes: string | undefined;

  before(async () => {
    adminAntes = process.env.FAROL_ADMIN_TOKEN;
    process.env.FAROL_ADMIN_TOKEN = ADMIN;
    // O nome das conexões é a marca deste arquivo: é por ele que `naTrava` acha as chamadas paradas na trava.
    pool = new pg.Pool({ connectionString: URL_DO_BANCO, application_name: marca, max: 30 });
    app = criarApp(pool, { logger: false });
    await app.ready();
    tenantId = (await pool.query<{ id: string }>('insert into tenant (nome) values ($1) returning id', [marca])).rows[0]!.id;
    outraEmpresa = (await pool.query<{ id: string }>('insert into tenant (nome) values ($1) returning id', [`${marca}-outra`])).rows[0]!.id;
  });

  after(async () => {
    if (adminAntes === undefined) delete process.env.FAROL_ADMIN_TOKEN;
    else process.env.FAROL_ADMIN_TOKEN = adminAntes;
    await app?.close();
    await pool?.query('delete from tenant where nome like $1', [`${marca}%`]);
    await pool?.end();
  });

  /** Uma conta nova: as contas não se misturam entre os testes. */
  async function conta(apelido: string, empresa = tenantId): Promise<{ id: string; email: string }> {
    const email = `${apelido}-${marca}@exemplo.com`;
    const r = await app.inject({
      method: 'POST',
      url: '/v1/distribuicao/usuarios',
      headers: { 'x-farol-admin': ADMIN },
      payload: { tenantId: empresa, nome: apelido, email, senha: SENHA, nivel: 'presidente' },
    });
    assert.equal(r.statusCode, 201, r.body);
    return { id: r.json().id, email };
  }

  const entrar = (email: string, senha: string) => app.inject({ method: 'POST', url: '/v1/sessao', payload: { email, senha } });

  type Linha = { erros: number; travada_ate: Date | null; ultimo_erro_em: Date | null };
  const linha = async (porta: string, usuarioId: string): Promise<Linha | null> =>
    (await pool.query<Linha>('select erros, travada_ate, ultimo_erro_em from senha_tentativa where porta = $1 and usuario_id = $2', [porta, usuarioId]))
      .rows[0] ?? null;

  /** Põe a conta no ponto que o teste quer, sem passar pela rota (os instantes em minutos a partir de agora). */
  async function semear(porta: string, usuarioId: string, erros: number, o: { travadaEmMin?: number; ultimoErroHaMin?: number } = {}) {
    await pool.query(
      `insert into senha_tentativa (porta, usuario_id, erros, ultimo_erro_em, travada_ate)
       values ($1, $2, $3, now() - make_interval(mins => $4::int), case when $5::int is null then null else now() + make_interval(mins => $5::int) end)
       on conflict (porta, usuario_id) do update
          set erros = excluded.erros, ultimo_erro_em = excluded.ultimo_erro_em, travada_ate = excluded.travada_ate`,
      [porta, usuarioId, erros, o.ultimoErroHaMin ?? 0, o.travadaEmMin ?? null],
    );
  }

  /** A trava acaba de ser armada agora: entre 14 e 15 minutos à frente (a folga é o tempo do teste). */
  function travadaPor15(l: Linha | null) {
    assert.ok(l?.travada_ate, 'a conta travou');
    const falta = l.travada_ate.getTime() - Date.now();
    assert.ok(falta > 14 * MIN && falta <= 15 * MIN + 5_000, `faltam ${falta} ms`);
  }

  /**
   * Quantas conexões com este nome estão paradas numa trava do banco. A conta é pelo nome da conexão: os outros
   * arquivos da suíte rodam ao mesmo tempo no mesmo banco.
   */
  async function naTrava(nome: string, quantas: number) {
    let n = 0;
    for (let i = 0; i < 1000 && n < quantas; i += 1) {
      n = (
        await pool.query<{ n: number }>(
          `select count(*)::int as n from pg_stat_activity where application_name = $1 and wait_event_type = 'Lock'`,
          [nome],
        )
      ).rows[0]!.n;
      if (n < quantas) await new Promise((ok) => setTimeout(ok, 10));
    }
    assert.equal(n, quantas, 'as tentativas pararam na trava');
  }

  // ───────────────────────── a migration ─────────────────────────

  it('a migration 064: a tabela e as regras no banco, a conta apagada leva as linhas junto — e a segunda vez não muda nada', async () => {
    const esquema = `trava_${randomUUID().slice(0, 8)}`;
    await pool.query(`create schema ${esquema}`);
    const c = new pg.Client({ connectionString: URL_DO_BANCO, options: `-c search_path=${esquema}` });
    await c.connect();
    try {
      // A tabela de contas do esquema à parte (com a chave primária, que `including indexes` traz): a migration aponta
      // para ela pelo nome, como aponta para a de verdade.
      await c.query(`create table usuario (like public.usuario including defaults including indexes)`);
      await c.query(MIGRATION);
      await c.query(MIGRATION);

      const pessoa = (
        await c.query<{ id: string }>(
          `insert into usuario (tenant_id, nome, email, senha_hash) values ($1, 'Pessoa', 'pessoa@exemplo.com', 'x') returning id`,
          [tenantId],
        )
      ).rows[0]!.id;
      const recusa = async (sql: string, params: unknown[]) => {
        await assert.rejects(c.query(sql, params), (e: { code?: string }) => e.code === '23514', sql);
      };
      await recusa(`insert into senha_tentativa (porta, usuario_id, erros) values ('outra', $1, 1)`, [pessoa]);
      await recusa(`insert into senha_tentativa (porta, usuario_id, erros) values ('entrada', $1, -1)`, [pessoa]);
      await c.query(`insert into senha_tentativa (porta, usuario_id, erros) values ('entrada', $1, 3), ('confirmacao', $1, 1)`, [pessoa]);
      // A chave é a porta e a conta: a mesma de novo é recusada.
      await assert.rejects(
        c.query(`insert into senha_tentativa (porta, usuario_id, erros) values ('entrada', $1, 1)`, [pessoa]),
        (e: { code?: string }) => e.code === '23505',
      );
      await c.query('delete from usuario where id = $1', [pessoa]);
      assert.equal((await c.query('select count(*)::int as n from senha_tentativa')).rows[0].n, 0, 'a conta apagada leva as linhas junto');
    } finally {
      await c.end().catch(() => {});
      await pool.query(`drop schema if exists ${esquema} cascade`);
    }
  });

  // ───────────────────────── a régua ─────────────────────────

  it('a régua: entrada 10 erradas e 15 minutos (sem janela); confirmação 5 erradas em 15 minutos e 15 minutos', () => {
    assert.deepEqual({ ...REGUA_DA_ENTRADA }, { erros: 10, minutos: 15, janelaMin: null });
    assert.deepEqual({ ...REGUA_DA_CONFIRMACAO }, { erros: 5, minutos: 15, janelaMin: 15 });
    assert.ok(Object.isFrozen(REGUA_DA_ENTRADA) && Object.isFrozen(REGUA_DA_CONFIRMACAO));
    const agora = Date.parse('2026-12-16T12:00:00Z');
    assert.equal(minutosQueFaltam(new Date(agora + 14 * MIN + 1), REGUA_DA_CONFIRMACAO, agora), 15);
    assert.equal(minutosQueFaltam(new Date(agora + 10_000), REGUA_DA_CONFIRMACAO, agora), 1, 'no mínimo 1');
    assert.equal(minutosQueFaltam(null, REGUA_DA_CONFIRMACAO, agora), 15);
    const r = recusaDaConfirmacaoTravada(new Date(agora + 7 * MIN));
    assert.equal(r.erro, 'senha_travada');
    assert.equal(r.ate, new Date(agora + 7 * MIN).toISOString());
    assert.match(r.mensagem, /travada por \d+ minutos?$/);
  });

  it('entrada: a 10ª errada trava 15 minutos; a 11ª não é reservada; passado o prazo, cada errada trava de novo', async () => {
    const c = await conta('regua-entrada');
    for (let n = 1; n <= 9; n += 1) {
      const v = await reservarTentativa(pool, 'entrada', c.id, REGUA_DA_ENTRADA);
      assert.deepEqual(v, { reservou: true, erros: n, travou: false }, `errada ${n}`);
    }
    assert.deepEqual(await reservarTentativa(pool, 'entrada', c.id, REGUA_DA_ENTRADA), { reservou: true, erros: 10, travou: true });
    travadaPor15(await linha('entrada', c.id));
    const travada = await reservarTentativa(pool, 'entrada', c.id, REGUA_DA_ENTRADA);
    assert.equal(travada.reservou, false);
    assert.equal((await linha('entrada', c.id))!.erros, 10, 'a recusa não soma');

    // Passado o prazo, sem acerto no meio: a próxima errada trava outros 15 minutos.
    await semear('entrada', c.id, 10, { travadaEmMin: -1, ultimoErroHaMin: 16 });
    assert.deepEqual(await reservarTentativa(pool, 'entrada', c.id, REGUA_DA_ENTRADA), { reservou: true, erros: 11, travou: true });
    travadaPor15(await linha('entrada', c.id));

    // O acerto zera.
    await zerarTentativas(pool, 'entrada', c.id);
    assert.equal(await linha('entrada', c.id), null);
  });

  it('confirmação: a 5ª errada em 15 minutos trava 15 minutos; a última errada passada da janela recomeça a conta', async () => {
    const c = await conta('regua-confirmacao');
    for (let n = 1; n <= 4; n += 1) {
      assert.deepEqual(await reservarTentativa(pool, 'confirmacao', c.id, REGUA_DA_CONFIRMACAO), { reservou: true, erros: n, travou: false });
    }
    // A janela: a última errada há 16 minutos — a conta recomeça.
    await semear('confirmacao', c.id, 4, { ultimoErroHaMin: 16 });
    assert.deepEqual(await reservarTentativa(pool, 'confirmacao', c.id, REGUA_DA_CONFIRMACAO), { reservou: true, erros: 1, travou: false });
    // Dentro da janela, conta até travar.
    for (let n = 2; n <= 4; n += 1) await reservarTentativa(pool, 'confirmacao', c.id, REGUA_DA_CONFIRMACAO);
    assert.deepEqual(await reservarTentativa(pool, 'confirmacao', c.id, REGUA_DA_CONFIRMACAO), { reservou: true, erros: 5, travou: true });
    travadaPor15(await linha('confirmacao', c.id));
    const travada = await reservarTentativa(pool, 'confirmacao', c.id, REGUA_DA_CONFIRMACAO);
    assert.equal(travada.reservou, false);
    assert.ok(!travada.reservou && travada.travadaAte instanceof Date, 'diz até quando');

    // Passada a trava, a conta recomeça (a errada que travou já passou da janela).
    await semear('confirmacao', c.id, 5, { travadaEmMin: -1, ultimoErroHaMin: 16 });
    assert.deepEqual(await reservarTentativa(pool, 'confirmacao', c.id, REGUA_DA_CONFIRMACAO), { reservou: true, erros: 1, travou: false });

    // As portas não se misturam: a entrada da mesma conta segue sem linha.
    assert.equal(await linha('entrada', c.id), null);
  });

  it('devolver a vez: só se ninguém reservou depois, e a trava que ela armou sai junto', async () => {
    const c = await conta('devolver');
    await semear('entrada', c.id, 9);
    const vez = await reservarTentativa(pool, 'entrada', c.id, REGUA_DA_ENTRADA);
    assert.deepEqual(vez, { reservou: true, erros: 10, travou: true });
    await devolverTentativa(pool, 'entrada', c.id, vez);
    const l = await linha('entrada', c.id);
    assert.deepEqual([l!.erros, l!.travada_ate], [9, null]);

    // Alguém reservou depois: a vez de antes não volta (a conta não perde a errada de outro).
    const antiga = await reservarTentativa(pool, 'entrada', c.id, REGUA_DA_ENTRADA);
    await semear('entrada', c.id, 4);
    await devolverTentativa(pool, 'entrada', c.id, antiga);
    assert.equal((await linha('entrada', c.id))!.erros, 4);
  });

  // ───────────────────────── a corrida ─────────────────────────

  it('vinte tentativas ao mesmo tempo numa conta a uma errada do teto: UMA é reservada, e a conta trava', async () => {
    const c = await conta('corrida');
    await semear('entrada', c.id, 9);
    const nome = `${marca}-corrida`;
    const corrida = new pg.Pool({ connectionString: URL_DO_BANCO, application_name: nome, max: 25 });
    const segura = new pg.Client({ connectionString: URL_DO_BANCO, application_name: `${marca}-segura` });
    await segura.connect();
    try {
      // Outra conexão segura a linha da conta; as vinte param na trava (vistas em `pg_stat_activity`); solta-se.
      await segura.query('begin');
      await segura.query('select 1 from senha_tentativa where porta = $1 and usuario_id = $2 for update', ['entrada', c.id]);
      const vezes = Array.from({ length: 20 }, () => reservarTentativa(corrida, 'entrada', c.id, REGUA_DA_ENTRADA));
      await naTrava(nome, 20);
      await segura.query('commit');
      const r = await Promise.all(vezes);
      assert.equal(r.filter((v) => v.reservou).length, 1, 'uma só é conferida');
      const l = await linha('entrada', c.id);
      assert.equal(l!.erros, 10, 'a conta para no teto');
      travadaPor15(l);
    } finally {
      await segura.query('rollback').catch(() => {});
      await segura.end().catch(() => {});
      await corrida.end();
    }
  });

  // ───────────────────────── a entrada, pelo caminho HTTP inteiro ─────────────────────────

  it('entrada: 10 erradas travam a conta; travada, a senha CERTA tem a mesma resposta da errada e não abre sessão', async () => {
    const c = await conta('entrada-trava');
    let errada: Awaited<ReturnType<typeof entrar>> | null = null;
    for (let n = 1; n <= 10; n += 1) {
      errada = await entrar(c.email, ERRADA);
      assert.equal(errada.statusCode, 401, `errada ${n}`);
    }
    travadaPor15(await linha('entrada', c.id));

    const certa = await entrar(c.email, SENHA);
    assert.equal(certa.statusCode, 401, 'travada, nem a certa entra');
    assert.deepEqual(certa.json(), errada!.json(), 'a mesma resposta da errada: não diz que travou');
    assert.equal(certa.headers['set-cookie'], undefined, 'nenhuma sessão');
    assert.equal(
      (await pool.query('select count(*)::int as n from sessao where usuario_id = $1', [c.id])).rows[0].n,
      0,
      'nenhuma sessão gravada',
    );
    assert.equal((await linha('entrada', c.id))!.erros, 10, 'a recusa da travada não soma');

    // Passado o prazo, a certa entra, e a conta zera.
    await semear('entrada', c.id, 10, { travadaEmMin: -1, ultimoErroHaMin: 16 });
    const depois = await entrar(c.email, SENHA);
    assert.equal(depois.statusCode, 200, depois.body);
    assert.equal(await linha('entrada', c.id), null, 'o acerto zera');
  });

  it('entrada: 9 erradas e a certa — entra, e a conta zera (a próxima errada é a 1ª)', async () => {
    const c = await conta('entrada-zera');
    for (let n = 1; n <= 9; n += 1) assert.equal((await entrar(c.email, ERRADA)).statusCode, 401);
    assert.equal((await linha('entrada', c.id))!.erros, 9);
    assert.equal((await entrar(c.email, SENHA)).statusCode, 200);
    assert.equal(await linha('entrada', c.id), null);
    assert.equal((await entrar(c.email, ERRADA)).statusCode, 401);
    assert.equal((await linha('entrada', c.id))!.erros, 1);
  });

  it('entrada: vinte logins errados ao mesmo tempo numa conta a uma errada do teto — todos recusados, a conta para em 10 e travada', async () => {
    const c = await conta('entrada-corrida');
    await semear('entrada', c.id, 9);
    const r = await Promise.all(Array.from({ length: 20 }, () => entrar(c.email, ERRADA)));
    assert.deepEqual([...new Set(r.map((x) => x.statusCode))], [401]);
    const l = await linha('entrada', c.id);
    assert.equal(l!.erros, 10);
    travadaPor15(l);
    assert.equal((await entrar(c.email, SENHA)).statusCode, 401, 'e a certa, depois, não entra');
  });

  it('entrada: o e-mail que não existe tem a mesma resposta e não cria linha', async () => {
    const c = await conta('entrada-existe');
    const inexistente = await entrar(`ninguem-${marca}@exemplo.com`, ERRADA);
    const errada = await entrar(c.email, ERRADA);
    assert.deepEqual([inexistente.statusCode, inexistente.json()], [errada.statusCode, errada.json()]);
    // A conta é pelo id de quem existe: o e-mail inventado não tem onde contar; só a errada da conta criou linha.
    assert.equal((await linha('entrada', c.id))!.erros, 1);
  });

  it('entrada: a conta desativada com a senha certa é 403, e a vez volta (não conta como errada nem zera)', async () => {
    const c = await conta('entrada-desativada');
    for (let n = 1; n <= 3; n += 1) await entrar(c.email, ERRADA);
    await pool.query('update usuario set ativo = false where id = $1', [c.id]);
    const r = await entrar(c.email, SENHA);
    assert.deepEqual([r.statusCode, r.json().erro], [403, 'usuario_inativo']);
    assert.equal((await linha('entrada', c.id))!.erros, 3);
  });

  it('entrada: o mesmo e-mail em duas empresas conta numa conta só — a mais antiga, a mesma de sempre', async () => {
    const antiga = await conta('dois-lugares');
    const email = antiga.email;
    const r = await app.inject({
      method: 'POST',
      url: '/v1/distribuicao/usuarios',
      headers: { 'x-farol-admin': ADMIN },
      payload: { tenantId: outraEmpresa, nome: 'Outra', email, senha: `${SENHA} da outra`, nivel: 'presidente' },
    });
    assert.equal(r.statusCode, 201, r.body);
    const nova = r.json().id as string;
    for (let n = 1; n <= 3; n += 1) assert.equal((await entrar(email, ERRADA)).statusCode, 401);
    assert.equal((await linha('entrada', antiga.id))!.erros, 3);
    assert.equal(await linha('entrada', nova), null);
    // E a conta que entra é a mesma que conta.
    const certa = await entrar(email, SENHA);
    assert.equal(certa.statusCode, 200, certa.body);
    assert.equal(await linha('entrada', antiga.id), null);
  });
});
