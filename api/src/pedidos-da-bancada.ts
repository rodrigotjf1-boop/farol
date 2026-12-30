// =====================================================================
// Os pedidos desta bancada (migration 069)
// =====================================================================
// A câmera filma UMA bancada, e a fila do Regem traz os pedidos de todas.
// A diretoria diz, por câmera, quais são montados ali: os KDS em que a
// bancada toca em "Pronto", em que dias da semana e, quando a cozinha
// divide a tela do KDS em pares e ímpares, de que lado (o protótipo de
// 23/12/2026, `mockups/farol-pedidos-da-bancada.html`, PB-1 a PB-9).
//
// Com a escolha, o treino automático compara o lanche só com os pedidos que
// ficaram prontos NESTA bancada por volta do fim dele, pela hora do "Pronto"
// do KDS escolhido — a do pedido só chega no último KDS do caminho (o
// despacho), minutos depois.
//
// Sem escolha, e no lanche cuja fila veio sem o caminho dos pedidos (a versão
// do Regem é anterior), vale a regra de antes: os pedidos da loja inteira.
// =====================================================================

import type pg from 'pg';

import { pedidosAbertos, pedidosComCaminho, type LeituraDaCozinha, type PedidoAberto } from './cozinha-guardada.js';
import { LADOS_DA_TELA, type KdsDaCozinha, type PassagemNoKds } from './fila-da-cozinha.js';
import { relogioDaLoja } from './horario.js';

export const LADOS_DA_ESCOLHA = ['todos', ...LADOS_DA_TELA] as const;

/** Um KDS desta bancada: os dias (1 = segunda … 7 = domingo) e, com a tela dele dividida, os pedidos de que lado. */
export type KdsDaBancada = { kdsId: string; nome: string; dias: number[]; lado: (typeof LADOS_DA_ESCOLHA)[number] };

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * A escolha como a tela manda: a lista inteira, um KDS por vez, cada um com ao menos um dia. Vazia = voltar a comparar com
 * todos os pedidos da loja (PB-7). O nome sai de `conhecidos` (os KDS que o Regem mandou e os que já estavam escolhidos), nunca
 * do pedido: o KDS que a loja não tem é recusado.
 */
export function lerEscolha(bruto: unknown, conhecidos: ReadonlyMap<string, string>): { escolha: KdsDaBancada[] } | { problema: string } {
  if (!Array.isArray(bruto)) return { problema: 'escolha: a lista dos KDS desta bancada' };
  const escolha: KdsDaBancada[] = [];
  for (const [i, k] of bruto.entries()) {
    const onde = `escolha[${i}]`;
    if (!ehObjeto(k) || Object.keys(k).some((c) => !['kdsId', 'dias', 'lado'].includes(c))) return { problema: `${onde}: kdsId, dias e lado (e nada mais)` };
    const nome = typeof k.kdsId === 'string' ? conhecidos.get(k.kdsId) : undefined;
    if (nome === undefined) return { problema: `${onde}: este KDS não é desta loja` };
    if (escolha.some((e) => e.kdsId === k.kdsId)) return { problema: `${onde}: o ${nome} está duas vezes` };
    const dias = Array.isArray(k.dias) ? k.dias : [];
    if (!dias.length || dias.some((d) => !Number.isInteger(d) || (d as number) < 1 || (d as number) > 7) || new Set(dias).size !== dias.length) {
      return { problema: `${onde}: escolha ao menos um dia do ${nome} (1 = segunda a 7 = domingo, sem repetir)` };
    }
    const lado = LADOS_DA_ESCOLHA.find((l) => l === k.lado);
    if (!lado) return { problema: `${onde}: lado é todos, par ou impar` };
    escolha.push({ kdsId: k.kdsId as string, nome, dias: [...(dias as number[])].sort((a, b) => a - b), lado });
  }
  return { escolha };
}

/** PB-5: o dia da semana da NOITE daquele instante (1 = segunda … 7 = domingo): ela vira às `viradaH`, no relógio da loja. */
export function diaDaNoite(em: Date, fuso: string, viradaH: number): number {
  return relogioDaLoja(new Date(em.getTime() - viradaH * 3_600_000), fuso).dia;
}

