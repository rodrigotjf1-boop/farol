-- =====================================================================
-- Farol · migration 070 — o recorte do caixa e o relógio do gravador
-- =====================================================================
-- O Regem abre um caso do caixa (um cancelamento, um desconto, uma
-- sangria) e já sabe a hora. Aqui ele pede UMA imagem: a área do caixa,
-- marcada por quem configurou a câmera, naquela hora, com os rostos
-- apagados dentro da loja. O vídeo não sai da loja, e a imagem inteira
-- também não (`docs/recorte-do-caixa.md`).
--
-- **recorte_do_caixa** — um pedido de recorte:
--   chave, pedido_marca — a chave de repetição de quem pediu e a marca do
--             corpo: o mesmo pedido devolve o mesmo recorte;
--   situacao — pedido | pronto | sem_recorte (com o motivo) | apagado;
--   instante — a hora certa do quadro escolhido;
--   relogio_s — quantos segundos o relógio do gravador estava ADIANTADO
--             (negativo = atrasado) quando o recorte saiu; nulo = não se
--             mediu, e isso nunca vira zero;
--   imagem  — passa por aqui: quem pediu busca e manda apagar. Sozinha,
--             sai em 24 horas (`vence_em`); a linha, em 7 dias.
--
-- **relogio_do_gravador** — a última medida do relógio, por câmera. Fica à
-- parte do `ponto` de propósito: mudar o `ponto` faz a loja baixar a
-- configuração de novo.
--
-- **comando_agente.tipo** ganha `recortar_caixa`: o pedido desce na batida
-- do programa da loja, como o quadro de preview.
--
-- **transporte.tipos** ganha `recorte`: o token de quem pede o recorte é
-- próprio. O que entrega alertas não pede recorte, e o contrário também.
--
-- Nada muda para quem já está no ar: as tabelas nascem vazias e as listas
-- só crescem.
--
-- Idempotente: pode rodar de novo sem efeito.
-- =====================================================================

create table if not exists recorte_do_caixa (
  id                 uuid primary key default gen_random_uuid(),
  tenant_id          uuid not null references tenant(id) on delete cascade,
  loja_id            uuid not null references loja(id) on delete cascade,
  ponto_id           uuid not null references ponto(id) on delete cascade,
  zona_id            uuid references zona(id) on delete set null,
  comando_id         uuid references comando_agente(id) on delete set null,
  transporte_id      uuid references transporte(id) on delete set null,
  chave              text not null check (length(chave) between 1 and 255),
  pedido_marca       text not null check (pedido_marca ~ '^[0-9a-f]{64}$'),
  caixa              text not null check (length(caixa) between 1 and 80),
  hora               timestamptz not null,
  situacao           text not null default 'pedido'
                     check (situacao in ('pedido', 'pronto', 'sem_recorte', 'apagado')),
  motivo             text check (motivo is null or length(motivo) between 1 and 60),
  instante           timestamptz,
  relogio_s          integer,
  relogio_medido_em  timestamptz,
  imagem             bytea,
  largura            integer check (largura is null or largura between 1 and 4096),
  altura             integer check (altura is null or altura between 1 and 4096),
  marca              text check (marca is null or marca ~ '^[0-9a-f]{64}$'),
  pedido_em          timestamptz not null default now(),
  pronto_em          timestamptz,
  vence_em           timestamptz not null default now() + interval '24 hours',
  apagado_em         timestamptz,
  -- A imagem só existe no recorte pronto: apagar é tirar a imagem E dizer que foi apagado.
  constraint recorte_do_caixa_imagem_so_no_pronto check ((situacao = 'pronto') = (imagem is not null))
);

-- O mesmo pedido, duas vezes ao mesmo tempo, é um recorte só.
create unique index if not exists recorte_do_caixa_chave_uk on recorte_do_caixa (loja_id, chave);
create index if not exists recorte_do_caixa_comando_idx on recorte_do_caixa (comando_id) where comando_id is not null;
create index if not exists recorte_do_caixa_vence_idx on recorte_do_caixa (vence_em) where imagem is not null;
create index if not exists recorte_do_caixa_pedido_idx on recorte_do_caixa (pedido_em);

create table if not exists relogio_do_gravador (
  ponto_id     uuid primary key references ponto(id) on delete cascade,
  loja_id      uuid not null references loja(id) on delete cascade,
  -- Quantos segundos o gravador está adiantado (negativo = atrasado).
  adiantado_s  integer not null,
  medido_em    timestamptz not null default now()
);
create index if not exists relogio_do_gravador_loja_idx on relogio_do_gravador (loja_id);

alter table comando_agente drop constraint if exists comando_agente_tipo_check;
alter table comando_agente
  add constraint comando_agente_tipo_check
  check (tipo in ('capturar_quadro', 'descrever_item', 'recortar_caixa'));

alter table transporte drop constraint if exists transporte_tipos_check;
alter table transporte
  add constraint transporte_tipos_check
  check (cardinality(tipos) >= 1 and tipos <@ array['whatsapp', 'email', 'kds', 'webhook', 'recorte']);

comment on table recorte_do_caixa is
  'Um recorte da área do caixa pedido pelo Regem (migration 070): sem rosto, apagado da nuvem assim que quem pediu '
  'busca, e sozinho em 24 horas. O vídeo e a imagem inteira nunca passam por aqui.';
comment on column recorte_do_caixa.relogio_s is
  'Quantos segundos o relógio do gravador estava adiantado. Nulo = não se mediu (nunca zero por falta de medida).';
comment on table relogio_do_gravador is
  'A última medida do relógio do gravador de cada câmera, feita pelo programa da loja (migration 070).';
