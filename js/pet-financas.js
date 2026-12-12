// ═══════════════════════════════════════════════════════════════
// pet-financas.js — Pet × Controle financeiro (Élton, 11/12/2026)
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1: lerRegistro (frase → gasto ou ganho pra registrar)
// ─────────────────────────────────────────────────────────────
// Entende: "gastei 47 no perfume", "paguei 120 de luz", "comprei um perfume por 22 pro negócio,
// reinvestimento", "gastei 30 de gasolina do meu bolso pra loja", "ganhei 80 de uber",
// "recebi 300 do cliente", "registra um gasto".
// Só INTERPRETA (sem banco, sem DOM). Quem age é o assistente-ia.js (BLOCO 8.22): abre o
// pop-up de registrar já preenchido e a pessoa confere antes de tocar em Registrar.
// ═══════════════════════════════════════════════════════════════

// === BLOCO 1: lerRegistro ===
const semAcento = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const VERBO_GASTO = /\b(gastei|paguei|comprei|torrei)\b/;
const VERBO_GANHO = /\b(ganhei|recebi|faturei|lucrei)\b/;
const PEDIDO = /\b(?:registr\w*|anot\w*|lanc\w*|coloc\w*|bot\w*|adicion\w*|nov[oa])\s+(?:um\s+|uma\s+|o\s+|a\s+|esse\s+|este\s+)?(gasto|despesa|ganho|entrada|receita)\b/;
// Valor: "R$ 47", "47 reais", "47,90", ou o número logo depois do verbo ("gastei 47")
const VALOR = /(?:r\$\s*(\d+(?:[.,]\d{1,2})?))|(\d+(?:[.,]\d{1,2})?)\s*(?:reais|real|conto|contos|pila|pilas)\b/;
const num = s => Number(String(s).replace(/\.(?=\d{3}\b)/g, '').replace(',', '.'));

export function lerRegistro(texto) {
  const orig = String(texto || '').normalize('NFC').trim().replace(/[.!?]+$/, '');
  const t = semAcento(orig).toLowerCase();
  if (!t) return null;
  const ped = t.match(PEDIDO);
  const verbo = t.match(VERBO_GASTO) ? 'gasto' : t.match(VERBO_GANHO) ? 'ganho' : null;
  let tipo = ped ? (/gasto|despesa/.test(ped[1]) ? 'gasto' : 'ganho') : verbo;
  if (!tipo) return null;

  // Valor
  let valor = 0, m = t.match(VALOR);
  if (m) valor = num(m[1] || m[2]);
  else {
    const v = t.match(/\b(?:gastei|paguei|torrei|ganhei|recebi|faturei|lucrei|de|por)\s+(\d+(?:[.,]\d{1,2})?)\b(?!\s*(?:h\b|horas?|min|dias?|vezes|x\b|%|km|kg))/);
    if (v) valor = num(v[1]);
  }
  // Só o verbo ("recebi a mensagem", "paguei o pato"): sem valor não é registro
  if (!ped && !(valor > 0)) return null;

  // Negócio: "pro negócio", "da loja", "reinvestimento", "aporte", "do meu bolso"
  const reinv = /\breinvest\w*|\bdinheiro do (?:proprio )?negocio\b|\bcaixa do negocio\b/.test(t);
  const aporte = /\baport\w*|\bdo meu bolso\b|\b(?:com )?(?:o )?(?:meu )?dinheiro meu\b|\bcom (?:o )?meu dinheiro\b/.test(t);
  const negocio = reinv || aporte || /\bneg[o]cios?\b|\bempresa\b|\bloja\b/.test(t);

  // Descrição: o que vem depois do valor ("no perfume", "de luz") ou entre o verbo e o valor ("comprei um perfume por 22")
  let desc = '';
  // (12/12, Élton) "ganhei 120 na uber, recebo segunda": ganho a receber, o dinheiro cai depois
  const DIAS = { domingo: 0, segunda: 1, terca: 2, quarta: 3, quinta: 4, sexta: 5, sabado: 6 };
  const rec = tipo === 'ganho' && t.match(/\b(?:recebo|vou receber|a receber|cai|vai cair|caem|pagam|paga)\b(?:\s+\w+){0,3}?\s+(?:n[ao]\s+|na\s+|no\s+)?(segunda|terca|quarta|quinta|sexta|sabado|domingo|amanha)(?:-feira)?\b/);
  const corte = /\s+(?:pro|pra|para|do|da|no|na)\s+(?:meu\s+|minha\s+)?(?:negocio|empresa|loja)\b.*|\s*,?\s+(?:como|com|de|do)?\s*(?:reinvest|aport|dinheiro|meu bolso|do meu).*|\s+(?:e\s+)?(?:recebo|vou receber|a receber|cai|vai cair)\b.*|\s*,.*$/;
  const tiraCorte = s => s.replace(corte, '').replace(/^(?:um|uma|o|a|os|as|no|na|nos|nas|em|de|do|da|com)\s+/, '').trim();
  const depois = t.match(/(?:r\$\s*)?\d+(?:[.,]\d{1,2})?\s*(?:reais|real|conto|contos|pila|pilas)?\s+(?:no|na|nos|nas|em|de|do|da|com)\s+(.+)$/);
  if (depois) desc = tiraCorte(depois[1]);
  if (!desc) {
    const antes = t.match(/\b(?:comprei|paguei|gastei|recebi|ganhei)\s+(.+?)\s+(?:por|de|a)\s+(?:r\$\s*)?\d/);
    if (antes) desc = tiraCorte(antes[1]);
  }
  if (/^(?:\d+(?:[.,]\d+)?|reais|real|r\$)$/.test(desc)) desc = '';
  // Volta com os acentos da frase original (tirar o acento não muda o tamanho do texto em NFC)
  if (desc) {
    const i = t.lastIndexOf(desc);
    if (i >= 0 && t.length === orig.length) desc = orig.slice(i, i + desc.length);
    desc = desc.charAt(0).toUpperCase() + desc.slice(1);
  }

  const r = { tipo };
  if (valor > 0) r.valor = Math.round(valor * 100) / 100;
  if (desc) r.descricao = desc.slice(0, 120);
  if (tipo === 'gasto' && negocio) {
    r.natureza = 'negocio';
    if (reinv) r.tipo_neg = 'conta_negocio'; else if (aporte) r.tipo_neg = 'negocio';
  }
  if (rec) {
    const d = new Date(); d.setHours(12, 0, 0, 0);
    if (rec[1] === 'amanha') d.setDate(d.getDate() + 1);
    else d.setDate(d.getDate() + (((DIAS[rec[1]] - d.getDay() + 7) % 7) || 7));
    r.recebe_em = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  if (tipo === 'gasto') r.negocioTexto = orig;   // o Controle acha o negócio pelo nome
  return r;
}
