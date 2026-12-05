// ═══════════════════════════════════════════════════════════════
// anuncios.js — 📣 Anúncios: Google Ads e Meta Ads conectados (Élton, 05/12/2026)
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1: SERVIDOR (Edge Function "anuncios": status, conectar, resumo, desconectar)
// BLOCO 2: CONTAS (soma das contas, custo por contato)
// BLOCO 3: TELA (aba Meta | Google, período, totais, contas e campanhas)
// ─────────────────────────────────────────────────────────────
// Fase 1 = SÓ LER os resultados. Fase 2 = criar anúncio simples pelo Falcon
// (sempre com o valor na tela e "Confirmar"; a cobrança é no cartão da pessoa
// cadastrado na Meta/Google, o Falcon nunca toca no dinheiro).
// ═══════════════════════════════════════════════════════════════
import { supabase } from './config-supabase.js';
import { showToast, confirmModal } from './aviso-tela.js';
import { trapModalBack } from './modal-voltar.js';

const FN_URL = 'https://snbxaudykjpqqgocgaoz.supabase.co/functions/v1/anuncios';

// === BLOCO 1: SERVIDOR ===
async function _jwt() {
  const { data: s } = await supabase.auth.getSession();
  const jwt = s?.session?.access_token;
  if (!jwt) throw new Error('Sessão expirada');
  return jwt;
}

