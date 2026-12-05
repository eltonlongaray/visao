-- ═══════════════════════════════════════════════════════════════
-- FALCON · Contas de anúncio conectadas (Google Ads e Meta Ads) — Élton, 05/12/2026
-- Rodar no SQL Editor. Pode rodar de novo sem problema.
--
-- ads_contas: a autorização de cada pessoa em cada rede (o token). SÓ o
--   servidor (Edge Function "anuncios") lê e grava: sem nenhuma regra pro
--   app, ninguém lê o token pelo navegador.
--   google → refresh_token (não vence; a pessoa pode revogar no Google)
--   meta   → token de 60 dias (expira_em); depois disso, reconectar
-- ads_oauth_state: o "carimbo" de quem pediu pra conectar (vale 15 min).
-- ═══════════════════════════════════════════════════════════════

-- === BLOCO 1: CONTAS CONECTADAS ===
create table if not exists public.ads_contas (
  user_id       uuid not null references auth.users(id) on delete cascade,
  provedor      text not null check (provedor in ('google', 'meta')),
  token         text not null,
  expira_em     timestamptz,
  contas        jsonb not null default '[]'::jsonb,   -- [{id, nome, moeda}] só pra mostrar
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  primary key (user_id, provedor)
);
alter table public.ads_contas enable row level security;
revoke all on public.ads_contas from anon, authenticated;

-- === BLOCO 2: CARIMBO DO PEDIDO DE CONEXÃO ===
create table if not exists public.ads_oauth_state (
  state      text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  provedor   text not null check (provedor in ('google', 'meta')),
  created_at timestamptz not null default now()
);
alter table public.ads_oauth_state enable row level security;
revoke all on public.ads_oauth_state from anon, authenticated;

notify pgrst, 'reload schema';
