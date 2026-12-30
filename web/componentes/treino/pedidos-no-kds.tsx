'use client';

// =====================================================================
// Os pedidos abertos no KDS quando o lanche começou (B1, BA-8)
// =====================================================================
// O protótipo aprovado pelo dono em 17/12/2026 (`mockups/farol-bancada-pintada.html`,
// "Gaveta do lanche"): ao lado do vídeo pintado, o que estava aberto na
// cozinha do Regem na hora em que o lanche começou, do que a nuvem guardou da
// fila (`GET /v1/lojas/:id/cozinha/abertos`). O pedido que bate com o que o
// Farol viu fica em destaque, com o porquê; o que não bate diz o que não
// bateu. O Farol não escolhe quando dois batem (BA-10) nem quando nenhum
// bate: "É este" fica com quem confere.
//
// Sem a fila para aquele horário (a loja sem o Regem, ou a nuvem ainda não
// guardava), a conferência continua pela ficha, como antes.
//
// Desde 30/12/2026 (`mockups/farol-pedidos-da-bancada.html`, PB-8): com a
// escolha da bancada, a lista começa pelos pedidos que ficaram PRONTOS nesta
// bancada mais perto do fim do lanche, com o tempo escrito ("pronto 8 s
// depois"); os outros ficam em "Ver os outros". Sem nenhum pronto aqui por
// volta do fim, volta a lista dos abertos, com o aviso.
// =====================================================================

import { Check, Info, RefreshCw, TriangleAlert } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

import { dataNaLoja, horaNaLoja, numero } from '@/componentes/formatos';
import { Botao } from '@/componentes/ui/botao';
import { AJUDA, ROTULO } from '@/componentes/ui/campo';
import { Alerta, Chip, Ossos } from '@/componentes/ui/pecas';
import type { PedidosAbertosNoKds, PedidosDoLanche, ProntoPerto } from '@/lib/api';

import { tempoAteOPronto } from './escolha-da-bancada';
import { ehDaBancada, type ListaDaBancada, type ResultadoNaBancada } from './lista-da-bancada';
import {
  lista,
  nomeFalado,
  type Alvo,
  type Comparacao,
  type EscolhaNoKds,
  type ItemAvaliado,
  type PedidoAvaliado,
  type ResultadoDoKds,
  type Visto,
  type Vocabulario,
} from './regra-da-bancada';

export type KdsNaTela =
  | { estado: 'sem-hora' }
  | { estado: 'carregando' }
  | { estado: 'erro'; mensagem: string }
  | { estado: 'pronto'; r: PedidosDoLanche };

/** A fila que a nuvem guardou vale para o horário do lanche: ela já guardava antes dele. */
export function filaValeParaOHorario(r: PedidosAbertosNoKds): boolean {
  const desde = r.leitura.guardandoDesde;
  return !!desde && Date.parse(desde) <= Date.parse(r.em);
}

/** "Numero 13 do TRIO 13 (pedido 49)". */
export function textoDoAlvo(a: Alvo): string {
  return `${a.produto}${a.doItem ? ` do ${a.doItem}` : ''}${a.pedido?.numero != null ? ` (pedido ${a.pedido.numero})` : ''}`;
}

const EXTENSO = ['nenhum', 'um', 'Dois', 'Três', 'Quatro', 'Cinco'];
const quantos = (n: number) => EXTENSO[n] ?? String(n);

const MOTIVO_DO_DESFECHO: Partial<Record<NonNullable<PedidosAbertosNoKds['leitura']['desfecho']>, string>> = {
  sem_regem: 'não achou a loja ligada ao Regem',
  sem_escopo: 'o Regem não liberou a fila da cozinha para o Farol',
  falhou: 'não deu certo: o Regem não respondeu',
};

