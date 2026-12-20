// ═══════════════════════════════════════════════════════════════
// raio-x.js — 🩻 Raio-X do mês (Organização Financeira › Controle financeiro › aba Raio-X) — Élton, 04/12/2026
// 09/12: o Raio-X é o que a pessoa ACHA que gasta (estimativa), não o plano. Vira aba do Controle, e cada
// grupo de gastos do controle mostra estimado × real. Os itens dele viram atalhos prontos no registrar.
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1: CONTAS (quanto ganha, quanto gasta, o que sobra e o que fazer)
// BLOCO 2: BANCO (tabela fin_raiox, uma linha por pessoa)
// BLOCO 3: TELA (resultado no topo + renda, contas fixas, variáveis, dívidas, investimentos e objetivos)
// 12/12: + 📈 Investimentos (valor por mês: sai da sobra mas o dinheiro continua dela, não é gasto)
//        + 🎯 Objetivos (modelos prontos; valor total e prazo opcionais; o Falcon calcula quanto guardar por mês)
// ─────────────────────────────────────────────────────────────
// Ideia do Élton (da planilha dele): antes de tudo, botar TODOS os gastos e dívidas do mês
// pra saber de cara se gasta mais do que ganha, se está empatada ou se sobra, e quanto
// precisa ganhar a mais pra sobrar pros objetivos.
// Regras combinadas: reserva = 6 meses de gastos (autônoma: 12, mas 6 já é ótimo começo);
// contas fixas: quem recebe por dia/semana separa 1/4 por semana; quinzena, metade em cada;
// mês (salário), tudo no dia do pagamento. Salário + negócio: o salário paga as fixas.
// ═══════════════════════════════════════════════════════════════
import { supabase } from './config-supabase.js';
import { showToast } from './aviso-tela.js';
import { trapModalBack } from './modal-voltar.js';

// === BLOCO 1: CONTAS ===
export const SEMANAS_MES = 4.33;
export const POR = { mes: 'por mês', quinzena: 'por quinzena', semana: 'por semana', dia: 'por dia' };
export const TIPOS_RENDA = { salario: '💼 Salário', negocio: '🚀 Negócio', app: '📱 Aplicativo', outro: '➕ Outro' };
// (14/12, Élton) Fontes de renda de aplicativo: quem escolhe aqui vê o fechamento da semana (ex.: card da Uber)
export const APPS_RENDA = [['🚗', 'Uber'], ['🚕', '99'], ['🛵', 'iFood'], ['📦', 'Rappi'], ['🚚', 'Lalamove'], ['🏍️', 'Loggi']];
const _semAc = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
// Trabalha com esse app? (renda no Raio-X com o nome dele)
export function temApp(d, nome) { return (d?.rendas || []).some(r => _semAc(r.nome) === _semAc(nome)); }
// (20/12, Élton) Caixinha "Trabalho com aplicativo de motorista ou entrega": desmarcada, gasolina do trabalho
// e Uber não aparecem nas transações nem nos registros. Quem nunca mexeu: vale ter um app nas rendas.
export function usaApp(d) {
  if (typeof d?.trabalha_app === 'boolean') return d.trabalha_app;
  return (d?.rendas || []).some(r => r.tipo === 'app') || APPS_RENDA.some(([, n]) => temApp(d, n));
}

