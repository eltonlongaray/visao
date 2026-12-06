// ═══════════════════════════════════════════════════════════════
// TEXTOS DO ANÚNCIO + BUSCAS BLOQUEADAS (Google Ads), dentro da campanha (Élton, 06/12/2026)
// Só leitura, direto do Google (ação "textos" da Edge Function anuncios). Busca só quando a pessoa abre.
// ═══════════════════════════════════════════════════════════════

// === BLOCO 1: UTILITÁRIOS ===
const _esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SITUACAO = { APPROVED: '✅ Aprovado pelo Google', APPROVED_LIMITED: '⚠️ Aprovado com limites', DISAPPROVED: '❌ Reprovado pelo Google' };
const _sub = t => `<div class="fin-sub">${t}</div>`;
const _linhas = l => l.map(t => `<div class="camp-fl-t"><span>${_esc(t)}</span></div>`).join('');

// === BLOCO 2: CONTEÚDO ===
function _anuncioHtml(a, i, total) {
  return `<div class="camp-card">${total > 1 ? `<div class="camp-t">Anúncio ${i + 1}</div>` : ''}
    ${SITUACAO[a.situacao] ? _sub(SITUACAO[a.situacao]) : ''}
    <div class="camp-t">Títulos <small>(${a.titulos.length})</small></div>${_linhas(a.titulos)}
    <div class="camp-t" style="margin-top:.8rem">Descrições <small>(${a.descricoes.length})</small></div>${_linhas(a.descricoes)}</div>`;
}

// === BLOCO 3: DESENHAR (abre → busca uma vez) ===
export function desenharTextos(box, x, chamar) {
  if (!box) return;
  box.innerHTML = `<details class="camp-mais" data-tx="anuncio"><summary>✍️ O que está escrito no anúncio</summary><div data-c></div></details>
    <details class="camp-mais" data-tx="bloq"><summary>🚫 Buscas bloqueadas</summary><div data-c></div></details>`;
  const [anu, bloq] = ['anuncio', 'bloq'].map(k => box.querySelector(`[data-tx="${k}"] [data-c]`));
  let estado = '';
  const buscar = async () => {
    if (estado) return;
    estado = 'buscando';
    anu.innerHTML = bloq.innerHTML = `<div class="camp-card">${_sub('Carregando…')}</div>`;
    try {
      const d = await chamar('textos', { conta_id: x.conta_id, campanha_id: x.id });
      anu.innerHTML = (d.anuncios.length
        ? `${_sub('O Google escolhe alguns títulos e descrições a cada busca e monta o anúncio na hora.')}${d.anuncios.map((a, i) => _anuncioHtml(a, i, d.anuncios.length)).join('')}`
        : `<div class="camp-card">${_sub('Nenhum anúncio de texto ligado nessa campanha.')}</div>`)
        + (d.extras.length ? `<div class="camp-card"><div class="camp-t">Links e frases extras</div>${_linhas(d.extras)}</div>` : '');
      bloq.innerHTML = `<div class="camp-card">${d.bloqueadas.length
        ? `${_sub(`${d.bloqueadas.length} no total. Quem pesquisa com essas palavras não vê o anúncio.`)}${_linhas(d.bloqueadas)}`
        : _sub('Nenhuma busca bloqueada nessa campanha.')}</div>`;
      estado = 'pronto';
    } catch (e) {
      estado = '';   // fechar e abrir tenta de novo
      anu.innerHTML = bloq.innerHTML = `<div class="camp-card">${_sub('Não consegui buscar no Google agora. Feche e abra aqui de novo.')}</div>`;
    }
  };
  box.querySelectorAll('details').forEach(d => d.addEventListener('toggle', () => { if (d.open) buscar(); }));
}
