// ─── ÍNDICE ──────────────────────────────────────────────────
// Confere se o 📖 Manual de agente pessoal (js/manual-agente.js) acompanha o app.
//   1. Cada [[nome]] do manual ainda existe na tela (procura no código)     → erro se sumiu
//   2. Todo arquivo de js/ está num capítulo ou em SEM_MANUAL               → erro se faltar
//   3. PR mexeu num arquivo de um capítulo e não mexeu no manual            → só um aviso
// Rodar: node testes/manual/conferir.mjs [branch-base, ex.: origin/main]
// ─────────────────────────────────────────────────────────────
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { MANUAL } from '../../js/manual-agente.js';

const RAIZ = new URL('../../', import.meta.url).pathname;
const MANUAL_JS = 'js/manual-agente.js';
// Peças internas, sem nada pra explicar a quem usa o app
const SEM_MANUAL = ['aviso-tela', 'autenticacao', 'banco-dados', 'config-firebase', 'config-supabase', 'inicializador', 'permissao-admin', 'sons', 'textos-legais'].map(n => `js/${n}.js`);

const arquivos = ['js', 'js/screens', 'js/components'].flatMap(p => readdirSync(RAIZ + p).filter(f => f.endsWith('.js')).map(f => `${p}/${f}`));
const erros = [];

// Capítulos → arquivos
const dono = new Map();
for (const [, titulo, lista] of MANUAL.matchAll(/^# (.+?) \| (.+)$/gm))
  for (const a of lista.trim().split(/\s+/)) {
    if (!arquivos.includes(a)) erros.push(`Capítulo "${titulo}": o arquivo ${a} não existe mais.`);
    dono.set(a, titulo);
  }

// Todo capítulo diz embaixo do título, entre parênteses, o que explica (aparece no índice)
for (const [, titulo] of MANUAL.matchAll(/^# (.+?) \| .+\n(?!\(.+\)$)/gm)) erros.push(`Capítulo "${titulo}": falta a explicação curta entre parênteses embaixo do título.`);

// 1. Nomes de botão (o texto é comparado sem tags, sem ícone solto e sem espaço sobrando)
const limpo = s => s.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ');
const bruto = [...arquivos.filter(a => a !== MANUAL_JS), 'js/locales/pt-BR.js']
  .map(a => readFileSync(RAIZ + a, 'utf8').replace(/^\s*\/\/.*$/gm, '')).join('\n');
const codigo = bruto.replace(/\s+/g, ' ') + limpo(bruto);
for (const nome of new Set([...MANUAL.matchAll(/\[\[(.+?)\]\]/g)].map(m => m[1])))
  if (!codigo.includes(limpo(nome)) && ![...dono.values()].some(t => t.endsWith(` ${nome}`))) erros.push(`O manual fala de "${nome}", mas esse nome não aparece mais no app.`);

// 2. Arquivo sem capítulo
for (const a of arquivos)
  if (!dono.has(a) && !SEM_MANUAL.includes(a)) erros.push(`${a} é novo: ponha num capítulo do manual (ou em SEM_MANUAL).`);

// 3. Mudou o app e não o manual
const base = process.argv[2];
if (base) {
  const mudou = execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], { cwd: RAIZ, encoding: 'utf8' }).split('\n');
  if (!mudou.includes(MANUAL_JS)) {
    const caps = new Set(mudou.filter(a => dono.has(a)).map(a => dono.get(a)));
    if (caps.size) console.log(`::warning::O app mudou e o manual não. Confira se estes capítulos continuam certos: ${[...caps].join('; ')}`);
  }
}

if (erros.length) { erros.forEach(e => console.log(`::error::${e}`)); process.exit(1); }
console.log(`Manual em dia: ${new Set(dono.values()).size} capítulos, ${dono.size} arquivos.`);
