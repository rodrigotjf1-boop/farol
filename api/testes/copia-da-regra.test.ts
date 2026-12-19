// =====================================================================
// A cópia da regra da bancada na API (B3)
// =====================================================================
// O treino automático roda na nuvem com a MESMA regra do "Certo" do console:
// `api/src/bancada/` é uma cópia de `web/componentes/treino/regra-da-bancada.ts`
// e `passos-puros.ts`, feita por `api/scripts/copiar-regra-da-bancada.mjs`.
// Aqui: a cópia está em dia, a chave do ingrediente é a mesma nos dois
// lados, e a cópia decide como a tela.
// =====================================================================

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { copia, velhas } from '../scripts/copiar-regra-da-bancada.mjs';
import { treinoAutomatico as daApi } from '../src/bancada/regra-da-bancada.ts';
import { chaveDoIngrediente as chaveDaApi } from '../src/ingredientes.ts';
import { chaveDoIngrediente as chaveDaTela } from '../../web/componentes/fichas/chave-do-ingrediente.ts';
import { treinoAutomatico as daTela } from '../../web/componentes/treino/regra-da-bancada.ts';

describe('a cópia da regra da bancada na API', () => {
  it('está em dia com a tela (mudou lá: `node api/scripts/copiar-regra-da-bancada.mjs`)', () => {
    assert.deepEqual(velhas(), []);
  });

  it('troca só os imports conhecidos, com fim de linha LF; import desconhecido reprova', () => {
    const texto = "import type { X } from '@/lib/api';\r\nimport { chaveDoIngrediente } from '../fichas/chave-do-ingrediente';\r\nimport { a } from './passos-puros';\r\nconst y = 1;\r\n";
    const saida = copia('x.ts', texto);
    assert.match(saida, /^\/\/ GERADO por api\/scripts\/copiar-regra-da-bancada\.mjs a partir de web\/componentes\/treino\/x\.ts/);
    assert.ok(saida.endsWith("import type { X } from './tipos.js';\nimport { chaveDoIngrediente } from '../ingredientes.js';\nimport { a } from './passos-puros.js';\nconst y = 1;\n"));
    assert.ok(!saida.includes('\r'));
    assert.throws(() => copia('x.ts', "import { b } from 'react';\n"), /import que a cópia não sabe trocar: 'react'/);
  });

  it('a chave do ingrediente é a mesma na API e na tela', () => {
    for (const nome of ['Pão de Brioche', 'Pão Brioche', 'Blend 90 g', 'Blend 90gramas', 'Queijos', 'Pães', 'Do', 'Anéis de cebola', 'Molho  Barbecue!', 'Hambúrguer 120,5 g']) {
      assert.equal(chaveDaApi(nome), chaveDaTela(nome), nome);
    }
  });

  it('decide como a tela', () => {
    const fichas = (...produtos: string[]) => ({ fichas: produtos, adicional: [] as string[] });
    const etapa = (n: number, leu: string, nota = 0.8) => ({
      hora: new Date(Date.UTC(2026, 11, 18, 20, 0, n)).toISOString(),
      lado: 'outro' as const,
      inicio: false,
      leu,
      candidatos: [leu],
      vezes: 1,
      quadro: n,
      quadroId: `q${n}`,
      tipo: 'passo' as const,
      nota,
    });
    const lanche = {
      id: 'lanche-1',
      porPassos: true,
      pecas: null,
      etapas: [etapa(1, 'Blend 90g'), etapa(2, 'Queijo cheddar'), etapa(3, 'Bacon', 0.7)],
      produtos: [
        { id: 'p08', nome: 'Numero 08' },
        { id: 'p10', nome: 'Numero 10' },
      ],
      ingredientes: ['Pão brioche', 'Blend 90g', 'Queijo cheddar', 'Bacon'],
      lanchesDoIngrediente: {
        'Pão brioche': fichas('Numero 08', 'Numero 10'),
        'Blend 90g': fichas('Numero 08', 'Numero 10'),
        'Queijo cheddar': fichas('Numero 08', 'Numero 10'),
        Bacon: fichas('Numero 08'),
      },
      outrosNomes: {},
      naoSeVe: [],
    };
    const pedido = (id: string, numero: number, descricao: string) => ({
      id,
      numero,
      origem: null,
      canal: null,
      consumo: null,
      etapa: 'preparo' as const,
      alterado: false,
      entrouEm: '2026-12-18T20:00:00.000Z',
      saiuEm: null,
      canceladoEm: null,
      itens: [{ id: null, produtoId: null, fichaId: null, descricao, quantidade: 1, variacao: null, escolhas: [], escolhasEmTexto: null, observacao: null, removido: false }],
    });
    for (const pedidos of [[pedido('a', 49, 'Numero 08')], [pedido('a', 49, 'Numero 08'), pedido('b', 50, 'Numero 10')], [pedido('b', 50, 'Numero 10')], []]) {
      const naApi = daApi(lanche, pedidos);
      assert.deepEqual(naApi, daTela(lanche, pedidos));
    }
    assert.equal(daApi(lanche, [pedido('a', 49, 'Numero 08')]).decisao, 'sozinho');
  });
});
