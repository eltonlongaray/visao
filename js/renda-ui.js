// ─── ÍNDICE ──────────────────────────────────────────────────
// Ferramentas → 💸 FONTES DE RENDA montadas por cada pessoa (Élton, 26/11).
//   BLOCO 1: tela de cards (topo ou dentro de um card com divisões)
//   BLOCO 2: criar / editar / apagar card (janelinha)
//   BLOCO 3: 👥 Clientes de um card (lista + totais)
//   BLOCO 4: editor do cliente
// Dados: js/renda.js · SQL: sql/renda-fontes.sql · a 🎓 Mentoria segue em mentoria-ui.js
// ─────────────────────────────────────────────────────────────
import * as R from './renda.js';
import { showToast, confirmModal } from './aviso-tela.js';
import { trapModalBack } from './modal-voltar.js';
import { aoPuxar } from './puxar-atualizar.js';
import { digitosDe } from './mentoria.js';
import { datasDoFalcon } from './seletor-data.js';
// (12/12) Datas da venda e dos pagamentos abrem o calendário do Falcon
datasDoFalcon(document.body, '#rc-data, #pg-data, #pg-prox, #rv-data, #rv-prox');

const SVG_VOLTAR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M11 19l-7-7 7-7"/></svg>';
const _esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const ICONES = ['💼', '🚀', '👑', '🎓', '📣', '🛍️', '💆', '🧠', '📚', '🏠', '🎨', '💻'];

let _fontes = [], _clientes = [], _servAg = [];
// Serviços da Agenda Online: cada um pode dizer de qual fonte é (servico.fonteId)
const _lerServicosAgenda = () => import('./agenda.js').then(A => A.getAgendaConfig()).then(c => (Array.isArray(c?.servicos) ? c.servicos : []).filter(x => !x.pacoteDe)).catch(() => []);
const _puxou = async () => { await _recarregar(); _repintar(); };   // puxar a tela pra baixo
const _recarregar = async () => { [_fontes, _clientes, _servAg] = await Promise.all([R.lerFontes(), R.lerClientes().catch(() => []), _lerServicosAgenda()]); };
const _servicosDa = (f) => _servAg.filter(x => x.fonteId === f.id);
const _atendPadrao = () => _fontes.find(x => x.tipo === 'atendimentos') || null;
// (05/12, Élton) Com o card 💆 Atendimentos criado, a Agenda Online mora DENTRO dele (sai da raiz do Negócios)
const _redesenhos = new Set();   // telas abertas (uma por nível) se repintam juntas
const _repintar = () => _redesenhos.forEach(fn => fn());

// ═══════════════════════════════════════════════════════════════
// BLOCO 1: CARDS (topo = paiId null)
// ═══════════════════════════════════════════════════════════════
export async function abrirFontesRenda(paiId = null) {
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = paiId ? `renda-ov-${paiId}` : 'renda-ov';
  ov.innerHTML = `<div class="modal ag-modal"><div class="ag-corpo"><div class="ag-load">Carregando…</div></div></div>`;
  document.body.appendChild(ov);
  const pintar = () => desenharCards(ov, paiId);
  const soltar = aoPuxar(_puxou);
  const fechar = trapModalBack(() => { soltar(); _redesenhos.delete(pintar); ov.remove(); });
  _redesenhos.add(pintar);
  try { if (!paiId || !_fontes.length) await _recarregar(); }
  catch (e) {
    // Sem o SQL ainda: mostra a Mentoria, como era antes, pra ninguém perder o acesso
    if (!paiId && /Falta rodar o SQL/.test(e.message)) {
      _fontes = [{ id: '__mentoria', nome: 'Mentoria', icone: '🎓', tipo: 'mentoria', pai_id: null, ordem: 0 }];
      pintar(); ov.querySelectorAll('[data-editar], [data-novo]').forEach(x => x.remove());
      _fontes = [];
      ov.querySelector('[data-abrir]')?.addEventListener('click', async () => (await import('./mentoria-ui.js')).abrirMentoria());
      return fechar;
    }
    ov.querySelector('.ag-corpo').innerHTML = `<div class="ag-header"><button class="fr-voltar" data-voltar type="button" aria-label="Voltar">${SVG_VOLTAR}</button><div class="ag-title">💸 Fontes de renda</div></div>
      <div class="ag-erro">Não deu pra carregar.<br><small>${_esc(e.message)}</small></div>`;
    ov.querySelector('[data-voltar]').onclick = () => history.back();
    return fechar;
  }
  pintar();
  return fechar;
}

// (11/12, Élton) Embaixo do nome: o estilo do negócio e o resumo do que tem dentro
function _sub(f) {
  const e = R.estiloDe(f), r = _resumo(f);
  return e && !(f.tipo === e.k) ? `${e.icone} ${e.nome} · ${r}` : r;
}
function _resumo(f) {
  if (f.tipo === 'grupo') {
    const n = _fontes.filter(x => x.pai_id === f.id).length;
    return n ? `${n} ${n === 1 ? 'card' : 'cards'} dentro` : 'Toque pra criar os cards de dentro';
  }
  if (f.tipo === 'clientes') {
    const l = _clientes.filter(c => c.fonte_id === f.id);
    return l.length ? `${l.length} ${l.length === 1 ? 'cliente' : 'clientes'}` : 'Nenhum cliente ainda';
  }
  if (f.tipo === 'atendimentos') { const sv = _servicosDa(f); return sv.length ? `Agenda: ${sv.map(x => x.nome).join(', ')}` : 'Leads, clientes, agenda e financeiro'; }
  return 'Inscritas, alunas e formulários';
}

function desenharCards(ov, paiId) {
  const pai = paiId ? _fontes.find(f => f.id === paiId) : null;
  if (paiId && !pai) { history.back(); return; }   // apagaram o card aberto
  const cards = R.filhas(_fontes, paiId);
  const corpo = ov.querySelector('.ag-corpo');
  corpo.innerHTML = `
    <div class="ag-header">
      <button class="fr-voltar" data-voltar type="button" aria-label="Voltar">${SVG_VOLTAR}</button>
      <div class="ag-title">${pai ? `${_esc(pai.icone)} ${_esc(pai.nome)}` : '💼 Negócios'}</div>
    </div>
    <div class="ag-scroll">
      <div class="rf-intro">${pai ? `Os cards de ${_esc(pai.nome)}.` : 'Tudo o que você vende, separado por negócio. Monte do seu jeito.'}</div>
      <div class="mt-hub">
        ${pai || _atendPadrao() ? '' : `<button class="fr-hubcard" data-agenda-online type="button">
          <span class="fr-hub-ic">📅</span>
          <span class="fr-hub-tx"><b>Agenda Online</b><small>Seu link de agendamento, horários, serviços e clientes</small></span>
          <span class="fr-hub-tag">PRO</span>
        </button>`}
        ${pai ? '' : `<button class="fr-hubcard" data-anuncios type="button">
          <span class="fr-hub-ic">📣</span>
          <span class="fr-hub-tx"><b>Todas as campanhas</b><small>Captação de clientes de todos os negócios</small></span>
        </button>`}
        ${pai ? _campHtml() + _estoqueHtml(pai) + (R.estiloDe(pai)?.k === 'loja' ? _vendasHtml : '') : ''}
        <div class="mt-hub rd-lista">${cards.map(f => `
        <div class="rd-card-wrap">
          <button class="fr-hubcard rd-card" data-abrir="${f.id}" type="button">
            <span class="fr-hub-ic">${_esc(f.icone)}</span>
            <span class="fr-hub-tx"><b>${_esc(f.nome)}</b><small>${_esc(_sub(f))}</small></span>
          </button>
          <button class="rd-mais" data-editar="${f.id}" type="button" aria-label="Editar ${_esc(f.nome)}">⋯</button>
        </div>`).join('')}</div>
        <button class="rd-novo" data-novo type="button">＋ ${pai ? `Novo card em ${_esc(pai.nome)}` : 'Novo negócio'}</button>
      </div>
    </div>`;
  corpo.querySelector('[data-voltar]').onclick = () => history.back();
  _arrastavel(corpo.querySelector('.rd-lista'), paiId);
  corpo.querySelector('[data-agenda-online]')?.addEventListener('click', async () => (await import('./agenda-ui.js')).abrirAgenda());
  // (05/12, Élton) 📊 Anúncios fica na raiz do Negócios: serve pra todos os negócios (atendimento, mentoria…)
  corpo.querySelector('[data-anuncios]')?.addEventListener('click', async () => (await import('./anuncios.js')).abrirAnuncios());
  corpo.querySelector('[data-camp-neg]')?.addEventListener('click', () => _abrirCampanhas(pai));
  corpo.querySelector('[data-estoque]')?.addEventListener('click', () => abrirEstoque(pai.id));
  corpo.querySelector('[data-vendas]')?.addEventListener('click', () => abrirVendas(pai.id));
  corpo.querySelector('[data-novo]').onclick = () => editarFonte(null, paiId);
  corpo.querySelectorAll('[data-editar]').forEach(b => b.onclick = () => editarFonte(b.dataset.editar));
  corpo.querySelectorAll('[data-abrir]').forEach(b => b.onclick = () => abrirFonte(b.dataset.abrir));
}

