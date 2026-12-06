// ─── ÍNDICE ──────────────────────────────────────────────────
// FALCON · Edge Function "faxina" (Élton, 06/12/2026)
// Apaga do Supabase Storage os vídeos de desafio e as fotos/arquivos do chat que
// já venceram, sem depender de o dono abrir o app. Quem decide o que venceu é o
// banco (sql/faxina-automatica.sql, faxina_vencidos); aqui só apaga.
//   BLOCO 1: config · BLOCO 2: apagar · BLOCO 3: handler
// Chamada pelo agendamento do banco (pg_cron) com a chave em "x-faxina".
// Criar no painel com "Verify JWT" DESLIGADO: quem protege é a chave.
// Não precisa de secret: usa os que o Supabase já entrega pra toda função.
// ─────────────────────────────────────────────────────────────
import { createClient } from 'npm:@supabase/supabase-js@2';

// === BLOCO 1: CONFIG ===
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const BALDES = ['desafio-provas', 'chat-fotos', 'chat-arquivos'];   // trava: nunca mexe em outro
type Arquivo = { balde: string; caminho: string; bytes: number };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });

// === BLOCO 2: APAGAR ===
async function apagar(lista: Arquivo[]) {
  let apagados = 0, bytes = 0;
  const erros: string[] = [];
  for (const balde of BALDES) {
    const doBalde = lista.filter(a => a.balde === balde);
    for (let i = 0; i < doBalde.length; i += 100) {
      const lote = doBalde.slice(i, i + 100);
      const { data, error } = await sb.storage.from(balde).remove(lote.map(a => a.caminho));
      if (error) { erros.push(`${balde}: ${error.message}`); continue; }
      const foram = new Set((data || []).map(d => d.name));
      for (const a of lote) if (foram.has(a.caminho)) { apagados++; bytes += a.bytes; }
    }
  }
  return { apagados, bytes, erro: erros.join(' | ') || null };
}

// === BLOCO 3: HANDLER ===
Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ erro: 'método' }, 405);
  const chave = req.headers.get('x-faxina') || '';
  if (!chave) return json({ erro: 'chave' }, 401);
  const { simular = false } = await req.json().catch(() => ({}));

  const { data, error } = await sb.rpc('faxina_vencidos', { p_chave: chave });
  // Sem a resposta certa do banco não apaga nada
  if (error || data?.ok !== true || !Array.isArray(data.arquivos)) return json({ erro: 'sem lista' }, error?.code === '42501' ? 401 : 502);
  const lista = (data.arquivos as Arquivo[]).filter(a => BALDES.includes(a.balde) && a.caminho);

  if (simular === true) return json({ ok: true, simulado: true, sairiam: lista.length, bytes: lista.reduce((s, a) => s + a.bytes, 0) });
  const r = await apagar(lista);
  await sb.rpc('faxina_registrar', { p_chave: chave, p_onde: 'supabase', p_apagados: r.apagados, p_bytes: r.bytes, p_erro: r.erro });
  return json({ ok: !r.erro, ...r });
});
