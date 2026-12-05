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
//   resumo      → { provedor, periodo } resultados de cada conta e campanha
//   desconectar → { provedor } revoga a autorização e apaga
//
// Segredos (Edge Functions → Secrets): GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
// (os mesmos do Drive), META_APP_SECRET. Criar no painel SEM "Verify JWT"
// (a página de volta chama sem JWT; as ações conferem o JWT aqui dentro).
// Tabelas: sql/anuncios.sql (ads_contas, ads_oauth_state — trancadas pro app).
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
const META_CONFIG_ID = Deno.env.get('META_CONFIG_ID') || '3673745556117185';   // Login do Facebook para Empresas (não é segredo)
const META_V = 'v26.0';                          // Graph/Marketing API (jul/2026)
const GADS_V = 'v26';                            // Google Ads API (out/2026)
const ESCOPO_GOOGLE = 'https://www.googleapis.com/auth/adwords';

const APP_URL = 'https://estilo-falcon.web.app';
const REDIRECT = `${APP_URL}/anuncios.html`;     // Google e Meta voltam pra cá
const MAX_CONTAS = 10;

const sb = createClient(SB_URL, SB_SERVICE);

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

type Provedor = 'google' | 'meta';
const ehProvedor = (p: unknown): p is Provedor => p === 'google' || p === 'meta';

