// =====================================================================
// O recorte do caixa e como está cada câmera — a conta, sem banco
// =====================================================================
// O Regem abre um caso do caixa e pede UMA imagem: a área do caixa, numa
// hora, sem rosto. Quem corta e apaga o rosto é o programa da loja; aqui
// se decide QUAL câmera e QUAL área atendem o pedido, com que palavras se
// diz "não deu" e como está cada câmera. Tudo função pura: a rota
// (`rotas/recorte.ts`) busca e grava.
//
// O contrato dos três lados é `contratos/recorte-do-caixa.json`.
// =====================================================================

import { FRACAO_SEM_IMAGEM, MINIMO_DE_OLHADAS } from './resultados.js';

/** O que o agente declara quando sabe cortar o caixa (`contratos/o-que-o-agente-sabe.json`). */
export const SABE_RECORTE = 'recorte';

/** Área que pega mais que isto da imagem não é a do caixa: é a imagem quase inteira, e ela não sai da loja. */
export const AREA_MAIOR = 0.6;
/** O lado maior do recorte, em pontos. */
export const LADO_MAIOR = 960;
export const MAX_DA_IMAGEM = 1_500_000;
/** Quanto a imagem espera na nuvem por quem pediu. */
export const VIDA_DA_IMAGEM_H = 24;
/** A linha do pedido, já sem imagem, sai depois disto. */
export const VIDA_DA_LINHA_DIAS = 7;
/** Quanto o pedido espera o programa da loja pegar, e quanto espera a resposta depois disso. */
export const ESPERA_DO_PEDIDO_MIN = 3;
export const ESPERA_DA_RESPOSTA_MIN = 4;

/** Por que não há recorte, com a frase de quem lê na loja. */
export const MOTIVOS = {
  falta_a_area: 'Falta marcar a área deste caixa numa câmera do Farol.',
  area_larga: 'A área marcada para este caixa pega quase a imagem toda. Marque só o balcão.',
  sem_camera: 'A loja não tem câmera ligada no Farol.',
  sem_imagem_na_hora: 'A câmera não gravou nessa hora.',
  hora_apagada: 'O gravador da loja já apagou essa hora.',
  ainda_gravando: 'O gravador ainda está fechando esse trecho. Peça de novo em alguns minutos.',
  programa_desligado: 'O programa do Farol na loja está desligado.',
  programa_antigo: 'O programa do Farol na loja precisa ser atualizado para mandar o recorte.',
  sem_como_apagar_rosto: 'O computador da loja não consegue apagar os rostos. Sem isso, a imagem não sai de lá.',
  gravador_fora: 'O gravador da loja não respondeu.',
  falhou: 'O programa da loja não conseguiu tirar o recorte.',
} as const;

export type Motivo = keyof typeof MOTIVOS;

export const ehMotivo = (v: unknown): v is Motivo => typeof v === 'string' && Object.prototype.hasOwnProperty.call(MOTIVOS, v);

