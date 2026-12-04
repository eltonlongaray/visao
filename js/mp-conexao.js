// ═══════════════════════════════════════════════════════════════
// mp-conexao.js — 🔗 Mercado Pago no Financeiro (Élton, 04/12/2026)
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1: CONEXÃO (está conectado? conectar, desconectar) — mesma conexão da Rifa
// BLOCO 2: RECEBIMENTOS (o que entrou na conta, via Edge Function quick-service)
// BLOCO 3: TELA (conectar / lista dos últimos 30 dias)
// ─────────────────────────────────────────────────────────────
// Decisão do Élton: o Mercado Pago é o "banco central" da pessoa: os cofres ficam lá e o
// dinheiro das outras contas vai pra lá. O Falcon só LÊ (nunca move dinheiro).
// Custo zero pro usuário: a leitura não tem taxa.
// ═══════════════════════════════════════════════════════════════
import { supabase } from './config-supabase.js';
import { showToast, confirmModal } from './aviso-tela.js';
import { trapModalBack } from './modal-voltar.js';

const FN_URL = 'https://snbxaudykjpqqgocgaoz.supabase.co/functions/v1/quick-service';

// === BLOCO 1: CONEXÃO ===
export async function mpConectado() {
  const { data, error } = await supabase.rpc('minha_mp_conta');
  if (error) throw new Error(error.message);
  return !!data?.connected;
}

async function _jwt() {
  const { data: s } = await supabase.auth.getSession();
  const jwt = s?.session?.access_token;
  if (!jwt) throw new Error('Sessão expirada');
  return jwt;
}

async function _chamar(action, body = {}) {
  const r = await fetch(`${FN_URL}?action=${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await _jwt()}` },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok && j.error) throw new Error(j.error);
  return j;
}

// Vai pro Mercado Pago autorizar; a volta cai em /?mp=ok&de=fin (tela-inicio reabre aqui)
export async function conectarMp() {
  const j = await _chamar('oauth_start', { de: 'fin' });
  if (!j.url) throw new Error(j.error || 'Não deu pra iniciar a conexão');
  location.href = j.url;
}

export async function desconectarMp() {
  const { error } = await supabase.rpc('desconectar_mp');
  if (error) throw new Error(error.message);
}

// === BLOCO 2: RECEBIMENTOS ===
export async function lerRecebimentos(dias = 30) {
  return await _chamar('recebimentos', { dias });
}

const METODO = { bank_transfer: '⚡ Pix', account_money: '💙 Saldo MP', credit_card: '💳 Crédito', debit_card: '💳 Débito', ticket: '🧾 Boleto', prepaid_card: '💳 Pré-pago' };
const STATUS = { approved: '', pending: '⏳ pendente', in_process: '⏳ em análise', rejected: '✖ recusado', cancelled: '✖ cancelado', refunded: '↩ devolvido', charged_back: '↩ contestado' };

export function resumoRecebimentos(itens = []) {
  const ok = itens.filter(i => i.recebido && i.status === 'approved');
  const bruto = ok.reduce((t, i) => t + i.valor, 0);
  const liquido = ok.reduce((t, i) => t + (i.liquido || i.valor), 0);
  return { qtd: ok.length, bruto, liquido, taxas: Math.max(0, bruto - liquido) };
}

