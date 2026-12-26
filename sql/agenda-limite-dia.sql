-- ═══════════════════════════════════════════════════════════════
-- AGENDA: LIMITE DE ATENDIMENTOS POR DIA (26/12/2026)
-- Rodar no Supabase → SQL Editor. Idempotente.
-- Caso: a Alê atende 2 por dia. Marcou o 2º, em qualquer horário, o dia fecha no link.
-- Vazio = sem limite (ninguém muda até escolher um número em Dados da agenda).
-- Conta confirmado e finalizado; cancelou ou faltou, a vaga volta.
-- A dona continua podendo encaixar mais gente à mão: o limite vale pro link.
-- ═══════════════════════════════════════════════════════════════
begin;

-- === BLOCO 1: CONFIGURAÇÃO ===
alter table agenda_config add column if not exists max_dia int;
alter table agenda_config drop constraint if exists agenda_config_max_dia_ok;
alter table agenda_config add constraint agenda_config_max_dia_ok check (max_dia is null or max_dia between 1 and 20);

-- === BLOCO 2: TRAVA NA HORA DE AGENDAR ===
-- Gatilho (e não mudança no criar_agendamento): vale pro serviço único e pro combo.
create or replace function agendamentos_limite_dia() returns trigger
language plpgsql security definer set search_path = public
as $$
declare v_max int; v_qtd int;
begin
  if auth.uid() = new.owner_id or coalesce(new.status, 'confirmado') <> 'confirmado' then return new; end if;
  select max_dia into v_max from agenda_config where user_id = new.owner_id;
  if v_max is null then return new; end if;
  -- duas clientes ao mesmo tempo: a segunda espera a primeira gravar
  perform pg_advisory_xact_lock(hashtext(new.owner_id::text || new.data::text));
  select count(*) into v_qtd from agendamentos
  where owner_id = new.owner_id and data = new.data and coalesce(status, 'confirmado') in ('confirmado', 'finalizado');
  if v_qtd >= v_max then raise exception 'Esse dia já está completo. Escolha outro dia.'; end if;
  return new;
end;
$$;
drop trigger if exists agendamentos_limite_dia on agendamentos;
create trigger agendamentos_limite_dia before insert on agendamentos
  for each row execute function agendamentos_limite_dia();

-- === BLOCO 3: DIA COMPLETO APARECE LOTADO NO LINK ===
-- Igual ao sql/agenda-slot-compromisso.sql, mais a parte 3.
create or replace function slots_ocupados(p_slug text, p_from date, p_to date)
returns table (data date, hora text, fim text)
language sql security definer stable set search_path = public
as $$
  -- 1) Agendamentos confirmados
  select a.data, a.hora,
    to_char((a.hora::time + make_interval(mins => coalesce(a.duracao_min, c.duracao_min, 60))), 'HH24:MI') as fim
  from agendamentos a
  join agenda_config c on c.user_id = a.owner_id
  where c.slug = p_slug and a.status = 'confirmado'
    and a.hora ~ '^[0-9]{1,2}:[0-9]{2}$'
    and a.data >= p_from and a.data <= p_to

  union all

  -- 2) Compromissos do Ritual com horário
  select t.day::date as data, t.start_time as hora,
    coalesce(
      nullif(t.extra->>'horaFim', ''),
      to_char((t.start_time::time + make_interval(mins => coalesce(c.duracao_min, 60))), 'HH24:MI')
    ) as fim
  from tasks t
  join agenda_config c on c.user_id = t.user_id
  where c.slug = p_slug
    and t.kind = 'commitment'
    and coalesce(t.cancelled, false) = false
    and t.start_time ~ '^[0-9]{1,2}:[0-9]{2}$'
    and t.day ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    and t.day >= to_char(p_from, 'YYYY-MM-DD')
    and t.day <= to_char(p_to, 'YYYY-MM-DD')

  union all

  -- 3) Dia que bateu o limite: ocupado do começo ao fim
  select a.data, '00:00', '24:00'
  from agendamentos a
  join agenda_config c on c.user_id = a.owner_id
  where c.slug = p_slug and c.max_dia is not null
    and coalesce(a.status, 'confirmado') in ('confirmado', 'finalizado')
    and a.data >= p_from and a.data <= p_to
  group by a.data, c.max_dia
  having count(*) >= c.max_dia;
$$;
grant execute on function slots_ocupados(text, date, date) to anon, authenticated;

commit;
