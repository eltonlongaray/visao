// ═══════════════════════════════════════════════════════════════
// CAMPANHA DO MENTORADO, VISTA PELO MENTOR (06/12/2026)
// O que antes só aparecia entrando na conta do mentorado: de onde vieram, tela por tela e pesquisas.
// Só números: nome, WhatsApp e respostas das clientes não chegam aqui.
// Dados: RPC campanha_agencia (confere agenda_config.agencia_ids) e anuncios_termos (do próprio mentor).
// ═══════════════════════════════════════════════════════════════
import { supabase } from './config-supabase.js';

// === BLOCO 1: UTILITÁRIOS ===
const _esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const _brl = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const _pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const ORIGEM = { google: 'Google', instagram: 'Instagram', whatsapp: 'WhatsApp', direto: 'Link direto' };
const _diasAtras = n => { const d = new Date(); d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// === BLOCO 2: JUNTAR OS DADOS ===
function _porOrigem(d) {
  const m = new Map();
  const de = o => { if (!m.has(o)) m.set(o, { origem: o, entraram: 0, agenda: 0, marcaram: 0, triagens: 0, atendidas: 0 }); return m.get(o); };
  for (const f of d.funil || []) {
    const n = Number(f.pessoas) || 0, x = de(f.origem);
    if (f.ordem === 0) x.entraram += n; else if (f.ordem === 80) x.agenda += n; else if (f.ordem === 90) x.marcaram += n;
  }
  for (const o of d.origens || []) {
    const x = de(o.origem); x.triagens = Number(o.triagens) || 0; x.atendidas = Number(o.atendidas) || 0;
    x.marcaram = Math.max(x.marcaram, Number(o.agendaram) || 0);
  }
  return [...m.values()].filter(o => !o.origem.startsWith('teste')).sort((a, b) => b.entraram - a.entraram || b.triagens - a.triagens);
}
function _juntarTermos(linhas) {
  const m = new Map();
  for (const r of linhas || []) {
    const x = m.get(r.termo) || { termo: r.termo, imp: 0, cli: 0, custo: 0, conv: 0 };
    x.imp += r.impressoes || 0; x.cli += r.cliques || 0; x.custo += Number(r.custo || 0); x.conv += Number(r.conversoes || 0);
    m.set(r.termo, x);
  }
  return [...m.values()].filter(t => t.cli > 0).sort((a, b) => b.cli - a.cli || b.custo - a.custo).slice(0, 25);
}

// === BLOCO 3: DESENHAR ===
export async function desenharMentor(box, { slug, campanha }) {
  if (!box || !slug) return;
  const de = _diasAtras(29);
  box.innerHTML = '<div class="camp-card"><div class="fin-sub">Carregando…</div></div>';
  const [ag, tm] = await Promise.all([
    supabase.rpc('campanha_agencia', { p_slug: slug, p_de: de }),
    supabase.from('anuncios_termos').select('termo,impressoes,cliques,custo,conversoes').eq('campanha', campanha || '').gte('data', de).limit(5000),
  ]);
  if (ag.error || !ag.data?.ok) {
    box.innerHTML = `<div class="camp-card"><div class="fin-sub">${ag.error ? 'Não consegui carregar esses números agora. Abra a campanha de novo.' : 'Esse mentorado ainda não autorizou você a ver os números da agenda.'}</div></div>`;
    return;
  }
  const origens = _porOrigem(ag.data), termos = _juntarTermos(tm.data);
  const passos = (ag.data.funil || []).filter(f => f.origem === 'google').sort((a, b) => a.ordem - b.ordem);
  const topo = Math.max(1, ...passos.map(p => Number(p.pessoas) || 0));
  box.innerHTML = `
    <div class="camp-card"><div class="camp-t">🧭 De onde vieram as clientes <small>· últimos 30 dias</small></div>
      ${origens.length ? origens.map(o => `<div class="cf-fase"><div class="cf-fase-t"><b>${_esc(ORIGEM[o.origem] || o.origem)}</b></div>
        <div class="cf-fase-n">👆 ${_pl(o.entraram, 'entrou', 'entraram')} · 📅 ${_pl(o.agenda, 'abriu', 'abriram')} a agenda · ✅ ${_pl(o.marcaram, 'marcou', 'marcaram')}</div>
        ${o.triagens ? `<div class="cf-fase-n">📝 ${_pl(o.triagens, 'respondeu', 'responderam')} o questionário · 💆 ${_pl(o.atendidas, 'atendida', 'atendidas')}</div>` : ''}</div>`).join('')
      : '<div class="fin-sub">Ninguém entrou nesse período.</div>'}</div>
    <details class="camp-mais"><summary>🔍 O que pesquisaram no Google antes de clicar</summary><div class="camp-card">
      ${tm.error ? '<div class="fin-sub">Não consegui carregar as pesquisas agora.</div>' : termos.length ? `<div class="fin-sub">Últimos 30 dias. O Google não mostra todas as pesquisas.</div>${termos.map(t => `<div class="camp-fl-t"><span>${t.conv > 0 ? '✅ ' : ''}${_esc(t.termo)}</span><b>${_pl(t.cli, 'clique', 'cliques')} · ${_brl(t.custo)}</b></div>`).join('')}`
      : '<div class="fin-sub">Nenhuma pesquisa com clique nesse período.</div>'}</div></details>
    <details class="camp-mais"><summary>🔎 Tela por tela <small>(quem veio do Google)</small></summary><div class="camp-card">
      ${passos.length ? passos.map(p => `<div class="camp-fl"><div class="camp-fl-t"><span>${_esc(p.passo === 'Abriu a triagem' ? 'Abriu a página' : p.passo)}</span><b>${p.pessoas}</b></div>
        <div class="camp-fl-barra"><i style="width:${Math.round(p.pessoas / topo * 100)}%"></i></div></div>`).join('') : '<div class="fin-sub">Ninguém do Google nesse período.</div>'}</div></details>`;
}
