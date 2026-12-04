-- ═══════════════════════════════════════════════════════════════
-- 🎯 GESTÃO DE LEADS (Élton, 04/12/2026)
-- crm → { feitas: { "<cliente>|<ação>|<referência>": "AAAA-MM-DD" } }
--        o "✓ Feito" das ações do funil (some o 🔔 da cliente).
-- O card 💆 Atendimentos (Negócios) passa a se chamar 🎯 Gestão de Leads.
-- Só acrescenta coluna e renomeia o card padrão. Pode rodar mais de uma vez.
-- ═══════════════════════════════════════════════════════════════
alter table agenda_config add column if not exists crm jsonb;
update renda_fontes set nome = 'Gestão de Leads', icone = '🎯'
 where tipo = 'atendimentos' and nome = 'Atendimentos';
notify pgrst, 'reload schema';
