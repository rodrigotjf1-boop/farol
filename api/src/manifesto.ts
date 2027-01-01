// O MANIFESTO da porta de integração (Padrão DMS §13; Hub DMS, F4 parte A; pacote 0.7.2): a documentação pública da
// porta das fichas, montada do código — as duas rotas, os limites (as constantes da própria porta), os exemplos e a
// credencial (o acesso próprio). Servido SEM credencial em `/.well-known/dms-manifesto`, fora da guarda de partida (não
// usa o banco), e guardado em `docs/dms-manifesto.json`: o teste confere que o arquivo é o que o código monta, e
// `ATUALIZAR_MANIFESTO=1` regrava.
//
// As fichas não têm permissão nomeada: o código de acesso tem um uso só (enviar e consultar as fichas da loja
// escolhida), dito no termo que a diretoria aceita ao criar o código (`termo-do-acesso.ts`). Desde 01/01/2027 (1.1.0), a
// porta tem também o recorte do caixa e como está cada câmera: só para o Regem, com a credencial da distribuição
// (`fart_`, o token do transporte com o tipo `recorte`) — o código de acesso das fichas NÃO abre essas rotas, e cada
// uma delas diz a credencial que aceita. Fica de fora o que não é a porta: o console, o agente da loja, a distribuição,
// a entrega dos alertas e o lado de cliente do Regem.

import type { FastifyInstance } from 'fastify';

import { CAMINHO_MANIFESTO, montarManifesto, type ManifestoDms } from './dms/integracao-dms.js';
import {
  LIMITE_DE_CONSULTAS_DA_CONTA_POR_MINUTO,
  LIMITE_DE_CONSULTAS_POR_MINUTO,
  LIMITE_DE_ENVIOS_DA_CONTA_POR_HORA,
  LIMITE_DE_ENVIOS_POR_HORA,
  LIMITE_DE_VALIDACOES_POR_HORA,
} from './rotas/acessos.js';
import { LIMITE_DE_LEITURAS_DA_EMPRESA_POR_MINUTO, LIMITE_DE_LEITURAS_POR_MINUTO, LIMITE_DE_RECORTES_POR_HORA } from './rotas/recorte.js';

/** O endereço público da API: o manifesto é o mesmo em todo ambiente (o arquivo do repositório confere com ele). */
export const BASE_DO_MANIFESTO = 'https://api.monitorfarol.com.br';

/** A versão do contrato da porta (Padrão §12). */
export const VERSAO_DO_CONTRATO = '1.2.0';

const FICHAS = '/v1/integracao/fichas';
const RECORTES = '/v1/integracao/recortes';
const UM_RECORTE = '/v1/integracao/recortes/{id}';
const CAMERAS = '/v1/integracao/cameras';

/** A credencial das rotas do recorte no manifesto: cada rota diz a dela, e o topo segue sendo o das fichas. */
const CREDENCIAL_DO_RECORTE = 'credencialDaDistribuicao';

// Os exemplos são os da documentação da porta (`docs/integracao-fichas.md`), fictícios.
const ENVIO = {
  produtos: [
    {
      nome: 'X-Burger',
      codigo: '1042',
      categoria: 'Burgers',
      cozinha: true,
      ingredientes: [
        { nome: 'Pão brioche', quantidade: 1, unidade: 'unidade' },
        { nome: 'Blend da casa', quantidade: 120, unidade: 'g' },
        { nome: 'Queijo prato', quantidade: 2, unidade: 'fatia' },
      ],
      variacoes: [
        { nome: 'Simples', fator: 1 },
        { nome: 'Duplo', fator: 2 },
      ],
      adicionais: [
        { nome: 'Bacon', faz: 'acrescenta', ingrediente: 'Bacon fatiado', quantidade: 20, unidade: 'g' },
        { nome: 'Ponto da carne', faz: 'observacao' },
      ],
    },
    { nome: 'Refrigerante lata', cozinha: false },
  ],
};

