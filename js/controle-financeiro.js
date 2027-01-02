// ═══════════════════════════════════════════════════════════════
// controle-financeiro.js — 📊 Controle financeiro (Élton, 09/12/2026)
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1: IMPORTS, TEXTOS E ESTADO
// BLOCO 2: CARREGAR (Mercado Pago + transações da mão + Raio-X, semana ou mês)
// BLOCO 3: CLASSIFICAR (cada movimento cai em gasto, ganho ou transferência)
// BLOCO 4: SALDOS (a pessoa informa uma vez; o Falcon calcula antes e depois de cada transação)
// BLOCO 5: ABAS (Raio-X · Negócios · Pessoal · Transações · Cofrinhos)
// BLOCO 6: LINHA DO EXTRATO E MARCAÇÕES DO MERCADO PAGO
// BLOCO 7: FORMULÁRIO (registrar ou editar gasto, ganho e transferência; atalhos do Raio-X)
// BLOCO 8: AÇÕES (cliques, mudanças, salvar, apagar)
// ─────────────────────────────────────────────────────────────
// Pedido do Élton (09/12), no modelo do Minhas Economias: registrar todas as transações por
// modalidade e descrição, pessoal e negócio juntos (o negócio é um campo). Abas no topo:
//  🩻 Raio-X (o que a pessoa ACHA que gasta) · 💼 Negócios (desempenho de cada um) ·
//  👤 Pessoal (resultado, com estimado × real em cada grupo) · 📋 Transações (registrar + extrato,
//  com o saldo antes e depois) · 🐷 Cofrinhos.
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
import { periodo, andar, mesesBusca, mesesDo, diaISO, dataEfetiva } from './entradas.js';
import * as MP from './mp-conexao.js';
import { aoPuxar } from './puxar-atualizar.js';
import { datasDoFalcon } from './seletor-data.js';
import * as PU from './pet-uber.js?v=20261214f';
import { usaApp } from './raio-x.js';
import * as PC from './plano-cofre.js';
import * as CO from './cofres.js';
import * as RD from './rendimento.js';
import { lerTransacoes, salvarTransacao, apagarTransacao, contasUsadas, paraMovimento, negocioManual } from './transacoes.js';

const _esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = n => (n < 0 ? '−' : '') + 'R$ ' + Math.abs(Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const _dataBr = s => String(s).slice(8, 10) + '/' + String(s).slice(5, 7);
const _hora = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };
const _num = v => { const s = String(v ?? '').replace(/[^\d,.-]/g, ''); if (!s) return 0; const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s); return Number.isFinite(n) ? n : 0; };
// (11/12, Élton) Botão verde com 3 setinhas: pra cima com a folha fechada, pra baixo aberta
// (12/12, Élton) Cards que abrem e fecham pra baixo (Ganhos e gastos aberto, Saldo nas contas fechado)
const _DOBRA_PADRAO = { uberP: true, uber: false, graf: true, saldo: false, lim: false };
function _dobraAberta(k, padrao = _DOBRA_PADRAO[k]) { try { const v = localStorage.getItem('falcon_cf_dobra_' + k); return v == null ? padrao : v === '1'; } catch (_) { return padrao; } }
const _dobraTopo = (k, titulo, valor = '') => `<button class="cf-dobra-top" data-cf-dobra="${k}" type="button" aria-expanded="${_dobraAberta(k)}"><span class="mp-res-tit">${titulo}</span>${valor}<i class="cf-setas cf-setas-mini" aria-hidden="true">${_setas(_dobraAberta(k))}</i></button>`;
const _setas = cima => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"${cima ? '' : ' style="transform:rotate(180deg)"'}><path d="M6 9l6-5 6 5M6 15l6-5 6 5M6 21l6-5 6 5"/></svg>`;
const SVG_VOLTAR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M11 19l-7-7 7-7"/></svg>';
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const ABAS = [['raiox', '🩻', 'Raio-X'], ['negocios', '💼', 'Negócios'], ['pessoal', '👤', 'Pessoal'], ['transacoes', '📋', 'Transações'], ['cofres', '🐷', 'Cofrinhos']];
const FILTROS = [['todas', 'Todas'], ['gasto', 'Gastos'], ['ganho', 'Ganhos'], ['transf', '🔁 Transf.']];
const NOME = { gasto: 'gasto', ganho: 'ganho', transf: 'transferência' };
const SEM = 4.33;   // semanas por mês (igual ao Raio-X)
// Categorias que dá pra escolher num gasto (aporte e investimento são transferência)
const CATS_GASTO = ['fixo', 'variavel', 'divida', 'trabalho', 'conta_negocio'];
// (20/12, Élton) Gasolina e custo do trabalho só pra quem marcou no Raio-X que trabalha com aplicativo
// (atual = a categoria que a transação já tem: essa continua aparecendo)
const _catsGasto = atual => CATS_GASTO.filter(k => k !== 'trabalho' || k === atual || usaApp(_rx));
const CATS_TRANSF = ['cofre', 'investimento', 'negocio', 'ja_lancado'];
// (14/12, Élton) Pix que paga algo já lançado na mão (ex.: gasolina do dia a dia paga de uma vez pro pai): não é gasto de novo
const NOVA = '__nova', NOVO_COFRE = '__novo_cofre';
const CONTA_MP = 'Mercado Pago';

let _ov = null, _aba = 'transacoes', _filtro = 'todas', _p = null, _conectado = false;
let _cacheMp = {}, _cacheMan = {}, _saidasMp = null;   // _saidasMp: Pix enviados do MP (relatório), uma vez por abertura
let _pixInfo = null, _pixTimer = 0;   // (02/01) até que hora os Pix enviados estão atualizados, e a nova busca sozinha
          // AAAA-MM → movimentos (não busca o mesmo mês de novo)
let _padroes = {};
let _marcas = {}, _regras = {}, _saldos = {}, _rx = {}, _rendas = [], _negocios = [], _usadas = { contas: [], cofres: [] };
let _virt = {};                              // marcas das transações da mão (categoria, renda, negócio)
let _j = null;                               // { itens, mesItens, mesRef, todos, cortado, erros }
let _sal = null;                             // saldos calculados { porItem, atual }
let _form = null;                            // { tipo, t? } formulário aberto (t = editando)
let _mexidos = new Set();                    // classificados agora: continuam abertos no extrato (pra marcar a regra)
let _negSel = '', _negAporte = [];           // negócio escolhido na aba Negócios + aportes/devoluções de sempre
let _saldoAberto = '';                       // conta com o "informar saldo" aberto
const _todas = () => ({ ..._marcas, ..._virt });

// === BLOCO 2: CARREGAR ===
export async function abrirControle({ aba, excluir, cofre } = {}) {
  if (document.getElementById('cf-ov')) return;
  _ov = document.createElement('div');
  _ov.className = 'modal-overlay'; _ov.id = 'cf-ov';
  _ov.innerHTML = `<div class="modal ag-modal"><div class="ag-corpo">
    <div class="ag-header">
      <button class="fr-voltar" data-cf-voltar type="button" aria-label="Voltar">${SVG_VOLTAR}</button>
      <div class="ag-title">📊 Controle financeiro</div>
    </div>
    <div class="ag-scroll" id="cf-scroll">
      <div class="cf-abas" id="cf-abas" role="tablist"></div>
      <div id="cf-per"></div>
      <div id="cf-lista"><div class="ag-load">Carregando…</div></div>
    </div>
    <button class="cf-barra" data-cf-fab type="button"><span>Registrar Transação</span><i class="cf-setas" aria-hidden="true">${_setas(true)}</i></button>
  </div></div>`;
  document.body.appendChild(_ov);
  // (11/12, Élton) puxar pra baixo busca de novo no Mercado Pago e nas transações
  const recarregar = async () => { _cacheMp = {}; _cacheMan = {}; _saidasMp = null; await _carregarBase(); await _carregarPeriodo(); };
  const soltar = aoPuxar(recarregar);
  const mudou = () => { if (_ov) recarregar().catch(() => {}); };   // uma venda da loja marcou um Pix
  window.addEventListener('falcon:fin-mudou', mudou);
  trapModalBack(() => { soltar(); window.removeEventListener('falcon:fin-mudou', mudou); _ov?.remove(); _ov = null; });
  _ov.querySelector('[data-cf-voltar]').addEventListener('click', () => history.back());
  // (11/12, Élton) Registrar fica numa barra fixa embaixo: toca e a folha sobe
  _armarBarra(_ov.querySelector('[data-cf-fab]'));
  const sc = _ov.querySelector('#cf-scroll');
  sc.addEventListener('click', _clique);
  sc.addEventListener('change', _mudou);
  sc.addEventListener('input', _digitou);
  sc.addEventListener('submit', _salvar);
  // Tocou no campo Saldo do cofrinho: Cancelar e Salvar aparecem embaixo dele
  sc.addEventListener('focusin', e => {
    const f = e.target.name === 'valor' && e.target.closest('.cf-campos'); if (!f) return;
    sc.querySelectorAll('.cf-campos.aberto').forEach(x => { if (x !== f) { x.reset(); x.classList.remove('aberto'); } });
    f.classList.add('aberto'); _saldoAberto = f.dataset.cfSaldoSalvar;
  });
  _aba = aba || 'transacoes'; _filtro = 'todas'; _form = null; _cacheMp = {}; _cacheMan = {}; _saidasMp = null; _uberBusca = null; _uberSobra = null; _mexidos = new Set(); _j = null; _saldoAberto = ''; _hist = null; _planoAberto = ''; _excluindo = ''; _detAberto = false; _praId = ''; _confer = false; _nomeando = ''; _juntando = null; _rendeAberto = ''; _valConta = ''; _cdi = null;
  _p = periodo(localStorage.getItem('falcon_mp_tipo') === 'semana' ? 'semana' : 'mes', diaISO(new Date()));
  _pintarAbas();
  await _carregarBase();
  await _gerarRepetidas();
  await _carregarPeriodo();
  if (excluir && _ov) return _pedirExcluir(excluir);
  if (cofre && _ov) return _pedirCofre(cofre);
}

// === (12/12, Élton) 🔁 Repetir todo mês ===
// Regras em fin_raiox.dados.recorrentes: { id: { tipo, descricao, valor, conta, destino, categoria, negocio, detalhe, dia, desde:'AAAA-MM', feitos:['AAAA-MM'], txs:{mes: idTx} } }
const _recs = () => _rx?.recorrentes || {};
const _recDaTx = id => id ? Object.entries(_recs()).find(([, r]) => Object.values(r.txs || {}).includes(id)) : null;
const _diaNoMes = (mes, dia) => { const [y, m] = mes.split('-').map(Number); return `${mes}-${String(Math.min(dia, new Date(y, m, 0).getDate())).padStart(2, '0')}`; };
async function _gerarRepetidas() {
  const hoje = diaISO(new Date()), mesHoje = hoje.slice(0, 7), novos = [];
  for (const [rid, r] of Object.entries(_recs())) {
    for (const mes of _mesesEntre(r.desde, mesHoje)) {
      if ((r.feitos || []).includes(mes)) continue;
      const data = _diaNoMes(mes, r.dia);
      if (data > hoje) continue;
      try {
        const tx = await salvarTransacao({ tipo: r.tipo, descricao: r.descricao, valor: r.valor, conta: r.conta, destino: r.destino, categoria: r.categoria, negocio: r.negocio, detalhe: r.detalhe, data });
        novos.push([rid, mes, tx?.id || '']);
      } catch (er) { console.warn('[cf] repetir', er); break; }
    }
  }
  if (!novos.length) return;
  const d = await MP.mexerDados(d => {
    const rs = { ...(d.recorrentes || {}) };
    for (const [rid, mes, id] of novos) {
      const r = rs[rid]; if (!r) continue;
      rs[rid] = { ...r, feitos: [...new Set([...(r.feitos || []), mes])], txs: { ...(r.txs || {}), [mes]: id } };
    }
    d.recorrentes = rs;
  });
  _rx = d; _cacheMan = {};
  showToast(`🔁 ${novos.length === 1 ? '1 transação que repete todo mês foi lançada' : `${novos.length} transações que repetem todo mês foram lançadas`}`, 'success');
}
// O que passa pelo Mercado Pago já chega sozinho todo mês: repetir ia lançar em dobro
const _viaMp = conta => _conectado && conta === CONTA_MP;
function _repeteMp(f) {
  const lb = f?.querySelector('.cf-repete'); if (!lb) return;
  const mp = _viaMp(f.querySelector('input[name="conta"]')?.value);
  lb.querySelector('input').disabled = mp;
  if (mp) lb.querySelector('input').checked = false;
  lb.classList.toggle('cf-repete-off', mp);
  lb.querySelector('small').textContent = mp ? 'Pelo Mercado Pago ela já aparece sozinha todo mês, não precisa repetir' : 'O Falcon lança sozinho no mesmo dia dos próximos meses';
}
// Liga/desliga a repetição de uma transação salva
async function _marcarRepete(tx, repetir) {
  const ja = _recDaTx(tx.id);
  if (!repetir && !ja) return;
  const d = await MP.mexerDados(d => {
    const rs = { ...(d.recorrentes || {}) };
    if (!repetir) { delete rs[ja[0]]; d.recorrentes = rs; return; }
    const mes = tx.data.slice(0, 7), rid = ja?.[0] || ('r' + Date.now().toString(36));
    const velho = rs[rid] || {};
    rs[rid] = { tipo: tx.tipo, descricao: tx.descricao, valor: Number(tx.valor), conta: tx.conta || null, destino: tx.destino || null, categoria: tx.categoria || null,
      negocio: tx.negocio || null, detalhe: tx.detalhe || null, dia: Number(tx.data.slice(8, 10)),
      desde: velho.desde && velho.desde < mes ? velho.desde : mes,
      feitos: [...new Set([...(velho.feitos || []), mes])], txs: { ...(velho.txs || {}), [mes]: tx.id } };
    d.recorrentes = rs;
  });
  _rx = d;
}

async function _carregarBase() {
  const [conectado, dados, rendas, negocios, usadas, negMan] = await Promise.all([
    MP.mpConectado().catch(() => false),
    import('./raio-x.js').then(m => m.lerRaioX()).catch(() => null),
    MP.opcoesRenda().catch(() => []), MP.lerNegocios(), contasUsadas().catch(() => ({ contas: [], cofres: [] })),
    negocioManual().catch(() => []),
  ]);
  const d = dados || {};
  _conectado = conectado; _marcas = d.mp_marcas || {}; _regras = d.mp_regras || {}; _padroes = d.mp_padroes || {}; _bancos = d.mp_bancos || {}; _saldos = d.saldos || {}; _rx = d;
  _rendas = rendas; _negocios = negocios; _usadas = usadas; _negAporte = negMan;
  if (!_negocios.some(n => n.id === _negSel)) _negSel = _negocios[0]?.id || '';
}

const _fimMes = m => { const [y, mo] = m.split('-').map(Number); return diaISO(new Date(y, mo, 0)); };
// Mês da semana = o mês da quinta-feira dela
function _mesDaSemana(p) {
  if (p.tipo === 'mes') return p.ini.slice(0, 7);
  const [y, m, d] = p.ini.split('-').map(Number);
  return diaISO(new Date(y, m - 1, d + 3)).slice(0, 7);
}
// Todos os meses de a até b (AAAA-MM)
function _mesesEntre(a, b) {
  const out = []; let [y, m] = a.split('-').map(Number); const [yb, mb] = b.split('-').map(Number);
  while (y < yb || (y === yb && m <= mb)) { out.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } }
  return out;
}

// (02/01/2027) A busca termina enquanto a pessoa preenche saldo ou meta de um cofrinho: não repinta por cima do que
// ela escreveu. Salvar e Cancelar repintam, já com os dados novos.
const _escrevendoCofre = lista => _aba === 'cofres' && lista.dataset.de === _p.tipo + _p.ini && [...lista.querySelectorAll('.cf-plano-form input, .cf-plano-form select, .cf-campos input, .cf-conf input:not([type=hidden]), .cf-novo-form input:not([type=hidden])')]
  .some(x => x.type === 'checkbox' ? x.checked !== x.defaultChecked : x.tagName === 'SELECT' ? [...x.options].some(o => o.selected !== o.defaultSelected && o.defaultSelected) : x.value !== x.defaultValue);
async function _carregarPeriodo() {
  if (!_ov) return;
  _pintarPeriodo();
  const lista = _ov.querySelector('#cf-lista');
  if (!_j) lista.innerHTML = '<div class="ag-load">Carregando…</div>';
  else lista.classList.add('cf-carregando');
  const pedido = _p, erros = [];
  const hojeMes = diaISO(new Date()).slice(0, 7), mesRef = _mesDaSemana(_p);
  // Pro saldo: do mês mais antigo (período ou data em que informou o saldo) até hoje
  const umAno = `${+hojeMes.slice(0, 4) - 1}${hojeMes.slice(4)}`, desdeRes = RES_DESDE.slice(0, 7) > umAno ? RES_DESDE.slice(0, 7) : umAno;   // o que falta repor na reserva
  const desde = [_p.ini.slice(0, 7), desdeRes, ...Object.values(_planos()).map(p => PC.segundaDe(p.ini).slice(0, 7)), ...Object.values(_saldos).map(s => String(s.em || '').slice(0, 7)).filter(Boolean)].sort()[0];
  // (11/12) O gráfico mostra 2 períodos antes e 2 depois: busca os meses deles também
  // (14/12) + 1 período antes: ganho da Uber da semana anterior cai na segunda do 1º período
  const doGrafico = [andar(_p, -3), ..._periodosGrafico(_p)].flatMap(mesesDo);
  const meses = [...new Set([...mesesBusca(_p), mesRef, ..._mesesEntre(desde, hojeMes), ...doGrafico])].sort();
  // (28/12, Élton) Mês que vem também busca o que foi lançado nele; o Mercado Pago só até o mês de hoje
  const mesesMp = meses.filter(m => m <= hojeMes);
  if (_conectado && !_saidasMp) _saidasMp = MP.lerSaidas().catch(() => ({ saidas: [], erro: 'sem resposta' }));
  if (!_uberBusca) _uberBusca = _carregarUber().catch(() => { _uber = null; });
  const [, mpResp, manRows, saidasResp] = await Promise.all([
    _uberBusca,
    _conectado ? Promise.all(mesesMp.map(async m => _cacheMp[m] ||= await MP.lerRecebimentos(m)))
      .catch(e => { erros.push(`Mercado Pago: ${e.message}`); return []; }) : [],
    Promise.all(meses.map(async m => _cacheMan[m] ||= await lerTransacoes(`${m}-01`, _fimMes(m))))
      .then(r => r.flat()).catch(e => { erros.push(e.message); return []; }),
    _conectado ? _saidasMp : null,
  ]);
  if (pedido !== _p || !_ov) return;   // trocou de período no meio
  if (mpResp.some(j => j.connected === false)) { _conectado = false; _cacheMp = {}; }
  _pixInfo = _conectado ? saidasResp : null; _esperarPix(0);
  _virt = {};
  const man = manRows.map(t => { const { item, marca } = paraMovimento(t); _virt[item.id] = marca; return item; });
  const vistosT = new Set();
  const saidas = _conectado ? _casarSaidas(saidasResp?.saidas || [], man) : [];
  const crus = [...(_conectado ? mpResp.flatMap(j => j.itens || []) : []), ...saidas, ...man].filter(i => !vistosT.has(i.id) && vistosT.add(i.id));
  // (02/01) Cada movimento vai pro cofrinho dele, mesmo que o nome tenha mudado
  await _identificar(crus, !erros.length && !mpResp.some(j => j.total > (j.itens || []).length)).catch(e => console.warn('[cofres]', e.message));
  if (pedido !== _p || !_ov) return;
  const todos = CO.comNomes(_rx, crus);
  // (14/12, Élton) Gasto padrão memorizado: o próximo igual já vem com nome e "o que foi"
  for (const i of todos) { if (i.manual || i.tipo !== 'gasto' || _marcas[i.id]?.cat) continue; const k = _chavePadrao(i), pd = k && _padroes[k]; if (pd) _virt[i.id] = { ..._marcas[i.id], ...pd, padrao: true }; }
  _contaDoCofre(todos);
  _jaLancado(todos);
  const m = _todas();
  const itens = todos.filter(i => { const d = dataEfetiva(i, m); return d >= _p.ini && d <= _p.fim; });
  const mesItens = _p.tipo === 'semana' ? todos.filter(i => dataEfetiva(i, m).slice(0, 7) === mesRef) : null;
  _j = { itens, mesItens, mesRef, todos, crus, desde, cortado: mpResp.some(j => j.total > (j.itens || []).length), erros };
  _buscarCdi();
  _sal = _calcSaldos(todos);
  lista.classList.remove('cf-carregando');
  if (!_escrevendoCofre(lista)) _pintarLista();
  if (_aba === 'raiox') _pintarRaioX();
  if (_hist && _aba === 'cofres') _abrirHist(_hist.nome);
  _avisarLimites();
  _lembrarPlanos();
  _guardarDoNegocio(itens.filter(i => !i.manual));
}

// (02/01, Élton) O Pix enviado só vem no relatório do Mercado Pago. Enquanto ele gera um novo, o app pergunta de
// novo sozinho (1, 2, 4 e 8 min). Se a pessoa está escrevendo ou com algo aberto, espera pra não apagar nada.
function _esperarPix(vez) {
  clearTimeout(_pixTimer);
  if (!_ov || !_pixInfo?.gerando || vez > 3) return;
  const ov = _ov, antes = _pixInfo.gerado;
  const tentar = async () => {
    if (_ov !== ov) return;
    const r = await MP.lerSaidas().catch(() => null);
    if (_ov !== ov) return;
    if (!r || r.erro || r.gerado === antes) { if (vez >= 3 && _pixInfo) { _pixInfo.gerando = false; _pintarPix(); } return _esperarPix(vez + 1); }
    _saidasMp = Promise.resolve(r);
    const aplicar = () => {
      if (_ov !== ov) return;
      const mexendo = _form || _praId || ov.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if (mexendo) { _pixTimer = setTimeout(aplicar, 15e3); return; }
      _carregarPeriodo().catch(() => {});
    };
    aplicar();
  };
  _pixTimer = setTimeout(tentar, 60e3 * 2 ** vez);
}
function _pixHtml() {
  if (!_conectado || !_pixInfo) return '';
  const d = new Date(_pixInfo.ate || ''), ok = !isNaN(d);
  const ate = ok ? `atualizado até <b>${_dataBr(diaISO(d))} às ${d.toTimeString().slice(0, 5)}</b>` : _pixInfo.erro ? 'o Mercado Pago não respondeu agora' : 'ainda sem lista do Mercado Pago';
  return `⏱️ Pix pra outro banco: ${ate}. ${_pixInfo.gerando ? 'Buscando os mais novos, aparece aqui sozinho.' : 'Os mais novos podem demorar umas horas.'}`;
}
function _pintarPix() { const el = _ov?.querySelector('.cf-pix-ate'); if (el) el.innerHTML = _pixHtml(); }

// (12/12) Pix enviado do MP (vem do relatório, umas horas depois). Se já tem um lançado na mão saindo do
// Mercado Pago com o mesmo valor (até 1 dia de diferença), fica o da mão (já classificado) e ele passa a mexer
// no saldo do MP no lugar do automático. Senão entra como gasto do MP pra classificar na setinha.
function _casarSaidas(saidas, man) {
  const livres = man.filter(i => i.manual && i.manual.conta === CONTA_MP && (i.manual.tipo === 'gasto' || i.manual.tipo === 'transf'));
  const usados = new Set(), out = [];
  for (const s of saidas) {
    const dia = String(s.data).slice(0, 10), t = Date.parse(dia + 'T12:00:00');
    const par = livres.find(i => !usados.has(i.id) && Math.abs(Number(i.manual.valor) - s.valor) < 0.005
      && Math.abs(Date.parse(i.manual.data + 'T12:00:00') - t) <= 864e5);
    if (par) { usados.add(par.id); par.casouSaida = true; continue; }
    out.push({ id: s.id, data: s.data, status: 'approved', valor: s.valor, liquido: s.valor, metodo: 'pix', operacao: 'payout',
      tipo: 'gasto', descricao: 'Pix enviado', quem: '', recebido: false });
  }
  return out;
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
// (14/12, Élton) Banco que o Mercado Pago informa num Pix entre contas tuas: depois que a pessoa diz de qual
// conta veio uma vez, os próximos desse banco já entram como transferência dessa conta, sem perguntar.
let _bancos = {};
const _contaDoBanco = i => i.tipo === 'transferencia' && i.banco ? _bancos[i.banco] || '' : '';
const _fonte = i => _todas()[i.id]?.fonte || (_contaDoBanco(i) ? MP.SO_TRANSF : '');
const _deDe = i => _marcas[i.id]?.de || (!_marcas[i.id]?.fonte ? _contaDoBanco(i) : '');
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
// Gastos do período (conta do cofre de conta: o que separou é gasto, pagar com ele abate)
function _gastos(r) {
  const fixo = r.porCat.fixo || 0, variavel = r.porCat.variavel || 0, divida = r.porCat.divida || 0, semCat = r.porCat.sem || 0;
  const trabalho = (r.porCat.trabalho || 0) + (r.gasMao || 0);
  const pagos = fixo + variavel + divida + trabalho + semCat, abate = Math.min(r.usado, pagos);
  return { fixo, variavel, divida, trabalho, semCat, abate, total: pagos + r.separado - abate };
}

// === BLOCO 4: SALDOS ===
// A pessoa informa quanto tem numa conta (ou cofre) num momento; o Falcon soma e subtrai as
// transações pra frente e pra trás. saldos = { [conta]: { valor, em } } no fin_raiox.
// Quanto cada movimento mexe em cada conta: [[conta, +/-valor]]
function _efeitos(i) {
  if (i.status !== 'approved') return [];
  const v = Number(i.valor) || 0, t = i.manual;
  if (!t) {   // Mercado Pago
    if (i.tipo === 'entrada') return [[CONTA_MP, Number(i.liquido) || v]];
    // (14/12) Transferência entre contas tuas com a conta de onde veio: sai de lá também
    if (i.tipo === 'transferencia') { const de = _fonte(i) === MP.SO_TRANSF ? _deDe(i) : ''; return de ? [[CONTA_MP, v], [de, -v]] : [[CONTA_MP, v]]; }
    if (i.tipo === 'gasto') return [[CONTA_MP, -v]];
    if (i.tipo === 'cofre') { const c = 'cofre:' + (i.cofre || 'Cofrinho'); return i.direcao === 'guardou' ? [[CONTA_MP, -v], [c, v]] : [[CONTA_MP, v], [c, -v]]; }
    return [];
  }
  // Na mão: o lado do Mercado Pago já vem sozinho quando está conectado (não conta duas vezes)
  const conta = c => c && !(c === CONTA_MP && _conectado && !i.casouSaida) && !c.startsWith('negocio:') && c !== 'invest';
  const out = [];
  if (t.tipo === 'gasto' && conta(t.conta)) out.push([t.conta, -v]);
  if (t.tipo === 'ganho' && conta(t.conta) && !_aReceber(t)) out.push([t.conta, v]);   // a receber: só no dia que cai
  if (t.tipo === 'transf') { if (conta(t.conta)) out.push([t.conta, -v]); if (conta(t.destino)) out.push([t.destino, v]); }
  return out;
}
// (12/12, Élton) Ganho que ainda não caiu na conta (ex.: Uber paga na segunda)
const _aReceber = t => t?.tipo === 'ganho' && !!t.recebe_em && t.recebe_em > diaISO(new Date());
function _proxSegunda(dataIso) {
  const [y, m, d] = dataIso.split('-').map(Number), dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + (((8 - dt.getDay()) % 7) || 7));
  return diaISO(dt);
}
// Hora do movimento (o da mão: a hora em que foi registrado, se foi no mesmo dia; senão meio-dia)
function _quando(i) {
  if (!i.manual) return Date.parse(i.data) || 0;
  if (i.manual.recebe_em) { const [y, m, d] = i.manual.recebe_em.split('-').map(Number); return new Date(y, m - 1, d, 8).getTime(); }
  const c = i.manual.created_at ? new Date(i.manual.created_at) : null;
  if (c && diaISO(c) === i.manual.data) return c.getTime();
  const [y, m, d] = i.manual.data.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime();
}
function _calcSaldos(todos, saldos = _saldos, dados = _rx) {
  const _fimDeHoje = new Date().setHours(23, 59, 59, 999);
  const porConta = {};
  for (const i of todos) for (const [c, d] of _efeitos(i)) (porConta[c] ||= []).push({ i, d, t: _quando(i) });
  const porItem = {}, atual = {}, rend = {}, hoje = diaISO(new Date());
  for (const [c, ancora] of Object.entries(saldos)) {
    const T = Date.parse(ancora.em), V = Number(ancora.valor) || 0;
    const movs = (porConta[c] || []).sort((a, b) => a.t - b.t || String(a.i.id).localeCompare(String(b.i.id)));
    // (02/01/2027) Rendimento estimado: um lançamento por dia útil, no começo do dia, desde a última conferência
    if (c.startsWith('cofre:') && _cdi) {
      rend[c] = RD.rendimentos({ valor: V, em: ancora.em, movs, cdi: _cdi.serie, hoje, regra: dia => _regraDe(c.slice(6), dia, dados) });
      for (const x of rend[c]) movs.push({ i: { id: 'rende:' + c + x.dia }, d: x.v, t: Date.parse(x.dia + 'T00:00:01') });
      movs.sort((a, b) => a.t - b.t || String(a.i.id).localeCompare(String(b.i.id)));
    }
    const ate = movs.filter(x => x.t <= T).reduce((s, x) => s + x.d, 0);   // o que já tinha acontecido quando informou
    let acum = 0, ateHoje = 0;
    for (const x of movs) {
      acum += x.d; if (x.t <= _fimDeHoje) ateHoje = acum;
      const depois = V + acum - ate;
      (porItem[x.i.id] ||= []).push({ conta: c, antes: depois - x.d, depois });
    }
    // (28/12) Lançamento com data à frente (semana/mês que vem) só mexe no saldo de agora quando o dia chegar
    atual[c] = V + ateHoje - ate;
  }
  return { porItem, atual, rend };
}
async function _salvarSaldo(conta, valor, motivo) {
  const d = _rx = await MP.mexerDados(d => {
    if (conta.startsWith('cofre:')) return _ajustar(d, conta.slice(6), valor, motivo);
    const s = { ...(d.saldos || {}) };
    if (valor === null) delete s[conta]; else s[conta] = { valor, em: new Date().toISOString() };
    d.saldos = s;
  });
  _saldos = d.saldos || {};
}
// Contas que aparecem no card de saldo (cofres ficam na aba Cofrinhos)
function _contasSaldo() {
  const doUso = new Set([...(_conectado ? [CONTA_MP] : []), 'Dinheiro', ..._usadas.contas, ...Object.keys(_saldos).filter(c => !c.startsWith('cofre:'))]);
  return [...doUso];
}
function _saldoLinha(conta, rotulo = conta) {
  const tem = conta in _saldos, v = _sal?.atual[conta] ?? (tem ? Number(_saldos[conta].valor) : null);
  if (_saldoAberto === conta) return `<form class="cf-saldo-form" data-cf-saldo-salvar="${_esc(conta)}">
      <span>Quanto tem <b>agora</b> em ${_esc(conta.startsWith('cofre:') ? conta.slice(6) : rotulo)}?</span>
      <div class="rx-linha"><input class="rx-valor" name="valor" inputmode="decimal" placeholder="R$ 0,00" value="${tem ? Number(v).toFixed(2).replace('.', ',') : ''}" required aria-label="Saldo agora">
        <button class="btn-primary" type="submit">Salvar</button><button class="btn-secondary" data-cf-saldo-x type="button">✕</button></div>
      ${tem ? `<button class="mt-link-mini" data-cf-saldo-tirar="${_esc(conta)}" type="button">Parar de acompanhar esse saldo</button>` : ''}
    </form>`;
  return `<div class="cf-saldo"><span>${_esc(rotulo)}</span>
      ${tem ? `<b class="${v < 0 ? 'mp-v-menos' : ''}">${brl(v)}</b><button class="cf-saldo-bt" data-cf-saldo="${_esc(conta)}" type="button">✏️ Ajustar</button>`
        : `<button class="cf-saldo-bt" data-cf-saldo="${_esc(conta)}" type="button">＋ Informar saldo</button>`}
    </div>`;
}
function _aReceberHtml() {
  const pend = (_j?.todos || []).filter(i => _aReceber(i.manual));
  if (!pend.length) return '';
  const porDia = {};
  pend.forEach(i => { const k = i.manual.recebe_em + '|' + (i.manual.conta || ''); porDia[k] = (porDia[k] || 0) + Number(i.valor); });
  const tot = pend.reduce((s, i) => s + Number(i.valor), 0);
  return `<div class="cf-saldo cf-areceber"><span>⏳ A receber</span><b class="mp-v-mais">${brl(tot)}</b></div>
    <small class="mp-nota">${Object.entries(porDia).sort().map(([k, v]) => { const [d, c] = k.split('|'); return `${brl(v)} cai ${_esc(_diaSemana(d))} ${_dataBr(d)}${c ? ' no ' + _esc(_nomeConta(c)) : ''}`; }).join(' · ')}</small>`;
}
const _diaSemana = d => ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(d + 'T12:00:00').getDay()];
// (12/12, Élton) Cadastrar uma conta/banco direto no card, sem precisar de uma transação antes
const BANCOS = ['Nubank', 'InfinitePay', 'Inter', 'Itaú', 'Bradesco', 'Caixa', 'Banco do Brasil', 'Santander', 'C6 Bank', 'PicPay', 'PagBank'];
function _novaContaHtml(contas) {
  if (_saldoAberto !== '__nova') return '<button class="cf-saldo-bt cf-conta-nova" data-cf-conta-nova type="button">＋ Adicionar conta</button>';
  const tem = new Set(contas.map(c => c.toLowerCase()));
  const sug = BANCOS.filter(b => !tem.has(b.toLowerCase()));
  return `<form class="cf-saldo-form" data-cf-saldo-salvar="__nova">
      <span>Qual conta?</span>
      ${sug.length ? `<div class="cf-chips cf-bancos">${sug.map(b => `<button class="cf-chip" data-cf-banco="${_esc(b)}" type="button">${_esc(b)}</button>`).join('')}</div>` : ''}
      <input class="rx-nome" name="conta" maxlength="40" placeholder="Nome da conta (ou toque num banco acima)" required aria-label="Nome da conta" autocomplete="off">
      <span>Quanto tem <b>agora</b> nela?</span>
      <div class="rx-linha"><input class="rx-valor" name="valor" inputmode="decimal" placeholder="R$ 0,00" required aria-label="Saldo agora">
        <button class="btn-primary" type="submit">Salvar</button><button class="btn-secondary" data-cf-saldo-x type="button">✕</button></div>
    </form>`;
}
function _saldosHtml() {
  const contas = _contasSaldo(), comSaldo = contas.filter(c => c in _saldos);
  const total = comSaldo.reduce((s, c) => s + (_sal?.atual[c] || 0), 0);
  return `<div class="mp-res cf-saldos">
      ${_dobraTopo('saldo', '💰 Saldo nas contas', comSaldo.length ? `<b class="cf-saldo-total">${brl(total)}</b>` : '')}
      <div class="cf-dobra-corpo" ${_dobraAberta('saldo') || _saldoAberto ? '' : 'hidden'}>
      ${contas.map(c => _saldoLinha(c)).join('')}
      ${_novaContaHtml(contas)}
      ${_aReceberHtml()}
      ${!comSaldo.length ? '<small class="mp-nota">Informe uma vez quanto tem em cada conta: daí pra frente o Falcon mostra quanto tinha antes e depois de cada transação.</small>' : ''}
      </div>
    </div>`;
}

