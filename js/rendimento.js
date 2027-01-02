// ─── ÍNDICE ──────────────────────────────────────────────────
// (02/01/2027, Élton) Rendimento automático dos cofrinhos, do jeito do banco: todo dia útil, o CDI do dia (Banco
// Central, série 12) × o percentual do cofrinho, sobre o saldo do fim do dia anterior. É ESTIMATIVA: o Mercado Pago
// não informa o rendimento, e a conferência corrige os centavos. Conta pura (testes/rendimento), fora a busca do CDI.
//   regra = { desde, pct, teto?, ate?, condicao?, cumpre? } · pct 0 = não rende · geral:true = volta pra regra geral
//   fin_raiox.dados.rende_geral = [regras] e cofres[id].rende = [regras]: mudar a regra vale do dia em diante
// BLOCO 1 — REGRA DO DIA
// BLOCO 2 — RENDIMENTO E LÍQUIDO
// BLOCO 3 — CDI DO BANCO CENTRAL
// ─────────────────────────────────────────────────────────────
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const PADRAO = 100;   // acima do teto, fora do prazo ou sem cumprir a condição, rende a taxa comum

// === BLOCO 1: REGRA DO DIA ===
const _noDia = (l, dia) => [...(l || [])].filter(r => r.desde <= dia).sort((a, b) => a.desde.localeCompare(b.desde)).pop();
export function regraDoDia(geral, doCofre, dia) { const r = _noDia(doCofre, dia); return r && !r.geral ? r : _noDia(geral, dia) || null; }
// Nova regra: a primeira vale desde sempre; as outras, de hoje em diante. Mudou de novo no mesmo dia, troca.
export function porRegra(lista, regra, hoje) {
  const l = lista || [], velhas = l.filter(r => r.desde !== hoje);
  if (l.length === 1 && l[0].em === hoje) return [{ ...regra, desde: l[0].desde, em: hoje }];   // corrigiu no mesmo dia em que criou
  return [...velhas, { ...regra, desde: l.length ? hoje : '', em: hoje }];
}
// Quanto rende por dia, em dinheiro
export function rendeNoDia(saldo, cdi, r, dia) {
  if (!r || !(r.pct > 0) || !(saldo > 0)) return 0;
  const turbo = !(r.ate && dia > r.ate) && !(r.condicao && r.cumpre === false), pct = turbo || r.pct < PADRAO ? r.pct : PADRAO;
  const dentro = turbo && r.teto > 0 ? Math.min(saldo, r.teto) : saldo;
  return cdi / 100 * (dentro * pct + (saldo - dentro) * Math.min(PADRAO, pct)) / 100;
}

