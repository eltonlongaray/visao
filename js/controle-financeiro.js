// ═══════════════════════════════════════════════════════════════
// controle-financeiro.js — 📊 Controle financeiro (Élton, 09/12/2026)
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1: IMPORTS, TEXTOS E ESTADO
// BLOCO 2: CARREGAR (Mercado Pago + transações da mão, semana ou mês)
// BLOCO 3: CLASSIFICAR (cada movimento cai em gasto, ganho ou transferência)
// BLOCO 4: DESENHO (abas por modalidade, resultado, extrato por dia, listas)
// BLOCO 5: FORMULÁRIO (registrar ou editar gasto, ganho e transferência)
// BLOCO 6: AÇÕES (cliques, mudanças, salvar, apagar)
// ─────────────────────────────────────────────────────────────
// Pedido do Élton (09/12), no modelo do Minhas Economias: UMA tela pra registrar todas as
// transações por modalidade e descrição, pessoal e negócio juntos (o negócio é um campo, não
// outra tela). Modalidades no topo, cada uma com a sua tela. O Mercado Pago entra sozinho.
// Regras que continuam valendo:
//  • Aporte (cofre, negócio) e investimento não são gasto: é o que sobrou mudando de lugar.
//  • Tirar do cofre nunca é vermelho; guardar é verde; gasto é vermelho.
//  • Conta separada no cofre de conta ("… - Dia N") é gasto quando separa; pagar com ele não conta de novo.
//  • Conta do negócio fica fora do resultado pessoal; o negócio te deve o que você aportou.
//  • O resultado do mês aparece sempre (na semana também).
// ═══════════════════════════════════════════════════════════════

// === BLOCO 1: IMPORTS, TEXTOS E ESTADO ===
import { showToast, confirmModal } from './aviso-tela.js';
import { trapModalBack } from './modal-voltar.js';
import { periodo, andar, mesesBusca, diaISO, dataEfetiva } from './entradas.js';
import * as MP from './mp-conexao.js';
import { lerTransacoes, salvarTransacao, apagarTransacao, contasUsadas, paraMovimento } from './transacoes.js';

