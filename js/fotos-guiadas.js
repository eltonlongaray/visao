// ─── ÍNDICE ──────────────────────────────────────────────────
// FOTOS GUIADAS DE ANTES × DEPOIS (18/11/2026) — lado da PROFISSIONAL
//   BLOCO 1 — protocolos (rosto, celulite, corpo e medidas): poses + instruções
//   BLOCO 2 — sugerir o tipo de acompanhamento pelo nome do serviço
//   BLOCO 3 — conferir foto da galeria (resolução, tremida, luz, reflexo, posição)
//   BLOCO 4 — câmera guiada: molde + "aproxime/afaste/vire"; quem tira é a pessoa, no botão (08/12),
//             nível de inclinação na lateral e rosto em oval com o fundo escurecido
//   BLOCO 5 — montar o antes × depois (com o nome do negócio), baixar e compartilhar
// A detecção (MediaPipe Pose, Google) roda NO APARELHO: a foto não sai pra análise.
// Sem o modelo (internet ruim, celular antigo), a câmera continua com o botão manual.
// ─────────────────────────────────────────────────────────────

// === BLOCO 1: PROTOCOLOS ===
// (08/12, Élton) Corpo: só 3 fotos, do pescoço até os joelhos (frente, lado esquerdo e costas). Eram 6 e a
// profissional se perdia. Rosto só aparece no protocolo de rosto.
const ROUPA = 'De <b>biquíni</b> (mulher) ou <b>sunga</b> (homem), descalça(o), num fundo liso.';
const LUZ = 'Sempre <b>no mesmo lugar e com a mesma luz</b>, sem flash.';
export const PROTOCOLOS = {
  rosto: {
    nome: 'Rosto', icone: '🙂',
    instr: `Rosto <b>limpo e seco</b> (sem reflexo), sem maquiagem, cabelo preso. Cliente sentada, celular na altura do rosto. ${LUZ}`,
    poses: [
      { k: 'rosto_esq', nome: 'Lado esquerdo do rosto', alvo: 'rosto_lado' },
      { k: 'rosto_frente', nome: 'Rosto de frente', alvo: 'rosto_frente' },
      { k: 'rosto_dir', nome: 'Lado direito do rosto', alvo: 'rosto_lado' },
    ],
  },
  celulite: {
    nome: 'Celulite e estrias', icone: '🍑',
    instr: `${ROUPA} Músculos <b>relaxados</b> (sem contrair), pés juntos. ${LUZ} O rosto não aparece.`,
    poses: [
      { k: 'gluteo_costas', nome: 'Glúteos e coxas de costas', alvo: 'gluteo_costas' },
      { k: 'gluteo_lado', nome: 'Glúteo e coxa de lado', alvo: 'gluteo_lado' },
      { k: 'coxas_frente', nome: 'Coxas de frente', alvo: 'coxas_frente' },
    ],
  },
  corpo: {
    nome: 'Corpo e medidas', icone: '📏',
    instr: `${ROUPA} São 3 fotos: <b>frente, lado esquerdo e costas</b>, do pescoço até os joelhos. Use sempre o lado <b>esquerdo</b>, pra comparar depois. Braços um pouco afastados do corpo. ${LUZ} O rosto não aparece: o app corta no pescoço.`,
    poses: [
      { k: 'corpo_frente', nome: 'Frente', alvo: 'corpo_frente' },
      { k: 'corpo_lado', nome: 'Lado esquerdo', alvo: 'corpo_lado' },
      { k: 'corpo_costas', nome: 'Costas', alvo: 'corpo_costas' },
    ],
    cam: 'Do <b>pescoço até os joelhos</b>, braços um pouco afastados do corpo.',   // na câmera, só o que importa na hora
    instrAntiga: `${ROUPA} Braços um pouco afastados do corpo. ${LUZ} O rosto não aparece: o app corta no pescoço.`,
    // Até 08/12: o tratamento que começou com estas continua com elas (senão o "depois" não tem par)
    antigas: [
      { k: 'tronco_frente', nome: 'Tronco de frente', alvo: 'tronco_frente' },
      { k: 'tronco_lado', nome: 'Tronco de lado', alvo: 'tronco_lado' },
      { k: 'tronco_costas', nome: 'Tronco de costas', alvo: 'tronco_costas' },
      { k: 'pernas_frente', nome: 'Pernas de frente', alvo: 'pernas_frente' },
      { k: 'pernas_lado', nome: 'Pernas de lado', alvo: 'pernas_lado' },
      { k: 'pernas_costas', nome: 'Pernas de costas', alvo: 'pernas_costas' },
    ],
  },
};
export const ACOMPS = Object.keys(PROTOCOLOS);
// Poses antigas (sessões de antes de 18/11): continuam aparecendo no antes × depois.
const POSES_ANTIGAS = { frente: 'Frente', costas: 'Costas', lado_d: 'Lado direito', lado_e: 'Lado esquerdo' };
const _todas = p => [...(p?.poses || []), ...(p?.antigas || [])];
export const nomePose = k => Object.values(PROTOCOLOS).flatMap(_todas).find(p => p.k === k)?.nome || POSES_ANTIGAS[k] || k;
export const protocoloDaPose = k => Object.values(PROTOCOLOS).find(p => _todas(p).some(x => x.k === k)) || null;
export const instrDaPose = (k, naCamera = false) => { const p = protocoloDaPose(k); return !p ? '' : (p.antigas || []).some(x => x.k === k) ? p.instrAntiga : (naCamera && p.cam) || p.instr; };
// usadas = poses que o tratamento já tem foto. Corpo + celulite juntos (Deusa Grega) = as 3 do corpo,
// que já mostram glúteos e coxas.
export const posesDe = (acomps, usadas = []) => {
  const l = acomps || [], corpo = l.includes('corpo');
  if (corpo && PROTOCOLOS.corpo.antigas.some(p => usadas.includes(p.k)))
    return l.flatMap(a => (a === 'rosto' ? PROTOCOLOS.rosto.poses : _todas(PROTOCOLOS[a]).filter(p => usadas.includes(p.k))));
  return l.filter(a => !(corpo && a === 'celulite')).flatMap(a => PROTOCOLOS[a]?.poses || []);
};

