// ═══════════════════════════════════════════════════════════════
// leads-funil.js — 💆 Atendimentos › 🧭 Gestão de Leads (Kanban) e as ações de 👥 Clientes
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1: ONDE A PESSOA ESTÁ (anda sozinha pelo status)
// BLOCO 2: AÇÃO PENDENTE DE CADA PESSOA (o 🔔 com bolinha vermelha)
// BLOCO 3: DESENHO (Kanban, "Pra fazer hoje" e os cards)
// ─────────────────────────────────────────────────────────────
// (08/12, Élton) O Kanban leva da captação à venda; depois as ações moram em 👥 Clientes.
//   · Lead: ninguém chamou ainda.
//   · Negociando: já chamou e não marcou; cancelou ou faltou antes da 1ª sessão.
//   · Agendou: 1ª sessão marcada (ficha, confirmar o horário).
//   · Virou cliente: veio na 1ª sessão. Fica 48h aqui de vitória e sai do Kanban.
// É cliente quem já foi atendida, tem sessão registrada ou comprou algo.
// "Atendida" = ✅ Finalizado OU horário confirmado que já passou (quase ninguém toca em Finalizar).
// c.cancelados = horários cancelados dos últimos 30 dias (separados de c.ags, que não tem cancelado).
// Só LÓGICA + HTML (sem banco). Quem grava o "✓ Feito" é o agenda-ui.js (agenda_config.crm).
// ═══════════════════════════════════════════════════════════════

// === BLOCO 1: ONDE A PESSOA ESTÁ ===
export const COLUNAS = [
  { k: 'lead', nome: 'Lead', ic: '🌱' },
  { k: 'negociando', nome: 'Negociando', ic: '🤝' },
  { k: 'agendou', nome: 'Agendou', ic: '📅' },
  { k: 'cliente', nome: 'Virou cliente', ic: '✅' },
];
const H = 3600000, DIA = 24 * H;
const NO_KANBAN = 48 * H;             // quem virou cliente ainda aparece 48h no Kanban
const FEEDBACK_DE = 48 * H, FEEDBACK_ATE = 7 * DIA;   // pergunta "como ficou" de 2 a 7 dias depois
const REMARCAR_ATE = 30 * DIA;        // cancelou/faltou há mais que isso: vale o "chamar de volta"
const RETOMAR_DEPOIS = 3;             // chamou há 3 dias e não marcou → retomar uma vez
const VOLTAR_DEPOIS = 21 * DIA;       // sem horário novo há 21 dias → chamar de volta

const _ini = a => new Date(`${a.data}T${String(a.hora || '00:00').slice(0, 5)}:00`).getTime();
const _fim = a => _ini(a) + (Number(a.duracao_min) || 60) * 60000;
const _iso = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const CHAMOU = { id: 'agendar', ref: 'lead' };

export function atendidos(c, agora = Date.now()) {
  return (c.ags || []).filter(a => a.status === 'finalizado' || (a.status === 'confirmado' && _fim(a) <= agora))
    .sort((x, y) => _ini(x) - _ini(y));
}
export function proximos(c, agora = Date.now()) {
  return (c.ags || []).filter(a => a.status === 'confirmado' && _fim(a) > agora).sort((x, y) => _ini(x) - _ini(y));
}
// Último horário que não aconteceu (cancelou ou faltou) e que nada substituiu depois
function _perdido(c, agora) {
  if (proximos(c, agora).length) return null;
  const u = [...(c.ags || []).filter(a => a.status === 'faltou'), ...(c.cancelados || [])].sort((x, y) => _ini(x) - _ini(y)).pop();
  if (!u) return null;
  const veio = atendidos(c, agora).some(a => _ini(a) >= _ini(u) || (u.status === 'cancelado' && a.created_at > u.created_at));
  return veio ? null : u;
}
// Quando virou cliente (ms): 1º atendimento, sessão registrada ou compra. datasDe(c) → ['AAAA-MM-DD', …]
function _virouEm(c, { agora, datasDe }) {
  const at = atendidos(c, agora)[0], hoje = _iso(agora);
  const ts = datasDe(c).filter(d => d && d <= hoje).map(d => new Date(`${String(d).slice(0, 10)}T12:00:00`).getTime());
  if (at) ts.push(_fim(at));
  return ts.length ? Math.min(...ts) : null;
}
const _base = o => ({ ...o, agora: o?.agora ?? Date.now(), feitas: o?.feitas || {}, datasDe: o?.datasDe || (() => []),
  interesseDe: o?.interesseDe || (() => []), fichaDe: o?.fichaDe || (() => null), waLink: o?.waLink || (() => null) });

