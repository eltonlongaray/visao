// ─── ÍNDICE ──────────────────────────────────────────────────
// 🏃 ATIVIDADE FÍSICA (aba do Preparo Físico) — Élton, 29/12/2026.
// Primeiro a modalidade; a ficha por dia da semana mora dentro de Musculação,
// porque a pessoa pode fazer luta ou corrida e não musculação.
// BLOCO 1 — MODALIDADES
// BLOCO 2 — FICHA DA MUSCULAÇÃO (dia → músculos → exercícios)
// BLOCO 3 — GRAVAR SOZINHO (cada mudança salva o dia, sem botão)
// ─────────────────────────────────────────────────────────────
import { getProfile } from './banco-dados.js';
import { confirmModal, showToast } from './aviso-tela.js';
import { GRUPOS_MUS } from './perfil-treino-ui.js';
import { MODALIDADES, editorExercicios, constanciaPorMusculo } from './treino-registro.js';
import { DIAS, ORDEM, getFicha, temTreino, salvarDias } from './ficha-treino.js';
import { pintarMentor } from './mentor-treino-ui.js';

const CURTO = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// Abre na última modalidade que a pessoa olhou (só neste aparelho)
const _MK = 'falcon_modalidade';
const _ultima = () => { try { const k = localStorage.getItem(_MK); return MODALIDADES.some(m => m.k === k) ? k : 'musculacao'; } catch { return 'musculacao'; } };
let _mod = null, _dia = new Date().getDay();
let _ficha = null, _perfil = null, _raiz = null, _copiando = false;

// ═══════════════════════════════════════════════════════════════
// BLOCO 1: MODALIDADES
// ═══════════════════════════════════════════════════════════════
export function abrirNaMusculacao() { _mod = 'musculacao'; }
export async function montarAtividadeFisica(raiz) {
  if (!raiz) return;
  _raiz = raiz; _mod ||= _ultima(); _dia = new Date().getDay(); _copiando = false;
  raiz.innerHTML = '<div class="cp-carregando">Carregando…</div>';
  try {
    await gravarAgora();   // mudança que ainda não subiu não pode sumir ao reler
    _perfil = (await getProfile()) || {};
    _ficha = { ...getFicha(_perfil), ..._pendentes };
    if (_raiz === raiz) desenhar();
  } catch (e) {
    console.warn('[ficha]', e);
    raiz.innerHTML = '<div class="cp-vazio">Não deu pra carregar a tua ficha. <button type="button" class="ft-bt" data-ft-denovo>Tentar de novo</button></div>';
    raiz.querySelector('[data-ft-denovo]').onclick = () => montarAtividadeFisica(raiz);
  }
}

function desenhar() {
  _raiz.innerHTML = `
    <div class="tr-q">O que tu pratica?</div>
    <div class="pt-chips ft-mods">${MODALIDADES.filter(m => m.k !== 'outro').map(m => `<button type="button" class="pt-chip ${_mod === m.k ? 'sel' : ''}" data-ft-mod="${m.k}">${m.ic} ${m.nome}</button>`).join('')}</div>
    <div id="ft-mentor"></div>
    <div id="ft-corpo"></div>`;
  _raiz.querySelectorAll('[data-ft-mod]').forEach(b => b.onclick = () => { _mod = b.dataset.ftMod; try { localStorage.setItem(_MK, _mod); } catch { /* só não lembra */ } desenhar(); });
  if (_mod === 'musculacao') { mentor(); desenharFicha(); } else desenharOutra();
}

// 🧠 Lê o perfil de novo: a data em que cada dia entrou na ficha é gravada junto com ela
const mentor = () => pintarMentor(_raiz?.querySelector('#ft-mentor'));

