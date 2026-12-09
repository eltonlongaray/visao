// ═══════════════════════════════════════════════════════════════
// entradas-ui.js — tela 💰 Entradas do Financeiro (Élton, 04/12/2026)
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1: IMPORTS E ESTADO
// BLOCO 2: CARREGAR (Agenda, Mentoria, manuais, Mercado Pago, Raio-X) — uma falha não derruba as outras
// BLOCO 3: DESENHO (período, total, a conferir, fontes, formulário)
// BLOCO 4: AÇÕES (trocar período, registrar, apagar, marcar o que veio do MP)
// ─────────────────────────────────────────────────────────────
// Raio-X = a MÉDIA estimada de cada renda; Entradas = o que entrou DE VERDADE.
// Cada fonte mostra a estimativa do Raio-X do lado (quando o nome bate).
// ═══════════════════════════════════════════════════════════════

// === BLOCO 1: IMPORTS E ESTADO ===
import { showToast, confirmModal } from './aviso-tela.js';
import { trapModalBack } from './modal-voltar.js';
import { periodo, andar, mesesBusca, diaISO, lerManuais, fontesUsadas, salvarManual, apagarManual, juntar, SO_TRANSF } from './entradas.js';

const _esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = n => 'R$ ' + (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const _dataBr = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? `${m[3]}/${m[2]}` : ''; };
const _norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/^[^a-z0-9]+/, '').trim();
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const SVG_VOLTAR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M11 19l-7-7 7-7"/></svg>';
const CORES = ['#34d399', '#a78bfa', '#0ea5e9', '#f59e0b', '#f472b6', '#22d3ee', '#84cc16', '#fb7185'];
const FONTE_AGENDA = '💆 Clientes (Agenda)';
const FONTE_MENTORIA = '🎓 Mentoria';
const ORIGEM = { dinheiro: '💵 Dinheiro', banco: '🏦', mp: '🔗 Mercado Pago' };

let _ov = null, _p = null, _abertas = new Set(), _form = false;
let _base = { vendas: [], leads: [], rendasRx: [], fontesNeg: [], usadas: [], marcas: {}, conectado: false, erros: [] };
let _manuais = [], _mp = [], _res = null;

// === BLOCO 2: CARREGAR ===
async function _carregarBase() {
  const tenta = async (nome, fn, padrao) => { try { return await fn(); } catch (e) { _base.erros.push(`${nome}: ${e.message}`); return padrao; } };
  _base.erros = [];
  const [vendas, leads, rx, fontesNeg, usadas, conectado] = await Promise.all([
    tenta('Agenda', async () => (await import('./financeiro.js')).getVendas(), []),
    tenta('Mentoria', async () => (await import('./mentoria.js')).getLeads(), []),
    tenta('Raio-X', async () => (await import('./raio-x.js')).lerRaioX(), null),
    tenta('Negócios', async () => (await import('./renda.js')).lerFontes(), []),
    fontesUsadas().catch(() => []),
    import('./mp-conexao.js').then(m => m.mpConectado()).catch(() => false),
  ]);
  Object.assign(_base, { vendas, leads, rendasRx: rx?.rendas || [], marcas: rx?.mp_marcas || {}, fontesNeg, usadas, conectado });
}

async function _carregarPeriodo() {
  const [man, mp] = await Promise.all([
    lerManuais(_p.ini, _p.fim).catch(e => { _base.erros.push(`Entradas: ${e.message}`); return []; }),
    _base.conectado ? Promise.all(mesesBusca(_p).map(m => import('./mp-conexao.js').then(x => x.lerRecebimentos(m))))
      .then(rs => rs.flatMap(r => r.itens || [])).catch(e => { _base.erros.push(`Mercado Pago: ${e.message}`); return []; }) : [],
  ]);
  _manuais = man; _mp = mp;
}