// === BLOCO 5: ABAS ===
function _pintarAbas() {
  _ov.querySelector('[data-cf-fab]').hidden = _aba === 'raiox';
  _ov.querySelector('#cf-abas').innerHTML = ABAS.map(([k, ic, t]) => `<button class="cf-aba ${_aba === k ? 'active' : ''}" data-cf-aba="${k}" type="button" role="tab" aria-selected="${_aba === k}"><span>${ic}</span>${t}</button>`).join('');
}
function _rotuloPeriodo() {
  const hoje = diaISO(new Date()), agora = hoje >= _p.ini && hoje <= _p.fim;
  if (_p.tipo === 'mes') { const [y, m] = _p.ini.split('-').map(Number); return agora ? 'Este mês' : `${MESES[m - 1]} ${y}`; }
  return agora ? 'Esta semana' : `${_dataBr(_p.ini)} a ${_dataBr(_p.fim)}`;
}
function _pintarPeriodo() {
  const box = _ov.querySelector('#cf-per');
  if (_aba === 'raiox') { box.innerHTML = ''; return; }   // o Raio-X é uma média do mês, não tem período
  box.innerHTML = `<div class="tab-switch mp-tipo">
      <button class="tab-btn ${_p.tipo === 'semana' ? 'active' : ''}" data-cf-tipo="semana" type="button">Semana</button>
      <button class="tab-btn ${_p.tipo === 'mes' ? 'active' : ''}" data-cf-tipo="mes" type="button">Mês</button>
    </div>
    <div class="mp-meses">
      <button class="mp-mes-btn" data-cf-andar="-1" type="button" aria-label="Anterior">‹</button>
      <b>${_rotuloPeriodo()}</b>
      <button class="mp-mes-btn" data-cf-andar="1" type="button" aria-label="Próximo">›</button>
    </div>`;
}
function _pintarLista() {
  if (!_j || !_ov) return;
  const sc = _ov.querySelector('#cf-scroll'), top = sc.scrollTop;
  _pintarPeriodo();
  _ov.querySelector('#cf-lista').innerHTML = _avisosHtml() + ({ raiox: _abaRaioX, negocios: _abaNegocios, pessoal: _abaPessoal, transacoes: _abaTransacoes, cofres: _abaCofres }[_aba])();
  _ov.querySelector('#cf-lista').dataset.de = _p.tipo + _p.ini;
  _ligarPlanos();
  sc.scrollTop = top;
}
const _ordem = (a, b) => (dataEfetiva(b, _todas()) + _quando(b)).localeCompare(dataEfetiva(a, _todas()) + _quando(a));
const _linhaRes = (t, v, c = '', sinal = '') => `<div class="mp-grupo"><span>${t}</span><b class="${v ? c : 'mp-zero'}">${v ? sinal : ''}${brl(v)}</b></div>`;
const _doPeriodo = () => _p.tipo === 'semana' ? 'da semana' : 'do mês';
const _resumo = () => MP.resumoMovimentos(_j.itens, _todas(), _regras);
function _avisosHtml() {
  return `${_j.erros.length ? `<div class="mp-nota cf-erro">⚠️ ${_j.erros.map(_esc).join(' · ')}</div>` : ''}
    ${_j.cortado ? '<small class="mp-nota">O Mercado Pago mandou só os 500 movimentos mais recentes do mês.</small>' : ''}`;
}

// 🩻 Raio-X: o que a pessoa acha que ganha e gasta por mês (edita no próprio Raio-X)
function _abaRaioX() {
  const vazio = !['rendas', 'fixos', 'variaveis', 'dividas'].some(k => (_rx[k] || []).some(x => _num(x.valor ?? x.parcela) > 0));
  return `<div class="cf-intro">O Raio-X é o que você <b>acha</b> que ganha e gasta num mês. Nas abas Pessoal e Negócios o Falcon compara com o que aconteceu de verdade. E o que você põe aqui vira atalho pronto na hora de registrar.</div>
    <div id="cf-rx-res">${vazio ? '' : '<div class="ag-load">…</div>'}</div>
    <button class="btn-primary cf-add" data-cf-raiox type="button">${vazio ? '🩻 Fazer o meu Raio-X' : '✏️ Ajustar o Raio-X'}</button>`;
}
// O resumo do Raio-X vem do próprio raio-x.js (mesmo desenho)
async function _pintarRaioX() {
  const box = _ov?.querySelector('#cf-rx-res'); if (!box || !box.innerHTML) return;
  try { const m = await import('./raio-x.js'); if (_aba === 'raiox') box.innerHTML = m.resultadoRaioX(_rx); } catch { box.innerHTML = ''; }
}

// Estimado no Raio-X pro tamanho do período (semana = mês / 4,33)
function _estimado(chave) {
  let mes = 0;
  if (chave === 'renda') mes = (_rx.rendas || []).reduce((t, r) => { const v = _num(r.valor); return t + (r.por === 'dia' ? v * (Number(r.dias) || 5) * SEM : r.por === 'semana' ? v * SEM : r.por === 'quinzena' ? v * 2 : v); }, 0);
  else if (chave === 'divida') mes = (_rx.dividas || []).reduce((t, x) => t + _num(x.parcela), 0);
  else mes = (_rx[chave] || []).reduce((t, x) => t + _num(x.valor), 0);
  return _p.tipo === 'semana' ? mes / SEM : mes;
}
// Recado estimado × real embaixo de cada grupo (Élton: "uma mensagem apenas em cada grupo")
function _recado(real, est, gasto = true) {
  if (!est) return '';
  const pct = Math.round(real / est * 100), por = _p.tipo === 'semana' ? '~' + brl(est) + ' na semana' : brl(est) + ' no mês';
  const tom = !gasto ? (pct >= 100 ? '✅' : '') : pct > 100 ? '⚠️' : '';
  return `<small class="cf-recado">🩻 No Raio-X você estimou ${por}. ${gasto ? 'Real' : 'Entrou'}: ${brl(real)} (${pct}%) ${tom}</small>`;
}

// 👤 Pessoal: resultado e cada grupo com estimado × real
// === (12/12, Élton) 🎯 Limite por categoria (ou por nome de gasto) no mês ===
// fin_raiox.dados.limites: { id: { cat?: 'variavel', nome?: 'mercado' (sem acento), rotulo, valor } }
let _limAberto = '';   // '' fechado · '__novo' · id em edição
const _lims = () => _rx?.limites || {};
const _nomeDoItem = i => i.manual ? i.manual.descricao : (i.descricao || i.quem || '');
function _gastoDoLimite(l) {
  const itens = _j?.mesItens || _j?.itens || [];
  return itens.filter(i => i.status === 'approved' && _modal(i) === 'gasto' && (l.cat ? _cat(i) === l.cat : _semAcento(_nomeDoItem(i)) === l.nome))
    .reduce((t, i) => t + (Number(i.valor) || 0), 0);
}
const _mesDoLim = () => MESES[Number((_j?.mesRef || _p.ini).slice(5, 7)) - 1];
function _limFormHtml(id) {
  const l = _lims()[id] || {};
  const nomes = [...new Set((_usadas.nomes?.gasto || []).map(x => x.n))].slice(0, 8);
  const grupos = [['variavel', MP.CATS.variavel], ['fixo', MP.CATS.fixo], ['divida', MP.CATS.divida], ...(usaApp(_rx) ? [['trabalho', MP.CATS.trabalho]] : [])];
  return `<form class="cf-saldo-form cf-lim-form" data-cf-lim-salvar="${_esc(id)}">
      ${id === '__novo' ? `<span>Limite pra quê?</span>
      <div class="cf-bancos">${grupos.map(([k, t]) => `<button class="cf-chip" data-cf-lim-alvo="cat:${k}" data-rotulo="${_esc(t)}" type="button">${_esc(t)}</button>`).join('')}
        ${nomes.map(n => `<button class="cf-chip" data-cf-lim-alvo="nome:${_esc(n)}" data-rotulo="${_esc(n)}" type="button">${_esc(n)}</button>`).join('')}</div>
      <input class="rx-nome" name="alvo_txt" maxlength="40" placeholder="Ou escreva o nome do gasto (ex.: Lazer, iFood)" autocomplete="off">
      <input type="hidden" name="alvo">` : `<span><b>${_esc(l.rotulo)}</b></span>`}
      <span>Até quanto no mês?</span>
      <div class="rx-linha"><input class="rx-valor" name="valor" inputmode="decimal" placeholder="R$ 0,00" value="${l.valor ? Number(l.valor).toFixed(2).replace('.', ',') : ''}" required aria-label="Limite do mês">
        <button class="btn-primary" type="submit">Salvar</button><button class="btn-secondary" data-cf-lim-x type="button">✕</button></div>
      ${id !== '__novo' ? `<button class="mt-link-mini" data-cf-lim-tirar="${_esc(id)}" type="button">Tirar esse limite</button>` : ''}
    </form>`;
}
function _limitesHtml(dobra) {
  const ls = Object.entries(_lims());
  const linhas = ls.map(([id, l]) => {
    if (_limAberto === id) return _limFormHtml(id);
    const g = _gastoDoLimite(l), pct = l.valor ? g / l.valor * 100 : 0;
    const cor = pct >= 100 ? 'cf-lim-estourou' : pct >= 80 ? 'cf-lim-perto' : '';
    return `<button class="cf-lim ${cor}" data-cf-lim="${_esc(id)}" type="button">
        <span class="cf-lim-top"><span>${_esc(l.rotulo)}</span><b>${brl(g)} <small>de ${brl(l.valor)}</small></b></span>
        <span class="cf-lim-barra"><i style="width:${Math.min(100, Math.round(pct))}%"></i></span>
        <small class="cf-lim-txt">${pct >= 100 ? `⚠️ Passou ${brl(g - l.valor)} do limite` : `Ainda pode ${brl(l.valor - g)}`}</small>
      </button>`;
  }).join('');
  const corpo = `${linhas}${_limAberto === '__novo' ? _limFormHtml('__novo') : '<button class="cf-saldo-bt cf-conta-nova" data-cf-lim-novo type="button">＋ Novo limite</button>'}
      ${!ls.length ? '<small class="mp-nota">Defina até quanto quer gastar no mês com um grupo (ex.: gasto variável) ou com um gasto (ex.: Lazer, Mercado). O Falcon avisa quando chegar perto.</small>' : ''}`;
  const tit = `🎯 Limites de ${_mesDoLim()}`;
  if (!dobra) return `<div class="mp-res cf-limites"><div class="mp-res-tit">${tit}</div>${corpo}</div>`;
  return `<div class="mp-res cf-limites">${_dobraTopo('lim', tit)}<div class="cf-dobra-corpo" ${_dobraAberta('lim') || _limAberto ? '' : 'hidden'}>${corpo}</div></div>`;
}
// Aviso (uma vez por mês) quando passa de 80% e de 100%
function _avisarLimites() {
  const mes = _j?.mesRef || _p.ini.slice(0, 7);
  if (mes !== diaISO(new Date()).slice(0, 7)) return;
  for (const [id, l] of Object.entries(_lims())) {
    const g = _gastoDoLimite(l), pct = l.valor ? g / l.valor * 100 : 0, nivel = pct >= 100 ? 100 : pct >= 80 ? 80 : 0;
    if (!nivel) continue;
    const k = `falcon_cf_lim_${id}_${mes}`;
    let ja = 0; try { ja = Number(localStorage.getItem(k)) || 0; } catch (_) {}
    if (ja >= nivel) continue;
    try { localStorage.setItem(k, String(nivel)); } catch (_) {}
    showToast(nivel === 100 ? `⚠️ ${l.rotulo}: passou do limite do mês (${brl(g)} de ${brl(l.valor)})` : `🎯 ${l.rotulo}: já foi ${Math.round(pct)}% do limite do mês (${brl(g)} de ${brl(l.valor)})`, nivel === 100 ? 'error' : 'info');
    break;
  }
}
async function _salvarLimite(id, campos) {
  const d = await MP.mexerDados(d => { const ls = { ...(d.limites || {}) }; if (campos) ls[id] = { ...(ls[id] || {}), ...campos }; else delete ls[id]; d.limites = ls; });
  _rx = d;
}

function _abaPessoal() {
  const r = _resumo(), g = _gastos(r);
  const doMes = _j.mesItens ? _resultadoHtml(MP.resumoMovimentos(_j.mesItens, _todas(), _regras), `do mês · ${MESES[Number(_j.mesRef.slice(5, 7)) - 1]}`, true) : '';
  const guardou = r.guardou + (r.porCat.cofre || 0) + (r.porCat.investimento || 0) + (r.porCat.negocio || 0);
  const ideal = _estimado('renda') * 0.2;
  return `${_resultadoHtml(r, _doPeriodo())}${doMes}
    <div class="mp-res">
      <div class="mp-res-tit">📂 Por grupo</div>
      ${_linhaRes('Ganhos', r.renda, 'mp-v-mais', '+')}${_recado(r.renda, _estimado('renda'), false)}
      ${_linhaRes(MP.CATS.fixo, g.fixo + r.separado - g.abate, 'mp-v-menos')}${_recado(g.fixo + r.separado - g.abate, _estimado('fixos'))}
      ${_linhaRes(MP.CATS.variavel, g.variavel, 'mp-v-menos')}${_recado(g.variavel, _estimado('variaveis'))}
      ${_linhaRes(MP.CATS.divida, g.divida, 'mp-v-menos')}${_recado(g.divida, _estimado('divida'))}
      ${g.trabalho ? _linhaRes(MP.CATS.trabalho, g.trabalho, 'mp-v-menos') : ''}
      ${g.semCat ? _linhaRes('❔ Sem classificar', g.semCat, 'mp-v-menos') + '<small class="cf-recado">Diga o que foi na aba Transações.</small>' : ''}
      ${_linhaRes('🐷 Guardado e investido', guardou, 'mp-v-mais')}${ideal ? `<small class="cf-recado">🎯 O ideal é guardar 20% do que ganha: ${_p.tipo === 'semana' ? '~' : ''}${brl(ideal)} ${_p.tipo === 'semana' ? 'na semana' : 'no mês'}. Você guardou ${brl(guardou)} (${Math.round(guardou / ideal * 100)}%).</small>` : ''}
      ${!_estimado('fixos') && !_estimado('variaveis') ? '<small class="mp-nota">Faça o Raio-X pra ver aqui o que você estimou × o que aconteceu.</small>' : ''}
    </div>
    ${_limitesHtml(false)}`;
}

// Resultado: ganhos − gastos (aporte e investimento NÃO são gasto; conta do negócio fica fora)
function _resultadoHtml(r, titulo, curto = false) {
  const g = _gastos(r), sobrou = r.renda - g.total;
  const aCofre = r.guardou + (r.porCat.cofre || 0), aInvest = r.porCat.investimento || 0, aNeg = r.porCat.negocio || 0, cNeg = r.porCat.conta_negocio || 0;
  const topo = `<div class="mp-res-tit">📊 Resultado ${titulo}</div>
      ${_linhaRes('Ganhos', r.renda, 'mp-v-mais', '+')}
      ${_linhaRes('Gastos', g.total, 'mp-v-menos', '−')}
      <div class="mp-grupo mp-total"><span>${sobrou >= 0 ? '✅ Sobrou' : '⚠️ Gastou mais do que ganhou'}</span><b class="${sobrou >= 0 ? 'mp-v-mais' : 'mp-v-menos'}">${sobrou > 0 ? '+' : ''}${brl(sobrou)}</b></div>`;
  if (curto) return `<div class="mp-res mp-res-mes">${topo}</div>`;
  return `<div class="mp-res">${topo}
      ${aCofre || aInvest || aNeg || cNeg ? `<div class="mp-cofre-grupo">Pra onde foi o que sobrou</div>
      ${aCofre ? _linhaRes('🐷 Aporte no cofre', aCofre, 'mp-v-mais') : ''}
      ${aInvest ? _linhaRes('📈 Investimento', aInvest, 'mp-v-mais') : ''}
      ${aNeg ? _linhaRes('💼 Aporte no negócio', aNeg, 'mp-v-mais') : ''}
      ${cNeg ? _linhaRes('🏢 Contas do negócio', cNeg, 'mp-v-menos', '−') : ''}` : ''}
      ${g.abate ? `<small class="mp-nota">✔️ ${brl(g.abate)} foi pago com o cofre da conta: já contou como gasto quando você separou.</small>` : ''}
      ${cNeg ? '<small class="mp-nota">🏢 Gasto do negócio não entra no teu resultado: ela aparece na aba Negócios.</small>' : ''}
      ${aCofre || aInvest || aNeg ? '<small class="mp-nota">Aporte e investimento não são gasto: é o que sobrou mudando de lugar, e continua sendo seu.</small>' : ''}
    </div>`;
}

// 💼 Negócios: ganhos, custos, lucro do período + o que você aportou (desde sempre)
function _abaNegocios() {
  if (!_negocios.length) return '<div class="ag-vazio">Você ainda não cadastrou nenhum negócio. Cadastre em 💼 Negócios, na Caixa de Ferramentas: daí os ganhos e custos dele aparecem aqui.</div>';
  const n = _negocios.find(x => x.id === _negSel) || _negocios[0], so1 = _negocios.length === 1;
  // (11/12) Gasto do negócio pago com dinheiro teu (aporte) também é custo do negócio
  const { ganhos, custos, gn, cs, lucro, doNeg, ok } = _negResumo(n);
  const aportesPer = ok.filter(i => _cat(i) === 'negocio' && doNeg(_todas()[i.id]?.neg));
  // Aporte de sempre: marcas do Mercado Pago (com a regra pela descrição) + o que foi registrado na mão
  const ms = [...Object.values(_marcas).map(m => ({ ...m, cat: m.cat || _regras[MP.chaveDesc(m.desc)] || '' })), ..._negAporte];
  const colocou = ms.filter(m => m.cat === 'negocio' && doNeg(m.neg)).reduce((s, m) => s + (Number(m.valor) || 0), 0);
  const voltou = ms.filter(m => m.fonte === MP.DEVOLUCAO + n.id).reduce((s, m) => s + (Number(m.valor) || 0), 0);
  const lista = [...new Set([...ganhos, ...custos, ...aportesPer])].sort(_ordem);
  return `${so1 ? '' : `<div class="cf-filtros">${_negocios.map(x => `<button class="cf-filtro ${x.id === n.id ? 'active' : ''}" data-cf-neg="${_esc(x.id)}" type="button">${_esc(x.nome)}</button>`).join('')}</div>`}
    <div class="mp-res cf-res-neg">
      <div class="mp-res-tit">${_esc(n.nome)} · ${_doPeriodo()}</div>
      ${_linhaRes('Ganhos', gn, 'mp-v-mais', '+')}
      ${_linhaRes('🏢 Custos', cs, 'mp-v-menos', '−')}
      <div class="mp-grupo mp-total"><span>${lucro >= 0 ? '✅ Lucro' : '⚠️ Prejuízo'}</span><b class="${lucro >= 0 ? 'mp-v-mais' : 'mp-v-menos'}">${lucro > 0 ? '+' : ''}${brl(lucro)}</b></div>
      ${gn ? `<small class="mp-nota">Margem: ${Math.round(lucro / gn * 100)}% do que entrou ficou de lucro.</small>` : '<small class="mp-nota">Pra um ganho aparecer aqui, ele precisa estar marcado com a renda deste negócio.</small>'}
    </div>
    ${colocou || voltou ? `<div class="mp-res">
      <div class="mp-res-tit">💼 Teu dinheiro no negócio <small>(desde o começo)</small></div>
      ${_linhaRes('Você colocou', colocou, 'mp-v-mais')}
      ${_linhaRes('Já voltou pra você', voltou, 'mp-v-neutro')}
      <div class="mp-grupo mp-total"><span>${colocou - voltou > 0 ? 'O negócio ainda te deve' : 'Já voltou tudo'}</span><b class="mp-v-neutro">${brl(Math.max(0, colocou - voltou))}</b></div>
    </div>` : ''}
    ${lista.length ? `<div class="mp-res-tit mp-sub">Movimentos ${_doPeriodo()}</div><div class="cf-lista">${lista.map(i => _linha(i, true)).join('')}</div>` : ''}`;
}

// (14/12, Élton) Fechamento da Uber: segunda depois das 12h30, card embaixo de Ganhos e gastos
// "Quanto caiu no Next?" → transferência Uber → banco; a diferença das corridas da semana, se foi
// paga na mão, vai pro Dinheiro. Mesmo "Ainda não caiu" do Pet (falcon_pet_checkin.tipos.uber).
let _uberTxs = [];
// (14/12, Élton) ✏️ Editar/Registrar do card da Uber só pede o valor, ali mesmo (id da transação ou 'novo:AAAA-MM-DD')
let _uberEd = null;
let _uber = null, _uberSobra = null, _uberBusca = null, _uberHist = null, _uberHistAberto = false;
const CK_KEY = 'falcon_pet_checkin';
function _uberAdiado() {
  try { const st = JSON.parse(localStorage.getItem(CK_KEY)) || {}; return (st.tipos?.uber?.adiadoAte || 0) > Date.now(); } catch (_) { return false; }
}
function _uberAdiar() {
  try {
    const st = JSON.parse(localStorage.getItem(CK_KEY)) || {};
    st.tipos = { ...(st.tipos || {}), uber: { ...(st.tipos?.uber || {}), adiadoAte: Date.now() + 2 * 3600e3 } };
    localStorage.setItem(CK_KEY, JSON.stringify(st));
  } catch (_) {}
}
async function _carregarUber() {
  const hoje = diaISO(new Date()), [y, m, d] = hoje.split('-').map(Number);
  const txs = await lerTransacoes(diaISO(new Date(y, m - 1, d - 120)), hoje).catch(() => []);
  const { app, rx } = await import('./raio-x.js').then(m => m.lerRaioX().then(d => ({ app: m.usaApp(d), rx: m.temApp(d, PU.CONTA_UBER) }))).catch(() => ({ app: true, rx: false }));
  if (!app || !PU.usaUber(txs, hoje, rx)) { _uber = null; return; }
  _uberHist = PU.historicoUber(txs); _uberTxs = txs;
  const c = PU.horaDeFechar(Date.now()) ? PU.contextoUber(txs, hoje, rx) : null;
  _uber = { pergunta: !!c, ...(c || {}), hoje, ultimo: PU.ultimoUber(txs),
    contas: [...new Set(txs.map(t => t.conta).filter(x => x && !x.includes(':') && x !== PU.CONTA_UBER && x !== 'Dinheiro'))].slice(0, 5) };
}
const _ddmmU = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
// (14/12, Élton) O card nunca some: pergunta (segunda 12h30 até responder), sobra, ou o resultado da semana
// Conta onde a Uber costuma pagar: a do último pagamento registrado (nunca Dinheiro)
function _bancoUber(u) {
  const ub = PU.CONTA_UBER.toLowerCase();
  const pg = _uberTxs.filter(t => t.tipo === 'transf' && String(t.conta || '').toLowerCase() === ub && t.destino && t.destino !== 'Dinheiro').sort((a, b) => b.data.localeCompare(a.data))[0];
  return pg?.destino || u?.banco || (u?.contas || []).find(c => c !== 'Dinheiro' && c.toLowerCase() !== ub) || (_usadas.contas || []).find(c => c !== 'Dinheiro' && c.toLowerCase() !== ub) || '';
}
function _bancosUber(atual) {
  const ub = PU.CONTA_UBER.toLowerCase();
  return [...new Set([atual, ...(_uber?.contas || []), ...(_usadas.contas || [])].filter(c => c && c !== 'Dinheiro' && !c.includes(':') && c.toLowerCase() !== ub))];
}
function _focarUber() { requestAnimationFrame(() => { const i = document.querySelector('#cf-ov [data-cf-uber-valor] input'); if (i) { i.focus(); i.select(); } }); }
function _uberHtml() {
  if (_uberSobra) {
    const u = _uberSobra;
    return `<div class="mp-res cf-uber">
      <div class="mp-res-tit">💵 Sobrou diferença da Uber</div>
      <div class="cf-uber-txt">Tu lançou <b>${brl(u.pendente)}</b> de corridas de ${_ddmmU(u.ini)} a ${_ddmmU(u.fim)} e caíram <b>${brl(u.valor)}</b>. A diferença de <b>${brl(u.sobra)}</b> foi paga na mão pelos passageiros (dinheiro ou Pix)?
      ${u.valor < u.pendente * 0.7 ? '<br><small>⚠️ Veio bem abaixo do que tu lançou. Se não foi corrida paga na mão, confere no app da Uber.</small>' : ''}
      ${_uberHist && PU.destoa(u.sobra, _uberHist.media, _uberHist.linhas.length) ? `<br><small>⚠️ Fora do normal: em média são <b>${brl(_uberHist.media)}</b> pagos na mão por semana. Vale conferir antes.</small>` : ''}</div>
      <div class="cf-uber-bts"><button class="btn-primary" data-cf-uber-sobra="dinheiro" type="button">💵 Sim, passa pro Dinheiro</button><button class="btn-secondary" data-cf-uber-sobra="conferir" type="button">🤔 Vou conferir</button></div>
    </div>`;
  }
  if (!_uber) return '';
  const u = _uber;
  if (u.pergunta) return `<form class="mp-res cf-uber" data-cf-uber-salvar>
      ${_dobraTopo('uberP', '💵 A Uber já pagou a semana?')}
      <div class="cf-dobra-corpo cf-uber-corpo" ${_dobraAberta('uberP') ? '' : 'hidden'}>
      <div class="cf-uber-txt">${u.pendente ? `Corridas lançadas de ${_ddmmU(u.ini)} a ${_ddmmU(u.fim)}: <b>${brl(u.pendente)}</b>. ` : ''}Quanto caiu ${u.banco ? `no <b>${_esc(u.banco)}</b>` : 'na tua conta'}?</div>
      ${u.banco ? '' : `<select class="rx-sel" name="banco" required aria-label="Em qual conta caiu"><option value="">Em qual conta caiu?</option>${u.contas.map(c => `<option>${_esc(c)}</option>`).join('')}</select>`}
      <div class="rx-linha"><input class="rx-valor" name="valor" inputmode="decimal" placeholder="R$ 0,00" required aria-label="Quanto caiu" autocomplete="off">
        <button class="btn-primary" type="submit">Salvar</button></div>
      ${_uberAdiado() ? '<div class="cf-uber-txt"><small>⏰ Ainda não caiu: o card fica aqui até cair.</small></div>' : '<button class="cf-saldo-bt cf-uber-ainda" data-cf-uber-ainda type="button">⏰ Ainda não caiu</button>'}
      ${_uberHistHtml()}
      </div>
    </form>`;
  // Resultado: o pagamento da semana que está na tela (no Mês, o último registrado)
  // (14/12, Élton) Cada semana mostra o seu; um botão só de editar
  const hojeSeg = new Date().getDay() === 1;
  const [sa, sm, sd] = PU.segundaDa(u.hoje).split('-').map(Number);
  const segHoje = PU.segundaDa(u.hoje);
  const r = _p.tipo === 'semana' ? PU.uberDaSemana(_uberTxs, _p.ini) : (u.ultimo ? PU.uberDaSemana(_uberTxs, PU.segundaDa(u.ultimo.data)) : null);
  const prox = hojeSeg && u.ultimo?.data < u.hoje ? 'hoje por volta das 12h30' : `segunda ${_ddmmU(diaISO(new Date(sa, sm - 1, sd + 7)))}`;
  if (!r || (!r.tx && r.seg > segHoje)) return `<div class="mp-res cf-uber">${_dobraTopo('uber', '💵 Pagamento da Uber')}
      <div class="cf-dobra-corpo cf-uber-corpo" ${_dobraAberta('uber') ? '' : 'hidden'}><div class="cf-uber-txt">A Uber paga a semana na segunda, por volta das 12h30. Aí eu pergunto aqui quanto caiu.</div></div></div>`;
  const linha = (rot, v, cls = '') => `<div class="cf-uber-lin${cls}"><span>${rot}</span><b>${brl(v)}</b></div>`;
  const valorForm = (chave, banco, v) => `<form class="cf-uber-valor" data-cf-uber-valor="${_esc(chave)}">
      <div class="cf-uber-txt">Quanto caiu e em qual conta?</div>
      <select class="rx-sel" name="banco" aria-label="Em qual conta caiu">${_bancosUber(banco).map(c => `<option value="${_esc(c)}"${c === banco ? ' selected' : ''}>${_esc(_nomeConta(c))}</option>`).join('')}</select>
      <div class="rx-linha"><input class="rx-valor" name="valor" inputmode="decimal" placeholder="R$ 0,00" required aria-label="Quanto caiu" autocomplete="off" value="${v ? _esc(String(v.toFixed(2)).replace('.', ',')) : ''}">
        <button class="btn-primary" type="submit">Salvar</button></div>
      <button class="cf-saldo-bt cf-uber-ainda" data-cf-uber-fechar type="button">Cancelar</button></form>`;
  if (!r.tx && _uberEd === 'novo:' + r.seg) return `<div class="mp-res cf-uber">
      ${_dobraTopo('uber', `💵 Uber ${_ddmmU(r.ini)} a ${_ddmmU(r.fim)}`, '<small class="cf-uber-falta">não registrado</small>')}
      <div class="cf-dobra-corpo cf-uber-corpo" ${_dobraAberta('uber') ? '' : 'hidden'}>
      ${r.corridas ? linha('Corridas lançadas', r.corridas) : ''}
      ${valorForm(_uberEd, _bancoUber(u), 0)}
      </div></div>`;
  if (!r.tx) return `<div class="mp-res cf-uber">
      ${_dobraTopo('uber', `💵 Uber ${_ddmmU(r.ini)} a ${_ddmmU(r.fim)}`, '<small class="cf-uber-falta">não registrado</small>')}
      <div class="cf-dobra-corpo cf-uber-corpo" ${_dobraAberta('uber') ? '' : 'hidden'}>
      ${r.corridas ? linha('Corridas lançadas', r.corridas) : ''}
      <div class="cf-uber-txt">${r.seg === segHoje ? 'A Uber ainda não pagou essa semana.' : `O que a Uber pagou na segunda ${_ddmmU(r.seg)} não está registrado.`}</div>
      ${r.seg < segHoje ? `<button class="cf-saldo-bt cf-uber-ainda" data-cf-uber-novo="${_esc(r.seg)}" type="button">✏️ Registrar</button>` : ''}
      ${_uberHistHtml()}
      </div></div>`;
  return `<div class="mp-res cf-uber">
      ${_dobraTopo('uber', `✅ Uber ${_ddmmU(r.ini)} a ${_ddmmU(r.fim)}`, `<b class="cf-saldo-total">${brl(_uberConta(r).lucro)}</b>`)}
      <div class="cf-dobra-corpo cf-uber-corpo" ${_dobraAberta('uber') ? '' : 'hidden'}>
      ${r.corridas ? linha('Corridas lançadas', r.corridas) : ''}
      ${_uberEd === r.tx.id ? valorForm(r.tx.id, r.banco, r.valor) : linha(`Caiu no ${_esc(_nomeConta(r.banco))}`, r.valor, ' cf-uber-ok')}
      ${r.naMao ? linha('Pago na mão (Dinheiro)', r.naMao) : ''}
      ${r.corridas && r.corridas - r.valor - r.naMao > 0.5 ? `${linha('💵 Pago na mão', r.corridas - r.valor - r.naMao)}` : ''}
      ${r.corridas && r.valor + r.naMao - r.corridas > 0.5 ? linha('Veio a mais', r.valor + r.naMao - r.corridas) : ''}
      ${_uberLucroHtml(r, linha)}
      ${_uberEd === r.tx.id ? '' : `<button class="cf-saldo-bt cf-uber-ainda" data-cf-uber-editar="${_esc(r.tx.id)}" type="button">✏️ Editar</button>`}
      ${r.seg === segHoje ? `<div class="cf-uber-txt"><small>Próximo pagamento: ${prox}.</small></div>` : ''}
      ${_uberHistHtml()}
      </div>
    </div>`;
}

// (21/12, Élton) O valor da semana no título = o que caiu no banco + o que os passageiros pagaram na mão
// (dinheiro/Pix). Se as corridas lançadas passam do que caiu, a diferença também foi paga na mão.
function _uberTotal(r) { return Math.max(r.valor + r.naMao, r.corridas || 0); }
// (17/12, Élton) Gasolina e custo do trabalho lançados na semana das corridas, e o lucro dela
// (21/12, Élton) O título do card é o lucro: Pix da Uber + dinheiro na mão − gasolina da semana
function _uberConta(r) {
  const gs = _uberTxs.filter(t => t.tipo === 'gasto' && t.categoria === 'trabalho' && t.data >= r.ini && t.data <= r.fim);
  const gas = gs.reduce((s, t) => s + (Number(t.valor) || 0), 0), rec = _uberTotal(r);
  // (28/12, Élton) Corrida particular (fora do app) da mesma semana entra junto, separada da Uber
  const ps = _uberTxs.filter(t => t.tipo === 'ganho' && String(t.conta || '').toLowerCase() !== PU.CONTA_UBER.toLowerCase()
    && t.data >= r.ini && t.data <= r.fim && /particular/i.test(`${t.descricao || ''} ${t.categoria || ''}`));
  const part = ps.reduce((s, t) => s + (Number(t.valor) || 0), 0);
  return { gs, gas, rec, part, lucro: rec + part - gas };
}
function _uberLucroHtml(r, linha) {
  const { gs, gas, rec, part, lucro } = _uberConta(r);
  const soGas = gs.every(t => /gasolina|combust|posto|etanol|diesel/i.test(String(t.descricao || '')));
  return `${linha('🚗 Total da Uber', rec, ' cf-uber-tot')}
      ${part ? `${linha('🙋 Corridas particulares', part)}${linha('💰 Total Uber + particular', rec + part, ' cf-uber-tot')}` : ''}
      ${linha(soGas ? '⛽ Gasolina da semana' : '⛽ Gasolina e custos da semana', gas)}
      <div class="cf-uber-lin cf-uber-lucro"><span>${lucro >= 0 ? '✅ Lucro da semana' : '⚠️ Prejuízo da semana'}</span><b class="${lucro >= 0 ? 'mp-v-mais' : 'mp-v-menos'}">${brl(lucro)}</b></div>`;
}

