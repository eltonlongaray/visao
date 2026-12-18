// ═══════════════════════════════════════════════════════════════
// VISÃO — Push Worker (Cloudflare)
// Agenda e entrega notificações Web Push com VAPID + AES-128-GCM
// Secrets necessários: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY,
//                      VAPID_SUBJECT, API_KEY
// KV namespace: KV (binding)
//   sub_<uid>   → lista dos aparelhos da conta (até 10)
//   sched_index → lista única dos lembretes agendados
// Publica sozinho pelo GitHub (cloudflare-worker.yml) quando esta pasta muda.
// ═══════════════════════════════════════════════════════════════

// ─── Utilitários Base64url ────────────────────────────────────

function b64uDecode(str) {
  // Strip whitespace and existing padding (secrets may have trailing \n or spaces)
  const clean = (str || '').trim().replace(/\s+/g, '').replace(/=+$/, '');
  const b64 = clean.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  return Uint8Array.from(atob(padded), c => c.charCodeAt(0));
}

function b64uEncode(arr) {
  return btoa(String.fromCharCode(...arr))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

function concat(...arrays) {
  const total = arrays.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const a of arrays) { out.set(a, off); off += a.length; }
  return out;
}

const enc = new TextEncoder();


// ─── HKDF (RFC 5869) ─────────────────────────────────────────

async function hkdf(ikm, salt, info, len) {
  const saltKey = await crypto.subtle.importKey('raw', salt,
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const prk = new Uint8Array(await crypto.subtle.sign('HMAC', saltKey, ikm));

  const prkKey = await crypto.subtle.importKey('raw', prk,
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const infoBytes = info instanceof Uint8Array ? info : enc.encode(info);
  const okm = new Uint8Array(await crypto.subtle.sign('HMAC', prkKey,
    concat(infoBytes, new Uint8Array([1]))));
  return okm.slice(0, len);
}


// ─── Web Push Encryption (RFC 8291 / aes128gcm) ──────────────

async function encryptPayload(subscription, plaintext) {
  const clientPub  = b64uDecode(subscription.keys.p256dh);
  const authSecret = b64uDecode(subscription.keys.auth);

  // Ephemeral server key pair
  const serverKP = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const serverPubRaw = new Uint8Array(
    await crypto.subtle.exportKey('raw', serverKP.publicKey));

  // Import client public key for ECDH
  const clientKey = await crypto.subtle.importKey(
    'raw', clientPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);

  const sharedBits = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: clientKey }, serverKP.privateKey, 256);
  const sharedSecret = new Uint8Array(sharedBits);

  // IKM via HKDF
  const ikm = await hkdf(
    sharedSecret, authSecret,
    concat(enc.encode('WebPush: info\x00'), clientPub, serverPubRaw),
    32);

  // Salt (16 random bytes)
  const salt = crypto.getRandomValues(new Uint8Array(16));

  // Content Encryption Key (16 bytes) and nonce (12 bytes)
  const cek   = await hkdf(ikm, salt, enc.encode('Content-Encoding: aes128gcm\x00'), 16);
  const nonce = await hkdf(ikm, salt, enc.encode('Content-Encoding: nonce\x00'), 12);

  // Encrypt with AES-128-GCM (append 0x02 pad delimiter)
  const aesKey = await crypto.subtle.importKey(
    'raw', cek, { name: 'AES-GCM' }, false, ['encrypt']);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, tagLength: 128 },
    aesKey, concat(enc.encode(plaintext), new Uint8Array([2]))));

  // aes128gcm content encoding header: salt(16) + rs(4) + idlen(1) + serverPub(65)
  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096, false);
  const header = concat(salt, rs, new Uint8Array([serverPubRaw.length]), serverPubRaw);

  return concat(header, ciphertext);
}


// ─── VAPID JWT (ES256) ────────────────────────────────────────
// Imports the private key via JWK format — no DER/PKCS#8 encoding required.
// web-push tools export private key as raw 32-byte base64url;
// public key as raw 65-byte (04 || X || Y) base64url.

