// ═══════════════════════════════════════════════════════════════
// VISÃO · Organização Financeira — card da Home (Élton, 09/12/2026)
// ═══════════════════════════════════════════════════════════════
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1: CARDS (o que tem dentro)
// BLOCO 2: TELA (abre por cima, igual à Agenda) + Planejamento financeiro
// ─────────────────────────────────────────────────────────────
// Pedido do Élton (09/12): o card chama "Organização Financeira" e dentro tem
//  • 📊 Controle financeiro: as transações (gasto, ganho, transferência), tudo junto,
//    pessoal e negócio na mesma lista (controle-financeiro.js). Acabou a divisão
//    Pessoal × Profissional e o card de Entradas.
//  • 🎯 Planejamento financeiro: o Raio-X do mês + os planos que ainda vão ser feitos (EM BREVE).
//  • 📚 Educação financeira: ainda vamos organizar (EM BREVE).
import { showToast } from '../aviso-tela.js';
import { trapModalBack } from '../modal-voltar.js';

// === BLOCO 1: CARDS ===
const CARDS = [
  ['controle', '📊', 'Controle financeiro', 'Seus gastos, ganhos e transferências, por semana ou por mês. O Mercado Pago entra sozinho'],
  ['planejamento', '🎯', 'Planejamento financeiro', 'Raio-X do mês, reserva, objetivos e investimentos'],
  ['educacao', '📚', 'Educação financeira', 'Aprenda a cuidar do seu dinheiro, passo a passo', 'EM BREVE'],
];
// Planos que ainda vão ser feitos (Élton, 18/11), todos EM BREVE
const PLANOS = [
  ['🛟', 'Reserva financeira', 'Monte e acompanhe sua reserva financeira'],
  ['✈️', 'Viagem', 'Planeje quanto guardar por mês pra viajar'],
  ['🚗', 'Comprar um carro', 'Planeje a entrada, as parcelas e o prazo'],
  ['🏠', 'Comprar uma casa', 'Planeje a entrada, o financiamento e o prazo'],
  ['📦', 'Mudança', 'Pra outra cidade, outro estado ou outro país'],
  ['🎉', 'Organizar um evento', 'Casamento, 15 anos, aniversário e outras festas'],
  ['📈', 'Investimentos', 'Planeje seus investimentos no mercado financeiro'],
];
const _card = (attr, ic, nome, desc, tag = '') => `
    <button class="fr-hubcard" ${attr} type="button">
      <span class="fr-hub-ic">${ic}</span>
      <span class="fr-hub-tx"><b>${nome}</b><small>${desc}</small></span>
      ${tag ? `<span class="fr-hub-tag">${tag}</span>` : ''}
    </button>`;

// === BLOCO 2: TELA ===
const SVG_VOLTAR = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M11 19l-7-7 7-7"/></svg>`;

function _abrirTela(id, titulo, corpo, onClick) {
  if (document.getElementById(id)) return;
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = id;
  ov.innerHTML = `<div class="modal ag-modal"><div class="ag-corpo">
    <div class="ag-header">
      <button class="fr-voltar" data-fin-voltar type="button" aria-label="Voltar">${SVG_VOLTAR}</button>
      <div class="ag-title">${titulo}</div>
    </div>
    <div class="ag-scroll fin-screen"><div class="fr-hub fin-hub">${corpo}</div></div>
  </div></div>`;
  document.body.appendChild(ov);
  trapModalBack(() => ov.remove());
  ov.querySelector('[data-fin-voltar]').addEventListener('click', () => history.back());
  ov.querySelector('.fin-hub').addEventListener('click', onClick);
}
const _emBreve = nome => showToast(`${nome} está em desenvolvimento. Em breve! 🦅`, 'info');

export function abrirFinanceiroTela() {
  _abrirTela('financeiro-ov', '💰 Organização Financeira', CARDS.map(([k, ic, n, d, tag]) => _card(`data-fin-ir="${k}"`, ic, n, d, tag)).join(''), (e) => {
    const c = e.target.closest('[data-fin-ir]'); if (!c) return;
    const ir = c.dataset.finIr;
    if (ir === 'controle') import('../controle-financeiro.js').then(m => m.abrirControle()).catch(er => showToast(er.message, 'error'));
    else if (ir === 'planejamento') abrirPlanejamento();
    else _emBreve('A Educação financeira');
  });
}

export function abrirPlanejamento() {
  // (04/12) O Raio-X vem primeiro: tudo o que entra e sai por mês, até as dívidas
  const corpo = _card('data-fin-raiox', '🩻', 'Raio-X do mês', 'Tudo o que você ganha e gasta, até as dívidas: veja se sobra, se empata ou se falta', 'COMECE AQUI')
    + PLANOS.map(([ic, n, d]) => _card(`data-fin-card="${n}"`, ic, n, d, 'EM BREVE')).join('');
  _abrirTela('fin-plan-ov', '🎯 Planejamento financeiro', corpo, (e) => {
    if (e.target.closest('[data-fin-raiox]')) { import('../raio-x.js').then(m => m.abrirRaioX()).catch(er => showToast(er.message, 'error')); return; }
    const c = e.target.closest('[data-fin-card]');
    if (c) _emBreve(c.dataset.finCard);
  });
}

// Link antigo #/financeiro (da época da aba): vai pra Home e abre por cima
export function renderFinanceiro() {
  location.replace('#/home');
  setTimeout(abrirFinanceiroTela, 350);
}