// Períodos: o nome no app → o nome em cada rede
const PERIODOS: Record<string, { google: string; meta: string }> = {
  hoje: { google: 'TODAY', meta: 'today' },
  '7d': { google: 'LAST_7_DAYS', meta: 'last_7d' },
  mes: { google: 'THIS_MONTH', meta: 'this_month' },
  mes_passado: { google: 'LAST_MONTH', meta: 'last_month' },
  '30d': { google: 'LAST_30_DAYS', meta: 'last_30d' },
};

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
async function gads(token: string, path: string, body?: unknown) {
  const r = await fetch(`https://googleads.googleapis.com/${GADS_V}/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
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

// Lista as contas de anúncio que a pessoa acessa (pula contas de administrador e canceladas)
async function contasGoogle(token: string) {
  const { resourceNames = [] } = await gads(token, 'customers:listAccessibleCustomers');
  const contas: { id: string; nome: string; moeda: string }[] = [];
  for (const rn of (resourceNames as string[]).slice(0, 25)) {
    const id = String(rn).split('/')[1];
    try {
      const j = await gads(token, `customers/${id}/googleAds:search`, {
        query: 'SELECT customer.id, customer.descriptive_name, customer.currency_code, customer.manager, customer.status FROM customer',
      });
      const c = j?.results?.[0]?.customer;
      if (!c || c.manager || c.status !== 'ENABLED') continue;
      contas.push({ id, nome: c.descriptiveName || `Conta ${id}`, moeda: c.currencyCode || 'BRL' });
    } catch { /* conta sem acesso direto: pula */ }
    if (contas.length >= MAX_CONTAS) break;
  }
  return contas;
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
      });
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

async function contasMeta(token: string) {
  const j = await graph(token, 'me/adaccounts', { fields: 'name,account_id,currency,account_status', limit: '50' });
  return (j.data || [])
    .filter((a: any) => a.account_status === 1)                  // 1 = ativa
    .slice(0, MAX_CONTAS)
    .map((a: any) => ({ id: String(a.account_id), nome: a.name || `Conta ${a.account_id}`, moeda: a.currency || 'BRL' }));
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

  let token = '', expira: string | null = null, contas: unknown[] = [];
  if (st.provedor === 'google') {
    const { ok, data } = await tokenGoogle({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT });
    if (!ok || !data.refresh_token || !data.access_token) return 'erro';
    if (!String(data.scope || '').includes(ESCOPO_GOOGLE)) return 'sem_permissao';
    token = data.refresh_token;
    try { contas = await contasGoogle(data.access_token); } catch (e) { console.error('[anuncios] contas google', (e as Error).message); }
  } else {
    const a = await tokenMeta({ redirect_uri: REDIRECT, code });
    if (!a.ok || !a.data.access_token) return 'erro';
    token = a.data.access_token;
    let seg = Number(a.data.expires_in || 0);
    // Troca pelo token de 60 dias (se a Meta já deu um longo, segue com ele)
    const b = await tokenMeta({ grant_type: 'fb_exchange_token', fb_exchange_token: token });
    if (b.ok && b.data.access_token) { token = b.data.access_token; seg = Number(b.data.expires_in || seg); }
    expira = seg ? new Date(Date.now() + seg * 1000).toISOString() : null;
    try { contas = await contasMeta(token); } catch (e) { console.error('[anuncios] contas meta', (e as Error).message); }
  }
  await sb.from('ads_contas').upsert({
    user_id: st.user_id, provedor: st.provedor, token, expira_em: expira, contas,
    atualizado_em: new Date().toISOString(),
  }, { onConflict: 'user_id,provedor' });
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
  const { data } = await sb.from('ads_contas').select('provedor, contas, expira_em').eq('user_id', uid);
  const de = (p: Provedor) => {
    const r = (data || []).find((x: any) => x.provedor === p);
    if (!r) return { conectado: false };
    const venceu = r.expira_em && new Date(r.expira_em).getTime() < Date.now();
    return venceu ? { conectado: false, expirou: true } : { conectado: true, contas: r.contas || [], expira_em: r.expira_em };
  };
  return json({ ok: true, google: de('google'), meta: de('meta'), meta_pronta: !!(META_SECRET && META_CONFIG_ID) });
}

async function resumo(uid: string, provedor: Provedor, periodo: string) {
  const { data: conta } = await sb.from('ads_contas').select('token, contas, expira_em').eq('user_id', uid).eq('provedor', provedor).maybeSingle();
  if (!conta) return json({ ok: true, conectado: false });
  let contas = conta.contas || [];
  if (provedor === 'google') {
    const { ok, data } = await tokenGoogle({ grant_type: 'refresh_token', refresh_token: conta.token });
    if (!ok || !data.access_token) {
      if (data?.error === 'invalid_grant') await sb.from('ads_contas').delete().eq('user_id', uid).eq('provedor', 'google');
      return json({ ok: true, conectado: false, expirou: true });
    }
    if (!contas.length) {   // conectou sem conta: confere de novo (pode ter criado depois)
      contas = await contasGoogle(data.access_token).catch(() => []);
      if (contas.length) await sb.from('ads_contas').update({ contas }).eq('user_id', uid).eq('provedor', 'google');
    }
    return json({ ok: true, conectado: true, periodo, contas: await resumoGoogle(data.access_token, contas, periodo) });
  }
  if (conta.expira_em && new Date(conta.expira_em).getTime() < Date.now()) return json({ ok: true, conectado: false, expirou: true });
  try {
    if (!contas.length) {
      contas = await contasMeta(conta.token).catch(() => []);
      if (contas.length) await sb.from('ads_contas').update({ contas }).eq('user_id', uid).eq('provedor', 'meta');
    }
    return json({ ok: true, conectado: true, periodo, contas: await resumoMeta(conta.token, contas, periodo) });
  } catch (e) {
    if (e instanceof MetaExpirou) {
      await sb.from('ads_contas').delete().eq('user_id', uid).eq('provedor', 'meta');
      return json({ ok: true, conectado: false, expirou: true });
    }
    throw e;
  }
}

async function desconectar(uid: string, provedor: Provedor) {
  const { data } = await sb.from('ads_contas').select('token').eq('user_id', uid).eq('provedor', provedor).maybeSingle();
  if (data?.token) {
    if (provedor === 'google') {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(data.token)}`, { method: 'POST' }).catch(() => {});
    } else {
      await graph(data.token, 'me/permissions', {}, 'DELETE').catch(() => {});
    }
  }
  await sb.from('ads_contas').delete().eq('user_id', uid).eq('provedor', provedor);
  return json({ ok: true });
}

// === BLOCO 7: ENTRADA ===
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
        return await desconectar(uid, body.provedor);
      default:
        return json({ ok: false, erro: 'ação desconhecida' }, 400);
    }
  } catch (e) {
    console.error('[anuncios]', (e as Error)?.message || e);
    return json({ ok: false, erro: 'Não deu pra falar com a rede de anúncios agora. Tenta de novo em instantes.' }, 500);
  }
});
