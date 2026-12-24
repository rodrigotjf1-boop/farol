// =====================================================================
// Os pedidos desta bancada, no console (migration 069)
// =====================================================================
// GET /v1/lojas/:id/treino/bancada                    o que está escolhido,
//     por câmera, e os KDS da loja com os pedidos da última noite;
// PUT /v1/lojas/:id/treino/bancada/:pontoId           a escolha inteira;
// GET /v1/lojas/:id/treino/lanches/:lancheId/pedidos  a lista de quem
//     confere: os prontos nesta bancada por volta do fim do lanche e os
//     abertos no começo dele.
//
// Quem vê: o mesmo perfil que confere o treino (`podeAcompanhar`), só a loja
// da própria conta. Quem muda: a diretoria (PB-6). Sem dado de cliente: a
// nuvem nem guarda. Contrato: `contratos/pedidos-da-bancada.json`.
// =====================================================================

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';

import { instante } from '../cozinha-guardada.js';
import { estadoDaBancada, pedidosDoLanche, salvarEscolha } from '../pedidos-da-bancada.js';
import { ehDiretoria, podeAcompanhar } from '../rbac.js';
import { TREINO_AUTOMATICO } from '../treino-automatico.js';
import { sessaoDe, type Sessao } from './sessao.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function rotasDosPedidosDaBancada(app: FastifyInstance, pool: pg.Pool): void {
  const naoAchei = (resposta: FastifyReply, mensagem: string) => resposta.status(404).send({ erro: 'nao_encontrado', mensagem });
  const invalido = (resposta: FastifyReply, mensagem: string) => resposta.status(422).send({ erro: 'validacao', mensagem });

  /** Quem pede e a loja dele (o relógio dela). Nulo = já respondeu. */
  async function daLoja(req: FastifyRequest, resposta: FastifyReply): Promise<{ s: Sessao; lojaId: string; fuso: string } | null> {
    const s = await sessaoDe(pool, req);
    if (!s) {
      resposta.status(401).send({ erro: 'sem_sessao', mensagem: 'faça login' });
      return null;
    }
    if (!podeAcompanhar(s)) {
      resposta.status(403).send({ erro: 'sem_permissao', mensagem: 'seu perfil não vê o treinamento da loja' });
      return null;
    }
    const { id } = req.params as { id: string };
    const loja = UUID.test(id) ? await pool.query<{ fuso: string }>('select timezone as fuso from loja where id = $1 and tenant_id = $2', [id, s.tenantId]) : null;
    if (!loja?.rows[0]) {
      naoAchei(resposta, 'não existe essa loja');
      return null;
    }
    return { s, lojaId: id, fuso: loja.rows[0].fuso };
  }

  app.get('/v1/lojas/:id/treino/bancada', async (req, resposta) => {
    const l = await daLoja(req, resposta);
    if (!l) return;
    const { prontoAntesDoFimS, prontoDepoisDoFimS } = TREINO_AUTOMATICO.naBancada;
    return {
      podeMudar: ehDiretoria(l.s),
      ...(await estadoDaBancada(pool, l.lojaId, l.fuso, TREINO_AUTOMATICO.viradaDaNoiteH)),
      /** Os números da regra com a escolha (os mesmos que a API usa): a tela os escreve no cartão. */
      regra: { prontoAntesS: prontoAntesDoFimS, prontoDepoisS: prontoDepoisDoFimS, viradaDaNoiteH: TREINO_AUTOMATICO.viradaDaNoiteH },
    };
  });

  app.put('/v1/lojas/:id/treino/bancada/:pontoId', async (req, resposta) => {
    const l = await daLoja(req, resposta);
    if (!l) return;
    if (!ehDiretoria(l.s)) return resposta.status(403).send({ erro: 'so_diretoria', mensagem: 'só a diretoria escolhe os pedidos desta bancada' });
    const { pontoId } = req.params as { pontoId: string };
    if (!UUID.test(pontoId)) return naoAchei(resposta, 'não existe essa câmera');
    const corpo = req.body as Record<string, unknown> | null;
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo) || Object.keys(corpo).some((k) => k !== 'escolha' && k !== 'mudouEm')) {
      return invalido(resposta, 'escolha e mudouEm (e nada mais)');
    }
    const vista = typeof corpo.mudouEm === 'string' ? instante(corpo.mudouEm) : null;
    if (corpo.mudouEm !== null && !vista) return invalido(resposta, 'mudouEm: o que veio na leitura da escolha (nulo se ninguém escolheu ainda)');
    const r = await salvarEscolha(pool, { lojaId: l.lojaId, pontoId, escolha: corpo.escolha, vista, usuarioId: l.s.usuarioId });
    if (!r) return naoAchei(resposta, 'não existe essa câmera');
    if ('problema' in r) return invalido(resposta, r.problema);
    if ('mudouNoMeio' in r) {
      return resposta.status(409).send({ erro: 'mudou_no_meio', mensagem: 'outra pessoa mudou a escolha desta bancada enquanto você mexia', camera: r.mudouNoMeio });
    }
    if (r.mudou) {
      const escolha = r.camera.escolha.map((k) => ({ kds: k.kdsId, dias: k.dias.join(''), lado: k.lado }));
      req.log.info({ loja: l.lojaId, ponto: pontoId, escolha, por: l.s.usuarioId }, 'pedidos desta bancada ESCOLHIDOS');
    }
    return { camera: r.camera };
  });

  app.get('/v1/lojas/:id/treino/lanches/:lancheId/pedidos', async (req, resposta) => {
    const l = await daLoja(req, resposta);
    if (!l) return;
    const { lancheId } = req.params as { lancheId: string };
    const r = UUID.test(lancheId)
      ? await pool.query<{ aberto_em: Date | null; fechou_em: Date | null; ponto_id: string | null }>(
          `select l.aberto_em, l.fechou_em, g.ponto_id from treino_lanche l join treino_gravacao g on g.id = l.gravacao_id where l.id = $1 and l.loja_id = $2`,
          [lancheId, l.lojaId],
        )
      : null;
    const lanche = r?.rows[0];
    if (!lanche) return naoAchei(resposta, 'não existe esse lanche');
    const comecou = lanche.aberto_em ?? lanche.fechou_em;
    if (!comecou) return resposta.status(409).send({ erro: 'sem_hora', mensagem: 'este lanche chegou sem a hora: não há como saber os pedidos dele' });
    const fechou = lanche.fechou_em && lanche.fechou_em > comecou ? lanche.fechou_em : comecou;
    return pedidosDoLanche(pool, l.lojaId, {
      pontoId: lanche.ponto_id,
      comecou,
      fechou,
      entradaDepoisDoComecoS: TREINO_AUTOMATICO.entradaDepoisDoComecoS,
      horas: TREINO_AUTOMATICO.horasDaNoite,
      viradaH: TREINO_AUTOMATICO.viradaDaNoiteH,
    });
  });
}
