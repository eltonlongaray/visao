// ═══════════════════════════════════════════════════════════════
// mentoria-funil.js — 🎓 Mentoria › 🧭 Gestão de Leads (Kanban)
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1: OS DOIS CAMINHOS E ONDE A PESSOA ESTÁ
// BLOCO 2: AÇÃO PENDENTE (o 🔔) E PRAZOS
// BLOCO 3: DESENHO (Kanban e cards)
// ─────────────────────────────────────────────────────────────
// (08/12, Élton) Dois caminhos até virar aluna:
//   · direto  = sem produto de entrada: Lead → Conversando → Reunião marcada → Negociando → Virou aluna
//   · entrada = com produto de entrada: Comprou a entrada → No grupo → Participou do workshop → Negociando → Virou aluna
// Negociando tem prazo (3 dias depois da reunião, 7 depois do workshop). Acabou: o app sugere
// a 🔁 Repescagem e ela confirma com um toque. Lá fica o motivo e o dia de voltar a falar.
// Só LÓGICA + HTML. Quem grava é o mentoria-ui.js (mentoria_leads.funil · sql/mentoria-kanban.sql).
// ═══════════════════════════════════════════════════════════════

// === BLOCO 1: OS DOIS CAMINHOS E ONDE A PESSOA ESTÁ ===
const _FIM = [
  { k: 'negociando', nome: 'Negociando', ic: '🤝' },
  { k: 'aluna', nome: 'Virou aluna', ic: '🎓' },
  { k: 'repescagem', nome: 'Repescagem', ic: '🔁' },
];
export const CAMINHOS = {
  direto: { nome: '📅 Pela reunião', prazo: 3, cols: [
    { k: 'lead', nome: 'Lead', ic: '🌱' }, { k: 'conversando', nome: 'Conversando', ic: '💬' }, { k: 'reuniao', nome: 'Reunião marcada', ic: '📅' }, ..._FIM] },
  entrada: { nome: '🎟️ Pelo workshop', prazo: 7, cols: [
    { k: 'comprou', nome: 'Comprou a entrada', ic: '🎟️' }, { k: 'grupo', nome: 'No grupo', ic: '👥' }, { k: 'participou', nome: 'Participou do workshop', ic: '🙋' }, ..._FIM] },
};
const DIA = 864e5, NO_KANBAN = 2 * DIA;   // quem virou aluna fica 48h de vitória e segue só em 🎓 Alunas
const _z = n => String(n).padStart(2, '0');
export const isoDia = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${_z(d.getMonth() + 1)}-${_z(d.getDate())}`; };
export const somaDias = (iso, n) => { const [a, m, d] = iso.slice(0, 10).split('-').map(Number); return isoDia(new Date(a, m - 1, d + n)); };
const _dm = iso => { const m = /^\d{4}-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[2]}/${m[1]}` : ''; };
const _diaDe = ts => ts ? isoDia(ts) : '';

export const caminhoDe = l => CAMINHOS[l.funil?.caminho] ? l.funil.caminho : (l.selecionada || l.compareceu != null ? 'entrada' : 'direto');
// Reservou a vaga pela página DEPOIS da última mudança: volta pra Negociando sozinha
const _reservouDepois = l => !!l.reservou_em && (!l.funil?.desde || l.reservou_em > l.funil.desde);
export function colunaDe(l, agora = Date.now()) {
  const f = l.funil || {}, cam = caminhoDe(l);
  if (l.pago_em) return f.col === 'aluna' && agora - new Date(f.desde).getTime() < NO_KANBAN ? 'aluna' : null;
  if (_reservouDepois(l)) return 'negociando';
  if (f.col && f.col !== 'aluna' && CAMINHOS[cam].cols.some(c => c.k === f.col)) return f.col;
  if (l.nao_agora) return 'repescagem';
  if (cam === 'direto') return 'lead';
  return l.compareceu === true ? 'participou' : 'grupo';
}

// === BLOCO 2: AÇÃO PENDENTE (o 🔔) E PRAZOS ===
// Uma ação por vez. key = onde fica marcado que já foi feita (mentoria_leads.followup).
// m = mensagem pronta do modelo da profissional (mentoria-modelos/<slug>.js); sem ela, abre o WhatsApp em branco.
// vai = coluna pra onde ela anda quando toca no ✓.
export function prazoDe(l) {
  const f = l.funil || {};
  if (_reservouDepois(l)) return somaDias(_diaDe(l.reservou_em), CAMINHOS[caminhoDe(l)].prazo);
  return f.prazo || somaDias(_diaDe(f.desde || l.reservou_em || l.created_at), CAMINHOS[caminhoDe(l)].prazo);
}
export const inicioReuniao = l => l.funil?.reuniao ? new Date(l.funil.reuniao).getTime() : 0;

