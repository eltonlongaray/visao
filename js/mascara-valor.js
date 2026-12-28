// (28/12, Élton) Campo de valor em reais enche sozinho, igual app de banco:
// digita só os números e a vírgula (centavos) e o ponto (milhar) entram sozinhos.
// Vale pra todo campo com a classe rx-valor. Roda antes dos outros ouvintes (captura).
const fmt = dig => {
  dig = dig.replace(/\D/g, '').replace(/^0+/, '').slice(0, 11);
  if (!dig) return '';
  dig = dig.padStart(3, '0');
  const int = dig.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${int},${dig.slice(-2)}`;
};
// Valor que já vem preenchido (ex.: 113,29 ou 1234.5) ganha o ponto do milhar
const arruma = v => {
  const s = String(v || '').trim(); if (!s || !/\d/.test(s)) return s;
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s);
  return Number.isFinite(n) ? n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : s;
};
const ehValor = el => el?.tagName === 'INPUT' && el.classList.contains('rx-valor') && !el.dataset.semMascara;
document.addEventListener('input', e => {
  const el = e.target; if (!ehValor(el)) return;
  const novo = fmt(el.value);
  if (novo !== el.value) { el.value = novo; try { el.setSelectionRange(novo.length, novo.length); } catch (_) {} }
}, true);
document.addEventListener('focusin', e => {
  const el = e.target; if (!ehValor(el)) return;
  el.setAttribute('inputmode', 'numeric');
  const v = arruma(el.value); if (v !== el.value) el.value = v;
  setTimeout(() => { try { el.setSelectionRange(el.value.length, el.value.length); } catch (_) {} }, 0);
}, true);
