// ═══════════════════════════════════════════════════════════════
// FALCON · Exclusão de conta (LGPD Art. 18, VI)
// Quem apaga é o servidor (Edge Function "excluir-conta"): registros, arquivos,
// contas conectadas e o próprio login. Aqui só pede e limpa o aparelho.
// ═══════════════════════════════════════════════════════════════
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1 — PUBLIC API (excluir conta)
// BLOCO 2 — EXCLUIR MÊS (admin)
// BLOCO 3 — EXCLUIR SEMANA (admin)
// ─────────────────────────────────────────────────────────────
import { auth } from './autenticacao.js';
import { supabase } from './config-supabase.js';
import * as biometric from './biometria.js';
import { desligarAvisosDoAparelho } from './notificacoes.js';

const FN_URL = 'https://snbxaudykjpqqgocgaoz.supabase.co/functions/v1/excluir-conta';


// ═══════════════════════════════════════════════════════════════
// BLOCO 1: PUBLIC API
// ═══════════════════════════════════════════════════════════════
// Só volta sem erro se o servidor confirmou que apagou tudo.
export async function deleteMyAccount() {
  const { data } = await supabase.auth.getSession();
  const jwt = data?.session?.access_token;
  if (!jwt) throw new Error('Faça login de novo pra concluir.');
  const r = await fetch(FN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
    body: JSON.stringify({ confirmar: 'EXCLUIR' }),
  }).catch(() => null);   // sem internet ou servidor fora
  const j = await r?.json().catch(() => ({})) || {};
  if (!r?.ok || j.ok !== true) throw new Error(j.erro || 'Não deu pra excluir agora. Sua conta continua aqui: tente de novo em alguns minutos.');

  // A conta já não existe: limpa o que ficou neste aparelho
  biometric.disable();
  await desligarAvisosDoAparelho();
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
  try { localStorage.clear(); sessionStorage.clear(); } catch {}
}


// ═══════════════════════════════════════════════════════════════
// BLOCO 2: EXCLUIR MÊS (admin) — reset de dados de teste. monthKey 'YYYY-MM'
// ═══════════════════════════════════════════════════════════════
export async function deleteMonth(monthKey) {
  const user = auth.currentUser;
  if (!user) throw new Error('Não autenticado');
  if (!/^\d{4}-\d{2}$/.test(monthKey)) throw new Error('Formato inválido');
  const uid = user.uid;
  const like = `${monthKey}-%`;

  const { data: dayRows } = await supabase.from('days').select('day').eq('user_id', uid).like('day', like);
  await supabase.from('tasks').delete().eq('user_id', uid).like('day', like);
  await supabase.from('days').delete().eq('user_id', uid).like('day', like);
  return dayRows ? dayRows.length : 0;
}


// ═══════════════════════════════════════════════════════════════
// BLOCO 3: EXCLUIR SEMANA (admin). mondayId 'YYYY-MM-DD' (segunda-feira)
// ═══════════════════════════════════════════════════════════════
export async function deleteWeek(mondayId) {
  const user = auth.currentUser;
  if (!user) throw new Error('Não autenticado');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(mondayId)) throw new Error('Formato inválido');
  const uid = user.uid;
  const monday = new Date(mondayId + 'T00:00:00');

  const dayIds = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    dayIds.push(`${y}-${m}-${dd}`);
  }

  await supabase.from('tasks').delete().eq('user_id', uid).in('day', dayIds);
  await supabase.from('days').delete().eq('user_id', uid).in('day', dayIds);
  await supabase.from('week_notes').delete().eq('user_id', uid).eq('monday', mondayId);
  return dayIds.length;
}
