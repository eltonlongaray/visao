-- ═══════════════════════════════════════════════════════════════
-- CAMPANHA: registro do que mudou + no que deu (cada mudança abre uma fase). Élton, 04/12/2026
-- Vale pra dona da agenda (user_id) e pra agência (agenda_config.agencia_ids).
-- Rodar no Supabase do FALCON → SQL Editor. Seguro rodar mais de uma vez.
-- ═══════════════════════════════════════════════════════════════

-- === BLOCO 1: TABELA (acesso só pelas funções abaixo) ===
create table if not exists campanha_mudancas (
  id         uuid primary key default gen_random_uuid(),
  slug       text not null,
  data       date not null,
  texto      text not null,
  criado_por uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists campanha_mudancas_slug_idx on campanha_mudancas (slug, data);
alter table campanha_mudancas enable row level security;   -- sem policy: só via RPC

-- === BLOCO 2: QUEM PODE (dona da agenda ou agência dela) ===
create or replace function _campanha_pode(p_slug text)
returns uuid
language sql security definer set search_path = public stable
as $$
  select user_id from agenda_config
  where slug = p_slug and (user_id = auth.uid() or auth.uid() = any(coalesce(agencia_ids, '{}')))
  limit 1;
$$;

-- === BLOCO 3: LISTAR / ANOTAR / APAGAR MUDANÇAS ===
create or replace function campanha_mudancas_listar(p_slug text)
returns json
language plpgsql security definer set search_path = public stable
as $$
begin
  if _campanha_pode(p_slug) is null then return '[]'::json; end if;
  return coalesce((select json_agg(json_build_object('id', id, 'data', data, 'texto', texto) order by data, created_at)
                   from campanha_mudancas where slug = p_slug), '[]'::json);
end;
$$;

create or replace function campanha_mudanca_salvar(p_slug text, p_data date, p_texto text)
returns json
language plpgsql security definer set search_path = public
as $$
declare v_id uuid;
begin
  if _campanha_pode(p_slug) is null then return json_build_object('ok', false); end if;
  if coalesce(trim(p_texto), '') = '' or p_data is null then return json_build_object('ok', false, 'erro', 'vazio'); end if;
  insert into campanha_mudancas (slug, data, texto) values (p_slug, p_data, left(trim(p_texto), 400)) returning id into v_id;
  return json_build_object('ok', true, 'id', v_id);
end;
$$;

create or replace function campanha_mudanca_apagar(p_id uuid)
returns json
language plpgsql security definer set search_path = public
as $$
declare v_slug text;
begin
  select slug into v_slug from campanha_mudancas where id = p_id;
  if v_slug is null or _campanha_pode(v_slug) is null then return json_build_object('ok', false); end if;
  delete from campanha_mudancas where id = p_id;
  return json_build_object('ok', true);
end;
$$;

-- === BLOCO 4: RESUMO DE UM PERÍODO (Google + página) ===
-- Google: anuncios_dia da agência ligada (renda_clientes.jornada.auto.slug = p_slug, campanha pelo nome).
-- Página: triagem_passos (0 = entrou na página, 80 = abriu a agenda, 90 = agendou), por origem.
create or replace function campanha_resumo(p_slug text, p_de date, p_ate date default null)
returns json
language plpgsql security definer set search_path = public stable
as $$
declare v_ate date := coalesce(p_ate, current_date); v_owner uuid := _campanha_pode(p_slug);
begin
  if v_owner is null then return json_build_object('ok', false); end if;
  return json_build_object('ok', true,
    'google', (select json_build_object('impressoes', coalesce(sum(a.impressoes), 0), 'cliques', coalesce(sum(a.cliques), 0),
                                        'custo', coalesce(sum(a.custo), 0), 'dias', count(distinct a.data), 'ate', max(a.data))
               from anuncios_dia a
               join renda_clientes r on r.owner_id = a.owner_id and r.jornada->'auto'->>'slug' = p_slug
                and coalesce(r.jornada->'auto'->>'campanha', '') <> ''
                and a.campanha ilike '%' || (r.jornada->'auto'->>'campanha') || '%'
               where a.data between p_de and v_ate),
    'pagina', coalesce((select json_agg(x) from (
      select lower(coalesce(t.origem, 'direto')) as origem,
             count(distinct t.sessao) filter (where t.ordem = 0)  as entraram,
             count(distinct t.sessao) filter (where t.ordem = 80) as abriram_agenda,
             count(distinct t.sessao) filter (where t.ordem = 90) as agendaram
      from triagem_passos t
      where t.slug = p_slug and t.criado_em >= p_de and t.criado_em < v_ate + 1
      group by 1) x), '[]'::json),
    -- (04/12) até onde leram e quanto tempo ficaram (página única: ordens 31–44)
    'leitura', coalesce((select json_agg(l order by l.ordem) from (
      select min(t.ordem) as ordem, t.passo, lower(coalesce(t.origem, 'direto')) as origem, count(distinct t.sessao) as pessoas
      from triagem_passos t
      where t.slug = p_slug and t.ordem between 31 and 44 and t.criado_em >= p_de and t.criado_em < v_ate + 1
      group by t.passo, lower(coalesce(t.origem, 'direto'))) l), '[]'::json),
    -- (04/12) quem marcou pela página → foi atendida / pagou (o "Agendou" do funil cai no mesmo minuto do agendamento)
    'vendas', coalesce((select json_agg(z) from (
      -- (10/12) clientes = quem marcou; contratado = preço do que marcou (pacote inteiro); pago = tudo que essa cliente pagou
      -- desde que marcou (pagamento do resto do pacote cai em outra sessão, por isso casa também pelo WhatsApp)
      select o as origem, count(*) as clientes, count(*) filter (where atendida) as atendidas, count(*) filter (where pago > 0) as pagaram,
             coalesce(sum(pago), 0) as recebido, coalesce(sum(contratado), 0) as contratado
      from (select distinct on (a.id) lower(coalesce(t.origem, 'direto')) as o, a.status = 'finalizado' as atendida, coalesce(a.preco, 0) as contratado,
                   (select coalesce(sum(v.valor), 0) from vendas v where v.owner_id = v_owner and (v.agendamento_id = a.id
                      or (coalesce(v.cliente_digitos, '') <> '' and right(v.cliente_digitos, 11) = right(regexp_replace(coalesce(a.cliente_contato, ''), '\D', '', 'g'), 11)
                          and v.data >= a.created_at::date))) as pago
            from triagem_passos t
            join agendamentos a on a.owner_id = v_owner and a.status <> 'cancelado'
             and a.created_at between t.criado_em - interval '3 minutes' and t.criado_em + interval '3 minutes'
            where t.slug = p_slug and t.ordem = 90 and t.criado_em >= p_de and t.criado_em < v_ate + 1
            order by a.id) w
      group by o) z), '[]'::json),
    -- (10/12) quem o anúncio trouxe, uma linha por cliente: o que marcou, quanto já pagou (a observação do Resultado)
    'lista', coalesce((select json_agg(y order by y.marcou) from (
      select distinct on (a.id) lower(coalesce(t.origem, 'direto')) as origem, split_part(a.cliente_nome, ' ', 1) as nome,
             split_part(split_part(coalesce(a.servico, ''), ' – ', 1), ' (', 1) as servico, a.created_at::date as marcou,
             coalesce(a.preco, 0) as contratado,
             (select coalesce(sum(v.valor), 0) from vendas v where v.owner_id = v_owner and (v.agendamento_id = a.id
                or (coalesce(v.cliente_digitos, '') <> '' and right(v.cliente_digitos, 11) = right(regexp_replace(coalesce(a.cliente_contato, ''), '\D', '', 'g'), 11)
                    and v.data >= a.created_at::date))) as pago
      from triagem_passos t
      join agendamentos a on a.owner_id = v_owner and a.status <> 'cancelado'
       and a.created_at between t.criado_em - interval '3 minutes' and t.criado_em + interval '3 minutes'
      where t.slug = p_slug and t.ordem = 90 and t.criado_em >= p_de and t.criado_em < v_ate + 1
      order by a.id) y), '[]'::json));
end;
$$;

grant execute on function campanha_mudancas_listar(text) to authenticated;
grant execute on function campanha_mudanca_salvar(text, date, text) to authenticated;
grant execute on function campanha_mudanca_apagar(uuid) to authenticated;
grant execute on function campanha_resumo(text, date, date) to authenticated;
revoke execute on function _campanha_pode(text) from public, anon;
notify pgrst, 'reload schema';
