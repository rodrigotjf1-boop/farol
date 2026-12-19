// =====================================================================
// Gravar a conferência de um lanche: a da pessoa e a do Farol (B3)
// =====================================================================
// O caminho de `POST /v1/treino/lanches/:id/conferencia` (A21, fatia T4),
// numa função só: o treino automático (B3-4) grava pelo MESMO caminho —
// `lerConferencia` confere o corpo, o palpite e o acerto saem das fichas de
// hoje, e cada passo com nome das fichas vira um exemplo da base (com a
// imagem copiada do quadro do lanche). A diferença é quem conferiu:
//
//   • a PESSOA: `conferido_por` é ela. Se o Farol tinha confirmado sozinho, o
//     lanche passa a "revisto" — e volta a contar no acerto (B3-6);
//   • o FAROL: sem pessoa (`conferido_por` e `criado_por` nulos). Quem chama
//     marca `pelo_farol`.
//
// Roda dentro da transação de quem chama (o lanche já travado), tudo pelo
// `cliente` (V136).
// =====================================================================

import type pg from 'pg';

import { estudarFichas } from './estudo-das-fichas.js';
import type { Base } from './fichas.js';
import { ingredientesDaBase } from './ingredientes.js';
import { conferenciaQueConta, outrosNomesDaLoja } from './outros-nomes.js';
import { familiasDoEstudo, marcaDaSugestao, ondeCadaIngredienteEntra } from './para-rever.js';
import {
  acertouOPalpite,
  exemplosDaConferencia,
  exemplosDeNada,
  exemplosForaDasFichas,
  fotosDoLanche,
  lerConferencia,
  NOME_DO_NADA,
  palpiteQueVale,
  palpitesDoLanche,
  type EtapaLida,
} from './treino.js';

/** A imagem de cada quadro (n → sha256): as etapas com a MESMA imagem são uma foto só na conferência nova. */
export const shaDosQuadros = (quadros: Array<{ n: number; sha256: string | null }> | null): Map<number, string | null> =>
  new Map((quadros ?? []).map((q) => [q.n, q.sha256]));

/** O lanche a conferir, como a transação o leu (travado). */
export type LancheAConferir = {
  id: string;
  loja_id: string;
  leitura: { etapas: EtapaLida[] } | null;
  /** O canal da gravação: vai no exemplo. */
  ponto_id: string | null;
  quadros: Array<{ n: number; sha256: string | null }> | null;
};

/** As fichas da loja e o que "não se vê de cima". */
export type FichasDaLoja = { base: Base | null; invisiveis: Set<string> };

export type ConferenciaGravada = {
  produto: string | null;
  palpite: string | null;
  acertou: boolean;
  exemplos: number;
  nada: number;
  /** "Não era um lanche" com a sugestão de um lanche na tela: qual era. */
  sugestaoVista: ReturnType<typeof marcaDaSugestao>;
};

/**
 * Lê o corpo da conferência e grava: a resposta, o palpite e o acerto, e os exemplos da base (conferir de novo troca os
 * deste lanche). `por`: a pessoa, ou nulo = o Farol (o treino automático).
 */
