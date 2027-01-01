-- =====================================================================
-- Farol · migration 071 — até onde vai a gravação de cada câmera
-- =====================================================================
-- O Regem mostra a hora de um caso do caixa e diz até quando o vídeo dela
-- ainda está no gravador. Hoje ele usa os dias que a loja informou, e o
-- disco pode guardar bem menos (na loja de teste, perto de 15 horas). O
-- programa da loja passa a perguntar ao gravador, uma vez por dia.
--
-- **relogio_do_gravador** ganha duas colunas, ao lado da medida do relógio:
--   gravacao_mais_antiga — quando começa a gravação mais antiga que o
--             gravador ainda tem daquela câmera, na hora CERTA. Nula com a
--             data da medida preenchida = o gravador respondeu que não tem
--             nenhuma;
--   gravacao_medida_em — quando se mediu. Nula = nunca se mediu, e isso
--             nunca vira "não há gravação".
--
-- Nada muda para quem já está no ar: as colunas nascem vazias, e o programa
-- de antes segue contando só o relógio.
--
-- Idempotente: pode rodar de novo sem efeito.
-- =====================================================================

alter table relogio_do_gravador add column if not exists gravacao_mais_antiga timestamptz;
alter table relogio_do_gravador add column if not exists gravacao_medida_em   timestamptz;

alter table relogio_do_gravador drop constraint if exists relogio_do_gravador_gravacao_com_medida;
alter table relogio_do_gravador
  add constraint relogio_do_gravador_gravacao_com_medida
  check (gravacao_mais_antiga is null or gravacao_medida_em is not null);

comment on column relogio_do_gravador.gravacao_mais_antiga is
  'Quando começa a gravação mais antiga que o gravador ainda tem desta câmera, na hora certa (migration 071). Nula com '
  'gravacao_medida_em preenchida = o gravador não tem nenhuma.';
comment on column relogio_do_gravador.gravacao_medida_em is
  'Quando a gravação mais antiga foi medida. Nula = nunca se mediu.';
