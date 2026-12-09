// ═══════════════════════════════════════════════════════════════
// mp-conexao.js — 🔗 Mercado Pago no Financeiro (Élton, 04/12/2026)
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1: CONEXÃO (está conectado? conectar, desconectar) — mesma conexão da Rifa
// BLOCO 2: MOVIMENTOS, MARCAS E REGRAS (via Edge Function quick-service; marcas no fin_raiox)
// BLOCO 3: TELA (conectar · semana ou mês · pra onde foi o dinheiro · cofres · movimentações)
// ─────────────────────────────────────────────────────────────
// Decisão do Élton: o Mercado Pago é o "banco central" da pessoa: os cofres ficam lá e o
// dinheiro das outras contas vai pra lá. O Falcon só LÊ (nunca move dinheiro).
// Custo zero pro usuário: a leitura não tem taxa.
// ═══════════════════════════════════════════════════════════════
import { supabase } from './config-supabase.js';
import { showToast, confirmModal } from './aviso-tela.js';
import { trapModalBack } from './modal-voltar.js';
import { periodo, andar, mesesDo, mesesBusca, diaISO, dataEfetiva, valorEfetivo } from './entradas.js';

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

// === BLOCO 2: MOVIMENTOS, MARCAS E REGRAS ===
// mes = 'AAAA-MM' (mês inteiro)
export async function lerRecebimentos(mes) {
  return await _chamar('recebimentos', { mes });
}

// Cofrinho de CONTA (ex.: "Internet Casa - Dia 10"): guardar e usar pra pagar é o normal.
// Reserva/objetivo: o saldo do período (guardou − resgatou) importa.
export const ehCofreDeConta = nome => /\bdia\s*\d/i.test(String(nome || ''));

// O que saiu, classificado (Élton, 09/12): aporte = cofre ou negócio; investimento = mercado financeiro
export const CATS = { fixo: '📌 Gasto fixo', variavel: '🛍️ Gasto variável', cofre: '🐷 Aporte no cofre', negocio: '💼 Aporte no negócio', investimento: '📈 Investimento', conta_negocio: '🏢 Conta do negócio', trabalho: '⛽ Gasolina e custo do trabalho' };
// Negócio (Élton, 09/12): APORTE = dinheiro teu (guardado, salário CLT) que vai pro negócio crescer → não é gasto
// teu, é dinheiro que o negócio te deve. CONTA DO NEGÓCIO = conta paga com dinheiro do negócio → fica fora do
// teu resultado e entra no financeiro do negócio. Os dois guardam valor/data na marca, pra tela do negócio somar.
export const DO_NEGOCIO = ['negocio', 'conta_negocio'];
export const DEVOLUCAO = '__dev:';   // marca.fonte de um Pix que é o negócio te devolvendo o aporte
const _chaveDesc = d => String(d || '').trim().toLowerCase().replace(/\s+/g, ' ');
// Categoria do movimento: a marca dele; senão, a regra pela descrição
export function catDe(i, marcas = {}, regras = {}) {
  if (marcas[i.id]?.cat) return { cat: marcas[i.id].cat, regra: false };
  const r = i.descricao ? regras[_chaveDesc(i.descricao)] : '';
  return { cat: r || '', regra: !!r };
}

// Tudo fica em fin_raiox.dados: mp_marcas = { [id]: { fonte?, cat? } } · mp_regras = { [descrição]: cat }
async function _mexerDados(fn) {
  const { lerRaioX, salvarRaioX } = await import('./raio-x.js');
  const d = (await lerRaioX()) || {};
  fn(d);
  await salvarRaioX(d);
  return d;
}
async function _lerDados() {
  const { lerRaioX } = await import('./raio-x.js');
  const d = (await lerRaioX()) || {};
  return { marcas: d.mp_marcas || {}, regras: d.mp_regras || {} };
}
async function _salvarMarca(id, campos) {
  const d = await _mexerDados(d => {
    const m = { ...(d.mp_marcas || {}) }, novo = { ...(m[id] || {}), ...campos };
    Object.keys(novo).forEach(k => { if (!novo[k]) delete novo[k]; });
    if (Object.keys(novo).length) m[id] = novo; else delete m[id];
    d.mp_marcas = m;
  });
  return d.mp_marcas;
}
async function _salvarRegra(desc, cat) {
  const d = await _mexerDados(d => {
    const r = { ...(d.mp_regras || {}) };
    if (cat) r[_chaveDesc(desc)] = cat; else delete r[_chaveDesc(desc)];
    d.mp_regras = r;
  });
  return d.mp_regras;
}
// Opções de "de qual renda": fontes de renda (Negócios) + rendas do Raio-X, sem repetir
async function _lerNegocios() {
  try { const { lerFontes } = await import('./renda.js'); return (await lerFontes()).map(f => ({ id: f.id, nome: `${f.icone || '💼'} ${f.nome}` })); }
  catch { return []; }
}
async function _opcoesRenda() {
  const nomes = new Map();
  try { const { lerFontes } = await import('./renda.js'); (await lerFontes()).forEach(f => nomes.set(String(f.nome).toLowerCase(), `${f.icone || '💼'} ${f.nome}`)); } catch {}
  try { const { lerRaioX } = await import('./raio-x.js'); ((await lerRaioX())?.rendas || []).forEach(r => { const n = String(r.nome || '').trim(); if (n && !nomes.has(n.toLowerCase())) nomes.set(n.toLowerCase(), `💵 ${n}`); }); } catch {}
  return [...nomes.values()];
}