/** O pedido como a conta precisa. */
export type PedidoNosKds = { origem: string | null; prontoEm: string | null; kdsId: string | null; passagens: PassagemNoKds[] };

/** Onde o pedido ficou pronto, para esta bancada: aqui, ou na de ao lado (a tela dividida, do outro lado). Nulo = nenhuma das duas. */
export type ProntoNaBancada = { onde: 'aqui' | 'ao_lado'; em: string; kdsId: string; lado: PassagemNoKds['lado'] } | null;

/**
 * QUANDO o pedido ficou pronto nesta bancada, pelos KDS dela no dia (PB-2 a PB-4):
 *   1. a passagem pelo KDS escolhido — a hora de quem montou. Por dois deles, a do último: é quando o lanche saiu daqui. A que
 *      o despacho liberou no lugar do KDS não vale (a hora não é a de quem montou). Com a tela dividida, só a do lado
 *      escolhido; com a tela inteira (ou o lado que o Regem não disse), todas;
 *   2. sem passagem, o "pronto" do pedido que terminou no KDS escolhido;
 *   3. o pedido SEM KDS (o canal que a loja não separa em estações): ele aparece em todos os KDS do canal, e ninguém gravou qual
 *      o terminou. Conta como deste, se o KDS escolhido atende o canal dele e não manda para outro — o que manda sempre deixa
 *      passagem.
 */
export function prontoNaBancada(p: PedidoNosKds, doDia: readonly KdsDaBancada[], kds: ReadonlyMap<string, KdsDaCozinha>): ProntoNaBancada {
  let aoLado: ProntoNaBancada = null;
  for (const x of [...p.passagens].reverse()) {
    const e = doDia.find((k) => k.kdsId === x.kdsId);
    if (!e || x.forcado) continue;
    const passou = { em: x.prontoEm, kdsId: x.kdsId, lado: x.lado };
    if (e.lado === 'todos' || x.lado === null || x.lado === e.lado) return { onde: 'aqui', ...passou };
    aoLado ??= { onde: 'ao_lado', ...passou };
  }
  if (aoLado || p.prontoEm === null) return aoLado;
  const canal = p.origem === 'delivery' ? 'delivery' : 'balcao';
  const terminou = doDia.find((e) => {
    if (p.kdsId !== null) return e.kdsId === p.kdsId;
    const k = kds.get(e.kdsId);
    return !p.passagens.length && !!k && k.vaiPara === null && (k.canal === null || k.canal === canal);
  });
  return terminou ? { onde: 'aqui', em: p.prontoEm, kdsId: terminou.kdsId, lado: null } : null;
}

/** A escolha de uma câmera e o que é preciso para usá-la: os KDS da loja, pelo id, e o relógio dela. */
export type Bancada = { escolha: KdsDaBancada[]; kds: ReadonlyMap<string, KdsDaCozinha>; fuso: string };

/** A escolha desta câmera, guardada. Nulo = ninguém escolheu (ou voltaram a comparar com todos). */
export async function bancadaDaCamera(c: pg.Pool | pg.PoolClient, lojaId: string, pontoId: string): Promise<Bancada | null> {
  const r = await c.query<{ escolha: KdsDaBancada[]; kds: KdsDaCozinha[] | null; fuso: string }>(
    `select b.escolha, c.kds, l.timezone as fuso
       from bancada_da_camera b
       join loja l on l.id = b.loja_id
       left join cozinha_leitura c on c.loja_id = b.loja_id
      where b.ponto_id = $2 and b.loja_id = $1`,
    [lojaId, pontoId],
  );
  const b = r.rows[0];
  if (!b?.escolha.length) return null;
  return { escolha: b.escolha, kds: new Map((b.kds ?? []).map((k) => [k.id, k])), fuso: b.fuso };
}

// ───────────────────── a escolha, na tela ─────────────────────

