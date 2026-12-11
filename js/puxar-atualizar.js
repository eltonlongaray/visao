// ═══════════════════════════════════════════════════════════════
// puxar-atualizar.js — puxar a tela pra baixo atualiza (Élton, 11/12/2026)
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1: QUEM ATUALIZA (a tela aberta registra o que fazer; sem tela aberta, recarrega o app)
// BLOCO 2: GESTO (só quando a lista já está no topo; bolinha com a seta mostra quanto falta)
// ═══════════════════════════════════════════════════════════════

// === BLOCO 1: QUEM ATUALIZA ===
const _pilha = [];   // a última tela aberta que registrou é a que atualiza
export function aoPuxar(fn) {
  _pilha.push(fn);
  return () => { const i = _pilha.lastIndexOf(fn); if (i >= 0) _pilha.splice(i, 1); };
}
async function _atualizar() {
  const fn = _pilha[_pilha.length - 1];
  if (fn) return fn();
  if (!document.querySelector('.modal-overlay')) location.reload();   // na Home: recarrega tudo
}

// === BLOCO 2: GESTO ===
const LIMITE = 70;
let _y0 = null, _dy = 0, _ind = null, _ocupado = false;

function _rolavel(el) {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    const s = getComputedStyle(n);
    if (/(auto|scroll)/.test(s.overflowY) && n.scrollHeight > n.clientHeight + 1) return n;
  }
  return document.scrollingElement;
}
function _bolinha() {
  if (_ind) return _ind;
  _ind = document.createElement('div');
  _ind.className = 'puxar-ind';
  _ind.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/></svg>';
  document.body.appendChild(_ind);
  return _ind;
}
function _mostrar(px, pronto) {
  const b = _bolinha();
  b.style.transform = `translate(-50%, ${px - 50}px) rotate(${px * 4}deg)`;
  b.style.opacity = String(Math.min(1, px / LIMITE));
  b.classList.toggle('pronto', pronto);
}
function _esconder() { if (_ind) { _ind.classList.remove('girando', 'pronto'); _ind.style.transform = 'translate(-50%, -60px)'; _ind.style.opacity = '0'; } }

export function ligarPuxarAtualizar() {
  document.addEventListener('touchstart', e => {
    _y0 = null; _dy = 0;
    if (_ocupado || e.touches.length !== 1) return;
    const t = e.target;
    if (t.closest?.('input, textarea, select, [contenteditable], .no-puxar, #visao-pet, #cf-pop')) return;
    // folha pequena por cima (formulário, menu) não atualiza: só tela cheia ou a Home
    const ov = t.closest?.('.modal-overlay');
    if (ov && ov !== [...document.querySelectorAll('.modal-overlay')].pop()) return;
    if (_rolavel(t).scrollTop > 0) return;
    _y0 = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (_y0 == null) return;
    _dy = e.touches[0].clientY - _y0;
    if (_dy <= 0) { _esconder(); return; }
    const px = Math.min(_dy * 0.5, 90);
    _mostrar(px, px >= LIMITE);
  }, { passive: true });
  document.addEventListener('touchend', async () => {
    if (_y0 == null) return;
    const px = Math.min(_dy * 0.5, 90); _y0 = null;
    if (px < LIMITE) return _esconder();
    _ocupado = true;
    _bolinha().classList.add('girando');
    try { await _atualizar(); } catch { /* a tela mostra o erro dela */ }
    finally { _ocupado = false; setTimeout(_esconder, 250); }
  });
}