// (11/12, Élton) Todo negócio tem o card das Campanhas dele (o de fora dos negócios mostra todas)
const _campHtml = () => '<button class="rd-agenda" data-camp-neg type="button"><span>📣 Campanhas</span><small>Os anúncios desse negócio</small><b>›</b></button>';
// (11/12, Élton) Negócio de estilo Loja tem o 📦 Estoque: custo, preço de venda e quantidade de cada produto
const _vendasHtml = '<button class="rd-agenda" data-vendas type="button"><span>🧾 Vendas</span><small>Registrar venda: baixa o estoque e entra no Controle financeiro</small><b>›</b></button>';
const _estoqueHtml = f => R.estiloDe(f)?.k === 'loja' ? '<button class="rd-agenda" data-estoque type="button"><span>📦 Estoque</span><small>Custo, preço de venda e quantidade de cada produto</small><b>›</b></button>' : '';
const _abrirCampanhas = async f => (await import('./anuncios.js')).abrirCampanhasDoNegocio(f);

// (11/12, Élton) Segurar e arrastar os cards pra mudar a ordem, igual às atividades do Ritual (SortableJS)
function _arrastavel(lista, paiId) {
  if (!lista || typeof Sortable === 'undefined' || lista.children.length < 2) return;
  new Sortable(lista, {
    animation: 180, filter: '.rd-mais', preventOnFilter: false,
    delay: 250, delayOnTouchOnly: true, touchStartThreshold: 5,
    scroll: true, scrollSensitivity: 80, scrollSpeed: 18,
    ghostClass: 'task-ghost', chosenClass: 'task-chosen', dragClass: 'task-dragging',
    onChoose: () => { if (navigator.vibrate) navigator.vibrate(15); },
    onEnd: async (evt) => {
      if (evt.oldIndex === evt.newIndex) return;
      const ids = [...lista.querySelectorAll('[data-abrir]')].map(b => b.dataset.abrir);
      try {
        for (let n = 0; n < ids.length; n++) {
          const f = _fontes.find(x => x.id === ids[n]);
          if (f && f.ordem !== n) { await R.mudarFonte(f.id, { ordem: n }); f.ordem = n; }
        }
      } catch (e) { showToast(e.message, 'error'); await _recarregar().catch(() => {}); _repintar(); }
    },
  });
}

export async function abrirFonte(id) {
  const f = _fontes.find(x => x.id === id);
  if (!f) return;
  if (f.tipo === 'grupo') return abrirFontesRenda(f.id);
  if (f.tipo === 'mentoria') return (await import('./mentoria-ui.js')).abrirMentoria(f);
  if (f.tipo === 'atendimentos') return (await import('./agenda-ui.js')).abrirAgenda({ modo: 'clientes', titulo: `${f.icone} ${f.nome}`, fonteId: f.id, padrao: _atendPadrao()?.id === f.id });
  return abrirClientes(f.id);
}

