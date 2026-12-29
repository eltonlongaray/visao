// ─── ÍNDICE ──────────────────────────────────────────────────
// 📖 MANUAL DE AGENTE PESSOAL (#/manual · Ajustes › 📖 Manual de agente pessoal)
// Folha no estilo dos relatórios, SEM botão de compartilhar (Élton, 29/12/2026). É texto de
// verdade na tela, tudo aberto, pra um agente de IA (ex.: Muse) ler inteiro de uma vez.
// O texto mora em js/manual-agente.js.
//   BLOCO 1 — LISTAS QUE SAEM DO PRÓPRIO APP ({{nome}} no texto)
//   BLOCO 2 — TEXTO → HTML
//   BLOCO 3 — TELA
//   BLOCO 4 — O QUE ESTA PESSOA USA
// ─────────────────────────────────────────────────────────────
import { MANUAL } from '../manual-agente.js';
import { auth } from '../autenticacao.js';
import { navigate } from '../roteador.js';

// === BLOCO 1: LISTAS DO APP ===
const _lista = a => a.length > 1 ? `${a.slice(0, -1).join(', ')} e ${a[a.length - 1]}` : (a[0] || '');
const LISTAS = {
  areas: async () => (await import('../ideal-ui.js')).PILARES.map(p => p.nome),
  kanbanModalidades: async () => (await import('../kanban.js')).MODALIDADES_INICIAIS.map(m => m.nome),
  kanbanColunas: async () => (await import('../kanban.js')).COLUNAS.map(c => c.nome),
  musculos: async () => (await import('../perfil-treino-ui.js')).MUSCULOS.map(m => m.nome),
  desafios: async () => (await import('../desafios-moldes.js')).MOLDES.map(m => m.nome),
  gastos: async () => { const { CATS } = await import('../mp-conexao.js'); return ['fixo', 'variavel', 'divida', 'trabalho', 'conta_negocio'].map(k => CATS[k]); },
  negocios: async () => (await import('../renda.js')).ESTILOS.map(e => e.nome),
  leads: async () => (await import('../leads-funil.js')).COLUNAS.map(c => c.nome),
};
async function _comListas(texto) {
  const nomes = [...new Set([...texto.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]))].filter(n => n !== 'pessoal');
  const val = {};
  await Promise.all(nomes.map(async n => {
    try { val[n] = _lista(await LISTAS[n]()); }
    catch (e) { console.warn('[manual] lista', n, e?.message); val[n] = 'as que aparecem na tela'; }
  }));
  return texto.replace(/\{\{(\w+)\}\}/g, (t, n) => val[n] ?? t);
}

