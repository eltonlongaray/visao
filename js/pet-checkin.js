// ─── ÍNDICE ──────────────────────────────────────────────────
// Check-in do Pet: ele puxa conversa quando os dados não batem com a vida real
// (perfil diz 4 treinos/semana e só tem 1 marcado, ontem ficou coisa sem marcar…).
// Só DECIDE a pergunta (sem banco, sem DOM). Quem busca os dados, mostra a
// bolinha e executa a resposta é o assistente-ia.js (BLOCO 8.8).
// Ele conduz a pessoa por TODOS os assuntos pendentes, um de cada vez (a
// bolinha mostra quantos são). Pra não virar chato:
//  • cada tipo tem sua folga depois de perguntado (treino/peso: 7 dias; ontem/nota: 1);
//  • "Depois" segura aquele tipo (treino/peso: 30 dias; ontem/nota: 1 dia).
// BLOCO 1 — O QUE CONTA COMO TREINO
// BLOCO 2 — REGRAS (uma função por pergunta)
// BLOCO 3 — ESCOLHER A PERGUNTA DO DIA
// ─────────────────────────────────────────────────────────────

const DIA = 86400000;

// ═══════════════════════════════════════════════════════════════
// BLOCO 1: O QUE CONTA COMO TREINO (pelo nome da atividade)
// ═══════════════════════════════════════════════════════════════
export const TREINO_RE = /\b(academia|treino|treinar|muscula\w*|malha\w*|gym|crossfit|funcional|karat[eê]|jiu|muay|kick\w*|boxe|luta|corrida|correr|pedal\w*|bike|nata[çc][aã]o|futebol|t[eê]nis|pilates|yoga|ioga|calistenia)\b/i;

function idParaData(id) { const [y, m, d] = String(id).split('-').map(Number); return new Date(y, m - 1, d); }
const diasAtras = (id, agora) => Math.floor((new Date(agora).setHours(0, 0, 0, 0) - idParaData(id).getTime()) / DIA);

