-- ═══════════════════════════════════════════════════════════════
-- 🩻 RAIO-X FINANCEIRO (Organização Financeira › Pessoal, F1) — Élton, 04/12/2026
-- Uma linha por pessoa: o que ela ganha, as contas fixas, os gastos variáveis e as
-- dívidas, pra saber de cara se gasta mais do que ganha, se está empatada ou se sobra.
-- dados = { rendas:[{nome,valor,por,dias,tipo}], fixos:[{nome,valor,dia}],
--           variaveis:[{nome,valor}], dividas:[{nome,parcela,faltam}], ticket }
-- Só cria tabela nova. Pode rodar mais de uma vez.
-- ═══════════════════════════════════════════════════════════════
create table if not exists fin_raiox (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  dados jsonb not null default '{}'::jsonb check (pg_column_size(dados) < 200000),
  updated_at timestamptz not null default now()
);
alter table fin_raiox enable row level security;
drop policy if exists fin_raiox_dona on fin_raiox;
create policy fin_raiox_dona on fin_raiox for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
notify pgrst, 'reload schema';