/** A câmera com a escolha dela. `mudouEm` nulo = ninguém escolheu ainda. */
export type CameraDaBancada = {
  pontoId: string;
  nome: string;
  canal: number | null;
  escolha: KdsDaBancada[];
  mudouEm: string | null;
  mudouPor: string | null;
};

/** Um KDS como a gaveta mostra, com quantos pedidos ficaram prontos nele. */
export type KdsNaTela = { id: string; nome: string; ativo: boolean; naUltimaNoite: number; nosUltimosDias: number };

/** De quantos dias são os pedidos da contagem ("nenhum pedido nos últimos 7 dias"). */
export const DIAS_DA_CONTAGEM = 7;

/**
 * Os KDS para a gaveta: os que o Regem mandou e, no fim, os da escolha que ele não manda mais (como desligados). A contagem é a
 * da regra (`prontoNaBancada`, com todos os dias e os dois lados): o que a tela conta é o que o treino vai comparar. "A última
 * noite" é a última que terminou; no primeiro dia, a de agora.
 */
export function kdsNaTela(
  kds: readonly KdsDaCozinha[],
  escolhidos: readonly KdsDaBancada[],
  pedidos: ReadonlyArray<PedidoNosKds & { noite: string }>,
  noiteDeAgora: string,
): KdsNaTela[] {
  const porId = new Map(kds.map((k) => [k.id, k]));
  const ultima = pedidos.reduce<string | null>((m, p) => (p.noite < noiteDeAgora && (m === null || p.noite > m) ? p.noite : m), null) ?? noiteDeAgora;
  const naLista: KdsNaTela[] = kds.map((k) => {
    const so = [{ kdsId: k.id, nome: k.nome, dias: [1, 2, 3, 4, 5, 6, 7], lado: 'todos' as const }];
    const dele = pedidos.filter((p) => prontoNaBancada(p, so, porId) !== null);
    return { id: k.id, nome: k.nome, ativo: k.ativo, naUltimaNoite: dele.filter((p) => p.noite === ultima).length, nosUltimosDias: dele.length };
  });
  for (const e of escolhidos) {
    if (!naLista.some((k) => k.id === e.kdsId)) naLista.push({ id: e.kdsId, nome: e.nome, ativo: false, naUltimaNoite: 0, nosUltimosDias: 0 });
  }
  return naLista;
}

/** O que o cartão e a gaveta mostram. `kds` nulo = o Regem ainda não mandou a lista de KDS desta loja. */
export type EstadoDaBancada = { kds: KdsNaTela[] | null; ladoChega: boolean; cameras: CameraDaBancada[] };

const CAMERA = `select p.id as ponto_id, p.nome, p.canal, coalesce(b.escolha, '[]'::jsonb) as escolha, b.mudou_em, u.nome as mudou_por
   from ponto p
   join setor s on s.id = p.setor_id
   left join bancada_da_camera b on b.ponto_id = p.id and b.loja_id = s.loja_id
   left join usuario u on u.id = b.mudou_por`;
type LinhaDaCamera = { ponto_id: string; nome: string; canal: number | null; escolha: KdsDaBancada[]; mudou_em: Date | null; mudou_por: string | null };
const camera = (c: LinhaDaCamera): CameraDaBancada => ({
  pontoId: c.ponto_id,
  nome: c.nome,
  canal: c.canal,
  escolha: c.escolha,
  mudouEm: c.mudou_em ? c.mudou_em.toISOString() : null,
  mudouPor: c.mudou_por,
});