// (27/11) Vindo da Agenda Online: abre as Fontes de renda e, por cima, o card 💆 Atendimentos
// (cria o card na primeira vez). Sem o SQL novo, abre a tela de clientes direto.
export async function abrirAtendimentos() {
  await abrirFontesRenda(null);
  let f = _atendPadrao();
  // Já tem serviço da agenda ligado a alguma fonte: só mostra as Fontes de renda
  if (!f && _servAg.some(x => x.fonteId && _fontes.some(y => y.id === x.fonteId))) return;
  if (!f && _fontes.length) {
    try { f = await R.criarFonte({ nome: 'Atendimentos', icone: '💆', tipo: 'atendimentos' }, _fontes); _fontes.push(f); _repintar(); }
    catch (e) { console.warn('[renda] Atendimentos:', e.message); f = null; }
  }
  if (f) return abrirFonte(f.id);
  return (await import('./agenda-ui.js')).abrirAgenda({ modo: 'clientes' });
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 2: CRIAR / EDITAR / APAGAR CARD
// ═══════════════════════════════════════════════════════════════
// (11/12, Élton) "Onde fica": topo dos Negócios, qualquer card com divisões ou um card de clientes
// ainda vazio (esse vira "com divisões" ao receber o card). Nunca dentro dele mesmo.
function _destinos(f) {
  const fora = R.descendentes(_fontes, f.id); fora.add(f.id);
  const vazio = x => !_fontes.some(y => y.pai_id === x.id) && !_clientes.some(c => c.fonte_id === x.id);
  const ok = _fontes.filter(x => !fora.has(x.id) && !String(x.id).startsWith('__') && (x.tipo === 'grupo' || (x.tipo === 'clientes' && vazio(x))));
  return [{ id: null, rot: '💼 Negócios (fora dos outros)' }, ...ok.map(x => ({ id: x.id, rot: `${x.icone} Dentro de ${R.caminho(_fontes, x)}` }))];
}
function editarFonte(id, paiId = null) {
  const f = id ? _fontes.find(x => x.id === id) : null;
  const temDentro = f && (_fontes.some(x => x.pai_id === f.id) || _clientes.some(c => c.fonte_id === f.id));
  let tipo = f?.tipo || 'clientes', icone = f?.icone || '💼';
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = `<div class="modal rd-modal"><div class="modal-title">${f ? '✏️ Editar card' : '＋ Novo card'}</div>
    <label class="mt-rot2" for="rd-nome">Nome</label>
    <input class="input-field" id="rd-nome" maxlength="40" value="${_esc(f?.nome || '')}" placeholder="Ex.: Agência de marketing" autocomplete="off">
    <div class="mt-rot2">Ícone</div>
    <div class="mt-chips rd-icones">${ICONES.map(i => `<button class="mt-chip${i === icone ? ' on' : ''}" data-ic="${i}" type="button">${i}</button>`).join('')}</div>
    <div class="mt-rot2">Estilo do negócio</div>
    <div class="mt-chips rd-estilos">${R.ESTILOS.map(e => `<button class="mt-chip${e.k === (R.estiloDe(f)?.k || '') ? ' on' : ''}" data-estilo="${e.k}" type="button">${e.icone} ${e.nome}</button>`).join('')}</div>
    <div class="mt-rot2">O que tem dentro</div>
    ${temDentro ? `<div class="fi-secao-sub">${R.tipoDe(tipo).icone} ${R.tipoDe(tipo).nome} (pra trocar, o card precisa estar vazio)</div>`
      : `<div class="rd-tipos">${R.TIPOS.map(t => `<button class="rd-tipo${t.k === tipo ? ' on' : ''}" data-tipo="${t.k}" type="button"><b>${t.icone} ${t.nome}</b><small>${t.dica}</small></button>`).join('')}</div>`}
    ${f ? `<div class="mt-rot2">Onde fica</div>
    <div class="mt-chips rd-onde">${_destinos(f).map(d => `<button class="mt-chip${(d.id || null) === (f.pai_id || null) ? ' on' : ''}" data-onde="${d.id || ''}" type="button">${_esc(d.rot)}</button>`).join('')}</div>` : ''}
    ${f ? '<button class="mt-apagar" data-apagar type="button">Apagar card</button>' : ''}
    <div class="modal-actions"><button class="btn-secondary" data-x type="button">Cancelar</button><button class="btn-primary" data-ok type="button">${f ? 'Salvar' : 'Criar'}</button></div></div>`;
  document.body.appendChild(ov);
  const fechar = trapModalBack(() => ov.remove());
  const nome = ov.querySelector('#rd-nome');
  if (!f) setTimeout(() => nome.focus(), 50);
  ov.querySelector('[data-x]').onclick = () => fechar();
  ov.addEventListener('click', e => { if (e.target === ov) fechar(); });
  ov.querySelectorAll('[data-ic]').forEach(b => b.onclick = () => { icone = b.dataset.ic; ov.querySelectorAll('[data-ic]').forEach(x => x.classList.toggle('on', x === b)); });
  let estilo = R.estiloDe(f)?.k || '';
  ov.querySelectorAll('[data-estilo]').forEach(b => b.onclick = () => { estilo = estilo === b.dataset.estilo ? '' : b.dataset.estilo; ov.querySelectorAll('[data-estilo]').forEach(x => x.classList.toggle('on', x.dataset.estilo === estilo)); });
  let onde = f ? (f.pai_id || null) : null;
  ov.querySelectorAll('[data-onde]').forEach(b => b.onclick = () => { onde = b.dataset.onde || null; ov.querySelectorAll('[data-onde]').forEach(x => x.classList.toggle('on', x === b)); });
  ov.querySelectorAll('[data-tipo]').forEach(b => b.onclick = () => { tipo = b.dataset.tipo; ov.querySelectorAll('[data-tipo]').forEach(x => x.classList.toggle('on', x === b)); });
  ov.querySelector('[data-apagar]')?.addEventListener('click', async () => {
    const nDentro = _fontes.filter(x => x.pai_id === f.id).length, nCli = _clientes.filter(c => c.fonte_id === f.id).length;
    const ok = await confirmModal({
      title: `Apagar "${f.nome}"?`,
      message: nDentro || nCli ? `Vai junto: ${[nDentro && `${nDentro} ${nDentro === 1 ? 'card' : 'cards'} de dentro`, nCli && `${nCli} ${nCli === 1 ? 'cliente' : 'clientes'}`].filter(Boolean).join(' e ')}.` : 'O card some das Fontes de renda.',
      confirmText: 'Apagar', cancelText: 'Manter', danger: true,
    });
    if (!ok) return;
    try { await R.apagarFonte(f.id); await _recarregar(); fechar(); _repintar(); showToast('Card apagado', 'success'); }
    catch (e) { showToast(e.message, 'error'); }
  });
  ov.querySelector('[data-ok]').onclick = async () => {
    const n = nome.value.trim();
    if (!n) { nome.focus(); return; }
    try {
      let novo = f;
      if (f) {
        await R.mudarFonte(f.id, temDentro ? { nome: n, icone } : { nome: n, icone, tipo });
        if (onde !== (f.pai_id || null)) await R.moverFonte(f.id, onde, _fontes);
      }
      else novo = await R.criarFonte({ nome: n, icone, tipo, pai_id: paiId }, _fontes);
      // Estilo à parte: sem o SQL novo, o resto salva e avisa
      if ((estilo || null) !== (novo?.estilo || null) && (estilo || novo?.estilo)) {
        try { await R.mudarFonte(novo.id, { estilo: estilo || null }); }
        catch (e) { showToast(e.message, 'error'); }
      }
      await _recarregar(); fechar(); _repintar();
    } catch (e) { showToast(e.message, 'error'); }
  };
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 3: 👥 CLIENTES DE UM CARD
// ═══════════════════════════════════════════════════════════════
export async function abrirClientes(fonteId) {
  if (!_fontes.length) { try { await _recarregar(); } catch (e) { showToast(e.message, 'error'); return; } }
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = `renda-cli-${fonteId}`;
  ov.innerHTML = `<div class="modal ag-modal"><div class="ag-corpo"></div></div>`;
  document.body.appendChild(ov);
  const pintar = () => desenharClientes(ov, fonteId);
  const soltar = aoPuxar(_puxou);
  const fechar = trapModalBack(() => { soltar(); _redesenhos.delete(pintar); ov.remove(); });
  _redesenhos.add(pintar);
  pintar();
  return fechar;
}

function desenharClientes(ov, fonteId) {
  const f = _fontes.find(x => x.id === fonteId);
  if (!f) { history.back(); return; }
  const lista = _clientes.filter(c => c.fonte_id === fonteId);
  const pago = lista.reduce((s, c) => s + _pagoDe(c), 0);
  const aReceber = lista.reduce((s, c) => s + (Number(c.proximo_valor) || 0), 0);
  const loja = R.estiloDe(f)?.k === 'loja';   // (11/12) Loja: Campanhas, Estoque, Vendas e o cadastro de clientes
  const corpo = ov.querySelector('.ag-corpo');
  corpo.innerHTML = `
    <div class="ag-header">
      <button class="fr-voltar" data-voltar type="button" aria-label="Voltar">${SVG_VOLTAR}</button>
      <div class="ag-title">${_esc(f.icone)} ${_esc(f.nome)}</div>
    </div>
    <div class="ag-scroll">
      ${loja ? '' : `<div class="rd-totais">
        <div><small>Recebido</small><b>${R.reais(pago) || 'R$ 0,00'}</b></div>
        <div><small>A receber</small><b>${R.reais(aReceber) || 'R$ 0,00'}</b></div>
      </div>`}
      ${_campHtml()}${_estoqueHtml(f)}${loja ? _vendasHtml : ''}
      ${loja ? `<button class="rd-agenda" data-clientes type="button"><span>👥 Clientes</span><small>${lista.length ? `${lista.length} cliente${lista.length > 1 ? 's' : ''} · ` : ''}Nome e WhatsApp de quem comprou, pra campanha depois</small><b>›</b></button>` : ''}
      ${_servicosDa(f).length ? `<button class="rd-agenda" data-agenda type="button"><span>📅 Marcaram pela Agenda</span><small>${_esc(_servicosDa(f).map(x => x.nome).join(', '))}</small><b>›</b></button>` : ''}
      ${loja ? '' : `<button class="rd-novo" data-novo type="button">＋ Novo cliente</button>
      ${_listaCli(lista)}`}
    </div>`;
  corpo.querySelector('[data-voltar]').onclick = () => history.back();
  corpo.querySelector('[data-novo]')?.addEventListener('click', () => editarCliente(null, fonteId));
  corpo.querySelector('[data-clientes]')?.addEventListener('click', () => abrirClientesLoja(f.id));
  corpo.querySelector('[data-camp-neg]')?.addEventListener('click', () => _abrirCampanhas(f));
  corpo.querySelector('[data-estoque]')?.addEventListener('click', () => abrirEstoque(f.id));
  corpo.querySelector('[data-vendas]')?.addEventListener('click', () => abrirVendas(f.id));
  // (10/12, Élton) campanha não fica mais solta no negócio: cada cliente tem a sua (toca na cliente → 📣 Campanhas)
  corpo.querySelector('[data-agenda]')?.addEventListener('click', async () => (await import('./agenda-ui.js')).abrirAgenda({ modo: 'clientes', titulo: `📅 ${f.nome} · Agenda`, fonteId: f.id, padrao: false }));
  _ligarCli(corpo, fonteId);
}

// (11/12, Élton) Na Loja, Clientes é um card como Vendas: abre a lista numa tela própria
export async function abrirClientesLoja(fonteId) {
  if (!_fontes.find(x => x.id === fonteId)) await _recarregar().catch(() => {});
  const f = _fontes.find(x => x.id === fonteId); if (!f) return;
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = `renda-cl-${fonteId}`;
  ov.innerHTML = `<div class="modal ag-modal"><div class="ag-corpo"></div></div>`;
  document.body.appendChild(ov);
  const pintar = () => {
    const lista = _clientes.filter(c => c.fonte_id === fonteId);
    const corpo = ov.querySelector('.ag-corpo');
    corpo.innerHTML = `<div class="ag-header"><button class="fr-voltar" data-voltar type="button" aria-label="Voltar">${SVG_VOLTAR}</button>
        <div class="ag-title">👥 Clientes · ${_esc(f.nome)}</div></div>
      <div class="ag-scroll">
        <button class="rd-novo" data-novo type="button">＋ Novo cliente</button>
        ${_listaCli(lista)}
      </div>`;
    corpo.querySelector('[data-voltar]').onclick = () => history.back();
    corpo.querySelector('[data-novo]').onclick = () => editarCliente(null, fonteId);
    _ligarCli(corpo, fonteId);
  };
  const soltar = aoPuxar(_puxou);
  trapModalBack(() => { soltar(); _redesenhos.delete(pintar); ov.remove(); });
  _redesenhos.add(pintar);
  pintar();
}

const _listaCli = lista => lista.length ? lista.map(c => `
      <button class="rd-cli" data-cli="${c.id}" type="button">
        <b>${_esc(c.nome)}</b>
        ${_faseDe(c) ? `<span class="rd-fase">${_esc(_faseDe(c))}</span>` : ''}${c.jornada ? '<span class="rd-prop">📋 Proposta e relatório ›</span>' : ''}
        <small>${[_pagoDe(c) > 0 && `💰 pagou ${R.reais(_pagoDe(c))}`, (c.proximo_em || c.proximo_valor != null) && `📅 próximo${c.proximo_valor != null ? ' ' + R.reais(c.proximo_valor) : ''}${c.proximo_em ? ' em ' + R.dataBR(c.proximo_em) : ''}`].filter(Boolean).join(' · ') || (c.contato ? `📱 ${_esc(c.contato)}` : 'Toque pra completar')}</small>
      </button>`).join('') : '<div class="fr-vazio-grupo">Nenhum cliente aqui ainda.</div>';
function _ligarCli(corpo, fonteId) {
  corpo.querySelectorAll('[data-cli]').forEach(b => b.onclick = () => {
    const c = _clientes.find(x => x.id === b.dataset.cli);
    if (c?.jornada) _menuCliente(c, fonteId); else editarCliente(b.dataset.cli, fonteId);
  });
}

// Proposta e relatório (cliente-relatorio.js): fases, quanto pagou, resultados, melhorias e bônus
// Pagou: o que está no cliente ou, com proposta, a soma das fases (trabalho + anúncio)
const _pagoDe = c => c.valor_pago != null ? Number(c.valor_pago) || 0 : (c.jornada?.fases || []).reduce((s, f) => s + (Number(f.pago) || 0) + (Number(f.anuncio) || 0), 0);
const _faseDe = c => (c.jornada?.fases || []).find(f => f.st === 'agora')?.nome || c.fase || '';
// (10/12, Élton) tocar no cliente abre um menu em vez de cair direto no relatório
function _menuCliente(c, fonteId) {
  const temAnuncio = !!c.jornada?.auto?.slug;
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = `<div class="modal rd-menu-cli"><div class="modal-title">${_esc(c.nome || 'Cliente')}</div>
    <div class="rd-menu-lista">
      <button class="fr-hubcard" data-op="camp" type="button"><span class="fr-hub-ic">📣</span><span class="fr-hub-tx"><b>Campanhas</b><small>Uma por canal: Google, Instagram, Facebook…</small></span></button>
      ${temAnuncio ? `<button class="fr-hubcard" data-op="res" type="button"><span class="fr-hub-ic">🎯</span><span class="fr-hub-tx"><b>Resultado do anúncio</b><small>Folha simples pra mandar pra ela no WhatsApp</small></span></button>` : ''}
      <button class="fr-hubcard" data-op="rel" type="button"><span class="fr-hub-ic">📄</span><span class="fr-hub-tx"><b>Relatório completo</b><small>Fases, resultados, melhorias e bônus</small></span></button>
      <button class="fr-hubcard" data-op="dados" type="button"><span class="fr-hub-ic">👤</span><span class="fr-hub-tx"><b>Dados</b><small>Nome, WhatsApp, pagamentos e anotações</small></span></button>
    </div>
    <div class="modal-actions"><button class="btn-secondary" data-op="fechar" type="button">Fechar</button></div></div>`;
  document.body.appendChild(ov);
  const fechar = trapModalBack(() => ov.remove());
  ov.addEventListener('click', async e => {
    if (e.target === ov) return fechar();
    const op = e.target.closest('[data-op]')?.dataset.op; if (!op) return;
    fechar();
    // espera o "voltar" do menu terminar antes de abrir a próxima tela (senão ela fecha junto)
    await new Promise(ok => setTimeout(ok, 120));
    if (op === 'camp') (await import('./anuncios.js')).abrirCampanhasDoCliente(c);
    else if (op === 'res') (await import('./cliente-relatorio.js?v=10')).abrirRelatorioSimples(c);
    else if (op === 'rel') abrirProposta(c, fonteId);
    else if (op === 'dados') editarCliente(c.id, fonteId);
  });
}
async function abrirProposta(c, fonteId) {
  const CR = await import('./cliente-relatorio.js?v=10');
  CR.abrirFichaCliente(c, { aoEditarDados: () => editarCliente(c.id, fonteId), aoMudar: _repintar });
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 4: EDITOR DO CLIENTE
// ═══════════════════════════════════════════════════════════════
function editarCliente(id, fonteId) {
  const c = id ? _clientes.find(x => x.id === id) : null;
  const v = (k) => _esc(c?.[k] ?? '');
  const num = (k) => c?.[k] != null ? String(c[k]).replace('.', ',') : '';
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.style.zIndex = '9500'; // por cima da folha da proposta, quando vem de lá
  ov.innerHTML = `<div class="modal rd-modal-cli"><div class="modal-title">${c ? `👤 ${_esc(c.nome)}` : '＋ Novo cliente'}</div>
    <label class="mt-rot2" for="rc-nome">Nome</label>
    <input class="input-field" id="rc-nome" maxlength="80" value="${v('nome')}" autocomplete="off">
    <label class="mt-rot2" for="rc-wpp">WhatsApp</label>
    <input class="input-field" id="rc-wpp" maxlength="40" inputmode="tel" value="${v('contato')}" placeholder="(51) 99999-9999">
    <label class="mt-rot2" for="rc-fase">Fase / o que está sendo feito</label>
    <input class="input-field" id="rc-fase" maxlength="80" value="${v('fase')}" placeholder="Ex.: Fase 1 · Campanha do Google">
    <div class="rd-2col">
      <div><label class="mt-rot2" for="rc-pago">Já pagou (R$)</label>
      <input class="input-field" id="rc-pago" inputmode="decimal" value="${num('valor_pago')}" placeholder="0,00"></div>
      <div><label class="mt-rot2" for="rc-prox">Próximo (R$)</label>
      <input class="input-field" id="rc-prox" inputmode="decimal" value="${num('proximo_valor')}" placeholder="0,00"></div>
    </div>
    <label class="mt-rot2" for="rc-data">Data do próximo pagamento</label>
    <input class="input-field" id="rc-data" type="date" value="${v('proximo_em')}">
    <label class="mt-rot2" for="rc-notas">Anotações</label>
    <textarea class="input-field" id="rc-notas" rows="3" maxlength="2000" placeholder="Só pra você: combinados, próximos passos…">${v('notas')}</textarea>
    ${c && digitosDe(c.contato || '').length >= 10 ? `<a class="btn-secondary rd-wpp" href="https://wa.me/55${digitosDe(c.contato)}" target="_blank" rel="noopener">💬 Abrir conversa no WhatsApp</a>` : ''}
    ${c && !c.jornada ? '<button class="btn-secondary rd-wpp" data-prop type="button">📋 Montar proposta e relatório</button>' : ''}
    ${c ? '<button class="mt-apagar" data-apagar type="button">Apagar cliente</button>' : ''}
    <div class="modal-actions"><button class="btn-secondary" data-x type="button">Cancelar</button><button class="btn-primary" data-ok type="button">${c ? 'Salvar' : 'Adicionar'}</button></div></div>`;
  document.body.appendChild(ov);
  const fechar = trapModalBack(() => ov.remove());
  const $ = (s) => ov.querySelector(s);
  if (!c) setTimeout(() => $('#rc-nome').focus(), 50);
  $('[data-x]').onclick = () => fechar();
  ov.addEventListener('click', e => { if (e.target === ov) fechar(); });
  $('[data-prop]')?.addEventListener('click', () => { history.back(); setTimeout(() => abrirProposta(c, fonteId), 60); });
  $('[data-apagar]')?.addEventListener('click', async () => {
    const ok = await confirmModal({ title: `Apagar ${c.nome}?`, message: 'Some da lista, com as anotações.', confirmText: 'Apagar', cancelText: 'Manter', danger: true });
    if (!ok) return;
    try { await R.apagarCliente(c.id); await _recarregar(); fechar(); _repintar(); }
    catch (e) { showToast(e.message, 'error'); }
  });
  $('[data-ok]').onclick = async () => {
    const dados = {
      nome: $('#rc-nome').value, contato: $('#rc-wpp').value, fase: $('#rc-fase').value,
      valor_pago: $('#rc-pago').value, proximo_valor: $('#rc-prox').value,
      proximo_em: $('#rc-data').value, notas: $('#rc-notas').value,
    };
    if (!dados.nome.trim()) { $('#rc-nome').focus(); return; }
    try {
      if (c) await R.mudarCliente(c.id, dados); else await R.criarCliente(fonteId, dados);
      await _recarregar(); fechar(); _repintar();
    } catch (e) { showToast(e.message, 'error'); }
  };
}

// O Pet mexeu: as telas abertas se atualizam
export async function recarregarRenda() { try { await _recarregar(); _repintar(); } catch { /* sem tela */ } }

// ═══════════════════════════════════════════════════════════════
// BLOCO 6: 📦 ESTOQUE (negócio de estilo Loja) — Élton, 11/12
// Cada produto: custo, preço de venda e quantidade. Em cima: quanto tem parado no estoque,
// quanto entra se vender tudo e o lucro disso. − e + mudam a quantidade na hora.
// ═══════════════════════════════════════════════════════════════
export async function abrirEstoque(fonteId) {
  if (!_fontes.find(x => x.id === fonteId)) await _recarregar().catch(() => {});   // aberto pelo Pet, sem a tela de Negócios
  const f = _fontes.find(x => x.id === fonteId); if (!f) return;
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = `renda-est-${fonteId}`;
  ov.innerHTML = `<div class="modal ag-modal"><div class="ag-corpo"><div class="ag-load">Carregando…</div></div></div>`;
  document.body.appendChild(ov);
  trapModalBack(() => ov.remove());
  let prods = [];
  const pintar = () => {
    const tot = prods.reduce((a, p) => {
      const q = Math.max(0, Number(p.qtd) || 0);
      a.itens += q; a.custo += q * (Number(p.custo) || 0); a.venda += q * (Number(p.preco) || 0); return a;
    }, { itens: 0, custo: 0, venda: 0 });
    const corpo = ov.querySelector('.ag-corpo');
    const rolou = corpo.querySelector('.ag-scroll')?.scrollTop || 0;   // (12/12, Élton) + e − não jogam a tela pro topo
    corpo.innerHTML = `
      <div class="ag-header"><button class="fr-voltar" data-voltar type="button" aria-label="Voltar">${SVG_VOLTAR}</button>
        <div class="ag-title">📦 Estoque · ${_esc(f.nome)}</div></div>
      <div class="ag-scroll">
        <div class="rd-totais rd-est-tot">
          <div><small>Produtos parados</small><b>${tot.itens}</b></div>
          <div><small>Custo do estoque</small><b>${R.reais(tot.custo)}</b></div>
          <div><small>Se vender tudo</small><b>${R.reais(tot.venda)}</b></div>
          <div><small>Lucro disso</small><b class="${tot.venda - tot.custo >= 0 ? 'rd-mais-v' : 'rd-menos-v'}">${R.reais(tot.venda - tot.custo)}</b></div>
        </div>
        <button class="rd-novo" data-novo type="button">＋ Novo produto</button>
        ${prods.length ? prods.map(p => {
          const l = R.lucroUn(p), pc = l != null && Number(p.preco) > 0 ? Math.round(l / Number(p.preco) * 100) : null;
          return `<div class="rd-prod${Number(p.qtd) <= 0 ? ' rd-prod-zero' : ''}">
            <button class="rd-prod-tx" data-ed="${p.id}" type="button"><b>${_esc(p.nome)}</b>
              <small>${[p.custo != null && `custo ${R.reais(p.custo)}`, p.preco != null && `venda ${R.reais(p.preco)}`].filter(Boolean).join(' · ') || 'Toque pra pôr custo e preço'}</small>
              ${l != null ? `<small class="${l >= 0 ? 'rd-mais-v' : 'rd-menos-v'}">lucro ${R.reais(l)} por unidade${pc != null ? ` (${pc}%)` : ''}</small>` : ''}</button>
            <div class="rd-qtd"><button data-q="${p.id}" data-d="-1" type="button" aria-label="Tirar um">−</button><b>${Number(p.qtd) || 0}</b><button data-q="${p.id}" data-d="1" type="button" aria-label="Pôr um">＋</button></div>
          </div>`;
        }).join('') : '<div class="fr-vazio-grupo">Nenhum produto ainda. Toque em ＋ Novo produto.</div>'}
      </div>`;
    if (rolou) corpo.querySelector('.ag-scroll').scrollTop = rolou;
    corpo.querySelector('[data-voltar]').onclick = () => history.back();
    corpo.querySelector('[data-novo]').onclick = () => _editarProduto(null, fonteId, recarregar);
    corpo.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => _editarProduto(prods.find(p => p.id === b.dataset.ed), fonteId, recarregar));
    corpo.querySelectorAll('[data-q]').forEach(b => b.onclick = async () => {
      const p = prods.find(x => x.id === b.dataset.q); if (!p) return;
      const antes = p.qtd; p.qtd = (Number(p.qtd) || 0) + Number(b.dataset.d); pintar();
      try { await R.salvarProduto({ ...p }); } catch (e) { p.qtd = antes; pintar(); showToast(e.message, 'error'); }
    });
  };
  const recarregar = async () => {
    try { prods = await R.lerProdutos(fonteId); pintar(); }
    catch (e) {
      ov.querySelector('.ag-corpo').innerHTML = `<div class="ag-header"><button class="fr-voltar" data-voltar type="button" aria-label="Voltar">${SVG_VOLTAR}</button><div class="ag-title">📦 Estoque</div></div>
        <div class="ag-erro">Não deu pra carregar.<br><small>${_esc(e.message)}</small></div>`;
      ov.querySelector('[data-voltar]').onclick = () => history.back();
    }
  };
  await recarregar();
}

function _editarProduto(p, fonteId, aoSalvar) {
  const v = x => x == null ? '' : Number(x).toFixed(2).replace('.', ',');
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = `<div class="modal rd-modal"><div class="modal-title">${p ? '✏️ Editar produto' : '＋ Novo produto'}</div>
    <label class="mt-rot2" for="rp-nome">Nome</label>
    <input class="input-field" id="rp-nome" maxlength="80" value="${_esc(p?.nome || '')}" placeholder="Ex.: Perfume Malbec 100 ml" autocomplete="off">
    <div class="rd-prod-linha">
      <label><span class="mt-rot2">Custo</span><input class="input-field" id="rp-custo" inputmode="decimal" placeholder="R$ 0,00" value="${v(p?.custo)}"></label>
      <label><span class="mt-rot2">Preço de venda</span><input class="input-field" id="rp-preco" inputmode="decimal" placeholder="R$ 0,00" value="${v(p?.preco)}"></label>
    </div>
    <label class="mt-rot2" for="rp-qtd">Quantidade no estoque</label>
    <input class="input-field" id="rp-qtd" inputmode="numeric" value="${p ? Number(p.qtd) || 0 : 1}">
    ${p ? '<button class="mt-apagar" data-apagar type="button">Apagar produto</button>' : ''}
    <div class="modal-actions"><button class="btn-secondary" data-x type="button">Cancelar</button><button class="btn-primary" data-ok type="button">Salvar</button></div></div>`;
  document.body.appendChild(ov);
  const fechar = trapModalBack(() => ov.remove());
  if (!p) setTimeout(() => ov.querySelector('#rp-nome').focus(), 50);
  ov.querySelector('[data-x]').onclick = () => fechar();
  ov.addEventListener('click', e => { if (e.target === ov) fechar(); });
  ov.querySelector('[data-apagar]')?.addEventListener('click', async () => {
    if (!await confirmModal({ title: `Apagar ${p.nome}?`, message: 'Some do estoque.', confirmText: 'Apagar', cancelText: 'Manter', danger: true })) return;
    try { await R.apagarProduto(p.id); fechar(); aoSalvar(); } catch (e) { showToast(e.message, 'error'); }
  });
  ov.querySelector('[data-ok]').onclick = async () => {
    const g = id => ov.querySelector(id).value;
    try {
      await R.salvarProduto({ id: p?.id, fonte_id: fonteId, nome: g('#rp-nome'), custo: g('#rp-custo'), preco: g('#rp-preco'), qtd: g('#rp-qtd') });
      fechar(); aoSalvar(); showToast('Salvo ✓', 'success');
    } catch (e) { showToast(e.message, 'error'); }
  };
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 7: 🧾 VENDAS DA LOJA — Élton, 11/12
// Registrar venda: produto do estoque, quantidade, valor, cliente (ou cadastra na hora: nome e
// contato, pra campanha depois) e onde recebeu. Baixa o estoque e vira ganho no Controle financeiro.
// ═══════════════════════════════════════════════════════════════
const _mesAtual = () => new Date().toISOString().slice(0, 7);
export async function abrirVendas(fonteId, pre = null) {
  if (!_fontes.find(x => x.id === fonteId)) await _recarregar().catch(() => {});   // aberto pelo Pet, sem a tela de Negócios
  const f = _fontes.find(x => x.id === fonteId); if (!f) return;
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = `renda-ven-${fonteId}`;
  ov.innerHTML = `<div class="modal ag-modal"><div class="ag-corpo"><div class="ag-load">Carregando…</div></div></div>`;
  document.body.appendChild(ov);
  let soltar = () => {};
  trapModalBack(() => { soltar(); ov.remove(); });
  let vendas = [], prods = [];
  const pintar = () => {
    const mes = vendas.filter(v => String(v.data).slice(0, 7) === _mesAtual());
    const vendido = mes.reduce((s, v) => s + Number(v.valor), 0), custo = mes.reduce((s, v) => s + (Number(v.custo) || 0) * v.qtd, 0);
    const aReceber = vendas.reduce((s, v) => s + R.faltaDaVenda(v), 0);
    const corpo = ov.querySelector('.ag-corpo');
    corpo.innerHTML = `
      <div class="ag-header"><button class="fr-voltar" data-voltar type="button" aria-label="Voltar">${SVG_VOLTAR}</button>
        <div class="ag-title">🧾 Vendas · ${_esc(f.nome)}</div></div>
      <div class="ag-scroll">
        <div class="rd-totais rd-est-tot">
          <div><small>Vendido no mês</small><b>${R.reais(vendido)}</b></div>
          <div><small>Lucro no mês</small><b class="${vendido - custo >= 0 ? 'rd-mais-v' : 'rd-menos-v'}">${R.reais(vendido - custo)}</b></div>
        </div>
        ${aReceber > 0 ? `<div class="rd-areceber">⏳ A receber das clientes: <b>${R.reais(aReceber)}</b></div>` : ''}
        <button class="rd-novo" data-nova type="button">＋ Nova venda</button>
        ${vendas.length ? vendas.map(v => {
          const cli = _clientes.find(c => c.id === v.cliente_id), luc = v.custo != null ? Number(v.valor) - Number(v.custo) * v.qtd : null;
          return `<button class="rd-prod rd-venda" data-v="${v.id}" type="button"><span class="rd-prod-tx"><b>${v.qtd > 1 ? v.qtd + '× ' : ''}${_esc(v.produto)}</b>
            <small>${[R.dataBR(v.data), cli && `👤 ${cli.nome}`].filter(Boolean).map(_esc).join(' · ')}</small>
            ${luc != null ? `<small class="${luc >= 0 ? 'rd-mais-v' : 'rd-menos-v'}">lucro ${R.reais(luc)}</small>` : ''}
            ${R.faltaDaVenda(v) > 0 ? `<small class="rd-falta">⏳ falta ${R.reais(R.faltaDaVenda(v))}${v.proximo_em ? ' · próxima ' + R.dataBR(v.proximo_em) : ''}</small>` : ''}</span>
            <b class="rd-venda-v">${R.reais(v.valor)}</b></button>`;
        }).join('') : '<div class="fr-vazio-grupo">Nenhuma venda ainda.</div>'}
      </div>`;
    corpo.querySelector('[data-voltar]').onclick = () => history.back();
    corpo.querySelector('[data-nova]').onclick = () => _novaVenda(f, prods, recarregar);
    corpo.querySelectorAll('[data-v]').forEach(b => b.onclick = () => _menuVenda(vendas.find(v => v.id === b.dataset.v), f, prods, recarregar));
  };
  const recarregar = async () => {
    try { [vendas, prods] = await Promise.all([R.lerVendas(fonteId), R.lerProdutos(fonteId)]); pintar(); }
    catch (e) {
      ov.querySelector('.ag-corpo').innerHTML = `<div class="ag-header"><button class="fr-voltar" data-voltar type="button" aria-label="Voltar">${SVG_VOLTAR}</button><div class="ag-title">🧾 Vendas</div></div>
        <div class="ag-erro">Não deu pra carregar.<br><small>${_esc(e.message)}</small></div>`;
      ov.querySelector('[data-voltar]').onclick = () => history.back();
    }
  };
  if (ov.isConnected) soltar = aoPuxar(recarregar);
  await recarregar();
  if (!pre) return;
  // (12/12, Élton) Pix que caiu e a loja tem venda esperando pagamento: pergunta se é parte de uma delas
  const pend = pre.pix ? vendas.filter(v => R.faltaDaVenda(v) > 0) : [];
  if (!pend.length) return _novaVenda(f, prods, recarregar, pre);
  pend.sort((a, b) => Math.abs(R.faltaDaVenda(a) - (pre.valor || 0)) - Math.abs(R.faltaDaVenda(b) - (pre.valor || 0)));
  const esc = document.createElement('div');
  esc.className = 'modal-overlay';
  esc.innerHTML = `<div class="modal rd-modal"><div class="modal-title">${pre.valor ? R.reais(pre.valor) + ': ' : ''}é pagamento de uma venda?</div>
    <div class="cf-env-lista">${pend.slice(0, 6).map(v => { const c = _clientes.find(x => x.id === v.cliente_id); return `<button class="rd-agenda" data-pv="${v.id}" type="button"><span>${_esc(v.produto)}${c ? ' · ' + _esc(c.nome) : ''}</span><small>falta ${R.reais(R.faltaDaVenda(v))}${v.proximo_em ? ' · combinado ' + R.dataBR(v.proximo_em) : ''}</small><b>›</b></button>`; }).join('')}
    <button class="rd-agenda" data-nv type="button"><span>＋ Não, é uma venda nova</span><small>Abre o registro da venda</small><b>›</b></button></div>
    <div class="modal-actions"><button class="btn-secondary" data-x type="button">Cancelar</button></div></div>`;
  document.body.appendChild(esc);
  const fecharEsc = trapModalBack(() => esc.remove());
  esc.addEventListener('click', async e => {
    if (e.target === esc || e.target.closest('[data-x]')) return fecharEsc();
    const pv = e.target.closest('[data-pv]'), nv = e.target.closest('[data-nv]');
    if (!pv && !nv) return;
    fecharEsc(); await new Promise(ok => setTimeout(ok, 120));
    if (nv) _novaVenda(f, prods, recarregar, pre);
    else _pagamentoVenda(vendas.find(v => v.id === pv.dataset.pv), f, recarregar, { valor: pre.valor, data: pre.data, conta: pre.conta, pix: pre.pix });
  });
}

// (12/12, Élton) Tocar numa venda: registrar a próxima parte (se falta) ou apagar
async function _menuVenda(v, f, prods, aoMudar) {
  if (!v) return;
  const falta = R.faltaDaVenda(v);
  if (!(falta > 0)) return _apagarVenda(v, prods, aoMudar);
  const cli = _clientes.find(c => c.id === v.cliente_id);
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = `<div class="modal rd-modal"><div class="modal-title">${v.qtd > 1 ? v.qtd + '× ' : ''}${_esc(v.produto)}${cli ? ' · ' + _esc(cli.nome) : ''}</div>
    <div class="fi-secao-sub">Venda de ${R.reais(v.valor)} · já pagou ${R.reais(R.pagoDaVenda(v))} · <b>falta ${R.reais(falta)}</b></div>
    <button class="rd-agenda" data-pg type="button"><span>💰 Registrar pagamento</span><small>Mais uma parte (ou o resto) que a cliente pagou</small><b>›</b></button>
    <button class="rd-agenda" data-ap type="button"><span>🗑️ Apagar venda</span><small>O produto volta pro estoque</small><b>›</b></button>
    <div class="modal-actions"><button class="btn-secondary" data-x type="button">Fechar</button></div></div>`;
  document.body.appendChild(ov);
  const fechar = trapModalBack(() => ov.remove());
  ov.addEventListener('click', async e => {
    if (e.target === ov || e.target.closest('[data-x]')) return fechar();
    const pg = e.target.closest('[data-pg]'), ap = e.target.closest('[data-ap]');
    if (!pg && !ap) return;
    fechar(); await new Promise(ok => setTimeout(ok, 120));
    if (pg) _pagamentoVenda(v, f, aoMudar); else _apagarVenda(v, prods, aoMudar);
  });
}

// Mais uma parte da venda: entra como ganho no dia em que caiu (no Mercado Pago, marca o Pix como desta venda)
async function _pagamentoVenda(v, f, aoMudar, pre = null) {
  const T = await import('./transacoes.js'), MP = await import('./mp-conexao.js');
  const usadas = await T.contasUsadas().catch(() => ({ contas: [] }));
  const contas = [...new Set(['Dinheiro', 'Mercado Pago', ...usadas.contas])];
  const hoje = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const falta = R.faltaDaVenda(v);
  let conta = pre?.conta || localStorage.getItem('falcon_cf_conta_ganho') || 'Dinheiro', pix = pre?.pix || '', pixes = [], mpOn = null;
  const chip = (attr, val, t, on) => `<button class="mt-chip${on ? ' on' : ''}" ${attr}="${_esc(val)}" type="button">${_esc(t)}</button>`;
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = `<div class="modal rd-modal"><div class="modal-title">💰 Pagamento · ${_esc(v.produto)}</div>
    <div class="fi-secao-sub">Falta ${R.reais(falta)} desta venda.</div>
    <div class="rd-prod-linha">
      <label><span class="mt-rot2">Valor</span><input class="input-field" id="pg-valor" inputmode="decimal" value="${(pre?.valor ? Math.min(pre.valor, falta) : falta).toFixed(2).replace('.', ',')}"></label>
      <label><span class="mt-rot2">Data</span><input class="input-field" id="pg-data" type="date" value="${pre?.data || hoje}"></label>
    </div>
    <div class="mt-rot2">Recebido em</div>
    <div class="mt-chips">${contas.map(c => chip('data-k', c, c, conta === c)).join('')}</div>
    <div class="rv-pix" hidden></div>
    <label class="rv-prox" hidden><span class="mt-rot2">Próxima parte em</span><input class="input-field" id="pg-prox" type="date" value="${v.proximo_em && v.proximo_em > hoje ? v.proximo_em : ''}"></label>
    <div class="modal-actions"><button class="btn-secondary" data-x type="button">Cancelar</button><button class="btn-primary" data-ok type="button">Registrar pagamento</button></div></div>`;
  document.body.appendChild(ov);
  const fechar = trapModalBack(() => ov.remove());
  const $ = q => ov.querySelector(q);
  const resta = () => Math.round((falta - (R.dinheiro($('#pg-valor').value) || 0)) * 100) / 100;
  const pintarProx = () => { $('.rv-prox').hidden = !(resta() > 0.004); };
  const pintarPix = async () => {
    const box = $('.rv-pix');
    if (conta !== 'Mercado Pago') { box.hidden = true; return; }
    if (mpOn == null) mpOn = await MP.mpConectado().catch(() => false);
    if (!mpOn) { box.hidden = true; return; }
    box.hidden = false;
    try {
      const data = $('#pg-data').value || hoje, meses = [...new Set([data.slice(0, 7), hoje.slice(0, 7)])];
      const [movs, dados] = await Promise.all([Promise.all(meses.map(m => MP.lerRecebimentos(m))), MP.lerDadosFin()]);
      const dia = d => new Date(d).getTime() / 864e5, alvo = dia(data + 'T12:00:00');
      pixes = movs.flatMap(j => j.itens || []).filter(i => i.tipo === 'entrada' && i.status === 'approved' && (!dados.marcas[i.id]?.venda || dados.marcas[i.id].venda === 'sem-produto' || i.id === pix) && Math.abs(dia(i.data) - alvo) <= 7).slice(0, 8);
    } catch { pixes = []; }
    box.innerHTML = `<div class="mt-rot2">Qual Pix é deste pagamento?</div><div class="mt-chips">${pixes.map(i => chip('data-pix', i.id, `${R.reais(i.valor)}${i.quem ? ' · ' + i.quem.split(' ')[0] : ''} · ${new Date(i.data).toLocaleDateString('pt-BR').slice(0, 5)}`, pix === i.id)).join('') || '<small class="fi-secao-sub">Nenhum Pix recebido perto dessa data.</small>'}</div>`;
    box.querySelectorAll('[data-pix]').forEach(b => b.onclick = () => {
      pix = b.dataset.pix; box.querySelectorAll('[data-pix]').forEach(x => x.classList.toggle('on', x === b));
      const i = pixes.find(x => x.id === pix); if (i) { $('#pg-valor').value = Math.min(i.valor, falta).toFixed(2).replace('.', ','); $('#pg-data').value = diaDe(i.data); pintarProx(); }
    });
  };
  const diaDe = d => { const x = new Date(d); return new Date(x - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  ov.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { conta = b.dataset.k; ov.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('on', x === b)); pintarPix(); });
  $('#pg-valor').oninput = pintarProx;
  pintarProx(); pintarPix();
  $('[data-x]').onclick = () => fechar();
  ov.addEventListener('click', e => { if (e.target === ov) fechar(); });
  $('[data-ok]').onclick = async () => {
    const valor = R.dinheiro($('#pg-valor').value), data = $('#pg-data').value || hoje, viaMp = conta === 'Mercado Pago' && mpOn;
    if (!(valor > 0)) return showToast('Coloque o valor que ela pagou', 'error');
    if (valor > falta + 0.004) return showToast(`Falta só ${R.reais(falta)}`, 'error');
    if (viaMp && !pix) return showToast('Escolha o Pix deste pagamento', 'error');
    const sobra = Math.round((falta - valor) * 100) / 100, prox = $('#pg-prox').value;
    if (sobra > 0.004 && !prox) return showToast('Diga o dia da próxima parte', 'error');
    const bt = $('[data-ok]'); bt.disabled = true;
    let tx = null;
    try {
      const cli = _clientes.find(c => c.id === v.cliente_id);
      if (!viaMp) tx = await T.salvarTransacao({ tipo: 'ganho', descricao: `Venda: ${v.produto} (${sobra > 0.004 ? 'parte' : 'restante'})`.slice(0, 120), valor, data, conta,
        categoria: `${f.icone || '💼'} ${f.nome}`, detalhe: cli ? `Cliente: ${cli.nome}` : null });
      await _tirarLembrete(v.lembrete);
      const lembrete = sobra > 0.004 ? await _lembreteVenda(v, sobra, prox, f, cli?.nome).catch(() => null) : null;
      const pagamentos = [...(Array.isArray(v.pagamentos) ? v.pagamentos : []), { valor, data, conta, ...(tx?.id ? { tx: tx.id } : {}), ...(viaMp ? { pix } : {}) }];
      await R.mudarVenda(v.id, { pagamentos, proximo_em: sobra > 0.004 ? prox : null, lembrete });
      if (viaMp) { await MP.salvarMarca(pix, { fonte: `${f.icone || '💼'} ${f.nome}`, venda: v.id }).catch(() => {}); window.dispatchEvent(new Event('falcon:fin-mudou')); }
      localStorage.setItem('falcon_cf_conta_ganho', conta);
      fechar(); aoMudar?.(); _repintar();
      showToast(sobra > 0.004 ? `Pagamento anotado ✓ Falta ${R.reais(sobra)}` : 'Venda quitada ✓', 'success');
    } catch (e) {
      if (tx?.id) await T.apagarTransacao(tx.id).catch(() => {});
      bt.disabled = false; showToast(e.message, 'error');
    }
  };
}

async function _apagarVenda(v, prods, aoMudar) {
  if (!v) return;
  const ok = await confirmModal({ title: `Apagar a venda de ${v.produto}?`, message: `${v.qtd > 1 ? v.qtd + '× · ' : ''}${R.reais(v.valor)} · ${R.dataBR(v.data)}. O produto volta pro estoque${v.transacao_id ? ' e o ganho sai do Controle financeiro' : ''}.`, confirmText: 'Apagar', cancelText: 'Manter', danger: true });
  if (!ok) return;
  try {
    await R.apagarVenda(v.id);
    const T = await import('./transacoes.js');
    const txs = new Set([v.transacao_id, ...(Array.isArray(v.pagamentos) ? v.pagamentos.map(p => p.tx) : [])].filter(Boolean));
    for (const id of txs) await T.apagarTransacao(id).catch(() => {});
    await _tirarLembrete(v.lembrete);
    {   // venda recebida no Mercado Pago: o Pix volta a ficar sem marca
      const MP = await import('./mp-conexao.js');
      const { marcas } = await MP.lerDadosFin().catch(() => ({ marcas: {} }));
      for (const [id, m] of Object.entries(marcas)) if (m.venda === v.id) await MP.salvarMarca(id, { fonte: '', venda: '' }).catch(() => {});
    }
    const p = prods.find(x => x.id === v.produto_id);
    if (p) await R.salvarProduto({ ...p, qtd: (Number(p.qtd) || 0) + v.qtd });
    showToast('Venda apagada', 'success'); aoMudar();
  } catch (e) { showToast(e.message, 'error'); }
}

// (12/12, Élton) Lembrete da próxima parte: compromisso "Receber restante da venda" no dia combinado
async function _lembreteVenda(v, falta, dia, f, cliNome) {
  const B = await import('./banco-dados.js');
  const id = await B.addDayTask(dia, { title: 'Receber restante da venda', done: false, kind: 'commitment', startTime: '', order: 99, icon: '💰',
    desc: `${cliNome ? cliNome + ' · ' : ''}${v.qtd > 1 ? v.qtd + '× ' : ''}${v.produto} · falta ${R.reais(falta)} (${f.nome})`.slice(0, 200), categoryId: null, reminderEnabled: true });
  return { dia, id };
}
async function _tirarLembrete(l) {
  if (!l?.id) return;
  await (await import('./banco-dados.js')).deleteDayTask(l.dia, l.id).catch(() => {});
}

async function _novaVenda(f, prods, aoSalvar, pre = null) {
  const T = await import('./transacoes.js');
  const usadas = await T.contasUsadas().catch(() => ({ contas: [] }));
  const contas = [...new Set(['Dinheiro', 'Mercado Pago', ...usadas.contas])];
  const clientes = _clientes.filter(c => c.fonte_id === f.id);
  const hoje = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  let prod = pre?.produto_id ? prods.find(p => p.id === pre.produto_id) : null, cli = pre?.cliente_id || '', conta = pre?.conta || localStorage.getItem('falcon_cf_conta_ganho') || 'Dinheiro', mexeuValor = !!pre?.valor;
  if (!prod && prods.length === 1) prod = prods[0];   // um produto só: já vem escolhido
  const chip = (attr, v, t, on) => `<button class="mt-chip${on ? ' on' : ''}" ${attr}="${_esc(v)}" type="button">${_esc(t)}</button>`;
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = `<div class="modal rd-modal"><div class="modal-title">🧾 Nova venda</div>
    <div class="mt-rot2">Produto</div>
    <div class="rv-prod">
      <input class="input-field" id="rv-prod" autocomplete="off" maxlength="80" placeholder="Escolha da lista ou digite um novo" value="${_esc(prod?.nome || '')}">
      <div class="rv-prod-lista" hidden></div>
    </div>
    ${pre?.pix ? `<label class="rv-sem-prod"><input type="checkbox" id="rv-sem-prod"><span>Não lembro o produto: só marcar o Pix como ${_esc(f.nome)}, sem mexer no estoque</span></label>` : ''}
    <div class="rd-prod-linha">
      <label><span class="mt-rot2">Quantidade</span><input class="input-field" id="rv-qtd" inputmode="numeric" value="${pre?.qtd || 1}"></label>
      <label><span class="mt-rot2">Valor total</span><input class="input-field" id="rv-valor" inputmode="decimal" placeholder="R$ 0,00" value="${pre?.valor ? Number(pre.valor).toFixed(2).replace('.', ',') : ''}"></label>
    </div>
    <label class="mt-rot2" for="rv-data">Data</label>
    <input class="input-field" id="rv-data" type="date" value="${pre?.data || hoje}">
    <div class="mt-rot2">Cliente</div>
    <div class="mt-chips">${chip('data-c', '', 'Sem cliente', !cli)}${clientes.map(c => chip('data-c', c.id, c.nome, cli === c.id)).join('')}${chip('data-c', '__novo', '＋ Cadastrar cliente', cli === '__novo')}</div>
    <div class="rv-novo-cli" ${cli === '__novo' ? '' : 'hidden'}>
      <input class="input-field" id="rv-cli-nome" maxlength="80" placeholder="Nome" value="${_esc(pre?.cliente_nome || '')}">
      <input class="input-field" id="rv-cli-contato" maxlength="40" inputmode="tel" placeholder="WhatsApp (pra campanha depois)">
    </div>
    <div class="mt-rot2">Recebido em</div>
    <div class="mt-chips">${contas.map(c => chip('data-k', c, c, conta === c)).join('')}</div>
    <div class="rv-pix" hidden></div>
    <div class="rd-prod-linha rv-pago-linha">
      <label><span class="mt-rot2">Já pagou</span><input class="input-field" id="rv-pago" inputmode="decimal" placeholder="R$ 0,00"></label>
      <label class="rv-prox" hidden><span class="mt-rot2">Próxima parte em</span><input class="input-field" id="rv-prox" type="date"></label>
    </div>
    <div class="fi-secao-sub rv-falta" hidden></div>
    <div class="modal-actions"><button class="btn-secondary" data-x type="button">Cancelar</button><button class="btn-primary" data-ok type="button">Registrar venda</button></div></div>`;
  document.body.appendChild(ov);
  const fechar = trapModalBack(() => ov.remove());
  const $ = s => ov.querySelector(s);
  // (12/12, Élton) Já pagou: acompanha o valor (ou o Pix escolhido) até a pessoa mexer; pagou menos → pede a data da próxima parte
  let mexeuPago = false;
  let mpOn = null, pixes = [], pix = pre?.pix || '';
  const brl = n => Number(n || 0).toFixed(2).replace('.', ',');
  const pintarFalta = () => {
    const v = R.dinheiro($('#rv-valor').value) || 0, pg = R.dinheiro($('#rv-pago').value) || 0, falta = Math.round((v - pg) * 100) / 100;
    $('.rv-prox').hidden = !(falta > 0.004);
    $('.rv-falta').hidden = !(falta > 0.004);
    $('.rv-falta').textContent = falta > 0.004 ? `⏳ Falta ${R.reais(falta)}. No dia da próxima parte entra o compromisso "Receber restante da venda", com lembrete.` : '';
  };
  const pagoAuto = (n) => { if (!mexeuPago) { $('#rv-pago').value = n == null ? '' : brl(n); } pintarFalta(); };
  const recalc = () => { if (!mexeuValor && prod?.preco != null) $('#rv-valor').value = (Number(prod.preco) * (Math.round(Number($('#rv-qtd').value)) || 1)).toFixed(2).replace('.', ','); pagoAuto(_pagoSugerido()); };
  const _pagoSugerido = () => {
    if (conta === 'Mercado Pago' && mpOn) { const i = pixes.find(x => x.id === pix); return i ? Math.min(i.valor, R.dinheiro($('#rv-valor').value) ?? i.valor) : 0; }
    return R.dinheiro($('#rv-valor').value);
  };
  if (pre?.cliente_nome && !cli) { const n = R.norm(pre.cliente_nome); const c = clientes.find(x => R.norm(x.nome) === n) || clientes.find(x => R.norm(x.nome).split(' ')[0] === n); if (c) { cli = c.id; ov.querySelectorAll('[data-c]').forEach(x => x.classList.toggle('on', x.dataset.c === c.id)); } }
  if (pre?.cliente_nome && !cli) { cli = '__novo'; $('.rv-novo-cli').hidden = false; ov.querySelectorAll('[data-c]').forEach(x => x.classList.toggle('on', x.dataset.c === '__novo')); }
  recalc();
  const marcar = (attr, b) => ov.querySelectorAll(`[${attr}]`).forEach(x => x.classList.toggle('on', x === b));
  // (12/12, Élton) Produto: caixa de texto com a lista do estoque embaixo; nome novo entra no estoque ao salvar
  const inP = $('#rv-prod'), listaP = $('.rv-prod-lista');
  const pintarProds = (todos = false) => {
    const t = R.norm(inP.value.trim());
    const achados = prods.filter(p => todos || !t || R.norm(p.nome).includes(t));
    const exato = prods.some(p => R.norm(p.nome) === t);
    listaP.innerHTML = achados.map(p => `<button class="rv-prod-it" data-p="${_esc(p.id)}" type="button"><span>${_esc(p.nome)}</span><small>${Number(p.qtd) || 0} em estoque</small></button>`).join('')
      + (t && !exato && !todos ? `<button class="rv-prod-it rv-prod-novo" data-p="" type="button"><span>＋ Novo: ${_esc(inP.value.trim())}</span><small>entra no estoque</small></button>` : '')
      || '<div class="rv-prod-vazio">Digite o nome do produto</div>';
    listaP.hidden = false;
  };
  inP.onfocus = () => { pintarProds(true); inP.select(); };   // ao abrir mostra a lista toda; digitar troca o nome
  inP.oninput = () => { const t = R.norm(inP.value.trim()); prod = prods.find(p => R.norm(p.nome) === t) || null; recalc(); pintarProds(); };
  listaP.addEventListener('pointerdown', e => e.preventDefault());   // não perde o foco antes do toque
  listaP.addEventListener('click', e => {
    const b = e.target.closest('[data-p]'); if (!b) return;
    if (b.dataset.p) { prod = prods.find(p => p.id === b.dataset.p); inP.value = prod.nome; }
    listaP.hidden = true; inP.blur(); recalc();
  });
  inP.onblur = () => setTimeout(() => { listaP.hidden = true; }, 150);
  ov.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { cli = b.dataset.c; marcar('data-c', b); $('.rv-novo-cli').hidden = cli !== '__novo'; if (cli === '__novo') $('#rv-cli-nome').focus(); });
  // (11/12, Élton) Recebido no Mercado Pago: o Pix já aparece sozinho no Controle financeiro. A venda NÃO lança
  // outro ganho (contaria 2×): escolhe o Pix dela e ele fica marcado como dessa loja.
  const MP = await import('./mp-conexao.js');
  const pintarPix = async () => {
    const box = $('.rv-pix');
    if (conta !== 'Mercado Pago') { box.hidden = true; return; }
    if (mpOn == null) mpOn = await MP.mpConectado().catch(() => false);
    if (!mpOn) { box.hidden = true; return; }
    box.hidden = false;
    const data = $('#rv-data').value || hoje, valor = R.dinheiro($('#rv-valor').value);
    try {
      const meses = [...new Set([data.slice(0, 7), hoje.slice(0, 7)])];
      const [movs, dados] = await Promise.all([Promise.all(meses.map(m => MP.lerRecebimentos(m))), MP.lerDadosFin()]);
      const dia = d => new Date(d).getTime() / 864e5, alvo = dia(data + 'T12:00:00');
      pixes = movs.flatMap(j => j.itens || []).filter(i => i.tipo === 'entrada' && i.status === 'approved' && (!dados.marcas[i.id]?.venda || dados.marcas[i.id].venda === 'sem-produto') && (!dados.marcas[i.id]?.fonte || i.id === pre?.pix) && Math.abs(dia(i.data) - alvo) <= 3)
        .sort((a, b) => (Math.abs(a.valor - (valor || 0)) - Math.abs(b.valor - (valor || 0))) || (Math.abs(dia(a.data) - alvo) - Math.abs(dia(b.data) - alvo))).slice(0, 6);
    } catch { pixes = []; }
    if (pix && !pixes.some(i => i.id === pix)) pix = '';
    if (!pix && valor != null) { const iguais = pixes.filter(i => Math.abs(i.valor - valor) < 0.005); if (iguais.length === 1) pix = iguais[0].id; }
    box.innerHTML = `<div class="mt-rot2">Qual Pix é desta venda?</div>
      <div class="fi-secao-sub">Ele já entrou sozinho no Controle financeiro; aqui só fica marcado como da loja, pra não contar 2 vezes.</div>
      <div class="mt-chips">${pixes.map(i => chip('data-pix', i.id, `${R.reais(i.valor)}${i.quem ? ' · ' + i.quem.split(' ')[0] : ''} · ${new Date(i.data).toLocaleDateString('pt-BR').slice(0, 5)}`, pix === i.id)).join('')}${chip('data-pix', '', 'Ainda não caiu', !pix)}</div>`;
    box.querySelectorAll('[data-pix]').forEach(b => b.onclick = () => { pix = b.dataset.pix; box.querySelectorAll('[data-pix]').forEach(x => x.classList.toggle('on', x === b)); pagoAuto(_pagoSugerido()); });
    pagoAuto(_pagoSugerido());
  };
  ov.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { conta = b.dataset.k; marcar('data-k', b); pagoAuto(_pagoSugerido()); pintarPix(); });
  $('#rv-pago').oninput = () => { mexeuPago = true; pintarFalta(); };
  $('#rv-data').onchange = pintarPix;
  pintarPix();
  $('#rv-qtd').oninput = recalc;
  $('#rv-valor').oninput = () => { mexeuValor = true; pagoAuto(_pagoSugerido()); };
  $('#rv-valor').onchange = pintarPix;
  $('[data-x]').onclick = () => fechar();
  ov.addEventListener('click', e => { if (e.target === ov) fechar(); });
  // (12/12, Élton) Venda antiga sem saber o produto: caixinha; o Pix fica como dessa loja, sem baixar o estoque (e a setinha some)
  const semProd = $('#rv-sem-prod');
  if (semProd) semProd.onchange = () => { $('.rv-prod').hidden = semProd.checked; $('[data-ok]').textContent = semProd.checked ? 'Marcar o Pix' : 'Registrar venda'; };
  $('[data-ok]').onclick = async () => {
    if (semProd?.checked) {
      try {
        await MP.salvarMarca(pix || pre.pix, { fonte: `${f.icone || '💼'} ${f.nome}`, venda: 'sem-produto' });
        fechar(); window.dispatchEvent(new Event('falcon:fin-mudou'));
        showToast(`Marcado como ${f.nome} ✓ (o estoque não mudou)`, 'success');
      } catch (e) { showToast(e.message, 'error'); }
      return;
    }
    const nomeNovo = inP.value.trim();
    if (!prod && !nomeNovo) return showToast('Escolha ou digite o produto', 'error');
    const qtd = Math.max(1, Math.round(Number($('#rv-qtd').value) || 1)), valor = R.dinheiro($('#rv-valor').value), data = $('#rv-data').value || hoje;
    if (valor == null) return showToast('Coloque o valor da venda', 'error');
    // Produto novo: entra no estoque com a quantidade vendida (depois da venda fica 0) e o preço desta venda
    if (!prod) {
      try { prod = await R.salvarProduto({ fonte_id: f.id, nome: nomeNovo, preco: Math.round(valor / qtd * 100) / 100, custo: null, qtd }); prods.push(prod); }
      catch (e) { return showToast(e.message, 'error'); }
    }
    const bt = $('[data-ok]'); bt.disabled = true;
    let tx = null;
    try {
      let cliente = cli && cli !== '__novo' ? clientes.find(c => c.id === cli) : null;
      if (cli === '__novo') {
        const nome = $('#rv-cli-nome').value.trim(); if (!nome) { bt.disabled = false; return showToast('Coloque o nome do cliente', 'error'); }
        cliente = await R.criarCliente(f.id, { nome, contato: $('#rv-cli-contato').value });
        _clientes.push(cliente);
      }
      const viaMp = conta === 'Mercado Pago' && mpOn;
      // Quanto entrou agora (no Mercado Pago sem o Pix escolhido = nada ainda)
      const pago = viaMp && !pix ? 0 : Math.min(valor, R.dinheiro($('#rv-pago').value) ?? valor);
      const falta = Math.round((valor - pago) * 100) / 100, prox = $('#rv-prox').value;
      if (falta > 0.004 && !prox) { bt.disabled = false; return showToast('Diga o dia da próxima parte', 'error'); }
      // O dinheiro entra como ganho dessa renda no Controle financeiro (no Mercado Pago ele já entrou sozinho)
      if (!viaMp && pago > 0) tx = await T.salvarTransacao({ tipo: 'ganho', descricao: `Venda: ${qtd > 1 ? qtd + '× ' : ''}${prod.nome}${falta > 0.004 ? ' (1ª parte)' : ''}`.slice(0, 120), valor: pago, data, conta,
        categoria: `${f.icone || '💼'} ${f.nome}`, detalhe: cliente ? `Cliente: ${cliente.nome}` : null });
      const parcial = falta > 0.004 ? {
        pagamentos: pago > 0 ? [{ valor: pago, data, conta, ...(tx?.id ? { tx: tx.id } : {}), ...(viaMp && pix ? { pix } : {}) }] : [],
        proximo_em: prox,
        lembrete: await _lembreteVenda({ produto: prod.nome, qtd }, falta, prox, f, cliente?.nome).catch(() => null),
      } : {};
      const venda = await R.registrarVenda({ fonte_id: f.id, produto_id: prod.id, produto: prod.nome, qtd, valor, custo: prod.custo, cliente_id: cliente?.id, transacao_id: tx?.id, data, ...parcial })
        .catch(async e => { if (parcial.lembrete) await _tirarLembrete(parcial.lembrete); throw e; });
      // sob encomenda (vendeu mais do que tinha): o estoque para no 0, não fica negativo
      await R.salvarProduto({ ...prod, qtd: Math.max(0, (Number(prod.qtd) || 0) - qtd) });
      if (viaMp && pix) await MP.salvarMarca(pix, { fonte: `${f.icone || '💼'} ${f.nome}`, venda: venda?.id || '' }).catch(() => {});
      localStorage.setItem('falcon_cf_conta_ganho', conta);
      fechar(); aoSalvar(); _repintar();
      if (viaMp && pix) window.dispatchEvent(new Event('falcon:fin-mudou'));   // o Controle financeiro aberto atrás atualiza
      showToast(falta > 0.004 ? `Venda registrada ✓ Falta ${R.reais(falta)}, lembrete em ${R.dataBR(prox)}` : viaMp && !pix ? 'Venda registrada ✓ Quando o Pix cair, marca ele no Controle financeiro como dessa loja' : 'Venda registrada ✓', 'success');
    } catch (e) {
      if (tx?.id) await T.apagarTransacao(tx.id).catch(() => {});   // a venda não entrou: tira o ganho também
      bt.disabled = false; showToast(e.message, 'error');
    }
  };
}
