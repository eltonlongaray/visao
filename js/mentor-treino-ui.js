// ─── ÍNDICE ──────────────────────────────────────────────────
// 🧠 MENTOR DO TREINO (Élton, 30/12/2026): o quadro em Musculação e a frase do Pet.
// As contas são do mentor-treino.js. No máximo 3 dicas, e nenhuma muda a ficha.
// BLOCO 1 — BUSCAR E MONTAR AS DICAS
// BLOCO 2 — QUADRO NA TELA
// BLOCO 3 — FRASE DO PET
// ─────────────────────────────────────────────────────────────
import { getProfile, fetchTreinos, dayId } from './banco-dados.js';
import { DIAS, getFicha } from './ficha-treino.js';
import { nomeMusculo, fmtExercicio } from './treino-registro.js';
import { analisar, SEMANAS } from './mentor-treino.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const lista = (a) => a.length > 1 ? `${a.slice(0, -1).join(', ')} e ${a[a.length - 1]}` : a[0] || '';
const noDia = (d) => `${d === 0 || d === 6 ? 'no' : 'na'} ${DIAS[d]}`;
const doDia = (d) => `${d === 0 || d === 6 ? 'do' : 'da'} ${DIAS[d]}`;
const MAX = 3;

// ═══════════════════════════════════════════════════════════════
// BLOCO 1: BUSCAR E MONTAR AS DICAS
// ═══════════════════════════════════════════════════════════════
export async function carregarMentor(perfil, ficha) {
  const hoje = new Date(), ini = new Date(hoje); ini.setDate(ini.getDate() - 7 * SEMANAS);
  const [p, treinos] = await Promise.all([perfil || getProfile(), fetchTreinos(ini, hoje)]);
  return analisar({ treinos, ficha: ficha || getFicha(p), desde: p?.fichaDesde || {}, faltas: p?.faltas, hoje: dayId(hoje) });
}

const _tempo = (dias) => { const m = Math.floor(dias / 30); return m >= 2 ? `${m} meses` : `${Math.floor(dias / 7)} semanas`; };
function _dicaFalta(f, passada) {
  const mus = lista(f.musculos.map(nomeMusculo));
  const oque = f.inteiro ? `${passada ? 'Semana passada, não' : 'Não'} achei registro do treino ${doDia(f.dow)} (${mus}).` : `${passada ? 'Semana passada, n' : 'N'}${noDia(f.dow).slice(1)}, faltou ${mus}.`;
  const fazer = passada ? 'Vê se consegue encaixar nesta semana.'
    : f.encaixe != null ? `Dá pra encaixar ${f.encaixeHoje ? 'hoje' : noDia(f.encaixe)}?`
    : 'A semana não tem mais dia livre: junta com outro treino ou deixa pra próxima.';
  return { ic: '📋', txt: `${oque} ${fazer}` };
}
function _dicaCarga(c) {
  const nome = fmtExercicio({ nome: c.x.nome, parte: c.x.parte, equip: c.x.equip }), kg = String(c.kg).replace('.', ',');
  const fazer = c.r >= 12 ? `Tu já faz ${c.r} repetições: sobe um pouco o peso e volta pra 8.`
    : 'Tenta 12 repetições com esse peso. Se der, sobe um pouco e volta pra 8.';
  return { ic: '🏋️', txt: `${nome}: ${kg} kg há ${_tempo(c.dias)}. ${fazer}` };
}
export function dicas(a) {
  if (a.dor) return [{ ic: '🤕', txt: 'Tu me contou que estava com dor ou doente. Pega leve, não força carga e procura um profissional de saúde se não passar.' }];
  const cargas = a.cargas.map(_dicaCarga), faltas = a.faltou.map(f => _dicaFalta(f, a.passada));
  // Sobra sempre um lugar pra carga, se tiver
  const nf = Math.min(faltas.length, cargas.length ? MAX - 1 : MAX);
  return [...faltas.slice(0, nf), ...cargas.slice(0, MAX - nf)];
}
function _semDica(a) {
  if (!a.naFicha) return 'Monta a ficha da semana aqui embaixo. Aí eu comparo com o que tu treinou e te digo o que faltou.';
  if (!a.registros) return 'Quando marcar a academia no Ritual, me diz o que tu treinou. É com isso que eu te acompanho.';
  return a.passada ? '✅ Semana passada fechada, sem treino faltando. Bora pra mais uma.' : '✅ Nada faltando até aqui. Segue assim.';
}
const _resumo = (a) => `${a.passada ? 'Semana passada' : 'Esta semana'}: treinou ${a.feitos} ${a.feitos === 1 ? 'dia' : 'dias'}${a.naFicha ? ` · a ficha tem ${a.naFicha}` : ''}`;

// ═══════════════════════════════════════════════════════════════
// BLOCO 2: QUADRO NA TELA
// ═══════════════════════════════════════════════════════════════
let _vez = 0;
export async function pintarMentor(box, perfil, ficha) {
  if (!box) return;
  const vez = ++_vez, cab = '<div class="mtr-top"><b>🧠 Mentor do treino</b></div>';
  if (!box.firstChild) box.innerHTML = `<div class="ft-card mtr">${cab}<div class="tr-dica">Vendo os teus treinos…</div></div>`;
  let html;
  try {
    const a = await carregarMentor(perfil, ficha), ds = dicas(a);
    html = `<div class="mtr-res">${_resumo(a)}</div>${ds.length ? ds.map(d => `<div class="mtr-dica"><span aria-hidden="true">${d.ic}</span><span>${esc(d.txt)}</span></div>`).join('') : `<div class="mtr-dica">${esc(_semDica(a))}</div>`}`;
  } catch (e) { console.warn('[mentor]', e); html = '<div class="tr-dica">Não deu pra ver os teus treinos agora.</div>'; }
  if (vez === _vez && box.isConnected) box.innerHTML = `<div class="ft-card mtr">${cab}${html}</div>`;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 3: FRASE DO PET
// ═══════════════════════════════════════════════════════════════
export async function textoMentor() {
  const a = await carregarMentor(), ds = dicas(a);
  return `🧠 <b>Mentor do treino</b><br>${_resumo(a)}<br>${ds.length ? ds.map(d => `${d.ic} ${esc(d.txt)}`).join('<br>') : esc(_semDica(a))}`;
}
