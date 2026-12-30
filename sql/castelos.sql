-- ════════════════════════════════════════════════════════════════
-- 🏰 MEU CASTELO: um castelo por pessoa dentro do Falcon
-- Rodar no SQL Editor do Supabase, depois do sql/mapas-acao.sql. Pode rodar de novo sem problema.
--   • Cada pessoa lê e escreve só o castelo dela.
--   • Acompanha (lê e responde dúvida, sem mudar o castelo): o adm, todos; o mentor de um grupo, só o grupo dele.
--   • O castelo só nasce de um mapa pago (castelo_puxar_mapa), e começa do zero.
-- ════════════════════════════════════════════════════════════════

-- ── 1) TABELAS ──────────────────────────────────────────────────
create table if not exists public.castelo_grupos (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null check (length(btrim(nome)) between 2 and 60),
  mentor     uuid references auth.users(id) on delete set null,
  criado_em  timestamptz not null default now()
);

create table if not exists public.castelos (
  dono       uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  nome       text not null default '',
  negocio    text not null default '',
  etapas     jsonb not null default '[]'::jsonb,   -- a do mapa + guia (o que o mapa diz), modelo (o que a pessoa escreve) e pronta (quando marcou)
  mapa_id    uuid references public.mapas_acao(id) on delete set null,
  grupo      uuid references public.castelo_grupos(id) on delete set null,
  aviso_em   timestamptz not null default now(),   -- quando leu o aviso de quem vê o castelo
  criado_em  timestamptz not null default now(),
  mudado_em  timestamptz not null default now(),
  constraint castelos_tamanho check (jsonb_typeof(etapas) = 'array' and pg_column_size(etapas) < 600000)
);
create index if not exists castelos_grupo_idx on public.castelos (grupo);

create table if not exists public.castelo_recados (
  id         uuid primary key default gen_random_uuid(),
  dono       uuid not null references public.castelos(dono) on delete cascade,
  etapa      text not null default '',             -- título da etapa
  do_mentor  boolean not null default false,
  autor      uuid default auth.uid() references auth.users(id) on delete set null,
  texto      text not null check (length(btrim(texto)) between 1 and 2000),
  criado_em  timestamptz not null default now(),
  lido_em    timestamptz
);
create index if not exists castelo_recados_dono_idx on public.castelo_recados (dono, criado_em);

-- Cada mapa vale pra uma conta só
alter table public.mapas_acao add column if not exists castelo_de uuid references auth.users(id) on delete set null;

-- ── 2) QUEM PODE ACOMPANHAR ─────────────────────────────────────
create or replace function public.castelo_acompanho(p_dono uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select public.eh_admin() or exists (
    select 1 from public.castelos c join public.castelo_grupos g on g.id = c.grupo
    where c.dono = p_dono and g.mentor = auth.uid());
$$;

-- ── 3) REGRAS DE ACESSO ─────────────────────────────────────────
alter table public.castelo_grupos  enable row level security;
alter table public.castelos        enable row level security;
alter table public.castelo_recados enable row level security;
revoke all on public.castelo_grupos, public.castelos, public.castelo_recados from anon, authenticated;

grant select, insert, update, delete on public.castelo_grupos to authenticated;
drop policy if exists "castelo_grupos_adm" on public.castelo_grupos;
create policy "castelo_grupos_adm" on public.castelo_grupos for all to authenticated
  using (public.eh_admin()) with check (public.eh_admin());
drop policy if exists "castelo_grupos_mentor" on public.castelo_grupos;
create policy "castelo_grupos_mentor" on public.castelo_grupos for select to authenticated using (mentor = auth.uid());

-- A pessoa não escolhe grupo nem mapa: essas colunas só mudam pelas funções abaixo
grant select on public.castelos to authenticated;
grant update (nome, negocio, etapas, mudado_em) on public.castelos to authenticated;
drop policy if exists "castelos_ver" on public.castelos;
create policy "castelos_ver" on public.castelos for select to authenticated
  using (dono = auth.uid() or public.castelo_acompanho(dono));
drop policy if exists "castelos_criar" on public.castelos;   -- castelo só nasce de um mapa pago
drop policy if exists "castelos_mudar" on public.castelos;
create policy "castelos_mudar" on public.castelos for update to authenticated
  using (dono = auth.uid()) with check (dono = auth.uid());

grant select on public.castelo_recados to authenticated;
grant insert (dono, etapa, do_mentor, texto) on public.castelo_recados to authenticated;
drop policy if exists "castelo_recados_ver" on public.castelo_recados;
create policy "castelo_recados_ver" on public.castelo_recados for select to authenticated
  using (dono = auth.uid() or public.castelo_acompanho(dono));
drop policy if exists "castelo_recados_mandar" on public.castelo_recados;
create policy "castelo_recados_mandar" on public.castelo_recados for insert to authenticated
  with check (autor = auth.uid() and case when do_mentor then public.castelo_acompanho(dono) else dono = auth.uid() end);