// === BLOCO 2: SUGESTÃO PELO NOME DO SERVIÇO ===
const _n = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export function sugerirAcomp(nome) {
  const n = _n(nome), out = [];
  if (/limpeza|pele|mancha|acne|facial|rosto|peeling/.test(n)) out.push('rosto');
  if (/celulite|estria|deusa|gluteo/.test(n)) out.push('celulite');
  if (/esculpe|drenagem|modelad|medida|detox|deusa|redu/.test(n)) out.push('corpo');
  return out;
}
// Acompanhamento do serviço: o que a profissional marcou; se nunca mexeu, a sugestão.
export const acompDoServico = s => Array.isArray(s?.acomp) ? s.acomp : sugerirAcomp(s?.nome);
// Qual FICHA o serviço usa. Quem atende só massagem (profissão massoterapia) usa sempre a de massoterapia.
// Estética: serviço com fotos/medidas (tratamento com acompanhamento) → ficha de estética; massagem → massoterapia.
export function fichaDoServico(s, padrao) {
  if (s?.ficha) return s.ficha;
  if (padrao !== 'estetica') return padrao || 'massoterapia';
  if (/acne|espinha|oleosidade|acneica/.test(_n(s?.nome))) return 'pele';
  return acompDoServico(s).length ? 'estetica' : 'massoterapia';
}
export const FICHAS_NOMES = { estetica: '✨ Estética', massoterapia: '💆 Massagem', pele: '🌸 Pele e acne' };

// === BLOCO 3: CONFERIR FOTO (galeria ou câmera) ===
// Heurísticas no próprio aparelho. Não bloqueia: devolve avisos com a orientação certa.
// daCamera: foto do app já recortada (sem o rosto), então o recorte pode ficar mais largo que alto sem estar deitada.
export async function conferirFoto(blob, pose, antesUrl = null, daCamera = false) {
  const avisos = [];
  let bmp; try { bmp = await createImageBitmap(blob); } catch { return ['Não consegui abrir essa foto.']; }
  const W = bmp.width, H = bmp.height;
  const tipo = String(pose || '').split('_')[0];
  // Rosto sai recortado no oval (26/11): ~700 px já é nítido; corpo continua pedindo 1000
  if (Math.min(W, H) < (daCamera || String(pose || '').startsWith('rosto') ? 600 : 1000)) avisos.push('Foto com <b>pouca resolução</b>: o antes × depois fica borrado.' + (daCamera ? '' : ' Tire pela câmera do app.'));
  if (tipo !== 'rosto' && !daCamera && W > H * 1.05) avisos.push('Foto do corpo deve ser <b>em pé (vertical)</b>, não deitada.');
  const st = _estatisticas(bmp);
  if (st.nitidez < 18) avisos.push('A foto ficou <b>tremida ou desfocada</b>. Apoie o celular e espere focar antes de tirar.');
  if (st.media < 70) avisos.push('Ficou <b>escura</b>. Procure luz natural de frente (janela), sem flash.');
  else if (st.media > 205) avisos.push('Ficou <b>clara demais</b> (luz estourada). Saia da luz direta do sol ou do flash.');
  if (tipo === 'rosto' && st.estouro > 0.05) avisos.push('Tem <b>reflexo na pele</b>. Seque bem o rosto com papel antes da foto.');
  if (antesUrl) {
    try {
      const a = await createImageBitmap(await (await fetch(antesUrl)).blob());
      const sa = _estatisticas(a);
      if (Math.abs(sa.media - st.media) > 38) avisos.push('A <b>luz está bem diferente</b> da foto do antes: a comparação pode enganar. Use o mesmo lugar e a mesma luz.');
      if (a.close) a.close();
    } catch { /* sem a foto do antes: segue */ }
  }
  if (bmp.close) bmp.close();
  return avisos;
}
// Média de brilho, % de pixels estourados e nitidez (variância do Laplaciano) numa cópia pequena.
function _estatisticas(bmp) {
  const k = Math.min(1, 360 / Math.max(bmp.width, bmp.height));
  const w = Math.max(8, Math.round(bmp.width * k)), h = Math.max(8, Math.round(bmp.height * k));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(bmp, 0, 0, w, h);
  const d = cx.getImageData(0, 0, w, h).data, g = new Float32Array(w * h);
  let soma = 0, estouro = 0;
  for (let i = 0, j = 0; i < d.length; i += 4, j++) { const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; g[j] = y; soma += y; if (y > 245) estouro++; }
  let s = 0, s2 = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, l = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w];
    s += l; s2 += l * l; n++;
  }
  cv.width = 0; cv.height = 0;
  const mL = s / n;
  return { media: soma / (w * h), estouro: estouro / (w * h), nitidez: Math.sqrt(Math.max(0, s2 / n - mL * mL)) };
}

// Brilho médio (0–255) de uma região do vídeo, numa cópia de 48 px.
// Mesma régua da revisão (conferirFoto): < 70 = escura, > 205 = estourada.
function _brilho(fonte, sx, sy, sw, sh) {
  const W = 48, H = Math.max(1, Math.round(48 * sh / sw));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(fonte, sx, sy, sw, sh, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data;
  let soma = 0;
  for (let i = 0; i < d.length; i += 4) soma += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  return soma / (W * H);
}

// === BLOCO 4: CÂMERA GUIADA ===
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODELO = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
let _detector = null, _carregando = null;
async function _carregarDetector() {
  if (_detector) return _detector;
  if (!_carregando) _carregando = (async () => {
    const { FilesetResolver, PoseLandmarker } = await import(`${MP}/vision_bundle.mjs`);
    const fs = await FilesetResolver.forVisionTasks(`${MP}/wasm`);
    const criar = delegate => PoseLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: MODELO, delegate }, runningMode: 'VIDEO', numPoses: 1 });
    try { _detector = await criar('GPU'); } catch { _detector = await criar('CPU'); }
    return _detector;
  })().catch(e => { _carregando = null; throw e; });
  return _carregando;
}

