// ═══════════════════════════════════════════════════════════════
// anuncios.js — 📣 Campanhas: todos os anúncios num lugar só (Élton, 05 e 06/12/2026)
// ─── ÍNDICE ──────────────────────────────────────────────────
// BLOCO 1: SERVIDOR (Edge Function "anuncios")
// BLOCO 2: CONTAS (totais, contatos, leitura em palavras simples)
// BLOCO 3: INÍCIO (cards Minhas campanhas · Mentorados) E A LISTA DE CADA UM (filtros e totais)
// BLOCO 4: UMA CAMPANHA (números, onde apareceu, de quem é, fases)
// BLOCO 5: CONTAS CONECTADAS (Meta: uma por portfólio · Google)
// ─────────────────────────────────────────────────────────────
// Quem roda anúncio pra cliente conecta as contas uma vez e diz de quem é cada
// campanha; a cliente vê SÓ as dela no Falcon dela (o servidor é quem filtra).
// Por enquanto SÓ LÊ. Criar anúncio vem depois (sempre com o valor na tela e
// "Confirmar"; a cobrança é no cartão da pessoa na Meta/Google).
// ═══════════════════════════════════════════════════════════════
import { supabase } from './config-supabase.js';
import { showToast, confirmModal } from './aviso-tela.js';
import { trapModalBack } from './modal-voltar.js';

const FN_URL = 'https://snbxaudykjpqqgocgaoz.supabase.co/functions/v1/anuncios';