-- ── 4) FUNÇÕES ──────────────────────────────────────────────────
-- Só os rótulos do modelo ("Cores:"): a pessoa constrói com as palavras dela
create or replace function public.castelo_em_branco(p text)
returns text language sql immutable as $$
  select coalesce(string_agg(btrim(split_part(l, ':', 1)) || ':', E'\n' order by i), '')
  from regexp_split_to_table(coalesce(p, ''), '\n') with ordinality t(l, i) where position(':' in l) > 1;
$$;

-- Traz o mapa pago pro castelo de quem está com o app aberto. O castelo começa do zero:
-- o que está no mapa vira guia, e o que a pessoa já escreveu e marcou como pronto continua.
create or replace function public.castelo_puxar_mapa(p_codigo text)
returns text language plpgsql security definer set search_path = public as $$
declare m public.mapas_acao; eu uuid := auth.uid(); velhas jsonb; novas jsonb;
begin
  if eu is null then return 'sem_conta'; end if;
  if length(coalesce(p_codigo, '')) < 20 then return 'nao_achei'; end if;
  select * into m from public.mapas_acao where codigo = p_codigo for update;
  if not found or jsonb_array_length(m.etapas) = 0 then return 'nao_achei'; end if;
  if m.pago_em is null then return 'nao_pago'; end if;
  if m.castelo_de is not null and m.castelo_de <> eu then return 'outra_conta'; end if;
  select etapas into velhas from public.castelos where dono = eu;
  select jsonb_agg(t.e || jsonb_build_object('guia', coalesce(t.e->>'modelo', ''),
      'modelo', coalesce(o.v->>'modelo', public.castelo_em_branco(t.e->>'modelo')), 'pronta', o.v->>'pronta') order by t.i)
    into novas from jsonb_array_elements(m.etapas) with ordinality t(e, i)
    left join lateral (select x.v from jsonb_array_elements(coalesce(velhas, '[]'::jsonb)) x(v)
      where lower(btrim(x.v->>'titulo')) = lower(btrim(t.e->>'titulo')) limit 1) o on true;
  insert into public.castelos (dono, nome, negocio, etapas, mapa_id) values (eu, m.nome, m.negocio, novas, m.id)
  on conflict (dono) do update set etapas = excluded.etapas, mapa_id = excluded.mapa_id, mudado_em = now(),
    negocio = case when castelos.negocio = '' then excluded.negocio else castelos.negocio end;
  update public.mapas_acao set castelo_de = eu where id = m.id;
  return 'ok';
end $$;

-- Marca como lido o que o outro lado escreveu
create or replace function public.castelo_li(p_dono uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_dono = auth.uid() then
    update public.castelo_recados set lido_em = now() where dono = p_dono and do_mentor and lido_em is null;
  elsif public.castelo_acompanho(p_dono) then
    update public.castelo_recados set lido_em = now() where dono = p_dono and not do_mentor and lido_em is null;
  end if;
end $$;

-- Só o adm põe e tira gente de um grupo (p_grupo vazio = tira)
create or replace function public.castelo_por_grupo(p_dono uuid, p_grupo uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_admin() then raise exception 'Só o administrador muda o grupo'; end if;
  update public.castelos set grupo = p_grupo where dono = p_dono;
end $$;

-- A lista de quem acompanha, só com o resumo (o castelo inteiro só baixa quando abre)
create or replace function public.castelo_lista()
returns table (dono uuid, nome text, negocio text, grupo uuid, com_mapa boolean, mudado_em timestamptz, total int, prontas int, proxima text, andar text, novas int)
language sql security definer stable set search_path = public as $$
  select c.dono, c.nome, c.negocio, c.grupo, c.mapa_id is not null, c.mudado_em,
    jsonb_array_length(c.etapas),
    (select count(*)::int from jsonb_array_elements(c.etapas) x(item) where coalesce(x.item->>'pronta', '') <> ''),
    p.e->>'titulo', p.e->>'andar',
    (select count(*)::int from public.castelo_recados r where r.dono = c.dono and not r.do_mentor and r.lido_em is null)
  from public.castelos c
  left join lateral (select e from jsonb_array_elements(c.etapas) with ordinality t(e, i) where coalesce(e->>'pronta', '') = '' order by i limit 1) p on true
  where public.castelo_acompanho(c.dono) and c.dono <> auth.uid()
  order by c.mudado_em desc;
$$;

-- O nome do grupo e de quem acompanha, pra pessoa saber quem vê o castelo dela
create or replace function public.castelo_quem_ve()
returns jsonb language sql security definer stable set search_path = public as $$
  select jsonb_build_object('grupo', g.nome, 'mentor', (select nullif(btrim(m.nome), '') from public.castelos m where m.dono = g.mentor))
  from public.castelos c join public.castelo_grupos g on g.id = c.grupo where c.dono = auth.uid();
$$;

revoke all on function public.castelo_em_branco(text), public.castelo_acompanho(uuid), public.castelo_puxar_mapa(text), public.castelo_li(uuid),
  public.castelo_por_grupo(uuid, uuid), public.castelo_quem_ve(), public.castelo_lista() from public, anon;
grant execute on function public.castelo_acompanho(uuid), public.castelo_puxar_mapa(text), public.castelo_li(uuid),
  public.castelo_por_grupo(uuid, uuid), public.castelo_quem_ve(), public.castelo_lista() to authenticated;

notify pgrst, 'reload schema';
