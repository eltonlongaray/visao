// ─── ÍNDICE ──────────────────────────────────────────────────
// CUPONS DE DESCONTO (18/11/2026) — lado da PROFISSIONAL
//   BLOCO 1 — dados (tabela `cupons` + uso contado pelos agendamentos)
//   BLOCO 2 — popup "🎟️ Cupons de desconto" (criar, sessões −/+, renovar, pausar)
//   BLOCO 3 — cupom gerado PRA UMA cliente (no perfil) + mandar pelo WhatsApp
//   BLOCO 4 — 🎁 cartão presente (1 sessão de um serviço, com validade) + imagem pra compartilhar
// Cada código vale N sessões por ciclo (padrão 5). Uso = agendamentos com o
// cupom, não cancelados, desde o início do ciclo (cancelou → volta pro saldo).
// "Renovar" começa um ciclo novo com o MESMO código. Ao finalizar, o pagamento
// já vem como cortesia (100%) ou com o desconto (financeiro-ui.js).
// SQL: sql/cupons.sql + sql/cupons-limite.sql
// ─────────────────────────────────────────────────────────────
import { supabase } from './config-supabase.js';
import { auth } from './autenticacao.js';
import { showToast } from './aviso-tela.js';
import { trapModalBack } from './modal-voltar.js';
import { desenharCartao } from './cartao-presente.js';
import { logoUrlDe, nomeNegocioDe } from './identidade-ui.js';

// === BLOCO 1: DADOS ===
const _esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const _dig = s => String(s || '').replace(/\D/g, '');
const _erro = e => new Error(/servico_nome|validade|de_nome|tipo/i.test(e?.message || '') ? 'Falta rodar o SQL do cartão presente (sql/cupons-presente.sql)'
  : /cupons|limite|ciclo_inicio|cliente_digitos/i.test(e?.message || '') ? 'Falta rodar o SQL dos cupons (sql/cupons.sql e sql/cupons-limite.sql)' : (e?.message || 'Erro'));
const _dataBr = iso => { const [y, m, d] = String(iso || '').slice(0, 10).split('-'); return d ? `${d}/${m}/${y}` : ''; };
const _hoje = () => new Date().toISOString().slice(0, 10);

async function _listar() {
  const { data, error } = await supabase.from('cupons').select('*').order('created_at', { ascending: true });
  if (error) throw _erro(error);
  return data || [];
}
// Quantas sessões cada código já usou no ciclo atual.
async function _usos(lista) {
  const { data, error } = await supabase.from('agendamentos').select('cupom, status, created_at').not('cupom', 'is', null);
  if (error) return {};
  const out = {};
  for (const c of lista) {
    const ini = c.ciclo_inicio || c.created_at || '';
    out[c.id] = (data || []).filter(a => String(a.cupom).toUpperCase() === String(c.codigo).toUpperCase()
      && a.status !== 'cancelado' && a.created_at >= ini).length;
  }
  return out;
}
// Código fácil de ditar: primeiro nome + desconto (MARIA10). Se já existe, acrescenta número.
function _codigoPara(nome, desconto, existentes) {
  const base = (String(nome || 'CLIENTE').trim().split(/\s+/)[0] || 'CLIENTE').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'CLIENTE';
  const fim = desconto >= 100 ? 'VIP' : String(desconto);
  const usados = new Set(existentes.map(x => String(x.codigo).toUpperCase()));
  let cod = base + fim, n = 2;
  while (usados.has(cod)) cod = base + fim + (n++);
  return cod;
}
// Sufixo que o sistema cria depois da palavra digitada (BLACK + .LDS12): deixa o código único e difícil de adivinhar
function _sufixo(existentes) {
  const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ', N = '23456789', r = s => s[Math.floor(Math.random() * s.length)];
  const usados = new Set(existentes.map(x => String(x.codigo || '').toUpperCase()));
  let suf; do { suf = '.' + r(L) + r(L) + r(L) + r(N) + r(N); } while ([...usados].some(c => c.endsWith(suf)));
  return suf;
}
const _txtDesc = d => d >= 100 ? 'desconto integral' : `${d}% de desconto`;

