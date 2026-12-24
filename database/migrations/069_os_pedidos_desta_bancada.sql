-- =====================================================================
-- Farol · migration 069 — os pedidos desta bancada
-- =====================================================================
-- A câmera filma UMA bancada, e a fila do Regem traz os pedidos de todas
-- (o protótipo de 23/12/2026, `mockups/farol-pedidos-da-bancada.html`,
-- decisões PB-1 a PB-9). A diretoria diz, por câmera, quais são montados
-- ali; o treino automático passa a comparar o lanche só com eles, pela hora
-- do "Pronto" do KDS escolhido (`api/src/pedidos-da-bancada.ts`).
--
-- **bancada_da_camera** — uma linha por câmera que tem escolha:
--   escolha — [{ "kdsId", "nome", "dias": [1..7], "lado": "todos" | "par" |
--             "impar" }]: os KDS do Regem em que esta bancada toca em
--             "Pronto", os dias da semana (1 = segunda … 7 = domingo; a
--             noite conta no dia em que começou) e, quando a cozinha divide
--             a tela daquele KDS em pares e ímpares, de que lado ela fica.
--             Lista vazia = voltaram a comparar com todos os pedidos;
--   mudou_em, mudou_por — quem escolheu e quando. A tela manda de volta o
--             `mudou_em` que leu: se alguém mudou no meio, ela é avisada.
--
-- Nada muda para quem já está no ar: a tabela nasce vazia, e sem escolha
-- vale a regra de antes (os pedidos da loja inteira).
--
-- Idempotente: pode rodar de novo sem efeito.
-- =====================================================================

create table if not exists bancada_da_camera (
  ponto_id   uuid primary key references ponto(id) on delete cascade,
  loja_id    uuid not null references loja(id) on delete cascade,
  escolha    jsonb not null default '[]'::jsonb,
  mudou_em   timestamptz not null default now(),
  mudou_por  uuid references usuario(id) on delete set null
);
create index if not exists bancada_da_camera_loja_idx on bancada_da_camera (loja_id);

alter table bancada_da_camera drop constraint if exists bancada_da_camera_escolha_lista;
alter table bancada_da_camera add constraint bancada_da_camera_escolha_lista check (jsonb_typeof(escolha) = 'array');

comment on table bancada_da_camera is
  'Os pedidos montados na bancada de cada câmera (migration 069): os KDS do Regem, os dias e o lado da tela dividida. Sem linha, ou com a lista vazia: todos os pedidos da loja.';