// FUNDO LEVEMENTE DESFOCADO no rosto (Élton, 26/11: "efeito cinematográfico,
// levemente embaçado"). O Selfie Segmenter (MediaPipe) separa pessoa × fundo no
// próprio aparelho; a pessoa fica nítida e o fundo ganha um desfoque leve.
// Se o modelo não carregar, a foto sai normal (sem desfoque) — nunca trava.
const SEG_MODELO = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
let _seg = null, _segCarregando = null;
function _carregarSegmentador() {
  if (_seg) return Promise.resolve(_seg);
  if (!_segCarregando) _segCarregando = (async () => {
    const { FilesetResolver, ImageSegmenter } = await import(`${MP}/vision_bundle.mjs`);
    const fs = await FilesetResolver.forVisionTasks(`${MP}/wasm`);
    const criar = delegate => ImageSegmenter.createFromOptions(fs, {
      baseOptions: { modelAssetPath: SEG_MODELO, delegate }, runningMode: 'IMAGE',
      outputConfidenceMasks: true, outputCategoryMask: false });
    try { _seg = await criar('GPU'); } catch { _seg = await criar('CPU'); }
    return _seg;
  })().catch(e => { _segCarregando = null; throw e; });
  return _segCarregando;
}
// Desfoque barato e igual em todo navegador: reduz e amplia de novo (2 passadas)
function _desfocado(src, w, h, fator) {
  const a = document.createElement('canvas'); a.width = Math.max(1, Math.round(w / fator)); a.height = Math.max(1, Math.round(h / fator));
  const ga = a.getContext('2d'); ga.imageSmoothingQuality = 'high'; ga.drawImage(src, 0, 0, a.width, a.height);
  const b2 = document.createElement('canvas'); b2.width = Math.max(1, Math.round(a.width / 2)); b2.height = Math.max(1, Math.round(a.height / 2));
  b2.getContext('2d').drawImage(a, 0, 0, b2.width, b2.height);
  const o = document.createElement('canvas'); o.width = w; o.height = h;
  const go = o.getContext('2d'); go.imageSmoothingQuality = 'high'; go.drawImage(a, 0, 0, w, h);
  go.globalAlpha = 0.5; go.drawImage(b2, 0, 0, w, h); go.globalAlpha = 1;
  return o;
}
// Aplica no canvas da foto: fundo levemente desfocado, pessoa nítida (borda suave)
async function _desfocarFundo(cv) {
  const seg = await Promise.race([_carregarSegmentador(), new Promise((_, r) => setTimeout(() => r(new Error('demorou')), 5000))]);
  const res = seg.segment(cv);
  const m = res?.confidenceMasks?.[0];
  if (!m) { res?.close?.(); return false; }
  const mw = m.width, mh = m.height, conf = m.getAsFloat32Array();
  // Máscara: opaco = pessoa. Rampa suave entre 0,3 e 0,7 de confiança (sem serrilhado)
  const mc = document.createElement('canvas'); mc.width = mw; mc.height = mh;
  const gm = mc.getContext('2d'), img = gm.createImageData(mw, mh);
  let pessoa = 0;
  for (let i = 0; i < conf.length; i++) {
    const a = Math.min(1, Math.max(0, (conf[i] - 0.3) / 0.4));
    img.data[i * 4 + 3] = Math.round(a * 255); pessoa += a;
  }
  gm.putImageData(img, 0, 0);
  res.close?.();
  if (pessoa / conf.length < 0.05) return false;   // não achou ninguém: não mexe na foto
  const w = cv.width, h = cv.height;
  // Fundo sem a pessoa (transparente onde ela está): ao desfocar, a cor dela não
  // "vaza" pro fundo — some o halo claro em volta do contorno
  const soFundo = document.createElement('canvas'); soFundo.width = w; soFundo.height = h;
  const gs = soFundo.getContext('2d');
  gs.drawImage(cv, 0, 0);
  gs.globalCompositeOperation = 'destination-out';
  gs.drawImage(mc, 0, 0, w, h);
  const fundo = _desfocado(soFundo, w, h, Math.max(5, Math.round(Math.max(w, h) / 180)));   // levemente (26/11: "um pouquinho mais")
  const frente = document.createElement('canvas'); frente.width = w; frente.height = h;
  const gf = frente.getContext('2d');
  gf.drawImage(cv, 0, 0);
  gf.globalCompositeOperation = 'destination-in';
  gf.imageSmoothingQuality = 'high';
  gf.drawImage(mc, 0, 0, w, h);    // máscara pequena ampliada = borda naturalmente suave
  const g = cv.getContext('2d');
  g.drawImage(fundo, 0, 0);
  g.drawImage(frente, 0, 0);
  return true;
}

// NITIDEZ (Élton, 26/11): quanto mais bordas definidas, maior o número. Mede numa
// cópia pequena (240 px) em cinza — rápido até no celular. Serve pra comparar fotos
// da mesma cena (rajada / foto nativa) e ficar com a menos tremida.
function _nitidez(fonte, sx, sy, sw, sh) {
  const W = 240, H = Math.max(1, Math.round(240 * sh / sw));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(fonte, sx, sy, sw, sh, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data, cinza = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) cinza[i] = d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114;
  let soma = 0, soma2 = 0, n = 0;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x, l = 4 * cinza[i] - cinza[i - 1] - cinza[i + 1] - cinza[i - W] - cinza[i + W];
    soma += l; soma2 += l * l; n++;
  }
  return n ? soma2 / n - (soma / n) ** 2 : 0;
}

// Avalia o enquadramento. L = 33 pontos normalizados (0–1). Devolve { ok, msg, corte }.
// corte = {y0, y1} (fração da altura) pra tirar o rosto das fotos de corpo.
const VIS = 0.55;
const _v = p => p && (p.visibility ?? 1) > VIS;
// Centro e tamanho do rosto. De FRENTE: nariz e largura dos pontos do rosto.
// De LADO (Élton, 26/11, vídeo do teste): os pontos encolhem pra um lado, então a
// largura "mentia" ("Aproxime-se" com o rosto grande) e o nariz fica na ponta do
// perfil. De lado vale a distância orelha↔nariz (≈ 0,7 da largura da cabeça) e o
// centro é o meio entre a orelha visível e o nariz.
function _rosto(alvo, L) {
  const nz = L[0], oe = L[7], od = L[8];
  if (alvo === 'rosto_lado') {
    const orelha = Math.abs(oe.x - nz.x) > Math.abs(od.x - nz.x) ? oe : od;   // a de trás (longe do nariz) é a visível
    return { x: (orelha.x + nz.x) / 2, y: (orelha.y + nz.y) / 2, tam: Math.abs(orelha.x - nz.x) / 0.7 };
  }
  const xs = L.slice(0, 11).map(p => p.x);
  return { x: nz.x, y: nz.y, tam: Math.max(...xs) - Math.min(...xs) };
}