// === BLOCO 2: POPUP ===
export async function abrirCupons(opts = {}) {
  let lista = [], presentes = [], usos = {}, erro = '', filtro = '';
  try {
    const todos = await _listar(); todos.forEach(c => { if (c.limite == null) c.limite = 5; });
    usos = await _usos(todos);
    presentes = todos.filter(c => c.tipo === 'presente'); lista = todos.filter(c => c.tipo !== 'presente');
  } catch (e) { erro = e.message; }
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = 'cup-ov';
  document.body.appendChild(ov);
  const close = trapModalBack(() => ov.remove());
  ov.addEventListener('click', e => { if (e.target === ov) close(); });

  const linha = c => {
    const usados = c._renovar ? 0 : (usos[c.id] || 0), rest = Math.max(0, c.limite - usados);
    const busca = `${c.codigo || ''}${c._suf || ''} ${c.descricao || ''} ${c.cliente_nome || ''}`.toLowerCase();
    return `<div class="cp-cup" data-cup="${_esc(c.id)}" data-busca="${_esc(busca)}">
      <div class="cp-cup-rot"><span>Código</span><span>Desconto</span><span></span></div>
      <div class="cp-cup-lin">
        ${c._novo ? `<div class="cp-cup-codbox"><input class="cp-cup-cod" value="${_esc(c.codigo)}" maxlength="22" data-f="codigo" placeholder="PALAVRA" aria-label="Palavra do código"><span class="cp-cup-suf" title="Criado pelo sistema">${_esc(c._suf)}</span></div>`
          : `<input class="cp-cup-cod" value="${_esc(c.codigo)}" maxlength="30" data-f="codigo" aria-label="Código">`}
        <label class="cp-cup-pct"><input inputmode="numeric" value="${c.desconto}" maxlength="3" data-f="desconto" aria-label="Desconto em %">%</label>
        <button type="button" class="cp-cup-on ${c.ativo ? 'on' : ''}" data-on>${c.ativo ? 'Ativo' : 'Pausado'}</button>
      </div>
      ${c.cliente_nome ? `<div class="cp-cup-cli">👤 Só pra ${_esc(c.cliente_nome)}</div>` : ''}
      <div class="cp-cup-ses">
        <span>Sessões</span>
        <button type="button" data-menos aria-label="Menos uma sessão">−</button><b>${c.limite}</b><button type="button" data-mais aria-label="Mais uma sessão">+</button>
        <span class="cp-cup-saldo ${rest === 0 ? 'zero' : ''}">${usados} usada${usados === 1 ? '' : 's'} · ${rest === 0 ? 'acabou' : `resta${rest === 1 ? '' : 'm'} ${rest}`}</span>
      </div>
      ${!c._novo && c.ativo && rest > 0 && opts.linkAgenda ? `<button type="button" class="fi-btn" data-enviar>📲 Enviar no WhatsApp</button>` : ''}
      ${rest === 0 && !c._novo ? '<button type="button" class="fi-btn" data-renovar>↻ Continuar com o mesmo código (mais sessões)</button>' : ''}
      ${c._renovar ? '<div class="cp-cup-cli">↻ Novo ciclo começa ao salvar</div>' : ''}
      <input class="cp-cup-desc" value="${_esc(c.descricao || '')}" maxlength="120" data-f="descricao" placeholder="Anotação só sua. Ex: Larissa, modelo de glúteos, 5 sessões de Deusa Grega">
    </div>`;
  };
  const desenhar = () => {
    ov.innerHTML = `<div class="modal ag-fmodal"><div class="ag-fcorpo">
      <div class="ag-fhead">🎟️ Cupons de desconto</div>
      <div class="fi-secao-sub" style="margin-top:0">Quem agenda pelo seu link digita o código. Cada código tem o seu desconto (<b>100% = integral</b>, a pessoa não paga) e um número de sessões: o saldo baixa sozinho a cada agendamento e volta se a pessoa cancelar.</div>
      ${erro ? `<div class="fi-aviso">${_esc(erro)}</div>` : ''}
      ${lista.length > 1 ? `<label class="cp-busca"><span aria-hidden="true">🔍</span><input id="cup-busca" type="search" placeholder="Buscar cupom (código ou anotação)" value="${_esc(filtro)}"></label>` : ''}
      <div class="cp-lista">${lista.map(linha).join('') || (erro ? '' : '<div class="fi-vazio">Nenhum cupom ainda.</div>')}</div>
      <div class="fi-vazio" id="cup-nada" hidden>Nenhum cupom com esse nome.</div>
      <div class="fi-secao-sub">Pra apagar um cupom, deixe o código em branco e salve. Cupom de uma cliente só: abra a cliente em 👥 Clientes → 🎟️ Gerar cupom.</div>
      ${erro ? '' : '<button class="fi-btn" id="cup-novo" type="button">➕ Novo cupom</button>'}
      <div class="ag-fbtns">
        <button class="btn-secondary" id="cup-fechar" type="button">Fechar</button>
        ${erro ? '' : '<button class="btn-primary" id="cup-salvar" type="button">Salvar</button>'}
      </div>
    </div></div>`;
    ov.querySelector('#cup-fechar').onclick = () => close();
    ov.querySelector('#cup-novo')?.addEventListener('click', () => {
      lerTela(); filtro = ''; lista.push({ id: 'novo' + Date.now(), codigo: '', _suf: _sufixo([...lista, ...presentes]), desconto: 100, limite: 5, ativo: true, descricao: '', _novo: true }); desenhar();
      const ult = ov.querySelectorAll('.cp-cup-cod'); ult[ult.length - 1]?.focus();
    });
    const doCup = el => lista.find(x => x.id === el.closest('[data-cup]').dataset.cup);
    ov.querySelectorAll('[data-on]').forEach(b => b.onclick = () => { lerTela(); const c = doCup(b); c.ativo = !c.ativo; desenhar(); });
    ov.querySelectorAll('[data-menos]').forEach(b => b.onclick = () => { lerTela(); const c = doCup(b); c.limite = Math.max(1, c.limite - 1); desenhar(); });
    ov.querySelectorAll('[data-mais]').forEach(b => b.onclick = () => { lerTela(); const c = doCup(b); c.limite = Math.min(999, c.limite + 1); desenhar(); });
    ov.querySelectorAll('[data-enviar]').forEach(b => b.onclick = () => { const c = doCup(b); destinoCupom(c, { triagem: opts.linkCupom, agenda: opts.linkAgenda }, Math.max(0, c.limite - (usos[c.id] || 0))); });
    ov.querySelectorAll('[data-renovar]').forEach(b => b.onclick = () => { lerTela(); const c = doCup(b); c._renovar = true; c.limite = 5; c.ativo = true; desenhar(); });
    ov.querySelector('#cup-salvar')?.addEventListener('click', salvar);
    const filtrar = () => {
      const q = filtro.trim().toLowerCase(); let n = 0;
      ov.querySelectorAll('.cp-lista [data-cup]').forEach(el => { const v = !q || el.dataset.busca.includes(q); el.hidden = !v; if (v) n++; });
      const nada = ov.querySelector('#cup-nada'); if (nada) nada.hidden = !(q && !n);
    };
    ov.querySelector('#cup-busca')?.addEventListener('input', e => { filtro = e.target.value; filtrar(); });
    filtrar();
  };
  const lerTela = () => ov.querySelectorAll('[data-cup]').forEach(el => {
    const c = lista.find(x => x.id === el.dataset.cup); if (!c) return;
    c.codigo = el.querySelector('[data-f="codigo"]').value.trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9.]/g, '');
    c.desconto = Math.max(1, Math.min(100, parseInt(el.querySelector('[data-f="desconto"]').value, 10) || 100));
    c.descricao = el.querySelector('[data-f="descricao"]').value.trim();
  });
  async function salvar() {
    lerTela();
    const uid = auth.currentUser?.uid; if (!uid) { showToast('Sessão expirada', 'error'); return; }
    const codFinal = c => c.codigo ? (c._novo ? c.codigo + c._suf : c.codigo) : '';
    const codigos = lista.map(codFinal).filter(Boolean);
    if (new Set(codigos).size !== codigos.length) { showToast('Tem dois cupons com o mesmo código', 'error'); return; }
    const b = ov.querySelector('#cup-salvar'); b.disabled = true; b.textContent = 'Salvando…';
    try {
      for (const c of lista) {
        if (!c.codigo) {   // código apagado = apagar o cupom
          if (!c._novo) { const { error } = await supabase.from('cupons').delete().eq('id', c.id); if (error) throw _erro(error); }
          continue;
        }
        const row = { codigo: codFinal(c), desconto: c.desconto, limite: c.limite, ativo: c.ativo, descricao: c.descricao || null };
        if (c._renovar) row.ciclo_inicio = new Date().toISOString();
        const { error } = c._novo
          ? await supabase.from('cupons').insert({ ...row, owner_id: uid })
          : await supabase.from('cupons').update(row).eq('id', c.id);
        if (error) throw _erro(error);
      }
      close(); showToast('🎟️ Cupons salvos', 'success');
    } catch (e) { showToast(e.message, 'error'); b.disabled = false; b.textContent = 'Salvar'; }
  }
  desenhar();
}

