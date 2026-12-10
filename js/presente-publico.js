// ─── ÍNDICE ──────────────────────────────────────────────────
// 🎁 PÁGINA PÚBLICA DO PRESENTE (10/12/2026) — estilo-falcon.web.app/presente/XXXX
// Quem deu encaminha UM link; quem ganhou vê o cartão e toca em "Agendar meu presente"
// (vai pra agenda com ?cupom=, que aplica o presente sozinha). Sem login.
//   BLOCO 1: ler o código do endereço e buscar o presente (RPC presente_publico)
//   BLOCO 2: desenhar a página (cartão + botão) ou o aviso (vencido / usado / não achou)
// ─────────────────────────────────────────────────────────────
import { supabase } from './config-supabase.js';
import { desenharCartao } from './cartao-presente.js';

const app = document.getElementById('pp');
const _esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const _data = iso => { const [y, m, d] = String(iso || '').slice(0, 10).split('-'); return d ? `${d}/${m}/${y}` : ''; };

// === BLOCO 1: BUSCAR ===
const codigo = decodeURIComponent((location.pathname.match(/\/presente\/([^/?#]+)/) || [])[1] || new URLSearchParams(location.search).get('c') || '').trim();
const aviso = html => { app.innerHTML = `<div class="pp-tit">🎁</div><div class="pp-aviso">${html}</div>`; };

async function iniciar() {
  if (!codigo) return aviso('Esse link de presente está incompleto.<br>Pede pra quem te mandou conferir.');
  let p;
  try { const { data, error } = await supabase.rpc('presente_publico', { p_codigo: codigo }); if (error) throw error; p = data; }
  catch { return aviso('Não consegui abrir o presente agora.<br>Confere a internet e tenta de novo.'); }
  if (!p?.ok) return aviso('Não encontrei esse presente.<br>Pede pra quem te mandou conferir o link.');
  const servico = String(p.servico || '').split(' (')[0];
  const negocio = (p.marca?.nome || String(p.titulo || '').split(' · ')[1] || p.titulo || '').trim();
  if (p.usado) return aviso(`Esse presente já foi usado 💜<br><small>${_esc(servico)}${negocio ? ' · ' + _esc(negocio) : ''}</small>`);
  if (p.vencido) return aviso(`Esse presente venceu em ${_data(p.validade)}.<br>Fala com ${_esc(negocio || 'quem atende')} pra ver se dá pra renovar.`);

  // === BLOCO 2: PÁGINA ===
  const link = `/agenda-online/${encodeURIComponent(p.slug)}?cupom=${encodeURIComponent(p.codigo)}`;
  app.innerHTML = `
    <h1 class="pp-tit">🎁 Um presente pra você${p.para ? ', ' + _esc(String(p.para).split(' ')[0]) : ''}!</h1>
    <p class="pp-sub">${p.de ? `<b>${_esc(p.de)}</b> te deu` : 'Você ganhou'} <b>1 sessão de ${_esc(servico)}</b>${negocio ? ` no ${_esc(negocio)}` : ''}.</p>
    <canvas class="pp-img" aria-label="Cartão presente"></canvas>
    <a class="pp-btn" href="${link}">🎁 Agendar meu presente</a>
    <div class="pp-info">O presente já vai junto quando tu agendar.<br>Se pedir o código, é: <b>${_esc(p.codigo)}</b><br>Válido até ${_data(p.validade)}.</div>`;
  try {
    const blob = await desenharCartao({ codigo: p.codigo, servico_nome: p.servico, validade: p.validade, cliente_nome: p.para, de_nome: p.de, descricao: p.mensagem },
      { marca: p.marca || {}, nomeNegocio: negocio });
    const img = new Image(); img.className = 'pp-img'; img.alt = 'Cartão presente'; img.src = URL.createObjectURL(blob);
    app.querySelector('canvas.pp-img').replaceWith(img);
  } catch { app.querySelector('canvas.pp-img')?.remove(); }
}
iniciar();