// (17/12, Élton) Um card por negócio, embaixo do da Uber: o que entrou, os custos e o lucro do período
function _negResumo(n) {
  const so1 = _negocios.length === 1, ok = _j.itens.filter(i => i.status === 'approved');
  const doNeg = id => !id ? so1 : id === n.id;
  const ganhos = ok.filter(i => _modal(i) === 'ganho' && _fonte(i) === n.nome);
  const custos = ok.filter(i => _modal(i) === 'gasto' && MP.DO_NEGOCIO.includes(_cat(i)) && doNeg(_todas()[i.id]?.neg));
  const soma = l => l.reduce((s, i) => s + Number(i.valor), 0);
  const gn = soma(ganhos), cs = soma(custos);
  return { ganhos, custos, gn, cs, lucro: gn - cs, doNeg, ok };
}
function _negociosCardsHtml() {
  return _negocios.map(n => {
    const { gn, cs, lucro } = _negResumo(n); if (!gn && !cs) return '';
    const k = 'neg:' + n.id, lin = (rot, v, cls = '') => `<div class="cf-uber-lin"><span>${rot}</span><b class="${cls}">${brl(v)}</b></div>`;
    return `<div class="mp-res cf-uber">
      ${_dobraTopo(k, _esc(n.nome), `<b class="cf-saldo-total">${brl(lucro)}</b>`)}
      <div class="cf-dobra-corpo cf-uber-corpo" ${_dobraAberta(k) ? '' : 'hidden'}>
      ${lin('Entrou', gn)}
      ${lin('🏢 Custos', cs)}
      <div class="cf-uber-lin cf-uber-lucro"><span>${lucro >= 0 ? '✅ Lucro' : '⚠️ Prejuízo'} ${_doPeriodo()}</span><b class="${lucro >= 0 ? 'mp-v-mais' : 'mp-v-menos'}">${brl(lucro)}</b></div>
      ${gn ? `<div class="cf-uber-txt"><small>Margem: ${Math.round(lucro / gn * 100)}% do que entrou ficou de lucro.</small></div>` : ''}
      </div></div>`;
  }).join('');
}

// Histórico: as segundas anteriores, quanto caiu e quanto foi pago na mão, com a média
function _uberHistHtml() {
  const h = _uberHist; if (!h || h.linhas.length < 2) return '';
  const n = h.linhas.length;
  const lin = h.linhas.slice(0, 12).map(x => `<tr${PU.destoa(x.naMao, h.media, n) ? ' class="cf-uber-fora"' : ''}><td>${_ddmmU(x.seg)}</td><td>${brl(x.caiu)}</td><td>${brl(x.naMao)}${PU.destoa(x.naMao, h.media, n) ? ' ⚠️' : ''}</td></tr>`).join('');
  return `<button class="cf-saldo-bt cf-uber-ainda" data-cf-uber-hist type="button">📜 ${_uberHistAberto ? 'Esconder histórico' : 'Ver histórico'}</button>
    ${_uberHistAberto ? `<table class="cf-uber-hist"><tr><th>Segunda</th><th>Caiu</th><th>Na mão</th></tr>${lin}</table>
    <div class="cf-uber-txt"><small>Média paga na mão: <b>${brl(h.media)}</b> por semana. ⚠️ = bem fora da média.</small></div>` : ''}`;
}

// 📋 Transações: saldo, registrar e o extrato por dia
function _abaTransacoes() {
  const itens = [..._j.itens].sort(_ordem);
  const doTipo = itens.filter(i => _filtro === 'todas' || _modal(i) === _filtro);
  const pend = itens.filter(_pendente).length;
  // (11/12, Élton) Registrar fica no botão flutuante ＋ (abre um pop-up); aqui vai o gráfico
  const vazio = `<div class="ag-vazio">Nenhuma transação ${_p.tipo === 'semana' ? 'nessa semana' : 'nesse mês'}${_rotuloPeriodo().startsWith('Est') ? ' ainda' : ''}.</div>`;
  return `${_pedeConferir()}${_graficoHtml()}${_uberHtml()}${_negociosCardsHtml()}${_saldosHtml()}${_limitesHtml(true)}
    ${pend ? `<div class="cf-aviso" role="status"><i aria-hidden="true">⚠️</i><div><b>Falta dizer o que ${pend === 1 ? 'é' : 'são'}</b><span>${pend} ${pend === 1 ? 'movimento do Mercado Pago está marcado' : 'movimentos do Mercado Pago estão marcados'} aqui embaixo, esperando a tua resposta.</span></div></div>` : ''}
    <div class="tab-switch cf-seg-filtro">${FILTROS.map(([k, t]) => `<button class="tab-btn ${_filtro === k ? 'active' : ''}" data-cf-filtro="${k}" type="button">${t}</button>`).join('')}</div>
    ${_pixHtml() ? `<div class="cf-pix-ate">${_pixHtml()}</div>` : ''}
    ${doTipo.length ? _porDia(doTipo) : vazio}
    ${_mpHtml()}`;
}
function _porDia(itens) {
  const m = _todas(), dias = new Map();
  for (const i of itens) { const d = dataEfetiva(i, m); if (!dias.has(d)) dias.set(d, []); dias.get(d).push(i); }
  return [...dias].map(([d, l]) => {
    const [y, mo, dd] = d.split('-').map(Number), dt = new Date(y, mo - 1, dd);
    // (12/12, Élton) Cada dia num bloco só; o nome do dia fica preso no topo enquanto rola e troca no dia seguinte
    return `<section class="cf-dia-bloco"><div class="cf-dia">${DIAS[dt.getDay()]}, ${dd} de ${MESES[mo - 1]}</div><div class="cf-lista">${l.map(i => _linha(i, _filtro !== 'todas')).join('')}</div></section>`;
  }).join('');
}

// (11/12, Élton) Gráfico de ganhos × gastos: o período escolhido no centro, os 2 anteriores à
// esquerda e os 2 seguintes à direita (semana mostra semanas, mês mostra meses). Tocar numa barra
// vai pra aquele período e a lista embaixo mostra as transações dele.
// Gasto aqui é o mesmo do Resultado: o que é do negócio (conta e aporte) fica fora.
// (14/12, Élton) No gráfico o ganho só conta quando cai na conta: corrida da Uber conta na segunda
// em que a Uber paga; ganho "Vou receber" conta no dia marcado. A lista continua no dia da corrida.
function _diaQueCai(i, m) {
  const t = i.manual;
  if (t?.tipo === 'ganho' && t.recebe_em) return t.recebe_em;
  // Corrida lançada na conta Uber (de segunda a domingo) conta na segunda seguinte, quando a Uber paga.
  // (14/12) Pagamento da Uber lançado como ganho direto no banco (ex.: Next) conta no próprio dia.
  if (t?.tipo === 'ganho' && String(t.conta || '').trim().toLowerCase() === PU.CONTA_UBER.toLowerCase()) return _proxSegunda(t.data);
  return dataEfetiva(i, m);
}
// (18/12, Élton) Gasolina e custo do trabalho saem do dinheiro das corridas (passageiro em dinheiro/Pix),
// que só conta na segunda seguinte: no gráfico ela conta junto, na mesma segunda. A lista segue no dia.
function _diaDoGasto(i, m) {
  const d = dataEfetiva(i, m);
  return _cat(i) === 'trabalho' ? _proxSegunda(d) : d;
}
// (15/12) Pergunta "do resgate ou ganho novo?": no card de cima e dentro da transação
let _pergRes = new Map();
const _pergResHtml = (q, dentro = false) => `<div class="${dentro ? 'cf-res-dentro' : 'cf-pend cf-res-perg'}">🐷 Tu guardou <b>${brl(q.v)}</b> na <b>${_esc(q.nome)}</b> e tinha tirado <b>${brl(q.tirado)}</b> dela há pouco. Esse dinheiro é do resgate voltando ou de ganho novo?
      <div class="cf-res-bts"><button class="cf-saldo-bt" data-cf-res="${_esc(q.id)}" data-res="resgate" type="button">↩️ Do resgate</button><button class="cf-saldo-bt" data-cf-res="${_esc(q.id)}" data-res="novo" type="button">💵 Ganho novo</button></div></div>`;
const _periodosGrafico = p => [-2, -1, 0, 1, 2].map(n => andar(p, n));
// (15/12, Élton) Reserva: só cofre com "Reserva" no nome + resgate de investimento (CDB, Tesouro...).
// Tirar de lá vira "dinheiro da reserva pra usar"; colocar de volta diminui. Na semana em que os gastos
// passam dos ganhos, a diferença sai desse valor e não fica como "Faltou".
const _ehReserva = n => /reserva/i.test(String(n || '')) && !MP.ehCofreDeConta(n);
const _ehInvest = n => /\b(cdb|invest|tesouro|lci|lca|renda fixa)/i.test(String(n || ''));
// Devolve [nome da reserva, +valor tirado | −valor guardado]. (15/12, Élton) Guardar numa reserva só desconta
// o que foi tirado DESSA mesma reserva: guardar em outra não mexe no que já tinha sido tirado pra usar.
function _movReserva(i) {
  const v = Number(i.valor) || 0, t = i.manual;
  if (t) {
    if (t.tipo !== 'transf') return null;
    const sem = c => String(c || '').replace(/^cofre:/, ''), de = sem(t.conta), para = sem(t.destino);
    const ehR = c => _ehReserva(c) || _ehInvest(c);
    if (ehR(de) && !ehR(para)) return [de, v];
    if (ehR(para) && !ehR(de)) return [para, -v];
    return null;
  }
  if (i.tipo === 'cofre' && _ehReserva(i.cofre)) return [i.cofre, i.direcao === 'guardou' ? -v : v];
  return null;
}
// (21/12, Élton) Os outros cofres (Vestuário, Lazer...): guardar sai do Sobrou da semana e tirar volta,
// pra que juntar várias semanas e gastar tudo de uma vez não pareça que gastou mais do que ganhou.
// Cofre de conta fixa tem a regra dele; reserva e investimento ficam com a deles.
const _ehCofreComum = n => !!n && !MP.ehCofreDeConta(n) && !_ehReserva(n) && !_ehInvest(n);
function _movCofre(i) {
  const v = Number(i.valor) || 0, t = i.manual;
  if (t) {
    const cof = c => String(c || '').startsWith('cofre:') && _ehCofreComum(String(c).slice(6));
    if (t.tipo === 'gasto' && cof(t.conta)) return v;              // pagou direto com o dinheiro do cofre
    if (t.tipo !== 'transf') return 0;
    if (cof(t.conta) && !cof(t.destino)) return v;
    if (cof(t.destino) && !cof(t.conta)) return -v;
    return 0;
  }
  if (i.tipo === 'cofre' && _ehCofreComum(i.cofre)) return i.direcao === 'guardou' ? -v : v;
  return 0;
}
// (02/01/2027, Élton) "56 da Academia era o exame de faixa": só é "pagou a conta" com o valor da conta E perto do
// vencimento que está no nome. O que a pessoa disser nos Detalhes vale mais (mp_marcas[id].foiConta).
// Valor da conta: o informado no cofrinho; senão o do Raio-X com o mesmo nome; senão o do nome ("208,75" = a parte da semana).
const _semDia = n => PC.normal(String(n || '').replace(/\s*-\s*dia\b.*$/i, ''));
function _valoresConta(nome) {
  const dito = Number(CO.cofres(_rx)[CO.idDe(_rx, nome)]?.valorConta) || 0; if (dito) return [dito];
  const rx = (_rx?.fixos || []).filter(x => x.nome && _semDia(x.nome) === _semDia(nome)).map(x => _num(x.valor)).find(v => v > 0); if (rx) return [rx];
  const n = /(\d+(?:\.\d{3})*,\d{2})(?!\d)/.exec(String(nome).replace(/^.*?\bdia\b/i, '')); return n && _num(n[1]) > 0 ? [_num(n[1]) * 4, _num(n[1])] : [];
}
function _foiConta(r) {
  const disse = _marcas[r.id]?.foiConta; if (disse) return disse === 'sim';
  const vs = _valoresConta(r.cofre), v = Number(r.valor) || 0;   // 10% de folga: a conta muda um pouco de um mês pro outro
  return PC.pertoDoDia(r.cofre, diaISO(new Date(_quando(r))), vs.length ? 10 : 7) && (!vs.length || vs.some(x => Math.abs(x - v) <= x * 0.1));
}
// (28/12, Élton) Dinheiro tirado de cofre de conta fixa ("Carro - Dia 5") que NÃO foi pra conta dele:
// resgate sem gasto fixo logo depois (até 24h) ou gasto de outro tipo pago direto com o cofre
function _desvioContaFixa(per, m) {
  const ok = _j.todos.filter(i => i.status === 'approved'), nomes = new Set(), itens = []; let total = 0, pagou = 0;
  const limpa = n => String(n).replace(/\s*-\s*dia\b.*$/i, '').trim();
  const fixos = ok.filter(i => _modal(i) === 'gasto' && _cat(i) === 'fixo').map(i => ({ t: _quando(i), v: Number(i.valor) || 0 }));
  // Não foi a conta: o pagamento de mesmo valor é dessa retirada, não serve pra outra conta
  const disse = r => _marcas[r.id]?.foiConta || '', fora = r => !_foiConta(r);
  for (const r of ok) if (!r.manual && r.tipo === 'cofre' && r.direcao !== 'guardou' && MP.ehCofreDeConta(r.cofre) && fora(r)) {
    const t0 = _quando(r), f = fixos.find(x => Math.abs(x.v - (Number(r.valor) || 0)) < 0.01 && x.t >= t0 && x.t - t0 <= 864e5); if (f) f.v = 0;
  }
  for (const r of ok) {
    const d = dataEfetiva(r, m); if (d < per.ini || d > per.fim) continue;
    if (!r.manual && r.tipo === 'cofre' && r.direcao !== 'guardou' && MP.ehCofreDeConta(r.cofre)) {
      const t0 = _quando(r), v = Number(r.valor) || 0;
      let pago = 0; if (!fora(r)) for (const f of fixos) if (f.v > 0 && f.t >= t0 && f.t - t0 <= 864e5 && pago < v - 0.005) { const u = Math.min(f.v, v - pago); pago += u; f.v -= u; }
      if (disse(r) === 'sim') pago = v;
      pagou += pago; if (v - pago > 0.005) { total += v - pago; nomes.add(limpa(r.cofre)); }
      if (pago > 0.005) itens.push({ id: r.id, d, nome: limpa(r.cofre), v: pago, ok: true, troca: true });
      if (v - pago > 0.005) itens.push({ id: r.id, d, nome: limpa(r.cofre), v: v - pago, ok: false, troca: true });
      continue;
    }
    const c = r.manual?.conta || '';
    if (r.manual && _modal(r) === 'gasto' && c.startsWith('cofre:') && MP.ehCofreDeConta(c.slice(6)) && _cat(r) !== 'fixo') { total += Number(r.valor) || 0; nomes.add(limpa(c.slice(6))); itens.push({ id: r.id, d, nome: limpa(c.slice(6)), v: Number(r.valor) || 0, ok: false }); }
    else if (r.manual && _modal(r) === 'gasto' && c.startsWith('cofre:') && MP.ehCofreDeConta(c.slice(6))) { pagou += Number(r.valor) || 0; itens.push({ d, nome: limpa(c.slice(6)), v: Number(r.valor) || 0, ok: true }); }
  }
  return { total, pagou, nomes: [...nomes], itens: itens.sort((a, b) => a.d.localeCompare(b.d)) };
}
// (02/01, Élton) Detalhes da semana: toda ida e volta dos cofrinhos, dizendo se guardou ou retirou.
// As retiradas dos cofres de conta já vêm do _desvioContaFixa, sabendo se pagou a conta. Nas outras a pessoa
// escreve o destino ("viagem"), que fica na marca da transação (mp_marcas[id].pra).
let _detAberto = false, _praId = '';
const _praDe = x => _marcas[x.id]?.pra || '';
const _podePra = x => !x.guardou && !x.ok && !!x.id;
const _chavePra = x => (x.ok ? 'ok|' : '') + x.id;   // a mesma retirada pode ter uma parte que pagou a conta e outra que não
function _praForm(x, idas) {
  const outras = new Set(idas.filter(o => _podePra(o) && !_praDe(o) && o.id !== x.id).map(o => o.id)).size;
  const bts = '<div class="cf-res-bts"><button class="cf-saldo-bt" type="submit">Salvar</button><button class="cf-saldo-bt" data-cf-pra="" type="button">Cancelar</button></div>';
  if (x.ok) return `<form class="cf-pra" data-cf-pra-form="${_esc(x.id)}" data-nao-conta><label class="cf-campo-saldo"><small>Não foi a conta? Diga pra que foi</small><input class="rx-valor" name="pra" maxlength="30" autocomplete="off" required placeholder="Ex.: Exame de faixa"></label>${bts}</form>`;
  return `<form class="cf-pra" data-cf-pra-form="${_esc(x.id)}"><label class="cf-campo-saldo"><small>Pra que foi?</small><input class="rx-valor" name="pra" maxlength="30" autocomplete="off" placeholder="Ex.: Viagem" value="${_esc(_praDe(x))}"></label>
    ${outras ? `<label class="cf-pra-todas"><input type="checkbox" name="todas"> <span>${outras > 1 ? `Usar também nas outras ${outras} retiradas sem destino` : 'Usar também na outra retirada sem destino'}</span></label>` : ''}
    ${x.troca ? `<button class="cf-saldo-bt" data-cf-foi-conta="${_esc(x.id)}" type="button">✅ Pagou a conta</button>` : ''}${bts}</form>`;
}
function _detalhesHtml(idas) {
  if (!idas.length) return '';
  return `<details class="cf-graf-det"${_detAberto ? ' open' : ''}><summary data-cf-det>Detalhes</summary>${idas.map(x => {
    const pra = _praDe(x), fim = x.ok && x.troca ? ` · <button class="cf-pra-bt" data-cf-pra="${_esc(_chavePra(x))}" type="button">pagou a conta ✏️</button>` : !_podePra(x) ? (x.ok ? ' · pagou a conta' : '')
      : ` · <button class="cf-pra-bt" data-cf-pra="${_esc(x.id)}" type="button">${_esc(pra || (x.conta ? 'outros fins' : 'pra quê?'))} ✏️</button>`;
    return `<div class="cf-pct-lin"><span>${_dataBr(x.d).slice(0, 5)} · <b class="${x.guardou ? 'mp-v-mais' : 'mp-v-menos'}">${x.guardou ? 'Guardou' : 'Retirou'}</b> · ${_esc(x.nome)}${fim}</span><span><b>${brl(x.v)}</b></span></div>${(_podePra(x) || x.troca) && _chavePra(x) === _praId ? _praForm(x, idas) : ''}`;
  }).join('')}</details>`;
}
// "Retirou pra viagem", "Retirou pra outros fins": soma por destino, só dos cofrinhos de conta
function _destinosHtml(itens) {
  const por = new Map();
  for (const x of itens) { if (x.ok) continue; const n = _praDe(x) || 'outros fins', k = PC.normal(n), a = por.get(k) || { n, v: 0, de: new Set() }; a.v += x.v; a.de.add(x.nome); por.set(k, a); }
  return [...por.values()].map(a => `🐷 Retirou das contas pra ${_esc(a.n)}${_deQuais(a.de)} <b>${brl(a.v)}</b>`);
}
// (02/01/2027, Élton) O nome no lugar da soma: cada conta paga numa linha, e de quais cofrinhos saiu o resto
const _deQuais = ns => { const l = [...ns]; return l.length ? ` (${_esc(l.slice(0, 4).join(', '))}${l.length > 4 ? ` e mais ${l.length - 4}` : ''})` : ''; };
function _pagouHtml(itens) {
  const por = new Map(); for (const x of itens) if (x.ok) por.set(x.nome, (por.get(x.nome) || 0) + x.v);
  return [...por].filter(([, v]) => v > 0.005).sort((a, b) => b[1] - a[1]).map(([n, v]) => `🐷 Pagou a conta ${_esc(n)} <b>${brl(v)}</b>`);
}
function _idasCofrinhos(per, m, itensConta) {
  const limpa = n => String(n).replace(/\s*-\s*dia\b.*$/i, '').trim(), sem = c => String(c || '').replace(/^cofre:/, '');
  const ehC = c => String(c || '').startsWith('cofre:') || _ehReserva(c) || _ehInvest(c), nome = c => c === 'invest' ? 'Investimento' : sem(c);
  const l = itensConta.map(x => ({ ...x, guardou: false, conta: true }));
  for (const i of _j.todos) {
    if (i.status !== 'approved') continue; const d = dataEfetiva(i, m); if (d < per.ini || d > per.fim) continue;
    const v = Number(i.valor) || 0, t = i.manual, put = (nome, guardou) => l.push({ id: i.id, d, nome: limpa(nome), v, guardou });
    if (!t && i.tipo === 'cofre' && MP.ehCofreDeConta(i.cofre)) { if (i.direcao === 'guardou') put(i.cofre, true); continue; }
    if (t?.tipo === 'transf') { if (ehC(t.conta)) put(nome(t.conta), false); if (ehC(t.destino)) put(nome(t.destino), true); continue; }
    const mc = _movCofre(i);
    if (mc) { put(t ? nome(t.conta) : i.cofre, mc < 0); continue; }
    const mv = _movReserva(i); if (mv) put(mv[0], mv[1] < 0);
  }
  return l.sort((a, b) => a.d.localeCompare(b.d));
}
// (02/01, Élton) Avisos do gráfico com ✕: fechou, não volta nesse aparelho. Se o valor mudar ou for outra semana, é
// outro aviso e aparece de novo. Guarda só um número que resume o texto, nunca valor nem nome.
const K_AVISOS = 'falcon_cf_avisos_lidos';
const _avisosLidos = () => { try { const l = JSON.parse(localStorage.getItem(K_AVISOS) || '[]'); return Array.isArray(l) ? l : []; } catch (_) { return []; } };
function _avisoHtml(t, per, cls = '') {
  let h = 5381; for (const c of per.tipo + per.ini + t) h = (h * 33 ^ c.charCodeAt(0)) >>> 0;
  const id = h.toString(36);
  return !t || _avisosLidos().includes(id) ? '' : `<div class="cf-graf-mais ${cls}"><div>${t}</div><button class="cf-aviso-x" data-cf-aviso-x="${id}" type="button" aria-label="Fechar aviso">✕</button></div>`;
}
// (02/01, Élton) No alto vai o valor real (ganhos − gastos, igual às barras). Aqui embaixo, o que o dinheiro
// guardado fez com ele: cobriu o que faltou, ou recebeu parte do que sobrou. saldo = real + idas e voltas dos guardados.
function _guardadoHtml(real, saldo, temOutros, per) {
  const c = v => Math.round(v * 100) / 100, mov = c(saldo - real), fica = c(saldo), r = c(real), b = v => `<b>${brl(Math.abs(v))}</b>`;
  let bom = true, t = '';
  if (r < 0) {
    if (mov > 0 && fica >= 0) t = `✅ <b>Não ficou no vermelho.</b> Tu usou ${b(mov)} do que tinha guardado${fica > 0 ? ` e ainda restou ${b(fica)}` : ''}.`;
    else { bom = false; t = mov > 0 ? `⚠️ Tu usou ${b(mov)} do que tinha guardado, mas ainda faltou ${b(fica)}.` : `⚠️ Gastou mais do que ganhou e não usou dinheiro guardado pra cobrir.`; }
  } else if (mov < 0) {
    const foi = temOutros ? 'separou' : 'guardou';
    t = fica >= 0 ? `🐷 Desse valor, tu ${foi} ${b(mov)}. ${fica > 0 ? `Livre pra usar: ${b(fica)}.` : 'Não restou nada solto.'}` : `🐷 Tu ${foi} ${b(mov)}, que é ${b(fica)} a mais do que sobrou.`;
  } else if (mov > 0) t = `🐷 Tu também tirou ${b(mov)} do que tinha guardado. Livre pra usar: ${b(fica)}.`;
  return _avisoHtml(t, per, bom ? '' : 'cf-graf-alerta');
}
// (02/01, Élton) Tirou da Reserva de Segurança ou de cofrinho com meta = pegou emprestado de si mesmo: diz quanto
// falta repor até voltar a zero, desde 28/12/2026 (a conta fica em PC.aRepor). Cofre de conta fixa não entra.
const RES_DESDE = '2026-12-28';
const _ehSeguranca = n => _ehReserva(n) && (/seguran|emerg|financeir/i.test(n) || /^\s*reserva\s*$/i.test(n));
// Por cofrinho: pegou (no período), falta (emprestado ainda sem repor) e aporte (semanas da meta que ficaram pra trás)
const _ehReservaReal = n => !MP.ehCofreDeConta(n) && (_ehSeguranca(n) || /oportunidade/i.test(n) || !!_planoDe(n) || !!_metaLivre(n));
function _dividas(per, hoje) {
  if (!_j || _j.cortado || _j.erros.length) return [];   // sem a lista inteira, cobraria o que não deve
  const nomes = new Map(), cent = v => Math.round(v * 100) / 100;
  for (const n of [..._j.todos.filter(i => i.tipo === 'cofre' && i.cofre).map(i => i.cofre), ...Object.keys(_planos())]) if (!MP.ehCofreDeConta(n) && !_estaOculto(n)) nomes.set(PC.normal(n), n);
  return [...nomes.values()].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(nome => {
    const p = _planoReal(nome), seg = _ehSeguranca(nome), comMeta = !!p && p.fim >= hoje;
    if (!comMeta && !seg) return null;
    const { pegou, falta } = PC.aRepor(p, _j.todos, nome, { desde: RES_DESDE, hoje, ini: per.ini, fim: per.fim, soMeta: !seg });
    return { nome, p, comMeta, pegou, falta, aporte: comMeta ? Math.max(0, cent(_situacaoDe(nome).atraso - falta)) : 0 };
  }).filter(Boolean);
}
function _reporHtml(per, hoje) {
  return _dividas(per, hoje).map(({ nome, p, comMeta, pegou, falta }) => {
    const n = `<b class="cf-nome">${_esc(nome)}</b>`, v = x => `<b>${brl(x)}</b>`;
    const alem = falta > 0 && comMeta ? `, além dos ${v(p.valor)} da semana` : '';
    let t = '';
    if (pegou > 0) t = `🐷 Tu pegou ${v(pegou)} emprestado de ${n}. ${falta <= 0 ? (comMeta ? '✅ A meta está em dia.' : '✅ Já repôs tudo.') : Math.abs(falta - pegou) < 0.01 ? `Falta repor esse valor${alem}.` : `Hoje falta repor ${v(falta)}${alem}.`}`;
    else if (falta > 0 && hoje >= per.ini && hoje <= per.fim) t = `🐷 Ainda falta repor ${v(falta)} em ${n}${alem}.`;
    return _avisoHtml(t, per, falta > 0 ? 'cf-graf-repor' : '');
  }).join('');
}
// (02/01, Élton) Aba Cofrinhos: fixo no alto, sem ✕, quanto a pessoa deve pra cada cofrinho. Some quando zera.
function _devendoHtml(dividas) {
  const l = dividas.filter(x => x.falta + x.aporte > 0.005); if (!l.length) return '';
  const tot = l.reduce((a, x) => a + x.falta + x.aporte, 0), lin = (n, v) => `<div class="cf-pct-lin"><span>${n}</span><span><b>${brl(v)}</b></span></div>`;
  return `<div class="mp-res cf-devendo"><div class="mp-res-tit">⏳ Falta repor nos cofrinhos</div>${l.map(x => `<div class="cf-devendo-item"><div class="cf-pct-lin"><b class="cf-nome">${_esc(x.nome)}</b><b class="cf-devendo-v">${brl(x.falta + x.aporte)}</b></div>${x.falta > 0 ? lin('Pegou emprestado', x.falta) : ''}${x.aporte > 0 ? lin('Aporte da semana que faltou', x.aporte) : ''}</div>`).join('')}
    ${l.length > 1 ? `<div class="cf-pct-lin cf-graf-tot"><span>Total</span><span>${brl(tot)}</span></div>` : ''}<small class="mp-nota">Vai baixando conforme tu guarda.</small></div>`;
}
function _graficoHtml() {
  const m = _todas(), hoje = diaISO(new Date());
  const fatias = _periodosGrafico(_p).map(per => {
    const [y, mo, d] = per.ini.split('-').map(Number), [, mf, df] = per.fim.split('-').map(Number);
    const rot = per.tipo === 'mes' ? MESES[mo - 1].slice(0, 3) : `${d}/${mo}`;
    const sub = per.tipo === 'mes' ? String(y) : `a ${df}/${mf}`;
    return { per, rot, sub, g: 0, p: 0, sep: 0, usado: 0, futuro: false,   // (28/12, Élton) semana/mês que vem também abre, pra consultar e editar
 atual: per.ini === _p.ini };
  });
  for (const i of _j.todos) {
    if (i.status !== 'approved') continue;
    const md = _modal(i);
    // (12/12, Élton) Cofre de conta fixa ("Internet - Dia 10"): separar já é o gasto, igual à aba Pessoal;
    // pagar a conta com o dinheiro dele não conta de novo
    const deConta = i.tipo === 'cofre' && MP.ehCofreDeConta(i.cofre);
    if (!deConta && (md === 'transf' || (md === 'gasto' && MP.DO_NEGOCIO.includes(_cat(i))))) continue;
    const d = md === 'ganho' ? _diaQueCai(i, m) : _diaDoGasto(i, m), f = fatias.find(x => d >= x.per.ini && d <= x.per.fim); if (!f) continue;
    const v = Number(i.valor) || 0;
    if (deConta) { if (i.direcao === 'guardou') f.sep += v; else f.usado += v; }
    else if (md === 'ganho') f.g += v;
    else { f.p += v; const c = i.manual?.conta || ''; if (c.startsWith('cofre:') && MP.ehCofreDeConta(c.slice(6))) f.usado += v; }
  }
  for (const f of fatias) f.p += f.sep - Math.min(f.usado, f.p);
  // (17/12, Élton) Reserva no resultado da semana: guardar sai da conta e tirar entra (as barras seguem
  // só com ganho e gasto de verdade). Embaixo, quanto de cada reserva ficou guardado sobre o que ganhou.
  const at = fatias[2], porRes = {};
  let guard = 0, tirou = 0, investiu = 0, resgInv = 0, aporte = 0, devolveu = 0, cofG = 0, cofT = 0, somaG = 0, somaT = 0; const linRes = {}, cofGn = new Set(), cofTn = new Set();
  for (const i of _j.todos) {
    if (i.status !== 'approved') continue; const d = dataEfetiva(i, m); if (d < at.per.ini || d > at.per.fim) continue;
    // (17/12, Élton) Dinheiro teu que foi pro negócio sai da conta; o que o negócio te devolve no Pix entra
    if (i.tipo === 'gasto' && _cat(i) === 'negocio') { aporte += Number(i.valor) || 0; continue; }
    if (_ehDev(i)) { devolveu += Number(i.valor) || 0; continue; }
    if (!i.manual && i.tipo === 'gasto' && _cat(i) === 'investimento') { investiu += Number(i.valor) || 0; porRes.__inv = (porRes.__inv || 0) + (Number(i.valor) || 0); continue; }
    // (02/01, Élton) Reserva de verdade (segurança, oportunidade ou cofrinho com meta) aparece pelo NOME; o resto, mesmo
    // com "Reserva" no nome, soma em "outros cofres". Só muda a linha: o resultado é o mesmo.
    const poe = (nome, v) => { if (_ehReservaReal(nome)) { const a = linRes[PC.normal(nome)] ||= { nome, g: 0, t: 0 }; if (v > 0) a.t += v; else a.g -= v; } else if (v > 0) { cofT += v; cofTn.add(nome); } else { cofG -= v; cofGn.add(nome); } };
    const mc = _movCofre(i);
    if (mc) { const nm = i.manual?.tipo === 'gasto' ? String(i.manual.conta).slice(6) : i.cofre; if (mc > 0) somaT += mc; else somaG -= mc; poe(nm, mc); continue; }
    const mv = _movReserva(i); if (!mv) continue;
    if (_ehInvest(mv[0]) && !_ehReserva(mv[0])) { if (mv[1] > 0) resgInv += mv[1]; else investiu -= mv[1]; }
    else { if (mv[1] > 0) tirou += mv[1]; else guard -= mv[1]; poe(mv[0], mv[1]); }
    const kr = _ehInvest(mv[0]) && !_ehReserva(mv[0]) ? '__inv' : mv[0]; porRes[kr] = (porRes[kr] || 0) - mv[1];
  }
  // (28/12, Élton) Cofre de conta fixa: tirar pra pagar a conta não aparece; tirar pra outra coisa avisa
  const desvio = _desvioContaFixa(at.per, m);
  const saldo = at.g - at.p - guard + tirou - investiu + resgInv - aporte + devolveu - somaG + somaT;
  const real = Math.round((at.g - at.p) * 100) / 100;
  const topoGraf = `<small>${real < 0 ? 'Faltou' : 'Sobrou'}</small><b class="${real >= 0 ? 'mp-v-mais' : 'mp-v-menos'}">${real > 0 ? '+' : ''}${brl(real)}</b>`;
  // (17/12, Élton) Quanto do que ganhou no período ficou em cada reserva (tirar mais do que guardou dá negativo)
  const gTot = at.g, resTot = porRes;
  const pct = v => `${v < 0 ? '−' : ''}${Math.round(Math.abs(v) / gTot * 100)}%`, pct2 = r => `${r < 0 ? '−' : ''}${Math.round(Math.abs(r) * 100)}%`;
  const mov = [...Object.values(linRes).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).flatMap(x => [x.g > 0.005 && `🐷 Guardou em ${_esc(x.nome)} <b>${brl(x.g)}</b>`, x.t > 0.005 && `🐷 Retirou de ${_esc(x.nome)} <b>${brl(x.t)}</b>`]), investiu && `📈 Investiu <b>${brl(investiu)}</b>`, resgInv && `📈 Resgatou do investimento <b>${brl(resgInv)}</b>`, cofG && `🐷 Guardou em outros cofres${_deQuais(cofGn)} <b>${brl(cofG)}</b>`, cofT && `🐷 Retirou de outros cofres${_deQuais(cofTn)} <b>${brl(cofT)}</b>`, aporte && `💼 Pôs no negócio <b>${brl(aporte)}</b>`, devolveu && `↩️ O negócio te devolveu <b>${brl(devolveu)}</b>`, ..._pagouHtml(desvio.itens), ..._destinosHtml(desvio.itens)].filter(Boolean);
  // (28/12, Élton) Botão Detalhes: cada ida e volta dos cofrinhos (data, guardou ou retirou, cofre, valor, pra quê)
  const idas = _idasCofrinhos(at.per, m, desvio.itens);
  const detCofre = _detalhesHtml(idas);
  const resLinha = (mov.length ? `<div class="cf-graf-res cf-graf-mov">${mov.map(x => `<span>${x}</span>`).join('')}${detCofre}</div>` : '')
    // (17/12, Élton) Na semana só as linhas de cima; o quadradinho (reservas, total e meta) só no Mês
    + (_j.todos.length && _p.tipo === 'mes' ? (() => {
      // (17/12, Élton) Meta: guardar 20% do que ganha por mês (reserva + investimento)
      const mIni = at.per.ini.slice(0, 8) + '01', mFim = diaISO(new Date(+at.per.ini.slice(0, 4), +at.per.ini.slice(5, 7), 0));
      let gm = 0, nm = 0; const rm = {};
      for (const i of _j.todos) {
        if (i.status !== 'approved') continue; const d = dataEfetiva(i, m);
        if (!i.manual && i.tipo === 'gasto' && _cat(i) === 'investimento') { if (d >= mIni && d <= mFim) { nm += Number(i.valor) || 0; rm.__inv = (rm.__inv || 0) + (Number(i.valor) || 0); } continue; }
        const mv = _movReserva(i); if (mv) { if (d >= mIni && d <= mFim) { nm -= mv[1]; const kr = _ehInvest(mv[0]) && !_ehReserva(mv[0]) ? '__inv' : mv[0]; rm[kr] = (rm[kr] || 0) - mv[1]; } continue; }
        if (_modal(i) === 'ganho' && !MP.DO_NEGOCIO.includes(_cat(i))) { const dc = _diaQueCai(i, m); if (dc >= mIni && dc <= mFim) gm += Number(i.valor) || 0; }
      }
      const META = 0.2, pm = gm ? nm / gm : 0, falta = Math.max(0, gm * META - nm);
      const metaHtml = gm ? `<div class="cf-meta"><div class="cf-pct-lin"><span>🎯 Meta do mês: guardar 20%</span><span><b class="${pm >= META ? 'mp-v-mais' : pm < 0 ? 'mp-v-menos' : ''}">${pct2(pm)}</b></span></div>
          <div class="cf-meta-barra"><i style="width:${Math.max(0, Math.min(100, pm / META * 100))}%"></i></div>
          <small>${pm >= META ? `✅ Bateu a meta de ${MESES[+mIni.slice(5, 7) - 1]}! Guardou ${brl(nm)} de ${brl(gm)}.` : `Faltam <b>${brl(falta)}</b> pra guardar 20% de ${brl(gm)} (ganhos de ${MESES[+mIni.slice(5, 7) - 1]} até agora).`}</small></div>` : '';
      // (17/12, Élton) Só o mês, pra não confundir com a semana
      const gTot = gm, resTot = rm, pct = v => `${v < 0 ? '−' : ''}${Math.round(Math.abs(v) / gTot * 100)}%`;
      const res = Object.entries(resTot).filter(([n, v]) => n !== '__inv' && Math.abs(v) > 0.005), tot = res.reduce((a, [, v]) => a + v, 0), inv = resTot.__inv || 0;
      const lin = (n, v, cls = '') => `<div class="cf-pct-lin ${cls}"><span>${n}</span><span><b class="${v >= 0 ? 'mp-v-mais' : 'mp-v-menos'}">${pct(v)}</b> <small>${brl(v)}</small></span></div>`;
      const temLin = gTot && (res.length || Math.abs(inv) > 0.005);
      if (!temLin && !metaHtml) return '';
      if (!temLin) return `<div class="cf-graf-pct">${metaHtml}</div>`;
      return `<div class="cf-graf-pct"><div class="cf-pct-tit">🐷 Guardado do que tu ganhou em ${MESES[+mIni.slice(5, 7) - 1]} <span style="white-space:nowrap">(${brl(gTot)})</span></div>${res.map(([n, v]) => lin(_esc(n), v)).join('')}${Math.abs(inv) > 0.005 ? lin('📈 Investimento', inv) : ''}${res.length + (Math.abs(inv) > 0.005 ? 1 : 0) > 1 ? lin('Total', tot + inv, 'cf-graf-tot') : ''}${metaHtml}</div>`;
    })() : '');
  _pergRes = new Map();
  const pergHtml = '';
  const max = Math.max(...fatias.map(f => Math.max(f.g, f.p)), 1), alt = v => v ? Math.max(3, Math.round(v / max * 100)) : 0;
  return `<div class="mp-res cf-graf">
      ${_dobraTopo('graf', 'Ganhos e gastos', `<span class="cf-graf-sobra">${topoGraf}</span>`)}
      <div class="cf-dobra-corpo" ${_dobraAberta('graf') ? '' : 'hidden'}>
      <div class="cf-graf-barras">${fatias.map(f => `<button class="cf-graf-col${f.atual ? ' cf-graf-atual' : ''}" type="button" ${f.futuro ? 'disabled' : `data-cf-ir="${f.per.ini}"`} aria-label="${_esc(f.rot)} ${_esc(f.sub)}: ganhos ${brl(f.g)}, gastos ${brl(f.p)}">
          <span class="cf-graf-par"><i class="cf-g" style="height:${alt(f.g)}%"></i><i class="cf-p" style="height:${alt(f.p)}%"></i></span>
          <small>${_esc(f.rot)}<br>${_esc(f.sub)}</small></button>`).join('')}</div>
      <div class="cf-graf-leg"><span><i class="cf-g"></i>Ganhos <b class="mp-v-mais">${brl(at.g)}</b></span><span><i class="cf-p"></i>Gastos <b class="mp-v-menos">${brl(at.p)}</b></span></div>
      ${_guardadoHtml(real, saldo, !!(aporte || devolveu || investiu || resgInv), at.per)}
      ${_reporHtml(at.per, hoje)}
      ${resLinha}
      </div>
    </div>${pergHtml}`;
}

