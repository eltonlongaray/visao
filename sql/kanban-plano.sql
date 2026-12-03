-- ═══════════════════════════════════════════════════════════════
-- KANBAN: "🧭 O que você vai fazer e como?" no card (Élton, 02/12/2026)
-- plano  → o que a pessoa vai fazer e como vai fazer pra alcançar o objetivo
--          (ex.: "vou criar um cofre no banco pra juntar R$ 3 mil e toda vez
--          que receber vou guardar R$ 50").
-- origem → 'lista' quando o card veio das listas de objetivos (aí o card
--          pergunta o plano enquanto ele estiver vazio).
-- Só acrescenta colunas. Pode rodar mais de uma vez.
-- ═══════════════════════════════════════════════════════════════
alter table kanban_tarefas add column if not exists plano text check (plano is null or char_length(plano) <= 1000);
alter table kanban_tarefas add column if not exists origem text check (origem is null or char_length(origem) <= 20);
notify pgrst, 'reload schema';
