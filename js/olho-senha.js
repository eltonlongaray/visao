// === BLOCO 1: OLHO DA SENHA ===
// Todo campo de senha do app ganha um olho à direita: toca e a senha aparece,
// toca de novo e volta a esconder. Vale pro login, cadastro e troca de senha,
// e pra qualquer campo de senha que aparecer depois (observa a tela).

const OLHO = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const OLHO_FECHADO = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.9 17.9A10.4 10.4 0 0 1 12 19C5.5 19 2 12 2 12a18.5 18.5 0 0 1 5.1-5.9"/><path d="M9.9 5.2A9.6 9.6 0 0 1 12 5c6.5 0 10 7 10 7a18.6 18.6 0 0 1-2.2 3.2"/><path d="M14.1 14.1a3 3 0 0 1-4.2-4.2"/><path d="M2 2l20 20"/></svg>';

// === BLOCO 2: COLOCAR O OLHO NUM CAMPO ===
function enfeitar(inp) {
  if (inp.dataset.olho) return;
  inp.dataset.olho = '1';
  const caixa = document.createElement('span');
  caixa.className = 'senha-caixa';
  inp.parentNode.insertBefore(caixa, inp);
  caixa.appendChild(inp);
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'senha-olho';
  b.setAttribute('aria-label', 'Mostrar senha');
  b.setAttribute('aria-pressed', 'false');
  b.innerHTML = OLHO;
  // não tira o foco do campo (o teclado do celular não fecha)
  b.addEventListener('pointerdown', e => e.preventDefault());
  b.addEventListener('click', e => {
    e.preventDefault();
    const mostrar = inp.type === 'password';
    inp.type = mostrar ? 'text' : 'password';
    b.innerHTML = mostrar ? OLHO_FECHADO : OLHO;
    b.setAttribute('aria-label', mostrar ? 'Esconder senha' : 'Mostrar senha');
    b.setAttribute('aria-pressed', String(mostrar));
  });
  caixa.appendChild(b);
}

// === BLOCO 3: OBSERVAR A TELA ===
function procurar(raiz) {
  if (raiz.nodeType !== 1) return;
  if (raiz.matches('input[type="password"]')) enfeitar(raiz);
  raiz.querySelectorAll('input[type="password"]').forEach(enfeitar);
}

function iniciar() {
  procurar(document.body);
  new MutationObserver(lista => {
    for (const m of lista) m.addedNodes.forEach(procurar);
  }).observe(document.body, { childList: true, subtree: true });
}

if (document.body) iniciar();
else document.addEventListener('DOMContentLoaded', iniciar, { once: true });
