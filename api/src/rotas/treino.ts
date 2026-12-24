// =====================================================================
// O treinamento da bancada: os lanches lidos na loja e a conferência
// =====================================================================
// A21, fatia T4 (migration 049). O protótipo e as decisões foram aprovados
// pelo dono em 15/10/2026 (PR #147):
//
//   • a LOJA manda cada lanche que leu numa gravação de treino — as etapas
//     e os quadros reduzidos (`POST /v1/agentes/treino/lanches`, com o token
//     do agente; contrato em `contratos/lanche-de-treino.json`). Mandar de
//     novo o mesmo lanche troca a leitura — menos depois de conferido: o
//     que alguém conferiu não muda por baixo;
//   • a TELA lista os lanches (a dúvida primeiro), abre um, mostra os
//     quadros, e recebe a conferência ou o "pular". Conferem diretoria,
//     gerência e supervisão (decisão 3);
//   • cada etapa conferida — confirmada ou corrigida — com nome das fichas
//     vira um EXEMPLO na base de conhecimento (`base_frame`, origem
//     `bancada`), com a imagem copiada: o exemplo fica enquanto a base o
//     usar; o quadro do treino sai 30 dias depois da conferência (decisão
//     1; `apagarQuadrosVencidos`, chamada pela rotina da API);
//   • o acerto conta SÓ o que alguém conferiu: antes da conferência, o
//     Farol não sabe se acertou;
//   • a GRAVAÇÃO DE TREINO (fatia T3, migration 050): quem configura cria
//     no console (do que o gravador já guardou, ou programada), cancela o
//     que ainda não começou e apaga as imagens da gravação já conferida; a
//     loja pergunta o que tem de ler (`GET /v1/agentes/treino/gravacoes`,
//     com a lista do que ela já pode apagar do computador dela) e conta o
//     andamento (`POST …/andamento`: lendo, pronta, ou falhou com o
//     motivo). Contrato em `contratos/gravacao-de-treino.json`;
//   • as SUGESTÕES PARA AS FICHAS (fatia T6, migration 051): calculadas
//     das conferências (`api/src/treino-sugestoes.ts`), vão na lista da
//     loja com a resposta de quem configura; `POST …/treino/sugestoes`
//     guarda a resposta (sim/não) e um retrato do que a sugestão dizia.
// =====================================================================

import { createHash, randomUUID } from 'node:crypto';

import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type pg from 'pg';

import { autenticarAgente, ErroDeAuth } from '../auth.js';
import { gravarConferencia, shaDosQuadros } from '../conferencia-do-lanche.js';
import { ACERTO_NA_JANELA, CONFERE_UM_EM, coresDosIngredientes, ITENS_DA_LOJA, JANELA, juntarItens, META_PADRAO, metaQueVale, naMeta, type ItemDoBanco } from '../cor-e-meta.js';
import { lerBase, type Base } from '../fichas.js';
import { chaveDoIngrediente, ingredientesDaBase } from '../ingredientes.js';
import { conferenciaQueConta, outrosNomesDaLoja } from '../outros-nomes.js';
import { familiasDoEstudo, motivoParaRever, ondeCadaIngredienteEntra } from '../para-rever.js';
import { ehDiretoria, podeAcompanhar, podeConfigurar } from '../rbac.js';
import { estudarFichas } from '../estudo-das-fichas.js';
import {
  aprendizado,
  aprendizadoRecente,
  contaComoEvidencia,
  curvaDoPalpite,
  DIAS_DOS_QUADROS,
  fotosDoLanche,
  lerLancheDeTreino,
  META,
  motivoDoLanche,
  MOTIVOS,
  palpiteQueVale,
  palpitesDoLanche,
  semLeitura,
  umPorFamilia,
  type Conferencia,
  type EtapaLida,
  type MetadeLida,
} from '../treino.js';
import { decidirPeloFarol, detalheDaMarca, marcaDoLanche, resumoDaNoite, TIRADO_PELO_FAROL, TREINO_AUTOMATICO, type PeloFarol } from '../treino-automatico.js';
import { AUDITORIA_UM_EM, CHANCE_DE_COINCIDENCIA, NOTA_SEM_DUVIDA, PARTE_DA_FICHA } from '../bancada/regra-da-bancada.js';
import { aindaEDaLoja, GRAVACAO, lerAndamento, lerNovaGravacao, SQL_DO_QUE_A_LOJA_APAGA } from '../treino-gravacao.js';
import { chaveDeHoje, DECISOES, sugestoesDoTreino, type DecisaoDaSugestao, type Sugestao } from '../treino-sugestoes.js';
import { sessaoDe, type Sessao } from './sessao.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** 40 quadros de até 300 kB, em base64, com folga. */
const MAX_DO_CORPO = 18 * 1024 * 1024;
/** Os conferidos mais novos que a lista traz (os que esperam conferência vêm todos). */
const CONFERIDOS_NA_LISTA = 200;
/** De quantos conferidos (os mais novos) saem as sugestões para as fichas. */
const CONFERIDOS_DAS_SUGESTOES = 500;
/** Quantos conferidos (os mais novos) descem para o computador da loja (`contratos/conferidos-da-loja.json`). */
export const LIMITE_DOS_CONFERIDOS = 1000;

/** Apaga os quadros dos lanches conferidos há mais de 30 dias (decisão do dono). Devolve quantos saíram. */
export async function apagarQuadrosVencidos(pool: pg.Pool, agora: Date = new Date()): Promise<number> {
  const r = await pool.query(
    `delete from treino_quadro q
      using treino_lanche l
      where l.id = q.lanche_id
        and l.conferido_em is not null
        and l.conferido_em < $1::timestamptz - make_interval(days => $2)`,
    [agora.toISOString(), DIAS_DOS_QUADROS],
  );
  return r.rowCount ?? 0;
}

type LinhaDoLanche = {
  id: string;
  gravacao_id: string;
  aberto_em: Date | null;
  fechou_em: Date | null;
  /** `pecas`: no lanche lido por passos (A23.3), quantas metades do pão a leitura achou. */
  leitura: { etapas: EtapaLida[]; pecas?: number };
  situacao: 'conferir' | 'conferido' | 'pulado';
  resposta: Conferencia | null;
  produto: string | null;
  palpite: string | null;
  acertou: boolean | null;
  conferido_em: Date | null;
  conferido_por_nome: string | null;
  /** B3 (migration 067): o que o treino automático decidiu e o porquê. Nulo = desligado. */
  pelo_farol: PeloFarol | null;
  pelo_farol_detalhe: Record<string, unknown> | null;
  quadros: Array<{ id: string; n: number; sha256: string | null }> | null;
};

const CAMPOS_DO_LANCHE = `
  l.id, l.gravacao_id, l.aberto_em, l.fechou_em, l.leitura, l.situacao, l.resposta, l.produto, l.palpite, l.acertou,
  l.conferido_em, u.nome as conferido_por_nome, l.pelo_farol, l.pelo_farol_detalhe,
  (select jsonb_agg(jsonb_build_object('id', q.id, 'n', q.n, 'sha256', q.sha256) order by q.n) from treino_quadro q where q.lanche_id = l.id) as quadros`;