// Treinos (tarefas com nome de treino) com quantos dias atrás foram
function treinos(dias, agora) {
  const out = [];
  for (const d of dias || []) for (const t of d.tasks || []) {
    if (t.cancelled || !TREINO_RE.test(t.title || '')) continue;
    out.push({ atras: diasAtras(d.id, agora), feito: !!t.done });
  }
  return out;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 2: REGRAS
// ═══════════════════════════════════════════════════════════════
// Cada regra devolve a pergunta ou null. `ctx` = { dias (últimos 60, até hoje), prof, agora, ontemId, hojeId }

// Parou? Tinha treino feito entre 22 e 60 dias atrás e nenhum nos últimos 21.
function regraParou({ dias, agora }) {
  const tr = treinos(dias, agora).filter(x => x.feito);
  if (!tr.length || tr.some(x => x.atras <= 21)) return null;
  return {
    tipo: 'parou',
    conversa: true,   // vira conversa guiada (pergunta o porquê antes de agir)
    texto: 'Faz umas 3 semanas que não vejo treino marcado como feito. Tu deu uma parada ou só não tá marcando?',
    botoes: [
      { label: '⏸️ Parei um tempo', resp: 'parei' },
      { label: '💪 Tô treinando, só não marco', resp: 'nao_marco' },
      { label: '⏰ Depois', resp: 'depois' },
    ],
  };
}

// Ritmo: perfil diz N/semana, mas nas últimas 2 semanas a média ficou 1,5+ abaixo.
// Só pra quem já tem treino na agenda (senão não dá pra saber) e perfil salvo.
function regraRitmo({ dias, prof, agora }) {
  const f = prof?.perfilTreino?.freqSemana;
  if (!f) return null;
  const tr = treinos(dias, agora).filter(x => x.atras >= 1 && x.atras <= 14);
  if (!tr.length) return null;
  const feitos = tr.filter(x => x.feito).length;
  const porSemana = feitos / 2;
  if (f - porSemana < 1.5) return null;
  const novo = Math.max(1, Math.round(porSemana));
  return {
    tipo: 'ritmo',
    conversa: true,   // vira conversa guiada (pergunta o porquê antes de agir)
    dados: { f, feitos },
    texto: `Teu perfil diz <strong>${f}× por semana</strong>, mas nas últimas 2 semanas eu vi <strong>${feitos} treino${feitos === 1 ? '' : 's'}</strong> marcado${feitos === 1 ? '' : 's'} como feito. O que rolou? Tu mudou o plano, faltou alguns dias ou só não marcou?`,
    botoes: [
      { label: `📉 Diminuí (${novo}× por semana)`, resp: 'diminui', valor: novo },
      { label: '✍️ Esqueci de marcar', resp: 'nao_marco' },
      { label: '⏰ Depois', resp: 'depois' },
    ],
  };
}

// Peso: ainda não informado (coach e meta de água dependem dele)
function regraPeso({ prof }) {
  if (prof?.pesoKg) return null;
  return {
    tipo: 'peso',
    texto: 'Pra eu te acompanhar melhor (e calcular tua meta de água): quanto tu tá pesando hoje? É só me falar, tipo <em>"meu peso é 80 kg"</em>.',
    botoes: [{ label: '⏰ Depois', resp: 'depois' }],
  };
}

// Ontem: coisas que ficaram sem marcar (constância da organização).
// Mostra TODAS (Élton, 21/10: cortava em 4 e ele não tinha marcado nada).
function regraOntem({ dias, ontemId }) {
  const ontem = (dias || []).find(d => d.id === ontemId);
  const soltas = (ontem?.tasks || []).filter(t => !t.done && !t.cancelled);
  if (!soltas.length) return null;
  const limpa = (x) => String(x || '').replace(/[&<>"']/g, '').trim();
  // Descrição junto do nome: duas "Contas a pagar" ficam diferentes ("Contas a pagar · luz")
  const desc = (t) => { const d = limpa(t.desc).replace(/\s+/g, ' '); return d ? (d.length > 40 ? d.slice(0, 39) + '…' : d) : ''; };
  const nome = (t) => limpa(t.title) + (desc(t) ? ` · ${desc(t)}` : '');
  const nomes = soltas.map(t => `<strong>${limpa(t.title)}</strong>${desc(t) ? ` (${desc(t)})` : ''}`).join(', ');
  const todas = ontem.tasks.filter(t => !t.cancelled).length;
  const nada = soltas.length === todas && todas > 1;
  return {
    tipo: 'ontem',
    texto: soltas.length === 1 ? `Ontem ficou 1 coisa sem marcar: ${nomes}. Tu fez?`
      : nada ? `Ontem nada foi marcado (${soltas.length} coisas). Tu fez alguma?`
      : soltas.length > 4 ? `Ontem ficaram ${soltas.length} coisas sem marcar. Tu fez alguma?`
      : `Ontem ficaram ${soltas.length} coisas sem marcar: ${nomes}. Tu fez alguma?`,
    botoes: [
      ...soltas.map(t => ({ label: `✅ ${nome(t)}`, resp: 'marcar_ontem', valor: t.id })),
      { label: '🙅 Não fiz', resp: 'nao_fiz' },
    ],
  };
}

// Nota do dia: em branco (ou sem a hora de dormir). Só pra quem usa o dia:
// o dia teve atividade ou já escreveu alguma nota nos últimos 60 dias.
function notaVazia(d) {
  const n = d?.dayNote || {};
  return !(String(n.prideFail || '').trim() || String(n.improve || '').trim() || n.daySleepMinutes || n.nightAwakeMinutes || n.daySleepHours || n.nightAwakeHours);
}
const usaNota = (dias, dia, id) => (dia?.tasks || []).length || (dias || []).some(d => d.id !== id && !notaVazia(d));
// (02/12, Élton) Água sem anotar naquele dia. Só pergunta pra quem já anotou água
// alguma vez nos últimos 60 dias (quem não usa a água não é cobrado).
const usaAgua = (dias, id) => (dias || []).some(d => d.id !== id && (d.hydrationMl || 0) > 0);
const aguaVazia = (dias, dia, id) => usaAgua(dias, id) && !((dia?.hydrationMl || 0) > 0);

function regraNota({ dias, ontemId }) {
  const ontem = (dias || []).find(d => d.id === ontemId);
  if (!usaNota(dias, ontem, ontemId)) return null;
  const semNota = notaVazia(ontem), semSono = !ontem?.sleepTime, semAcordar = !ontem?.wakeTime;
  const semAgua = aguaVazia(dias, ontem, ontemId);
  if (!semNota && !semSono && !semAcordar && !semAgua) return null;
  const itens = [semAcordar && 'a hora que tu acordou', semSono && 'a hora que tu foi dormir', semAgua && 'a água que tu bebeu'].filter(Boolean);
  const falta = itens.length > 1 ? `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}` : (itens[0] || '');
  return {
    tipo: 'nota',
    conversa: true,
    dados: { semNota, semSono, semAcordar, semAgua, diaId: ontemId, hoje: false },
    texto: semNota
      ? `Tua nota de ontem ficou em branco${falta ? ` (e ${falta} também)` : ''}. Bora preencher comigo? É rapidinho, uma pergunta por vez.`
      : `Ontem ficou faltando ${falta}. Bora anotar?`,
    botoes: [],
  };
}

// Fim do dia (a partir das 21h): o Pet já puxa a nota de HOJE.
// A hora de dormir de hoje ainda não aconteceu, então só pergunta a nota.
export const HORA_NOTA_HOJE = 21;
function regraNotaHoje({ dias, hojeId, agora }) {
  if (!hojeId || new Date(agora).getHours() < HORA_NOTA_HOJE) return null;
  const hoje = (dias || []).find(d => d.id === hojeId);
  if (!usaNota(dias, hoje, hojeId) || !notaVazia(hoje)) return null;
  return {
    tipo: 'nota_hoje',
    conversa: true,
    dados: { semNota: true, semSono: false, semAcordar: !hoje?.wakeTime, semAgua: aguaVazia(dias, hoje, hojeId), diaId: hojeId, hoje: true },
    texto: 'Bora fechar o dia? 🌙 Tua nota de hoje ainda tá em branco. Te faço umas perguntas rápidas, uma por vez.',
    botoes: [],
  };
}

// Corrida da semana: desafio de exercício que pede X corridas por semana.
// De sexta a domingo, se ainda falta, o Pet lembra (só bolinha, sem som).
// ctx.corridas = [{ titulo, falta }] (montado no assistente-ia.js)
function regraCorrida({ corridas, agora }) {
  const dow = new Date(agora).getDay();
  if (![5, 6, 0].includes(dow)) return null;
  const faltando = (corridas || []).filter(c => c.falta > 0);
  if (!faltando.length) return null;
  const limpa = (x) => String(x || '').replace(/[&<>"']/g, '').trim();
  const c = faltando[0];
  const quando = dow === 0 ? 'hoje é o último dia da semana' : 'vale até domingo';
  // Modo "corrida ou exercícios": só incentiva, ninguém perde
  if (c.troca) return {
    tipo: 'corrida_semana',
    texto: `🏃 Essa semana ainda dá pra correr no <strong>${limpa(c.titulo)}</strong> no lugar dos exercícios do dia (${quando}). Se não der, os exercícios de todo dia seguem valendo 💪`,
    botoes: [{ label: '📋 Como registrar', resp: 'corrida_passos' }, { label: '⏰ Depois', resp: 'depois' }],
  };
  return {
    tipo: 'corrida_semana',
    texto: `🏃 Essa semana ainda ${c.falta === 1 ? 'falta 1 corrida' : `faltam ${c.falta} corridas`} no desafio <strong>${limpa(c.titulo)}</strong> (${quando}, senão perde o desafio). Pode ser na rua ou na esteira, e no dia que tu correr ela vale o dia todo.`,
    botoes: [{ label: '📋 Como registrar', resp: 'corrida_passos' }, { label: '⏰ Depois', resp: 'depois' }],
  };
}

// (14/12, Élton) Fechamento da Uber: segunda depois das 12h30 a Uber já pagou a semana no banco.
// ctx.uber = { banco, pendente, ini, fim } (pet-uber.js; só vem quando a pessoa usa a conta Uber
// e ainda não registrou a transferência de hoje)
function regraUber({ uber, agora }) {
  const d = new Date(agora);
  // De segunda 12h30 até domingo (a Uber às vezes atrasa), enquanto não for respondida
  if (!uber || (d.getDay() === 1 && d.getHours() * 60 + d.getMinutes() < 12 * 60 + 30)) return null;
  const limpa = (x) => String(x || '').replace(/[&<>"']/g, '').trim();
  return {
    tipo: 'uber',
    conversa: true,
    dados: uber,
    texto: `💵 A Uber já pagou a semana? Quanto caiu ${uber.banco ? `no <strong>${limpa(uber.banco)}</strong>` : 'na tua conta'}? É só me falar o valor.`,
    botoes: [],
  };
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 3: ESCOLHER A PERGUNTA DO DIA
// ═══════════════════════════════════════════════════════════════
const ORDEM = [regraUber, regraParou, regraRitmo, regraOntem, regraCorrida, regraNota, regraNotaHoje, regraPeso];
export const FOLGA = { parou: 7, ritmo: 7, peso: 7, ontem: 1, nota: 1, nota_hoje: 0.5, corrida_semana: 1, uber: 1 };       // dias depois de perguntar
export const ADIA = { parou: 30, ritmo: 30, peso: 30, ontem: 1, nota: 1, nota_hoje: 0.5, corrida_semana: 1, uber: 0.08 };     // dias depois do "Depois" (uber: ~2h)

// `estado` = { tipos: { [tipo]: { perguntadoEm, adiadoAte } } }
// Devolve a fila de perguntas pendentes, na ordem de prioridade.
export function listarPerguntas(ctx, estado = {}) {
  const agora = ctx.agora, fila = [];
  for (const regra of ORDEM) {
    const p = regra(ctx);
    if (!p) continue;
    if (p.tipo === 'ritmo' && fila.some(x => x.tipo === 'parou')) continue;   // mesmo assunto
    const st = estado.tipos?.[p.tipo] || {};
    if (st.adiadoAte && agora < st.adiadoAte) continue;
    if (st.perguntadoEm && agora - st.perguntadoEm < FOLGA[p.tipo] * DIA) continue;
    fila.push(p);
  }
  return fila;
}