// Os do recorte são os do contrato entre os produtos (`contratos/recorte-do-caixa.json`); o teste confere que são iguais.
const PEDIDO_DO_RECORTE = { loja_regem_id: '3b1f0a5e-7a44-4f5e-8c57-1f6f2f0f9d33', caixa: 'Caixa 1', hora: '2026-12-27T00:14:20.000Z' };
const RECORTE_PEDIDO = {
  recorte: {
    id: '0b8f3c1e-1c67-4b0c-9f0e-5a8e6a1d4b44',
    situacao: 'pedido',
    motivo: null,
    frase: null,
    caixa: 'Caixa 1',
    hora: '2026-12-27T00:14:20.000Z',
    instante: null,
    camera: 'Balcão',
    canal: 2,
    relogio: null,
    pedido_em: '2026-12-27T12:00:00.000Z',
    pronto_em: null,
    vence_em: '2026-12-28T12:00:00.000Z',
    imagem: null,
  },
};
const RECORTE_PRONTO = {
  recorte: {
    ...RECORTE_PEDIDO.recorte,
    situacao: 'pronto',
    instante: '2026-12-27T00:14:21.000Z',
    relogio: { adiantado_s: 420, medido_em: '2026-12-27T12:00:08.000Z' },
    pronto_em: '2026-12-27T12:00:12.000Z',
    imagem: {
      tipo: 'image/jpeg',
      largura: 640,
      altura: 360,
      marca: 'd20f6ffd523b78a86cd2f916fa34af5d1918d75f7b142237c752ad6b254213ab',
      base64: '/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==',
    },
  },
};
const CAMERAS_DA_LOJA = {
  agora: '2026-12-27T12:00:00.000Z',
  programa: { ligado: true, visto_em: '2026-12-27T11:59:52.000Z', manda_recorte: true },
  cameras: [
    {
      id: '6f0c1a52-3c0e-4f0e-9a53-0d6f3f5b7a11',
      nome: 'Balcão',
      canal: 2,
      setor: 'Atendimento',
      caixas: ['Caixa 1'],
      confere: ['Fila no balcão'],
      imagem: 'com',
      vista_em: '2026-12-27T11:00:00.000Z',
      sem_imagem_desde: null,
      quedas: [],
      relogio: { adiantado_s: 420, medido_em: '2026-12-27T12:00:08.000Z' },
      gravacao: { mais_antiga: '2026-12-26T18:10:00.000Z', medida_em: '2026-12-27T09:00:12.000Z' },
    },
  ],
};

const LEITURAS_DO_RECORTE = [
  { porMinuto: LIMITE_DE_LEITURAS_DA_EMPRESA_POR_MINUTO, por: 'empresa' },
  { porMinuto: LIMITE_DE_LEITURAS_POR_MINUTO, por: 'chave' },
] as const;

let guardado: ManifestoDms | null = null;

