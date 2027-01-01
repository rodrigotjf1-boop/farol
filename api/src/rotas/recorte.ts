// =====================================================================
// O recorte do caixa — a porta do Regem e a parte do programa da loja
// =====================================================================
// O caminho (`docs/recorte-do-caixa.md`, `contratos/recorte-do-caixa.json`):
//
//   Regem   POST   /v1/integracao/recortes        pede a área do caixa, numa hora
//   loja    batida                                leva o pedido (`recortar_caixa`)
//   loja    POST   /v1/agentes/comandos/:id/resultado   manda o recorte, sem rosto (`preview.ts` repassa)
//   Regem   GET    /v1/integracao/recortes/{id}   busca
//   Regem   DELETE /v1/integracao/recortes/{id}   manda apagar; sozinho, sai em 24 horas
//   Regem   GET    /v1/integracao/cameras         como está cada câmera, sem imagem nenhuma
//   loja    POST   /v1/agentes/relogios           o relógio de cada gravador e até onde vai a gravação, medidos
//
// Quem pede usa o token do TRANSPORTE com o tipo `recorte` (o da
// distribuição, `fart_`), próprio para isto: o código de acesso que a
// diretoria cria para as fichas não abre câmeras, e o token que entrega
// alertas também não. A loja é a do Regem, pela ligação que a diretoria fez.
//
// "Não deu" não é erro: é um recorte com a situação `sem_recorte` e o
// motivo. Erro é credencial, loja e corpo.
// =====================================================================

import { createHash } from 'node:crypto';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';

import { autenticarAgente, autenticarTransporte, ErroDeAuth } from '../auth.js';
import { cabecalhoWwwAuthenticate, chaveIdempotenciaRestValida, JanelaFixa } from '../dms/integracao-dms.js';
import { responderNaPorta } from '../porta-problema.js';
import {
  areaDoCaixa,
  ehMotivo,
  ESPERA_DA_RESPOSTA_MIN,
  ESPERA_DO_PEDIDO_MIN,
  imagemDaCamera,
  LADO_MAIOR,
  lugarProibido,
  MAX_DA_IMAGEM,
  MOTIVOS,
  SABE_RECORTE,
  VIDA_DA_IMAGEM_H,
  VIDA_DA_LINHA_DIAS,
  type AreaDaLoja,
  type Motivo,
} from '../recorte-do-caixa.js';
import { LIMITE_DO_AGENTE_SEG } from '../resultados.js';

/** O tipo que o token do transporte precisa ter para pedir recorte. */
export const TIPO_RECORTE = 'recorte';

/** Recortes pedidos por hora, pela empresa: um caso do caixa tem uma ou duas horas, e a loja tem poucos casos por dia. */
export const LIMITE_DE_RECORTES_POR_HORA = 60;
/** Buscas, apagamentos e leituras das câmeras por minuto: por empresa, e pelo token inteiro. */
export const LIMITE_DE_LEITURAS_DA_EMPRESA_POR_MINUTO = 120;
export const LIMITE_DE_LEITURAS_POR_MINUTO = 1200;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Com o fuso escrito: "21h14" sem dizer de onde vira a hora errada.
const INSTANTE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$/;
const CAMPOS_DO_PEDIDO = ['loja_regem_id', 'caixa', 'hora'];

type LojaLigada = { lojaId: string; tenantId: string };
type Linha = {
  id: string;
  situacao: 'pedido' | 'pronto' | 'sem_recorte' | 'apagado';
  motivo: string | null;
  caixa: string;
  hora: Date;
  instante: Date | null;
  camera: string;
  canal: number | null;
  relogio_s: number | null;
  relogio_medido_em: Date | null;
  largura: number | null;
  altura: number | null;
  marca: string | null;
  imagem: Buffer | null;
  pedido_marca: string;
  pedido_em: Date;
  pronto_em: Date | null;
  vence_em: Date;
  apagado_em: Date | null;
};

const iso = (d: Date | null): string | null => (d ? d.toISOString() : null);