// === BLOCO 1: SERVIDOR ===
async function _chamar(acao, body = {}) {
  const { data: s } = await supabase.auth.getSession();
  const jwt = s?.session?.access_token;
  if (!jwt) throw new Error('Sessão expirada');
  const r = await fetch(FN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${jwt}` },
    body: JSON.stringify({ acao, ...body }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.ok === false) throw new Error(j.erro || 'Não deu pra falar com o servidor');
  return j;
}

// Vai pro Google/Meta autorizar; a volta cai em /?anuncios=ok (tela-inicio reabre aqui)
export async function conectarAnuncios(provedor) {
  const j = await _chamar('iniciar', { provedor });
  if (!j.url) throw new Error(j.erro || 'Não deu pra iniciar a conexão');
  location.href = j.url;
}

// === BLOCO 2: CONTAS ===
const _esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const _din = (n, moeda = 'BRL') => { try { return (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: moeda || 'BRL' }); } catch { return `${moeda} ${Number(n || 0).toFixed(2)}`; } };
const _num = n => (Number(n) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 });
const _pl = (n, um, varios) => `${_num(n)} ${Math.round(n) === 1 ? um : varios}`;
const SVG_VOLTAR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M11 19l-7-7 7-7"/></svg>';

const REDES = { meta: { nome: 'Meta', ic: '📘' }, google: { nome: 'Google', ic: '🔎' } };
const PERIODOS = [['hoje', 'Hoje'], ['7d', '7 dias'], ['mes', 'Este mês'], ['mes_passado', 'Mês passado']];
const PLATAFORMAS = {
  instagram: '📸 Instagram', facebook: '📘 Facebook', whatsapp: '🟢 WhatsApp',
  messenger: '💬 Messenger', threads: '🧵 Threads', audience_network: '🌐 Outros apps e sites',
};

export const contatosDe = x => (x.conversas || 0) + (x.cadastros || 0) + (x.conversoes || 0);

// Soma as campanhas em real (conta em outra moeda aparece na lista, mas não entra na soma)
export function somarCampanhas(lista = []) {
  const l = lista.filter(x => (x.moeda || 'BRL') === 'BRL'), s = f => l.reduce((t, x) => t + (Number(f(x)) || 0), 0);
  const gasto = s(x => x.gasto), contatos = s(contatosDe);
  return { gasto, impressoes: s(x => x.impressoes), cliques: s(x => x.cliques), contatos, custoContato: contatos ? gasto / contatos : null, foraDaSoma: lista.length - l.length };
}

// O número traduzido: o que aconteceu, sem termo técnico
export function leituraSimples(x) {
  const c = contatosDe(x);
  if (!x.gasto && !x.impressoes) return 'Essa campanha não rodou nesse período.';
  if (c) return `${_pl(c, 'pessoa entrou', 'pessoas entraram')} em contato. Cada contato custou <b>${_din(x.gasto / c, x.moeda)}</b>.`;
  if (x.cliques) return `${_pl(x.cliques, 'pessoa clicou', 'pessoas clicaram')}, mas a rede de anúncios ainda não contou nenhum contato.`;
  return 'O anúncio apareceu, mas ninguém clicou ainda.';
}

// "De quem é": o cliente, ou o negócio da pessoa
const _donoKey = x => x.agencia ? '' : x.dono?.cliente_id ? `c:${x.dono.cliente_id}` : x.dono?.fonte_id ? `f:${x.dono.fonte_id}` : 'nada';
const _donoNome = x => x.dono?.cliente ? `👤 ${x.dono.cliente}` : x.dono?.fonte || '';

// === BLOCO 3: INÍCIO E LISTA ===
let _ov = null, _ls = null, _d = null, _teve = false, _periodo = 'mes', _rede = '', _grupo = 'minhas', _dono = '';
// Separa o que é da própria pessoa do que ela cuida pros mentorados (Élton, 06/12: dois cards)
const GRUPOS = { minhas: { ic: '🙋', nome: 'Minhas campanhas' }, ment: { ic: '🎓', nome: 'Mentorados' } };
const _grupoDe = x => !x.agencia && x.dono?.cliente_id ? 'ment' : 'minhas';
// (08/12, Élton) Cada negócio tem as suas Campanhas. _fonte = { id, nome, icone, tipo, padrao } do negócio aberto.
// A campanha que o mentor cuida (agencia) é da Agenda da pessoa: entra no Atendimentos principal dela.
let _fonte = null;
const _doNegocio = x => x.agencia ? !!(_fonte.tipo === 'atendimentos' && _fonte.padrao) : x.dono?.fonte_id === _fonte.id;
const _semNegocio = x => !x.agencia && !x.dono?.cliente_id && !x.dono?.fonte_id;

function _tela(id, titulo, aoFechar) {
  const ov = document.createElement('div');
  ov.className = 'modal-overlay anu-tela'; ov.id = id;
  ov.innerHTML = `<div class="modal ag-modal"><div class="ag-corpo">
    <div class="ag-header">
      <button class="fr-voltar" data-anu-voltar type="button" aria-label="Voltar">${SVG_VOLTAR}</button>
      <div class="ag-title">${titulo}</div>
    </div>
    <div class="ag-scroll"></div>
  </div></div>`;
  document.body.appendChild(ov);
  trapModalBack(() => { ov.remove(); aoFechar?.(); });
  ov.querySelector('[data-anu-voltar]').addEventListener('click', () => history.back());
  return ov;
}

export async function abrirAnuncios() {
  if (document.getElementById('anu-ov')) return;
  _d = null; _teve = false; _periodo = 'mes'; _fonte = null;
  _ov = _tela('anu-ov', '📣 Campanhas', () => { _ov = null; });
  _ov.querySelector('.ag-scroll').addEventListener('click', _clique);
  await _carregar();
}

// 📣 Campanhas de UM negócio (abre de dentro dele)
export async function abrirCampanhasDoNegocio(fonte) {
  if (!fonte?.id || document.getElementById('anu-ls')) return;
  _d = null; _teve = false; _periodo = 'mes'; _fonte = fonte; _grupo = 'minhas'; _rede = ''; _dono = '';
  _ls = _tela('anu-ls', `📣 Campanhas · ${_esc(fonte.nome)}`, () => { _ls = null; _fonte = null; });
  _ls.querySelector('.ag-scroll').addEventListener('click', _clique);
  await _carregar();
}

// (10/12, Élton) 📣 a campanha de UM cliente (abre pelo menu do cliente em Fontes de renda). Cada cliente tem a sua:
// uma por canal (Google, Instagram, Facebook…): se só tem uma, já abre ela; se tem mais, mostra a lista só dele com o filtro de canal.
export async function abrirCampanhasDoCliente(c) {
  if (!c?.id || document.getElementById('anu-ls')) return;
  _d = null; _teve = false; _periodo = 'mes'; _fonte = null; _grupo = 'ment'; _rede = ''; _dono = `c:${c.id}`;
  _ls = _tela('anu-ls', `📣 Campanhas · ${_esc(c.nome || '')}`, () => { _ls = null; _dono = ''; _cliente = null; });
  _ls.querySelector('.ag-scroll').addEventListener('click', _clique);
  _cliente = c;
  await _carregar();
}
let _cliente = null;   // (10/12) cliente aberto: em cima da lista vai o 📄 Relatório geral; cada campanha tem o seu

function _abrirLista(grupo) {
  _grupo = grupo; _rede = ''; _dono = '';
  _ls = _tela('anu-ls', `${GRUPOS[grupo].ic} ${GRUPOS[grupo].nome}`, () => { _ls = null; });
  _ls.querySelector('.ag-scroll').addEventListener('click', _clique);
  _pintarLista();
}

async function _carregar() {
  const alvo = (_ls || _ov)?.querySelector('.ag-scroll'); if (!alvo) return;
  const pedido = _periodo, chips = _ls ? _chipsPeriodo() : '';
  alvo.innerHTML = `${chips}<div class="ag-load">Buscando suas campanhas…</div>`;
  try {
    const d = await _chamar('geral', { periodo: pedido });
    if (pedido !== _periodo || !alvo.isConnected) return;   // trocou no meio ou fechou
    _d = d; _teve = _teve || !!d.campanhas?.length; _pintar();
  } catch (e) {
    if (pedido === _periodo && alvo.isConnected) alvo.innerHTML = `${chips}<div class="ag-erro">Não deu pra buscar suas campanhas.<br><small>${_esc(e.message)}</small></div>`;
  }
}
const _pintar = () => { _pintarInicio(); _pintarLista(); };

const _chip = (attr, txt, on) => `<button type="button" class="camp-fchip${on ? ' sel' : ''}" ${attr}>${txt}</button>`;
const _chipsPeriodo = () => `<div class="camp-fchips">${PERIODOS.map(([k, t]) => _chip(`data-per="${k}"`, t, k === _periodo)).join('')}</div>`;

const _hub = (attr, ic, t, sub) => `<button class="fr-hubcard" ${attr} type="button"><span class="fr-hub-ic">${ic}</span><span class="fr-hub-tx"><b>${t}</b><small>${sub}</small></span></button>`;

function _pintarInicio() {
  const alvo = _ov?.querySelector('.ag-scroll'); if (!alvo || !_d) return;
  const todas = _d.campanhas || [], conex = _d.conexoes || [], caiu = conex.filter(c => c.venceu);
  const quando = (PERIODOS.find(p => p[0] === _periodo)?.[1] || '').toLowerCase();
  const card = g => {
    const l = todas.filter(x => _grupoDe(x) === g), t = somarCampanhas(l), pessoas = new Set(l.map(_donoKey)).size;
    const sub = l.length ? `${_pl(l.length, 'campanha', 'campanhas')}${g === 'ment' ? ` de ${_pl(pessoas, 'mentorado', 'mentorados')}` : ''}<br>${_din(t.gasto)} · ${_pl(t.contatos, 'contato', 'contatos')} · ${quando}`
      : g === 'ment' ? 'As campanhas que você cuida pra outra pessoa' : 'Os anúncios dos seus negócios';
    return _hub(`data-lista="${g}"`, GRUPOS[g].ic, GRUPOS[g].nome, sub);
  };
  const contas = conex.filter(c => !c.venceu).reduce((s, c) => s + (c.contas || []).length, 0);
  alvo.innerHTML = `
    ${caiu.length ? `<button class="anu-aviso" data-contas type="button">⏳ ${caiu.length === 1 ? `A conexão com ${caiu[0].provedor === 'meta' ? 'a Meta' : 'o Google'} caiu` : `${caiu.length} conexões caíram`}. Toque pra conectar de novo.</button>` : ''}
    ${!conex.length && !todas.length && !_teve ? _introHtml() : ''}
    ${card('minhas')}${card('ment')}
    ${_hub('data-origem', '🧭', 'De onde vieram suas clientes', 'Da página até quem pagou, e o que mudou na campanha')}
    ${_hub('data-contas', '🔌', 'Contas conectadas', contas ? _pl(contas, 'conta de anúncio', 'contas de anúncio') : 'Conecte a Meta e o Google')}`;
}

function _pintarLista() {
  const alvo = _ls?.querySelector('.ag-scroll'); if (!alvo || !_d) return;
  const todas = _d.campanhas || [], doGrupo = todas.filter(x => _fonte ? _doNegocio(x) : _grupoDe(x) === _grupo);
  const soltas = _fonte ? todas.filter(_semNegocio) : [], semConta = _fonte && !(_d.conexoes || []).length && !todas.length && !_teve;
  const redes = [...new Set(doGrupo.map(x => x.provedor))];
  const donos = new Map(doGrupo.filter(x => x.dono).map(x => [_donoKey(x), _donoNome(x)]));
  const verDonos = !_fonte && (donos.size > 1 || (donos.size && doGrupo.some(x => !x.dono)));
  if (_rede && !redes.includes(_rede)) _rede = '';
  if (_dono && !donos.has(_dono)) _dono = '';
  const lista = doGrupo.filter(x => (!_rede || x.provedor === _rede) && (!_dono || _donoKey(x) === _dono)), t = somarCampanhas(lista);
  alvo.innerHTML = semConta ? _introHtml() : `
    ${_cliente?.jornada?.auto?.slug ? _hub('data-rel-geral', '📄', 'Relatório geral', 'Todas as campanhas juntas, pra mandar no WhatsApp') + '<small class="mp-nota">Cada campanha abaixo tem o relatório dela.</small>' : ''}
    ${(_d.falhas || []).map(f => `<div class="anu-aviso">⚠️ Não deu pra ler a conta <b>${_esc(f.conta)}</b> agora.</div>`).join('')}
    ${_chipsPeriodo()}
    ${verDonos ? `<div class="camp-fchips">${_chip('data-dono=""', _grupo === 'ment' ? 'Todos' : 'Todas', !_dono)}${[...donos].map(([k, n]) => _chip(`data-dono="${_esc(k)}"`, _esc(n), _dono === k)).join('')}</div>` : ''}
    ${redes.length > 1 ? `<div class="camp-fchips">${_chip('data-rede=""', 'Meta e Google', !_rede)}${redes.map(r => _chip(`data-rede="${r}"`, `${REDES[r].ic} ${REDES[r].nome}`, _rede === r)).join('')}</div>` : ''}
    ${lista.length ? `<div class="mp-res">
      ${lista.length > 1 ? `<div class="mp-res-tit">Somando ${lista.length} campanhas</div>` : ''}
      ${_numeros({ ...t, alcance: null })}
      ${t.custoContato ? `<small class="mp-nota">Cada contato custou <b>${_din(t.custoContato)}</b>.</small>` : ''}
      ${t.foraDaSoma ? `<small class="mp-nota">${_pl(t.foraDaSoma, 'campanha em outra moeda ficou', 'campanhas em outra moeda ficaram')} fora da soma.</small>` : ''}
    </div>
    <div class="anu-lista">${lista.map(x => _cardHtml(x, todas.indexOf(x))).join('')}</div>`
    : `<div class="ag-vazio">${_fonte ? 'Nenhuma campanha desse negócio nesse período.' : 'Nenhuma campanha rodou nesse período.'}${_grupo === 'ment' ? '<br><small>Pra uma campanha aparecer aqui, abra ela em Minhas campanhas e toque em "De quem é essa campanha".</small>' : ''}</div>`}
    ${soltas.length ? `<div class="mp-cofre-grupo">📌 Ainda sem negócio</div>
      <small class="mp-nota">Abra a campanha e toque em "De quem é essa campanha" pra ela ficar no negócio certo.</small>
      <div class="anu-lista">${soltas.map(x => _cardHtml(x, todas.indexOf(x))).join('')}</div>` : ''}
    ${_fonte?.tipo === 'atendimentos' ? _hub('data-origem', '🧭', 'De onde vieram suas clientes', 'Da página até quem pagou, e o que mudou na campanha') : ''}`;
}

function _cardHtml(x, i) {
  const c = contatosDe(x), dono = _donoNome(x);
  return `<button class="anu-conta anu-card" data-camp="${i}" type="button">
      <span class="anu-card-t"><b>${_esc(x.nome)}</b><strong>${_din(x.gasto, x.moeda)}</strong></span>
      <small>${x.impressoes ? `${_pl(x.cliques, 'clique', 'cliques')} · ${_pl(c, 'contato', 'contatos')}` : 'Não rodou nesse período'}</small>
      <span class="anu-tags"><i>${REDES[x.provedor].ic} ${REDES[x.provedor].nome}</i>${x.ativa === true ? '<i class="anu-lig">● Ligada</i>' : x.ativa === false ? '<i>Pausada</i>' : ''}${dono ? `<i>${_esc(dono)}</i>` : ''}</span>
    </button>`;
}

// Os números que importam (alcance só existe campanha a campanha: somar contaria a mesma pessoa 2 vezes)
function _numeros(x) {
  const pessoas = x.alcance != null;
  return `<div class="rx-nums anu-nums">
      <div><small>💸 Investido</small><b>${_din(x.gasto, x.moeda)}</b></div>
      <div><small>${pessoas ? '👀 Pessoas que viram' : '👀 Vezes que apareceu'}</small><b>${_num(pessoas ? x.alcance : x.impressoes)}</b></div>
      <div><small>👆 Cliques</small><b>${_num(x.cliques)}</b></div>
      <div><small>💬 Contatos</small><b>${_num(x.contatos ?? contatosDe(x))}</b></div>
    </div>`;
}

function _introHtml() {
  return `<div class="mp-intro">
      <div class="mp-intro-tit">Seus anúncios aqui dentro</div>
      <p>Conecte a Meta (Facebook, Instagram e WhatsApp) ou o Google e veja quanto você investiu e quantos contatos chegaram em cada campanha.</p>
      <button class="btn-primary mp-btn" data-contas type="button">🔌 Conectar uma conta</button>
    </div>`;
}

async function _clique(e) {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.per) { if (b.dataset.per !== _periodo) { _periodo = b.dataset.per; _carregar(); } return; }
  if ('rede' in b.dataset) { _rede = b.dataset.rede; _pintarLista(); return; }
  if (b.dataset.lista) return _abrirLista(b.dataset.lista);
  if ('dono' in b.dataset) { _dono = b.dataset.dono; _pintarLista(); return; }
  if ('relGeral' in b.dataset) return (await import('./cliente-relatorio.js?v=10')).abrirRelatorioSimples(_cliente, { geral: true });
  if ('contas' in b.dataset) return _abrirContas();
  if ('camp' in b.dataset) return _abrirCampanha(_d.campanhas[+b.dataset.camp]);
  if ('origem' in b.dataset) {
    b.disabled = true;
    try { await (await import('./agenda-ui.js')).abrirOrigemClientes(); } catch (er) { showToast('Não deu pra abrir: ' + er.message, 'error'); }
    b.disabled = false;
  }
}

// === BLOCO 4: UMA CAMPANHA ===
function _abrirCampanha(x) {
  if (!x) return;
  const ov = _tela('anu-det', `${REDES[x.provedor].ic} Campanha`), alvo = ov.querySelector('.ag-scroll');
  const pintar = () => {
    const slug = x.provedor === 'google' ? (x.agencia ? x.slug : x.dono?.slug) : '';
    alvo.innerHTML = `
      <div class="mp-res">
        <div class="mp-res-tit">${_esc(x.nome)}</div>
        <small class="mp-nota mp-nota-top">${[PERIODOS.find(p => p[0] === _periodo)?.[1], x.ativa === true ? 'ligada agora' : x.ativa === false ? 'pausada' : '', _esc(x.conta_nome || '')].filter(Boolean).join(' · ')}</small>
        ${_numeros(x)}
        <div class="cf-leitura anu-leitura">💡 ${leituraSimples(x)}</div>
        ${x.conversas || x.cadastros ? `<small class="mp-nota">${[x.conversas && `💬 ${_pl(x.conversas, 'conversa', 'conversas')} no WhatsApp, Direct ou Messenger`, x.cadastros && `📝 ${_pl(x.cadastros, 'cadastro', 'cadastros')}`].filter(Boolean).join(' · ')}</small>` : ''}
        ${x.ate ? `<small class="mp-nota">O Google manda os números 1 vez por dia (por enquanto até ${x.ate.split('-').reverse().slice(0, 2).join('/')}).</small>` : ''}
        ${_ondeHtml(x)}
      </div>
      ${x.agencia ? '' : `<button class="fr-hubcard" data-dono-mudar type="button"><span class="fr-hub-ic">👤</span><span class="fr-hub-tx"><b>De quem é essa campanha</b><small>${x.dono ? `${_esc(_donoNome(x))}${x.dono.visivel ? ' · aparece no Falcon dessa pessoa' : ''}` : 'Toque pra escolher o mentorado ou o negócio'}</small></span></button>`}
      ${slug && !x.agencia ? '<div id="anu-saldo"></div>' : ''}
      <div id="anu-fases"></div><div id="anu-mentor"></div><div id="anu-textos"></div>`;
    alvo.querySelector('[data-dono-mudar]')?.addEventListener('click', () => _escolherDono(x, pintar));
    // textos e bloqueios: só de conta do Google conectada por quem está vendo
    if (x.provedor === 'google' && !x.agencia && /^\d+$/.test(x.conta_id)) import('./campanha-textos.js?v=1').then(m => m.desenharTextos(alvo.querySelector('#anu-textos'), x, _chamar)).catch(() => {});
    // (06/12) o mentor vê aqui o que antes só aparecia na conta do mentorado
    if (slug && !x.agencia) import('./campanha-mentor.js?v=1').then(m => m.desenharMentor(alvo.querySelector('#anu-mentor'), { slug, campanha: x.nome })).catch(() => {});
    if (slug && !x.agencia) _desenharSaldo(alvo.querySelector('#anu-saldo'), slug);
    if (slug) import('./campanha-fases.js?v=20261212a').then(m => m.desenharCampanha(alvo.querySelector('#anu-fases'), slug, { titulo: '🧭 Do anúncio até quem pagou', relatorio: x.agencia ? null : () => _abrirRelatorio(slug) })).catch(() => {});
  };
  pintar();
}

// (12/12, Élton) 💳 SALDO NO GOOGLE — o Google não informa saldo de conta pré-paga pra outros sistemas,
// mas fecha a conta: saldo = tudo que a cliente pagou (recargas, guardadas em jornada.auto.recargas
// do cliente em Fontes de renda) − tudo que o anúncio gastou (anuncios_dia, puxado todo dia).
const _FIM_PADRAO = '2026-12-31';
async function _desenharSaldo(box, slug) {
  if (!box) return;
  box.innerHTML = '<div class="anu-saldo"><small class="mp-nota">Calculando o saldo…</small></div>';
  let c, g;
  try {
    const R = await import('./renda.js');
    c = (await R.lerClientes()).find(k => k.jornada?.auto?.slug === slug);
    if (!c) { box.innerHTML = ''; return; }
    g = await (await import('./campanha-fases.js?v=20261212a')).gastoGoogle(slug);
  } catch { box.innerHTML = ''; return; }
  const rec = [...(c.jornada.auto.recargas || [])].sort((a, b) => String(a.data).localeCompare(String(b.data)));
  const pago = rec.reduce((s, r) => s + (+r.valor || 0), 0), saldo = pago - g.total;
  const fim = c.jornada.auto.fim || _FIM_PADRAO, hoje = new Date().toISOString().slice(0, 10);
  const dias = g.media > 0 ? saldo / g.media : null;
  const ateData = dias != null ? (() => { const d = new Date(); d.setDate(d.getDate() + Math.floor(Math.max(0, dias))); return d.toISOString().slice(0, 10); })() : null;
  const diasAteFim = Math.max(0, Math.round((new Date(fim + 'T12:00:00') - new Date(hoje + 'T12:00:00')) / 864e5) + 1);
  const falta = Math.max(0, Math.ceil((diasAteFim * g.media - saldo) / 10) * 10);
  const alerta = saldo <= 0 || (dias != null && dias < 5);
  const br = d => String(d || '').split('-').reverse().slice(0, 2).join('/');
  box.innerHTML = `<div class="anu-saldo${alerta ? ' alerta' : ''}">
      <div class="anu-saldo-l"><span>💳 Saldo no Google</span><b>${_din(Math.max(0, saldo))}</b></div>
      <small>${saldo <= 0 ? '⚠️ O saldo acabou: os anúncios param até ela recarregar.' : dias != null ? `Dá até ~<b>${br(ateData)}</b> (gasta uns ${_din(g.media)} por dia)` : 'Sem gasto nos últimos 7 dias.'}</small>
      ${falta > 0 && fim >= hoje ? `<small>${alerta ? '👉 ' : ''}Pra ir até ${br(fim)}, falta colocar uns <b>${_din(falta)}</b>.</small>` : ''}
      <small class="anu-saldo-pe">Pago ${_din(pago)} − gasto ${_din(g.total)}${g.ate ? ` (gasto até ${br(g.ate)})` : ''}</small>
      <button class="fi-btn" data-recarga type="button">＋ Registrar recarga</button>
      ${rec.length ? `<details class="anu-saldo-hist"><summary>Recargas (${rec.length})</summary>${rec.map(r => `<div>${br(r.data)}/${String(r.data).slice(0, 4)} · ${_din(r.valor)}</div>`).join('')}</details>` : ''}
    </div>`;
  box.querySelector('[data-recarga]').onclick = () => _registrarRecarga(c, () => _desenharSaldo(box, slug));
}
function _registrarRecarga(c, depois) {
  const ov = document.createElement('div'); ov.className = 'modal-overlay';
  ov.innerHTML = `<div class="modal"><div class="modal-title">💳 Recarga no Google</div>
    <label class="input-field"><div class="input-field-label">Valor (R$)</div><input id="rc-valor" inputmode="decimal" placeholder="Ex: 300"></label>
    <label class="input-field"><div class="input-field-label">Data do pagamento</div><input id="rc-data" type="date" value="${new Date().toISOString().slice(0, 10)}"></label>
    <div class="modal-actions"><button class="btn-secondary" data-x type="button">Cancelar</button><button class="btn-primary" data-ok type="button">Salvar</button></div></div>`;
  document.body.appendChild(ov);
  const fechar = trapModalBack(() => ov.remove());
  ov.querySelector('[data-x]').onclick = () => fechar();
  ov.querySelector('[data-ok]').onclick = async () => {
    const valor = Number(String(ov.querySelector('#rc-valor').value).replace(/\./g, '').replace(',', '.')), data = ov.querySelector('#rc-data').value;
    if (!(valor > 0) || !data) return showToast('Coloque o valor e a data', 'info');
    const jornada = { ...c.jornada, auto: { ...c.jornada.auto, recargas: [...(c.jornada.auto.recargas || []), { data, valor }] } };
    try { await (await import('./renda.js')).mudarCliente(c.id, { jornada }); c.jornada = jornada; fechar(); showToast('Recarga registrada ✓', 'success'); depois(); }
    catch (e) { showToast('Não consegui salvar: ' + e.message, 'error'); }
  };
}

// (10/12) 📄 Gerar relatório: abre a folha do cliente (Fontes de renda) ligada a essa agenda — tem o botão 📄 PDF
async function _abrirRelatorio(slug) {
  try {
    const R = await import('./renda.js');
    const c = (await R.lerClientes()).find(k => k.jornada?.auto?.slug === slug);
    if (!c) { showToast('Essa campanha ainda não está ligada a um cliente em Fontes de renda', 'error'); return; }
    (await import('./cliente-relatorio.js?v=10')).abrirRelatorioSimples(c);
  } catch (e) { showToast('Não consegui abrir o relatório', 'error'); }
}

// 📍 Onde o anúncio apareceu (só Meta), com barrinha do gasto
function _ondeHtml(x) {
  const lista = [...(x.onde || [])].sort((a, b) => b.gasto - a.gasto);
  if (!lista.length) return '';
  const topo = lista[0].gasto || 1;
  return `<div class="anu-onde"><div class="mp-cofre-grupo">📍 Onde apareceu</div>
      ${lista.map(o => { const c = contatosDe(o); return `<div class="anu-onde-l">
        <div class="anu-onde-t"><span>${_esc(PLATAFORMAS[o.plataforma] || o.plataforma)}</span><b>${_din(o.gasto, x.moeda)}</b></div>
        <div class="camp-fl-barra"><i style="width:${Math.round(o.gasto / topo * 100)}%"></i></div>
        ${c ? `<small>${_pl(c, 'contato', 'contatos')}${o.gasto ? ` · ${_din(o.gasto / c, x.moeda)} cada` : ''}</small>` : ''}
      </div>`; }).join('')}</div>`;
}

async function _escolherDono(x, aoMudar) {
  let fontes, clientes;
  try { const R = await import('./renda.js'); [fontes, clientes] = await Promise.all([R.lerFontes(), R.lerClientes()]); }
  catch (e) { showToast(e.message, 'error'); return; }
  const atual = x.dono ? _donoKey(x) : '', deConta = x.conta_id !== 'script';
  const op = (v, t) => `<button class="mt-chip${v === atual ? ' on' : ''}" data-v="${v}" type="button">${_esc(t)}</button>`;
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.style.zIndex = '9500';
  ov.innerHTML = `<div class="modal mt-perm-modal"><div class="modal-title">👤 De quem é essa campanha</div>
    <div class="fi-secao-sub">${_esc(x.nome)}</div>
    ${clientes.length ? `<div class="mt-rot2">Mentorado</div><div class="mt-chips">${clientes.map(c => op(`c:${c.id}`, c.nome)).join('')}</div>` : ''}
    <div class="mt-rot2">Negócio seu</div><div class="mt-chips">${fontes.filter(f => f.tipo !== 'grupo').map(f => op(`f:${f.id}`, `${f.icone} ${f.nome}`)).join('')}</div>
    ${deConta ? `<label class="anu-toda"><input type="checkbox" id="anu-toda"${x.dono?.modo === 'conta' ? ' checked' : ''}> <span>Vale pra <b>todas</b> as campanhas da conta ${_esc(x.conta_nome)}</span></label>` : ''}
    ${x.dono && x.dono.modo !== 'nome' ? `<button class="mt-apagar" data-tirar type="button">${x.dono.cliente_id ? 'Tirar mentorado' : 'Tirar negócio'}</button>` : ''}
    <div class="modal-actions"><button class="btn-secondary" data-x type="button">Cancelar</button><button class="btn-primary" data-ok type="button">Salvar</button></div></div>`;
  document.body.appendChild(ov);
  const fechar = trapModalBack(() => ov.remove());
  let v = atual;
  ov.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { v = b.dataset.v; ov.querySelectorAll('[data-v]').forEach(k => k.classList.toggle('on', k === b)); });
  ov.querySelector('[data-x]').onclick = () => fechar();
  ov.addEventListener('click', e => { if (e.target === ov) fechar(); });
  const salvar = async (valor, toda, botao) => {
    botao.disabled = true;
    try {
      await _chamar('dono', { provedor: x.provedor, conta_id: x.conta_id, campanha_id: toda ? '' : x.id,
        cliente_id: valor.startsWith('c:') ? valor.slice(2) : null, fonte_id: valor.startsWith('f:') ? valor.slice(2) : null });
      const d = await _chamar('geral', { periodo: _periodo });   // o servidor diz quem ficou com o quê
      _d = d; Object.assign(x, d.campanhas.find(k => k.provedor === x.provedor && k.conta_id === x.conta_id && k.id === x.id) || {});
      fechar(); aoMudar(); _pintar(); showToast('✅ Salvo', 'success');
    } catch (e) { showToast(e.message, 'error'); botao.disabled = false; }
  };
  ov.querySelector('[data-ok]').onclick = e => { if (!v || v === 'nada') { showToast('Escolha um mentorado ou um negócio', 'info'); return; } salvar(v, !!ov.querySelector('#anu-toda')?.checked, e.currentTarget); };
  ov.querySelector('[data-tirar]')?.addEventListener('click', e => salvar('', x.dono.modo === 'conta', e.currentTarget));
}

// === BLOCO 5: CONTAS CONECTADAS ===
function _abrirContas() {
  const ov = _tela('anu-con', '🔌 Contas conectadas'), alvo = ov.querySelector('.ag-scroll');
  const pintar = () => {
    const bloco = p => {
      const l = (_d?.conexoes || []).filter(c => c.provedor === p), da = p === 'meta' ? 'da Meta' : 'do Google';
      const pronta = p === 'google' || _d?.meta_pronta;
      return `<div class="anu-conta">
        <div class="mp-res-tit">${REDES[p].ic} ${p === 'meta' ? 'Meta <small>(Facebook, Instagram e WhatsApp)</small>' : 'Google <small>(Pesquisa, YouTube e Maps)</small>'}</div>
        ${l.map(c => `<div class="mp-cofre anu-cx">
          <div class="mp-item-tx"><b>${_esc(c.nome || (p === 'meta' ? 'Facebook' : 'Google Ads'))}</b>
            <small>${c.venceu ? '⏳ Caiu. Conecte de novo.' : c.erro ? `⚠️ ${_esc(c.erro)}` : (c.contas || []).length ? _esc(c.contas.map(k => k.nome).join(', ')) : _esc(c.aviso || 'Nenhuma conta de anúncio ativa')}${!c.venceu && c.expira_em ? ` · vale até ${new Date(c.expira_em).toLocaleDateString('pt-BR')}` : ''}</small></div>
          <button class="anu-x" data-desc="${p}" data-cx="${_esc(c.conexao)}" type="button">Desconectar</button></div>`).join('')}
        ${pronta ? `<button class="${l.length ? 'btn-secondary' : 'btn-primary'} mp-btn" data-conectar="${p}" type="button">${l.length ? (p === 'meta' ? '＋ Conectar outro portfólio' : '🔄 Conectar de novo') : `⚡ Conectar ${p === 'meta' ? 'a Meta' : 'o Google'}`}</button>` : '<button class="btn-primary mp-btn" type="button" disabled>Em breve</button>'}
        ${p === 'meta' ? '<small class="mp-nota">Cada portfólio empresarial é uma conexão. Se os anúncios de um mentorado ficam em outro portfólio, conecte ele também.</small>'
          : '<small class="mp-nota">Se aparecer "O Google não verificou este app", toque em <b>Avançado</b> e depois em <b>Acessar Estilo Falcon</b>.</small>'}
        ${l.length ? '' : `<small class="mp-nota">O Falcon só lê os resultados. Quem paga os anúncios é o cartão que está na sua conta ${da}.</small>`}
      </div>`;
    };
    alvo.innerHTML = bloco('meta') + bloco('google');
  };
  alvo.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.conectar) {
      const txt = b.textContent; b.disabled = true; b.textContent = `Abrindo ${b.dataset.conectar === 'meta' ? 'o Facebook' : 'o Google'}…`;
      try { await conectarAnuncios(b.dataset.conectar); } catch (er) { showToast(er.message, 'error'); b.disabled = false; b.textContent = txt; }
      return;
    }
    if (b.dataset.desc) {
      const p = b.dataset.desc;
      const ok = await confirmModal({ title: 'Tem certeza que quer desconectar?', message: `O Falcon para de ver os resultados dessa conta ${p === 'meta' ? 'da Meta' : 'do Google'}, pra você e pros seus mentorados. Os anúncios continuam rodando normalmente lá.`, confirmText: 'Sim, desconectar', cancelText: 'Não, manter conectado', danger: true });
      if (!ok) return;
      try {
        await _chamar('desconectar', { provedor: p, conexao: b.dataset.cx });
        _d.conexoes = _d.conexoes.filter(c => !(c.provedor === p && c.conexao === b.dataset.cx));
        pintar(); showToast('Conta desconectada.', 'success'); _carregar();
      } catch (er) { showToast(er.message, 'error'); }
    }
  });
  pintar();
}