export const ehCliente = (c, opts) => _virouEm(c, _base(opts)) != null;
// Coluna do Kanban, ou null (já é cliente e as ações dela estão em 👥 Clientes)
export function colunaDe(c, opts) {
  const o = _base(opts), virou = _virouEm(c, o);
  if (!atendidos(c, o.agora).length && proximos(c, o.agora).length && !_temSessao(c, o)) return 'agendou';
  if (virou != null) return o.agora - virou < NO_KANBAN ? 'cliente' : null;
  if ((c.ags || []).length || (c.cancelados || []).length || o.feitas[chaveAcao(c, CHAMOU)]) return 'negociando';
  return 'lead';
}
const _temSessao = (c, o) => !!o.sessaoDe?.(c);
// Etiqueta da lista e da busca
export function etapaDe(c, opts) {
  const k = colunaDe(c, opts);
  const col = COLUNAS.find(x => x.k === k);
  return k && k !== 'cliente' ? `${col.ic} ${col.nome}` : '✅ Cliente';
}

// === BLOCO 2: AÇÃO PENDENTE DE CADA PESSOA ===
// Uma ação por vez (a mais urgente). Cada uma tem uma chave com a referência (o horário ou o
// atendimento), então um atendimento novo gera ações novas. feitas = { chave: 'AAAA-MM-DD' }.
// a.ficha = 'enviar' | 'falta' | 'ver': o botão é da ficha (ficha-ui.js), não do WhatsApp com texto pronto.
const _nome1 = n => String(n || '').trim().split(/\s+/)[0] || '';
export const chaveAcao = (c, a) => `${c.key}|${a.id}|${a.ref}`;

