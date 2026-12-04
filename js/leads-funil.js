// ═══════════════════════════════════════════════════════════════
// leads-funil.js — 🎯 Gestão de Leads › 👥 Clientes › 🧭 Funil (Élton, 04/12/2026)
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1: COLUNAS E EM QUAL COLUNA A PESSOA ESTÁ (anda sozinha pelo status)
// BLOCO 2: AÇÃO PENDENTE DE CADA PESSOA (o 🔔 com bolinha vermelha)
// BLOCO 3: DESENHO (lista do funil, cards e o sininho)
// ─────────────────────────────────────────────────────────────
// Lead → Negociando → Virou cliente → Pós-venda.
//   · Lead: só fez a triagem ou chegou pelo Instagram (ainda sem horário).
//   · Negociando: tem horário marcado; cancelou/faltou também fica aqui (Élton, 04/12).
//   · Virou cliente: atendida há menos de 48h.
//   · Pós-venda: atendida há mais de 48h. Quem continua comprando FICA aqui (relacionamento).
// "Atendida" = ✅ Finalizado OU horário confirmado que já passou (quase ninguém toca em Finalizar).
// Só LÓGICA + HTML (sem banco). Quem grava o "✓ Feito" é o agenda-ui.js (agenda_config.crm).
// ═══════════════════════════════════════════════════════════════

// === BLOCO 1: COLUNAS E EM QUAL COLUNA A PESSOA ESTÁ ===
export const COLUNAS = [
  { k: 'lead', nome: 'Lead', ic: '🌱' },
  { k: 'negociando', nome: 'Negociando', ic: '🤝' },
  { k: 'cliente', nome: 'Virou cliente', ic: '✅' },
  { k: 'posvenda', nome: 'Pós-venda', ic: '💜' },
];
const H = 3600000, DIA = 24 * H;
const POS_VENDA_DEPOIS = 48 * H;      // vira Pós-venda 48h depois do atendimento
const FEEDBACK_ATE = 7 * DIA;         // pergunta "como ficou" até 7 dias depois
const VOLTAR_DEPOIS = 21 * DIA;       // sem horário novo há 21 dias → chamar de volta

const _ini = a => new Date(`${a.data}T${String(a.hora || '00:00').slice(0, 5)}:00`).getTime();
const _fim = a => _ini(a) + (Number(a.duracao_min) || 60) * 60000;
const _iso = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function atendidos(c, agora = Date.now()) {
  return (c.ags || []).filter(a => a.status === 'finalizado' || (a.status === 'confirmado' && _fim(a) <= agora))
    .sort((x, y) => _ini(x) - _ini(y));
}
export function proximos(c, agora = Date.now()) {
  return (c.ags || []).filter(a => a.status === 'confirmado' && _fim(a) > agora).sort((x, y) => _ini(x) - _ini(y));
}
export function colunaDe(c, agora = Date.now()) {
  const at = atendidos(c, agora);
  if (at.length) return agora - _fim(at[at.length - 1]) < POS_VENDA_DEPOIS ? 'cliente' : 'posvenda';
  if ((c.ags || []).length) return 'negociando';
  return 'lead';
}

// === BLOCO 2: AÇÃO PENDENTE DE CADA PESSOA ===
// Uma ação por vez (a mais urgente). Cada uma tem uma chave com a referência (o horário ou o
// atendimento), então um atendimento novo gera ações novas. feitas = { chave: 'AAAA-MM-DD' }.
const _nome1 = n => String(n || '').trim().split(/\s+/)[0] || '';
export const chaveAcao = (c, a) => `${c.key}|${a.id}|${a.ref}`;

