-- ════════════════════════════════════════════════════════════════
-- AGENDA: PROMOÇÃO CONFIGURÁVEL + "💬 RESPONDER NO INSTAGRAM" (Élton, 28/11/2026)
-- • agenda_config.promo: { nome, ate: 'AAAA-MM-DD', precos: { <id do serviço>: preço } }
--   Mensagens, triagem e agenda leem daqui; passou da data → preço normal
--   do serviço. Vale pra qualquer profissional. Estender (Black December) =
--   trocar só a data.
-- • direct_conversas: quem chegou pelo Direct do Instagram (nome/@ opcionais),
--   as mensagens enviadas (com data) e os horários oferecidos (reservados 2 dias).
--   salvo_cliente = aparece em Clientes; com WhatsApp entra no fluxo normal.
-- Só cria coisas novas. Pode rodar mais de uma vez.
-- ════════════════════════════════════════════════════════════════

-- ─── BLOCO 1: PROMOÇÃO NA AGENDA ────────────────────────────────
alter table public.agenda_config add column if not exists promo jsonb;

-- ─── BLOCO 2: CONVERSAS DO DIRECT ───────────────────────────────
create table if not exists public.direct_conversas (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome          text check (nome is null or char_length(nome) <= 120),
  instagram     text check (instagram is null or char_length(instagram) <= 60),
  contato       text check (contato is null or char_length(contato) <= 40),
  enviadas      jsonb not null default '{}'::jsonb,   -- { "1": iso, "2": iso, "3": iso, "caro": iso, … }
  horarios      jsonb not null default '[]'::jsonb,   -- [{ k: 'AAAA-MM-DD HH:MM', dur, txt }]
  reservado_ate timestamptz,                          -- horários oferecidos ficam guardados 2 dias
  salvo_cliente boolean not null default false,
  created_at    timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists direct_conversas_owner_idx on public.direct_conversas (owner_id, atualizado_em desc);
alter table public.direct_conversas enable row level security;

drop policy if exists direct_conversas_dono on public.direct_conversas;
create policy direct_conversas_dono on public.direct_conversas
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());
revoke all on public.direct_conversas from anon;
grant select, insert, update, delete on public.direct_conversas to authenticated;

notify pgrst, 'reload schema';