// === BLOCO 2b: MANDAR O LINK DA AGENDA JÁ COM UM CUPOM (WhatsApp) ===
// O link leva ?cupom=CÓDIGO: a agenda aplica o cupom sozinha na hora de confirmar.
export function textoCupomZap(c, link, restam = null, viaTriagem = false) {
  const n = restam ?? c.limite;
  const ses = n === 1 ? '1 sessão' : `${n} sessões`;
  const vale = c.desconto >= 100 ? `${ses} sem custo (desconto integral)` : `${c.desconto}% de desconto em ${n > 1 ? 'até ' : ''}${ses}`;
  const url = link ? `${link}${link.includes('?') ? '&' : '?'}cupom=${encodeURIComponent(c.codigo)}` : '';
  return `Oi! 💜 Separei um cupom de desconto pra ti.\n\n`
    + `🎟️ O código é: *${c.codigo}*\n`
    + `Ele vale ${vale}.\n\n`
    + `*Como usar:*\n`
    + `1️⃣ Abre o link aqui embaixo\n`
    + (viaTriagem || String(link || '').includes('/triagem/')
      ? `2️⃣ Responde as perguntinhas rápidas e escolhe teu horário\n`
      : `2️⃣ Escolhe o serviço e o horário\n`)
    + `3️⃣ Na hora de confirmar, o cupom já vai estar aplicado ✅\n\n`
    + `Se não aparecer, toca em *"Tenho um cupom de desconto"*, cola o código *${c.codigo}* e toca em *Aplicar*.`
    + (url ? `\n\n👉 ${url}` : '');
}
export function enviarCupomZap(c, link, restam = null, viaTriagem = false) {
  window.open('https://wa.me/?text=' + encodeURIComponent(textoCupomZap(c, link, restam, viaTriagem)), '_blank');
}
// Pra onde o link leva: triagem (cliente nova) ou direto pra agenda (quem já é cliente).
// links = { triagem, agenda }; sem triagem, vai direto pra agenda.
export function destinoCupom(c, links, restam = null) {
  if (!links?.triagem) { enviarCupomZap(c, links?.agenda, restam); return; }
  const ov = document.createElement('div'); ov.className = 'modal-overlay'; ov.id = 'cupd-ov';
  document.body.appendChild(ov);
  const close = trapModalBack(() => ov.remove());
  ov.addEventListener('click', e => { if (e.target === ov) close(); });
  ov.innerHTML = `<div class="modal ag-fmodal"><div class="ag-fcorpo">
    <div class="ag-fhead">🎟️ ${_esc(c.codigo)}: pra onde o link leva?</div>
    <div class="cp-lista">
      <button type="button" class="cp-cup cp-cup-esc" data-dest="triagem"><b>📝 Pela triagem</b><small>Pra cliente nova: responde umas perguntas, recebe a indicação e depois agenda.</small></button>
      <button type="button" class="cp-cup cp-cup-esc" data-dest="agenda"><b>📅 Direto na agenda</b><small>Pra quem já é cliente e já sabe o que quer.</small></button>
    </div>
    <div class="ag-fbtns"><button class="btn-secondary" id="cupd-fechar" type="button">Voltar</button></div>
  </div></div>`;
  ov.querySelector('#cupd-fechar').onclick = () => close();
  ov.querySelectorAll('[data-dest]').forEach(b => b.onclick = () => { enviarCupomZap(c, links[b.dataset.dest], restam, b.dataset.dest === 'triagem'); close(); });
}
// Cupons ativos com o saldo de sessões (chave "Enviar com cupom" da agenda, que lista ali mesmo)
export async function listarCuponsAtivos() {
  const lista = (await _listar()).filter(c => c.tipo !== 'presente' && c.ativo);
  lista.forEach(c => { if (c.limite == null) c.limite = 5; });
  const usos = await _usos(lista);
  return lista.map(c => ({ c, restam: Math.max(0, c.limite - (usos[c.id] || 0)) }));
}
export async function escolherCupomEnviar(links) {
  let lista = [], usos = {};
  try { lista = (await _listar()).filter(c => c.tipo !== 'presente' && c.ativo); lista.forEach(c => { if (c.limite == null) c.limite = 5; }); usos = await _usos(lista); }
  catch (e) { showToast(e.message, 'error'); return; }
  const ov = document.createElement('div'); ov.className = 'modal-overlay'; ov.id = 'cupz-ov';
  document.body.appendChild(ov);
  const close = trapModalBack(() => ov.remove());
  ov.addEventListener('click', e => { if (e.target === ov) close(); });
  const rest = c => Math.max(0, c.limite - (usos[c.id] || 0));
  ov.innerHTML = `<div class="modal ag-fmodal"><div class="ag-fcorpo">
    <div class="ag-fhead">🎟️ Enviar link com cupom</div>
    <div class="fi-secao-sub" style="margin-top:0">Escolhe o cupom e pra onde o link leva (triagem ou direto na agenda). Abre o WhatsApp com o link, o código e como usar: é só escolher a cliente.</div>
    <div class="cp-lista">${lista.length ? lista.map(c => `<button type="button" class="cp-cup cp-cup-esc" data-id="${_esc(c.id)}" ${rest(c) ? '' : 'disabled'}>
      <b>${_esc(c.codigo)}</b> <span>${c.desconto >= 100 ? 'integral' : c.desconto + '%'} · ${rest(c) ? `resta${rest(c) === 1 ? '' : 'm'} ${rest(c)} de ${c.limite}` : 'acabou'}</span>
      ${c.cliente_nome || c.descricao ? `<small>${_esc(c.cliente_nome ? 'Só pra ' + c.cliente_nome : c.descricao)}</small>` : ''}</button>`).join('')
      : '<div class="fi-vazio">Nenhum cupom ativo. Crie em 🎟️ Cupons.</div>'}</div>
    <div class="ag-fbtns"><button class="btn-secondary" id="cupz-fechar" type="button">Fechar</button></div>
  </div></div>`;
  ov.querySelector('#cupz-fechar').onclick = () => close();
  ov.querySelectorAll('[data-id]').forEach(b => b.onclick = () => {
    const c = lista.find(x => x.id === b.dataset.id); if (!c) return;
    close(); destinoCupom(c, links, rest(c));
  });
}