/** O nome do caixa para comparar: sem acento, sem maiúscula, sem traço. "Caixa-1" é "caixa 1". */
export function nomeParaComparar(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Câmera onde a pessoa se troca ou se lava não entra em lugar nenhum daqui: nem na lista, nem no recorte.
const LUGAR_PROIBIDO = /\b(banheir\w*|lavabo\w*|sanitari\w*|toalet\w*|wc|vestiari\w*|provador\w*|dormitori\w*|alojament\w*|chuveir\w*)\b/;

export const lugarProibido = (...nomes: (string | null | undefined)[]): boolean =>
  nomes.some((n) => typeof n === 'string' && LUGAR_PROIBIDO.test(nomeParaComparar(n)));

/** Quanto da imagem o retângulo em volta da área ocupa (0 a 1). Desenho torto vale 1: não serve. */
export function parteDaImagem(poligono: unknown): number {
  if (!Array.isArray(poligono) || poligono.length < 3) return 1;
  const xs: number[] = [];
  const ys: number[] = [];
  for (const p of poligono) {
    if (!Array.isArray(p) || typeof p[0] !== 'number' || typeof p[1] !== 'number' || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return 1;
    xs.push(Math.min(1, Math.max(0, p[0])));
    ys.push(Math.min(1, Math.max(0, p[1])));
  }
  return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
}

export type AreaDaLoja = {
  zonaId: string;
  zonaNome: string;
  poligono: unknown;
  papel: string;
  principal: boolean;
  pontoId: string;
  pontoNome: string;
  canal: number | null;
  setor: string;
};

export type Escolha =
  | { ok: true; area: AreaDaLoja }
  | { ok: false; motivo: 'sem_camera' | 'falta_a_area' | 'area_larga'; areasMarcadas: string[]; area?: AreaDaLoja };

/**
 * A área do caixa pedido, entre as áreas de todas as câmeras ligadas da loja (`areas` traz também as que não são de
 * caixa: é como se sabe que a loja tem câmera). A área do caixa é um quadro com o papel "caixa" e o nome do caixa — a
 * imagem completa da câmera nunca serve, tenha o nome que tiver.
 */
export function areaDoCaixa(areas: AreaDaLoja[], caixa: string): Escolha {
  const liberadas = areas.filter((a) => !lugarProibido(a.pontoNome, a.setor, a.zonaNome));
  if (liberadas.length === 0) return { ok: false, motivo: 'sem_camera', areasMarcadas: [] };
  const doCaixa = liberadas.filter((a) => a.papel === 'caixa' && !a.principal);
  const marcadas = [...new Set(doCaixa.map((a) => a.zonaNome))].sort((a, b) => (a < b ? -1 : 1));
  const procurado = nomeParaComparar(caixa);
  const iguais = doCaixa.filter((a) => nomeParaComparar(a.zonaNome) === procurado);
  if (procurado === '' || iguais.length === 0) return { ok: false, motivo: 'falta_a_area', areasMarcadas: marcadas };
  // Duas câmeras no mesmo caixa: a da área mais fechada, que é a que menos mostra o resto da loja.
  const servem = iguais
    .map((area) => ({ area, parte: parteDaImagem(area.poligono) }))
    .filter((x) => x.parte > 0 && x.parte <= AREA_MAIOR)
    .sort((a, b) => a.parte - b.parte || (a.area.zonaId < b.area.zonaId ? -1 : 1));
  if (servem.length === 0) return { ok: false, motivo: 'area_larga', areasMarcadas: marcadas, area: iguais[0] };
  return { ok: true, area: servem[0]!.area };
}

// ───────────────────────── como está cada câmera ─────────────────────────

export type HoraOlhada = { hora: Date; capturas: number; semImagem: number };

export type ImagemDaCamera = {
  imagem: 'com' | 'sem' | 'nao_sei';
  /** A última hora em que a loja olhou esta câmera. */
  vistaEm: string | null;
  semImagemDesde: string | null;
  /** O começo de cada queda dos 7 dias, a mais nova primeiro. Uma queda vai até a imagem voltar. */
  quedas: string[];
};

/**
 * Se a câmera está com imagem, desde quando não está e quantas vezes parou. Sai do resumo por hora que a loja já manda:
 * a precisão é a hora cheia. Hora com poucas olhadas não decide nada, e câmera que ninguém olha é "não sei" — nunca
 * "com imagem".
 */
export function imagemDaCamera(horas: HoraOlhada[], agora: Date): ImagemDaCamera {
  const servem = horas
    .filter((h) => h.capturas >= MINIMO_DE_OLHADAS)
    .sort((a, b) => a.hora.getTime() - b.hora.getTime());
  const quedas: string[] = [];
  let caida: string | null = null;
  for (const h of servem) {
    const sem = h.semImagem / h.capturas >= FRACAO_SEM_IMAGEM;
    if (sem && caida === null) {
      caida = h.hora.toISOString();
      quedas.unshift(caida);
    } else if (!sem) {
      caida = null;
    }
  }
  const ultima = servem[servem.length - 1];
  if (!ultima) return { imagem: 'nao_sei', vistaEm: null, semImagemDesde: null, quedas };
  const vistaEm = ultima.hora.toISOString();
  // A loja fecha e ninguém olha de madrugada: a última olhada de até um dia ainda diz como a câmera estava.
  if (agora.getTime() - ultima.hora.getTime() > 24 * 3_600_000) return { imagem: 'nao_sei', vistaEm, semImagemDesde: null, quedas };
  return { imagem: caida ? 'sem' : 'com', vistaEm, semImagemDesde: caida, quedas };
}
