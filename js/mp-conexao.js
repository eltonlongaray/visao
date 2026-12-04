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
// mes = 'AAAA-MM' (mês inteiro)
export async function lerRecebimentos(mes) {
  return await _chamar('recebimentos', { mes });
}

// Cofrinho de CONTA (ex.: "Internet Casa - Dia 10"): guardar e usar pra pagar é o normal, sem vermelho.
// Reserva/objetivo: o saldo do mês (guardou − resgatou) importa.
export const ehCofreDeConta = nome => /\bdia\s*\d/i.test(String(nome || ''));

// Marcas que a pessoa põe nos movimentos (ex.: "esse Pix de outra conta é a renda Uber")
// ficam em fin_raiox.dados.mp_marcas = { [id do pagamento]: { fonte, nome } }
async function _lerMarcas() {
  const { lerRaioX } = await import('./raio-x.js');
  return (await lerRaioX())?.mp_marcas || {};
}
async function _salvarMarca(id, marca) {
  const { lerRaioX, salvarRaioX } = await import('./raio-x.js');
  const d = (await lerRaioX()) || {};
  d.mp_marcas = { ...(d.mp_marcas || {}) };
  if (marca) d.mp_marcas[id] = marca; else delete d.mp_marcas[id];
  await salvarRaioX(d);
  return d.mp_marcas;
}
// Opções de "de qual renda": fontes de renda (Negócios) + rendas do Raio-X, sem repetir
async function _opcoesRenda() {
  const nomes = new Map();
  try { const { lerFontes } = await import('./renda.js'); (await lerFontes()).forEach(f => nomes.set(String(f.nome).toLowerCase(), `${f.icone || '💼'} ${f.nome}`)); } catch {}
  try { const { lerRaioX } = await import('./raio-x.js'); ((await lerRaioX())?.rendas || []).forEach(r => { const n = String(r.nome || '').trim(); if (n && !nomes.has(n.toLowerCase())) nomes.set(n.toLowerCase(), `💵 ${n}`); }); } catch {}
  return [...nomes.values()];
}

const METODO = { bank_transfer: '⚡ Pix', account_money: '💙 Saldo MP', credit_card: '💳 Crédito', debit_card: '💳 Débito', ticket: '🧾 Boleto', prepaid_card: '💳 Pré-pago' };
const STATUS = { approved: '', pending: '⏳ pendente', in_process: '⏳ em análise', rejected: '✖ recusado', cancelled: '✖ cancelado', refunded: '↩ devolvido', charged_back: '↩ contestado' };

// tipo vem da função: 'entrada' (dinheiro novo), 'transferencia' (de outra conta da própria pessoa),
// 'gasto' (pagou com o saldo do MP), 'cofre' (guardou/resgatou nos cofrinhos — não é renda nem gasto)
export function resumoMovimentos(itens = []) {
  const ok = itens.filter(i => i.status === 'approved');
  const soma = t => ok.filter(i => i.tipo === t).reduce((s, i) => s + i.valor, 0);
  const cofres = {};
  ok.filter(i => i.tipo === 'cofre').forEach(i => {
    const c = cofres[i.cofre || 'Cofrinho'] ||= { guardou: 0, resgatou: 0, conta: ehCofreDeConta(i.cofre) };
    c[i.direcao === 'guardou' ? 'guardou' : 'resgatou'] += i.valor;
  });
  const entradas = ok.filter(i => i.tipo === 'entrada');
  const taxas = entradas.reduce((s, i) => s + Math.max(0, i.valor - (i.liquido || i.valor)), 0);
  return { entrada: soma('entrada'), transferencia: soma('transferencia'), gasto: soma('gasto'), taxas, cofres };
}

// === BLOCO 3: TELA ===
const _esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = n => 'R$ ' + (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const _data = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
const SVG_VOLTAR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M11 19l-7-7 7-7"/></svg>';

let _ov = null;
const _mesDe = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
let _mes = _mesDe(new Date());
let _j = null, _marcas = {}, _rendas = [];
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const _nomeMes = m => { const [y, mm] = m.split('-').map(Number); return `${MESES[mm - 1]} ${y}`; };
const _somaMes = (m, n) => { const [y, mm] = m.split('-').map(Number); return _mesDe(new Date(y, mm - 1 + n, 1)); };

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
  _ov.querySelector('#mp-scroll').addEventListener('change', _mudouMarca);
  _mes = _mesDe(new Date());
  await _carregar();
}

async function _carregar() {
  const box = _ov?.querySelector('#mp-scroll'); if (!box) return;
  box.innerHTML = '<div class="ag-load">Carregando…</div>';
  let conectado = false;
  try { conectado = await mpConectado(); }
  catch (e) { box.innerHTML = `<div class="ag-erro">Não deu pra ver a conexão.<br><small>${_esc(e.message)}</small></div>`; return; }
  if (!conectado) { box.innerHTML = _telaConectar(); return; }
  box.innerHTML = `<div class="mp-ok">✅ <b>Mercado Pago conectado.</b> O Falcon só lê o que entra: quem mexe no dinheiro é só você.</div>
    <div class="mp-meses" id="mp-meses"></div>
    <div id="mp-lista"></div>
    <button class="mp-desc-btn" data-mp-desc type="button">Desconectar Mercado Pago</button>`;
  [_marcas, _rendas] = await Promise.all([_lerMarcas().catch(() => ({})), _opcoesRenda().catch(() => [])]);
  await _carregarMes();
}

