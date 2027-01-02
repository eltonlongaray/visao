// ═══════════════════════════════════════════════════════════════
// mp-conexao.js — 🔗 Mercado Pago no Financeiro (Élton, 04/12/2026)
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1: CONEXÃO (está conectado? conectar, desconectar) — mesma conexão da Rifa
// BLOCO 2: MOVIMENTOS, MARCAS E REGRAS (via Edge Function quick-service; marcas no fin_raiox)
// BLOCO 3: TELA → foi pro Controle financeiro (controle-financeiro.js, Élton 09/12: uma tela só)
// ─────────────────────────────────────────────────────────────
// Decisão do Élton: o Mercado Pago é o "banco central" da pessoa: os cofres ficam lá e o
// dinheiro das outras contas vai pra lá. O Falcon só LÊ (nunca move dinheiro).
// Custo zero pro usuário: a leitura não tem taxa.
// ═══════════════════════════════════════════════════════════════
import { supabase } from './config-supabase.js';
import { showToast, confirmModal } from './aviso-tela.js';
import { trapModalBack } from './modal-voltar.js';
import { valorEfetivo } from './entradas.js';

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

// (12/12) Pix enviado pra outro banco: vem do relatório de liberações do MP (atrasa umas horas).
// Pede relatório novo no máximo de 2 em 2 horas.
export async function lerSaidas() {
  const K = 'falcon_mp_rel_pedido';
  let pedir = true;
  try { pedir = Date.now() - Number(localStorage.getItem(K) || 0) > 2 * 3600e3; } catch (_) {}
  const j = await _chamar('saidas', { pedir });
  if (j.pedido) try { localStorage.setItem(K, String(Date.now())); } catch (_) {}
  // (02/01, Élton) Pedido há menos de 30 min e ainda sem relatório mais novo = o Mercado Pago está gerando
  let em = 0; try { em = Number(localStorage.getItem(K) || 0); } catch (_) {}
  j.gerando = !!em && Date.now() - em < 30 * 60e3 && !(Date.parse(j.gerado || '') >= em - 60e3);
  return j;
}

// Cofrinho de CONTA (ex.: "Internet Casa - Dia 10"): guardar e usar pra pagar é o normal.
// Reserva/objetivo: o saldo do período (guardou − resgatou) importa.
// (02/01/2027) Mudou o apelido no Falcon? O tipo continua o de antes: _tipoFixo = { [nome]: é de conta? }
let _tipoFixo = {};
export const ehNomeDeConta = nome => /\bdia\s*\d/i.test(String(nome || ''));
export const tiposDosCofres = m => { _tipoFixo = m; };
export const ehCofreDeConta = nome => _tipoFixo[String(nome || '')] ?? ehNomeDeConta(nome);

// O que saiu, classificado (Élton, 09/12): aporte = cofre ou negócio; investimento = mercado financeiro
export const CATS = { fixo: '📌 Gasto fixo', variavel: '🛍️ Gasto variável', divida: '💳 Dívida e parcela', cofre: '🐷 Aporte no cofre', negocio: '💼 Aporte no negócio', investimento: '📈 Investimento', conta_negocio: '🏢 Gasto do negócio', trabalho: '⛽ Gasolina e custo do trabalho', ja_lancado: '✅ Pagamento de algo já lançado' };
// Negócio (Élton, 09/12): APORTE = dinheiro teu (guardado, salário CLT) que vai pro negócio crescer → não é gasto
// teu, é dinheiro que o negócio te deve. CONTA DO NEGÓCIO = conta paga com dinheiro do negócio → fica fora do
// teu resultado e entra no financeiro do negócio. Os dois guardam valor/data na marca, pra tela do negócio somar.
export const DO_NEGOCIO = ['negocio', 'conta_negocio'];
export const DEVOLUCAO = '__dev:';   // marca.fonte de um Pix que é o negócio te devolvendo o aporte
export const chaveDesc = d => String(d || '').trim().toLowerCase().replace(/\s+/g, ' ');
// Categoria do movimento: a marca dele; senão, a regra pela descrição
export function catDe(i, marcas = {}, regras = {}) {
  if (marcas[i.id]?.cat) return { cat: marcas[i.id].cat, regra: false };
  const r = i.descricao ? regras[chaveDesc(i.descricao)] : '';
  return { cat: r || '', regra: !!r };
}

// Tudo fica em fin_raiox.dados: mp_marcas = { [id]: { fonte?, cat? } } · mp_regras = { [descrição]: cat }
export async function mexerDados(fn) {
  const { lerRaioX, salvarRaioX } = await import('./raio-x.js');
  const d = (await lerRaioX()) || {};
  fn(d);
  await salvarRaioX(d);
  return d;
}
export async function lerDadosFin() {
  const { lerRaioX } = await import('./raio-x.js');
  const d = (await lerRaioX()) || {};
  return { marcas: d.mp_marcas || {}, regras: d.mp_regras || {} };
}
export const salvarMarca = (id, campos) => salvarMarcas([id], campos);
export async function salvarMarcas(ids, campos) {
  const d = await mexerDados(d => {
    const m = { ...(d.mp_marcas || {}) };
    for (const id of ids) {
      const novo = { ...(m[id] || {}), ...campos };
      Object.keys(novo).forEach(k => { if (!novo[k]) delete novo[k]; });
      if (Object.keys(novo).length) m[id] = novo; else delete m[id];
    }
    d.mp_marcas = m;
  });
  return d.mp_marcas;
}
export async function salvarRegra(desc, cat) {
  const d = await mexerDados(d => {
    const r = { ...(d.mp_regras || {}) };
    if (cat) r[chaveDesc(desc)] = cat; else delete r[chaveDesc(desc)];
    d.mp_regras = r;
  });
  return d.mp_regras;
}
// Opções de "de qual renda": fontes de renda (Negócios) + rendas do Raio-X, sem repetir
export async function lerNegocios() {
  try { const { lerFontes } = await import('./renda.js'); return (await lerFontes()).map(f => ({ id: f.id, nome: `${f.icone || '💼'} ${f.nome}` })); }
  catch { return []; }
}
export async function opcoesRenda() {
  const nomes = new Map();
  try { const { lerFontes } = await import('./renda.js'); (await lerFontes()).forEach(f => nomes.set(String(f.nome).toLowerCase(), `${f.icone || '💼'} ${f.nome}`)); } catch {}
  try { const { lerRaioX } = await import('./raio-x.js'); ((await lerRaioX())?.rendas || []).forEach(r => { const n = String(r.nome || '').trim(); if (n && !nomes.has(n.toLowerCase())) nomes.set(n.toLowerCase(), `💵 ${n}`); }); } catch {}
  return [...nomes.values()];
}

