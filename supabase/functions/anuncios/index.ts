// ═══════════════════════════════════════════════════════════════
// FALCON ANÚNCIOS — Edge Function (Supabase / Deno), nome: anuncios
// Conecta as contas de anúncio da pessoa (Google Ads e Meta Ads) e mostra os
// resultados dentro do Falcon (Élton, 05/12/2026). Fase 1 = SÓ LER: gasto,
// alcance, cliques e contatos. Criar anúncio é a Fase 2.
//
// Ações (POST com o JWT do Supabase, body.acao):
//   iniciar     → { provedor } devolve a URL do Google/Meta pra pessoa autorizar
//   callback    → { state, code } vindos da página anuncios.html (sem JWT: o
//                 state prova quem é) → guarda o acesso e a lista de contas
//   status      → { google: {conectado, contas}, meta: {conectado, contas, expira_em} }
//   geral       → { periodo } TODAS as campanhas numa lista só (06/12): as das contas que a
//                 pessoa conectou + as que a agência dela roda pra ela (só as dela)
//   textos      → { conta_id, campanha_id } o que está escrito no anúncio do Google e as buscas bloqueadas
//   dono        → { provedor, conta_id, campanha_id, cliente_id, fonte_id } de quem é
//   resumo      → { provedor, periodo } por conta (app antigo, v1005 a v1007)
//   desconectar → { provedor, conexao } revoga a autorização e apaga
//
// Segredos (Edge Functions → Secrets): GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
// (os mesmos do Drive), META_APP_SECRET. Criar no painel SEM "Verify JWT"
// (a página de volta chama sem JWT; as ações conferem o JWT aqui dentro).
// Tabelas: sql/anuncios.sql + sql/anuncios-2.sql (ads_contas, ads_oauth_state, ads_donos — trancadas pro app).
// ═══════════════════════════════════════════════════════════════
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// === BLOCO 1: CONFIGURAÇÃO ===
const G_ID = Deno.env.get('GOOGLE_CLIENT_ID') || '';
const G_SECRET = Deno.env.get('GOOGLE_CLIENT_SECRET') || '';
const META_SECRET = Deno.env.get('META_APP_SECRET') || '';
const SB_URL = Deno.env.get('SUPABASE_URL') || '';
const SB_SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const SB_ANON = Deno.env.get('SUPABASE_ANON_KEY') || '';

const META_APP_ID = '1306683544977552';          // app "Estilo Falcon" (público)
const META_CONFIG_ID = Deno.env.get('META_CONFIG_ID') || '1699698631795464';   // Login do Facebook para Empresas (não é segredo)
const META_V = 'v26.0';                          // Graph/Marketing API (jul/2026)
const GADS_V = 'v26';                            // Google Ads API (out/2026)
const ESCOPO_GOOGLE = 'https://www.googleapis.com/auth/adwords';

const APP_URL = 'https://estilo-falcon.web.app';
const REDIRECT = `${APP_URL}/anuncios.html`;     // Google e Meta voltam pra cá
const MAX_CONTAS = 25;                           // por conexão

const sb = createClient(SB_URL, SB_SERVICE);

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

type Provedor = 'google' | 'meta';
type Conta = { id: string; nome: string; moeda: string; via?: string };
type Linha = { user_id: string; provedor: Provedor; conexao: string; nome: string | null; token: string; contas: Conta[]; expira_em: string | null };
type Campanha = { provedor: Provedor; conta_id: string; conta_nome: string; moeda: string; id: string; nome: string; ativa: boolean | null;
  gasto: number; impressoes: number; alcance: number | null; cliques: number; conversas: number; cadastros: number; conversoes: number; onde: any[]; ate?: string };
const ZERO = { gasto: 0, impressoes: 0, cliques: 0, conversas: 0, cadastros: 0, conversoes: 0 };
const ehProvedor = (p: unknown): p is Provedor => p === 'google' || p === 'meta';

// Períodos: o nome no app → o nome em cada rede
const PERIODOS: Record<string, { google: string; meta: string }> = {
  hoje: { google: 'TODAY', meta: 'today' },
  '7d': { google: 'LAST_7_DAYS', meta: 'last_7d' },
  mes: { google: 'THIS_MONTH', meta: 'this_month' },
  mes_passado: { google: 'LAST_MONTH', meta: 'last_month' },
  '30d': { google: 'LAST_30_DAYS', meta: 'last_30d' },
};

// Roda em lotes pra não estourar o tempo nem o limite das redes
async function emLotes<T, R>(itens: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < itens.length; i += n) out.push(...await Promise.all(itens.slice(i, i + n).map(fn)));
  return out;
}

// === BLOCO 2: QUEM CHAMOU (JWT do Supabase) ===
async function uidDoReq(req: Request): Promise<string | null> {
  try {
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    if (!jwt) return null;
    const sbA = createClient(SB_URL, SB_ANON, { global: { headers: { Authorization: `Bearer ${jwt}` } } });
    const { data } = await sbA.auth.getUser();
    return data?.user?.id || null;
  } catch { return null; }
}

// === BLOCO 3: GOOGLE ADS ===
async function tokenGoogle(params: Record<string, string>) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: G_ID, client_secret: G_SECRET, ...params }),
  });
  return { ok: r.ok, data: await r.json().catch(() => ({})) };
}

