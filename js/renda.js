// ─── ÍNDICE ──────────────────────────────────────────────────
// Dados das FONTES DE RENDA (Caixa de Ferramentas). SQL: sql/renda-fontes.sql
// Cada pessoa monta as suas: cards que podem ter outros dentro (tipo 'grupo'),
// a 🎓 Mentoria (tela que já existe) ou uma lista de 👥 Clientes.
// BLOCO 1 — CONSTANTES (tipos, a fonte que já vem pronta)
// BLOCO 2 — FONTES
// BLOCO 3 — CLIENTES
// BLOCO 4 — AJUDANTES (achar pelo nome, caminho, dinheiro)
// ─────────────────────────────────────────────────────────────
import { supabase } from './config-supabase.js';

// === BLOCO 1: CONSTANTES ===
export const TIPOS = [
  { k: 'clientes', nome: 'Clientes', icone: '👥', dica: 'Lista de clientes: fase, pagamento e próximo pagamento' },
  { k: 'grupo',    nome: 'Com divisões', icone: '📂', dica: 'Abre outros cards dentro (ex.: Mentoria e Agência)' },
  { k: 'mentoria', nome: 'Mentoria', icone: '🎓', dica: 'Inscritas, alunas e formulários' },
  { k: 'atendimentos', nome: 'Atendimentos', icone: '💆', dica: 'Quem marca horário pela Agenda Online: leads, clientes, ficha e financeiro' },
];
export const tipoDe = (k) => TIPOS.find(t => t.k === k) || TIPOS[0];

// (11/12, Élton) ESTILO do negócio: o que ele é. Aparece embaixo do nome e define o que tem por dentro
// (a Loja ganha o 📦 Estoque). Sem estilo escolhido, vale o do tipo (card de Mentoria é Mentoria…).
export const ESTILOS = [
  { k: 'mentoria', nome: 'Mentoria', icone: '🎓' },
  { k: 'atendimentos', nome: 'Atendimentos', icone: '💆' },
  { k: 'agencia', nome: 'Agência', icone: '🚀' },
  { k: 'loja', nome: 'Loja', icone: '🛍️' },
  { k: 'servico', nome: 'Prestação de serviço', icone: '🛠️' },
];
export const estiloDe = (f) => ESTILOS.find(e => e.k === (f?.estilo || (['mentoria', 'atendimentos'].includes(f?.tipo) ? f.tipo : ''))) || null;

// Quem nunca montou nada começa com a Mentoria (como era antes)
const INICIAIS = [{ nome: 'Mentoria', icone: '🎓', tipo: 'mentoria', ordem: 0 }];