export const METODO = { bank_transfer: '⚡ Pix', account_money: '💙 Saldo MP', credit_card: '💳 Crédito', debit_card: '💳 Débito', ticket: '🧾 Boleto', prepaid_card: '💳 Pré-pago' };
export const STATUS = { approved: '', pending: '⏳ pendente', in_process: '⏳ em análise', rejected: '✖ recusado', cancelled: '✖ cancelado', refunded: '↩ devolvido', charged_back: '↩ contestado' };
export const SO_TRANSF = '__transf';
// Pix mandado pra alguém = saiu da conta; o resto (cartão, boleto, saldo) = pagou pelo MP
export const ehSaiu = i => i.tipo === 'gasto' && i.metodo === 'bank_transfer';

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
    saiu: soma(ehSaiu), pagou: soma(i => i.tipo === 'gasto' && !ehSaiu(i)),
    renda: rendaItens.reduce((s, i) => s + valorEfetivo(i, marcas), 0), dinheiro, gasMao, devolvido: soma(ehDev), porCat, taxas, cofres,
    guardou: reservas.reduce((s, c) => s + c.guardou, 0), resgatou: reservas.reduce((s, c) => s + c.resgatou, 0),
    // Cofre de CONTA (Élton, 09/12): separar já é o gasto; pagar com o dinheiro dele não conta de novo
    separado: deConta.reduce((s, c) => s + c.guardou, 0), usado: deConta.reduce((s, c) => s + c.resgatou, 0),
  };
}

// === BLOCO 3: TELA ===
// A tela do Mercado Pago virou o Controle financeiro: tudo junto, por modalidade (Élton, 09/12)
export async function abrirMercadoPago() {
  return (await import('./controle-financeiro.js')).abrirControle();
}

// === TESTE DO EXTRATO (12/12, Élton) — abrir o app com ?teste=extrato ===
// Vê se o relatório de liberações do Mercado Pago traz as saídas (Pix pra outro banco). Só leitura.
export async function testeExtrato() {
  const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = '<div class="modal rd-modal"><div class="modal-title">🧪 Teste das saídas do Mercado Pago</div><div class="tx-corpo fi-secao-sub">Perguntando ao Mercado Pago…</div><div class="modal-actions"><button class="btn-secondary" data-x type="button">Fechar</button><button class="btn-primary" data-de-novo type="button">Ver de novo</button></div></div>';
  document.body.appendChild(ov);
  const fechar = trapModalBack(() => ov.remove());
  const corpo = ov.querySelector('.tx-corpo');
  const rodar = async () => {
    corpo.textContent = 'Perguntando ao Mercado Pago…';
    try {
      const j = await _chamar('extrato_teste');
      const extra = `<div style="opacity:.6;font-size:.75rem;margin-top:10px;word-break:break-word">${e(JSON.stringify({ ...j, saidas: undefined, colunas: undefined }))}</div>`;
      if (j.connected === false) corpo.innerHTML = 'O Mercado Pago não está conectado.';
      else if (j.etapa === 'pedido') corpo.innerHTML = (j.status >= 200 && j.status < 300 ? '✅ Pedi o relatório ao Mercado Pago. Espera uns 2 minutos e toca em <b>Ver de novo</b>.' : '⚠️ O Mercado Pago não aceitou o pedido do relatório.') + extra;
      else if (j.etapa === 'gerando') corpo.innerHTML = '⏳ O Mercado Pago ainda está gerando o relatório. Espera mais um pouco e toca em <b>Ver de novo</b>.' + extra;
      else if (j.etapa === 'pronto') corpo.innerHTML = `✅ Relatório chegou (${j.linhas} linhas). Saídas encontradas: <b>${(j.saidas || []).length}</b>
        <div style="margin-top:8px">${(j.saidas || []).map(s => `<div>${e(String(s.data).slice(8, 10) + '/' + String(s.data).slice(5, 7))} · ${e(s.tipo || '?')}${s.tags ? ' · ' + e(s.tags) : ''} · <b>R$ ${Number(s.valor).toFixed(2).replace('.', ',')}</b></div>`).join('') || 'Nenhuma saída no relatório.'}</div>` + extra;
      else corpo.innerHTML = `⚠️ Deu erro na etapa "${e(j.etapa || '?')}".` + extra;
    } catch (er) { corpo.textContent = `⚠️ ${er.message}`; }
  };
  ov.querySelector('[data-x]').onclick = () => fechar();
  ov.querySelector('[data-de-novo]').onclick = rodar;
  rodar();
}
