// ─── ÍNDICE ──────────────────────────────────────────────────
// Pet × ficha de treino por dia da semana (Élton, 29/12/2026).
// Só INTERPRETA (sem banco, sem DOM). Quem mostra o card e grava é o
// assistente-ia.js (BLOCO 8.23), pelo ficha-treino.js.
//   "o que eu treino hoje?" · "mostra minha ficha" · "minha ficha de terça"
//   "põe supino 4x10 com 40 kg na ficha de segunda" · "tira o supino da ficha"
//   "copia a ficha de segunda pra quinta" · "limpa a ficha de sexta" · "abre a ficha"
// BLOCO 1 — DIAS
// BLOCO 2 — PEDIDO
// ─────────────────────────────────────────────────────────────
import { lerTreinoFalado, musculosDoTexto } from './treino-registro.js';

const norm = (s) => String(s || '').normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

// ═══════════════════════════════════════════════════════════════
// BLOCO 1: DIAS
// ═══════════════════════════════════════════════════════════════
const NOMES = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const RE_DIA = /\b(domingo|segunda|terca|quarta|quinta|sexta|sabado|hoje|amanha)s?(?:[- ]feiras?)?\b/g;
export function diasDoTexto(texto, hoje = new Date()) {
  const out = [];
  for (const m of norm(texto).matchAll(RE_DIA)) {
    const d = m[1] === 'hoje' ? hoje.getDay() : m[1] === 'amanha' ? (hoje.getDay() + 1) % 7 : NOMES.indexOf(m[1]);
    if (!out.includes(d)) out.push(d);
  }
  return out;
}
// Resposta só com o(s) dia(s): "segunda", "na terça e na quinta"
export function soDias(texto, hoje = new Date()) {
  const t = norm(texto).replace(/[.!?,]/g, ' ');
  if (t.replace(RE_DIA, ' ').replace(/\b(e|na|no|de|da|pra|para|em|a|o|toda|todo)\b/g, ' ').trim()) return [];
  return diasDoTexto(t, hoje);
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 2: PEDIDO
// ═══════════════════════════════════════════════════════════════
// Ficha de outra coisa (cliente, sessão, cadastro): não é treino
const OUTRA = /\b(client\w*|pacient\w*|alun\w*|sess(?:ao|oes)|atendiment\w*|anamnese|cadastr\w*|tecnica|inscric\w*|medic\w*)\b/;
// "o que eu treino hoje?", "que músculo vou treinar amanhã?", "qual o treino de amanhã?"
const DIA_ANTES = '(?:(?:e|pet|falcon|ei|hoje|amanha|na|no|(?:domingo|segunda|terca|quarta|quinta|sexta|sabado)(?:[- ]feira)?),? )*';
const RE_HOJE = new RegExp(`^${DIA_ANTES}(?:me (?:diz|fala) )?(?:o que|oque|que|quais|qual)(?: e)?(?: os?)?(?: musculos?| exercicios?)?(?: e)?(?: que)?(?: eu)?(?: (?:vou|tenho que|tenho pra|tenho de|devo|preciso|e pra))?(?: eu)? (?:treino|treinar|malho|malhar)(?=\\s*(?:$|[?!.,]|(?:eu|hoje|amanha|n[ao]|d[aeo]|agora|domingo|segunda|terca|quarta|quinta|sexta|sabado)\\b))`);
const RE_TREINO_AMANHA = new RegExp(`^${DIA_ANTES}qual(?: e| vai ser)?(?: o)?(?: meu)? treino (?:de|da|pra|para) amanha\\b`);

// { acao: 'ver'|'por'|'tirar'|'copiar'|'limpar'|'abrir', dias, treino?, de? } ou null
export function lerPedidoFicha(texto, hoje = new Date()) {
  const bruto = String(texto || ''), t = norm(bruto);
  const temFicha = /\bfichas?\b/.test(t);
  if (!temFicha) {
    if (/\b(fiz|fez|feito|ontem|passad[oa]|faltei|faltou|perdi|treinei|ultim\w*|vezes)\b/.test(t)) return null;
    if (RE_HOJE.test(t) || RE_TREINO_AMANHA.test(t)) { const d = diasDoTexto(t, hoje); return { acao: 'ver', dias: d.length ? d : [hoje.getDay()] }; }
    return null;
  }
  if (OUTRA.test(t)) return null;
  const dias = diasDoTexto(t, hoje);
  // Sem os dias e a palavra ficha, sobra o que é treino ("supino 4x10 com 40 kg")
  const resto = bruto.normalize('NFD').replace(/\p{Mn}/gu, '')
    .replace(/\b(?:n[ao]|d[ao]|pr[ao]|para a|a|em|de)?\s*(?:minhas?\s+|meu\s+)?fichas?(?:\s+(?:de\s+treino|da\s+(?:academia|musculacao|semana)))?/gi, ' ')
    .replace(/\b(?:(?:n[ao]s?|d[aeo]s?|pr[ao]|para|toda|todo)\s+)*(?:domingo|segunda|terca|quarta|quinta|sexta|sabado|hoje|amanha)s?(?:[- ]feiras?)?\b/gi, ' ');
  const lido = lerTreinoFalado(resto, { livre: true });
  const exercicios = lido?.exercicios || [];
  const musculos = [...new Set([...(lido?.musculos || []), ...(exercicios.length ? [] : musculosDoTexto(resto))])].filter(k => k !== 'cardio');
  const treino = exercicios.length || musculos.length ? { exercicios, musculos, series: lido?.series || {} } : null;
  // Tem que ser a ficha do treino: dia, exercício, academia ou "minha ficha"
  if (!dias.length && !treino && !/\b(treino|academia|muscula\w*|semana)\b|\bminhas? fichas?\b|^(?:abr\w+|mostr\w+|ver|monta\w*) (?:a )?ficha$/.test(t)) return null;

  const pergunta = /\?\s*$/.test(bruto.trim()) || /^(?:o que|oque|qual|quais|como|que|quanto|quantas?)\b/.test(t);
  const apaga = /\b(tir[ae]\w*|remov\w*|apag\w*|exclu\w*|delet\w*)\b/.test(t);
  if (/\b(copi[ae]\w*|duplic\w*|repet\w*)\b/.test(t)) {
    const [antes, ...dep] = t.split(/\b(?:pra|para)\b/);
    const de = diasDoTexto(antes, hoje)[0], para = diasDoTexto(dep.join(' '), hoje).filter(d => d !== de);
    return de == null || !para.length ? { acao: 'copiar', de: de ?? null, dias: [] } : { acao: 'copiar', de, dias: para };
  }
  if (!pergunta && !treino && (apaga || /\b(limp\w*|zer\w*|esvazi\w*)\b/.test(t))) return { acao: 'limpar', dias };
  if (!pergunta && treino && apaga) return { acao: 'tirar', dias, treino };
  if (!pergunta && treino) return { acao: 'por', dias, treino };
  if (!pergunta && /\b(abr[ei]\w*|mont\w*|cri\w*|edit\w*|preench\w*|mex\w*|mud\w*|faz\w*)\b/.test(t)) return { acao: 'abrir', dias };
  return { acao: 'ver', dias };
}