// === BLOCO 2: TEXTO → HTML ===
const _esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// Nome sem emoji, sinal nem maiúscula: "🎯 Novo cofrinho com meta" = "novo cofrinho com meta"
const _chave = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// Onde cada nome é explicado: título de capítulo, assunto ou item que COMEÇA com o nome ("- [[Raio-X]]: …")
function _ondeExplica(linhas) {
  const onde = new Map();
  const por = (nome, id, cap, forca) => { const k = _chave(nome); if (k) (onde.get(k) || onde.set(k, []).get(k)).push({ id, cap, forca }); };
  let cap = -1;
  linhas.forEach((l, n) => {
    if (l.startsWith('# ')) { cap++; por(l.slice(2).split(' | ')[0].split(':')[0], `mn-${cap}`, cap, 2); }
    else if (l.startsWith('## ')) por(l.slice(3), `mn-l${n}`, cap, 1);
    else if (/^- \[\[/.test(l)) {
      const cab = l.match(/^- ((?:\[\[.+?\]\](?:, | e | ou )?)+)(?=:| são )/);
      if (cab) for (const m of cab[1].matchAll(/\[\[(.+?)\]\]/g)) por(m[1], `mn-l${n}`, cap, 1);
    }
  });
  return onde;
}
// Nome explicado em mais de um lugar: vale o do mesmo capítulo; senão, o capítulo com esse nome; na dúvida, sem link
function _destino(onde, nome, cap, aqui) {
  const l = onde.get(_chave(nome)) || [];
  if (l.some(x => x.id === aqui)) return '';
  const no = l.filter(x => x.cap === cap && x.forca === 1), caps = l.filter(x => x.forca === 2 && x.cap !== cap);
  return (no[0] || caps[0] || (l.length === 1 && l[0].cap !== cap ? l[0] : null))?.id || '';
}
function _html(texto) {
  const linhas = texto.split('\n').map(x => x.trim()).filter(Boolean), onde = _ondeExplica(linhas), caps = [];
  let lista = '';
  const por = h => { caps[caps.length - 1].corpo += h; };
  const fechar = () => { if (lista) { por(`</${lista}>`); lista = ''; } };
  const linha = (s, id) => _esc(s).replace(/\[\[(.+?)\]\]/g, (_, nome) => {
    const d = _destino(onde, nome, caps.length - 1, id);
    return d ? `<button type="button" class="mn-nome mn-ir" data-ir="${d}">“${nome}”</button>` : `<b class="mn-nome">“${nome}”</b>`;
  });
  const item = (tag, s, id) => { if (lista !== tag) { fechar(); por(`<${tag}>`); lista = tag; } por(`<li id="${id}">${linha(s, id)}</li>`); };
  linhas.forEach((l, n) => {
    const id = `mn-l${n}`;
    if (l.startsWith('# ')) { if (caps.length) fechar(); caps.push({ titulo: l.slice(2).split(' | ')[0].trim(), corpo: '', assuntos: [], resumo: '' }); }
    else if (/^\(.+\)$/.test(l)) caps[caps.length - 1].resumo = l;
    else if (l === '{{pessoal}}') { fechar(); por('<div id="mn-pessoal" aria-live="polite"><p>Lendo o que está ligado nesta conta…</p></div>'); }
    else if (l.startsWith('## ')) { fechar(); caps[caps.length - 1].assuntos.push({ id, nome: l.slice(3) }); por(`<h3 id="${id}">${_esc(l.slice(3))}</h3>`); }
    else if (/^\d+\. /.test(l)) item('ol', l.replace(/^\d+\. /, ''), id);
    else if (l.startsWith('- ')) item('ul', l.slice(2), id);
    else { fechar(); por(`<p>${linha(l, id)}</p>`); }
  });
  fechar();
  return caps;
}
// Tocar num nome pula direto (sem deslizar: em página comprida o celular parava no meio do caminho)
export function ligarNomes(raiz) {
  raiz.addEventListener('click', e => {
    const ab = e.target.closest('[data-abrir]');
    if (ab) {
      const sub = raiz.querySelector('#' + ab.dataset.abrir), abrir = sub.hidden;
      sub.hidden = !abrir; ab.setAttribute('aria-expanded', abrir); ab.textContent = abrir ? '▴' : '▾';
      return;
    }
    const b = e.target.closest('[data-ir]'), alvo = b && raiz.querySelector('#' + b.dataset.ir);
    if (!alvo) return;
    alvo.scrollIntoView({ behavior: 'instant', block: 'start' });
    raiz.querySelectorAll('.mn-achei').forEach(x => x.classList.remove('mn-achei'));
    if (!alvo.matches('nav')) alvo.classList.add('mn-achei');
  });
}

// === BLOCO 3: TELA ===
export async function renderManual(app) {
  const caps = _html(await _comListas(MANUAL));
  app.innerHTML = `
    <div class="mt-rel-ov mn-ov">
      <div class="mt-rel-barra"><button class="mt-rel-btn" data-voltar type="button" aria-label="Voltar">‹</button><button class="mt-rel-btn" data-ir="mn-indice" type="button">☰ Índice</button></div>
      <main class="mt-rel-folha mn-folha">
        <header class="rel-cab">
          <h1 class="rel-tit">Manual de agente pessoal</h1>
          <div class="rel-sub">O que o Falcon faz e como mexer em cada parte</div>
          <div class="rel-data">Falcon versão ${_esc(window.__BUILD || '?')}</div>
        </header>
        <nav class="mn-indice" id="mn-indice" aria-label="Neste manual">
          <p>Toque no nome pra ir direto. A setinha mostra os assuntos.</p>
          ${caps.map((c, i) => `<div class="mn-ind-l"><button type="button" data-ir="mn-${i}">${_esc(c.titulo)}<small>${_esc(c.resumo)}</small></button>${c.assuntos.length ? `<button type="button" class="mn-ind-ab" data-abrir="mn-s${i}" aria-expanded="false" aria-label="Assuntos de ${_esc(c.titulo)}">▾</button>` : ''}</div>
          ${c.assuntos.length ? `<div class="mn-ind-sub" id="mn-s${i}" hidden>${c.assuntos.map(a => `<button type="button" data-ir="${a.id}">${_esc(a.nome)}</button>`).join('')}</div>` : ''}`).join('')}
        </nav>
        ${caps.map((c, i) => `<section class="mn-cap" id="mn-${i}"><h2>${_esc(c.titulo)}</h2>${c.corpo}</section>`).join('')}
        <footer class="rel-rodape">Fim do manual</footer>
      </main>
    </div>`;
  app.querySelector('[data-voltar]').addEventListener('click', () => navigate(auth.currentUser ? '/ajustes' : '/login'));
  ligarNomes(app.querySelector('.mn-ov'));
  _pessoal(app.querySelector('#mn-pessoal'), caps);
}

// === BLOCO 4: O QUE ESTA PESSOA USA (js/manual-pessoal.js) ===
async function _pessoal(box, caps) {
  let r;
  try { r = await (await import('../manual-pessoal.js')).resumoPessoal(); }
  catch (e) { console.warn('[manual] resumo', e?.message); box.innerHTML = '<p>Não deu pra ler o resumo agora. Abra o manual de novo.</p>'; return; }
  if (!r) { box.innerHTML = '<p>Pra ver este resumo, entre na conta e abra o manual em Ajustes.</p>'; return; }
  const ir = ({ nome, cap }) => {
    const i = caps.findIndex(c => _chave(c.titulo).startsWith(_chave(cap)));
    return i < 0 ? `<b class="mn-nome">${_esc(nome)}</b>` : `<button type="button" class="mn-nome mn-ir" data-ir="mn-${i}">${_esc(nome)}</button>`;
  };
  box.innerHTML = `${r.usa.length ? `<h3>Já usa</h3><ul>${r.usa.map(x => `<li>${ir(x)}: ${_esc(x.texto)}</li>`).join('')}</ul>` : ''}
    ${r.naoUsa.length ? `<h3>Ainda não usa</h3><ul>${r.naoUsa.map(x => `<li>${ir(x)}</li>`).join('')}</ul>` : ''}
    ${r.falhou.length ? `<p>Não deu pra ler agora: ${_esc(r.falhou.join(', '))}. Confira na tela.</p>` : ''}`;
}
