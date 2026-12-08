// ─── ÍNDICE ──────────────────────────────────────────────────
// Camada de dados da AGENDA ONLINE (tipo Calendly integrado ao Ritual).
// BLOCO 1 — DONO: config (disponibilidade, duração, slug) + agendamentos recebidos
// BLOCO 2 — PÚBLICO: ler agenda por slug, slots ocupados (RPC), criar agendamento
// ─────────────────────────────────────────────────────────────
import { supabase } from './config-supabase.js';
import { auth } from './autenticacao.js';
import { getShifts, getDayTasks, addDayTask, updateDayTask, deleteDayTask } from './banco-dados.js';
import { scheduleNotif, notifTag } from './notificacoes.js';

// Agenda a notificação da HORA do atendimento (lembrete "tá na hora de atender").
// Dedup por tag no próprio scheduleNotif — rodar de novo não duplica.
function _agendarLembreteAtendimento(a) {
  try {
    if (typeof Notification !== 'undefined' && Notification.permission !== 'granted') return;
    const ts = new Date(`${a.data}T${(a.hora || '00:00')}:00`).getTime();
    if (!ts || ts <= Date.now()) return;
    if (ts - Date.now() > 30 * 86400000) return;   // só os próximos 30 dias (os distantes vêm depois)
    const corpo = `${a.cliente_nome || 'Cliente'}${a.servico ? ` · ${a.servico}` : ''} às ${a.hora}`;
    scheduleNotif({ title: 'Atendimento agora', body: corpo, tag: notifTag(a.data, 'atendimento-' + a.id), timestamp: ts }).catch(() => {});
  } catch {}
}

