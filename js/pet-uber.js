// ═══════════════════════════════════════════════════════════════
// pet-uber.js — Fechamento da Uber na segunda (Élton, 14/12/2026)
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1: contextoUber (lê as transações e diz se dá pra perguntar)
// BLOCO 2: lerValor (frase → valor que caiu)
// ─────────────────────────────────────────────────────────────
// Só aparece pra quem trabalha com aplicativo: quem escolheu a Uber nas fontes de renda do Raio-X
// (ou tem ganho lançado na conta "Uber" nas últimas 3 semanas). Os outros nunca veem a pergunta.
// A Uber paga a semana (seg a dom) na segunda por volta das 12h30, no banco da pessoa (não é o
// Mercado Pago, então não entra sozinho). Depois das 12h30 o Pet pergunta "quanto caiu?",
// registra a transferência Uber → banco e, se sobrou diferença (corrida paga na mão, em dinheiro
// ou Pix), oferece passar pro Dinheiro pra zerar a conta Uber.
// Só INTERPRETA (sem banco, sem DOM). Quem age é o assistente-ia.js (BLOCO 8.8, tipo 'uber').
// ═══════════════════════════════════════════════════════════════

export const CONTA_UBER = 'Uber';
export const HORA_UBER = [12, 30];   // a Uber paga por volta das 12h30

const diaISO = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const menos = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return diaISO(new Date(y, m - 1, d - n)); };
const ehUber = c => String(c || '').trim().toLowerCase() === CONTA_UBER.toLowerCase();
const r2 = v => Math.round(v * 100) / 100;

// === BLOCO 1: contextoUber ===
// txs = transações dos últimos ~5 semanas (fin_transacoes). hoje = 'AAAA-MM-DD'.
// Devolve null quando não é caso de perguntar (não usa a conta Uber ou já fechou hoje).
export function contextoUber(txs = [], hoje, noRaioX = false) {
  const usa = noRaioX || txs.some(t => t.tipo === 'ganho' && ehUber(t.conta) && t.data >= menos(hoje, 21));
  if (!usa) return null;
  const saiuDaUber = txs.filter(t => t.tipo === 'transf' && ehUber(t.conta));
  // (14/12) A Uber às vezes atrasa: a pergunta fica até a pessoa responder, de segunda a domingo
  const seg = segundaDa(hoje);
  if (saiuDaUber.some(t => t.data >= seg && t.data <= hoje && t.destino !== 'Dinheiro')) return null;   // já fechou essa semana
  // Pra onde a Uber costuma pagar: o banco da última transferência (fora Dinheiro e cofres)
  const banco = saiuDaUber.filter(t => t.destino && !/^(cofre|negocio):/.test(t.destino) && t.destino !== 'invest' && t.destino !== 'Dinheiro')
    .sort((a, b) => String(b.data).localeCompare(String(a.data)))[0]?.destino || null;
  // A semana que a Uber paga agora: de segunda passada a domingo
  const ini = menos(seg, 7), fim = menos(seg, 1);
  const pendente = r2(txs.filter(t => t.tipo === 'ganho' && ehUber(t.conta) && t.data >= ini && t.data <= fim)
    .reduce((s, t) => s + (Number(t.valor) || 0), 0));
  return { banco, pendente, ini, fim };
}

// (14/12, Élton) O card do Controle nunca some pra quem é motorista: ou pergunta, ou mostra o resultado.
export function usaUber(txs = [], hoje, noRaioX = false) {
  return noRaioX || txs.some(t => t.tipo === 'ganho' && ehUber(t.conta) && t.data >= menos(hoje, 21));
}
// Último fechamento registrado: quanto caiu, onde, a semana, as corridas lançadas e o que foi pago na mão
export function ultimoUber(txs = []) {
  const pg = txs.filter(t => t.tipo === 'transf' && ehUber(t.conta) && t.destino && t.destino !== 'Dinheiro')
    .sort((a, b) => String(b.data).localeCompare(String(a.data)))[0];
  if (!pg) return null;
  const seg = segundaDa(pg.data), ini = menos(seg, 7), fim = menos(seg, 1);
  const soma = f => r2(txs.filter(f).reduce((s, t) => s + (Number(t.valor) || 0), 0));
  return {
    data: pg.data, ini, fim, banco: pg.destino,
    valor: soma(t => t.tipo === 'transf' && ehUber(t.conta) && t.destino === pg.destino && t.data >= seg && t.data <= menos(seg, -6)),
    naMao: soma(t => t.tipo === 'transf' && ehUber(t.conta) && t.destino === 'Dinheiro' && t.data >= seg && t.data <= menos(seg, -6)),
    corridas: soma(t => t.tipo === 'ganho' && ehUber(t.conta) && t.data >= ini && t.data <= fim),
  };
}

