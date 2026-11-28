// ═══════════════════════════════════════════════════════════════
// FALCON · "💬 Responder no Instagram" (Agenda) — Élton, 28/11/2026, caso Larissa (Y35)
// Quem chega pelo anúncio quer conversar: a 1ª resposta já leva o preço e 2 horários
// livres de verdade. NÃO precisa de cliente cadastrada: nome (opcional) → situação →
// texto pronto e editável → COPIAR (cola no Direct; não abre WhatsApp).
// • Sequência 1️⃣ → 2️⃣ (1 dia depois) → 3️⃣ ultimato (1 dia depois da 2ª), com
//   "enviada em"; a 3ª só aparece depois da 2ª. Situações avulsas.
// • Horários oferecidos ficam reservados 2 dias (não vão pra outra pessoa).
// • "Salvar como cliente": nome + @instagram (WhatsApp opcional) → vira cliente.
// Textos APROVADOS pelo Élton (larissa-marca/campanha-black-friday/mensagens-direct.md).
// Tabela: direct_conversas (sql/direct-instagram.sql). Preço/prazo: promo.js.
// ═══════════════════════════════════════════════════════════════

// === BLOCO 1: IMPORTS ===
import { supabase } from './config-supabase.js';
import { auth } from './autenticacao.js';
import { getSlotsOcupados, estaOcupado } from './agenda.js';
import { _oferecidos, marcarOferecidos } from './mensagens-prontas.js';
import { promoAtiva, precoAtual, ultimoDiaPromo, dataCurta } from './promo.js';
import { showToast, confirmModal } from './aviso-tela.js';
import { trapModalBack } from './modal-voltar.js';

// === BLOCO 2: TEXTOS APROVADOS (por profissional) ===
// {nome} opcional · {horário 1} {horário 2} · {horário} · {preço} · {fim da promo}
// [[ … ]] = trecho que só aparece com a promoção valendo
const MODELOS = {
  Y35: {
    servico: 'sblack90',   // Sessão especial (90 min)
    sequencia: [
      { k: '1', rot: '1️⃣ Primeiro contato', quando: 'agora', txt:
`Oi, {nome}! 🤍 A Sessão especial é uma massagem de 90 minutos com *3 práticas pra soltar o corpo* (drenagem, relaxante e terapêutica) e *uma prática final pra despertar a alma*. Sai por *{preço}*[[ até {fim da promo} (e tu pode usar em até 30 dias)]].
Tenho estes dois horários livres:
👉 {horário 1}
👉 {horário 2}
Qual fica melhor pra ti? Se nenhum bater, me fala que eu vejo um horário especial no sábado 🤍` },
      { k: '2', rot: '2️⃣ Não respondeu', quando: '1 dia depois', txt:
`Oi, {nome}! 🤍 Passando só pra saber se ficou alguma dúvida. Ainda tenho {horário 1} ou {horário 2} separados pra ti. Algum desses fica bom?` },
      { k: '3', rot: '3️⃣ Ultimato', quando: '1 dia depois da 2ª', txt:
`{nome}, vou liberar hoje os horários que separei pra ti, porque tem mais gente pedindo 🤍 Se ainda quiser a tua sessão, me responde até as 20h que eu seguro pra ti. Se não for o momento agora, tudo bem, é só me chamar quando quiser!` },
    ],
    situacoes: [
      { k: 'caro', rot: '💰 Achou caro', txt:
`Entendo, {nome} 🤍 São 90 minutos só pra ti: 3 práticas pra soltar o corpo e uma final pra despertar a alma. Dá pra pagar no Pix ou no cartão. E se preferir algo mais curto, tenho a relaxante de 50 minutos por R$ 150. Quer que eu te mande os horários de alguma delas?` },
      { k: 'pacote', rot: '📦 Pergunta de pacote', txt:
`Tenho sim, {nome}! 🤍 Pra quem quer cuidar do corpo com constância e não só quando dói. Me conta: o que mais te incomoda hoje? Assim te digo qual pacote faz mais sentido pra ti.` },
      { k: 'horario', rot: '🕔 Horário não bate', txt:
`Sem problema, {nome}! Me fala qual dia e período ficam melhor pra ti que eu vejo um horário especial, inclusive no sábado 🤍` },
      { k: 'ultimo', rot: '⏳ Último dia da promo', soUltimoDia: true, txt:
`{nome}, hoje é o último dia da Sessão especial por {preço} 🤍 Ainda tenho {horário 1} ou {horário 2}. Quer garantir a tua?` },
      { k: 'fechou', rot: '✅ Fechou o horário', escolheHorario: true, txt:
`Perfeito, {nome}! Fica reservado {horário} 🤍 Me passa teu nome completo e teu WhatsApp, que eu te mando a confirmação por lá.` },
    ],
  },
};
export const temDirect = cfg => !!MODELOS[cfg?.slug];