function _uid() { return auth.currentUser?.uid || null; }
// Código curto do link: 1 letra (A–Z) + N dígitos (ex.: A01). Começa com 2 dígitos
// (2600 combos) e o número CRESCE sozinho conforme o espaço enche (3, 4, 5 dígitos…).
function _codigoCurto(digitos = 2) {
  const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const l = L[Math.floor(Math.random() * L.length)];
  const n = String(Math.floor(Math.random() * 10 ** digitos)).padStart(digitos, '0');
  return l + n;
}
// mais colisões → mais dígitos (a cada 6 tentativas, +1 dígito)
const _codigoNaTentativa = i => _codigoCurto(2 + Math.floor(i / 6));
const _ehCodigoCurto = s => /^[A-Z]\d{2,}$/.test(s || '');
// Troca o slug do dono por um código curto livre (retry em colisão). Retorna o novo.
async function _slugCurtoLivre(uid) {
  for (let i = 0; i < 40; i++) {
    const code = _codigoNaTentativa(i);
    const { error } = await supabase.from('agenda_config').update({ slug: code }).eq('user_id', uid);
    if (!error) return code;
    if (!/duplicate|unique|23505/i.test(error.message || '')) throw new Error(error.message);
  }
  throw new Error('sem código curto livre');
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 1: DONO DA AGENDA
// ═══════════════════════════════════════════════════════════════
// Config do dono. Cria uma na primeira vez, já com um slug (o código do link).
export async function getAgendaConfig() {
  const uid = _uid(); if (!uid) return null;
  const { data, error } = await supabase.from('agenda_config').select('*').eq('user_id', uid).maybeSingle();
  if (error) throw new Error(error.message);
  if (data) {
    // migra códigos no formato antigo (aleatório) pro curto A01
    if (!_ehCodigoCurto(data.slug)) { try { data.slug = await _slugCurtoLivre(uid); } catch {} }
    return data;
  }
  // primeira vez: cria desativada, com código curto livre (retry em colisão, dígitos crescem)
  for (let i = 0; i < 40; i++) {
    const novo = { user_id: uid, slug: _codigoNaTentativa(i), titulo: 'Agende comigo', duracao_min: 60, horizonte_meses: 3, disponibilidade: {}, semanas: {}, ativo: false };
    const ins = await supabase.from('agenda_config').insert(novo).select('*').single();
    if (!ins.error) return ins.data;
    // corrida no user_id (2 abas) → lê a que ficou
    const re = await supabase.from('agenda_config').select('*').eq('user_id', uid).maybeSingle();
    if (re.data) return re.data;
    // senão foi colisão de slug → tenta outro código
    if (!/duplicate|unique|23505/i.test(ins.error.message || '')) throw new Error(ins.error.message);
  }
  throw new Error('sem código curto livre');
}

// Salva parcial (titulo, duracao_min, disponibilidade, semanas, ativo).
// `semanas` (exceções por semana) é opcional: se a coluna ainda não existir,
// tenta de novo sem ela pra não travar o resto da config.
export async function salvarAgendaConfig(patch) {
  const uid = _uid(); if (!uid) throw new Error('Sessão expirada');
  const full = { ...patch, updated_at: new Date().toISOString() };
  let { error } = await supabase.from('agenda_config').update(full).eq('user_id', uid);
  // Colunas novas (semanas, horizonte_meses) são opcionais: se ainda não existem
  // no banco, tenta de novo sem elas pra não travar o resto da config.
  if (error && /semanas|horizonte_meses|whatsapp|intervalo_min/i.test(error.message || '')) {
    const { semanas, horizonte_meses, whatsapp, intervalo_min, ...resto } = full;
    ({ error } = await supabase.from('agenda_config').update(resto).eq('user_id', uid));
    if (!error) throw new Error('Recurso novo precisa do SQL (colunas novas). O resto foi salvo.');
  }
  if (error) throw new Error(error.message);
}

// Agendamentos que o dono recebeu (de hoje pra frente, confirmados).
export async function getAgendamentos() {
  const uid = _uid(); if (!uid) return [];
  const hoje = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase.from('agendamentos')
    .select('*')   // '*': inclui cupom/cupom_desconto quando o sql/cupons.sql já rodou
    .eq('owner_id', uid).eq('status', 'confirmado').gte('data', hoje)
    .order('data', { ascending: true }).order('hora', { ascending: true });
  if (error) throw new Error(error.message);
  return data || [];
}

export async function cancelarAgendamento(id) {
  const { error } = await supabase.from('agendamentos').update({ status: 'cancelado' }).eq('id', id);
  if (error) throw new Error(error.message);
}

// TODOS os agendamentos do dono (passado + futuro, exceto cancelados) — pra montar
// a lista de Clientes e o histórico de cada um (inclui finalizados e faltas).
export async function getAgendamentosTodos() {
  const uid = _uid(); if (!uid) return [];
  const { data, error } = await supabase.from('agendamentos')
    .select('*')   // '*': inclui cupom/cupom_desconto quando o sql/cupons.sql já rodou
    .eq('owner_id', uid).neq('status', 'cancelado')
    .order('data', { ascending: false }).order('hora', { ascending: false });
  if (error) throw new Error(error.message);
  return data || [];
}

// (08/12) Cancelados dos últimos 30 dias pra frente: só pra Gestão de Leads oferecer o "remarcar".
export async function getCancelados() {
  const uid = _uid(); if (!uid) return [];
  const d = new Date(Date.now() - 30 * 864e5);
  const desde = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const { data, error } = await supabase.from('agendamentos').select('*')
    .eq('owner_id', uid).eq('status', 'cancelado').gte('data', desde).order('data', { ascending: true });
  if (error) throw new Error(error.message);
  return data || [];
}

// Um agendamento pelo id (pro detalhe aberto a partir do Ritual).
export async function getAgendamentoById(id) {
  const { data, error } = await supabase.from('agendamentos').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

// Atualiza o WhatsApp de um cliente em TODOS os atendimentos dele.
export async function atualizarContatoCliente(ids, contato) {
  if (!ids?.length) return;
  const { error } = await supabase.from('agendamentos').update({ cliente_contato: (contato || '').trim() || null }).in('id', ids);
  if (error) throw new Error(error.message);
}

// Atualiza NOME e/ou WhatsApp de um cliente em TODOS os atendimentos dele.
export async function atualizarCliente(ids, { nome, contato } = {}) {
  if (!ids?.length) return;
  const patch = {};
  if (nome != null) patch.cliente_nome = (nome || '').trim();
  if (contato != null) patch.cliente_contato = (contato || '').trim() || null;
  if (!Object.keys(patch).length) return;
  const { error } = await supabase.from('agendamentos').update(patch).in('id', ids);
  if (error) throw new Error(error.message);
}

// Muda o status de um atendimento: 'confirmado' | 'finalizado' | 'faltou' | 'cancelado'.
export async function atualizarStatusAgendamento(id, status) {
  const { error } = await supabase.from('agendamentos').update({ status }).eq('id', id);
  if (error) throw new Error(error.message);
}

// O PROFISSIONAL cria (sem id) ou edita (com id) um agendamento — migração, encaixe,
// ou completar dados (ex.: cadastrar o WhatsApp do cliente da migração).
export async function salvarAgendamentoManual(p) {
  const uid = _uid(); if (!uid) throw new Error('Sessão expirada');
  const row = {
    data: p.data, hora: p.hora,
    cliente_nome: (p.cliente_nome || '').trim(),
    cliente_contato: (p.cliente_contato || '').trim() || null,
    servico: p.servico || null,
    preco: (p.preco == null || p.preco === '') ? null : Number(p.preco),
    duracao_min: p.duracao_min || null,
    status: 'confirmado',
  };
  if (p.id) {
    const { error } = await supabase.from('agendamentos').update(row).eq('id', p.id);
    if (error) throw new Error(error.message);
    return p.id;
  }
  row.owner_id = uid;
  const { data, error } = await supabase.from('agendamentos').insert(row).select('id').single();
  if (error) throw new Error(/duplicate|unique|23505/i.test(error.message) ? 'Já existe um agendamento nesse dia e horário' : error.message);
  return data.id;
}

// Reagendou/editou a TASK no Ritual (openTaskEditor) → reflete no agendamento
// (data/hora/duração), pra o link público liberar/ocupar o slot certo e o
// histórico do cliente bater. Silencioso: falha aqui não trava a edição da task.
export async function moverAgendamento(agId, { data, hora, duracao_min, cliente_nome, cliente_contato } = {}) {
  const uid = _uid(); if (!uid || !agId) return { ok: false };
  const patch = {};
  if (data) patch.data = data;
  if (hora) patch.hora = hora;
  if (duracao_min != null) patch.duracao_min = duracao_min;
  if (cliente_nome != null) patch.cliente_nome = cliente_nome;
  if (cliente_contato != null) patch.cliente_contato = cliente_contato || null;
  if (!Object.keys(patch).length) return { ok: true };
  const { error } = await supabase.from('agendamentos').update(patch).eq('id', agId).eq('owner_id', uid);
  if (error) return { ok: false, error: /duplicate|unique|23505/i.test(error.message) ? 'Já existe um atendimento nesse dia e horário' : error.message };
  return { ok: true };
}

// Soma minutos a "HH:MM" → "HH:MM" (fim do atendimento).
function _addMin(hora, min) {
  const [h, m] = (hora || '00:00').split(':').map(Number);
  const t = h * 60 + m + (min || 0);
  return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

// Turno pelo horário (mesma lógica do pet), pra encaixar no card certo do Ritual.
function _pickShift(shifts, time) {
  if (!shifts.length) return null;
  if (!time) return shifts[0].id;
  const [h] = time.split(':').map(Number);
  const name = h >= 5 && h < 12 ? 'Manhã' : h >= 12 && h < 19 ? 'Tarde' : 'Noite';
  return (shifts.find(s => s.name === name) || shifts[0]).id;
}

// FASE C: cada agendamento confirmado vira um COMPROMISSO "Agenda Online" no Ritual
// do dono, com lembrete (bolinha vermelha). Idempotente via extra.agendamentoId —
// pode rodar quantas vezes quiser que não duplica. Retorna quantos criou.
//
// BUG de 09/10 (Larissa: "tem 3 compromissos e fica 6, aparece como cancelado"):
// se a busca dos agendamentos ativos FALHAVA (rede fraca no celular), o .catch
// devolvia [] → todo compromisso parecia de agendamento cancelado → marcava 🚫
// e criava outro igual. Agora: sem a lista confiável, NÃO mexe em nada; só
// marca cancelado o que o banco confirma como cancelado; e duas chamadas ao
// mesmo tempo (boot + abrir a Agenda) viram uma só.
let _syncEmAndamento = null;
export function sincronizarCompromissos() {
  return (_syncEmAndamento ||= _sincronizar().finally(() => { _syncEmAndamento = null; }));
}

// Status de agendamentos pelo id (só os que sumiram da lista de ativos)
async function _statusPorId(ids) {
  if (!ids.length) return {};
  const { data, error } = await supabase.from('agendamentos').select('id, status').in('id', ids);
  if (error) throw new Error(error.message);
  const st = {};
  for (const r of data || []) st[r.id] = r.status;
  return st;
}

async function _sincronizar() {
  const ags = await getAgendamentos();          // falhou → aborta (não adivinha)
  const todos = await getAgendamentosTodos();   // idem
  const ativos = new Set(todos.map(a => a.id));
  await _limparDuplicadosUmaVez(todos, ativos).catch(e => console.warn('[agenda] limpeza:', e));
  if (!ags.length) return 0;
  const shifts = await getShifts().catch(() => []);
  const porDia = {};
  for (const a of ags) (porDia[a.data] ||= []).push(a);
  let criados = 0;
  for (const dia of Object.keys(porDia)) {
    let existentes;
    try { existentes = await getDayTasks(dia); }
    catch { continue; }   // não leu o dia → não cria nada nele (criaria duplicado)
    // Agendamento CANCELADO (ex.: cliente cancelou pelo link) → marca o compromisso
    // como cancelado (🚫 + riscado), sem excluir, pra o dono ver o que aconteceu.
    // Só quando o BANCO confirma "cancelado" (ou o agendamento não existe mais).
    const sumidos = existentes.filter(t => t.agendamentoId && !ativos.has(t.agendamentoId) && !t.cancelled);
    if (sumidos.length) {
      const st = await _statusPorId(sumidos.map(t => t.agendamentoId)).catch(() => null);
      if (st) for (const t of sumidos) {
        if (st[t.agendamentoId] === 'cancelado' || !(t.agendamentoId in st)) {
          await updateDayTask(dia, t.id, { cancelled: true }).catch(() => {});
        }
      }
    }
    const jaSync = new Set(existentes.filter(t => t.agendamentoId).map(t => t.agendamentoId));
    for (const a of porDia[dia]) {
      _agendarLembreteAtendimento(a);   // garante o lembrete da hora (novos E antigos)
      if (jaSync.has(a.id)) continue;
      const partes = [a.cliente_nome];
      if (a.servico) partes.push(a.servico);
      const desc = partes.join(' · ');   // só nome + serviço (o WhatsApp fica no atendimento)
      await addDayTask(dia, {
        title: 'Agenda Online',
        desc,
        kind: 'commitment',
        startTime: a.hora,
        ...(a.duracao_min ? { horaFim: _addMin(a.hora, a.duracao_min) } : {}),
        order: existentes.length + criados,
        icon: '📅',
        categoryId: null,
        shiftId: _pickShift(shifts, a.hora),
        reminderEnabled: true,   // bolinha vermelha
        done: false,
        agendamentoId: a.id,     // vai pro extra → idempotência
      });
      jaSync.add(a.id);
      criados++;
    }
  }
  return criados;
}

// Conserto ÚNICO (por aparelho) do estrago do bug acima: no mesmo dia, dois
// compromissos do MESMO agendamento (mesmo id, não é palpite pelo texto) e o
// agendamento está ATIVO → apaga a cópia marcada 🚫 que não foi feita; se as
// duas estão ativas, fica a feita (ou a primeira). Olha os últimos 60 dias.
async function _limparDuplicadosUmaVez(todos, ativos) {
  const CHAVE = 'visao_agenda_dedupe_v1';
  try { if (localStorage.getItem(CHAVE)) return; } catch { return; }
  const desde = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
  const dias = [...new Set(todos.filter(a => a.data >= desde).map(a => a.data))];
  for (const dia of dias) {
    const tasks = await getDayTasks(dia);   // falhou → tenta de novo na próxima abertura
    const porAg = {};
    for (const t of tasks) if (t.agendamentoId && ativos.has(t.agendamentoId)) (porAg[t.agendamentoId] ||= []).push(t);
    for (const lista of Object.values(porAg)) {
      if (lista.length < 2) continue;
      const fica = lista.find(t => t.done && !t.cancelled) || lista.find(t => !t.cancelled) || lista[0];
      for (const t of lista) if (t !== fica && !t.done) await deleteDayTask(dia, t.id);
      if (fica.cancelled) await updateDayTask(dia, fica.id, { cancelled: false });
    }
  }
  try { localStorage.setItem(CHAVE, '1'); } catch { /* sem storage */ }
}

// ── ESPELHO agendamento ↔ compromisso (Ritual) ────────────────────────────
// Acha o compromisso ligado a um agendamento, procurando nos dias candidatos.
async function _taskDoAgendamento(agId, datas) {
  for (const dia of datas) {
    if (!dia) continue;
    const tasks = await getDayTasks(dia).catch(() => []);
    const t = tasks.find(x => x.agendamentoId === agId);
    if (t) return { dia, task: t };
  }
  return null;
}

function _descAg(ag) {
  const p = [ag.cliente_nome];
  if (ag.servico) p.push(ag.servico);
  return p.join(' · ');   // só nome + serviço (WhatsApp fica no bloco de atendimento)
}

// EXCLUIR atendimento: cancela o agendamento E apaga o compromisso ligado no Ritual.
export async function excluirAtendimento(ag) {
  await cancelarAgendamento(ag.id);
  const found = await _taskDoAgendamento(ag.id, [ag.data]);
  if (found) await deleteDayTask(found.dia, found.task.id).catch(() => {});
}

// Apagou o compromisso no Ritual → cancela o agendamento ligado.
export async function cancelarAgendamentoDaTask(agId) {
  if (agId) await cancelarAgendamento(agId).catch(() => {});
}

// EDITOU o agendamento → deixa o compromisso igual (desc, hora, fim; move de dia se mudou).
// Autossuficiente: recria a task DIRETO com os dados do atendimento (funciona pra
// atendimento passado OU futuro — não depende do sincronizarCompromissos, que só
// olha os futuros). No MESMO dia atualiza no lugar; se MUDOU de dia, cria no dia
// novo ANTES de apagar o antigo, pra o compromisso NUNCA sumir por uma falha.
export async function sincronizarTaskDoAgendamento(ag, oldData) {
  const found = await _taskDoAgendamento(ag.id, [oldData, ag.data]);
  const desc = _descAg(ag);
  const horaFim = ag.duracao_min ? _addMin(ag.hora, ag.duracao_min) : null;
  if (found && found.dia === ag.data) {
    await updateDayTask(ag.data, found.task.id, { desc, startTime: ag.hora, horaFim: horaFim || null }).catch(() => {});
    return;
  }
  const doneAntigo = !!found?.task?.done;
  const shifts = await getShifts().catch(() => []);
  let criou = true;
  try {
    await addDayTask(ag.data, {
      title: 'Agenda Online', desc, kind: 'commitment', startTime: ag.hora,
      ...(horaFim ? { horaFim } : {}), icon: '📅', categoryId: null,
      shiftId: _pickShift(shifts, ag.hora), reminderEnabled: true, done: doneAntigo,
      agendamentoId: ag.id,
    });
  } catch (e) { criou = false; console.warn('[agenda] recriar task falhou:', e); }
  if (criou && found) await deleteDayTask(found.dia, found.task.id).catch(() => {});
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 2: PÚBLICO (página do link — sem login)
// Mora em agenda-publica-dados.js pra a página leve não arrastar o app.
// ═══════════════════════════════════════════════════════════════
export { getAgendaPublica, getSlotsOcupados, estaOcupado, criarAgendamento } from './agenda-publica-dados.js';