const SQL_DO_RECORTE = `
  select r.id, r.situacao, r.motivo, r.caixa, r.hora, r.instante, p.nome as camera, p.canal, r.relogio_s, r.relogio_medido_em,
         r.largura, r.altura, r.marca, r.imagem, r.pedido_marca, r.pedido_em, r.pronto_em, r.vence_em, r.apagado_em
    from recorte_do_caixa r
    join ponto p on p.id = r.ponto_id`;

/** O recorte como sai pela porta. A imagem só vai quando quem pediu veio buscar. */
function recorteNaPorta(r: Linha, comImagem: boolean) {
  if (r.situacao === 'apagado') return { id: r.id, situacao: 'apagado' as const, apagado_em: iso(r.apagado_em) };
  // Passou das 24 horas e a limpeza ainda não veio: para quem pede, já não existe.
  if (r.situacao === 'pronto' && r.vence_em.getTime() <= Date.now()) return { id: r.id, situacao: 'apagado' as const, apagado_em: r.vence_em.toISOString() };
  return {
    id: r.id,
    situacao: r.situacao,
    motivo: r.motivo,
    frase: r.motivo ? (ehMotivo(r.motivo) ? MOTIVOS[r.motivo] : MOTIVOS.falhou) : null,
    caixa: r.caixa,
    hora: r.hora.toISOString(),
    instante: iso(r.instante),
    camera: r.camera,
    canal: r.canal,
    relogio: r.relogio_s === null || r.relogio_medido_em === null ? null : { adiantado_s: r.relogio_s, medido_em: r.relogio_medido_em.toISOString() },
    pedido_em: r.pedido_em.toISOString(),
    pronto_em: iso(r.pronto_em),
    vence_em: r.vence_em.toISOString(),
    imagem:
      comImagem && r.imagem
        ? { tipo: 'image/jpeg', largura: r.largura, altura: r.altura, marca: r.marca, base64: r.imagem.toString('base64') }
        : null,
  };
}

/** O "não deu" que nem chega a ser pedido: nada é gravado, e a mesma chave pode pedir de novo depois. */
function semRecorte(motivo: Motivo, caixa: string, hora: Date, area?: AreaDaLoja, areasMarcadas?: string[]) {
  return {
    recorte: {
      id: null,
      situacao: 'sem_recorte' as const,
      motivo,
      frase: MOTIVOS[motivo],
      caixa,
      hora: hora.toISOString(),
      instante: null,
      camera: area?.pontoNome ?? null,
      canal: area?.canal ?? null,
      relogio: null,
      pedido_em: null,
      pronto_em: null,
      vence_em: null,
      imagem: null,
      ...(areasMarcadas ? { areas_marcadas: areasMarcadas } : {}),
    },
  };
}

/** O pedido que ninguém atendeu vira resposta: o programa desligado não pode deixar a tela esperando para sempre. */
const SQL_ENCERRAR_PARADO = `
  update recorte_do_caixa r
     set situacao = 'sem_recorte',
         motivo = case when c.id is not null and c.estado in ('pendente', 'expirado') then 'programa_desligado' else 'falhou' end
    from recorte_do_caixa x
    left join comando_agente c on c.id = x.comando_id
   where x.id = r.id and r.id = $1 and r.situacao = 'pedido'
     and (c.id is null
          or c.estado in ('expirado', 'falhou', 'concluido')
          or (c.estado = 'pendente' and c.expira_em < now())
          or (c.estado = 'entregue' and c.entregue_em < now() - make_interval(mins => ${ESPERA_DA_RESPOSTA_MIN})))`;

