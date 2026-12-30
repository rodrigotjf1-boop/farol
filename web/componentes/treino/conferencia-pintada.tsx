'use client';

// =====================================================================
// A conferência pelo vídeo pintado (B1 da bancada pintada)
// =====================================================================
// O protótipo aprovado pelo dono em 17/12/2026 (`mockups/farol-bancada-pintada.html`,
// "Gaveta do lanche"): no lanche lido por passos que tem os recortes, a
// gaveta abre larga com
//
//   • o VÍDEO PINTADO (BA-2) ao lado dos PEDIDOS ABERTOS NO KDS (BA-8) na
//     hora em que o lanche começou, o que bate em destaque;
//   • "O Farol leu": o lanche que bateu e a fila dos passos, nas cores;
//   • o "Certo" de UM TOQUE (BA-1) no pé da gaveta, quando um só pedido bate
//     com um só lanche (BA-10) — ou quando quem confere escolheu o pedido.
//
// O caminho de sempre continua embaixo ("Qual lanche era?", o pão e um
// cartão por passo): é nele que se corrige um passo ("Corrigir" leva até o
// cartão do passo que o vídeo mostra). Sem os recortes, nada daqui aparece e
// a gaveta fica como era.
//
// A regra (cores, o que bate, o corpo do "Certo") está em `regra-da-bancada.ts`.
// =====================================================================

import { useEffect, useMemo, useRef, useState } from 'react';

import { frase } from '@/componentes/formatos';
import { AJUDA } from '@/componentes/ui/campo';
import { ErroDaApi, treinoApi, type LancheParaConferir } from '@/lib/api';

import { comecos, conferiveis, type RespostasPorPasso } from './conferencia-por-passo';
import { listaDaBancada, resultadoNaBancada } from './lista-da-bancada';
import { filaValeParaOHorario, PedidosNoKds, textoDoAlvo, type KdsNaTela } from './pedidos-no-kds';
import {
  corDoIngrediente,
  FIXA,
  maisPertoPelasFichas,
  paoDaFicha,
  passosLidos,
  respostasDoCerto,
  resultadoDoKds,
  vistosDosPassos,
  vocabularioDo,
  type Cor,
  type EscolhaNoKds,
} from './regra-da-bancada';
import { FilaDosPassos, VideoPintado, type QuadroDoVideo } from './video-pintado';

/** O vídeo pintado aparece no lanche lido por passos que tem os recortes dos passos. */
export function temVideoPintado(d: LancheParaConferir | null): boolean {
  return !!d?.porPassos && conferiveis(d.etapas).some((i) => !!d.etapas[i]!.quadroId);
}

const maiuscula = (s: string) => s.charAt(0).toLocaleUpperCase('pt-BR') + s.slice(1);
const EXTENSO = ['nenhum', 'um', 'dois', 'três', 'quatro', 'cinco'];

export type BancadaPintada = ReturnType<typeof useBancadaPintada>;

/**
 * O estado da conferência pintada: o que o Farol viu, os pedidos abertos no KDS, o que bate, a escolha de quem
 * confere, o corpo do "Certo" e o vídeo. `ativa` = o lanche tem os recortes (senão, nada se lê nem se mostra).
 */
