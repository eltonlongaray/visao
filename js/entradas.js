// ═══════════════════════════════════════════════════════════════
// entradas.js — 💰 Entradas: tudo o que entrou, por fonte de renda (Élton, 04/12/2026)
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1: PERÍODO (semana seg→dom ou mês)
// BLOCO 2: BANCO (fin_entradas = o que a pessoa registra na mão)
// BLOCO 3: JUNTAR (Agenda + Mentoria + manual + Mercado Pago) e CRUZAR
// ─────────────────────────────────────────────────────────────
// Ideia do Élton ("o melhor dos dois mundos"): a pessoa registra o que quiser, o app fica
// conectado no Mercado Pago e cruza os dados pra garantir que nada ficou de fora — e que nada
// conta duas vezes. Regra do cruzamento: um movimento do MP com o MESMO valor de um registro
// (venda da Agenda, pagamento da Mentoria ou entrada manual) até 2 dias de diferença é o
// mesmo dinheiro → conta uma vez só, na fonte do registro.
// ═══════════════════════════════════════════════════════════════
import { supabase } from './config-supabase.js';

// === BLOCO 1: PERÍODO ===
const _pad = n => String(n).padStart(2, '0');
export const diaISO = d => `${d.getFullYear()}-${_pad(d.getMonth() + 1)}-${_pad(d.getDate())}`;
const _dia = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

// tipo 'semana' | 'mes'; ref = um dia (AAAA-MM-DD) dentro do período
export function periodo(tipo, ref) {
  const d = _dia(ref);
  if (tipo === 'mes') {
    const ini = new Date(d.getFullYear(), d.getMonth(), 1), fim = new Date(d.getFullYear(), d.getMonth() + 1, 0);
    return { tipo, ini: diaISO(ini), fim: diaISO(fim) };
  }
  const seg = new Date(d); seg.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const dom = new Date(seg); dom.setDate(seg.getDate() + 6);
  return { tipo, ini: diaISO(seg), fim: diaISO(dom) };
}
export function andar(p, n) {
  const d = _dia(p.ini);
  if (p.tipo === 'mes') return periodo('mes', diaISO(new Date(d.getFullYear(), d.getMonth() + n, 1)));
  d.setDate(d.getDate() + 7 * n); return periodo('semana', diaISO(d));
}
// Meses (AAAA-MM) que o período toca — pra buscar no Mercado Pago
export const mesesDo = p => [...new Set([p.ini.slice(0, 7), p.fim.slice(0, 7)])];
// Pra buscar no MP: o período + até 8 dias depois (a Uber paga na segunda a semana passada), sem mês futuro
export function mesesBusca(p) {
  const d = _dia(p.fim); d.setDate(d.getDate() + 8);
  const hoje = diaISO(new Date()).slice(0, 7);
  return [...new Set([...mesesDo(p), diaISO(d).slice(0, 7)])].filter(m => m <= hoje);
}
// Renda lançada pelo app (Élton, 09/12): ex. Uber paga na segunda a semana passada, já descontando o que
// ele recebeu em dinheiro. marca.ganho = quanto ganhou de verdade; marca.ref = último dia da semana trabalhada.
export const dataEfetiva = (m, marcas = {}) => marcas[m.id]?.ref || _diaLocal(m.data);
export const valorEfetivo = (m, marcas = {}) => Number(marcas[m.id]?.ganho) || m.valor;

// === BLOCO 2: BANCO ===
const _erro = e => new Error(/fin_entradas/.test(e?.message || '') && /does not exist|schema cache/i.test(e?.message || '')
  ? 'Falta rodar o SQL das Entradas (sql/fin-entradas.sql)' : (e?.message || 'Erro'));