// "1.234,56" / "1234.56" / "R$ 80" → número
export function valor(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  let s = String(v || '').replace(/[^\d,.-]/g, '');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}
export const brl = n => (n < 0 ? '-' : '') + 'R$ ' + Math.abs(Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function rendaMensal(r) {
  const v = valor(r.valor);
  if (r.por === 'dia') return v * (Number(r.dias) || 5) * SEMANAS_MES;
  if (r.por === 'semana') return v * SEMANAS_MES;
  if (r.por === 'quinzena') return v * 2;
  return v;
}

export function resumo(d = {}) {
  const rendas = (d.rendas || []).filter(r => valor(r.valor) > 0);
  const renda = rendas.reduce((t, r) => t + rendaMensal(r), 0);
  const fixos = (d.fixos || []).reduce((t, x) => t + valor(x.valor), 0);
  const variaveis = (d.variaveis || []).reduce((t, x) => t + valor(x.valor), 0);
  const dividasMes = (d.dividas || []).reduce((t, x) => t + valor(x.parcela), 0);
  const dividaTotal = (d.dividas || []).reduce((t, x) => t + valor(x.parcela) * (Number(x.faltam) || 0), 0);
  const gastos = fixos + variaveis + dividasMes;
  const saldo = renda - gastos;
  const status = !renda && !gastos ? 'vazio' : saldo < 0 ? 'vermelho' : saldo < renda * 0.05 ? 'amarelo' : 'verde';
  // O app define o ideal (20% do que ganha) e vai mostrando onde ela está. Ela guarda em reais, quanto puder.
  // Pra sobrar o ideal: renda >= gastos / (1 - 20%)
  const meta = META_IDEAL;
  const faltaMeta = Math.max(0, gastos / (1 - meta / 100) - renda);
  const guardarMes = renda * meta / 100;
  const pctSobra = renda > 0 ? Math.max(0, saldo / renda * 100) : 0;
  const ticket = valor(d.ticket);
  const clientesSemana = ticket > 0 && faltaMeta > 0 ? Math.ceil(faltaMeta / ticket / SEMANAS_MES) : 0;
  const autonoma = rendas.some(r => r.tipo === 'negocio' || r.tipo === 'app' || r.por === 'dia' || r.por === 'semana');
  const salario = rendas.filter(r => r.tipo === 'salario').reduce((t, r) => t + rendaMensal(r), 0);
  const recebeSemana = rendas.some(r => r.por === 'dia' || r.por === 'semana');
  const recebeQuinzena = rendas.some(r => r.por === 'quinzena');
  // Investimento não é gasto (o dinheiro continua dela), mas sai da sobra todo mês
  const investimentos = (d.investimentos || []).reduce((t, x) => t + valor(x.valor), 0);
  const objetivosMes = (d.objetivos || []).reduce((t, o) => t + guardarPorMes(o), 0);
  const livre = saldo - investimentos - objetivosMes;
  return { investimentos, objetivosMes, livre, renda, fixos, variaveis, dividasMes, dividaTotal, gastos, saldo, status, meta, faltaMeta, guardarMes, pctSobra, ticket, clientesSemana,
    autonoma, salario, recebeSemana, recebeQuinzena, reserva6: gastos * 6, reserva12: gastos * 12 };
}

// Objetivo: com valor total e prazo (meses), quanto guardar por mês
export function guardarPorMes(o) {
  const t = valor(o.total), m = Number(o.meses) || 0;
  return t > 0 && m > 0 ? t / m : 0;
}
export const MODELOS_OBJ = [
  ['🛟', 'Reserva financeira'], ['📦', 'Mudar de casa'], ['🔑', 'Alugar uma casa'], ['🏡', 'Comprar uma casa'],
  ['🚗', 'Comprar um carro'], ['✈️', 'Fazer uma viagem'], ['📱', 'Comprar um celular'], ['📈', 'Investir'],
];

export const META_IDEAL = 20;   // % do que ganha; quem define é o app, não a pessoa

// Conselho das contas fixas conforme o jeito de receber
export function conselhoFixas(r) {
  if (!r.fixos) return '';
  if (r.salario >= r.fixos && r.salario < r.renda) return `Seu salário cobre as contas fixas: no dia do pagamento, separe <b>${brl(r.fixos)}</b> antes de gastar. O que o negócio der vai pros seus objetivos.`;
  if (r.recebeSemana) return `Divida cada conta fixa em 4: separe <b>${brl(r.fixos / 4)}</b> por semana até o vencimento.`;
  if (r.recebeQuinzena) return `Separe <b>${brl(r.fixos / 2)}</b> a cada quinzena pras contas fixas.`;
  return `No dia do pagamento, separe <b>${brl(r.fixos)}</b> pras contas fixas antes de gastar.`;
}

// === BLOCO 2: BANCO ===
let _uid = null;
async function _usuario() {
  if (_uid) return _uid;
  const { data } = await supabase.auth.getSession();
  _uid = data?.session?.user?.id || null;
  return _uid;
}
export async function lerRaioX() {
  const uid = await _usuario(); if (!uid) throw new Error('Sessão expirada');
  const { data, error } = await supabase.from('fin_raiox').select('dados').eq('user_id', uid).maybeSingle();
  if (error) throw new Error(/fin_raiox/.test(error.message) ? 'Falta rodar o SQL do Raio-X (sql/fin-raiox.sql)' : error.message);
  return data?.dados || null;
}
export async function salvarRaioX(dados) {
  const uid = await _usuario(); if (!uid) throw new Error('Sessão expirada');
  const { error } = await supabase.from('fin_raiox').upsert({ user_id: uid, dados, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

// === BLOCO 3: TELA ===
const _esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const _id = () => Math.random().toString(36).slice(2, 9);
const _pct = n => (Math.round(n * 10) / 10).toLocaleString('pt-BR') + '%';
const SVG_VOLTAR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M11 19l-7-7 7-7"/></svg>';

// Primeira vez: nomes sugeridos (valor vazio não conta)
const INICIAL = () => ({
  rendas: [{ id: _id(), nome: '', valor: '', por: 'mes', dias: 5, tipo: 'negocio' }],
  fixos: ['Aluguel', 'Luz', 'Água', 'Internet', 'Celular'].map(nome => ({ id: _id(), nome, valor: '', dia: '' })),
  variaveis: ['Mercado', 'Transporte', 'Lazer (saidinhas, passeios, shows, parques)', 'Lanches e delivery', 'Farmácia'].map(nome => ({ id: _id(), nome, valor: '' })),
  dividas: [],
  investimentos: [],
  objetivos: [],
  ticket: '',
});

let _d = null, _timer = null, _ov = null, _aoFechar = null;

export async function abrirRaioX({ aoFechar } = {}) {
  _aoFechar = aoFechar || null;
  if (document.getElementById('raiox-ov')) return;
  _ov = document.createElement('div');
  _ov.className = 'modal-overlay'; _ov.id = 'raiox-ov';
  _ov.innerHTML = `<div class="modal ag-modal"><div class="ag-corpo">
    <div class="ag-header">
      <button class="fr-voltar" data-rx-voltar type="button" aria-label="Voltar">${SVG_VOLTAR}</button>
      <div class="ag-title">🩻 Raio-X do mês</div>
      <span class="rx-salvo" id="rx-salvo"></span>
    </div>
    <div class="ag-scroll" id="rx-scroll"><div class="ag-load">Carregando…</div></div>
  </div></div>`;
  document.body.appendChild(_ov);
  trapModalBack(async () => { _ov?.remove(); _ov = null; await _salvarJa(); const f = _aoFechar; _aoFechar = null; f?.(); });
  _ov.querySelector('[data-rx-voltar]').addEventListener('click', () => history.back());
  try { _d = (await lerRaioX()) || INICIAL(); }
  catch (e) { _ov.querySelector('#rx-scroll').innerHTML = `<div class="ag-erro">Não deu pra abrir o Raio-X.<br><small>${_esc(e.message)}</small></div>`; return; }
  for (const k of ['rendas', 'fixos', 'variaveis', 'dividas', 'investimentos', 'objetivos']) _d[k] = (_d[k] || []).map(x => ({ id: x.id || _id(), ...x }));
  _desenhar();
}

function _desenhar() {
  const box = _ov?.querySelector('#rx-scroll'); if (!box) return;
  box.innerHTML = `
    <div class="rx-intro">Bota aqui <b>tudo</b> o que você ganha e gasta num mês, até as dívidas. Assim você vê de cara se gasta mais do que ganha e quanto precisa pra sobrar pros seus objetivos.<br><small>É uma estimativa: conforme você registrar os gastos do dia a dia, o Falcon ajusta com o valor real.</small></div>
    <div id="rx-resultado">${_resultadoHtml()}</div>
    ${_secao('rendas', '💵 O que você ganha', 'A média de cada renda: salário, o que o negócio te paga, bicos… do jeito que você recebe. O que entra de verdade você vê no 📊 Controle financeiro.', '＋ Outra renda', _chipsApps())}
    ${_secao('fixos', '🏠 Contas fixas', 'O que vem todo mês: aluguel, luz, internet, escola, plano de saúde…', '＋ Outra conta fixa')}
    ${_secao('variaveis', '🛒 Gastos que variam', 'Uma média por mês. Se não sabe, chuta: dá pra ajustar depois.', '＋ Outro gasto')}
    ${_secao('dividas', '💳 Dívidas e parcelas', 'Cartão parcelado, empréstimo, financiamento… quanto paga por mês e quantas parcelas faltam.', '＋ Dívida ou parcela')}
    ${_secao('investimentos', '📈 Investimentos', 'Quanto você põe por mês no mercado financeiro: Tesouro, CDB, ações, previdência… Não é gasto (o dinheiro continua seu), mas sai da sobra.', '＋ Investimento')}
    ${_secaoObjetivos()}
    <section class="rx-sec">
      <div class="rx-sec-tit">🧾 Quanto você cobra por cliente?</div>
      <div class="rx-sec-sub">Opcional. Serve pra mostrar quantos clientes a mais por semana resolvem a conta.</div>
      <div class="rx-linha"><input class="rx-valor rx-ticket" data-ticket inputmode="decimal" placeholder="R$ 0,00" value="${_esc(_d.ticket || '')}" aria-label="Valor médio por cliente"></div>
    </section>`;
  _ligar(box);
}

function _secao(k, tit, sub, mais, extra = '') {
  const itens = _d[k] || [];
  return `<section class="rx-sec rx-sec-${k}">
    <div class="rx-sec-tit">${tit}</div><div class="rx-sec-sub">${sub}</div>${extra}
    ${itens.map(x => _linhaHtml(k, x)).join('')}
    <button class="rx-mais" data-mais="${k}" type="button">${mais}</button>
  </section>`;
}

// Trabalha com aplicativo? Um toque e a renda entra (por semana, tipo Aplicativo)
function _chipsApps() {
  const caixa = `<label class="rx-app-check"><input type="checkbox" data-app-check ${usaApp(_d) ? 'checked' : ''}><span>🚗 Trabalho com aplicativo de motorista ou entrega<small>Marque pra ver a gasolina do trabalho e o pagamento da Uber nas transações e nos registros.</small></span></label>`;
  if (!usaApp(_d)) return caixa;
  const chips = APPS_RENDA.filter(([, n]) => !temApp(_d, n))
    .map(([e, n]) => `<button class="rx-obj-chip" data-app-renda="${_esc(n)}" type="button">${e} ${_esc(n)}</button>`).join('');
  return caixa + (chips ? `<div class="rx-sec-sub rx-apps-tit">📱 Toque no seu aplicativo:</div><div class="rx-obj-chips rx-apps">${chips}</div>` : '');
}

function _secaoObjetivos() {
  const usados = new Set((_d.objetivos || []).map(o => (o.nome || '').trim().toLowerCase()));
  const chips = MODELOS_OBJ.filter(([, n]) => !usados.has(n.toLowerCase()))
    .map(([e, n]) => `<button class="rx-obj-chip" data-obj-modelo="${_esc(n)}" type="button">${e} ${_esc(n)}</button>`).join('');
  return `<section class="rx-sec rx-sec-objetivos">
    <div class="rx-sec-tit">🎯 Objetivos</div>
    <div class="rx-sec-sub">O que você quer conquistar? Toque num modelo ou crie o seu. Se souber o valor total e em quantos meses quer chegar lá, o Falcon calcula quanto guardar por mês. Não sabe o valor? Deixa em branco e pesquisa depois.</div>
    ${chips ? `<div class="rx-obj-chips">${chips}</div>` : ''}
    ${(_d.objetivos || []).map(o => _linhaHtml('objetivos', o)).join('')}
    <button class="rx-mais" data-mais="objetivos" type="button">＋ Outro objetivo</button>
  </section>`;
}

// O que aparece embaixo de cada objetivo
function _calcObj(o) {
  const t = valor(o.total), m = Number(o.meses) || 0;
  if (!t) return '🔎 Pesquise o valor e volte aqui pra pôr.';
  if (m > 0) return `💰 Guardar <b>${brl(t / m)}</b> por mês.`;
  const r = resumo(_d), sobra = r.livre + guardarPorMes(o);
  if (sobra > 0) { const n = Math.ceil(t / sobra); return `Com a sua sobra de ${brl(sobra)} por mês, você chega lá em <b>${n} ${n === 1 ? 'mês' : 'meses'}</b>.`; }
  return 'Diga em quantos meses quer chegar lá pra ver quanto guardar.';
}

function _linhaHtml(k, x) {
  if (k === 'objetivos') return `<div class="rx-item" data-k="${k}" data-id="${x.id}">
      <div class="rx-linha"><input class="rx-nome" data-campo="nome" value="${_esc(x.nome)}" placeholder="Ex.: curso, moto, casamento" maxlength="80" aria-label="Nome do objetivo">
        <button class="rx-x" data-tirar type="button" aria-label="Tirar">✕</button></div>
      <div class="rx-linha">
        <input class="rx-valor" data-campo="total" inputmode="decimal" placeholder="Valor total (opcional)" value="${_esc(x.total)}" aria-label="Valor total">
        <label class="rx-dias">em <input class="rx-num" data-campo="meses" type="number" min="1" max="600" value="${_esc(x.meses ?? '')}" placeholder="–"> meses</label>
      </div>
      <div class="rx-equiv rx-obj-calc">${_calcObj(x)}</div>
    </div>`;
  const nome = `<input class="rx-nome" data-campo="nome" value="${_esc(x.nome)}" placeholder="${k === 'rendas' ? 'Ex.: salário, atendimentos' : k === 'dividas' ? 'Ex.: cartão, empréstimo' : k === 'investimentos' ? 'Ex.: Tesouro, CDB, ações' : 'Nome'}" maxlength="80" aria-label="Nome">`;
  const x_ = `<button class="rx-x" data-tirar type="button" aria-label="Tirar">✕</button>`;
  if (k === 'rendas') return `<div class="rx-item" data-k="${k}" data-id="${x.id}">
      <div class="rx-linha">${nome}${x_}</div>
      <div class="rx-linha">
        <input class="rx-valor" data-campo="valor" inputmode="decimal" placeholder="R$ 0,00" value="${_esc(x.valor)}" aria-label="Valor">
        <select class="rx-sel" data-campo="por" aria-label="De quanto em quanto">${Object.entries(POR).map(([v, t]) => `<option value="${v}"${x.por === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
      </div>
      <div class="rx-linha">
        <select class="rx-sel" data-campo="tipo" aria-label="Tipo de renda">${Object.entries(TIPOS_RENDA).map(([v, t]) => `<option value="${v}"${x.tipo === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
        ${x.por === 'dia' ? `<label class="rx-dias"><input class="rx-num" data-campo="dias" type="number" min="1" max="7" value="${_esc(x.dias || 5)}"> dias por semana</label>` : ''}
      </div>
      ${valor(x.valor) && x.por !== 'mes' ? `<div class="rx-equiv">≈ ${brl(rendaMensal(x))} por mês</div>` : ''}
    </div>`;
  if (k === 'dividas') return `<div class="rx-item" data-k="${k}" data-id="${x.id}">
      <div class="rx-linha">${nome}${x_}</div>
      <div class="rx-linha">
        <input class="rx-valor" data-campo="parcela" inputmode="decimal" placeholder="Parcela R$ 0,00" value="${_esc(x.parcela)}" aria-label="Parcela por mês">
        <label class="rx-dias"><input class="rx-num" data-campo="faltam" type="number" min="0" max="600" value="${_esc(x.faltam ?? '')}" placeholder="0"> faltam</label>
      </div>
    </div>`;
  return `<div class="rx-item" data-k="${k}" data-id="${x.id}">
      <div class="rx-linha">${nome}
        <input class="rx-valor rx-valor-curto" data-campo="valor" inputmode="decimal" placeholder="R$ 0,00" value="${_esc(x.valor)}" aria-label="Valor por mês">
        ${x_}</div>
      ${k === 'fixos' ? `<label class="rx-dias rx-venc">Vence dia <input class="rx-num" data-campo="dia" type="number" min="1" max="31" value="${_esc(x.dia || '')}" placeholder="–"></label>` : ''}
    </div>`;
}

function _resultadoHtml() { return resultadoRaioX(_d); }
// Também usado na aba Raio-X do Controle financeiro
export function resultadoRaioX(d = {}) {
  const r = resumo(d);
  if (r.status === 'vazio') return '<div class="rx-res rx-res-vazio">Preencha o que você ganha e as suas contas aqui embaixo: o resultado aparece aqui na hora.</div>';
  const pct = v => r.renda ? Math.min(100, Math.max(0, v / Math.max(r.renda, r.gastos) * 100)) : 0;
  const cab = r.status === 'vermelho' ? `🔴 Você gasta <b>${brl(-r.saldo)}</b> a mais do que ganha por mês.`
    : r.status === 'amarelo' ? `🟡 Empate: sobra só <b>${brl(r.saldo)}</b> por mês, quase nada pros seus objetivos.`
    : `🟢 Sobram <b>${brl(r.saldo)}</b> por mês. É isso que vai pros seus cofres e objetivos.`;
  const linhas = [];
  if (r.faltaMeta > 0) linhas.push(`📈 Pra chegar nos ${r.meta}%, você precisa ganhar <b>${brl(r.faltaMeta)}</b> a mais por mês${r.clientesSemana ? ` (≈ <b>${r.clientesSemana} ${r.clientesSemana === 1 ? 'cliente' : 'clientes'} a mais por semana</b> cobrando ${brl(r.ticket)})` : ''}.`);
  const cf = conselhoFixas(r); if (cf) linhas.push(`🏠 ${cf}`);
  if (r.investimentos > 0) linhas.push(`📈 Você investe <b>${brl(r.investimentos)}</b> por mês. Não é gasto: o dinheiro continua seu, só está trabalhando por você.`);
  const objs = (d.objetivos || []).filter(o => (o.nome || '').trim());
  if (objs.length) {
    const semValor = objs.filter(o => !valor(o.total)).length;
    if (r.objetivosMes > 0) linhas.push(r.livre >= 0
      ? `🎯 Seus objetivos pedem <b>${brl(r.objetivosMes)}</b> por mês e cabem na sobra${r.livre > 0 ? `: ainda ficam <b>${brl(r.livre)}</b> livres` : ' certinho'}.`
      : `🎯 Seus objetivos pedem <b>${brl(r.objetivosMes)}</b> por mês, mas${r.investimentos > 0 ? ' depois dos investimentos' : ''} faltam <b>${brl(-r.livre)}</b>. Dá pra aumentar o prazo de algum, cortar gastos ou ganhar mais.`);
    if (semValor) linhas.push(`🔎 ${semValor === 1 ? 'Falta pesquisar o valor de 1 objetivo' : `Falta pesquisar o valor de ${semValor} objetivos`}.`);
  }
  if (r.dividaTotal > 0) linhas.push(`💳 Você ainda deve <b>${brl(r.dividaTotal)}</b> em parcelas (${brl(r.dividasMes)} por mês).`);
  if (r.gastos > 0) linhas.push(r.autonoma
    ? `🛟 Reserva financeira: o ideal pra quem empreende é <b>${brl(r.reserva12)}</b> (12 meses de gastos), mas <b>${brl(r.reserva6)}</b> (6 meses) já é um ótimo começo.`
    : `🛟 Reserva financeira ideal: <b>${brl(r.reserva6)}</b> (6 meses dos seus gastos).`);
  return `<div class="rx-res rx-res-${r.status}">
    <div class="rx-res-cab">${cab}</div>
    <div class="rx-nums">
      <div><small>Ganha</small><b>${brl(r.renda)}</b></div>
      <div><small>Gasta</small><b>${brl(r.gastos)}</b></div>
      <div><small>${r.saldo < 0 ? 'Falta' : 'Sobra'}</small><b>${brl(Math.abs(r.saldo))}</b></div>
    </div>
    <div class="rx-barra" aria-hidden="true">
      <i class="rx-b-fixos" style="width:${pct(r.fixos)}%"></i><i class="rx-b-var" style="width:${pct(r.variaveis)}%"></i><i class="rx-b-div" style="width:${pct(r.dividasMes)}%"></i>
    </div>
    <div class="rx-leg"><span><i class="rx-b-fixos"></i>Fixas ${brl(r.fixos)}</span><span><i class="rx-b-var"></i>Variáveis ${brl(r.variaveis)}</span><span><i class="rx-b-div"></i>Dívidas ${brl(r.dividasMes)}</span></div>
    ${r.renda > 0 ? `<div class="rx-ideal">
      <div class="rx-ideal-tit">🐷 Quanto sobra pra guardar: <b>${_pct(r.pctSobra)}</b> do que você ganha · o ideal é <b>${r.meta}%</b> (${brl(r.guardarMes)} por mês)</div>
      <div class="rx-ideal-barra" role="img" aria-label="${_pct(r.pctSobra)} de ${r.meta}%"><i style="width:${Math.min(100, r.pctSobra / r.meta * 100)}%"></i><span class="rx-ideal-marca"></span></div>
      <div class="rx-ideal-sub">${r.pctSobra >= r.meta ? '✅ Você já está no ideal. O que passar disso acelera seus objetivos.' : r.pctSobra > 0 ? `Faltam <b>${_pct(r.meta - r.pctSobra)}</b> pra chegar no ideal: cortando ${brl(r.guardarMes - r.saldo)} de gastos por mês ou ganhando mais (veja abaixo). Comece guardando o que der, mesmo que sejam R$ 10: o hábito vem primeiro.` : 'Hoje não sobra nada. Primeiro passo: fazer sobrar, mesmo que seja pouco.'}</div>
    </div>` : ''}
    ${linhas.map(l => `<div class="rx-dica">${l}</div>`).join('')}
  </div>`;
}

function _ligar(box) {
  if (box.dataset.ligado) return;   // o #rx-scroll fica; só o conteúdo é redesenhado
  box.dataset.ligado = '1';
  box.addEventListener('input', (e) => {
    const t = e.target;
    if (t.matches('[data-ticket]')) { _d.ticket = t.value; return _mudou(); }
    const it = t.closest('.rx-item'); if (!it || !t.dataset.campo) return;
    const x = (_d[it.dataset.k] || []).find(y => y.id === it.dataset.id); if (!x) return;
    x[t.dataset.campo] = t.value;
    _mudou();
  });
  // Mudou o "por dia/semana…": redesenha a linha (aparece "dias por semana" e o ≈ por mês)
  box.addEventListener('change', (e) => {
    const t = e.target;
    if (t.matches('[data-app-check]')) { _d.trabalha_app = t.checked; _desenharMantendoScroll(); return _mudou(); }
    if (t.tagName !== 'SELECT' || !t.dataset.campo) return;
    const it = t.closest('.rx-item'); const x = it && (_d[it.dataset.k] || []).find(y => y.id === it.dataset.id);
    if (x) x[t.dataset.campo] = t.value;
    if (t.dataset.campo === 'por') _desenharMantendoScroll();
    _mudou();
  });
  box.addEventListener('click', (e) => {
    const mais = e.target.closest('[data-mais]');
    if (mais) {
      const k = mais.dataset.mais;
      (_d[k] = _d[k] || []).push(k === 'objetivos' ? { id: _id(), nome: '', total: '', meses: '' } : k === 'rendas' ? { id: _id(), nome: '', valor: '', por: 'mes', dias: 5, tipo: 'negocio' } : k === 'dividas' ? { id: _id(), nome: '', parcela: '', faltam: '' } : { id: _id(), nome: '', valor: '', dia: '' });
      _desenharMantendoScroll();
      const ult = _ov.querySelectorAll(`.rx-item[data-k="${k}"]`); ult[ult.length - 1]?.querySelector('.rx-nome')?.focus();
      return _mudou();
    }
    const app = e.target.closest('[data-app-renda]');
    if (app) {
      // Tira a linha vazia do começo, se ainda estiver em branco
      _d.rendas = (_d.rendas || []).filter(r => r.nome || r.valor);
      _d.rendas.push({ id: _id(), nome: app.dataset.appRenda, valor: '', por: 'semana', dias: 5, tipo: 'app' });
      _desenharMantendoScroll();
      const ult = _ov.querySelectorAll('.rx-item[data-k="rendas"]'); ult[ult.length - 1]?.querySelector('[data-campo="valor"]')?.focus();
      return _mudou();
    }
    const mod = e.target.closest('[data-obj-modelo]');
    if (mod) {
      const nome = mod.dataset.objModelo, r = resumo(_d);
      // Reserva: já sugere 6 meses dos gastos
      const total = nome === 'Reserva financeira' && r.gastos > 0 ? (Math.round(r.reserva6 * 100) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '';
      (_d.objetivos = _d.objetivos || []).push({ id: _id(), nome, total, meses: '' });
      _desenharMantendoScroll();
      const ult = _ov.querySelectorAll('.rx-item[data-k="objetivos"]'); ult[ult.length - 1]?.querySelector('[data-campo="total"]')?.focus();
      return _mudou();
    }
    const x = e.target.closest('[data-tirar]');
    if (x) {
      const it = x.closest('.rx-item');
      _d[it.dataset.k] = _d[it.dataset.k].filter(y => y.id !== it.dataset.id);
      _desenharMantendoScroll();
      _mudou();
    }
  });
}

function _desenharMantendoScroll() {
  const sc = _ov?.querySelector('#rx-scroll'); const top = sc?.scrollTop || 0;
  _desenhar(); if (sc) sc.scrollTop = top;
}

function _mudou() {
  const res = _ov?.querySelector('#rx-resultado'); if (res) res.innerHTML = _resultadoHtml();
  // o "≈ por mês" de cada renda acompanha o valor
  _ov?.querySelectorAll('.rx-item[data-k="rendas"]').forEach(it => {
    const x = _d.rendas.find(y => y.id === it.dataset.id); if (!x) return;
    let eq = it.querySelector('.rx-equiv');
    const txt = valor(x.valor) && x.por !== 'mes' ? `≈ ${brl(rendaMensal(x))} por mês` : '';
    if (txt && !eq) { eq = document.createElement('div'); eq.className = 'rx-equiv'; it.appendChild(eq); }
    if (eq) { eq.textContent = txt; eq.hidden = !txt; }
  });
  _ov?.querySelectorAll('.rx-item[data-k="objetivos"]').forEach(it => {
    const o = (_d.objetivos || []).find(y => y.id === it.dataset.id), c = it.querySelector('.rx-obj-calc');
    if (o && c) c.innerHTML = _calcObj(o);
  });
  _marca('…');
  clearTimeout(_timer); _timer = setTimeout(_salvarJa, 900);
}

async function _salvarJa() {
  if (!_timer || !_d) return;
  clearTimeout(_timer); _timer = null;
  // Junta com o que está no banco: as marcas, regras e saldos do Controle podem ter mudado enquanto isso
  try {
    const atual = (await lerRaioX()) || {};
    const { rendas, fixos, variaveis, dividas, investimentos, objetivos, ticket, trabalha_app } = _d;
    await salvarRaioX({ ...atual, rendas, fixos, variaveis, dividas, investimentos, objetivos, ticket, ...(typeof trabalha_app === 'boolean' ? { trabalha_app } : {}) });
    _marca('Salvo ✓');
  }
  catch (e) { _marca(''); showToast(`Não salvou: ${e.message}`, 'error'); }
}
const _marca = t => { const m = document.getElementById('rx-salvo'); if (m) m.textContent = t; };
