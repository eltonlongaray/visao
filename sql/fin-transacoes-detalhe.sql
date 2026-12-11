-- ═══════════════════════════════════════════════════════════════
-- 📝 DETALHE DA TRANSAÇÃO — Élton, 11/12/2026
-- Campo opcional pra anotar o que foi (ex.: nome "Supermercado", detalhe "material de
-- limpeza e almoço"). Só adiciona uma coluna. Pode rodar mais de uma vez.
-- ═══════════════════════════════════════════════════════════════
alter table public.fin_transacoes add column if not exists detalhe text
  check (detalhe is null or char_length(detalhe) <= 200);
notify pgrst, 'reload schema';