function _registros() {
  const regs = [];
  for (const v of _base.vendas) regs.push({ id: 'v-' + v.id, origem: 'agenda', fonte: FONTE_AGENDA, valor: v.valor, data: String(v.data || '').slice(0, 10), titulo: v.cliente_nome || 'Cliente', sub: `📅 Agenda${v.item ? ' · ' + v.item : ''}` });
  for (const l of _base.leads) if (l.pago_em && Number(l.pago_valor) > 0) regs.push({ id: 'l-' + l.id, origem: 'mentoria', fonte: FONTE_MENTORIA, valor: l.pago_valor, data: diaISO(new Date(l.pago_em)), titulo: l.nome || 'Aluna', sub: '🎓 Mentoria' });
  for (const m of _manuais) regs.push({ id: 'm-' + m.id, manualId: m.id, origem: 'manual', fonte: m.fonte, valor: m.valor, data: m.data, titulo: m.descricao || m.fonte, sub: `✍️ ${m.origem === 'banco' ? `🏦 ${m.banco || 'Outro banco'}` : ORIGEM[m.origem] || ''}` });
  return regs;
}

// Opções de "de qual renda": Negócios + Raio-X + já usadas + as automáticas, sem repetir
function _opcoesFonte() {
  const m = new Map();
  const add = n => { const k = _norm(n); if (k && !m.has(k)) m.set(k, n); };
  _base.fontesNeg.forEach(f => add(`${f.icone || '💼'} ${f.nome}`));
  _base.rendasRx.forEach(r => r.nome && add(`💵 ${r.nome}`));
  _base.usadas.forEach(add);
  if (_base.vendas.length) add(FONTE_AGENDA);
  if (_base.leads.some(l => l.pago_em)) add(FONTE_MENTORIA);
  return [...m.values()];
}

// Média do Raio-X pra essa fonte, no tamanho do período (semana = mês / 4,33)
function _estimativa(nomeFonte) {
  const r = _base.rendasRx.find(x => _norm(x.nome) && _norm(x.nome) === _norm(nomeFonte));
  if (!r) return null;
  const v = Number(String(r.valor || '').replace(/\./g, '').replace(',', '.')) || 0; if (!v) return null;
  const mensal = r.por === 'dia' ? v * (Number(r.dias) || 5) * 4.33 : r.por === 'semana' ? v * 4.33 : r.por === 'quinzena' ? v * 2 : v;
  return _p.tipo === 'semana' ? mensal / 4.33 : mensal;
}

// === BLOCO 3: DESENHO ===
function _rotuloPeriodo() {
  const hoje = diaISO(new Date());
  if (_p.tipo === 'mes') { const [y, m] = _p.ini.split('-').map(Number); return hoje >= _p.ini && hoje <= _p.fim ? 'Este mês' : `${MESES[m - 1]} ${y}`; }
  return hoje >= _p.ini && hoje <= _p.fim ? 'Esta semana' : `${_dataBr(_p.ini)} a ${_dataBr(_p.fim)}`;
}