const METODO = { bank_transfer: '⚡ Pix', account_money: '💙 Saldo MP', credit_card: '💳 Crédito', debit_card: '💳 Débito', ticket: '🧾 Boleto', prepaid_card: '💳 Pré-pago' };
const STATUS = { approved: '', pending: '⏳ pendente', in_process: '⏳ em análise', rejected: '✖ recusado', cancelled: '✖ cancelado', refunded: '↩ devolvido', charged_back: '↩ contestado' };
const SO_TRANSF = '__transf';
// Pix mandado pra alguém = saiu da conta; o resto (cartão, boleto, saldo) = pagou pelo MP
const _saiu = i => i.tipo === 'gasto' && i.metodo === 'bank_transfer';

// tipo vem da função: 'entrada' (alguém te pagou), 'transferencia' (de outra conta tua),
// 'gasto' (saiu com o saldo do MP), 'cofre' (guardou/resgatou nos cofrinhos: não é renda nem gasto)
export function resumoMovimentos(itens = [], marcas = {}, regras = {}) {
  const ok = itens.filter(i => i.status === 'approved');
  const soma = f => ok.filter(f).reduce((s, i) => s + i.valor, 0);
  const cofres = {};
  ok.filter(i => i.tipo === 'cofre').forEach(i => {
    const c = cofres[i.cofre || 'Cofrinho'] ||= { guardou: 0, resgatou: 0, conta: ehCofreDeConta(i.cofre) };
    c[i.direcao === 'guardou' ? 'guardou' : 'resgatou'] += i.valor;
  });
  const reservas = Object.values(cofres).filter(c => !c.conta), deConta = Object.values(cofres).filter(c => c.conta);
  const fonteDe = i => marcas[i.id]?.fonte || '';
  const ehDev = i => i.tipo === 'transferencia' && fonteDe(i).startsWith(DEVOLUCAO);
  const ehRenda = i => i.tipo === 'entrada' || (i.tipo === 'transferencia' && fonteDe(i) && fonteDe(i) !== SO_TRANSF && !ehDev(i));
  const porCat = {};
  ok.filter(i => i.tipo === 'gasto').forEach(i => { const c = catDe(i, marcas, regras).cat || 'sem'; porCat[c] = (porCat[c] || 0) + i.valor; });
  const rendaItens = ok.filter(ehRenda);
  // Dinheiro na mão (ganhou no app − caiu na conta); o que foi pra gasolina com ele já é gasto (Élton, 09/12)
  const gasMao = rendaItens.reduce((s, i) => s + (Number(marcas[i.id]?.gas) || 0), 0);
  const dinheiro = rendaItens.reduce((s, i) => s + (valorEfetivo(i, marcas) - i.valor), 0) - gasMao;
  const taxas = ok.filter(i => i.tipo === 'entrada').reduce((s, i) => s + Math.max(0, i.valor - (i.liquido || i.valor)), 0);
  return {
    entrou: soma(i => i.tipo === 'entrada' || i.tipo === 'transferencia'),
    deOutraConta: soma(i => i.tipo === 'transferencia' && !fonteDe(i)),   // só o que ainda falta dizer de onde veio
    saiu: soma(_saiu), pagou: soma(i => i.tipo === 'gasto' && !_saiu(i)),
    renda: rendaItens.reduce((s, i) => s + valorEfetivo(i, marcas), 0), dinheiro, gasMao, devolvido: soma(ehDev), porCat, taxas, cofres,
    guardou: reservas.reduce((s, c) => s + c.guardou, 0), resgatou: reservas.reduce((s, c) => s + c.resgatou, 0),
    // Cofre de CONTA (Élton, 09/12): separar já é o gasto; pagar com o dinheiro dele não conta de novo
    separado: deConta.reduce((s, c) => s + c.guardou, 0), usado: deConta.reduce((s, c) => s + c.resgatou, 0),
  };
}

