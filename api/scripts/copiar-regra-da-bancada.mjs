// =====================================================================
// A cópia da regra da bancada para a API (B3)
// =====================================================================
// O treino automático roda na nuvem, quando o lanche chega da loja, com a
// MESMA regra do "Certo" do console (`web/componentes/treino/
// regra-da-bancada.ts` e `passos-puros.ts`). A imagem da API não leva a pasta
// `web/`: este script copia os dois arquivos para `api/src/bancada/`, trocando
// só os imports (os tipos vêm de `api/src/bancada/tipos.ts`, a chave do
// ingrediente de `api/src/ingredientes.ts`). Nada mais muda.
//
//   node api/scripts/copiar-regra-da-bancada.mjs             → grava a cópia
//   node api/scripts/copiar-regra-da-bancada.mjs --conferir  → só confere (sai 1 se está velha)
//
// O teste `api/testes/copia-da-regra.test.ts` reprova a cópia velha.
// =====================================================================

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const ORIGEM = 'web/componentes/treino';
export const DESTINO = 'api/src/bancada';
export const ARQUIVOS = ['passos-puros.ts', 'regra-da-bancada.ts'];

/** Os imports da tela → os da API. Qualquer outro import reprova: a cópia não sabe trocar. */
const TROCAS = [
  ["'@/lib/api'", "'./tipos.js'"],
  ["'../fichas/chave-do-ingrediente'", "'../ingredientes.js'"],
  ["'./passos-puros'", "'./passos-puros.js'"],
];

const cabecalho = (arquivo) =>
  `// GERADO por api/scripts/copiar-regra-da-bancada.mjs a partir de ${ORIGEM}/${arquivo} — não editar aqui.\n` +
  `// Mudou lá: rodar \`node api/scripts/copiar-regra-da-bancada.mjs\` (o teste copia-da-regra.test.ts reprova a cópia velha).\n\n`;

/** A cópia de um arquivo: o cabeçalho, o texto com fim de linha LF e os imports trocados. */
export function copia(arquivo, texto) {
  let saida = texto.replace(/\r\n/g, '\n');
  for (const [de, para] of TROCAS) saida = saida.split(`from ${de}`).join(`from ${para}`);
  const conhecidos = new Set(TROCAS.map(([, para]) => para));
  const outros = [...saida.matchAll(/\bfrom ('[^']*'|"[^"]*")/g)].map((m) => m[1]).filter((i) => !conhecidos.has(i));
  if (outros.length) throw new Error(`${arquivo}: import que a cópia não sabe trocar: ${outros.join(', ')}`);
  return cabecalho(arquivo) + saida;
}

/** As cópias como devem estar: o nome do arquivo → o texto. */
export function gerar() {
  return Object.fromEntries(ARQUIVOS.map((a) => [a, copia(a, readFileSync(path.join(raiz, ORIGEM, a), 'utf8'))]));
}

/** As cópias que estão velhas (ou faltam). */
export function velhas() {
  return Object.entries(gerar())
    .filter(([a, texto]) => {
      const destino = path.join(raiz, DESTINO, a);
      return !existsSync(destino) || readFileSync(destino, 'utf8').replace(/\r\n/g, '\n') !== texto;
    })
    .map(([a]) => a);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const lista = velhas();
  if (process.argv.includes('--conferir')) {
    for (const a of lista) console.error(`cópia velha: ${DESTINO}/${a}`);
    if (!lista.length) console.log('cópia em dia');
    process.exit(lista.length ? 1 : 0);
  }
  const textos = gerar();
  for (const a of lista) {
    writeFileSync(path.join(raiz, DESTINO, a), textos[a]);
    console.log(`copiado: ${DESTINO}/${a}`);
  }
  if (!lista.length) console.log('cópia em dia');
}