const _erro = (e) => {
  const m = e?.message || '';
  if (/pagamentos|proximo_em|lembrete/i.test(m) && /does not exist|schema cache|column/i.test(m)) return new Error('Falta rodar o SQL da venda em partes (sql/renda-vendas-parcelas.sql)');
  if (/estilo|renda_produtos|renda_vendas/i.test(m) && /does not exist|schema cache|relation|column/i.test(m)) return new Error('Falta rodar o SQL do estilo e estoque (sql/renda-estilo-estoque.sql)');
  if (/renda_(fontes|clientes)/i.test(m) && /does not exist|schema cache|relation/i.test(m)) return new Error('Falta rodar o SQL das Fontes de renda (sql/renda-fontes.sql)');
  if (/Limite de/.test(m)) return new Error(m.replace(/^.*?(Limite de[^"]*).*$/, '$1') + '.');
  return new Error(m || 'Erro');
};

// === BLOCO 2: FONTES ===
export async function lerFontes() {
  const { data, error } = await supabase.from('renda_fontes').select('*')
    .order('ordem', { ascending: true }).order('created_at', { ascending: true });
  if (error) throw _erro(error);
  if (data && data.length) return data;
  const { data: novas, error: e2 } = await supabase.from('renda_fontes').insert(INICIAIS).select('*');
  if (e2) throw _erro(e2);
  return novas || [];
}

export const filhas = (fontes, paiId) => fontes.filter(f => (f.pai_id || null) === (paiId || null))
  .sort((a, b) => a.ordem - b.ordem);

export async function criarFonte({ nome, icone = '💼', tipo = 'clientes', pai_id = null }, fontes = []) {
  const irmas = filhas(fontes, pai_id);
  const ordem = irmas.length ? Math.max(...irmas.map(f => f.ordem)) + 1 : 0;
  const { data, error } = await supabase.from('renda_fontes')
    .insert({ nome: String(nome).trim().slice(0, 40), icone: String(icone || '💼').trim().slice(0, 16) || '💼', tipo, pai_id, ordem })
    .select('*').single();
  if (error) throw _erro(error);
  return data;
}

export async function mudarFonte(id, patch) {
  if (patch.nome != null) patch.nome = String(patch.nome).trim().slice(0, 40);
  const { error } = await supabase.from('renda_fontes').update(patch).eq('id', id);
  if (error) throw _erro(error);
}

// (11/12) Mover o card pra dentro de outro (ou pro topo, novoPai = null), no fim da fila ou logo abaixo de `depois`.
// Destino que não é "com divisões" (card de clientes vazio) vira "com divisões".
export const descendentes = (fontes, id) => { const out = new Set(); const ir = p => fontes.filter(f => f.pai_id === p).forEach(f => { out.add(f.id); ir(f.id); }); ir(id); return out; };
export async function moverFonte(id, novoPai, fontes = [], depois = null) {
  novoPai = novoPai || null;
  if (novoPai && (novoPai === id || descendentes(fontes, id).has(novoPai))) throw new Error('Não dá pra pôr um card dentro dele mesmo.');
  const dest = novoPai ? fontes.find(f => f.id === novoPai) : null;
  if (dest && dest.tipo !== 'grupo') await mudarFonte(dest.id, { tipo: 'grupo' });
  await posicionarFonte(id, novoPai, depois, fontes);
}
// Põe o card na fila de `paiId`: depois = null (no fim), 'inicio' ou o id do card que fica logo acima.
// Regrava a ordem só de quem mudou de lugar.
export async function posicionarFonte(id, paiId, depois = null, fontes = []) {
  paiId = paiId || null;
  const f = fontes.find(x => x.id === id);
  const irmas = filhas(fontes, paiId).filter(x => x.id !== id);
  const i = depois === 'inicio' ? 0 : depois ? irmas.findIndex(x => x.id === depois) + 1 : irmas.length;
  irmas.splice(i > 0 ? i : (depois === 'inicio' ? 0 : irmas.length), 0, { id, ordem: null });
  for (let n = 0; n < irmas.length; n++) {
    const x = irmas[n];
    if (x.id === id) { if (n !== f?.ordem || paiId !== (f?.pai_id || null)) await mudarFonte(id, { pai_id: paiId, ordem: n }); }
    else if (x.ordem !== n) await mudarFonte(x.id, { ordem: n });
  }
}

// Apaga o card, os de dentro e os clientes deles (o banco apaga em cascata)
export async function apagarFonte(id) {
  const { error } = await supabase.from('renda_fontes').delete().eq('id', id);
  if (error) throw _erro(error);
}

// === BLOCO 3: CLIENTES ===
export async function lerClientes(fonteId = null) {
  let q = supabase.from('renda_clientes').select('*');
  if (fonteId) q = q.eq('fonte_id', fonteId);
  const { data, error } = await q.order('created_at', { ascending: true });
  if (error) throw _erro(error);
  return data || [];
}

const _limpaCliente = (c) => {
  const o = {};
  if (c.nome != null) o.nome = String(c.nome).trim().slice(0, 80);
  if (c.contato !== undefined) o.contato = String(c.contato || '').trim().slice(0, 40) || null;
  if (c.fase !== undefined) o.fase = String(c.fase || '').trim().slice(0, 80) || null;
  if (c.notas !== undefined) o.notas = String(c.notas || '').trim().slice(0, 2000) || null;
  for (const k of ['valor_pago', 'proximo_valor']) if (c[k] !== undefined) o[k] = dinheiro(c[k]);
  if (c.proximo_em !== undefined) o.proximo_em = c.proximo_em || null;
  if (c.jornada !== undefined) o.jornada = c.jornada || null;   // proposta, fases e relatório (cliente-relatorio.js)
  return o;
};

export async function criarCliente(fonteId, c) {
  const linha = { fonte_id: fonteId, ..._limpaCliente(c) };
  if (!linha.nome) throw new Error('Coloque o nome do cliente');
  const { data, error } = await supabase.from('renda_clientes').insert(linha).select('*').single();
  if (error) throw _erro(error);
  return data;
}

export async function mudarCliente(id, patch) {
  const p = _limpaCliente(patch);
  if (patch.fonte_id) p.fonte_id = patch.fonte_id;
  if ('nome' in p && !p.nome) throw new Error('Coloque o nome do cliente');
  const { error } = await supabase.from('renda_clientes').update({ ...p, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw _erro(error);
}

export async function apagarCliente(id) {
  const { error } = await supabase.from('renda_clientes').delete().eq('id', id);
  if (error) throw _erro(error);
}

// === BLOCO 4: AJUDANTES ===
export const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

// "Realeza › Agência de marketing"
export function caminho(fontes, f) {
  const nomes = [];
  for (let x = f, i = 0; x && i < 10; x = fontes.find(y => y.id === x.pai_id), i++) nomes.unshift(x.nome);
  return nomes.join(' › ');
}

// Acha pelo nome falado: igual > começa com > contém. Só do tipo pedido, se tiver.
export function acharFonte(fontes, falado, tipo = null) {
  const a = norm(falado);
  if (!a) return null;
  const l = tipo ? fontes.filter(f => f.tipo === tipo) : fontes;
  return l.find(f => norm(f.nome) === a) || l.find(f => norm(f.nome).startsWith(a) || a.startsWith(norm(f.nome)))
    || l.find(f => norm(f.nome).includes(a) || a.includes(norm(f.nome))) || null;
}

// "1.200", "1200,50", "R$ 350" → número (ou null)
export function dinheiro(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? Math.round(v * 100) / 100 : null;
  const s = String(v).replace(/[^\d,.-]/g, '');
  if (!s) return null;
  const n = Number(/,\d{1,2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(',', '.'));
  return isFinite(n) ? Math.round(n * 100) / 100 : null;
}
export const reais = (v) => v == null ? '' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const dataBR = (d) => d ? d.split('-').reverse().join('/') : '';

// === BLOCO 5: 📦 ESTOQUE (negócio de estilo Loja) — Élton, 11/12 ===
export async function lerProdutos(fonteId) {
  const { data, error } = await supabase.from('renda_produtos').select('*').eq('fonte_id', fonteId)
    .order('ordem', { ascending: true }).order('created_at', { ascending: true });
  if (error) throw _erro(error);
  return data || [];
}
export async function salvarProduto(p) {
  const nome = String(p.nome || '').trim().slice(0, 80);
  if (!nome) throw new Error('Coloque o nome do produto');
  const row = { nome, custo: dinheiro(p.custo), preco: dinheiro(p.preco), qtd: Math.max(-100000, Math.min(1000000, Math.round(Number(p.qtd) || 0))) };
  const q = p.id ? supabase.from('renda_produtos').update(row).eq('id', p.id) : supabase.from('renda_produtos').insert({ ...row, fonte_id: p.fonte_id, ordem: Date.now() / 1000 });
  const { data, error } = await q.select('*').single();
  if (error) throw _erro(error);
  return data;
}
export async function apagarProduto(id) {
  const { error } = await supabase.from('renda_produtos').delete().eq('id', id);
  if (error) throw _erro(error);
}
// Lucro de uma unidade e a margem (% do preço que fica)
export const lucroUn = (p) => (p.preco != null && p.custo != null) ? Number(p.preco) - Number(p.custo) : null;

// 🧾 Vendas (Élton, 11/12): cada venda baixa o estoque; o ganho vai pro Controle financeiro (quem chama grava)
export async function lerVendas(fonteId) {
  const { data, error } = await supabase.from('renda_vendas').select('*').eq('fonte_id', fonteId)
    .order('data', { ascending: false }).order('created_at', { ascending: false }).limit(500);
  if (error) throw _erro(error);
  return data || [];
}
export async function registrarVenda(v) {
  const row = { fonte_id: v.fonte_id, produto_id: v.produto_id || null, produto: String(v.produto || '').trim().slice(0, 80),
    qtd: Math.max(1, Math.round(Number(v.qtd) || 1)), valor: dinheiro(v.valor), custo: dinheiro(v.custo),
    cliente_id: v.cliente_id || null, transacao_id: v.transacao_id || null, data: v.data };
  // (12/12) Paga em partes: só manda as colunas novas quando precisa (assim funciona antes do SQL também)
  if (v.pagamentos) { row.pagamentos = v.pagamentos; row.proximo_em = v.proximo_em || null; row.lembrete = v.lembrete || null; }
  if (!row.produto) throw new Error('Escolha o produto');
  if (!(row.valor >= 0) || row.valor == null) throw new Error('Coloque o valor da venda');
  const { data, error } = await supabase.from('renda_vendas').insert(row).select('*').single();
  if (error) throw _erro(error);
  return data;
}
export async function mudarVenda(id, patch) {
  const { data, error } = await supabase.from('renda_vendas').update(patch).eq('id', id).select('*').single();
  if (error) throw _erro(error);
  return data;
}
// Venda paga em partes: quanto já entrou e quanto falta (venda antiga sem 'pagamentos' = tudo pago)
export const pagoDaVenda = (v) => Array.isArray(v?.pagamentos) ? v.pagamentos.reduce((s, p) => s + (Number(p.valor) || 0), 0) : Number(v?.valor) || 0;
export const faltaDaVenda = (v) => Math.max(0, Math.round(((Number(v?.valor) || 0) - pagoDaVenda(v)) * 100) / 100);
export async function apagarVenda(id) {
  const { error } = await supabase.from('renda_vendas').delete().eq('id', id);
  if (error) throw _erro(error);
}