export function acaoDe(c, opts) {
  const o = _base(opts), { agora, feitas } = o;
  const col = colunaDe(c, o), prox = proximos(c, agora)[0], at = atendidos(c, agora), ult = at[at.length - 1];
  const nome = _nome1(c.nome), hojeIso = _iso(agora), amanhaIso = _iso(agora + DIA);
  const cand = [];
  // Confirmar o horário de hoje/amanhã passa na frente de tudo
  if (prox && _ini(prox) > agora && (prox.data === hojeIso || prox.data === amanhaIso)) {
    const q = prox.data === hojeIso ? 'hoje' : 'amanhã';
    cand.push({ id: 'vespera', ref: prox.id, ic: '📅', txt: `Confirmar o horário de ${q} (${String(prox.hora).slice(0, 5)})`,
      msg: `Oi, ${nome}! Passando pra confirmar teu horário ${q} às ${String(prox.hora).slice(0, 5)} 😊 Posso confirmar?` });
  }
  if (col === 'lead' && c.contato) {
    cand.push({ ...CHAMOU, ic: '💬', txt: 'Chamar pra agendar', ok: '✓ Já chamei',
      msg: (c.triagens || []).length
        ? `Oi, ${nome}! Tudo bem? Vi que tu respondeu a triagem 😊 Quer que eu te passe os horários livres dessa semana?`
        : `Oi, ${nome}! Tudo bem? Quer que eu te passe os horários livres dessa semana? 😊` });
  }
  if (col === 'agendou') {
    const f = o.fichaDe(c);
    if (f && !f.id && c.contato) cand.push({ id: 'ficha', ref: prox.id, ic: '📋', txt: f.comecou ? 'Ela começou a ficha e não enviou' : 'Falta a ficha dela', ficha: 'enviar' });
    if (f?.id && f.falta && !f.pedida && c.contato) cand.push({ id: 'falta', ref: f.id, ic: '📋', txt: `Ficha com ${f.falta} em branco`, ficha: 'falta' });
    if (f?.id && prox.data === hojeIso) cand.push({ id: 'verficha', ref: prox.id, ic: '📋', txt: 'Ver a ficha antes de atender', ficha: 'ver' });
  }
  const perdeu = _perdido(c, agora), chamou = feitas[chaveAcao(c, CHAMOU)];
  if (col === 'negociando' && !perdeu && c.contato && chamou && chamou <= _iso(agora - RETOMAR_DEPOIS * DIA)) {
    cand.push({ id: 'retomar', ref: chamou, ic: '💬', txt: 'Chamou e ela ainda não marcou',
      msg: `Oi, ${nome}! Passando pra saber se tu ainda quer marcar teu horário 😊 Se ficou alguma dúvida, me conta que eu te ajudo.` });
  }
  if (perdeu && col !== 'lead' && (col === 'negociando' || agora - _ini(perdeu) <= REMARCAR_ATE)) {
    cand.push({ id: 'remarcar', ref: perdeu.id, ic: '🔁', txt: perdeu.status === 'faltou' ? 'Faltou: remarcar' : 'Cancelou: remarcar',
      msg: `Oi, ${nome}! Vi que não deu pra vir no teu horário. Quer remarcar? Te passo os horários livres 😊` });
  }
  if (ult) {
    const desde = agora - _fim(ult), interesse = desde >= FEEDBACK_DE ? o.interesseDe(c) : [];
    if (desde >= FEEDBACK_DE && desde <= FEEDBACK_ATE) cand.push({ id: 'feedback', ref: ult.id, ic: '💬', txt: 'Perguntar como ela ficou',
      msg: `Oi, ${nome}! Como tu ficou depois da sessão? Me conta como está se sentindo 💜` });
    if (interesse.length) {
      const itens = interesse.slice(0, 2).join(' e ');
      cand.push({ id: 'oferta', ref: ult.id, ic: '🎁', txt: `Oferecer ${itens}`,
        msg: `Oi, ${nome}! Lembrei de ti: tu tinha mostrado interesse em ${itens}. Quer que eu te reserve um horário? 😊` });
    }
    if (!prox && desde >= VOLTAR_DEPOIS) cand.push({ id: 'voltar', ref: ult.id, ic: '🔁', txt: 'Chamar de volta',
      msg: `Oi, ${nome}! Faz um tempinho desde a tua última sessão. Que tal agendar a próxima? Te passo os horários livres 😊` });
  }
  return cand.find(a => !feitas[chaveAcao(c, a)]) || null;
}
// A ação aparece num lugar só: no Kanban até a 1ª sessão; depois, em 👥 Clientes.
const _noKanban = (c, o) => { const k = colunaDe(c, o); return !!k && k !== 'cliente'; };
const ORDEM = ['vespera', 'remarcar', 'feedback', 'oferta', 'voltar'];
export function pendentesLeads(clientes, opts) {
  const o = _base(opts);
  return clientes.filter(c => _noKanban(c, o)).map(c => ({ c, a: acaoDe(c, o) })).filter(x => x.a);
}
export function pendentesClientes(clientes, opts) {
  const o = _base(opts);
  return clientes.filter(c => !_noKanban(c, o)).map(c => ({ c, a: acaoDe(c, o) })).filter(x => x.a)
    .sort((x, y) => (ORDEM.indexOf(x.a.id) - ORDEM.indexOf(y.a.id)) || (x.c.nome || '').localeCompare(y.c.nome || '', 'pt', { sensitivity: 'base' }));
}