export function rotasDoTreino(app: FastifyInstance, pool: pg.Pool): void {
  async function quem(req: FastifyRequest, resposta: FastifyReply): Promise<Sessao | null> {
    const s = await sessaoDe(pool, req);
    if (!s) {
      resposta.status(401).send({ erro: 'sem_sessao', mensagem: 'faça login' });
      return null;
    }
    // decisão do dono (15/10/2026): conferem diretoria, gerência e supervisão
    if (!podeAcompanhar(s)) {
      resposta.status(403).send({ erro: 'sem_permissao', mensagem: 'seu perfil não vê o treinamento da loja' });
      return null;
    }
    return s;
  }
  const naoAchei = (resposta: FastifyReply, mensagem: string) => resposta.status(404).send({ erro: 'nao_encontrado', mensagem });
  const invalido = (resposta: FastifyReply, mensagem: string) => resposta.status(422).send({ erro: 'validacao', mensagem });

  /** As fichas da loja (nula = sem base) e o que "não se vê de cima" — ou `null` se a loja não é da conta. */
  async function daLoja(cliente: pg.Pool | pg.PoolClient, tenantId: string, lojaId: string) {
    const r = await cliente.query(
      `select f.conteudo, f.fonte,
              coalesce((select array_agg(lower(btrim(b.nome))) from base_conhecimento b
                         where b.loja_id = l.id and b.tipo = 'item' and not b.visivel), '{}') as invisiveis
         from loja l
         left join fichas_da_loja f on f.loja_id = l.id
        where l.id = $1 and l.tenant_id = $2`,
      [lojaId, tenantId],
    );
    if (r.rowCount === 0) return null;
    return {
      base: lerBase(r.rows[0].conteudo) as Base | null,
      invisiveis: new Set<string>(r.rows[0].invisiveis as string[]),
      /** De onde as fichas vêm (`regem`, `planilha`, `sistema`): a tela diz onde mudar. Nulo = sem fichas. */
      fonte: (r.rows[0].fonte as string | null) ?? null,
    };
  }

  /** As sugestões para as fichas (fatia T6): calculadas das conferências, com a resposta de quem configura. */
  async function sugestoesDaLoja(lojaId: string, base: Base | null) {
    const [conferidos, respostas, outros] = await Promise.all([
      pool.query<{ produto: string | null; leitura: { etapas: EtapaLida[] }; resposta: Conferencia }>(
        `select produto, leitura, resposta from treino_lanche
          where loja_id = $1 and situacao = 'conferido' and resposta is not null and pelo_farol is distinct from 'sozinho'
          order by conferido_em desc
          limit $2`,
        [lojaId, CONFERIDOS_DAS_SUGESTOES],
      ),
      pool.query<{ chave: string; decisao: DecisaoDaSugestao; resumo: Sugestao; decidido_em: Date; decidido_por_nome: string | null }>(
        `select s.chave, s.decisao, s.resumo, s.decidido_em, u.nome as decidido_por_nome
           from treino_sugestao s left join usuario u on u.id = s.decidido_por
          where s.loja_id = $1`,
        [lojaId],
      ),
      outrosNomesDaLoja(pool, lojaId),
    ]);
    // o outro nome conta como o ingrediente das fichas (migration 053): ele não é mais "nome fora das fichas", e o que
    // a bancada mostrou com ele vale para o ingrediente
    const conferencias = conferidos.rows.map((c) => ({ produto: c.produto, etapas: c.leitura?.etapas ?? [], conferencia: conferenciaQueConta(c.resposta, outros) }));
    const agora = sugestoesDoTreino(conferencias, base);
    // A chave guardada pode ser de antes da regra do nome parecido (19/10/2026: "Pão de Brioche" = "Pão Brioche"):
    // relida pela regra de hoje, a resposta continua presa à sua sugestão, e a sugestão não aparece duas vezes.
    const respondidas = new Map(respostas.rows.map((r) => [chaveDeHoje(r.chave), r]));
    const comResposta = (s: Sugestao) => {
      const r = respondidas.get(chaveDeHoje(s.chave));
      return {
        ...s,
        decisao: r?.decisao ?? null,
        decididoEm: r?.decidido_em ?? null,
        decididoPor: r?.decidido_por_nome ?? null,
        /** O "nome fora das fichas" que quem configura juntou a um ingrediente delas: qual. Nulo = não foi juntado. */
        juntoA: s.tipo === 'nome-fora' ? (outros.get(chaveDoIngrediente(s.ingrediente)) ?? null) : null,
      };
    };
    // a respondida que as conferências de agora já não mostram continua na tela, como foi respondida — menos o "nome
    // fora das fichas" cujo nome hoje ESTÁ nas fichas (escrito de outro jeito): essa já não diz nada
    const nasFichas = new Set(ingredientesDaBase(base).map((i) => chaveDoIngrediente(i.nome)));
    const deAntes = respostas.rows
      .filter((r) => !agora.some((s) => s.chave === chaveDeHoje(r.chave)))
      .filter((r) => !(r.resumo?.tipo === 'nome-fora' && nasFichas.has(chaveDoIngrediente(r.resumo.ingrediente ?? ''))))
      .map((r) => comResposta({ ...r.resumo, chave: chaveDeHoje(r.chave) }));
    return { agora, lista: [...agora.map(comResposta), ...deAntes], conferencias, outros };
  }

  /** O lanche como a tela o vê: o palpite com as fichas de hoje, o motivo na fila e as miniaturas das duas metades. */
  function paraTela(l: LinhaDoLanche, base: Base | null, invisiveis: Set<string>) {
    const etapas = l.leitura?.etapas ?? [];
    const palpites = palpitesDoLanche(etapas, base, invisiveis);
    // sem nada visto da ficha, o Farol não tem palpite (o lanche sem leitura, antes da identificação)
    const vale = palpiteQueVale(palpites);
    const quadroDe = new Map((l.quadros ?? []).map((q) => [q.n, q.id]));
    const porPassos = etapas.some((e) => e.metade !== undefined);
    // a miniatura de cada metade: o último quadro dela (como ficou). No lanche por passos, o da peça 1 e o da peça 2 —
    // o último que conta (nunca o da peça saindo, que é o inox)
    const miniatura = (lado: string) => {
      const metade = lado === 'tampo' ? 1 : 2;
      for (let i = etapas.length - 1; i >= 0; i -= 1) {
        const e = etapas[i]!;
        const dela = porPassos ? e.metade === metade && contaComoEvidencia(e) : e.lado === lado;
        if (dela && e.quadro !== null && quadroDe.has(e.quadro)) return quadroDe.get(e.quadro)!;
      }
      return null;
    };
    return {
      id: l.id,
      gravacaoId: l.gravacao_id,
      abertoEm: l.aberto_em,
      fechouEm: l.fechou_em,
      situacao: l.situacao,
      motivo: motivoDoLanche(etapas, palpites[0]),
      /** Nenhuma etapa tem leitura (antes da identificação dos ingredientes): a tela diz isso, sem palpite. */
      semLeitura: semLeitura(etapas),
      palpite: vale ? { produtoId: vale.produtoId, produto: vale.produto, batem: vale.batem, total: vale.total, fora: vale.fora } : null,
      produto: l.produto,
      acertou: l.acertou,
      conferidoEm: l.conferido_em,
      conferidoPor: l.conferido_por_nome,
      /** B3: o que o treino automático decidiu (`sozinho`, `revisto`, `auditoria`, `para_voce`…) e o porquê. Nulo = desligado. */
      peloFarol: l.pelo_farol,
      peloFarolDetalhe: l.pelo_farol_detalhe,
      miniaturas: { tampo: miniatura('tampo'), base: miniatura('base') },
      etapas: etapas.length,
      /** O lanche lido por passos (A23.3): a conferência é um cartão por passo, e não por foto. */
      porPassos,
      /** Quantas metades do pão a leitura achou (o pão pelas peças). Nulo = a leitura não disse. */
      pecas: l.leitura?.pecas ?? null,
    };
  }

  // ───────────────────── a loja manda o lanche lido ─────────────────────

  app.post('/v1/agentes/treino/lanches', { bodyLimit: MAX_DO_CORPO }, async (req, resposta) => {
    let agente;
    try {
      agente = await autenticarAgente(pool, req.headers.authorization);
    } catch (e) {
      if (e instanceof ErroDeAuth) {
        req.log.warn({ motivo: e.motivo }, 'credencial recusada no lanche de treino');
        return resposta.status(e.status).send({ erro: e.motivo, mensagem: e.message });
      }
      throw e;
    }
    const lido = lerLancheDeTreino(req.body);
    if ('problema' in lido) return invalido(resposta, lido.problema);

    if (lido.gravacao.pontoId) {
      // o canal tem de ser DESTA loja: o token do agente diz qual é a loja, nunca o corpo
      const canal = await pool.query(
        `select 1 from ponto p join setor st on st.id = p.setor_id where p.id = $1 and st.loja_id = $2`,
        [lido.gravacao.pontoId, agente.lojaId],
      );
      if (canal.rowCount === 0) return invalido(resposta, 'gravacao.pontoId: este canal não é desta loja');
    }

    // B3: o treino automático (ligado na loja) decide pela fila e pelas fichas, ANTES da transação, pelo pool (V136)
    const peloFarol = await decidirPeloFarol(pool, agente.lojaId, {
      pontoId: lido.gravacao.pontoId,
      gravacao: lido.gravacao.chave,
      chave: lido.lanche.chave,
      abertoEm: lido.lanche.abertoEm,
      fechouEm: lido.lanche.fechouEm,
      etapas: lido.lanche.etapas,
      pecas: lido.lanche.pecas,
      quadros: lido.quadros.length,
    });

    const cliente = await pool.connect();
    try {
      await cliente.query('begin');
      const g = lido.gravacao;
      const gravacao = await cliente.query(
        `insert into treino_gravacao (loja_id, ponto_id, chave, inicio, fim, origem, situacao, lida_em)
         values ($1, $2, $3, $4, $5, $6, 'pronta', now())
         on conflict (loja_id, chave) do update
            set ponto_id = coalesce(excluded.ponto_id, treino_gravacao.ponto_id),
                inicio = least(treino_gravacao.inicio, excluded.inicio),
                fim = greatest(treino_gravacao.fim, excluded.fim),
                lida_em = now()
         returning id, situacao, ponto_id`,
        [agente.lojaId, g.pontoId, g.chave, g.inicio, g.fim, g.origem],
      );
      const gravacaoId = gravacao.rows[0].id as string;
      // alguém cancelou no console, ou apagou as imagens, enquanto a loja lia: o lanche não entra (fatia T3)
      const encerrada = gravacao.rows[0].situacao as string;
      if (encerrada === 'cancelada' || encerrada === 'apagada') {
        await cliente.query('rollback');
        return resposta.status(409).send({ erro: 'gravacao_encerrada', mensagem: `esta gravação foi ${encerrada}: a loja não manda mais lanches dela` });
      }
      // a linha do lanche fica travada: dois envios do mesmo lanche passam um depois do outro
      const antes = await cliente.query(
        `select id, situacao, pelo_farol, ${TIRADO_PELO_FAROL('')} as tirado from treino_lanche where gravacao_id = $1 and chave = $2 for update`,
        [gravacaoId, lido.lanche.chave],
      );
      if (antes.rows[0]?.situacao === 'conferido') {
        await cliente.query('commit');
        return { lancheId: antes.rows[0].id as string, gravacaoId, novo: false, conferido: true, quadros: 0 };
      }
      // B3-7 e B3-8: o lanche que o treino automático deixou de fora (sem a fila, além da amostra; ou esperou demais) não
      // volta com o reenvio — nem as fotos
      if (antes.rows[0]?.tirado === true) {
        await cliente.query('commit');
        return { lancheId: antes.rows[0].id as string, gravacaoId, novo: false, conferido: false, quadros: 0, peloFarol: antes.rows[0].pelo_farol as string };
      }
      // o treino automático decide o lanche novo e o que ainda espera a pessoa; o que ela pulou fica como ela deixou
      const decidido = peloFarol && (!antes.rows[0] || antes.rows[0].situacao === 'conferir') ? peloFarol : null;
      // a posição das metades (05/11/2026) vai junto da leitura: a loja guarda o arquivo dos passos só por alguns dias
      const leitura = {
        etapas: lido.lanche.etapas,
        ...(lido.lanche.pecas !== null ? { pecas: lido.lanche.pecas } : {}),
        ...(lido.lanche.metades !== null ? { metades: lido.lanche.metades } : {}),
      };
      let lancheId: string;
      if (antes.rows[0]) {
        lancheId = antes.rows[0].id as string;
        await cliente.query(
          `update treino_lanche set leitura = $2, aberto_em = $3, fechou_em = $4, recebido_em = now() where id = $1`,
          [lancheId, JSON.stringify(leitura), lido.lanche.abertoEm, lido.lanche.fechouEm],
        );
        await cliente.query('delete from treino_quadro where lanche_id = $1', [lancheId]);
      } else {
        lancheId = (
          await cliente.query(
            `insert into treino_lanche (gravacao_id, loja_id, chave, aberto_em, fechou_em, leitura)
             values ($1, $2, $3, $4, $5, $6) returning id`,
            [gravacaoId, agente.lojaId, lido.lanche.chave, lido.lanche.abertoEm, lido.lanche.fechouEm, JSON.stringify(leitura)],
          )
        ).rows[0].id as string;
      }
      // sem a fila, a amostra da noite (a gravação está travada pela transação)
      const marca = decidido ? await marcaDoLanche(cliente, gravacaoId, lancheId, decidido) : null;
      // B3-7: fora da amostra, as fotos nem entram
      const fotos = marca === 'fora_da_amostra' ? [] : lido.quadros;
      const sha = fotos.map((q) => createHash('sha256').update(q.bytes).digest('hex'));
      for (const [n, q] of fotos.entries()) {
        await cliente.query(
          `insert into treino_quadro (lanche_id, n, imagem, largura, altura, sha256) values ($1, $2, $3, $4, $5, $6)`,
          [lancheId, n, q.bytes, q.largura, q.altura, sha[n]],
        );
      }
      let final: PeloFarol | null = marca;
      let problema: string | null = null;
      let conferido = false;
      if (decidido && marca === 'sozinho' && decidido.regra.decisao === 'sozinho') {
        // B3-4: o Farol confere pelo MESMO caminho da pessoa — sem pessoa (`conferido_por` nulo)
        const l = { id: lancheId, loja_id: agente.lojaId, leitura, ponto_id: gravacao.rows[0].ponto_id as string | null, quadros: sha.map((s, n) => ({ n, sha256: s })) };
        const gravada = await gravarConferencia(cliente, l, decidido.fichas, decidido.regra.conferencia, null);
        if ('problema' in gravada) {
          // a conferência que a regra montou não passou na leitura da conferência: fica para a pessoa, com o porquê
          final = 'para_voce';
          problema = gravada.problema;
          req.log.warn({ loja: agente.lojaId, lanche: lancheId, problema }, 'treino automático: a conferência montada não passou');
        } else conferido = true;
      }
      if (decidido) {
        await cliente.query(
          `update treino_lanche set pelo_farol = $2, pelo_farol_detalhe = $3,
                  situacao = case when $2::text = 'fora_da_amostra' then 'pulado' else situacao end
            where id = $1`,
          [lancheId, final, JSON.stringify(detalheDaMarca(decidido, problema))],
        );
      }
      await cliente.query('commit');
      req.log.info({ loja: agente.lojaId, gravacao: gravacaoId, lanche: lancheId, quadros: fotos.length, peloFarol: final }, 'lanche de treino RECEBIDO');
      return resposta
        .status(antes.rows[0] ? 200 : 201)
        .send({ lancheId, gravacaoId, novo: !antes.rows[0], conferido, quadros: fotos.length, ...(final ? { peloFarol: final } : {}) });
    } catch (e) {
      await cliente.query('rollback').catch(() => {});
      throw e;
    } finally {
      cliente.release();
    }
  });

  // ───────────────────── a tela: a lista ─────────────────────

  app.get('/v1/lojas/:id/treino', async (req, resposta) => {
    const s = await quem(req, resposta);
    if (!s) return;
    const { id } = req.params as { id: string };
    if (!UUID.test(id)) return invalido(resposta, 'id inválido');
    const loja = await daLoja(pool, s.tenantId, id);
    if (!loja) return naoAchei(resposta, 'não existe essa loja');

    const [gravacoes, lanches, contas, conferidos, canais, sabe, sugestoes] = await Promise.all([
      pool.query(
        `select g.id, g.chave, g.inicio, g.fim, g.origem, g.situacao, g.progresso, g.apagada_em, g.motivo,
                p.nome as canal_nome, p.canal as canal_numero,
                count(l.*)::int as lanches,
                (count(l.*) filter (where l.situacao = 'conferido'))::int as conferidos,
                (count(l.*) filter (where l.situacao = 'pulado'))::int as pulados,
                (count(l.*) filter (where ${TIRADO_PELO_FAROL('l.')}))::int as tirados,
                (count(l.*) filter (where l.situacao = 'conferido' and l.pelo_farol = 'sozinho'))::int as sozinhos,
                (count(l.*) filter (where l.situacao = 'conferido' and l.produto is not null and l.pelo_farol is distinct from 'sozinho'))::int as eram_lanche,
                (count(l.*) filter (where l.situacao = 'conferido' and l.acertou and l.pelo_farol is distinct from 'sozinho'))::int as acertou
           from treino_gravacao g
           left join ponto p on p.id = g.ponto_id
           left join treino_lanche l on l.gravacao_id = g.id
          where g.loja_id = $1
          group by g.id, p.nome, p.canal
          order by g.inicio desc
          limit 100`,
        [id],
      ),
      pool.query<LinhaDoLanche>(
        `select ${CAMPOS_DO_LANCHE}
           from treino_lanche l
           left join usuario u on u.id = l.conferido_por
          where l.loja_id = $1
            -- B3-7 e B3-8: o que o treino automático tirou (sem a fila, além da amostra; ou esperou demais) não é lista
            and ((l.situacao <> 'conferido' and not ${TIRADO_PELO_FAROL('l.')})
                 or l.id in (select id from treino_lanche where loja_id = $1 and situacao = 'conferido' order by conferido_em desc limit $2))
          order by l.aberto_em desc nulls last`,
        [id, CONFERIDOS_NA_LISTA],
      ),
      // as contas, sobre TODOS os conferidos (a lista traz só os mais novos). O dono, 05/11/2026 ("aprovado" no protótipo
      // do placar): o lanche certo se conta ENTRE OS QUE ERAM LANCHE — o conferido sem produto ("não era um lanche" ou
      // "não dá para saber") fica à parte, fora da conta e da meta; `conferidos` segue com todos (o número de antes)
      pool.query(
        `select (count(*) filter (where situacao = 'conferido' and pelo_farol is distinct from 'sozinho'))::int as conferidos,
                (count(*) filter (where situacao = 'conferido' and produto is not null and pelo_farol is distinct from 'sozinho'))::int as eram_lanche,
                (count(*) filter (where situacao = 'conferido' and acertou and pelo_farol is distinct from 'sozinho'))::int as acertou,
                (count(*) filter (where situacao = 'conferido' and pelo_farol = 'sozinho'))::int as sozinhos,
                (count(*) filter (where situacao = 'conferido' and pelo_farol = 'revisto'))::int as revistos
           from treino_lanche where loja_id = $1`,
        [id],
      ),
      pool.query<{ id: string; situacao: string; leitura: { etapas: EtapaLida[] }; resposta: Conferencia; produto: string | null }>(
        // do mais novo para o mais antigo: o "reconhece N dos últimos 50" (B2) conta da frente
        `select id, situacao, leitura, resposta, produto from treino_lanche where loja_id = $1 and situacao = 'conferido' and resposta is not null and pelo_farol is distinct from 'sozinho'
          order by conferido_em desc nulls last, id`,
        [id],
      ),
      // as bancadas que se gravam: os canais do gravador desta loja (A21, fatia T3)
      pool.query<{ id: string; nome: string; canal: number | null }>(
        `select p.id, p.nome, p.canal
           from ponto p join setor st on st.id = p.setor_id
          where st.loja_id = $1 and p.origem = 'dvr'
          order by p.canal nulls last, p.nome`,
        [id],
      ),
      // o computador da loja já sabe gravar o treino? (o agente declara `treino` ao pedir a configuração)
      pool.query<{ sabe: boolean }>(
        `select exists (select 1 from agente a where a.loja_id = $1 and a.estado = 'ativo' and 'treino' = any(a.sabe)) as sabe`,
        [id],
      ),
      // as sugestões para as fichas (fatia T6)
      sugestoesDaLoja(id, loja.base),
    ]);
    const naTela = lanches.rows.map((l) => paraTela(l, loja.base, loja.invisiveis));
    const ensinados = conferidos.rows.map((c) => ({ etapas: c.leitura?.etapas ?? [], conferencia: conferenciaQueConta(c.resposta, sugestoes.outros) }));
    // a fila: a dúvida primeiro, depois a hora. O lanche SEM LEITURA (nenhuma etapa lida — sem palpite, sem o que ensinar
    // ao juiz) vai para o fim: no topo ele empurrava para baixo os que ensinam (o dono, 28/10/2026: "3 ok")
    const ordem = (m: string) => MOTIVOS.indexOf(m as (typeof MOTIVOS)[number]);
    naTela.sort((a, b) => {
      if (a.situacao !== b.situacao) return a.situacao === 'conferir' ? -1 : b.situacao === 'conferir' ? 1 : 0;
      if (a.situacao === 'conferir' && a.semLeitura !== b.semLeitura) return a.semLeitura ? 1 : -1;
      if (a.situacao === 'conferir' && a.motivo !== b.motivo) return ordem(a.motivo) - ordem(b.motivo);
      return new Date(b.abertoEm ?? 0).getTime() - new Date(a.abertoEm ?? 0).getTime();
    });
    // A FILA PARA REVER (o protótipo aprovado em 06/11/2026; `para-rever.ts`): entre TODOS os conferidos (não só os mais
    // novos da lista), os "não era um lanche" com um ingrediente confirmado que só vai num lanche. A lista vem inteira,
    // os mais antigos primeiro; o motivo de cada um vai junto (o ingrediente, o lanche e onde ele também é adicional).
    const onde = ondeCadaIngredienteEntra(loja.base);
    const familias = familiasDoEstudo(estudarFichas(loja.base, loja.invisiveis), loja.base);
    const motivos = new Map(conferidos.rows.flatMap((c) => {
      const m = motivoParaRever(c, onde, familias);
      return m ? [[c.id, m] as const] : [];
    }));
    const paraRever = motivos.size
      ? (
          await pool.query<LinhaDoLanche>(
            `select ${CAMPOS_DO_LANCHE}
               from treino_lanche l
               left join usuario u on u.id = l.conferido_por
              where l.loja_id = $1 and l.id = any($2::uuid[])
              order by l.aberto_em asc nulls last, l.id`,
            [id, [...motivos.keys()]],
          )
        ).rows.map((l) => ({ ...paraTela(l, loja.base, loja.invisiveis), rever: motivos.get(l.id)! }))
      : [];
    return {
      podeConfigurar: podeConfigurar(s),
      meta: META,
      diasDosQuadros: DIAS_DOS_QUADROS,
      /** As regras da gravação nova (as mesmas que a API confere): de 15 minutos a 1 hora; o gravador guarda ~18 horas. */
      regras: GRAVACAO,
      canais: canais.rows.map((p) => ({ id: p.id, nome: p.nome, numero: p.canal })),
      /** Falso: o computador da loja ainda não sabe gravar o treino (o pacote dele é anterior à fatia T3). */
      lojaSabeGravar: sabe.rows[0]?.sabe === true,
      /** As sugestões para as fichas, a responder primeiro; e de onde as fichas vêm (a tela diz onde mudar). */
      sugestoes: sugestoes.lista,
      fichasDe: loja.fonte,
      gravacoes: gravacoes.rows.map((g) => ({
        id: g.id,
        chave: g.chave,
        inicio: g.inicio,
        fim: g.fim,
        origem: g.origem,
        situacao: g.situacao,
        progresso: g.progresso,
        motivo: g.motivo,
        apagadaEm: g.apagada_em,
        canal: g.canal_nome ? { nome: g.canal_nome, numero: g.canal_numero } : null,
        lanches: g.lanches,
        conferidos: g.conferidos,
        eramLanche: g.eram_lanche,
        pulados: g.pulados,
        /** B3: confirmados sozinhos pelo Farol — entram em `conferidos` (o andamento), fora de `eramLanche` e `acertou` (B3-6). */
        sozinhos: g.sozinhos,
        /** B3-7 e B3-8: dos pulados, os que o treino automático tirou sem conferir — a gravação não espera por eles. */
        tirados: g.tirados,
        acertou: g.acertou,
      })),
      lanches: naTela,
      /** Os conferidos para rever, os mais antigos primeiro, com o motivo (`rever`). Vazia = nada para rever. */
      rever: paraRever,
      contas: {
        conferidos: contas.rows[0].conferidos as number,
        eramLanche: contas.rows[0].eram_lanche as number,
        acertou: contas.rows[0].acertou as number,
        /** B3-6: os confirmados sozinhos ficam FORA das três contas acima (o Farol não mede a si mesmo); aqui, quantos são. */
        sozinhos: contas.rows[0].sozinhos as number,
        /** Dos `conferidos`, os que o Farol tinha confirmado sozinho e alguém conferiu de novo (contam no placar). */
        revistos: contas.rows[0].revistos as number,
      },
      // o outro nome conta como o ingrediente das fichas a que foi juntado (migration 053)
      aprendizado: aprendizado(ensinados),
      /** O mesmo, só nos últimos `bancada.janela` lanches conferidos com cada ingrediente (B2: a meta). */
      recentes: aprendizadoRecente(ensinados, JANELA),
      /** A régua da meta de cada ingrediente (B2, `cor-e-meta.ts`): a tela diz "na meta" com os mesmos números. */
      bancada: { janela: JANELA, acerto: ACERTO_NA_JANELA, confereUmEm: CONFERE_UM_EM, metaPadrao: META_PADRAO },
      // em que passo o palpite acerta (A24, fase F2): o palpite refeito passo a passo, com as fichas de hoje
      curva: curvaDoPalpite(conferidos.rows.map((c) => ({ etapas: c.leitura?.etapas ?? [], produto: c.produto })), loja.base, loja.invisiveis),
    };
  });

  // ───────────────────── a tela: um lanche ─────────────────────

  app.get('/v1/treino/lanches/:id', async (req, resposta) => {
    const s = await quem(req, resposta);
    if (!s) return;
    const { id } = req.params as { id: string };
    if (!UUID.test(id)) return naoAchei(resposta, 'lanche não encontrado');
    const r = await pool.query<LinhaDoLanche & { loja_id: string; gravacao_inicio: Date; gravacao_fim: Date; gravacao_origem: string }>(
      `select ${CAMPOS_DO_LANCHE}, l.loja_id, g.inicio as gravacao_inicio, g.fim as gravacao_fim, g.origem as gravacao_origem
         from treino_lanche l
         join treino_gravacao g on g.id = l.gravacao_id
         join loja lo on lo.id = l.loja_id
         left join usuario u on u.id = l.conferido_por
        where l.id = $1 and lo.tenant_id = $2`,
      [id, s.tenantId],
    );
    const l = r.rows[0];
    if (!l) return naoAchei(resposta, 'lanche não encontrado');
    const loja = (await daLoja(pool, s.tenantId, l.loja_id))!;
    const quadroDe = new Map((l.quadros ?? []).map((q) => [q.n, q.id]));
    const etapas = l.leitura?.etapas ?? [];
    const estudo = estudarFichas(loja.base, loja.invisiveis);
    const palpites = palpitesDoLanche(etapas, loja.base, loja.invisiveis, estudo);
    const daBase = ingredientesDaBase(loja.base);
    const onde = ondeCadaIngredienteEntra(loja.base);
    const familias = familiasDoEstudo(estudo, loja.base);
    // B2: a cor de cada ingrediente no vídeo e os que estão na meta — a mesma conta da lista dos ingredientes
    const [itens, outros] = await Promise.all([pool.query<ItemDoBanco>(ITENS_DA_LOJA, [l.loja_id]).then((x) => x.rows), outrosNomesDaLoja(pool, l.loja_id)]);
    const juntos = juntarItens(daBase, itens, outros);
    const cores = coresDosIngredientes(daBase, juntos);
    const comOsExemplos = daBase.filter((i) => {
      const j = juntos(i.nome);
      return !!cores.get(chaveDoIngrediente(i.nome)) && !!j && j.exemplos >= metaQueVale(j.metaSalva);
    });
    // os conferidos só se leem quando algum ingrediente já tem os exemplos da meta
    let naMetaAgora: string[] = [];
    if (comOsExemplos.length) {
      const conf = await pool.query<{ leitura: { etapas: EtapaLida[] } | null; resposta: Conferencia }>(
        `select leitura, resposta from treino_lanche where loja_id = $1 and situacao = 'conferido' and resposta is not null and pelo_farol is distinct from 'sozinho'
          order by conferido_em desc nulls last, id`,
        [l.loja_id],
      );
      const recentes = aprendizadoRecente(
        conf.rows.map((c) => ({ etapas: c.leitura?.etapas ?? [], conferencia: conferenciaQueConta(c.resposta, outros) })),
        JANELA,
      );
      const porChave = new Map(Object.entries(recentes).map(([n, a]) => [chaveDoIngrediente(n), a]));
      naMetaAgora = comOsExemplos
        .filter((i) => {
          const j = juntos(i.nome)!;
          const a = porChave.get(chaveDoIngrediente(i.nome)) ?? { presente: 0, reconheceu: 0 };
          return naMeta({ exemplos: j.exemplos, meta: metaQueVale(j.metaSalva), ...a });
        })
        .map((i) => i.nome);
    }
    return {
      ...paraTela(l, loja.base, loja.invisiveis),
      gravacao: { id: l.gravacao_id, inicio: l.gravacao_inicio, fim: l.gravacao_fim, origem: l.gravacao_origem },
      etapas: etapas.map((e) => ({ ...e, quadroId: e.quadro !== null ? (quadroDe.get(e.quadro) ?? null) : null })),
      /** A conferência nova: um cartão por foto (as etapas com a mesma imagem juntas), na ordem da primeira etapa. */
      fotos: fotosDoLanche(etapas, shaDosQuadros(l.quadros)).map((f) => ({
        etapas: f.etapas,
        quadroId: f.quadro !== null ? (quadroDe.get(f.quadro) ?? null) : null,
      })),
      // um por família: as opções de "Qual lanche era?" são lanches que a bancada separa (o "Trio 16" do "Número 16"
      // fica em "Outro produto"). Até 4: as plausíveis das perguntas que separam as fichas estão entre elas.
      palpites: umPorFamilia(palpites).slice(0, 4),
      /** Nada do que a leitura viu bate com uma ficha: o Farol não tem palpite (e o lanche conta como não acertado). */
      semPalpite: palpiteQueVale(palpites) === null,
      resposta: l.resposta,
      /** Para "Outro produto": os produtos da loja que têm ficha. */
      produtos: (loja.base?.produtos ?? []).filter((p) => p.ficha && p.cozinha).map((p) => ({ id: p.id, nome: p.nome })),
      /** Para "Era outro": os ingredientes das fichas. */
      ingredientes: daBase.map((i) => i.nome),
      /**
       * Para o nome escrito à mão (o protótipo aprovado em 19/10/2026): onde cada ingrediente entra — os lanches cuja
       * ficha o leva e os de que ele é adicional —, para quem confere escolher entre os parecidos.
       */
      lanchesDoIngrediente: onde,
      /**
       * Os produtos que a bancada não separa (a mesma ficha vista de cima: o "Número 08" e o "Trio 08"), um grupo por
       * família. Para a sugestão pelo ingrediente que só um lanche tem (o protótipo aprovado em 06/11/2026): o Número e o
       * Trio contam como um lanche só.
       */
      familias,
      /** Está na fila para rever (`para-rever.ts`): o ingrediente que decide, o lanche e onde ele também é adicional. Nulo = não. */
      rever: motivoParaRever(l, onde, familias),
      /**
       * Os outros nomes (migration 053): a chave do nome que quem configura juntou a um ingrediente das fichas → o
       * ingrediente. Quem escrever o outro nome de novo na conferência ouve "é o 'Blend da casa' das fichas".
       */
      outrosNomes: Object.fromEntries(outros),
      naoSeVe: [...loja.invisiveis],
      /** B2: a cor de cada ingrediente no vídeo (o nome da ficha → a id da cor). Sem cor: o pão e o que não se vê. */
      cores: Object.fromEntries(daBase.flatMap((i) => {
        const c = cores.get(chaveDoIngrediente(i.nome));
        return c ? [[i.nome, c] as const] : [];
      })),
      /** B2: os ingredientes na meta — a conferência deixa de cobrar o passo deles e confere 1 em 20. */
      naMeta: naMetaAgora,
    };
  });

  app.get('/v1/treino/quadros/:id/imagem', async (req, resposta) => {
    const s = await quem(req, resposta);
    if (!s) return;
    const { id } = req.params as { id: string };
    if (!UUID.test(id)) return naoAchei(resposta, 'quadro não encontrado');
    const r = await pool.query(
      `select q.imagem, q.tipo
         from treino_quadro q
         join treino_lanche l on l.id = q.lanche_id
         join loja lo on lo.id = l.loja_id
        where q.id = $1 and lo.tenant_id = $2`,
      [id, s.tenantId],
    );
    if (r.rowCount === 0) return naoAchei(resposta, 'quadro não encontrado');
    return resposta
      .header('content-type', r.rows[0].tipo || 'image/jpeg')
      .header('x-content-type-options', 'nosniff')
      // o quadro de um id nunca muda; `private`: é imagem de dentro da loja
      .header('cache-control', 'private, max-age=86400, immutable')
      .send(r.rows[0].imagem);
  });

  // ───────────────────── a tela: conferir e pular ─────────────────────

  app.post('/v1/treino/lanches/:id/conferencia', async (req, resposta) => {
    const s = await quem(req, resposta);
    if (!s) return;
    const { id } = req.params as { id: string };
    if (!UUID.test(id)) return naoAchei(resposta, 'lanche não encontrado');

    const cliente = await pool.connect();
    try {
      await cliente.query('begin');
      const r = await cliente.query(
        `select l.id, l.loja_id, l.leitura, g.ponto_id,
                (select jsonb_agg(jsonb_build_object('n', q.n, 'sha256', q.sha256)) from treino_quadro q where q.lanche_id = l.id) as quadros
           from treino_lanche l
           join treino_gravacao g on g.id = l.gravacao_id
           join loja lo on lo.id = l.loja_id
          where l.id = $1 and lo.tenant_id = $2
            for update of l`,
        [id, s.tenantId],
      );
      const l = r.rows[0] as
        | { id: string; loja_id: string; leitura: { etapas: EtapaLida[] }; ponto_id: string | null; quadros: Array<{ n: number; sha256: string | null }> | null }
        | undefined;
      if (!l) {
        await cliente.query('rollback');
        return naoAchei(resposta, 'lanche não encontrado');
      }
      const loja = (await daLoja(cliente, s.tenantId, l.loja_id))!;
      // o mesmo caminho do treino automático (B3-4): `conferencia-do-lanche.ts`
      const gravada = await gravarConferencia(cliente, l, loja, req.body, s.usuarioId);
      if ('problema' in gravada) {
        await cliente.query('rollback');
        return invalido(resposta, gravada.problema);
      }
      await cliente.query('commit');
      req.log.info({ lanche: id, produto: gravada.produto, acertou: gravada.acertou, exemplos: gravada.exemplos, nada: gravada.nada, sugestaoVista: gravada.sugestaoVista?.lanche ?? null, por: s.usuarioId }, 'lanche de treino CONFERIDO');
      // `sugestaoVista`: o lanche que a sugestão dizia quando a resposta foi "Não era um lanche" (a tela diz "não volta")
      return { conferido: true, produto: gravada.produto, palpite: gravada.palpite, acertou: gravada.acertou, exemplos: gravada.exemplos, nada: gravada.nada, sugestaoVista: gravada.sugestaoVista?.lanche ?? null };
    } catch (e) {
      await cliente.query('rollback').catch(() => {});
      throw e;
    } finally {
      cliente.release();
    }
  });

  app.post('/v1/treino/lanches/:id/pular', async (req, resposta) => {
    const s = await quem(req, resposta);
    if (!s) return;
    const { id } = req.params as { id: string };
    if (!UUID.test(id)) return naoAchei(resposta, 'lanche não encontrado');
    const r = await pool.query(
      `update treino_lanche l set situacao = 'pulado'
         from loja lo
        where l.id = $1 and lo.id = l.loja_id and lo.tenant_id = $2 and l.situacao = 'conferir'
       returning l.id`,
      [id, s.tenantId],
    );
    if (r.rowCount === 1) return { pulado: true };
    // não pulou: ou não existe (para esta conta), ou já foi conferido, ou já estava pulado
    const ainda = await pool.query(
      `select l.situacao from treino_lanche l join loja lo on lo.id = l.loja_id where l.id = $1 and lo.tenant_id = $2`,
      [id, s.tenantId],
    );
    if (ainda.rowCount === 0) return naoAchei(resposta, 'lanche não encontrado');
    if (ainda.rows[0].situacao === 'pulado') return { pulado: true };
    return resposta.status(409).send({ erro: 'ja_conferido', mensagem: 'este lanche já foi conferido' });
  });

  // ───────────────────── a gravação de treino (fatia T3) ─────────────────────

  const soQuemConfigura = (s: Sessao, resposta: FastifyReply) => {
    // decisão 3 do dono (15/10/2026): criar, cancelar e apagar é de quem configura a loja
    if (podeConfigurar(s)) return true;
    resposta.status(403).send({ erro: 'sem_permissao', mensagem: 'quem cria, cancela e apaga a gravação de treino é quem configura a loja' });
    return false;
  };

  app.post('/v1/lojas/:id/treino/gravacoes', async (req, resposta) => {
    const s = await quem(req, resposta);
    if (!s || !soQuemConfigura(s, resposta)) return;
    const { id } = req.params as { id: string };
    if (!UUID.test(id)) return naoAchei(resposta, 'não existe essa loja');
    const lida = lerNovaGravacao(req.body, new Date());
    if ('problema' in lida) return invalido(resposta, lida.problema);

    const cliente = await pool.connect();
    try {
      await cliente.query('begin');
      // a loja travada: dois pedidos ao mesmo tempo não passam juntos pela conferência de horário
      const loja = await cliente.query('select id from loja where id = $1 and tenant_id = $2 for update', [id, s.tenantId]);
      if (loja.rowCount === 0) {
        await cliente.query('rollback');
        return naoAchei(resposta, 'não existe essa loja');
      }
      // e o quadro da bancada desenhado (uma área que não é a imagem inteira): é dele que a loja recorta a montagem.
      // 16/10/2026: a primeira gravação foi no canal 1, sem quadro, e a loja não tinha o que ler.
      const canal = await cliente.query<{ nome: string; tem_quadro: boolean }>(
        `select p.nome,
                exists (select 1 from zona z where z.ponto_id = p.id and not z.principal and z.excluida_em is null) as tem_quadro
           from ponto p join setor st on st.id = p.setor_id
          where p.id = $1 and st.loja_id = $2 and p.origem = 'dvr'`,
        [lida.pontoId, id],
      );
      if (canal.rowCount === 0) {
        await cliente.query('rollback');
        return invalido(resposta, 'este canal não é uma câmera do gravador desta loja');
      }
      if (!canal.rows[0]!.tem_quadro) {
        await cliente.query('rollback');
        return invalido(resposta, 'este canal não tem o quadro da bancada desenhado: desenhe a área da montagem em Canais, ou escolha o canal da bancada');
      }
      const junto = await cliente.query(
        `select 1 from treino_gravacao
          where loja_id = $1 and ponto_id = $2 and situacao not in ('cancelada', 'falhou') and inicio < $4 and fim > $3
          limit 1`,
        [id, lida.pontoId, lida.inicio.toISOString(), lida.fim.toISOString()],
      );
      if (junto.rowCount) {
        await cliente.query('rollback');
        return resposta.status(409).send({ erro: 'sobreposta', mensagem: 'já existe uma gravação de treino deste canal nesse horário' });
      }
      const nova = await cliente.query(
        `insert into treino_gravacao (loja_id, ponto_id, chave, inicio, fim, origem, situacao, criado_por)
         values ($1, $2, $3, $4, $5, $6, $7, $8)
         returning id, chave, situacao`,
        [id, lida.pontoId, `console-${randomUUID()}`, lida.inicio.toISOString(), lida.fim.toISOString(), lida.de, lida.de === 'gravador' ? 'fila' : 'programada', s.usuarioId],
      );
      await cliente.query('commit');
      req.log.info({ loja: id, gravacao: nova.rows[0].id, de: lida.de, por: s.usuarioId }, 'gravação de treino CRIADA');
      return resposta.status(201).send({ id: nova.rows[0].id, chave: nova.rows[0].chave, situacao: nova.rows[0].situacao });
    } catch (e) {
      await cliente.query('rollback').catch(() => {});
      throw e;
    } finally {
      cliente.release();
    }
  });

  app.post('/v1/treino/gravacoes/:id/cancelar', async (req, resposta) => {
    const s = await quem(req, resposta);
    if (!s || !soQuemConfigura(s, resposta)) return;
    const { id } = req.params as { id: string };
    if (!UUID.test(id)) return naoAchei(resposta, 'gravação não encontrada');
    // do protótipo: cancela-se o que ainda não começou a ser lido (programada ou na fila)
    const r = await pool.query(
      `update treino_gravacao g set situacao = 'cancelada'
         from loja l
        where g.id = $1 and l.id = g.loja_id and l.tenant_id = $2 and g.situacao in ('programada', 'fila')
       returning g.id`,
      [id, s.tenantId],
    );
    if (r.rowCount === 1) {
      req.log.info({ gravacao: id, por: s.usuarioId }, 'gravação de treino CANCELADA');
      return { cancelada: true };
    }
    const ainda = await pool.query(
      `select g.situacao from treino_gravacao g join loja l on l.id = g.loja_id where g.id = $1 and l.tenant_id = $2`,
      [id, s.tenantId],
    );
    if (ainda.rowCount === 0) return naoAchei(resposta, 'gravação não encontrada');
    if (ainda.rows[0].situacao === 'cancelada') return { cancelada: true };
    return resposta.status(409).send({ erro: 'nao_cancela', mensagem: 'esta gravação já começou a ser lida: não dá mais para cancelar' });
  });

  app.post('/v1/treino/gravacoes/:id/apagar-imagens', async (req, resposta) => {
    const s = await quem(req, resposta);
    if (!s || !soQuemConfigura(s, resposta)) return;
    const { id } = req.params as { id: string };
    if (!UUID.test(id)) return naoAchei(resposta, 'gravação não encontrada');
    const cliente = await pool.connect();
    try {
      await cliente.query('begin');
      const g = await cliente.query(
        `select g.situacao from treino_gravacao g join loja l on l.id = g.loja_id where g.id = $1 and l.tenant_id = $2 for update of g`,
        [id, s.tenantId],
      );
      if (g.rowCount === 0) {
        await cliente.query('rollback');
        return naoAchei(resposta, 'gravação não encontrada');
      }
      if (g.rows[0].situacao === 'apagada') {
        await cliente.query('rollback');
        return { apagada: true, quadros: 0 };
      }
      // do protótipo: apaga-se a gravação já conferida — pronta, sem lanche esperando conferência. O que o treino
      // automático tirou (B3-7, B3-8) já saiu sem as fotos e não volta: não segura a gravação
      const faltam = await cliente.query(
        `select count(*)::int as n from treino_lanche where gravacao_id = $1 and situacao <> 'conferido' and not ${TIRADO_PELO_FAROL('')}`,
        [id],
      );
      if (g.rows[0].situacao !== 'pronta' || faltam.rows[0].n > 0) {
        await cliente.query('rollback');
        return resposta.status(409).send({
          erro: 'falta_conferir',
          mensagem: g.rows[0].situacao !== 'pronta' ? 'esta gravação ainda não foi lida' : `ainda há ${faltam.rows[0].n === 1 ? '1 lanche' : `${faltam.rows[0].n} lanches`} para conferir nesta gravação`,
        });
      }
      // os quadros saem da nuvem; o que foi aprendido (os exemplos e os números) fica
      const saiu = await cliente.query(
        `delete from treino_quadro q using treino_lanche l where l.id = q.lanche_id and l.gravacao_id = $1`,
        [id],
      );
      await cliente.query(`update treino_gravacao set situacao = 'apagada', apagada_em = now() where id = $1`, [id]);
      await cliente.query('commit');
      req.log.info({ gravacao: id, quadros: saiu.rowCount, por: s.usuarioId }, 'gravação de treino: imagens APAGADAS');
      return { apagada: true, quadros: saiu.rowCount ?? 0 };
    } catch (e) {
      await cliente.query('rollback').catch(() => {});
      throw e;
    } finally {
      cliente.release();
    }
  });

  // ───────────────────── o computador da loja e a gravação ─────────────────────

  async function doAgente(req: FastifyRequest, resposta: FastifyReply) {
    try {
      return await autenticarAgente(pool, req.headers.authorization);
    } catch (e) {
      if (e instanceof ErroDeAuth) {
        req.log.warn({ motivo: e.motivo }, 'credencial recusada na gravação de treino');
        resposta.status(e.status).send({ erro: e.motivo, mensagem: e.message });
        return null;
      }
      throw e;
    }
  }

  // o que a loja tem de fazer: as gravações a ler, e as que ela já pode apagar do computador dela
  app.get('/v1/agentes/treino/gravacoes', async (req, resposta) => {
    const agente = await doAgente(req, resposta);
    if (!agente) return;
    const [fazer, apagar] = await Promise.all([
      pool.query(
        `select g.id, g.chave, g.ponto_id, p.canal, g.inicio, g.fim, g.origem, g.situacao
           from treino_gravacao g
           left join ponto p on p.id = g.ponto_id
          where g.loja_id = $1 and g.situacao in ('programada', 'fila', 'lendo')
          order by g.inicio
          limit 50`,
        [agente.lojaId],
      ),
      pool.query(
        `select g.chave from treino_gravacao g where g.loja_id = $1 and (${SQL_DO_QUE_A_LOJA_APAGA}) order by g.criado_em desc limit 200`,
        [agente.lojaId],
      ),
    ]);
    return {
      gravacoes: fazer.rows.map((g) => ({
        id: g.id,
        chave: g.chave,
        pontoId: g.ponto_id,
        canal: g.canal,
        inicio: g.inicio,
        fim: g.fim,
        origem: g.origem,
        situacao: g.situacao,
      })),
      apagar: apagar.rows.map((g) => g.chave as string),
    };
  });

  // as conferências da loja descendo para o computador dela (05/11/2026; `contratos/conferidos-da-loja.json`): o que
  // a leitura disse, o produto que a pessoa disse e a resposta, para a loja medir uma regra nova com os modelos dela
  // antes de ela entrar. Sem imagem (os quadros vão pelo sha256, o mesmo do exemplo na base) e sem quem conferiu. A
  // loja sai do token, nunca do pedido.
  app.get('/v1/agentes/treino/conferidos', async (req, resposta) => {
    const agente = await doAgente(req, resposta);
    if (!agente) return;
    const [lanches, naoSeVe] = await Promise.all([
      pool.query<{
        id: string;
        gravacao: string;
        chave: string;
        aberto_em: Date | null;
        fechou_em: Date | null;
        leitura: { etapas?: EtapaLida[]; pecas?: number; metades?: MetadeLida[] } | null;
        produto: string | null;
        palpite: string | null;
        acertou: boolean | null;
        conferido_em: Date | null;
        resposta: Conferencia;
        quadros: Array<{ n: number; sha256: string | null }> | null;
      }>(
        `select l.id, g.chave as gravacao, l.chave, l.aberto_em, l.fechou_em, l.leitura, l.produto, l.palpite, l.acertou,
                l.conferido_em, l.resposta,
                (select jsonb_agg(jsonb_build_object('n', q.n, 'sha256', q.sha256) order by q.n)
                   from treino_quadro q where q.lanche_id = l.id) as quadros
           from treino_lanche l
           join treino_gravacao g on g.id = l.gravacao_id
          where l.loja_id = $1 and l.situacao = 'conferido' and l.pelo_farol is distinct from 'sozinho'
          order by l.conferido_em desc nulls last, l.id
          limit $2`,
        [agente.lojaId, LIMITE_DOS_CONFERIDOS],
      ),
      // o que "não se vê de cima" (a conta da ficha deixa de fora): o mesmo da tela, pela chave do nome
      pool.query<{ nomes: string[] }>(
        `select coalesce(array_agg(lower(btrim(b.nome)) order by lower(btrim(b.nome))), '{}') as nomes
           from base_conhecimento b
          where b.loja_id = $1 and b.tipo = 'item' and not b.visivel`,
        [agente.lojaId],
      ),
    ]);
    return resposta.header('cache-control', 'no-store').send({
      limite: LIMITE_DOS_CONFERIDOS,
      naoSeVe: naoSeVe.rows[0]?.nomes ?? [],
      lanches: lanches.rows.map((l) => ({
        id: l.id,
        gravacao: l.gravacao,
        chave: l.chave,
        abertoEm: l.aberto_em,
        fechouEm: l.fechou_em,
        pecas: l.leitura?.pecas ?? null,
        etapas: l.leitura?.etapas ?? [],
        // a posição das metades (05/11/2026): vazia nos lanches que subiram antes dela
        metades: l.leitura?.metades ?? [],
        quadros: l.quadros ?? [],
        produto: l.produto,
        palpite: l.palpite,
        acertou: l.acertou,
        conferidoEm: l.conferido_em,
        resposta: l.resposta,
      })),
    });
  });

  app.post('/v1/agentes/treino/gravacoes/:id/andamento', async (req, resposta) => {
    const agente = await doAgente(req, resposta);
    if (!agente) return;
    const { id } = req.params as { id: string };
    if (!UUID.test(id)) return naoAchei(resposta, 'gravação não encontrada');
    const lido = lerAndamento(req.body);
    if ('problema' in lido) return invalido(resposta, lido.problema);
    const cliente = await pool.connect();
    try {
      await cliente.query('begin');
      const g = await cliente.query(`select situacao from treino_gravacao where id = $1 and loja_id = $2 for update`, [id, agente.lojaId]);
      if (g.rowCount === 0) {
        await cliente.query('rollback');
        return naoAchei(resposta, 'gravação não encontrada');
      }
      if (!aindaEDaLoja(g.rows[0].situacao)) {
        // cancelada no console (ou já encerrada): a loja para de ler
        await cliente.query('rollback');
        return resposta.status(409).send({ erro: 'encerrada', situacao: g.rows[0].situacao, mensagem: `esta gravação está ${g.rows[0].situacao}: pare de ler` });
      }
      await cliente.query(
        `update treino_gravacao
            set situacao = $2,
                progresso = coalesce($3, progresso),
                motivo = $4,
                lida_em = case when $2 = 'pronta' then now() else lida_em end
          where id = $1`,
        [id, lido.situacao, lido.progresso, lido.motivo],
      );
      await cliente.query('commit');
      if (lido.situacao !== 'lendo') req.log.info({ gravacao: id, situacao: lido.situacao, motivo: lido.motivo }, 'gravação de treino: a loja contou');
      return { situacao: lido.situacao };
    } catch (e) {
      await cliente.query('rollback').catch(() => {});
      throw e;
    } finally {
      cliente.release();
    }
  });

  // ───────────────────── as sugestões para as fichas (fatia T6) ─────────────────────

  // quem configura responde: "vou mudar a ficha" (sim) ou "fica como está" (não). O Farol não muda a ficha.
  app.post('/v1/lojas/:id/treino/sugestoes', async (req, resposta) => {
    const s = await quem(req, resposta);
    if (!s) return;
    if (!podeConfigurar(s)) return resposta.status(403).send({ erro: 'sem_permissao', mensagem: 'quem responde às sugestões é quem configura a loja' });
    const { id } = req.params as { id: string };
    if (!UUID.test(id)) return naoAchei(resposta, 'não existe essa loja');
    const corpo = (req.body ?? {}) as { chave?: unknown; decisao?: unknown; junto?: unknown };
    if (typeof corpo.chave !== 'string' || !corpo.chave || corpo.chave.length > 300) return invalido(resposta, 'chave: a sugestão respondida');
    if (!DECISOES.includes(corpo.decisao as DecisaoDaSugestao)) return invalido(resposta, `decisao: ${DECISOES.join(' ou ')}`);
    if (corpo.junto !== undefined && corpo.junto !== null && (typeof corpo.junto !== 'string' || !corpo.junto.trim() || corpo.junto.length > 200)) {
      return invalido(resposta, 'junto: o ingrediente das fichas');
    }
    const loja = await daLoja(pool, s.tenantId, id);
    if (!loja) return naoAchei(resposta, 'não existe essa loja');
    // a sugestão tem de existir AGORA, das conferências desta loja: não se responde ao que o Farol não sugeriu
    const sugestao = (await sugestoesDaLoja(id, loja.base)).agora.find((x) => x.chave === corpo.chave);
    if (!sugestao) return naoAchei(resposta, 'esta sugestão não existe mais: as conferências mudaram');
    // "É um ingrediente das fichas" (o protótipo aprovado em 19/10/2026): só para o nome fora das fichas, com o "sim".
    // O nome escrito vira um OUTRO NOME do ingrediente escolhido — que tem de estar nas fichas de hoje.
    let junto: string | null = null;
    if (typeof corpo.junto === 'string') {
      if (sugestao.tipo !== 'nome-fora' || corpo.decisao !== 'sim') return invalido(resposta, 'junto: só no "nome fora das fichas", com a resposta sim');
      const daFicha = ingredientesDaBase(loja.base).find((i) => chaveDoIngrediente(i.nome) === chaveDoIngrediente(corpo.junto as string));
      if (!daFicha) return invalido(resposta, 'junto: esse ingrediente não está nas fichas da loja');
      junto = daFicha.nome;
    }
    const cliente = await pool.connect();
    try {
      await cliente.query('begin');
      await cliente.query(
        `insert into treino_sugestao (loja_id, chave, decisao, resumo, decidido_por)
         values ($1, $2, $3, $4, $5)
         on conflict (loja_id, chave) do update
            set decisao = excluded.decisao, resumo = excluded.resumo, decidido_por = excluded.decidido_por, decidido_em = now()`,
        [id, sugestao.chave, corpo.decisao, JSON.stringify(sugestao), s.usuarioId],
      );
      if (junto) {
        await cliente.query(
          `insert into ingrediente_outro_nome (loja_id, chave, nome, ingrediente, criado_por)
           values ($1, $2, $3, $4, $5)
           on conflict (loja_id, chave) do update
              set nome = excluded.nome, ingrediente = excluded.ingrediente, criado_por = excluded.criado_por, criado_em = now()`,
          [id, chaveDoIngrediente(sugestao.ingrediente), sugestao.ingrediente, junto, s.usuarioId],
        );
      }
      await cliente.query('commit');
    } catch (e) {
      await cliente.query('rollback').catch(() => {});
      throw e;
    } finally {
      cliente.release();
    }
    req.log.info({ loja: id, sugestao: sugestao.chave, decisao: corpo.decisao, junto, por: s.usuarioId }, 'sugestão para as fichas RESPONDIDA');
    return { chave: sugestao.chave, decisao: corpo.decisao, junto };
  });

  // ───────────────────── o treino automático (B3, migration 067) ─────────────────────

  // o cartão do treino automático (o protótipo aprovado em 17/12/2026): ligado ou não, quem mudou, se a loja já tem o
  // pacote novo (perguntou quantos lanches mandar), o resumo da última noite e os números da regra
  app.get('/v1/lojas/:id/treino/automatico', async (req, resposta) => {
    const s = await quem(req, resposta);
    if (!s) return;
    const { id } = req.params as { id: string };
    if (!UUID.test(id)) return naoAchei(resposta, 'não existe essa loja');
    const r = await pool.query<{ ligado: boolean | null; mudou_em: Date | null; mudou_por: string | null; envio_perguntado_em: Date | null }>(
      `select t.ligado, t.mudou_em, u.nome as mudou_por, t.envio_perguntado_em
         from loja l
         left join treino_automatico t on t.loja_id = l.id
         left join usuario u on u.id = t.mudou_por
        where l.id = $1 and l.tenant_id = $2`,
      [id, s.tenantId],
    );
    const t = r.rows[0];
    if (!t) return naoAchei(resposta, 'não existe essa loja');
    return {
      ligado: t.ligado === true,
      mudouEm: t.mudou_em,
      mudouPor: t.mudou_por,
      /** O computador da loja já perguntou quantos lanches mandar (B3-2): o pacote novo chegou. Sem isto, não liga. */
      lojaPerguntou: t.envio_perguntado_em !== null,
      /** B3-9: quem liga e desliga é a diretoria. */
      podeLigar: ehDiretoria(s),
      /** A última noite com o treino automático. Nulo = nenhuma ainda. */
      noite: await resumoDaNoite(pool, id),
      /** Os números da regra (os mesmos que a API usa): a tela os escreve no cartão. */
      regra: {
        parteDaFicha: PARTE_DA_FICHA,
        notaSemDuvida: NOTA_SEM_DUVIDA,
        auditoriaUmEm: AUDITORIA_UM_EM,
        /** ERR-185: o pedido tem de ficar pronto até tantos segundos depois de o lanche fechar, e a chance de coincidência. */
        prontoAteS: TREINO_AUTOMATICO.prontoDepoisDoFimS,
        coincidencia: CHANCE_DE_COINCIDENCIA,
        amostraSemFila: TREINO_AUTOMATICO.amostraSemFila,
        diasParaConferir: TREINO_AUTOMATICO.diasParaConferir,
        porNoite: TREINO_AUTOMATICO.porNoiteLigado,
      },
    };
  });

  app.put('/v1/lojas/:id/treino/automatico', async (req, resposta) => {
    const s = await quem(req, resposta);
    if (!s) return;
    if (!ehDiretoria(s)) return resposta.status(403).send({ erro: 'so_diretoria', mensagem: 'só a diretoria liga e desliga o treino automático' });
    const { id } = req.params as { id: string };
    if (!UUID.test(id)) return naoAchei(resposta, 'não existe essa loja');
    const corpo = req.body as Record<string, unknown> | null;
    if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo) || Object.keys(corpo).some((k) => k !== 'ligado') || typeof corpo.ligado !== 'boolean') {
      return invalido(resposta, 'ligado: true ou false (e nada mais)');
    }
    const ligado = corpo.ligado;
    const r = await pool.query<{ ligado: boolean | null; envio_perguntado_em: Date | null }>(
      `select t.ligado, t.envio_perguntado_em from loja l left join treino_automatico t on t.loja_id = l.id where l.id = $1 and l.tenant_id = $2`,
      [id, s.tenantId],
    );
    const t = r.rows[0];
    if (!t) return naoAchei(resposta, 'não existe essa loja');
    // B3-2: sem o pacote novo, a loja segue mandando só a amostra — ligado, o Farol veria 20 de 180
    if (ligado && !t.envio_perguntado_em) {
      return resposta.status(409).send({ erro: 'loja_sem_pacote', mensagem: 'o computador da loja precisa do pacote novo antes de ligar o treino automático' });
    }
    // só o que muda grava (o "Ligado em" é de quando ligou): desligar o desligado não escreve nada, e dois cliques
    // juntos mudam uma vez (a condição está também na gravação)
    if ((t.ligado === true) === ligado) return { ligado };
    const mudou = await pool.query(
      `insert into treino_automatico (loja_id, ligado, mudou_em, mudou_por) values ($1, $2, now(), $3)
       on conflict (loja_id) do update set ligado = excluded.ligado, mudou_em = excluded.mudou_em, mudou_por = excluded.mudou_por
        where treino_automatico.ligado is distinct from excluded.ligado`,
      [id, ligado, s.usuarioId],
    );
    if (mudou.rowCount) req.log.info({ loja: id, ligado, por: s.usuarioId }, `treino automático ${ligado ? 'LIGADO' : 'DESLIGADO'}`);
    return { ligado };
  });

  // B3-2: quantos lanches a loja manda por noite, a cada volta do computador dela. Ligado: todos (até 200 por canal);
  // desligado: nulo — a loja segue com a conta dela (a pausa de hoje). A pergunta fica anotada: o cartão só deixa ligar
  // depois dela (o pacote novo chegou). A loja sai do token, nunca do pedido.
  app.get('/v1/agentes/treino/envio', async (req, resposta) => {
    const agente = await doAgente(req, resposta);
    if (!agente) return;
    const r = await pool.query<{ ligado: boolean }>(
      `insert into treino_automatico (loja_id, envio_perguntado_em) values ($1, now())
       on conflict (loja_id) do update set envio_perguntado_em = now()
       returning ligado`,
      [agente.lojaId],
    );
    const ligado = r.rows[0]?.ligado === true;
    return resposta.header('cache-control', 'no-store').send({ ligado, porNoite: ligado ? TREINO_AUTOMATICO.porNoiteLigado : null });
  });
}