/** O estado da escolha de uma loja: as câmeras que mandam lanche (ou que já têm escolha), os KDS e se o lado já chega. */
export async function estadoDaBancada(pool: pg.Pool, lojaId: string, fuso: string, viradaH: number): Promise<EstadoDaBancada> {
  const [cameras, leitura, pedidos] = await Promise.all([
    pool.query<LinhaDaCamera>(
      `${CAMERA}
        where s.loja_id = $1
          and (b.ponto_id is not null or exists (select 1 from treino_gravacao g where g.loja_id = $1 and g.ponto_id = p.id))
        order by p.canal nulls last, p.nome, p.id`,
      [lojaId],
    ),
    pool.query<{ kds: KdsDaCozinha[] | null; lado_chega: boolean; noite: string }>(
      `select (select kds from cozinha_leitura where loja_id = $1) as kds,
              exists (select 1 from pedido_da_cozinha where loja_id = $1 and passagens @? '$[*] ? (@.lado != null)') as lado_chega,
              to_char((now() at time zone $2) - make_interval(hours => $3), 'YYYY-MM-DD') as noite`,
      [lojaId, fuso, viradaH],
    ),
    pool.query<{ origem: string | null; pronto_em: Date | null; kds_id: string | null; passagens: PassagemNoKds[]; noite: string }>(
      `select origem, pronto_em, kds_id, passagens, to_char((entrou_em at time zone $2) - make_interval(hours => $3), 'YYYY-MM-DD') as noite
         from pedido_da_cozinha
        where loja_id = $1 and entrou_em >= now() - make_interval(days => $4) and passagens is not null`,
      [lojaId, fuso, viradaH, DIAS_DA_CONTAGEM],
    ),
  ]);
  const l = leitura.rows[0]!;
  const dasCameras = cameras.rows.map(camera);
  return {
    kds: l.kds && kdsNaTela(
      l.kds,
      dasCameras.flatMap((c) => c.escolha),
      pedidos.rows.map((p) => ({ origem: p.origem, prontoEm: p.pronto_em ? p.pronto_em.toISOString() : null, kdsId: p.kds_id, passagens: p.passagens, noite: p.noite })),
      l.noite,
    ),
    ladoChega: l.lado_chega,
    cameras: dasCameras,
  };
}

export type EscolhaSalva = { camera: CameraDaBancada; mudou: boolean } | { problema: string } | { mudouNoMeio: CameraDaBancada } | null;

/**
 * Guarda a escolha de uma câmera (nulo = a câmera não é desta loja). `vista` é o `mudouEm` que a tela tinha lido: se alguém
 * mudou no meio, nada é gravado e a resposta traz a escolha de agora. A mesma escolha de novo não escreve nada (o "Escolhido
 * por" é de quem mudou). Vale para os lanches que chegarem depois; o que já foi confirmado não muda (PB-9).
 */
export async function salvarEscolha(
  pool: pg.Pool,
  l: { lojaId: string; pontoId: string; escolha: unknown; vista: string | null; usuarioId: string },
): Promise<EscolhaSalva> {
  const cliente = await pool.connect();
  let gravou = false;
  try {
    await cliente.query('begin');
    // a câmera travada primeiro, e a escolha lida só depois: quem espera a vez enxerga o que o outro gravou
    const dela = await cliente.query('select p.id from ponto p join setor s on s.id = p.setor_id where p.id = $1 and s.loja_id = $2 for update of p', [l.pontoId, l.lojaId]);
    if (!dela.rowCount) return null;
    const ler = async () => camera((await cliente.query<LinhaDaCamera>(`${CAMERA} where p.id = $1`, [l.pontoId])).rows[0]!);
    const antes = await ler();
    const kds = (await cliente.query<{ kds: KdsDaCozinha[] | null }>('select kds from cozinha_leitura where loja_id = $1', [l.lojaId])).rows[0]?.kds ?? [];
    const lida = lerEscolha(l.escolha, new Map([...antes.escolha.map((k): [string, string] => [k.kdsId, k.nome]), ...kds.map((k): [string, string] => [k.id, k.nome])]));
    if ('problema' in lida) return lida;
    if (antes.mudouEm !== l.vista) return { mudouNoMeio: antes };
    const igual = (a: KdsDaBancada[]) => JSON.stringify(a.map((k) => [k.kdsId, k.dias, k.lado]).sort());
    if (igual(antes.escolha) === igual(lida.escolha)) return { camera: antes, mudou: false };
    await cliente.query(
      `insert into bancada_da_camera (ponto_id, loja_id, escolha, mudou_em, mudou_por)
       values ($1, $2, $3, date_trunc('milliseconds', clock_timestamp()), $4)
       on conflict (ponto_id) do update
          set loja_id = excluded.loja_id, escolha = excluded.escolha, mudou_por = excluded.mudou_por,
              mudou_em = greatest(excluded.mudou_em, bancada_da_camera.mudou_em + interval '1 millisecond')`,
      [l.pontoId, l.lojaId, JSON.stringify(lida.escolha), l.usuarioId],
    );
    const agora = await ler();
    await cliente.query('commit');
    gravou = true;
    return { camera: agora, mudou: true };
  } finally {
    if (!gravou) await cliente.query('rollback').catch(() => {});
    cliente.release();
  }
}

