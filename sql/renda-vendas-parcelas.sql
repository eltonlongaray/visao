-- ═══════════════════════════════════════════════════════════════
-- 🧾 VENDA PAGA EM PARTES — Élton, 12/12/2026
-- pagamentos = cada parte que a cliente pagou [{valor, data, conta, tx?, pix?}]
--              (vazio/nulo nas vendas antigas = já estava tudo pago)
-- proximo_em = dia combinado pra próxima parte
-- lembrete   = o compromisso "Receber restante da venda" na agenda ({dia, id})
-- Pode rodar mais de uma vez.
-- ═══════════════════════════════════════════════════════════════
alter table renda_vendas add column if not exists pagamentos jsonb;
alter table renda_vendas add column if not exists proximo_em date;
alter table renda_vendas add column if not exists lembrete jsonb;
notify pgrst, 'reload schema';

-- Confere: deve aparecer true
select count(*) = 3 as "vendas_em_partes" from information_schema.columns
where table_name = 'renda_vendas' and column_name in ('pagamentos', 'proximo_em', 'lembrete');
