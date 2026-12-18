// ─── ÍNDICE ──────────────────────────────────────────────────
// FALCON · Edge Function "excluir-conta" (18/12/2026)
// Apaga a conta de quem está logado, por inteiro (LGPD Art. 18, VI): arquivos,
// autorizações do Google/Meta/Mercado Pago, registros e o próprio login.
//   BLOCO 1: config · BLOCO 2: arquivos · BLOCO 3: autorizações
//   BLOCO 4: registros sem ligação com o login · BLOCO 5: handler
// A ordem importa: o login sai POR ÚLTIMO. Se algo falhar antes, a conta
// continua existindo e a pessoa pode tentar de novo.
// Apagar o login leva junto toda tabela com "on delete cascade" em auth.users.
// Tabela nova com dado da pessoa: criar com esse cascade, ou pôr no BLOCO 4.
// Criar no painel com "Verify JWT" DESLIGADO (quem confere o login é o código).
// Não precisa de secret: usa os que o Supabase já entrega pra toda função.
// ─────────────────────────────────────────────────────────────
import { createClient } from 'npm:@supabase/supabase-js@2';

// === BLOCO 1: CONFIG ===
const URL_SB = Deno.env.get('SUPABASE_URL')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const sb = createClient(URL_SB, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const PROVAS = 'https://falcon-provas.eltonvisao.workers.dev';
const PUSH = 'https://visao-push-worker.eltonvisao.workers.dev';
const BALDES = ['avatares', 'corpo-fotos', 'chat-fotos', 'chat-arquivos', 'desafio-provas'];
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const exigir = (onde: string, error: { message: string } | null) => { if (error) throw new Error(`${onde}: ${error.message}`); };

// === BLOCO 2: ARQUIVOS ===
async function apagarNaCloudflare(auth: string) {
  for (const [onde, url] of [['vídeos e fotos', `${PROVAS}/conta`], ['avisos', `${PUSH}/conta`]]) {
    const r = await fetch(url, { method: 'DELETE', headers: { Authorization: auth } });
    const j = await r.json().catch(() => null);
    if (!r.ok || j?.ok !== true) throw new Error(`${onde}: ${r.status}`);
  }
}

// Baldes antigos do Supabase: pasta <uid>/, às vezes com uma subpasta
async function apagarNoSupabase(uid: string) {
  for (const balde of BALDES) {
    for (let volta = 0; volta < 50; volta++) {
      const { data, error } = await sb.storage.from(balde).list(uid, { limit: 100 });
      exigir(balde, error);
      if (!data?.length) break;
      const nomes: string[] = [];
      for (const a of data) {
        if (a.id) { nomes.push(`${uid}/${a.name}`); continue; }
        const { data: dentro, error: e2 } = await sb.storage.from(balde).list(`${uid}/${a.name}`, { limit: 1000 });
        exigir(balde, e2);
        (dentro || []).forEach(d => nomes.push(`${uid}/${a.name}/${d.name}`));
      }
      if (!nomes.length) break;
      const { error: e3 } = await sb.storage.from(balde).remove(nomes);
      exigir(balde, e3);
    }
  }
}

// === BLOCO 3: AUTORIZAÇÕES ===
// Avisa o Google e a Meta. Se não responderem (ou já estiver vencida), segue: o
// acesso guardado aqui some do mesmo jeito junto com a conta.
async function soltarConexoes(uid: string) {
  const [ads, drive] = await Promise.all([
    sb.from('ads_contas').select('provedor, token').eq('user_id', uid),
    sb.from('drive_contas').select('refresh_token').eq('user_id', uid),
  ]);
  exigir('ads_contas', ads.error); exigir('drive_contas', drive.error);
  const pedir = (url: string, metodo: string) => fetch(url, { method: metodo, signal: AbortSignal.timeout(8000) }).catch(() => null);
  const google = (t: string) => pedir(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(t)}`, 'POST');
  await Promise.all([
    ...(drive.data || []).filter(l => l.refresh_token).map(l => google(l.refresh_token)),
    ...(ads.data || []).filter(l => l.token).map(l => l.provedor === 'google' ? google(l.token)
      : pedir(`https://graph.facebook.com/v26.0/me/permissions?access_token=${encodeURIComponent(l.token)}`, 'DELETE')),
  ]);
}

