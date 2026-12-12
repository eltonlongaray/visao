// ═══════════════════════════════════════════════════════════════
// transacoes.js — transações registradas na mão (Élton, 09/12/2026)
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1: BANCO (fin_transacoes: ler, salvar, apagar, contas já usadas)
// BLOCO 2: VIRAR MOVIMENTO (mesmo formato do Mercado Pago, pra somar tudo junto)
// BLOCO 3: DO NEGÓCIO (aportes, devoluções e contas do negócio, pra tela do negócio)
// ─────────────────────────────────────────────────────────────
// Modalidades iguais ao Minhas Economias: gasto, ganho e transferência.
// Destino/origem especiais da transferência: 'cofre:<nome>', 'negocio:<id>', 'invest'.
// ═══════════════════════════════════════════════════════════════
import { supabase } from './config-supabase.js';

// === BLOCO 1: BANCO ===
const _erro = e => new Error(/fin_transacoes/.test(e?.message || '') && /does not exist|schema cache/i.test(e?.message || '')
  ? 'Falta rodar o SQL das transações (sql/fin-transacoes.sql)' : (e?.message || 'Erro'));

export async function lerTransacoes(ini, fim) {
  const { data, error } = await supabase.from('fin_transacoes').select('*').gte('data', ini).lte('data', fim)
    .order('data', { ascending: false }).order('created_at', { ascending: false });
  if (error) throw _erro(error);
  return data || [];
}

export async function salvarTransacao(t) {
  const txt = (v, n) => String(v ?? '').trim().slice(0, n) || null;
  const row = {
    tipo: t.tipo, data: t.data, valor: Math.round(Number(t.valor) * 100) / 100,
    descricao: txt(t.descricao, 120), conta: txt(t.conta, 80), destino: t.tipo === 'transf' ? txt(t.destino, 80) : null,
    categoria: t.tipo === 'transf' ? null : txt(t.categoria, 80), negocio: txt(t.negocio, 80),
    detalhe: txt(t.detalhe, 200),
    // (12/12, Élton) ganho a receber: o dia em que o dinheiro cai na conta (null = já caiu)
    ...(t.tipo === 'ganho' ? { recebe_em: /^\d{4}-\d{2}-\d{2}$/.test(t.recebe_em || '') ? t.recebe_em : null } : {}),
  };
  if (!['gasto', 'ganho', 'transf'].includes(row.tipo)) throw new Error('Escolha gasto, ganho ou transferência');
  if (!row.descricao) throw new Error('Coloque o nome da transação');
  if (!(row.valor > 0)) throw new Error('Coloque o valor');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.data || '')) throw new Error('Coloque a data');
  if (row.tipo === 'transf' && (!row.conta || !row.destino)) throw new Error('Diga de onde saiu e pra onde foi');
  if (row.tipo === 'transf' && row.conta === row.destino) throw new Error('A conta que saiu e a que entrou são a mesma');
  const gravar = r => (t.id ? supabase.from('fin_transacoes').update(r).eq('id', t.id) : supabase.from('fin_transacoes').insert(r)).select('*').single();
  let { data, error } = await gravar(row);
  // Banco ainda sem a coluna "recebe_em" (falta rodar sql/fin-transacoes-recebe.sql)
  if (error && /recebe_em/i.test(error.message || '')) {
    if (row.recebe_em) throw new Error('Falta rodar o SQL do "a receber" (sql/fin-transacoes-recebe.sql)');
    delete row.recebe_em;
    ({ data, error } = await gravar(row));
  }
  // (11/12) Banco ainda sem a coluna "detalhe" (falta rodar sql/fin-transacoes-detalhe.sql): salva sem ela
  if (error && /detalhe/i.test(error.message || '')) {
    const { detalhe, ...semDetalhe } = row;
    ({ data, error } = await gravar(semDetalhe));
    if (!error && detalhe) console.warn('[transacoes] detalhe não salvo: falta a coluna detalhe');
  }
  if (error) throw _erro(error);
  return data;
}

export async function apagarTransacao(id) {
  const { error } = await supabase.from('fin_transacoes').delete().eq('id', id);
  if (error) throw _erro(error);
}