// (26/12/2026, Élton) 🎯 Plano do cofrinho: valor toda semana; o que faltar soma na próxima (plano-cofre.js)
let _planoAberto = '';
const _planos = () => _rx?.planos_cofre || {};
const _planoDe = nome => Object.keys(_planos()).find(n => PC.normal(n) === PC.normal(nome)) || '';
// O plano com o começo certo (meta criada no meio da semana em que já guardou)
// (02/01/2027, Élton) Um número só: o "já tem" da meta sai do saldo do cofrinho. Sem saldo informado, vale o da meta.
function _planoReal(nome) {
  const g = d => PC.guardadoNoCofre(_j.todos, nome, d), p = PC.comecoReal(_planos()[_planoDe(nome)], g), s = p && _saldoDe(nome);
  return p && s !== null ? { ...p, ja: Math.round((s - g(p.ini)) * 100) / 100 } : p;
}
const NOVO_PLANO = '__novo';
const _noMp = nome => _conectado && (_j?.todos || []).some(i => !i.manual && i.tipo === 'cofre' && PC.normal(i.cofre) === PC.normal(nome));
const _guardouHoje = nome => PC.guardadoNoCofre(_j.todos, nome, diaISO(new Date()));
const _emReal = (v, zero = false) => v || (zero && v === 0) ? Number(v).toFixed(2).replace('.', ',') : '';
// O que já tem no cofre: o saldo dele. Sem saldo, o que a meta sabe.
function _jaNoCofre(nome) {
  if (nome === NOVO_PLANO) return 0;
  const p = _planoReal(nome), s = _saldoDe(nome);
  return s !== null ? s : p ? Math.max(0, (p.ja || 0) + PC.guardadoNoCofre(_j.todos, nome, p.ini)) : 0;
}
function _planoFormHtml(nome) {
  const p = _planoReal(nome) || {}, dia = p.dia ?? 1, ja = _jaNoCofre(nome), novo = nome === NOVO_PLANO;
  const livre = novo || p.valor ? null : _metaLivre(nome), tem = !!p.valor || !!livre, sabe = p.valor || _saldoDe(nome) !== null;
  const meta = p.valor ? p.meta || (p.ja || 0) + PC.situacao(p, 0, p.ini).total : livre?.meta || 0;
  return `<form class="cf-saldo-form cf-plano-form" data-cf-plano-salvar="${_esc(nome)}">
      ${novo ? `<label><span>Pra que é esse cofrinho?</span><input class="rx-nome" name="nome" maxlength="50" placeholder="Ex.: Viagem, IPVA, Reserva" autocomplete="off" required></label>` : ''}
      <label><span>Quanto quer juntar?${novo ? ' <small>(opcional: dá pra criar sem meta)</small>' : ''}</span><input class="rx-valor" name="meta" inputmode="decimal" placeholder="R$ 0,00" value="${_emReal(meta)}"${novo ? '' : ' required'}></label>
      <label><span>Quanto já tem guardado nele?</span><input class="rx-valor" name="ja" inputmode="decimal" placeholder="R$ 0,00" value="${sabe ? _emReal(ja, true) : ''}"></label>
      ${p.valor ? `<span>Começou em <small>(o Falcon conta as semanas a partir daqui)</small></span>
      <input type="date" name="ini" value="${_esc(p.ini)}" aria-label="Começou em">` : ''}
      <label class="cf-plano-lembrar"><input type="checkbox" name="semprazo"${livre ? ' checked' : ''}><span>Sem prazo <small>(mostra só a meta e o progresso)</small></span></label>
      <div class="cf-so-prazo"><span>Até quando?</span>
      <input type="date" name="fim" value="${_esc(p.fim || '')}" aria-label="Até quando">
      <label><span>Guardar em qual dia da semana?</span><select name="dia">${DIAS.map((d, i) => `<option value="${i}"${i === dia ? ' selected' : ''}>${d}</option>`).join('')}</select></label>
      <label class="cf-plano-lembrar"><input type="checkbox" name="lembrar"${p.valor && p.lembrar === false ? '' : ' checked'}><span>Me lembrar no Ritual toda semana</span></label></div>
      <div class="cf-plano-conta" aria-live="polite">Diga quanto e até quando: o Falcon calcula o valor da semana.</div>
      <div class="cf-bts${novo || tem ? '' : ' cf-um'}">${novo || tem ? '<button class="btn-secondary" data-cf-plano-x type="button">Cancelar</button>' : ''}<button class="btn-primary" type="submit">${novo || tem ? 'Salvar' : 'Salvar meta'}</button></div>
      ${novo || tem ? '' : `<button class="btn-secondary cf-sem-meta" data-cf-sem-meta="${_esc(nome)}" type="button">Sem meta por enquanto</button>`}
      ${tem ? `<button class="mt-link-mini" data-cf-plano-tirar="${_esc(nome)}" type="button">Tirar essa meta</button>` : ''}
    </form>`;
}
// Lê o formulário e devolve o plano pronto (ou o que falta)
function _lerPlano(f) {
  const hoje = diaISO(new Date()), meta = _num(f.meta.value), ja = _num(f.ja.value), fim = f.fim.value;
  const alvo = f.dataset.cfPlanoSalvar, temJa = /\d/.test(f.ja.value);
  if (!(meta > 0)) return alvo === NOVO_PLANO ? { semMeta: true, ja: temJa ? ja : null } : { erro: 'Diga quanto quer juntar' };
  if (f.semprazo.checked) return { livre: { meta }, ja: temJa ? ja : null };
  if (!temJa) return { erro: 'Diga quanto já tem guardado. Se não tem nada, ponha 0' };
  if (ja >= meta) return { erro: 'Você já tem esse valor guardado. Coloque uma meta maior.' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fim) || fim < hoje) return { erro: 'Escolha até quando, ou marque Sem prazo' };
  const nome = f.dataset.cfPlanoSalvar, velho = _planoReal(nome), ini = velho ? f.ini.value : hoje;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ini) || (ini > hoje && ini !== velho.ini)) return { erro: 'Escolha o dia em que começou, até hoje' };
  if (ini < `${hoje.slice(0, 4) - 5}${hoje.slice(4)}`) return { erro: 'O começo pode ser de até 5 anos atrás' };
  const novo = { meta, ja, dia: Number(f.dia.value), ini, fim, lembrar: f.lembrar.checked }, n = PC.datasDoPlano({ ...novo, ini: ini > hoje ? ini : hoje }).length;
  if (!n) return { erro: 'Esse dia da semana não aparece até essa data' };
  if (n > 260) return { erro: 'Escolha uma data de até 5 anos' };
  const guardado = d => PC.guardadoNoCofre(_j.todos, nome, d), pronto = q => { const p = PC.comecoReal(q, guardado); return { p, n, s: PC.situacao(p, guardado(p.ini), hoje) }; };
  // Meta nova começa hoje: o que já entrou hoje conta como guardado da semana, não como o que tinha antes
  if (!velho) { novo.ja = Math.round((ja - (nome === NOVO_PLANO ? 0 : _guardouHoje(nome))) * 100) / 100; return pronto({ ...novo, valor: PC.porSemana(meta, novo.ja, novo) }); }
  // (29/12, Élton) Editar guarda o começo e o que faltou. Mudou o começo: precisa dos depósitos desde lá
  if (ini !== velho.ini && (_j.cortado || _j.erros.length)) return { erro: 'Não deu pra ler todos os depósitos agora. Tente mudar o começo daqui a pouco.' };
  const mesIni = PC.segundaDe(ini).slice(0, 7);
  if (mesIni < _j.desde) return { buscar: mesIni };
  return pronto(PC.editarPlano(velho, { ...novo, tem: ja }, guardado, hoje));
}
// "Começou em" num mês que a tela ainda não buscou: busca os depósitos de lá
let _planoDesde = '';
async function _buscarDesde(f, mes) {
  _planoDesde = mes;
  f.querySelector('.cf-plano-conta').textContent = 'Buscando os depósitos desde lá…';
  const hojeMes = diaISO(new Date()).slice(0, 7), meses = _mesesEntre(mes, hojeMes);
  try {
    const [mp, man] = await Promise.all([
      _conectado ? Promise.all(meses.map(async m => _cacheMp[m] ||= await MP.lerRecebimentos(m))) : [],
      Promise.all(meses.map(async m => _cacheMan[m] ||= await lerTransacoes(`${m}-01`, _fimMes(m)))),
    ]);
    const tem = new Set(_j.todos.map(i => i.id));
    const mais = [...mp.flatMap(j => j.itens || []), ...man.flat().map(t => paraMovimento(t).item)].filter(i => i.tipo === 'cofre' && !tem.has(i.id) && tem.add(i.id));
    _j.crus.push(...mais); _j.todos.push(...CO.comNomes(_rx, mais));
    if (mp.some(j => j.total > (j.itens || []).length)) _j.cortado = true;
    _j.desde = mes;
  } catch (_) { if (f.isConnected) f.querySelector('.cf-plano-conta').textContent = 'Não deu pra buscar os depósitos. Escolha a data de novo.'; return; }
  finally { _planoDesde = ''; }
  if (f.isConnected) _contaDoPlano(f);
}
function _contaDoPlano(f) {
  const { p, n, s, buscar, livre, ja, semMeta } = _lerPlano(f), el = f.querySelector('.cf-plano-conta');
  f.querySelector('.cf-so-prazo').hidden = f.semprazo.checked; f.semprazo.closest('label').hidden = !!semMeta && !f.semprazo.checked;
  if (semMeta) { f.querySelector('.cf-so-prazo').hidden = true; el.textContent = ja === null ? 'Sem meta, e o saldo fica como não informado.' : `Sem meta, começando com ${brl(ja)}.`; return; }
  if (livre) { el.innerHTML = ja === null ? 'Saldo não informado: o progresso aparece quando tu puser quanto já tem.' : ja >= livre.meta ? '✅ Meta completa!' : `Faltam <b>${brl(livre.meta - ja)}</b> pra chegar na meta.`; return; }
  if (buscar) { if (_planoDesde !== buscar) _buscarDesde(f, buscar); return; }
  const faltou = s?.atraso && s.proxima ? `<br>⏳ Faltou <b>${brl(s.atraso)}</b> até aqui: na ${DIAS[p.dia].toLowerCase()}, ${_dataBr(s.proxima.data)}, separa <b>${brl(s.proxima.valor)}</b>.` : '';
  el.innerHTML = p ? `Guardar <b>${brl(p.valor)}</b> por semana, ${n} ${n === 1 ? 'vez' : 'vezes'}.${faltou}` : /\d/.test(f.ja.value) ? 'Diga quanto e até quando: o Falcon calcula o valor da semana.' : 'Diga quanto já tem guardado (0 se não tem nada) e até quando.';
}
function _abrirPlano(nome) {
  _planoAberto = nome; _pintarLista();
}
// Liga os formulários de meta da tela (sem meta, os campos já ficam à vista em cada cofrinho)
function _ligarPlanos() {
  _ov.querySelectorAll('.cf-rende-form').forEach(f => datasDoFalcon(f));
  _ov.querySelectorAll('.cf-plano-form').forEach(f => {
    datasDoFalcon(f); _contaDoPlano(f);
    f.addEventListener('input', () => _contaDoPlano(f)); f.addEventListener('change', () => _contaDoPlano(f));
  });
}
// (29/12, Élton) Saldo como campo (título em cima, campo embaixo), igual ao Registrar Transação.
// Tocar nele já digita, e Cancelar/Salvar aparecem embaixo.
function _saldoCampo(nome) {
  const k = 'cofre:' + nome, tem = k in _saldos, v = _sal?.atual[k] ?? (tem ? Number(_saldos[k].valor) : null);
  const cf = CO.cofres(_rx)[CO.idDe(_rx, nome)]?.conferido;
  return `<form class="cf-campos${_saldoAberto === k ? ' aberto' : ''}" data-cf-saldo-salvar="${_esc(k)}" data-cf-de="${tem ? v : ''}" autocomplete="off">
      <label class="cf-campo-saldo"><span class="cf-lbl">Saldo</span><input class="rx-valor" name="valor" inputmode="decimal" placeholder="R$ 0,00" value="${tem ? brl(v) : ''}" required></label>
      ${cf && tem ? `<small class="mp-nota cf-conferido">Conferido em ${_dataBr(diaISO(new Date(cf)))}</small>` : ''}
      <div class="cf-campos-pe">${_AJUSTE}<small class="mp-nota">Ponha quanto tem agora. Daí pra frente o Falcon soma e desconta sozinho.</small>
        <div class="cf-bts"><button class="btn-secondary" data-cf-saldo-x type="button">Cancelar</button><button class="btn-primary" type="submit">Salvar</button></div>
        ${tem ? `<button class="mt-link-mini" data-cf-saldo-tirar="${_esc(k)}" type="button">Parar de acompanhar esse saldo</button>` : ''}</div>
    </form>`;
}
// (29/12, Élton) Meta = bloco fixo com o desenho de um retrátil aberto (borda cinza, título e linha).
// Sem meta, os campos já ficam à vista (ou só o Editar, se escolheu "Sem meta por enquanto"). Não abre nem fecha: quem abre e fecha é o nome do cofrinho.
function _metaBloco(nome) {
  const p = _planoReal(nome), editando = _planoAberto === nome, livre = p ? null : _metaLivre(nome), sem = !p && !livre && !editando && _semMeta(nome);
  const alvo = livre ? livre.meta : p && (p.meta || (p.ja || 0) + PC.situacao(p, 0, p.ini).total);
  return `<div class="cf-meta-bloco">
      <div class="cf-meta-topo"><span class="cf-lbl">🎯 Meta</span>${alvo ? `<b>${brl(alvo)}</b>` : `<small>${sem ? 'Sem meta por enquanto' : 'Sem meta'}</small>`}</div>
      ${sem ? `<button class="cf-saldo-bt cf-meta-editar" data-cf-plano="${_esc(nome)}" type="button">✏️ Editar</button>` : p && !editando ? _planoHtml(nome) : livre && !editando ? _metaLivreHtml(nome, livre) : _planoFormHtml(nome)}
    </div>${editando || _noMp(nome) ? '' : `<button class="cf-saldo-bt cf-conta-nova" data-cf-guardei="${_esc(nome)}" type="button">＋ Guardei nesse cofrinho</button>${_conectado ? '<small class="mp-nota">Se guardou no Mercado Pago, não precisa registrar: entra sozinho.</small>' : ''}`}`;
}
// Situação da meta hoje (null = sem meta)
const _situacaoDe = nome => { const p = _planoReal(nome); return p && PC.situacao(p, PC.guardadoNoCofre(_j.todos, nome, p.ini), diaISO(new Date())); };
function _metaLivreHtml(nome, { meta }) {
  const v = _saldoDe(nome), pct = v === null ? 0 : Math.max(0, Math.min(100, Math.floor(v / meta * 100)));
  return `<div class="cf-lim cf-plano"><span class="cf-lim-top"><span>Sem prazo</span><b>${v === null ? '' : pct + '%'}</b></span>
      <span class="cf-lim-barra"><i style="width:${pct}%"></i></span>
      <small class="cf-lim-txt">${v === null ? '❔ Saldo não informado. Ponha o saldo ali em cima pra ver o progresso.' : v >= meta - 0.005 ? '✅ Meta completa!' : `Tem ${brl(v)}. Faltam ${brl(meta - v)}.`}</small>
    </div><button class="cf-saldo-bt cf-meta-editar" data-cf-plano="${_esc(nome)}" type="button">✏️ Editar</button>`;
}
function _planoHtml(nome) {
  const p = _planoReal(nome);
  const s = _situacaoDe(nome);
  const tem = s.ja + s.guardado, alvo = s.ja + s.total, pct = alvo ? Math.max(0, Math.min(100, Math.round(tem / alvo * 100))) : 0;
  const quando = s.proxima ? `${DIAS[p.dia].toLowerCase()}, ${_dataBr(s.proxima.data)}` : '';
  const txt = !s.falta ? '✅ Meta completa!'
    : _j.cortado || _j.erros.length ? 'Não deu pra ler todos os depósitos agora. Puxa a tela pra baixo pra tentar de novo.'
    : s.acabou ? `⏳ O prazo terminou e ainda faltam ${PC.reais(s.falta)}. Toque em Editar pra escolher outra data.`
    : s.atraso ? `⏳ Faltou ${PC.reais(s.atraso)} até aqui. ${s.proxima ? `Pra compensar, separa ${PC.reais(s.proxima.valor)} na ${quando}.` : ''}`
    : `✅ Em dia. Próximo: ${PC.reais(s.proxima.valor)}, ${quando}.`;
  return `<div class="cf-lim cf-plano${s.atraso ? ' cf-lim-perto' : ''}">
      <span class="cf-lim-top"><span>${PC.reais(p.valor)} por semana, até ${_dataBr(p.fim)}</span><b>${pct}%</b></span>
      <span class="cf-lim-barra"><i style="width:${pct}%"></i></span>
      <small class="cf-lim-txt">${txt}</small>
    </div><button class="cf-saldo-bt cf-meta-editar" data-cf-plano="${_esc(nome)}" type="button">✏️ Editar</button>`;
}
// (26/12/2026, Élton) 📋 Histórico do cofrinho: o que entrou e o que saiu. Abre com 3 meses; o botão busca mais 3.
let _hist = null;   // { nome, de: 'AAAA-MM', itens, carregando, erro, cortado }
const _mesMenos = (m, n) => { const [y, mo] = m.split('-').map(Number); return diaISO(new Date(y, mo - 1 - n, 1)).slice(0, 7); };
async function _abrirHist(nome, mais = false) {
  const hojeMes = diaISO(new Date()).slice(0, 7);
  const h = _hist = mais && _hist?.nome === nome ? { ..._hist, de: _mesMenos(_hist.de, 3), carregando: true, erro: '' } : { nome, de: _mesMenos(hojeMes, 2), itens: [], carregando: true };
  _pintarLista();
  try {
    const meses = _mesesEntre(h.de, hojeMes);
    const [mp, man] = await Promise.all([
      _conectado ? Promise.all(meses.map(async m => _cacheMp[m] ||= await MP.lerRecebimentos(m))) : [],
      Promise.all(meses.map(async m => _cacheMan[m] ||= await lerTransacoes(`${m}-01`, _fimMes(m)))),
    ]);
    const alvo = 'cofre:' + PC.normal(nome), itens = [];
    for (const i of CO.comNomes(_rx, [...mp.flatMap(j => j.itens || []), ...man.flat().map(t => paraMovimento(t).item)]))
      for (const [c, v] of _efeitos(i)) if (PC.normal(c) === alvo) itens.push({ i, v });
    for (const aj of CO.cofres(_rx)[CO.idDe(_rx, nome)]?.ajustes || []) if (aj.para !== null && aj.motivo !== 'conferiu' && diaISO(new Date(aj.em)).slice(0, 7) >= h.de) itens.push({ aj });
    // Rendimento estimado: uma linha por mês desde a última conferência (o de antes está anotado em cada ajuste)
    const porMes = {}; for (const x of _sal?.rend?.['cofre:' + nome] || []) { const m = porMes[x.dia.slice(0, 7)] ||= { v: 0 }; m.v += x.v; m.ate = x.dia; }
    for (const x of Object.values(porMes)) if (x.ate.slice(0, 7) >= h.de && x.v >= 0.005) itens.push({ re: { em: x.ate + 'T00:00:01', v: x.v } });
    for (const aj of CO.cofres(_rx)[CO.idDe(_rx, nome)]?.ajustes || []) if (aj.rendeu >= 0.005 && diaISO(new Date(aj.em)).slice(0, 7) >= h.de) itens.push({ re: { em: aj.em, v: aj.rendeu } });
    const qd = x => x.re ? Date.parse(x.re.em) - 1 : x.aj ? Date.parse(x.aj.em) : _quando(x.i);
    itens.sort((a, b) => qd(b) - qd(a));
    Object.assign(h, { itens, carregando: false, cortado: mp.some(j => j.total > (j.itens || []).length) });
  } catch (e) { Object.assign(h, { carregando: false, erro: e.message }); }
  if (_hist === h && _ov && _aba === 'cofres') _pintarLista();
}
function _histHtml(nome) {
  const h = _hist?.nome === nome ? _hist : null;
  if (!h) return '';
  const linha = ({ i, v, aj, re }) => {
    if (re) return `<div class="cf-hist"><span><b>Rendimento estimado</b><small>até ${diaISO(new Date(re.em)).split('-').reverse().join('/')} · CDI do Banco Central</small></span><b class="mp-v-mais">+${brl(re.v)}</b></div>`;
    if (aj) {
      const dif = aj.de === null ? null : aj.para - aj.de, q = diaISO(new Date(aj.em)).split('-').reverse().join('/');
      return `<div class="cf-hist"><span><b>${dif === null ? 'Saldo informado' : 'Ajuste'}</b><small>${q}${dif === null ? '' : ' · ' + (CO.MOTIVOS[aj.motivo] || 'Correção')}</small></span><b class="${dif > 0 ? 'mp-v-mais' : ''}">${dif === null ? brl(aj.para) : `${dif > 0 ? '+' : '−'}${brl(Math.abs(dif))}`}</b></div>`;
    }
    const t = i.manual, oque = v > 0 ? 'Aporte' : t?.tipo === 'gasto' ? 'Pagamento' : 'Resgate';
    const [y, m, d] = String(i.data).slice(0, 10).split('-');
    return `<div class="cf-hist"><span><b>${oque}</b><small>${d}/${m}/${y} · ${t ? _esc(t.descricao) : 'Mercado Pago'}</small></span><b class="${v > 0 ? 'mp-v-mais' : ''}">${v > 0 ? '+' : '−'}${brl(Math.abs(v))}</b></div>`;
  };
  const desde = `${MESES[+h.de.slice(5, 7) - 1].toLowerCase()} de ${h.de.slice(0, 4)}`;
  return `<div class="cf-hist-lista">
      ${h.erro ? '<small class="mp-nota">Não deu pra carregar agora. Feche e abra o histórico de novo.</small>'
    : h.itens.length ? h.itens.map(linha).join('') : h.carregando ? '' : `<small class="mp-nota">Nada entrou nem saiu desde ${desde}.</small>`}
      ${h.cortado ? '<small class="mp-nota">Teve mês com movimento demais: pode faltar algum registro.</small>' : ''}
      ${h.carregando ? '<div class="ag-load">Carregando…</div>' : `<button class="mt-link-mini" data-cf-hist-mais="${_esc(nome)}" type="button">Ver antes de ${desde}</button>`}
    </div>`;
}
const _novoPlanoHtml = () => _planoAberto === NOVO_PLANO ? `<div class="mp-res"><div class="mp-res-tit">🐷 Novo cofrinho</div>${_planoFormHtml(NOVO_PLANO)}</div>`
  : `<button class="btn-primary cf-add" data-cf-plano="${NOVO_PLANO}" type="button">＋ Novo cofrinho</button>`;
function _lembrarPlanos() {
  const hoje = diaISO(new Date()), vivos = Object.fromEntries(Object.entries(_planos()).filter(([, p]) => p.fim >= hoje));
  if (!Object.keys(vivos).length || !_j || _j.cortado || _j.erros.length) return;
  PC.atualizarLembretes(vivos, _j.todos, hoje, Object.keys(_planos())).catch(e => console.warn('[plano-cofre]', e.message));
}
async function _salvarPlano(nome, plano, livre = null) {
  const velho = _planoDe(nome);
  _rx = await MP.mexerDados(d => { _garantir(d); CO.registrar(d, nome); const ps = { ...(d.planos_cofre || {}) }; if (velho) delete ps[velho]; if (plano) ps[nome] = plano; d.planos_cofre = ps; _marcarSemMeta(d, nome, !plano && !livre);
    const ms = Object.fromEntries(Object.entries(d.cofres_metas || {}).filter(([n]) => PC.normal(n) !== PC.normal(nome)));
    if (livre) ms[nome] = livre; d.cofres_metas = ms;
    // Criou de novo um que tinha sido excluído: volta a aparecer
    const ko = Object.keys(d.cofres_ocultos || {}).find(n => PC.normal(n) === PC.normal(nome)); if (ko) delete d.cofres_ocultos[ko];
  });
}
// (29/12, Élton) "Sem meta por enquanto": a pessoa escolhe e o quadro recolhe os campos até ela tocar em Editar.
// Fica em fin_raiox.dados.cofres_sem_meta = { [nome]: true }; salvar uma meta tira, tirar a meta põe.
// (02/01/2027, Élton) Meta sem prazo: só o alvo e o progresso, sem valor por semana nem lembrete.
// fin_raiox.dados.cofres_metas = { [nome]: { meta } } (com prazo continua em planos_cofre; nunca os dois)
const _metas = () => _rx?.cofres_metas || {};
const _metaLivre = nome => _metas()[Object.keys(_metas()).find(n => PC.normal(n) === PC.normal(nome))] || null;
const _saldoDe = nome => { const k = Object.keys(_sal?.atual || {}).find(c => c.startsWith('cofre:') && PC.normal(c.slice(6)) === PC.normal(nome)); return k ? Math.round(_sal.atual[k] * 100) / 100 : null; };
const _semMeta = nome => Object.keys(_rx?.cofres_sem_meta || {}).some(n => PC.normal(n) === PC.normal(nome));
function _marcarSemMeta(d, nome, sem) {
  const o = Object.fromEntries(Object.entries(d.cofres_sem_meta || {}).filter(([n]) => PC.normal(n) !== PC.normal(nome)));
  if (sem) o[nome] = true;
  d.cofres_sem_meta = o;
}

// === (29/12, Élton) 🗑️ Excluir cofrinho ===
// O nome vem do histórico, então excluir = esconder: fin_raiox.dados.cofres_ocultos = { [nome]: { em, saldo?, plano? } }
// (saldo e plano guardados pra poder trazer de volta). Movimento novo, meta ou saldo novo fazem ele aparecer de novo.
let _excluindo = '';
const _ocultos = () => _rx?.cofres_ocultos || {};
const _ocultoDe = nome => Object.keys(_ocultos()).find(n => PC.normal(n) === PC.normal(nome)) || '';
function _estaOculto(nome) {
  const o = _ocultos()[_ocultoDe(nome)]; if (!o) return false;
  if (_planoDe(nome) || _metaLivre(nome) || Object.keys(_saldos).some(c => PC.normal(c) === PC.normal('cofre:' + nome))) return false;
  const alvo = 'cofre:' + PC.normal(nome), em = Date.parse(o.em);
  return !(_j?.todos || []).some(i => Date.parse(i.manual?.created_at || i.data) > em && _efeitos(i).some(([c]) => PC.normal(c) === alvo));
}
async function _mudarOculto(nome, esconder) {
  const igual = n => PC.normal(n) === PC.normal(nome), k = c => c.startsWith('cofre:') && igual(c.slice(6));
  _rx = await MP.mexerDados(d => {
    const ps = { ...(d.planos_cofre || {}) }, ss = { ...(d.saldos || {}) }, os = { ...(d.cofres_ocultos || {}) }, ms = { ...(d.cofres_metas || {}) }, km = Object.keys(ms).find(igual);
    const kp = Object.keys(ps).find(igual), ks = Object.keys(ss).find(k), ko = Object.keys(os).find(igual);
    if (esconder) {
      if (ko) delete os[ko];
      os[nome] = { em: new Date().toISOString(), ...(ks ? { saldo: ss[ks] } : {}), ...(kp ? { plano: ps[kp] } : {}), ...(km ? { meta: ms[km] } : {}) };
      if (km) delete ms[km]; if (kp) delete ps[kp]; if (ks) delete ss[ks];
    } else if (ko) {
      if (os[ko].plano && !kp) ps[nome] = os[ko].plano;
      if (os[ko].meta && !kp && !km) ms[nome] = os[ko].meta;
      if (os[ko].saldo && !ks) ss['cofre:' + nome] = os[ko].saldo;
      delete os[ko];
    }
    d.planos_cofre = ps; d.saldos = ss; d.cofres_ocultos = os; d.cofres_metas = ms;
  });
  _saldos = _rx.saldos || {}; _excluindo = ''; _planoAberto = ''; _saldoAberto = '';
  if (_hist?.nome === nome) _hist = null;
  _sal = _calcSaldos(_j.todos); _pintarLista();
}
function _excluirHtml(nome) {
  if (_excluindo !== nome) return `<button class="cf-saldo-bt" data-cf-excluir="${_esc(nome)}" type="button">🗑️ Excluir</button>`;
  const v = _sal?.atual['cofre:' + nome];
  return `<div class="cf-saldo-form cf-excluir" role="group" aria-label="Excluir cofrinho">
      <span><b>Excluir esse cofrinho do Falcon?</b></span>
      <small class="mp-nota">${v > 0.005 ? `O Falcon ainda conta ${brl(v)} nele. ` : ''}A meta, o saldo e os lembretes dele saem daqui. O dinheiro no banco e o histórico não mudam. Se entrar ou sair dinheiro dele de novo, ele volta a aparecer.</small>
      <div class="cf-bts"><button class="btn-secondary" data-cf-excluir-x type="button">Cancelar</button><button class="btn-danger" data-cf-excluir-sim="${_esc(nome)}" type="button">Excluir</button></div>
    </div>`;
}
function _ocultosHtml() {
  const ns = Object.keys(_ocultos()).filter(_estaOculto).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  return ns.length ? `<details class="mp-res cf-ocultos"><summary>🗑️ Cofrinhos excluídos (${ns.length})</summary>${ns.map(n => `<div class="cf-saldo"><span>${_esc(n)}</span><button class="cf-saldo-bt" data-cf-voltar-cofre="${_esc(n)}" type="button">Mostrar de novo</button></div>`).join('')}</details>` : '';
}
// O Pet pediu pra excluir: abre a confirmação no cartão. Devolve o nome achado (ou '')
function _pedirExcluir(pedido) {
  const alvo = PC.normal(pedido), ns = _cofres(), achou = ns.filter(n => PC.normal(n) === alvo), parte = achou.length ? achou : ns.filter(n => PC.normal(n).includes(alvo));
  if (parte.length !== 1) return '';
  _excluindo = parte[0]; _pintarLista();
  _ov.querySelector('.cf-excluir')?.scrollIntoView({ block: 'center' });
  return parte[0];
}

