-- ═══════════════════════════════════════════════════════════════
-- 💰 ENTRADAS (Organização Financeira) — Élton, 04/12/2026
-- O que a pessoa registra NA MÃO: dinheiro vivo, outro banco, ou algo do Mercado Pago.
-- As entradas automáticas NÃO ficam aqui (vêm de vendas da Agenda, Mentoria e Mercado Pago);
-- o app cruza tudo pra nada contar duas vezes.
-- origem: 'dinheiro' | 'banco' (banco = nome do banco) | 'mp'
-- Só cria tabela nova. Pode rodar mais de uma vez.
-- ═══════════════════════════════════════════════════════════════
create table if not exists fin_entradas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  data date not null default current_date,
  valor numeric(12,2) not null check (valor > 0 and valor < 100000000),
  fonte text not null check (char_length(fonte) between 1 and 80),
  origem text not null default 'dinheiro' check (origem in ('dinheiro', 'banco', 'mp')),
  banco text check (banco is null or char_length(banco) <= 60),
  descricao text check (descricao is null or char_length(descricao) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists fin_entradas_user_data on fin_entradas (user_id, data desc);
alter table fin_entradas enable row level security;
drop policy if exists fin_entradas_dona on fin_entradas;
create policy fin_entradas_dona on fin_entradas for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
notify pgrst, 'reload schema';