function _html() {
  const hoje = diaISO(new Date());
  _res = juntar({ registros: _registros(), mp: _mp, marcas: _base.marcas, p: _p });
  const { fontes, total, conferir } = _res;
  const opts = _opcoesFonte();
  const optHtml = sel => opts.map(n => `<option value="${_esc(n)}"${sel === n ? ' selected' : ''}>${_esc(n)}</option>`).join('');
  return `
    <div class="tab-switch ent-tipo">
      <button class="tab-btn ${_p.tipo === 'semana' ? 'active' : ''}" data-ent-tipo="semana" type="button">Semana</button>
      <button class="tab-btn ${_p.tipo === 'mes' ? 'active' : ''}" data-ent-tipo="mes" type="button">Mês</button>
    </div>
    <div class="finp-nav">
      <button type="button" class="finp-seta" data-ent-andar="-1" aria-label="Anterior">‹</button>
      <div class="finp-mes">${_rotuloPeriodo()}</div>
      <button type="button" class="finp-seta" data-ent-andar="1" aria-label="Próximo" ${_p.fim >= hoje ? 'disabled' : ''}>›</button>
    </div>
    <div class="finp-total"><small>Entrou ${_p.tipo === 'semana' ? 'na semana' : 'no mês'}</small><b>${brl(total)}</b>
      ${fontes.length > 1 ? `<div class="finp-barra">${fontes.map((f, i) => `<i style="width:${(f.total / (total || 1) * 100).toFixed(1)}%;background:${CORES[i % CORES.length]}" title="${_esc(f.nome)}"></i>`).join('')}</div>` : ''}
    </div>
    ${_form ? _formHtml(optHtml) : `<button class="btn-primary ent-add" data-ent-form type="button">＋ Registrar entrada</button>`}
    ${conferir.length ? `<div class="ent-conf">
      <div class="ent-conf-tit">📥 Entrou no Mercado Pago e ainda não está aqui</div>
      <small class="mp-nota">Diga de qual renda é. Se já registrou com outro valor ou data, marque "não é renda" pra não contar duas vezes.</small>
      ${conferir.map(m => `<div class="ent-conf-item">
        <div class="mp-item-linha"><div class="mp-item-tx"><b>${_esc(m.quem || (m.tipo === 'transferencia' ? 'Veio de outra conta sua' : 'Recebimento'))}</b>
          <small>${m.tipo === 'transferencia' ? '🔁 De outra conta sua' : '💰 Dinheiro novo'} · ${_dataBr(m.dataLocal)}</small></div>
          <div class="mp-item-v">${brl(m.valor)}</div></div>
        <select class="rx-sel" data-ent-marca="${_esc(m.id)}" aria-label="De qual renda é"><option value="">De qual renda?</option>${optHtml('')}
          <option value="${SO_TRANSF}">🔁 Não é renda (transferência ou já registrado)</option></select>
      </div>`).join('')}
    </div>` : ''}
    ${fontes.map((f, i) => {
      const aberta = _abertas.has(f.nome), est = _estimativa(f.nome);
      return `<div class="finp-fonte" style="--fonte-cor:${CORES[i % CORES.length]}">
        <button type="button" class="finp-fonte-tit" data-ent-abrir="${_esc(f.nome)}" aria-expanded="${aberta}">
          <span class="finp-fonte-tx"><b>${_esc(f.nome)}</b><small>${f.itens.length} ${f.itens.length === 1 ? 'entrada' : 'entradas'}${est ? ` · no Raio-X: ~${brl(est)}` : ''}</small></span>
          <span class="finp-fonte-val">${brl(f.total)}${total && fontes.length > 1 ? `<small>${Math.round(f.total / total * 100)}%</small>` : ''}</span>
          <span class="finp-fonte-seta">${aberta ? '▴' : '▾'}</span>
        </button>
        ${aberta ? `<div class="finp-itens">${f.itens.map(it => `<div class="finp-item">
            <span><b>${_esc(it.titulo)}</b><small>${_esc(it.sub)}${it.noMp ? ' · ✔ conferido no MP' : ''}</small></span>
            <span class="finp-item-v">${brl(it.valor)}<small>${_dataBr(it.data)}</small></span>
            ${it.manualId ? `<button class="rx-x" data-ent-apagar="${_esc(it.manualId)}" type="button" aria-label="Apagar">✕</button>` : ''}
            ${it.mpId ? `<button class="rx-x" data-ent-desmarcar="${_esc(it.mpId)}" type="button" aria-label="Tirar a marcação">✕</button>` : ''}
          </div>`).join('')}</div>` : ''}
      </div>`;
    }).join('') || `<div class="fin-vazio">Nada entrou ${_p.tipo === 'semana' ? 'nesta semana' : 'neste mês'} ainda.</div>`}
    <div class="finp-obs">Entra sozinho: vendas da <b>Agenda</b>, pagamentos da <b>Mentoria</b>${_base.conectado ? ' e o <b>Mercado Pago</b>' : ''}. O resto (dinheiro vivo, outro banco) você registra aqui.${_base.conectado ? '' : ' <a href="#" data-ent-mp>Conectar o Mercado Pago</a> pra conferir sozinho.'}</div>
    ${_base.erros.length ? `<div class="finp-obs">⚠️ ${_base.erros.map(_esc).join(' · ')}</div>` : ''}`;
}

