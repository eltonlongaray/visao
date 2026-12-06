-- ═══════════════════════════════════════════════════════════════
-- FALCON · FAXINA AUTOMÁTICA POR TEMPO (Élton, 06/12/2026)
--
-- Antes: vídeo de desafio vencido e foto/arquivo do chat só eram apagados
-- quando o DONO abria a tela. Quem abandonava o app deixava tudo pesando.
-- Agora: todo dia, 04:10 de Brasília, o servidor apaga sozinho o que venceu.
--
-- O que sai:
--   • prova do desafio (vídeo/print): 7 dias depois do fim do desafio
--   • vídeo da prenda: 7 dias · foto/arquivo do chat: quando a mensagem vence
--   • arquivo solto (envio que não virou nada): depois de 2 dias
-- O que NUNCA entra: fotos do corpo, foto de perfil, depoimentos, fichas.
--
-- Quem apaga os arquivos: Edge Function "faxina" (Supabase) e o Worker
-- falcon-provas, rota /faxina (Cloudflare R2). Os dois só trabalham com a chave
-- guardada em faxina_config, que nasce aqui e não aparece em lugar nenhum.
-- Pode rodar de novo sem problema. O agendamento fica em faxina-agendar.sql.
-- ═══════════════════════════════════════════════════════════════

-- ─── BLOCO 1: CHAVE E REGISTRO (trancados: ninguém do app lê) ──
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_net with schema extensions;

create table if not exists public.faxina_config (
  id    int primary key default 1 check (id = 1),
  chave text not null default encode(extensions.gen_random_bytes(24), 'hex')
);
insert into public.faxina_config (id) values (1) on conflict (id) do nothing;

create table if not exists public.faxina_log (
  id       bigint generated always as identity primary key,
  quando   timestamptz not null default now(),
  onde     text not null,
  apagados int not null default 0,
  bytes    bigint not null default 0,
  erro     text
);

alter table public.faxina_config enable row level security;
alter table public.faxina_log    enable row level security;
revoke all on public.faxina_config, public.faxina_log from anon, authenticated;

-- ─── BLOCO 2: O QUE AINDA ESTÁ EM USO ──────────────────────────
create or replace function public.faxina_usados()
returns table (caminho text)
language sql stable security definer set search_path = public
as $$
  select x.c from public.desafio_checkins k
    cross join lateral (values (k.video_path), (k.print_path)) x(c)
   where x.c is not null and coalesce(k.video_expira_em, k.created_at + interval '1 year') > now()
  union
  select p.video_path from public.desafio_prendas p
   where p.video_path is not null and p.expira_em > now()
  union
  select x.c from public.chat_mensagens m
    cross join lateral (values (m.imagem_path), (m.arquivo_path), (m.prova_video), (m.prova_print)) x(c)
   where x.c is not null and m.expira_em > now();
$$;
revoke all on function public.faxina_usados() from public, anon, authenticated;

create or replace function public.faxina_chave_ok(p_chave text)
returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.faxina_config where chave = p_chave); $$;
revoke all on function public.faxina_chave_ok(text) from public, anon, authenticated;

-- ─── BLOCO 3: O QUE O WORKER E A FUNÇÃO PERGUNTAM ──────────────
-- Chave errada = erro (nunca uma lista vazia, que pareceria "nada em uso").
create or replace function public.faxina_em_uso(p_chave text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.faxina_chave_ok(p_chave) then raise exception 'chave' using errcode = '42501'; end if;
  return jsonb_build_object('ok', true,
    'caminhos', coalesce((select jsonb_agg(u.caminho) from public.faxina_usados() u), '[]'::jsonb));
end $$;

-- Arquivos do Supabase que já podem sair. Vídeo em partes: <caminho>.p2, .p3…
create or replace function public.faxina_vencidos(p_chave text)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.faxina_chave_ok(p_chave) then raise exception 'chave' using errcode = '42501'; end if;
  return jsonb_build_object('ok', true, 'arquivos', coalesce((
    select jsonb_agg(jsonb_build_object('balde', o.bucket_id, 'caminho', o.name,
             'bytes', coalesce((o.metadata->>'size')::bigint, 0)))
      from storage.objects o
     where o.bucket_id in ('desafio-provas', 'chat-fotos', 'chat-arquivos')
       and o.created_at < now() - interval '2 days'
       and not exists (select 1 from public.faxina_usados() u
                        where u.caminho = regexp_replace(o.name, '\.p[0-9]+$', ''))
  ), '[]'::jsonb));
end $$;

create or replace function public.faxina_registrar(p_chave text, p_onde text, p_apagados int, p_bytes bigint, p_erro text default null)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.faxina_chave_ok(p_chave) then raise exception 'chave' using errcode = '42501'; end if;
  insert into public.faxina_log (onde, apagados, bytes, erro)
  values (left(p_onde, 20), coalesce(p_apagados, 0), coalesce(p_bytes, 0), left(p_erro, 300));
  delete from public.faxina_log where quando < now() - interval '180 days';
end $$;

revoke all on function public.faxina_em_uso(text), public.faxina_vencidos(text),
  public.faxina_registrar(text, text, int, bigint, text) from public;
grant execute on function public.faxina_em_uso(text), public.faxina_vencidos(text),
  public.faxina_registrar(text, text, int, bigint, text) to anon, authenticated, service_role;

-- ─── BLOCO 4: A RODADA (chamada pelo agendamento) ──────────────
-- p_simular = true: só conta o que sairia, não apaga nada.
create or replace function public.faxina_rodar(p_simular boolean default false)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  k text := (select chave from public.faxina_config where id = 1);
  h jsonb := jsonb_build_object('Content-Type', 'application/json', 'x-faxina', k);
  b jsonb := jsonb_build_object('simular', p_simular);
begin
  if not p_simular then perform public.limpar_chat_expirado(); end if;
  perform net.http_post(url := 'https://snbxaudykjpqqgocgaoz.supabase.co/functions/v1/faxina',
                        body := b, headers := h, timeout_milliseconds := 60000);
  perform net.http_post(url := 'https://falcon-provas.eltonvisao.workers.dev/faxina',
                        body := b, headers := h, timeout_milliseconds := 60000);
end $$;
revoke all on function public.faxina_rodar(boolean) from public, anon, authenticated;

notify pgrst, 'reload schema';
