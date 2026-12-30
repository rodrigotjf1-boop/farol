'use client';

// =====================================================================
// O cartão do treino automático (B3) — no topo de Treinamento › Lanches
// =====================================================================
// O protótipo aprovado pelo dono em 17/12/2026 (`mockups/farol-bancada-pintada.html`,
// "Treino automático"), com as decisões BA-5, BA-9 e B3-1 a B3-9:
//
//   • nasce desligado; quem liga e desliga é a diretoria (B3-9). Sem o pacote
//     novo no computador da loja (ele ainda não perguntou quantos lanches
//     mandar), "Ligar" fica apagado, com o motivo (B3-2);
//   • antes de ligar, o cartão diz o que muda (dentro dele, como no protótipo);
//   • ligado, antes do primeiro lanche desta vez: nada muda até a loja fechar
//     (ligado com ela já fechada, as noites que ainda guarda sobem na volta
//     seguinte, e o resumo é o da mais nova — a API só resume o que chegou
//     depois de ligar, ERR-181);
//   • depois, o resumo da última noite: lidos, confirmados sozinhos, para você,
//     sem ingrediente visto — e, sem a fila do Regem, o aviso e a amostra.
//
// Os números da regra (90 segundos, 40%, 20%, 1 em 20) vêm da API: são os que ela usa.
//
// Desde 30/12/2026 (o protótipo `mockups/farol-pedidos-da-bancada.html`, PB-1), o
// bloco "Pedidos desta bancada" mora aqui, em todos os estados do cartão: com a
// escolha, a regra passa a falar "desta bancada" e a hora do "Pronto" da montagem.
// =====================================================================

import { RefreshCw, TriangleAlert, Zap } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { dataNaLoja, frase, horaNaLoja, numero, plural } from '@/componentes/formatos';
import { useAvisar } from '@/componentes/ui/avisos';
import { Botao } from '@/componentes/ui/botao';
import { AJUDA } from '@/componentes/ui/campo';
import { Alerta, CARTAO, Chip, Ossos } from '@/componentes/ui/pecas';
import { ErroDaApi, treinoApi, type NoiteDoTreino, type TreinoAutomatico } from '@/lib/api';

import { PedidosDaBancada, temEscolha, useBancadaDoTreino } from './pedidos-da-bancada';
import { diaDaNoite } from './pelo-farol';

export type AutomaticoNaTela = { estado: 'carregando' } | { estado: 'erro'; mensagem: string } | { estado: 'pronto'; a: TreinoAutomatico };

const porCento = (n: number) => `${Math.round(n * 100)}%`;

/** A barra da noite: as partes, na ordem da legenda, e a largura de cada uma. */
type Parte = { classe: string; rotulo: string; n: number };

