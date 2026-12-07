// ─── ÍNDICE ──────────────────────────────────────────────────
// PRÓXIMA SESSÃO DO TRATAMENTO (07/12/2026) — só contas, sem tela e sem banco
// BLOCO 1 — ajudantes
// BLOCO 2 — serviços do tratamento e posição no pacote
// BLOCO 3 — próxima já marcada · sugestão de data/hora/serviço · choque de horário
// Usado por: ficha-sessoes-ui.js (botão 📅) e agenda-ui.js (formulário)
// ─────────────────────────────────────────────────────────────

// === BLOCO 1: AJUDANTES ===
const _norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const _iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const _min = h => { const [a, b] = String(h || '0:0').split(':').map(Number); return a * 60 + (b || 0); };
const _vale = a => a.status === 'confirmado' || a.status === 'finalizado';   // falta e cancelamento não gastam sessão
const _ordem = (a, b) => (a.data + a.hora < b.data + b.hora ? -1 : 1);

// === BLOCO 2: SERVIÇOS DO TRATAMENTO E PACOTE ===
// Tratamento 's:<serviço>' ou 'v:<venda>' → o serviço e o pacote dele (pacoteDe). Sem tratamento → null.
function _servicos(trat, cfg, vendas) {
  const servs = cfg?.servicos || [], id = String(trat?.id || '');
  if (!id || id === '_sem') return null;
  const v = id.startsWith('v:') ? vendas.find(x => 'v:' + x.id === id) : null;
  const s = servs.find(x => 's:' + x.id === id) || (v && (servs.find(x => x.id === v.servico_id) || servs.find(x => x.nome === v.item)))
    || servs.find(x => trat.nome && _norm(x.nome).split(' (')[0] === _norm(trat.nome));
  if (!s) return [];
  const base = s.pacoteDe ? servs.find(x => x.id === s.pacoteDe) || s : s;
  return [...new Set([s, base, ...servs.filter(x => x.pacoteDe === base.id)])];
}
// Em qual sessão do pacote a próxima cai; null = não há pacote em aberto (cobra normal).
function _pacote(serv, c, vendas) {
  const total = serv.sessoes || 1; if (total < 2) return null;
  const ags = (c.ags || []).filter(a => _vale(a) && a.servico === serv.nome);
  const vs = vendas.filter(v => v.tipo === 'pacote' && (v.servico_id === serv.id || _norm(v.item) === _norm(serv.nome)));
  if (vs.length) {
    const v = vs.reduce((a, b) => (a.data >= b.data ? a : b)), t = v.sessoes || total;
    const n = ags.filter(a => a.data >= v.data).length + 1;
    return n <= t ? { n, total: t } : null;
  }
  // venda não lançada no 💰: conta pelos atendimentos marcados (a 1ª é a compra)
  const feitas = ags.length % total;
  return feitas ? { n: feitas + 1, total } : null;
}

// === BLOCO 3: PRÓXIMA, SUGESTÃO E CHOQUE ===
export function proximaDoTratamento(c, trat, cfg, vendas = [], agora = new Date()) {
  const servs = _servicos(trat, cfg, vendas), nomes = servs && new Set(servs.map(s => s.nome));
  const hoje = _iso(agora), min = agora.getHours() * 60 + agora.getMinutes();
  return (c.ags || []).filter(a => a.status === 'confirmado' && (a.data > hoje || (a.data === hoje && _min(a.hora) > min))
    && (!nomes || nomes.has(a.servico))).sort(_ordem)[0] || null;
}

// 7 dias depois da última sessão, no horário do último atendimento, com o serviço do tratamento.
export function sugestaoProxima(c, trat, ultimaData, cfg, vendas = [], agora = new Date()) {
  const hoje = _iso(agora), ags = (c.ags || []).filter(_vale).slice().sort(_ordem);
  let servs = _servicos(trat, cfg, vendas);
  if (!servs) servs = (cfg?.servicos || []).filter(s => s.nome === ags.at(-1)?.servico);
  const nomes = new Set(servs.map(s => s.nome));
  const comPac = servs.map(s => ({ s, p: _pacote(s, c, vendas) })).find(x => x.p);
  const serv = comPac?.s || servs.find(s => !s.pacoteDe) || servs[0] || null;
  const d = new Date(ultimaData + 'T12:00'); d.setDate(d.getDate() + 7);
  const ult = ags.filter(a => nomes.has(a.servico)).at(-1) || ags.at(-1);
  return { nome: c.nome || '', contato: c.contato || '', servicoId: serv?.id || '', pacote: comPac?.p || null,
    data: _iso(d) > hoje ? _iso(d) : hoje, hora: ult?.hora || '09:00' };
}

export function atendimentoNoHorario(todos, data, hora, dur) {
  const i = _min(hora), f = i + (Number(dur) || 60);
  return (todos || []).find(a => a.status === 'confirmado' && a.data === data && _min(a.hora) < f && _min(a.hora) + (a.duracao_min || 60) > i) || null;
}
