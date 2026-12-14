// ═══════════════════════════════════════════════════════════════
// VISÃO · Listas, datas e horários do Falcon no app inteiro (14/12, Élton)
// Nada de lista/calendário/relógio do celular: todo <select>, <input type="date"> e
// <input type="time"> vira um botão no formato do app que abre a folha do Falcon.
// O campo original continua no formulário (escondido), com o valor de sempre, e recebe
// 'input' e 'change' quando a pessoa escolhe — o resto do código não muda nada.
// Pra manter o nativo num campo específico: data-nativo.
// ═══════════════════════════════════════════════════════════════
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1 — abrirLista (a folha com as opções)
// BLOCO 2 — trocar cada <select> por um botão
// BLOCO 3 — horários (<input type="time">) e datas no app inteiro
// ─────────────────────────────────────────────────────────────
import { trapModalBack } from './modal-voltar.js';
import { datasDoFalcon } from './seletor-data.js';
import { openTimePicker } from './seletor-horario.js';

const _esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// === BLOCO 1: abrirLista — Promise<valor | null> ===
export function abrirLista(sel, titulo = '') {
  return new Promise(resolve => {
    const grupos = [];
    for (const el of sel.children) {
      if (el.tagName === 'OPTGROUP') grupos.push({ rot: el.label, ops: [...el.children] });
      else if (el.tagName === 'OPTION') { if (!grupos.length || grupos[grupos.length - 1].rot) grupos.push({ rot: '', ops: [] }); grupos[grupos.length - 1].ops.push(el); }
    }
    const atual = sel.value;
    const ov = document.createElement('div');
    ov.className = 'modal-overlay fl-overlay';
    ov.innerHTML = `<div class="modal fl-folha" role="dialog" aria-label="${_esc(titulo || 'Escolher')}">
      ${titulo ? `<div class="fl-tit">${_esc(titulo)}</div>` : ''}
      <div class="fl-lista">${grupos.map(g => `${g.rot ? `<div class="fl-grupo">${_esc(g.rot)}</div>` : ''}${g.ops.map(o => {
        const i = [...sel.options].indexOf(o), on = o.value === atual && o.selected;
        return `<button type="button" class="fl-op${on ? ' fl-on' : ''}" data-i="${i}"${o.disabled ? ' disabled' : ''}><span>${_esc(o.textContent.trim())}</span>${on ? '<i aria-hidden="true">✓</i>' : ''}</button>`;
      }).join('')}`).join('')}</div>
      <div class="modal-actions"><button type="button" class="btn-secondary" data-x>Cancelar</button></div>
    </div>`;
    document.body.appendChild(ov);
    let fim = false;
    const fechar = trapModalBack(() => { ov.remove(); if (!fim) resolve(null); });
    ov.querySelector('.fl-on')?.scrollIntoView({ block: 'center' });
    ov.addEventListener('click', e => {
      if (e.target === ov || e.target.closest('[data-x]')) return fechar();
      const b = e.target.closest('[data-i]'); if (!b || b.disabled) return;
      fim = true; resolve(sel.options[Number(b.dataset.i)]?.value ?? null); fechar();
    });
  });
}

// === BLOCO 2: <select> → botão do Falcon ===
const _tituloDe = el => {
  const lb = el.closest('label');
  const t = lb?.querySelector('.cf-lbl, .mt-rot2, .input-field-label, span')?.textContent || el.getAttribute('aria-label') || '';
  return t.trim().replace(/[:?]?\s*$/, m => m.includes('?') ? '?' : '');
};
const _descSel = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
const _descIdx = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
function _trocarSelect(sel) {
  if (sel.dataset.fsOk || sel.dataset.nativo != null || sel.multiple) return;
  sel.dataset.fsOk = '1';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `${sel.className} fl-btn`.trim();
  btn.setAttribute('aria-label', sel.getAttribute('aria-label') || _tituloDe(sel) || 'Escolher');
  const rotulo = () => {
    const o = sel.options[_descIdx.get.call(sel)];
    btn.innerHTML = `<span>${_esc(o ? o.textContent.trim() : 'Escolher…')}</span><i aria-hidden="true">▾</i>`;
    btn.classList.toggle('fl-vazio', !o || !o.value);
    btn.disabled = sel.disabled; btn.hidden = sel.hidden; btn.style.display = sel.style.display === 'none' ? 'none' : '';
  };
  // Se o código mudar o valor por fora, o botão acompanha
  Object.defineProperty(sel, 'value', { configurable: true, get() { return _descSel.get.call(this); }, set(v) { _descSel.set.call(this, v); rotulo(); } });
  Object.defineProperty(sel, 'selectedIndex', { configurable: true, get() { return _descIdx.get.call(this); }, set(v) { _descIdx.set.call(this, v); rotulo(); } });
  new MutationObserver(rotulo).observe(sel, { attributes: true, attributeFilter: ['disabled', 'hidden', 'style'], childList: true, subtree: true });
  sel.addEventListener('change', rotulo);
  sel.classList.add('fd-oculto');
  sel.tabIndex = -1;
  sel.insertAdjacentElement('afterend', btn);
  rotulo();
  btn.addEventListener('click', async e => {
    e.preventDefault(); e.stopPropagation();
    if (sel.disabled) return;
    const v = await abrirLista(sel, _tituloDe(sel));
    if (v == null || v === sel.value) return;
    sel.value = v;
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

// === BLOCO 3: horários e o resto do app ===
const _descInp = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
function _trocarHora(inp) {
  if (inp.dataset.fhOk || inp.dataset.nativo != null) return;
  inp.dataset.fhOk = '1';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `${inp.className} fd-btn`.trim();
  btn.setAttribute('aria-label', inp.getAttribute('aria-label') || 'Escolher horário');
  const rotulo = () => { const v = _descInp.get.call(inp); btn.innerHTML = `<span>${v ? _esc(v.slice(0, 5)) : 'Escolher horário'}</span><i aria-hidden="true">🕐</i>`; btn.classList.toggle('fd-vazio', !v); btn.disabled = inp.disabled; };
  Object.defineProperty(inp, 'value', { configurable: true, get() { return _descInp.get.call(this); }, set(v) { _descInp.set.call(this, v); rotulo(); } });
  inp.classList.add('fd-oculto');
  inp.tabIndex = -1;
  inp.insertAdjacentElement('afterend', btn);
  rotulo();
  btn.addEventListener('click', async e => {
    e.preventDefault(); e.stopPropagation();
    if (inp.disabled) return;
    const v = await openTimePicker(_descInp.get.call(inp), { title: _tituloDe(inp) });
    if (!v) return;
    inp.value = v;
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

export function ligarSeletores(raiz = document.documentElement) {
  const passar = () => {
    raiz.querySelectorAll('select:not([data-fs-ok])').forEach(_trocarSelect);
    raiz.querySelectorAll('input[type="time"]:not([data-fh-ok])').forEach(_trocarHora);
  };
  passar();
  datasDoFalcon(raiz);
  if (raiz.__fsObs) return;
  raiz.__fsObs = new MutationObserver(passar);
  raiz.__fsObs.observe(raiz, { childList: true, subtree: true });
}

ligarSeletores();