export async function lerManuais(ini, fim) {
  const { data, error } = await supabase.from('fin_entradas').select('*').gte('data', ini).lte('data', fim)
    .order('data', { ascending: false }).order('created_at', { ascending: false });
  if (error) throw _erro(error);
  return data || [];
}
// Fontes que a pessoa já usou (pra sugerir no "de qual renda")
export async function fontesUsadas() {
  const { data, error } = await supabase.from('fin_entradas').select('fonte').order('created_at', { ascending: false }).limit(300);
  if (error) return [];
  return [...new Set((data || []).map(r => r.fonte))];
}
export async function salvarManual(e) {
  const row = {
    data: e.data, valor: Number(e.valor), fonte: String(e.fonte).trim().slice(0, 80),
    origem: ['dinheiro', 'banco', 'mp'].includes(e.origem) ? e.origem : 'dinheiro',
    banco: e.origem === 'banco' ? (String(e.banco || '').trim().slice(0, 60) || null) : null,
    descricao: String(e.descricao || '').trim().slice(0, 200) || null,
  };
  if (!(row.valor > 0)) throw new Error('Coloque o valor');
  if (!row.fonte) throw new Error('Escolha de qual renda é');
  const { data, error } = await supabase.from('fin_entradas').insert(row).select('*').single();
  if (error) throw _erro(error);
  return data;
}
export async function apagarManual(id) {
  const { error } = await supabase.from('fin_entradas').delete().eq('id', id);
  if (error) throw _erro(error);
}

// === BLOCO 3: JUNTAR E CRUZAR ===
export const SO_TRANSF = '__transf';
const _diasEntre = (a, b) => Math.abs((_dia(a) - _dia(b)) / 86400000);
const _diaLocal = ts => { const d = new Date(ts); return isNaN(d) ? '' : diaISO(d); };

// registros: [{ id, origem:'agenda'|'mentoria'|'manual', fonte, valor, data, titulo, sub, manualId? }]
// mp: itens do Mercado Pago (tipo entrada/transferencia, approved) · marcas: { [mpId]: { fonte } }
// Devolve { fontes:[{ nome, total, itens }], total, conferir:[itens do MP sem par e sem marca] }
export function juntar({ registros = [], mp = [], marcas = {}, p }) {
  const dentro = d => d >= p.ini && d <= p.fim;
  const regs = registros.filter(r => dentro(r.data) && Number(r.valor) > 0);
  const usados = new Set();
  const itens = regs.map(r => ({ ...r, valor: Number(r.valor) }));
  const conferir = [];
  for (const m of mp) {
    if (m.status !== 'approved' || !['entrada', 'transferencia'].includes(m.tipo)) continue;
    const data = dataEfetiva(m, marcas), val = valorEfetivo(m, marcas); if (!dentro(data)) continue;
    // Já tem registro com o mesmo valor até 2 dias de diferença? É o mesmo dinheiro.
    const par = itens.find(r => !usados.has(r) && Math.abs(r.valor - val) < 0.01 && _diasEntre(r.data, data) <= 2);
    if (par) { usados.add(par); par.noMp = true; continue; }
    const marca = marcas[m.id]?.fonte;
    if (marca === SO_TRANSF || String(marca || '').startsWith('__dev:')) continue;   // transferência ou devolução de aporte: não é renda
    if (marca) { itens.push({ id: 'mp-' + m.id, origem: 'mp', fonte: marca, valor: val, data, titulo: m.quem || (m.tipo === 'transferencia' ? 'Veio de outra conta sua' : 'Mercado Pago'), sub: '🔗 Mercado Pago', mpId: m.id }); continue; }
    conferir.push({ ...m, dataLocal: data });
  }
  const porFonte = new Map();
  for (const i of itens) {
    if (!porFonte.has(i.fonte)) porFonte.set(i.fonte, { nome: i.fonte, total: 0, itens: [] });
    const f = porFonte.get(i.fonte); f.total += i.valor; f.itens.push(i);
  }
  const fontes = [...porFonte.values()].sort((a, b) => b.total - a.total);
  fontes.forEach(f => f.itens.sort((a, b) => (a.data < b.data ? 1 : -1)));
  return { fontes, total: fontes.reduce((t, f) => t + f.total, 0), conferir };
}