async function _chamar(acao, body = {}) {
  const r = await fetch(FN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await _jwt()}` },
    body: JSON.stringify({ acao, ...body }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.ok === false) throw new Error(j.erro || 'Não deu pra falar com o servidor');
  return j;
}

export const statusAnuncios = () => _chamar('status');
export const resumoAnuncios = (provedor, periodo) => _chamar('resumo', { provedor, periodo });
export const desconectarAnuncios = provedor => _chamar('desconectar', { provedor });

// Vai pro Google/Meta autorizar; a volta cai em /?anuncios=ok (tela-inicio reabre aqui)
export async function conectarAnuncios(provedor) {
  try { localStorage.setItem('falcon_anuncios_aba', provedor); } catch { /* sem storage */ }
  const j = await _chamar('iniciar', { provedor });
  if (!j.url) throw new Error(j.erro || 'Não deu pra iniciar a conexão');
  location.href = j.url;
}

// === BLOCO 2: CONTAS ===
// Soma as contas da pessoa (cada uma pode ter várias campanhas)
export function somarContas(contas = []) {
  const ok = contas.filter(c => !c.erro);
  const s = k => ok.reduce((t, c) => t + (Number(c[k]) || 0), 0);
  const contatos = s('conversas') + s('cadastros') + s('conversoes');
  const gasto = s('gasto');
  return {
    gasto, impressoes: s('impressoes'), alcance: ok.some(c => c.alcance != null) ? s('alcance') : null,
    cliques: s('cliques'), conversas: s('conversas'), cadastros: s('cadastros'), conversoes: s('conversoes'),
    contatos, custoContato: contatos ? gasto / contatos : null,
  };
}

// === BLOCO 3: TELA ===
const _esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = n => 'R$ ' + (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = n => (Number(n) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 });
const SVG_VOLTAR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M11 19l-7-7 7-7"/></svg>';

const REDES = {
  meta: { nome: 'Meta Ads', onde: 'Facebook, Instagram e WhatsApp', ic: '📘' },
  google: { nome: 'Google Ads', onde: 'Pesquisa, YouTube e Maps', ic: '🔎' },
};
const PERIODOS = [['hoje', 'Hoje'], ['7d', '7 dias'], ['mes', 'Este mês'], ['mes_passado', 'Mês passado']];

let _ov = null, _st = null;
let _aba = 'meta', _periodo = 'mes';

export async function abrirAnuncios() {
  if (document.getElementById('anu-ov')) return;
  try { _aba = localStorage.getItem('falcon_anuncios_aba') === 'google' ? 'google' : 'meta'; } catch { /* sem storage */ }
  _ov = document.createElement('div');
  _ov.className = 'modal-overlay'; _ov.id = 'anu-ov';
  _ov.innerHTML = `<div class="modal ag-modal"><div class="ag-corpo">
    <div class="ag-header">
      <button class="fr-voltar" data-anu-voltar type="button" aria-label="Voltar">${SVG_VOLTAR}</button>
      <div class="ag-title">📣 Campanhas</div>
    </div>
    <div class="ag-scroll" id="anu-scroll">
      <div class="tab-switch" id="anu-abas">
        <button class="tab-btn" data-anu-aba="meta" type="button">📘 Meta</button>
        <button class="tab-btn" data-anu-aba="google" type="button">🔎 Google</button>
      </div>
      <div id="anu-corpo"><div class="ag-load">Carregando…</div></div>
    </div>
  </div></div>`;
  document.body.appendChild(_ov);
  trapModalBack(() => { _ov?.remove(); _ov = null; });
  _ov.querySelector('[data-anu-voltar]').addEventListener('click', () => history.back());
  _ov.querySelector('#anu-scroll').addEventListener('click', _clique);
  _pintarAbas();
  try { _st = await statusAnuncios(); }
  catch (e) { _corpo(`<div class="ag-erro">Não deu pra ver as conexões.<br><small>${_esc(e.message)}</small></div>`); return; }
  _mostrar();
}

const _corpo = html => { const c = _ov?.querySelector('#anu-corpo'); if (c) c.innerHTML = html; };

function _pintarAbas() {
  _ov?.querySelectorAll('[data-anu-aba]').forEach(b => {
    const p = b.dataset.anuAba, ok = _st?.[p]?.conectado;
    b.classList.toggle('active', p === _aba);
    b.innerHTML = `${REDES[p].ic} ${p === 'meta' ? 'Meta' : 'Google'}${ok ? ' <span class="anu-on" aria-label="conectado">●</span>' : ''}`;
  });
}

function _mostrar() {
  _pintarAbas();
  const s = _st?.[_aba] || {};
  if (!s.conectado) { _corpo(_telaConectar(_aba, s.expirou)); return; }
  _corpo(`<div class="mp-ok">✅ <b>${REDES[_aba].nome} conectado.</b> Por enquanto o Falcon só lê os resultados. Quem paga os anúncios é o cartão cadastrado na sua conta ${_aba === 'meta' ? 'da Meta' : 'do Google'}.</div>
    <div class="camp-fchips anu-per">${PERIODOS.map(([k, t]) => `<button type="button" class="camp-fchip${k === _periodo ? ' sel' : ''}" data-anu-per="${k}">${t}</button>`).join('')}</div>
    <div id="anu-res"></div>
    <button class="mp-desc-btn" data-anu-desc type="button">Desconectar ${REDES[_aba].nome}</button>`);
  _carregarResumo();
}

function _telaConectar(p, expirou) {
  const r = REDES[p];
  const pronta = p === 'google' || _st?.meta_pronta;
  return `<div class="mp-intro">
      ${expirou ? `<div class="anu-aviso">⏳ A conexão com o ${r.nome} venceu. Conecte de novo pra voltar a ver os resultados.</div>` : ''}
      <div class="mp-intro-tit">Seus anúncios ${p === 'meta' ? 'do Facebook, Instagram e WhatsApp' : 'do Google'} aqui dentro</div>
      <p>Conecte o ${r.nome} e veja, sem abrir outro app, quanto você investiu, quantas pessoas viram e quantos contatos chegaram.</p>
      <ul class="mp-lista-pts">
        <li>👀 Por enquanto o Falcon <b>só lê</b> os resultados.</li>
        <li>💳 Quem paga os anúncios continua sendo o seu cartão, direto ${p === 'meta' ? 'na Meta' : 'no Google'}.</li>
        <li>🔌 Você desconecta quando quiser.</li>
      </ul>
      ${pronta
        ? `<button class="btn-primary mp-btn" data-anu-conectar="${p}" type="button">⚡ Conectar ${r.nome}</button>
           <small class="mp-nota">Você vai pra página ${p === 'meta' ? 'do Facebook' : 'do Google'}, entra na sua conta e autoriza. Depois volta pra cá sozinho.</small>
           ${p === 'google' ? '<small class="mp-nota">Se aparecer "O Google não verificou este app", toque em <b>Avançado</b> e depois em <b>Acessar Estilo Falcon</b>. A verificação do Falcon está em andamento.</small>' : ''}`
        : `<button class="btn-primary mp-btn" type="button" disabled>Em breve</button>
           <small class="mp-nota">A conexão com a Meta está quase pronta.</small>`}
    </div>`;
}

async function _carregarResumo() {
  const box = _ov?.querySelector('#anu-res'); if (!box) return;
  box.innerHTML = `<div class="ag-load">Buscando no ${REDES[_aba].nome}…</div>`;
  const pedido = `${_aba}|${_periodo}`;
  try {
    const j = await resumoAnuncios(_aba, _periodo);
    if (pedido !== `${_aba}|${_periodo}` || !_ov) return;   // trocou no meio
    if (j.conectado === false) { _st[_aba] = { conectado: false, expirou: !!j.expirou }; _mostrar(); return; }
    box.innerHTML = _resumoHtml(j.contas || []);
  } catch (e) {
    if (pedido === `${_aba}|${_periodo}`) box.innerHTML = `<div class="ag-erro">Não deu pra buscar os resultados.<br><small>${_esc(e.message)}</small></div>`;
  }
}

// Os números que importam: investiu, alcance, cliques e contatos (+ quanto custou cada contato)
function _numeros(x, rede) {
  const contatoRot = rede === 'google' ? '🎯 Conversões' : '💬 Contatos';
  return `<div class="rx-nums anu-nums">
      <div><small>💸 Investido</small><b>${brl(x.gasto)}</b></div>
      <div><small>${x.alcance != null ? '👀 Alcance' : '👀 Vezes exibido'}</small><b>${num(x.alcance != null ? x.alcance : x.impressoes)}</b></div>
      <div><small>👆 Cliques</small><b>${num(x.cliques)}</b></div>
      <div><small>${contatoRot}</small><b>${num(x.contatos ?? (x.conversas || 0) + (x.cadastros || 0) + (x.conversoes || 0))}</b></div>
    </div>`;
}

function _resumoHtml(contas) {
  if (!contas.length) {
    return `<div class="ag-vazio">Não achamos nenhuma conta de anúncio ativa ${_aba === 'meta' ? 'no seu Facebook' : 'no seu Google'}.<br><small>Se você anuncia por outra conta, desconecte e conecte de novo com ela.</small></div>`;
  }
  const t = somarContas(contas);
  const detalhe = _aba === 'meta' && t.contatos
    ? `<small class="mp-nota">💬 ${num(t.conversas)} ${t.conversas === 1 ? 'conversa' : 'conversas'} no WhatsApp/Direct/Messenger · 📝 ${num(t.cadastros)} ${t.cadastros === 1 ? 'cadastro' : 'cadastros'}${t.custoContato ? ` · cada contato custou <b>${brl(t.custoContato)}</b>` : ''}</small>`
    : t.custoContato ? `<small class="mp-nota">Cada conversão custou <b>${brl(t.custoContato)}</b>.</small>` : '';
  const varias = contas.length > 1;
  return `<div class="mp-res">
      ${varias ? `<div class="mp-res-tit">Somando suas ${contas.length} contas</div>` : ''}
      ${_numeros(t, _aba)}
      ${detalhe}
      ${_ondeHtml(contas)}
      ${!t.gasto && !t.impressoes ? '<small class="mp-nota">Nenhum anúncio rodou nesse período.</small>' : ''}
    </div>
    ${contas.map(c => _contaHtml(c, varias)).join('')}`;
}

// 📍 Onde o anúncio apareceu (só Meta): soma as contas por plataforma, com barrinha do gasto
const PLATAFORMAS = {
  instagram: '📸 Instagram', facebook: '📘 Facebook', whatsapp: '🟢 WhatsApp',
  messenger: '💬 Messenger', threads: '🧵 Threads', audience_network: '🌐 Outros apps e sites',
};
function _ondeHtml(contas) {
  const soma = new Map();
  contas.filter(c => !c.erro).forEach(c => (c.onde || []).forEach(o => {
    const x = soma.get(o.plataforma) || { gasto: 0, contatos: 0 };
    x.gasto += o.gasto || 0; x.contatos += (o.conversas || 0) + (o.cadastros || 0);
    soma.set(o.plataforma, x);
  }));
  const lista = [...soma.entries()].sort((a, b) => b[1].gasto - a[1].gasto);
  if (lista.length < 2) return '';   // só um lugar: não precisa separar
  const topo = lista[0][1].gasto || 1;
  return `<div class="anu-onde">
      <div class="mp-cofre-grupo">📍 Onde apareceu</div>
      ${lista.map(([p, x]) => `<div class="anu-onde-l">
        <div class="anu-onde-t"><span>${_esc(PLATAFORMAS[p] || p)}</span><b>${brl(x.gasto)}</b></div>
        <div class="camp-fl-barra"><i style="width:${Math.round(x.gasto / topo * 100)}%"></i></div>
        ${x.contatos ? `<small>${num(x.contatos)} ${x.contatos === 1 ? 'contato' : 'contatos'}${x.gasto ? ` · ${brl(x.gasto / x.contatos)} cada` : ''}</small>` : ''}
      </div>`).join('')}
    </div>`;
}

function _contaHtml(c, varias) {
  if (c.erro) return `<div class="anu-conta"><div class="mp-res-tit">${_esc(c.nome)}</div><div class="ag-erro"><small>Não deu pra ler essa conta: ${_esc(c.erro)}</small></div></div>`;
  const camps = c.campanhas || [];
  return `<div class="anu-conta">
      <div class="mp-res-tit">${_esc(c.nome)}${c.moeda && c.moeda !== 'BRL' ? ` <small>(${_esc(c.moeda)})</small>` : ''}</div>
      ${varias ? _numeros(c, _aba) : ''}
      ${camps.length ? `<div class="mp-cofre-grupo">Campanhas</div>${camps.map(x => {
        const cont = (x.conversas || 0) + (x.cadastros || 0) + (x.conversoes || 0);
        return `<div class="mp-cofre anu-camp">
          <div class="mp-item-tx"><b>${_esc(x.nome)}</b>
            <small>${x.alcance ? `${num(x.alcance)} pessoas` : `${num(x.impressoes)} exibições`} · ${num(x.cliques)} cliques${cont ? ` · ${num(cont)} ${_aba === 'google' ? 'conversões' : 'contatos'}` : ''}${cont && x.gasto ? ` · ${brl(x.gasto / cont)} cada` : ''}</small></div>
          <div class="mp-item-v">${brl(x.gasto)}</div>
        </div>`; }).join('')}` : '<small class="mp-nota">Nenhuma campanha rodou nesse período.</small>'}
    </div>`;
}

async function _clique(e) {
  const aba = e.target.closest('[data-anu-aba]');
  if (aba) {
    if (aba.dataset.anuAba === _aba || !_st) return;
    _aba = aba.dataset.anuAba;
    try { localStorage.setItem('falcon_anuncios_aba', _aba); } catch { /* sem storage */ }
    _mostrar(); return;
  }
  const per = e.target.closest('[data-anu-per]');
  if (per) {
    if (per.dataset.anuPer === _periodo) return;
    _periodo = per.dataset.anuPer;
    _ov.querySelectorAll('[data-anu-per]').forEach(b => b.classList.toggle('sel', b.dataset.anuPer === _periodo));
    _carregarResumo(); return;
  }
  const con = e.target.closest('[data-anu-conectar]');
  if (con) {
    const p = con.dataset.anuConectar;
    con.disabled = true; con.textContent = `Abrindo ${p === 'meta' ? 'o Facebook' : 'o Google'}…`;
    try { await conectarAnuncios(p); }
    catch (er) { showToast(er.message, 'error'); con.disabled = false; con.textContent = `⚡ Conectar ${REDES[p].nome}`; }
    return;
  }
  if (e.target.closest('[data-anu-desc]')) {
    const r = REDES[_aba];
    const ok = await confirmModal({ title: 'Tem certeza que quer desconectar?', message: `O Falcon para de ver os resultados dos seus anúncios no ${r.nome}. Seus anúncios continuam rodando normalmente lá. Dá pra conectar de novo depois.`, confirmText: 'Sim, desconectar', cancelText: 'Não, manter conectado', danger: true });
    if (!ok) return;
    try {
      await desconectarAnuncios(_aba);
      _st[_aba] = { conectado: false };
      showToast(`${r.nome} desconectado.`, 'success');
      _mostrar();
    } catch (er) { showToast(er.message, 'error'); }
  }
}
