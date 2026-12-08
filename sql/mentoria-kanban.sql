-- ═══════════════════════════════════════════════════════════════
-- MENTORIA — 🧭 Gestão de Leads (Kanban). Élton, 08/12/2026
-- Seguro rodar mais de uma vez. Só acrescenta uma coluna.
-- funil = { caminho: 'direto'|'entrada', col, desde: ISO, reuniao: 'AAAA-MM-DDTHH:MM',
--           faltou: 'AAAA-MM-DD', prazo: 'AAAA-MM-DD', motivo, retorno: 'AAAA-MM-DD',
--           lembrete: { dia, id, tag } }   (o parecer da dona fica em notas)
-- ═══════════════════════════════════════════════════════════════
alter table public.mentoria_leads add column if not exists funil jsonb not null default '{}'::jsonb;
notify pgrst, 'reload schema';