// === (02/01/2027, Élton) IDENTIDADE, JUNTAR E CONFERIR (a conta fica em cofres.js) ===
let _confer = false, _nomeando = '', _juntando = null;   // _juntando = { nome, com? }
const _nomeDoId = id => CO.cofres(_rx)[id]?.nome || '';
const _nomesDosMovs = itens => itens.flatMap(i => [i.cofre, ...[i.manual?.conta, i.manual?.destino].map(c => String(c || '').startsWith('cofre:') ? c.slice(6) : '')]).filter(Boolean);
const _tipos = () => MP.tiposDosCofres(Object.fromEntries(Object.values(CO.cofres(_rx)).filter(c => c.conta !== undefined).map(c => [c.nome, c.conta])));
// Salvou algo antes da primeira leitura completa: dá os ids agora e deixa a união de saldo e meta pra quando ler tudo
function _garantir(d) { if (!d.cofres && CO.comecar(d, _nomesDosMovs(_j?.crus || []))) d.cofres_unir = true; }
function _ajustar(d, nome, para, motivo) {
  _garantir(d);
  const ok = _j && !_j.cortado && !_j.erros.length;
  CO.ajustar(d, nome, { de: _saldoDe(nome), para, motivo, rendeu: (_sal?.rend?.['cofre:' + nome] || []).reduce((a, x) => a + x.v, 0), guardado: x => PC.guardadoNoCofre(_j.todos, nome, x), plano: ok ? _planoReal(nome) : null, hoje: diaISO(new Date()) });
}
// Primeira vez: cópia de segurança, um id pra cada cofrinho, e saldo e meta viram um número só.
async function _identificar(crus, completo) {
  const nomes = _nomesDosMovs(crus), manuais = _nomesDosMovs(crus.filter(i => i.manual)), falta = _rx?.cofres && manuais.some(n => !CO.idDe(_rx, n));
  const temAlgo = nomes.length || Object.keys(_planos()).length || Object.keys(_saldos).some(c => c.startsWith('cofre:')) || Object.keys(_metas()).length || Object.keys(_rx?.cofres_sem_meta || {}).length;
  if (completo && temAlgo && (!_rx?.cofres || _rx.cofres_unir) || falta) {
    _rx = await MP.mexerDados(d => {
      const novo = completo && CO.comecar(d, [...nomes, ..._usadas.cofres]);
      if (d.cofres) for (const n of manuais) CO.registrar(d, n);   // nome que a própria pessoa escreveu
      if (completo && (novo || d.cofres_unir)) { if (!d.cofres_voltou) _unirSaldoEMeta(d, CO.comNomes(d, crus)); delete d.cofres_unir; }
    });
    _saldos = _rx.saldos || {};
  }
  _tipos();
}
// O saldo informado manda. Sem saldo, vale o que a meta já sabia (foi a pessoa que disse).
function _unirSaldoEMeta(d, itens) {
  const atual = _calcSaldos(itens, d.saldos || {}, d).atual, hoje = diaISO(new Date()), agora = new Date().toISOString();
  for (const [nome, salvo] of Object.entries(d.planos_cofre || {})) {
    const g = x => PC.guardadoNoCofre(itens, nome, x), p = PC.comecoReal(salvo, g), k = 'cofre:' + nome, daMeta = Math.round(((p.ja || 0) + g(p.ini)) * 100) / 100;
    if (!(k in atual)) { if (p.ja !== undefined) CO.ajustar(d, nome, { de: null, para: Math.max(0, daMeta), agora, conferiu: false }); continue; }
    const s = Math.round(atual[k] * 100) / 100;
    if (p.meta && Math.abs(s - daMeta) > 0.005) d.planos_cofre[nome] = PC.editarPlano(p, { meta: p.meta, tem: s, dia: p.dia, ini: p.ini, fim: p.fim, lembrar: p.lembrar }, g, hoje);
  }
}
// Nome que só o Mercado Pago conhece: pergunta antes de virar cofrinho
const _novosNomes = () => _j ? CO.desconhecidos(_rx, _j.todos) : [];
const _ehNovoNome = nome => !!_rx?.cofres && !CO.idDe(_rx, nome);
function _novoNomeHtml() {
  const l = _novosNomes(); if (!l.length) return '';
  const { nome, sugestoes } = l[0], outros = Object.keys(CO.cofres(_rx)).filter(id => !sugestoes.includes(id) && !_estaOculto(_nomeDoId(id))).sort((a, b) => _nomeDoId(a).localeCompare(_nomeDoId(b), 'pt-BR'));
  const bt = id => `<button class="btn-secondary" data-cf-e-esse="${_esc(id)}" type="button">${_esc(_nomeDoId(id))}</button>`;
  return `<div class="mp-res cf-pergunta" data-cf-novo-nome="${_esc(nome)}"><div class="mp-res-tit">🆕 Nome novo no Mercado Pago${l.length > 1 ? ` <small>(1 de ${l.length})</small>` : ''}</div>
      <p>Chegou movimento de <b class="cf-nome">${_esc(nome)}</b>. ${sugestoes.length ? 'É um desses, com o nome mudado?' : 'É um cofrinho novo?'}</p>
      ${sugestoes.length ? `<div class="cf-opcoes">${sugestoes.map(bt).join('')}</div>` : ''}
      <div class="cf-bts${l.length > 1 && !sugestoes.length ? '' : ' cf-um'}"><button class="btn-primary" data-cf-e-novo type="button">É um cofrinho novo</button>${l.length > 1 && !sugestoes.length ? `<button class="btn-secondary" data-cf-todos-novos type="button">São todos novos (${l.length})</button>` : ''}</div>
      ${outros.length ? `<details><summary>É outro cofrinho</summary><div class="cf-opcoes">${outros.map(bt).join('')}</div></details>` : ''}</div>`;
}
// Como fica depois de juntar: faz a junção numa cópia e calcula o saldo
function _previaJuntar(fica, foi) {
  const d = JSON.parse(JSON.stringify({ cofres: _rx.cofres, rende_geral: _rendeGeral(), saldos: _saldos, planos_cofre: _planos() }));
  CO.juntar(d, fica, foi); const nome = d.cofres[fica].nome, v = _calcSaldos(CO.comNomes(d, _j.crus), d.saldos, d).atual['cofre:' + nome];
  return { nome, saldo: v === undefined ? null : Math.round(v * 100) / 100 };
}
function _juntarFormHtml(fica, foi, titulo, sugerido) {
  const { nome, saldo } = _previaJuntar(fica, foi), lin = id => { const v = _saldoDe(_nomeDoId(id)); return `<div class="cf-pct-lin"><b class="cf-nome">${_esc(_nomeDoId(id))}</b><span>${v === null ? 'não informado' : brl(v)}</span></div>`; };
  return `<form class="cf-novo-form" data-cf-juntar-form data-fica="${_esc(fica)}" data-foi="${_esc(foi)}" autocomplete="off">
      <div class="mp-res-tit">${titulo}</div>${lin(fica)}${lin(foi)}
      <p>Juntos, ficam como <b class="cf-nome">${_esc(nome)}</b>, com o histórico dos dois.</p>
      <label><span class="cf-lbl">Quanto tem nele agora?</span><input class="rx-valor" name="valor" inputmode="decimal" placeholder="R$ 0,00" value="${saldo === null ? '' : brl(saldo)}"></label>
      <div class="cf-bts">${sugerido ? '<button class="btn-secondary" data-cf-diferentes type="button">São diferentes</button>' : '<button class="btn-secondary" data-cf-juntar-x type="button">Cancelar</button>'}<button class="btn-primary" type="submit">Sim, juntar</button></div>
      <small class="mp-nota">Dá pra desfazer depois, no fim dessa aba.</small></form>`;
}
function _repetidoHtml() {
  if (!_rx?.cofres || _j.cortado || _j.erros.length || _juntando) return '';
  const l = CO.repetidos(_rx, _j.todos, _estaOculto); if (!l.length) return '';
  return `<div class="mp-res cf-pergunta">${_juntarFormHtml(l[0].fica, l[0].foi, `🔗 Esses dois são o mesmo?${l.length > 1 ? ` <small>(1 de ${l.length})</small>` : ''}`, true)}</div>`;
}
function _juntarEscolhaHtml(nome) {
  const id = CO.idDe(_rx, nome); if (!id) return '';
  if (_juntando.com) { const [fica, foi] = CO.quemFica(_rx, CO.periodos(_j.todos), id, _juntando.com); return _juntarFormHtml(fica, foi, '🔗 Juntar esses dois?', false); }
  const l = Object.keys(CO.cofres(_rx)).filter(x => x !== id && !_estaOculto(_nomeDoId(x))).sort((a, b) => CO.semelhanca(nome, _nomeDoId(b)) - CO.semelhanca(nome, _nomeDoId(a)) || _nomeDoId(a).localeCompare(_nomeDoId(b), 'pt-BR'));
  return `<div class="cf-novo-form"><span class="cf-lbl">Com qual cofrinho?</span><div class="cf-opcoes">${l.map(x => `<button class="btn-secondary" data-cf-juntar-com="${_esc(x)}" type="button">${_esc(_nomeDoId(x))}</button>`).join('') || '<small class="mp-nota">Não tem outro cofrinho pra juntar.</small>'}</div>
      <div class="cf-bts cf-um"><button class="btn-secondary" data-cf-juntar-x type="button">Cancelar</button></div></div>`;
}
// Conta fixa: quanto ela custa por mês, pra saber quando a retirada foi pra pagar
let _valConta = '';
function _valorContaHtml(nome) {
  const v = _valoresConta(nome)[0];
  if (_valConta !== nome) return `<div class="cf-saldo"><span>${v ? `Valor da conta: <b>${brl(v)}</b>` : 'Valor da conta não informado'}</span><button class="cf-saldo-bt" data-cf-valconta="${_esc(nome)}" type="button">${v ? '✏️ Mudar valor' : 'Informar valor'}</button></div>`;
  return `<form class="cf-novo-form" data-cf-valconta-form="${_esc(nome)}" autocomplete="off"><label><span class="cf-lbl">Valor da conta no mês</span><input class="rx-valor" name="valor" inputmode="decimal" placeholder="Ex.: 200,00" value="${v ? _emReal(v) : ''}"></label>
    <div class="cf-bts"><button class="btn-secondary" data-cf-valconta="" type="button">Cancelar</button><button class="btn-primary" type="submit">Salvar</button></div>
    <small class="mp-nota">Retirada com esse valor, perto do vencimento, aparece como "pagou a conta".</small></form>`;
}
const _nomeFormHtml = nome => `<form class="cf-novo-form" data-cf-nome-form="${_esc(nome)}" autocomplete="off"><label><span class="cf-lbl">Nome do cofrinho no Falcon</span><input class="rx-nome" name="nome" maxlength="60" value="${_esc(nome)}" required></label>
    <div class="cf-bts"><button class="btn-secondary" data-cf-nome-x type="button">Cancelar</button><button class="btn-primary" type="submit">Salvar</button></div>
    <small class="mp-nota">Muda só aqui. Os movimentos do Mercado Pago continuam entrando nele.</small></form>`;
function _juntadosHtml() {
  const l = [...(_rx?.cofres_juntados || [])].reverse(), c = _rx?.cofres_copia, dia = x => _dataBr(diaISO(new Date(x)));
  if (!c) return '';
  return `<details class="mp-res cf-ocultos"><summary>🔗 Cofrinhos juntados e cópia${l.length ? ` (${l.length})` : ''}</summary>
      ${l.map(x => `<div class="cf-saldo"><span>${_esc(x.antes.foi.c.nome)} + ${_esc(x.antes.fica.c.nome)} <small>(${dia(x.em)})</small></span>${CO.podeDesfazer(_rx, x) ? `<button class="cf-saldo-bt" data-cf-desfazer="${_esc(x.em)}" type="button">Desfazer</button>` : ''}</div>`).join('')}
      <div class="cf-saldo"><span>Cópia de como era em ${dia(c.em)}</span><button class="cf-saldo-bt" data-cf-voltar-copia type="button">Voltar tudo</button></div></details>`;
}
// Motivo do ajuste: aparece quando o valor digitado é diferente do que o Falcon mostra
const _AJUSTE = `<div class="cf-ajuste" hidden><small></small><div class="cf-chips cf-bancos">${Object.entries(CO.MOTIVOS).map(([k, t]) => `<button class="cf-chip" data-cf-motivo="${k}" type="button">${t}</button>`).join('')}</div><input type="hidden" name="motivo"></div>`;
function _contaAjuste(box, escolhido) {
  const aj = box.querySelector('.cf-ajuste'), inp = box.querySelector('input[name^="valor"]'), h = aj.querySelector('input[type=hidden]'), tem = box.dataset.cfDe !== '', de = Number(box.dataset.cfDe), para = _num(inp.value), dif = Math.round((para - de) * 100) / 100;
  aj.hidden = !tem || !/\d/.test(inp.value) || Math.abs(dif) < 0.005; if (aj.hidden) { h.value = ''; h.dataset.fixo = ''; return; }
  if (escolhido) { h.value = escolhido; h.dataset.fixo = '1'; } else if (!h.dataset.fixo) h.value = CO.motivoProvavel(de, para);
  const grande = CO.ehGrande(de, para); aj.classList.toggle('cf-ajuste-grande', grande);
  aj.querySelector('small').innerHTML = `Diferença de <b>${dif > 0 ? '+' : ''}${brl(dif)}</b>. ${grande ? '⚠️ É bastante: pode ser um movimento que faltou.' : 'Por que mudou?'}`;
  aj.querySelectorAll('[data-cf-motivo]').forEach(b => b.classList.toggle('active', b.dataset.cfMotivo === h.value));
}
// ✅ Conferir saldos: todos os cofrinhos numa lista. Digita só o valor do banco; a diferença vira ajuste anotado.
function _conferirHtml() {
  const l = _cofres().map(nome => ({ nome, v: _saldoDe(nome), cf: CO.cofres(_rx)[CO.idDe(_rx, nome)]?.conferido })).sort((a, b) => (b.v ?? -1) - (a.v ?? -1) || a.nome.localeCompare(b.nome, 'pt-BR'));
  return `<form class="mp-res cf-conf" data-cf-conf autocomplete="off"><div class="mp-res-tit">✅ Conferir saldos</div>
      <label class="btn-primary cf-prints"><input type="file" accept="image/*" multiple data-cf-prints>📷 Ler prints do Mercado Pago</label>
      <div class="cf-prints-tx" aria-live="polite"><small class="mp-nota">Tire print da lista de cofrinhos no Mercado Pago, quantos precisar. A imagem é lida no teu celular e não vai pra lugar nenhum. Ou ponha o valor de cada um aqui embaixo.</small></div>
      <div class="cf-prints-sobra"></div>
      ${l.map(x => `<div class="cf-conf-item" data-cf-de="${x.v ?? ''}" data-nome="${_esc(x.nome)}"><label><span><b class="cf-nome">${_esc(x.nome)}</b><small>${x.v === null ? 'Saldo não informado' : `No Falcon: ${brl(x.v)}`}${x.cf ? ` · conferido em ${_dataBr(diaISO(new Date(x.cf)))}` : ''}</small></span><input class="rx-valor" name="valor" inputmode="decimal" placeholder="R$ 0,00" aria-label="Valor de ${_esc(x.nome)} no Mercado Pago"></label>${_AJUSTE}</div>`).join('')}
      <div class="cf-bts cf-conf-pe"><button class="btn-secondary" data-cf-conf-x type="button">Cancelar</button><button class="btn-primary" type="submit">Salvar</button></div></form>`;
}
// 📅 De 30 em 30 dias pede a conferência (o rendimento é estimado). Fora disso, não pede nada.
const K_DEPOIS = 'falcon_cf_conferir_depois';
function _pedeConferir() {
  if (!_rx?.cofres || _confer || !Object.keys(_saldos).some(c => c.startsWith('cofre:'))) return '';
  const em = Date.parse(_rx.cofres_conferido || _rx.cofres_copia?.em || ''); if (!em || Date.now() - em < 30 * 864e5) return '';
  let dep = 0; try { dep = Number(localStorage.getItem(K_DEPOIS) || 0); } catch (_) {} if (Date.now() < dep) return '';
  return `<div class="mp-res cf-pergunta"><div class="mp-res-tit">📅 Hora de conferir os cofrinhos</div><p>Faz ${Math.floor((Date.now() - em) / 864e5)} dias. O rendimento é estimado, então confere com o banco: manda os prints ou põe um por um.</p>
      <div class="cf-bts"><button class="btn-secondary" data-cf-conferir-depois type="button">Amanhã</button><button class="btn-primary" data-cf-conferir type="button">Conferir agora</button></div></div>`;
}
async function _lerPrints(inp) {
  const arqs = [...inp.files], f = inp.closest('form'), tx = f.querySelector('.cf-prints-tx'), rot = inp.closest('label'); inp.value = ''; if (!arqs.length) return;
  const diz = t => { tx.innerHTML = `<small class="mp-nota">${t}</small>`; }; rot.classList.add('cf-lendo'); inp.disabled = true;
  try {
    const LP = await import('./ler-prints.js'), lidos = await LP.lerPrints(arqs, diz); if (!f.isConnected) return;
    const itens = [...f.querySelectorAll('.cf-conf-item')], r = LP.casar(lidos, itens.map(x => ({ nome: x.dataset.nome, nomes: CO.cofres(_rx)[CO.idDe(_rx, x.dataset.nome)]?.nomes || [] })));
    for (const a of r.achados) {
      const it = itens.find(x => x.dataset.nome === a.nome), i = it.querySelector('[name=valor]'); i.value = _emReal(a.valor, true); it.classList.add('cf-lido'); it.classList.toggle('cf-duvida', a.duvida); _contaAjuste(it);
    }
    f.querySelector('.cf-prints-sobra').innerHTML = r.sobra.length ? `<small class="mp-nota">Está no print e não achei no Falcon. Marque pra criar:</small>${r.sobra.map(x => `<label class="cf-plano-lembrar"><input type="checkbox" data-cf-criar="${_esc(x.nome)}" data-valor="${x.valor}"><span>${_esc(x.nome)} <b>${brl(x.valor)}</b></span></label>`).join('')}` : '';
    const duv = r.achados.filter(a => a.duvida).map(a => a.nome), nomes = l => l.map(n => `<b class="cf-nome">${_esc(n)}</b>`).join(', '), vazios = itens.filter(x => !x.querySelector('[name=valor]').value).map(x => x.dataset.nome);
    diz(!lidos.length ? '⚠️ Não achei cofrinhos nesse print. Ele tem que mostrar a lista, com o nome e o valor.' : `✅ Li <b>${r.achados.length}</b> de ${itens.length}. Confira os valores e toque em Salvar.${duv.length ? `<br>⚠️ Olhe bem: ${nomes(duv)}.` : ''}${vazios.length ? `<br>Ficou sem valor: ${nomes(vazios)}. Ponha na mão ou mande outro print.` : ''}`);
  } catch (er) { diz(`⚠️ Não consegui ler: ${_esc(er.message)}. Dá pra pôr os valores na mão.`); }
  finally { rot.classList.remove('cf-lendo'); inp.disabled = false; }
}
// O Pet pediu: { conferir: true } ou { juntar: nome } ou { nome: nome }
function _pedirCofre(pedido) {
  if (pedido.conferir) { _confer = true; _pintarLista(); return true; }
  const alvo = PC.normal(pedido.juntar || pedido.nome), ns = _cofres(), igual = ns.filter(n => PC.normal(n) === alvo), l = igual.length ? igual : ns.filter(n => alvo && PC.normal(n).includes(alvo));
  if (l.length !== 1) return '';
  if (pedido.juntar) _juntando = { nome: l[0] }; else _nomeando = l[0];
  _pintarLista(); _ov.querySelector('.cf-cofre .cf-novo-form')?.scrollIntoView({ block: 'center' });
  return l[0];
}
// Mudou nome, juntou ou desfez: refaz as contas e acerta os lembretes dos nomes que mudaram
async function _mexerIdentidade(fn, nomes, msg) {
  let erro = '', extra = [];
  _rx = await MP.mexerDados(d => { _garantir(d); const r = fn(d); if (typeof r === 'string') erro = r; else if (Array.isArray(r)) extra = r; });
  _saldos = _rx.saldos || {}; if (erro) { showToast(erro, 'error'); return false; }
  _tipos(); _nomeando = ''; _juntando = null; _saldoAberto = ''; _planoAberto = ''; _hist = null; _excluindo = ''; _rendeAberto = '';
  const lista = _ov?.querySelector('#cf-lista'); if (lista) lista.dataset.de = '';   // já salvou: pode repintar por cima do formulário
  await _carregarPeriodo();
  const todos = [...new Set([...nomes, ...extra].filter(Boolean))], conhecidos = [...todos, ...Object.keys(_planos())];
  try {
    for (const n of todos) if (!_planoDe(n)) await PC.acertarLembretes(n, null, undefined, conhecidos);
    for (const n of todos) if (_planoDe(n)) await PC.acertarLembretes(_planoDe(n), _planos()[_planoDe(n)], undefined, conhecidos);
    _lembrarPlanos(); showToast(msg, 'success');
  } catch (_) { showToast(`${msg.replace(' ✓', '')}, mas os lembretes do Ritual não mudaram.`, 'error'); }
  return true;
}
async function _cliqueIdentidade(e) {
  const q = s => e.target.closest(s), falhou = (b, er) => { if (b) b.disabled = false; showToast(`Não salvou: ${er.message}`, 'error'); };
  const mt = q('[data-cf-motivo]'); if (mt) { _contaAjuste(mt.closest('[data-cf-de]'), mt.dataset.cfMotivo); return true; }
  if (q('[data-cf-conferir-depois]')) { try { localStorage.setItem(K_DEPOIS, String(new Date().setHours(24, 0, 0, 0))); } catch (_) {} _pintarLista(); return true; }
  if (q('[data-cf-conferir]')) { if (_aba !== 'cofres') _irAba('cofres'); _confer = true; _saldoAberto = ''; _planoAberto = ''; _pintarLista(); _ov.querySelector('#cf-scroll').scrollTop = 0; return true; }
  if (q('[data-cf-conf-x]')) { _confer = false; _pintarLista(); return true; }
  if (q('[data-cf-nome-x]')) { _nomeando = ''; _pintarLista(); return true; }
  if (q('[data-cf-juntar-x]')) { _juntando = null; _pintarLista(); return true; }
  const vc = q('[data-cf-valconta]'); if (vc) { _valConta = vc.dataset.cfValconta; _pintarLista(); _ov.querySelector('[data-cf-valconta-form] input')?.focus(); return true; }
  const nm = q('[data-cf-nome]'); if (nm) { _juntando = null; _nomeando = _nomeando === nm.dataset.cfNome ? '' : nm.dataset.cfNome; _pintarLista(); _ov.querySelector('[data-cf-nome-form] input')?.focus(); return true; }
  const jt = q('[data-cf-juntar]'); if (jt) { _nomeando = ''; _juntando = _juntando?.nome === jt.dataset.cfJuntar ? null : { nome: jt.dataset.cfJuntar }; _pintarLista(); return true; }
  const jc = q('[data-cf-juntar-com]'); if (jc) { _juntando = { ..._juntando, com: jc.dataset.cfJuntarCom }; _pintarLista(); return true; }
  const df = q('[data-cf-diferentes]');
  if (df) { const f = df.closest('form'); df.disabled = true; try { _rx = await MP.mexerDados(d => CO.diferentes(d, f.dataset.fica, f.dataset.foi)); _pintarLista(); showToast('Certo, ficam separados ✓', 'success'); } catch (er) { falhou(df, er); } return true; }
  const dz = q('[data-cf-desfazer]');
  if (dz) { dz.disabled = true; try { await _mexerIdentidade(d => CO.desfazer(d, dz.dataset.cfDesfazer) || 'Desfaça primeiro a junção mais nova desse cofrinho', [], 'Separados de novo ✓'); } catch (er) { falhou(dz, er); } return true; }
  const vt = q('[data-cf-voltar-copia]');
  if (vt) {
    if (!await confirmModal({ title: 'Voltar tudo como era antes?', message: 'Saldos, metas e cofrinhos repetidos voltam pro dia da cópia. O que tu ajustou, juntou ou renomeou depois sai. As transações não mudam.', confirmText: 'Voltar tudo', chainedFlow: true })) return true;
    const nomes = Object.keys(_planos()); vt.disabled = true;
    try { await _mexerIdentidade(d => { CO.voltarCopia(d); return Object.keys(d.planos_cofre || {}); }, nomes, 'Cofrinhos como eram antes ✓'); } catch (er) { falhou(vt, er); }
    return true;
  }
  const en = q('[data-cf-e-novo]'), tn = q('[data-cf-todos-novos]'), ee = q('[data-cf-e-esse]');
  if (en || tn) {
    const b = en || tn, l = tn ? _novosNomes().map(x => x.nome) : [b.closest('[data-cf-novo-nome]').dataset.cfNovoNome]; b.disabled = true;
    try { await _mexerIdentidade(d => { l.forEach(n => CO.registrar(d, n)); }, [], tn ? 'Cofrinhos criados ✓' : 'Cofrinho criado ✓'); } catch (er) { falhou(b, er); }
    return true;
  }
  if (ee) {
    const nome = ee.closest('[data-cf-novo-nome]').dataset.cfNovoNome, id = ee.dataset.cfEEsse, velho = _nomeDoId(id); ee.disabled = true;
    // O nome do Mercado Pago vale, a não ser que a pessoa tenha posto um apelido aqui
    try { await _mexerIdentidade(d => { const novo = CO.registrar(d, nome); CO.juntar(d, id, novo, d.cofres[id].apelido ? '' : nome); }, [velho, nome], 'Certo, é o mesmo cofrinho ✓'); } catch (er) { falhou(ee, er); }
    return true;
  }
  return false;
}
async function _salvarIdentidade(e) {
  const fv = e.target.closest('[data-cf-valconta-form]');
  if (fv) {
    e.preventDefault(); const nome = fv.dataset.cfValcontaForm, v = _num(fv.valor.value), bt = fv.querySelector('[type=submit]'); bt.disabled = true;
    try { _rx = await MP.mexerDados(d => { _garantir(d); const c = d.cofres[CO.registrar(d, nome)]; if (v > 0) c.valorConta = v; else delete c.valorConta; }); }
    catch (er) { bt.disabled = false; showToast(`Não salvou: ${er.message}`, 'error'); return true; }
    _valConta = ''; _ov.querySelector('#cf-lista').dataset.de = ''; await _carregarPeriodo(); showToast('Salvo ✓', 'success'); return true;
  }
  const fn = e.target.closest('[data-cf-nome-form]'), fj = e.target.closest('[data-cf-juntar-form]'), fc = e.target.closest('[data-cf-conf]');
  if (!fn && !fj && !fc) return false;
  e.preventDefault();
  const bt = e.target.querySelector('[type="submit"]'); bt.disabled = true;
  try {
    if (fn) {
      const velho = fn.dataset.cfNomeForm, novo = fn.nome.value.replace(/\s+/g, ' ').trim(); if (novo === velho) { _nomeando = ''; _pintarLista(); return true; }
      const abriu = () => { try { localStorage.setItem('falcon_cf_dobra_cofre:' + novo, '1'); } catch (_) {} };
      if (!await _mexerIdentidade(d => { const er = CO.mudarNome(d, CO.registrar(d, velho), novo, MP.ehNomeDeConta); if (!er) abriu(); return er || undefined; }, [velho, novo], 'Nome mudado ✓')) bt.disabled = false;
    } else if (fj) {
      const { fica, foi } = fj.dataset, a = _nomeDoId(fica), b = _nomeDoId(foi), previa = _previaJuntar(fica, foi), v = /\d/.test(fj.valor.value) ? _num(fj.valor.value) : null;
      await _mexerIdentidade(d => { CO.juntar(d, fica, foi); }, [a, b], 'Juntados ✓');
      // Valor diferente do calculado: entra como ajuste anotado, depois da junção
      if (v !== null && (previa.saldo === null || Math.abs(v - previa.saldo) > 0.005)) { await _salvarSaldo('cofre:' + previa.nome, v); _sal = _calcSaldos(_j.todos); _pintarLista(); }
    } else {
      const criar = [...fc.querySelectorAll('[data-cf-criar]')].filter(x => x.checked).map(x => ({ nome: x.dataset.cfCriar, para: Number(x.dataset.valor), novo: true }));
      const l = [...fc.querySelectorAll('.cf-conf-item')].filter(x => /\d/.test(x.querySelector('[name=valor]').value)).map(x => ({ nome: x.dataset.nome, para: _num(x.querySelector('[name=valor]').value), motivo: x.querySelector('[name=motivo]').value })).concat(criar);
      if (!l.length) { bt.disabled = false; showToast('Ponha o valor de pelo menos um cofrinho', 'error'); return true; }
      const mud = l.filter(x => { const v = _saldoDe(x.nome); return v === null || Math.abs(x.para - v) > 0.005; }).length;
      const todos = _cofres().filter(n => _saldoDe(n) !== null).every(n => l.some(x => x.nome === n));   // só vale como conferência do mês se viu todos os que têm saldo
      _rx = await MP.mexerDados(d => { l.forEach(x => { _ajustar(d, x.nome, x.para, x.motivo); if (x.novo && !(d.planos_cofre || {})[x.nome]) _marcarSemMeta(d, CO.nomeAtual(d, x.nome), true); }); if (todos) d.cofres_conferido = new Date().toISOString(); }); _saldos = _rx.saldos || {};
      _confer = false; _sal = _calcSaldos(_j.todos); _pintarLista(); _lembrarPlanos(); _ov.querySelector('#cf-scroll').scrollTop = 0;
      showToast(`${l.length === 1 ? '1 conferido' : `${l.length} conferidos`}${mud ? `, ${mud === 1 ? '1 ajuste anotado' : `${mud} ajustes anotados`}` : ', tudo batendo'} ✓${todos ? '' : ' Faltou conferir os outros.'}`, 'success');
    }
  } catch (er) { bt.disabled = false; showToast(`Não salvou: ${er.message}`, 'error'); }
  return true;
}