/** O manifesto da porta (montado uma vez: é o mesmo enquanto o processo vive). */
export function manifestoDaPorta(): ManifestoDms {
  guardado ??= comACredencialDoRecorte(montarManifesto({
    produto: 'farol',
    versao: VERSAO_DO_CONTRATO,
    titulo: 'Porta das fichas do Farol',
    descricao:
      'O sistema da loja (o PDV, o ERP) envia as fichas técnicas do cardápio e consulta o que o Farol tem dele. A ' +
      'credencial é o código de acesso que a diretoria cria no console, para uma loja; ele não abre câmeras, alertas, ' +
      'análises nem outra loja. O Regem, com a credencial da distribuição, pede também o recorte do caixa (uma imagem ' +
      'da área marcada, numa hora, com os rostos apagados dentro da loja) e lê como está cada câmera, sem imagem.',
    base: BASE_DO_MANIFESTO,
    permissoes: {
      'recortes.ler': {
        frase: 'Pedir uma imagem do balcão do caixa numa hora, sem rosto, e mandar apagar. O vídeo não sai da loja.',
        classes: ['dms'],
        sensivel: true,
      },
      'cameras.ler': {
        frase: 'Ver quais câmeras estão com imagem e se o relógio do gravador está certo. Nenhuma imagem.',
        classes: ['dms'],
        sensivel: false,
      },
    },
    limite: [
      { porMinuto: LIMITE_DE_CONSULTAS_POR_MINUTO, por: 'chave' },
      { porMinuto: LIMITE_DE_CONSULTAS_DA_CONTA_POR_MINUTO, por: 'empresa' },
    ],
    rotas: [
      {
        metodo: 'PUT',
        caminho: FICHAS,
        resumo:
          'Envia as fichas da loja do código: o envio é o cardápio inteiro e substitui o que o Farol tinha. Com ' +
          `?somente_validar=true, só confere (cota própria: ${LIMITE_DE_VALIDACOES_POR_HORA} por hora, por código).`,
        permissao: null,
        escrita: 'substituicao',
        limite: [
          { porHora: LIMITE_DE_ENVIOS_POR_HORA, por: 'chave' },
          { porHora: LIMITE_DE_ENVIOS_DA_CONTA_POR_HORA, por: 'empresa' },
        ],
        exemploPedido: ENVIO,
        exemploResposta: { resultado: 'atualizada', produtos: 2, com_ficha: 1, sem_ficha: ['Refrigerante lata'], de_fora: [], soltos: [], problemas: 0 },
      },
      {
        metodo: 'GET',
        caminho: FICHAS,
        resumo: 'Confere o código e o último envio: o sistema, a loja, quando chegou, quantos produtos e até quando o código vale.',
        permissao: null,
        exemploResposta: { sistema: 'PDV da Casa', loja: 'Loja Centro', recebido_em: '2026-10-11T17:02:11.000Z', produtos: 2, com_ficha: 1, vence_em: '2027-10-11T17:02:11.000Z' },
      },
      {
        metodo: 'POST',
        caminho: RECORTES,
        resumo:
          'Pede o recorte do caixa numa hora. Responde 202 com a situação "pedido"; quando não dá, responde 200 com ' +
          '"sem_recorte" e o motivo (falta marcar a área, o programa da loja desligado). A mesma chave devolve o mesmo recorte.',
        permissao: 'recortes.ler',
        escrita: 'chave',
        status: 202,
        limite: [{ porHora: LIMITE_DE_RECORTES_POR_HORA, por: 'empresa' }],
        exemploPedido: PEDIDO_DO_RECORTE,
        exemploResposta: RECORTE_PEDIDO,
      },
      {
        metodo: 'GET',
        caminho: UM_RECORTE,
        resumo: 'Busca o recorte (com loja_regem_id na consulta): a imagem, quando está pronta, ou por que não há. A imagem espera 24 horas.',
        permissao: 'recortes.ler',
        limite: LEITURAS_DO_RECORTE,
        exemploResposta: RECORTE_PRONTO,
      },
      {
        metodo: 'DELETE',
        caminho: UM_RECORTE,
        resumo: 'Apaga o recorte (com loja_regem_id na consulta) e confirma. Apagar de novo responde igual.',
        permissao: 'recortes.ler',
        escrita: 'substituicao',
        limite: LEITURAS_DO_RECORTE,
        exemploResposta: { recorte: { id: RECORTE_PEDIDO.recorte.id, situacao: 'apagado', apagado_em: '2026-12-27T12:00:20.000Z' } },
      },
      {
        metodo: 'GET',
        caminho: CAMERAS,
        resumo:
          'Como está cada câmera da loja (com loja_regem_id na consulta): com ou sem imagem, desde quando, as quedas dos 7 ' +
          'dias, o relógio do gravador e a gravação mais antiga que ele ainda tem. Sem imagem nenhuma. "nao_sei" quando ' +
          'ninguém olhou a câmera; gravacao nula quando o programa da loja ainda não mediu.',
        permissao: 'cameras.ler',
        limite: LEITURAS_DO_RECORTE,
        exemploResposta: CAMERAS_DA_LOJA,
      },
    ],
    credenciais: ['acesso_proprio'],
  }));
  return guardado;
}

/**
 * As rotas do recorte dizem a credencial DELAS: o topo do manifesto é o código de acesso das fichas, e sem isto quem lê
 * o documento entenderia que ele abre as câmeras.
 */
function comACredencialDoRecorte(m: ManifestoDms): ManifestoDms {
  const doc = m as unknown as {
    components: { securitySchemes: Record<string, unknown> };
    paths: Record<string, Record<string, Record<string, unknown>>>;
  };
  doc.components.securitySchemes[CREDENCIAL_DO_RECORTE] = {
    type: 'http',
    scheme: 'bearer',
    description: 'O token fart_ que a distribuição emite para o Regem, com o tipo "recorte". Não é dado a parceiro nem à loja.',
  };
  for (const caminho of [RECORTES, UM_RECORTE, CAMERAS]) {
    for (const operacao of Object.values(doc.paths[caminho] ?? {})) operacao.security = [{ [CREDENCIAL_DO_RECORTE]: [] }];
  }
  return m;
}

/** A rota do manifesto, sem credencial. */
export function rotaDoManifesto(app: FastifyInstance): void {
  app.get(CAMINHO_MANIFESTO, async (_req, resposta) => {
    resposta.header('cache-control', 'public, max-age=300');
    return manifestoDaPorta();
  });
}