export function acaoDe(c, { agora = Date.now(), feitas = {}, interesse = [] } = {}) {
  const col = colunaDe(c, agora), prox = proximos(c, agora)[0], at = atendidos(c, agora), ult = at[at.length - 1];
  const nome = _nome1(c.nome);
  const hojeIso = _iso(agora), amanhaIso = _iso(agora + DIA);
  const cand = [];
  // Confirmar o horário de hoje/amanhã (Negociando e Pós-venda)
  if (prox && (prox.data === hojeIso || prox.data === amanhaIso)) {
    const q = prox.data === hojeIso ? 'hoje' : 'amanhã';
    cand.push({ id: 'vespera', ref: prox.id, ic: '📅', txt: `Confirmar o horário de ${q} (${String(prox.hora).slice(0, 5)})`,
      msg: `Oi, ${nome}! Passando pra confirmar teu horário ${q} às ${String(prox.hora).slice(0, 5)} 😊 Posso confirmar?` });
  }
  if (col === 'lead' && c.contato) {
    cand.push({ id: 'agendar', ref: 'lead', ic: '💬', txt: 'Chamar pra agendar',
      msg: (c.triagens || []).length
        ? `Oi, ${nome}! Tudo bem? Vi que tu respondeu a triagem 😊 Quer que eu te passe os horários livres dessa semana?`
        : `Oi, ${nome}! Tudo bem? Quer que eu te passe os horários livres dessa semana? 😊` });
  }
  if (col === 'negociando' && !prox) {
    const ultAg = [...(c.ags || [])].sort((x, y) => _ini(x) - _ini(y)).pop();
    if (ultAg && (ultAg.status === 'cancelado' || ultAg.status === 'faltou')) {
      cand.push({ id: 'remarcar', ref: ultAg.id, ic: '🔁', txt: ultAg.status === 'faltou' ? 'Faltou: remarcar' : 'Cancelou: remarcar',
        msg: `Oi, ${nome}! Vi que não deu pra vir no teu horário. Quer remarcar? Te passo os horários livres 😊` });
    }
  }
  if (col === 'posvenda' && ult) {
    const desde = agora - _fim(ult);
    if (desde <= FEEDBACK_ATE) cand.push({ id: 'feedback', ref: ult.id, ic: '💬', txt: 'Perguntar como ela ficou',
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

// === BLOCO 3: DESENHO ===
const _esc = s => String(s ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const _dm = iso => { const m = /^\d{4}-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[2]}/${m[1]}` : ''; };
const _ord = n => `${n}ª`;

function _linha(c, col, agora) {
  const prox = proximos(c, agora)[0], at = atendidos(c, agora), ult = at[at.length - 1];
  if (col === 'lead') return (c.triagens || []).length ? '📝 Fez a triagem' : c.direct ? '📸 Chegou pelo Instagram' : 'Sem horário ainda';
  if (col === 'negociando') {
    if (prox) return `📅 ${_dm(prox.data)} às ${_esc(String(prox.hora).slice(0, 5))}${prox.servico ? ` · ${_esc(prox.servico)}` : ''}`;
    const u = [...(c.ags || [])].sort((x, y) => _ini(x) - _ini(y)).pop();
    return u?.status === 'faltou' ? '🚫 Faltou' : '⚠️ Cancelou';
  }
  const base = `✅ ${col === 'cliente' ? 'Atendida' : 'Última'} ${_dm(ult?.data)}${at.length > 1 ? ` · 🔁 ${_ord(at.length)} vez` : ''}`;
  return prox ? `${base} · 📅 próx. ${_dm(prox.data)}` : base;
}

// waLink(contato) → 'https://wa.me/55…' | null (vem do agenda-ui)
export function funilHtml(clientes, { agora = Date.now(), feitas = {}, interesseDe = () => [], waLink = () => null } = {}) {
  const por = Object.fromEntries(COLUNAS.map(c => [c.k, []]));
  for (const c of clientes) por[colunaDe(c, agora)].push(c);
  return `<div class="lg-funil">${COLUNAS.map(col => {
    const cs = por[col.k].map(c => ({ c, a: acaoDe(c, { agora, feitas, interesse: interesseDe(c) }) }))
      .sort((x, y) => (!!y.a - !!x.a) || (x.c.nome || '').localeCompare(y.c.nome || '', 'pt', { sensitivity: 'base' }));
    const pend = cs.filter(x => x.a).length;
    return `<section class="lg-col lg-col-${col.k}">
      <div class="lg-col-tit"><span>${col.ic} ${col.nome}</span><span class="lg-col-n">${cs.length}${pend ? ` · 🔔 ${pend}` : ''}</span></div>
      ${cs.length ? cs.map(({ c, a }) => {
        const wa = a && waLink(c.contato);
        return `<div class="lg-card" data-cli-open="${_esc(c.key)}" role="button" tabindex="0">
          <div class="lg-card-top"><b>${_esc(c.nome || 'Sem nome')}</b>${a ? '<span class="lg-sino" aria-label="Tem ação pendente">🔔<i></i></span>' : ''}</div>
          <small class="lg-card-sub">${_linha(c, col.k, agora)}</small>
          ${a ? `<div class="lg-acao"><div class="lg-acao-txt">${a.ic} ${_esc(a.txt)}</div>
            <div class="lg-acao-bts">${wa ? `<a class="lg-acao-zap" data-parar href="${wa}?text=${encodeURIComponent(a.msg)}" target="_blank" rel="noopener">💬 Mandar mensagem</a>` : ''}
            <button class="lg-acao-ok" data-parar data-acao-feita="${_esc(chaveAcao(c, a))}" type="button">✓ Feito</button></div></div>` : ''}
        </div>`;
      }).join('') : '<div class="lg-vazio">Ninguém aqui agora.</div>'}
    </section>`;
  }).join('')}</div>`;
}

// Quantas pessoas têm ação pendente (pro card 👥 Clientes e a lista)
export function contarPendentes(clientes, opts = {}) {
  return clientes.filter(c => acaoDe(c, { ...opts, interesse: (opts.interesseDe || (() => []))(c) })).length;
}