// === (02/01/2027, Élton) 📈 RENDIMENTO AUTOMÁTICO (a conta fica em rendimento.js) ===
let _cdi = null, _rendeAberto = '';   // _rendeAberto = '__geral' ou o nome do cofrinho
const GERAL = '__geral', _rendeGeral = (d = _rx) => d?.rende_geral || null;
const _regraDe = (nome, dia, d = _rx) => RD.regraDoDia(_rendeGeral(d), CO.cofres(d)[CO.idDe(d, nome)]?.rende, dia);
const _movsDe = (nome, itens = _j?.todos || []) => itens.flatMap(i => _efeitos(i).filter(([c]) => c === 'cofre:' + nome).map(([, d]) => ({ t: _quando(i), d })));
// Busca o CDI no fundo: a tela abre com o que já tinha, e refaz as contas quando ele chega
function _buscarCdi() {
  _cdi ||= RD.cdiGuardado();
  const ems = Object.entries(_saldos).filter(([c]) => c.startsWith('cofre:')).map(([, s]) => diaISO(new Date(s.em))).sort(), ov = _ov;
  if (!ems.length || !(_rendeGeral() || Object.values(CO.cofres(_rx)).some(c => c.rende))) return;
  RD.lerCdi(ems[0]).then(c => {
    const mudou = JSON.stringify(c.serie) !== JSON.stringify(_cdi.serie) || !!c.erro !== !!_cdi.erro; _cdi = c;
    if (!mudou || _ov !== ov || !_j) return;
    _sal = _calcSaldos(_j.todos); const l = _ov.querySelector('#cf-lista'); if (!_escrevendoCofre(l) && !_form && !l.contains(document.activeElement)) _pintarLista();
  });
}
function _regraTxt(r) {
  if (!r) return 'Rendimento não calculado'; if (!(r.pct > 0)) return 'Não rende';
  return `${String(r.pct).replace('.', ',')}% do CDI${r.pct > RD.PADRAO && r.ate && diaISO(new Date()) > r.ate ? ', prazo terminou: 100%' : r.condicao && r.cumpre === false ? ', sem a condição: 100%' : ''}`;
}
// Linha no cartão: quanto rende, quanto já rendeu desde a conferência e quanto sai líquido
function _rendeHtml(nome) {
  if (_rendeAberto === nome) return _rendeFormHtml(nome);
  const hoje = diaISO(new Date()), r = _regraDe(nome, hoje), k = 'cofre:' + nome, v = _saldoDe(nome), dias = _sal?.rend?.[k] || [], soma = dias.reduce((a, x) => a + x.v, 0), c = CO.cofres(_rx)[CO.idDe(_rx, nome)];
  let txt = '';
  if (r?.pct > 0 && v === null) txt = 'Ponha o saldo ali em cima pra calcular o rendimento.';
  else if (r?.pct > 0) {
    const ult = Object.keys(_cdi?.serie || {}).sort().pop(), movs = _movsDe(nome), A = _saldos[k], aj = c?.ajustes || [], L = RD.liquido({ saldo: v, rendeu: RD.rendeuNoSaldo({ ajustes: aj.some(x => x.em === A.em) ? aj : [...aj, { em: A.em, de: null, para: Number(A.valor) || 0, motivo: 'inicial' }], movs, dias }), movs, hoje });
    txt = `Rendeu <b class="mp-v-mais">${brl(soma)}</b> desde ${_dataBr(diaISO(new Date(_saldos[k].em)))} <small>(estimado${ult ? `, CDI até ${_dataBr(ult)}` : ''})</small>${_cdi?.erro ? '<br>⚠️ O Banco Central não respondeu agora. Tento de novo depois.' : ''}${v > 0 ? `<br>Se tirar tudo hoje: <b>${brl(L.liquido)}</b> <small>(Imposto de Renda de ${brl(L.ir)})</small>` : ''}`;
  }
  return `<div class="cf-rende"><div class="cf-rende-top"><span>📈 ${_regraTxt(r)}</span><button class="cf-saldo-bt" data-cf-rende="${_esc(nome)}" type="button">✏️ Rendimento</button></div>${txt ? `<div class="cf-rende-tx">${txt}</div>` : ''}</div>`;
}
const _PRONTOS = nome => [['100% do CDI', { pct: 100 }], ['115% até R$ 5 mil', { pct: 115, teto: 5000, condicao: 'Depositar R$ 1.000 por mês' }], ['120% até R$ 10 mil', { pct: 120, teto: 10000, condicao: 'Assinar o Meli+' }], ...(/virada/i.test(nome) ? [['130% da virada', { pct: 130, teto: 5000, ate: '2027-02-11' }]] : [])];
function _rendeFormHtml(nome) {
  const geral = nome === GERAL, hoje = diaISO(new Date()), propria = !geral && CO.cofres(_rx)[CO.idDe(_rx, nome)]?.rende, r = (geral ? RD.regraDoDia(_rendeGeral(), null, hoje) : _regraDe(nome, hoje)) || {};
  return `<form class="cf-novo-form cf-rende-form" data-cf-rende-form="${_esc(nome)}" autocomplete="off">
      <div class="mp-res-tit">📈 ${geral ? 'Quanto os cofrinhos rendem?' : 'Quanto esse cofrinho rende?'}</div>
      <p class="mp-nota">Veja no Mercado Pago, embaixo do nome do cofrinho.</p>
      <div class="cf-chips cf-bancos">${_PRONTOS(nome).map(([t], i) => `<button class="cf-chip" data-cf-rende-pronto="${i}" type="button">${t}</button>`).join('')}</div>
      <label><span class="cf-lbl">Porcentagem do CDI</span><input name="pct" inputmode="decimal" maxlength="6" placeholder="Ex.: 115" value="${r.pct > 0 ? String(r.pct).replace('.', ',') : ''}"></label>
      <label><span class="cf-lbl">Até quanto de saldo? <small>(opcional)</small></span><input class="rx-valor" name="teto" inputmode="decimal" placeholder="R$ 0,00" value="${r.teto ? brl(r.teto) : ''}"></label>
      <div><span class="cf-lbl">Vale até quando? <small>(opcional)</small></span><input type="date" name="ate" value="${_esc(r.ate || '')}" aria-label="Vale até quando"><button class="mt-link-mini" data-cf-rende-semdata type="button">Sem data</button></div>
      <label><span class="cf-lbl">Tem condição? <small>(opcional)</small></span><input name="condicao" maxlength="80" placeholder="Ex.: depositar R$ 1.000 por mês" value="${_esc(r.condicao || '')}"></label>
      <label class="cf-plano-lembrar"><input type="checkbox" name="cumpre"${r.cumpre === false ? '' : ' checked'}><span>Estou cumprindo a condição</span></label>
      <small class="mp-nota">Passou do saldo máximo, acabou o prazo ou não cumpriu a condição: essa parte rende 100% do CDI.</small>
      <div class="cf-bts"><button class="btn-secondary" data-cf-rende-x type="button">Cancelar</button><button class="btn-primary" type="submit">Salvar</button></div>
      ${propria && !propria[propria.length - 1].geral ? `<button class="mt-link-mini" data-cf-rende-geral type="button">Usar a regra geral</button>` : ''}
      <button class="mt-link-mini" data-cf-rende-zero type="button">${geral ? 'Não calcular rendimento' : 'Esse cofrinho não rende'}</button></form>`;
}
// Na aba: pergunta uma vez; depois fica só a linha com a regra geral
function _rendeGeralHtml() {
  if (_rendeAberto === GERAL) return `<div class="mp-res">${_rendeFormHtml(GERAL)}</div>`;
  const r = RD.regraDoDia(_rendeGeral(), null, diaISO(new Date()));
  if (!_rendeGeral() && (_novoNomeHtml() || _repetidoHtml() || _pedeConferir())) return '';   // uma pergunta de cada vez
  if (!_rendeGeral()) return `<div class="mp-res cf-pergunta"><div class="mp-res-tit">📈 Rendimento automático</div><p>O Falcon calcula todo dia útil quanto os teus cofrinhos renderam, com o CDI do Banco Central.</p><div class="cf-bts cf-um"><button class="btn-primary" data-cf-rende="${GERAL}" type="button">Dizer quanto rendem</button></div></div>`;
  return `<div class="mp-res cf-rende-geral"><div class="cf-rende-top"><span>📈 Regra geral: <b>${_regraTxt(r)}</b></span><button class="cf-saldo-bt" data-cf-rende="${GERAL}" type="button">✏️ Mudar</button></div></div>`;
}
async function _salvarRegra(nome, regra) {
  const hoje = diaISO(new Date());
  _rx = await MP.mexerDados(d => { _garantir(d); if (nome === GERAL) d.rende_geral = RD.porRegra(d.rende_geral, regra, hoje); else { const c = d.cofres[CO.registrar(d, nome)]; c.rende = RD.porRegra(c.rende, regra, hoje); } });
  _rendeAberto = ''; _sal = _calcSaldos(_j.todos); _pintarLista(); _buscarCdi(); showToast('Rendimento salvo ✓', 'success');
}
async function _cliqueRende(e) {
  const q = s => e.target.closest(s), a = q('[data-cf-rende]');
  if (a) { _rendeAberto = a.dataset.cfRende; _nomeando = ''; _juntando = null; _pintarLista(); _ov.querySelector('.cf-rende-form')?.scrollIntoView({ block: 'nearest' }); return true; }
  if (q('[data-cf-rende-x]')) { _rendeAberto = ''; _pintarLista(); return true; }
  const p = q('[data-cf-rende-pronto]');
  if (p) { const f = p.closest('form'), [, r] = _PRONTOS(f.dataset.cfRendeForm)[+p.dataset.cfRendePronto]; f.pct.value = r.pct; f.teto.value = r.teto ? brl(r.teto) : ''; f.ate.value = r.ate || ''; f.ate.dispatchEvent(new Event('change', { bubbles: true })); f.condicao.value = r.condicao || ''; f.querySelectorAll('.cf-chip').forEach(x => x.classList.toggle('active', x === p)); return true; }
  const sd = q('[data-cf-rende-semdata]'); if (sd) { sd.closest('form').ate.value = ''; return true; }
  const g = q('[data-cf-rende-geral]'), z = q('[data-cf-rende-zero]');
  if (g || z) { const b = g || z; b.disabled = true; try { await _salvarRegra(b.closest('form').dataset.cfRendeForm, g ? { geral: true } : { pct: 0 }); } catch (er) { b.disabled = false; showToast(`Não salvou: ${er.message}`, 'error'); } return true; }
  return false;
}
async function _salvarRende(e) {
  const f = e.target.closest('[data-cf-rende-form]'); if (!f) return false;
  e.preventDefault();
  const pct = _num(f.pct.value), teto = _num(f.teto.value), condicao = f.condicao.value.trim(), ate = f.ate.value;
  if (!(pct > 0 && pct <= 300)) { showToast('Diga a porcentagem do CDI, ex.: 115', 'error'); return true; }
  const bt = f.querySelector('[type="submit"]'); bt.disabled = true;
  try { await _salvarRegra(f.dataset.cfRendeForm, { pct, ...(teto > 0 ? { teto } : {}), ...(/^\d{4}-\d{2}-\d{2}$/.test(ate) ? { ate } : {}), ...(condicao ? { condicao, cumpre: f.cumpre.checked } : {}) }); }
  catch (er) { bt.disabled = false; showToast(`Não salvou: ${er.message}`, 'error'); }
  return true;
}

// 🐷 Cofrinhos: saldo de cada cofre + o que guardou e resgatou no período (guardar verde, resgatar branco)
function _abaCofres() {
  if (_confer) return _conferirHtml();
  const r = _resumo(), nomes = new Set([...Object.keys(r.cofres), ..._usadosCofres(), ...Object.keys(_saldos).filter(c => c.startsWith('cofre:')).map(c => c.slice(6))]);
  for (const i of _j.todos) if (i.tipo === 'cofre' && i.cofre) nomes.add(i.cofre);
  for (const n of [...Object.keys(_planos()), ...Object.keys(_metas()), ...Object.keys(_rx?.cofres_sem_meta || {})]) if (![...nomes].some(x => PC.normal(x) === PC.normal(n))) nomes.add(n);
  for (const n of [...nomes]) if (_estaOculto(n) || _ehNovoNome(n)) nomes.delete(n);
  if (!nomes.size && !_novosNomes().length) return `<div class="ag-vazio">Nenhum cofrinho ainda. Crie um com meta aqui embaixo e registre o que for guardando. Se o Mercado Pago estiver conectado, os cofrinhos de lá aparecem sozinhos.</div>
    ${_novoPlanoHtml()}
    <button class="btn-secondary cf-add" data-cf-novo="transf" type="button">＋ Guardar num cofre</button>${_ocultosHtml()}`;
  const dividas = _dividas(_p, diaISO(new Date()));
  const card = nome => {
    const c = r.cofres[nome] || { guardou: 0, resgatou: 0, conta: MP.ehCofreDeConta(nome) };
    // (29/12, Élton) O nome é o botão retrátil. Fechado mostra o saldo e o aviso do que faltou.
    const k = 'cofre:' + nome, mexendo = _saldoAberto === k || [_planoAberto, _excluindo, _hist?.nome, _nomeando, _juntando?.nome, _rendeAberto, _valConta].includes(nome), aberto = mexendo || _dobraAberta(k, false);
    const v = _sal?.atual[k], dv = dividas.find(x => x.nome === nome || PC.normal(x.nome) === PC.normal(nome)), dev = dv ? dv.falta + dv.aporte : 0;
    return `<div class="cf-cofre">
        <button class="cf-dobra-top" data-cf-dobra="${_esc(k)}" type="button" aria-expanded="${aberto}"><span class="mp-item-tx"><b>🐷 ${_esc(nome)}</b><small class="cf-so-fechado">${v != null ? `Saldo <b>${brl(v)}</b>` : 'Saldo não informado'}</small>${dev ? `<small class="cf-so-fechado">⏳ Falta repor ${brl(dev)}</small>` : ''}</span><i class="cf-setas cf-setas-mini" aria-hidden="true">${_setas(aberto)}</i></button>
        <div class="cf-dobra-corpo cf-cofre-corpo"${aberto ? '' : ' hidden'}>
        <small class="cf-cofre-mes">${_doPeriodo()}: guardou <span class="mp-v-mais">${brl(c.guardou)}</span> · ${c.conta ? 'usou' : 'resgatou'} ${brl(c.resgatou)}</small>
        ${_saldoCampo(nome)}
        ${_rendeHtml(nome)}
        ${c.conta ? _valorContaHtml(nome) : ''}
        ${c.conta ? '' : _metaBloco(nome)}
        <div class="cf-bts cf-cofre-acoes"><button class="cf-saldo-bt" data-cf-hist="${_esc(nome)}" type="button" aria-expanded="${_hist?.nome === nome}">📋 Histórico ${_hist?.nome === nome ? '▴' : '▾'}</button><button class="cf-saldo-bt" data-cf-nome="${_esc(nome)}" type="button">✏️ Mudar nome</button><button class="cf-saldo-bt" data-cf-juntar="${_esc(nome)}" type="button">🔗 Juntar com outro</button>${_excluindo === nome ? '' : _excluirHtml(nome)}</div>
        ${_nomeando === nome ? _nomeFormHtml(nome) : ''}${_juntando?.nome === nome ? _juntarEscolhaHtml(nome) : ''}
        ${_histHtml(nome)}
        ${_excluindo === nome ? _excluirHtml(nome) : ''}
        </div>
      </div>`;
  };
  const todos = [...nomes].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const reservas = todos.filter(n => !MP.ehCofreDeConta(n)), contas = todos.filter(n => MP.ehCofreDeConta(n));
  return `<small class="mp-nota mp-nota-top">Guardar e resgatar não é ganho nem gasto: é o seu dinheiro mudando de lugar.</small>
    ${_novoNomeHtml() || _repetidoHtml() || _pedeConferir()}
    ${_devendoHtml(dividas)}
    ${_rendeGeralHtml()}
    <button class="btn-primary cf-add" data-cf-conferir type="button">✅ Conferir saldos</button>
    ${_novoPlanoHtml()}
    ${reservas.length ? `<div class="mp-res"><div class="mp-res-tit">Reservas e objetivos</div>${reservas.map(card).join('')}</div>` : ''}
    ${contas.length ? `<div class="mp-res"><div class="mp-res-tit">Contas do mês <small>(o que você separa já conta como gasto fixo; pagar com ele não conta de novo)</small></div>${contas.map(card).join('')}</div>` : ''}
    <button class="btn-secondary cf-add" data-cf-novo="transf" type="button">＋ Guardar ou resgatar</button>${_ocultosHtml()}${_juntadosHtml()}`;
}

function _mpHtml() {
  if (_conectado) return `<div class="cf-mp">🔗 <span><b>Mercado Pago conectado.</b> O que entra e sai dele aparece aqui sozinho. O Falcon só lê: quem mexe no dinheiro é você.</span>
      <button class="mp-desc-btn" data-mp-desc type="button">Desconectar</button></div>`;
  return `<div class="cf-mp cf-mp-off">🔗 <span><b>Conecte o Mercado Pago</b> e tudo o que entra e sai dele aparece aqui sozinho. O Falcon só lê, não tem custo e você desconecta quando quiser.</span>
      <button class="btn-primary" data-mp-conectar type="button">⚡ Conectar</button></div>`;
}

// === BLOCO 6: LINHA DO EXTRATO E MARCAÇÕES DO MERCADO PAGO ===
// Uma linha: nome, modalidade · conta · categoria, valor e saldo. cheio = mostra tudo pra mexer
function _linha(i, cheio) {
  const md = _modal(i), t = i.manual, ok = i.status === 'approved', cat = _cat(i);
  let nome, onde, oque = '', cls = 'mp-v-neutro', sinal = '';
  if (t) {
    nome = t.descricao;
    onde = t.tipo === 'transf' ? `${_nomeConta(t.conta)} → ${_nomeConta(t.destino)}` : `${t.tipo === 'gasto' ? 'pago com' : _aReceber(t) ? 'a receber em' : 'em'} ${_nomeConta(t.conta) || '—'}`;
    if (t.tipo === 'gasto' && t.categoria === 'trabalho') onde += ` · conta ${_diaSemana(_proxSegunda(t.data))} ${_dataBr(_proxSegunda(t.data))}`;
    if (t.tipo === 'ganho' && t.recebe_em) onde += _aReceber(t) ? ` · ⏳ cai ${_diaSemana(t.recebe_em)} ${_dataBr(t.recebe_em)}` : ` · caiu ${_dataBr(t.recebe_em)}`;
  } else if (i.tipo === 'cofre') {
    nome = `🐷 ${i.cofre || 'Cofrinho'}`;
    onde = i.direcao === 'guardou' ? 'Mercado Pago → cofre' : 'cofre → Mercado Pago';
  } else {
    const dev = _ehDev(i) && _negocios.find(n => MP.DEVOLUCAO + n.id === _fonte(i));
    // Pix de outra conta marcado como renda: o nome é a renda (ex.: 🚗 Uber), não quem mandou
    const de = i.tipo === 'transferencia' && _fonte(i) === MP.SO_TRANSF ? _deDe(i) : '';
    nome = dev ? `↩️ ${dev.nome} te devolveu` : i.tipo === 'transferencia' ? (md === 'ganho' ? _fonte(i) : de ? `Veio do ${_nomeConta(de)}` : 'Veio de outra conta sua') : (i.descricao || i.quem || (i.tipo === 'entrada' ? 'Recebimento' : 'Pagamento'));
    if (_todas()[i.id]?.nome) nome = _todas()[i.id].nome;
    onde = `${de ? _nomeConta(de) + ' → ' : ''}🔗 Mercado Pago${MP.METODO[i.metodo] ? ' · ' + MP.METODO[i.metodo] : ''}`;
  }
  if (md === 'gasto') { cls = 'mp-v-menos'; sinal = '−'; oque = (MP.CATS[cat] || '❔ sem classificar') + (MP.DO_NEGOCIO.includes(cat) && _todas()[i.id]?.neg ? ` · ${_negNome(_todas()[i.id].neg)}` : ''); }
  else if (md === 'ganho') { cls = 'mp-v-mais'; sinal = '+'; oque = i.tipo !== 'transferencia' && _fonte(i) && !_fonte(i).startsWith('__') ? _fonte(i) : ''; }
  else {
    // (14/12, Élton) Entrar no cofre é branco; sair do cofre é verde; nunca vermelho
    // (17/12, Élton) Aporte no negócio, aporte no cofre e investimento saem da conta: brancos, igual a entrar no cofre
    if (i.tipo === 'cofre' && i.direcao !== 'guardou') cls = 'mp-v-mais';
    const dv = i.tipo === 'cofre' && _fonte(i).startsWith(MP.DEVOLUCAO) && _negocios.find(n => MP.DEVOLUCAO + n.id === _fonte(i));
    if (dv) oque = `Devolução de aporte · ${dv.nome}`;
    if (CATS_TRANSF.includes(cat)) oque = (MP.CATS[cat] || '') + (cat === 'negocio' && _todas()[i.id]?.neg ? ` · ${_negNome(_todas()[i.id].neg)}` : '');
    else if (i.tipo === 'transferencia' && !_fonte(i)) oque = '❔ de onde veio?';
  }
  const tipoTx = { gasto: 'Gasto', ganho: 'Ganho', transf: '🔁 Transferência' }[md];
  const quando = _aba === 'transacoes' ? (t ? '' : _hora(i.data)) : _dataBr(dataEfetiva(i, _todas()));
  const sub = [_aba === 'transacoes' && _filtro === 'todas' ? tipoTx : '', onde, oque, quando, MP.STATUS[i.status] || ''].filter(Boolean).map(_esc).join(' · ');
  const saldo = (_sal?.porItem[i.id] || []).map(s => `${_esc(_nomeConta(s.conta))}: ${brl(s.antes)} → ${brl(s.depois)}`).join(' · ');
  const mexer = ok && !t && (cheio || _pendente(i) || _mexidos.has(i.id));
  // (12/12, Élton) Sem Editar/Apagar na lista: tocar na transação abre pra editar (o Apagar fica lá dentro)
  // (14/12, Élton) Tocar em qualquer transação abre o cardzinho pra baixo (igual ao Kanban) e tocar de novo fecha.
  // Lançada na mão: ✏️ Editar e 🗑️ Apagar. Mercado Pago: o que é, descrição e parcelas que faltam.
  // (17/12, Élton) Guardar no cofre também abre: pode ser o negócio devolvendo o que tu aportou
  const tocar = _aba === 'transacoes' && (t || (ok && (i.tipo !== 'cofre' || _pergRes.has(i.id) || (i.direcao === 'guardou' && _negocios.length))));
  const chave = t ? 'm:' + t.id : i.id, aberto = tocar && _mexidos.has(chave);
  const mk = !t ? _todas()[i.id] || {} : {};
  const notaMp = !t && (mk.nota || mk.faltam) ? `<small class="cf-detalhe">${mk.nota ? '📝 ' + _esc(mk.nota) : ''}${mk.nota && mk.faltam ? ' · ' : ''}${mk.faltam ? `💳 faltam ${_esc(mk.faltam)} parcela${Number(mk.faltam) === 1 ? '' : 's'}` : ''}</small>` : '';
  return `<div class="mp-item${ok ? '' : ' mp-item-off'}${_pendente(i) ? ' cf-item-pend' : ''}${tocar ? ' cf-item-tocar' : ''}${aberto ? ' cf-item-aberto' : ''}"${tocar ? ` data-cf-mexer="${_esc(chave)}" role="button" tabindex="0" aria-expanded="${aberto}"` : ''}>
      <div class="mp-item-linha">
        <div class="mp-item-tx"><b>${t && _recDaTx(t.id) ? '🔁 ' : ''}${_esc(nome)}</b><small>${sub}</small>${t?.detalhe ? `<small class="cf-detalhe">📝 ${_esc(t.detalhe)}</small>` : ''}${notaMp}</div>
        <div class="mp-item-v ${cls}">${sinal}${brl(i.valor)}</div>
        ${ok && !t && i.tipo === 'entrada' && (!_todas()[i.id]?.venda || _todas()[i.id]?.venda === 'sem-produto') ? `<button class="cf-enviar" data-cf-enviar="${_esc(i.id)}" type="button" aria-label="Mandar pra um negócio">${SVG_ENVIAR}</button>` : ''}
      </div>
      ${saldo ? `<small class="cf-saldo-mov">💰 ${saldo}</small>` : ''}
      ${aberto && _pergRes.has(i.id) ? _pergResHtml(_pergRes.get(i.id), true) : ''}
      ${mexer && i.tipo === 'transferencia' ? _marcaSelect(i) : ''}
      ${mexer && i.tipo === 'transferencia' && _fonte(i) === MP.SO_TRANSF ? _deSelect(i) : ''}
      ${mexer && i.tipo === 'entrada' && (cheio || _mexidos.has(i.id)) ? _marcaSelect(i, true) : ''}
      ${mexer && (cheio || _mexidos.has(i.id)) && md === 'ganho' ? _semanaSelect(i) : ''}
      ${mexer && i.tipo === 'gasto' ? _catSelect(i) : ''}
      ${aberto && !t && i.tipo === 'cofre' && i.direcao === 'guardou' && _negocios.length ? _devCofreSelect(i) : ''}
      ${aberto && !t ? _notaMpHtml(i, mk) : ''}
      ${aberto && t ? `<div class="cf-item-acoes"><button class="btn-secondary" data-cf-editar="${_esc(t.id)}" type="button">✏️ Editar</button><button class="btn-secondary cf-item-apagar" data-cf-apagar="${_esc(t.id)}" type="button">🗑️ Apagar</button></div>` : ''}
    </div>`;
}
// (14/12, Élton) Transferência entre contas tuas: de qual conta veio (ex.: Next)
function _deSelect(i) {
  const de = _deDe(i), contas = _contasSaldo().filter(c => c !== CONTA_MP && c !== 'Dinheiro' && !c.startsWith('cofre:'));
  if (de && !contas.includes(de)) contas.push(de);
  return `<label class="mp-marca"><span>De qual conta veio?</span>
    <select class="rx-sel" data-mp-de="${_esc(i.id)}" aria-label="De qual conta veio">
      <option value=""${!de ? ' selected' : ''}>Escolher…</option>${contas.map(c => `<option value="${_esc(c)}"${de === c ? ' selected' : ''}>${_esc(_nomeConta(c))}</option>`).join('')}
    </select></label>
    ${i.banco ? `<small class="mp-regra">🏦 O Mercado Pago diz que veio do banco <b>${_esc(i.banco)}</b>. ${_bancos[i.banco] ? `Tudo que vier desse banco já entra como ${_esc(_nomeConta(_bancos[i.banco]))}.` : 'Escolhendo a conta, os próximos desse banco já entram sozinhos.'}</small>` : ''}`;
}
// Descrição do movimento do Mercado Pago (e as parcelas que faltam, se for dívida)
async function _salvarPadrao(chave, val) {
  const d = await MP.mexerDados(d => { const p = { ...(d.mp_padroes || {}) }; if (val) p[chave] = val; else delete p[chave]; d.mp_padroes = p; });
  return d.mp_padroes || {};
}
function _notaMpHtml(i, mk) {
  const cat = MP.catDe(i, _todas(), _regras).cat, divida = cat === 'divida';
  const gasto = i.tipo === 'gasto', k = gasto && _chavePadrao(i), pd = k && _padroes[k], vc = _todas()[i.id]?.doCofre;
  const quem = `tudo que vier como “${_esc(i.descricao || 'Pagamento')}”`;
  return `<form class="cf-mp-nota" data-cf-mp-nota="${_esc(i.id)}">
      ${i.tipo === 'cofre' ? '' : `<label class="mp-marca"><span>✏️ Nome</span><input class="rx-nome" name="nome" maxlength="60" value="${_esc(mk.nome || '')}" placeholder="${_esc(i.descricao || 'Ex.: Internet da casa')}" autocomplete="off"></label>`}
      <label class="mp-marca"><span>📝 Descrição</span><input class="rx-nome" name="nota" maxlength="120" value="${_esc(mk.nota || '')}" placeholder="Detalhe, se quiser" autocomplete="off"></label>
      ${divida ? `<label class="mp-marca"><span>💳 Parcelas que faltam</span><input class="rx-num" name="faltam" type="number" min="0" max="600" inputmode="numeric" value="${_esc(mk.faltam || '')}" placeholder="0"></label>` : ''}
      ${pd ? `<small class="mp-regra">🧠 Memorizado: ${quem} fica ${pd.nome ? `<b>${_esc(pd.nome)}</b> · ` : ''}${_esc(MP.CATS[pd.cat] || '')}. <button class="cf-saldo-bt mp-esq-bt" data-mp-esquecer="${_esc(i.id)}" type="button">Esquecer</button></small>` : ''}
      ${_todas()[i.id]?.jaLancado ? (j => `<small class="mp-regra">🧾 Esse Pix paga ${j.n} lançamentos de ${_esc(MP.CATS[j.cat] || '')} que já estão aqui (${_dataBr(j.ini)} a ${_dataBr(j.fim)}, mesma soma). Por isso não conta de novo como gasto.</small>`)(_todas()[i.id].jaLancado) : ''}
      ${vc ? `<small class="mp-regra">🐷 Pago logo depois de tirar do cofre <b>${_esc(vc)}</b>: por isso já veio como essa conta.</small>` : ''}
      ${k && cat === 'fixo' && !pd ? `<small class="mp-regra">🧠 Gasto fixo: ao salvar, ${quem} já vem com esse nome.</small>` : ''}
      <button class="btn-primary" type="submit">Salvar</button>
    </form>`;
}

// (12/12, Élton) Atalho: o dinheiro que caiu no Mercado Pago vai pro negócio certo. Loja → abre a Nova venda
// já com o valor, a data e esse Pix; outro negócio → só marca de qual renda veio.
const SVG_ENVIAR = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l6 6-6 6"/><path d="M21 11H10a6 6 0 0 0-6 6v2"/></svg>';
async function _enviarPraNegocio(i) {
  if (!i) return;
  const R = await import('./renda.js');
  const fontes = (await R.lerFontes().catch(() => [])).filter(f => f.tipo !== 'grupo' && !String(f.id).startsWith('__'));
  if (!fontes.length) return showToast('Crie um negócio em Negócios primeiro', 'error');
  const vende = new Set(await _quemVende(R, fontes));
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = `<div class="modal rd-modal"><div class="modal-title">${brl(i.valor)}${i.quem ? ' de ' + _esc(i.quem.split(' ')[0]) : ''}: de qual negócio?</div>
    <div class="cf-env-lista">${fontes.map(f => `<button class="rd-agenda" data-f="${_esc(f.id)}" type="button"><span>${_esc(f.icone || '💼')} ${_esc(f.nome)}</span><small>${vende.has(f.id) ? 'Abre o registro da venda com esse valor' : 'Marca esse dinheiro como desse negócio'}</small><b>›</b></button>`).join('')}</div>
    <div class="modal-actions"><button class="btn-secondary" data-x type="button">Cancelar</button></div></div>`;
  document.body.appendChild(ov);
  const fechar = trapModalBack(() => ov.remove());
  ov.addEventListener('click', async e => {
    if (e.target === ov || e.target.closest('[data-x]')) return fechar();
    const b = e.target.closest('[data-f]'); if (!b) return;
    const f = fontes.find(x => x.id === b.dataset.f);
    fechar(); await new Promise(ok => setTimeout(ok, 120));   // espera o "voltar" do menu
    if (vende.has(f.id)) _abrirVenda(f, i);
    else {
      try { _marcas = await MP.salvarMarca(i.id, { fonte: `${f.icone || '💼'} ${f.nome}` }); _mexidos.add(i.id); _pintarLista(); showToast(`Marcado como ${f.nome} ✓`, 'success'); }
      catch (err) { showToast(err.message, 'error'); }
    }
  });
}

