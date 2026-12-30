'use client';

// =====================================================================
// Os pedidos desta bancada — o bloco no cartão do treino automático e a gaveta
// =====================================================================
// O protótipo aprovado pelo dono em 30/12/2026 (`mockups/farol-pedidos-da-bancada.html`,
// "No treino automático" e "A gaveta"), com as decisões PB-1 a PB-9:
//
//   • o bloco fica DENTRO do cartão "Treino automático" (PB-1), também com o
//     treino desligado: a lista de quem confere usa a mesma escolha;
//   • a escolha é por KDS, com os dias de cada um e, com a tela dividida, o
//     lado (PB-2, PB-3); a noite que passa da meia-noite conta no dia em que
//     começou (PB-5);
//   • só a diretoria muda; os outros veem (PB-6). Sem escolha, nada muda (PB-7);
//   • vale para os lanches que chegarem depois de salvar (PB-9).
//
// A API: `GET` e `PUT /v1/lojas/:id/treino/bancada` (`contratos/pedidos-da-bancada.json`).
// =====================================================================

import { Info, Pencil, RefreshCw, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useState, type KeyboardEvent } from 'react';

import { dataNaLoja, frase, horaNaLoja, numero, plural } from '@/componentes/formatos';
import { useAvisar } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { AJUDA, ROTULO } from '@/componentes/ui/campo';
import { Alerta, Chip } from '@/componentes/ui/pecas';
import { Gaveta } from '@/componentes/ui/sobreposto';
import { ErroDaApi, treinoApi, type BancadaDoTreino, type CameraDaBancada, type KdsDaBancada, type KdsDaLoja, type LadoDaBancada } from '@/lib/api';

import { chaveDaEscolha, DIAS, LADOS, resumoDaEscolha, TODOS_OS_DIAS, type LinhaDoResumo } from './escolha-da-bancada';

export type BancadaNaTela = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | { estado: 'pronto'; b: BancadaDoTreino };

/** A escolha das câmeras desta loja, lida da API, com "ler de novo". */
export function useBancadaDoTreino(lojaId: string) {
  const [bancada, setBancada] = useState<BancadaNaTela>({ estado: 'carregando' });
  const [vez, setVez] = useState(0);
  useEffect(() => {
    let vivo = true;
    treinoApi
      .bancada(lojaId)
      .then((b) => vivo && setBancada({ estado: 'pronto', b }))
      .catch((e) => vivo && setBancada({ estado: 'erro', mensagem: frase(e instanceof ErroDaApi ? e.message : 'não consegui falar com o servidor') }));
    return () => {
      vivo = false;
    };
  }, [lojaId, vez]);
  const lerDeNovo = useCallback(() => {
    setBancada({ estado: 'carregando' });
    setVez((v) => v + 1);
  }, []);
  return { bancada, lerDeNovo };
}

/** Alguma câmera desta loja já tem a escolha: o cartão escreve a regra "desta bancada". */
export function temEscolha(bancada: BancadaNaTela): boolean {
  return bancada.estado === 'pronto' && bancada.b.cameras.some((c) => c.escolha.length > 0);
}

/** O resumo da escolha, uma linha por frase. */
export function Resumo({ linhas }: { linhas: LinhaDoResumo[] }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0" data-resumo-da-bancada>
      {linhas.map((l, i) => (
        <li key={i} className="max-w-[78ch]">
          <b className="font-bold">{l.quando}:</b> {l.texto}
        </li>
      ))}
    </ul>
  );
}

const MOLDURA = 'flex min-w-0 flex-col gap-2.5 rounded-[14px] border border-farol-borda-forte bg-farol-painel-2 px-3.5 py-3';