export async function gravarConferencia(
  cliente: pg.PoolClient,
  l: LancheAConferir,
  loja: FichasDaLoja,
  corpo: unknown,
  por: string | null,
): Promise<ConferenciaGravada | { problema: string }> {
  const etapas = l.leitura?.etapas ?? [];
  // a conferência nova responde por foto: o agrupamento é o da API (o mesmo que a gaveta recebeu)
  const conferencia = lerConferencia(corpo, etapas, loja.base, fotosDoLanche(etapas, shaDosQuadros(l.quadros)));
  if ('problema' in conferencia) return conferencia;
  const estudo = estudarFichas(loja.base, loja.invisiveis);
  // sem nada visto da ficha, não há palpite: o lanche conta como não acertado (decisão do dono, 15/10/2026)
  const palpite = palpiteQueVale(palpitesDoLanche(etapas, loja.base, loja.invisiveis, estudo))?.produto ?? null;
  // o produto escolhido, ou outro da mesma família: a bancada não separa o "Trio 16" do "Número 16"
  const acertou = acertouOPalpite(estudo, conferencia.produto, palpite);
  // a fila para rever (`para-rever.ts`): "Não era um lanche" com a sugestão de um lanche na tela é decisão tomada —
  // a resposta guarda qual sugestão era, e o lanche não entra (nem volta) para a fila
  const sugestaoVista = marcaDaSugestao(etapas, conferencia, ondeCadaIngredienteEntra(loja.base), familiasDoEstudo(estudo, loja.base));
  // B3-6: a pessoa que confere de novo o que o Farol confirmou sozinho faz dele um "revisto" (volta a contar no acerto)
  await cliente.query(
    `update treino_lanche
        set situacao = 'conferido', resposta = $2, produto = $3, palpite = $4, acertou = $5, conferido_por = $6, conferido_em = now(),
            pelo_farol = case when $6::uuid is not null and pelo_farol = 'sozinho' then 'revisto' else pelo_farol end
      where id = $1`,
    [l.id, JSON.stringify(sugestaoVista ? { ...conferencia, sugestaoVista } : conferencia), conferencia.produto, palpite, acertou, por],
  );
  // os exemplos: conferir de novo troca os deste lanche. O outro nome ensina o ingrediente das fichas a que foi
  // juntado (migration 053); a conferência guardada fica como a pessoa escreveu
  await cliente.query(`delete from base_frame where lanche_id = $1 and origem = 'bancada'`, [l.id]);
  let exemplos = 0;
  const queConta = conferenciaQueConta(conferencia, await outrosNomesDaLoja(cliente, l.loja_id));
  const nasFichas = ingredientesDaBase(loja.base).map((i) => i.nome);
  // o nome escrito à mão que não está nas fichas guarda o exemplo à parte, com tipo 'fora' (migration 053): ele só
  // desce para a loja quando o nome vale (vira outro nome de um ingrediente das fichas, ou a ficha chega com ele)
  const paraGuardar = [
    ...exemplosDaConferencia(etapas, queConta, nasFichas).map((ex) => ({ ...ex, tipo: 'item' as const })),
    ...exemplosForaDasFichas(etapas, queConta, nasFichas).map((ex) => ({ ...ex, tipo: 'fora' as const })),
  ];
  for (const ex of paraGuardar) {
    const item = await cliente.query(
      `insert into base_conhecimento (loja_id, tipo, nome) values ($1, $3, $2)
       on conflict (loja_id, tipo, lower(btrim(nome))) do update set atualizado_em = now()
       returning id`,
      [l.loja_id, ex.nome, ex.tipo],
    );
    exemplos += await copiarQuadro(cliente, item.rows[0].id as string, l, ex, por);
  }
  // o "não era ingrediente" do lanche lido por passos vira exemplo do que NÃO é ingrediente (migration 054): o
  // juiz da loja aprende a separar o inox, o alumínio, a tampa da caixa e a mão
  let nada = 0;
  const deNada = exemplosDeNada(etapas, conferencia);
  if (deNada.length) {
    const item = await cliente.query(
      `insert into base_conhecimento (loja_id, tipo, nome) values ($1, 'nada', $2)
       on conflict (loja_id, tipo, lower(btrim(nome))) do update set atualizado_em = now()
       returning id`,
      [l.loja_id, NOME_DO_NADA],
    );
    for (const ex of deNada) nada += await copiarQuadro(cliente, item.rows[0].id as string, l, ex, por);
  }
  return { produto: conferencia.produto, palpite, acertou, exemplos, nada, sugestaoVista };
}

/** O exemplo da base: a imagem do quadro da etapa, copiada. A mesma imagem para o mesmo item, do mesmo lanche: uma vez só. */
async function copiarQuadro(
  cliente: pg.PoolClient,
  baseId: string,
  l: LancheAConferir,
  ex: { etapa: number; quadro: number },
  por: string | null,
): Promise<number> {
  const novo = await cliente.query(
    `insert into base_frame (base_id, origem, imagem, tipo, largura, altura, sha256, lanche_id, etapa, ponto_id, criado_por)
     select $1, 'bancada', q.imagem, q.tipo, q.largura, q.altura, q.sha256, $2, $3, $4, $5
       from treino_quadro q
      where q.lanche_id = $2 and q.n = $6
        and not exists (select 1 from base_frame b where b.base_id = $1 and b.lanche_id = $2 and b.sha256 = q.sha256)`,
    [baseId, l.id, ex.etapa, l.ponto_id, por, ex.quadro],
  );
  return novo.rowCount ?? 0;
}
