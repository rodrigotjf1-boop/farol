// =====================================================================
// A cor e a meta de cada ingrediente na bancada (B2, migration 066)
// =====================================================================
// O protótipo aprovado pelo dono em 17/12/2026 (`mockups/farol-bancada-pintada.html`,
// "Ingredientes", decisões BA-3 e BA-4):
//
//   • a COR pinta a caixa do ingrediente no vídeo, o passo na fila e a
//     etiqueta. Quem configura a loja escolhe uma das 12 da paleta; sem
//     escolha, vale a AUTOMÁTICA: na ordem das fichas, a cor que menos
//     aparece entre os ingredientes que entram nos mesmos lanches (a
//     primeira da paleta no empate). Duas caixas da mesma cor só confundem
//     no MESMO lanche. A automática não olha as escolhidas: escolher a cor
//     de um ingrediente nunca muda a de outro. O pão (vai pela ficha) e o
//     que não se vê de cima não têm cor;
//   • a META: os exemplos da bancada que o ingrediente precisa (50, 100,
//     120, 150 ou 200; o padrão é 100) e 9 em 10 reconhecidos nos últimos
//     50 lanches conferidos com ele. Na meta, a conferência deixa de cobrar
//     o passo dele e confere 1 em 20 (`web/componentes/treino/meta-do-ingrediente.ts`).
//
// A tela tem a mesma regra da meta (`situacaoDoIngrediente`): o teste
// `api/testes/cor-e-meta.test.ts` confere as duas lado a lado.
// =====================================================================

import { chaveDoIngrediente, type IngredienteDaLoja } from './ingredientes.js';
import { chaveQueConta, type OutrosNomes } from './outros-nomes.js';

/** As 12 cores, na ordem da paleta (`PALETA` em `web/componentes/treino/regra-da-bancada.ts`, as mesmas ids). */
export const CORES = ['vermelho', 'laranja', 'ambar', 'amarelo', 'lima', 'verde', 'turquesa', 'ciano', 'azul', 'anil', 'violeta', 'magenta'] as const;
export type IdDaCor = (typeof CORES)[number];
export const ehCor = (x: unknown): x is IdDaCor => typeof x === 'string' && (CORES as readonly string[]).includes(x);

/** As metas que a gaveta oferece, e a que vale sem escolha. */
export const METAS = [50, 100, 120, 150, 200] as const;
export const META_PADRAO = 100;
/** Os últimos lanches conferidos com o ingrediente que contam para "reconhece", e quantos deles têm de ser acerto (9 em 10). */
export const JANELA = 50;
export const ACERTO_NA_JANELA = 45;
/** Na meta, a conferência ainda cobra 1 passo em cada 20. */
export const CONFERE_UM_EM = 20;

/** O pão vai pela ficha (BA-7): não tem cor nem meta. */
export const ehPaoK = (k: string) => k.startsWith('pao');

/** A régua da meta. `presente`/`reconheceu`: nos últimos `JANELA` lanches conferidos com o ingrediente. */
export function naMeta(x: { exemplos: number; meta: number; presente: number; reconheceu: number }): boolean {
  return x.exemplos >= x.meta && x.presente >= JANELA && x.reconheceu >= ACERTO_NA_JANELA;
}

// ───────────────────────── os itens da loja ─────────────────────────

export type FotoNaLista = { id: string; largura: number | null; altura: number | null; legenda: string | null; criadoEm: string };
export type ItemDoBanco = {
  id: string;
  nome: string;
  tipo: 'item' | 'fora';
  visivel: boolean;
  cor: string | null;
  meta: number | null;
  fotos: FotoNaLista[];
  exemplos: number;
};

// Os itens da loja, com as fotos (sem os bytes) e quantos exemplos da bancada cada um tem — e os exemplos dos nomes
// escritos à mão fora das fichas (tipo 'fora', migration 053), que só contam quando o nome vale.
export const ITENS_DA_LOJA = `
  select b.id, b.nome, b.tipo, b.visivel, b.cor, b.meta,
         coalesce((
           select jsonb_agg(jsonb_build_object('id', f.id, 'largura', f.largura, 'altura', f.altura,
                                               'legenda', f.legenda, 'criadoEm', f.criado_em)
                            order by f.criado_em, f.id)
             from base_frame f
            where f.base_id = b.id and f.origem = 'foto'
         ), '[]'::jsonb) as fotos,
         (select count(*)::int from base_frame f where f.base_id = b.id and f.origem = 'bancada') as exemplos
    from base_conhecimento b
   where b.loja_id = $1 and b.tipo in ('item', 'fora')`;