export function CartaoDoTreinoAutomatico({
  lojaId,
  fuso,
  auto,
  aoMudar,
  aoTentarDeNovo,
  aoVerSozinhos,
}: {
  lojaId: string;
  fuso: string;
  auto: AutomaticoNaTela;
  /** Depois de ligar ou desligar: a página relê o cartão e as listas. */
  aoMudar: () => Promise<void>;
  aoTentarDeNovo: () => void;
  aoVerSozinhos: () => void;
}) {
  const avisar = useAvisar();
  const [perguntando, setPerguntando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // os pedidos desta bancada: lidos aqui porque a regra do cartão muda com eles
  const { bancada, lerDeNovo } = useBancadaDoTreino(lojaId);
  const comBancada = temEscolha(bancada);
  const daBancada = bancada.estado === 'pronto' ? bancada.b.regra : null;
  const bloco = <PedidosDaBancada lojaId={lojaId} fuso={fuso} bancada={bancada} aoTentarDeNovo={lerDeNovo} />;

  if (auto.estado === 'carregando') {
    return (
      <section className={`${CARTAO} px-4 py-4`} aria-busy="true" aria-label="Treino automático">
        <Ossos alturas={[34, 44, 44]} />
      </section>
    );
  }
  if (auto.estado === 'erro') {
    // o resto do treinamento segue: só o cartão diz que não veio
    return (
      <section className={`${CARTAO} flex flex-col gap-2 px-4 py-3.5`} aria-label="Treino automático" data-treino-automatico="erro">
        <Alerta tom="critico" icone={TriangleAlert} papel="alert">
          <b className="font-semibold">O cartão do treino automático não carregou.</b> {frase(auto.mensagem)}
        </Alerta>
        <div>
          <Botao mini onClick={aoTentarDeNovo}>
            <RefreshCw className="h-[15px] w-[15px]" aria-hidden />
            Tentar de novo
          </Botao>
        </div>
      </section>
    );
  }

  const a = auto.a;
  const r = a.regra;
  const regra = (
    <p className="max-w-[90ch] rounded-r-[10px] border-l-[3px] border-farol-facho bg-farol-painel-2 px-3 py-2.5 text-[13.5px]" data-regra>
      <b className="font-bold">A regra:</b> confirma sozinho quando os ingredientes que o Farol viu batem com UM só dos pedidos{' '}
      {comBancada && daBancada
        ? `desta bancada que ficam prontos no KDS de ${numero(daBancada.prontoAntesS)} segundos antes a ${numero(daBancada.prontoDepoisS)} segundos depois de o lanche fechar`
        : `que ficam prontos no KDS até ${numero(r.prontoAteS ?? 90)} segundos depois de o lanche fechar`}
      , ele viu ao menos {porCento(r.parteDaFicha)} da ficha desse lanche, não teve dúvida e a chance de ser coincidência é de até{' '}
      {porCento(r.coincidencia ?? 0.2)}; o resto vem para você.
    </p>
  );
  // "logo depois dele" (a regra de antes) ou "perto do fim dele, nesta bancada"
  const quaisPedidos = comBancada ? 'dos pedidos desta bancada que ficam prontos no KDS perto do fim dele' : 'dos pedidos que ficam prontos no KDS logo depois dele';

  async function mudar(ligado: boolean) {
    setOcupado(true);
    setErro(null);
    try {
      await treinoApi.ligarAutomatico(lojaId, ligado);
      setPerguntando(false);
      avisar(ligado ? 'Treino automático ligado. O primeiro resumo sai depois que a loja fechar.' : 'Treino automático desligado. Toda leitura volta a esperar alguém conferir.');
      await aoMudar();
    } catch (e) {
      setErro(frase(e instanceof ErroDaApi ? e.message : 'não deu certo'));
    } finally {
      setOcupado(false);
    }
  }

  const desligar = a.podeLigar ? (
    <Botao variante="fantasma" onClick={() => void mudar(false)} ocupado={ocupado}>
      Desligar
    </Botao>
  ) : null;
  const erroDaMudanca = erro ? (
    <Alerta tom="critico" icone={TriangleAlert} papel="alert">
      {erro}
    </Alerta>
  ) : null;

  // ── desligado ──
  if (!a.ligado) {
    return (
      <Moldura estado={<Chip>desligado</Chip>} dado="desligado">
        <p className="max-w-[82ch]">
          Hoje toda leitura espera alguém conferir. Ligado, o Farol confirma sozinho o lanche que bate com um só {quaisPedidos}, sem dúvida, e só o
          resto vem para você.
        </p>
        {bloco}
        {regra}
        <p className={`${AJUDA} max-w-[90ch]`}>
          Nasce desligado; quem liga é a diretoria. Enquanto estiver desligado, o envio do material para conferir segue como está hoje. Ligado, o
          Farol já confirma sozinho na primeira noite.
          {a.mudouEm && a.mudouPor ? ` Desligado por ${a.mudouPor} em ${dataNaLoja(a.mudouEm, fuso)} às ${horaNaLoja(a.mudouEm, fuso)}.` : ''}
        </p>
        {!a.lojaPerguntou ? (
          <>
            <Alerta>
              <span id="auto-motivo">
                Para ligar, o computador da loja precisa do pacote novo, que lê a fila da cozinha (fase B3). Ele ainda está no pacote de antes.
              </span>
            </Alerta>
            {a.podeLigar && (
              <div className="flex flex-wrap items-center gap-2.5">
                <Botao variante="primario" disabled aria-describedby="auto-motivo">
                  Ligar
                </Botao>
              </div>
            )}
          </>
        ) : !a.podeLigar ? (
          <p className={AJUDA}>Só a diretoria liga o treino automático.</p>
        ) : perguntando ? (
          <div className="flex flex-col gap-2.5 rounded-[14px] border border-farol-borda-forte bg-farol-painel-2 px-3.5 py-3" role="group" aria-labelledby="auto-pergunta">
            <p id="auto-pergunta" className="font-semibold">
              Ligar o treino automático?
            </p>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-[13px]">
              <li>
                Já na primeira noite, o Farol confirma sozinho o lanche que bate com um só {quaisPedidos}. Dois lanches que batem (dois pedidos,
                ou dois lanches da mesma família) vêm para você.
              </li>
              <li>1 em {r.auditoriaUmEm} dos confirmados sozinhos vem para você conferir.</li>
              <li>O computador da loja volta a mandar todos os lanches da noite, e &ldquo;Para conferir&rdquo; traz só as dúvidas.</li>
              <li>Dá para desligar a qualquer hora.</li>
            </ul>
            {erroDaMudanca}
            <div className="flex flex-wrap items-center gap-2.5">
              <Botao variante="primario" onClick={() => void mudar(true)} ocupado={ocupado} data-ligar-automatico>
                Ligar o treino automático
              </Botao>
              <Botao
                onClick={() => {
                  setPerguntando(false);
                  setErro(null);
                }}
                disabled={ocupado}
              >
                Cancelar
              </Botao>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2.5">
            <Botao variante="primario" onClick={() => setPerguntando(true)} data-perguntar-automatico>
              Ligar
            </Botao>
          </div>
        )}
      </Moldura>
    );
  }

  // ── ligado, antes do primeiro lanche desta vez ──
  // a API já resume só o que chegou depois de ligar: a noite guardada que sobe logo depois conta (ERR-181)
  const noite = a.noite;
  if (!noite) {
    return (
      <Moldura estado={<Chip tom="ok">ligado</Chip>} dado="esperando">
        <p className="max-w-[82ch]">
          {a.mudouEm ? `Ligado em ${dataNaLoja(a.mudouEm, fuso)} às ${horaNaLoja(a.mudouEm, fuso)}${a.mudouPor ? `, por ${a.mudouPor}` : ''}. ` : 'Ligado. '}
          O primeiro resumo sai depois que a loja fechar. Até lá, &ldquo;Para conferir&rdquo; segue como está.
        </p>
        {bloco}
        {regra}
        {erroDaMudanca}
        {desligar && <div className="flex flex-wrap items-center gap-2.5">{desligar}</div>}
      </Moldura>
    );
  }

  // ── o resumo da noite ──
  return (
    <Moldura estado={<Chip tom="ok">ligado</Chip>} dado={noite.semFila ? 'semfila' : 'ligado'}>
      {noite.semFila && (
        <Alerta tom="atencao" icone={TriangleAlert} papel="status">
          {noite.sozinhos > 0 || noite.semConferir === 0 ? (
            <>
              <b className="font-semibold">A fila do Regem não chegou para parte da noite de {diaDaNoite(noite.noite)}.</b> Nessa parte, o Farol não
              confirmou nada sozinho: veio para você a amostra de sempre.
            </>
          ) : (
            <>
              <b className="font-semibold">A fila do Regem não chegou na noite de {diaDaNoite(noite.noite)}.</b> Sem ela, o Farol não confirma nada
              sozinho: veio para você a amostra de sempre.
            </>
          )}
        </Alerta>
      )}
      <ResumoDaNoite noite={noite} />
      {bloco}
      {regra}
      <p className="max-w-[82ch]">
        1 em {r.auditoriaUmEm} dos confirmados sozinhos também vem para você, para conferir o Farol. Cada lanche em &ldquo;Para conferir&rdquo; é 1
        toque: o pedido que bate vem marcado, ou a lista curta dos abertos. A parte sozinha cresce conforme os ingredientes chegam à meta.
        {noite.esperando > 0 ? ` Desta noite, ${plural(noite.esperando, 'lanche ainda espera', 'lanches ainda esperam')} conferência.` : ''}
      </p>
      {erroDaMudanca}
      <div className="flex flex-wrap items-center gap-2.5">
        {noite.sozinhos > 0 && (
          <Botao onClick={aoVerSozinhos} data-ver-sozinhos>
            Ver os confirmados sozinhos
          </Botao>
        )}
        {desligar}
      </div>
    </Moldura>
  );
}

function Moldura({ estado, dado, children }: { estado: ReactNode; dado: string; children: ReactNode }) {
  return (
    <section className={`${CARTAO} flex flex-col gap-3 px-[18px] py-4 max-sm:px-3.5`} aria-labelledby="t-automatico" data-treino-automatico={dado}>
      <header className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
        <span className="inline-grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] bg-farol-facho-leve text-farol-facho-tinta" aria-hidden>
          <Zap className="h-[18px] w-[18px]" />
        </span>
        <h3 id="t-automatico" className="font-display text-2xl font-black uppercase leading-[1.1]">
          Treino automático
        </h3>{' '}
        {estado}
      </header>
      {children}
    </section>
  );
}

/** A linha da noite, a barra com as partes e a legenda (os números escritos, para quem não vê a barra). */
function ResumoDaNoite({ noite }: { noite: NoiteDoTreino }) {
  const partes: Parte[] = [
    { classe: 'bg-farol-ok', rotulo: 'confirmados sozinhos', n: noite.sozinhos },
    { classe: 'bg-farol-facho', rotulo: 'para você', n: noite.paraVoce },
    { classe: 'bg-farol-graf-na shadow-[inset_0_0_0_1px_rgb(var(--borda-forte))]', rotulo: 'sem ingrediente visto (só o pão)', n: noite.semIngrediente },
    {
      classe: '[background-image:repeating-linear-gradient(135deg,rgb(var(--borda-forte))_0_4px,rgb(var(--realce))_4px_8px)]',
      rotulo: 'sem conferir, sem a fila',
      n: noite.semConferir,
    },
  ];
  const visiveis = partes.filter((p) => p.n > 0);
  const total = Math.max(1, noite.lidos);
  const frasePartes = visiveis.map((p) => `${numero(p.n)} ${p.rotulo}`);
  const dia = diaDaNoite(noite.noite);
  return (
    <>
      <p className="text-[15px] leading-normal" data-noite={noite.noite}>
        <b className="font-bold">Noite de {dia}:</b> {plural(noite.lidos, 'lanche lido', 'lanches lidos')} · {numero(noite.sozinhos)}{' '}
        {noite.sozinhos === 1 ? 'confirmado sozinho' : 'confirmados sozinhos'} · {numero(noite.paraVoce)} para você · {numero(noite.semIngrediente)} sem
        ingrediente visto
      </p>
      <span
        className="flex h-3.5 overflow-hidden rounded-full bg-farol-realce"
        role="img"
        aria-label={`Noite de ${dia}: de ${plural(noite.lidos, 'lanche lido', 'lanches lidos')}, ${frasePartes.join(', ')}`}
      >
        {visiveis.map((p) => (
          <i key={p.rotulo} className={`block h-full ${p.classe}`} style={{ width: `${((100 * p.n) / total).toFixed(2)}%` }} />
        ))}
      </span>
      <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1.5 p-0 text-[12.5px]">
        {visiveis.map((p) => (
          <li key={p.rotulo} className="inline-flex items-center gap-1.5">
            <i className={`h-[11px] w-[11px] shrink-0 rounded-[3px] ${p.classe}`} aria-hidden />
            {p.rotulo}: {numero(p.n)}
          </li>
        ))}
      </ul>
    </>
  );
}
