// ─── ÍNDICE ──────────────────────────────────────────────────
// Arquivo único: Inicializa o client do Supabase (Auth + Postgres) via CDN ESM.
// Substitui o Firebase. Chave publicável é pública por design — segurança via RLS.
// ─────────────────────────────────────────────────────────────
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://snbxaudykjpqqgocgaoz.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_rObp-4IhXg33NkL3P-czVg_aNl9VaxG';

// Pessoa logada nunca fala com o banco como visitante. Se a renovação do login falha
// (internet caiu ao voltar pro app), a biblioteca passa 60 s mandando tudo sem login:
// o banco responde "vazio" e recusa gravar (foi assim que o aceite reapareceu, 18/12).
// Aqui tenta renovar de novo na hora; se não der, vira erro de rede, nunca "vazio".
const CHAVE_SESSAO = 'sb-snbxaudykjpqqgocgaoz-auth-token';
const _temSessao = () => { try { return !!localStorage.getItem(CHAVE_SESSAO); } catch { return false; } };
let _renovando = null;
async function _renovar() {
  for (const espera of [0, 1200, 2500]) {
    if (espera) await new Promise(r => setTimeout(r, espera));
    if (!_temSessao()) return null;            // login encerrado de verdade
    supabase.auth.lastRefreshFailure = null;   // tira a trava de 60 s da biblioteca
    const { data } = await supabase.auth.getSession().catch(() => ({ data: null }));
    if (data?.session?.access_token) return data.session.access_token;
  }
  return null;
}
async function fetchLogado(url, opts = {}) {
  const headers = new Headers(opts.headers);
  const visitante = headers.get('Authorization') === `Bearer ${SUPABASE_PUBLISHABLE_KEY}`;
  if (visitante && _temSessao() && /\/(rest|storage)\/v1\//.test(String(url?.url || url))) {
    _renovando ||= _renovar().finally(() => { _renovando = null; });
    // no máximo 8 s: sem internet de verdade, melhor avisar logo do que girar
    const token = await Promise.race([_renovando, new Promise(r => setTimeout(r, 8000, null))]);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    else if (_temSessao()) throw new TypeError('Sem conexão pra renovar o login');
  }
  return fetch(url, { ...opts, headers });
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession:     true,  // guarda a sessão no localStorage (login persiste)
    autoRefreshToken:   true,  // renova o token sozinho
    detectSessionInUrl: true,  // captura o retorno do OAuth (Google) na URL
  },
  global: { fetch: fetchLogado },
});
export { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY };   // usados no script do Google Ads (cliente-relatorio.js)
