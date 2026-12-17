-- =====================================================================
-- Farol · migration 064 — a trava por conta das senhas
-- =====================================================================
-- AG0 do plano de agentes da DMS (A21), a mesma régua da família de
-- produtos: cada conta conta as próprias senhas erradas e trava por um
-- prazo, que passa sozinho. O limite por endereço não segura quem troca
-- de endereço; a conta, sim.
--
-- **senha_tentativa** — uma linha por porta e conta:
--
--   • `entrada` — o login do console (`POST /v1/sessao`): 10 erradas
--     seguidas travam a conta por 15 minutos;
--   • `confirmacao` — a senha conferida dentro da sessão (criar e renovar
--     o acesso de outro sistema), contada em quem pede: 5 erradas em 15
--     minutos travam a confirmação por 15 minutos.
--
-- A tentativa é RESERVADA antes de conferir a senha, na mesma instrução
-- que confere o teto (`api/src/trava-da-senha.ts`); o acerto apaga a
-- linha. Só conta de verdade ganha linha (a chave é o id da conta): quem
-- digita e-mails inventados não cria nada. Conta apagada leva as linhas
-- junto.
--
-- Nada muda para quem já está no ar: a tabela nasce vazia.
--
-- Idempotente: pode rodar de novo sem efeito.
-- =====================================================================

create table if not exists senha_tentativa (
  porta           text        not null,
  usuario_id      uuid        not null references usuario(id) on delete cascade,
  -- As erradas que contam agora (a reserva já conta como errada; o acerto
  -- apaga a linha).
  erros           integer     not null default 0,
  ultimo_erro_em  timestamptz,
  -- Até quando a porta fica fechada para esta conta. Nulo = aberta.
  travada_ate     timestamptz,
  primary key (porta, usuario_id)
);

alter table senha_tentativa drop constraint if exists senha_tentativa_porta_valida;
alter table senha_tentativa add constraint senha_tentativa_porta_valida
  check (porta in ('entrada', 'confirmacao'));
alter table senha_tentativa drop constraint if exists senha_tentativa_erros_validos;
alter table senha_tentativa add constraint senha_tentativa_erros_validos
  check (erros >= 0);

comment on table senha_tentativa is
  'A trava por conta das senhas (migration 064): as erradas de cada conta '
  'em cada porta (entrada e confirmacao) e até quando ela fica travada. '
  'O acerto apaga a linha.';
