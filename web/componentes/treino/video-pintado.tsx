'use client';

// =====================================================================
// O vídeo pintado do lanche: o folhear dos recortes dos passos (BA-2)
// =====================================================================
// O protótipo aprovado pelo dono em 17/12/2026 (`mockups/farol-bancada-pintada.html`,
// "Gaveta do lanche"). Não é um vídeo de verdade: são os recortes dos passos
// que já sobem para a conferência, um depois do outro — o começo (o pão), cada
// passo com o contorno do que chegou na cor do ingrediente (BA-3), e o lanche
// fechado. Nada novo sai da loja.
//
//   • caixa cheia: ingrediente; tracejada: o pão (pela ficha, BA-7), o lanche
//     fechado e o que não é ingrediente — nas cores fixas;
//   • tocar e pausar, a linha do tempo, o passo anterior e o próximo;
//   • com "reduzir movimento" no aparelho, nada toca sozinho (quem abre a
//     gaveta decide), e tocando ele só troca de recorte, sem animação.
//
// O contorno está em pixels do recorte: o desenho usa o tamanho dele, e a
// caixa da imagem tem a proporção da imagem — o contorno cai no lugar em
// qualquer largura.
// =====================================================================

import { ChevronLeft, ChevronRight, ImageOff, Pause, Play } from 'lucide-react';
import { useEffect, useState, type CSSProperties } from 'react';

import { Botao } from '@/componentes/ui/botao';
import { treinoApi } from '@/lib/api';

import type { Cor, PassoLido } from './regra-da-bancada';

/** Um quadro do vídeo: o começo (o pão), um passo, ou o lanche fechado. */
export type QuadroDoVideo = {
  id: string;
  tipo: 'pao' | 'passo' | 'fim';
  /** No passo: o que vale agora (a resposta de quem confere, senão a leitura). */
  passo: PassoLido | null;
  /** O número na fila dos passos: "P", "1", "2"… ou "✓". */
  marca: string;
  quadroId: string | null;
  contorno: number[][][] | null;
  /** A hora, com os segundos, no relógio da loja. */
  hora: string;
  cor: Cor;
  tracejada: boolean;
  /** O que a etiqueta sobre a imagem diz. */
  rotulo: string;
  /** O nome no botão da fila dos passos (o fechado diz só "Fechou"). */
  naFila: string;
  /** A frase embaixo do vídeo. */
  legenda: string;
  /** O que o leitor de tela ouve no botão da fila dos passos. */
  falado: string;
};

/** De quanto em quanto tempo o vídeo troca de recorte, tocando. */
const PASSO_MS = 1400;

type Tamanho = [number, number] | 'erro';

