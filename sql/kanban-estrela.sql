-- ═══════════════════════════════════════════════════════════════
-- KANBAN: ⭐ AFAZERES DO DIA — Élton, 29/11/2026
-- Rodar no Supabase → SQL Editor DEPOIS do sql/kanban-tarefas.sql.
-- Seguro rodar mais de uma vez.
--   estrela   → o card marcado com estrelinha aparece também na
--               modalidade "⭐ Afazeres do dia" (o card é o mesmo:
--               mexer lá muda aqui).
--   ordem_dia → posição do card dentro dos Afazeres do dia
--               (a posição na modalidade de origem não muda).
-- ═══════════════════════════════════════════════════════════════
alter table kanban_tarefas add column if not exists estrela boolean not null default false;
alter table kanban_tarefas add column if not exists ordem_dia double precision not null default 0;
create index if not exists kanban_tarefas_estrela_idx on kanban_tarefas (owner_id, estrela) where estrela;
