-- ═══════════════════════════════════════════════════════════════
-- PEDIR O QUE FALTA DA FICHA (07/12/2026)
-- Rodar no Supabase → SQL Editor (depois do sql/ficha-geral.sql). Idempotente.
-- A profissional pede só as perguntas em branco; a cliente responde pelo link
-- dela e as respostas entram NA MESMA ficha. Dado de saúde: o link público só
-- fica sabendo QUAIS perguntas faltam; nunca lê nem troca o que já tem resposta.
-- ═══════════════════════════════════════════════════════════════

-- === BLOCO 1: O PEDIDO MORA NA FICHA (fora do link) ===
alter table fichas add column if not exists pedir jsonb;             -- ["saude","sono",...] perguntas pedidas
alter table fichas add column if not exists pedir_em timestamptz;
alter table fichas add column if not exists completada_em timestamptz;

-- === BLOCO 2: AJUDANTES (uso interno) ===
create or replace function ficha_vazio(v jsonb) returns boolean
language sql immutable set search_path = public
as $$ select v is null or v in ('null'::jsonb, '""'::jsonb, '[]'::jsonb, '{}'::jsonb) $$;

-- A ficha do código, só se tem pedido aberto e ainda é a mais recente daquela cliente
-- (se a profissional refez a ficha depois, o pedido velho não vale mais).
create or replace function ficha_com_pedido(p_slug text, p_codigo text) returns uuid
language sql stable set search_path = public
as $$
  select f.id from fichas f join agenda_config c on c.user_id = f.owner_id
  where c.slug = p_slug and f.codigo = p_codigo and coalesce(p_codigo, '') <> ''
    and f.respondida_em is not null and jsonb_typeof(f.pedir) = 'array'
    and not exists (
      select 1 from fichas n
      where n.owner_id = f.owner_id and n.modelo = f.modelo and n.respondida_em > f.respondida_em
        and case when f.cliente_digitos is not null then n.cliente_digitos = f.cliente_digitos
                 else n.cliente_digitos is null and lower(trim(n.cliente_nome)) = lower(trim(f.cliente_nome)) end)
$$;
revoke all on function ficha_com_pedido(text, text) from public, anon, authenticated;

-- === BLOCO 3: QUAIS PERGUNTAS FALTAM (a página pública monta só essas) ===
create or replace function ficha_pendente(p_slug text, p_codigo text) returns jsonb
language sql security definer stable set search_path = public
as $$
  select coalesce(jsonb_agg(k), '[]'::jsonb)
  from fichas f cross join lateral jsonb_array_elements_text(f.pedir) k
  where f.id = ficha_com_pedido(p_slug, p_codigo)
    and ficha_vazio(case when k = 'mapa' then f.mapa else f.respostas -> k end)
$$;
grant execute on function ficha_pendente(text, text) to anon, authenticated;

-- === BLOCO 4: JUNTA AS RESPOSTAS NA MESMA FICHA (preenche só o que está vazio) ===
create or replace function ficha_completar(p_slug text, p_codigo text, p_respostas jsonb, p_mapa jsonb) returns json
language plpgsql security definer set search_path = public
as $$
declare v_id uuid; v_owner uuid;
begin
  if octet_length(coalesce(p_respostas, '{}'::jsonb)::text) > 30000
     or octet_length(coalesce(p_mapa, '{}'::jsonb)::text) > 30000 then
    raise exception 'Ficha grande demais';
  end if;
  if jsonb_typeof(coalesce(p_respostas, '{}'::jsonb)) <> 'object' or jsonb_typeof(coalesce(p_mapa, '{}'::jsonb)) <> 'object' then
    raise exception 'Formato inválido';
  end if;
  v_id := ficha_com_pedido(p_slug, p_codigo);
  if v_id is null then raise exception 'Nada pendente nessa ficha'; end if;

  update fichas f set
    respostas = coalesce(f.respostas, '{}'::jsonb) || coalesce((
      select jsonb_object_agg(e.key, e.value) from jsonb_each(coalesce(p_respostas, '{}'::jsonb)) e
      where e.key ~ '^[a-z0-9_]{1,40}$' and e.key not in ('nome', 'whatsapp')
        and not ficha_vazio(e.value) and ficha_vazio(f.respostas -> e.key)), '{}'::jsonb),
    mapa = case when ficha_vazio(f.mapa) and not ficha_vazio(p_mapa) then p_mapa else f.mapa end,
    pedir = null, completada_em = now()
  where f.id = v_id and f.pedir is not null
  returning f.owner_id into v_owner;
  if v_owner is null then raise exception 'Nada pendente nessa ficha'; end if;
  return json_build_object('ok', true, 'owner_id', v_owner);
end;
$$;
grant execute on function ficha_completar(text, text, jsonb, jsonb) to anon, authenticated;