// === BLOCO 3: PREENCHER O TEXTO ===
const _esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const SEM = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const reais = v => 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: Number(v) % 1 ? 2 : 0, maximumFractionDigits: 2 });
const primeiro = n => String(n || '').trim().split(/\s+/)[0] || '';
const quandoTxt = ts => { const d = new Date(ts); return isNaN(d) ? '' : `${pad(d.getDate())}/${pad(d.getMonth() + 1)} às ${pad(d.getHours())}h${pad(d.getMinutes())}`; };

// Sem nome: tira ", {nome}" e "{nome}, " sem sobrar vírgula; 1ª letra maiúscula
export function preencher(txt, { nome = '', hs = [], horario = '', preco = '', fim = '', promo = false } = {}) {
  let t = String(txt);
  t = promo ? t.replace(/\[\[(.*?)\]\]/gs, '$1') : t.replace(/\[\[(.*?)\]\]/gs, '');
  const n = primeiro(nome);
  if (n) t = t.replace(/\{nome\}/g, n);
  else t = t.replace(/,\s*\{nome\}/g, '').replace(/\{nome\},\s*/g, '').replace(/\{nome\}\s*/g, '');
  t = t.replace(/\{horário 1\}/g, hs[0]?.txt || 'um horário essa semana')
    .replace(/\{horário 2\}/g, hs[1]?.txt || 'outro dia que fique bom pra ti')
    .replace(/\{horário\}/g, horario || hs[0]?.txt || 'o horário combinado')
    .replace(/\{preço\}/g, preco).replace(/\{fim da promo\}/g, fim);
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// === BLOCO 4: HORÁRIOS LIVRES DE VERDADE (do serviço da campanha) ===
// Dias diferentes, a partir de amanhã, duração do serviço + intervalo; pula o que
// já foi oferecido pra outra pessoa (aqui ou nas Mensagens prontas) nos últimos 2 dias.
// "17:00" → "17h" · "18:30" → "18h30"
const _hora = h => { const [hh, mm] = h.split(':'); return mm === '00' ? `${Number(hh)}h` : `${Number(hh)}h${mm}`; };
const toM = h => { const [a, b] = h.split(':').map(Number); return a * 60 + (b || 0); };
const _segISO = d => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return iso(x); };
function _horasDoDia(cfg, serv, d) {
  if (serv?.horarios) return (serv.horarios[String(d.getDay())] || []).slice().sort();   // horário próprio do serviço
  const wk = cfg.semanas && cfg.semanas[_segISO(d)];
  const base = wk != null ? wk : (cfg.disponibilidade || {});
  return (base[String(d.getDay())] || []).slice().sort();
}
async function horariosLivres(cfg, serv, conversaId, outras) {
  const ini = new Date(); ini.setHours(0, 0, 0, 0); ini.setDate(ini.getDate() + 1);
  const fim = new Date(ini); fim.setDate(fim.getDate() + 30);
  let ocup = new Map();
  try { ocup = await getSlotsOcupados(cfg.slug, iso(ini), iso(fim)); } catch { /* sem rede: só a grade */ }
  const DUR = serv?.duracaoMin || cfg.duracao_min || 60, INT = Number(cfg.intervalo_min) || 0;
  const agora = Date.now();
  const reservados = [
    ..._oferecidos(cfg.slug).filter(x => x.cli !== `direct:${conversaId}`),
    ...outras.filter(c => c.id !== conversaId && c.reservado_ate && new Date(c.reservado_ate).getTime() > agora).flatMap(c => c.horarios || []),
  ];
  const deOutra = (d0, h) => reservados.some(x => { const [dx, hx] = String(x.k).split(' '); if (dx !== d0) return false;
    const a = toM(hx), b = toM(h); return b < a + (x.dur || 60) + INT && a < b + DUR + INT; });
  const out = [];
  for (let d = new Date(ini); d <= fim && out.length < 2; d.setDate(d.getDate() + 1)) {
    const livres = _horasDoDia(cfg, serv, d).filter(h => !estaOcupado(ocup, iso(d), h, DUR, INT) && !deOutra(iso(d), h));
    if (livres[0]) out.push({ k: `${iso(d)} ${livres[0]}`, dur: DUR, txt: `${SEM[d.getDay()]} ${pad(d.getDate())}/${pad(d.getMonth() + 1)} às ${_hora(livres[0])}` });
  }
  return out;
}