const _esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = n => 'R$ ' + (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const _dataBr = s => String(s).slice(8, 10) + '/' + String(s).slice(5, 7);
const _hora = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
const SVG_VOLTAR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M11 19l-7-7 7-7"/></svg>';
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const ABAS = [['extrato', 'Extrato'], ['gasto', 'Gastos'], ['ganho', 'Ganhos'], ['transf', 'Transferências']];
const NOME = { gasto: 'gasto', ganho: 'ganho', transf: 'transferência' };
// Categorias que dá pra escolher num gasto (aporte e investimento são transferência)
const CATS_GASTO = ['fixo', 'variavel', 'trabalho', 'conta_negocio'];
const CATS_TRANSF = ['cofre', 'investimento', 'negocio'];
const NOVA = '__nova', NOVO_COFRE = '__novo_cofre';

let _ov = null, _aba = 'extrato', _p = null, _conectado = false;
let _cacheMp = {}, _cacheMan = {};          // AAAA-MM → movimentos (não busca o mesmo mês de novo)
let _marcas = {}, _regras = {}, _rendas = [], _negocios = [], _usadas = { contas: [], cofres: [] };
let _virt = {};                              // marcas das transações da mão (categoria, renda, negócio)
let _j = null;                               // { itens, mesItens, mesRef, cortado, erros }
let _form = null;                            // { tipo, t? } formulário aberto (t = editando)
let _mexidos = new Set();                    // classificados agora: continuam abertos no extrato (pra marcar a regra)
const _todas = () => ({ ..._marcas, ..._virt });

// === BLOCO 2: CARREGAR ===
export async function abrirControle() {
  if (document.getElementById('cf-ov')) return;
  _ov = document.createElement('div');
  _ov.className = 'modal-overlay'; _ov.id = 'cf-ov';
  _ov.innerHTML = `<div class="modal ag-modal"><div class="ag-corpo">
    <div class="ag-header">
      <button class="fr-voltar" data-cf-voltar type="button" aria-label="Voltar">${SVG_VOLTAR}</button>
      <div class="ag-title">📊 Controle financeiro</div>
    </div>
    <div class="ag-scroll" id="cf-scroll">
      <div class="tab-switch cf-abas" id="cf-abas"></div>
      <div id="cf-per"></div>
      <div id="cf-lista"><div class="ag-load">Carregando…</div></div>
    </div>
  </div></div>`;
  document.body.appendChild(_ov);
  trapModalBack(() => { _ov?.remove(); _ov = null; });
  _ov.querySelector('[data-cf-voltar]').addEventListener('click', () => history.back());
  const sc = _ov.querySelector('#cf-scroll');
  sc.addEventListener('click', _clique);
  sc.addEventListener('change', _mudou);
  sc.addEventListener('input', _digitou);
  sc.addEventListener('submit', _salvar);
  _aba = 'extrato'; _form = null; _cacheMp = {}; _cacheMan = {}; _mexidos = new Set();
  _p = periodo(localStorage.getItem('falcon_mp_tipo') === 'semana' ? 'semana' : 'mes', diaISO(new Date()));
  _pintarAbas();
  const [conectado, dados, rendas, negocios, usadas] = await Promise.all([
    MP.mpConectado().catch(() => false), MP.lerDadosFin().catch(() => ({ marcas: {}, regras: {} })),
    MP.opcoesRenda().catch(() => []), MP.lerNegocios(), contasUsadas().catch(() => ({ contas: [], cofres: [] })),
  ]);
  _conectado = conectado; _marcas = dados.marcas; _regras = dados.regras; _rendas = rendas; _negocios = negocios; _usadas = usadas;
  await _carregarPeriodo();
}

const _fimMes = m => { const [y, mo] = m.split('-').map(Number); return diaISO(new Date(y, mo, 0)); };
// Mês da semana = o mês da quinta-feira dela
function _mesDaSemana(p) {
  if (p.tipo === 'mes') return p.ini.slice(0, 7);
  const [y, m, d] = p.ini.split('-').map(Number);
  return diaISO(new Date(y, m - 1, d + 3)).slice(0, 7);
}

async function _carregarPeriodo() {
  if (!_ov) return;
  _pintarPeriodo();
  const lista = _ov.querySelector('#cf-lista');
  if (!_j) lista.innerHTML = '<div class="ag-load">Carregando…</div>';
  else lista.classList.add('cf-carregando');
  const pedido = _p, erros = [];
  const mesRef = _mesDaSemana(_p), meses = [...new Set([...mesesBusca(_p), mesRef])];
  const [mpResp, manRows] = await Promise.all([
    _conectado ? Promise.all(meses.map(async m => _cacheMp[m] ||= await MP.lerRecebimentos(m)))
      .catch(e => { erros.push(`Mercado Pago: ${e.message}`); return []; }) : [],
    Promise.all(meses.map(async m => _cacheMan[m] ||= await lerTransacoes(`${m}-01`, _fimMes(m))))
      .then(r => r.flat()).catch(e => { erros.push(e.message); return []; }),
  ]);
  if (pedido !== _p || !_ov) return;   // trocou de período no meio
  if (mpResp.some(j => j.connected === false)) { _conectado = false; _cacheMp = {}; }
  _virt = {};
  const man = manRows.map(t => { const { item, marca } = paraMovimento(t); _virt[item.id] = marca; return item; });
  const todos = [...(_conectado ? mpResp.flatMap(j => j.itens || []) : []), ...man];
  const m = _todas(), vistos = new Set(), vistosMes = new Set();
  const itens = todos.filter(i => { const d = dataEfetiva(i, m); if (vistos.has(i.id) || d < _p.ini || d > _p.fim) return false; vistos.add(i.id); return true; });
  const mesItens = _p.tipo === 'semana' ? todos.filter(i => dataEfetiva(i, m).slice(0, 7) === mesRef && !vistosMes.has(i.id) && vistosMes.add(i.id)) : null;
  _j = { itens, mesItens, mesRef, cortado: mpResp.some(j => j.total > (j.itens || []).length), erros };
  lista.classList.remove('cf-carregando');
  _pintarLista();
  _guardarDoNegocio(itens.filter(i => !i.manual));
}

// Item do negócio marcado pela REGRA ainda não tem valor/data guardados: guarda, pra tela do negócio somar
async function _guardarDoNegocio(itens) {
  const faltam = itens.filter(i => i.status === 'approved' && i.tipo === 'gasto' && !_marcas[i.id]?.valor && MP.DO_NEGOCIO.includes(MP.catDe(i, _marcas, _regras).cat));
  if (!faltam.length) return;
  try {
    const d = await MP.mexerDados(d => {
      const m = { ...(d.mp_marcas || {}) };
      faltam.forEach(i => { m[i.id] = { ...(m[i.id] || {}), ..._fotoNegocio(i, MP.catDe(i, _marcas, _regras).cat, m[i.id]?.neg) }; });
      d.mp_marcas = m;
    });
    _marcas = d.mp_marcas;
  } catch (e) { console.warn('[cf] guardar do negócio:', e); }
}
// Valor, data e negócio do movimento (só pros do negócio; o resto não precisa guardar nada)
function _fotoNegocio(i, cat, neg) {
  if (!MP.DO_NEGOCIO.includes(cat)) return { valor: '', data: '', neg: '', desc: '' };
  return { valor: i.valor, data: diaISO(new Date(i.data)), desc: String(i.descricao || '').slice(0, 60), neg: neg || (_negocios.length === 1 ? _negocios[0].id : '') };
}

// === BLOCO 3: CLASSIFICAR ===
const _fonte = i => _todas()[i.id]?.fonte || '';
const _ehDev = i => i.tipo === 'transferencia' && _fonte(i).startsWith(MP.DEVOLUCAO);
const _cat = i => MP.catDe(i, _todas(), _regras).cat;
// Cada movimento cai numa modalidade: gasto, ganho ou transferência
function _modal(i) {
  if (i.manual) return i.manual.tipo;
  if (i.tipo === 'entrada') return 'ganho';
  if (i.tipo === 'transferencia') { const f = _fonte(i); return f && f !== MP.SO_TRANSF && !_ehDev(i) ? 'ganho' : 'transf'; }
  if (i.tipo === 'gasto') return CATS_TRANSF.includes(_cat(i)) ? 'transf' : 'gasto';
  return 'transf';   // cofre, entre contas
}
// Precisa da pessoa: gasto sem categoria ou Pix de outra conta sem dizer o que é
const _pendente = i => i.status === 'approved' && !i.manual && ((i.tipo === 'gasto' && !_cat(i)) || (i.tipo === 'transferencia' && !_fonte(i)));
const _negNome = id => _negocios.find(n => n.id === id)?.nome || '💼 Negócio';
function _nomeConta(c) {
  if (!c) return '';
  if (c.startsWith('cofre:')) return `🐷 ${c.slice(6)}`;
  if (c.startsWith('negocio:')) return _negNome(c.slice(8));
  if (c === 'invest') return '📈 Investimento';
  return c;
}

// === BLOCO 4: DESENHO ===
function _pintarAbas() {
  _ov.querySelector('#cf-abas').innerHTML = ABAS.map(([k, t]) => `<button class="tab-btn ${_aba === k ? 'active' : ''}" data-cf-aba="${k}" type="button">${t}</button>`).join('');
}
function _rotuloPeriodo() {
  const hoje = diaISO(new Date()), agora = hoje >= _p.ini && hoje <= _p.fim;
  if (_p.tipo === 'mes') { const [y, m] = _p.ini.split('-').map(Number); return agora ? 'Este mês' : `${MESES[m - 1]} ${y}`; }
  return agora ? 'Esta semana' : `${_dataBr(_p.ini)} a ${_dataBr(_p.fim)}`;
}
function _pintarPeriodo() {
  const hoje = diaISO(new Date());
  _ov.querySelector('#cf-per').innerHTML = `<div class="tab-switch mp-tipo">
      <button class="tab-btn ${_p.tipo === 'semana' ? 'active' : ''}" data-cf-tipo="semana" type="button">Semana</button>
      <button class="tab-btn ${_p.tipo === 'mes' ? 'active' : ''}" data-cf-tipo="mes" type="button">Mês</button>
    </div>
    <div class="mp-meses">
      <button class="mp-mes-btn" data-cf-andar="-1" type="button" aria-label="Anterior">‹</button>
      <b>${_rotuloPeriodo()}</b>
      <button class="mp-mes-btn" data-cf-andar="1" type="button" aria-label="Próximo" ${_p.fim >= hoje ? 'disabled' : ''}>›</button>
    </div>`;
}
function _pintarLista() {
  if (!_j || !_ov) return;
  const sc = _ov.querySelector('#cf-scroll'), top = sc.scrollTop;
  _ov.querySelector('#cf-lista').innerHTML = _corpoHtml();
  sc.scrollTop = top;
}

const _ordem = (a, b) => (dataEfetiva(b, _todas()) + b.data).localeCompare(dataEfetiva(a, _todas()) + a.data);
const _linhaRes = (t, v, c = '', sinal = '') => `<div class="mp-grupo"><span>${t}</span><b class="${v ? c : 'mp-zero'}">${v ? sinal : ''}${brl(v)}</b></div>`;

function _corpoHtml() {
  const itens = [...(_j.itens || [])].sort(_ordem);
  const r = MP.resumoMovimentos(itens, _todas(), _regras);
  const doTipo = itens.filter(i => _aba === 'extrato' || _modal(i) === _aba);
  const vazio = `<div class="ag-vazio">Nenhum${_aba === 'transf' ? 'a' : ''} ${_aba === 'extrato' ? 'transação' : NOME[_aba]} ${_p.tipo === 'semana' ? 'nessa semana' : 'nesse mês'}${_rotuloPeriodo().startsWith('Est') ? ' ainda' : ''}.</div>`;
  const avisos = `${_j.erros.length ? `<div class="mp-nota cf-erro">⚠️ ${_j.erros.map(_esc).join(' · ')}</div>` : ''}
    ${_j.cortado ? '<small class="mp-nota">O Mercado Pago mandou só os 500 movimentos mais recentes do mês.</small>' : ''}`;
  let topo = '';
  if (_aba === 'extrato') {
    const pend = itens.filter(_pendente).length;
    const doMes = _j.mesItens ? _resultadoHtml(MP.resumoMovimentos(_j.mesItens, _todas(), _regras), `do mês · ${MESES[Number(_j.mesRef.slice(5, 7)) - 1]}`, true) : '';
    topo = `${_resultadoHtml(r, _p.tipo === 'semana' ? 'da semana' : 'do mês')}${doMes}
      <div class="cf-novos">
        <button class="btn-secondary cf-novo-gasto" data-cf-novo="gasto" type="button">＋ Gasto</button>
        <button class="btn-secondary cf-novo-ganho" data-cf-novo="ganho" type="button">＋ Ganho</button>
        <button class="btn-secondary" data-cf-novo="transf" type="button">＋ Transferência</button>
      </div>
      ${pend ? `<div class="cf-pend">❔ ${pend} ${pend === 1 ? 'movimento do Mercado Pago precisa' : 'movimentos do Mercado Pago precisam'} que você diga o que ${pend === 1 ? 'é' : 'são'}: estão marcados aqui embaixo.</div>` : ''}`;
  } else if (_aba === 'gasto') topo = _resumoGastos(r) + _formOuBotao('gasto');
  else if (_aba === 'ganho') topo = _resumoGanhos(itens, r) + _formOuBotao('ganho');
  else topo = _formOuBotao('transf') + _cofresHtml(r);
  const lista = !doTipo.length ? vazio : _aba === 'extrato' ? _porDia(doTipo) : `<div class="cf-lista">${doTipo.map(i => _linha(i, true)).join('')}</div>`;
  return `${avisos}${topo}${_aba === 'transf' && doTipo.length ? '<div class="mp-res-tit mp-sub">Transferências</div>' : ''}${lista}${_mpHtml()}`;
}

function _formOuBotao(tipo) {
  if (_form?.tipo === tipo) return _formHtml(tipo, _form.t);
  return `<button class="btn-primary cf-add" data-cf-novo="${tipo}" type="button">＋ Registrar ${NOME[tipo]}</button>`;
}

function _porDia(itens) {
  const m = _todas(), dias = new Map();
  for (const i of itens) { const d = dataEfetiva(i, m); if (!dias.has(d)) dias.set(d, []); dias.get(d).push(i); }
  return [...dias].map(([d, l]) => {
    const [y, mo, dd] = d.split('-').map(Number), dt = new Date(y, mo - 1, dd);
    return `<div class="cf-dia">${DIAS[dt.getDay()]}, ${dd} de ${MESES[mo - 1]}</div><div class="cf-lista">${l.map(i => _linha(i, false)).join('')}</div>`;
  }).join('');
}

// Uma linha: nome, modalidade · conta · categoria, valor. cheio = tela da modalidade (mostra tudo pra mexer)
function _linha(i, cheio) {
  const md = _modal(i), t = i.manual, ok = i.status === 'approved', cat = _cat(i);
  let nome, onde, oque = '', cls = 'mp-v-neutro', sinal = '';
  if (t) {
    nome = t.descricao;
    onde = t.tipo === 'transf' ? `${_nomeConta(t.conta)} → ${_nomeConta(t.destino)}` : `${t.tipo === 'gasto' ? 'pago com' : 'em'} ${_nomeConta(t.conta) || '—'}`;
  } else if (i.tipo === 'cofre') {
    nome = `🐷 ${i.cofre || 'Cofrinho'}`;
    onde = i.direcao === 'guardou' ? 'Mercado Pago → cofre' : 'cofre → Mercado Pago';
  } else {
    const dev = _ehDev(i) && _negocios.find(n => MP.DEVOLUCAO + n.id === _fonte(i));
    // Pix de outra conta marcado como renda: o nome é a renda (ex.: 🚗 Uber), não quem mandou
    nome = dev ? `↩️ ${dev.nome} te devolveu` : i.tipo === 'transferencia' ? (md === 'ganho' ? _fonte(i) : 'Veio de outra conta sua') : (i.descricao || i.quem || (i.tipo === 'entrada' ? 'Recebimento' : 'Pagamento'));
    onde = `🔗 Mercado Pago${MP.METODO[i.metodo] ? ' · ' + MP.METODO[i.metodo] : ''}`;
  }
  if (md === 'gasto') { cls = 'mp-v-menos'; sinal = '−'; oque = MP.CATS[cat] || '❔ sem classificar'; }
  else if (md === 'ganho') { cls = 'mp-v-mais'; sinal = '+'; oque = i.tipo !== 'transferencia' && _fonte(i) && !_fonte(i).startsWith('__') ? _fonte(i) : ''; }
  else {
    // Guardar (cofre, aporte, investimento) é verde; tirar do cofre e mudar de conta é branco: nunca vermelho
    if ((i.tipo === 'cofre' && i.direcao === 'guardou') || CATS_TRANSF.includes(cat)) cls = 'mp-v-mais';
    if (CATS_TRANSF.includes(cat)) oque = (MP.CATS[cat] || '') + (cat === 'negocio' && _todas()[i.id]?.neg ? ` · ${_negNome(_todas()[i.id].neg)}` : '');
    else if (i.tipo === 'transferencia' && !_fonte(i)) oque = '❔ de onde veio?';
  }
  const tipoTx = { gasto: '🔻 Gasto', ganho: '🔺 Ganho', transf: '🔁 Transferência' }[md];
  const quando = cheio ? _dataBr(dataEfetiva(i, _todas())) : (t ? '' : _hora(i.data));
  const sub = [_aba === 'extrato' ? tipoTx : '', onde, oque, quando, MP.STATUS[i.status] || ''].filter(Boolean).map(_esc).join(' · ');
  const mexer = ok && !t && (cheio || _pendente(i) || _mexidos.has(i.id));
  return `<div class="mp-item${ok ? '' : ' mp-item-off'}${_pendente(i) ? ' cf-item-pend' : ''}">
      <div class="mp-item-linha">
        <div class="mp-item-tx"><b>${_esc(nome)}</b><small>${sub}</small></div>
        <div class="mp-item-v ${cls}">${sinal}${brl(i.valor)}</div>
      </div>
      ${mexer && i.tipo === 'transferencia' ? _marcaSelect(i) : ''}
      ${mexer && i.tipo === 'entrada' && cheio ? _marcaSelect(i, true) : ''}
      ${mexer && cheio && md === 'ganho' ? _semanaSelect(i) : ''}
      ${mexer && i.tipo === 'gasto' ? _catSelect(i) : ''}
      ${t ? `<div class="cf-acoes"><button class="mt-link-mini" data-cf-editar="${_esc(t.id)}" type="button">✏️ Editar</button><button class="mt-link-mini" data-cf-apagar="${_esc(t.id)}" type="button">🗑️ Apagar</button></div>` : ''}
    </div>`;
}

// De qual renda (Pix de outra conta também pode ser só transferência ou o negócio devolvendo)
function _marcaSelect(i, soRenda = false) {
  const m = _marcas[i.id]?.fonte || '';
  const opts = _rendas.map(n => `<option value="${_esc(n)}"${m === n ? ' selected' : ''}>${_esc(n)}</option>`).join('');
  return `<label class="mp-marca"><span>${soRenda ? 'De qual renda?' : 'O que é?'}</span>
    <select class="rx-sel" data-mp-marca="${_esc(i.id)}" aria-label="De qual renda veio esse dinheiro">
      <option value=""${!m ? ' selected' : ''}>Escolher…</option>${opts}
      ${m && !m.startsWith('__') && !_rendas.includes(m) ? `<option value="${_esc(m)}" selected>${_esc(m)}</option>` : ''}
      ${soRenda ? '' : `<option value="${MP.SO_TRANSF}"${m === MP.SO_TRANSF ? ' selected' : ''}>🔁 Só transferência entre contas minhas</option>
      ${_negocios.map(n => `<option value="${MP.DEVOLUCAO}${_esc(n.id)}"${m === MP.DEVOLUCAO + n.id ? ' selected' : ''}>↩️ Devolução de aporte · ${_esc(n.nome)}</option>`).join('')}`}
    </select></label>`;
}
// Ganho que caiu na segunda mas é da semana passada (ex.: Uber)
function _semanaSelect(i) {
  const sp = andar(periodo('semana', diaISO(new Date(i.data))), -1), ref = _marcas[i.id]?.ref || '';
  return `<label class="mp-marca"><span>Conta em qual semana?</span>
    <select class="rx-sel" data-mp-ref="${_esc(i.id)}">
      <option value=""${!ref ? ' selected' : ''}>No dia que caiu (${_dataBr(diaISO(new Date(i.data)))})</option>
      <option value="${sp.fim}"${ref === sp.fim ? ' selected' : ''}>Semana passada (${_dataBr(sp.ini)} a ${_dataBr(sp.fim)})</option>
    </select></label>`;
}
function _negSelect(i, cat) {
  if (!MP.DO_NEGOCIO.includes(cat) || _negocios.length < 2) return '';
  const n = _marcas[i.id]?.neg || '';
  return `<label class="mp-marca"><span>Qual negócio?</span>
    <select class="rx-sel" data-mp-neg="${_esc(i.id)}" aria-label="De qual negócio">
      <option value=""${!n ? ' selected' : ''}>Escolher…</option>
      ${_negocios.map(x => `<option value="${_esc(x.id)}"${n === x.id ? ' selected' : ''}>${_esc(x.nome)}</option>`).join('')}
    </select></label>`;
}
// O que foi esse movimento? + regra pela descrição
function _catSelect(i) {
  const { cat, regra } = MP.catDe(i, _marcas, _regras), desc = String(i.descricao || '').trim();
  const temRegra = desc && _regras[MP.chaveDesc(desc)];
  return `<label class="mp-marca"><span>O que foi?</span>
    <select class="rx-sel" data-mp-cat="${_esc(i.id)}" aria-label="O que foi">
      <option value=""${!cat ? ' selected' : ''}>Escolher…</option>
      <optgroup label="Gasto">${CATS_GASTO.map(k => `<option value="${k}"${cat === k ? ' selected' : ''}>${MP.CATS[k]}</option>`).join('')}</optgroup>
      <optgroup label="Transferência (não é gasto)">${CATS_TRANSF.map(k => `<option value="${k}"${cat === k ? ' selected' : ''}>${MP.CATS[k]}</option>`).join('')}</optgroup>
    </select></label>
    ${!desc ? '' : temRegra ? `<small class="mp-regra">↻ ${regra ? 'Marcado pela regra' : 'Tem regra'}: tudo que vier como “${_esc(desc)}” fica ${_esc(MP.CATS[temRegra])}. <button class="mt-link-mini" data-mp-regra-tirar="${_esc(i.id)}" type="button">Tirar a regra</button></small>`
      : cat ? `<button class="mt-link-mini mp-regra" data-mp-regra="${_esc(i.id)}" type="button">↻ Marcar sempre assim o que vier como “${_esc(desc)}”</button>` : ''}
    ${_negSelect(i, cat)}`;
}

// Resultado: ganhos − gastos (aporte e investimento NÃO são gasto; conta do negócio fica fora)
function _resultadoHtml(r, titulo, curto = false) {
  const fixo = r.porCat.fixo || 0, variavel = r.porCat.variavel || 0, semCat = r.porCat.sem || 0;
  const trabalho = (r.porCat.trabalho || 0) + (r.gasMao || 0);
  // Conta separada no cofre de conta já é gasto quando separa; pagar com o dinheiro dele abate
  const pagos = fixo + variavel + semCat + trabalho, abate = Math.min(r.usado, pagos);
  const gastos = pagos + r.separado - abate, sobrou = r.renda - gastos;
  const aCofre = r.guardou + (r.porCat.cofre || 0), aInvest = r.porCat.investimento || 0, aNeg = r.porCat.negocio || 0, cNeg = r.porCat.conta_negocio || 0;
  const topo = `<div class="mp-res-tit">📊 Resultado ${titulo}</div>
      ${_linhaRes('🔺 Ganhos', r.renda, 'mp-v-mais', '+')}
      ${_linhaRes('🔻 Gastos', gastos, 'mp-v-menos', '−')}
      <div class="mp-grupo mp-total"><span>${sobrou >= 0 ? '✅ Sobrou' : '⚠️ Gastou mais do que ganhou'}</span><b class="${sobrou >= 0 ? 'mp-v-mais' : 'mp-v-menos'}">${sobrou > 0 ? '+' : sobrou < 0 ? '−' : ''}${brl(Math.abs(sobrou))}</b></div>`;
  if (curto) return `<div class="mp-res mp-res-mes">${topo}</div>`;
  return `<div class="mp-res">${topo}
      ${aCofre || aInvest || aNeg || cNeg ? `<div class="mp-cofre-grupo">Pra onde foi o que sobrou</div>
      ${aCofre ? _linhaRes('🐷 Aporte no cofre', aCofre, 'mp-v-mais') : ''}
      ${aInvest ? _linhaRes('📈 Investimento', aInvest, 'mp-v-mais') : ''}
      ${aNeg ? _linhaRes('💼 Aporte no negócio', aNeg, 'mp-v-mais') : ''}
      ${cNeg ? _linhaRes('🏢 Contas do negócio', cNeg, 'mp-v-menos', '−') : ''}` : ''}
      ${semCat ? `<small class="mp-nota">❔ ${brl(semCat)} ainda sem dizer o que foi: entra como gasto até você escolher.</small>` : ''}
      ${cNeg ? '<small class="mp-nota">🏢 Conta do negócio não entra no teu resultado: ela aparece no Financeiro do negócio.</small>' : ''}
      ${aCofre || aInvest || aNeg ? '<small class="mp-nota">Aporte e investimento não são gasto: é o que sobrou mudando de lugar, e continua sendo seu.</small>' : ''}
    </div>`;
}

function _resumoGastos(r) {
  const fixo = r.porCat.fixo || 0, variavel = r.porCat.variavel || 0, semCat = r.porCat.sem || 0;
  const trabalho = (r.porCat.trabalho || 0) + (r.gasMao || 0), cNeg = r.porCat.conta_negocio || 0;
  const pagos = fixo + variavel + semCat + trabalho, abate = Math.min(r.usado, pagos), total = pagos + r.separado - abate;
  return `<div class="mp-res cf-res-gasto">
      <div class="mp-res-tit">🔻 Gastos ${_p.tipo === 'semana' ? 'da semana' : 'do mês'}</div>
      ${_linhaRes(MP.CATS.fixo, fixo, 'mp-v-menos')}
      ${_linhaRes(MP.CATS.variavel, variavel, 'mp-v-menos')}
      ${trabalho ? _linhaRes(MP.CATS.trabalho, trabalho, 'mp-v-menos') : ''}
      ${r.separado ? _linhaRes('🗓️ Separado pras contas (cofre de conta)', r.separado, 'mp-v-menos') : ''}
      ${abate ? _linhaRes('✔️ Pago com o cofre da conta', abate, 'mp-v-neutro', '−') : ''}
      ${semCat ? _linhaRes('❔ Sem classificar', semCat, 'mp-v-menos') : ''}
      <div class="mp-grupo mp-total"><span>Total</span><b class="${total ? 'mp-v-menos' : 'mp-zero'}">${total ? '−' : ''}${brl(total)}</b></div>
      ${cNeg ? `<small class="mp-nota">🏢 Contas do negócio: ${brl(cNeg)} (fora do teu resultado).</small>` : ''}
      ${abate ? '<small class="mp-nota">✔️ O que foi pago com o cofre da conta já contou como gasto quando você separou.</small>' : ''}
    </div>`;
}

function _resumoGanhos(itens, r) {
  const por = new Map(), m = _todas();
  for (const i of itens.filter(i => _modal(i) === 'ganho' && i.status === 'approved')) {
    const f = _fonte(i) && !_fonte(i).startsWith('__') ? _fonte(i) : 'Sem dizer de qual renda';
    por.set(f, (por.get(f) || 0) + (Number(m[i.id]?.ganho) || i.valor));
  }
  return `<div class="mp-res cf-res-ganho">
      <div class="mp-res-tit">🔺 Ganhos ${_p.tipo === 'semana' ? 'da semana' : 'do mês'}</div>
      ${[...por].sort((a, b) => b[1] - a[1]).map(([f, v]) => _linhaRes(_esc(f), v, 'mp-v-mais')).join('')}
      <div class="mp-grupo mp-total"><span>Total</span><b class="${r.renda ? 'mp-v-mais' : 'mp-zero'}">${r.renda ? '+' : ''}${brl(r.renda)}</b></div>
      ${r.taxas ? `<small class="mp-nota">Taxas do Mercado Pago nas vendas: ${brl(r.taxas)}.</small>` : ''}
    </div>`;
}

// Cofres: guardar em verde, resgatar em branco (Élton, 09/12)
function _cofresHtml(r) {
  const todos = Object.entries(r.cofres);
  if (!todos.length) return '';
  const reservas = todos.filter(([, c]) => !c.conta).sort((a, b) => (b[1].guardou - b[1].resgatou) - (a[1].guardou - a[1].resgatou));
  const contas = todos.filter(([, c]) => c.conta).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'));
  return `<div class="mp-res">
      <div class="mp-res-tit">🐷 Cofres</div>
      <small class="mp-nota mp-nota-top">Guardar e resgatar não é ganho nem gasto: é o seu dinheiro mudando de lugar.</small>
      ${reservas.length ? '<div class="mp-cofre-grupo">Reservas e objetivos</div>' : ''}
      ${reservas.map(([nome, c]) => { const liq = c.guardou - c.resgatou; return `<div class="mp-cofre">
        <div class="mp-item-tx"><b>${_esc(nome)}</b><small>guardou <span class="mp-v-mais">${brl(c.guardou)}</span> · resgatou ${brl(c.resgatou)}</small></div>
        <div class="mp-item-v ${liq >= 0 ? 'mp-v-mais' : 'mp-v-neutro'}">${liq > 0 ? '+' : liq < 0 ? '−' : ''}${brl(Math.abs(liq))}</div>
      </div>`; }).join('')}
      ${contas.length ? '<div class="mp-cofre-grupo">Contas do mês <small>(o que você separa já conta como gasto fixo; pagar com ele não conta de novo)</small></div>' : ''}
      ${contas.map(([nome, c]) => `<div class="mp-cofre">
        <div class="mp-item-tx"><b>${_esc(nome)}</b><small>separou ${brl(c.guardou)}${c.resgatou ? ` · usou ${brl(c.resgatou)}` : ''}</small></div>
      </div>`).join('')}
    </div>`;
}

function _mpHtml() {
  if (_conectado) return `<div class="cf-mp">🔗 <span><b>Mercado Pago conectado.</b> O que entra e sai dele aparece aqui sozinho. O Falcon só lê: quem mexe no dinheiro é você.</span>
      <button class="mp-desc-btn" data-mp-desc type="button">Desconectar</button></div>`;
  return `<div class="cf-mp cf-mp-off">🔗 <span><b>Conecte o Mercado Pago</b> e tudo o que entra e sai dele aparece aqui sozinho. O Falcon só lê, não tem custo e você desconecta quando quiser.</span>
      <button class="btn-primary" data-mp-conectar type="button">⚡ Conectar</button></div>`;
}

// === BLOCO 5: FORMULÁRIO ===
// Contas pra escolher: Mercado Pago, Dinheiro e as que a pessoa já usou
function _contas() { return [...new Set(['Mercado Pago', 'Dinheiro', ..._usadas.contas])]; }
function _cofres() {
  const doMp = Object.values(_cacheMp).flatMap(j => j.itens || []).filter(i => i.tipo === 'cofre' && i.cofre).map(i => i.cofre);
  return [...new Set([..._usadas.cofres, ...doMp])].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
const _opt = (v, t, sel) => `<option value="${_esc(v)}"${sel === v ? ' selected' : ''}>${_esc(t)}</option>`;
function _contaOpts(sel) { return _contas().map(c => _opt(c, c, sel)).join('') + _opt(NOVA, '＋ Outra conta…', ''); }
// Saiu de / entrou em: contas, cofres e (entrou em) negócio e investimento
function _ondeSelect(nome, sel, lado) {
  const cofres = _cofres();
  return `<select class="rx-sel" name="${nome}" data-cf-onde required>
      <option value=""${!sel ? ' selected' : ''}>Escolher…</option>
      <optgroup label="Contas">${_contaOpts(sel)}</optgroup>
      <optgroup label="Cofres">${cofres.map(c => _opt('cofre:' + c, '🐷 ' + c, sel)).join('')}${_opt(NOVO_COFRE, '＋ Outro cofre…', '')}</optgroup>
      ${_negocios.length ? `<optgroup label="${lado === 'para' ? 'Aporte no negócio' : 'O negócio te devolveu'}">${_negocios.map(n => _opt('negocio:' + n.id, n.nome, sel)).join('')}</optgroup>` : ''}
      ${lado === 'para' ? `<optgroup label="Mercado financeiro">${_opt('invest', '📈 Investimento', sel)}</optgroup>` : ''}
    </select>
    <input class="rx-nome" name="${nome}_nova" maxlength="60" hidden>`;
}

function _formHtml(tipo, t = null) {
  const lembrada = localStorage.getItem('falcon_cf_conta_' + tipo) || (_conectado ? 'Mercado Pago' : 'Dinheiro');
  const conta = t?.conta || (tipo === 'transf' ? '' : lembrada);
  const valor = t ? Number(t.valor).toFixed(2).replace('.', ',') : '';
  let campos = '';
  if (tipo === 'gasto') campos = `
    <label class="mp-marca"><span>Pago com</span><select class="rx-sel" name="conta" data-cf-onde>${_contaOpts(conta)}</select></label>
    <input class="rx-nome" name="conta_nova" maxlength="60" placeholder="Nome da conta (ex.: Next, Nubank)" hidden>
    <label class="mp-marca"><span>Categoria</span><select class="rx-sel" name="categoria" data-cf-cat>
      <option value="">Escolher…</option>${CATS_GASTO.map(k => _opt(k, MP.CATS[k], t?.categoria || '')).join('')}</select></label>
    ${_negocios.length > 1 ? `<label class="mp-marca cf-neg" ${t?.categoria === 'conta_negocio' ? '' : 'hidden'}><span>Qual negócio?</span><select class="rx-sel" name="negocio">
      <option value="">Escolher…</option>${_negocios.map(n => _opt(n.id, n.nome, t?.negocio || '')).join('')}</select></label>` : ''}`;
  else if (tipo === 'ganho') {
    const rendas = [...new Set([..._rendas, ...(t?.categoria && !_rendas.includes(t.categoria) ? [t.categoria] : [])])];
    campos = `
    <label class="mp-marca"><span>Recebido em</span><select class="rx-sel" name="conta" data-cf-onde>${_contaOpts(conta)}</select></label>
    <input class="rx-nome" name="conta_nova" maxlength="60" placeholder="Nome da conta (ex.: Next, Nubank)" hidden>
    <label class="mp-marca"><span>De qual renda?</span><select class="rx-sel" name="categoria" data-cf-onde>
      <option value="">Escolher…</option>${rendas.map(n => _opt(n, n, t?.categoria || '')).join('')}${_opt(NOVA, '＋ Outra renda…', '')}</select></label>
    <input class="rx-nome" name="categoria_nova" maxlength="60" placeholder="Nome da renda (ex.: Uber, Freela)" hidden>`;
  }
  else campos = `
    <label class="mp-marca"><span>Saiu de</span>${_ondeSelect('conta', conta, 'de')}</label>
    <label class="mp-marca"><span>Entrou em</span>${_ondeSelect('destino', t?.destino || '', 'para')}</label>
    <small class="mp-nota">Guardar no cofre, aportar no negócio e investir não é gasto: é o seu dinheiro mudando de lugar.</small>`;
  return `<form class="ent-form cf-form cf-form-${tipo}" data-cf-salvar="${tipo}">
    <div class="ent-form-tit">${t ? 'Editar' : 'Registrar'} ${NOME[tipo]}</div>
    <input class="rx-nome" name="descricao" maxlength="120" placeholder="Nome da transação (ex.: ${tipo === 'gasto' ? 'Mercado, Gasolina, Aluguel' : tipo === 'ganho' ? 'Uber, Cliente, Salário' : 'Guardar pra reserva'})" value="${_esc(t?.descricao || '')}" required aria-label="Nome da transação">
    <div class="rx-linha"><input class="rx-valor" name="valor" inputmode="decimal" placeholder="R$ 0,00" value="${valor}" required aria-label="Valor">
      <input class="rx-num ent-data" name="data" type="date" value="${t?.data || diaISO(new Date())}" required aria-label="Data"></div>
    ${campos}
    <div class="rx-linha"><button class="btn-secondary" data-cf-cancelar type="button">Cancelar</button><button class="btn-primary" type="submit">${t ? 'Salvar' : 'Registrar'}</button></div>
  </form>`;
}

// Valor escolhido num select com "＋ Outra…" (o texto vem do campo ao lado)
function _valorOnde(fd, nome) {
  const v = String(fd.get(nome) || '');
  const txt = String(fd.get(nome + '_nova') || '').trim();
  if (v === NOVA) return txt;
  if (v === NOVO_COFRE) return txt ? 'cofre:' + txt : '';
  return v;
}

// === BLOCO 6: AÇÕES ===
function _abrirForm(tipo, t = null) {
  _form = { tipo, t }; _aba = tipo;
  _pintarAbas(); _pintarLista();
  const f = _ov.querySelector('.cf-form'); if (!f) return;
  f.scrollIntoView({ block: 'start', behavior: 'smooth' });
  if (!t) setTimeout(() => f.querySelector('[name="descricao"]')?.focus(), 250);
}

async function _clique(e) {
  const aba = e.target.closest('[data-cf-aba]');
  if (aba) { if (aba.dataset.cfAba === _aba) return; _aba = aba.dataset.cfAba; if (_form && _form.tipo !== _aba) _form = null; _pintarAbas(); _pintarLista(); return; }
  const tipo = e.target.closest('[data-cf-tipo]');
  if (tipo) {
    if (tipo.dataset.cfTipo === _p.tipo) return;
    localStorage.setItem('falcon_mp_tipo', tipo.dataset.cfTipo);
    _p = periodo(tipo.dataset.cfTipo, diaISO(new Date())); _carregarPeriodo(); return;
  }
  const nav = e.target.closest('[data-cf-andar]');
  if (nav) { const prox = andar(_p, Number(nav.dataset.cfAndar)); if (prox.ini > diaISO(new Date())) return; _p = prox; _carregarPeriodo(); return; }
  const novo = e.target.closest('[data-cf-novo]');
  if (novo) { _abrirForm(novo.dataset.cfNovo); return; }
  if (e.target.closest('[data-cf-cancelar]')) { _form = null; _pintarLista(); return; }
  const ed = e.target.closest('[data-cf-editar]');
  if (ed) { const t = (_j?.itens || []).find(i => i.manual?.id === ed.dataset.cfEditar)?.manual; if (t) _abrirForm(t.tipo, t); return; }
  const ap = e.target.closest('[data-cf-apagar]');
  if (ap) {
    const t = (_j?.itens || []).find(i => i.manual?.id === ap.dataset.cfApagar)?.manual; if (!t) return;
    const ok = await confirmModal({ title: 'Apagar essa transação?', message: `${t.descricao} · ${brl(t.valor)} · ${_dataBr(t.data)}. Não dá pra desfazer.`, confirmText: 'Sim, apagar', cancelText: 'Não', danger: true });
    if (!ok) return;
    try { await apagarTransacao(t.id); _cacheMan = {}; showToast('Apagada.', 'success'); _carregarPeriodo(); }
    catch (er) { showToast(`Não apagou: ${er.message}`, 'error'); }
    return;
  }
  const rg = e.target.closest('[data-mp-regra], [data-mp-regra-tirar]');
  if (rg) {
    const tirar = !!rg.dataset.mpRegraTirar, i = _item(rg.dataset.mpRegra || rg.dataset.mpRegraTirar); if (!i) return;
    rg.disabled = true;
    try {
      _regras = await MP.salvarRegra(i.descricao, tirar ? '' : MP.catDe(i, _marcas, _regras).cat);
      showToast(tirar ? 'Regra tirada.' : 'Pronto: os próximos já vêm marcados ✓', 'success');
      _pintarLista();
    } catch (er) { showToast(`Não salvou: ${er.message}`, 'error'); rg.disabled = false; }
    return;
  }
  if (e.target.closest('[data-mp-conectar]')) {
    const b = e.target.closest('[data-mp-conectar]'); b.disabled = true; b.textContent = 'Abrindo…';
    try { await MP.conectarMp(); }
    catch (er) { showToast(er.message, 'error'); b.disabled = false; b.textContent = '⚡ Conectar'; }
    return;
  }
  if (e.target.closest('[data-mp-desc]')) {
    const ok = await confirmModal({ title: 'Tem certeza que quer desconectar?', message: 'O Falcon para de ver o que entra e sai da sua conta do Mercado Pago, e as rifas com Mercado Pago param de confirmar sozinhas. O que você registrou na mão continua aqui. Dá pra conectar de novo depois.', confirmText: 'Sim, desconectar', cancelText: 'Não, manter conectado', danger: true });
    if (!ok) return;
    try { await MP.desconectarMp(); _conectado = false; _cacheMp = {}; showToast('Mercado Pago desconectado.', 'success'); _carregarPeriodo(); }
    catch (er) { showToast(er.message, 'error'); }
  }
}
const _item = id => (_j?.itens || []).find(i => i.id === id);

// Nome do gasto que já tem regra: a categoria vem sozinha
function _digitou(e) {
  const f = e.target.closest('.cf-form-gasto'); if (!f || e.target.name !== 'descricao') return;
  const sel = f.querySelector('[name="categoria"]'), r = _regras[MP.chaveDesc(e.target.value)];
  if (sel && r && CATS_GASTO.includes(r) && !sel.dataset.mexeu) { sel.value = r; f.querySelector('.cf-neg')?.toggleAttribute('hidden', r !== 'conta_negocio'); }
}

async function _mudou(e) {
  // Formulário: "＋ Outra…" abre o campo de texto; categoria do negócio mostra "qual negócio"
  const onde = e.target.closest('[data-cf-onde]');
  if (onde) {
    const txt = onde.closest('form').querySelector(`[name="${onde.name}_nova"]`); if (!txt) return;
    const abre = onde.value === NOVA || onde.value === NOVO_COFRE;
    txt.hidden = !abre; txt.required = abre;
    txt.placeholder = onde.value === NOVO_COFRE ? 'Nome do cofre (ex.: Reserva, Aluguel - Dia 5)' : onde.name === 'categoria' ? 'Nome da renda (ex.: Uber, Freela)' : 'Nome da conta (ex.: Next, Nubank)';
    if (abre) txt.focus();
    return;
  }
  const cat = e.target.closest('[data-cf-cat]');
  if (cat) { cat.dataset.mexeu = '1'; cat.closest('form').querySelector('.cf-neg')?.toggleAttribute('hidden', cat.value !== 'conta_negocio'); return; }
  // Movimentos do Mercado Pago
  const sel = e.target.closest('[data-mp-marca], [data-mp-cat], [data-mp-neg], [data-mp-ref]'); if (!sel) return;
  const v = sel.value;
  sel.disabled = true;
  _mexidos.add(sel.dataset.mpMarca || sel.dataset.mpCat || sel.dataset.mpNeg || sel.dataset.mpRef);
  try {
    if (sel.dataset.mpNeg) {
      _marcas = await MP.salvarMarca(sel.dataset.mpNeg, { neg: v });
      showToast(v ? 'Negócio anotado ✓' : 'Marcação tirada.', 'success');
    } else if (sel.matches('[data-mp-ref]')) {
      _marcas = await MP.salvarMarca(sel.dataset.mpRef, { ref: v });
      showToast(v ? 'Conta na semana passada ✓' : 'Conta no dia que caiu ✓', 'success');
      _carregarPeriodo(); return;   // pode ter mudado de semana
    } else if (sel.dataset.mpMarca) {
      const i = _item(sel.dataset.mpMarca), dev = v.startsWith(MP.DEVOLUCAO);
      _marcas = await MP.salvarMarca(sel.dataset.mpMarca, { fonte: v, valor: dev && i ? i.valor : '', data: dev && i ? diaISO(new Date(i.data)) : '' });
      showToast(v === MP.SO_TRANSF ? 'Marcado como transferência.' : dev ? 'Devolução anotada ✓' : v ? 'Renda anotada ✓' : 'Marcação tirada.', 'success');
    } else {
      const i = _item(sel.dataset.mpCat);
      _marcas = await MP.salvarMarca(sel.dataset.mpCat, { cat: v, ...(i ? _fotoNegocio(i, v, _marcas[i.id]?.neg) : {}) });
      // Voltou pra "Escolher…" num que vinha da regra: tira a regra também
      if (!v && i?.descricao && _regras[MP.chaveDesc(i.descricao)]) _regras = await MP.salvarRegra(i.descricao, '');
      showToast(v ? `${MP.CATS[v]} ✓` : 'Marcação tirada.', 'success');
    }
    _pintarLista();
  } catch (er) { showToast(`Não salvou: ${er.message}`, 'error'); sel.disabled = false; }
}

async function _salvar(e) {
  const f = e.target.closest('[data-cf-salvar]'); if (!f) return;
  e.preventDefault();
  const tipo = f.dataset.cfSalvar, fd = new FormData(f), { valor } = await import('./raio-x.js');
  const categoria = tipo === 'ganho' ? _valorOnde(fd, 'categoria') : String(fd.get('categoria') || '');
  const t = {
    id: _form?.t?.id, tipo, descricao: fd.get('descricao'), valor: valor(fd.get('valor')), data: fd.get('data'),
    conta: _valorOnde(fd, 'conta'), destino: tipo === 'transf' ? _valorOnde(fd, 'destino') : null, categoria,
    negocio: tipo === 'gasto' && categoria === 'conta_negocio' ? (String(fd.get('negocio') || '') || (_negocios.length === 1 ? _negocios[0].id : '')) : null,
  };
  if (tipo === 'ganho' && !t.categoria) return showToast('Diga de qual renda é', 'error');
  const bt = f.querySelector('[type="submit"]'); bt.disabled = true;
  try {
    await salvarTransacao(t);
    if (tipo !== 'transf' && t.conta) localStorage.setItem('falcon_cf_conta_' + tipo, t.conta);
    const novo = !t.id;
    _form = null; _cacheMan = {};
    contasUsadas().then(u => { _usadas = u; }).catch(() => {});
    if (tipo === 'ganho' && t.categoria && !_rendas.includes(t.categoria)) _rendas = [..._rendas, t.categoria];
    showToast(`${novo ? 'Registrado' : 'Salvo'} ✓`, 'success');
    // Data fora do período que está na tela: vai pro período dela
    if (t.data < _p.ini || t.data > _p.fim) _p = periodo(_p.tipo, t.data);
    _carregarPeriodo();
  } catch (er) { showToast(er.message, 'error'); bt.disabled = false; }
}