export function acaoDe(l, agora = Date.now()) {
  const col = colunaDe(l, agora), f = l.funil || {}, feito = l.followup || {}, hoje = isoDia(agora);
  const desde = _diaDe(f.desde || l.created_at), cand = [];
  if (col === 'lead') cand.push({ key: `chamar|${desde}`, m: 'lead_chamar', ic: '💬', txt: 'Chamar pra conversar', ok: '✓ Já chamei', vai: 'conversando' });
  if (col === 'conversando') {
    if (f.faltou) {
      cand.push({ key: `atraso|${f.faltou}`, m: 'reuniao_atraso', ic: '🙏', txt: 'Não apareceu: mandar o recado' });
      if (hoje > f.faltou) cand.push({ key: `faltou|${f.faltou}`, m: 'reuniao_faltou', ic: '🔁', txt: 'Não respondeu: remarcar a reunião' });
    } else {
      cand.push({ key: `problema|${desde}`, m: 'conv_problema', ic: '💬', txt: 'Perguntar o que impede ela' });
      cand.push({ key: `marcar|${desde}`, m: 'reuniao_marcar', ic: '📅', txt: 'Convidar pra conversa de 30 min' });
    }
  }
  if (col === 'reuniao') {
    const t = inicioReuniao(l), dia = f.reuniao?.slice(0, 10), hora = f.reuniao?.slice(11, 16);
    if (t && t <= agora) return { key: null, ic: '📝', txt: 'Como foi a reunião?', desfecho: true };
    if (f.reuniao) cand.push({ key: `combinado|${f.reuniao}`, m: 'reuniao_combinado', ic: '🤝', txt: 'Combinar o horário e o aviso de 4h' });
    if (dia === somaDias(hoje, 1)) cand.push({ key: `confirmar|${f.reuniao}`, m: 'reuniao_confirmar', ic: '📅', txt: `Véspera: confirmar a reunião de amanhã (${hora})` });
    if (dia === hoje) cand.push({ key: `1h|${f.reuniao}`, m: 'reuniao_1h', ic: '⏰', txt: `Hoje às ${hora}: 1 hora antes, mandar o link` });
  }
  if (col === 'comprou') cand.push({ key: `grupo|${desde}`, m: 'entrada_grupo', ic: '👥', txt: 'Colocar no grupo do workshop', ok: '✓ Já está no grupo', vai: 'grupo' });
  if (col === 'participou') cand.push({ key: 'd0_presente', m: 'd0_presente', ic: '💬', txt: 'Falar com ela sobre o workshop', ok: '✓ Já chamei', vai: 'negociando' });
  if (col === 'negociando') {
    const pz = prazoDe(l), ent = caminhoDe(l) === 'entrada';
    if (hoje > pz) return { key: null, ic: '⏳', txt: `O prazo acabou em ${_dm(pz)}. Mover pra Repescagem?`, acabou: true };
    if (l.reservou_em) cand.push({ key: 'abandono', m: 'abandono', ic: '💳', txt: 'Reservou e falta pagar' });
    if (hoje === pz) cand.push({ key: `fim|${pz}`, m: ent ? 'ultimo_dia' : 'neg_ultimo', ic: '⏰', txt: 'Hoje é o último dia do prazo' });
    else if (ent && hoje === somaDias(pz, -1)) cand.push({ key: `vespera|${pz}`, m: 'prazo', ic: '⏳', txt: 'O prazo acaba amanhã' });
    else if (hoje > somaDias(pz, -CAMINHOS[caminhoDe(l)].prazo)) cand.push({ key: `seguir|${pz}`, m: ent ? 'conversa' : 'neg_seguinte', ic: '💬', txt: ent ? 'Ver se ficou alguma dúvida' : 'Voltar a falar, como combinado' });
  }
  if (col === 'aluna') cand.push({ key: 'boas_vindas', m: 'boas_vindas', ic: '🎉', txt: 'Dar as boas-vindas' });
  if (col === 'repescagem' && f.retorno && f.retorno <= hoje) cand.push({ key: `voltar|${f.retorno}`, m: 'repescagem', ic: '🔔', txt: f.retorno === hoje ? 'Hoje é o dia de voltar a falar' : `Voltar a falar (era dia ${_dm(f.retorno)})`, ok: '✓ Já chamei' });
  return cand.find(a => !feito[a.key]) || null;
}
export const pendentes = (leads, agora) => leads.filter(l => colunaDe(l, agora) && acaoDe(l, agora)).length;

// === BLOCO 3: DESENHO ===
const _esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
export const reuniaoTxt = r => r ? `${SEM[new Date(r).getDay()]}, ${_dm(r)} às ${r.slice(11, 16)}` : '';