// === BLOCO 3: DESENHO ===
const _esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const _dm = iso => { const m = /^\d{4}-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[2]}/${m[1]}` : ''; };

function _linha(c, col, o) {
  const prox = proximos(c, o.agora)[0], at = atendidos(c, o.agora), ult = at[at.length - 1];
  if (col === 'lead') return (c.triagens || []).length ? '📝 Fez a triagem' : c.direct ? '📸 Chegou pelo Instagram' : 'Sem horário ainda';
  if (col === 'negociando') {
    const u = _perdido(c, o.agora);
    if (u) return `${u.status === 'faltou' ? '🚫 Faltou' : '⚠️ Cancelou'} ${_dm(u.data)}`;
    const ch = o.feitas[chaveAcao(c, CHAMOU)];
    return ch ? `💬 Chamada em ${_dm(ch)}` : 'Ainda não marcou';
  }
  if (col === 'agendou') return `📅 ${_dm(prox.data)} às ${_esc(String(prox.hora).slice(0, 5))}${prox.servico ? ` · ${_esc(prox.servico)}` : ''}`;
  const base = ult ? `✅ ${at.length > 1 ? 'Última' : 'Atendida'} ${_dm(ult.data)}${at.length > 1 ? ` · 🔁 ${at.length}ª vez` : ''}` : '✅ Já comprou';
  return prox ? `${base} · 📅 próx. ${_dm(prox.data)}` : base;
}
const _BT_FICHA = { enviar: '📤 Enviar ficha', falta: '📤 Pedir o que falta', ver: '📋 Ver ficha' };

function _cardHtml(c, a, col, o) {
  const wa = a && !a.ficha && o.waLink(c.contato), f = col === 'agendou' ? o.fichaDe(c) : null;
  const verFicha = f?.id && a?.ficha !== 'ver';
  return `<div class="lg-card" data-cli-open="${_esc(c.key)}" role="button" tabindex="0">
    <div class="lg-card-top"><b>${_esc(c.nome || 'Sem nome')}</b>${a ? '<span class="lg-sino" aria-label="Tem ação pendente">🔔<i></i></span>' : ''}</div>
    <small class="lg-card-sub">${_linha(c, col, o)}</small>
    ${f && !['enviar', 'falta'].includes(a?.ficha) ? `<small class="lg-card-sub">📋 ${!f.id ? (f.comecou ? 'Começou a ficha e não enviou' : 'Ainda não respondeu a ficha') : f.falta ? `Ficha com ${f.falta} em branco${f.pedida ? ' · já pedido' : ''}` : 'Ficha completa'}</small>` : ''}
    ${f?.alerta?.length ? `<small class="lg-card-saude">⚠️ ${_esc(f.alerta.join(' · '))}</small>` : ''}
    ${verFicha ? `<button class="lg-ver-ficha" data-parar data-lg-ficha="ver" data-cli="${_esc(c.key)}" type="button">📋 Ver ficha</button>` : ''}
    ${a ? `<div class="lg-acao"><div class="lg-acao-txt">${a.ic} ${_esc(a.txt)}</div>
      <div class="lg-acao-bts">${a.ficha ? `<button class="lg-acao-zap${a.ficha === 'ver' ? ' ver' : ''}" data-parar data-lg-ficha="${a.ficha}" data-cli="${_esc(c.key)}" type="button">${_BT_FICHA[a.ficha]}</button>`
        : wa ? `<a class="lg-acao-zap" data-parar href="${wa}?text=${encodeURIComponent(a.msg)}" target="_blank" rel="noopener">💬 Mandar mensagem</a>` : ''}
      <button class="lg-acao-ok" data-parar data-acao-feita="${_esc(chaveAcao(c, a))}" type="button">${a.ok || '✓ Feito'}</button></div></div>` : ''}
  </div>`;
}

// 🧭 Kanban. waLink(contato) → 'https://wa.me/55…' | null · fichaDe(c) → resumo da ficha (ficha-ui.js)
export function funilHtml(clientes, opts) {
  const o = _base(opts), por = Object.fromEntries(COLUNAS.map(c => [c.k, []]));
  for (const c of clientes) { const k = colunaDe(c, o); if (k) por[k].push(c); }
  const quando = c => { const p = proximos(c, o.agora)[0]; return p ? _ini(p) : 0; };
  return `<div class="lg-funil">${COLUNAS.map(col => {
    const cs = por[col.k].map(c => ({ c, a: col.k === 'cliente' ? null : acaoDe(c, o) }))
      .sort((x, y) => (col.k === 'agendou' ? quando(x.c) - quando(y.c) : (!!y.a - !!x.a)) || (x.c.nome || '').localeCompare(y.c.nome || '', 'pt', { sensitivity: 'base' }));
    const pend = cs.filter(x => x.a).length;
    return `<section class="lg-col lg-col-${col.k}">
      <div class="lg-col-tit"><span>${col.ic} ${col.nome}</span><span class="lg-col-n">${cs.length}${pend ? ` · 🔔 ${pend}` : ''}</span></div>
      ${cs.length ? cs.map(({ c, a }) => _cardHtml(c, a, col.k, o)).join('') : '<div class="lg-vazio">Ninguém aqui agora.</div>'}
    </section>`;
  }).join('')}</div>`;
}

// 🔔 Pra fazer hoje (topo de 👥 Clientes): as 3 mais urgentes e o resto no "Ver mais"
export function praFazerHtml(clientes, opts, abertas = false) {
  const o = _base(opts), ps = pendentesClientes(clientes, o);
  if (!ps.length) return '';
  const vis = abertas ? ps : ps.slice(0, 3);
  return `<section class="lg-hoje"><div class="lg-col-tit"><span>🔔 Pra fazer hoje</span><span class="lg-col-n">${ps.length}</span></div>
    ${vis.map(({ c, a }) => _cardHtml(c, a, null, o)).join('')}
    ${ps.length > 3 ? `<button class="lg-mais" data-lg-mais type="button">${abertas ? 'Ver menos' : `Ver mais ${ps.length - 3}`}</button>` : ''}
  </section>`;
}