// folga: quando o contorno JÁ está verde, a faixa do centro alarga um pouco (histerese):
// uma tremidinha na beirada não apaga o verde nem zera o tempo da foto (Élton, 26/11).
// Pra que lado ela está virada (-1 = esquerda da tela, 1 = direita, 0 = não dá pra saber): nariz × orelhas.
// Câmera de trás (não espelhada): lado ESQUERDO do corpo pra câmera = virada pra ESQUERDA da tela.
export function _viradaPra(L, ref) {
  const nz = L?.[0]; if (!nz || (nz.visibility ?? 0) < 0.5) return 0;
  const d = (nz.x - (L[7].x + L[8].x) / 2) / Math.max(0.01, ref);
  return Math.abs(d) < 0.06 ? 0 : Math.sign(d);
}
// Cliente alta demais na imagem → SUBIR o celular (a cena desce). Estava ao contrário até 08/12.
export function _avaliar(alvo, L, folga = 0) {
  if (!L) return { ok: false, msg: 'Enquadre a cliente na tela' };
  const P = i => L[i];
  const meio = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const lado = (a, b, ref) => Math.abs(a.x - b.x) / Math.max(0.01, ref);   // largura ÷ referência vertical
  // Sem 'esquerda/direita' (confundia conforme a câmera): o ponto na tela mostra onde a cliente está.
  const centro = x => (x < 0.35 - folga || x > 0.65 + folga ? 'Leve o ponto pro meio do contorno' : '');
  const narizVisivel = (P(0).visibility ?? 0) > 0.6;

  if (alvo.startsWith('rosto')) {
    const nz = P(0), oe = P(7), od = P(8);
    if (!_v(nz)) return { ok: false, msg: 'Enquadre o rosto da cliente' };
    const R = _rosto(alvo, L);
    // Giro: nariz em relação ao meio das orelhas (0 = de frente; ~0,5+ = de perfil).
    // O modelo "chuta" a orelha escondida com visibilidade alta, então vale o giro, não a visibilidade.
    const giro = Math.abs(nz.x - (oe.x + od.x) / 2) / Math.max(0.01, Math.abs(oe.x - od.x));
    if (R.tam < 0.24 - folga) return { ok: false, msg: 'Aproxime-se um pouco' };
    if (R.tam > 0.58 + folga) return { ok: false, msg: 'Afaste-se um pouco' };
    const c = centro(R.x); if (c) return { ok: false, msg: c };
    if (R.y < 0.28 - folga || R.y > 0.64 + folga) return { ok: false, msg: R.y < 0.28 - folga ? 'Suba um pouco o celular' : 'Abaixe um pouco o celular' };
    if (alvo === 'rosto_frente' && giro > 0.22) return { ok: false, msg: 'Peça pra cliente olhar reto pra câmera' };
    if (alvo === 'rosto_lado' && giro < 0.45) return { ok: false, msg: 'Peça pra cliente virar mais o rosto de lado' };
    return { ok: true, msg: 'Perfeito! Segura assim…' };
  }

  const ombro = [P(11), P(12)], quadril = [P(23), P(24)], joelho = [P(25), P(26)], tornozelo = [P(27), P(28)];
  const temOmbro = ombro.every(_v), temQuadril = quadril.every(_v), temJoelho = joelho.some(_v), temTorno = tornozelo.some(_v);
  const mO = meio(...ombro), mQ = meio(...quadril), mJ = meio(...joelho), mT = meio(...tornozelo);
  const orient = (larg, ref, quer) => {
    const r = lado(larg[0], larg[1], ref);
    if (quer === 'lado') return r < 0.30 ? '' : 'Peça pra cliente virar de lado';
    if (r < 0.40) return 'Peça pra cliente ficar ' + (quer === 'costas' ? 'de costas' : 'de frente') + ' pra câmera';
    if (quer === 'frente' && !narizVisivel) return 'Peça pra cliente ficar de frente pra câmera';
    if (quer === 'costas' && narizVisivel) return 'Peça pra cliente ficar de costas pra câmera';
    return '';
  };
  const tamanho = (h, min, max) => (h < min ? 'Aproxime-se um pouco' : h > max ? 'Afaste-se um pouco' : '');
  const quer = alvo.endsWith('lado') ? 'lado' : alvo.endsWith('costas') ? 'costas' : 'frente';

  if (alvo.startsWith('corpo')) {   // do pescoço até os joelhos
    if (!temOmbro || !temQuadril || !temJoelho) return { ok: false, msg: 'Enquadre do pescoço até os joelhos' };
    const h = mJ.y - mO.y;
    // o corte vai junto mesmo fora do verde: no botão manual o rosto também não sai
    const corte = { y0: Math.max(0, mO.y - 0.06 * h), y1: Math.min(1, mJ.y + 0.07 * h) };
    const vira = orient(ombro, mQ.y - mO.y, quer);
    if (!vira && quer === 'lado' && _viradaPra(L, mQ.y - mO.y) > 0) return { ok: false, ladoErrado: true, corte, msg: 'Lado errado: precisa ser o lado esquerdo' };
    const m = (vira && quer === 'lado' ? 'Peça pra cliente virar o lado esquerdo pra câmera' : vira) || tamanho(h, 0.52 - folga, 0.76 + folga) || centro(mQ.x)
      || (mO.y < 0.10 - folga ? 'Suba um pouco o celular' : mJ.y > 0.95 ? 'Abaixe um pouco o celular' : '');
    return m ? { ok: false, msg: m, corte } : { ok: true, msg: 'Perfeito! Segura assim…', corte };
  }
  if (alvo.startsWith('tronco')) {
    if (!temOmbro || !temQuadril) return { ok: false, msg: 'Enquadre dos ombros até o quadril' };
    const h = mQ.y - mO.y;
    const m = orient(ombro, h, quer) || tamanho(h, 0.42, 0.62) || centro(mQ.x)
      || (mO.y < 0.12 ? 'Suba um pouco o celular' : mQ.y > 0.86 ? 'Abaixe um pouco o celular' : '');
    return m ? { ok: false, msg: m } : { ok: true, msg: 'Perfeito! Segura assim…', corte: { y0: Math.max(0, mO.y - 0.03), y1: Math.min(1, mQ.y + 0.14) } };
  }
  if (alvo.startsWith('pernas')) {
    if (!temQuadril || !temTorno) return { ok: false, msg: 'Enquadre do quadril até os pés' };
    const h = mT.y - mQ.y;
    const m = orient(quadril, h, quer) || tamanho(h, 0.62, 0.86) || centro(mQ.x);
    return m ? { ok: false, msg: m } : { ok: true, msg: 'Perfeito! Segura assim…', corte: { y0: Math.max(0, mQ.y - 0.08), y1: Math.min(1, mT.y + 0.06) } };
  }
  // celulite: glúteos e coxas
  if (!temQuadril || !temJoelho) return { ok: false, msg: 'Enquadre da cintura até os joelhos' };
  const h = mJ.y - mQ.y;
  const m = orient(quadril, h * 2, quer) || tamanho(h, 0.30, 0.50) || centro(mQ.x);
  return m ? { ok: false, msg: m } : { ok: true, msg: 'Perfeito! Segura assim…', corte: { y0: Math.max(0, mQ.y - 0.16), y1: Math.min(1, mJ.y + 0.08) } };
}

