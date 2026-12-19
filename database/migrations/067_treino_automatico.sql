-- =====================================================================
-- Farol · migration 067 — o treino automático da bancada (B3)
-- =====================================================================
-- B3 da bancada pintada (protótipo aprovado pelo dono em 17/12/2026,
-- decisões BA-5, BA-6, BA-9 e BA-10; o plano em docs/decisoes.md, 19/12):
-- o Farol confirma sozinho o lanche que bate com UM só pedido aberto no
-- KDS, e só o resto vai para a pessoa. A regra roda na nuvem, quando o
-- lanche chega da loja (B3-1).
--
-- **treino_automatico** — uma linha por loja: ligado ou não (nasce
-- desligado; quem liga é a diretoria, B3-9), quem mudou e quando, e quando
-- o computador da loja perguntou pela última vez quantos lanches mandar
-- (B3-2: o cartão só deixa ligar depois da primeira pergunta).
--
-- **treino_lanche.pelo_farol** — o que o treino automático decidiu sobre o
-- lanche (nulo = desligado, ou o lanche de antes):
--   'sozinho'          confirmado sozinho (conferido, sem pessoa);
--   'revisto'          confirmado sozinho e conferido de novo por alguém (volta a
--                      contar no acerto);
--   'auditoria'        passou na regra, mas é o 1 em 20 que vai para a pessoa;
--   'para_voce'        não passou na regra: vai para a pessoa;
--   'sem_ingrediente'  a leitura não viu ingrediente nenhum: vai para a pessoa;
--   'sem_fila'         sem a fila da cozinha para o horário: amostra de 20;
--   'fora_da_amostra'  sem a fila, e passou das 20 da noite: pulado, sem fotos.
-- **treino_lanche.pelo_farol_detalhe** — o porquê (o pedido e o lanche que
-- bateram, quanto da ficha o Farol viu, o motivo de não confirmar).
--
-- Nada muda para quem já está no ar: a tabela nasce vazia (desligado) e as
-- colunas nascem nulas.
--
-- Idempotente: pode rodar de novo sem efeito.
-- =====================================================================

create table if not exists treino_automatico (
  loja_id              uuid primary key references loja(id) on delete cascade,
  ligado               boolean not null default false,
  mudou_em             timestamptz,
  mudou_por            uuid references usuario(id) on delete set null,
  envio_perguntado_em  timestamptz
);

alter table treino_lanche add column if not exists pelo_farol         text;
alter table treino_lanche add column if not exists pelo_farol_detalhe jsonb;

alter table treino_lanche drop constraint if exists treino_lanche_pelo_farol_valido;
alter table treino_lanche add constraint treino_lanche_pelo_farol_valido
  check (pelo_farol is null or pelo_farol in ('sozinho', 'revisto', 'auditoria', 'para_voce', 'sem_ingrediente', 'sem_fila', 'fora_da_amostra'));

-- o resumo da noite conta por gravação (uma noite de um canal)
create index if not exists treino_lanche_pelo_farol_idx on treino_lanche (gravacao_id, pelo_farol) where pelo_farol is not null;

comment on table treino_automatico is
  'O treino automático da bancada por loja (B3, migration 067): ligado ou não, quem mudou, e a última pergunta da loja sobre quantos lanches mandar.';
comment on column treino_lanche.pelo_farol is
  'O que o treino automático decidiu (migration 067): sozinho, revisto, auditoria, para_voce, sem_ingrediente, sem_fila, fora_da_amostra. Nulo = desligado.';
comment on column treino_lanche.pelo_farol_detalhe is
  'O porquê da decisão do treino automático (migration 067): o pedido e o lanche que bateram, a parte da ficha vista, o motivo.';
