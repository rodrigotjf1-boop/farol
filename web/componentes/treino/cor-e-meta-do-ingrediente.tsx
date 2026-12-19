'use client';

// =====================================================================
// A gaveta do ingrediente na aba da bancada: a cor e a meta (B2)
// =====================================================================
// O protótipo aprovado pelo dono em 17/12/2026 (`mockups/farol-bancada-pintada.html`,
// "Ingredientes" › a gaveta, decisões BA-3 e BA-4). Grava na hora, como as
// fotos: não há "Salvar". Quem escolhe é quem configura a loja (a API
// confere); os outros veem a cor e a meta.
//
//   • "Cor no vídeo": as 12 da paleta. "Em uso" conta os ingredientes que
//     entram nos MESMOS lanches — é quando duas caixas da mesma cor
//     confundem no vídeo. Escolher uma em uso avisa e sugere as livres;
//   • "Como aparece": a caixa e a etiqueta na cor, sobre a primeira foto;
//   • "Meta": quantos exemplos da bancada ele precisa;
//   • "Andamento": os exemplos, o reconhecimento e a situação.
//
// O teclado no grupo das cores: as setas andam, Espaço ou Enter escolhem
// (cada escolha grava; andar pelas setas não grava nada).
// =====================================================================

import { Info, TriangleAlert } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent } from 'react';

import { frase } from '@/componentes/formatos';
import { useAvisar } from '@/componentes/ui/avisos';
import { AJUDA, ROTULO } from '@/componentes/ui/campo';
import { Alerta, Chip } from '@/componentes/ui/pecas';
import { ErroDaApi, ingredientesApi, type IngredienteDaLoja, type ReguaDaMeta } from '@/lib/api';

import { AmostraDaCor, AndamentoDaMeta, EtiquetaDaCor } from './andamento-do-ingrediente';
import { situacaoDoIngrediente } from './meta-do-ingrediente';
import { corDaPaleta, lista, PALETA, FIXA } from './regra-da-bancada';

export type DaBancada = {
  /** Os ingredientes da loja, com a cor de cada um: "em uso" conta os que entram nos mesmos lanches. */
  todos: IngredienteDaLoja[];
  regua: ReguaDaMeta;
  /** As metas que a gaveta oferece e a padrão. */
  metas: { opcoes: number[]; padrao: number };
  /** Nos últimos `regua.janela` lanches conferidos com ele. */
  recente: { presente: number; reconheceu: number };
};

const mensagemDe = (e: unknown, padrao: string): string => frase(e instanceof ErroDaApi || e instanceof Error ? e.message : padrao);

/** Os outros ingredientes que entram em algum lanche dele, pela cor de cada um. */
export function coresEmUso(i: IngredienteDaLoja, todos: IngredienteDaLoja[]): Map<string, string[]> {
  const meus = new Set(i.produtos.map((p) => p.produtoId));
  const usadas = new Map<string, string[]>();
  for (const x of todos) {
    if (x.nome === i.nome || !x.cor || !x.visivel) continue;
    if (!x.produtos.some((p) => meus.has(p.produtoId))) continue;
    usadas.set(x.cor, [...(usadas.get(x.cor) ?? []), x.nome]);
  }
  return usadas;
}

