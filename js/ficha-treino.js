// ─── ÍNDICE ──────────────────────────────────────────────────
// 📋 FICHA DE TREINO por dia da semana (Élton, 29/12/2026): os DADOS.
// Fica em profile.extra.fichaTreino, sem SQL: { "0".."6": { musculos, exercicios } }
// (0 = domingo, como no Date). fichaDesde: { dia: 'AAAA-MM-DD' } = desde quando vale (mentor). Exercício = o mesmo formato do treino registrado:
// { m, nome, s, r, kg, corpo, parte, pos, equip, pegada, uni }.
// A tela é ficha-treino-ui.js; o Pet é pet-ficha.js; o pop-up do Ritual usa treinoDoDia.
// BLOCO 1 — LER
// BLOCO 2 — GRAVAR (um dia de cada vez, sem apagar os outros)
// ─────────────────────────────────────────────────────────────
import { getProfile, setProfile, dayId } from './banco-dados.js';

// ═══════════════════════════════════════════════════════════════
// BLOCO 1: LER
// ═══════════════════════════════════════════════════════════════
export const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
export const ORDEM = [1, 2, 3, 4, 5, 6, 0];   // a semana do app começa na segunda

export function limparDia(d) {
  const exercicios = (d?.exercicios || []).filter(x => x?.nome && x?.m)
    .map(x => Object.fromEntries(Object.entries(x).filter(([k, v]) => k !== 'kgCorpo' && v != null && v !== false && v !== '')));
  const musculos = [...new Set([...(d?.musculos || []), ...exercicios.map(x => x.m)])];
  return { musculos, exercicios };
}
export const treinoDoDia = (profile, dow) => limparDia(profile?.fichaTreino?.[String(dow)]);
export const temTreino = (d) => !!(d?.musculos?.length || d?.exercicios?.length);
export function getFicha(profile) { return Object.fromEntries(ORDEM.map(d => [d, treinoDoDia(profile, d)])); }

// ═══════════════════════════════════════════════════════════════
// BLOCO 2: GRAVAR
// ═══════════════════════════════════════════════════════════════
// Em fila: duas gravações seguidas nunca leem o perfil ao mesmo tempo.
let _fila = Promise.resolve();
// `dias` = { 1: {…}, 4: {…} }: só esses mudam. Devolve como eles estavam (pro Desfazer).
export function salvarDias(dias) {
  const vez = _fila.then(async () => {
    const p = (await getProfile()) || {};
    const ficha = { ...(p.fichaTreino || {}) }, antes = {}, desde = { ...(p.fichaDesde || {}) };
    for (const [d, v] of Object.entries(dias)) {
      antes[d] = limparDia(ficha[d]);
      const novo = limparDia(v);
      // Desde quando esse dia tem esses músculos: o mentor não cobra o que veio antes da ficha
      if (!temTreino(novo)) delete desde[d];
      else if ([...novo.musculos].sort().join() !== [...antes[d].musculos].sort().join()) desde[d] = dayId();
      if (temTreino(novo)) ficha[d] = novo; else delete ficha[d];
    }
    await setProfile({ fichaTreino: ficha, fichaDesde: desde });
    return antes;
  });
  _fila = vez.catch(() => {});
  return vez;
}