function _linha(l, col, agora) {
  const f = l.funil || {}, desde = _dm(_diaDe(f.desde || l.created_at)), hoje = isoDia(agora);
  if (col === 'lead') return `${l.formularios?.selecao ? '📝 Fez a inscrição' : 'Chegou'} em ${desde}`;
  if (col === 'conversando') return f.faltou ? `🚫 Não apareceu na reunião de ${_dm(f.faltou)}` : `Desde ${desde}`;
  if (col === 'reuniao') return f.reuniao ? reuniaoTxt(f.reuniao) : 'Falta o dia e a hora';
  if (col === 'negociando') { const p = prazoDe(l); return `⏳ ${p < hoje ? 'O prazo era' : 'Prazo até'} ${_dm(p)}${l.reservou_em ? ' · reservou a vaga' : ''}`; }
  if (col === 'repescagem') return [f.motivo && _esc(f.motivo), f.retorno && `🔔 Voltar a falar em ${_dm(f.retorno)}`].filter(Boolean).join('<br>') || `Desde ${desde}`;
  if (col === 'aluna') return `Entrou em ${_dm(_diaDe(l.pago_em))}`;
  return `Desde ${desde}`;
}
// Botões de andar (além da ação do 🔔): sempre o próximo passo natural da coluna
const _bt = (a, t, forte) => `<button class="${forte ? 'lg-acao-zap ver' : 'lg-acao-ok'}" data-mk="${a}" type="button">${t}</button>`;
function _passos(col, a, l) {
  if (a?.desfecho) return _bt('desfecho', '📝 Contar como foi', 1);
  if (a?.acabou) return _bt('repescar', '🔁 Mover', 1) + _bt('mais', '+3 dias') + _bt('pagou', '🎓 Virou aluna');
  if (col === 'conversando') return _bt('marcar', '📅 Marcar reunião', 1);
  if (col === 'reuniao') return _bt('marcar', l.funil?.reuniao ? '📅 Remarcar' : '📅 Pôr dia e hora');
  if (col === 'grupo') return _bt('foi', '🙋 Foi no workshop', 1) + _bt('naofoi', 'Não foi');
  if (col === 'negociando') return _bt('pagou', '🎓 Virou aluna', 1) + _bt('repescagem', '🔁 Repescagem');
  if (col === 'repescagem') return _bt('repescagem', l.funil?.retorno || l.funil?.motivo ? '✏️ Motivo e dia' : '🔔 Marcar dia de voltar a falar') + _bt('reabrir', '🤝 Voltou a negociar');
  return '';
}
function _card(l, col, linkDe, agora) {
  const a = acaoDe(l, agora), passos = _passos(col, a, l);
  const zap = a?.key ? linkDe(l, a.m) : null;
  return `<div class="lg-card" data-mk-id="${_esc(l.id)}" role="button" tabindex="0">
    <div class="lg-card-top"><b>${_esc(l.nome || 'Sem nome')}</b>${a ? '<span class="lg-sino" aria-label="Tem ação pendente">🔔<i></i></span>' : ''}</div>
    <small class="lg-card-sub">${_linha(l, col, agora)}</small>
    ${l.notas ? `<small class="mk-parecer">📝 ${_esc(l.notas)}</small>` : ''}
    ${a || passos ? `<div class="lg-acao">${a ? `<div class="lg-acao-txt">${a.ic} ${_esc(a.txt)}</div>` : ''}
      ${a?.key ? `<div class="lg-acao-bts">${zap ? `<a class="lg-acao-zap" href="${_esc(zap)}" target="_blank" rel="noopener">💬 ${/\?text=/.test(zap) ? 'Mandar mensagem' : 'Abrir WhatsApp'}</a>` : ''}<button class="lg-acao-ok" data-mk="feito" type="button">${a.ok || '✓ Feito'}</button></div>` : ''}
      ${passos ? `<div class="lg-acao-bts mk-passos">${passos}</div>` : ''}</div>` : ''}
  </div>`;
}
// linkDe(l, chaveDaMensagem) → link do WhatsApp (com o texto pronto, se existir) | null
export function kanbanHtml(leads, cam, linkDe, agora = Date.now()) {
  const ordem = { reuniao: l => l.funil?.reuniao || '9', negociando: prazoDe, repescagem: l => l.funil?.retorno || '9' };
  return `<div class="lg-funil mk-funil">${CAMINHOS[cam].cols.map(c => {
    const ls = leads.filter(l => caminhoDe(l) === cam && colunaDe(l, agora) === c.k)
      .sort((x, y) => (!!acaoDe(y, agora) - !!acaoDe(x, agora)) || (ordem[c.k] ? ordem[c.k](x).localeCompare(ordem[c.k](y)) : 0) || (x.nome || '').localeCompare(y.nome || '', 'pt', { sensitivity: 'base' }));
    const p = pendentes(ls, agora);
    return `<section class="lg-col mk-${c.k}" data-col="${c.k}"><div class="lg-col-tit"><span>${c.ic} ${c.nome}</span><span class="lg-col-n">${ls.length}${p ? ` · 🔔 ${p}` : ''}</span></div>
      ${ls.length ? ls.map(l => _card(l, c.k, linkDe, agora)).join('') : `<div class="lg-vazio">${c.k === 'aluna' ? 'Quem entrar aparece aqui por 2 dias e segue em 🎓 Alunas.' : 'Ninguém aqui agora.'}</div>`}</section>`;
  }).join('')}</div>`;
}
