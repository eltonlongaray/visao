// ═══════════════════════════════════════════════════════════════
// Edge Function: menuwhats — recebe os avisos (webhook) do MenuWhats (Élton, 26/12/2026)
// Endereço: .../functions/v1/menuwhats?k=<chave da conexão>
// Só RECEBE e guarda. Não responde cliente, não mexe na conta do MenuWhats.
//
// Deploy: Supabase → Edge Functions → nova função "menuwhats" → colar isto.
//   Verify JWT = OFF (quem chama é o MenuWhats, sem login do Falcon; a chave do endereço é a trava).
// SQL antes: sql/menuwhats.sql
// ═══════════════════════════════════════════════════════════════
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const MAX = 64 * 1024;   // 64 KB por aviso (mídia deve vir como link)
const DIAS = 90;
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "GET") return json({ ok: true });
  if (req.method !== "POST") return json({ ok: false }, 405);
  const chave = new URL(req.url).searchParams.get("k") || "";
  if (!/^[0-9a-f]{64}$/.test(chave)) return json({ ok: false }, 401);
  if (Number(req.headers.get("content-length") || 0) > MAX) return json({ ok: false, error: "grande demais" }, 413);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: con, error: e1 } = await sb.from("mw_conexoes").select("id, user_id").eq("chave", chave).maybeSingle();
  if (e1) return json({ ok: false }, 500);
  if (!con) return json({ ok: false }, 401);

  const txt = await req.text();
  if (txt.length > MAX) return json({ ok: false, error: "grande demais" }, 413);
  let corpo: unknown;
  try { corpo = JSON.parse(txt); } catch { return json({ ok: false, error: "json" }, 400); }
  if (!corpo || typeof corpo !== "object") return json({ ok: false, error: "json" }, 400);

  const { error } = await sb.from("mw_eventos").insert({ conexao_id: con.id, user_id: con.user_id, corpo });
  if (error) return json({ ok: false }, 500);   // o MenuWhats pode tentar de novo
  // Faxina dos avisos velhos dessa conta (1 a cada ~50 avisos)
  if (Math.random() < 0.02) await sb.from("mw_eventos").delete().eq("conexao_id", con.id).lt("recebido_em", new Date(Date.now() - DIAS * 864e5).toISOString());
  return json({ ok: true });
});
