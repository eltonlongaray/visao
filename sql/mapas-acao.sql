-- ════════════════════════════════════════════════════════════════
-- 🗺️ MAPAS DE AÇÃO (Altas Vendas, R$ 97)
-- Rodar no SQL Editor do Supabase. Pode rodar de novo sem problema.
--   • Só o adm lê e escreve a tabela.
--   • O cliente abre pelo link único e passa pela função mapa_ver: sem pagar,
--     recebe só os títulos, o andar e metade do resumo. Pagou, recebe o modelo e o passo a passo.
-- ════════════════════════════════════════════════════════════════
create table if not exists public.mapas_acao (
  id           uuid primary key default gen_random_uuid(),
  codigo       text not null unique default substr(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 17, 24),
  nome         text not null,
  negocio      text not null default '',
  whatsapp     text not null default '',
  etapas       jsonb not null default '[]'::jsonb,   -- [{titulo, andar, resumo, modelo, completo, dificil}]
  valor        numeric(10,2) not null default 97,
  payment_id   text,                                 -- Pix do Mercado Pago que está valendo
  pix_copia    text,
  pix_qr       text,
  pix_em       timestamptz,
  pago_em      timestamptz,
  pago_como    text check (pago_como in ('pix', 'manual')),
  aberto_em    timestamptz,                          -- primeira vez que o link abriu
  criado_em    timestamptz not null default now(),
  mudado_em    timestamptz not null default now()
);

alter table public.mapas_acao enable row level security;
revoke all on public.mapas_acao from anon;
grant select, insert, update, delete on public.mapas_acao to authenticated;
drop policy if exists "mapas_acao_adm" on public.mapas_acao;
create policy "mapas_acao_adm" on public.mapas_acao for all to authenticated
  using (public.eh_admin()) with check (public.eh_admin());

-- Metade das palavras do resumo (o gostinho da prévia)
create or replace function public.mapa_metade(p text)
returns text language sql immutable as $$
  select coalesce(array_to_string(a[1:ceil(cardinality(a) / 2.0)::int], ' '), '')
  from (select regexp_split_to_array(btrim(coalesce(p, '')), '\s+') a) x;
$$;

create or replace function public.mapa_ver(p_codigo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare m public.mapas_acao; pago boolean;
begin
  if length(coalesce(p_codigo, '')) < 20 then return null; end if;
  select * into m from public.mapas_acao where codigo = p_codigo;
  if not found or jsonb_array_length(m.etapas) = 0 then return null; end if;
  -- quando é o próprio adm conferindo, não conta como aberto pelo cliente
  if m.aberto_em is null and not public.eh_admin() then
    update public.mapas_acao set aberto_em = now() where id = m.id;
  end if;
  pago := m.pago_em is not null;
  return jsonb_build_object('nome', m.nome, 'negocio', m.negocio, 'pago', pago, 'etapas', (
    select jsonb_agg(case when pago
      then jsonb_build_object('titulo', e->>'titulo', 'andar', e->>'andar', 'resumo', e->>'resumo', 'modelo', e->>'modelo', 'completo', e->>'completo', 'dificil', coalesce((e->>'dificil')::boolean, false))
      else jsonb_build_object('titulo', e->>'titulo', 'andar', e->>'andar', 'previa', public.mapa_metade(e->>'resumo')) end order by i)
    from jsonb_array_elements(m.etapas) with ordinality t(e, i)));
end $$;
revoke all on function public.mapa_ver(text) from public;
grant execute on function public.mapa_ver(text) to anon, authenticated;

notify pgrst, 'reload schema';