function _formHtml(optHtml) {
  return `<form class="ent-form" data-ent-salvar>
    <div class="ent-form-tit">Registrar entrada</div>
    <div class="rx-linha"><input class="rx-valor" name="valor" inputmode="decimal" placeholder="R$ 0,00" aria-label="Valor" required>
      <input class="rx-num ent-data" name="data" type="date" value="${diaISO(new Date())}" aria-label="Data"></div>
    <select class="rx-sel" name="fonte" aria-label="De qual renda"><option value="">De qual renda?</option>${optHtml('')}<option value="__nova">＋ Outra renda…</option></select>
    <input class="rx-nome" name="fonte_nova" placeholder="Nome da renda (ex.: Uber, Freela)" maxlength="80" hidden>
    <div class="ent-origens">
      <label><input type="radio" name="origem" value="dinheiro" checked> 💵 Dinheiro</label>
      <label><input type="radio" name="origem" value="banco"> 🏦 Outro banco</label>
      <label><input type="radio" name="origem" value="mp"> 🔗 Mercado Pago</label>
    </div>
    <input class="rx-nome" name="banco" placeholder="Qual banco? (ex.: Next, Nubank)" maxlength="60" hidden>
    <input class="rx-nome" name="descricao" placeholder="Anotação (opcional)" maxlength="200">
    <div class="rx-linha"><button class="btn-secondary" data-ent-cancelar type="button">Cancelar</button><button class="btn-primary" type="submit">Salvar</button></div>
  </form>`;
}

function _pintar() {
  const box = _ov?.querySelector('#ent-scroll'); if (!box) return;
  const top = box.scrollTop; box.innerHTML = _html(); box.scrollTop = top;
}

// === BLOCO 4: AÇÕES ===
export async function abrirEntradas() {
  if (document.getElementById('ent-ov')) return;
  _ov = document.createElement('div');
  _ov.className = 'modal-overlay'; _ov.id = 'ent-ov';
  _ov.innerHTML = `<div class="modal ag-modal"><div class="ag-corpo">
    <div class="ag-header">
      <button class="fr-voltar" data-ent-voltar type="button" aria-label="Voltar">${SVG_VOLTAR}</button>
      <div class="ag-title">💰 Entradas</div>
    </div>
    <div class="ag-scroll" id="ent-scroll"><div class="ag-load">Carregando…</div></div>
  </div></div>`;
  document.body.appendChild(_ov);
  trapModalBack(() => { _ov?.remove(); _ov = null; });
  _ov.querySelector('[data-ent-voltar]').addEventListener('click', () => history.back());
  const box = _ov.querySelector('#ent-scroll');
  box.addEventListener('click', _clique);
  box.addEventListener('change', _mudou);
  box.addEventListener('submit', _salvar);
  _form = false; _abertas = new Set();
  _p = periodo(localStorage.getItem('falcon_entradas_tipo') === 'semana' ? 'semana' : 'mes', diaISO(new Date()));
  await _carregarBase();
  await _carregarPeriodo();
  _pintar();
}

async function _irPara(p) {
  _p = p;
  const box = _ov?.querySelector('#ent-scroll');
  box?.querySelector('.finp-total')?.classList.add('ent-carregando');
  await _carregarPeriodo();
  _pintar();
}

