// ═══════════════════════════════════════════════════════════════
// 🗺️ MAPA DE AÇÃO: Pix automático (Edge Function, Supabase / Deno)
// A página altasvendasai.github.io/mapa/?c=CODIGO chama aqui.
//   criar   → {copia, qr} do Pix (reaproveita o Pix aberto) ou {pago:true}
//   status  → {pago} (pergunta pro Mercado Pago)
//   webhook → o Mercado Pago avisa que pagou
// O valor vem SEMPRE da tabela, nunca da página. Segredo usado: MP_ACCESS_TOKEN (o mesmo da rifa).
// Publicar com o nome mapa-pix e SEM verificação de JWT. Tabela: sql/mapas-acao.sql
// ═══════════════════════════════════════════════════════════════
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const MP_TOKEN = Deno.env.get('MP_ACCESS_TOKEN') || '';
const SB_URL = Deno.env.get('SUPABASE_URL') || '';
const sb = createClient(SB_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '');
const AVISO = `${SB_URL}/functions/v1/mapa-pix?action=webhook`;
const PIX_VALE_MS = 20 * 3600 * 1000;   // o Pix do Mercado Pago vence em 24h

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// === BLOCO 1: MERCADO PAGO ===
async function mp(caminho: string, opts: RequestInit = {}) {
  const r = await fetch(`https://api.mercadopago.com${caminho}`, {
    ...opts, headers: { Authorization: `Bearer ${MP_TOKEN}`, 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  return { ok: r.ok, data: await r.json().catch(() => ({})) };
}

// Só libera com o pagamento aprovado NO Mercado Pago, deste mapa e com o valor certo
async function conferir(paymentId: string): Promise<{ pago: boolean; status: string }> {
  if (!/^\d+$/.test(paymentId)) return { pago: false, status: 'invalido' };
  const { ok, data } = await mp(`/v1/payments/${paymentId}`);
  if (!ok) return { pago: false, status: 'unknown' };
  const ref = String(data.external_reference || '');
  if (data.status !== 'approved' || !ref.startsWith('mapa:')) return { pago: false, status: data.status || 'pending' };
  const id = ref.slice(5);
  const { data: m } = await sb.from('mapas_acao').select('id, valor, pago_em').eq('id', id).maybeSingle();
  if (!m || Number(data.transaction_amount) < Number(m.valor)) return { pago: false, status: 'valor' };
  if (!m.pago_em) {
    const { error } = await sb.from('mapas_acao').update({ pago_em: new Date().toISOString(), pago_como: 'pix', payment_id: paymentId }).eq('id', id);
    if (error) throw new Error('não gravou o pagamento');
  }
  return { pago: true, status: 'approved' };
}

// === BLOCO 2: AÇÕES DA PÁGINA ===
async function mapaDo(codigo: unknown) {
  const c = String(codigo || '');
  if (!/^[a-z0-9]{20,40}$/.test(c)) return null;
  const { data } = await sb.from('mapas_acao').select('id, nome, etapas, valor, payment_id, pix_copia, pix_qr, pix_em, pago_em').eq('codigo', c).maybeSingle();
  return data && data.etapas?.length ? data : null;
}

async function criar(codigo: unknown) {
  const m = await mapaDo(codigo);
  if (!m) return json({ error: 'mapa não encontrado' }, 404);
  if (m.pago_em) return json({ pago: true });
  if (m.payment_id) {
    const c = await conferir(m.payment_id);
    if (c.pago) return json({ pago: true });
    if (c.status === 'pending' && m.pix_copia && Date.now() - Date.parse(m.pix_em) < PIX_VALE_MS) return json({ copia: m.pix_copia, qr: m.pix_qr || '' });
  }
  const { ok, data: p } = await mp('/v1/payments', {
    method: 'POST',
    headers: { 'X-Idempotency-Key': `mapa-${m.id}-${m.payment_id || 'primeiro'}` },   // dois toques seguidos = o mesmo Pix
    body: JSON.stringify({
      transaction_amount: Number(m.valor), description: 'Mapa de ação completo', payment_method_id: 'pix',
      external_reference: `mapa:${m.id}`, notification_url: AVISO,
      payer: { email: `mapa_${m.id.slice(0, 8)}@estilo-falcon.web.app`, first_name: String(m.nome).slice(0, 40) },
    }),
  });
  const td = p?.point_of_interaction?.transaction_data || {};
  if (!ok || !p?.id || !td.qr_code) return json({ error: 'não gerou o Pix' }, 502);
  await sb.from('mapas_acao').update({ payment_id: String(p.id), pix_copia: td.qr_code, pix_qr: td.qr_code_base64 || '', pix_em: new Date().toISOString() }).eq('id', m.id);
  return json({ copia: td.qr_code, qr: td.qr_code_base64 || '' });
}

async function status(codigo: unknown) {
  const m = await mapaDo(codigo);
  if (!m) return json({ error: 'mapa não encontrado' }, 404);
  if (m.pago_em) return json({ pago: true });
  return json({ pago: m.payment_id ? (await conferir(m.payment_id)).pago : false });
}

// === BLOCO 3: ENTRADA ===
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const url = new URL(req.url);
  let corpo: any = {};
  if (req.method === 'POST') { try { corpo = await req.json(); } catch { corpo = {}; } }
  const acao = url.searchParams.get('action') || corpo.action || '';
  try {
    if (acao === 'criar') return await criar(corpo.codigo);
    if (acao === 'status') return await status(corpo.codigo);
    if (acao === 'webhook') {
      const id = corpo?.data?.id || url.searchParams.get('data.id') || url.searchParams.get('id');
      if (id) await conferir(String(id));
      return json({ ok: true });
    }
    return json({ error: 'ação inválida' }, 400);
  } catch (e) {
    console.error('mapa-pix', e);
    return json({ error: 'não deu agora' }, 500);   // o Mercado Pago tenta o aviso de novo
  }
});
