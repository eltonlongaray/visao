-- ═══════════════════════════════════════════════════════════════
-- AGÊNCIA: o que as pessoas pesquisaram no Google antes de clicar no anúncio. Élton, 03/12/2026
-- O mesmo script do Google Ads (sql/agencia-campanhas.sql) manda também os termos pesquisados.
-- Rodar no Supabase do FALCON → SQL Editor. Seguro rodar mais de uma vez.
-- ═══════════════════════════════════════════════════════════════

-- === BLOCO 1: TABELA ===
create table if not exists anuncios_termos (
  owner_id   uuid not null references auth.users(id) on delete cascade,
  data       date not null,
  campanha   text not null,
  termo      text not null,
  impressoes int not null default 0,
  cliques    int not null default 0,
  custo      numeric(12,2) not null default 0,
  conversoes numeric(10,2) not null default 0,
  atualizado timestamptz not null default now(),
  primary key (owner_id, data, campanha, termo)
);
alter table anuncios_termos enable row level security;
drop policy if exists "dono le termos" on anuncios_termos;
create policy "dono le termos" on anuncios_termos for select to authenticated using (owner_id = auth.uid());

-- === BLOCO 2: O SCRIPT GRAVA (mesma chave do anuncio_registrar) ===
create or replace function anuncio_termos_registrar(p_chave text, p_linhas jsonb)
returns json
language plpgsql security definer set search_path = public
as $$
declare v_owner uuid; v_n int := 0; r jsonb;
begin
  select owner_id into v_owner from agencia_chaves where chave = p_chave;
  if v_owner is null then return json_build_object('ok', false, 'erro', 'chave'); end if;
  if jsonb_typeof(p_linhas) <> 'array' or jsonb_array_length(p_linhas) > 20000 then
    return json_build_object('ok', false, 'erro', 'linhas');
  end if;
  for r in select * from jsonb_array_elements(p_linhas) loop
    insert into anuncios_termos (owner_id, data, campanha, termo, impressoes, cliques, custo, conversoes, atualizado)
    values (v_owner, (r->>'d')::date, left(coalesce(r->>'c', '?'), 120), left(lower(coalesce(r->>'t', '?')), 200),
            coalesce((r->>'i')::int, 0), coalesce((r->>'k')::int, 0),
            coalesce((r->>'g')::numeric, 0), coalesce((r->>'v')::numeric, 0), now())
    on conflict (owner_id, data, campanha, termo) do update set
      impressoes = excluded.impressoes, cliques = excluded.cliques, custo = excluded.custo,
      conversoes = excluded.conversoes, atualizado = now();
    v_n := v_n + 1;
  end loop;
  return json_build_object('ok', true, 'linhas', v_n);
end;
$$;
grant execute on function anuncio_termos_registrar(text, jsonb) to anon, authenticated;