async function _clique(e) {
  const t = e.target;
  const tipo = t.closest('[data-ent-tipo]');
  if (tipo) { if (tipo.dataset.entTipo !== _p.tipo) { localStorage.setItem('falcon_entradas_tipo', tipo.dataset.entTipo); await _irPara(periodo(tipo.dataset.entTipo, diaISO(new Date()))); } return; }
  const and = t.closest('[data-ent-andar]');
  if (and && !and.disabled) { await _irPara(andar(_p, Number(and.dataset.entAndar))); return; }
  const ab = t.closest('[data-ent-abrir]');
  if (ab) { const n = ab.dataset.entAbrir; _abertas.has(n) ? _abertas.delete(n) : _abertas.add(n); _pintar(); return; }
  if (t.closest('[data-ent-form]')) { _form = true; _pintar(); _ov.querySelector('.ent-form [name=valor]')?.focus(); return; }
  if (t.closest('[data-ent-cancelar]')) { _form = false; _pintar(); return; }
  if (t.closest('[data-ent-mp]')) { e.preventDefault(); (await import('./mp-conexao.js')).abrirMercadoPago(); return; }
  const ap = t.closest('[data-ent-apagar]');
  if (ap) {
    const ok = await confirmModal({ title: 'Apagar essa entrada?', message: 'Ela sai da soma do período.', confirmText: 'Apagar', danger: true });
    if (!ok) return;
    try { await apagarManual(ap.dataset.entApagar); _manuais = _manuais.filter(m => m.id !== ap.dataset.entApagar); _pintar(); }
    catch (er) { showToast(er.message, 'error'); }
    return;
  }
  const des = t.closest('[data-ent-desmarcar]');
  if (des) { await _marcar(des.dataset.entDesmarcar, null); }
}

async function _marcar(mpId, fonte) {
  try {
    const { lerRaioX, salvarRaioX } = await import('./raio-x.js');
    const d = (await lerRaioX()) || {};
    d.mp_marcas = { ...(d.mp_marcas || {}) };
    // Junta com o que já tem (categoria, ganho no app…): não pode apagar as outras marcações
    const resto = { ...(d.mp_marcas[mpId] || {}) }; delete resto.fonte;
    if (fonte || Object.keys(resto).length) d.mp_marcas[mpId] = fonte ? { ...resto, fonte } : resto; else delete d.mp_marcas[mpId];
    await salvarRaioX(d);
    _base.marcas = d.mp_marcas;
    _pintar();
    showToast(fonte === SO_TRANSF ? 'Fora da soma ✓' : fonte ? 'Entrada anotada ✓' : 'Voltou pra conferir.', 'success');
  } catch (er) { showToast(`Não salvou: ${er.message}`, 'error'); }
}

function _mudou(e) {
  const t = e.target;
  if (t.matches('[data-ent-marca]')) { if (t.value) { t.disabled = true; _marcar(t.dataset.entMarca, t.value); } return; }
  const f = t.closest('.ent-form'); if (!f) return;
  if (t.name === 'fonte') f.querySelector('[name=fonte_nova]').hidden = t.value !== '__nova';
  if (t.name === 'origem') f.querySelector('[name=banco]').hidden = t.value !== 'banco';
}

async function _salvar(e) {
  e.preventDefault();
  const f = e.target.closest('.ent-form'); if (!f) return;
  const fd = new FormData(f);
  const valor = Number(String(fd.get('valor') || '').replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  const fonte = fd.get('fonte') === '__nova' ? String(fd.get('fonte_nova') || '').trim() : String(fd.get('fonte') || '');
  const btn = f.querySelector('[type=submit]'); btn.disabled = true;
  try {
    const nova = await salvarManual({ valor, fonte, data: fd.get('data') || diaISO(new Date()), origem: fd.get('origem'), banco: fd.get('banco'), descricao: fd.get('descricao') });
    if (nova.data >= _p.ini && nova.data <= _p.fim) _manuais.unshift(nova);
    if (!_base.usadas.includes(nova.fonte)) _base.usadas.unshift(nova.fonte);
    _form = false; _abertas.add(nova.fonte); _pintar();
    showToast('Entrada registrada ✓', 'success');
  } catch (er) { showToast(er.message, 'error'); btn.disabled = false; }
}
