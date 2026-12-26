-- ═══════════════════════════════════════════════════════════════
-- FALCON · Ligação com o MenuWhats (WhatsApp com IA) — Élton, 26/12/2026
-- Rodar no SQL Editor. Pode rodar de novo sem problema.
--
-- mw_conexoes: uma linha por conta do MenuWhats ligada (a sua e a de cada
--   mentorado). A "chave" vai no endereço que o MenuWhats chama.
-- mw_eventos: cada aviso que chega (mensagem, lead, venda...), do jeito que veio.
--   Só o servidor (Edge Function "menuwhats") grava. A pessoa só lê os dela.
--   Guarda 90 dias.
-- ═══════════════════════════════════════════════════════════════

-- === BLOCO 1: CONTAS LIGADAS ===
create table if not exists public.mw_conexoes (
  id        uuid primary key default gen_random_uuid(),
  user_id   uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome      text not null check (char_length(nome) between 1 and 60),
  chave     text not null unique default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  criado_em timestamptz not null default now()
);
create index if not exists mw_conexoes_user on public.mw_conexoes (user_id);
alter table public.mw_conexoes enable row level security;
drop policy if exists mw_conexoes_dono on public.mw_conexoes;
create policy mw_conexoes_dono on public.mw_conexoes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.mw_conexoes from anon, authenticated;
grant select, delete on public.mw_conexoes to authenticated;
grant insert (nome), update (nome) on public.mw_conexoes to authenticated;   -- a chave é sempre sorteada pelo banco

-- === BLOCO 2: AVISOS QUE CHEGAM ===
create table if not exists public.mw_eventos (
  id          bigint generated always as identity primary key,
  conexao_id  uuid not null references public.mw_conexoes(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  corpo       jsonb not null,
  recebido_em timestamptz not null default now()
);
create index if not exists mw_eventos_lista on public.mw_eventos (user_id, conexao_id, id desc);
create index if not exists mw_eventos_conexao on public.mw_eventos (conexao_id, recebido_em);
alter table public.mw_eventos enable row level security;
drop policy if exists mw_eventos_ler on public.mw_eventos;
create policy mw_eventos_ler on public.mw_eventos for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.mw_eventos from anon, authenticated;
grant select on public.mw_eventos to authenticated;

notify pgrst, 'reload schema';