async function _carregarMes() {
  const nav = _ov?.querySelector('#mp-meses'), lista = _ov?.querySelector('#mp-lista'); if (!nav || !lista) return;
  const atual = _mesDe(new Date());
  nav.innerHTML = `<button class="mp-mes-btn" data-mp-mes="-1" type="button" aria-label="Mês anterior">‹</button>
    <b>${_mes === atual ? 'Este mês' : _nomeMes(_mes)}</b>
    <button class="mp-mes-btn" data-mp-mes="1" type="button" aria-label="Próximo mês" ${_mes >= atual ? 'disabled' : ''}>›</button>`;
  lista.innerHTML = '<div class="ag-load">Buscando no Mercado Pago…</div>';
  const pedido = _mes;
  try {
    const j = await lerRecebimentos(_mes);
    if (pedido !== _mes || !_ov) return;   // trocou de mês no meio
    if (j.connected === false) { _ov.querySelector('#mp-scroll').innerHTML = _telaConectar(); return; }
    _j = j;
    lista.innerHTML = _listaHtml(j);
  } catch (e) {
    if (pedido === _mes) lista.innerHTML = `<div class="ag-erro">Não deu pra buscar no Mercado Pago.<br><small>${_esc(e.message)}</small></div>`;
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

const TIPO = {
  entrada: { rot: '💰 Dinheiro novo', sinal: '+', cls: 'mp-v-mais' },
  transferencia: { rot: '🔁 De outra conta sua', sinal: '', cls: '' },
  gasto: { rot: '🛒 Pagou pelo MP', sinal: '−', cls: 'mp-v-menos' },
};

const SO_TRANSF = '__transf';

function _marcaSelect(i) {
  const m = _marcas[i.id]?.fonte || '';
  const opts = _rendas.map(n => `<option value="${_esc(n)}"${m === n ? ' selected' : ''}>${_esc(n)}</option>`).join('');
  return `<label class="mp-marca"><span>De qual renda?</span>
    <select class="rx-sel" data-mp-marca="${_esc(i.id)}" aria-label="De qual renda veio esse dinheiro">
      <option value=""${!m ? ' selected' : ''}>Escolher…</option>${opts}
      ${m && m !== SO_TRANSF && !_rendas.includes(m) ? `<option value="${_esc(m)}" selected>${_esc(m)}</option>` : ''}
      <option value="${SO_TRANSF}"${m === SO_TRANSF ? ' selected' : ''}>🔁 Só transferência (não é renda)</option>
    </select></label>`;
}

function _listaHtml(j) {
  const itens = j.itens || [];
  const r = resumoMovimentos(itens);
  // Pix de outra conta sua que ela marcou como renda conta como dinheiro novo (ex.: Uber via Next)
  const transfRenda = itens.filter(i => i.tipo === 'transferencia' && i.status === 'approved' && _marcas[i.id]?.fonte && _marcas[i.id].fonte !== SO_TRANSF)
    .reduce((s, i) => s + i.valor, 0);
  const linhas = itens.filter(i => i.tipo !== 'cofre').map(i => {
    const t = TIPO[i.tipo] || TIPO.gasto;
    const marca = _marcas[i.id]?.fonte;
    const nome = i.tipo === 'entrada' ? (i.quem || i.descricao || 'Recebimento')
      : i.tipo === 'transferencia' ? (marca && marca !== SO_TRANSF ? marca : 'Veio de outra conta sua')
      : (i.descricao || 'Pagamento');
    return `<div class="mp-item${i.status !== 'approved' ? ' mp-item-off' : ''}${i.tipo === 'transferencia' ? ' mp-item-transf' : ''}">
      <div class="mp-item-linha">
        <div class="mp-item-tx"><b>${_esc(nome)}</b>
          <small>${t.rot} · ${_esc(METODO[i.metodo] || '')} · ${_esc(_data(i.data))}${STATUS[i.status] ? ` · ${STATUS[i.status]}` : ''}</small></div>
        <div class="mp-item-v ${t.cls}">${t.sinal}${brl(i.valor)}${i.tipo === 'entrada' && i.liquido && i.liquido < i.valor ? `<small>caiu ${brl(i.liquido)}</small>` : ''}</div>
      </div>
      ${i.tipo === 'transferencia' && i.status === 'approved' ? _marcaSelect(i) : ''}
    </div>`;
  }).join('');
  const ordena = (a, b) => (b[1].guardou - b[1].resgatou) - (a[1].guardou - a[1].resgatou);
  const todos = Object.entries(r.cofres);
  const reservas = todos.filter(([, c]) => !c.conta).sort(ordena);
  const contas = todos.filter(([, c]) => c.conta).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'));
  const cofresHtml = todos.length ? `<div class="mp-res">
      <div class="mp-res-tit">🐷 Seus cofrinhos no Mercado Pago</div>
      <small class="mp-nota mp-nota-top">Guardar e resgatar não é ganho nem gasto: é o seu dinheiro mudando de lugar.</small>
      ${reservas.length ? `<div class="mp-cofre-grupo">Reservas e objetivos</div>` : ''}
      ${reservas.map(([nome, c]) => { const liq = c.guardou - c.resgatou; return `<div class="mp-cofre">
        <div class="mp-item-tx"><b>${_esc(nome)}</b><small>guardou ${brl(c.guardou)} · resgatou ${brl(c.resgatou)}</small></div>
        <div class="mp-item-v ${liq >= 0 ? 'mp-v-mais' : 'mp-v-menos'}">${liq >= 0 ? '+' : '−'}${brl(Math.abs(liq))}</div>
      </div>`; }).join('')}
      ${contas.length ? `<div class="mp-cofre-grupo">Contas do mês <small>(separar e depois usar pra pagar é o normal)</small></div>` : ''}
      ${contas.map(([nome, c]) => `<div class="mp-cofre">
        <div class="mp-item-tx"><b>${_esc(nome)}</b><small>separou ${brl(c.guardou)}${c.resgatou ? ` · usou ${brl(c.resgatou)}` : ''}</small></div>
      </div>`).join('')}
    </div>` : '';
  const vazio = _mes === _mesDe(new Date()) ? 'Nada entrou nem saiu neste mês ainda.' : 'Nada entrou nem saiu nesse mês.';
  return `<div class="mp-res">
      <div class="rx-nums">
        <div><small>💰 Dinheiro novo</small><b>${brl(r.entrada + transfRenda)}</b></div>
        <div><small>🔁 De contas suas</small><b>${brl(r.transferencia - transfRenda)}</b></div>
        <div><small>🛒 Pagou pelo MP</small><b>${brl(r.gasto)}</b></div>
      </div>
      ${r.transferencia ? `<small class="mp-nota">🔁 O que veio de outra conta sua não conta duas vezes. Se for renda (ex.: Uber que cai no outro banco e você passa pra cá), diga de qual renda é lá embaixo: ela passa pro dinheiro novo.</small>` : ''}
      ${r.taxas ? `<small class="mp-nota">Taxas do Mercado Pago nas vendas: ${brl(r.taxas)}.</small>` : ''}
      ${j.total > (j.itens || []).length ? `<small class="mp-nota">Mostrando os ${(j.itens || []).length} movimentos mais recentes de ${j.total}.</small>` : ''}
    </div>
    ${cofresHtml}
    ${linhas ? `<div class="mp-res-tit mp-sub">Movimentações</div>${linhas}` : `<div class="ag-vazio">${vazio}</div>`}`;
}

async function _mudouMarca(e) {
  const sel = e.target.closest('[data-mp-marca]'); if (!sel) return;
  const id = sel.dataset.mpMarca, v = sel.value;
  sel.disabled = true;
  try {
    _marcas = await _salvarMarca(id, v ? { fonte: v } : null);
    if (_j) { const sc = _ov?.querySelector('#mp-scroll'); const top = sc?.scrollTop || 0; _ov.querySelector('#mp-lista').innerHTML = _listaHtml(_j); if (sc) sc.scrollTop = top; }
    showToast(v === SO_TRANSF ? 'Marcado como transferência.' : v ? 'Renda anotada ✓' : 'Marcação tirada.', 'success');
  } catch (er) { showToast(`Não salvou: ${er.message}`, 'error'); sel.disabled = false; }
}

async function _clique(e) {
  const nav = e.target.closest('[data-mp-mes]');
  if (nav) {
    const prox = _somaMes(_mes, Number(nav.dataset.mpMes));
    if (prox > _mesDe(new Date())) return;
    _mes = prox; _carregarMes(); return;
  }
  if (e.target.closest('[data-mp-conectar]')) {
    const b = e.target.closest('[data-mp-conectar]'); b.disabled = true; b.textContent = 'Abrindo o Mercado Pago…';
    try { await conectarMp(); }
    catch (er) { showToast(er.message, 'error'); b.disabled = false; b.textContent = '⚡ Conectar meu Mercado Pago'; }
    return;
  }
  if (e.target.closest('[data-mp-desc]')) {
    const ok = await confirmModal({ title: 'Tem certeza que quer desconectar?', message: 'O Falcon para de ver o que entra e sai da sua conta do Mercado Pago, e as rifas com Mercado Pago param de confirmar sozinhas. Dá pra conectar de novo depois.', confirmText: 'Sim, desconectar', cancelText: 'Não, manter conectado', danger: true });
    if (!ok) return;
    try { await desconectarMp(); showToast('Mercado Pago desconectado.', 'success'); _carregar(); }
    catch (er) { showToast(er.message, 'error'); }
  }
}