// ───────────────────── a lista de quem confere (PB-8) ─────────────────────

/** Até quantos segundos do fim do lanche o pedido pronto nesta bancada entra na lista de quem confere. */
export const PERTO_DO_FIM_S = 90;

/** O pedido que ficou pronto nesta bancada (ou na de ao lado) por volta do fim do lanche: tantos segundos depois (ou antes: < 0). */
export type ProntoPerto = { pedido: PedidoAberto; onde: 'aqui' | 'ao_lado'; segundos: number; lado: PassagemNoKds['lado'] };

export type PedidosDoLanche = {
  em: string;
  fechouEm: string;
  leitura: LeituraDaCozinha;
  /** Os abertos no começo do lanche, na ordem de entrada: a lista de sempre. */
  pedidos: PedidoAberto[];
  /** Nulo = a câmera não tem escolha, ou o Regem não disse o caminho dos pedidos: a tela segue com a lista de sempre. */
  prontos: ProntoPerto[] | null;
};

/**
 * Os pedidos de um lanche para a gaveta de quem confere: os que ficaram prontos nesta bancada por volta do fim dele — o mais
 * perto primeiro, e os da bancada ao lado no fim — e, como sempre, os abertos no começo. Nada vem escolhido só pela hora.
 */
export async function pedidosDoLanche(
  pool: pg.Pool,
  lojaId: string,
  l: { pontoId: string | null; comecou: Date; fechou: Date; entradaDepoisDoComecoS: number; horas: number; viradaH: number },
): Promise<PedidosDoLanche> {
  const emVolta = (instante: Date, s: number) => new Date(instante.getTime() + s * 1000);
  const [abertos, bancada] = await Promise.all([pedidosAbertos(pool, lojaId, l.comecou), l.pontoId ? bancadaDaCamera(pool, lojaId, l.pontoId) : null]);
  let prontos: ProntoPerto[] | null = null;
  if (bancada) {
    const doDia = bancada.escolha.filter((k) => k.dias.includes(diaDaNoite(l.comecou, bancada.fuso, l.viradaH)));
    const naFila = await pedidosComCaminho(pool, lojaId, {
      entrouDe: emVolta(l.comecou, -l.horas * 3600),
      entrouAte: emVolta(l.comecou, l.entradaDepoisDoComecoS),
      naoSaiuAntesDe: emVolta(l.fechou, -PERTO_DO_FIM_S),
    });
    if (naFila.every((x) => x.caminho)) {
      prontos = naFila
        .flatMap((x): ProntoPerto[] => {
          const p = prontoNaBancada(x.caminho!, doDia, bancada.kds);
          const segundos = p && Math.round((Date.parse(p.em) - l.fechou.getTime()) / 1000);
          return p && segundos !== null && Math.abs(segundos) <= PERTO_DO_FIM_S ? [{ pedido: x.pedido, onde: p.onde, segundos, lado: p.lado }] : [];
        })
        .sort((a, b) => Number(a.onde === 'ao_lado') - Number(b.onde === 'ao_lado') || Math.abs(a.segundos) - Math.abs(b.segundos) || a.segundos - b.segundos);
    }
  }
  return { em: l.comecou.toISOString(), fechouEm: l.fechou.toISOString(), leitura: abertos.leitura, pedidos: abertos.pedidos, prontos };
}