export function rotasDoRecorte(app: FastifyInstance, pool: pg.Pool): void {
  const pedidosDaEmpresa = new JanelaFixa(LIMITE_DE_RECORTES_POR_HORA, 3_600_000);
  const leiturasDaEmpresa = new JanelaFixa(LIMITE_DE_LEITURAS_DA_EMPRESA_POR_MINUTO, 60_000);
  const leiturasDoToken = new JanelaFixa(LIMITE_DE_LEITURAS_POR_MINUTO, 60_000);

  /** Quem pede: o transporte com o tipo `recorte`. Nulo = já respondeu. */
  async function quemPede(req: FastifyRequest, resposta: FastifyReply): Promise<{ transporteId: string } | null> {
    let quem;
    try {
      quem = await autenticarTransporte(pool, req.headers.authorization);
    } catch (e) {
      if (!(e instanceof ErroDeAuth)) throw e;
      req.log.warn({ motivo: e.motivo }, 'credencial recusada na porta do recorte');
      responderNaPorta(req, resposta, 401, 'token-invalido', 'credencial_invalida', 'a credencial não vale para pedir recorte', {
        wwwAuthenticate: cabecalhoWwwAuthenticate({ erro: 'invalid_token' }),
      });
      return null;
    }
    if (!quem.tipos.includes(TIPO_RECORTE)) {
      responderNaPorta(req, resposta, 403, 'escopo-insuficiente', 'credencial_sem_recorte', 'esta credencial entrega alertas: o recorte pede uma credencial própria, com o tipo "recorte"');
      return null;
    }
    const cota = leiturasDoToken.contar(quem.transporteId);
    if (!cota.ok) return limite(req, resposta, cota.retryAfterSeg);
    return { transporteId: quem.transporteId };
  }

  function limite(req: FastifyRequest, resposta: FastifyReply, retryAfterSeg: number): null {
    responderNaPorta(req, resposta, 429, 'limite-de-chamadas', 'limite', 'muitos pedidos em pouco tempo: espere antes de tentar de novo', { retryAfterSeg });
    return null;
  }

  /** A loja do Farol ligada à loja do Regem. Nulo = já respondeu 404. */
  async function lojaDoRegem(req: FastifyRequest, resposta: FastifyReply, regemLojaId: unknown): Promise<LojaLigada | null> {
    if (typeof regemLojaId === 'string' && UUID.test(regemLojaId)) {
      const { rows } = await pool.query<{ loja_id: string; tenant_id: string }>(
        `select r.loja_id, l.tenant_id
           from regem_loja r
           join loja l on l.id = r.loja_id and l.tenant_id = r.tenant_id
          where r.regem_loja_id = $1 and l.ativa
          limit 2`,
        [regemLojaId],
      );
      // A mesma loja do Regem ligada em duas contas do Farol: não se escolhe de quem é a câmera.
      if (rows.length === 1) return { lojaId: rows[0]!.loja_id, tenantId: rows[0]!.tenant_id };
    }
    responderNaPorta(req, resposta, 404, 'nao-encontrado', 'loja_nao_ligada', 'esta loja do Regem não está ligada a uma loja do Farol');
    return null;
  }

  async function lojaDaLeitura(req: FastifyRequest, resposta: FastifyReply): Promise<LojaLigada | null> {
    const loja = await lojaDoRegem(req, resposta, (req.query as { loja_regem_id?: unknown }).loja_regem_id);
    if (!loja) return null;
    const cota = leiturasDaEmpresa.contar(loja.tenantId);
    return cota.ok ? loja : limite(req, resposta, cota.retryAfterSeg);
  }

  async function areasDaLoja(lojaId: string): Promise<AreaDaLoja[]> {
    const { rows } = await pool.query(
      `select z.id as "zonaId", z.nome as "zonaNome", z.poligono, z.papel, z.principal,
              p.id as "pontoId", p.nome as "pontoNome", p.canal, s.nome as setor
         from zona z
         join ponto p on p.id = z.ponto_id
         join setor s on s.id = p.setor_id
        where s.loja_id = $1 and p.ativo and p.excluido_em is null and z.excluida_em is null`,
      [lojaId],
    );
    return rows as AreaDaLoja[];
  }

  async function programaDaLoja(lojaId: string) {
    const { rows } = await pool.query<{ id: string; ultimo_heartbeat: Date | null; ligado: boolean; manda_recorte: boolean }>(
      `select id, ultimo_heartbeat,
              coalesce(ultimo_heartbeat > now() - make_interval(secs => $2), false) as ligado,
              coalesce(sabe @> array[$3]::text[], false) as manda_recorte
         from agente
        where loja_id = $1 and estado = 'ativo'
        order by ultimo_heartbeat desc nulls last
        limit 1`,
      [lojaId, LIMITE_DO_AGENTE_SEG, SABE_RECORTE],
    );
    return rows[0] ?? null;
  }

  async function lerRecorte(id: string, lojaId: string): Promise<Linha | null> {
    await pool.query(SQL_ENCERRAR_PARADO, [id]);
    const { rows } = await pool.query<Linha>(`${SQL_DO_RECORTE} where r.id = $1 and r.loja_id = $2`, [id, lojaId]);
    return rows[0] ?? null;
  }

  // ───────────────────────── pedir ─────────────────────────

  app.post('/v1/integracao/recortes', { bodyLimit: 8 * 1024 }, async (req, resposta) => {
    const quem = await quemPede(req, resposta);
    if (!quem) return resposta;

    const torto = (mensagem: string) => responderNaPorta(req, resposta, 400, 'parametro-invalido', 'pedido_invalido', mensagem);
    const chave = req.headers['idempotency-key'];
    if (!chaveIdempotenciaRestValida(chave)) return torto('mande o cabeçalho Idempotency-Key, de 1 a 255 caracteres');
    const corpo = req.body;
    if (typeof corpo !== 'object' || corpo === null || Array.isArray(corpo)) return torto('mande um objeto com loja_regem_id, caixa e hora');
    const c = corpo as Record<string, unknown>;
    const aMais = Object.keys(c).find((k) => !CAMPOS_DO_PEDIDO.includes(k));
    if (aMais) return torto(`campo desconhecido: ${aMais.slice(0, 40)}`);
    const caixa = typeof c.caixa === 'string' ? c.caixa.trim() : '';
    if (caixa.length < 1 || caixa.length > 80) return torto('caixa: o nome do caixa, de 1 a 80 caracteres');
    const hora = typeof c.hora === 'string' && INSTANTE.test(c.hora) ? new Date(c.hora) : null;
    if (!hora || Number.isNaN(hora.getTime())) return torto('hora: a data e a hora com o fuso (ex.: 2026-12-26T21:14:20-03:00)');
    if (hora.getTime() > Date.now() + 60_000) return torto('hora: ainda não chegou');

    const loja = await lojaDoRegem(req, resposta, c.loja_regem_id);
    if (!loja) return resposta;
    const marca = createHash('sha256').update(JSON.stringify([String(c.loja_regem_id).toLowerCase(), caixa, hora.toISOString()])).digest('hex');

    // A repetição vem antes de tudo: o mesmo pedido devolve o mesmo recorte, mesmo que a área tenha mudado depois.
    const jaPedido = async () => {
      const { rows } = await pool.query<{ id: string; pedido_marca: string }>(
        'select id, pedido_marca from recorte_do_caixa where loja_id = $1 and chave = $2',
        [loja.lojaId, chave],
      );
      if (!rows[0]) return null;
      if (rows[0].pedido_marca !== marca) {
        return responderNaPorta(req, resposta, 422, 'chave-reutilizada', 'chave_reutilizada', 'esta chave já foi usada num pedido com outro conteúdo: use uma chave nova');
      }
      const r = await lerRecorte(rows[0].id, loja.lojaId);
      return r ? { recorte: recorteNaPorta(r, false) } : null;
    };
    const antes = await jaPedido();
    if (antes) return antes;

    const cota = pedidosDaEmpresa.contar(loja.tenantId);
    if (!cota.ok) return limite(req, resposta, cota.retryAfterSeg) ?? resposta;

    const escolha = areaDoCaixa(await areasDaLoja(loja.lojaId), caixa);
    if (!escolha.ok) return semRecorte(escolha.motivo, caixa, hora, escolha.area, escolha.areasMarcadas);
    const { area } = escolha;
    const programa = await programaDaLoja(loja.lojaId);
    if (!programa?.ligado) return semRecorte('programa_desligado', caixa, hora, area);
    if (!programa.manda_recorte) return semRecorte('programa_antigo', caixa, hora, area);

    const cliente = await pool.connect();
    let id: string | null = null;
    try {
      await cliente.query('begin');
      const novo = await cliente.query<{ id: string }>(
        `insert into recorte_do_caixa (tenant_id, loja_id, ponto_id, zona_id, transporte_id, chave, pedido_marca, caixa, hora)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         on conflict (loja_id, chave) do nothing
         returning id`,
        [loja.tenantId, loja.lojaId, area.pontoId, area.zonaId, quem.transporteId, chave, marca, caixa, hora],
      );
      id = novo.rows[0]?.id ?? null;
      if (id) {
        await cliente.query(
          `with novo as (
             insert into comando_agente (agente_id, tipo, ponto_id, parametros, expira_em)
             values ($1, 'recortar_caixa', $2, $3::jsonb, now() + make_interval(mins => $4))
             returning id
           )
           update recorte_do_caixa set comando_id = (select id from novo) where id = $5`,
          [programa.id, area.pontoId, JSON.stringify({ zonaId: area.zonaId, caixa, hora: hora.toISOString(), ladoMaior: LADO_MAIOR }), ESPERA_DO_PEDIDO_MIN, id],
        );
      }
      await cliente.query('commit');
    } catch (e) {
      await cliente.query('rollback').catch(() => {});
      throw e;
    } finally {
      cliente.release();
    }
    // Outro pedido igual chegou no mesmo instante e gravou primeiro: vale o dele.
    if (!id) return (await jaPedido()) ?? semRecorte('falhou', caixa, hora, area);
    const r = await lerRecorte(id, loja.lojaId);
    return resposta.status(202).send({ recorte: recorteNaPorta(r!, false) });
  });

  // ───────────────────────── buscar e apagar ─────────────────────────

  const naoAchei = (req: FastifyRequest, resposta: FastifyReply) =>
    responderNaPorta(req, resposta, 404, 'nao-encontrado', 'nao_encontrado', 'não há este recorte nesta loja');

  app.get('/v1/integracao/recortes/:id', async (req, resposta) => {
    if (!(await quemPede(req, resposta))) return resposta;
    const loja = await lojaDaLeitura(req, resposta);
    if (!loja) return resposta;
    const { id } = req.params as { id: string };
    const r = UUID.test(id) ? await lerRecorte(id, loja.lojaId) : null;
    if (!r) return naoAchei(req, resposta);
    // Imagem de dentro da loja não fica em memória de ninguém no caminho.
    resposta.header('cache-control', 'no-store');
    return { recorte: recorteNaPorta(r, true) };
  });

  app.delete('/v1/integracao/recortes/:id', async (req, resposta) => {
    if (!(await quemPede(req, resposta))) return resposta;
    const loja = await lojaDaLeitura(req, resposta);
    if (!loja) return resposta;
    const { id } = req.params as { id: string };
    if (!UUID.test(id)) return naoAchei(req, resposta);
    // Apagar de novo responde igual, com a hora da primeira vez.
    const { rows } = await pool.query<{ id: string; apagado_em: Date }>(
      `update recorte_do_caixa
          set situacao = 'apagado', imagem = null, apagado_em = coalesce(apagado_em, now())
        where id = $1 and loja_id = $2
      returning id, apagado_em`,
      [id, loja.lojaId],
    );
    // O pedido que a loja ainda não pegou não precisa mais ser feito.
    await pool.query(
      `update comando_agente c set estado = 'expirado'
         from recorte_do_caixa r
        where r.id = $1 and r.loja_id = $2 and c.id = r.comando_id and c.estado = 'pendente'`,
      [id, loja.lojaId],
    );
    if (!rows[0]) return naoAchei(req, resposta);
    return { recorte: { id: rows[0].id, situacao: 'apagado', apagado_em: rows[0].apagado_em.toISOString() } };
  });

  // ───────────────────────── como está cada câmera ─────────────────────────

  app.get('/v1/integracao/cameras', async (req, resposta) => {
    if (!(await quemPede(req, resposta))) return resposta;
    const loja = await lojaDaLeitura(req, resposta);
    if (!loja) return resposta;
    const [pontos, areas, horas, regras, programa] = [
      await pool.query<{
        id: string; nome: string; canal: number | null; setor: string; adiantado_s: number | null; medido_em: Date | null;
        gravacao_mais_antiga: Date | null; gravacao_medida_em: Date | null;
      }>(
        `select p.id, p.nome, p.canal, s.nome as setor, g.adiantado_s, g.medido_em, g.gravacao_mais_antiga, g.gravacao_medida_em
           from ponto p
           join setor s on s.id = p.setor_id
           left join relogio_do_gravador g on g.ponto_id = p.id
          where s.loja_id = $1 and p.ativo and p.excluido_em is null
          order by p.canal nulls last, p.nome, p.id`,
        [loja.lojaId],
      ),
      await areasDaLoja(loja.lojaId),
      await pool.query<{ ponto_id: string; hora: Date; capturas: number; sem_imagem: number }>(
        `select z.ponto_id, h.hora, sum(h.capturas)::integer as capturas, sum(h.sem_quadro + h.sem_cena)::integer as sem_imagem
           from resumo_hora h
           join zona z on z.id = h.zona_id
          where h.loja_id = $1 and h.hora >= now() - interval '7 days'
          group by z.ponto_id, h.hora`,
        [loja.lojaId],
      ),
      await pool.query<{ ponto_id: string; nomes: string[] }>(
        `select z.ponto_id, array_agg(distinct r.nome order by r.nome) as nomes
           from regra_alvo a
           join regra r on r.id = a.regra_id and r.ativa and r.excluida_em is null
           join zona z on z.id = a.zona_id and z.excluida_em is null
           join ponto p on p.id = z.ponto_id
           join setor s on s.id = p.setor_id
          where s.loja_id = $1
          group by z.ponto_id`,
        [loja.lojaId],
      ),
      await programaDaLoja(loja.lojaId),
    ] as const;
    const agora = new Date();
    resposta.header('cache-control', 'no-store');
    return {
      agora: agora.toISOString(),
      programa: {
        ligado: programa?.ligado ?? false,
        visto_em: iso(programa?.ultimo_heartbeat ?? null),
        manda_recorte: programa?.manda_recorte ?? false,
      },
      cameras: pontos.rows
        .filter((p) => !lugarProibido(p.nome, p.setor))
        .map((p) => {
          const vista = imagemDaCamera(
            horas.rows.filter((h) => h.ponto_id === p.id).map((h) => ({ hora: h.hora, capturas: h.capturas, semImagem: h.sem_imagem })),
            agora,
          );
          return {
            id: p.id,
            nome: p.nome,
            canal: p.canal,
            setor: p.setor,
            caixas: areas.filter((a) => a.pontoId === p.id && a.papel === 'caixa' && !a.principal).map((a) => a.zonaNome).sort(),
            confere: regras.rows.find((r) => r.ponto_id === p.id)?.nomes ?? [],
            imagem: vista.imagem,
            vista_em: vista.vistaEm,
            sem_imagem_desde: vista.semImagemDesde,
            quedas: vista.quedas,
            relogio: p.adiantado_s === null || p.medido_em === null ? null : { adiantado_s: p.adiantado_s, medido_em: p.medido_em.toISOString() },
            // Nulo = nunca se mediu. Medida com `mais_antiga` nula = o gravador não tem gravação desta câmera.
            gravacao: p.gravacao_medida_em === null ? null : { mais_antiga: iso(p.gravacao_mais_antiga), medida_em: p.gravacao_medida_em.toISOString() },
          };
        }),
    };
  });

  // ───────────────────────── o relógio e a gravação, medidos pela loja ─────────────────────────

  app.post('/v1/agentes/relogios', { bodyLimit: 32 * 1024 }, async (req, resposta) => {
    let quem;
    try {
      quem = await autenticarAgente(pool, req.headers.authorization);
    } catch (e) {
      if (e instanceof ErroDeAuth) return resposta.status(e.status).send({ erro: e.motivo, mensagem: e.message });
      throw e;
    }
    const bruto = (req.body as { relogios?: unknown } | null)?.relogios;
    const lidos = (Array.isArray(bruto) ? bruto : []).filter(
      (x): x is MedidaDoGravador =>
        typeof x?.pontoId === 'string' && UUID.test(x.pontoId) && Number.isInteger(x.adiantadoS) && Math.abs(x.adiantadoS) <= 2_000_000_000
        && gravacaoVale(x.gravacaoMaisAntiga),
    );
    if (!Array.isArray(bruto) || bruto.length > 64 || lidos.length !== bruto.length) {
      return resposta.status(422).send({
        erro: 'validacao',
        mensagem: 'relogios: até 64, cada um com pontoId e adiantadoS (segundos, inteiro); gravacaoMaisAntiga, se vier, é uma hora que já passou, com o fuso, ou nula',
      });
    }
    return { ok: true, guardados: await guardarRelogios(pool, quem.lojaId, lidos) };
  });
}