const _esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

// Abre a câmera pra uma pose. Devolve o Blob aprovado (JPEG até 2000 px) ou null.
// fantasma: link da foto do antes (aparece transparente por cima pra alinhar).
export function abrirCameraGuiada(pose, { instr = '', fantasma = null, passo = '' } = {}) {
  return new Promise(resolve => {
    const ov = document.createElement('div');
    ov.className = 'cam-guia-ov fg-ov';
    ov.innerHTML = `
      <div class="fg-topo"><div class="fg-passo">${_esc(passo)}</div><b>${_esc(pose.nome)}</b><div class="fg-instr">${instr}</div></div>
      <div class="fg-palco">
        <video class="fg-video" autoplay playsinline muted></video>
        ${fantasma ? `<img class="fg-fantasma" src="${_esc(fantasma)}" alt="">` : ''}
        ${pose.alvo.startsWith('rosto') ? '<div class="fg-mascara" aria-hidden="true"></div>' : ''}
        <div class="fg-molde ${pose.alvo.startsWith('rosto') ? 'oval' : ''}"></div>
        <div class="fg-lado" hidden><span class="fg-lado-seta" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12H3M10 5l-7 7 7 7"/></svg></span><b>Lado errado</b><span>Peça pra cliente ficar de frente pro outro lado</span></div>
        <div class="fg-alvo"></div><div class="fg-ponto" hidden></div>
        <div class="fg-nivel" hidden aria-label="Nível do celular">
          <div class="fg-nivel-faixa"></div>
          <div class="fg-nivel-trilho">${'<i></i>'.repeat(9)}</div>
          <div class="fg-nivel-linha"></div>
          <span class="fg-nivel-grau"></span>
        </div>
        <div class="fg-horiz" hidden aria-label="Nível esquerda/direita">
          <i class="fg-horiz-ref esq"></i><i class="fg-horiz-ref dir"></i>
          <div class="fg-horiz-linha"></div>
        </div>
        <button type="button" class="fg-nivel-ativar" data-fg="nivel" hidden>📐 Ativar nível</button>
      </div>
      <div class="fg-status" id="fg-status">Abrindo a câmera…</div>
      <div class="fg-dica">Ajuste até o contorno ficar <b>verde</b> e toque no botão pra tirar a foto.</div>
      <div class="cam-guia-barra">
        <button type="button" class="cam-guia-btn" data-fg="cancel">Cancelar</button>
        <button type="button" class="cam-guia-shot" data-fg="shot" aria-label="Tirar foto"></button>
        <button type="button" class="cam-guia-btn" data-fg="fant"${fantasma ? '' : ' hidden'}>Antes ◐</button>
      </div>`;
    document.body.appendChild(ov);
    const video = ov.querySelector('video'), status = ov.querySelector('#fg-status'), molde = ov.querySelector('.fg-molde'), lado = ov.querySelector('.fg-lado'), botao = ov.querySelector('.cam-guia-shot');
    let stream = null, rodando = true, ultimo = null, corteEm = 0, corteBom = null, erradoDesde = 0, detector = null, suave = null;
    let luz = 'boa', luzEm = 0;   // 'boa' | 'escura' | 'clara' (medida ao vivo)
    const fim = v => { rodando = false; window.removeEventListener('deviceorientation', aoInclinar); window.removeEventListener('devicemotion', aoMover); if (stream) stream.getTracks().forEach(t => t.stop()); ov.remove(); resolve(v); };

    // NÍVEL (Élton, 26/11): barra vertical na lateral. A linha anda pra cima/baixo
    // conforme a inclinação pra frente/trás (beta: 90° = celular em pé) e fica
    // VERDE no meio quando está a 90° ± 3°. Sem sensor (computador), não aparece.
    const nivel = ov.querySelector('.fg-nivel'), nivelGrau = ov.querySelector('.fg-nivel-grau'), btNivel = ov.querySelector('.fg-nivel-ativar');
    let beta = null, nivelReto = false, nivelPedido = false, nivelGrauTxt = '', nivelOkCls = null;   // beta só existe com sensor ativo
    const nivelLinha = ov.querySelector('.fg-nivel-linha');
    // O evento do sensor só GUARDA o valor (chega 60x/s); o desenho é 1x por quadro
    // e mexe só no transform: a linha não engasga quando a detecção do rosto pesa.
    // Verde com "trava" (Élton, 26/11: a linha pulava o verde): entra a 3° e só sai
    // depois de 5°, então a tremidinha da mão não derruba o verde.
    const reto = (dif, jaEra) => Math.abs(dif) <= (jaEra ? 5 : 3);
    let usaGravidade = false;   // com acelerômetro, o giroscópio (beta) fica de reserva
    function aoInclinar(e) {
      if (e.beta == null || usaGravidade) return;
      beta = beta == null ? e.beta : beta + (e.beta - beta) * 0.2;
      nivelReto = reto(beta - 90, nivelReto);
      if (!nivelPedido) { nivelPedido = true; requestAnimationFrame(pintarNivel); }
    }
    // HORIZONTE (Élton, 26/11): linha embaixo do oval que gira junto com o horizonte
    // real e fica VERDE e reta quando o celular não pende pra esquerda nem pra direita.
    // Usa a gravidade (acelerômetro): com o celular em pé, o "gamma" fica instável.
    const horiz = ov.querySelector('.fg-horiz'), horizLinha = ov.querySelector('.fg-horiz-linha');
    let roll = null, rollReto = false;
    // PARADO (Élton, 26/11: foto tremida): o verde só aparece com o celular firme
    // por meio segundo. Sem giroscópio, não trava nada (vale como parado).
    let mexendo = null, paradoDesde = 0;
    const PARADO_MS = 500, LIMITE_GIRO = 10;   // graus por segundo
    const estaParado = () => mexendo == null || (mexendo < LIMITE_GIRO && paradoDesde && performance.now() - paradoDesde >= PARADO_MS);
    function aoMover(e) {
      const rr = e.rotationRate;
      if (rr && (rr.alpha != null || rr.beta != null || rr.gamma != null)) {
        const v = Math.hypot(rr.alpha || 0, rr.beta || 0, rr.gamma || 0);
        mexendo = mexendo == null ? v : mexendo + (v - mexendo) * 0.3;
        if (mexendo < LIMITE_GIRO) { if (!paradoDesde) paradoDesde = performance.now(); } else paradoDesde = 0;
      }
      const gr = e.accelerationIncludingGravity;
      if (!gr || gr.x == null || gr.y == null) return;
      let x = gr.x, y = gr.y, z = gr.z ?? 0;
      if (y < 0) { x = -x; y = -y; z = -z; }   // iPhone manda o sinal invertido do Android
      if (Math.hypot(x, y) < 3) return;   // celular quase deitado: sem referência de lado
      const r = Math.atan2(x, y) * 180 / Math.PI;
      roll = roll == null ? r : roll + (r - roll) * 0.25;
      rollReto = reto(roll, rollReto);
      // Frente/trás pela gravidade: 90° = em pé (mesma escala do beta)
      if (gr.z != null) {
        const b2 = 90 - Math.atan2(z, Math.hypot(x, y)) * 180 / Math.PI;
        usaGravidade = true;
        beta = beta == null ? b2 : beta + (b2 - beta) * 0.2;
        nivelReto = reto(beta - 90, nivelReto);
      }
      if (!nivelPedido) { nivelPedido = true; requestAnimationFrame(pintarNivel); }
    }
    function pintarNivel() {
      nivelPedido = false;
      if (roll != null) {
        if (horiz.hidden) { horiz.hidden = false; btNivel.hidden = true; }
        horizLinha.style.transform = `rotate(${Math.max(-30, Math.min(30, roll)).toFixed(1)}deg)`;
        horiz.classList.toggle('ok', rollReto);
      }
      if (beta == null) return;
      if (!ov.isConnected) return;
      if (nivel.hidden) { nivel.hidden = false; btNivel.hidden = true; }
      const meia = nivel.clientHeight * 0.44;
      nivelLinha.style.transform = `translateY(${(Math.max(-1, Math.min(1, (beta - 90) / 30)) * meia).toFixed(1)}px)`;
      if (nivelOkCls !== nivelReto) { nivelOkCls = nivelReto; nivel.classList.toggle('ok', nivelReto); }
      const g = nivelReto ? '90°' : `${Math.round(beta)}°`;
      if (g !== nivelGrauTxt) { nivelGrauTxt = g; nivelGrau.textContent = g; }
    }
    async function ligarNivel() {
      const D = window.DeviceOrientationEvent;
      if (!D) return;
      window.removeEventListener('deviceorientation', aoInclinar);
      window.addEventListener('deviceorientation', aoInclinar);   // sem permissão, só não chega nada
      window.removeEventListener('devicemotion', aoMover);
      window.addEventListener('devicemotion', aoMover);
      // iPhone (e alguns navegadores): o sensor só libera com um toque → botão "Ativar nível"
      const M = window.DeviceMotionEvent;
      const pedir = async X => (typeof X?.requestPermission === 'function' ? X.requestPermission() : 'granted');
      try {
        const [a, m] = await Promise.all([pedir(D), pedir(M)]);
        if ((a !== 'granted' || m !== 'granted') && beta == null && roll == null) btNivel.hidden = false;
      } catch { if (beta == null && roll == null) btNivel.hidden = false; }
    }
    ligarNivel();
    // moldeOk separado: enquadrada mas com o celular torto = contorno verde, mensagem ainda não
    const msg = (t, ok, moldeOk = ok) => { status.textContent = t; status.classList.toggle('ok', !!ok); botao.classList.toggle('fg-pronto', !!ok); molde.classList.toggle('ok', !!moldeOk); };
    // ponto onde a cliente está (rosto: nariz; corpo: meio do tronco/quadril), na posição da imagem na tela
    const ponto = ov.querySelector('.fg-ponto');
    const marcar = L => {
      if (!L || !video.videoWidth) { ponto.hidden = true; return; }
      const ref = pose.alvo.startsWith('rosto') ? _rosto(pose.alvo, L) : (L[23] && L[24] ? { x: (L[23].x + L[24].x + (L[11]?.x ?? L[23].x) + (L[12]?.x ?? L[24].x)) / 4, y: ((L[23].y + L[24].y) / 2 + ((L[11]?.y ?? L[23].y) + (L[12]?.y ?? L[24].y)) / 2) / 2 } : L[0]);
      const cw = video.clientWidth, ch = video.clientHeight, k = Math.min(cw / video.videoWidth, ch / video.videoHeight);
      const ox = (cw - video.videoWidth * k) / 2, oy = (ch - video.videoHeight * k) / 2;
      ponto.style.left = (ox + ref.x * video.videoWidth * k) + 'px'; ponto.style.top = (oy + ref.y * video.videoHeight * k) + 'px'; ponto.hidden = false;
    };

    // Rosto (Élton, 26/11: "achei muito distante"): a foto é a região do OVAL + uma
    // margem, em pixels do vídeo — o que a pessoa encaixou no oval é o que sai na foto.
    const ehRosto = pose.alvo.startsWith('rosto');
    if (ehRosto) _carregarSegmentador().catch(() => {});   // já baixa o modelo do fundo desfocado
    function _caixaOval() {
      const vr = video.getBoundingClientRect(), mr = molde.getBoundingClientRect();
      const vw = video.videoWidth, vh = video.videoHeight;
      const k = Math.min(vr.width / vw, vr.height / vh);
      const ox = vr.left + (vr.width - vw * k) / 2, oy = vr.top + (vr.height - vh * k) / 2;
      const mx = mr.width * 0.08, my = mr.height * 0.05;   // margem curta: orelhas, cabelo e pescoço
      const x0 = Math.max(0, (mr.left - mx - ox) / k), x1 = Math.min(vw, (mr.right + mx - ox) / k);
      const y0 = Math.max(0, (mr.top - my - oy) / k), y1 = Math.min(vh, (mr.bottom + my - oy) / k);
      return { x0, x1, y0, y1, tela: { left: mr.left - mx - vr.left, top: mr.top - my - vr.top, width: mr.width + 2 * mx, height: mr.height + 2 * my } };
    }
    // FOTO NÍTIDA (Élton, 26/11): (2) rajada de 8 quadros em ~0,5 s e fica o mais
    // nítido; (3) no Android, também pede a FOTO da câmera (ImageCapture: usa o
    // estabilizador e o processamento do aparelho) e fica com ela se for mais nítida.
    let capturando = false;
    async function _fotoNativa(timeoutMs = 2500) {
      const track = stream?.getVideoTracks?.()[0];
      if (!track || typeof window.ImageCapture !== 'function') return null;
      try {
        const ic = new window.ImageCapture(track);
        const blob = await Promise.race([ic.takePhoto(), new Promise((_, r) => setTimeout(() => r(new Error('demorou')), timeoutMs))]);
        return await createImageBitmap(blob);
      } catch { return null; }
    }
    async function capturar(corte) {
      if (!video.videoWidth || capturando) return;
      capturando = true; rodando = false;   // para o loop: nada de segunda captura no meio
      status.textContent = 'Segura firme… 📸';
      const errado = !lado.hidden; lado.hidden = true;
      const vw = video.videoWidth, vh = video.videoHeight;
      let x0 = 0, x1 = vw, y0 = corte ? Math.round(corte.y0 * vh) : 0, y1 = corte ? Math.round(corte.y1 * vh) : vh;
      if (ehRosto) ({ x0, x1, y0, y1 } = _caixaOval());
      const w = Math.round(x1 - x0), h = Math.round(y1 - y0);
      const k = Math.min(1, 2000 / Math.max(w, h));
      const cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
      const gcv = cv.getContext('2d');
      // (2) rajada: só desenha em tamanho cheio quando o quadro é o mais nítido até agora
      let melhor = -1;
      for (let i = 0; i < 8; i++) {
        if (i) await new Promise(r => setTimeout(r, 60));
        const nota = _nitidez(video, x0, y0, w, h);
        if (nota > melhor) { melhor = nota; gcv.drawImage(video, Math.round(x0), Math.round(y0), w, h, 0, 0, cv.width, cv.height); }
      }
      // (3) foto nativa (Android): mesma região, se a proporção bater com a do vídeo
      const nat = await _fotoNativa();
      if (nat) {
        const mesmaProporcao = Math.abs(nat.width / nat.height - vw / vh) < 0.03;
        if (mesmaProporcao) {
          const fx = nat.width / vw, fy = nat.height / vh;
          const nx0 = x0 * fx, ny0 = y0 * fy, nw = w * fx, nh = h * fy;
          if (_nitidez(nat, nx0, ny0, nw, nh) > melhor) {
            const k2 = Math.min(1, 2000 / Math.max(nw, nh));
            cv.width = Math.round(nw * k2); cv.height = Math.round(nh * k2);   // aproveita a resolução maior
            cv.getContext('2d').drawImage(nat, nx0, ny0, nw, nh, 0, 0, cv.width, cv.height);
          }
        }
        nat.close?.();
      }
      if (ehRosto) {
        status.textContent = 'Deixando o fundo suave…';
        await _desfocarFundo(cv).catch(() => false);   // falhou: foto normal
      }
      const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.9)); cv.width = 0; cv.height = 0;
      rodando = false;
      revisar(blob, errado);
    }
    // Revisão: aprovar ou tirar de novo (não salva nada sem aprovação).
    function revisar(blob, errado) {
      const url = URL.createObjectURL(blob);
      const rv = document.createElement('div'); rv.className = 'fg-rev';
      rv.innerHTML = `<img src="${url}" alt=""><div class="fg-rev-avisos" id="fg-avisos"></div>
        <div class="cam-guia-barra"><button type="button" class="cam-guia-btn" data-rv="de-novo">Tirar de novo</button>
        <button type="button" class="btn-primary fg-aprovar" data-rv="ok">✅ Aprovar</button></div>`;
      ov.appendChild(rv);
      conferirFoto(blob, pose.k, null, video.videoHeight >= video.videoWidth).then(av => { if (errado) av.unshift('Parece o <b>lado direito</b>. Pra comparar depois, precisa ser sempre o <b>esquerdo</b>.'); const b = rv.querySelector('#fg-avisos'); if (b && av.length) b.innerHTML = av.map(a => `<div>⚠️ ${a}</div>`).join(''); });
      rv.addEventListener('click', e => {
        const a = e.target.closest('[data-rv]')?.dataset.rv; if (!a) return;
        URL.revokeObjectURL(url);
        if (a === 'ok') return fim(blob);
        rv.remove(); erradoDesde = 0; capturando = false; rodando = true; loop();
      });
    }
    function loop() {
      if (!rodando) return;
      let gasto = 0;
      // LUZ AO VIVO (Élton, 26/11): mede a cada ~0,5 s. "Trava" pra não piscar:
      // escura abaixo de 70 e só volta a boa acima de 78 (estourada: acima de 205 / volta abaixo de 197).
      if (video.readyState >= 2 && video.videoWidth && performance.now() - luzEm > 500) {
        luzEm = performance.now();
        try {
          const vw = video.videoWidth, vh = video.videoHeight;
          const c = ehRosto ? _caixaOval() : { x0: vw * 0.2, x1: vw * 0.8, y0: vh * 0.15, y1: vh * 0.85 };
          const m = _brilho(video, c.x0, c.y0, c.x1 - c.x0, c.y1 - c.y0);
          luz = luz === 'escura' ? (m > 78 ? (m > 205 ? 'clara' : 'boa') : 'escura')
            : luz === 'clara' ? (m < 197 ? (m < 70 ? 'escura' : 'boa') : 'clara')
            : (m < 70 ? 'escura' : m > 205 ? 'clara' : 'boa');
        } catch { /* um quadro ruim não para a câmera */ }
      }
      if (detector && video.readyState >= 2) {
        try {
          const t0 = performance.now();
          const r = detector.detectForVideo(video, t0);
          gasto = performance.now() - t0;
          // Suaviza os pontos (média com a leitura anterior): a bolinha para de pular
          const L = r?.landmarks?.[0];
          suave = !L ? null : !suave ? L : L.map((p, i) => ({ x: suave[i].x + (p.x - suave[i].x) * 0.45, y: suave[i].y + (p.y - suave[i].y) * 0.45, visibility: p.visibility }));
          let av = _avaliar(pose.alvo, suave, ultimo?.ok ? 0.05 : 0);
          marcar(suave);
          ultimo = av;   // o botão redondo usa o enquadramento (corte), com ou sem nível
          if (av.corte) { corteBom = av.corte; corteEm = performance.now(); }
          // Máscara vermelha só depois de 0,4 s no lado errado (não pisca enquanto ela vira)
          erradoDesde = av.ladoErrado ? (erradoDesde || performance.now()) : 0;
          lado.hidden = !(erradoDesde && performance.now() - erradoDesde > 400);
          // O verde também espera o NÍVEL (se o sensor estiver ativo)
          // No escuro o detector nem acha a pessoa: diz a causa real (luz), não "Enquadre…"
          if (!av.ok && luz === 'escura' && /^Enquadre/.test(av.msg)) av = { ok: false, msg: '💡 Pouca luz: procure uma janela ou acenda a luz de frente' };
          if (av.ok && luz === 'escura') av = { ok: false, msg: '💡 Pouca luz: procure uma janela ou acenda a luz de frente', enquadrado: true };
          else if (av.ok && luz === 'clara') av = { ok: false, msg: '☀️ Luz forte demais: saia do sol direto ou da luz estourada', enquadrado: true };
          else if (av.ok && beta != null && !nivelReto) av = { ok: false, msg: 'Deixe o celular em pé até o nível ficar verde', enquadrado: true };
          else if (av.ok && roll != null && !rollReto) av = { ok: false, msg: 'Endireite o celular: sem pender pro lado', enquadrado: true };
          else if (av.ok && !estaParado()) av = { ok: false, msg: 'Segura firme…', enquadrado: true };
          msg(av.ok ? 'Perfeito! Toque no botão 📸' : av.msg, av.ok, av.ok || !!av.enquadrado);
        } catch { /* um quadro ruim não para a câmera */ }
      }
      // ~15 leituras/s; se o aparelho for lento (detecção demorada), espaça pra não travar
      setTimeout(() => requestAnimationFrame(loop), gasto > 60 ? 110 : 45);
    }
    ov.addEventListener('click', e => {
      const a = e.target.closest('[data-fg]')?.dataset.fg; if (!a) return;
      if (a === 'cancel') return fim(null);
      if (a === 'shot') return capturar(ultimo?.corte || (performance.now() - corteEm < 1500 ? corteBom : null));   // perdeu a pessoa no toque: vale o último corte
      if (a === 'fant') ov.querySelector('.fg-fantasma')?.classList.toggle('fora');
      if (a === 'nivel') { btNivel.hidden = true; ligarNivel(); }
    });
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 2560 } }, audio: false });
        video.srcObject = stream;
        const fant = ov.querySelector('.fg-fantasma');
        if (ehRosto && fant) video.addEventListener('loadedmetadata', () => {
          const ajusta = () => {
            if (!fant.naturalWidth || !video.videoWidth) return;
            const c = _caixaOval().tela;
            // Só encaixa no oval se a foto do antes já for recortada (proporção parecida);
            // foto antiga com a câmera inteira continua por cima da tela toda.
            if (Math.abs(fant.naturalWidth / fant.naturalHeight - c.width / c.height) > 0.12) return;
            Object.assign(fant.style, { inset: 'auto', left: c.left + 'px', top: c.top + 'px', width: c.width + 'px', height: c.height + 'px', objectFit: 'fill' });
          };
          if (fant.complete) ajusta(); else fant.addEventListener('load', ajusta, { once: true });
        }, { once: true });
      } catch { msg('Não consegui abrir a câmera. Use a galeria.', false); return; }
      msg('Preparando o guia de enquadramento…', false);
      try {
        detector = await Promise.race([_carregarDetector(), new Promise((_, rej) => setTimeout(() => rej(new Error('demorou')), 15000))]);
      } catch { msg('Guia automático indisponível: enquadre e toque no botão redondo.', false); return; }
      loop();
    })();
  });
}