// As outras modalidades não têm ficha: mostra quantas vezes a pessoa registrou
async function desenharOutra() {
  const m = MODALIDADES.find(x => x.k === _mod), alvo = _raiz.querySelector('#ft-corpo');
  alvo.innerHTML = `<div class="ft-card"><b>${m.ic} ${m.nome}</b>
    <div class="tr-dica" data-ft-vezes>Vendo os teus registros…</div>
    <div class="tr-dica">Pra registrar, marca a atividade como feita no Ritual e escolhe ${m.nome}.</div></div>`;
  const txt = await constanciaPorMusculo().then(c => {
    const n = c.modalidades.get(m.k) || 0;
    return n ? `Tu registrou <b>${n} ${n === 1 ? 'vez' : 'vezes'}</b> nas últimas ${c.semanas} semanas.` : `Nenhum registro nas últimas ${c.semanas} semanas.`;
  }).catch(() => 'Não deu pra ver os teus registros agora.');
  const el = alvo.querySelector('[data-ft-vezes]');
  if (el) el.innerHTML = txt;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 2: FICHA DA MUSCULAÇÃO
// ═══════════════════════════════════════════════════════════════
function desenharFicha() {
  const alvo = _raiz.querySelector('#ft-corpo'), d = _dia, dia = _ficha[d];
  const st = { sel: new Set(dia.musculos), exercicios: dia.exercicios.map(x => ({ ...x })), peso: _perfil.pesoKg || null, sexo: _perfil.sexo || null };
  st.aoMudar = () => {
    _ficha[d] = { musculos: [...st.sel], exercicios: st.exercicios.map(x => ({ ...x })) };
    pintarDias(); mudou(d);
  };
  alvo.innerHTML = `
    <div class="tr-q">📋 Ficha da semana</div>
    <div class="tr-dica">Escolhe o dia e monta o treino. Quando tu marcar a academia no Ritual, ele já vem preenchido.</div>
    <div class="ft-dias"></div>
    <div class="ft-card">
      <div class="ft-cab"><b>${cap(DIAS[d])}</b><span class="ft-estado" aria-live="polite"></span></div>
      ${GRUPOS_MUS.map(g => `<div class="pt-mus-grupo">${g.tit}</div>
        <div class="pt-chips">${g.mus.map(m => `<button type="button" class="pt-chip mini ft-mus ${st.sel.has(m.k) ? 'sel' : ''}" data-ft-m="${m.k}">${m.nome}</button>`).join('')}</div>`).join('')}
      <div class="ft-ex"></div>
      <div class="ft-acoes"></div>
    </div>`;
  const pintarDias = () => {
    const box = alvo.querySelector('.ft-dias');
    if (!box) return;
    box.innerHTML = ORDEM.map(x => `<button type="button" class="ft-dia ${x === _dia ? 'sel' : ''} ${temTreino(_ficha[x]) ? 'tem' : ''}" data-ft-d="${x}" aria-label="${cap(DIAS[x])}${temTreino(_ficha[x]) ? ', com treino' : ', sem treino'}">${CURTO[x]}<i></i></button>`).join('');
    box.querySelectorAll('[data-ft-d]').forEach(b => b.onclick = () => { _dia = Number(b.dataset.ftD); _copiando = false; desenharFicha(); });
    pintarAcoes();
  };
  const pintarAcoes = () => {
    const box = alvo.querySelector('.ft-acoes');
    if (!temTreino(_ficha[d])) { box.innerHTML = ''; return; }
    box.innerHTML = _copiando ? `<div class="tr-dica">Copiar ${DIAS[d]} pra qual dia?</div>
        <div class="pt-chips">${ORDEM.filter(x => x !== d).map(x => `<button type="button" class="pt-chip mini" data-ft-copia="${x}">${CURTO[x]}</button>`).join('')}
        <button type="button" class="pt-chip mini" data-ft-copiar>Cancelar</button></div>`
      : `<button type="button" class="ft-bt" data-ft-copiar>📋 Copiar pra outro dia</button><button type="button" class="ft-bt ft-limpar" data-ft-limpar>🗑️ Limpar dia</button>`;
    box.querySelector('[data-ft-copiar]').onclick = () => { _copiando = !_copiando; pintarAcoes(); };
    box.querySelectorAll('[data-ft-copia]').forEach(b => b.onclick = async () => {
      const x = Number(b.dataset.ftCopia);
      if (temTreino(_ficha[x]) && !await confirmModal({ title: `Trocar o treino de ${DIAS[x]}?`, message: `${cap(DIAS[x])} já tem treino. Ele vai ser trocado pelo de ${DIAS[d]}.`, confirmText: 'Trocar', cancelText: 'Manter' })) return;
      _ficha[x] = structuredClone(_ficha[d]); mudou(x); _copiando = false; pintarDias();
      showToast(`📋 Copiado pra ${DIAS[x]}`, 'success');
    });
    const l = box.querySelector('[data-ft-limpar]');
    if (l) l.onclick = async () => {
      if (!await confirmModal({ title: `Limpar ${DIAS[d]}?`, message: 'O treino desse dia sai da ficha. O que já foi registrado no Ritual continua.', confirmText: 'Limpar', cancelText: 'Manter', danger: true })) return;
      _ficha[d] = { musculos: [], exercicios: [] }; mudou(d); if (_dia === d) desenharFicha();
    };
  };
  pintarDias();
  const pintarEx = editorExercicios(alvo.querySelector('.ft-ex'), st);
  alvo.querySelectorAll('[data-ft-m]').forEach(b => b.onclick = async () => {
    const k = b.dataset.ftM, n = st.exercicios.filter(x => x.m === k).length;
    if (st.sel.has(k)) {
      if (n && !await confirmModal({ title: `Tirar ${b.textContent}?`, message: `${n === 1 ? 'O exercício' : `Os ${n} exercícios`} de ${b.textContent} ${n === 1 ? 'sai' : 'saem'} da ficha de ${DIAS[d]}.`, confirmText: 'Tirar', cancelText: 'Manter' })) return;
      st.sel.delete(k); st.exercicios = st.exercicios.filter(x => x.m !== k);
    } else st.sel.add(k);
    b.classList.toggle('sel', st.sel.has(k));
    st.aoMudar(); pintarEx();
  });
  estado();
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 3: GRAVAR SOZINHO
// ═══════════════════════════════════════════════════════════════
let _pendentes = {}, _timer = null, _gravando = 0, _falhou = false;
function mudou(d) {
  _pendentes[d] = structuredClone(_ficha[d]);
  clearTimeout(_timer); _timer = setTimeout(gravarAgora, 800);
  estado();
}
async function gravarAgora() {
  clearTimeout(_timer);
  const vai = _pendentes;
  if (!Object.keys(vai).length) return;
  _pendentes = {}; _gravando++; _falhou = false; estado();
  try { await salvarDias(vai); }
  catch (e) {
    console.warn('[ficha]', e);
    _pendentes = { ...vai, ..._pendentes };   // o que mudou depois vale por cima
    _falhou = true;
  }
  _gravando--; estado();
  if (!_gravando && !_falhou && !Object.keys(_pendentes).length && _mod === 'musculacao') mentor();
}
function estado() {
  const el = _raiz?.querySelector('.ft-estado');
  if (!el) return;
  if (_falhou) {
    el.innerHTML = '<button type="button" class="ft-bt ft-limpar">Não salvou. Tentar de novo</button>';
    el.firstChild.onclick = () => gravarAgora();
  } else el.textContent = _gravando || Object.keys(_pendentes).length ? 'Salvando…' : temTreino(_ficha?.[_dia]) ? 'Salvo ✓' : '';
}
// Saiu do app com mudança ainda na espera: manda na hora
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') gravarAgora(); });
// O Pet mexeu na ficha: a tela aberta relê
document.addEventListener('falcon:ficha-mudou', () => { if (_raiz?.isConnected && _mod === 'musculacao') { const d = _dia; montarAtividadeFisica(_raiz).then(() => { if (_dia !== d && _ficha) { _dia = d; desenhar(); } }); } });