export function CorEMetaDoIngrediente({
  lojaId,
  ingrediente: i,
  bancada,
  podeConfigurar,
  ocupadoFora,
  aoMudar,
  aoGravar,
}: {
  lojaId: string;
  ingrediente: IngredienteDaLoja;
  bancada: DaBancada;
  podeConfigurar: boolean;
  /** A gaveta está fazendo outra coisa (foto, "não se vê"): nada aqui muda até acabar. */
  ocupadoFora: boolean;
  aoMudar: () => Promise<void>;
  /** O que foi gravado, para o rodapé dizer. */
  aoGravar: (texto: string) => void;
}) {
  const p = useId();
  const avisar = useAvisar();
  const [ocupado, setOcupado] = useState<null | 'cor' | 'meta'>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [metaPendente, setMetaPendente] = useState<number | null>(null);
  const botoes = useRef<Record<string, HTMLButtonElement | null>>({});
  const travado = !podeConfigurar || ocupado !== null || ocupadoFora;

  if (!i.visivel || !i.cor) {
    const texto = !i.visivel
      ? 'Este ingrediente não se vê de cima: não tem caixa no vídeo, nem cor, nem meta.'
      : `O pão vai pela ficha do lanche, não pela imagem: no vídeo ele tem a cor fixa (${FIXA.pao.nome}) e não tem meta.`;
    return (
      <section className="flex flex-col gap-2" aria-labelledby={`${p}-cor`}>
        <h3 id={`${p}-cor`} className={ROTULO}>
          Cor no vídeo
        </h3>
        <Alerta tom="neutro" icone={Info}>
          {texto}
        </Alerta>
      </section>
    );
  }

  const usadas = coresEmUso(i, bancada.todos);
  const atual = corDaPaleta(i.cor);
  const repetida = usadas.get(i.cor);
  const livres = PALETA.filter((c) => !usadas.has(c.id) && c.id !== i.cor).map((c) => c.nome);
  const meta = metaPendente ?? i.meta ?? bancada.metas.padrao;
  const andamento = { visivel: i.visivel, exemplos: i.exemplos, meta: i.meta ?? bancada.metas.padrao, ...bancada.recente };
  const situacao = situacaoDoIngrediente(andamento, bancada.regua);
  const nomeMin = i.nome.toLocaleLowerCase('pt-BR');

  async function fazer(qual: 'cor' | 'meta', acao: () => Promise<string>, padrao: string) {
    setErro(null);
    setOcupado(qual);
    try {
      const texto = await acao();
      aoGravar(texto);
      avisar(texto);
    } catch (e) {
      setErro(mensagemDe(e, padrao));
    } finally {
      setOcupado(null);
      setMetaPendente(null);
    }
  }

  const escolherCor = (id: string) => {
    if (travado || id === i.cor) return;
    const nome = corDaPaleta(id)?.nome ?? id;
    void fazer(
      'cor',
      async () => {
        await ingredientesApi.cor(lojaId, i.nome, id);
        await aoMudar();
        return `Cor guardada: ${nome}.`;
      },
      'não consegui guardar a cor',
    );
  };

  const mudarMeta = (valor: number) => {
    if (travado || valor === meta) return;
    setMetaPendente(valor);
    void fazer(
      'meta',
      async () => {
        await ingredientesApi.meta(lojaId, i.nome, valor);
        await aoMudar();
        return `Meta guardada: ${valor} exemplos.`;
      },
      'não consegui guardar a meta',
    );
  };

  // o grupo das cores: as setas andam (o foco), Espaço e Enter escolhem
  const andar = (e: KeyboardEvent<HTMLButtonElement>, k: number) => {
    const passo = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      botoes.current[PALETA[e.key === 'Home' ? 0 : PALETA.length - 1]!.id]?.focus();
      return;
    }
    if (!passo) return;
    e.preventDefault();
    botoes.current[PALETA[(k + passo + PALETA.length) % PALETA.length]!.id]?.focus();
  };

  return (
    <>
      {erro && (
        <Alerta tom="critico" icone={TriangleAlert} papel="alert">
          {erro}
        </Alerta>
      )}

      {/* ───────────── a cor ───────────── */}
      <section className="flex min-w-0 flex-col gap-2" aria-labelledby={`${p}-cor`} data-cor-do-ingrediente>
        <h3 id={`${p}-cor`} className={ROTULO}>
          Cor no vídeo
        </h3>
        <p className={AJUDA}>
          Pinta a caixa do {nomeMin} no vídeo, o passo na fila e a etiqueta.
          {!i.corEscolhida && ' Hoje é a automática: a que menos aparece nos lanches dele.'}
        </p>
        <div role="radiogroup" aria-labelledby={`${p}-cor`} aria-disabled={travado || undefined} className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {PALETA.map((c, k) => {
            const sel = c.id === i.cor;
            const sobre = sel ? 'escolhida' : usadas.has(c.id) ? `em uso: ${usadas.get(c.id)!.join(', ')}` : 'livre';
            return (
              <button
                key={c.id}
                ref={(b) => {
                  botoes.current[c.id] = b;
                }}
                type="button"
                role="radio"
                aria-checked={sel}
                tabIndex={sel ? 0 : -1}
                disabled={travado && !sel}
                aria-describedby={`${p}-cor-${c.id}`}
                onClick={() => escolherCor(c.id)}
                onKeyDown={(e) => andar(e, k)}
                className={
                  'flex min-w-0 items-start gap-2 rounded-lg border px-2 py-1.5 text-left text-[13px] transition-colors ' +
                  'hover:bg-farol-painel-2 disabled:cursor-not-allowed disabled:opacity-60 ' +
                  (sel ? 'border-farol-tinta shadow-[inset_0_0_0_1px_rgb(var(--tinta))]' : 'border-farol-borda')
                }
                data-cor={c.id}
              >
                <span className="mt-px">
                  <AmostraDaCor cor={c} tamanho="grande" />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="font-semibold">{c.nome}</span>
                  <small id={`${p}-cor-${c.id}`} className="break-words text-[11.5px] text-farol-suave">
                    {sobre}
                  </small>
                </span>
              </button>
            );
          })}
        </div>
        {repetida && (
          <Alerta tom="atencao" icone={TriangleAlert} papel="status">
            <b className="font-semibold">
              {atual?.nome} já pinta {lista(repetida)}, nos mesmos lanches.
            </b>{' '}
            Duas caixas da mesma cor confundem no vídeo: prefira uma livre{livres.length ? ` (${lista(livres, 'ou')})` : ''}.
          </Alerta>
        )}
        {!podeConfigurar && <p className={AJUDA}>Quem configura a loja escolhe a cor.</p>}
      </section>

      {/* ───────────── como aparece ───────────── */}
      {atual && (
        <section className="flex min-w-0 flex-col gap-2" aria-labelledby={`${p}-como`}>
          <h3 id={`${p}-como`} className={ROTULO}>
            Como aparece
          </h3>
          <ComoAparece nome={i.nome} cor={atual} fotoId={i.fotos[0]?.id ?? null} />
          <p className={AJUDA}>Assim a caixa acompanha o {nomeMin} no vídeo, e o passo dele na fila fica na mesma cor.</p>
        </section>
      )}

      {/* ───────────── a meta ───────────── */}
      <section className="flex min-w-0 flex-col gap-2" aria-labelledby={`${p}-meta`}>
        <h3 id={`${p}-meta`} className={ROTULO}>
          Meta
        </h3>
        {podeConfigurar ? (
          <>
            <label htmlFor={`${p}-meta-campo`} className="text-[13px] font-semibold">
              Exemplos para a meta
            </label>
            <select
              id={`${p}-meta-campo`}
              className="entrada max-w-[220px]"
              value={meta}
              disabled={travado}
              onChange={(e) => mudarMeta(Number(e.target.value))}
              data-meta-do-ingrediente
            >
              {bancada.metas.opcoes.map((m) => (
                <option key={m} value={m}>
                  {m === bancada.metas.padrao ? `${m} (o padrão)` : m}
                </option>
              ))}
            </select>
          </>
        ) : (
          <p className="text-[13px]">
            <b className="font-mono font-semibold">{meta}</b> exemplos para a meta.
          </p>
        )}
        <p className={AJUDA}>
          Na meta — os exemplos e {Math.round((bancada.regua.acerto / bancada.regua.janela) * 10)} em 10 reconhecidos nos últimos {bancada.regua.janela} —,
          o Farol para de perguntar este ingrediente e confere 1 em {bancada.regua.confereUmEm}.
        </p>
      </section>

      {/* ───────────── o andamento ───────────── */}
      <section className="flex min-w-0 flex-col gap-2" aria-labelledby={`${p}-andamento`} data-andamento-do-ingrediente>
        <h3 id={`${p}-andamento`} className={ROTULO}>
          Andamento
        </h3>
        <AndamentoDaMeta a={andamento} regua={bancada.regua} />
        <div className="flex flex-wrap gap-1.5">
          <Chip tom={situacao.tom} quebra>
            {situacao.texto}
          </Chip>
        </div>
      </section>
    </>
  );
}

/** A caixa na cor sobre a primeira foto do ingrediente (sem foto, o fundo da bancada), com a etiqueta. */
function ComoAparece({ nome, cor, fotoId }: { nome: string; cor: { c: string; t: string }; fotoId: string | null }) {
  return (
    <div className="relative aspect-[16/9] w-full max-w-[320px] overflow-hidden rounded-lg bg-farol-palco" data-como-aparece>
      {fotoId && (
        // eslint-disable-next-line @next/next/no-img-element -- a imagem vem da API, por id, e o navegador a guarda
        <img src={ingredientesApi.urlDaFoto(fotoId)} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
      )}
      <svg viewBox="0 0 320 180" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden focusable="false">
        <rect x="64" y="40" width="192" height="112" rx="8" fill="none" stroke="#0E0E0E" strokeOpacity={0.55} strokeWidth={7} />
        <rect x="64" y="40" width="192" height="112" rx="8" fill="none" stroke={cor.c} strokeWidth={3.5} />
      </svg>
      <span className="absolute left-[20%] top-[8%] max-w-[60%]">
        <EtiquetaDaCor nome={nome} cor={cor} />
      </span>
    </div>
  );
}