// === BLOCO 3: CUPOM PRA UMA CLIENTE (perfil) ===
// linkAgenda: link público da agenda (vai junto na mensagem do WhatsApp).
export async function gerarCupomCliente(c, { linkAgenda = '' } = {}) {
  let existentes = [];
  try { existentes = await _listar(); } catch (e) { showToast(e.message, 'error'); return; }
  const st = { desconto: 10, limite: 1 };
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = 'cup-cli-ov';
  document.body.appendChild(ov);
  const close = trapModalBack(() => ov.remove());
  ov.addEventListener('click', e => { if (e.target === ov) close(); });
  const primeiro = String(c.nome || '').trim().split(/\s+/)[0] || '';
  let codigo = _codigoPara(c.nome, st.desconto, existentes), codigoEditado = false;

  const desenhar = () => {
    ov.innerHTML = `<div class="modal ag-fmodal"><div class="ag-fcorpo">
      <div class="ag-fhead">🎟️ Cupom pra ${_esc(primeiro || 'a cliente')}</div>
      <div class="fi-secao-sub" style="margin-top:0">Só vale com o WhatsApp dela${c.contato ? ` (${_esc(c.contato)})` : ''}.</div>
      ${c.contato ? '' : '<div class="fi-aviso">Essa cliente está sem WhatsApp: cadastre o contato antes de gerar o cupom.</div>'}
      <div class="input-field-label">Desconto</div>
      <div class="fin-formas">${[10, 15, 20, 30, 50, 100].map(d => `<button type="button" class="fin-forma ${st.desconto === d ? 'on' : ''}" data-d="${d}">${d === 100 ? 'Integral' : d + '%'}</button>`).join('')}</div>
      <div class="cp-cup-ses" style="margin:12px 0">
        <span>Sessões</span>
        <button type="button" id="cc-menos" aria-label="Menos uma sessão">−</button><b>${st.limite}</b><button type="button" id="cc-mais" aria-label="Mais uma sessão">+</button>
      </div>
      <label class="input-field"><div class="input-field-label">Código</div>
        <input id="cc-cod" class="cp-cup-cod" value="${_esc(codigo)}" maxlength="30"></label>
      <div class="ag-fbtns">
        <button class="btn-secondary" id="cc-fechar" type="button">Cancelar</button>
        <button class="btn-primary" id="cc-criar" type="button"${c.contato ? '' : ' disabled'}>Gerar e mandar no WhatsApp</button>
      </div>
    </div></div>`;
    ov.querySelector('#cc-fechar').onclick = () => close();
    ov.querySelectorAll('[data-d]').forEach(b => b.onclick = () => {
      st.desconto = +b.dataset.d; if (!codigoEditado) codigo = _codigoPara(c.nome, st.desconto, existentes); desenhar();
    });
    ov.querySelector('#cc-menos').onclick = () => { st.limite = Math.max(1, st.limite - 1); desenhar(); };
    ov.querySelector('#cc-mais').onclick = () => { st.limite = Math.min(99, st.limite + 1); desenhar(); };
    ov.querySelector('#cc-cod').oninput = e => { codigo = e.target.value.toUpperCase().replace(/\s+/g, ''); codigoEditado = true; };
    ov.querySelector('#cc-criar').onclick = criar;
  };
  async function criar() {
    const uid = auth.currentUser?.uid; if (!uid) { showToast('Sessão expirada', 'error'); return; }
    if (!codigo) { showToast('Coloque um código', 'error'); return; }
    if (existentes.some(x => String(x.codigo).toUpperCase() === codigo)) { showToast('Já existe um cupom com esse código', 'error'); return; }
    // abre a janela JÁ no clique (o navegador do celular bloqueia window.open depois de um await)
    const janela = window.open('', '_blank');
    const b = ov.querySelector('#cc-criar'); b.disabled = true; b.textContent = 'Gerando…';
    const { error } = await supabase.from('cupons').insert({ owner_id: uid, codigo, desconto: st.desconto, limite: st.limite, ativo: true,
      cliente_nome: c.nome || null, cliente_digitos: _dig(c.contato) || null, descricao: `Cupom da cliente ${c.nome || ''}`.trim() });
    if (error) { janela?.close(); showToast(_erro(error).message, 'error'); b.disabled = false; b.textContent = 'Gerar e mandar no WhatsApp'; return; }
    close();
    showToast(`🎟️ Cupom ${codigo} criado`, 'success');
    const ses = st.limite === 1 ? '1 sessão' : `${st.limite} sessões`;
    const msg = `Oi ${primeiro}! 💜 Separei um presente pra você: *${_txtDesc(st.desconto)}* em ${ses}.\n\n`
      + `Na hora de agendar${linkAgenda ? ` (${linkAgenda})` : ''}, toque em "Tenho um cupom de desconto" e digite: *${codigo}*\n\n`
      + `Ele vale só pro seu WhatsApp.`;
    let d = _dig(c.contato); if (d.length <= 11) d = '55' + d;
    const url = `https://wa.me/${d}?text=${encodeURIComponent(msg)}`;
    if (janela) janela.location.href = url; else location.href = url;
  }
  desenhar();
}