/** O que o programa da loja mediu de uma câmera. Sem `gravacaoMaisAntiga`, só o relógio; com ela nula, "não há gravação". */
interface MedidaDoGravador {
  pontoId: string;
  adiantadoS: number;
  gravacaoMaisAntiga?: string | null;
}

/** A folga para o computador que recebe estar um pouco atrás de quem mediu. */
const FOLGA_DO_FUTURO_MS = 10 * 60_000;

function gravacaoVale(v: unknown): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v !== 'string' || !INSTANTE.test(v)) return false;
  const t = new Date(v).getTime();
  return !Number.isNaN(t) && t <= Date.now() + FOLGA_DO_FUTURO_MS;
}

/** A medida do relógio (e a da gravação, quando veio), só das câmeras desta loja. Devolve quantas entraram. */
async function guardarRelogios(quem: pg.Pool | pg.PoolClient, lojaId: string, lidos: MedidaDoGravador[]): Promise<number> {
  const unicos = [...new Map(lidos.map((x) => [x.pontoId.toLowerCase(), x])).entries()];
  if (unicos.length === 0) return 0;
  const r = await quem.query(
    `insert into relogio_do_gravador (ponto_id, loja_id, adiantado_s, medido_em, gravacao_mais_antiga, gravacao_medida_em)
     select p.id, s.loja_id, x.adiantado, now(), x.antiga, case when x.mediu then now() end
       from unnest($2::uuid[], $3::integer[], $4::timestamptz[], $5::boolean[]) as x(ponto_id, adiantado, antiga, mediu)
       join ponto p on p.id = x.ponto_id
       join setor s on s.id = p.setor_id and s.loja_id = $1
     on conflict (ponto_id) do update
       set adiantado_s = excluded.adiantado_s, medido_em = excluded.medido_em, loja_id = excluded.loja_id,
           -- Quem só mediu o relógio não apaga a última medida da gravação.
           gravacao_mais_antiga = case when excluded.gravacao_medida_em is null then relogio_do_gravador.gravacao_mais_antiga else excluded.gravacao_mais_antiga end,
           gravacao_medida_em = coalesce(excluded.gravacao_medida_em, relogio_do_gravador.gravacao_medida_em)`,
    [
      lojaId, unicos.map(([id]) => id), unicos.map(([, x]) => x.adiantadoS),
      unicos.map(([, x]) => x.gravacaoMaisAntiga ?? null), unicos.map(([, x]) => x.gravacaoMaisAntiga !== undefined),
    ],
  );
  return r.rowCount ?? 0;
}

