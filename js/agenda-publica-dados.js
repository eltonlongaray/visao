// ─── ÍNDICE ──────────────────────────────────────────────────
// Funções de dados da AGENDA PÚBLICA (sem login). Isoladas aqui pra que a
// página leve (agenda.html → agenda-lite.js) só carregue o supabase, e NÃO o
// app inteiro (nada de auth, banco-dados, roteador…). agenda.js re-exporta.
// ─────────────────────────────────────────────────────────────
import { supabase } from './config-supabase.js';

// Lê a agenda de um dono pelo slug (só o que é público: título, duração, dias).
// `semanas` (exceções por semana) é opcional: se a coluna ainda não existir no
// banco, cai no select sem ela pra NÃO derrubar o link público.
export async function getAgendaPublica(slug) {
  const s = (slug || '').trim();
  let res = await supabase.from('agenda_config')
    .select('slug, titulo, endereco, whatsapp, duracao_min, intervalo_min, disponibilidade, semanas, horizonte_meses, ativo, servicos, promo')
    .eq('slug', s).eq('ativo', true).maybeSingle();
  if (res.error && /semanas|horizonte_meses|whatsapp|intervalo_min|promo/i.test(res.error.message || '')) {
    res = await supabase.from('agenda_config')
      .select('slug, titulo, endereco, duracao_min, disponibilidade, ativo, servicos')
      .eq('slug', s).eq('ativo', true).maybeSingle();
  }
  if (res.error) throw new Error(res.error.message);
  return res.data || null;
}

// Intervalos ocupados por dia (via RPC que NÃO expõe nome/contato do cliente).
// Devolve Map<"YYYY-MM-DD", [{ini, fim}]> em MINUTOS — pra bloquear por SOBREPOSIÇÃO
// (um atendimento 15:20–16:20 bloqueia os slots 15:00 e 16:00, não só "15:20").
const _hm = t => { const p = String(t || '').split(':'); return (+p[0] || 0) * 60 + (+p[1] || 0); };
export async function getSlotsOcupados(slug, deISO, ateISO) {
  const { data, error } = await supabase.rpc('slots_ocupados', { p_slug: slug, p_from: deISO, p_to: ateISO });
  if (error) throw new Error(error.message);
  const mapa = new Map();
  for (const r of data || []) {
    if (!r?.data || !r?.hora) continue;
    const ini = _hm(r.hora);
    let fim = r.fim ? _hm(r.fim) : ini + 60;
    if (!(fim > ini)) fim = ini + 60;   // segurança: fim inválido/vira o dia → 60min
    if (!mapa.has(r.data)) mapa.set(r.data, []);
    mapa.get(r.data).push({ ini, fim });
  }
  return mapa;
}

// Um slot [hora, hora+dur] está ocupado se sobrepõe QUALQUER intervalo daquele dia.
// intMin = intervalo entre atendimentos (folga dos dois lados)
export function estaOcupado(mapa, dateISO, hora, durMin = 60, intMin = 0) {
  const arr = mapa && typeof mapa.get === 'function' ? mapa.get(dateISO) : null;
  if (!arr || !arr.length) return false;
  const ini = _hm(hora), fim = ini + (durMin || 60);
  return arr.some(iv => ini < iv.fim + intMin && iv.ini < fim + intMin);
}

// Cria um agendamento via RPC (valida disponibilidade + não estar ocupado).
export async function criarAgendamento(slug, dataISO, hora, nome, contato, servicoId) {
  const { data, error } = await supabase.rpc('criar_agendamento', {
    p_slug: slug, p_data: dataISO, p_hora: hora,
    p_nome: (nome || '').trim().slice(0, 120),
    p_contato: (contato || '').trim().slice(0, 60),
    p_servico_id: servicoId || null,
  });
  if (error) throw new Error(error.message);
  // Avisa o DONO por push (notificação no celular, mesmo com o app fechado).
  try { _avisarDono(data?.owner_id, { nome, dataISO, hora }); } catch {}
  return data;
}

// Vários serviços num horário só (vindo da triagem): durações e preços somados no servidor.
export async function criarAgendamentoCombo(slug, dataISO, hora, nome, contato, servicoIds) {
  const { data, error } = await supabase.rpc('criar_agendamento_combo', {
    p_slug: slug, p_data: dataISO, p_hora: hora,
    p_nome: (nome || '').trim().slice(0, 120),
    p_contato: (contato || '').trim().slice(0, 60),
    p_servico_ids: servicoIds,
  });
  if (error) throw new Error(/criar_agendamento_combo/i.test(error.message || '') ? 'Falta rodar o SQL da triagem (sql/triagem.sql)' : error.message);
  try { _avisarDono(data?.owner_id, { nome, dataISO, hora }); } catch {}
  return data;
}

