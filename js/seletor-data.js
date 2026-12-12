// ═══════════════════════════════════════════════════════════════
// VISÃO · Calendário do Falcon (12/12, Élton): troca o calendário do celular
// por uma folha que sobe de baixo, nas cores do app. Tocar no dia já escolhe.
// ═══════════════════════════════════════════════════════════════
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1 — openDatePicker (a folha com o mês)
// BLOCO 2 — datasDoFalcon (troca os campos de data por um botão)
// ─────────────────────────────────────────────────────────────
import { trapModalBack } from './modal-voltar.js';

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const pad = n => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const hojeISO = () => { const d = new Date(); return iso(d.getFullYear(), d.getMonth(), d.getDate()); };
export const dataBr = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? v.split('-').reverse().join('/') : '';

// ═══════════════════════════════════════════════════════════════
// BLOCO 1: openDatePicker — Promise<'AAAA-MM-DD' | null>
// ═══════════════════════════════════════════════════════════════
export function openDatePicker(valor = '', options = {}) {
  return new Promise(resolve => {
    const hoje = hojeISO();
    let sel = /^\d{4}-\d{2}-\d{2}$/.test(valor || '') ? valor : '';
    const base = (sel || hoje).split('-').map(Number);
    let ano = base[0], mes = base[1] - 1;

    const ov = document.createElement('div');
    ov.className = 'time-picker-overlay fd-overlay';
    ov.innerHTML = `<div class="time-picker-card fd-card" role="dialog" aria-label="Escolher data">
      <div class="time-picker-header">
        <button class="tp-btn-secondary" data-fd="cancelar" type="button">Cancelar</button>
        <button class="tp-btn-primary" data-fd="hoje" type="button">Hoje</button>
      </div>
      ${options.title ? `<div class="time-picker-title">${String(options.title).replace(/[<>&]/g, '')}</div>` : ''}
      <div class="fd-mes"><button class="fd-seta" data-fd="ant" type="button" aria-label="Mês anterior">‹</button><b class="fd-nome"></b><button class="fd-seta" data-fd="prox" type="button" aria-label="Próximo mês">›</button></div>
      <div class="fd-grade fd-sem">${SEMANA.map(s => `<span>${s}</span>`).join('')}</div>
      <div class="fd-grade fd-dias"></div>
    </div>`;
    document.body.appendChild(ov);
    document.body.classList.add('time-picker-open');

    const pintar = () => {
      ov.querySelector('.fd-nome').textContent = `${MESES[mes][0].toUpperCase() + MESES[mes].slice(1)} de ${ano}`;
      const ini = new Date(ano, mes, 1).getDay(), fim = new Date(ano, mes + 1, 0).getDate();
      let h = '<span></span>'.repeat(ini);
      for (let d = 1; d <= fim; d++) {
        const v = iso(ano, mes, d);
        h += `<button type="button" class="fd-dia${v === sel ? ' fd-sel' : ''}${v === hoje ? ' fd-hoje' : ''}" data-dia="${v}">${d}</button>`;
      }
      ov.querySelector('.fd-dias').innerHTML = h;
    };
    pintar();

    let fechado = false, pend = null;
    const fim = v => { if (fechado) return; fechado = true; ov.remove(); document.body.classList.remove('time-picker-open'); resolve(v); };
    const trap = trapModalBack(() => fim(pend));
    const fechar = v => { pend = v; trap(); };
    const mudaMes = n => { mes += n; if (mes < 0) { mes = 11; ano--; } if (mes > 11) { mes = 0; ano++; } pintar(); };

    ov.addEventListener('click', e => {
      if (e.target === ov) return fechar(null);
      const dia = e.target.closest('[data-dia]');
      if (dia) { sel = dia.dataset.dia; pintar(); return setTimeout(() => fechar(sel), 120); }
      const a = e.target.closest('[data-fd]')?.dataset.fd;
      if (a === 'cancelar') fechar(null);
      else if (a === 'hoje') fechar(hoje);
      else if (a === 'ant') mudaMes(-1);
      else if (a === 'prox') mudaMes(1);
    });
    // Arrastar pro lado troca o mês
    let x0 = null;
    const grade = ov.querySelector('.fd-dias');
    grade.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    grade.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 50) mudaMes(dx < 0 ? 1 : -1); });
  });
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 2: datasDoFalcon — cada <input type="date"> dentro de `raiz`
// ganha um botão com dd/mm/aaaa que abre o calendário do Falcon.
// O campo original continua no formulário (escondido) com o valor AAAA-MM-DD.
// ═══════════════════════════════════════════════════════════════
const _desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
function _trocar(inp) {
  if (inp.dataset.fdOk || inp.dataset.nativo != null) return;
  inp.dataset.fdOk = '1';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `${inp.className} fd-btn`.replace(/\bent-data\b/, '').trim();
  btn.setAttribute('aria-label', inp.getAttribute('aria-label') || 'Escolher data');
  const rotulo = () => { const v = _desc.get.call(inp); btn.innerHTML = `<span>${v ? dataBr(v) : 'Escolher data'}</span><i aria-hidden="true">📅</i>`; btn.classList.toggle('fd-vazio', !v); };
  // Se o código mudar o valor por fora, o botão acompanha
  Object.defineProperty(inp, 'value', { configurable: true, get() { return _desc.get.call(this); }, set(v) { _desc.set.call(this, v); rotulo(); } });
  inp.classList.add('fd-oculto');
  inp.tabIndex = -1;
  inp.insertAdjacentElement('afterend', btn);
  rotulo();
  btn.addEventListener('click', async e => {
    e.preventDefault(); e.stopPropagation();
    const titulo = inp.closest('label')?.querySelector('.cf-lbl, .mt-rot2')?.textContent || '';
    const v = await openDatePicker(_desc.get.call(inp), { title: titulo });
    if (!v) return;
    inp.value = v;
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    inp.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
export function datasDoFalcon(raiz, filtro = 'input[type="date"]') {
  if (!raiz) return;
  const passar = () => raiz.querySelectorAll(filtro).forEach(_trocar);
  passar();
  if (raiz.__fdObs) return;
  raiz.__fdObs = new MutationObserver(passar);
  raiz.__fdObs.observe(raiz, { childList: true, subtree: true });
}
