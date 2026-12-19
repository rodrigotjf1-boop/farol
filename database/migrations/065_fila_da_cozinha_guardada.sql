-- =====================================================================
-- Farol · migration 065 — a fila da cozinha guardada (BA-8)
-- =====================================================================
-- B1 da bancada pintada (protótipo aprovado pelo dono em 17/12/2026,
-- decisão BA-8): a nuvem do Farol lê a fila da cozinha do Regem de 30 em
-- 30 segundos enquanto a cozinha tem movimento e guarda cada pedido com
-- os itens, as retiradas, os adicionais e a hora em que entrou e saiu —
-- sem dado de cliente (o Regem nem manda) — por 30 dias. É o que deixa a
-- gaveta do lanche mostrar "Pedidos abertos no KDS às HH:MM", sem pacote
-- novo na loja.
--
-- **pedido_da_cozinha** — um pedido da fila, por loja do Farol. A chave é
-- o id do pedido no Regem: ler de novo atualiza a mesma linha. A hora em
-- que entrou, começou, ficou pronto, saiu e foi cancelado é a do Regem;
-- `itens` é a lista no formato do Farol (`api/src/fila-da-cozinha.ts`).
-- O pedido que some da fila do Regem fica como foi visto por último.
--
-- **cozinha_leitura** — o estado da leitura de cada loja: quando ler de
-- novo, quem está lendo agora (a vez, que vale entre réplicas), a versão
-- do Regem da última leitura (para perguntar "mudou?") e o desfecho.
--
-- Nada muda para quem já está no ar: as tabelas nascem vazias e a rotina
-- só lê loja ligada ao Regem.
--
-- Idempotente: pode rodar de novo sem efeito.
-- =====================================================================

create table if not exists pedido_da_cozinha (
  loja_id              uuid        not null references loja(id) on delete cascade,
  regem_pedido_id      text        not null,
  numero               integer,
  origem               text,
  canal                text,
  consumo              text,
  etapa                text        not null,
  alterado             boolean     not null default false,
  entrou_em            timestamptz not null,
  iniciado_em          timestamptz,
  pronto_em            timestamptz,
  saiu_em              timestamptz,
  cancelado_em         timestamptz,
  itens                jsonb       not null default '[]'::jsonb,
  visto_primeiro_em    timestamptz not null default now(),
  visto_por_ultimo_em  timestamptz not null default now(),
  primary key (loja_id, regem_pedido_id)
);

alter table pedido_da_cozinha drop constraint if exists pedido_da_cozinha_etapa_valida;
alter table pedido_da_cozinha add constraint pedido_da_cozinha_etapa_valida
  check (etapa in ('recebido', 'preparo', 'pronto', 'entregue', 'cancelado'));
alter table pedido_da_cozinha drop constraint if exists pedido_da_cozinha_itens_lista;
alter table pedido_da_cozinha add constraint pedido_da_cozinha_itens_lista
  check (jsonb_typeof(itens) = 'array');

-- "Os abertos às HH:MM" e a limpeza dos 30 dias andam pela hora de entrada.
create index if not exists pedido_da_cozinha_entrou_idx on pedido_da_cozinha (loja_id, entrou_em);
create index if not exists pedido_da_cozinha_vence_idx on pedido_da_cozinha (entrou_em);

create table if not exists cozinha_leitura (
  loja_id           uuid        primary key references loja(id) on delete cascade,
  -- Quando ler de novo: 30 s com movimento, 5 min com a cozinha parada.
  proxima_em        timestamptz not null default now(),
  -- A vez: quem pegou a loja para ler. Presa há mais de 2 minutos, outra
  -- volta pode pegar.
  lendo_desde       timestamptz,
  -- A versão do Regem só vale para a mesma conexão (e a mesma loja de lá).
  conexao           text,
  versao_do_regem   text,
  -- A primeira leitura que guardou algo: antes disso a fila não existe aqui.
  guardando_desde   timestamptz,
  lida_em           timestamptz,
  mudou_em          timestamptz,
  em_producao       integer     not null default 0,
  desfecho          text,
  desfecho_em       timestamptz
);

alter table cozinha_leitura drop constraint if exists cozinha_leitura_desfecho_valido;
alter table cozinha_leitura add constraint cozinha_leitura_desfecho_valido
  check (desfecho is null or desfecho in ('lida', 'nada_mudou', 'sem_regem', 'sem_escopo', 'falhou'));

create index if not exists cozinha_leitura_proxima_idx on cozinha_leitura (proxima_em);

comment on table pedido_da_cozinha is
  'A fila da cozinha do Regem guardada pela nuvem (migration 065, BA-8): '
  'um pedido por linha, com os itens no formato do Farol e a hora em que '
  'entrou e saiu. Sem dado de cliente. Sai 30 dias depois de entrar.';
comment on table cozinha_leitura is
  'O estado da leitura da fila da cozinha de cada loja (migration 065): '
  'quando ler de novo, a vez entre réplicas, a versão do Regem e o desfecho.';