// Chamada à API do Google Ads (sem developer token: desde 09/09/2026 o acesso é do projeto)
// `via`: conta de administrador (MCC) por onde a pessoa chega nessa conta
async function gads(token: string, path: string, body?: unknown, via?: string) {
  const r = await fetch(`https://googleads.googleapis.com/${GADS_V}/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(via ? { 'login-customer-id': via } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const det = j?.error?.details?.[0]?.errors?.[0];
    const codigo = det?.errorCode ? Object.values(det.errorCode)[0] : j?.error?.status;
    throw new Error(String(codigo || det?.message || j?.error?.message || `google ${r.status}`).slice(0, 120));
  }
  return j;
}

// Lista as contas de anúncio que a pessoa acessa: as diretas e as que ficam dentro de uma conta
// de administrador. Sem nenhuma, `motivo` diz por quê (aparece em Contas conectadas).
async function contasGoogle(token: string): Promise<{ contas: Conta[]; motivo: string }> {
  let nomes: string[] = [];
  try { nomes = (await gads(token, 'customers:listAccessibleCustomers')).resourceNames || []; }
  catch (e) { if ((e as Error).message !== 'NOT_ADS_USER') throw e; }
  if (!nomes.length) return { contas: [], motivo: 'Esse e-mail não tem conta no Google Ads. Conecte com o e-mail que entra no Google Ads.' };
  const contas = new Map<string, Conta>(), admins: string[] = [];
  let erro = '';
  for (const rn of nomes.slice(0, 25)) {
    const id = String(rn).split('/')[1];
    try {
      const j = await gads(token, `customers/${id}/googleAds:search`, {
        query: 'SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.manager, customer.status FROM customer',
      });
      const c = j?.results?.[0]?.customer;
      if (!c || c.status !== 'ENABLED') continue;
      if (c.manager) admins.push(id);
      else contas.set(id, { id, nome: c.descriptiveName || `Conta ${id}`, moeda: c.currencyCode || 'BRL' });
    } catch (e) { const m = (e as Error).message; if (m !== 'CUSTOMER_NOT_ENABLED') erro = m; }
  }
  for (const adm of admins) {
    try {
      const j = await gads(token, `customers/${adm}/googleAds:search`, {
        query: `SELECT customer_client.id, customer_client.descriptive_name, customer_client.currency_code FROM customer_client
                WHERE customer_client.manager = FALSE AND customer_client.status = 'ENABLED'`,
      }, adm);
      for (const x of j.results || []) {
        const c = x.customerClient, id = String(c?.id || '');
        if (id && !contas.has(id)) contas.set(id, { id, nome: c.descriptiveName || `Conta ${id}`, moeda: c.currencyCode || 'BRL', via: adm });
      }
    } catch (e) { erro = (e as Error).message; }
  }
  const lista = [...contas.values()].slice(0, MAX_CONTAS);
  if (erro) console.error('[anuncios] contas google', erro);
  return { contas: lista, motivo: lista.length ? '' : erro ? `O Google não deixou ler as contas (${erro}).`
    : admins.length ? 'A conta de administrador desse e-mail não tem nenhuma conta de anúncio ativa dentro.' : 'As contas do Google Ads desse e-mail estão canceladas.' };
}

async function resumoGoogle(token: string, contas: { id: string; nome: string; moeda: string }[], periodo: string) {
  const durante = PERIODOS[periodo]?.google || 'THIS_MONTH';
  const out = [];
  for (const c of contas) {
    try {
      const j = await gads(token, `customers/${c.id}/googleAds:search`, {
        query: `SELECT campaign.id, campaign.name, campaign.status, metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions
                FROM campaign WHERE segments.date DURING ${durante} AND metrics.impressions > 0
                ORDER BY metrics.cost_micros DESC LIMIT 20`,
      }, (c as Conta).via);
      const campanhas = (j.results || []).map((r: any) => ({
        id: String(r.campaign?.id || ''),
        nome: r.campaign?.name || 'Campanha',
        ativa: r.campaign?.status === 'ENABLED',
        gasto: Number(r.metrics?.costMicros || 0) / 1e6,
        impressoes: Number(r.metrics?.impressions || 0),
        cliques: Number(r.metrics?.clicks || 0),
        conversoes: Number(r.metrics?.conversions || 0),
      }));
      const soma = (k: string) => campanhas.reduce((s: number, x: any) => s + (x[k] || 0), 0);
      out.push({ ...c, gasto: soma('gasto'), impressoes: soma('impressoes'), alcance: null,
        cliques: soma('cliques'), conversoes: soma('conversoes'), campanhas });
    } catch (e) {
      out.push({ ...c, erro: (e as Error).message });
    }
  }
  return out;
}

// === BLOCO 4: META ADS ===
// appsecret_proof: prova que a chamada vem do NOSSO servidor (recomendado pela Meta)
async function prova(token: string) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(META_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(token));
  return [...new Uint8Array(s)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

class MetaExpirou extends Error {}

async function graph(token: string, path: string, params: Record<string, string> = {}, method = 'GET') {
  const q = new URLSearchParams({ ...params, access_token: token, appsecret_proof: await prova(token) });
  const r = await fetch(`https://graph.facebook.com/${META_V}/${path}?${q}`, { method });
  const j = await r.json().catch(() => ({}));
  if (j?.error) {
    if (j.error.code === 190) throw new MetaExpirou('expirou');
    throw new Error(String(j.error.error_user_msg || j.error.message || `meta ${r.status}`).slice(0, 160));
  }
  return j;
}

async function tokenMeta(params: Record<string, string>) {
  const q = new URLSearchParams({ client_id: META_APP_ID, client_secret: META_SECRET, ...params });
  const r = await fetch(`https://graph.facebook.com/${META_V}/oauth/access_token?${q}`);
  return { ok: r.ok, data: await r.json().catch(() => ({})) };
}

const META_EM_USO = new Set([1, 3, 8, 9]);   // ativa, com pagamento pendente ou em prazo extra
async function contasMeta(token: string): Promise<{ contas: Conta[]; motivo: string }> {
  const todas = (await graph(token, 'me/adaccounts', { fields: 'name,account_id,currency,account_status', limit: '50' })).data || [];
  const contas = todas.filter((a: any) => META_EM_USO.has(a.account_status)).slice(0, MAX_CONTAS)
    .map((a: any) => ({ id: String(a.account_id), nome: a.name || `Conta ${a.account_id}`, moeda: a.currency || 'BRL' }));
  const nomes = todas.map((a: any) => a.name || a.account_id).slice(0, 3).join(', ');
  return { contas, motivo: contas.length ? '' : todas.length ? `A Meta diz que está desativada ou fechada: ${nomes}.` : 'Nenhuma conta de anúncio foi liberada nesse portfólio.' };
}

// Contatos: conversas iniciadas no WhatsApp/Direct/Messenger + cadastros (formulário)
function contatosDe(actions: any[] = []) {
  const v = (t: string) => Number(actions.find((a) => a.action_type === t)?.value || 0);
  return { conversas: v('onsite_conversion.messaging_conversation_started_7d'), cadastros: v('lead') };
}

async function resumoMeta(token: string, contas: { id: string; nome: string; moeda: string }[], periodo: string) {
  const preset = PERIODOS[periodo]?.meta || 'this_month';
  const campos = 'spend,impressions,reach,clicks,actions';
  const out = [];
  for (const c of contas) {
    try {
      const [tot, camp, plat] = await Promise.all([
        graph(token, `act_${c.id}/insights`, { level: 'account', date_preset: preset, fields: campos }),
        graph(token, `act_${c.id}/insights`, { level: 'campaign', date_preset: preset, fields: `campaign_id,campaign_name,${campos}`, limit: '20', sort: 'spend_descending' }),
        // Onde o anúncio apareceu: Instagram, Facebook, WhatsApp, Messenger… (Élton, 05/12)
        graph(token, `act_${c.id}/insights`, { level: 'account', date_preset: preset, fields: 'spend,impressions,clicks,actions', breakdowns: 'publisher_platform' })
          .catch(() => ({ data: [] })),
      ]);
      const t = tot.data?.[0] || {};
      out.push({
        ...c,
        gasto: Number(t.spend || 0), impressoes: Number(t.impressions || 0), alcance: Number(t.reach || 0),
        cliques: Number(t.clicks || 0), ...contatosDe(t.actions),
        onde: (plat.data || []).map((x: any) => ({
          plataforma: String(x.publisher_platform || ''), gasto: Number(x.spend || 0),
          impressoes: Number(x.impressions || 0), cliques: Number(x.clicks || 0), ...contatosDe(x.actions),
        })).filter((x: any) => x.gasto > 0 || x.impressoes > 0).sort((a: any, b: any) => b.gasto - a.gasto),
        campanhas: (camp.data || []).map((x: any) => ({
          id: String(x.campaign_id || ''), nome: x.campaign_name || 'Campanha',
          gasto: Number(x.spend || 0), impressoes: Number(x.impressions || 0), alcance: Number(x.reach || 0),
          cliques: Number(x.clicks || 0), ...contatosDe(x.actions),
        })),
      });
    } catch (e) {
      if (e instanceof MetaExpirou) throw e;
      out.push({ ...c, erro: (e as Error).message });
    }
  }
  return out;
}

// === BLOCO 5: FECHA A CONEXÃO (volta do Google/Meta) ===
// Devolve 'ok' | 'erro' | 'cancelou' | 'sem_permissao'
async function concluir(state: string, code: string): Promise<string> {
  if (!state) return 'erro';
  const { data: st } = await sb.from('ads_oauth_state').select('user_id, provedor, created_at').eq('state', state).maybeSingle();
  await sb.from('ads_oauth_state').delete().eq('state', state);
  if (!st || Date.now() - new Date(st.created_at).getTime() > 15 * 60_000) return 'erro';
  if (!code) return 'cancelou';

  let token = '', expira: string | null = null, contas: Conta[] = [], conexao = '', nome: string | null = null;
  if (st.provedor === 'google') {
    const { ok, data } = await tokenGoogle({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT });
    if (!ok || !data.refresh_token || !data.access_token) return 'erro';
    if (!String(data.scope || '').includes(ESCOPO_GOOGLE)) return 'sem_permissao';
    token = data.refresh_token;
    try { contas = (await contasGoogle(data.access_token)).contas; } catch (e) { console.error('[anuncios] contas google', (e as Error).message); }
  } else {
    const a = await tokenMeta({ redirect_uri: REDIRECT, code });
    if (!a.ok || !a.data.access_token) return 'erro';
    token = a.data.access_token;
    let seg = Number(a.data.expires_in || 0);
    // Acesso do portfólio (usuário do sistema): não vence, se a configuração estiver em "Nunca".
    // Só troca pelo token de 60 dias quando for um token de pessoa.
    conexao = String((await graph(token, 'me', { fields: 'client_business_id' }).catch(() => ({})))?.client_business_id || '');
    if (conexao) {
      nome = String((await graph(token, conexao, { fields: 'name' }).catch(() => ({})))?.name || '').slice(0, 120) || null;
    } else {
      const b = await tokenMeta({ grant_type: 'fb_exchange_token', fb_exchange_token: token });
      if (b.ok && b.data.access_token) { token = b.data.access_token; seg = Number(b.data.expires_in || seg); }
    }
    expira = seg ? new Date(Date.now() + seg * 1000).toISOString() : null;
    try { contas = (await contasMeta(token)).contas; } catch (e) { console.error('[anuncios] contas meta', (e as Error).message); }
  }
  const { error } = await sb.from('ads_contas').upsert({
    user_id: st.user_id, provedor: st.provedor, conexao, nome, token, expira_em: expira, contas,
    atualizado_em: new Date().toISOString(),
  }, { onConflict: 'user_id,provedor,conexao' });
  if (error) { console.error('[anuncios] gravar', error.message); return 'erro'; }
  // A conexão antiga (de antes de separar por portfólio) sai quando a nova já cobre as contas dela
  if (conexao && contas.length) {
    const { data: velha } = await sb.from('ads_contas').select('contas').eq('user_id', st.user_id).eq('provedor', 'meta').eq('conexao', '').maybeSingle();
    const ids = new Set(contas.map((c) => c.id));
    if (velha && (velha.contas || []).every((c: Conta) => ids.has(c.id))) {
      await sb.from('ads_contas').delete().eq('user_id', st.user_id).eq('provedor', 'meta').eq('conexao', '');
    }
  }
  return 'ok';
}

// === BLOCO 6: AÇÕES ===
async function iniciar(uid: string, provedor: Provedor) {
  if (provedor === 'meta' && (!META_SECRET || !META_CONFIG_ID)) return json({ ok: false, erro: 'A conexão com a Meta ainda está sendo preparada.' });
  const state = crypto.randomUUID() + crypto.randomUUID().replace(/-/g, '');
  await sb.from('ads_oauth_state').delete().lt('created_at', new Date(Date.now() - 3600_000).toISOString());
  const { error } = await sb.from('ads_oauth_state').insert({ state, user_id: uid, provedor });
  if (error) return json({ ok: false, erro: 'Não deu pra começar' }, 500);
  if (provedor === 'google') {
    const q = new URLSearchParams({
      client_id: G_ID, redirect_uri: REDIRECT, response_type: 'code', scope: ESCOPO_GOOGLE,
      access_type: 'offline', prompt: 'consent', state,
    });
    return json({ ok: true, url: `https://accounts.google.com/o/oauth2/v2/auth?${q}` });
  }
  const q = new URLSearchParams({
    client_id: META_APP_ID, redirect_uri: REDIRECT, state, config_id: META_CONFIG_ID,
    response_type: 'code', override_default_response_type: 'true',
  });
  return json({ ok: true, url: `https://www.facebook.com/${META_V}/dialog/oauth?${q}` });
}

async function status(uid: string) {
  const { data } = await sb.from('ads_contas').select('provedor, conexao, nome, contas, expira_em').eq('user_id', uid).order('criado_em');
  const de = (p: Provedor) => {
    const l = (data || []).filter((x: any) => x.provedor === p), ok = l.filter((x: any) => !venceu(x));
    if (!l.length) return { conectado: false };
    if (!ok.length) return { conectado: false, expirou: true };
    return { conectado: true, contas: ok.flatMap((x: any) => x.contas || []), expira_em: ok[0].expira_em };
  };
  return json({ ok: true, google: de('google'), meta: de('meta'), meta_pronta: !!(META_SECRET && META_CONFIG_ID) });
}

// App antigo (v1005 a v1007): por conta, uma rede de cada vez. Pode sair quando todos atualizarem.
async function resumo(uid: string, provedor: Provedor, periodo: string) {
  const linhas = (await conexoesDe(uid)).filter((x) => x.provedor === provedor);
  if (!linhas.length) return json({ ok: true, conectado: false });
  const out: any[] = [];
  let vivas = 0;
  for (const l of linhas) {
    const a = await acessoDe(l);
    if (!a) continue;
    try {
      const contas = provedor === 'google' ? await resumoGoogle(a.token, a.contas, periodo) : await resumoMeta(a.token, a.contas, periodo);
      vivas++; out.push(...contas);
    } catch (e) { if (e instanceof MetaExpirou) await marcarVencida(l); else throw e; }
  }
  if (!vivas) return json({ ok: true, conectado: false, expirou: true });
  return json({ ok: true, conectado: true, periodo, contas: [...new Map(out.map((c) => [c.id, c])).values()] });
}

async function desconectar(uid: string, provedor: Provedor, conexao: string | null) {
  let q = sb.from('ads_contas').select('token, conexao').eq('user_id', uid).eq('provedor', provedor);
  if (conexao !== null) q = q.eq('conexao', conexao);
  const { data } = await q;
  for (const l of data || []) {
    if (provedor === 'google') {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(l.token)}`, { method: 'POST' }).catch(() => {});
    } else {
      await graph(l.token, 'me/permissions', {}, 'DELETE').catch(() => {});
    }
    await sb.from('ads_contas').delete().eq('user_id', uid).eq('provedor', provedor).eq('conexao', l.conexao);
  }
  return json({ ok: true });
}

// === BLOCO 7: TODAS AS CAMPANHAS NUMA LISTA SÓ (06/12) ===
const venceu = (l: { expira_em?: string | null }) => !!l.expira_em && new Date(l.expira_em).getTime() < Date.now();

async function conexoesDe(uid: string): Promise<Linha[]> {
  const { data, error } = await sb.from('ads_contas').select('user_id, provedor, conexao, nome, token, contas, expira_em')
    .eq('user_id', uid).order('conexao', { ascending: false });   // as com portfólio antes da antiga ('')
  if (error) throw new Error(error.message);
  return (data || []) as Linha[];
}
const daLinha = (q: any, l: Linha) => q.eq('user_id', l.user_id).eq('provedor', l.provedor).eq('conexao', l.conexao);
const marcarVencida = (l: Linha) => daLinha(sb.from('ads_contas').update({ expira_em: new Date(Date.now() - 1000).toISOString() }), l);

// Token pronto pra usar + contas (confere de novo se conectou sem nenhuma). null = venceu/revogada
async function acessoDe(l: Linha): Promise<{ token: string; contas: Conta[]; motivo: string } | null> {
  if (venceu(l)) return null;
  let token = l.token, contas = l.contas || [], motivo = '';
  if (l.provedor === 'google') {
    const { ok, data } = await tokenGoogle({ grant_type: 'refresh_token', refresh_token: l.token });
    if (!ok || !data.access_token) {
      if (data?.error === 'invalid_grant') { await marcarVencida(l); return null; }
      throw new Error('google fora do ar');
    }
    token = data.access_token;
  }
  if (!contas.length) {
    try { ({ contas, motivo } = await (l.provedor === 'google' ? contasGoogle(token) : contasMeta(token))); }
    catch (e) {
      if (e instanceof MetaExpirou) { await marcarVencida(l); return null; }
      motivo = `${l.provedor === 'google' ? 'O Google' : 'A Meta'} não deixou ler as contas (${(e as Error).message}).`;
    }
    if (contas.length) await daLinha(sb.from('ads_contas').update({ contas }), l);
  }
  return { token, contas, motivo };
}

// Campanhas de uma conta da Meta: as que rodaram no período + as ligadas agora
async function campanhasMeta(token: string, c: Conta, periodo: string): Promise<Campanha[]> {
  const preset = PERIODOS[periodo]?.meta || 'this_month';
  const campos = 'campaign_id,campaign_name,spend,impressions,reach,clicks,actions';
  const [ins, plat, ligadas] = await Promise.all([
    graph(token, `act_${c.id}/insights`, { level: 'campaign', date_preset: preset, fields: campos, limit: '100', sort: 'spend_descending' }),
    graph(token, `act_${c.id}/insights`, { level: 'campaign', date_preset: preset, fields: 'campaign_id,spend,impressions,clicks,actions', breakdowns: 'publisher_platform', limit: '300' })
      .catch((e) => { if (e instanceof MetaExpirou) throw e; return { data: [] }; }),
    graph(token, `act_${c.id}/campaigns`, { fields: 'id,name', effective_status: '["ACTIVE"]', limit: '100' })
      .catch((e) => { if (e instanceof MetaExpirou) throw e; return { data: [] }; }),
  ]);
  const ativas = new Set((ligadas.data || []).map((x: any) => String(x.id)));
  const base = { provedor: 'meta' as Provedor, conta_id: c.id, conta_nome: c.nome, moeda: c.moeda };
  const lista: Campanha[] = (ins.data || []).map((x: any) => ({
    ...base, id: String(x.campaign_id || ''), nome: x.campaign_name || 'Campanha', ativa: ativas.has(String(x.campaign_id)),
    gasto: Number(x.spend || 0), impressoes: Number(x.impressions || 0), alcance: Number(x.reach || 0), cliques: Number(x.clicks || 0),
    ...contatosDe(x.actions), conversoes: 0,
    onde: (plat.data || []).filter((p: any) => p.campaign_id === x.campaign_id).map((p: any) => ({
      plataforma: String(p.publisher_platform || ''), gasto: Number(p.spend || 0), impressoes: Number(p.impressions || 0),
      cliques: Number(p.clicks || 0), ...contatosDe(p.actions),
    })).filter((p: any) => p.gasto > 0 || p.impressoes > 0),
  }));
  const ja = new Set(lista.map((x) => x.id));
  for (const x of ligadas.data || []) {
    if (!ja.has(String(x.id))) lista.push({ ...base, id: String(x.id), nome: x.name || 'Campanha', ativa: true, ...ZERO, alcance: 0, onde: [] });
  }
  return lista;
}

async function campanhasGoogle(token: string, c: Conta, periodo: string): Promise<Campanha[]> {
  const j = await gads(token, `customers/${c.id}/googleAds:search`, {
    query: `SELECT campaign.id, campaign.name, campaign.status, metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions
            FROM campaign WHERE segments.date DURING ${PERIODOS[periodo]?.google || 'THIS_MONTH'}
            ORDER BY metrics.cost_micros DESC LIMIT 100`,
  }, c.via);
  return (j.results || []).map((r: any) => ({
    provedor: 'google' as Provedor, conta_id: c.id, conta_nome: c.nome, moeda: c.moeda,
    id: String(r.campaign?.id || ''), nome: r.campaign?.name || 'Campanha', ativa: r.campaign?.status === 'ENABLED',
    gasto: Number(r.metrics?.costMicros || 0) / 1e6, impressoes: Number(r.metrics?.impressions || 0), alcance: null,
    cliques: Number(r.metrics?.clicks || 0), conversas: 0, cadastros: 0, conversoes: Number(r.metrics?.conversions || 0), onde: [],
  })).filter((x: Campanha) => x.ativa || x.impressoes > 0);
}

// Datas do período (horário de Brasília) pros números que o script do Google manda 1x por dia
function datasDe(periodo: string): [string, string] {
  const hoje = new Date(Date.now() - 3 * 3600_000), iso = (d: Date) => d.toISOString().slice(0, 10);
  const y = hoje.getUTCFullYear(), m = hoje.getUTCMonth(), d = hoje.getUTCDate(), dia = (n: number) => iso(new Date(Date.UTC(y, m, d - n)));
  if (periodo === 'hoje') return [dia(0), dia(0)];
  if (periodo === '7d') return [dia(7), dia(1)];
  if (periodo === '30d') return [dia(30), dia(1)];
  if (periodo === 'mes_passado') return [iso(new Date(Date.UTC(y, m - 1, 1))), iso(new Date(Date.UTC(y, m, 0)))];
  return [iso(new Date(Date.UTC(y, m, 1))), dia(0)];
}
async function campanhasDoScript(uid: string, periodo: string): Promise<Campanha[]> {
  const [de, ate] = datasDe(periodo);
  const { data } = await sb.from('anuncios_dia').select('campanha, data, impressoes, cliques, custo, conversoes')
    .eq('owner_id', uid).gte('data', de).lte('data', ate).limit(1000);
  const m = new Map<string, Campanha>();
  for (const r of data || []) {
    const x = m.get(r.campanha) || { provedor: 'google' as Provedor, conta_id: 'script', conta_nome: 'Google Ads', moeda: 'BRL',
      id: r.campanha, nome: r.campanha, ativa: null, ...ZERO, alcance: null, onde: [], ate: '' };
    x.gasto += Number(r.custo || 0); x.impressoes += r.impressoes || 0; x.cliques += r.cliques || 0; x.conversoes += Number(r.conversoes || 0);
    if (r.data > (x.ate || '')) x.ate = r.data;
    m.set(r.campanha, x);
  }
  return [...m.values()];
}

// De quem é cada campanha: marcada na mão > conta toda > pelo nome (proposta do cliente)
async function donosDe(uid: string) {
  const [d, c, f] = await Promise.all([
    sb.from('ads_donos').select('provedor, conta_id, campanha_id, cliente_id, fonte_id').eq('user_id', uid),
    sb.from('renda_clientes').select('id, nome, fonte_id, jornada').eq('owner_id', uid),
    sb.from('renda_fontes').select('id, nome, icone').eq('owner_id', uid),
  ]);
  const marc = new Map((d.data || []).map((x: any) => [`${x.provedor}|${x.conta_id}|${x.campanha_id}`, x]));
  // Só diz "aparece no Falcon dessa pessoa" quando a agenda dela autorizou mesmo
  const slugs = [...new Set((c.data || []).map((x: any) => x.jornada?.auto?.slug).filter(Boolean))];
  const { data: ags } = slugs.length ? await sb.from('agenda_config').select('slug, agencia_ids').in('slug', slugs) : { data: [] };
  const autorizou = new Set((ags || []).filter((x: any) => (x.agencia_ids || []).includes(uid)).map((x: any) => x.slug));
  const clientes = new Map((c.data || []).map((x: any) => [x.id, x])), fontes = new Map((f.data || []).map((x: any) => [x.id, x]));
  const monta = (cliId: string | null, fonteId: string | null, modo: string) => {
    const cli: any = cliId ? clientes.get(cliId) : null, fo: any = fontes.get(cli?.fonte_id || fonteId || '');
    if (!cli && !fo) return null;
    return { cliente_id: cli?.id || null, cliente: cli?.nome || null, fonte_id: fo?.id || null, fonte: fo ? `${fo.icone || ''} ${fo.nome}`.trim() : null,
      slug: cli?.jornada?.auto?.slug || null, visivel: autorizou.has(cli?.jornada?.auto?.slug), modo };
  };
  return (x: Campanha) => {
    const m: any = marc.get(`${x.provedor}|${x.conta_id}|${x.id}`), t: any = marc.get(`${x.provedor}|${x.conta_id}|`);
    if (m) return monta(m.cliente_id, m.fonte_id, 'campanha');
    if (t) return monta(t.cliente_id, t.fonte_id, 'conta');
    for (const cli of clientes.values() as Iterable<any>) {
      const a = cli.jornada?.auto, parte = String(a?.campanha || '').trim().toLowerCase();
      if (parte.length >= 3 && String(a.origem || 'google').toLowerCase() === x.provedor && x.nome.toLowerCase().includes(parte)) return monta(cli.id, null, 'nome');
    }
    return null;
  };
}

// Lê todas as contas de uma pessoa. `soContasMeta` limita quais contas da Meta ler (visão do cliente)
async function campanhasDaPessoa(uid: string, periodo: string, soContasMeta: Set<string> | null = null) {
  const linhas = await conexoesDe(uid);
  const conexoes: any[] = [], tarefas = new Map<string, { l: Linha; token: string; c: Conta }[]>();   // conta → por quais conexões dá pra ler
  for (const l of linhas) {
    let a: Awaited<ReturnType<typeof acessoDe>> = null, erro = '';
    try { a = await acessoDe(l); } catch { erro = 'Não respondeu agora'; }
    conexoes.push({ provedor: l.provedor, conexao: l.conexao, nome: l.nome, contas: a?.contas || l.contas || [], expira_em: l.expira_em, venceu: !a && !erro, erro, aviso: a?.motivo || '' });
    for (const c of a?.contas || []) {
      const k = `${l.provedor}|${c.id}`;
      if (l.provedor === 'meta' && soContasMeta && !soContasMeta.has(c.id)) continue;
      tarefas.set(k, [...(tarefas.get(k) || []), { l, token: a!.token, c }]);
    }
  }
  const falhas: { provedor: string; conta: string; erro: string }[] = [];
  const listas = await emLotes([...tarefas.values()], 5, async (caminhos) => {
    let erro = '';
    for (const { l, token, c } of caminhos) {   // caiu uma conexão? tenta a mesma conta pela outra
      try { return await (l.provedor === 'google' ? campanhasGoogle(token, c, periodo) : campanhasMeta(token, c, periodo)); }
      catch (e) {
        if (e instanceof MetaExpirou) { await marcarVencida(l); const x = conexoes.find((k) => k.provedor === l.provedor && k.conexao === l.conexao); if (x) x.venceu = true; }
        else erro = (e as Error).message;
      }
    }
    if (erro) falhas.push({ provedor: caminhos[0].l.provedor, conta: caminhos[0].c.nome, erro });
    return [] as Campanha[];
  });
  const campanhas = listas.flat();
  // Sem o Google conectado, vale o que o script do Google Ads manda 1x por dia
  if (!conexoes.some((x) => x.provedor === 'google' && !x.venceu && x.contas.length)) campanhas.push(...await campanhasDoScript(uid, periodo));
  return { conexoes, campanhas, falhas };
}

// As campanhas que a agência da pessoa roda pra ela. Precisa dos DOIS lados: a agenda dela
// autorizou a agência (agencia_ids) e a agência ligou o cliente a essa agenda (jornada.auto.slug).
async function campanhasDaAgencia(uid: string, periodo: string) {
  const { data: ag } = await sb.from('agenda_config').select('slug, agencia_ids').eq('user_id', uid).maybeSingle();
  if (!ag?.slug || !(ag.agencia_ids || []).length) return [];
  const out: any[] = [];
  for (const agencia of (ag.agencia_ids as string[]).filter((x) => x !== uid).slice(0, 3)) {
    try {
      const { data: cs } = await sb.from('renda_clientes').select('id').eq('owner_id', agencia).eq('jornada->auto->>slug', ag.slug);
      const ids = new Set((cs || []).map((x: any) => x.id));
      if (!ids.size) continue;
      const { data: ds } = await sb.from('ads_donos').select('conta_id').eq('user_id', agencia).eq('provedor', 'meta').in('cliente_id', [...ids]);
      const [{ campanhas }, donoDe] = await Promise.all([campanhasDaPessoa(agencia, periodo, new Set((ds || []).map((x: any) => x.conta_id))), donosDe(agencia)]);
      for (const x of campanhas) {
        const d = donoDe(x);
        if (d?.cliente_id && ids.has(d.cliente_id)) out.push({ ...x, conta_nome: null, conta_id: '', agencia: true, slug: ag.slug });
      }
    } catch (e) { console.error('[anuncios] agencia', (e as Error).message); }
  }
  return out;
}

async function geral(uid: string, periodo: string) {
  const [minhas, donoDe, daAgencia] = await Promise.all([campanhasDaPessoa(uid, periodo), donosDe(uid), campanhasDaAgencia(uid, periodo)]);
  const campanhas = [...minhas.campanhas.map((x) => ({ ...x, dono: donoDe(x) })), ...daAgencia].sort((a, b) => b.gasto - a.gasto);
  return json({ ok: true, periodo, meta_pronta: !!(META_SECRET && META_CONFIG_ID), conexoes: minhas.conexoes, falhas: minhas.falhas, campanhas });
}

// O que está escrito nos anúncios ligados + buscas bloqueadas. Só conta que a própria pessoa conectou.
async function textosGoogle(uid: string, b: any) {
  const conta = String(b.conta_id || ''), camp = String(b.campanha_id || '');
  if (!/^\d{1,20}$/.test(conta) || !/^\d{1,20}$/.test(camp)) return json({ ok: false, erro: 'campanha' }, 400);
  let erro = '';
  for (const l of (await conexoesDe(uid)).filter((x) => x.provedor === 'google')) {
    try {
      const a = await acessoDe(l), c = a?.contas.find((x) => x.id === conta);
      if (!a || !c) continue;
      const busca = async (query: string) => (await gads(a.token, `customers/${c.id}/googleAds:search`, { query }, c.via)).results || [];
      const [ads, negC, negG, ativos] = await Promise.all([
        busca(`SELECT ad_group_ad.ad.responsive_search_ad.headlines, ad_group_ad.ad.responsive_search_ad.descriptions, ad_group_ad.policy_summary.approval_status, campaign.id, ad_group.status, ad_group_ad.status, ad_group_ad.ad.type
               FROM ad_group_ad WHERE campaign.id = ${camp} AND ad_group_ad.status = 'ENABLED' AND ad_group.status = 'ENABLED' AND ad_group_ad.ad.type = 'RESPONSIVE_SEARCH_AD' LIMIT 20`),
        busca(`SELECT campaign_criterion.keyword.text, campaign.id, campaign_criterion.negative, campaign_criterion.type FROM campaign_criterion
               WHERE campaign.id = ${camp} AND campaign_criterion.negative = TRUE AND campaign_criterion.type = 'KEYWORD' LIMIT 1000`),
        busca(`SELECT ad_group_criterion.keyword.text, campaign.id, ad_group_criterion.negative, ad_group_criterion.type, ad_group_criterion.status FROM ad_group_criterion
               WHERE campaign.id = ${camp} AND ad_group_criterion.negative = TRUE AND ad_group_criterion.type = 'KEYWORD' AND ad_group_criterion.status != 'REMOVED' LIMIT 1000`),
        busca(`SELECT asset.sitelink_asset.link_text, asset.sitelink_asset.description1, asset.sitelink_asset.description2, asset.callout_asset.callout_text, campaign.id, campaign_asset.status, campaign_asset.field_type
               FROM campaign_asset WHERE campaign.id = ${camp} AND campaign_asset.status = 'ENABLED' AND campaign_asset.field_type IN ('SITELINK', 'CALLOUT') LIMIT 50`),
      ]);
      const txt = (v: any[]) => (v || []).map((x) => String(x?.text || '')).filter(Boolean);
      return json({ ok: true,
        anuncios: ads.map((r: any) => ({ titulos: txt(r.adGroupAd?.ad?.responsiveSearchAd?.headlines), descricoes: txt(r.adGroupAd?.ad?.responsiveSearchAd?.descriptions),
          situacao: r.adGroupAd?.policySummary?.approvalStatus || '' })),
        extras: ativos.map((r: any) => r.asset?.calloutAsset?.calloutText
          || [r.asset?.sitelinkAsset?.linkText, r.asset?.sitelinkAsset?.description1, r.asset?.sitelinkAsset?.description2].filter(Boolean).join(' · ')).filter(Boolean),
        bloqueadas: [...new Set([...negC.map((r: any) => r.campaignCriterion?.keyword?.text), ...negG.map((r: any) => r.adGroupCriterion?.keyword?.text)].filter(Boolean))]
          .sort((x: any, y: any) => x.localeCompare(y, 'pt-BR')) });
    } catch (e) { erro = (e as Error).message; console.error('[anuncios] textos', erro); }
  }
  return json({ ok: false, erro: erro || 'Essa conta não está conectada' }, erro ? 502 : 404);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function definirDono(uid: string, b: any) {
  const conta_id = String(b.conta_id || '').slice(0, 60), campanha_id = String(b.campanha_id || '').slice(0, 160);
  if (!ehProvedor(b.provedor) || !conta_id) return json({ ok: false, erro: 'campanha' }, 400);
  if (conta_id === 'script' && !campanha_id) return json({ ok: false, erro: 'campanha' }, 400);
  const cliente_id = UUID.test(b.cliente_id || '') ? b.cliente_id : null, fonte_id = !cliente_id && UUID.test(b.fonte_id || '') ? b.fonte_id : null;
  const alvo = (q: any) => q.eq('user_id', uid).eq('provedor', b.provedor).eq('conta_id', conta_id);
  if (!cliente_id && !fonte_id) {   // "Sem dono": tira só essa marcação (a da campanha ou a da conta toda)
    const { error } = await alvo(sb.from('ads_donos').delete()).eq('campanha_id', campanha_id);
    return error ? json({ ok: false, erro: 'Não deu pra salvar' }, 500) : json({ ok: true });
  }
  // O cliente/negócio tem que ser da própria pessoa
  const { data: meu } = await sb.from(cliente_id ? 'renda_clientes' : 'renda_fontes').select('id').eq('id', cliente_id || fonte_id).eq('owner_id', uid).maybeSingle();
  if (!meu) return json({ ok: false, erro: 'Não achei esse cliente' }, 404);
  const { error } = await sb.from('ads_donos').upsert({ user_id: uid, provedor: b.provedor, conta_id, campanha_id, cliente_id, fonte_id, atualizado_em: new Date().toISOString() },
    { onConflict: 'user_id,provedor,conta_id,campanha_id' });
  return error ? json({ ok: false, erro: 'Não deu pra salvar' }, 500) : json({ ok: true });
}

// === BLOCO 8: ENTRADA ===
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, erro: 'método' }, 405);
  const body = await req.json().catch(() => ({}));
  // Volta do Google/Meta pela página anuncios.html: o "state" prova quem é, sem login
  if (body.acao === 'callback') {
    try { return json({ ok: true, r: await concluir(String(body.state || ''), String(body.code || '')) }); }
    catch (e) { console.error('[anuncios] callback', (e as Error)?.message); return json({ ok: true, r: 'erro' }); }
  }
  const uid = await uidDoReq(req);
  if (!uid) return json({ ok: false, erro: 'Entre no app de novo' }, 401);
  if (!G_ID || !G_SECRET) return json({ ok: false, erro: 'Google não configurado' }, 500);

  try {
    switch (body.acao) {
      case 'status': return await status(uid);
      case 'iniciar':
        if (!ehProvedor(body.provedor)) return json({ ok: false, erro: 'provedor' }, 400);
        return await iniciar(uid, body.provedor);
      case 'resumo':
        if (!ehProvedor(body.provedor)) return json({ ok: false, erro: 'provedor' }, 400);
        return await resumo(uid, body.provedor, PERIODOS[body.periodo] ? body.periodo : 'mes');
      case 'desconectar':
        if (!ehProvedor(body.provedor)) return json({ ok: false, erro: 'provedor' }, 400);
        return await desconectar(uid, body.provedor, typeof body.conexao === 'string' ? body.conexao : null);
      case 'geral': return await geral(uid, PERIODOS[body.periodo] ? body.periodo : 'mes');
      case 'textos': return await textosGoogle(uid, body);
      case 'dono': return await definirDono(uid, body);
      default:
        return json({ ok: false, erro: 'ação desconhecida' }, 400);
    }
  } catch (e) {
    console.error('[anuncios]', (e as Error)?.message || e);
    return json({ ok: false, erro: 'Não deu pra falar com a rede de anúncios agora. Tenta de novo em instantes.' }, 500);
  }
});