// Contas e cofres que a pessoa já usou (pra sugerir no "pago com", "saiu de", "entrou em")
export async function contasUsadas() {
  const { data, error } = await supabase.from('fin_transacoes').select('conta,destino,tipo,descricao,categoria').order('created_at', { ascending: false }).limit(500);
  if (error) return { contas: [], cofres: [], nomes: { gasto: [], ganho: [], transf: [] } };
  const contas = new Set(), cofres = new Set();
  // (12/12, Élton) Nomes já usados (o mais recente primeiro, com a categoria/renda da última vez) pras sugestões
  const nomes = { gasto: new Map(), ganho: new Map(), transf: new Map() };
  for (const r of data || []) {
    for (const c of [r.conta, r.destino]) {
      if (!c) continue;
      if (c.startsWith('cofre:')) cofres.add(c.slice(6));
      else if (!c.startsWith('negocio:') && c !== 'invest') contas.add(c);
    }
    const n = String(r.descricao || '').trim(), k = n.toLowerCase();
    if (!n || /^venda:/i.test(n) || !nomes[r.tipo] || nomes[r.tipo].has(k)) continue;
    // (12/12) Gasto do negócio e transferência também entram (só o nome; a categoria a pessoa escolhe)
    const doNeg = r.tipo === 'gasto' && ['negocio', 'conta_negocio'].includes(r.categoria);
    nomes[r.tipo].set(k, r.tipo === 'gasto' ? { n, cat: doNeg ? '' : (r.categoria || '') } : r.tipo === 'ganho' ? { n, renda: r.categoria || '' } : { n });
  }
  return { contas: [...contas], cofres: [...cofres], nomes: { gasto: [...nomes.gasto.values()].slice(0, 40), ganho: [...nomes.ganho.values()].slice(0, 40), transf: [...nomes.transf.values()].slice(0, 40) } };
}

// === BLOCO 2: VIRAR MOVIMENTO ===
// Devolve { item, marca }: o item no formato do Mercado Pago (tipo entrada/gasto/cofre/transferencia/mover)
// e a "marca" dele (categoria, renda, negócio), que o resumo lê igual às marcas do MP.
export const ID_MANUAL = 't:';
export function paraMovimento(t) {
  const base = { id: ID_MANUAL + t.id, data: t.data + 'T12:00:00', status: 'approved', valor: Number(t.valor), liquido: Number(t.valor),
    metodo: 'manual', descricao: t.descricao, quem: t.descricao, manual: t };
  if (t.tipo === 'gasto') return { item: { ...base, tipo: 'gasto' }, marca: { cat: t.categoria || '', neg: t.negocio || '' } };
  if (t.tipo === 'ganho') return { item: { ...base, tipo: 'entrada' }, marca: { fonte: t.categoria || 'Outros ganhos' } };
  const de = t.conta || '', para = t.destino || '';
  if (para.startsWith('cofre:')) return { item: { ...base, tipo: 'cofre', direcao: 'guardou', cofre: para.slice(6) }, marca: {} };
  if (de.startsWith('cofre:')) return { item: { ...base, tipo: 'cofre', direcao: 'resgatou', cofre: de.slice(6) }, marca: {} };
  if (para.startsWith('negocio:')) return { item: { ...base, tipo: 'gasto' }, marca: { cat: 'negocio', neg: para.slice(8) } };
  if (para === 'invest') return { item: { ...base, tipo: 'gasto' }, marca: { cat: 'investimento' } };
  if (de.startsWith('negocio:')) return { item: { ...base, tipo: 'transferencia' }, marca: { fonte: '__dev:' + de.slice(8) } };
  return { item: { ...base, tipo: 'mover' }, marca: {} };   // entre contas suas: não é ganho nem gasto
}

// === BLOCO 3: DO NEGÓCIO ===
// Tudo do negócio registrado na mão, no formato das marcas do MP (valor, data, desc, cat, neg, fonte)
export async function negocioManual() {
  const { data, error } = await supabase.from('fin_transacoes').select('*')
    .or('categoria.in.(conta_negocio,negocio),destino.like.negocio:%,conta.like.negocio:%').limit(1000);
  if (error) return [];
  return (data || []).map(t => {
    const { marca } = paraMovimento(t);
    return { ...marca, valor: Number(t.valor), data: t.data, desc: t.descricao };
  }).filter(m => ['negocio', 'conta_negocio'].includes(m.cat) || String(m.fonte || '').startsWith('__dev:'));
}
