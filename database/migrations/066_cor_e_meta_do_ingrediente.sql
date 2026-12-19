-- =====================================================================
-- Farol · migration 066 — a cor e a meta de cada ingrediente (BA-3, BA-4)
-- =====================================================================
-- B2 da bancada pintada (protótipo aprovado pelo dono em 17/12/2026,
-- decisões BA-3 e BA-4): quem configura a loja escolhe, na gaveta do
-- ingrediente, a cor que pinta a caixa dele no vídeo da bancada e quantos
-- exemplos ele precisa para a meta.
--
-- **base_conhecimento.cor** — uma das 12 cores da paleta da bancada
-- (`api/src/cor-e-meta.ts` e `web/componentes/treino/regra-da-bancada.ts`).
-- Nula = a automática: a primeira da paleta que nenhum ingrediente dos
-- mesmos lanches já tem, na ordem das fichas.
--
-- **base_conhecimento.meta** — quantos exemplos da bancada o ingrediente
-- precisa para a meta (50, 100, 120, 150 ou 200; a API confere a lista).
-- Nula = o padrão, 100. Na meta — os exemplos e 9 em 10 reconhecidos nos
-- últimos 50 lanches conferidos com ele —, a conferência deixa de cobrar
-- o passo dele e confere 1 em 20.
--
-- Nada muda para quem já está no ar: as colunas nascem nulas (a cor
-- automática e a meta padrão).
--
-- Idempotente: pode rodar de novo sem efeito.
-- =====================================================================

alter table base_conhecimento add column if not exists cor  text;
alter table base_conhecimento add column if not exists meta integer;

alter table base_conhecimento drop constraint if exists base_conhecimento_cor_da_paleta;
alter table base_conhecimento add constraint base_conhecimento_cor_da_paleta
  check (cor is null or cor in ('vermelho', 'laranja', 'ambar', 'amarelo', 'lima', 'verde',
                                'turquesa', 'ciano', 'azul', 'anil', 'violeta', 'magenta'));

alter table base_conhecimento drop constraint if exists base_conhecimento_meta_cabe;
alter table base_conhecimento add constraint base_conhecimento_meta_cabe
  check (meta is null or meta between 10 and 1000);

comment on column base_conhecimento.cor is
  'A cor da caixa do ingrediente no vídeo da bancada (uma das 12 da paleta). Nula = a automática (migration 066).';
comment on column base_conhecimento.meta is
  'Quantos exemplos da bancada o ingrediente precisa para a meta. Nula = o padrão, 100 (migration 066).';
