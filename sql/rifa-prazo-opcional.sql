-- ═══════════════════════════════════════════════════════════════
-- FALCON RIFA — PRAZO PRA PAGAR VIRA OPCIONAL (por rifa)
-- Rode UMA VEZ no Supabase (SQL Editor), depois de rifa-prazo-24h.sql.
-- Idempotente (pode re-rodar).
--
-- Antes: toda reserva não paga em 24h voltava a ficar livre. Quem recebe o
-- Pix na própria chave e não marca "pago" no app via os números vendidos
-- sumirem do link.
-- Agora: rifas.prazo_pagar_h (null = SEM prazo, padrão). O dono escolhe
-- 24h/48h/72h na tela da rifa. Rifas que já existem ficam SEM prazo.
-- Também dá pra DEVOLVER o número de quem perdeu (se ainda estiver livre).
-- ═══════════════════════════════════════════════════════════════

-- ── 1) Prazo por rifa (null = sem prazo) ────────────────────────
alter table rifas add column if not exists prazo_pagar_h int;
alter table rifas drop constraint if exists rifas_prazo_pagar_h_chk;
alter table rifas add constraint rifas_prazo_pagar_h_chk check (prazo_pagar_h is null or prazo_pagar_h between 1 and 720);

-- ── 2) Libera vencidos só onde a rifa tem prazo ─────────────────
create or replace function rifa_liberar_vencidos(p_rifa uuid)
returns int language plpgsql security definer as $$
declare v_qtd int; v_h int;
begin
  select prazo_pagar_h into v_h from rifas where id = p_rifa;
  if v_h is null then return 0; end if;
  with v as (
    delete from rifa_numeros
     where rifa_id = p_rifa and not pago
       and coalesce(reservado_em, created_at) < now() - make_interval(hours => v_h)
     returning rifa_id, numero, nome, contato, coalesce(reservado_em, created_at) as reservado_em
  )
  insert into rifa_expirados (rifa_id, numero, nome, contato, reservado_em)
    select rifa_id, numero, nome, contato, reservado_em from v;
  get diagnostics v_qtd = row_count;
  return v_qtd;
end; $$;
grant execute on function rifa_liberar_vencidos(uuid) to authenticated;

-- ── 3) Link público: sem prazo, todo número escolhido aparece ocupado ──
create or replace function rifa_ocupados(p_slug text)
returns int[] language sql security definer stable as $$
  select coalesce(array_agg(n.numero order by n.numero), '{}')
  from rifa_numeros n join rifas r on r.id = n.rifa_id
  where r.slug = p_slug
    and (n.pago or r.prazo_pagar_h is null
         or coalesce(n.reservado_em, n.created_at) >= now() - make_interval(hours => r.prazo_pagar_h));
$$;
grant execute on function rifa_ocupados(text) to anon, authenticated;

-- ── 4) Página pública sabe o prazo (pra mostrar ou não o aviso) ──
create or replace function rifa_publica(p_slug text)
returns json language sql security definer stable as $$
  select json_build_object(
    'slug', slug, 'titulo', titulo, 'subtitulo', subtitulo, 'descricao', descricao,
    'total_numeros', total_numeros, 'valor_numero', valor_numero, 'valor_meta', valor_meta,
    'data_sorteio', data_sorteio, 'sorteio_em', sorteio_em, 'sorteio_status', sorteio_status,
    'sorteados', (select coalesce(jsonb_agg(e - 'contato'), '[]'::jsonb)
                    from jsonb_array_elements(coalesce(sorteados, '[]'::jsonb)) e),
    'whatsapp', whatsapp, 'premios', coalesce(premios, '[]'::jsonb),
    'pix_chave', pix_chave, 'pix_nome', pix_nome, 'pix_cidade', pix_cidade, 'pix_modo', pix_modo,
    'prazo_pagar_h', prazo_pagar_h,
    'ativo', ativo
  )
  from rifas where slug = p_slug and ativo = true;
$$;
grant execute on function rifa_publica(text) to anon, authenticated;

-- ── 5) Devolver o número de quem perdeu (só o dono; só se estiver livre) ──
create or replace function rifa_devolver_expirado(p_id uuid)
returns json language plpgsql security definer as $$
declare e rifa_expirados%rowtype;
begin
  select x.* into e from rifa_expirados x join rifas r on r.id = x.rifa_id
   where x.id = p_id and r.owner_id = auth.uid();
  if e.id is null then raise exception 'Não encontrei esse número'; end if;
  begin
    insert into rifa_numeros (rifa_id, numero, nome, contato, reservado_em)
      values (e.rifa_id, e.numero, e.nome, e.contato, now());
  exception when unique_violation then
    raise exception 'O número % já foi escolhido por outra pessoa.', e.numero;
  end;
  delete from rifa_expirados where id = e.id;
  return json_build_object('ok', true, 'numero', e.numero);
end; $$;
grant execute on function rifa_devolver_expirado(uuid) to authenticated;
