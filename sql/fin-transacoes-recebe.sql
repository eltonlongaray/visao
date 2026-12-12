-- ═══════════════════════════════════════════════════════════════
-- ⏳ GANHO A RECEBER — Élton, 12/12/2026
-- Ganhei hoje (ex.: corridas pagas pelo app da Uber) mas o dinheiro só cai na conta depois
-- (ex.: segunda). O ganho conta no dia em que foi ganho; o saldo da conta só muda no dia que cai.
-- Só adiciona uma coluna. Pode rodar mais de uma vez.
-- ═══════════════════════════════════════════════════════════════
alter table public.fin_transacoes add column if not exists recebe_em date;
notify pgrst, 'reload schema';
