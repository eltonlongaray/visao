// ─── ÍNDICE ──────────────────────────────────────────────────
// Camada de dados das RIFAS (lado do DONO — logado). Cada usuário cria e
// gere as PRÓPRIAS rifas (RLS: owner_id = auth.uid()). O link público lê por
// RPC (rifa-publica-dados.js). Pagamento = chave Pix do próprio criador.
// ─────────────────────────────────────────────────────────────
import { supabase } from './config-supabase.js';
import { auth } from './autenticacao.js';

function _uid() { return auth.currentUser?.uid || null; }

// ── slug bonito a partir do título (sem acento, só a-z0-9 e hífen) ──
function _slugify(txt) {
  const base = String(txt || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return base || 'rifa';
}
const _code = (n = 3) => Math.random().toString(36).slice(2, 2 + n);

// ═══════════════════════════════════════════════════════════════
// BLOCO 1: MINHAS RIFAS (dono)
// ═══════════════════════════════════════════════════════════════
export async function getMinhasRifas() {
  const uid = _uid(); if (!uid) return [];
  const { data, error } = await supabase.from('rifas').select('*')
    .eq('owner_id', uid).order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data || [];
}

export async function getRifaById(id) {
  const { data, error } = await supabase.from('rifas').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

// Cria a rifa do usuário. Gera um slug livre a partir do título (retry em colisão).
export async function criarRifa(dados) {
  const uid = _uid(); if (!uid) throw new Error('Sessão expirada');
  const base = _slugify(dados.titulo);
  const modo = dados.pix_modo === 'mp_connect' ? 'mp_connect' : 'estatico';
  const linha = { ..._normalizar(dados), owner_id: uid, pix_modo: modo, ativo: dados.ativo !== false };
  for (let i = 0; i < 30; i++) {
    linha.slug = i === 0 ? base : `${base}-${_code(2 + Math.floor(i / 8))}`;
    const { data, error } = await supabase.from('rifas').insert(linha).select('*').single();
    if (!error) return data;
    if (!/duplicate|unique|23505/i.test(error.message || '')) throw new Error(error.message);
  }
  throw new Error('Não achei um endereço livre pro link. Mude um pouco o título.');
}

export async function atualizarRifa(id, patch) {
  const uid = _uid(); if (!uid) throw new Error('Sessão expirada');
  const { error } = await supabase.from('rifas').update(_normalizar(patch)).eq('id', id).eq('owner_id', uid);
  if (error) throw new Error(error.message);
}

export async function excluirRifa(id) {
  const uid = _uid(); if (!uid) throw new Error('Sessão expirada');
  const { error } = await supabase.from('rifas').delete().eq('id', id).eq('owner_id', uid);
  if (error) throw new Error(error.message);
}

// Só os campos editáveis (evita mandar lixo pro banco).
function _normalizar(d) {
  const out = {};
  const put = (k, v) => { if (v !== undefined) out[k] = v; };
  put('titulo', d.titulo != null ? String(d.titulo).trim() : undefined);
  put('subtitulo', d.subtitulo != null ? (String(d.subtitulo).trim() || null) : undefined);
  put('descricao', d.descricao != null ? (String(d.descricao).trim() || null) : undefined);
  put('total_numeros', d.total_numeros != null ? Math.max(1, parseInt(d.total_numeros, 10) || 1) : undefined);
  put('valor_numero', d.valor_numero != null ? (d.valor_numero === '' ? null : Number(d.valor_numero)) : undefined);
  put('valor_meta', d.valor_meta != null ? (d.valor_meta === '' ? null : Number(d.valor_meta)) : undefined);
  put('sorteio_em', d.sorteio_em !== undefined ? (d.sorteio_em || null) : undefined);
  put('whatsapp', d.whatsapp != null ? (String(d.whatsapp).trim() || null) : undefined);
  put('premios', Array.isArray(d.premios) ? d.premios.map(p => String(p).trim()).filter(Boolean) : undefined);
  put('pix_chave', d.pix_chave != null ? (String(d.pix_chave).trim() || null) : undefined);
  put('pix_nome', d.pix_nome != null ? (String(d.pix_nome).trim() || null) : undefined);
  put('pix_cidade', d.pix_cidade != null ? (String(d.pix_cidade).trim() || null) : undefined);
  // pix_modo do app só pode ser 'estatico' ou 'mp_connect' ('mp' é do Pitter, setado por SQL)
  if (d.pix_modo === 'estatico' || d.pix_modo === 'mp_connect') out.pix_modo = d.pix_modo;
  if (d.ativo !== undefined) out.ativo = !!d.ativo;
  if (d.prazo_pagar_h !== undefined) out.prazo_pagar_h = Number(d.prazo_pagar_h) > 0 ? Number(d.prazo_pagar_h) : null;
  return out;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 2: PARTICIPANTES (quem pegou cada número)
// ═══════════════════════════════════════════════════════════════
// Prazo pra pagar: quem não paga em 24h perde o número (sql/rifa-prazo-24h.sql).
// O banco libera os vencidos e guarda quem perdeu em rifa_expirados.
// (06/12) O prazo é por rifa (rifas.prazo_pagar_h; vazio = sem prazo), sql/rifa-prazo-opcional.sql.
export const PRAZO_PAGAR_H = 24;
export const prazoDaRifa = (r) => (r && Number(r.prazo_pagar_h) > 0) ? Number(r.prazo_pagar_h) : null;
export function prazoPagar(p, rifa) {
  const h = rifa === undefined ? PRAZO_PAGAR_H : prazoDaRifa(rifa);
  if (!p || p.pago || !h) return null;
  const t = Date.parse(p.reservado_em || p.created_at || '');
  return isNaN(t) ? null : new Date(t + h * 3600e3);
}

// Devolve o número de quem perdeu o prazo (se ainda estiver livre)
export async function devolverExpirado(id) {
  const { data, error } = await supabase.rpc('rifa_devolver_expirado', { p_id: id });
  if (error) throw new Error(/function|rifa_devolver/i.test(error.message) ? 'Falta rodar o SQL sql/rifa-prazo-opcional.sql' : error.message);
  return data;
}

export async function getParticipantes(rifaId) {
  try { await supabase.rpc('rifa_liberar_vencidos', { p_rifa: rifaId }); } catch {}
  let { data, error } = await supabase.from('rifa_numeros')
    .select('id, numero, nome, contato, pago, created_at, reservado_em')
    .eq('rifa_id', rifaId).order('numero', { ascending: true });
  if (error) {   // SQL do prazo ainda não rodado: lista sem o prazo
    ({ data, error } = await supabase.from('rifa_numeros')
      .select('id, numero, nome, contato, pago, created_at')
      .eq('rifa_id', rifaId).order('numero', { ascending: true }));
  }
  if (error) throw new Error(error.message);
  return data || [];
}

// Quem perdeu o número por não pagar no prazo (mais recentes primeiro)
export async function getExpirados(rifaId) {
  try {
    const { data, error } = await supabase.from('rifa_expirados')
      .select('id, numero, nome, contato, expirou_em')
      .eq('rifa_id', rifaId).order('expirou_em', { ascending: false }).limit(100);
    return error ? [] : (data || []);
  } catch { return []; }
}

// Tira da lista "Perderam o número" (o dono já avisou a pessoa)
export async function apagarExpirado(id) {
  const { error } = await supabase.from('rifa_expirados').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// Marca/desmarca um número como PAGO (o criador confirma quem pagou).
// Desmarcar ("foi engano") dá 24h de novo pra pessoa pagar.
export async function marcarPago(id, pago) {
  const dados = pago ? { pago: true } : { pago: false, reservado_em: new Date().toISOString() };
  let { error } = await supabase.from('rifa_numeros').update(dados).eq('id', id);
  if (error && !pago) ({ error } = await supabase.from('rifa_numeros').update({ pago: false }).eq('id', id));
  if (error) throw new Error(error.message);
}

// Remove um número (ex.: pessoa desistiu / número liberado de novo).
export async function removerParticipante(id) {
  const { error } = await supabase.from('rifa_numeros').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 3: SORTEIO AO VIVO
// ═══════════════════════════════════════════════════════════════
// Sorteia UM prêmio (ordem 1..N). numero = null → aleatório entre os vendidos que
// ainda não ganharam; numero informado → revela aquele (ex.: Loteria Federal).
export async function sortearPremio(slug, ordem, numero = null) {
  const { data, error } = await supabase.rpc('sortear_premio', { p_slug: slug, p_ordem: ordem, p_numero: numero });
  if (error) throw new Error(error.message);
  return data;
}
// status: 'agendado' (refaz/zera) | 'ao_vivo' | 'encerrado'
export async function definirStatusSorteio(slug, status) {
  const { data, error } = await supabase.rpc('definir_status_sorteio', { p_slug: slug, p_status: status });
  if (error) throw new Error(error.message);
  return data;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 4: MERCADO PAGO CONNECT (recebimento automático por criador)
// ═══════════════════════════════════════════════════════════════
const FN_URL = 'https://snbxaudykjpqqgocgaoz.supabase.co/functions/v1/quick-service';

// O criador está com o Mercado Pago conectado? (nunca expõe o token)
export async function getMpConta() {
  const { data, error } = await supabase.rpc('minha_mp_conta');
  if (error) throw new Error(error.message);
  return data || { connected: false };
}

// Começa o OAuth: devolve a URL do Mercado Pago pra redirecionar o criador.
export async function iniciarConexaoMp() {
  const { data: s } = await supabase.auth.getSession();
  const jwt = s?.session?.access_token;
  if (!jwt) throw new Error('Sessão expirada');
  const r = await fetch(FN_URL + '?action=oauth_start', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
  });
  const j = await r.json().catch(() => ({}));
  if (!j.url) throw new Error(j.error || 'Não deu pra iniciar a conexão');
  return j.url;
}

export async function desconectarMp() {
  const { error } = await supabase.rpc('desconectar_mp');
  if (error) throw new Error(error.message);
}
