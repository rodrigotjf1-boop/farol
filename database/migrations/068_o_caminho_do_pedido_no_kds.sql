-- =====================================================================
-- Farol · migration 068 — o caminho do pedido nos KDS da cozinha
-- =====================================================================
-- A câmera filma UMA bancada, e a fila do Regem traz os pedidos de todas.
-- Desde 23/12/2026 (v2.2 do contrato de lá, `docs/integracao-farol.md` §6
-- no repositório do Regem) a fila diz por quais KDS cada pedido passou, a
-- hora do "Pronto" de cada um e, com a tela daquele KDS dividida em pares
-- e ímpares, de que lado ele estava. A nuvem do Farol guarda isso junto do
-- pedido: é a hora de quem MONTOU (o "pronto" do pedido só chega no último
-- KDS do caminho, o despacho, minutos depois).
--
-- **pedido_da_cozinha.kds_id** — o KDS em que o pedido está, ou em que
-- terminou. NULO = o pedido não foi mandado a um KDS só (no canal que a
-- loja não separa em estações ele aparece em todos os KDS do canal), ou o
-- Regem não disse.
-- **pedido_da_cozinha.passagens** — os KDS que ficaram para trás, na ordem:
--   [{ "kdsId", "prontoEm", "lado": "par" | "impar" | null, "forcado" }].
--   NULO = o Regem não disse (o pedido guardado antes disto, ou a versão de
--   lá é anterior); lista vazia = ele disse que não passou por nenhum.
-- **cozinha_leitura.kds** — os KDS da loja na última leitura que os trouxe:
--   [{ "id", "nome", "ativo", "canal": "balcao" | "delivery" | null,
--      "vaiPara" }]. O canal nulo recebe os dois; "vaiPara" é o KDS
--   seguinte, e nulo quer dizer que o pedido termina ali. A coluna nula =
--   o Regem ainda não disse.
--
-- Nada muda para quem já está no ar: as colunas nascem nulas, o que desce
-- para o computador da loja é o mesmo, e a regra do treino automático não
-- olha para elas ainda.
--
-- Idempotente: pode rodar de novo sem efeito.
-- =====================================================================

alter table pedido_da_cozinha add column if not exists kds_id    text;
alter table pedido_da_cozinha add column if not exists passagens jsonb;

alter table pedido_da_cozinha drop constraint if exists pedido_da_cozinha_passagens_lista;
alter table pedido_da_cozinha add constraint pedido_da_cozinha_passagens_lista
  check (passagens is null or jsonb_typeof(passagens) = 'array');

alter table cozinha_leitura add column if not exists kds jsonb;

alter table cozinha_leitura drop constraint if exists cozinha_leitura_kds_lista;
alter table cozinha_leitura add constraint cozinha_leitura_kds_lista
  check (kds is null or jsonb_typeof(kds) = 'array');

-- A próxima leitura vem inteira: com a versão guardada, o Regem diria "nada
-- mudou" e os KDS da loja só chegariam no próximo pedido.
update cozinha_leitura set versao_do_regem = null where kds is null and versao_do_regem is not null;

comment on column pedido_da_cozinha.kds_id is
  'O KDS em que o pedido está, ou em que terminou (migration 068). Nulo: não foi mandado a um KDS só (aparece em todos os do canal dele), ou o Regem não disse.';
comment on column pedido_da_cozinha.passagens is
  'Os KDS que ficaram para trás, na ordem, com a hora do "Pronto" de cada um e o lado da tela dividida (migration 068). Nulo: o Regem não disse.';
comment on column cozinha_leitura.kds is
  'Os KDS da loja na última leitura que os trouxe: id, nome, se está ligado, o canal e o KDS seguinte (migration 068).';
