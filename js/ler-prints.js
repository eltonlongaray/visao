// ─── ÍNDICE ──────────────────────────────────────────────────
// (02/01/2027, Élton) Conferência por print: lê a lista de cofrinhos do Mercado Pago na foto da tela e devolve
// nome e valor. Lê no próprio aparelho (Tesseract.js, do CDN, baixa na primeira vez): a imagem não sai do celular.
// BLOCO 1 — ENTENDER AS LINHAS (conta pura: testes/ler-prints)
// BLOCO 2 — CASAR COM OS COFRINHOS DO FALCON
// BLOCO 3 — LER A IMAGEM
// ─────────────────────────────────────────────────────────────
import { normal } from './plano-cofre.js';
import { semelhanca } from './cofres.js';

// === BLOCO 1: ENTENDER AS LINHAS ===
// Valor da direita: "R$ 393,17", "R$1.234,56" ou "R$ 0". Coberto por um botão ou cortado não vale.
export function valorDoTexto(t) {
  const m = /^R\$\s*(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{2}))?$/.exec(String(t).replace(/\s+/g, ' ').trim());
  return m ? Number(m[1].replace(/\./g, '') + '.' + (m[2] || '00')) : null;
}
// linhas = [{ conf, palavras: [{ t, x }] }] · largura da imagem. Cada cofrinho é uma linha: ícone, nome e valor à direita.
export function cofrinhosDoPrint(linhas, largura) {
  const out = [];
  for (const l of linhas) {
    const p = l.palavras.filter(w => w.x > largura * 0.17), k = p.findIndex(w => w.x > largura * 0.6 && /^R\s?[$S5]/i.test(w.t));
    if (k < 1) continue;
    const nome = p.slice(0, k).map(w => w.t).join(' ').trim(), bruto = p.slice(k).map(w => w.t).join(' ').replace(/^R\s?[$S5]/i, 'R$');
    if (!/[a-zà-ú]{2}/i.test(nome)) continue;
    const valor = valorDoTexto(bruto);
    // Sem centavos e diferente de zero: pode ser um valor cortado. Vai com aviso.
    out.push({ nome, valor, duvida: valor === null || (valor > 0 && !/,\d{2}$/.test(bruto)) || l.conf < 45 });
  }
  return out;
}

// === BLOCO 2: CASAR COM OS COFRINHOS DO FALCON ===
// A leitura troca letras parecidas (AI por Al, 0 por O), e o nome que chega pela conexão troca o $ por _
const _chave = n => normal(n).replace(/[l1|!]/g, 'i').replace(/0/g, 'o').replace(/[^a-z0-9]/g, '');
function _distancia(a, b) {
  let v = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(n[j - 1] + 1, v[j] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); v = n; }
  return v[b.length];
}
// cofres = [{ nome, nomes }]. Devolve { achados: [{ nome, valor, duvida }], sobra: [{ nome, valor }], semValor: [nomes] }
export function casar(lidos, cofres) {
  const pontos = (n, c) => Math.max(...[c.nome, ...(c.nomes || [])].map(x => { const a = _chave(n), b = _chave(x); return a === b ? 2 : 1 - _distancia(a, b) / Math.max(a.length, b.length, 1); }));
  const achados = new Map(), sobra = new Map(), semValor = new Set();
  for (const l of lidos) {
    const ps = cofres.map(c => ({ c, s: pontos(l.nome, c) })).sort((a, b) => b.s - a.s), iguais = cofres.filter(c => semelhanca(l.nome, c.nome) === 1);
    const c = ps[0]?.s >= 0.85 ? ps[0].c : iguais.length === 1 ? iguais[0] : null;
    if (!c) { if (l.valor !== null) sobra.set(_chave(l.nome), { nome: l.nome, valor: l.valor }); continue; }
    if (l.valor === null) { semValor.add(c.nome); continue; }
    const ja = achados.get(c.nome);   // o mesmo cofrinho em dois prints: fica a leitura sem dúvida
    if (!ja || (ja.duvida && !l.duvida)) achados.set(c.nome, { nome: c.nome, valor: l.valor, duvida: l.duvida });
    else if (!l.duvida && Math.abs(ja.valor - l.valor) > 0.005) ja.duvida = true;
  }
  return { achados: [...achados.values()], sobra: [...sobra.values()], semValor: [...semValor].filter(n => !achados.has(n)) };
}

// === BLOCO 3: LER A IMAGEM ===
const CDN = 'https://cdn.jsdelivr.net/npm/';
let _tess = null;
function _carregar() {
  return _tess ||= new Promise((ok, erro) => {
    if (window.Tesseract) return ok(window.Tesseract);
    const s = document.createElement('script'); s.src = CDN + 'tesseract.js@7.0.0/dist/tesseract.min.js';
    s.onload = () => ok(window.Tesseract); s.onerror = () => { _tess = null; s.remove(); erro(new Error('Sem internet pra baixar o leitor')); }; document.head.appendChild(s);
  });
}
// Aumenta pra 1440 de largura, tira a cor e inverte o modo escuro: o leitor acerta mais
async function _preparar(arq) {
  const bmp = await createImageBitmap(arq), W = 1440, H = Math.min(8000, Math.round(bmp.height * W / bmp.width)), c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bmp, 0, 0, W, H); bmp.close?.();
  const im = g.getImageData(0, 0, W, H), d = im.data; let soma = 0;
  for (let i = 0; i < d.length; i += 4) { const v = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114; d[i] = d[i + 1] = d[i + 2] = v; soma += v; }
  if (soma / (d.length / 4) < 110) for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 255 - d[i];
  g.putImageData(im, 0, 0); return c;
}
export async function lerPrints(arquivos, aviso = () => {}) {
  aviso('Abrindo o leitor…');
  const T = await _carregar(), w = await T.createWorker('por', 1, { workerPath: CDN + 'tesseract.js@7.0.0/dist/worker.min.js', corePath: CDN + 'tesseract.js-core@7.0.0', langPath: CDN + '@tesseract.js-data/por@1.0.0/4.0.0_best_int' });
  try {
    await w.setParameters({ tessedit_pageseg_mode: '6' });
    const out = [];
    for (let n = 0; n < arquivos.length; n++) {
      aviso(`Lendo print ${n + 1} de ${arquivos.length}…`);
      const c = await _preparar(arquivos[n]), r = await w.recognize(c, {}, { blocks: true });
      const linhas = (r.data.blocks || []).flatMap(b => b.paragraphs).flatMap(p => p.lines).map(l => ({ conf: l.confidence, palavras: l.words.map(x => ({ t: x.text, x: x.bbox.x0 })) }));
      out.push(...cofrinhosDoPrint(linhas, c.width));
    }
    return out;
  } finally { await w.terminate(); }
}