// (14/12, Élton) O fechamento da semana que a pessoa está vendo (seg = segunda dessa semana): o que a
// Uber pagou nessa segunda (corridas da semana anterior). Sem transferência, vale um ganho lançado
// direto no banco com o nome ou a renda Uber (ex.: antes de começar a lançar as corridas).
export function uberDaSemana(txs = [], seg) {
  const ate = menos(seg, -6), ini = menos(seg, 7), fim = menos(seg, 1);
  const soma = l => r2(l.reduce((s, t) => s + (Number(t.valor) || 0), 0));
  const pgs = txs.filter(t => t.tipo === 'transf' && ehUber(t.conta) && t.destino && t.destino !== 'Dinheiro' && t.data >= seg && t.data <= ate);
  const corridas = soma(txs.filter(t => t.tipo === 'ganho' && ehUber(t.conta) && t.data >= ini && t.data <= fim));
  if (pgs.length) {
    const mao = txs.filter(t => t.tipo === 'transf' && ehUber(t.conta) && t.destino === 'Dinheiro' && t.data >= seg && t.data <= ate);
    return { seg, ini, fim, banco: pgs[0].destino, valor: soma(pgs), naMao: soma(mao), corridas, tx: pgs[0] };
  }
  // Só no banco (nunca Dinheiro: corrida particular paga na mão não é o pagamento da Uber), no nome "Uber …"
  const direto = txs.find(t => t.tipo === 'ganho' && !ehUber(t.conta) && t.conta !== 'Dinheiro' && t.data >= seg && t.data <= ate && /^uber\b/i.test(String(t.descricao || '').trim()));
  if (direto) return { seg, ini, fim, banco: direto.conta, valor: r2(Number(direto.valor) || 0), naMao: 0, corridas, tx: direto };
  return { seg, ini, fim, corridas, tx: null };
}

// (14/12, Élton) Histórico: uma linha por segunda de pagamento (mais nova primeiro) e a média do
// que foi pago na mão, pra perceber quando uma semana destoa muito.
export function historicoUber(txs = []) {
  const sem = {};
  for (const t of txs) {
    if (t.tipo !== 'transf' || !ehUber(t.conta) || !t.destino) continue;
    const seg = segundaDa(t.data), h = sem[seg] ||= { seg, caiu: 0, naMao: 0, banco: '' };
    if (t.destino === 'Dinheiro') h.naMao = r2(h.naMao + (Number(t.valor) || 0));
    else { h.caiu = r2(h.caiu + (Number(t.valor) || 0)); h.banco ||= t.destino; }
  }
  const linhas = Object.values(sem).filter(h => h.caiu > 0).sort((a, b) => b.seg.localeCompare(a.seg));
  const comMao = linhas.map(h => h.naMao);
  const media = comMao.length ? r2(comMao.reduce((a, b) => a + b, 0) / comMao.length) : 0;
  return { linhas, media };
}
// Destoa? Só com 3 semanas ou mais pra comparar: menos da metade ou mais do dobro da média
export function destoa(valor, media, n) {
  return n >= 3 && media > 20 && (valor > media * 2 || valor < media * 0.5);
}

// Segunda-feira da semana do dia (seg a dom)
export function segundaDa(iso) {
  const [y, m, d] = iso.split('-').map(Number), dt = new Date(y, m - 1, d);
  return menos(iso, (dt.getDay() + 6) % 7);
}
// Já passou das 12h30 de segunda? (vale até domingo: a pergunta espera a resposta)
export function horaDeFechar(agora) {
  const d = new Date(agora);
  return d.getDay() !== 1 || d.getHours() * 60 + d.getMinutes() >= HORA_UBER[0] * 60 + HORA_UBER[1];
}

// === BLOCO 2: lerValor ===
// "caiu 896", "896,00", "R$ 1.072,59", "foram 896 reais" → número; sem número → null
export function lerValor(texto) {
  const t = String(texto || '').toLowerCase();
  const m = t.match(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)/);
  if (!m) return null;
  const s = m[1];
  const v = Number(/,/.test(s) ? s.replace(/\./g, '').replace(',', '.') : /\.\d{3}$/.test(s) ? s.replace(/\./g, '') : s);
  return v > 0 ? r2(v) : null;
}