// === BLOCO 5: ANTES × DEPOIS ===
async function _bitmap(url) { return createImageBitmap(await (await fetch(url)).blob()); }
// Duas fotos lado a lado (mesmo recorte 4:5), etiquetas ANTES/DEPOIS e o nome do negócio.
export async function montarAntesDepois(urlAntes, urlDepois, { marca = '', titulo = '' } = {}) {
  const [a, b] = await Promise.all([_bitmap(urlAntes), _bitmap(urlDepois)]);
  const PW = 900, PH = 1125, GAP = 12, TOPO = marca || titulo ? 96 : 0;
  const cv = document.createElement('canvas'); cv.width = PW * 2 + GAP; cv.height = PH + TOPO;
  const cx = cv.getContext('2d');
  cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, cv.width, cv.height);
  const pinta = (bmp, x) => {   // "cover": preenche o painel sem distorcer
    const k = Math.max(PW / bmp.width, PH / bmp.height), w = PW / k, h = PH / k;
    cx.drawImage(bmp, (bmp.width - w) / 2, (bmp.height - h) / 2, w, h, x, TOPO, PW, PH);
  };
  pinta(a, 0); pinta(b, PW + GAP);
  if (TOPO) {
    cx.fillStyle = '#3c285a'; cx.font = '700 44px "Segoe UI", Roboto, Arial, sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
    cx.fillText([marca, titulo].filter(Boolean).join('  ·  '), cv.width / 2, TOPO / 2);
  }
  const etiqueta = (txt, x) => {
    cx.font = '700 46px "Segoe UI", Roboto, Arial, sans-serif'; cx.textAlign = 'left'; cx.textBaseline = 'middle';
    const w = cx.measureText(txt).width + 56, y = TOPO + PH - 92;
    cx.fillStyle = 'rgba(255,255,255,0.94)'; cx.beginPath(); cx.roundRect(x + 32, y, w, 64, 32); cx.fill();
    cx.fillStyle = '#3c285a'; cx.fillText(txt, x + 60, y + 33);
  };
  etiqueta('ANTES', 0); etiqueta('DEPOIS', PW + GAP);
  if (a.close) a.close(); if (b.close) b.close();
  const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92)); cv.width = 0; cv.height = 0;
  return blob;
}
export function baixarArquivo(blob, nome) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
// Compartilhar (abre WhatsApp, Instagram…). Sem suporte a arquivos: baixa.
export async function compartilharArquivos(blobs, nomes, texto = '') {
  const files = blobs.map((b, i) => new File([b], nomes[i], { type: 'image/jpeg' }));
  if (navigator.canShare?.({ files })) { try { await navigator.share({ files, text: texto }); return true; } catch { return false; } }
  blobs.forEach((b, i) => baixarArquivo(b, nomes[i]));
  return false;
}
