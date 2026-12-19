// =====================================================================
// Os pedidos abertos no KDS num instante — para o console (B1, BA-8)
// =====================================================================
// GET /v1/lojas/:id/cozinha/abertos?em=<instante com fuso>
//
// A gaveta do lanche pergunta "o que estava aberto no KDS quando este
// lanche foi montado?" e mostra ao lado do vídeo pintado. Responde do que
// a nuvem guardou (`cozinha-guardada.ts`), nunca do Regem na hora: o
// lanche de ontem precisa da fila de ontem.
//
// Quem vê: o mesmo perfil que confere o treino (diretoria, gerência e
// supervisão — `podeAcompanhar`), só a loja da própria conta. Sem dado de
// cliente: a nuvem nem guarda.
//
// `em` sem fuso é recusado (422): "21:30" de onde? Ausente = agora.
// Contrato: `contratos/pedidos-abertos-no-kds.json`.
// =====================================================================

import type { FastifyInstance } from 'fastify';
import type pg from 'pg';

import { instante, pedidosAbertos } from '../cozinha-guardada.js';
import { podeAcompanhar } from '../rbac.js';
import { sessaoDe } from './sessao.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function rotasDaCozinhaGuardada(app: FastifyInstance, pool: pg.Pool): void {
  app.get('/v1/lojas/:id/cozinha/abertos', async (req, resposta) => {
    const s = await sessaoDe(pool, req);
    if (!s) return resposta.status(401).send({ erro: 'sem_sessao', mensagem: 'faça login' });
    if (!podeAcompanhar(s)) {
      return resposta.status(403).send({ erro: 'sem_permissao', mensagem: 'seu perfil não vê o treinamento da loja' });
    }
    const { id } = req.params as { id: string };
    if (!UUID.test(id)) return resposta.status(422).send({ erro: 'validacao', mensagem: 'id inválido' });
    const { em: emBruto } = (req.query ?? {}) as { em?: unknown };
    let em = new Date();
    if (emBruto !== undefined) {
      const iso = typeof emBruto === 'string' ? instante(emBruto) : null;
      if (!iso) {
        return resposta
          .status(422)
          .send({ erro: 'validacao', mensagem: '"em" precisa ser um instante com o fuso (ex.: 2026-12-18T21:30:00-03:00)' });
      }
      em = new Date(iso);
    }
    const loja = await pool.query('select 1 from loja where id = $1 and tenant_id = $2', [id, s.tenantId]);
    if (loja.rowCount === 0) return resposta.status(404).send({ erro: 'nao_encontrado', mensagem: 'não existe essa loja' });

    const { pedidos, leitura } = await pedidosAbertos(pool, id, em);
    return { em: em.toISOString(), leitura, pedidos };
  });
}