export function VideoPintado({
  id,
  quadros,
  atual,
  tocando,
  aoIr,
  aoTocar,
}: {
  id: string;
  quadros: QuadroDoVideo[];
  atual: number;
  tocando: boolean;
  aoIr: (j: number) => void;
  aoTocar: (tocar: boolean) => void;
}) {
  const [tamanhos, setTamanhos] = useState<Record<string, Tamanho>>({});
  const ids = [...new Set(quadros.map((q) => q.quadroId).filter((x): x is string => !!x))];
  const chaveDosIds = ids.join(',');

  // os recortes vêm antes de tocar: o tamanho de cada um (o contorno é em pixels dele) e a imagem já no navegador
  useEffect(() => {
    let vivo = true;
    for (const quadroId of chaveDosIds ? chaveDosIds.split(',') : []) {
      const img = new Image();
      img.onload = () => vivo && setTamanhos((t) => ({ ...t, [quadroId]: [img.naturalWidth || 1, img.naturalHeight || 1] }));
      img.onerror = () => vivo && setTamanhos((t) => ({ ...t, [quadroId]: 'erro' }));
      img.src = treinoApi.urlDoQuadro(quadroId);
    }
    return () => {
      vivo = false;
    };
  }, [chaveDosIds]);

  // tocando: um recorte a cada 1,4 s; no último, para
  useEffect(() => {
    if (!tocando) return;
    const t = window.setTimeout(() => {
      if (atual >= quadros.length - 1) aoTocar(false);
      else aoIr(atual + 1);
    }, PASSO_MS);
    return () => window.clearTimeout(t);
  }, [tocando, atual, quadros.length, aoIr, aoTocar]);

  const q = quadros[atual];
  if (!q) return null;
  const ultimo = quadros.length - 1;
  const ir = (j: number) => {
    aoTocar(false);
    aoIr(Math.max(0, Math.min(ultimo, j)));
  };

  return (
    <div className="flex min-w-0 flex-col gap-2.5" data-video-pintado>
      <Palco q={q} tamanho={q.quadroId ? tamanhos[q.quadroId] : undefined} />
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
        <Botao
          quadrado
          onClick={() => {
            if (tocando) return aoTocar(false);
            if (atual >= ultimo) aoIr(0);
            aoTocar(true);
          }}
          aria-label={tocando ? 'Pausar o vídeo do lanche' : 'Tocar o vídeo do lanche'}
          data-tocar
        >
          {tocando ? <Pause className="h-[18px] w-[18px]" aria-hidden /> : <Play className="h-[18px] w-[18px]" aria-hidden />}
        </Botao>
        <div className="relative min-w-0 flex-[1_1_150px] pt-3 max-sm:order-first max-sm:basis-full">
          <label htmlFor={`${id}-tempo`} className="sr-only">
            Linha do tempo do lanche
          </label>
          <span className="pointer-events-none absolute inset-x-2 top-0 h-2.5" aria-hidden>
            {quadros.map((x, j) => (
              <i
                key={x.id}
                className="absolute top-0 -ml-[3px] h-2.5 w-1.5 rounded-sm shadow-[0_0_0_1px_rgb(var(--painel))]"
                style={{ left: `${ultimo > 0 ? (j / ultimo) * 100 : 0}%`, backgroundColor: x.cor.c }}
              />
            ))}
          </span>
          <input
            id={`${id}-tempo`}
            type="range"
            min={0}
            max={Math.max(0, ultimo)}
            step={1}
            value={atual}
            onChange={(e) => ir(Number(e.target.value))}
            aria-valuetext={`${q.hora} · ${q.legenda}`}
            className="m-0 block w-full accent-farol-marca"
          />
        </div>
        <span className="min-w-[8ch] font-mono text-[13px] font-semibold" aria-hidden>
          {q.hora}
        </span>
        <Botao variante="fantasma" quadrado onClick={() => ir(atual - 1)} disabled={atual <= 0} aria-label="Passo anterior">
          <ChevronLeft className="h-[18px] w-[18px]" aria-hidden />
        </Botao>
        <Botao variante="fantasma" quadrado onClick={() => ir(atual + 1)} disabled={atual >= ultimo} aria-label="Próximo passo">
          <ChevronRight className="h-[18px] w-[18px]" aria-hidden />
        </Botao>
      </div>
      <p className="break-words text-[12.5px] text-farol-suave" data-legenda-do-video>
        {q.legenda}
      </p>
    </div>
  );
}

/** A imagem do quadro de agora, com o contorno e a etiqueta. */
function Palco({ q, tamanho }: { q: QuadroDoVideo; tamanho: Tamanho | undefined }) {
  const caixa = 'relative w-full overflow-hidden rounded-[14px] border border-farol-borda-forte';
  if (!q.quadroId || tamanho === 'erro') {
    return (
      <div className={`${caixa} flex aspect-[16/10] flex-col items-center justify-center gap-2 border-dashed bg-farol-painel-2 px-4 py-6 text-center text-[13px] text-farol-suave max-[420px]:aspect-auto`}>
        <ImageOff className="h-5 w-5" aria-hidden />
        <b className="font-semibold text-farol-tinta">{q.quadroId ? 'Não consegui abrir este recorte.' : 'Este passo não tem recorte.'}</b>
        <span>{q.rotulo}</span>
      </div>
    );
  }
  if (!tamanho) return <div className={`${caixa} osso aspect-[16/10]`} aria-hidden />;
  const [w, h] = tamanho;
  return (
    <div
      className={`${caixa} mx-auto bg-farol-palco`}
      // a caixa tem a proporção do recorte (o contorno é em pixels dele) e não passa de pouco mais de meia tela de altura
      style={{ aspectRatio: `${w} / ${h}`, width: `min(100%, calc(56vh * ${(w / h).toFixed(4)}))` }}
      data-palco
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- o recorte vem da API com sessão; o otimizador do Next não alcança */}
      <img src={treinoApi.urlDoQuadro(q.quadroId)} alt="" draggable={false} className="absolute inset-0 h-full w-full" />
      <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden focusable="false">
        <Caixas q={q} w={w} h={h} />
      </svg>
      <span
        className="absolute overflow-hidden text-ellipsis whitespace-nowrap rounded-md px-[7px] py-0.5 text-xs font-semibold leading-[1.3] shadow-[0_1px_3px_rgb(0_0_0/.4)]"
        style={{ ...lugarDaEtiqueta(q, w, h), backgroundColor: q.cor.c, color: q.cor.t }}
        aria-hidden
        data-etiqueta
      >
        {q.rotulo}
      </span>
      <span className="absolute bottom-2 left-2 rounded-md bg-[rgb(17_16_14/.82)] px-[7px] py-0.5 font-mono text-[11px] leading-[1.3] text-[#F3F1EA] max-sm:hidden" aria-hidden>
        {q.hora}
      </span>
    </div>
  );
}