// === BLOCO 2: RENDIMENTO E LÍQUIDO ===
// valor/em = último saldo informado · movs = [{ t, d }] do cofrinho · cdi = { 'AAAA-MM-DD': % ao dia } (só dias úteis)
export function rendimentos({ valor, em, movs, cdi, regra, hoje }) {
  const T = Date.parse(em), ini = iso(new Date(T)), l = movs.filter(x => x.t > T).map(x => ({ dia: iso(new Date(x.t)), d: x.d })).sort((a, b) => a.dia.localeCompare(b.dia)), out = [];
  let s = Number(valor) || 0, k = 0;
  for (const dia of Object.keys(cdi || {}).sort()) {
    if (dia <= ini || dia > hoje) continue;
    for (; k < l.length && l[k].dia < dia; k++) s += l[k].d;
    const v = rendeNoDia(s, cdi[dia], regra(dia), dia); if (v) { out.push({ dia, v }); s += v; }
  }
  return out;
}
// IR só sobre o rendimento, pelo tempo de cada depósito, e só quando tira. Mercado Pago não cobra IOF.
export const aliquota = dias => dias <= 180 ? 0.225 : dias <= 360 ? 0.2 : dias <= 720 ? 0.175 : 0.15;
// Quanto do saldo de agora é rendimento: soma o que rendeu e tira a parte que já saiu nos resgates
export function rendeuNoSaldo({ ajustes, movs, dias }) {
  const ev = [...(ajustes || []).filter(a => a.para !== null).map(a => ({ t: Date.parse(a.em), a })), ...movs.map(m => ({ t: m.t, d: m.d })), ...dias.map(x => ({ t: Date.parse(x.dia + 'T00:00:01'), r: x.v }))].sort((a, b) => a.t - b.t);
  let s = null, r = 0;
  for (const e of ev) {
    if (e.a) { r += e.a.rendeu || 0; if (e.a.motivo === 'rendimento' && e.a.de !== null) r += e.a.para - e.a.de; s = e.a.para; r = Math.max(0, Math.min(r, s)); }
    else if (s === null) continue;
    else if (e.r) { s += e.r; r += e.r; }
    else { if (e.d < 0) r = s > 0 ? Math.max(0, r * (1 + e.d / s)) : 0; s += e.d; }
  }
  return Math.max(0, r);
}
export function liquido({ saldo, rendeu, movs, hoje }) {
  const H = Date.parse(hoje + 'T12:00:00'), lotes = [];
  for (const m of [...movs].sort((a, b) => a.t - b.t)) {
    if (m.d > 0) { lotes.push({ t: m.t, v: m.d }); continue; }
    let f = -m.d; while (f > 0.001 && lotes.length) { const u = Math.min(f, lotes[0].v); lotes[0].v -= u; f -= u; if (lotes[0].v < 0.001) lotes.shift(); }   // sai primeiro o mais antigo
  }
  const soma = lotes.reduce((a, l) => a + l.v, 0), tx = soma ? lotes.reduce((a, l) => a + l.v / soma * aliquota(Math.floor((H - l.t) / 864e5)), 0) : aliquota(0);
  const ir = Math.round(Math.max(0, rendeu) * tx * 100) / 100;
  return { ir, liquido: Math.round((saldo - ir) * 100) / 100 };
}

// === BLOCO 3: CDI DO BANCO CENTRAL ===
// Fica guardado no aparelho. Busca de novo no máximo de 3 em 3 horas. O CDI de um dia sai no dia útil seguinte.
const K = 'falcon_cdi';
export function cdiGuardado() { try { const c = JSON.parse(localStorage.getItem(K) || 'null'); return c?.serie ? c : { serie: {}, ini: '', em: 0 }; } catch (_) { return { serie: {}, ini: '', em: 0 }; } }
export async function lerCdi(ini, hoje = iso(new Date())) {
  const c = cdiGuardado(), tem = c.ini && c.ini <= ini; if (tem && Date.now() - c.em < 3 * 3600e3) return c;
  const ult = Object.keys(c.serie).sort().pop(), de = tem && ult ? ult : ini, br = d => d.split('-').reverse().join('/');
  const ctl = new AbortController(), fim = setTimeout(() => ctl.abort(), 12e3);
  try {
    const r = await fetch(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados?formato=json&dataInicial=${br(de)}&dataFinal=${br(hoje)}`, { signal: ctl.signal });
    if (!r.ok && r.status !== 404) throw new Error('Banco Central ' + r.status);   // 404 = nenhum dia útil nesse intervalo
    const l = r.ok ? await r.json() : [], novo = { serie: tem ? { ...c.serie } : {}, ini: tem ? c.ini : ini, em: Date.now() };
    for (const x of Array.isArray(l) ? l : []) { const v = Number(x.valor); if (/^\d\d\/\d\d\/\d{4}$/.test(x.data) && v > 0 && v < 1) novo.serie[br2iso(x.data)] = v; }
    try { localStorage.setItem(K, JSON.stringify(novo)); } catch (_) {}
    return novo;
  } catch (e) { return { ...c, erro: e.message }; } finally { clearTimeout(fim); }
}
const br2iso = s => s.split('/').reverse().join('-');
