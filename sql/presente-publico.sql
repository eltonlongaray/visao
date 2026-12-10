-- ═══════════════════════════════════════════════════════════════
-- PÁGINA PÚBLICA DO PRESENTE (10/12/2026) — estilo-falcon.web.app/presente/XXXX
-- Quem deu o presente encaminha UM link; quem ganhou abre o cartão e agenda.
-- Devolve só o que está escrito no cartão (nomes como a profissional digitou,
-- serviço, mensagem, validade) + o necessário pra desenhar e agendar.
-- Nunca devolve WhatsApp, dono, nem outros cupons. Idempotente.
-- ═══════════════════════════════════════════════════════════════

-- === BLOCO 1: LER UM PRESENTE PELO CÓDIGO ===
create or replace function presente_publico(p_codigo text)
returns json language plpgsql security definer stable set search_path = public as $$
declare v_cod text; c record; a record; v_usos int;
begin
  v_cod := upper(trim(coalesce(p_codigo, '')));
  if v_cod = '' then return json_build_object('ok', false); end if;
  if v_cod not like 'PRESENTE-%' then v_cod := 'PRESENTE-' || v_cod; end if;
  select owner_id, codigo, limite, ciclo_inicio, servico_nome, validade, cliente_nome, de_nome, descricao, ativo
    into c from cupons where tipo = 'presente' and upper(codigo) = v_cod limit 1;
  if not found or not c.ativo then return json_build_object('ok', false); end if;
  select slug, titulo, ficha_cfg->'marca' as marca into a from agenda_config where user_id = c.owner_id limit 1;
  if a.slug is null then return json_build_object('ok', false); end if;
  v_usos := _cupom_usos(c.owner_id, c.codigo, c.ciclo_inicio);
  return json_build_object('ok', true, 'codigo', c.codigo, 'servico', c.servico_nome, 'validade', c.validade,
    'para', c.cliente_nome, 'de', c.de_nome, 'mensagem', c.descricao,
    'vencido', c.validade is not null and c.validade < current_date, 'usado', v_usos >= c.limite,
    'slug', a.slug, 'titulo', a.titulo, 'marca', coalesce(a.marca, '{}'::jsonb) - 'logo');
end; $$;
grant execute on function presente_publico(text) to anon, authenticated;
