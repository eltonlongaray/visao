-- Agendar pelo link grava o PRECO DA PROMOCAO enquanto ela vale (antes gravava sempre o normal).
-- So muda o preco gravado; horarios, encaixe e regras seguem iguais. NAO RODADO AINDA (06/12/2026).
begin;

CREATE OR REPLACE FUNCTION public.criar_agendamento(p_slug text, p_data date, p_hora text, p_nome text, p_contato text, p_servico_id text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
declare
  v_owner    uuid;
  v_disp     jsonb;
  v_semanas  jsonb;
  v_servicos jsonb;
  v_promo    jsonb;
  v_dur_pad  int;
  v_dow      text;
  v_wk       text;
  v_semana   jsonb;
  v_dia      jsonb;
  v_serv     jsonb;
  v_dur      int;
  v_int      int;
  v_min      text;
  v_max      text;
begin
  if p_nome is null or length(trim(p_nome)) = 0 then
    raise exception 'Informe seu nome';
  end if;
  if p_data < current_date then
    raise exception 'Essa data já passou';
  end if;

  select user_id, disponibilidade, coalesce(semanas, '{}'::jsonb),
         coalesce(servicos, '[]'::jsonb), coalesce(duracao_min, 60), coalesce(intervalo_min, 0), promo
    into v_owner, v_disp, v_semanas, v_servicos, v_dur_pad, v_int, v_promo
  from agenda_config where slug = p_slug and ativo = true;
  if v_owner is null then
    raise exception 'Agenda indisponível';
  end if;

  if p_servico_id is not null and length(trim(p_servico_id)) > 0 then
    select s into v_serv
    from jsonb_array_elements(v_servicos) s
    where s->>'id' = p_servico_id
    limit 1;
  end if;

  v_dow := extract(dow from p_data)::int::text;
  v_wk  := to_char(date_trunc('week', p_data)::date, 'YYYY-MM-DD');
  v_semana := v_semanas -> v_wk;
  if v_semana is not null then
    v_dia := v_semana -> v_dow;
  else
    v_dia := v_disp -> v_dow;
  end if;

  if v_serv is not null and jsonb_typeof(v_serv -> 'horarios') = 'object' then
    if v_semana is not null and (v_dia is null or jsonb_typeof(v_dia) <> 'array' or jsonb_array_length(v_dia) = 0) then
      raise exception 'Esse dia não está disponível';
    end if;
    v_dia := v_serv -> 'horarios' -> v_dow;
  end if;

  if v_dia is null or jsonb_typeof(v_dia) <> 'array' then
    raise exception 'Esse dia não está disponível';
  end if;
  -- horário da lista OU encaixe depois de um atendimento (de 5 em 5 min, último pode empurrar até 30 min)
  if not (v_dia ? p_hora) then
    select min(x), max(x) into v_min, v_max from jsonb_array_elements_text(v_dia) x;
    if p_hora !~ '^[0-2][0-9]:[0-5][0-9]$' or v_min is null
       or p_hora::time < v_min::time or p_hora::time > (v_max::time + interval '30 minutes')
       or (extract(minute from p_hora::time)::int % 5) <> 0 then
      raise exception 'Esse horário não está disponível';
    end if;
  end if;

  v_dur := coalesce(nullif(v_serv->>'duracaoMin', '')::int, v_dur_pad);

  -- não deixa encavalar em outro atendimento (contando o intervalo)
  if exists (
    select 1 from agendamentos a
    where a.owner_id = v_owner and a.data = p_data and coalesce(a.status, 'confirmado') = 'confirmado'
      and p_hora::time < (a.hora::time + make_interval(mins => coalesce(a.duracao_min, v_dur_pad) + v_int))
      and a.hora::time < (p_hora::time + make_interval(mins => v_dur + v_int))
  ) then
    raise exception 'Esse horário já foi reservado. Escolha outro.';
  end if;

  insert into agendamentos (owner_id, data, hora, cliente_nome, cliente_contato, servico, preco, duracao_min)
  values (
    v_owner, p_data, p_hora, trim(p_nome), nullif(trim(p_contato), ''),
    v_serv->>'nome',
    coalesce(case when v_promo->>'ate' >= to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD')
      then nullif(v_promo->'precos'->>(v_serv->>'id'), '')::numeric end, nullif(v_serv->>'preco', '')::numeric),
    v_dur
  );

  return json_build_object('ok', true, 'owner_id', v_owner);
exception
  when unique_violation then
    raise exception 'Esse horário já foi reservado. Escolha outro.';
end;
$function$;

CREATE OR REPLACE FUNCTION public.criar_agendamento_combo(p_slug text, p_data date, p_hora text, p_nome text, p_contato text, p_servico_ids text[])
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_res json; v_owner uuid; v_servicos jsonb; v_promo jsonb; v_dur_pad int; v_int int;
  v_nomes text; v_preco numeric; v_dur int; v_qtd int;
begin
  if p_servico_ids is null or array_length(p_servico_ids, 1) is null then
    raise exception 'Escolha um serviço';
  end if;
  if array_length(p_servico_ids, 1) > 6 then raise exception 'Serviços demais'; end if;

  v_res := criar_agendamento(p_slug, p_data, p_hora, p_nome, p_contato, p_servico_ids[1]);
  if array_length(p_servico_ids, 1) = 1 then return v_res; end if;

  select user_id, coalesce(servicos, '[]'::jsonb), coalesce(duracao_min, 60), coalesce(intervalo_min, 0), promo
    into v_owner, v_servicos, v_dur_pad, v_int, v_promo
  from agenda_config where slug = p_slug;

  select string_agg(s->>'nome', ' + ' order by array_position(p_servico_ids, s->>'id')),
         sum(coalesce(case when v_promo->>'ate' >= to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD')
      then nullif(v_promo->'precos'->>(s->>'id'), '')::numeric end, nullif(s->>'preco', '')::numeric)),
         sum(coalesce(nullif(s->>'duracaoMin', '')::int, v_dur_pad)),
         count(*)
    into v_nomes, v_preco, v_dur, v_qtd
  from jsonb_array_elements(v_servicos) s
  where s->>'id' = any(p_servico_ids);

  if v_qtd > 1 then
    if exists (
      select 1 from agendamentos a
      where a.owner_id = v_owner and a.data = p_data and a.hora <> p_hora and coalesce(a.status, 'confirmado') = 'confirmado'
        and p_hora::time < (a.hora::time + make_interval(mins => coalesce(a.duracao_min, v_dur_pad) + v_int))
        and a.hora::time < (p_hora::time + make_interval(mins => v_dur + v_int))
    ) then
      raise exception 'Esse horário já foi reservado. Escolha outro.';
    end if;
    update agendamentos set servico = v_nomes, preco = v_preco, duracao_min = v_dur
    where owner_id = v_owner and data = p_data and hora = p_hora and status = 'confirmado';
  end if;
  return v_res;
end;
$function$;

commit;
