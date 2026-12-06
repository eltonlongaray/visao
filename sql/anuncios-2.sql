-- ═══════════════════════════════════════════════════════════════
-- FALCON · Campanhas: várias conexões + dono de cada campanha — Élton, 06/12/2026
-- Rodar no SQL Editor DEPOIS de sql/anuncios.sql. Pode rodar de novo sem problema.
--
-- 1. ads_contas: agora cabe mais de uma conexão da Meta por pessoa (uma por
--    portfólio empresarial: o acesso que não vence é dado portfólio a portfólio).
-- 2. ads_donos: de quem é cada conta/campanha (um cliente ou um negócio da pessoa).
--    O cliente só vê as campanhas dele se tiver autorizado a agência na agenda
--    dele (agenda_config.agencia_ids) — quem confere é o servidor.
-- As duas continuam trancadas: só a Edge Function "anuncios" lê e grava.
-- ═══════════════════════════════════════════════════════════════

-- === BLOCO 1: VÁRIAS CONEXÕES ===
alter table public.ads_contas add column if not exists conexao text not null default '';   -- meta: id do portfólio · google: ''
alter table public.ads_contas add column if not exists nome    text;                       -- nome do portfólio (só pra mostrar)
alter table public.ads_contas drop constraint if exists ads_contas_pkey;
alter table public.ads_contas add constraint ads_contas_pkey primary key (user_id, provedor, conexao);

-- === BLOCO 2: DE QUEM É CADA CAMPANHA ===
create table if not exists public.ads_donos (
  user_id     uuid not null references auth.users(id) on delete cascade,   -- quem conectou a conta
  provedor    text not null check (provedor in ('google', 'meta')),
  conta_id    text not null,
  campanha_id text not null default '',                                    -- '' = vale pra conta toda
  cliente_id  uuid references public.renda_clientes(id) on delete cascade,
  fonte_id    uuid references public.renda_fontes(id) on delete cascade,
  atualizado_em timestamptz not null default now(),
  primary key (user_id, provedor, conta_id, campanha_id),
  check (cliente_id is not null or fonte_id is not null)
);
create index if not exists ads_donos_cliente_idx on public.ads_donos (cliente_id);
alter table public.ads_donos enable row level security;
revoke all on public.ads_donos from anon, authenticated;

notify pgrst, 'reload schema';