// === BLOCO 3: TELA ===
const _esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = n => 'R$ ' + (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const _data = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
const _dataBr = s => s.slice(8, 10) + '/' + s.slice(5, 7);
const SVG_VOLTAR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M11 19l-7-7 7-7"/></svg>';
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

let _ov = null;
let _p = periodo('mes', diaISO(new Date()));   // semana (seg→dom) ou mês
let _cache = {};                                 // AAAA-MM → resposta do MP (não busca o mesmo mês de novo)
let _j = null, _marcas = {}, _regras = {}, _rendas = [], _negocios = [];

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
  _ov.querySelector('#mp-scroll').addEventListener('change', _mudou);
  _p = periodo(localStorage.getItem('falcon_mp_tipo') === 'semana' ? 'semana' : 'mes', diaISO(new Date()));
  _cache = {};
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
    <div id="mp-per"></div>
    <div id="mp-lista"></div>
    <button class="mp-desc-btn" data-mp-desc type="button">Desconectar Mercado Pago</button>`;
  const [dados, rendas, negocios] = await Promise.all([_lerDados().catch(() => ({ marcas: {}, regras: {} })), _opcoesRenda().catch(() => []), _lerNegocios()]);
  _marcas = dados.marcas; _regras = dados.regras; _rendas = rendas; _negocios = negocios;
  await _carregarPeriodo();
}

function _rotuloPeriodo() {
  const hoje = diaISO(new Date()), agora = hoje >= _p.ini && hoje <= _p.fim;
  if (_p.tipo === 'mes') { const [y, m] = _p.ini.split('-').map(Number); return agora ? 'Este mês' : `${MESES[m - 1]} ${y}`; }
  return agora ? 'Esta semana' : `${_dataBr(_p.ini)} a ${_dataBr(_p.fim)}`;
}

async function _carregarPeriodo() {
  const nav = _ov?.querySelector('#mp-per'), lista = _ov?.querySelector('#mp-lista'); if (!nav || !lista) return;
  const hoje = diaISO(new Date());
  nav.innerHTML = `<div class="tab-switch mp-tipo">
      <button class="tab-btn ${_p.tipo === 'semana' ? 'active' : ''}" data-mp-tipo="semana" type="button">Semana</button>
      <button class="tab-btn ${_p.tipo === 'mes' ? 'active' : ''}" data-mp-tipo="mes" type="button">Mês</button>
    </div>
    <div class="mp-meses">
      <button class="mp-mes-btn" data-mp-andar="-1" type="button" aria-label="Anterior">‹</button>
      <b>${_rotuloPeriodo()}</b>
      <button class="mp-mes-btn" data-mp-andar="1" type="button" aria-label="Próximo" ${_p.fim >= hoje ? 'disabled' : ''}>›</button>
    </div>`;
  lista.innerHTML = '<div class="ag-load">Buscando no Mercado Pago…</div>';
  const pedido = _p;
  try {
    // O resultado do MÊS aparece sempre (Élton, 09/12): na semana, busca também o mês dela (o da quinta-feira)
    const mesRef = _mesDaSemana(_p), meses = [...new Set([...mesesBusca(_p), mesRef])];
    const resp = await Promise.all(meses.map(async m => _cache[m] ||= await lerRecebimentos(m)));
    if (pedido !== _p || !_ov) return;   // trocou de período no meio
    if (resp.some(j => j.connected === false)) { _ov.querySelector('#mp-scroll').innerHTML = _telaConectar(); return; }
    const vistos = new Set();
    const itens = resp.flatMap(j => j.itens || []).filter(i => {
      const d = dataEfetiva(i, _marcas);   // renda lançada do app conta na semana trabalhada
      if (vistos.has(i.id) || d < _p.ini || d > _p.fim) return false;
      vistos.add(i.id); return true;
    });
    const vistosMes = new Set();
    const mesItens = _p.tipo === 'semana' ? meses.flatMap(m => _cache[m]?.itens || []).filter(i => dataEfetiva(i, _marcas).slice(0, 7) === mesRef && !vistosMes.has(i.id) && vistosMes.add(i.id)) : null;
    _j = { itens, mesItens, mesRef, cortado: resp.some(j => j.total > (j.itens || []).length) };
    lista.innerHTML = _listaHtml(_j);
    _guardarDoNegocio(itens);
  } catch (e) {
    if (pedido === _p) lista.innerHTML = `<div class="ag-erro">Não deu pra buscar no Mercado Pago.<br><small>${_esc(e.message)}</small></div>`;
  }
}

function _mesDaSemana(p) {
  if (p.tipo === 'mes') return p.ini.slice(0, 7);
  const [y, m, d] = p.ini.split('-').map(Number);
  return diaISO(new Date(y, m - 1, d + 3)).slice(0, 7);
}
// Item do negócio marcado pela REGRA ainda não tem valor/data guardados: guarda, pra tela do negócio somar
async function _guardarDoNegocio(itens) {
  const faltam = itens.filter(i => i.status === 'approved' && i.tipo === 'gasto' && !_marcas[i.id]?.valor && DO_NEGOCIO.includes(catDe(i, _marcas, _regras).cat));
  if (!faltam.length) return;
  try {
    const d = await _mexerDados(d => {
      const m = { ...(d.mp_marcas || {}) };
      faltam.forEach(i => { m[i.id] = { ...(m[i.id] || {}), ..._fotoNegocio(i, catDe(i, _marcas, _regras).cat, m[i.id]?.neg) }; });
      d.mp_marcas = m;
    });
    _marcas = d.mp_marcas;
  } catch (e) { console.warn('[mp] guardar do negócio:', e); }
}
// Valor, data e negócio do movimento (só pros do negócio; o resto não precisa guardar nada)
function _fotoNegocio(i, cat, neg) {
  if (!DO_NEGOCIO.includes(cat)) return { valor: '', data: '', neg: '', desc: '' };
  return { valor: i.valor, data: diaISO(new Date(i.data)), desc: String(i.descricao || '').slice(0, 60), neg: neg || (_negocios.length === 1 ? _negocios[0].id : '') };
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

function _marcaSelect(i) {
  const m = _marcas[i.id]?.fonte || '';
  const opts = _rendas.map(n => `<option value="${_esc(n)}"${m === n ? ' selected' : ''}>${_esc(n)}</option>`).join('');
  return `<label class="mp-marca"><span>De qual renda?</span>
    <select class="rx-sel" data-mp-marca="${_esc(i.id)}" aria-label="De qual renda veio esse dinheiro">
      <option value=""${!m ? ' selected' : ''}>Escolher…</option>${opts}
      ${m && m !== SO_TRANSF && !_rendas.includes(m) ? `<option value="${_esc(m)}" selected>${_esc(m)}</option>` : ''}
      <option value="${SO_TRANSF}"${m === SO_TRANSF ? ' selected' : ''}>🔁 Só transferência (não é renda)</option>
      ${_negocios.map(n => `<option value="${DEVOLUCAO}${_esc(n.id)}"${m === DEVOLUCAO + n.id ? ' selected' : ''}>↩️ Devolução de aporte · ${_esc(n.nome)}</option>`).join('')}
    </select></label>`;
}
// Qual negócio (só quando tem mais de um)
function _negSelect(i, cat) {
  if (!DO_NEGOCIO.includes(cat) || _negocios.length < 2) return '';
  const n = _marcas[i.id]?.neg || '';
  return `<label class="mp-marca"><span>Qual negócio?</span>
    <select class="rx-sel" data-mp-neg="${_esc(i.id)}" aria-label="De qual negócio">
      <option value=""${!n ? ' selected' : ''}>Escolher…</option>
      ${_negocios.map(x => `<option value="${_esc(x.id)}"${n === x.id ? ' selected' : ''}>${_esc(x.nome)}</option>`).join('')}
    </select></label>`;
}

// O que foi esse gasto? + regra pela descrição
function _catSelect(i) {
  const { cat, regra } = catDe(i, _marcas, _regras), desc = String(i.descricao || '').trim();
  const temRegra = desc && _regras[_chaveDesc(desc)];
  return `<label class="mp-marca"><span>O que foi?</span>
    <select class="rx-sel" data-mp-cat="${_esc(i.id)}" aria-label="O que foi esse gasto">
      <option value=""${!cat ? ' selected' : ''}>Escolher…</option>
      ${Object.entries(CATS).map(([k, t]) => `<option value="${k}"${cat === k ? ' selected' : ''}>${t}</option>`).join('')}
    </select></label>
    ${!desc ? '' : temRegra ? `<small class="mp-regra">↻ ${regra ? 'Marcado pela regra' : 'Tem regra'}: tudo que vier como “${_esc(desc)}” fica ${_esc(CATS[temRegra])}. <button class="mt-link-mini" data-mp-regra-tirar="${_esc(i.id)}" type="button">Tirar a regra</button></small>`
      : cat ? `<button class="mt-link-mini mp-regra" data-mp-regra="${_esc(i.id)}" type="button">↻ Marcar sempre assim o que vier como “${_esc(desc)}”</button>` : ''}
    ${_negSelect(i, cat)}`;
}

function _linhaItem(i) {
  const marca = _marcas[i.id]?.fonte;
  let rot, cls = '', sinal = '', nome;
  if (i.tipo === 'entrada') { rot = '⬇️ Entrou na conta'; cls = 'mp-v-mais'; sinal = '+'; nome = i.quem || i.descricao || 'Recebimento'; }
  else if (i.tipo === 'transferencia') {
    rot = '🔁 De outra conta sua';
    const dev = marca?.startsWith(DEVOLUCAO) && _negocios.find(n => DEVOLUCAO + n.id === marca);
    nome = dev ? `↩️ ${dev.nome} te devolveu` : marca && marca !== SO_TRANSF ? marca : 'Veio de outra conta sua';
  }
  else { rot = _saiu(i) ? '⬆️ Saiu da conta' : '🛒 Pagou pelo MP'; cls = 'mp-v-menos'; sinal = '−'; nome = i.descricao || 'Pagamento'; }
  const ok = i.status === 'approved';
  return `<div class="mp-item${ok ? '' : ' mp-item-off'}${i.tipo === 'transferencia' ? ' mp-item-transf' : ''}">
      <div class="mp-item-linha">
        <div class="mp-item-tx"><b>${_esc(nome)}</b>
          <small>${rot} · ${_esc(METODO[i.metodo] || '')} · ${_esc(_data(i.data))}${STATUS[i.status] ? ` · ${STATUS[i.status]}` : ''}</small></div>
        <div class="mp-item-v ${cls}">${sinal}${brl(i.valor)}${i.tipo === 'entrada' && i.liquido && i.liquido < i.valor ? `<small>caiu ${brl(i.liquido)}</small>` : ''}</div>
      </div>
      ${ok && i.tipo === 'transferencia' ? _marcaSelect(i) : ''}
      ${ok && _ehRendaItem(i) ? _ganhoHtml(i) : ''}
      ${ok && i.tipo === 'gasto' ? _catSelect(i) : ''}
    </div>`;
}

// Renda que pode ter "quanto ganhou no app" (entrada, ou Pix de outra conta marcado como renda)
const _ehRendaItem = i => i.tipo === 'entrada' || (i.tipo === 'transferencia' && _marcas[i.id]?.fonte && _marcas[i.id].fonte !== SO_TRANSF && !_marcas[i.id].fonte.startsWith(DEVOLUCAO));
let _ganhoAberto = null;   // id do item com o formulário aberto
// Semana anterior à do pagamento (a Uber paga na segunda o que você rodou na semana passada)
const _semanaPassada = i => andar(periodo('semana', diaISO(new Date(i.data))), -1);
function _ganhoHtml(i) {
  const m = _marcas[i.id] || {}, ganho = Number(m.ganho) || 0;
  if (_ganhoAberto === i.id) {
    const sp = _semanaPassada(i);
    return `<div class="mp-ganho-form">
      <label class="mp-marca"><span>Quanto ganhou no app?</span><input class="rx-sel" data-mp-ganho-v inputmode="decimal" placeholder="R$ 0,00" value="${ganho ? ganho.toFixed(2).replace('.', ',') : ''}"></label>
      <label class="mp-marca"><span>⛽ Do dinheiro na mão, quanto foi pra gasolina?</span><input class="rx-sel" data-mp-ganho-gas inputmode="decimal" placeholder="R$ 0,00" value="${Number(m.gas) ? Number(m.gas).toFixed(2).replace('.', ',') : ''}"></label>
      <button class="mt-link-mini mp-regra" data-mp-gas-tudo="${_esc(i.id)}" type="button">⛽ Foi tudo pra gasolina</button>
      <small class="mp-nota">Gasolina paga por Pix (ou o Pix pro pai na segunda) não entra aqui: marque o Pix como ⛽ Gasolina nas saídas.</small>
      <label class="mp-marca"><span>Conta em qual semana?</span><select class="rx-sel" data-mp-ganho-ref>
        <option value="${sp.fim}"${!m.ref || m.ref === sp.fim ? ' selected' : ''}>Semana passada (${_dataBr(sp.ini)} a ${_dataBr(sp.fim)})</option>
        <option value=""${m.ganho && !m.ref ? ' selected' : ''}>No dia que caiu (${_dataBr(diaISO(new Date(i.data)))})</option>
      </select></label>
      <div class="mp-ganho-bts"><button class="btn-primary" data-mp-ganho-ok="${_esc(i.id)}" type="button">Salvar</button>
        ${ganho ? `<button class="btn-secondary" data-mp-ganho-tirar="${_esc(i.id)}" type="button">Tirar</button>` : ''}
        <button class="btn-secondary" data-mp-ganho-x type="button">Cancelar</button></div>
    </div>`;
  }
  if (!ganho) return `<button class="mt-link-mini mp-regra" data-mp-ganho="${_esc(i.id)}" type="button">🧾 Ganhou mais do que caiu? Lançar quanto ganhou no app</button>`;
  const gas = Number(m.gas) || 0, dif = ganho - i.valor - gas;
  return `<small class="mp-regra">🧾 Ganhou ${brl(ganho)} no app${m.ref ? ` · conta na semana até ${_dataBr(m.ref)}` : ''} · caiu ${brl(i.valor)}${gas ? ` · ⛽ gasolina ${brl(gas)}` : ''}${dif > 0 ? ` · 💵 na mão ${brl(dif)}` : ''} <button class="mt-link-mini" data-mp-ganho="${_esc(i.id)}" type="button">Editar</button></small>`;
}

function _listaHtml(j) {
  const itens = j.itens || [];
  const r = resumoMovimentos(itens, _marcas, _regras);
  const linhas = itens.filter(i => i.tipo !== 'cofre').map(_linhaItem).join('');
  // Cofres: guardar em verde, resgatar em branco (nada de vermelho: resgatar não é erro, Élton 09/12)
  const ordena = (a, b) => (b[1].guardou - b[1].resgatou) - (a[1].guardou - a[1].resgatou);
  const todos = Object.entries(r.cofres);
  const reservas = todos.filter(([, c]) => !c.conta).sort(ordena);
  const contas = todos.filter(([, c]) => c.conta).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'));
  const cofresHtml = todos.length ? `<div class="mp-res">
      <div class="mp-res-tit">🐷 Seus cofrinhos no Mercado Pago</div>
      <small class="mp-nota mp-nota-top">Guardar e resgatar não é ganho nem gasto: é o seu dinheiro mudando de lugar.</small>
      ${reservas.length ? `<div class="mp-cofre-grupo">Reservas e objetivos</div>` : ''}
      ${reservas.map(([nome, c]) => { const liq = c.guardou - c.resgatou; return `<div class="mp-cofre">
        <div class="mp-item-tx"><b>${_esc(nome)}</b><small>guardou <span class="mp-v-mais">${brl(c.guardou)}</span> · resgatou ${brl(c.resgatou)}</small></div>
        <div class="mp-item-v ${liq >= 0 ? 'mp-v-mais' : 'mp-v-neutro'}">${liq > 0 ? '+' : liq < 0 ? '−' : ''}${brl(Math.abs(liq))}</div>
      </div>`; }).join('')}
      ${contas.length ? `<div class="mp-cofre-grupo">Contas do mês <small>(o que você separa já conta como gasto fixo; pagar com ele não conta de novo)</small></div>` : ''}
      ${contas.map(([nome, c]) => `<div class="mp-cofre">
        <div class="mp-item-tx"><b>${_esc(nome)}</b><small>separou ${brl(c.guardou)}${c.resgatou ? ` · usou ${brl(c.resgatou)}` : ''}</small></div>
      </div>`).join('')}
    </div>` : '';
  const agrupado = itens.length ? _resultadoHtml(r, _p.tipo === 'semana' ? 'da semana' : 'do mês') : '';
  // Na semana, o resultado do mês aparece junto (Élton, 09/12: "tem que aparecer sempre")
  const doMes = j.mesItens ? _resultadoHtml(resumoMovimentos(j.mesItens, _marcas, _regras), `do mês · ${MESES[Number(j.mesRef.slice(5, 7)) - 1]}`, true) : '';
  const vazio = `Nada entrou nem saiu ${_p.tipo === 'semana' ? 'nessa semana' : 'nesse mês'}${_rotuloPeriodo().startsWith('Est') ? ' ainda' : ''}.`;
  return `<div class="mp-res">
      <div class="rx-nums">
        <div><small>⬇️ Entrou na conta</small><b class="${r.entrou ? 'mp-v-mais' : ''}">${brl(r.entrou)}</b></div>
        <div><small>⬆️ Saiu da conta</small><b class="${r.saiu ? 'mp-v-menos' : ''}">${brl(r.saiu)}</b></div>
        <div><small>🛒 Pagou pelo MP</small><b class="${r.pagou ? 'mp-v-menos' : ''}">${brl(r.pagou)}</b></div>
      </div>
      ${r.deOutraConta ? `<small class="mp-nota">🔁 ${brl(r.deOutraConta)} do que entrou veio de outra conta sua e ainda não conta como renda. Se for renda (ex.: Uber que cai no outro banco e você passa pra cá) ou o negócio te devolvendo, diga lá embaixo.</small>` : ''}
      ${r.taxas ? `<small class="mp-nota">Taxas do Mercado Pago nas vendas: ${brl(r.taxas)}.</small>` : ''}
      ${j.cortado ? `<small class="mp-nota">O Mercado Pago mandou só os 500 movimentos mais recentes do mês.</small>` : ''}
    </div>
    ${agrupado}
    ${doMes}
    ${cofresHtml}
    ${linhas ? `<div class="mp-res-tit mp-sub">Movimentações</div>${linhas}` : `<div class="ag-vazio">${vazio}</div>`}`;
}

// Resultado (Élton, 09/12): ganhos − gastos. Aporte e investimento NÃO são gasto: é o que sobrou mudando de
// lugar (continua teu). Sem classificar conta como gasto até ela dizer o que foi. Conta do negócio fica fora.
function _resultadoHtml(r, titulo, curto = false) {
  const fixo = r.porCat.fixo || 0, variavel = r.porCat.variavel || 0, semCat = r.porCat.sem || 0;
  const trabalho = (r.porCat.trabalho || 0) + (r.gasMao || 0);   // Pix da gasolina + gasolina paga com o dinheiro da mão
  // A conta conta como gasto quando ela SEPARA no cofre da conta (toda semana um pedaço). No dia de pagar,
  // o que saiu do cofre da conta abate o pagamento, senão a semana do vencimento fica no vermelho sem motivo.
  const pagos = fixo + variavel + semCat + trabalho, abate = Math.min(r.usado, pagos);
  const gastos = pagos + r.separado - abate, sobrou = r.renda - gastos;
  const aCofre = r.guardou + (r.porCat.cofre || 0), aInvest = r.porCat.investimento || 0, aNeg = r.porCat.negocio || 0, cNeg = r.porCat.conta_negocio || 0;
  const naConta = sobrou - aCofre - aInvest - aNeg - cNeg + r.resgatou + r.devolvido + (r.usado - abate) - r.dinheiro;
  const linha = (t, v, c = '', sinal = '') => `<div class="mp-grupo"><span>${t}</span><b class="${v ? c : 'mp-zero'}">${v ? sinal : ''}${brl(v)}</b></div>`;
  const topo = `<div class="mp-res-tit">📊 Resultado ${titulo}</div>
      ${linha('💰 Ganhos', r.renda, 'mp-v-mais', '+')}
      ${!curto && r.dinheiro + r.gasMao > 0 ? `<small class="mp-detalhe">💵 ${brl(r.dinheiro + r.gasMao)} disso veio em dinheiro, na mão${r.gasMao ? ` (⛽ ${brl(r.gasMao)} foi pra gasolina)` : ''}</small>` : ''}
      ${linha('🛒 Gastos', gastos, 'mp-v-menos', '−')}
      ${curto ? '' : `<small class="mp-detalhe">📌 fixos ${brl(fixo)} · 🛍️ variáveis ${brl(variavel)}${trabalho ? ` · ⛽ gasolina e trabalho ${brl(trabalho)}` : ''}${semCat ? ` · ❔ sem classificar ${brl(semCat)}` : ''}${r.separado ? ` · 🗓️ separado pras contas ${brl(r.separado)}` : ''}${abate ? ` · ✔️ pago com o cofre da conta −${brl(abate)}` : ''}</small>`}
      <div class="mp-grupo mp-total"><span>${sobrou >= 0 ? '✅ Sobrou' : '⚠️ Gastou mais do que ganhou'}</span><b class="${sobrou >= 0 ? 'mp-v-mais' : 'mp-v-menos'}">${sobrou > 0 ? '+' : sobrou < 0 ? '−' : ''}${brl(Math.abs(sobrou))}</b></div>`;
  if (curto) return `<div class="mp-res mp-res-mes">${topo}</div>`;
  return `<div class="mp-res">${topo}
      ${aCofre || aInvest || aNeg || cNeg || r.resgatou || r.devolvido || r.dinheiro > 0 ? `<div class="mp-cofre-grupo">Pra onde foi o que sobrou</div>
      ${linha('🐷 Aporte no cofre', aCofre, 'mp-v-mais')}
      ${linha('📈 Investimento', aInvest, 'mp-v-mais')}
      ${linha('💼 Aporte no negócio', aNeg, 'mp-v-mais')}
      ${cNeg ? linha('🏢 Contas do negócio', cNeg, 'mp-v-menos', '−') : ''}
      ${r.resgatou ? linha('↩️ Voltou dos cofres', r.resgatou, 'mp-v-neutro', '+') : ''}
      ${r.devolvido ? linha('↩️ O negócio te devolveu', r.devolvido, 'mp-v-neutro', '+') : ''}
      ${r.dinheiro > 0 ? linha('💵 Ficou em dinheiro, na mão', r.dinheiro, 'mp-v-neutro') : ''}
      <div class="mp-grupo"><span>${naConta >= 0 ? '🏦 Ficou na conta' : '🏦 Usou do saldo que já tinha'}</span><b class="mp-v-neutro">${brl(Math.abs(naConta))}</b></div>` : ''}
      ${semCat ? `<small class="mp-nota">❔ ${brl(semCat)} ainda sem dizer o que foi: entra como gasto até você escolher nas movimentações aqui embaixo.</small>` : ''}
      ${abate ? `<small class="mp-nota">✔️ ${brl(abate)} foi pago com o dinheiro do cofre da conta: já contou como gasto nas semanas em que você separou, então não conta de novo.</small>` : ''}
      ${cNeg ? `<small class="mp-nota">🏢 Conta do negócio não entra no teu resultado: ela aparece no Financeiro do negócio.</small>` : ''}
      <small class="mp-nota">Aporte e investimento não são gasto: é o que sobrou mudando de lugar, e continua sendo seu.</small>
    </div>`;
}

function _redesenhar() {
  if (!_j || !_ov) return;
  const sc = _ov.querySelector('#mp-scroll'), top = sc?.scrollTop || 0;
  _ov.querySelector('#mp-lista').innerHTML = _listaHtml(_j);
  if (sc) sc.scrollTop = top;
}
const _item = id => (_j?.itens || []).find(i => i.id === id);

async function _mudou(e) {
  const sel = e.target.closest('[data-mp-marca], [data-mp-cat], [data-mp-neg]'); if (!sel) return;
  const v = sel.value;
  sel.disabled = true;
  try {
    if (sel.dataset.mpNeg) {
      _marcas = await _salvarMarca(sel.dataset.mpNeg, { neg: v });
      showToast(v ? 'Negócio anotado ✓' : 'Marcação tirada.', 'success');
    } else if (sel.dataset.mpMarca) {
      const i = _item(sel.dataset.mpMarca), dev = v.startsWith(DEVOLUCAO);
      _marcas = await _salvarMarca(sel.dataset.mpMarca, { fonte: v, valor: dev && i ? i.valor : '', data: dev && i ? diaISO(new Date(i.data)) : '' });
      showToast(v === SO_TRANSF ? 'Marcado como transferência.' : dev ? 'Devolução anotada ✓' : v ? 'Renda anotada ✓' : 'Marcação tirada.', 'success');
    } else {
      const i = _item(sel.dataset.mpCat);
      _marcas = await _salvarMarca(sel.dataset.mpCat, { cat: v, ...(i ? _fotoNegocio(i, v, _marcas[i.id]?.neg) : {}) });
      // Voltou pra "Escolher…" num que vinha da regra: tira a regra também
      if (!v && i?.descricao && _regras[_chaveDesc(i.descricao)]) _regras = await _salvarRegra(i.descricao, '');
      showToast(v ? `${CATS[v]} ✓` : 'Marcação tirada.', 'success');
    }
    _redesenhar();
  } catch (er) { showToast(`Não salvou: ${er.message}`, 'error'); sel.disabled = false; }
}

async function _clique(e) {
  const tipo = e.target.closest('[data-mp-tipo]');
  if (tipo) {
    if (tipo.dataset.mpTipo === _p.tipo) return;
    localStorage.setItem('falcon_mp_tipo', tipo.dataset.mpTipo);
    _p = periodo(tipo.dataset.mpTipo, diaISO(new Date())); _carregarPeriodo(); return;
  }
  const nav = e.target.closest('[data-mp-andar]');
  if (nav) {
    const prox = andar(_p, Number(nav.dataset.mpAndar));
    if (prox.ini > diaISO(new Date())) return;
    _p = prox; _carregarPeriodo(); return;
  }
  const gAbrir = e.target.closest('[data-mp-ganho]');
  if (gAbrir) { _ganhoAberto = gAbrir.dataset.mpGanho; _redesenhar(); return; }
  if (e.target.closest('[data-mp-ganho-x]')) { _ganhoAberto = null; _redesenhar(); return; }
  const gTudo = e.target.closest('[data-mp-gas-tudo]');
  if (gTudo) {
    const form = gTudo.closest('.mp-ganho-form'), i = _item(gTudo.dataset.mpGasTudo), { valor } = await import('./raio-x.js');
    const resto = valor(form.querySelector('[data-mp-ganho-v]').value) - (i?.valor || 0);
    if (!(resto > 0)) return showToast('Primeiro coloque quanto ganhou no app', 'error');
    form.querySelector('[data-mp-ganho-gas]').value = resto.toFixed(2).replace('.', ',');
    return;
  }
  const gOk = e.target.closest('[data-mp-ganho-ok], [data-mp-ganho-tirar]');
  if (gOk) {
    const tirar = !!gOk.dataset.mpGanhoTirar, id = gOk.dataset.mpGanhoOk || gOk.dataset.mpGanhoTirar, form = gOk.closest('.mp-ganho-form');
    const { valor } = await import('./raio-x.js');
    const v = tirar ? 0 : valor(form.querySelector('[data-mp-ganho-v]').value);
    const gas = tirar ? 0 : valor(form.querySelector('[data-mp-ganho-gas]').value), it = _item(id);
    if (!tirar && !(v > 0)) return showToast('Coloque quanto você ganhou no app', 'error');
    if (gas > v - (it?.valor || 0) + 0.005) return showToast('A gasolina com o dinheiro da mão não pode passar do que veio na mão', 'error');
    gOk.disabled = true;
    try {
      _marcas = await _salvarMarca(id, { ganho: v || '', gas: gas || '', ref: tirar ? '' : form.querySelector('[data-mp-ganho-ref]').value });
      _ganhoAberto = null;
      showToast(tirar ? 'Tirado.' : 'Anotado ✓', 'success');
      _carregarPeriodo();   // a data pode ter mudado de semana
    } catch (er) { showToast(`Não salvou: ${er.message}`, 'error'); gOk.disabled = false; }
    return;
  }
  const rg = e.target.closest('[data-mp-regra], [data-mp-regra-tirar]');
  if (rg) {
    const tirar = !!rg.dataset.mpRegraTirar, i = _item(rg.dataset.mpRegra || rg.dataset.mpRegraTirar); if (!i) return;
    rg.disabled = true;
    try {
      _regras = await _salvarRegra(i.descricao, tirar ? '' : catDe(i, _marcas, _regras).cat);
      showToast(tirar ? 'Regra tirada.' : 'Pronto: os próximos já vêm marcados ✓', 'success');
      _redesenhar();
    } catch (er) { showToast(`Não salvou: ${er.message}`, 'error'); rg.disabled = false; }
    return;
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