// Cupom de desconto (sql/cupons.sql): confere antes de confirmar e aplica logo depois de agendar.
// Sem o SQL rodado, simplesmente "não vale" (o agendamento nunca trava por causa do cupom).
export async function validarCupom(slug, codigo, contato) {
  let { data, error } = await supabase.rpc('validar_cupom', { p_slug: slug, p_cupom: (codigo || '').trim().slice(0, 30), p_contato: contato || null });
  // sql/cupons-limite.sql ainda não rodou: cai na versão antiga (sem saldo)
  if (error) ({ data, error } = await supabase.rpc('validar_cupom', { p_slug: slug, p_cupom: (codigo || '').trim().slice(0, 30) }));
  if (error) return { ok: false };
  return data || { ok: false };
}
export async function aplicarCupom(slug, dataISO, hora, contato, codigo) {
  const { data, error } = await supabase.rpc('aplicar_cupom', { p_slug: slug, p_data: dataISO, p_hora: hora, p_contato: contato || '', p_cupom: codigo || '' });
  if (error) return { ok: false };
  return data || { ok: false };
}

// Lista os agendamentos do cliente (identificado pelo WhatsApp) — passados e futuros.
export async function getMeusAgendamentos(slug, contato) {
  const { data, error } = await supabase.rpc('meus_agendamentos_publico', { p_slug: slug, p_contato: contato || '' });
  if (error) throw new Error(error.message);
  return Array.isArray(data) ? data : [];
}

// Cliente cancela pelo WhatsApp (id + slug + contato). Libera a vaga e avisa o dono.
export async function cancelarMeuAgendamento(slug, contato, id) {
  const { data, error } = await supabase.rpc('cancelar_meu_agendamento', { p_slug: slug, p_contato: contato || '', p_id: id });
  if (error) throw new Error(error.message);
  try { _avisarDonoCancelou(data?.owner_id, { nome: data?.cliente_nome, dataISO: data?.data, hora: data?.hora }); } catch {}
  return data;
}

// Cliente cancela o PRÓPRIO agendamento (id + token que ficaram no aparelho dele).
// Libera a vaga (status=cancelado) e avisa o dono por push.
export async function cancelarAgendamentoPublico(id, token) {
  const { data, error } = await supabase.rpc('cancelar_agendamento_publico', { p_id: id, p_token: token });
  if (error) throw new Error(error.message);
  try { _avisarDonoCancelou(data?.owner_id, { nome: data?.cliente_nome, dataISO: data?.data, hora: data?.hora }); } catch {}
  return data;
}

// ── Push pro dono quando um cliente agenda ────────────────────
// Reusa o Worker de push (mesma infra dos lembretes). A chave já é pública
// (vai no bundle do app). Dispara um /schedule quase imediato pro userId do dono.
const _WORKER_URL = 'https://visao-push-worker.eltonvisao.workers.dev';
const _WORKER_API_KEY = 'yL1qvOpajATNWrhB2l8ZutoRPU6MJ4QmCeIFY9n0';
async function _avisarDono(ownerId, { nome, dataISO, hora }) {
  if (!ownerId) return;
  try {
    const [y, m, d] = (dataISO || '').split('-');
    const dataBr = (d && m) ? `${d}/${m}` : dataISO;
    await fetch(`${_WORKER_URL}/schedule`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': _WORKER_API_KEY },
      body: JSON.stringify({
        userId: ownerId,
        title: '📅 Novo agendamento!',
        body: `${(nome || 'Um cliente').trim()} marcou pra ${dataBr} às ${hora}`,
        tag: `visao-${dataISO}-ag-${(hora || '').replace(':', '')}`,
        timestamp: Date.now() + 2000,
      }),
    });
  } catch {}
}

async function _avisarDonoCancelou(ownerId, { nome, dataISO, hora }) {
  if (!ownerId) return;
  try {
    const [y, m, d] = (dataISO || '').split('-');
    const dataBr = (d && m) ? `${d}/${m}` : dataISO;
    await fetch(`${_WORKER_URL}/schedule`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': _WORKER_API_KEY },
      body: JSON.stringify({
        userId: ownerId,
        title: '❌ Atendimento cancelado',
        body: `${(nome || 'Um cliente').trim()} cancelou o horário de ${dataBr} às ${hora}`,
        tag: `visao-${dataISO}-agcancel-${(hora || '').replace(':', '')}`,
        timestamp: Date.now() + 2000,
      }),
    });
  } catch {}
}

// Push genérico pro dono (ex.: ficha de atendimento recebida). Fire-and-forget.
export async function avisarDonoPush(ownerId, title, body, tag) {
  if (!ownerId) return;
  try {
    await fetch(`${_WORKER_URL}/schedule`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-API-Key': _WORKER_API_KEY },
      body: JSON.stringify({ userId: ownerId, title, body, tag: tag || `visao-ficha-${Date.now()}`, timestamp: Date.now() + 2000 }),
    });
  } catch {}
}

// Ficha de atendimento: a profissional usa ficha? Esse WhatsApp já respondeu?
// (só sim/não — nada das respostas). Sem o SQL ainda → { ativa:false }.
export async function fichaStatusPublico(slug, contato) {
  try {
    const { data, error } = await supabase.rpc('ficha_status_publico', { p_slug: slug, p_contato: contato || '' });
    if (error) return { ativa: false, tem: false };
    return data || { ativa: false, tem: false };
  } catch { return { ativa: false, tem: false }; }
}