// === BLOCO 4: REGISTROS SEM LIGAÇÃO COM O LOGIN ===
const SOLTAS: [string, string][] = [
  ['mp_contas', 'user_id'], ['mp_oauth_state', 'user_id'], ['mentoria_leads', 'owner_id'], ['rifas', 'owner_id'],
  ['prenda_sugestao_votos', 'user_id'], ['prenda_sugestoes', 'user_id'],
  ['desafio_proposta_votos', 'user_id'], ['desafio_propostas', 'autor_id'], ['desafio_prendas', 'user_id'],
  ['desafio_checkins', 'user_id'], ['desafio_interesse', 'user_id'], ['desafio_saidas', 'user_id'], ['desafio_participantes', 'user_id'],
];
async function apagarRegistros(uid: string) {
  const { data: agenda, error: eA } = await sb.from('agenda_config').select('slug').eq('user_id', uid).maybeSingle();
  exigir('agenda_config', eA);
  if (agenda?.slug) {
    for (const t of ['triagem_passos', 'campanha_mudancas']) exigir(t, (await sb.from(t).delete().eq('slug', agenda.slug)).error);
  }
  for (const [tabela, coluna] of SOLTAS) exigir(tabela, (await sb.from(tabela).delete().eq(coluna, uid)).error);

  // Desafio que a pessoa criou: com mais gente dentro, continua pros outros, sem o autor
  const { data: meus, error: eD } = await sb.from('desafios').select('id').eq('author_id', uid);
  exigir('desafios', eD);
  for (const d of meus || []) {
    const { count, error } = await sb.from('desafio_participantes').select('id', { count: 'exact', head: true }).eq('desafio_id', d.id);
    exigir('desafios', error);
    exigir('desafios', (count ? await sb.from('desafios').update({ author_id: null }).eq('id', d.id)
      : await sb.from('desafios').delete().eq('id', d.id)).error);
  }
  exigir('campanha_mudancas', (await sb.from('campanha_mudancas').update({ criado_por: null }).eq('criado_por', uid)).error);

  // Agendas de outras pessoas que autorizavam esta conta como agência
  const { data: outras, error: eO } = await sb.from('agenda_config').select('user_id, agencia_ids').contains('agencia_ids', [uid]);
  exigir('agencia', eO);
  for (const o of outras || []) {
    exigir('agencia', (await sb.from('agenda_config').update({ agencia_ids: (o.agencia_ids as string[]).filter(x => x !== uid) }).eq('user_id', o.user_id)).error);
  }
}

// === BLOCO 5: HANDLER ===
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, erro: 'método' }, 405);
  const auth = req.headers.get('Authorization') || '';
  const jwt = auth.replace(/^Bearer\s+/i, '');
  const { data: quem } = jwt ? await createClient(URL_SB, ANON, { auth: { persistSession: false } }).auth.getUser(jwt) : { data: { user: null } };
  const uid = quem?.user?.id;   // só a própria conta: o id nunca vem no pedido
  if (!uid) return json({ ok: false, erro: 'Faça login primeiro' }, 401);
  const { confirmar } = await req.json().catch(() => ({}));
  if (confirmar !== 'EXCLUIR') return json({ ok: false, erro: 'Falta confirmar' }, 400);

  try {
    const { data: perfil, error } = await sb.from('profiles').select('is_admin').eq('user_id', uid).maybeSingle();
    exigir('profiles', error);
    if (perfil?.is_admin) return json({ ok: false, erro: 'A conta do administrador não pode ser excluída por aqui.' }, 403);
    await apagarNaCloudflare(auth);
    await apagarNoSupabase(uid);
    await soltarConexoes(uid);
    await apagarRegistros(uid);
    exigir('login', (await sb.auth.admin.deleteUser(uid)).error);
    return json({ ok: true });
  } catch (e) {
    console.error('[excluir-conta]', (e as Error).message);   // só o nome da etapa, sem dado da pessoa
    return json({ ok: false, erro: 'Não deu pra apagar tudo agora. Sua conta continua aqui: tente de novo em alguns minutos.' }, 500);
  }
});