// === BLOCO 3: TELA ===
const _esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = n => 'R$ ' + (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const _data = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
const SVG_VOLTAR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M11 19l-7-7 7-7"/></svg>';

let _ov = null;

export async function abrirMercadoPago() {
  if (document.getElementById('mp-ov')) return;
  _ov = document.createElement('div');
  _ov.className = 'modal-overlay'; _ov.id = 'mp-ov';
  _ov.innerHTML = `<div class="modal ag-modal"><div class="ag-corpo">
    <div class="ag-header">
      <button class="fr-voltar" data-mp-voltar type="button" aria-label="Voltar">${SVG_VOLTAR}</button>
      <div class="ag-title">🔗 Mercado Pago</div>
    </div>
    <div class="ag-scroll" id="mp-scroll"><div class="ag-load">Carregando…</div></div>
  </div></div>`;
  document.body.appendChild(_ov);
  trapModalBack(() => { _ov?.remove(); _ov = null; });
  _ov.querySelector('[data-mp-voltar]').addEventListener('click', () => history.back());
  _ov.querySelector('#mp-scroll').addEventListener('click', _clique);
  await _carregar();
}

async function _carregar() {
  const box = _ov?.querySelector('#mp-scroll'); if (!box) return;
  box.innerHTML = '<div class="ag-load">Carregando…</div>';
  let conectado = false;
  try { conectado = await mpConectado(); }
  catch (e) { box.innerHTML = `<div class="ag-erro">Não deu pra ver a conexão.<br><small>${_esc(e.message)}</small></div>`; return; }
  if (!conectado) { box.innerHTML = _telaConectar(); return; }
  box.innerHTML = `<div class="mp-ok">✅ <b>Mercado Pago conectado.</b> O Falcon só lê o que entra: quem mexe no dinheiro é só você.</div><div id="mp-lista"><div class="ag-load">Buscando o que entrou…</div></div>`;
  try {
    const j = await lerRecebimentos(30);
    const lista = _ov?.querySelector('#mp-lista'); if (!lista) return;
    if (j.connected === false) { box.innerHTML = _telaConectar(); return; }
    lista.innerHTML = _listaHtml(j);
  } catch (e) {
    const lista = _ov?.querySelector('#mp-lista');
    if (lista) lista.innerHTML = `<div class="ag-erro">Não deu pra buscar no Mercado Pago.<br><small>${_esc(e.message)}</small></div>`;
  }
}

function _telaConectar() {
  return `<div class="mp-intro">
      <div class="mp-intro-tit">Junte tudo num lugar só</div>
      <p>Conecte o seu Mercado Pago e o Falcon passa a ver o que entra na sua conta: Pix, cartão, boleto. Assim fica fácil organizar seus gastos, sua reserva e seus objetivos.</p>
      <ul class="mp-lista-pts">
        <li>👀 O Falcon <b>só lê</b>. Ele nunca move o seu dinheiro.</li>
        <li>💸 Não tem custo nenhum.</li>
        <li>🔌 Você desconecta quando quiser.</li>
      </ul>
      <button class="btn-primary mp-btn" data-mp-conectar type="button">⚡ Conectar meu Mercado Pago</button>
      <small class="mp-nota">Você vai pra página do Mercado Pago, entra na sua conta e autoriza. Depois volta pra cá sozinho.</small>
    </div>`;
}

function _listaHtml(j) {
  const itens = (j.itens || []).filter(i => i.recebido);
  const r = resumoRecebimentos(itens);
  const linhas = itens.map(i => `<div class="mp-item${i.status !== 'approved' ? ' mp-item-off' : ''}">
      <div class="mp-item-tx"><b>${_esc(i.quem || i.descricao || 'Recebimento')}</b>
        <small>${_esc(METODO[i.metodo] || i.metodo || '')} · ${_esc(_data(i.data))}${STATUS[i.status] ? ` · ${STATUS[i.status]}` : ''}</small></div>
      <div class="mp-item-v">${brl(i.valor)}${i.liquido && i.liquido < i.valor ? `<small>caiu ${brl(i.liquido)}</small>` : ''}</div>
    </div>`).join('');
  return `<div class="mp-res">
      <div class="mp-res-tit">Últimos ${j.dias || 30} dias</div>
      <div class="rx-nums">
        <div><small>Entrou</small><b>${brl(r.bruto)}</b></div>
        <div><small>Taxas</small><b>${brl(r.taxas)}</b></div>
        <div><small>Caiu na conta</small><b>${brl(r.liquido)}</b></div>
      </div>
      <small class="mp-nota">${r.qtd} ${r.qtd === 1 ? 'recebimento' : 'recebimentos'}. Em breve isso vira lançamento automático no seu financeiro.</small>
    </div>
    ${linhas || '<div class="ag-vazio">Nada entrou nos últimos 30 dias.</div>'}
    <button class="ag-linkbtn danger mp-desc" data-mp-desc type="button">Desconectar Mercado Pago</button>`;
}

async function _clique(e) {
  if (e.target.closest('[data-mp-conectar]')) {
    const b = e.target.closest('[data-mp-conectar]'); b.disabled = true; b.textContent = 'Abrindo o Mercado Pago…';
    try { await conectarMp(); }
    catch (er) { showToast(er.message, 'error'); b.disabled = false; b.textContent = '⚡ Conectar meu Mercado Pago'; }
    return;
  }
  if (e.target.closest('[data-mp-desc]')) {
    const ok = await confirmModal({ title: 'Desconectar o Mercado Pago?', message: 'O Falcon para de ver o que entra na sua conta, e as rifas com Mercado Pago param de confirmar sozinhas.', confirmText: 'Desconectar', danger: true });
    if (!ok) return;
    try { await desconectarMp(); showToast('Mercado Pago desconectado.', 'success'); _carregar(); }
    catch (er) { showToast(er.message, 'error'); }
  }
}