/** O bloco "Pedidos desta bancada" dentro do cartão do treino automático: um por câmera que manda lanche. */
export function PedidosDaBancada({ lojaId, fuso, bancada, aoTentarDeNovo }: { lojaId: string; fuso: string; bancada: BancadaNaTela; aoTentarDeNovo: () => void }) {
  if (bancada.estado === 'carregando') {
    return (
      <div className={MOLDURA} aria-busy="true" role="group" aria-label="Pedidos desta bancada" data-bancada="carregando">
        <span className="osso block h-5 w-[min(220px,60%)]" />
        <span className="osso block h-4 w-[90%]" />
        <span className="osso block h-4 w-[70%]" />
      </div>
    );
  }
  if (bancada.estado === 'erro') {
    return (
      <div className={MOLDURA} role="group" aria-label="Pedidos desta bancada" data-bancada="erro">
        <Titulo />
        <Alerta tom="critico" icone={TriangleAlert} papel="alert">
          <b className="font-semibold">Não consegui ler a escolha desta bancada.</b> {bancada.mensagem}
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
  const b = bancada.b;
  // sem câmera que mande lanche, não há bancada a escolher
  if (!b.cameras.length) return null;
  return (
    <>
      {b.cameras.map((c) => (
        <BlocoDaCamera key={c.pontoId} lojaId={lojaId} fuso={fuso} b={b} camera={c} variasCameras={b.cameras.length > 1} aoSalvar={aoTentarDeNovo} />
      ))}
    </>
  );
}

function Titulo({ id, camera }: { id?: string; camera?: string | null }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
      <h4 id={id} className="font-display text-[17px] font-extrabold uppercase leading-tight tracking-[.04em]">
        Pedidos desta bancada
      </h4>
      {camera && <span className="text-xs text-farol-suave">{camera}</span>}
    </div>
  );
}

const nomeDaCamera = (c: CameraDaBancada) => `${c.canal !== null ? `canal ${c.canal} · ` : ''}${c.nome}`;

/** Os KDS da gaveta: os da loja e, sem a lista do Regem, os da escolha (como desligados). */
function kdsDaGaveta(b: BancadaDoTreino, camera: CameraDaBancada): KdsDaLoja[] {
  return b.kds ?? camera.escolha.map((e) => ({ id: e.kdsId, nome: e.nome, ativo: false, naUltimaNoite: 0, nosUltimosDias: 0 }));
}

function BlocoDaCamera({
  lojaId,
  fuso,
  b,
  camera,
  variasCameras,
  aoSalvar,
}: {
  lojaId: string;
  fuso: string;
  b: BancadaDoTreino;
  camera: CameraDaBancada;
  variasCameras: boolean;
  aoSalvar: () => void;
}) {
  const id = useId();
  const [aberta, setAberta] = useState(false);
  const ordem = useMemo(() => (b.kds ?? []).map((k) => k.id), [b.kds]);
  const escolhida = camera.escolha.length > 0;
  const titulo = <Titulo id={`${id}-t`} camera={variasCameras ? nomeDaCamera(camera) : null} />;
  const gaveta = aberta && (
    <GavetaDaBancada
      lojaId={lojaId}
      camera={camera}
      kds={kdsDaGaveta(b, camera)}
      podeMudar={b.podeMudar}
      viradaH={b.regra.viradaDaNoiteH}
      aoFechar={() => setAberta(false)}
      aoSalvar={() => {
        setAberta(false);
        aoSalvar();
      }}
    />
  );

  // o Regem ainda não mandou a lista de KDS: não há o que escolher
  if (!escolhida && b.kds === null) {
    return (
      <div className={MOLDURA} role="group" aria-labelledby={`${id}-t`} data-bancada="sem-kds">
        {titulo}
        <p id={`${id}-semkds`}>O Regem ainda não mandou a lista de KDS desta loja. Ela vem junto da fila da cozinha, na próxima leitura com a loja aberta.</p>
        {b.podeMudar && (
          <div>
            <Botao variante="primario" disabled aria-describedby={`${id}-semkds`}>
              Escolher os pedidos
            </Botao>
          </div>
        )}
      </div>
    );
  }

  if (!escolhida) {
    return (
      <div className={MOLDURA} role="group" aria-labelledby={`${id}-t`} data-bancada="sem-escolha">
        {titulo}
        <Alerta tom="atencao" icone={TriangleAlert}>
          <b className="font-semibold">O Farol ainda não sabe quais pedidos são montados aqui.</b> Ele compara cada lanche com todos os pedidos da loja,
          também os das outras bancadas.
        </Alerta>
        {b.podeMudar ? (
          <div>
            <Botao variante="primario" aria-haspopup="dialog" onClick={() => setAberta(true)} data-escolher-bancada>
              Escolher os pedidos
            </Botao>
          </div>
        ) : (
          <p className={AJUDA}>Só a diretoria escolhe os pedidos desta bancada.</p>
        )}
        {gaveta}
      </div>
    );
  }

  // a escolha pede um lado, e nenhum pedido guardado veio com ele: o Regem da loja ainda não manda
  const comLado = camera.escolha.filter((k) => k.lado !== 'todos');
  return (
    <div className={MOLDURA} role="group" aria-labelledby={`${id}-t`} data-bancada="escolhida">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">{titulo}</div>
        <Botao mini aria-haspopup="dialog" onClick={() => setAberta(true)} data-mudar-bancada>
          {b.podeMudar && <Pencil className="h-[15px] w-[15px]" aria-hidden />}
          {b.podeMudar ? 'Mudar' : 'Ver'}
        </Botao>
      </div>
      <Resumo linhas={resumoDaEscolha(camera.escolha, ordem)} />
      {comLado.length > 0 && !b.ladoChega && (
        <Alerta icone={Info}>
          Ainda não chegou nenhum pedido com o lado da tela dividida: falta atualizar o Regem da loja. Até lá, contam todos os pedidos{' '}
          {comLado.length === 1 ? `do ${comLado[0]!.nome}` : `dos KDS ${comLado.map((k) => k.nome).join(', ')}`}.
        </Alerta>
      )}
      {camera.mudouEm && (
        <p className={AJUDA}>
          Escolhido{camera.mudouPor ? ` por ${camera.mudouPor}` : ''} em {dataNaLoja(camera.mudouEm, fuso)} às {horaNaLoja(camera.mudouEm, fuso)}.
        </p>
      )}
      {gaveta}
    </div>
  );
}

// ───────────────────────── a gaveta ─────────────────────────

type Rascunho = Record<string, { dias: number[]; lado: LadoDaBancada }>;

const rascunhoDe = (escolha: readonly KdsDaBancada[]): Rascunho => Object.fromEntries(escolha.map((k) => [k.kdsId, { dias: [...k.dias], lado: k.lado }]));

function escolhaDoRascunho(r: Rascunho, kds: readonly KdsDaLoja[]): KdsDaBancada[] {
  // na ordem da lista da loja, com o nome que o Regem deu
  return kds.filter((k) => r[k.id]).map((k) => ({ kdsId: k.id, nome: k.nome, dias: [...r[k.id]!.dias].sort((a, b) => a - b), lado: r[k.id]!.lado }));
}

function contaDoKds(k: KdsDaLoja): string {
  if (!k.ativo) return 'desligado no Regem';
  if (k.naUltimaNoite > 0) return `${plural(k.naUltimaNoite, 'pedido', 'pedidos')} na última noite`;
  if (k.nosUltimosDias > 0) return `${plural(k.nosUltimosDias, 'pedido', 'pedidos')} nos últimos 7 dias`;
  return 'nenhum pedido nos últimos 7 dias';
}

function GavetaDaBancada({
  lojaId,
  camera,
  kds,
  podeMudar,
  viradaH,
  aoFechar,
  aoSalvar,
}: {
  lojaId: string;
  camera: CameraDaBancada;
  kds: KdsDaLoja[];
  podeMudar: boolean;
  viradaH: number;
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  const avisar = useAvisar();
  const id = useId();
  // o que está guardado (muda se outra pessoa salvou no meio) e o que a pessoa está mexendo
  const [base, setBase] = useState(camera);
  const [rascunho, setRascunho] = useState<Rascunho>(() => rascunhoDe(camera.escolha));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [mudouNoMeio, setMudouNoMeio] = useState(false);

  // os KDS que existem: os da loja e os da escolha guardada que a lista não traz
  const todos = useMemo(() => {
    const lista = [...kds];
    for (const e of base.escolha) if (!lista.some((k) => k.id === e.kdsId)) lista.push({ id: e.kdsId, nome: e.nome, ativo: false, naUltimaNoite: 0, nosUltimosDias: 0 });
    return lista;
  }, [kds, base.escolha]);
  const ordem = todos.map((k) => k.id);
  // os que têm pedido ou estão marcados; os outros (também o desligado sem marca) ficam recolhidos no fim
  // (o desligado conta os pedidos que teria recebido — o que atende os dois canais conta os sem KDS —, mas não monta nenhum)
  const emUso = todos.filter((k) => (k.ativo && k.nosUltimosDias > 0) || rascunho[k.id]);
  const parados = todos.filter((k) => !emUso.includes(k));
  const escolha = escolhaDoRascunho(rascunho, todos);
  const semDia = escolha.some((k) => !k.dias.length);
  const mudou = chaveDaEscolha(escolha) !== chaveDaEscolha(base.escolha);
  const linhas = resumoDaEscolha(escolha, ordem);

  async function salvar() {
    setSalvando(true);
    setErro(null);
    try {
      const r = await treinoApi.salvarBancada(
        lojaId,
        base.pontoId,
        escolha.map(({ kdsId, dias, lado }) => ({ kdsId, dias, lado })),
        base.mudouEm,
      );
      avisar(
        r.camera.escolha.length
          ? 'Escolha salva. Vale para os lanches que chegarem a partir de agora.'
          : 'Salvo sem nenhum KDS: o Farol volta a comparar cada lanche com todos os pedidos da loja.',
      );
      aoSalvar();
    } catch (e) {
      if (e instanceof ErroDaApi && e.codigo === 'mudou_no_meio') {
        // nada foi gravado: lê a escolha de agora e deixa a pessoa decidir com ela à vista
        try {
          const agora = (await treinoApi.bancada(lojaId)).cameras.find((c) => c.pontoId === base.pontoId);
          if (agora) setBase(agora);
          setMudouNoMeio(true);
        } catch (e2) {
          setErro(frase(e2 instanceof ErroDaApi ? e2.message : 'não consegui falar com o servidor'));
        }
      } else {
        setErro(frase(e instanceof ErroDaApi ? e.message : 'não consegui falar com o servidor'));
      }
    } finally {
      setSalvando(false);
    }
  }

  const marcar = (k: KdsDaLoja, sim: boolean) =>
    setRascunho((r) => {
      const n = { ...r };
      if (sim) n[k.id] = { dias: [...TODOS_OS_DIAS], lado: 'todos' };
      else delete n[k.id];
      return n;
    });
  const mexer = (kdsId: string, f: (x: { dias: number[]; lado: LadoDaBancada }) => { dias: number[]; lado: LadoDaBancada }) =>
    setRascunho((r) => (r[kdsId] ? { ...r, [kdsId]: f(r[kdsId]!) } : r));

  const item = (k: KdsDaLoja) => (
    <ItemDoKds
      key={k.id}
      id={`${id}-k${ordem.indexOf(k.id)}`}
      k={k}
      marcado={rascunho[k.id] ?? null}
      podeMudar={podeMudar}
      ocupado={salvando}
      aoMarcar={(sim) => marcar(k, sim)}
      aoDia={(d) => mexer(k.id, (x) => ({ ...x, dias: x.dias.includes(d) ? x.dias.filter((y) => y !== d) : [...x.dias, d].sort((a, b) => a - b) }))}
      aoTodosOsDias={() => mexer(k.id, (x) => ({ ...x, dias: [...TODOS_OS_DIAS] }))}
      aoLado={(lado) => mexer(k.id, (x) => ({ ...x, lado }))}
    />
  );

  return (
    <Gaveta
      titulo="Pedidos desta bancada"
      descricao={nomeDaCamera(base)}
      ocupado={salvando}
      aoFechar={aoFechar}
      rodape={
        podeMudar ? (
          <>
            <p id={`${id}-pe`} className="min-w-0 flex-1 basis-56 text-[12.5px] text-farol-suave">
              {mudou ? 'Vale para os lanches que chegarem depois de salvar. O que já foi confirmado não muda.' : 'Nada mudou ainda.'}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Botao variante="fantasma" onClick={aoFechar} disabled={salvando}>
                Cancelar
              </Botao>
              <Botao variante="primario" onClick={() => void salvar()} ocupado={salvando} disabled={!mudou || semDia} aria-describedby={`${id}-pe`} data-salvar-bancada>
                {erro ? 'Tentar de novo' : 'Salvar'}
              </Botao>
            </div>
          </>
        ) : (
          <>
            <p className="min-w-0 flex-1 basis-56 text-[12.5px] text-farol-suave">Só a diretoria muda.</p>
            <Botao variante="primario" onClick={aoFechar}>
              Fechar
            </Botao>
          </>
        )
      }
    >
      {erro && (
        <Alerta tom="critico" icone={TriangleAlert} papel="alert">
          <b className="font-semibold">Não deu para salvar.</b> {erro} O que você mudou continua aqui.
        </Alerta>
      )}
      {mudouNoMeio && (
        <Alerta tom="atencao" icone={TriangleAlert} papel="alert">
          <div className="flex flex-col gap-1.5" data-mudou-no-meio>
            <p>
              <b className="font-semibold">Outra pessoa mudou a escolha desta bancada enquanto você mexia.</b> Nada do que você fez foi salvo.{' '}
              {base.escolha.length ? 'Agora está assim:' : 'Agora ela está sem nenhum KDS: o Farol compara com todos os pedidos da loja.'}
            </p>
            {base.escolha.length > 0 && <Resumo linhas={resumoDaEscolha(base.escolha, ordem)} />}
            <p>Se salvar, vale a sua.</p>
          </div>
        </Alerta>
      )}
      <p>
        {podeMudar ? (
          <>
            Marque os KDS em que <b className="font-bold">esta bancada</b> toca em &ldquo;Pronto&rdquo;. O Farol só compara os lanches da câmera com os
            pedidos deles.
          </>
        ) : (
          'O Farol só compara os lanches da câmera com os pedidos dos KDS desta bancada.'
        )}
      </p>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">{emUso.map(item)}</ul>
      {parados.length > 0 && (
        <details className="rounded-[14px] border border-dashed border-farol-borda-forte" data-kds-parados>
          <summary className="flex min-h-11 cursor-pointer items-center px-3 py-1.5 text-[13.5px] font-semibold">
            {parados.some((k) => !k.ativo) ? 'Desligados ou sem pedido nos últimos 7 dias' : 'Sem pedido nos últimos 7 dias'} ({numero(parados.length)})
          </summary>
          <ul className="m-0 flex list-none flex-col gap-2.5 px-2.5 pb-2.5">{parados.map(item)}</ul>
        </details>
      )}
      <section className="flex flex-col gap-1.5 rounded-r-[10px] border-l-[3px] border-farol-facho bg-farol-painel-2 px-3.5 py-3" role="status" aria-labelledby={`${id}-fica`}>
        <h3 id={`${id}-fica`} className="font-display text-[15px] font-extrabold uppercase leading-tight tracking-[.05em]">
          Como fica
        </h3>
        {semDia ? (
          <p>Falta escolher os dias de um dos KDS.</p>
        ) : linhas.length ? (
          <Resumo linhas={linhas} />
        ) : (
          <p>Nenhum KDS marcado: o Farol compara cada lanche com todos os pedidos da loja, como hoje.</p>
        )}
      </section>
      <p className={AJUDA}>
        A noite que passa da meia-noite conta no dia em que começou, até as {numero(viradaH)} h: a madrugada de sexta ainda é a noite de quinta.
      </p>
    </Gaveta>
  );
}

function ItemDoKds({
  id,
  k,
  marcado,
  podeMudar,
  ocupado,
  aoMarcar,
  aoDia,
  aoTodosOsDias,
  aoLado,
}: {
  id: string;
  k: KdsDaLoja;
  marcado: { dias: number[]; lado: LadoDaBancada } | null;
  podeMudar: boolean;
  ocupado: boolean;
  aoMarcar: (sim: boolean) => void;
  aoDia: (d: number) => void;
  aoTodosOsDias: () => void;
  aoLado: (l: LadoDaBancada) => void;
}) {
  const nome = (
    <span className="flex min-w-0 flex-1 flex-col">
      <b className="break-words text-[15px] font-semibold">{k.nome}</b>
      <small className="text-xs text-farol-suave">{contaDoKds(k)}</small>
    </span>
  );
  const borda = marcado ? 'border-2 border-farol-marca' : 'border border-farol-borda';
  if (!podeMudar) {
    return (
      <li className={`flex min-w-0 items-center gap-3 rounded-[14px] bg-farol-painel px-3 py-2 ${borda}`} data-kds={k.nome}>
        {nome}
        {marcado ? <Chip tom="ok">desta bancada</Chip> : <Chip>de outra</Chip>}
      </li>
    );
  }
  const semDia = !!marcado && !marcado.dias.length;
  // as setas andam entre os lados, como num grupo de rádio
  const setas = (e: KeyboardEvent<HTMLButtonElement>, atual: LadoDaBancada) => {
    const i = LADOS.findIndex((l) => l[0] === atual);
    const j = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % LADOS.length : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i - 1 + LADOS.length) % LADOS.length : -1;
    if (j < 0) return;
    e.preventDefault();
    const proximo = LADOS[j]![0];
    aoLado(proximo);
    document.getElementById(`${id}-o-${proximo}`)?.focus();
  };
  return (
    <li className={`flex min-w-0 flex-col rounded-[14px] bg-farol-painel ${borda}`} data-kds={k.nome}>
      <label className="flex min-h-[52px] min-w-0 cursor-pointer items-center gap-3 px-3 py-2">
        <input
          type="checkbox"
          id={`${id}-marca`}
          className="h-[22px] w-[22px] shrink-0 accent-[rgb(var(--marca))]"
          checked={!!marcado}
          disabled={ocupado}
          onChange={(e) => aoMarcar(e.target.checked)}
        />
        {nome}
      </label>
      {marcado && (
        <div className="flex flex-col gap-3.5 border-t border-dashed border-farol-borda-forte p-3">
          {!k.ativo && (
            <Alerta tom="atencao" icone={TriangleAlert}>
              <b className="font-semibold">Este KDS está desligado no Regem.</b> Enquanto estiver assim, nenhum pedido dele entra na conta. Se ele não volta,
              desmarque.
            </Alerta>
          )}
          <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
            <legend className={`${ROTULO} mb-1.5 p-0`}>Em que dias esta bancada monta os pedidos dele</legend>
            <div className="grid grid-cols-7 gap-[5px]">
              {DIAS.map(([d, curto, inteiro]) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={marcado.dias.includes(d)}
                  aria-label={inteiro}
                  disabled={ocupado}
                  onClick={() => aoDia(d)}
                  className={`inline-flex min-h-11 min-w-0 items-center justify-center rounded-[10px] border px-0.5 py-1 text-center text-[13px] font-semibold ${
                    marcado.dias.includes(d)
                      ? 'border-farol-marca bg-farol-marca text-farol-sobre-marca'
                      : 'border-farol-borda-forte bg-farol-painel text-farol-tinta hover:border-farol-suave'
                  }`}
                  data-dia={d}
                >
                  {curto}
                </button>
              ))}
            </div>
            {semDia && (
              <p className="text-[12.5px] font-semibold text-farol-critico" role="alert">
                Escolha ao menos um dia, ou desmarque o {k.nome}.
              </p>
            )}
            {marcado.dias.length < TODOS_OS_DIAS.length && (
              <div>
                <Botao variante="fantasma" mini onClick={aoTodosOsDias} disabled={ocupado}>
                  Todos os dias
                </Botao>
              </div>
            )}
          </fieldset>
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className={ROTULO} id={`${id}-l`}>
              Quando a cozinha divide a tela dele em pares e ímpares
            </span>
            <div className="grid grid-cols-1 gap-[5px] min-[420px]:grid-cols-3" role="radiogroup" aria-labelledby={`${id}-l`}>
              {LADOS.map(([lado, rotulo]) => {
                const este = marcado.lado === lado;
                return (
                  <button
                    key={lado}
                    id={`${id}-o-${lado}`}
                    type="button"
                    role="radio"
                    aria-checked={este}
                    tabIndex={este ? 0 : -1}
                    disabled={ocupado}
                    onClick={() => aoLado(lado)}
                    onKeyDown={(e) => setas(e, marcado.lado)}
                    className={`inline-flex min-h-11 min-w-0 items-center justify-center rounded-[10px] border px-2 py-1 text-center text-[13px] font-semibold ${
                      este ? 'border-farol-marca bg-farol-marca text-farol-sobre-marca' : 'border-farol-borda-forte bg-farol-painel text-farol-tinta hover:border-farol-suave'
                    }`}
                    data-lado={lado}
                  >
                    {rotulo}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </li>
  );
}