/**
 * O resultado do `recortar_caixa`, entregue pela loja (quem confere que o comando é deste agente é `preview.ts`). A
 * imagem vai só para o recorte que ainda a espera — nunca para o comando —, e só com a palavra da loja de que o rosto
 * foi apagado. Recusada, o pedido termina com o motivo: quem está na tela não fica esperando.
 */
export async function registrarRecorte(pool: pg.Pool, comandoId: string, lojaId: string, corpo: unknown): Promise<{ status: number; corpo: object }> {
  const c = (typeof corpo === 'object' && corpo !== null ? corpo : {}) as Record<string, unknown>;
  const relogioS = Number.isInteger(c.relogioS) && Math.abs(c.relogioS as number) <= 2_000_000_000 ? (c.relogioS as number) : null;
  const inteiro = (v: unknown, teto: number) => (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= teto ? (v as number) : null);

  let bytes: Buffer | null = null;
  let motivo: Motivo | null = null;
  let recusa: string | null = null;
  const largura = inteiro(c.largura, LADO_MAIOR);
  const altura = inteiro(c.altura, LADO_MAIOR);
  const instante = typeof c.instante === 'string' && INSTANTE.test(c.instante) ? new Date(c.instante) : null;
  if (typeof c.imagemBase64 === 'string' && c.imagemBase64 !== '') {
    bytes = c.imagemBase64.length <= Math.ceil(MAX_DA_IMAGEM / 3) * 4 + 4 ? Buffer.from(c.imagemBase64, 'base64') : null;
    if (c.rostoApagado !== true) recusa = 'sem a palavra de que o rosto foi apagado';
    else if (!bytes || bytes.length > MAX_DA_IMAGEM) recusa = 'imagem grande demais';
    else if (c.tipo !== 'image/jpeg' || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) recusa = 'não é um JPEG';
    else if (!largura || !altura || !instante || Number.isNaN(instante.getTime())) recusa = 'faltam a largura, a altura ou o instante';
    if (recusa) {
      bytes = null;
      motivo = 'falhou';
    }
  } else {
    motivo = ehMotivo(c.motivo) ? c.motivo : 'falhou';
  }

  const cliente = await pool.connect();
  try {
    await cliente.query('begin');
    const gravou = await cliente.query<{ ponto_id: string }>(
      `update recorte_do_caixa
          set situacao = case when $2::bytea is null then 'sem_recorte' else 'pronto' end,
              motivo = $3, imagem = $2, largura = $4, altura = $5, instante = $6, marca = $7,
              relogio_s = $8, relogio_medido_em = case when $8::integer is null then null else now() end,
              pronto_em = case when $2::bytea is null then null else now() end,
              vence_em = now() + make_interval(hours => ${VIDA_DA_IMAGEM_H})
        where comando_id = $1 and loja_id = $9 and situacao = 'pedido'
      returning ponto_id`,
      [
        comandoId, bytes, motivo, bytes ? largura : null, bytes ? altura : null, bytes ? instante : null,
        bytes ? createHash('sha256').update(bytes).digest('hex') : null, relogioS, lojaId,
      ],
    );
    if (relogioS !== null && gravou.rows[0]) await guardarRelogios(cliente, lojaId, [{ pontoId: gravou.rows[0].ponto_id, adiantadoS: relogioS }]);
    await cliente.query(
      `update comando_agente set estado = case when $2::text is null then 'concluido' else 'falhou' end, erro = $2, concluido_em = now() where id = $1`,
      [comandoId, recusa ?? motivo],
    );
    await cliente.query('commit');
  } catch (e) {
    await cliente.query('rollback').catch(() => {});
    throw e;
  } finally {
    cliente.release();
  }
  if (recusa) return { status: 422, corpo: { erro: 'recorte_recusado', mensagem: recusa } };
  return { status: 200, corpo: bytes ? { ok: true, bytes: bytes.length } : { ok: true, registrado: motivo } };
}

/** A limpeza de hora em hora: a imagem que ninguém veio apagar sai em 24 horas; a linha, em 7 dias. */
export async function apagarRecortesDoCaixaVencidos(pool: pg.Pool): Promise<{ imagens: number; linhas: number }> {
  const i = await pool.query(
    `update recorte_do_caixa set situacao = 'apagado', imagem = null, apagado_em = now() where imagem is not null and vence_em < now()`,
  );
  const l = await pool.query(`delete from recorte_do_caixa where imagem is null and pedido_em < now() - make_interval(days => ${VIDA_DA_LINHA_DIAS})`);
  return { imagens: i.rowCount ?? 0, linhas: l.rowCount ?? 0 };
}