/** O ingrediente das fichas com os registros dele somados. */
export type Junto = {
  id: string | null;
  visivel: boolean;
  fotos: FotoNaLista[];
  exemplos: number;
  /** A cor escolhida (nula = a automática) e a meta escolhida (nula = o padrão): as do registro que manda. */
  corSalva: IdDaCor | null;
  metaSalva: number | null;
};

/**
 * O mesmo ingrediente escrito de dois jeitos ("Pão de Brioche" na conferência, "Pão Brioche" na ficha) são dois
 * registros com a mesma chave: aqui é um só, com as fotos e os exemplos somados. Quem manda (o id, o "não se vê de
 * cima", a cor, a meta) é o registro com o nome da ficha; sem ele, o que tem mais fotos e exemplos. O OUTRO NOME
 * (migration 053: "Hambúrguer", juntado ao "Blend da casa") soma no ingrediente das fichas do mesmo jeito. O exemplo do
 * nome escrito à mão (tipo 'fora') só entra quando o nome vale — e nunca manda no ingrediente.
 */
export function juntarItens(ingredientes: IngredienteDaLoja[], itens: ItemDoBanco[], outros: OutrosNomes): (nome: string) => Junto | null {
  const nasFichas = new Set(ingredientes.map((i) => chaveDoIngrediente(i.nome)));
  const porChave = new Map<string, ItemDoBanco[]>();
  for (const i of itens) {
    const k = chaveQueConta(i.nome, outros);
    if (i.tipo === 'fora' && !nasFichas.has(k)) continue;
    porChave.set(k, [...(porChave.get(k) ?? []), i]);
  }
  return (nome: string) => {
    const grupo = porChave.get(chaveDoIngrediente(nome));
    if (!grupo) return null;
    const doIngrediente = grupo.filter((i) => i.tipo === 'item');
    const exato = doIngrediente.find((i) => i.nome.trim().toLowerCase() === nome.trim().toLowerCase());
    const principal = exato ?? [...doIngrediente].sort((a, b) => b.fotos.length + b.exemplos - (a.fotos.length + a.exemplos))[0];
    return {
      id: principal?.id ?? null,
      visivel: principal?.visivel ?? true,
      fotos: grupo.flatMap((i) => i.fotos),
      exemplos: grupo.reduce((s, i) => s + i.exemplos, 0),
      corSalva: ehCor(principal?.cor) ? principal.cor : null,
      metaSalva: principal?.meta ?? null,
    };
  };
}

// ───────────────────────── as cores ─────────────────────────

/**
 * A cor de cada ingrediente no vídeo, pela chave: a escolhida; sem ela, a automática. Nula = não tem cor (o pão e o que
 * não se vê de cima). `ingredientes` na ordem das fichas (`ingredientesDaBase`).
 */
export function coresDosIngredientes(
  ingredientes: IngredienteDaLoja[],
  juntos: (nome: string) => Pick<Junto, 'visivel' | 'corSalva'> | null,
): Map<string, IdDaCor | null> {
  const saida = new Map<string, IdDaCor | null>();
  // a automática: para cada produto, as cores automáticas que já entraram nele
  const noProduto = new Map<string, IdDaCor[]>();
  for (const i of ingredientes) {
    const k = chaveDoIngrediente(i.nome);
    if (saida.has(k)) continue;
    const j = juntos(i.nome);
    if (ehPaoK(k) || (j && !j.visivel)) {
      saida.set(k, null);
      continue;
    }
    const produtos = [...new Set(i.produtos.map((p) => p.produtoId))];
    const conta = new Map<IdDaCor, number>();
    for (const p of produtos) for (const c of noProduto.get(p) ?? []) conta.set(c, (conta.get(c) ?? 0) + 1);
    let auto: IdDaCor = CORES[0];
    for (const c of CORES) if ((conta.get(c) ?? 0) < (conta.get(auto) ?? 0)) auto = c;
    for (const p of produtos) noProduto.set(p, [...(noProduto.get(p) ?? []), auto]);
    saida.set(k, j?.corSalva ?? auto);
  }
  return saida;
}

/** A meta que vale: a escolhida, senão o padrão. */
export const metaQueVale = (metaSalva: number | null | undefined): number => metaSalva ?? META_PADRAO;
