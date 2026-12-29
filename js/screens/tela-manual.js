// ─── ÍNDICE ──────────────────────────────────────────────────
// 📖 MANUAL DE AGENTE PESSOAL (#/manual · Ajustes › 📖 Manual de agente pessoal)
// Folha no estilo dos relatórios, SEM botão de compartilhar (Élton, 29/12/2026). É texto de
// verdade na tela, tudo aberto, pra um agente de IA (ex.: Muse) ler inteiro de uma vez.
// O texto mora em js/manual-agente.js.
//   BLOCO 1 — LISTAS QUE SAEM DO PRÓPRIO APP ({{nome}} no texto)
//   BLOCO 2 — TEXTO → HTML
//   BLOCO 3 — TELA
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
  const nomes = [...new Set([...texto.matchAll(/\{\{(\w+)\}\}/g)].map(m => m[1]))];
  const val = {};
  await Promise.all(nomes.map(async n => {
    try { val[n] = _lista(await LISTAS[n]()); }
    catch (e) { console.warn('[manual] lista', n, e?.message); val[n] = 'as que aparecem na tela'; }
  }));
  return texto.replace(/\{\{(\w+)\}\}/g, (_, n) => val[n]);
}

// === BLOCO 2: TEXTO → HTML ===
const _esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const _linha = s => _esc(s).replace(/\[\[(.+?)\]\]/g, '<b class="mn-nome">“$1”</b>');
function _html(texto) {
  const caps = [];
  let lista = '';
  const fechar = () => { if (lista) { caps[caps.length - 1].corpo += `</${lista}>`; lista = ''; } };
  const item = (tag, s) => {
    if (lista !== tag) { fechar(); caps[caps.length - 1].corpo += `<${tag}>`; lista = tag; }
    caps[caps.length - 1].corpo += `<li>${_linha(s)}</li>`;
  };
  for (const l of texto.split('\n').map(x => x.trim()).filter(Boolean)) {
    if (l.startsWith('# ')) { if (caps.length) fechar(); caps.push({ titulo: l.slice(2).split(' | ')[0].trim(), corpo: '' }); }
    else if (l.startsWith('## ')) { fechar(); caps[caps.length - 1].corpo += `<h3>${_linha(l.slice(3))}</h3>`; }
    else if (/^\d+\. /.test(l)) item('ol', l.replace(/^\d+\. /, ''));
    else if (l.startsWith('- ')) item('ul', l.slice(2));
    else { fechar(); caps[caps.length - 1].corpo += `<p>${_linha(l)}</p>`; }
  }
  fechar();
  return caps;
}

// === BLOCO 3: TELA ===
export async function renderManual(app) {
  const caps = _html(await _comListas(MANUAL));
  app.innerHTML = `
    <div class="mt-rel-ov mn-ov">
      <div class="mt-rel-barra"><button class="mt-rel-btn" data-voltar type="button" aria-label="Voltar">‹</button></div>
      <main class="mt-rel-folha mn-folha">
        <header class="rel-cab">
          <h1 class="rel-tit">Manual de agente pessoal</h1>
          <div class="rel-sub">O que o Falcon faz e como mexer em cada parte</div>
          <div class="rel-data">Falcon versão ${_esc(window.__BUILD || '?')}</div>
        </header>
        <nav class="mn-indice" aria-label="Neste manual">
          ${caps.map((c, i) => `<button type="button" data-cap="${i}">${_esc(c.titulo)}</button>`).join('')}
        </nav>
        ${caps.map((c, i) => `<section class="mn-cap" id="mn-${i}"><h2>${_esc(c.titulo)}</h2>${c.corpo}</section>`).join('')}
        <footer class="rel-rodape">Fim do manual</footer>
      </main>
    </div>`;
  app.querySelector('[data-voltar]').addEventListener('click', () => navigate(auth.currentUser ? '/ajustes' : '/login'));
  app.querySelector('.mn-indice').addEventListener('click', e => {
    const b = e.target.closest('[data-cap]');
    if (b) app.querySelector(`#mn-${b.dataset.cap}`).scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}