/** O contorno do que chegou, na cor do ingrediente; sem contorno, o pão e o fechado ganham a caixa da imagem inteira. */
function Caixas({ q, w, h }: { q: QuadroDoVideo; w: number; h: number }) {
  const tracos = q.tracejada ? '10 6' : undefined;
  if (q.contorno?.length) {
    return (
      <>
        {q.contorno.map((pedaco, k) => {
          const pontos = pedaco.map(([px, py]) => `${px},${py}`).join(' ');
          return (
            <g key={k}>
              <polygon points={pontos} fill="none" stroke="#0E0E0E" strokeOpacity={0.55} strokeWidth={7} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              <polygon
                points={pontos}
                fill={q.cor.c}
                fillOpacity={0.18}
                stroke={q.cor.c}
                strokeWidth={3}
                strokeDasharray={tracos}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </g>
          );
        })}
      </>
    );
  }
  if (q.tipo === 'passo') return null;
  const m = Math.min(w, h) * 0.03;
  return (
    <>
      <rect x={m} y={m} width={w - 2 * m} height={h - 2 * m} rx={m} fill="none" stroke="#0E0E0E" strokeOpacity={0.55} strokeWidth={7} vectorEffect="non-scaling-stroke" />
      <rect x={m} y={m} width={w - 2 * m} height={h - 2 * m} rx={m} fill="none" stroke={q.cor.c} strokeWidth={3} strokeDasharray="10 6" vectorEffect="non-scaling-stroke" />
    </>
  );
}

/** A etiqueta em cima do contorno (embaixo, se não couber), sempre dentro da imagem. Sem contorno: no canto de cima. */
function lugarDaEtiqueta(q: QuadroDoVideo, w: number, h: number): CSSProperties {
  const pontos = (q.contorno ?? []).flat();
  if (!pontos.length) return { left: '4%', top: '5%', maxWidth: '92%' };
  const xs = pontos.map((p) => p[0]!);
  const ys = pontos.map((p) => p[1]!);
  const esq = Math.max(0, Math.min(...xs) / w);
  const dir = Math.min(1, Math.max(...xs) / w);
  const cima = Math.max(0, Math.min(...ys) / h);
  const baixo = Math.min(1, Math.max(...ys) / h);
  const lado: CSSProperties = esq > 0.55 ? { right: `${(1 - dir) * 100}%`, maxWidth: `calc(${dir * 100}% - 4px)` } : { left: `${esq * 100}%`, maxWidth: `calc(${(1 - esq) * 100}% - 4px)` };
  if (cima > 0.16) return { ...lado, top: `${cima * 100}%`, transform: 'translateY(calc(-100% - 3px))' };
  if (baixo < 0.84) return { ...lado, top: `calc(${baixo * 100}% + 3px)` };
  return { ...lado, top: `calc(${cima * 100}% + 3px)` };
}

/** A fila dos passos, nas cores: cada um leva o vídeo até ele. */
export function FilaDosPassos({ quadros, atual, aoIr }: { quadros: QuadroDoVideo[]; atual: number; aoIr: (j: number) => void }) {
  return (
    <ol className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label="Os passos, na ordem" data-fila-dos-passos>
      {quadros.map((q, j) => (
        <li key={q.id} className="min-w-0 max-w-full">
          <button
            type="button"
            onClick={() => aoIr(j)}
            aria-current={j === atual ? 'step' : undefined}
            aria-label={q.falado}
            className={
              'inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border-2 py-1 pl-1 pr-[11px] text-left text-[13px] font-semibold leading-tight ' +
              'aria-[current=step]:shadow-[0_0_0_2px_rgb(var(--painel)),0_0_0_4px_rgb(var(--tinta))] ' +
              (q.tracejada ? 'border-dashed' : 'border-transparent')
            }
            style={{ backgroundColor: q.cor.c, color: q.cor.t, ...(q.tracejada ? { borderColor: q.cor.t } : {}) }}
            data-passo-da-fila={q.id}
          >
            <span
              className="inline-grid h-6 w-6 shrink-0 place-items-center rounded-full font-mono text-xs font-semibold leading-none"
              style={{ backgroundColor: q.cor.t, color: q.cor.c }}
              aria-hidden
            >
              {q.marca}
            </span>
            <span className="min-w-0 break-words">{q.naFila}</span>
            <span className="shrink-0 font-mono text-[11.5px] font-medium">{q.hora}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}
