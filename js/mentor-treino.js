// ─── ÍNDICE ──────────────────────────────────────────────────
// 🧠 MENTOR DO TREINO (Élton, 30/12/2026): as CONTAS. Sem banco e sem tela.
// Compara a ficha da semana com o que a pessoa registrou. Regra fixa, não inventa treino.
// A tela e a frase do Pet ficam em mentor-treino-ui.js. Teste: testes/mentor-treino/rodar.mjs
// BLOCO 1 — DATAS
// BLOCO 2 — O QUE FALTOU DA FICHA
// BLOCO 3 — CARGA PARADA
// BLOCO 4 — TUDO JUNTO
// ─────────────────────────────────────────────────────────────

// ═══════════════════════════════════════════════════════════════
// BLOCO 1: DATAS ('AAAA-MM-DD', no dia local)
// ═══════════════════════════════════════════════════════════════
const _d = (id) => new Date(id + 'T12:00:00');
const _id = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const _mais = (id, n) => { const d = _d(id); d.setDate(d.getDate() + n); return _id(d); };
const _dow = (id) => _d(id).getDay();
const _entre = (a, b) => Math.round((_d(b) - _d(a)) / 864e5);
export const segundaDe = (id) => _mais(id, -((_dow(id) + 6) % 7));

// ═══════════════════════════════════════════════════════════════
// BLOCO 2: O QUE FALTOU DA FICHA
// ═══════════════════════════════════════════════════════════════
// A ficha nasceu em 29/12/2026: dia sem data de criação conta a partir dela
const FICHA_NASCEU = '2026-12-29';
export const SEMANAS = 16;

// Trocou o dia de treinar? Conta igual: o que vale é o músculo ter sido treinado na semana.
export function faltouNaSemana({ feitos, ficha, desde = {}, hoje }) {
  const passada = _dow(hoje) === 1;   // segunda: fecha a semana que passou
  const ini = passada ? _mais(hoje, -7) : segundaDe(hoje), dias = [0, 1, 2, 3, 4, 5, 6].map(n => _mais(ini, n));
  const daSemana = feitos.filter(f => f.dia >= ini && f.dia <= dias[6]);
  const plano = dias.filter(d => ficha[_dow(d)]?.musculos?.length && d >= (desde[_dow(d)] || FICHA_NASCEU));
  const jaFoi = plano.filter(d => d < hoje);
  const porDia = new Map();
  for (const m of new Set(jaFoi.flatMap(d => ficha[_dow(d)].musculos))) {
    const planejado = jaFoi.filter(d => ficha[_dow(d)].musculos.includes(m));
    const hojeTem = plano.includes(hoje) && ficha[_dow(hoje)].musculos.includes(m);
    const treinou = [...new Set(daSemana.filter(f => f.musculos.includes(m) && !(f.dia === hoje && hojeTem)).map(f => f.dia))];
    const falta = planejado.length - treinou.length;
    if (falta > 0) for (const d of planejado.filter(x => !treinou.includes(x)).slice(-falta)) porDia.set(d, [...(porDia.get(d) || []), m]);
  }
  // Dias livres daqui até domingo: sem treino na ficha e sem treino feito
  const livres = passada ? [] : dias.filter(d => d >= hoje && !ficha[_dow(d)]?.musculos?.length && !daSemana.some(f => f.dia === d));
  const faltou = [...porDia].sort(([a], [b]) => a < b ? -1 : 1).map(([d, musculos], i) => ({
    dow: _dow(d), musculos, inteiro: musculos.length === ficha[_dow(d)].musculos.length,
    encaixe: livres[i] ? _dow(livres[i]) : null, encaixeHoje: livres[i] === hoje,
  }));
  return { passada, faltou, feitos: new Set(daSemana.map(f => f.dia)).size, naFicha: [0, 1, 2, 3, 4, 5, 6].filter(n => ficha[n]?.musculos?.length).length };
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 3: CARGA PARADA
// ═══════════════════════════════════════════════════════════════
// Mesmo exercício (e mesma parte e aparelho) com a mesma carga há 4 semanas ou mais,
// em pelo menos 4 treinos, e sem aumentar as repetições. Só o que a pessoa ainda faz.
const PARADA_DIAS = 28, PARADA_TREINOS = 4, AINDA_FAZ = 14;
export function cargasParadas(feitos, hoje) {
  const porEx = new Map();
  for (const f of [...feitos].sort((a, b) => a.dia < b.dia ? -1 : 1)) for (const x of f.exercicios) {
    if (!(Number(x.kg) > 0)) continue;
    const k = [x.nome, x.parte || '', x.equip || ''].join('|'), l = porEx.get(k) || porEx.set(k, []).get(k);
    const ult = l[l.length - 1], v = { dia: f.dia, kg: Number(x.kg), r: Number(x.r) || 0, x };
    if (ult?.dia === f.dia) { if (v.kg > ult.kg) l[l.length - 1] = v; } else l.push(v);
  }
  const out = [];
  for (const l of porEx.values()) {
    const ult = l[l.length - 1];
    if (_entre(ult.dia, hoje) > AINDA_FAZ) continue;
    let i = l.length - 1;
    while (i > 0 && l[i - 1].kg === ult.kg) i--;
    const seq = l.slice(i), dias = _entre(seq[0].dia, ult.dia);
    if (dias < PARADA_DIAS || seq.length < PARADA_TREINOS) continue;
    if (seq[0].r && ult.r > seq[0].r) continue;   // mesma carga com mais repetições: está evoluindo
    out.push({ x: ult.x, kg: ult.kg, r: ult.r, dias });
  }
  return out.sort((a, b) => b.dias - a.dias);
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 4: TUDO JUNTO
// ═══════════════════════════════════════════════════════════════
// treinos: [{ dia, treino }] · faltas: profile.faltas (motivos que a pessoa contou ao Pet)
export function analisar({ treinos, ficha, desde, faltas, hoje }) {
  const feitos = treinos.filter(t => (t.treino?.modalidades || [t.treino?.modalidade]).includes('musculacao'))
    .map(t => ({ dia: t.dia, musculos: t.treino.musculos || [], exercicios: (t.treino.exercicios || []).filter(x => x?.nome) }));
  // Contou dor ou doença nas últimas 2 semanas: nada de cobrar nem de subir carga
  const dor = (Array.isArray(faltas) ? faltas : []).some(f => f?.motivo === 'saude' && f.em && _entre(_id(new Date(f.em)), hoje) <= 14);
  return { ...faltouNaSemana({ feitos, ficha, desde, hoje }), cargas: cargasParadas(feitos, hoje), dor, registros: feitos.length };
}