// === BLOCO 4: 🎁 CARTÃO PRESENTE ===
// 1 sessão de um serviço, sem custo, com validade. Vira um código PRESENTE-XXXX.
// Quem ganhou agenda pelo link e digita o código; o app já escolhe o serviço.
export async function abrirPresente({ servicos = [], marca = '', linkAgenda = '', cfg = null } = {}) {
  let existentes = [];
  try { existentes = await _listar(); } catch (e) { showToast(e.message, 'error'); return; }
  const servs = servicos.filter(s => (s.nome || '').trim());
  const hoje = new Date().toISOString().slice(0, 10);
  const pres = existentes.filter(c => c.tipo === 'presente').sort((a, b) => String(b.created_at || b.validade || '').localeCompare(String(a.created_at || a.validade || ''))).slice(0, 30);
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = 'cup-pres-ov';
  document.body.appendChild(ov);
  const close = trapModalBack(() => ov.remove());
  ov.addEventListener('click', e => { if (e.target === ov) close(); });
  ov.innerHTML = `<div class="modal ag-fmodal"><div class="ag-fcorpo">
    <div class="ag-fhead">🎁 Novo cartão presente</div>
    <div class="fi-secao-sub" style="margin-top:0">Vale <b>1 sessão sem custo</b> do serviço escolhido. O app gera a imagem do cartão pra mandar no WhatsApp.</div>
    <label class="input-field"><div class="input-field-label">Serviço de presente</div>
      <select id="pr-serv">${servs.map(s => `<option value="${_esc(s.nome)}">${_esc(String(s.nome).split(' (')[0])}</option>`).join('')}</select></label>
    <label class="input-field"><div class="input-field-label">Pra quem é</div><input id="pr-para" maxlength="40" placeholder="Ex: Larissa"></label>
    <label class="input-field"><div class="input-field-label">Quem está dando <span class="ag-lbl-opt">— opcional</span></div><input id="pr-de" maxlength="40" placeholder="Ex: Elton"></label>
    <label class="input-field"><div class="input-field-label">Mensagem no cartão <span class="ag-lbl-opt">— opcional</span></div><input id="pr-msg" maxlength="90" placeholder="Ex: Feliz aniversário! Você merece esse cuidado 💜"></label>
    <label class="input-field"><div class="input-field-label">Vale por</div><select id="pr-dias">${[30, 60, 90, 180].map(d => `<option value="${d}" ${d === 90 ? 'selected' : ''}>${d} dias</option>`).join('')}</select></label>
    <div class="ag-fbtns">
      <button class="btn-secondary" id="pr-fechar" type="button">Cancelar</button>
      <button class="btn-primary" id="pr-criar" type="button">Gerar cartão</button>
    </div>
    ${pres.length ? `<div class="fi-secao-sub" style="margin-top:16px"><b>🎁 Cartões que você já criou</b> — toque pra ver e mandar de novo</div>
    <div class="cp-pres-lista">${pres.map((c, i) => `<button type="button" class="cp-pres-item" data-pres="${i}">
      <span><b>${_esc(c.cliente_nome || 'Sem nome')}</b><small>${_esc(String(c.servico_nome || '').split(' (')[0])} · ${c.validade < hoje ? 'venceu' : 'até'} ${_dataBr(c.validade)}</small></span><span>📤</span></button>`).join('')}</div>` : ''}
  </div></div>`;
  ov.querySelector('#pr-fechar').onclick = () => close();
  // (10/12, Élton) reabrir um cartão já criado pra mandar de novo (antes só dava logo depois de gerar)
  ov.querySelectorAll('[data-pres]').forEach(b => b.onclick = async () => {
    const c = pres[+b.dataset.pres]; b.disabled = true;
    try { _telaPresente(await _imagemPresente(c, { marca, linkAgenda, cfg }), c, { marca, linkAgenda, cfg }); }
    catch (e) { showToast('Não consegui montar o cartão: ' + (e.message || e), 'error'); }
    b.disabled = false;
  });
  ov.querySelector('#pr-criar').onclick = async () => {
    const servico = ov.querySelector('#pr-serv').value, para = ov.querySelector('#pr-para').value.trim();
    const de = ov.querySelector('#pr-de').value.trim(), msg = ov.querySelector('#pr-msg').value.trim(), dias = +ov.querySelector('#pr-dias').value;
    if (!servico) { showToast('Cadastre seus serviços primeiro (em 💆 Serviços)', 'error'); return; }
    if (!para) { showToast('Diga pra quem é o presente', 'info'); ov.querySelector('#pr-para').focus(); return; }
    const uid = auth.currentUser?.uid; if (!uid) { showToast('Sessão expirada', 'error'); return; }
    const usados = new Set(existentes.map(x => String(x.codigo).toUpperCase()));
    let codigo;
    do { codigo = 'PRESENTE-' + Array.from(crypto.getRandomValues(new Uint8Array(6)), b => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join(''); } while (usados.has(codigo));
    const validade = new Date(Date.now() + dias * 864e5).toISOString().slice(0, 10);
    const b = ov.querySelector('#pr-criar'); b.disabled = true; b.textContent = 'Gerando…';
    const row = { owner_id: uid, codigo, tipo: 'presente', desconto: 100, limite: 1, ativo: true, servico_nome: servico, validade,
      cliente_nome: para, de_nome: de || null, descricao: msg || null };
    const { error } = await supabase.from('cupons').insert(row);
    if (error) { showToast(_erro(error).message, 'error'); b.disabled = false; b.textContent = 'Gerar cartão'; return; }
    close();
    _telaPresente(await _imagemPresente(row, { marca, linkAgenda, cfg }), row, { marca, linkAgenda, cfg });
  };
}

// Imagem do cartão: arte premium horizontal "saindo do envelope", com a identidade
// visual da profissional (cartao-presente.js + 🎨 Identidade visual).
async function _imagemPresente(c, { marca = '', cfg = null } = {}) {
  const logoUrl = cfg ? await logoUrlDe(cfg) : null;
  return desenharCartao(c, { marca: cfg?.ficha_cfg?.marca || {}, nomeNegocio: cfg ? nomeNegocioDe(cfg) : marca, logoUrl });
}
function _textoPresente(c, { marca = '', linkAgenda = '' } = {}) {
  return `🎁 Um presente pra você, ${c.cliente_nome || ''}!\n\n${c.de_nome ? `${c.de_nome} te deu` : 'Você ganhou'} *1 sessão de ${String(c.servico_nome || '').split(' (')[0]}*${marca ? ` no ${marca}` : ''}.\n\n`
    + (linkAgenda   // (10/12, Élton) link da página do presente (presente.html): quem ganhou vê o cartão e agenda com o presente aplicado
      ? `É só tocar no link pra agendar, o presente já vai junto:\n${location.origin}/presente/${encodeURIComponent(String(c.codigo).replace(/^PRESENTE-/i, ''))}\n\nSe pedir o código, é: *${c.codigo}*\nVálido até ${_dataBr(c.validade)}.`
      : `Pra agendar, use o código: *${c.codigo}*\n\nVálido até ${_dataBr(c.validade)}.`);
}
async function _compartilhar(blob, c, opts) {
  const file = new File([blob], `cartao-presente-${c.codigo}.jpg`, { type: 'image/jpeg' });
  const texto = _textoPresente(c, opts);
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text: texto }); } catch { /* cancelou */ } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  try { await navigator.clipboard.writeText(texto); showToast('Imagem baixada e mensagem copiada', 'success'); } catch { /* sem clipboard */ }
}
function _telaPresente(blob, c, opts) {
  const url = URL.createObjectURL(blob);
  const ov = document.createElement('div'); ov.className = 'modal-overlay'; ov.id = 'cup-pres-ok';
  ov.innerHTML = `<div class="modal ag-fmodal"><div class="ag-fcorpo">
    <div class="ag-fhead">🎁 Cartão pronto!</div>
    <img src="${url}" alt="Cartão presente" class="cp-pres-img">
    <div class="ag-fbtns">
      <button class="btn-secondary" id="pr-baixar" type="button">⬇️ Baixar</button>
      <button class="btn-primary" id="pr-enviar" type="button">📤 Mandar no WhatsApp</button>
    </div>
  </div></div>`;
  document.body.appendChild(ov);
  const close = trapModalBack(() => { URL.revokeObjectURL(url); ov.remove(); });
  ov.addEventListener('click', e => { if (e.target === ov) close(); });
  ov.querySelector('#pr-baixar').onclick = () => { const a = document.createElement('a'); a.href = url; a.download = `cartao-presente-${c.codigo}.jpg`; a.click(); };
  ov.querySelector('#pr-enviar').onclick = () => _compartilhar(blob, c, opts);
}
