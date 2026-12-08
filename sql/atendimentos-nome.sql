-- ═══════════════════════════════════════════════════════════════
-- 💆 ATENDIMENTOS (Élton, 08/12/2026)
-- O card do negócio volta a se chamar 💆 Atendimentos. "🧭 Gestão de Leads" agora é o Kanban DENTRO dele.
-- Só troca quem está com o nome padrão. Pode rodar mais de uma vez.
-- ═══════════════════════════════════════════════════════════════
update renda_fontes set nome = 'Atendimentos', icone = '💆'
 where tipo = 'atendimentos' and nome = 'Gestão de Leads' and icone = '🎯';