// Negócio que vende (Loja ou que tem produto no Estoque): o Pix dele vira o registro da venda
async function _quemVende(R, fontes) {
  const ok = await Promise.all(fontes.map(async f => R.estiloDe(f)?.k === 'loja' || (await R.lerProdutos(f.id).catch(() => [])).length > 0));
  return fontes.filter((f, k) => ok[k]).map(f => f.id);
}
async function _abrirVenda(f, i) {
  (await import('./renda-ui.js')).abrirVendas(f.id, { valor: i.valor, data: diaISO(new Date(i.data)), conta: 'Mercado Pago', pix: i.id });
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
// (17/12, Élton) Dinheiro guardado no cofre que é o negócio te devolvendo o aporte (ex.: lucro de uma venda)
const _devPend = new Set();   // escolheu "Devolução de aporte" e falta dizer de qual negócio
function _devCofreSelect(i) {
  const m = _marcas[i.id]?.fonte || '', dev = m.startsWith(MP.DEVOLUCAO) || _devPend.has(i.id);
  return `<label class="mp-marca"><span>De onde veio esse dinheiro?</span>
    <select class="rx-sel" data-cf-devtipo="${_esc(i.id)}" aria-label="De onde veio esse dinheiro">
      <option value=""${!dev ? ' selected' : ''}>👤 Do meu dinheiro</option>
      <option value="dev"${dev ? ' selected' : ''}>Devolução de aporte</option>
    </select></label>
    ${dev ? `<label class="mp-marca"><span>De qual negócio veio o aporte?</span>
    <select class="rx-sel" data-mp-marca="${_esc(i.id)}" aria-label="De qual negócio veio o aporte">
      <option value=""${!m.startsWith(MP.DEVOLUCAO) ? ' selected' : ''}>Escolher…</option>
      ${_negocios.map(n => `<option value="${MP.DEVOLUCAO}${_esc(n.id)}"${m === MP.DEVOLUCAO + n.id ? ' selected' : ''}>${_esc(n.nome)}</option>`).join('')}
    </select></label>` : ''}`;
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
// Chave do gasto padrão: nome que diz o que é ("Netflix") ou, no nome padrão do relatório ("Pix enviado"), nome + valor
// (14/12, Élton) "Pix enviado" não tem nome fixo nem valor fixo (a conta sobe com o tempo): não memoriza por ele
const _chavePadrao = i => { const d = MP.chaveDesc(i.descricao || ''); return _GENERICO.test(d) ? '' : d; };
// (14/12, Élton) Conta paga com o cofre: na segunda ele tira do cofre "Internet Casa - Dia 10" e paga logo depois.
// O Pix enviado logo após um resgate de cofre de conta (até 3h depois, valor até o resgatado) já vem como
// Gasto fixo com o nome da conta. Vários resgates seguidos: cada Pix fica com o resgate de valor mais perto.
// (14/12, Élton) Pix marcado como gasto (ex.: Gasolina) que paga de uma vez o que já foi lançado dia a dia
// na conta Mercado Pago com a mesma categoria: se a soma de dias seguidos (até 3 semanas antes) bate com o
// Pix, ele vira "pagamento de algo já lançado" e não conta de novo. Ex.: gasolina 30/11 a 05/12 = 218.
function _jaLancado(todos) {
  const usados = new Set();
  const pix = todos.filter(i => !i.manual && i.tipo === 'gasto' && i.status === 'approved' && CATS_GASTO.includes(_marcas[i.id]?.cat))
    .sort((a, b) => Date.parse(a.data) - Date.parse(b.data));
  for (const p of pix) {
    const cat = _marcas[p.id].cat, fim = diaISO(new Date(p.data)), ini = diaISO(new Date(Date.parse(p.data) - 21 * 864e5)), v = Number(p.valor) || 0;
    const lst = todos.filter(i => i.manual && i.manual.tipo === 'gasto' && i.manual.conta === CONTA_MP && i.manual.categoria === cat && !i.casouSaida
      && !usados.has(i.id) && i.manual.data >= ini && i.manual.data <= fim).sort((a, b) => a.manual.data.localeCompare(b.manual.data));
    let achou = null;
    for (let b = lst.length - 1; b >= 0 && !achou; b--) {
      let soma = 0;
      for (let a = b; a >= 0; a--) { soma += Number(lst[a].valor) || 0; if (Math.abs(soma - v) < 0.01) { achou = lst.slice(a, b + 1); break; } if (soma > v) break; }
    }
    if (!achou || achou.length < 2) continue;
    achou.forEach(i => usados.add(i.id));
    _virt[p.id] = { ..._marcas[p.id], nome: _marcas[p.id]?.nome || `${achou[0].manual.descricao || 'Pagamento'} de ${_dataBr(achou[0].manual.data)} a ${_dataBr(achou[achou.length - 1].manual.data)}`, cat: 'ja_lancado', jaLancado: { cat, n: achou.length, ini: achou[0].manual.data, fim: achou[achou.length - 1].manual.data } };
  }
}
function _contaDoCofre(todos) {
  const resg = todos.filter(i => !i.manual && i.tipo === 'cofre' && i.direcao !== 'guardou' && i.status === 'approved' && MP.ehCofreDeConta(i.cofre));
  if (!resg.length) return;
  const usados = new Set();
  const pix = todos.filter(i => !i.manual && i.tipo === 'gasto' && i.status === 'approved' && !_marcas[i.id]?.cat && !_virt[i.id] && _GENERICO.test(MP.chaveDesc(i.descricao || '')))
    .sort((a, b) => Date.parse(a.data) - Date.parse(b.data));
  // Pares possíveis, do mais parecido no valor pro menos: cada resgate e cada Pix entram uma vez só
  const pares = [];
  for (const p of pix) for (const r of resg) {
    const dt = Date.parse(p.data) - Date.parse(r.data), v = Number(p.valor) || 0;
    if (dt >= 0 && dt <= 3 * 3600e3 && v <= Number(r.valor) + 0.5) pares.push({ p, r, d: Number(r.valor) - v });
  }
  const pixUsados = new Set();
  for (const { p, r } of pares.sort((a, b) => a.d - b.d)) {
    if (usados.has(r.id) || pixUsados.has(p.id)) continue;
    usados.add(r.id); pixUsados.add(p.id);
    if (!_foiConta(r)) { const pra = _marcas[r.id]?.pra; if (pra) _virt[p.id] = { ..._marcas[p.id], cat: 'variavel', nome: _marcas[p.id]?.nome || pra }; continue; }
    _virt[p.id] = { ..._marcas[p.id], cat: 'fixo', nome: _marcas[p.id]?.nome || String(r.cofre).replace(/\s*-\s*dia\s*\d+\s*$/i, '').trim(), doCofre: r.cofre };
  }
}
const _GENERICO = /^(pix|pix (enviado|recebido)|transfer[eê]ncia( pix)?( (enviada|recebida))?|pagamento( (com|via) (qr )?pix)?|dinheiro (enviado|recebido)|saque|recebimento)$/i;
function _catSelect(i) {
  const { cat, regra } = MP.catDe(i, _todas(), _regras), d0 = String(i.descricao || '').trim();
  // (14/12, Élton) Nome padrão do relatório ("Pix enviado") não diz o que é: sem regra pra ele
  const desc = _GENERICO.test(d0) ? '' : d0;
  const temRegra = d0 && _regras[MP.chaveDesc(d0)];
  return `<label class="mp-marca"><span>O que foi?</span>
    <select class="rx-sel" data-mp-cat="${_esc(i.id)}" aria-label="O que foi">
      <option value=""${!cat ? ' selected' : ''}>Escolher…</option>
      <optgroup label="Gasto">${_catsGasto(cat).map(k => `<option value="${k}"${cat === k ? ' selected' : ''}>${MP.CATS[k]}</option>`).join('')}</optgroup>
      <optgroup label="Não é gasto">${CATS_TRANSF.map(k => `<option value="${k}"${cat === k ? ' selected' : ''}>${MP.CATS[k]}</option>`).join('')}</optgroup>
    </select></label>
    ${temRegra ? `<small class="mp-regra">↻ ${regra ? 'Marcado pela regra' : 'Tem regra'}: tudo que vier como “${_esc(d0)}” fica ${_esc(MP.CATS[temRegra])}. <button class="cf-saldo-bt mp-esq-bt" data-mp-regra-tirar="${_esc(i.id)}" type="button">Tirar a regra</button></small>`
      : ''}
    ${_negSelect(i, cat)}`;
}

// === BLOCO 7: FORMULÁRIO ===
// Contas pra escolher: Mercado Pago, Dinheiro e as que a pessoa já usou
function _contas() { return [...new Set([CONTA_MP, 'Dinheiro', ..._usadas.contas, ...Object.keys(_saldos).filter(c => !c.includes(':'))])]; }
const _usadosCofres = () => _usadas.cofres.map(n => CO.nomeAtual(_rx, n));
function _cofres() {
  const doMp = (_j?.todos || []).filter(i => i.tipo === 'cofre' && i.cofre && !_ehNovoNome(i.cofre)).map(i => i.cofre);
  // (26/12) + os que só têm saldo ou meta: cofrinho novo já aparece no Registrar Transação
  const doSaldo = Object.keys(_saldos).filter(c => c.startsWith('cofre:')).map(c => c.slice(6)), vistos = new Set();
  return [..._usadosCofres(), ...doMp, ...doSaldo, ...Object.keys(_planos()), ...Object.keys(_metas()), ...Object.keys(_rx?.cofres_sem_meta || {})].filter(n => !_estaOculto(n) && !vistos.has(PC.normal(n)) && vistos.add(PC.normal(n))).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
// (11/12, Élton) Nada de select padrão do celular no registrar: tudo vira botão.
// O valor escolhido vai num campo escondido com o mesmo nome (o FormData lê igual).
// opcoes: [valor, texto] · [null, 'Título do grupo'] vira um título pequeno no meio
function _chips(nome, opcoes, sel, cls = '') {
  return `<div class="cf-chips ${cls}" data-cf-chips="${nome}"><input type="hidden" name="${nome}" value="${_esc(sel || '')}">${opcoes.map(([v, t]) => v === null
    ? `<small class="cf-chips-g">${_esc(t)}</small>`
    : `<button class="cf-chip ${v === sel ? 'active' : ''}" data-cf-chip="${_esc(v)}" type="button">${_esc(t)}</button>`).join('')}</div>`;
}
// Segmentado (igual Semana | Mês), também com campo escondido
function _seg(nome, opcoes, sel, cls = '') {
  return `<div class="tab-switch cf-seg ${cls}" data-cf-chips="${nome}"><input type="hidden" name="${nome}" value="${_esc(sel || '')}">${opcoes.map(([v, t]) =>
    `<button class="tab-btn ${v === sel ? 'active' : ''}" data-cf-chip="${_esc(v)}" type="button">${t}</button>`).join('')}</div>`;
}
// Contas (Mercado Pago, Dinheiro e as já usadas) + "＋ Outra conta"; a escolhida entra mesmo se for antiga
function _contaChips(nome, sel) {
  const l = _contas(); if (sel && !l.includes(sel) && !sel.includes(':') && sel !== 'invest') l.push(sel);
  return _chips(nome, [...l.map(c => [c, c]), [NOVA, '＋ Outra conta']], sel) +
    `<input class="rx-nome" name="${nome}_nova" maxlength="60" placeholder="Nome da conta (ex.: Next, Nubank)" hidden>`;
}
// Saiu de / entrou em: contas, cofres e (entrou em) negócio e investimento
function _ondeChips(nome, sel, lado) {
  const cofres = _cofres(); if (sel?.startsWith('cofre:') && !cofres.includes(sel.slice(6))) cofres.push(sel.slice(6));
  const l = _contas(); if (sel && !sel.includes(':') && sel !== 'invest' && !l.includes(sel)) l.push(sel);
  // (12/12, Élton) Era uma parede de botões: agora é um campo que abre a lista ao tocar
  const ops = [
    [null, 'Contas'], ...l.map(c => [c, c]), [NOVA, '＋ Outra conta'],
    [null, 'Cofres'], ...cofres.map(c => ['cofre:' + c, '🐷 ' + c]), [NOVO_COFRE, '＋ Outro cofre'],
    ...(_negocios.length ? [[null, lado === 'para' ? 'Aporte no negócio' : 'O negócio te devolveu'], ..._negocios.map(n => ['negocio:' + n.id, n.nome])] : []),
    ...(lado === 'para' ? [[null, 'Mercado financeiro'], ['invest', '📈 Investimento']] : []),
  ];
  const atual = ops.find(([v]) => v !== null && v === sel)?.[1] || '';
  return `<div class="cf-campo-lista"><button class="cf-campo${atual ? '' : ' cf-campo-vazio'}" data-cf-campo type="button"><span>${_esc(atual || 'Toque pra escolher')}</span><i aria-hidden="true">▾</i></button>
    ${_chips(nome, ops, sel, 'cf-lista').replace('class="cf-chips cf-lista"', 'class="cf-chips cf-lista" hidden')}</div>
    <input class="rx-nome" name="${nome}_nova" maxlength="60" hidden>`;
}
// Sugestões de nome (Raio-X + as mais comuns): (11/12, Élton) aparecem como opções do campo
// "Nome da transação" quando a pessoa toca nele, e filtram enquanto digita. Cada uma já vem com a
// categoria (supermercado é gasto fixo; comer fora e pedir comida, variável), mas a pessoa pode trocar.
const COMUNS_GASTO = [['Supermercado', 'fixo'], ['Comer fora', 'variavel'], ['Pedir comida', 'variavel'], ['Gasolina', 'trabalho'], ['Farmácia', 'variavel'], ['Presente', 'variavel']];
function _sugestoes(tipo) {
  const nome = x => String(x.nome || '').trim();
  let lista = [];
  const usados = (_usadas.nomes?.[tipo] || []).map(x => ({ ...x, v: 0 }));   // os que a pessoa já usou vêm primeiro
  if (tipo === 'gasto') lista = [
    ...usados,
    ...(_rx.fixos || []).filter(nome).map(x => ({ n: nome(x), cat: 'fixo', v: _num(x.valor) })),
    ...(_rx.dividas || []).filter(nome).map(x => ({ n: nome(x), cat: 'divida', v: _num(x.parcela) })),
    ...(_rx.variaveis || []).filter(nome).map(x => ({ n: nome(x).replace(/\s*\(.*\)$/, ''), cat: 'variavel', v: 0 })),
    ...COMUNS_GASTO.map(([n, cat]) => ({ n, cat, v: 0 })),
  ].filter(a => a.cat !== 'trabalho' || usaApp(_rx));
  else if (tipo === 'transf') lista = usados;
  else if (tipo === 'ganho') lista = [...usados, ...(_rx.rendas || []).filter(nome).map(x => ({ n: nome(x), renda: _rendas.find(r => r.replace(/^\S+\s/, '').toLowerCase() === nome(x).toLowerCase()) || `💵 ${nome(x)}`, v: 0 }))];
  const vistos = new Set();
  return lista.filter(a => { const k = a.n.toLowerCase(); return !vistos.has(k) && vistos.add(k); });
}
function _nomeHtml(tipo, t) {
  const sug = t ? [] : _sugestoes(tipo);
  // (11/12, Élton) O nome do campo fica em cima, como título; dentro só o exemplo
  return `<div class="cf-lbl">Nome da transação</div><div class="cf-nome-box">
      <input class="rx-nome" name="descricao" maxlength="120" autocomplete="off" placeholder="Ex.: ${tipo === 'gasto' ? (usaApp(_rx) ? 'Supermercado, Gasolina' : 'Supermercado, Farmácia') : tipo === 'ganho' ? (usaApp(_rx) ? 'Uber, Cliente' : 'Salário, Cliente') : 'Guardar pra reserva'}" value="${_esc(t?.descricao || '')}" required aria-label="Nome da transação">
      ${sug.length ? `<div class="cf-nomes" hidden>${sug.map(a => `<button class="cf-atalho" type="button" data-cf-atalho="${_esc(JSON.stringify(a))}"><span>${_esc(a.n)}</span><small>${_esc(a.cat ? MP.CATS[a.cat] : a.renda || '')}</small></button>`).join('')}</div>` : ''}
    </div>`;
}
// Mostra as opções do nome que combinam com o que foi digitado (só no gasto pessoal)
function _mostrarNomes(f, abrir) {
  const box = f?.querySelector('.cf-nomes'); if (!box) return;
  const nat = f.querySelector('[name="natureza"]')?.value;
  const q = _semAcento(f.descricao.value);
  let algum = false;
  box.querySelectorAll('[data-cf-atalho]').forEach(b => { const ok = !q || _semAcento(b.querySelector('span').textContent).includes(q); b.hidden = !ok; algum ||= ok; });
  // No negócio só aparecem os nomes sem categoria pessoal (os que já foram do negócio)
  if (nat === 'negocio') box.querySelectorAll('[data-cf-atalho]').forEach(b => { if (JSON.parse(b.dataset.cfAtalho).cat) b.hidden = true; });
  algum = [...box.querySelectorAll('[data-cf-atalho]')].some(b => !b.hidden);
  box.hidden = !abrir || !algum;
}

function _formHtml(tipo, t = null) {
  // Conectado: o que passa pelo Mercado Pago já entra sozinho, então o normal aqui é o resto (dinheiro, outro banco)
  const lembrada = localStorage.getItem('falcon_cf_conta_' + tipo) || 'Dinheiro';
  const conta = t?.conta || (tipo === 'transf' ? '' : lembrada);
  const valor = t ? Number(t.valor).toFixed(2).replace('.', ',') : '';
  const lbl = s => `<div class="cf-lbl">${s}</div>`;
  let topo = '', campos = '';
  if (tipo === 'gasto') {
    // (11/12, Élton) Primeira pergunta: é pessoal ou do negócio? No negócio: reinvestimento ou aporte
    const doNeg = MP.DO_NEGOCIO.includes(t?.categoria || ''), temNeg = _negocios.length > 0;
    const negSel = t?.negocio || (_negocios.length === 1 ? _negocios[0].id : '');
    topo = temNeg ? _seg('natureza', [['pessoal', '👤 Pessoal'], ['negocio', '💼 Negócio']], doNeg ? 'negocio' : 'pessoal') : '';
    campos = `
    <div class="cf-pessoal" ${doNeg ? 'hidden' : ''}>
      ${lbl('Categoria')}${_chips('categoria', _catsGasto(t?.categoria).filter(k => k !== 'conta_negocio').map(k => [k, MP.CATS[k]]), doNeg ? '' : t?.categoria || '')}
    </div>
    ${temNeg ? `<div class="cf-negocio" ${doNeg ? '' : 'hidden'}>
      ${lbl('Qual negócio?')}${_chips('negocio', _negocios.map(n => [n.id, n.nome]), negSel)}
      ${lbl('Com que dinheiro?')}${_seg('tipo_neg', [['conta_negocio', '♻️ Reinvestimento'], ['negocio', '💰 Aporte']], doNeg ? t.categoria : '', 'cf-seg-neg')}
      <small class="mp-nota cf-neg-nota">♻️ <b>Reinvestimento</b>: dinheiro que o próprio negócio gerou. 💰 <b>Aporte</b>: dinheiro teu indo pro negócio (o negócio fica te devendo).</small>
    </div>` : ''}
    ${lbl('Pago com')}${_contaChips('conta', conta)}`;
  } else if (tipo === 'ganho') {
    // (12/12, Élton) Igual ao gasto: primeiro Pessoal (teu trabalho: Uber, CLT, freela) ou Negócio
    const nomesNeg = _negocios.map(n => n.nome), temNeg = nomesNeg.length > 0;
    const doNeg = temNeg && nomesNeg.includes(t?.categoria || '');
    const rendas = [...new Set([..._rendas.filter(n => !nomesNeg.includes(n)), ...(t?.categoria && !doNeg && !_rendas.includes(t.categoria) ? [t.categoria] : [])])];
    topo = temNeg ? _seg('natureza', [['pessoal', '👤 Pessoal'], ['negocio', '💼 Negócio']], doNeg ? 'negocio' : 'pessoal') : '';
    campos = `
    <div class="cf-pessoal" ${doNeg ? 'hidden' : ''}>
      ${lbl('De qual renda?')}${_chips('categoria', [...rendas.map(n => [n, n]), [NOVA, '＋ Outra renda']], doNeg ? '' : t?.categoria || '')}
      <input class="rx-nome" name="categoria_nova" maxlength="60" placeholder="Nome da renda (ex.: ${usaApp(_rx) ? 'Uber' : 'Salário'}, Freela)" hidden>
    </div>
    ${temNeg ? `<div class="cf-negocio" ${doNeg ? '' : 'hidden'}>
      ${lbl('Qual negócio?')}${_chips('categoria_neg', nomesNeg.map(n => [n, n]), doNeg ? t.categoria : (nomesNeg.length === 1 ? nomesNeg[0] : ''))}
      <button class="cf-vende" data-cf-vende type="button" hidden>🛍️ Venda de produto? Registra pela Nova venda pra baixar o estoque</button>
    </div>` : ''}
    ${lbl('Recebido em')}${_contaChips('conta', conta)}
    ${lbl('Já caiu na conta?')}${_seg('quando', [['ja', '✅ Já recebi'], ['vai', '⏳ Vou receber']], t?.recebe_em ? 'vai' : 'ja')}
    <label class="cf-recebe" ${t?.recebe_em ? '' : 'hidden'}><span class="cf-lbl">Cai na conta em</span><input class="rx-num" name="recebe_em" type="date" value="${t?.recebe_em || _proxSegunda(t?.data || diaISO(new Date()))}"></label>
    <small class="mp-nota cf-recebe" ${t?.recebe_em ? '' : 'hidden'}>O ganho e o saldo da conta só contam no dia em que o dinheiro cai.</small>`;
  } else campos = `
    ${lbl('Saiu de')}${_ondeChips('conta', conta, 'de')}
    ${lbl('Entrou em')}${_ondeChips('destino', t?.destino || '', 'para')}
    <small class="mp-nota">Guardar no cofre, aportar no negócio e investir não é gasto: é o seu dinheiro mudando de lugar.</small>`;
  // (11/12, Élton) Formulário numa folha que sobe de baixo: corpo rola, Cancelar e Salvar ficam fixos embaixo
  return `<form class="ent-form cf-form cf-form-${tipo}" autocomplete="off" data-cf-salvar="${tipo}"><div class="cf-form-corpo">
    ${topo}
    ${_nomeHtml(tipo, t)}
    <div class="cf-lbl">Detalhe <small>(opcional)</small></div>
    <input class="rx-nome" name="detalhe" maxlength="200" autocomplete="off" placeholder="${tipo === 'gasto' ? 'Ex.: material de limpeza e almoço' : 'Ex.: o que foi'}" value="${_esc(t?.detalhe || '')}" aria-label="Detalhe">
    <div class="rx-linha cf-vd"><label><span class="cf-lbl">Valor</span><input class="rx-valor" name="valor" inputmode="decimal" placeholder="R$ 0,00" value="${valor}" required></label>
      <label class="cf-data"><span class="cf-lbl">Data</span><input class="rx-num ent-data" name="data" type="date" value="${t?.data || diaISO(new Date())}" required></label></div>
    ${campos}
    ${_conectado ? '<small class="mp-nota cf-aviso-mp">O que passa pelo Mercado Pago (Pix, cartão, cofrinho) já aparece sozinho: registre aqui só o que não aparece, pra não contar duas vezes.</small>' : ''}
    <label class="cf-repete"><input type="checkbox" name="repete" ${_recDaTx(t?.id) ? 'checked' : ''}><span>🔁 Repetir todo mês<small>O Falcon lança sozinho no mesmo dia dos próximos meses</small></span></label>
    ${t?.id ? `<button class="cf-apagar-tx" data-cf-apagar="${_esc(t.id)}" type="button">🗑️ Apagar transação</button>` : ''}
    </div><div class="rx-linha cf-form-pe"><button class="btn-secondary" data-cf-cancelar type="button">Cancelar</button><button class="btn-primary" type="submit">Salvar</button></div>
  </form>`;
}

// Tocar num botão de escolha: marca ele, guarda o valor e abre o que depende dele
function _escolher(box, v, mexeu = true) {
  if (!box) return;
  const f = box.closest('form'), nome = box.dataset.cfChips;
  box.querySelector('input[type="hidden"]').value = v;
  box.querySelectorAll('[data-cf-chip]').forEach(b => b.classList.toggle('active', b.dataset.cfChip === v));
  if (mexeu) box.dataset.mexeu = '1';
  if (nome === 'conta') _repeteMp(f);
  const campo = box.closest('.cf-campo-lista')?.querySelector('[data-cf-campo]');
  if (campo) {
    const ch = box.querySelector(`[data-cf-chip="${CSS.escape(v)}"]`);
    if (ch) { campo.querySelector('span').textContent = ch.textContent; campo.classList.remove('cf-campo-vazio'); }
    if (mexeu) { box.hidden = true; campo.classList.remove('aberto'); }
  }
  const txt = f?.querySelector(`[name="${nome}_nova"]`);
  if (txt) {
    const abre = v === NOVA || v === NOVO_COFRE;
    txt.hidden = !abre; txt.required = abre;
    txt.placeholder = v === NOVO_COFRE ? 'Nome do cofre (ex.: Reserva, Aluguel - Dia 5)' : nome === 'categoria' ? `Nome da renda (ex.: ${usaApp(_rx) ? 'Uber' : 'Salário'}, Freela)` : 'Nome da conta (ex.: Next, Nubank)';
    if (abre && mexeu) txt.focus();
  }
  if (nome === 'quando' && f) f.querySelectorAll('.cf-recebe').forEach(x => x.toggleAttribute('hidden', v !== 'vai'));
  if ((nome === 'categoria_neg' || (nome === 'natureza' && v === 'negocio')) && f?.dataset.cfSalvar === 'ganho') _marcarVende(f);
  if (nome === 'natureza' && f) {
    f.querySelector('.cf-pessoal')?.toggleAttribute('hidden', v !== 'pessoal');
    f.querySelector('.cf-negocio')?.toggleAttribute('hidden', v !== 'negocio');
    if (v !== 'pessoal') _mostrarNomes(f, false);   // as sugestões de nome são gastos pessoais
  }
}
const _caixa = (f, nome) => f?.querySelector(`[data-cf-chips="${nome}"]`);
// Ganho de um negócio que vende (Loja ou com Estoque): oferece a Nova venda, que baixa o estoque
async function _marcarVende(f) {
  const bt = f.querySelector('[data-cf-vende]'); if (!bt) return;
  const nome = f.querySelector('[name="categoria_neg"]')?.value || '';
  const n = _negocios.find(x => x.nome === nome);
  if (!n) { bt.hidden = true; return; }
  const R = await import('./renda.js');
  const fontes = (await R.lerFontes().catch(() => [])).filter(x => x.id === n.id);
  bt.hidden = !(fontes.length && (await _quemVende(R, fontes)).length);
  bt.dataset.fonte = n.id;
}

// Valor escolhido num select com "＋ Outra…" (o texto vem do campo ao lado)
function _valorOnde(fd, nome) {
  const v = String(fd.get(nome) || '');
  const txt = String(fd.get(nome + '_nova') || '').trim();
  if (v === NOVA) return txt;
  if (v === NOVO_COFRE) return txt ? 'cofre:' + txt : '';
  return v;
}

// === BLOCO 8: AÇÕES ===
function _irAba(aba) {
  _aba = aba; _confer = false; _pintarAbas(); _pintarLista();
  if (aba === 'raiox') _pintarRaioX();
}
// (11/12, Élton) Registrar e editar abrem num pop-up, com Gasto | Ganho | Transferência em cima
let _pop = null, _fecharPop = null, _descartar = false;
// (12/12, Élton) Fechar pela seta, tocar fora ou voltar do celular só ESCONDE o pop-up:
// o que foi digitado fica guardado até tocar em Cancelar ou Salvar.
// Quanto a folha desce pra ficar com o título exatamente onde fica a barra do Registrar
function _ateBarra(folha) {
  const bt = _ov?.querySelector('.cf-barra');
  const hb = bt && !bt.hidden ? bt.offsetHeight : 0;
  return Math.max(0, folha.offsetHeight - hb);
}
function _aoFecharPop() {
  _fecharPop = null;
  const p = _pop;
  const fim = () => {
    if (_pop !== p) return;
    if (!_descartar && _pop && !_form?.t) { _pop.hidden = true; return; }
    _descartar = false; _pop?.remove(); _pop = null; _form = null;
  };
  // (18/12, Élton) A folha desce até sumir (não some de uma vez), saindo de onde o dedo deixou
  const folha = p && !p.hidden && !p.classList.contains('cf-pop-dentro') ? p.querySelector('.cf-pop') : null;
  if (!folha) return fim();
  folha.style.animation = 'none';
  // (18/12, Élton) Desce só até a altura da barra (o título dela vira a barra), não passa por baixo
  folha.style.transition = 'transform .22s ease-in'; folha.style.transform = `translateY(${_ateBarra(folha)}px)`; folha.classList.add('cf-fechada');
  p.style.transition = 'background-color .22s'; p.style.backgroundColor = 'transparent';
  setTimeout(() => { fim(); folha.style.transition = folha.style.transform = ''; folha.classList.remove('cf-fechada'); p.style.transition = p.style.backgroundColor = ''; }, 230);
}
// O voltar do celular só fecha o pop-up que estava aberto quando ele foi armado
function _armar() { const meu = _pop; _fecharPop = trapModalBack(() => { if (_pop === meu) _aoFecharPop(); }); }
function _reabrirRascunho() {
  if (!_pop?.hidden) return false;
  _pop.hidden = false; _armar();
  return true;
}
// (14/12, Élton) Editar abre ali dentro, pra baixo (igual ao cardzinho da transação), não na folha que sobe.
// ancora = onde o formulário entra (o cardzinho aberto ou o card da Uber). Registrar continua na folha.
// (18/12, Élton) A barra do Registrar Transação abre ARRASTANDO pra cima (não com toque). A setinha ainda abre
// no toque, e o teclado (Enter) também, pra quem não consegue arrastar.
function _armarBarra(bt) {
  const abrir = () => { if (!_reabrirRascunho()) _abrirForm('gasto'); };
  // (18/12, Élton) Arrastar pra cima puxa a FOLHA de verdade: ela sai de trás da barra e acompanha o dedo.
  // Soltando no alto, termina de abrir; soltando baixo, desce de volta.
  let y0 = null, d = 0, folha = null, H = 0, hb = 0, naSeta = false;
  bt.style.touchAction = 'none';
  bt.addEventListener('pointerdown', e => { y0 = e.clientY; d = 0; folha = null; hb = bt.offsetHeight; naSeta = !!e.target.closest('.cf-setas'); bt.setPointerCapture?.(e.pointerId); });
  bt.addEventListener('pointermove', e => {
    if (y0 == null) return;
    d = Math.max(0, y0 - e.clientY);
    if (!folha && d > 6) {
      abrir();
      folha = _pop?.querySelector('.cf-pop'); if (!folha) return;
      folha.style.animation = 'none'; folha.style.transition = 'none'; folha.classList.add('cf-fechada');
      H = folha.offsetHeight;
    }
    if (!folha) return;
    const tr = Math.max(0, H - hb - d);
    folha.style.transform = `translateY(${tr}px)`;
  });
  const solta = () => {
    if (y0 == null) return;
    y0 = null;
    if (!folha) return;
    const f = folha; folha = null;
    bt.dataset.arrastou = '1'; setTimeout(() => { delete bt.dataset.arrastou; }, 350);
    if (d > Math.min(110, H * 0.22)) {
      f.style.transition = 'transform .2s ease-out'; f.style.transform = 'translateY(0)'; f.classList.remove('cf-fechada');
      setTimeout(() => { f.style.transition = f.style.transform = ''; }, 220);
    } else _fecharForm();
  };
  bt.addEventListener('pointerup', solta);
  bt.addEventListener('pointercancel', solta);
  bt.addEventListener('lostpointercapture', solta);
  bt.addEventListener('click', e => {
    if (bt.dataset.arrastou) { delete bt.dataset.arrastou; return; }
    if (e.detail === 0 || naSeta) abrir();   // (a captura do dedo faz o clique vir do botão todo)
  });
}
// No topo da folha, arrastar pra baixo leva a folha junto com o dedo; soltando embaixo, ela desce e fecha
function _armarFecharArrastando(tit) {
  if (!tit) return;
  let y0 = null, dy = 0, folha = null;
  tit.style.touchAction = 'none';
  tit.addEventListener('pointerdown', e => { y0 = e.clientY; dy = 0; folha = tit.closest('.cf-pop'); tit.setPointerCapture?.(e.pointerId); });
  tit.addEventListener('pointermove', e => {
    if (y0 == null || !folha) return;
    dy = Math.max(0, e.clientY - y0);
    dy = Math.min(dy, _ateBarra(folha));
    if (dy > 4) { folha.style.animation = 'none'; folha.style.transition = 'none'; folha.style.transform = `translateY(${dy}px)`; }
  });
  const solta = () => {
    if (y0 == null) return;
    y0 = null; const f = folha; folha = null;
    if (!f || dy <= 4) return;                      // foi só um toque: o clique fecha (descendo)
    tit.dataset.arrastou = '1'; setTimeout(() => { delete tit.dataset.arrastou; }, 350);
    // soltando embaixo: já começa a descer daqui, sem esperar
    if (dy > 80) { f.style.transition = 'transform .22s ease-in'; f.style.transform = `translateY(${_ateBarra(f)}px)`; _fecharForm(); }
    else { f.style.transition = 'transform .18s ease-out'; f.style.transform = 'translateY(0)'; setTimeout(() => { f.style.transition = f.style.transform = ''; }, 200); }
  };
  tit.addEventListener('pointerup', solta);
  tit.addEventListener('pointercancel', solta);
  tit.addEventListener('lostpointercapture', solta);
  // o clique que vem depois do arrastar não pode fechar de novo
  tit.addEventListener('click', e => { if (tit.dataset.arrastou) { delete tit.dataset.arrastou; e.stopPropagation(); } }, true);
}
function _abrirForm(tipo, t = null, pre = null, ancora = null) {
  const dentro = !!(t && ancora);
  if (_pop && (_pop.classList.contains('cf-pop-dentro') !== dentro || (dentro && _pop.parentNode !== ancora))) {
    const f = _fecharPop; _fecharPop = null; _pop.remove(); _pop = null; _form = null; f?.();
  }
  if (_pop?.hidden) { _pop.hidden = false; _armar(); }
  _form = { tipo, t };
  if (!_pop) {
    _pop = document.createElement('div');
    _pop.className = dentro ? 'cf-pop-dentro' : 'modal-overlay'; _pop.id = 'cf-pop';
    _pop.innerHTML = `<div class="${dentro ? '' : 'modal '}cf-pop" role="${dentro ? 'group' : 'dialog'}"${dentro ? '' : ' aria-modal="true"'} aria-label="Registrar transação"></div>`;
    (dentro ? ancora : document.body).appendChild(_pop);
    datasDoFalcon(_pop);
    _armar();
    const so = e => { if (dentro) e.stopPropagation(); };
    _pop.addEventListener('click', e => { so(e); if (e.target === _pop) { if (!dentro) _fecharForm(); } else _clique(e); });
    _pop.addEventListener('input', e => { so(e); _digitou(e); });
    _pop.addEventListener('change', so);
    _pop.addEventListener('focusin', e => { if (e.target.name === 'descricao') _mostrarNomes(e.target.closest('form'), true); });
    _pop.addEventListener('submit', e => { so(e); _salvar(e); });
  }
  const modal = [['gasto', 'Gasto'], ['ganho', 'Ganho'], ['transf', '🔁 Transferência']];
  _pop.querySelector('.cf-pop').innerHTML = `<div class="cf-pop-tit" data-cf-cancelar><span>${t ? `Editar ${NOME[tipo][0].toUpperCase() + NOME[tipo].slice(1)}` : 'Registrar Transação'}</span><button class="cf-setas" data-cf-cancelar type="button" aria-label="Fechar">${_setas(false)}</button></div>` + (t ? '' : `<div class="tab-switch cf-modal">${modal.map(([k, n]) =>
    `<button class="tab-btn ${k === tipo ? 'active' : ''}" data-cf-modal="${k}" type="button">${n}</button>`).join('')}</div>`) + _formHtml(tipo, t);
  if (!dentro) _armarFecharArrastando(_pop.querySelector('.cf-pop-tit'));
  if (pre) _preencher(_pop.querySelector('.cf-form'), pre);
  _repeteMp(_pop.querySelector('.cf-form'));
  if (dentro) requestAnimationFrame(() => _pop?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
}
function _fecharForm(descartar = false) {
  _descartar = descartar;
  if (_fecharPop) {
    const p = _pop, f = _fecharPop; f();
    // (18/12) Garantia: se o voltar do celular não avisar, fecha mesmo assim (a folha não fica parada no meio)
    setTimeout(() => { if (_pop === p && p && !p.hidden && _fecharPop !== f) return; if (_pop === p && p && !p.hidden) { _fecharPop = null; _aoFecharPop(); } }, 400);
  }
  else if (descartar) { _descartar = false; _pop?.remove(); _pop = null; _form = null; }
  else if (_pop && !_pop.hidden) _aoFecharPop();
}
// O Pet abre o pop-up já preenchido com o que a pessoa falou: ela confere e toca em Registrar
function _preencher(f, pre) {
  if (!f) return;
  if (pre.descricao) f.descricao.value = pre.descricao;
  if (pre.detalhe) f.detalhe.value = pre.detalhe;
  if (pre.destino) {
    const box = _caixa(f, 'destino');
    if (box && !box.querySelector(`[data-cf-chip="${CSS.escape(pre.destino)}"]`)) box.insertAdjacentHTML('beforeend', `<button class="cf-chip" data-cf-chip="${_esc(pre.destino)}" type="button">${_esc(_nomeConta(pre.destino))}</button>`);
    _escolher(box, pre.destino);
  }
  if (pre.valor) f.valor.value = Number(pre.valor).toFixed(2).replace('.', ',');
  if (pre.data) f.data.value = pre.data;
  if (pre.natureza) _escolher(_caixa(f, 'natureza'), pre.natureza);
  if (pre.recebe_em && f.recebe_em) { _escolher(_caixa(f, 'quando'), 'vai'); f.recebe_em.value = pre.recebe_em; }
  if (pre.negocio) _escolher(_caixa(f, 'negocio'), pre.negocio);
  if (pre.tipo_neg) _escolher(_caixa(f, 'tipo_neg'), pre.tipo_neg);
  // Ganho de um negócio (Pet: "vendi 50 na loja"): vai pro lado Negócio
  if (pre.categoria && f.dataset.cfSalvar === 'ganho' && _caixa(f, 'categoria_neg')?.querySelector(`[data-cf-chip="${CSS.escape(pre.categoria)}"]`)) {
    _escolher(_caixa(f, 'natureza'), 'negocio'); _escolher(_caixa(f, 'categoria_neg'), pre.categoria);
  } else if (pre.categoria) {
    const box = _caixa(f, 'categoria');
    if (box && !box.querySelector(`[data-cf-chip="${CSS.escape(pre.categoria)}"]`)) box.insertAdjacentHTML('beforeend', `<button class="cf-chip" data-cf-chip="${_esc(pre.categoria)}" type="button">${_esc(pre.categoria)}</button>`);
    _escolher(box, pre.categoria);
  }
}
// Achar o negócio pelo que a pessoa falou ("pra loja de perfumes", "da Altas Vendas")
const _semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
function _acharNegocio(txt) {
  const t = ' ' + _semAcento(txt) + ' ';
  if (!t.trim()) return null;
  const nomes = _negocios.map(n => ({ n, a: _semAcento(n.nome) }));
  return nomes.find(x => x.a && t.includes(' ' + x.a + ' '))?.n
    || nomes.find(x => x.a.split(' ').some(p => p.length >= 4 && t.includes(' ' + p)))?.n || null;
}
// Entrada do Pet: abre o Controle financeiro (se precisar) e o pop-up preenchido
export async function abrirRegistro(pre = {}) {
  if (!_ov) await abrirControle({ aba: 'transacoes' });
  if (!_ov) return;
  const p = { ...pre };
  if (p.negocioTexto) { const n = _acharNegocio(p.negocioTexto); if (n) { p.negocio = n.id; p.natureza = 'negocio'; } delete p.negocioTexto; }
  if (p.natureza === 'negocio' && !_negocios.length) delete p.natureza;
  if (!p.negocio && p.natureza === 'negocio' && _negocios.length === 1) p.negocio = _negocios[0].id;
  // Ganho: "ganhei 80 de uber" já marca a renda Uber, se ela existir
  if (p.tipo === 'ganho' && p.descricao && !p.categoria) {
    const d = _semAcento(p.descricao), r = _rendas.find(x => _semAcento(x) === d) || _rendas.find(x => d.length >= 3 && _semAcento(x).includes(d));
    if (r) p.categoria = r;
  }
  _abrirForm(p.tipo || 'gasto', null, p);
}

async function _clique(e) {
  const env = e.target.closest('[data-cf-enviar]');
  if (env) { _enviarPraNegocio((_j?.todos || []).find(x => x.id === env.dataset.cfEnviar)); return; }
  const aba = e.target.closest('[data-cf-aba]');
  if (aba) { if (aba.dataset.cfAba !== _aba) _irAba(aba.dataset.cfAba); return; }
  const fil = e.target.closest('[data-cf-filtro]');
  if (fil) { _filtro = fil.dataset.cfFiltro; _pintarLista(); return; }
  const ng = e.target.closest('[data-cf-neg]');
  if (ng) { _negSel = ng.dataset.cfNeg; _pintarLista(); return; }
  const tipo = e.target.closest('[data-cf-tipo]');
  if (tipo) {
    if (tipo.dataset.cfTipo === _p.tipo) return;
    localStorage.setItem('falcon_mp_tipo', tipo.dataset.cfTipo);
    _p = periodo(tipo.dataset.cfTipo, diaISO(new Date())); _carregarPeriodo(); return;
  }
  const ir = e.target.closest('[data-cf-ir]');
  if (ir) { if (ir.dataset.cfIr !== _p.ini) { _p = periodo(_p.tipo, ir.dataset.cfIr); _carregarPeriodo(); } return; }
  const nav = e.target.closest('[data-cf-andar]');
  if (nav) { const prox = andar(_p, Number(nav.dataset.cfAndar)); _p = prox; _carregarPeriodo(); return; }
  if (e.target.closest('[data-cf-raiox]')) {
    import('./raio-x.js').then(m => m.abrirRaioX({ aoFechar: async () => { await _carregarBase(); _uberBusca = _carregarUber().catch(() => { _uber = null; }); await _uberBusca; if (_ov) { _pintarLista(); if (_aba === 'raiox') _pintarRaioX(); } } }))
      .catch(er => showToast(er.message, 'error'));
    return;
  }
  const at = e.target.closest('[data-cf-atalho]');
  if (at) {
    const a = JSON.parse(at.dataset.cfAtalho), f = at.closest('form');
    f.descricao.value = a.n;
    if (a.v) f.valor.value = a.v.toFixed(2).replace('.', ',');
    if (a.cat) { _escolher(_caixa(f, 'natureza'), 'pessoal'); _escolher(_caixa(f, 'categoria'), a.cat); }
    if (a.renda) _preencher(f, { categoria: a.renda });
    _mostrarNomes(f, false);
    if (!a.v) f.valor.focus();
    return;
  }
  // Tocou fora do nome: fecha as opções
  if (_pop && !e.target.closest('.cf-nome-box')) _mostrarNomes(_pop.querySelector('.cf-form'), false);
  // Detalhes dos cofrinhos: lembra se está aberto e abre o campo do destino da retirada
  if (e.target.closest('[data-cf-det]')) { _detAberto = !e.target.closest('details').open; return; }
  const pr = e.target.closest('[data-cf-pra]');
  if (pr) { _praId = pr.dataset.cfPra; _detAberto = true; _pintarLista(); _ov.querySelector('[data-cf-pra-form] input')?.focus(); return; }
  const fc = e.target.closest('[data-cf-foi-conta]');
  if (fc) { fc.disabled = true; try { _marcas = await MP.salvarMarcas([fc.dataset.cfFoiConta], { foiConta: 'sim', pra: '' }); } catch (er) { fc.disabled = false; return showToast(`Não salvou: ${er.message}`, 'error'); }
    _praId = ''; await _carregarPeriodo(); return showToast('Salvo ✓', 'success'); }
  const rq = e.target.closest('[data-cf-res]');
  if (rq) { rq.disabled = true; try { _marcas = await MP.salvarMarca(rq.dataset.cfRes, { res: rq.dataset.res }); } catch (er) { rq.disabled = false; return showToast(`Não salvou: ${er.message}`, 'error'); }
    _pintarLista(); showToast('Anotado ✓', 'success'); return; }
  if (e.target.closest('[data-cf-uber-hist]')) { _uberHistAberto = !_uberHistAberto; _pintarLista(); return; }
  if (e.target.closest('[data-cf-uber-ainda]')) { _uberAdiar(); _pintarLista(); showToast('Beleza, o card fica aqui até cair 👍', 'success'); return; }
  const us = e.target.closest('[data-cf-uber-sobra]');
  if (us && _uberSobra) {
    const u = _uberSobra;
    if (us.dataset.cfUberSobra === 'dinheiro') {
      us.disabled = true;
      try { await salvarTransacao({ tipo: 'transf', data: u.hoje, valor: u.sobra, conta: PU.CONTA_UBER, destino: 'Dinheiro', descricao: 'Corridas pagas na mão', detalhe: `Semana ${_ddmmU(u.ini)} a ${_ddmmU(u.fim)}` }); }
      catch (er) { us.disabled = false; return showToast(`Não salvou: ${er.message}`, 'error'); }
      showToast(`${brl(u.sobra)} passados pro Dinheiro ✓`, 'success');
      _cacheMan = {};
    }
    _uberSobra = null; _uberBusca = null;
    _carregarPeriodo();
    return;
  }
  const cp = e.target.closest('[data-cf-campo]');
  if (cp) {
    const l = cp.nextElementSibling, abrir = l.hidden;
    _pop?.querySelectorAll('.cf-lista').forEach(x => { x.hidden = true; x.previousElementSibling?.classList.remove('aberto'); });
    l.hidden = !abrir; cp.classList.toggle('aberto', abrir);
    if (abrir) setTimeout(() => l.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 30);
    return;
  }
  const ch = e.target.closest('[data-cf-chip]');
  if (ch) { _escolher(ch.closest('[data-cf-chips]'), ch.dataset.cfChip); return; }
  const mo = e.target.closest('[data-cf-modal]');
  if (mo) {
    if (mo.classList.contains('active')) return;
    // Troca a modalidade levando o que já foi digitado
    const f = _pop?.querySelector('.cf-form'), pre = f ? { descricao: f.descricao.value, detalhe: f.detalhe.value, data: f.data.value } : {};
    const v = f ? _num(f.valor.value) : 0; if (v) pre.valor = v;
    _abrirForm(mo.dataset.cfModal, null, pre);
    return;
  }
  const novo = e.target.closest('[data-cf-novo]');
  if (novo) { _abrirForm(novo.dataset.cfNovo); return; }
  const vd = e.target.closest('[data-cf-vende]');
  if (vd) {
    const f = vd.closest('form'), pre = { valor: _num(f.valor.value) || undefined, data: f.data.value, conta: _valorOnde(new FormData(f), 'conta') || undefined };
    _fecharForm(true); await new Promise(ok => setTimeout(ok, 120));
    (await import('./renda-ui.js')).abrirVendas(vd.dataset.fonte, pre);
    return;
  }
  const cc = e.target.closest('[data-cf-cancelar]');
  if (cc) { _fecharForm(!!cc.closest('.cf-form-pe')); return; }
  const sa = e.target.closest('[data-cf-saldo]');
  if (sa) { _saldoAberto = sa.dataset.cfSaldo; _pintarLista(); _ov.querySelector('.cf-saldo-form input')?.focus(); return; }
  const db = e.target.closest('[data-cf-dobra]');
  if (db) {
    const k = db.dataset.cfDobra, corpo = db.nextElementSibling, abrir = corpo.hidden;
    corpo.hidden = !abrir; db.setAttribute('aria-expanded', abrir);
    db.querySelector('.cf-setas').innerHTML = _setas(abrir);
    try { localStorage.setItem('falcon_cf_dobra_' + k, abrir ? '1' : '0'); } catch (_) {}
    // Fechou o cofrinho: larga o que estava aberto dentro dele, senão ele reabre sozinho
    if (!abrir && k.startsWith('cofre:')) {
      const n = k.slice(6);
      if (_saldoAberto === k) _saldoAberto = ''; if (_planoAberto === n) _planoAberto = ''; if (_excluindo === n) _excluindo = ''; if (_nomeando === n) _nomeando = ''; if (_rendeAberto === n) _rendeAberto = ''; if (_juntando?.nome === n) _juntando = null; if (_hist?.nome === n) _hist = null;
      _pintarLista();
    }
    return;
  }
  if (e.target.closest('[data-cf-saldo-x]')) { _saldoAberto = ''; _pintarLista(); return; }
  if (await _cliqueIdentidade(e) || await _cliqueRende(e)) return;
  const ex = e.target.closest('[data-cf-excluir]');
  if (ex) { _excluindo = ex.dataset.cfExcluir; _pintarLista(); return; }
  if (e.target.closest('[data-cf-excluir-x]')) { _excluindo = ''; _pintarLista(); return; }
  const exs = e.target.closest('[data-cf-excluir-sim]'), vc = e.target.closest('[data-cf-voltar-cofre]');
  if (exs || vc) {
    const nome = exs ? exs.dataset.cfExcluirSim : vc.dataset.cfVoltarCofre, planos = Object.keys(_planos());
    (exs || vc).disabled = true;
    try { await _mudarOculto(nome, !!exs); }
    catch (er) { (exs || vc).disabled = false; showToast(`Não salvou: ${er.message}`, 'error'); return; }
    try { await PC.acertarLembretes(nome, exs ? null : _planos()[_planoDe(nome)] || null, undefined, [nome, ...planos]); }
    catch (_) { showToast(`${exs ? 'Cofrinho excluído' : 'Cofrinho de volta'}, mas os lembretes do Ritual não mudaram.`, 'error'); return; }
    showToast(exs ? 'Cofrinho excluído ✓' : 'Cofrinho de volta ✓', 'success');
    if (_ov && vc) _carregarPeriodo();   // meta de volta pode precisar de meses mais antigos
    return;
  }
  const plt = e.target.closest('[data-cf-plano-tirar]');
  if (plt) { try { const nome = plt.dataset.cfPlanoTirar;
    if (!await confirmModal({ title: 'Tirar essa meta?', message: 'Os lembretes dela que ainda não foram feitos saem do Ritual. O dinheiro e o que já foi registrado não mudam.', confirmText: 'Tirar', chainedFlow: true })) return;
    await _salvarPlano(nome, null); _planoAberto = ''; _pintarLista(); await PC.acertarLembretes(nome, null, undefined, [nome, ...Object.keys(_planos())]); showToast('Meta tirada.', 'success'); } catch (er) { showToast(er.message, 'error'); } return; }
  const sm = e.target.closest('[data-cf-sem-meta]');
  if (sm) {
    sm.disabled = true;
    try { _rx = await MP.mexerDados(d => _marcarSemMeta(d, sm.dataset.cfSemMeta, true)); _planoAberto = ''; _pintarLista(); showToast('Sem meta por enquanto ✓', 'success'); }
    catch (er) { sm.disabled = false; showToast(`Não salvou: ${er.message}`, 'error'); }
    return;
  }
  if (e.target.closest('[data-cf-plano-x]')) { _planoAberto = ''; _pintarLista(); return; }
  const pl = e.target.closest('[data-cf-plano]');
  if (pl) { if (_planoAberto === pl.dataset.cfPlano) { _planoAberto = ''; _pintarLista(); } else _abrirPlano(pl.dataset.cfPlano); return; }
  const hm = e.target.closest('[data-cf-hist-mais]');
  if (hm) { _abrirHist(hm.dataset.cfHistMais, true); return; }
  const hs = e.target.closest('[data-cf-hist]');
  if (hs) { if (_hist?.nome === hs.dataset.cfHist) { _hist = null; _pintarLista(); } else _abrirHist(hs.dataset.cfHist); return; }
  const gd = e.target.closest('[data-cf-guardei]');
  if (gd) {
    const nome = gd.dataset.cfGuardei, p = _planoReal(nome);
    const s = p && PC.situacao(p, PC.guardadoNoCofre(_j.todos, nome, p.ini), diaISO(new Date()));
    _abrirForm('transf', null, { descricao: `Guardei: ${nome}`, destino: 'cofre:' + nome, valor: s?.proxima?.valor });
    return;
  }
  if (e.target.closest('[data-cf-lim-novo]')) { _limAberto = '__novo'; _pintarLista(); return; }
  if (e.target.closest('[data-cf-lim-x]')) { _limAberto = ''; _pintarLista(); return; }
  const la = e.target.closest('[data-cf-lim-alvo]');
  if (la) { const f = la.closest('form'); f.alvo.value = la.dataset.cfLimAlvo; f.alvo_txt.value = ''; f.alvo.dataset.rotulo = la.dataset.rotulo; f.querySelectorAll('[data-cf-lim-alvo]').forEach(x => x.classList.toggle('active', x === la)); f.valor.focus(); return; }
  const lt = e.target.closest('[data-cf-lim-tirar]');
  if (lt) { try { await _salvarLimite(lt.dataset.cfLimTirar, null); _limAberto = ''; _pintarLista(); showToast('Limite tirado.', 'success'); } catch (er) { showToast(er.message, 'error'); } return; }
  const lm = e.target.closest('[data-cf-lim]');
  if (lm) { _limAberto = lm.dataset.cfLim; _pintarLista(); return; }
  if (e.target.closest('[data-cf-conta-nova]')) { _saldoAberto = '__nova'; _pintarLista(); _ov.querySelector('.cf-saldo-form [name=conta]')?.focus(); return; }
  const bc = e.target.closest('[data-cf-banco]');
  if (bc) { const f = bc.closest('form'); f.conta.value = bc.dataset.cfBanco; f.querySelectorAll('[data-cf-banco]').forEach(x => x.classList.toggle('active', x === bc)); f.valor.focus(); return; }
  const st = e.target.closest('[data-cf-saldo-tirar]');
  if (st) {
    try { await _salvarSaldo(st.dataset.cfSaldoTirar, null); _saldoAberto = ''; _sal = _calcSaldos(_j.todos); _pintarLista(); showToast('Pronto.', 'success'); }
    catch (er) { showToast(`Não salvou: ${er.message}`, 'error'); }
    return;
  }
  const mx = e.target.closest('[data-cf-mexer]');
  if (mx && !e.target.closest('select, label, button, a, input, form')) {
    const id = mx.dataset.cfMexer;
    if (_mexidos.has(id)) _mexidos.delete(id); else _mexidos.add(id);
    _pintarLista(); return;
  }
  const un = e.target.closest('[data-cf-uber-novo]');
  if (un) { _uberEd = 'novo:' + un.dataset.cfUberNovo; _pintarLista(); _focarUber(); return; }
  const ue = e.target.closest('[data-cf-uber-editar]');
  if (ue) { _uberEd = ue.dataset.cfUberEditar; _pintarLista(); _focarUber(); return; }
  if (e.target.closest('[data-cf-uber-fechar]')) { _uberEd = null; _pintarLista(); return; }
  const ed = e.target.closest('[data-cf-editar]');
  if (ed) { const t = (_j?.itens || []).find(i => i.manual?.id === ed.dataset.cfEditar)?.manual; if (t) _abrirForm(t.tipo, t, null, ed.closest('.mp-item')); return; }
  const ap = e.target.closest('[data-cf-apagar]');
  if (ap) {
    const t = (_j?.itens || []).find(i => i.manual?.id === ap.dataset.cfApagar)?.manual || _uberTxs.find(x => x.id === ap.dataset.cfApagar); if (!t) return;
    const ok = await confirmModal({ title: 'Apagar essa transação?', message: `${t.descricao} · ${brl(t.valor)} · ${_dataBr(t.data)}. Não dá pra desfazer.`, confirmText: 'Sim, apagar', cancelText: 'Não', danger: true });
    if (!ok) return;
    try { await apagarTransacao(t.id); if (ap.closest('#cf-pop')) _fecharForm(true); _cacheMan = {}; _uberBusca = null; showToast('Apagada.', 'success'); _recarregarNegocio(); _carregarPeriodo(); }
    catch (er) { showToast(`Não apagou: ${er.message}`, 'error'); }
    return;
  }
  const esq = e.target.closest('[data-mp-esquecer]');
  if (esq) {
    const i = _item(esq.dataset.mpEsquecer); if (!i) return;
    esq.disabled = true;
    try { _padroes = await _salvarPadrao(_chavePadrao(i), null); } catch (er) { esq.disabled = false; return showToast(`Não salvou: ${er.message}`, 'error'); }
    showToast('Esquecido.', 'success'); _carregarPeriodo();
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
  const ax = e.target.closest('[data-cf-aviso-x]');
  if (ax) { try { localStorage.setItem(K_AVISOS, JSON.stringify([..._avisosLidos(), ax.dataset.cfAvisoX].slice(-60))); } catch (_) {} ax.closest('.cf-graf-mais').remove(); return; }
  if (e.target.closest('[data-mp-desc]')) {
    const ok = await confirmModal({ title: 'Tem certeza que quer desconectar?', message: 'O Falcon para de ver o que entra e sai da sua conta do Mercado Pago, e as rifas com Mercado Pago param de confirmar sozinhas. O que você registrou na mão continua aqui. Dá pra conectar de novo depois.', confirmText: 'Sim, desconectar', cancelText: 'Não, manter conectado', danger: true });
    if (!ok) return;
    try { await MP.desconectarMp(); _conectado = false; _cacheMp = {}; showToast('Mercado Pago desconectado.', 'success'); _carregarPeriodo(); }
    catch (er) { showToast(er.message, 'error'); }
  }
}
const _item = id => (_j?.itens || []).find(i => i.id === id);
const _recarregarNegocio = () => negocioManual().then(l => { _negAporte = l; }).catch(() => {});

// Nome do gasto que já tem regra: a categoria vem sozinha
function _digitou(e) {
  const aj = e.target.closest('[data-cf-de]'); if (aj && e.target.name.startsWith('valor')) _contaAjuste(aj);
  if (e.target.name === 'descricao') _mostrarNomes(e.target.closest('form'), true);
  // (28/12, Élton) Corrida particular: já vem "Vou receber" na segunda seguinte (junto com a Uber); dá pra mudar
  if (e.target.name === 'descricao' && /particular/i.test(e.target.value)) {
    const q = _caixa(e.target.closest('form'), 'quando');
    if (q && !q.dataset.mexeu && q.querySelector('input').value !== 'vai') _escolher(q, 'vai', false);
  }
  const f = e.target.closest('.cf-form-gasto'); if (!f || e.target.name !== 'descricao') return;
  const r = _regras[MP.chaveDesc(e.target.value)];
  if (!r || ![..._catsGasto(), 'negocio'].includes(r) || [_caixa(f, 'categoria'), _caixa(f, 'tipo_neg'), _caixa(f, 'natureza')].some(b => b?.dataset.mexeu)) return;
  if (MP.DO_NEGOCIO.includes(r)) { if (!_caixa(f, 'natureza')) return; _escolher(_caixa(f, 'natureza'), 'negocio', false); _escolher(_caixa(f, 'tipo_neg'), r, false); }
  else { _escolher(_caixa(f, 'natureza'), 'pessoal', false); _escolher(_caixa(f, 'categoria'), r, false); }
}

async function _mudou(e) {
  if (e.target.matches?.('[data-cf-prints]')) return _lerPrints(e.target);
  // (17/12, Élton) Cofre: "Devolução de aporte" abre o campo de qual negócio; "Do meu dinheiro" tira a marca
  const dt = e.target.closest('[data-cf-devtipo]');
  if (dt) {
    const id = dt.dataset.cfDevtipo; _mexidos.add(id);
    if (dt.value === 'dev') { _devPend.add(id); _pintarLista(); return; }
    _devPend.delete(id);
    if (_marcas[id]?.fonte) { _marcas = await MP.salvarMarca(id, { fonte: '', valor: '', data: '' }); showToast('Marcação tirada.', 'success'); }
    _pintarLista(); return;
  }
  // Movimentos do Mercado Pago
  const sel = e.target.closest('[data-mp-marca], [data-mp-cat], [data-mp-neg], [data-mp-ref], [data-mp-de]'); if (!sel) return;
  const v = sel.value;
  sel.disabled = true;
  _mexidos.add(sel.dataset.mpMarca || sel.dataset.mpCat || sel.dataset.mpNeg || sel.dataset.mpRef || sel.dataset.mpDe);
  try {
    if (sel.dataset.mpDe) {
      const it = _item(sel.dataset.mpDe);
      _marcas = await MP.salvarMarca(sel.dataset.mpDe, { de: v, fonte: MP.SO_TRANSF });
      if (it?.banco) { const d = await MP.mexerDados(d => { const b = { ...(d.mp_bancos || {}) }; if (v) b[it.banco] = v; else delete b[it.banco]; d.mp_bancos = b; }); _bancos = d.mp_bancos || {}; }
      showToast(v ? `Veio do ${_nomeConta(v)} ✓` : 'Marcação tirada.', 'success');
      _carregarPeriodo(); return;   // o saldo da conta de onde saiu muda
    }
    if (sel.dataset.mpNeg) {
      _marcas = await MP.salvarMarca(sel.dataset.mpNeg, { neg: v });
      showToast(v ? 'Negócio anotado ✓' : 'Marcação tirada.', 'success');
    } else if (sel.matches('[data-mp-ref]')) {
      _marcas = await MP.salvarMarca(sel.dataset.mpRef, { ref: v });
      showToast(v ? 'Conta na semana passada ✓' : 'Conta no dia que caiu ✓', 'success');
      _carregarPeriodo(); return;   // pode ter mudado de semana
    } else if (sel.dataset.mpMarca) {
      const i = _item(sel.dataset.mpMarca), dev = v.startsWith(MP.DEVOLUCAO);
      // (12/12, Élton) Pix recebido de um negócio que vende: abre o registro da venda (ele marca o Pix ao salvar)
      if (v && i?.tipo === 'entrada' && !dev && v !== MP.SO_TRANSF) {
        const R = await import('./renda.js');
        const fontes = (await R.lerFontes().catch(() => [])).filter(f => `${f.icone || '💼'} ${f.nome}` === v);
        const [fid] = fontes.length ? await _quemVende(R, fontes) : [];
        if (fid) { sel.value = ''; sel.disabled = false; _mexidos.delete(i.id); _abrirVenda(fontes.find(f => f.id === fid), i); return; }
      }
      _marcas = await MP.salvarMarca(sel.dataset.mpMarca, { fonte: v, valor: dev && i ? i.valor : '', data: dev && i ? diaISO(new Date(i.data)) : '' });
      showToast(v === MP.SO_TRANSF ? 'Marcado como transferência.' : dev ? 'Devolução anotada ✓' : v ? 'Renda anotada ✓' : 'Marcação tirada.', 'success');
    } else {
      const i = _item(sel.dataset.mpCat);
      _marcas = await MP.salvarMarca(sel.dataset.mpCat, { cat: v, ...(i ? _fotoNegocio(i, v, _marcas[i.id]?.neg) : {}) });
      // Voltou pra "Escolher…" num que vinha da regra: tira a regra também
      if (!v && i?.descricao && _regras[MP.chaveDesc(i.descricao)]) _regras = await MP.salvarRegra(i.descricao, '');
      showToast(v ? `${MP.CATS[v]} ✓` : 'Marcação tirada.', 'success');
      _carregarPeriodo(); return;   // (14/12) refaz as contas: o Pix pode pagar algo já lançado
    }
    _pintarLista();
  } catch (er) { showToast(`Não salvou: ${er.message}`, 'error'); sel.disabled = false; }
}

async function _salvar(e) {
  if (await _salvarIdentidade(e) || await _salvarRende(e)) return;
  const fpr = e.target.closest('[data-cf-pra-form]');
  if (fpr) {
    e.preventDefault();
    const id = fpr.dataset.cfPraForm, pra = fpr.pra.value.trim();
    const mais = fpr.todas?.checked && pra ? [...fpr.closest('details').querySelectorAll('.cf-pra-bt')].map(b => b.dataset.cfPra).filter(x => !x.startsWith('ok|') && x !== id && !_marcas[x]?.pra) : [];
    fpr.querySelectorAll('button').forEach(b => { b.disabled = true; });
    try { _marcas = await MP.salvarMarcas([id, ...new Set(mais)], { pra, ...('naoConta' in fpr.dataset ? { foiConta: 'nao' } : {}) }); }
    catch (er) { fpr.querySelectorAll('button').forEach(b => { b.disabled = false; }); return showToast(`Não salvou: ${er.message}`, 'error'); }
    _praId = ''; await _carregarPeriodo(); return showToast('Salvo ✓', 'success');
  }
  const fn = e.target.closest('[data-cf-mp-nota]');
  if (fn) {
    e.preventDefault();
    const fd = new FormData(fn), id = fn.dataset.cfMpNota, nota = String(fd.get('nota') || '').trim(), nome = String(fd.get('nome') || '').trim();
    const faltam = fd.has('faltam') ? String(fd.get('faltam') || '').trim() : undefined;
    const i = _item(id);
    fn.querySelectorAll('button').forEach(b => { b.disabled = true; });
    try {
      const cat = i ? MP.catDe(i, _todas(), _regras).cat : '';
      // Marca de verdade (com o "o que foi" que veio do padrão, pra não perder se o padrão for esquecido)
      _marcas = await MP.salvarMarca(id, { nome, nota, ...(cat && !_marcas[id]?.cat ? { cat } : {}), ...(faltam !== undefined ? { faltam } : {}) });
      // (14/12, Élton) Gasto fixo se repete: salvar já memoriza (o próximo igual vem com nome e "o que foi")
      var memo = i?.tipo === 'gasto' && cat === 'fixo' && !!_chavePadrao(i);
      if (memo) _padroes = await _salvarPadrao(_chavePadrao(i), { cat, ...(nome ? { nome } : {}) });
    } catch (er) { fn.querySelectorAll('button').forEach(b => { b.disabled = false; }); return showToast(`Não salvou: ${er.message}`, 'error'); }
    _mexidos.delete(id);
    if (memo) { _virt = {}; _carregarPeriodo(); showToast('Memorizado: os próximos já vêm assim ✓', 'success'); }
    else { _pintarLista(); showToast('Salvo ✓', 'success'); }
    return;
  }
  const fv = e.target.closest('[data-cf-uber-valor]');
  if (fv) {
    e.preventDefault();
    const fdv = new FormData(fv), v = _num(fdv.get('valor')), chave = fv.dataset.cfUberValor, bancoEsc = String(fdv.get('banco') || '');
    if (!(v > 0)) return showToast('Diga quanto caiu', 'error');
    let t;
    if (chave.startsWith('novo:')) {
      const seg = chave.slice(5), [y, m, d] = seg.split('-').map(Number);
      t = { tipo: 'ganho', data: seg, valor: v, conta: bancoEsc || _bancoUber(_uber), categoria: 'Uber', descricao: `Uber ${_ddmmU(diaISO(new Date(y, m - 1, d - 7)))} a ${_ddmmU(diaISO(new Date(y, m - 1, d - 1)))}` };
    } else {
      const ant = _uberTxs.find(x => x.id === chave); if (!ant) return;
      t = { ...ant, valor: v, ...(bancoEsc ? (ant.tipo === 'transf' ? { destino: bancoEsc } : { conta: bancoEsc }) : {}) };
    }
    fv.querySelector('[type="submit"]').disabled = true;
    try { await salvarTransacao(t); }
    catch (er) { fv.querySelector('[type="submit"]').disabled = false; return showToast(`Não salvou: ${er.message}`, 'error'); }
    _uberEd = null; _uberBusca = null; _cacheMan = {};
    showToast('Salvo ✓', 'success'); _recarregarNegocio(); _carregarPeriodo();
    return;
  }
  const fu = e.target.closest('[data-cf-uber-salvar]');
  if (fu && _uber?.pergunta) {
    e.preventDefault();
    const fd = new FormData(fu), v = _num(fd.get('valor')), banco = _uber.banco || String(fd.get('banco') || '');
    if (!(v > 0)) return showToast('Diga quanto caiu', 'error');
    if (!banco) return showToast('Diga em qual conta caiu', 'error');
    const u = _uber, semana = `Semana ${_ddmmU(u.ini)} a ${_ddmmU(u.fim)}`;
    fu.querySelector('[type="submit"]').disabled = true;
    try { await salvarTransacao({ tipo: 'transf', data: u.hoje, valor: v, conta: PU.CONTA_UBER, destino: banco, descricao: 'Pagamento da Uber', detalhe: semana }); }
    catch (er) { fu.querySelector('[type="submit"]').disabled = false; return showToast(`Não salvou: ${er.message}`, 'error'); }
    const sobra = Math.round((u.pendente - v) * 100) / 100;
    _uber = null; _uberBusca = null; _cacheMan = {};
    if (u.pendente && sobra > 0.5) _uberSobra = { ...u, valor: v, sobra };
    showToast(u.pendente && sobra < -0.5 ? `Registrado ✓ Caíram ${brl(-sobra)} a mais do que as corridas lançadas: vê se faltou algum dia.` : 'Pagamento da Uber registrado ✓', 'success');
    _carregarPeriodo();
    return;
  }
  const fp = e.target.closest('[data-cf-plano-salvar]');
  if (fp) {
    e.preventDefault();
    const { p, erro, buscar, livre, ja, semMeta } = _lerPlano(fp);
    if (erro || buscar) return showToast(erro || 'Buscando os depósitos. Tente salvar de novo em instantes.', 'error');
    const alvo = fp.dataset.cfPlanoSalvar, novo = alvo === NOVO_PLANO, nome = novo ? fp.nome.value.replace(/\s+/g, ' ').trim() : alvo;
    if (!nome) return showToast('Diga pra que é o cofrinho', 'error');
    if (novo && !semMeta && MP.ehCofreDeConta(nome)) return showToast('Nome com "Dia" é de conta do mês: crie sem meta, ou tire o "Dia"', 'error');
    if (novo && (semMeta ? _cofres().some(n => PC.normal(n) === PC.normal(nome)) : _planoDe(nome) || _metaLivre(nome))) return showToast(semMeta ? 'Já existe um cofrinho com esse nome' : 'Já existe uma meta com esse nome', 'error');
    const bt = fp.querySelector('[type="submit"]'); bt.disabled = true;
    const antes = novo ? null : _saldoDe(nome), tem = /\d/.test(fp.ja.value) ? _num(fp.ja.value) : null;
    try {
      // O "já tem" é o saldo do cofrinho: mudou, fica anotado como ajuste. Vazio = não informado, nunca zero.
      if (tem !== null && (antes === null ? !(novo && Object.keys(_saldos).some(c => PC.normal(c) === PC.normal('cofre:' + nome))) : Math.abs(tem - antes) > 0.005)) await _salvarSaldo('cofre:' + nome, tem);
      await _salvarPlano(nome, p || null, livre || null);
    } catch (er) { bt.disabled = false; return showToast(`Não salvou: ${er.message}`, 'error'); }
    _planoAberto = '';
    if (novo) try { localStorage.setItem('falcon_cf_dobra_cofre:' + nome, '1'); } catch (_) {}
    const feito = semMeta ? 'Cofrinho criado ✓' : 'Meta salva ✓';
    try { await PC.acertarLembretes(nome, p || null, undefined, Object.keys(_planos())); showToast(feito, 'success'); } catch (_) { showToast(`${feito.slice(0, -2)}, mas os lembretes do Ritual não mudaram. Toque nela e salve de novo.`, 'error'); }
    if (_ov) { _pintarLista(); _carregarPeriodo(); }
    return;
  }
  const fl = e.target.closest('[data-cf-lim-salvar]');
  if (fl) {
    e.preventDefault();
    const fd = new FormData(fl), valor = _num(fd.get('valor')), id0 = fl.dataset.cfLimSalvar;
    if (!(valor > 0)) return showToast('Diga até quanto', 'error');
    let campos = { valor };
    if (id0 === '__novo') {
      const txt = String(fd.get('alvo_txt') || '').trim(), alvo = txt ? 'nome:' + txt : String(fd.get('alvo') || '');
      if (!alvo) return showToast('Escolha pra quê é o limite', 'error');
      const [tp, v] = [alvo.slice(0, alvo.indexOf(':')), alvo.slice(alvo.indexOf(':') + 1)];
      campos = tp === 'cat' ? { cat: v, rotulo: fl.alvo.dataset.rotulo || MP.CATS[v] || v, valor } : { nome: _semAcento(v), rotulo: v, valor };
    }
    try { await _salvarLimite(id0 === '__novo' ? 'l' + Date.now().toString(36) : id0, campos); _limAberto = ''; _pintarLista(); showToast('Limite salvo ✓', 'success'); }
    catch (er) { showToast(`Não salvou: ${er.message}`, 'error'); }
    return;
  }
  // Informar saldo de uma conta
  const fs = e.target.closest('[data-cf-saldo-salvar]');
  if (fs) {
    e.preventDefault();
    const v = _num(new FormData(fs).get('valor'));
    let conta = fs.dataset.cfSaldoSalvar;
    if (conta === '__nova') {
      const nome = String(new FormData(fs).get('conta') || '').trim().replace(/\s+/g, ' ');
      if (!nome) return showToast('Diga o nome da conta', 'error');
      conta = _contasSaldo().find(c => c.toLowerCase() === nome.toLowerCase()) || nome;
    }
    try { await _salvarSaldo(conta, v, fs.motivo?.value); _saldoAberto = ''; _sal = _calcSaldos(_j.todos); _pintarLista(); showToast('Saldo anotado ✓', 'success'); }
    catch (er) { showToast(`Não salvou: ${er.message}`, 'error'); }
    return;
  }
  const f = e.target.closest('[data-cf-salvar]'); if (!f) return;
  e.preventDefault();
  const tipo = f.dataset.cfSalvar, fd = new FormData(f);
  // Gasto do negócio: a categoria é reinvestimento (conta do negócio) ou aporte
  const doNeg = tipo === 'gasto' && fd.get('natureza') === 'negocio';
  const categoria = tipo === 'ganho' ? (fd.get('natureza') === 'negocio' ? String(fd.get('categoria_neg') || '') : _valorOnde(fd, 'categoria')) : doNeg ? String(fd.get('tipo_neg') || '') : String(fd.get('categoria') || '');
  const t = {
    id: _form?.t?.id, tipo, descricao: fd.get('descricao'), detalhe: fd.get('detalhe'), valor: _num(fd.get('valor')), data: fd.get('data'),
    conta: _valorOnde(fd, 'conta'), destino: tipo === 'transf' ? _valorOnde(fd, 'destino') : null, categoria,
    negocio: doNeg ? (String(fd.get('negocio') || '') || (_negocios.length === 1 ? _negocios[0].id : '')) : null,
    recebe_em: tipo === 'ganho' && fd.get('quando') === 'vai' ? String(fd.get('recebe_em') || '') : null,
  };
  if (t.recebe_em === '') return showToast('Diga em que dia o dinheiro cai na conta', 'error');
  if (tipo === 'ganho' && !t.categoria) return showToast('Diga de qual renda é', 'error');
  if (doNeg && !t.negocio) return showToast('Escolha de qual negócio é', 'error');
  if (doNeg && !t.categoria) return showToast('Diga se é reinvestimento ou aporte', 'error');
  if (tipo !== 'transf' && !t.conta) return showToast(tipo === 'gasto' ? 'Diga com o que pagou' : 'Diga onde recebeu', 'error');
  if (tipo === 'transf' && (!t.conta || !t.destino)) return showToast('Diga de onde saiu e pra onde foi', 'error');
  const bt = f.querySelector('[type="submit"]'); bt.disabled = true;
  try {
    const salva = await salvarTransacao(t);
    try { if (salva?.id) await _marcarRepete({ ...t, ...salva }, !!f.repete?.checked && !_viaMp(t.conta)); } catch (er) { console.warn('[cf] repete', er); }
    if (tipo !== 'transf' && t.conta) localStorage.setItem('falcon_cf_conta_' + tipo, t.conta);
    const novo = !t.id;
    _fecharForm(true); _cacheMan = {}; _uberBusca = null;
    // (12/12) O nome entra na hora no histórico (não espera a busca no banco)
    if (t.descricao && !/^venda:/i.test(t.descricao)) {
      const ns = { ...(_usadas.nomes || {}) }, k = t.descricao.trim().toLowerCase();
      const doNeg = tipo === 'gasto' && MP.DO_NEGOCIO.includes(t.categoria);
      const novoN = tipo === 'gasto' ? { n: t.descricao.trim(), cat: doNeg ? '' : (t.categoria || '') } : tipo === 'ganho' ? { n: t.descricao.trim(), renda: t.categoria || '' } : { n: t.descricao.trim() };
      ns[tipo] = [novoN, ...(ns[tipo] || []).filter(x => x.n.toLowerCase() !== k)];
      _usadas = { ..._usadas, nomes: ns };
    }
    contasUsadas().then(u => { _usadas = u; }).catch(() => {});
    _recarregarNegocio();
    if (tipo === 'ganho' && t.categoria && !_rendas.includes(t.categoria)) _rendas = [..._rendas, t.categoria];
    showToast(`${novo ? 'Registrado' : 'Salvo'} ✓`, 'success');
    // Data fora do período que está na tela: vai pro período dela
    if (t.data < _p.ini || t.data > _p.fim) _p = periodo(_p.tipo, t.data);
    _carregarPeriodo();
  } catch (er) { showToast(er.message, 'error'); bt.disabled = false; }
}