export function useBancadaPintada({
  d,
  lojaId,
  porPasso,
  paoLido,
  horaDe,
}: {
  d: LancheParaConferir | null;
  lojaId: string;
  porPasso: RespostasPorPasso;
  paoLido: string | null;
  /** A hora com os segundos, no relógio da loja. */
  horaDe: (iso: string) => string;
}) {
  const ativa = temVideoPintado(d);
  const v = useMemo(() => (d && ativa ? vocabularioDo(d) : null), [d, ativa]);
  const passos = useMemo(() => (d && v ? passosLidos(d.etapas, porPasso, v) : []), [d, v, porPasso]);
  const vistos = useMemo(() => (v ? vistosDosPassos(passos, v) : []), [passos, v]);

  // ── os pedidos do lanche: os abertos no KDS quando ele começou e, com a escolha da bancada, os prontos aqui por volta
  // do fim dele (PB-8, `GET /v1/lojas/:id/treino/lanches/:lancheId/pedidos`) ──
  const lancheId = ativa ? (d?.id ?? null) : null;
  const em = d ? (d.abertoEm ?? d.fechouEm) : null;
  const [kds, setKds] = useState<KdsNaTela>({ estado: 'carregando' });
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    if (!lancheId) return;
    if (!em) {
      setKds({ estado: 'sem-hora' });
      return;
    }
    let vivo = true;
    setKds({ estado: 'carregando' });
    treinoApi
      .pedidosDoLanche(lojaId, lancheId)
      .then((r) => vivo && setKds({ estado: 'pronto', r }))
      .catch((e) => vivo && setKds({ estado: 'erro', mensagem: frase(e instanceof ErroDaApi ? e.message : 'não consegui falar com o servidor') }));
    return () => {
      vivo = false;
    };
  }, [lancheId, em, lojaId, tentativa]);

  // "É este": sai quando o lanche muda ou quando um passo muda (o que bate pode ter mudado)
  const [escolha, setEscolha] = useState<EscolhaNoKds>(null);
  useEffect(() => setEscolha(null), [lancheId, porPasso]);

  const fila = kds.estado === 'pronto' && filaValeParaOHorario(kds.r) ? kds.r : null;
  // com a escolha da bancada e algum pedido pronto aqui por volta do fim: o que bate se decide entre eles, o mais perto primeiro
  const lista = useMemo(() => (fila ? listaDaBancada(fila) : null), [fila]);
  const resultado = useMemo(
    () => (v && fila ? (lista && lista.aqui.length ? resultadoNaBancada(v, lista, vistos, escolha) : resultadoDoKds(v, fila.pedidos, vistos, escolha)) : null),
    [v, fila, lista, vistos, escolha],
  );
  const fechouAs = fila ? horaDe(fila.fechouEm) : null;
  const alvo = resultado?.alvo ?? null;
  const certo = useMemo(() => (d && v && alvo ? respostasDoCerto(d.etapas, porPasso, passos, alvo, v, paoLido) : null), [d, v, alvo, porPasso, passos, paoLido]);
  const semFila = kds.estado === 'pronto' && !fila;
  const pertoPelasFichas = useMemo(() => (v && semFila ? maisPertoPelasFichas(v, vistos) : []), [v, semFila, vistos]);
  const palpite = d && !d.semPalpite ? (d.palpites[0]?.produto ?? null) : null;

  // ── o vídeo ──
  const fimTexto = alvo
    ? textoDoAlvo(alvo)
    : resultado
      ? resultado.paresQueBatem > 1
        ? 'qual pedido?'
        : 'nenhum pedido bate'
      : semFila && palpite
        ? `o Farol acha ${palpite}`
        : '';
  const quadros = useMemo<QuadroDoVideo[]>(() => {
    if (!d || !v) return [];
    const saida: QuadroDoVideo[] = [];
    // BA-7: o pão vai pela ficha do lanche que bateu; antes disso, o das peças (quando as peças dizem)
    const daFicha = alvo ? paoDaFicha(v, alvo.produto) : null;
    const nomeDoPao = daFicha ?? paoLido;
    const de = daFicha ? 'pela ficha' : paoLido ? 'pelas peças' : null;
    const cs = comecos(d.etapas).map((i) => d.etapas[i]!);
    const c0 = cs.find((e) => e.quadroId) ?? cs[0] ?? null;
    if (c0) {
      const hora = horaDe(c0.hora);
      const rotulo = `${maiuscula(nomeDoPao ?? 'pão')}${de ? ` · ${de}` : ''}`;
      saida.push({
        id: 'pao',
        tipo: 'pao',
        passo: null,
        marca: 'P',
        quadroId: c0.quadroId,
        contorno: c0.contorno ?? null,
        hora,
        cor: FIXA.pao,
        tracejada: true,
        rotulo,
        naFila: rotulo,
        legenda: `Começo · o pão${de ? `, ${de}` : ''} · ${hora}`,
        falado: `O pão${nomeDoPao ? `, ${nomeDoPao}` : ''}${de ? `, ${de}` : ''}, ${hora}. Ver no vídeo`,
      });
    }
    passos.forEach((p, k) => {
      const e = p.etapa;
      const hora = horaDe(e.hora);
      let cor: Cor = FIXA.nada;
      let tracejada = true;
      let nome = p.nome;
      if (p.tipo === 'ingrediente') {
        // entre nomes, vale o que o lanche confirmado espera; senão, o primeiro das fichas
        const k2 = (alvo ? p.opcoes.find((o) => alvo.esperado.has(o)) : undefined) ?? p.opcoes.find((o) => v.cor.has(o)) ?? null;
        cor = corDoIngrediente(v, k2);
        tracejada = false;
        if (k2 && p.opcoes.length > 1 && alvo?.esperado.has(k2)) nome = v.nomeDe.get(k2) ?? nome;
      } else if (p.tipo === 'pao') {
        cor = FIXA.pao;
        nome = daFicha ?? p.nome;
      }
      const interroga = p.duvida && (p.tipo === 'ingrediente' || p.tipo === 'pao');
      const rotulo = `${maiuscula(nome)}${interroga ? '?' : ''}`;
      saida.push({
        id: `p${p.i}`,
        tipo: 'passo',
        passo: p,
        marca: String(k + 1),
        quadroId: e.quadroId,
        contorno: e.contorno ?? null,
        hora,
        cor,
        tracejada,
        rotulo,
        naFila: rotulo,
        legenda: `Passo ${k + 1} de ${passos.length} · ${nome}${interroga ? ' (pouca certeza)' : ''} · ${hora}`,
        falado: `Passo ${k + 1}, ${hora}: ${nome}${interroga ? ', pouca certeza' : ''}. Ver no vídeo`,
      });
    });
    const fechou = [...d.etapas].reverse().find((e) => e.tipo === 'fechou') ?? null;
    const horaDoFim = fechou?.hora ?? d.fechouEm;
    if (horaDoFim) {
      const hora = horaDe(horaDoFim);
      // sem o recorte do fechamento, o último recorte do lanche, com a caixa inteira
      const ultimo = [...saida].reverse().find((q) => q.quadroId)?.quadroId ?? null;
      saida.push({
        id: 'fim',
        tipo: 'fim',
        passo: null,
        marca: '✓',
        quadroId: fechou?.quadroId ?? ultimo,
        contorno: fechou?.quadroId ? (fechou.contorno ?? null) : null,
        hora,
        cor: FIXA.lanche,
        tracejada: true,
        rotulo: `Fechou${fimTexto ? ` · ${fimTexto}` : ''}`,
        naFila: 'Fechou',
        legenda: `Fechou · ${fechou ? 'a tampa foi para cima da base · ' : ''}${hora}`,
        falado: `Fechou às ${hora}. Ver no vídeo`,
      });
    }
    return saida;
  }, [d, v, passos, alvo, paoLido, horaDe, fimTexto]);

  const [atual, setAtual] = useState(0);
  const [tocando, setTocando] = useState(false);
  const quadrosAgora = useRef(quadros);
  quadrosAgora.current = quadros;
  // ao abrir o lanche: toca do começo; com "reduzir movimento", não toca e para no primeiro passo de dúvida
  useEffect(() => {
    if (!lancheId) return;
    const qs = quadrosAgora.current;
    const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duvida = qs.findIndex((q) => !!q.passo && !q.passo.respondido && (q.passo.duvida || q.passo.tipo === 'nada'));
    const primeiro = qs.findIndex((q) => q.tipo === 'passo');
    setAtual(reduzido ? Math.max(0, duvida >= 0 ? duvida : primeiro) : 0);
    setTocando(!reduzido && qs.length > 1);
  }, [lancheId]);

  return {
    ativa,
    v,
    passos,
    vistos,
    em,
    kds,
    tentarDeNovo: () => setTentativa((t) => t + 1),
    escolha,
    escolher: setEscolha,
    resultado,
    lista,
    fechouAs,
    semFila,
    alvo,
    certo,
    pertoPelasFichas,
    palpite,
    quadros,
    atual: Math.min(atual, Math.max(0, quadros.length - 1)),
    irPara: setAtual,
    tocando,
    tocar: setTocando,
  };
}