export function PedidosNoKds({
  id,
  fuso,
  em,
  kds,
  resultado,
  lista,
  fechouAs,
  escolha,
  vistos,
  v,
  pertoPelasFichas,
  aoEscolher,
  aoTentarDeNovo,
}: {
  id: string;
  fuso: string;
  em: string | null;
  kds: KdsNaTela;
  resultado: ResultadoDoKds | ResultadoNaBancada | null;
  /** A lista pela bancada (PB-8). Nula = sem escolha da bancada, ou o Regem não disse o caminho: a lista de sempre. */
  lista: ListaDaBancada | null;
  /** A hora em que o lanche fechou, com os segundos, no relógio da loja. */
  fechouAs: string | null;
  escolha: EscolhaNoKds;
  vistos: Visto[];
  v: Vocabulario;
  /** Sem a fila: os lanches das fichas mais perto do que o Farol viu. */
  pertoPelasFichas: Array<{ lanche: string; c: Comparacao }>;
  aoEscolher: (e: EscolhaNoKds) => void;
  aoTentarDeNovo: () => void;
}) {
  const hora = em ? horaNaLoja(em, fuso) : null;
  const pelaBancada = ehDaBancada(resultado) && !!lista?.aqui.length;
  return (
    <section className="flex min-w-0 flex-col gap-2.5" aria-labelledby={`${id}-kds`} data-pedidos-no-kds={pelaBancada ? 'bancada' : 'abertos'}>
      <h3 id={`${id}-kds`} className="font-display text-[17px] font-extrabold uppercase leading-tight tracking-[.04em]">
        {pelaBancada ? 'Pedidos prontos nesta bancada' : hora ? `Pedidos abertos no KDS às ${hora}` : 'Pedidos abertos no KDS'}
      </h3>
      <Corpo
        id={id}
        fuso={fuso}
        hora={hora}
        kds={kds}
        resultado={resultado}
        lista={lista}
        fechouAs={fechouAs}
        escolha={escolha}
        vistos={vistos}
        v={v}
        pertoPelasFichas={pertoPelasFichas}
        aoEscolher={aoEscolher}
        aoTentarDeNovo={aoTentarDeNovo}
      />
    </section>
  );
}