async function vapidAuth(endpoint, env) {
  const origin = new URL(endpoint).origin;
  const now    = Math.floor(Date.now() / 1000);

  // TextEncoder handles any Unicode in VAPID_SUBJECT; btoa alone breaks on non-Latin1
  const b64uBytes = (bytes) => btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
  const b64uStr = (s) => b64uBytes(new TextEncoder().encode(s));
  const hdr  = b64uStr(JSON.stringify({ alg: 'ES256', typ: 'JWT' }));
  const body = b64uStr(JSON.stringify({ aud: origin, exp: now + 43200, sub: env.VAPID_SUBJECT }));
  const sigInput = `${hdr}.${body}`;

  // Import private key — auto-detect format:
  //   32 bytes → raw key from web-push → build JWK (needs public key for X,Y)
  //   other   → PKCS#8 DER → importKey('pkcs8') directly
  const rawPrivFull = b64uDecode(env.VAPID_PRIVATE_KEY);
  let privKey;
  if (rawPrivFull.length === 32) {
    const rawPub = b64uDecode(env.VAPID_PUBLIC_KEY); // 65 bytes: 04 || X || Y
    privKey = await crypto.subtle.importKey('jwk', {
      kty: 'EC', crv: 'P-256',
      d:   b64uEncode(rawPrivFull),
      x:   b64uEncode(rawPub.slice(1, 33)),
      y:   b64uEncode(rawPub.slice(33, 65)),
    }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  } else {
    // PKCS#8 DER — import directly
    privKey = await crypto.subtle.importKey(
      'pkcs8', rawPrivFull.buffer,
      { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  }

  const sig = new Uint8Array(await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' }, privKey, enc.encode(sigInput)));

  const jwt = `${sigInput}.${b64uEncode(sig)}`;
  return `vapid t=${jwt},k=${env.VAPID_PUBLIC_KEY}`;
}


// ─── Envio do Push ───────────────────────────────────────────

// Retorna { status, ok, stale }
// stale=true quando o endpoint retornou 410 (subscription expirada — deve ser deletada do KV)
// topic opcional: quando definido, FCM agrupa/substitui notifs com o mesmo topic.
// Usar tag da tarefa pra substituir o lembrete da mesma tarefa; null = sem agrupamento.
async function sendPush(subscription, payload, env, topic = null) {
  const body    = await encryptPayload(subscription, JSON.stringify(payload));
  const vapid   = await vapidAuth(subscription.endpoint, env);
  const headers = {
    'Authorization':    vapid,
    'Content-Encoding': 'aes128gcm',
    'Content-Type':     'application/octet-stream',
    'TTL':              '86400',
    'Urgency':          'high',
  };
  // Apple (iOS) rejeita push com Topic > 32 chars ou com caracteres inválidos.
  // As tags do Falcon são maiores → sanitiza (URL-safe, ≤32) pra funcionar no iOS + Android.
  if (topic) {
    const safeTopic = String(topic).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
    if (safeTopic) headers['Topic'] = safeTopic;
  }
  const res = await fetch(subscription.endpoint, { method: 'POST', headers, body });
  return {
    status: res.status,
    ok:     res.status === 201 || res.status === 200,
    stale:  res.status === 410 || res.status === 404,
  };
}


// ─── Aparelhos da conta ──────────────────────────────────────
// Antes era UM por conta: o último que abria o app levava os avisos e os outros
// ficavam mudos. Agora é uma lista; o formato antigo (objeto solto) ainda é lido.
const MAX_APARELHOS = 10;
const SUPABASE_URL = 'https://snbxaudykjpqqgocgaoz.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_rObp-4IhXg33NkL3P-czVg_aNl9VaxG';   // pública (já vai no app)

async function lerAparelhos(env, userId) {
  try {
    const v = JSON.parse((await env.KV.get(`sub_${userId}`)) || '[]');
    return (Array.isArray(v) ? v : [v]).filter(a => a?.endpoint);
  } catch { return []; }
}

// O mesmo aparelho troca de endereço a cada versão do app: o `aparelho` (id fixo
// do navegador) faz o endereço novo tomar o lugar do velho em vez de acumular.
async function guardarAparelho(env, userId, subscription, aparelho) {
  const outros = (await lerAparelhos(env, userId))
    .filter(a => a.endpoint !== subscription.endpoint && !(aparelho && a.aparelho === aparelho));
  const lista = [...outros, { ...subscription, aparelho: aparelho || null }].slice(-MAX_APARELHOS);
  await env.KV.put(`sub_${userId}`, JSON.stringify(lista));
}

// Manda pra todos e tira da lista os que não existem mais (410/404).
async function enviarPraTodos(env, userId, payload, topic = null) {
  const lista = await lerAparelhos(env, userId);
  const res = await Promise.all(lista.map(a => sendPush(a, payload, env, topic)
    .catch(err => ({ status: 0, ok: false, stale: false, erro: err.message }))));
  const mortos = new Set(lista.filter((_, i) => res[i].stale).map(a => a.endpoint));
  if (mortos.size) {
    // relê: outro aparelho pode ter se cadastrado durante o envio
    const vivos = (await lerAparelhos(env, userId)).filter(a => !mortos.has(a.endpoint));
    if (vivos.length) await env.KV.put(`sub_${userId}`, JSON.stringify(vivos));
    else await env.KV.delete(`sub_${userId}`);
  }
  return { total: lista.length, res };
}

// Só o dono da conta cadastra aparelho nela: o token do login tem que ser dele.
async function donoConfere(userId, token) {
  if (!token) return false;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}` },
  });
  return r.ok && (await r.json())?.id === userId;
}


// ─── CORS helper ─────────────────────────────────────────────

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,X-API-Key',
  };
}

function cors(res) {
  const headers = new Headers(res.headers);
  Object.entries(corsHeaders()).forEach(([k, v]) => headers.set(k, v));
  return new Response(res.body, { status: res.status, headers });
}

function json(data, status = 200) {
  return cors(new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  }));
}

function authOk(req, env) {
  return req.headers.get('X-API-Key') === env.API_KEY;
}


// ═══════════════════════════════════════════════════════════════
// HANDLER PRINCIPAL
// ═══════════════════════════════════════════════════════════════

export default {
  // ── Cron: dispara a cada minuto ──────────────────────────────
  // Lê TODOS os agendamentos de um único registro (sched_index) via KV.get.
  // Evita KV.list() — que no plano free tem limite de 1000/dia e estoura
  // quando o cron roda a cada minuto (1440/dia), matando a entrega silenciosamente.
  async scheduled(_event, env) {
    const now = Date.now();

    let all;
    try {
      all = JSON.parse((await env.KV.get('sched_index')) || '[]');
    } catch { return; }
    if (!Array.isArray(all) || all.length === 0) return;

    const due       = all.filter(e => e && e.timestamp <= now);
    const remaining = all.filter(e => e && e.timestamp >  now);
    if (due.length === 0) return;

    // GRAVA ANTES DE ENVIAR. O cron roda a cada minuto; se um envio demorar
    // mais que isso, a execução seguinte lia o índice ainda inalterado e
    // mandava o MESMO lembrete de novo. Tirando da fila primeiro, a segunda
    // execução não encontra nada.
    //
    // O preço é conhecido: se o envio falhar depois disto, o lembrete se
    // perde. Preferível a entregar duas vezes — notificação repetida corrói
    // a confiança no app mais rápido do que uma que não chegou.
    await env.KV.put('sched_index', JSON.stringify(remaining));

    for (const entry of due) {
      try {
        // TAG ÚNICA no envio, como o /test-push já fazia. Com a tag fixa do
        // compromisso, o Android tratava a notificação como TROCA de uma que
        // já estava na bandeja (posta pelo temporizador do service worker) e
        // substituição não toca som nem mostra banner — era por isso que o
        // teste apitava e o compromisso não.
        //
        // O dia viaja à parte, em `day`: era a tag que carregava essa
        // informação, e agora que ela mudou de forma o clique precisa da
        // fonte explícita pra continuar abrindo o Ritual no dia certo.
        const diaDoTag = (/^visao-(\d{4}-\d{2}-\d{2})-/.exec(entry.tag || '') || [])[1] || null;
        const { total, res } = await enviarPraTodos(env, entry.userId, {
          title: entry.title, body: entry.body,
          tag: `${entry.tag}-${now}`,
          day: diaDoTag,
        }, entry.tag);
        console.log(`[push] ${total} aparelho(s) → ${res.map(r => r.status).join(',') || 'nenhum'}`);
      } catch (err) {
        console.error('[push] erro:', err.message);
      }
    }
  },

  // ── HTTP: API ────────────────────────────────────────────────
  async fetch(req, env, ctx) {
    const url = new URL(req.url);

    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    // DELETE /conta — esquece aparelhos e lembretes de quem está logado (excluir conta).
    // Vem do servidor, sem X-API-Key: quem prova a conta é o token do login.
    if (req.method === 'DELETE' && url.pathname === '/conta') {
      const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
        headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: req.headers.get('Authorization') || '' },
      });
      const userId = r.ok ? (await r.json())?.id : null;
      if (!userId) return json({ error: 'unauthorized' }, 401);
      await env.KV.delete(`sub_${userId}`);
      const all = JSON.parse((await env.KV.get('sched_index')) || '[]');
      const resto = all.filter(e => e && e.userId !== userId);
      if (resto.length !== all.length) await env.KV.put('sched_index', JSON.stringify(resto));
      return json({ ok: true });
    }

    if (!authOk(req, env)) {
      return json({ error: 'unauthorized' }, 401);
    }

    // POST /subscribe — cadastra este aparelho na conta de quem está logado
    if (req.method === 'POST' && url.pathname === '/subscribe') {
      const { userId, subscription, aparelho, token } = await req.json();
      if (!userId || !subscription?.endpoint) return json({ error: 'invalid' }, 400);
      // Já cadastrado: o app chama isto a cada lembrete, e o KV grátis tem limite de gravações por dia
      const ja = (await lerAparelhos(env, userId)).some(a => a.endpoint === subscription.endpoint && a.aparelho && a.aparelho === aparelho);
      if (ja) return json({ ok: true });
      if (!(await donoConfere(userId, token))) return json({ error: 'unauthorized' }, 401);
      await guardarAparelho(env, userId, subscription, aparelho);
      return json({ ok: true });
    }

    // POST /schedule — agenda uma notificação (upsert no registro único sched_index)
    if (req.method === 'POST' && url.pathname === '/schedule') {
      const { userId, title, body, tag, timestamp } = await req.json();
      if (!userId || !title || !timestamp) return json({ error: 'invalid' }, 400);
      const all = JSON.parse((await env.KV.get('sched_index')) || '[]');
      // dedupe por CONTA + tag (re-agendar a mesma tarefa substitui a anterior). A tag é
      // dia + título: sem olhar a conta, a "Academia" de um apagava a de outro.
      const next = all.filter(e => e && !(e.tag === tag && e.userId === userId) && e.timestamp > Date.now() - 60_000);
      next.push({ userId, title, body, tag, timestamp });
      await env.KV.put('sched_index', JSON.stringify(next));
      return json({ ok: true });
    }

    // DELETE /schedule — cancela uma notificação agendada
    if (req.method === 'DELETE' && url.pathname === '/schedule') {
      const { tag, userId } = await req.json();
      if (!tag || !userId) return json({ error: 'invalid' }, 400);
      const all = JSON.parse((await env.KV.get('sched_index')) || '[]');
      await env.KV.put('sched_index', JSON.stringify(all.filter(e => e && !(e.tag === tag && e.userId === userId))));
      return json({ ok: true });
    }

    // POST /test-push — envia push (diagnóstico).
    // delaySec opcional (máx 25s): adia o envio via ctx.waitUntil, dando tempo
    // de minimizar o app pra testar entrega em SEGUNDO PLANO. Responde na hora.
    if (req.method === 'POST' && url.pathname === '/test-push') {
      const { userId, title, body, delaySec } = await req.json();
      if (!userId) return json({ error: 'userId required' }, 400);

      if (!(await lerAparelhos(env, userId)).length) return json({ error: 'no_subscription', hint: 'O app ainda não registrou a subscription no Worker. Abra o app e aguarde 5 segundos.' }, 404);

      const payload = {
        title: title || '⏰ Teste Falcon',
        body:  body  || 'Push chegou! O sistema funciona.',
        tag:   'test-' + Date.now(), // tag único: evita o Android agrupar e suprimir o banner
      };

      const delay = Math.min(Math.max(Number(delaySec) || 0, 0), 25) * 1000;

      // ── Envio ADIADO: responde já, dispara depois (teste de background) ──
      if (delay > 0) {
        ctx.waitUntil((async () => {
          await new Promise(r => setTimeout(r, delay));
          try {
            const { res } = await enviarPraTodos(env, userId, payload);
            console.log(`[test-push] delayed ${delay}ms → ${res.map(r => r.status).join(',')}`);
          } catch (err) { console.error('[test-push] delayed erro:', err.message); }
        })());
        return json({ ok: true, delayed: true, delaySec: delay / 1000 });
      }

      // ── Envio IMEDIATO ──
      try {
        const { res } = await enviarPraTodos(env, userId, payload);
        const result = res.find(r => r.ok) || res[0] || { ok: false, status: 0, stale: true };
        if (!result.ok && res.every(r => r.stale)) {
          return json({ ok: false, status: result.status, error: 'subscription_stale', hint: 'Subscription expirada — foi removida. Abra o app para re-registrar.' });
        }
        return json({ ok: result.ok, status: result.status });
      } catch (err) {
        return json({ ok: false, error: err.message }, 500);
      }
    }

    // GET /debug — inspeciona KV (diagnóstico) — SEM KV.list (evita limite diário)
    if (req.method === 'GET' && url.pathname === '/debug') {
      const userId = url.searchParams.get('userId');
      const result = {};
      const all = JSON.parse((await env.KV.get('sched_index')) || '[]');

      if (userId) {
        const aps = await lerAparelhos(env, userId);
        result.subscription = { exists: aps.length > 0, aparelhos: aps.length };
        result.scheduled = all
          .filter(e => e && e.userId === userId)
          .map(e => ({ tag: e.tag, timestamp: e.timestamp, title: e.title, due: e.timestamp <= Date.now() }));
      } else {
        result.scheduled_count = all.length;
      }

      result.now = Date.now();
      return json(result);
    }

    return json({ error: 'not found' }, 404);
  },
};