/** O vídeo pintado, os pedidos abertos no KDS e "O Farol leu" com a fila dos passos. */
export function ConferenciaPintada({ id, fuso, b }: { id: string; fuso: string; b: BancadaPintada }) {
  if (!b.ativa || !b.v) return null;
  const r = b.resultado;
  let titulo: string;
  if (b.alvo) titulo = `${r?.manual ? 'Você escolheu' : 'O Farol leu'}: ${textoDoAlvo(b.alvo)}`;
  else if (r && r.paresQueBatem > 1)
    titulo = r.mesmoPedido ? `O Farol leu: ${EXTENSO[r.paresQueBatem] ?? r.paresQueBatem} lanches batem` : `O Farol leu: ${EXTENSO[r.pedidosQueBatem] ?? r.pedidosQueBatem} pedidos batem`;
  else if (r) titulo = 'O Farol leu: nenhum pedido bate';
  else if (b.semFila && b.palpite) titulo = `O Farol acha: ${b.palpite} (pela ficha)`;
  else titulo = 'O Farol leu estes passos';

  return (
    <div className="grid grid-cols-1 gap-[18px] min-[800px]:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" data-bancada-pintada>
      <section className="flex min-w-0 flex-col gap-2.5" aria-labelledby={`${id}-video`}>
        <h3 id={`${id}-video`} className="font-display text-[17px] font-extrabold uppercase leading-tight tracking-[.04em]">
          Vídeo pintado
        </h3>
        <VideoPintado id={id} quadros={b.quadros} atual={b.atual} tocando={b.tocando} aoIr={b.irPara} aoTocar={b.tocar} />
        <p className="rounded-[10px] border border-dashed border-farol-borda-forte px-2.5 py-2 text-xs leading-snug text-farol-suave">
          O vídeo é o folhear dos recortes dos passos, um depois do outro, cada um com a caixa na cor do ingrediente. Caixa cheia: ingrediente; tracejada:
          o pão, o lanche fechado e o que não é ingrediente.
        </p>
      </section>
      <PedidosNoKds
        id={id}
        fuso={fuso}
        em={b.em}
        kds={b.kds}
        resultado={b.resultado}
        lista={b.lista}
        fechouAs={b.fechouAs}
        escolha={b.escolha}
        vistos={b.vistos}
        v={b.v}
        pertoPelasFichas={b.pertoPelasFichas}
        aoEscolher={b.escolher}
        aoTentarDeNovo={b.tentarDeNovo}
      />
      <section className="flex min-w-0 flex-col gap-2.5 border-t border-dashed border-farol-borda-forte pt-3.5 min-[800px]:col-span-2" aria-labelledby={`${id}-leu`}>
        <h3 id={`${id}-leu`} className="break-words font-display text-[21px] font-extrabold uppercase leading-tight tracking-[.02em]" data-o-farol-leu>
          {titulo}
        </h3>
        <FilaDosPassos
          quadros={b.quadros}
          atual={b.atual}
          aoIr={(j) => {
            b.tocar(false);
            b.irPara(j);
          }}
        />
        <p className={AJUDA}>
          {r
            ? 'Toque num passo para vê-lo no vídeo. Para trocar um nome, use Corrigir.'
            : 'Toque num passo para vê-lo no vídeo. Para trocar um nome, use Corrigir; o lanche se escolhe em “Qual lanche era?”, logo abaixo.'}
        </p>
      </section>
    </div>
  );
}
