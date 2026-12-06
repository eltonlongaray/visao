-- ═══════════════════════════════════════════════════════════════
-- FALCON · LIGA A FAXINA AUTOMÁTICA (depois de sql/faxina-automatica.sql,
-- da Edge Function "faxina" e do Worker falcon-provas publicados)
-- Todo dia às 07:10 UTC = 04:10 de Brasília.
-- Desligar: select cron.unschedule('faxina-falcon');
-- Ver o que apagou: select * from public.faxina_log order by id desc;
-- ═══════════════════════════════════════════════════════════════
create extension if not exists pg_cron;
select cron.schedule('faxina-falcon', '10 7 * * *', 'select public.faxina_rodar()');