function Corpo({
  id,
  fuso,
  hora,
  kds,
  resultado,
  lista,
  fechouAs,
  escolha,
  vistos,
  v,
  pertoPelasFichas,
  aoEscolher,
  aoTentarDeNovo,
}: {
  id: string;
  fuso: string;
  hora: string | null;
  kds: KdsNaTela;
  resultado: ResultadoDoKds | ResultadoNaBancada | null;
  lista: ListaDaBancada | null;
  fechouAs: string | null;
  escolha: EscolhaNoKds;
  vistos: Visto[];
  v: Vocabulario;
  pertoPelasFichas: Array<{ lanche: string; c: Comparacao }>;
  aoEscolher: (e: EscolhaNoKds) => void;
  aoTentarDeNovo: () => void;
}) {
  if (kds.estado === 'sem-hora') {
    return (
      <Alerta icone={Info}>
        <b className="font-semibold text-farol-tinta">Este lanche não tem a hora em que começou.</b> Sem ela, não dá para ver o que estava aberto no KDS: a
        conferência continua pela ficha.
      </Alerta>
    );
  }
  if (kds.estado === 'carregando') {
    return (
      <div aria-busy="true">
        <Ossos alturas={[18, 86, 86]} />
        <p className="sr-only" role="status">
          Lendo os pedidos abertos no KDS.
        </p>
      </div>
    );
  }
  if (kds.estado === 'erro') {
    return (
      <div className="flex flex-col gap-2">
        <Alerta tom="critico" icone={TriangleAlert} papel="alert">
          <b className="font-semibold">Não consegui ler os pedidos abertos no KDS.</b> {kds.mensagem}
        </Alerta>
        <div>
          <Botao mini onClick={aoTentarDeNovo}>
            <RefreshCw className="h-[15px] w-[15px]" aria-hidden />
            Tentar de novo
          </Botao>
        </div>
      </div>
    );
  }

  const r = kds.r;
  const desfecho = r.leitura.desfecho ? MOTIVO_DO_DESFECHO[r.leitura.desfecho] : undefined;
  // a última tentativa de ler a fila (a de agora, não a do horário do lanche) que não deu certo: por quê, e quando foi a
  // última que deu certo (`lidaEm` só anda com a leitura que deu certo; a API não diz a hora da tentativa)
  const notaDaLeitura = desfecho ? (
    <p className={AJUDA} data-nota-da-leitura>
      A última tentativa de ler a fila {desfecho}.
      {r.leitura.lidaEm ? ` A última leitura que deu certo foi em ${dataNaLoja(r.leitura.lidaEm, fuso)} às ${horaNaLoja(r.leitura.lidaEm, fuso)}.` : ''}
    </p>
  ) : null;

  if (!resultado) {
    // sem a fila para este horário: a loja sem o Regem, ou a nuvem ainda não guardava
    const desde = r.leitura.guardandoDesde;
    return (
      <div className="flex flex-col gap-2.5" data-sem-fila>
        {!r.leitura.ligada && !desde ? (
          <Alerta icone={Info}>
            <b className="font-semibold text-farol-tinta">Esta loja não está ligada ao Regem.</b> Sem a fila da cozinha, a conferência continua pela ficha,
            como antes.
          </Alerta>
        ) : (
          <Alerta tom="atencao" icone={TriangleAlert}>
            <b className="font-semibold">A fila do Regem não chegou para este horário.</b>{' '}
            {desde
              ? `A nuvem guarda a fila desta loja desde ${dataNaLoja(desde, fuso)} às ${horaNaLoja(desde, fuso)}, depois deste lanche.`
              : 'A nuvem ainda não guardou nenhuma leitura da fila desta loja.'}{' '}
            A conferência continua pela ficha, como antes.
          </Alerta>
        )}
        {notaDaLeitura}
        {vistos.length > 0 && pertoPelasFichas.length > 0 && (
          <>
            <p className={AJUDA}>Pelas fichas, os mais perto do que o Farol viu:</p>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {pertoPelasFichas.map((p) => (
                <li key={p.lanche} className="flex flex-col gap-1 rounded-[14px] border border-dashed border-farol-borda-forte px-3 py-2.5">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <span className="break-words font-display text-[17px] font-extrabold uppercase leading-tight tracking-[.03em]">{p.lanche}</span>
                    <Chip>pela ficha</Chip>
                  </div>
                  <p className="text-[12.5px] leading-snug text-farol-suave">{diferencaPelaFicha(v, p.c)}</p>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    );
  }

  if (ehDaBancada(resultado) && lista?.aqui.length) {
    return (
      <PelaBancada
        id={id}
        fuso={fuso}
        r={resultado}
        lista={lista}
        fechouAs={fechouAs}
        ligada={r.leitura.ligada}
        nota={notaDaLeitura}
        escolha={escolha}
        vistos={vistos}
        v={v}
        aoEscolher={aoEscolher}
      />
    );
  }

  const n = r.pedidos.length;
  const escolher = resultado.paresQueBatem !== 1 || resultado.manual;
  // com a escolha da bancada, nenhum pedido ficou pronto aqui por volta do fim do lanche: a lista dos abertos, com o porquê
  const nenhumPronto =
    lista && !lista.aqui.length ? (
      <Alerta icone={Info}>
        <b className="font-semibold text-farol-tinta">Nenhum pedido ficou pronto nesta bancada por volta das {fechouAs ?? 'hora em que ele fechou'}.</b>{' '}
        Pode ser de um pedido com mais lanches, que só fica pronto no último, ou da bancada ao lado. Estes estavam abertos quando ele começou.
      </Alerta>
    ) : null;
  const pedidoUnico = resultado.mesmoPedido ? resultado.avaliados.find((a) => a.bate)?.pedido.numero : null;
  let topo: ReactNode;
  if (n === 0) {
    topo = (
      <Alerta icone={Info}>
        <b className="font-semibold text-farol-tinta">Nenhum pedido estava aberto no KDS{hora ? ` às ${hora}` : ''}.</b> É o que a nuvem guardou da fila do
        Regem. Se era um lanche, escolha qual abaixo.
      </Alerta>
    );
  } else if (resultado.paresQueBatem > 1) {
    topo = (
      <Alerta tom="atencao" icone={TriangleAlert}>
        <b className="font-semibold">
          {resultado.mesmoPedido
            ? `${quantos(resultado.paresQueBatem)} lanches ${pedidoUnico != null ? `do pedido ${pedidoUnico} ` : 'do mesmo pedido '}batem com o que o Farol viu.`
            : `${quantos(resultado.pedidosQueBatem)} pedidos batem com o que o Farol viu.`}
        </b>{' '}
        Ele não escolhe: diga qual era.
      </Alerta>
    );
  } else if (resultado.paresQueBatem === 0) {
    topo = (
      <Alerta icone={Info}>
        <b className="font-semibold text-farol-tinta">Nenhum pedido aberto bate.</b> O Farol não escolhe: escolha o pedido na lista ou corrija um passo.
      </Alerta>
    );
  } else {
    topo = (
      <p className={AJUDA}>
        Da fila da cozinha do Regem: o que estava aberto quando o lanche começou.{resultado.manual ? '' : ` Bate 1 de ${n}.`}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-2.5" data-com-fila>
      {nenhumPronto}
      {topo}
      {!r.leitura.ligada && <p className={AJUDA}>A loja não está ligada ao Regem agora: estes são os pedidos que a nuvem guardou antes.</p>}
      {notaDaLeitura}
      {n > 0 && (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {resultado.avaliados.map((a) => (
            <CartaoDoPedido
              key={a.pedido.id}
              id={`${id}-pd-${a.pedido.id}`}
              fuso={fuso}
              a={a}
              resultado={resultado}
              escolha={escolha}
              escolher={escolher}
              vistos={vistos}
              v={v}
              aoEscolher={aoEscolher}
            />
          ))}
        </ul>
      )}
      {resultado.paresQueBatem === 0 && <ForaDaLista id={id} escolha={escolha} v={v} aoEscolher={aoEscolher} />}
    </div>
  );
}

/** "Era um lanche fora desta lista": o produto, quando nenhum pedido bate. */
function ForaDaLista({ id, escolha, v, aoEscolher }: { id: string; escolha: EscolhaNoKds; v: Vocabulario; aoEscolher: (e: EscolhaNoKds) => void }) {
  if (!v.lanches.length) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${id}-fora`} className={ROTULO}>
        Era um lanche fora desta lista
      </label>
      <select
        id={`${id}-fora`}
        className="entrada"
        value={escolha && 'fora' in escolha ? escolha.fora : ''}
        onChange={(e) => aoEscolher(e.target.value ? { fora: e.target.value } : null)}
        data-fora-da-lista
      >
        <option value="">Escolha o produto…</option>
        {v.lanches.map((l) => (
          <option key={l} value={l}>
            {l}
          </option>
        ))}
      </select>
    </div>
  );
}

/** "par: da bancada ao lado" — o pedido que ficou pronto do outro lado da tela dividida. */
function doOutroLado(p: ProntoPerto): string {
  return `${p.lado === 'par' ? 'par' : p.lado === 'impar' ? 'ímpar' : 'do outro lado'}: da bancada ao lado`;
}

/**
 * A lista pela bancada (PB-8): os prontos aqui, do mais perto para o mais longe do fim do lanche, com o tempo escrito; o
 * destaque é o que bate com o que o Farol viu. Os outros (os da bancada ao lado e os abertos no começo) ficam em "Ver os
 * outros" — abertos de saída quando nenhum pronto aqui bate.
 */
function PelaBancada({
  id,
  fuso,
  r,
  lista,
  fechouAs,
  ligada,
  nota,
  escolha,
  vistos,
  v,
  aoEscolher,
}: {
  id: string;
  fuso: string;
  r: ResultadoNaBancada;
  lista: ListaDaBancada;
  fechouAs: string | null;
  ligada: boolean;
  nota: ReactNode;
  escolha: EscolhaNoKds;
  vistos: Visto[];
  v: Vocabulario;
  aoEscolher: (e: EscolhaNoKds) => void;
}) {
  // "Ver os outros": nulo = como a lista abriu (aberto só quando nenhum pronto aqui bate); volta a isso a cada lanche
  const [verOutros, setVerOutros] = useState<boolean | null>(null);
  useEffect(() => setVerOutros(null), [lista]);
  const outrosAbertos = verOutros ?? r.paresQueBatem === 0;
  const escolher = r.paresQueBatem !== 1 || r.manual;
  const aqui = new Map(lista.aqui.map((p) => [p.pedido.id, p]));
  const aoLado = new Map(lista.outros.flatMap((o) => (o.pronto ? [[o.pedido.id, o.pronto] as const] : [])));
  const pedidoUnico = r.mesmoPedido ? r.avaliados.find((a) => a.bate)?.pedido.numero : null;

  let topo: ReactNode = null;
  if (r.paresQueBatem > 1) {
    topo = (
      <Alerta tom="atencao" icone={TriangleAlert}>
        <b className="font-semibold">
          {r.mesmoPedido
            ? `${quantos(r.paresQueBatem)} lanches ${pedidoUnico != null ? `do pedido ${pedidoUnico} ` : 'do mesmo pedido '}batem com o que o Farol viu.`
            : `${quantos(r.pedidosQueBatem)} pedidos batem com o que o Farol viu.`}
        </b>{' '}
        Ele não escolhe: diga qual era.
      </Alerta>
    );
  } else if (r.paresQueBatem === 0) {
    topo = (
      <Alerta icone={Info}>
        <b className="font-semibold text-farol-tinta">Nenhum pedido pronto nesta bancada bate.</b> O Farol não escolhe: escolha o pedido aqui ou nos outros,
        ou corrija um passo.
      </Alerta>
    );
  }

  return (
    <div className="flex flex-col gap-2.5" data-com-fila data-pela-bancada>
      <p className={AJUDA}>
        Do mais perto para o mais longe {fechouAs ? `das ${fechouAs}, a hora em que este lanche fechou` : 'da hora em que este lanche fechou'}.
      </p>
      {topo}
      {!ligada && <p className={AJUDA}>A loja não está ligada ao Regem agora: estes são os pedidos que a nuvem guardou antes.</p>}
      {nota}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {r.avaliados.map((a, i) => (
          <CartaoDoPedido
            key={a.pedido.id}
            id={`${id}-pd-${a.pedido.id}`}
            fuso={fuso}
            a={a}
            resultado={r}
            escolha={escolha}
            escolher={escolher}
            vistos={vistos}
            v={v}
            aoEscolher={aoEscolher}
            quando={aqui.has(a.pedido.id) ? tempoAteOPronto(aqui.get(a.pedido.id)!.segundos) : undefined}
            marcas={i === 0 ? <Chip tom="atencao">o mais perto do fim do lanche</Chip> : null}
          />
        ))}
      </ul>
      {r.outros.length > 0 && (
        <>
          <div>
            <Botao mini aria-expanded={outrosAbertos} aria-controls={`${id}-outros`} onClick={() => setVerOutros(!outrosAbertos)} data-ver-outros>
              {outrosAbertos ? 'Esconder os outros pedidos' : `Ver os outros ${numero(r.outros.length)} ${r.outros.length === 1 ? 'pedido' : 'pedidos'}`}
            </Botao>
          </div>
          {/* a classe decide, não só o `hidden`: o `flex` do Tailwind passa por cima do [hidden] do navegador (a conferência de 30/12 pegou) */}
          <ul id={`${id}-outros`} hidden={!outrosAbertos} className={`m-0 list-none flex-col gap-2 p-0 ${outrosAbertos ? 'flex' : 'hidden'}`} data-outros-pedidos>
            {r.outros.map((a) => {
              const p = aoLado.get(a.pedido.id);
              return (
                <CartaoDoPedido
                  key={a.pedido.id}
                  id={`${id}-po-${a.pedido.id}`}
                  fuso={fuso}
                  a={a}
                  resultado={r}
                  escolha={escolha}
                  escolher={escolher}
                  vistos={vistos}
                  v={v}
                  aoEscolher={aoEscolher}
                  quando={p ? tempoAteOPronto(p.segundos) : undefined}
                  marcas={p ? <Chip tom="vazado">{doOutroLado(p)}</Chip> : null}
                  simples
                />
              );
            })}
          </ul>
        </>
      )}
      {r.paresQueBatem === 0 && <ForaDaLista id={id} escolha={escolha} v={v} aoEscolher={aoEscolher} />}
    </div>
  );
}

/** "falta bacon (pode ter sido "sem bacon"); sobra ovo (pode ter sido adicional)". */
function diferencaPelaFicha(v: Vocabulario, c: Comparacao): string {
  if (c.bate) return 'bate com a ficha';
  const partes: string[] = [];
  if (c.falta.length) {
    const nomes = c.falta.map((k) => nomeFalado(v, k));
    partes.push(`falta ${lista(nomes)}${nomes.length === 1 ? ` (pode ter sido “sem ${nomes[0]}”)` : ''}`);
  }
  if (c.sobra.length) {
    const nomes = c.sobra.map((s) => nomeFalado(v, s.k, s.nome));
    partes.push(`sobra ${lista(nomes)}${nomes.length === 1 ? ' (pode ter sido adicional)' : ''}`);
  }
  return partes.join('; ');
}

const ehLanche = (x: ItemAvaliado) => !x.item.removido && !!x.produto;

function CartaoDoPedido({
  id,
  fuso,
  a,
  resultado,
  escolha,
  escolher,
  vistos,
  v,
  aoEscolher,
  quando,
  marcas = null,
  simples = false,
}: {
  id: string;
  fuso: string;
  a: PedidoAvaliado;
  resultado: ResultadoDoKds;
  escolha: EscolhaNoKds;
  escolher: boolean;
  vistos: Visto[];
  v: Vocabulario;
  aoEscolher: (e: EscolhaNoKds) => void;
  /** No lugar de "entrou 21:12": "pronto 8 s depois" (a lista pela bancada). */
  quando?: string;
  /** Os selos embaixo do número ("o mais perto do fim do lanche", "par: da bancada ao lado"). */
  marcas?: ReactNode;
  /** O pedido fora da conta do "quantos batem" (os outros da lista pela bancada): o porquê sem comparar com os vizinhos. */
  simples?: boolean;
}) {
  const p = a.pedido;
  const escolhaDaqui = escolha && 'pedidoId' in escolha && escolha.pedidoId === p.id ? escolha : null;
  const escolhido = !!escolhaDaqui && resultado.manual;
  const lanches = a.itens.filter(ehLanche);
  // o pedido com mais de um lanche: "É este" em cada lanche (BA-10 — o Numero 10 e o 01 no mesmo pedido)
  const porItem = lanches.length > 1;
  const titulo = p.numero != null ? `Pedido ${p.numero}` : 'Pedido sem número';
  const borda = escolhido
    ? 'border-2 border-farol-marca bg-farol-painel'
    : a.bate
      ? 'border-2 border-farol-ok bg-farol-ok-leve'
      : 'border border-dashed border-farol-borda-forte';
  return (
    <li className={`flex min-w-0 flex-col gap-1.5 rounded-[14px] px-3 py-2.5 ${borda}`} data-pedido={p.numero ?? p.id} data-bate={a.bate || undefined}>
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="font-display text-[17px] font-extrabold uppercase leading-tight tracking-[.03em]">{titulo}</span>
        <span className={`font-mono text-xs ${quando ? 'font-semibold text-farol-tinta' : 'text-farol-suave'}`} data-quando>
          {quando ?? `entrou ${horaNaLoja(p.entrouEm, fuso)}`}
        </span>
        <span className="ml-auto">{a.bate ? <Chip tom="ok">bate</Chip> : <Chip>não bate</Chip>}</span>
      </div>
      {marcas && <div className="flex min-w-0 flex-wrap gap-1.5">{marcas}</div>}
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {a.itens.map((x) => (
          <LinhaDoItem
            key={x.item.id ?? `${p.id}-${x.indice}`}
            x={x}
            v={v}
            bate={a.bate}
            acao={
              escolher && porItem && ehLanche(x) ? (
                <Botao
                  mini
                  aria-pressed={!!escolhaDaqui && escolhaDaqui.item === x.indice}
                  aria-label={`É o ${x.item.descricao} do ${titulo.toLowerCase()}`}
                  onClick={() => aoEscolher(escolhaDaqui?.item === x.indice ? null : { pedidoId: p.id, item: x.indice })}
                  data-e-este
                >
                  {escolhaDaqui?.item === x.indice ? (
                    <>
                      <Check className="h-[15px] w-[15px]" aria-hidden />
                      Escolhido
                    </>
                  ) : (
                    'É este'
                  )}
                </Botao>
              ) : null
            }
          />
        ))}
      </ul>
      <p className={`text-[12.5px] leading-snug ${a.bate ? 'text-farol-tinta' : 'text-farol-suave'}`} data-porque>
        {a.bate ? porqueBate(a, resultado, vistos, v, simples) : `não bate: ${porqueNao(a, v)}`}
      </p>
      {escolher && !porItem && lanches.length === 1 && (
        <div className="flex flex-wrap gap-2">
          <Botao
            mini
            aria-pressed={!!escolhaDaqui}
            aria-label={`É o ${titulo.toLowerCase()}`}
            onClick={() => aoEscolher(escolhaDaqui ? null : { pedidoId: p.id, item: null })}
            data-e-este
          >
            {escolhaDaqui ? (
              <>
                <Check className="h-[15px] w-[15px]" aria-hidden />
                Escolhido
              </>
            ) : (
              'É este'
            )}
          </Botao>
        </div>
      )}
    </li>
  );
}

function LinhaDoItem({ x, v, bate, acao }: { x: ItemAvaliado; v: Vocabulario; bate: boolean; acao: ReactNode }) {
  const it = x.item;
  const nome = `${it.quantidade > 1 ? `${it.quantidade}× ` : ''}${it.descricao}${it.variacao ? ` · ${it.variacao}` : ''}`;
  const tira = it.escolhas.filter((e) => e.tipo === 'remover');
  const poe = it.escolhas.filter((e) => e.tipo === 'adicionar');
  return (
    <li className="flex flex-wrap items-center gap-x-2 gap-y-1" data-item>
      {it.removido ? (
        <s className="break-words text-farol-suave">{nome}</s>
      ) : (
        <span className={`break-words ${bate ? 'font-semibold' : 'font-medium text-farol-suave'}`}>{nome}</span>
      )}
      {x.lanche && x.produto && x.lanche !== x.produto && <span className="text-xs text-farol-suave">lanche: {x.lanche}</span>}
      {tira.map((e, j) => (
        <Chip key={`t${j}`} tom="critico" quebra>
          sem {e.nome.replace(/^\s*(?:sem|tirar|retirar)\s+/i, '').toLocaleLowerCase('pt-BR')}
        </Chip>
      ))}
      {poe.map((e, j) => (
        <Chip key={`p${j}`} tom="atencao" quebra>
          + {e.vezes > 1 ? `${e.vezes}× ` : ''}
          {e.nome.toLocaleLowerCase('pt-BR')}
        </Chip>
      ))}
      {it.removido && <Chip tom="vazado">tirado do pedido</Chip>}
      {!it.removido && !x.produto && <Chip tom="vazado">sem ficha</Chip>}
      {it.observacao && <span className="basis-full break-words text-xs text-farol-suave">obs.: {it.observacao}</span>}
      {acao}
    </li>
  );
}

function porqueBate(a: PedidoAvaliado, r: ResultadoDoKds, vistos: Visto[], v: Vocabulario, simples = false): string {
  const x = a.batem[0]!;
  const produto = x.lanche && x.produto && x.lanche !== x.produto ? `${x.lanche} do ${x.produto}` : (x.produto ?? x.item.descricao);
  const viu = lista(vistos.map((y) => nomeFalado(v, y.opcoes[0]!, y.nome)));
  if (r.paresQueBatem !== 1 || simples) return `bate: ${produto} — ${viu}`;
  // o que só este pedido tem, entre os abertos (o porquê do destaque)
  const outros = new Set<string>();
  for (const b of r.avaliados) if (b !== a) for (const y of b.itens) for (const k of y.esperado) outros.add(k);
  const unicos = vistos.filter((y) => !y.opcoes.some((o) => outros.has(o))).map((y) => nomeFalado(v, y.opcoes[0]!, y.nome));
  // pela bancada, os vizinhos são os prontos aqui por volta do fim do lanche; senão, os abertos no começo
  const vizinhos = ehDaBancada(r) ? 'nenhum outro pedido perto bate' : 'nenhum outro pedido aberto bate';
  return `bate: ${produto} — ${viu}; ${unicos.length ? `só este pedido tem ${lista(unicos)}` : vizinhos}`;
}

function porqueNao(a: PedidoAvaliado, v: Vocabulario): string {
  const partesDoPedido = a.itens
    .filter((x) => !x.item.removido)
    .map((x) => {
      if (!x.c) return `${x.item.descricao} não tem ficha na base`;
      const partes: string[] = [];
      const pedeSem = x.c.sobra.filter((s) => x.sem.includes(s.k)).map((s) => nomeFalado(v, s.k, s.nome));
      const naoLeva = x.c.sobra.filter((s) => !x.sem.includes(s.k)).map((s) => nomeFalado(v, s.k, s.nome));
      if (pedeSem.length) partes.push(`pede sem ${lista(pedeSem)}, e o Farol viu ${lista(pedeSem)}`);
      if (naoLeva.length) partes.push(`não leva ${lista(naoLeva, 'nem')}`);
      if (x.c.falta.length) {
        const falta = x.c.falta.map((k) => nomeFalado(v, k));
        partes.push(`leva ${lista(falta)}, que não ${falta.length > 1 ? 'apareceram' : 'apareceu'}`);
      }
      return `${x.item.descricao} ${partes.join('; ')}`;
    });
  return partesDoPedido.length ? partesDoPedido.join(' · ') : 'o pedido não tem lanche';
}