// === BLOCO 5: DADOS (direct_conversas) ===
const _uid = () => auth.currentUser?.uid || null;
export async function listarConversas() {
  const { data, error } = await supabase.from('direct_conversas').select('*').order('atualizado_em', { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  return data || [];
}
async function salvarConversa(c) {
  const row = { nome: c.nome || null, instagram: c.instagram || null, contato: c.contato || null, enviadas: c.enviadas || {},
    horarios: c.horarios || [], reservado_ate: c.reservado_ate || null, salvo_cliente: !!c.salvo_cliente, atualizado_em: new Date().toISOString() };
  if (c.id) {
    const { data, error } = await supabase.from('direct_conversas').update(row).eq('id', c.id).select('*').single();
    if (error) throw new Error(error.message); return data;
  }
  const { data, error } = await supabase.from('direct_conversas').insert({ ...row, owner_id: _uid() }).select('*').single();
  if (error) throw new Error(error.message); return data;
}
async function apagarConversa(id) {
  const { error } = await supabase.from('direct_conversas').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
// Clientes vindas do Instagram (salvas): entram na lista de Clientes da Agenda
export async function clientesDoInstagram() {
  const { data, error } = await supabase.from('direct_conversas').select('*').eq('salvo_cliente', true);
  if (error) throw new Error(error.message);
  return data || [];
}

// === BLOCO 6: TELA ===
const _arroba = s => { const t = String(s || '').trim().replace(/^@+/, ''); return t ? '@' + t : ''; };
const _titulo = c => c.nome || _arroba(c.instagram) || `Sem nome · ${quandoTxt(c.created_at)}`;
// Próximo passo da sequência (pra lista): "2️⃣ hoje", "3️⃣ a partir de 30/11"…
function _proximo(c) {
  const e = c.enviadas || {}, dia = 86400000, hoje = new Date(); hoje.setHours(23, 59, 59, 999);
  const quando = ts => { const t = new Date(new Date(ts).getTime() + dia); return t <= hoje ? 'hoje' : `a partir de ${pad(t.getDate())}/${pad(t.getMonth() + 1)}`; };
  if (e.fechou) return '✅ Fechou';
  if (!e['1']) return '1️⃣ mandar o primeiro contato';
  if (!e['2']) return `2️⃣ Não respondeu: ${quando(e['1'])}`;
  if (!e['3']) return `3️⃣ Ultimato: ${quando(e['2'])}`;
  return 'Sequência completa';
}

// Fecha um popup e abre o próximo só DEPOIS que o "voltar" do fechamento terminou
// (abrir na hora fazia o history.back() do antigo fechar o novo — trapModalBack).
function _trocar(close, abrir) {
  let foi = false;
  const vai = () => { if (foi) return; foi = true; window.removeEventListener('popstate', ouvir); setTimeout(abrir, 0); };
  const ouvir = () => vai();
  window.addEventListener('popstate', ouvir);
  close();
  setTimeout(vai, 400);
}

function _popup(titulo, corpoHtml, { voltar } = {}) {
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = `<div class="modal ag-fmodal"><div class="ag-fcorpo">
    <div class="dm-head">${voltar ? '<button type="button" class="dm-voltar" data-dm-voltar aria-label="Voltar">‹</button>' : ''}<div class="ag-fhead">${titulo}</div><button type="button" class="dm-x" data-dm-x aria-label="Fechar">✕</button></div>
    ${corpoHtml}
  </div></div>`;
  document.body.appendChild(ov);
  const close = trapModalBack(() => ov.remove());
  ov.addEventListener('click', e => { if (e.target === ov) close(); });
  ov.querySelector('[data-dm-x]').onclick = () => close();
  ov.querySelector('[data-dm-voltar]')?.addEventListener('click', () => { _trocar(close, voltar); });
  return { ov, close };
}

async function _copiar(texto) {
  try { await navigator.clipboard.writeText(texto); return true; }
  catch {
    const ta = document.createElement('textarea'); ta.value = texto; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* sem cópia */ }
    ta.remove(); return ok;
  }
}

// Abre a lista de conversas (ou uma nova direto, se ainda não houver nenhuma)
export async function abrirResponderInstagram(cfg, { aoMudarClientes } = {}) {
  const M = MODELOS[cfg?.slug]; if (!M) return;
  let lista = [];
  try { lista = await listarConversas(); } catch (e) { showToast('Não deu pra carregar: ' + e.message, 'error'); }
  const ativas = lista.filter(c => !c.salvo_cliente || !c.contato);
  const { ov, close } = _popup('💬 Responder no Instagram', `
    <div class="ag-serv-sub">Pra quem chegou pelo Direct. Escolhe a mensagem, confere o texto e toca em <b>Copiar</b> pra colar no Instagram.</div>
    <button type="button" class="btn-primary dm-nova" data-dm-nova>➕ Nova conversa</button>
    ${ativas.length ? `<div class="dm-sec">Conversas</div><div class="ag-cli-lista">${ativas.map(c => `
      <button type="button" class="ag-cli-row" data-dm-abrir="${_esc(c.id)}">
        <div class="ag-cli-row-info"><b>${_esc(_titulo(c))}</b><small>${_esc(_proximo(c))}${c.salvo_cliente ? ' · 👤 cliente' : ''}</small></div>
        <span class="ag-cli-row-ch">›</span></button>`).join('')}</div>` : ''}`);
  const reabrir = () => abrirResponderInstagram(cfg, { aoMudarClientes });
  ov.querySelector('[data-dm-nova]').onclick = () => { _trocar(close, () => _abrirConversa(cfg, M, {}, lista, reabrir, aoMudarClientes)); };
  ov.querySelectorAll('[data-dm-abrir]').forEach(b => b.onclick = () => {
    const c = lista.find(x => x.id === b.dataset.dmAbrir); if (!c) return;
    _trocar(close, () => _abrirConversa(cfg, M, c, lista, reabrir, aoMudarClientes));
  });
}

function _abrirConversa(cfg, M, conversa, lista, voltar, aoMudarClientes) {
  const c = { enviadas: {}, horarios: [], ...conversa };
  const serv = (cfg.servicos || []).find(s => s.id === M.servico);
  const promo = !!promoAtiva(cfg) && precoAtual(cfg, serv) !== serv?.preco;
  const preco = serv ? reais(precoAtual(cfg, serv)) : '';
  const fim = promo ? dataCurta(promoAtiva(cfg).ate) : '';
  const ultimoDia = promo && ultimoDiaPromo(cfg);
  const e = c.enviadas;
  const seq = M.sequencia.filter(m => m.k !== '3' || e['2']);   // a 3ª só depois da 2ª
  const sits = M.situacoes.filter(m => !m.soUltimoDia || ultimoDia);
  let sel = !e['1'] ? '1' : !e['2'] ? '2' : !e['3'] && e['2'] ? '3' : null, horarioFechou = null;

  const op = m => `<button type="button" class="ag-msg-op dm-op${m.k === sel ? ' sel' : ''}" data-dm-msg="${m.k}">
    ${_esc(m.rot)}${e[m.k] ? `<small>✓ enviada em ${quandoTxt(e[m.k])}</small>` : m.quando ? `<small>${_esc(m.quando)}</small>` : ''}</button>`;
  const { ov, close } = _popup(_esc(conversa.id ? _titulo(c) : 'Nova conversa'), `
    <div class="dm-2col">
      <label class="input-field"><div class="input-field-label">Nome (opcional)</div><input id="dm-nome" value="${_esc(c.nome || '')}" placeholder="Ex: Maria" autocomplete="off"></label>
      <label class="input-field"><div class="input-field-label">@ do Instagram (opcional)</div><input id="dm-ig" value="${_esc(c.instagram || '')}" placeholder="@maria" autocomplete="off" autocapitalize="off"></label>
    </div>
    <div class="dm-sec">Sequência</div>
    <div class="ag-msg-ops dm-ops">${seq.map(op).join('')}</div>
    <div class="dm-sec">Situações</div>
    <div class="ag-msg-ops dm-ops">${sits.map(op).join('')}</div>
    <div id="dm-horas"></div>
    <textarea class="ag-msg-txt" id="dm-txt" rows="9"></textarea>
    <div class="ag-msg-acoes">
      <button type="button" class="btn-primary dm-copiar" id="dm-copiar">📋 Copiar</button>
    </div>
    <div class="ag-msg-obs" id="dm-obs"></div>
    <button type="button" class="ag-cli-hist-btn" id="dm-cli-btn">👤 Salvar como cliente <span class="ag-cli-hist-seta">▾</span></button>
    <div id="dm-cli" hidden>
      <label class="input-field"><div class="input-field-label">WhatsApp (opcional, com DDD)</div><input id="dm-zap" inputmode="tel" value="${_esc(c.contato || '')}" placeholder="(51) 9 9999-9999"></label>
      <div class="ag-msg-obs">Com o WhatsApp ela entra no fluxo normal: perfil, Mensagens prontas e agendamento.</div>
      <button type="button" class="btn-secondary" id="dm-cli-salvar">Salvar como cliente</button>
    </div>
    ${conversa.id ? '<button type="button" class="dm-excluir" id="dm-apagar">🗑️ Apagar conversa</button>' : ''}`, { voltar });

  const ta = ov.querySelector('#dm-txt'), obs = ov.querySelector('#dm-obs'), boxH = ov.querySelector('#dm-horas');
  const campos = () => ({ nome: ov.querySelector('#dm-nome').value.trim(), instagram: ov.querySelector('#dm-ig').value.trim().replace(/^@+/, '') });
  const modelo = () => [...M.sequencia, ...M.situacoes].find(m => m.k === sel);
  const reservaValida = () => c.horarios?.length >= 2 && c.reservado_ate && new Date(c.reservado_ate).getTime() > Date.now();

  async function garantirHorarios() {
    if (reservaValida()) return c.horarios;
    obs.textContent = 'Procurando 2 horários livres…';
    c.horarios = await horariosLivres(cfg, serv, c.id || 'nova', lista);
    c._novosHorarios = true;
    obs.textContent = '';
    return c.horarios;
  }
  async function pintar() {
    ov.querySelectorAll('[data-dm-msg]').forEach(b => b.classList.toggle('sel', b.dataset.dmMsg === sel));
    const m = modelo();
    if (!m) { ta.value = ''; obs.textContent = 'Sequência completa. Use uma situação, se precisar.'; boxH.innerHTML = ''; return; }
    const precisa = /\{horário/.test(m.txt);
    const hs = precisa ? await garantirHorarios() : c.horarios;
    boxH.innerHTML = m.escolheHorario && hs.length ? `<div class="dm-sec">Qual horário ela escolheu?</div><div class="ag-msg-ops">${hs.map((h, i) => `<button type="button" class="ag-msg-op${(horarioFechou ?? 0) === i ? ' sel' : ''}" data-dm-h="${i}">${_esc(h.txt)}</button>`).join('')}</div>` : '';
    boxH.querySelectorAll('[data-dm-h]').forEach(b => b.onclick = () => { horarioFechou = Number(b.dataset.dmH); pintar(); });
    ta.value = preencher(m.txt, { nome: campos().nome, hs, horario: hs[horarioFechou ?? 0]?.txt, preco, fim, promo });
    obs.textContent = precisa && c._novosHorarios ? 'Esses 2 horários ficam guardados pra ela por 2 dias quando tu copiar.' : '';
  }
  ov.querySelectorAll('[data-dm-msg]').forEach(b => b.onclick = () => { sel = b.dataset.dmMsg; pintar(); });
  ov.querySelector('#dm-nome').addEventListener('input', () => pintar());
  pintar();

  async function gravar(extra = {}) {
    const f = campos();
    Object.assign(c, f, extra);
    const salvo = await salvarConversa(c);
    Object.assign(c, salvo);
    if (!lista.some(x => x.id === c.id)) lista.unshift(c);
  }
  ov.querySelector('#dm-copiar').onclick = async ev => {
    const b = ev.currentTarget; if (!ta.value.trim()) return;
    const ok = await _copiar(ta.value);
    if (!ok) { showToast('Não deu pra copiar. Seleciona o texto e copia na mão.', 'error'); return; }
    b.textContent = '✅ Copiado'; setTimeout(() => { if (b.isConnected) b.textContent = '📋 Copiar'; }, 1800);
    try {
      const m = modelo();
      const enviadas = { ...c.enviadas, [m.k]: new Date().toISOString() };
      const extra = { enviadas };
      if (c._novosHorarios && c.horarios.length) {
        extra.reservado_ate = new Date(Date.now() + 2 * 86400000).toISOString();
        marcarOferecidos(cfg.slug, `direct:${c.id || 'nova'}`, c.horarios);
        c._novosHorarios = false;
      }
      await gravar(extra);
      showToast('📋 Copiado: cola no Direct da cliente', 'success');
      // Próxima da sequência fica pronta pra quando chegar a hora
      _trocar(close, () => _abrirConversa(cfg, M, c, lista, voltar, aoMudarClientes));
    } catch (e2) { showToast('Copiado, mas não deu pra salvar o histórico: ' + e2.message, 'info'); }
  };
  ov.querySelector('#dm-cli-btn').onclick = () => { const h = ov.querySelector('#dm-cli'); h.hidden = !h.hidden; };
  ov.querySelector('#dm-cli-salvar').onclick = async ev => {
    const f = campos();
    if (!f.nome && !f.instagram) { showToast('Escreve o nome ou o @ dela', 'info'); return; }
    const b = ev.currentTarget; b.disabled = true; b.textContent = 'Salvando…';
    try {
      await gravar({ contato: ov.querySelector('#dm-zap').value.trim() || null, salvo_cliente: true });
      showToast('👤 Salva em Clientes', 'success');
      aoMudarClientes?.();
      close();
    } catch (e2) { showToast('Erro: ' + e2.message, 'error'); b.disabled = false; b.textContent = 'Salvar como cliente'; }
  };
  ov.querySelector('#dm-apagar')?.addEventListener('click', async () => {
    const ok = await confirmModal({ title: 'Apagar conversa?', message: 'Some da lista e libera os horários guardados pra ela.', confirmText: 'Apagar', cancelText: 'Cancelar', danger: true });
    if (!ok) return;
    try { await apagarConversa(c.id); _trocar(close, voltar); } catch (e2) { showToast('Erro: ' + e2.message, 'error'); }
  });
}
