// ─── ÍNDICE ──────────────────────────────────────────────────
// Ferramentas → 💸 Fontes de renda extra → 🎓 MENTORIA (lado da dona).
//   BLOCO 1: Fontes de renda extra (hub)       BLOCO 2: abrir a Mentoria
//   BLOCO 3: etapas e mensagens sugeridas      BLOCO 4: tela (retráteis)
//   BLOCO 5: 🤝 Colegas · 🧭 Gestão de Leads           BLOCO 6: 🎓 Alunas
//   BLOCO 7: 📊 O que elas responderam          BLOCO 8: 💬 Conversa · 📣 Grupo · 🔗 Formulários
//   BLOCO 9: ações (salvar, WhatsApp, copiar, adicionar, apagar)
//   BLOCO 10: Kanban: mover, marcar reunião, como foi, repescagem (lógica em js/mentoria-funil.js)
// Veio do castelo (/castelo/selecao/painel + /castelo/vendas): mesma lógica de etapas,
// mensagens prontas e roteiro, agora no Falcon. Dados: js/mentoria.js · SQL: sql/mentoria.sql
// ─────────────────────────────────────────────────────────────
import { getLeads, salvarLead, criarLeadManual, apagarLead, carregarModelo, digitosDe, resumoPermuta, pessoasPermuta, porLembrete, tirarLembrete } from './mentoria.js';
import { CAMINHOS, caminhoDe, colunaDe, acaoDe, prazoDe, pendentes, kanbanHtml, isoDia, somaDias, reuniaoTxt } from './mentoria-funil.js';
import { getAgendaConfig } from './agenda.js';
import { getProfile } from './banco-dados.js';
import { showToast, confirmModal } from './aviso-tela.js';
import { trapModalBack } from './modal-voltar.js';
import { abrirRelatorio } from './mentoria-relatorio.js?v=14';
import { carregarXLSX, compartilharPlanilha, preCarregarXLSX } from './planilha-compartilhar.js?v=20261202a';

const SVG_VOLTAR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M11 19l-7-7 7-7"/></svg>';
const _esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const _data = iso => iso ? new Date(iso).toLocaleDateString('pt-BR') : '';
const _brl = v => v == null ? '[valor]' : 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
const _wa = (contato, txt) => { const d = digitosDe(contato); return d ? `https://wa.me/55${d}${txt ? `?text=${encodeURIComponent(txt)}` : ''}` : null; };

const FORMAS = [['pix', 'Pix'], ['cartao', 'Cartão à vista'], ['parcelado', 'Cartão parcelado'], ['dinheiro', 'Dinheiro'], ['outro', 'Outro']];
const _formaTxt = l => {
  const f = FORMAS.find(x => x[0] === l.pago_forma)?.[1] || '';
  return f + (l.pago_forma === 'parcelado' && l.pago_parcelas ? ` em ${l.pago_parcelas}x` : '');
};
let _leads = [], _M = null, _slug = '', _close = null;
let _blocos = { leads: true }, _cam = null, _busca = '', _aberto = null;

// ═══════════════════════════════════════════════════════════════
// BLOCO 1: FONTES DE RENDA EXTRA (hub)
// ═══════════════════════════════════════════════════════════════
// Agora cada pessoa monta as suas (js/renda-ui.js). A 🎓 Mentoria vira um card de lá.
export function abrirRendaExtra() {
  return import('./renda-ui.js').then(m => m.abrirFontesRenda());
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 2: ABRIR A MENTORIA
// ═══════════════════════════════════════════════════════════════
let _adm = false, _duvidas = 0;   // 🗺️ Mapas e 🏰 Castelos: só o adm (Élton, 30/12: tudo num lugar só)
let _fonte = null;   // o card do negócio (pras 📣 Campanhas dele)
export async function abrirMentoria(fonte = null) {
  _aberto = null; _fonte = fonte; _cam = null; _busca = '';
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = 'mentoria-ov';
  ov.innerHTML = `<div class="modal ag-modal"><div class="ag-corpo mt-corpo"><div class="ag-load">Carregando…</div></div></div>`;
  document.body.appendChild(ov);
  _close = trapModalBack(() => ov.remove());
  try {
    const cfg = await getAgendaConfig();
    _slug = cfg?.slug || '';
    [_leads, _M] = await Promise.all([getLeads(), carregarModelo(_slug)]);
  } catch (e) {
    const c = ov.querySelector('.ag-corpo');
    if (c) c.innerHTML = `<div class="ag-erro">Não deu pra carregar a mentoria.<br><small>${_esc(e.message)}</small><br><br><small>Se aparecer erro de tabela, falta rodar o SQL <b>mentoria.sql</b> no Supabase.</small></div>`;
    return;
  }
  desenhar();
  try {
    _adm = !!(await getProfile())?.isAdmin;
    if (!_adm) return;
    if (_corpo()) desenhar();
    _duvidas = await import('./castelo.js').then(m => m.duvidasNovas());
    if (_duvidas && _corpo()) desenhar();
  } catch { /* sem a parte do adm, a mentoria segue igual */ }
}
const _corpo = () => document.querySelector('#mentoria-ov .mt-corpo');

// ═══════════════════════════════════════════════════════════════
// BLOCO 3: ETAPAS E MENSAGENS SUGERIDAS
// ═══════════════════════════════════════════════════════════════
const _temContato = l => digitosDe(l.contato || l.digitos).length >= 10;
// Colega = respondeu a pesquisa. Inscrita = entrou no funil da aula/mentoria
// (seleção, reserva, selecionada, pagou ou adicionada à mão). Colega que se inscreve aparece nos dois.
const ehColega = l => !!l.formularios?.pesquisa;
const ehInscrita = l => !!(l.funil?.col || l.formularios?.selecao || l.reservou_em || l.pago_em || l.selecionada || l.nao_agora
  || ['manual', 'reserva', 'castelo'].includes(l.origem));

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
function _prazoTxt(p = _M?.oferta?.prazo) {
  if (!p) return '[prazo]';
  const d = new Date(p), z = n => String(n).padStart(2, '0');
  return `${DIAS[d.getDay()]} (${z(d.getDate())}/${z(d.getMonth() + 1)}) às ${z(d.getHours())}h${z(d.getMinutes())}`;
}
function _varsGerais() {
  const o = _M?.oferta || {}, pagas = _leads.filter(l => l.pago_em).length;
  return { link: o.link || '', grupo: o.grupo || '', promessa: o.promessa || '', palavra: o.palavra || '', encontros: o.encontros || '', prazo: _prazoTxt(), preco: _brl(o.precoHoje), parcela: _brl(o.valorParcela),
    parcelas: o.parcelas || '', vagas: o.vagas ? o.vagas - (pagas % o.vagas) : '' };
}
function _varsPessoa(l) {
  // Negociando: o prazo da mensagem é o prazo DELA
  const prazo = _M?.oferta?.prazo || colunaDe(l) !== 'negociando' ? {} : { prazo: _prazoTxt(`${prazoDe(l)}T23:59:00`) };
  const r = colunaDe(l) === 'reuniao' ? l.funil?.reuniao : '';
  const reuniao = r ? { hora: r.slice(11, 16), quando: r.slice(0, 10) === isoDia() ? 'hoje' : r.slice(0, 10) === somaDias(isoDia(), 1) ? 'amanhã' : `dia ${_dBR(r)}` } : {};
  return { ..._varsGerais(), ...prazo, ...reuniao, ...(_M?.varsPessoa ? _M.varsPessoa(l) : {}), nome: String(l.nome || '').trim().split(/\s+/)[0] };
}
// Preenche {variáveis}; [[trecho]] some se alguma variável dele estiver vazia.
function _preencher(txt, v) {
  const val = k => (v[k] == null ? '' : String(v[k]).trim());
  txt = txt.replace(/\[\[([\s\S]*?)\]\]/g, (_, t) => [...t.matchAll(/\{(\w+)\}/g)].every(m => val(m[1])) ? t : '');
  return txt.replace(/\{(\w+)\}/g, (_, k) => val(k) || `[${k}]`);
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 4: TELA (retráteis)
// ═══════════════════════════════════════════════════════════════
function _bloco(id, titulo, qtd, conteudo) {
  const ab = !!_blocos[id];
  return `<section class="ag-bloco${ab ? ' aberto' : ''}" data-bloco="${id}">
    <button class="ag-bloco-tit" type="button" aria-expanded="${ab}"><span>${titulo}${qtd != null ? ` <span class="mt-qtd">${qtd}</span>` : ''}</span><span class="ag-bloco-seta">${ab ? '▴' : '▾'}</span></button>
    <div class="ag-bloco-corpo"${ab ? '' : ' hidden'}>${ab ? conteudo() : ''}</div>
  </section>`;
}

function desenhar() {
  const corpo = _corpo(); if (!corpo) return;
  const pessoas = _leads.filter(l => _temContato(l) && ehInscrita(l));
  const colegas = _leads.filter(l => _temContato(l) && ehColega(l));
  const alunas = _leads.filter(l => l.pago_em);
  const nResp = _leads.filter(l => l.formularios && Object.keys(l.formularios).length).length;
  const emAberto = pessoas.filter(l => !l.pago_em), pend = pendentes(pessoas);
  const n = k => pessoas.filter(l => colunaDe(l) === k).length;
  const scroll = corpo.querySelector('.ag-scroll')?.scrollTop || 0, lado = corpo.querySelector('.mk-funil')?.scrollLeft || 0;
  corpo.innerHTML = `
    <div class="ag-header">
      <button class="fr-voltar" data-voltar type="button" aria-label="Voltar">${SVG_VOLTAR}</button>
      <div class="ag-title">🎓 Mentoria${_M?.oferta?.nome ? ` · ${_esc(_M.oferta.nome)}` : ''}</div>
    </div>
    <div class="ag-scroll">
      ${_fonte?.id ? '<button class="rd-agenda" data-camp-neg type="button"><span>📣 Campanhas</span><small>Os anúncios desse negócio</small><b>›</b></button>' : ''}
      ${_adm ? `<button class="rd-agenda" data-mapas type="button"><span>🗺️ Mapas de ação</span><small>Escrever, mandar o link e ver quem pagou</small><b>›</b></button>
      <button class="rd-agenda" data-castelos type="button"><span>🏰 Castelos</span><small>${_duvidas ? `💬 ${_duvidas} ${_duvidas > 1 ? 'dúvidas novas' : 'dúvida nova'}` : 'Em que etapa cada cliente está'}</small><b>›</b></button>` : ''}
      <div class="mt-stats">
        <div><b>${colegas.length}</b><small>Colegas</small></div>
        <div><b>${emAberto.length}</b><small>Leads</small></div>
        <div><b>${n('negociando')}</b><small>Negociando</small></div>
        <div><b>${alunas.length}</b><small>Alunas</small></div>
      </div>
      ${!_M ? `<div class="fi-bloco alerta"><div class="fi-bloco-tit">Formulários ainda não configurados</div><div class="fi-secao-sub" style="margin:0">Sua lista de leads e alunas já funciona. Os formulários e as mensagens prontas são montados sob medida pra você: fale com o suporte do Falcon.</div></div>` : ''}
      ${_bloco('leads', `🧭 Gestão de Leads${pend ? ' <span class="lg-sino">🔔<i></i></span>' : ''}`, emAberto.length, () => _gestao(pessoas))}
      ${_M?.pesquisa || colegas.length ? _bloco('colegas', '🤝 Colegas (pesquisa)', colegas.length, () => _colegas(colegas)) : ''}
      ${_bloco('alunas', '🎓 Alunas', alunas.length, () => _alunas(alunas))}
      ${_bloco('respostas', '📊 O que elas responderam', nResp, _respostas)}
      ${_M?.roteiro ? _bloco('conversa', '💬 Conversa e objeções', null, _conversa) : ''}
      ${_M?.grupo ? _bloco('grupo', '📣 Grupo de WhatsApp', null, _grupo) : ''}
      ${_bloco('links', '🔗 Formulários e links', null, _links)}
    </div>`;
  corpo.querySelector('.ag-scroll').scrollTop = scroll;
  const fun = corpo.querySelector('.mk-funil'); if (fun) fun.scrollLeft = lado;
  ligar(corpo);
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 5: 🤝 COLEGAS · 🧭 GESTÃO DE LEADS
// ═══════════════════════════════════════════════════════════════
// Link do WhatsApp com a mensagem pronta do modelo; sem texto pronto, abre a conversa em branco
function _linkDe(l, k) {
  const m = (_M?.mensagens || []).find(x => x.k === k), v = _varsPessoa(l);
  return _wa(l.contato || l.digitos, m && (!m.precisa || v[m.precisa]) ? _preencher(m.txt, v) : '');   // precisa: sem esse dado, não manda texto furado
}
function _gestao(pessoas) {
  const q = _busca.trim().toLowerCase(), qtd = c => pessoas.filter(l => caminhoDe(l) === c && colunaDe(l)).length;
  if (!_cam) _cam = qtd('entrada') > qtd('direto') ? 'entrada' : 'direto';
  const lista = pessoas.filter(l => !q || `${l.nome} ${l.instagram} ${l.contato}`.toLowerCase().includes(q));
  return `
    <div class="mt-chips">${Object.entries(CAMINHOS).map(([k, c]) => `<button class="mt-chip${_cam === k ? ' on' : ''}" data-cam="${k}" type="button">${c.nome} <small>${qtd(k)}</small></button>`).join('')}</div>
    ${pessoas.length > 5 ? `<input class="input-field mt-busca" id="mt-busca" type="search" placeholder="Buscar por nome, @ ou WhatsApp" value="${_esc(_busca)}">` : ''}
    ${kanbanHtml(lista, _cam, _linkDe)}
    <button class="btn-secondary mt-add" id="mt-add" type="button">➕ Adicionar pessoa</button>`;
}

function _cardColega(l) {
  const ab = _aberto === l.id, r = l.formularios?.pesquisa || {};
  const sub = [r.tempo_atende, r.mais_incomoda && `mais incomoda: ${r.mais_incomoda}`, _data(r._em || l.created_at)];
  return `<article class="mt-pessoa${ab ? ' aberta' : ''}" data-id="${l.id}">
    <button class="mt-pessoa-cab" data-abrir="${l.id}" type="button">
      <span class="mt-pessoa-nome">${_esc(l.nome || 'Sem nome')}</span>
      ${ehInscrita(l) ? `<span class="mt-selo selecionada">${l.pago_em ? '🎓 Aluna' : '🧭 Em Gestão de Leads'}</span>` : ''}
      <span class="mt-pessoa-sub">${sub.filter(Boolean).map(x => _esc(x)).join(' · ')}</span>
    </button>
    ${ab ? _detalheColega(l) : ''}
  </article>`;
}

// Colega: sem etapa nem mensagem de venda (não está no funil) — só contato, respostas e anotações
function _detalheColega(l) {
  const zap = _wa(l.contato || l.digitos);
  return `<div class="mt-det">
    <div class="mt-acoes">${zap ? `<a class="btn-secondary mt-zap" href="${zap}" target="_blank" rel="noopener">💬 WhatsApp ${_esc(l.contato || '')}</a>` : ''}</div>
    ${ehInscrita(l) ? '' : '<button class="btn-secondary mt-add" data-acao="levar" type="button">🧭 Levar pra Gestão de Leads</button>'}
    ${_respostasDe(l, 'pesquisa', true)}
    <div class="mt-sub">Anotações</div>
    <textarea class="input-field mt-notas" data-notas rows="3" placeholder="Só pra você: o que conversaram, se ela pode virar aluna…">${_esc(l.notas || '')}</textarea>
    <button class="mt-apagar" data-acao="apagar" type="button">Apagar pessoa</button>
  </div>`;
}

function _colegas(colegas) {
  const lista = colegas;
  return `<div class="fi-secao-sub" style="margin-top:0">Quem respondeu a pesquisa entre colegas. Não entra no funil de venda: é daqui que vem a dor real pra grande tese.</div>
    <div class="mt-lista">${lista.length ? lista.map(_cardColega).join('') : '<div class="ag-vazio">Nenhuma colega respondeu ainda. O link está em 🔗 Formulários e links.</div>'}</div>`;
}

// A pessoa inteira: onde ela está, o parecer, prazo/repescagem, mensagens prontas e respostas
function _detalhe(l) {
  const f = l.funil || {}, cam = caminhoDe(l), col = colunaDe(l), feito = l.followup || {}, msgs = (_M?.mensagens || []).filter(m => l.pago_em ? m.k === 'boas_vindas' : m.k !== 'boas_vindas' && [cam, 'os dois'].includes(m.cam || 'entrada'));
  const zap = _wa(l.contato || l.digitos);
  return `<button class="mk-x" data-x type="button" aria-label="Fechar">✕</button><div class="modal-title mk-tit">${_esc(l.nome || 'Sem nome')}</div>
    <div class="mt-acoes">${zap ? `<a class="btn-secondary mt-zap" href="${zap}" target="_blank" rel="noopener">💬 WhatsApp ${_esc(l.contato || '')}</a>` : ''}</div>
    ${l.pago_em ? `<div class="mt-nota">🎓 Aluna desde ${_data(l.pago_em)}</div><button class="mt-mini" data-acao="desfazer" type="button">Desfazer pago</button>` : `
    <div class="mt-sub">Onde ela está</div>
    <div class="mt-chips">${CAMINHOS[cam].cols.map(c => `<button class="mt-chip${c.k === col ? ' on' : ''}" data-ir="${c.k}" type="button">${c.ic} ${c.nome}</button>`).join('')}</div>
    <button class="mt-link-mini mk-trocar" data-trocar type="button">Trocar pro caminho ${cam === 'direto' ? 'do workshop' : 'da reunião'}</button>
    ${col === 'reuniao' && f.reuniao ? `<div class="mt-nota">📅 ${reuniaoTxt(f.reuniao)}</div>` : ''}
    ${col === 'negociando' ? `<label class="mt-rot2" for="mk-prazo">Prazo pra decidir</label><input class="input-field" id="mk-prazo" type="date" value="${prazoDe(l)}">` : ''}
    ${col === 'repescagem' ? `<div class="mt-nota">${f.motivo ? _esc(f.motivo) : 'Sem motivo anotado'}${f.retorno ? ` · 🔔 voltar a falar em ${_dBR(f.retorno)}` : ''} <button class="mt-link-mini" data-ir="repescagem" type="button">Editar</button></div>` : ''}`}
    ${l.reservou_em ? `<div class="mt-nota">Reservou ${l.reserva_forma === 'pix' ? 'no Pix' : l.reserva_forma === 'cartao' ? 'no cartão' : ''} em ${_data(l.reservou_em)}</div>` : ''}
    <div class="mt-sub">📝 Teu parecer sobre ela e a reunião</div>
    <textarea class="input-field mt-notas" data-notas rows="4" placeholder="O que ela busca, o que travou, se tem perfil…">${_esc(l.notas || '')}</textarea>
    ${msgs.length ? `<details class="mt-resp"><summary>💬 Mensagens prontas</summary><div class="mt-msgs" style="margin-top:8px">${msgs.map(m => `
        <button class="mt-msg${feito[m.k] ? ' feito' : ''}" data-msg="${m.k}" type="button">${feito[m.k] ? '✓ ' : ''}${_esc(m.rot)}<small>${feito[m.k] ? 'enviada em ' + _data(feito[m.k]) : _esc(m.quando)}</small></button>`).join('')}</div></details>` : ''}
    ${['selecao', 'pesquisa'].filter(k => forms_(l)[k]).map(k => _respostasDe(l, k)).join('')}
    <button class="mt-apagar" data-acao="apagar" type="button">Apagar pessoa</button>`;
}
const forms_ = l => l.formularios || {};

// Respostas de UM formulário da pessoa, com o texto da pergunta
function _respostasDe(l, form, aberta) {
  const r = forms_(l)[form] || {}, ps = _M?.[form]?.perguntas || [];
  const pular = new Set(['nome', 'whatsapp', 'instagram', '_contato']);
  const itens = (ps.length ? ps.map(p => [p.id, p.q]) : Object.keys(r).map(k => [k, k]))
    .filter(([k]) => !pular.has(k) && !k.startsWith('_') && r[k] != null && String(r[k]).trim() !== '');
  return `<details class="mt-resp"${form === 'selecao' || aberta ? ' open' : ''}><summary>${form === 'selecao' ? '📝 Respostas da seleção' : '📊 Respostas da pesquisa'}${r._em ? ` <small>${_data(r._em)}</small>` : ''}</summary>
    <dl>${itens.map(([k, q]) => `<dt>${_esc(q)}</dt><dd>${_esc(Array.isArray(r[k]) ? r[k].join(' · ') : r[k])}</dd>`).join('')}</dl></details>`;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 6: 🎓 ALUNAS (turma, pagamento e presença por aula)
// ═══════════════════════════════════════════════════════════════
// (04/12, Élton) Cada aluna é um botão retrátil: começa fechada, abre ao tocar no nome
const _alunaAberta = new Set();
function _resumoAluna(l) {
  const r = l.permuta ? resumoPermuta(l.permuta) : null;
  if (r) return r.quitada ? '🔁 Permuta quitada' : `🔁 ${r.feitas} de ${r.precisa}${r.atrasadas ? ` · ⚠️ ${r.atrasadas} atrasada${r.atrasadas === 1 ? '' : 's'}` : ''}`;
  return `Pagou em ${_data(l.pago_em)}${l.pago_valor != null ? ` · ${_brl(Number(l.pago_valor))}` : ''}`;
}
function _alunas(alunas) {
  if (!alunas.length) return '<div class="ag-vazio">Quando alguém pagar, toque em “🎓 Virou aluna” na Gestão de Leads e ela aparece aqui.</div>';
  const vagas = _M?.oferta?.vagas || 0, aulas = _M?.oferta?.aulas || [];
  const ordem = [...alunas].sort((a, b) => (a.pago_em < b.pago_em ? -1 : 1));
  const turmaDe = l => l.turma || (vagas ? Math.floor(ordem.indexOf(l) / vagas) + 1 : 1);
  const turmas = [...new Set(ordem.map(turmaDe))].sort((a, b) => a - b);
  return turmas.map(t => `
    <div class="mt-sub">Turma ${t} <small>${ordem.filter(l => turmaDe(l) === t).length}${vagas ? ` de ${vagas}` : ''} vagas</small></div>
    ${ordem.filter(l => turmaDe(l) === t).map(l => `
      <div class="mt-aluna${_alunaAberta.has(l.id) ? ' aberta' : ''}" data-id="${l.id}">
        <div class="mt-aluna-top"><button class="mt-aluna-tog" data-aluna-tog type="button" aria-expanded="${_alunaAberta.has(l.id)}"><b>${_esc(l.nome || 'Sem nome')}</b><small>${_resumoAluna(l)}</small></button>
          ${_wa(l.contato || l.digitos) ? `<a class="mt-zap-mini" href="${_wa(l.contato || l.digitos)}" target="_blank" rel="noopener" aria-label="WhatsApp">💬</a>` : ''}
          <span class="ag-bloco-seta" aria-hidden="true">${_alunaAberta.has(l.id) ? '▴' : '▾'}</span></div>
        ${_alunaAberta.has(l.id) ? `<div class="mt-aluna-corpo">
        <div class="mt-pessoa-sub">Pagou em ${_data(l.pago_em)}${l.pago_valor != null ? ` · <b>${_brl(Number(l.pago_valor))}</b>` : ''}${l.pago_forma ? ` · ${_esc(_formaTxt(l))}` : ''}
          ${l.permuta ? '' : `<button class="mt-link-mini" data-pagto type="button">${l.pago_valor != null ? 'Editar pagamento' : 'Lançar valor'}</button>`}
          ${l.permuta ? '' : '<button class="mt-link-mini" data-perm-ed type="button">🔁 Paga em permuta</button>'}
</div>
        ${_permutaHtml(l)}
        ${aulas.length ? `<div class="mt-presenca">${aulas.map((a, i) => `<button class="mt-aula${l.presenca?.[i + 1] ? ' on' : ''}" data-aula="${i + 1}" type="button" title="${_esc(a)}">${l.presenca?.[i + 1] ? '✓' : ''} Aula ${i + 1}</button>`).join('')}</div>` : ''}
        <button class="mt-btn-rel" data-relat type="button">📄 Gerar relatório</button>
        <button class="mt-link-mini" data-ver-pessoa type="button">👤 Parecer, respostas e dados dela</button>
        </div>` : ''}
      </div>`).join('')}`).join('');
}

// Permuta (27/11): aluna que paga em serviço. Barra do quanto já pagou, botões do dia e histórico.
const _hoje = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
const _plural = (w, n) => n === 1 ? w : /m$/.test(w) ? w.slice(0, -1) + 'ns' : /[rsz]$/.test(w) ? w + 'es' : w + 's';
const _dBR = d => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? `${m[3]}/${m[2]}` : ''; };
// Cada massagem tem número e quando foi registrada (27/11: Élton quer o registro com data)
const _numeradas = p => {
  const base = Number(p?.anteriores) || 0;
  return (p?.itens || []).filter(i => i.t === 'feita' || i.t === 'repos')
    .slice().sort((a, b) => (a.d + (a.em || '')) < (b.d + (b.em || '')) ? -1 : 1)
    .map((i, k) => ({ ...i, n: base + k + 1 }));
};
const _quando = i => {
  if (!i.em) return _dBR(i.d);
  const t = new Date(i.em), z = n => String(n).padStart(2, '0');
  return `${z(t.getDate())}/${z(t.getMonth() + 1)}/${t.getFullYear()} às ${z(t.getHours())}h${z(t.getMinutes())}`;
};

const _histAberto = new Set(); // lembra o histórico aberto quando o card redesenha
const _DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const _quandoDia = i => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(i.d || ''); if (!m) return _dBR(i.d); return `${_DIAS[new Date(+m[1], +m[2] - 1, +m[3]).getDay()]}, ${m[3]}/${m[2]}/${m[1]}`; };
const _quandoHora = i => { const t = new Date(i.em), z = n => String(n).padStart(2, '0'); return `marcada às ${z(t.getHours())}h${z(t.getMinutes())}`; };

function _permutaHtml(l) {
  const r = resumoPermuta(l.permuta);
  if (!r) return '';
  const itens = _numeradas(l.permuta).reverse();
  const serv = _esc(r.servico.toLowerCase()), Serv = _esc(r.servico);
  const ult = itens[0];
  const situacao = r.quitada ? '✅ Quitada' : r.esperadas == null ? '' : r.atrasadas ? `<b class="mt-perm-atraso">⚠️ ${r.atrasadas} atrasada${r.atrasadas === 1 ? '' : 's'}</b>` : r.adiantadas ? `✓ Em dia (${r.adiantadas} adiantada${r.adiantadas === 1 ? '' : 's'})` : '✓ Em dia';
  return `<div class="mt-perm">
    <div class="mt-perm-top"><span>🔁 Permuta · ${Serv} a ${_brl(r.unit)}</span><button class="mt-link-mini" data-perm-ed type="button">Editar</button></div>
    <div class="mt-perm-barra"><i style="width:${r.pct}%"></i></div>
    <div class="mt-perm-num"><b>${r.feitas} de ${r.precisa} ${_plural(serv, 2)}</b><span>${_brl(r.pago)} de ${_brl(r.total)}</span></div>
    <div class="mt-perm-sub">${situacao}${r.quitada ? '' : `${situacao ? ' · ' : ''}faltam ${_brl(r.falta)} (${r.restam} ${_plural(serv, r.restam)})`}</div>
    ${r.outras ? `<div class="mt-perm-quem">${r.minhas} pra ti${Object.entries(r.porPessoa).map(([q, n]) => ` · ${n} pra ${_esc(q)}`).join('')} <small>(o atraso conta só as tuas)</small></div>` : ''}
    ${r.quitada ? '' : `<button class="mt-perm-check" data-perm="feita" type="button"><span class="mt-perm-ck"></span><span>${Serv} nº ${r.feitas + 1}${r.pessoas.length ? ' · pra mim' : ''}<small>Toca quando ela fizer</small></span></button>
      ${r.pessoas.map(q => `<button class="mt-perm-check mt-perm-outra" data-perm="feita" data-quem="${_esc(q)}" type="button"><span class="mt-perm-ck"></span><span>${Serv} nº ${r.feitas + 1} · pra ${_esc(q)}<small>Também paga a mentoria</small></span></button>`).join('')}`}
    ${ult ? `<div class="mt-perm-ult">Última: <b>nº ${ult.n}</b> em ${_quando(ult)}</div>` : ''}
    ${itens.length ? `<details class="mt-hist"${_histAberto.has(l.id) ? ' open' : ''} data-hist><summary><span>🗓️ Histórico <span class="mt-qtd">${itens.length}</span></span><span class="ag-bloco-seta"></span></summary>
      <div class="mt-hist-lista">${r.pessoas.length || r.outras ? `<div class="mt-hist-conta"><span>👤 Pra mim <b>${r.minhas}</b></span>${[...new Set([...r.pessoas, ...Object.keys(r.porPessoa)])].map(q => `<span class="outra">💜 Pra ${_esc(q)} <b>${r.porPessoa[q] || 0}</b></span>`).join('')}</div>${Number(l.permuta.anteriores) ? `<div class="mt-hist-obs">As ${Number(l.permuta.anteriores)} de antes de marcar aqui contam pra ti.</div>` : ''}` : ''}${itens.map(i => `
      <div class="mt-hist-item"><span class="mt-hist-n">nº ${i.n}</span><span class="mt-hist-q"><b>${_quandoDia(i)}</b>${i.em ? `<small>${_quandoHora(i)}</small>` : ''}</span>${r.pessoas.length || i.p ? `<button class="mt-hist-quem ${i.p ? 'outra' : ''}" data-perm-quem="${i.d}" data-em="${_esc(i.em || '')}" type="button" aria-label="Trocar pra quem foi">pra ${i.p ? _esc(i.p) : 'mim'}</button>` : ''}<button class="mt-perm-x" data-perm-x="${i.d}" data-em="${_esc(i.em || '')}" type="button" aria-label="Tirar">✕</button></div>`).join('')}</div></details>` : ''}
  </div>`;
}

async function _marcarPermuta(l, quem = '', dia = _hoje()) {
  const n = (resumoPermuta(l.permuta)?.feitas || 0) + 1, em = new Date().toISOString();
  const item = { d: dia, t: 'feita', em }; if (quem) item.p = quem;
  const p = { ...(l.permuta || {}), itens: [...(l.permuta?.itens || []), item] };
  const hh = new Date(em), z = x => String(x).padStart(2, '0');
  await _salvarPermuta(l, p, `✅ ${p.servico || 'Massagem'} nº ${n}${quem ? ` (pra ${quem})` : ''} confirmada (${z(hh.getDate())}/${z(hh.getMonth() + 1)} às ${z(hh.getHours())}h${z(hh.getMinutes())})`);
}
async function _salvarPermuta(l, p, msg) {
  try { await salvarLead(l.id, { permuta: p }); l.permuta = p; desenhar(); if (msg) showToast(msg, 'success'); }
  catch (e) { showToast(/permuta|column/i.test(e.message) ? 'Falta rodar o SQL da permuta (sql/mentoria-permuta.sql)' : 'Não consegui salvar: ' + e.message, 'error'); }
}

function _modalPermuta(l) {
  if (!l) return;
  const p = l.permuta || {};
  const z = n => String(n).padStart(2, '0'), pd = l.pago_em ? new Date(l.pago_em) : new Date();
  const inicio = p.inicio || `${pd.getFullYear()}-${z(pd.getMonth() + 1)}-${z(pd.getDate())}`;
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = `<div class="modal mt-perm-modal"><div class="modal-title">🔁 Permuta de ${_esc((l.nome || 'aluna').split(' ')[0])}</div>
    <div class="fi-secao-sub">Ela paga a mentoria em serviço. Cada um que ela faz é um pagamento: tu marca e o saldo baixa. O atraso o app conta sozinho.</div>
    <label class="mt-rot2" for="pm-t">Valor da mentoria (R$)</label>
    <input class="input-field" id="pm-t" type="number" inputmode="decimal" min="0" step="0.01" value="${_esc(p.total ?? '')}">
    <label class="mt-rot2" for="pm-s">Serviço que ela faz</label>
    <input class="input-field" id="pm-s" value="${_esc(p.servico || 'Massagem')}" maxlength="30">
    <label class="mt-rot2" for="pm-u">Quanto vale cada um (R$)</label>
    <input class="input-field" id="pm-u" type="number" inputmode="decimal" min="1" step="0.01" value="${_esc(p.unit ?? 170)}">
    <div class="obj-linha">
      <label class="obj-mini"><span class="mt-rot2">Começou em</span><input class="input-field" id="pm-i" type="date" value="${_esc(inicio)}"></label>
      <label class="obj-mini"><span class="mt-rot2">Por semana</span><input class="input-field" id="pm-w" type="number" inputmode="numeric" min="1" max="7" value="${_esc(p.porSemana ?? 1)}"></label>
    </div>
    <label class="mt-rot2" for="pm-a">Já feitos antes de marcar aqui</label>
    <input class="input-field" id="pm-a" type="number" inputmode="numeric" min="0" value="${_esc(p.anteriores ?? 0)}">
    <label class="mt-rot2" for="pm-p">Ela atende mais alguém por essa permuta?</label>
    <input class="input-field" id="pm-p" maxlength="80" placeholder="Ex.: Mãe (separa com vírgula)" value="${_esc(pessoasPermuta(p).join(', '))}">
    <div class="fi-secao-sub">Ganha um botão próprio. Também paga a mentoria, mas o atraso conta só as tuas.</div>
    <div class="modal-actions">${l.permuta ? '<button class="btn-secondary" data-tirar type="button" style="color:var(--red)">Tirar permuta</button>' : ''}<button class="btn-secondary" data-x type="button">Cancelar</button><button class="btn-primary" data-ok type="button">Salvar</button></div></div>`;
  document.body.appendChild(ov);
  const fechar = trapModalBack(() => ov.remove());
  ov.querySelector('[data-x]').onclick = () => history.back();
  ov.addEventListener('click', e => { if (e.target === ov) history.back(); });
  const num = id => parseFloat(String(ov.querySelector(id).value).replace(',', '.'));
  ov.querySelector('[data-tirar]')?.addEventListener('click', async () => {
    const ok = await confirmModal({ title: 'Tirar a permuta?', message: 'Some o controle e o histórico das vezes marcadas.', confirmText: 'Tirar', danger: true });
    if (!ok) return;
    history.back(); _salvarPermuta(l, null, 'Permuta tirada');
  });
  ov.querySelector('[data-ok]').onclick = async () => {
    const total = num('#pm-t'), unit = num('#pm-u');
    if (!(total > 0)) return showToast('Coloque o valor da mentoria', 'error');
    if (!(unit > 0)) return showToast('Coloque quanto vale cada serviço', 'error');
    const { faltasAntes, ...resto } = p;
    const novo = { ...resto, total: Math.round(total * 100) / 100, unit: Math.round(unit * 100) / 100,
      servico: ov.querySelector('#pm-s').value.trim() || 'Massagem',
      inicio: ov.querySelector('#pm-i').value || inicio, porSemana: Math.min(7, Math.max(1, parseInt(ov.querySelector('#pm-w').value, 10) || 1)),
      anteriores: Math.max(0, parseInt(ov.querySelector('#pm-a').value, 10) || 0),
      pessoas: ov.querySelector('#pm-p').value.split(',').map(x => x.trim().slice(0, 20)).filter(Boolean).slice(0, 5),
      itens: (p.itens || []).filter(i => i.t === 'feita' || i.t === 'repos') };
    history.back(); _salvarPermuta(l, novo, 'Permuta salva 🔁');
  };
  setTimeout(() => ov.querySelector('#pm-t').focus(), 60);
  return fechar;
}

// WhatsApp da aluna (27/11): salvar/trocar o número, usado no 💬, no 📤 Mandar relatório e no Resumo
function _modalWhatsApp(l) {
  if (!l) return;
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = `<div class="modal mt-perm-modal"><div class="modal-title">📱 WhatsApp de ${_esc((l.nome || 'aluna').split(' ')[0])}</div>
    <input class="input-field" id="mw-n" inputmode="tel" maxlength="40" value="${_esc(l.contato || '')}" placeholder="(51) 99999-9999">
    <div class="modal-actions"><button class="btn-secondary" data-x type="button">Cancelar</button><button class="btn-primary" data-ok type="button">Salvar</button></div></div>`;
  document.body.appendChild(ov);
  trapModalBack(() => ov.remove());
  ov.querySelector('[data-x]').onclick = () => history.back();
  ov.addEventListener('click', e => { if (e.target === ov) history.back(); });
  ov.querySelector('[data-ok]').onclick = async () => {
    const contato = ov.querySelector('#mw-n').value.trim(), digitos = digitosDe(contato);
    if (digitos.length < 10) return showToast('Confere o número com DDD', 'error');
    try { await salvarLead(l.id, { contato, digitos }); l.contato = contato; l.digitos = digitos; history.back(); desenhar(); showToast('WhatsApp salvo ✓', 'success'); }
    catch (e) { showToast('Não consegui salvar: ' + e.message, 'error'); }
  };
  setTimeout(() => ov.querySelector('#mw-n').focus(), 60);
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 7: 📊 O QUE ELAS RESPONDERAM (pra achar a dor real e a grande tese)
// ═══════════════════════════════════════════════════════════════
function _respostas() {
  preCarregarXLSX();   // (02/12) a planilha sai rápido no toque do botão
  if (!_M) return '<div class="ag-vazio">Sem formulários configurados.</div>';
  const pular = new Set(['nome', 'whatsapp', 'instagram', 'cidade', '_contato']);
  return ['pesquisa', 'selecao'].map(form => {
    const ps = (_M[form]?.perguntas || []).filter(p => !pular.has(p.id));
    const quem = _leads.filter(l => l.formularios?.[form]);
    if (!ps.length) return '';
    return `<div class="mt-sub">${form === 'pesquisa' ? '📊 Pesquisa das colegas' : '📝 Seleção'} <small>${quem.length} ${quem.length === 1 ? 'resposta' : 'respostas'}</small></div>
      ${quem.length ? `<button class="btn-planilha" data-planilha="${form}" type="button">📗 Compartilhar planilha com as respostas</button>` : ''}
      ${!quem.length ? '<div class="ag-vazio">Ninguém respondeu ainda.</div>' : ps.map(p => {
        const vals = quem.map(l => ({ l, v: l.formularios[form][p.id] })).filter(x => x.v != null && String(x.v).trim() !== '');
        if (p.tipo === 'escolha' || p.tipo === 'varias') {
          const cont = {};
          vals.forEach(({ v }) => (Array.isArray(v) ? v : [v]).forEach(o => { cont[o] = (cont[o] || 0) + 1; }));
          const tot = vals.length || 1;
          const linhas = Object.entries(cont).sort((a, b) => b[1] - a[1]);
          return `<details class="mt-resp"><summary>${_esc(p.q)}</summary>${linhas.map(([o, c]) => `
            <div class="mt-barra"><span>${_esc(o)}</span><b>${c}</b><i style="width:${Math.round(c / tot * 100)}%"></i></div>`).join('') || '<div class="ag-vazio">Sem respostas.</div>'}</details>`;
        }
        return `<details class="mt-resp"><summary>${_esc(p.q)} <small>${vals.length}</small></summary>
          ${vals.map(({ l, v }) => `<blockquote class="mt-cit">“${_esc(v)}”<cite>${_esc(l.nome || 'Anônima')}</cite></blockquote>`).join('') || '<div class="ag-vazio">Sem respostas.</div>'}</details>`;
      }).join('')}`;
  }).join('');
}

// (26/11) Planilha (.xlsx) com TODAS as respostas do formulário: 1 linha por pessoa, 1 coluna por pergunta.
// SheetJS vem do cdnjs só quando toca no botão. Compartilhar/baixar: planilha-compartilhar.js (27/11).
async function _planilha(form, botao) {
  const txt0 = botao.textContent; botao.disabled = true; botao.textContent = 'Montando a planilha…';
  try {
    const X = await carregarXLSX();
    const pular = new Set(['nome', 'whatsapp', 'instagram', '_contato']);
    const ps = (_M?.[form]?.perguntas || []).filter(p => !pular.has(p.id) && p.tipo !== 'contato');
    const quem = _leads.filter(l => l.formularios?.[form])
      .sort((a, b) => String(a.formularios[form]._em || a.created_at).localeCompare(String(b.formularios[form]._em || b.created_at)));
    const val = v => Array.isArray(v) ? v.join(' · ') : (v ?? '');
    const linhas = [['Respondeu em', 'Nome', 'WhatsApp', 'Instagram', ...ps.map(p => p.q)],
      ...quem.map(l => { const r = l.formularios[form];
        return [_data(r._em || l.created_at), l.nome || '', l.contato || '', l.instagram || '', ...ps.map(p => val(r[p.id]))]; })];
    const ws = X.utils.aoa_to_sheet(linhas);
    ws['!cols'] = linhas[0].map((t, i) => ({ wch: i < 4 ? 18 : Math.min(60, Math.max(20, String(t).length)) }));
    const hoje = new Date().toLocaleDateString('pt-BR').replace(/\//g, '-');
    await compartilharPlanilha(X, ws, form === 'selecao' ? 'Seleção (alunas)' : 'Pesquisa (colegas)',
      `${form === 'selecao' ? 'selecao-alunas' : 'pesquisa-colegas'}-${hoje}`);
  } catch (e) { showToast('Erro: ' + e.message, 'error'); }
  finally { botao.disabled = false; botao.textContent = txt0; }
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 8: 💬 CONVERSA · 📣 GRUPO · 🔗 FORMULÁRIOS
// ═══════════════════════════════════════════════════════════════
const _geral = t => _preencher(t, { ..._varsGerais(), nome: '[NOME]' });
const _copia = (rot, txt, obs) => `<div class="mt-copia"><div class="mt-copia-rot">${_esc(rot)}</div><pre>${_esc(txt)}</pre>${obs ? `<div class="mt-nota">${_esc(obs)}</div>` : ''}<button class="btn-secondary" data-copiar="${encodeURIComponent(txt)}" type="button">Copiar</button></div>`;

function _conversa() {
  return `<div class="fi-secao-sub">Use na conversa no privado, na ordem. Troque o que estiver entre [colchetes] pelas palavras da pessoa.</div>
    <div class="mt-sub">Conversa (passo a passo)</div>${_M.roteiro.map(r => _copia(r.rot, _geral(r.txt), r.obs)).join('')}
    ${_M.objecoes ? `<div class="mt-sub">Objeções</div>${_M.objecoes.map(o => _copia(o.rot, _geral(o.txt), o.obs)).join('')}` : ''}`;
}
function _grupo() {
  return `<div class="fi-secao-sub">Mensagens do grupo de WhatsApp, do convite até o encerramento. Troque [DATA], [HORÁRIO] e [LINK].</div>
    ${_M.grupo.map(g => _copia(g.quando, _geral(g.txt))).join('')}`;
}
function _links() {
  const base = location.origin, itens = [];
  if (_M?.pesquisa) itens.push(['📊 Pesquisa das colegas', `${base}/pesquisa/${_slug}`, 'Pra quem ainda não sabe do curso: gera curiosidade e coleta as dores.']);
  if (_M?.selecao) itens.push(['📝 Seleção da aula exclusiva', `${base}/selecao/${_slug}`, 'Pra quem quer concorrer à vaga da aula.']);
  if (_M?.oferta?.link) itens.push(['💳 Página da mentoria', _M.oferta.link, 'A página de vendas com a oferta e a reserva da vaga.']);
  if (!itens.length) return '<div class="ag-vazio">Sem formulários configurados.</div>';
  return itens.map(([t, u, d]) => `<div class="mt-copia"><div class="mt-copia-rot">${t}</div><div class="fi-secao-sub" style="margin:2px 0 6px">${d}</div>
    <div class="mt-link">${_esc(u)}</div>
    <div class="mt-link-btns"><button class="btn-secondary" data-copiar="${encodeURIComponent(u)}" type="button">Copiar link</button>
      <a class="btn-secondary" href="${_esc(u)}" target="_blank" rel="noopener">Abrir</a>
      ${u.startsWith(base) ? `<a class="btn-secondary" href="${_esc(u)}?teste=1" target="_blank" rel="noopener">Testar</a>` : ''}</div></div>`).join('')
    + '<div class="fi-secao-sub">“Testar” abre o formulário sem gravar nada, pra você conferir antes de mandar.</div>';
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 9: AÇÕES
// ═══════════════════════════════════════════════════════════════
async function _salvar(l, patch) {
  try { await salvarLead(l.id, patch); Object.assign(l, patch); desenhar(); }
  catch (e) { showToast('Não consegui salvar: ' + e.message, 'error'); }
}

function ligar(corpo) {
  corpo.querySelector('[data-voltar]').onclick = () => history.back();
  corpo.querySelector('[data-camp-neg]')?.addEventListener('click', async () => (await import('./anuncios.js')).abrirCampanhasDoNegocio(_fonte));
  corpo.querySelectorAll('.ag-bloco-tit').forEach(b => b.onclick = () => {
    const id = b.closest('.ag-bloco').dataset.bloco; _blocos[id] = !_blocos[id]; desenhar();
  });
  corpo.querySelectorAll('[data-cam]').forEach(b => b.onclick = () => { _cam = b.dataset.cam; const f = corpo.querySelector('.mk-funil'); if (f) f.scrollLeft = 0; desenhar(); });
  corpo.querySelectorAll('[data-mk-id]').forEach(card => {
    const l = _leads.find(x => String(x.id) === card.dataset.mkId); if (!l) return;
    card.onclick = e => {
      if (e.target.closest('a')) return;
      const a = e.target.closest('[data-mk]')?.dataset.mk;
      return a ? _passo(l, a) : _abrirPessoa(l);
    };
    card.onkeydown = e => { if (e.key === 'Enter' && e.target === card) _abrirPessoa(l); };
  });
  corpo.querySelectorAll('[data-ver-pessoa]').forEach(b => b.onclick = () => _abrirPessoa(_leads.find(x => x.id === b.closest('.mt-aluna').dataset.id)));
  const busca = corpo.querySelector('#mt-busca');
  if (busca) busca.oninput = () => {
    _busca = busca.value; const pos = busca.selectionStart; desenhar();
    const nb = _corpo()?.querySelector('#mt-busca'); if (nb) { nb.focus(); nb.setSelectionRange(pos, pos); }
  };
  const abre = (sel, f) => { const b = corpo.querySelector(sel); if (b) b.onclick = () => f().catch(() => showToast('Sem internet pra abrir', 'error')); };
  abre('[data-mapas]', () => import('./mapas-acao.js?v=20261230a').then(m => m.abrirMapasAcao()));
  abre('[data-castelos]', () => import('./castelo-ui.js?v=20261230b').then(m => m.abrirCastelos()));
  corpo.querySelectorAll('[data-abrir]').forEach(b => b.onclick = () => { _aberto = _aberto === b.dataset.abrir ? null : b.dataset.abrir; desenhar(); });
  corpo.querySelector('#mt-add')?.addEventListener('click', _adicionar);
  corpo.querySelectorAll('[data-planilha]').forEach(b => b.onclick = () => _planilha(b.dataset.planilha, b));

  corpo.querySelectorAll('.mt-pessoa.aberta').forEach(card => {
    const l = _leads.find(x => x.id === card.dataset.id); if (!l) return;
    card.querySelectorAll('[data-acao]').forEach(b => b.onclick = () => _acao(l, b.dataset.acao));
    _ligarNotas(card, l);
  });

  corpo.querySelectorAll('.mt-aluna [data-aluna-tog]').forEach(b => b.onclick = () => {
    const id = b.closest('.mt-aluna').dataset.id;
    _alunaAberta.has(id) ? _alunaAberta.delete(id) : _alunaAberta.add(id);
    desenhar();
  });
  corpo.querySelectorAll('.mt-aluna [data-pagto]').forEach(b => b.onclick = () => _modalPagamento(_leads.find(x => x.id === b.closest('.mt-aluna').dataset.id)));
  const _alunaDe = b => _leads.find(x => x.id === b.closest('.mt-aluna').dataset.id);
  corpo.querySelectorAll('.mt-aluna [data-perm-ed]').forEach(b => b.onclick = () => _modalPermuta(_alunaDe(b)));
  corpo.querySelectorAll('.mt-aluna [data-relat]').forEach(b => b.onclick = () => abrirRelatorio(_alunaDe(b)));
  corpo.querySelectorAll('.mt-aluna [data-perm]').forEach(b => b.onclick = () => {
    // Começa vazio; ao tocar fica verde com o ✓ e só então registra (27/11)
    if (b.classList.contains('feito')) return;
    b.classList.add('feito'); b.querySelector('.mt-perm-ck').textContent = '✓';
    setTimeout(() => _marcarPermuta(_alunaDe(b), b.dataset.quem || ''), 650);
  });
  // Histórico: tocar em "pra mim / pra Mãe" troca pra quem foi aquela vez (30/11)
  corpo.querySelectorAll('.mt-aluna [data-perm-quem]').forEach(b => b.onclick = () => {
    const l = _alunaDe(b), d = b.dataset.permQuem, em = b.dataset.em || '', itens = [...(l.permuta.itens || [])];
    const k = itens.findIndex(i => i.d === d && (i.em || '') === em && (i.t === 'feita' || i.t === 'repos'));
    if (k < 0) return;
    const ops = ['', ...pessoasPermuta(l.permuta)], atual = itens[k].p || '';
    const prox = ops[(Math.max(0, ops.indexOf(atual)) + 1) % ops.length];
    const novo = { ...itens[k] }; if (prox) novo.p = prox; else delete novo.p;
    itens[k] = novo;
    _salvarPermuta(l, { ...l.permuta, itens }, prox ? `Agora conta pra ${prox}` : 'Agora conta pra ti');
  });
  corpo.querySelectorAll('.mt-aluna [data-hist]').forEach(d => d.addEventListener('toggle', () => { const id = d.closest('.mt-aluna').dataset.id; d.open ? _histAberto.add(id) : _histAberto.delete(id); }));
  corpo.querySelectorAll('.mt-aluna [data-perm-x]').forEach(b => b.onclick = () => {
    const l = _alunaDe(b), d = b.dataset.permX, em = b.dataset.em || '', itens = [...(l.permuta.itens || [])];
    const k = itens.findIndex(i => i.d === d && (i.em || '') === em && (i.t === 'feita' || i.t === 'repos'));
    if (k >= 0) itens.splice(k, 1);
    _salvarPermuta(l, { ...l.permuta, itens }, 'Tirado do histórico');
  });
  corpo.querySelectorAll('.mt-aluna [data-aula]').forEach(b => b.onclick = () => {
    const l = _leads.find(x => x.id === b.closest('.mt-aluna').dataset.id), k = b.dataset.aula;
    _salvar(l, { presenca: { ...(l.presenca || {}), [k]: !l.presenca?.[k] } });
  });
  corpo.querySelectorAll('[data-copiar]').forEach(b => b.onclick = async () => {
    try { await navigator.clipboard.writeText(decodeURIComponent(b.dataset.copiar)); b.textContent = '✓ Copiado'; }
    catch { b.textContent = 'Não deu pra copiar'; }
    setTimeout(() => { b.textContent = b.closest('.mt-link-btns') ? 'Copiar link' : 'Copiar'; }, 1600);
  });
}

async function _acao(l, a) {
  if (a === 'levar') { _cam = 'direto'; _blocos.leads = true; return _mover(l, 'lead', { caminho: 'direto' }, 'Agora ela está em 🧭 Gestão de Leads'); }
  if (a === 'desfazer') {
    const ok = await confirmModal({ title: 'Desfazer pagamento?', message: `${l.nome || 'Ela'} volta pra Negociando e o valor sai da renda da mentoria.`, confirmText: 'Desfazer' });
    if (ok) await _salvar(l, { pago_em: null, pago_valor: null, pago_forma: null, pago_parcelas: null, funil: _funil(l, 'negociando') });
    return ok;
  }
  if (a === 'apagar') {
    const ok = await confirmModal({ title: 'Apagar pessoa?', message: `${l.nome || 'Essa pessoa'} e as respostas dela somem da lista. Não dá pra desfazer.`, confirmText: 'Apagar', danger: true });
    if (!ok) return false;
    try { await apagarLead(l.id); tirarLembrete(l.funil?.lembrete); _leads = _leads.filter(x => x.id !== l.id); _aberto = null; desenhar(); return true; }
    catch (e) { showToast(e.message, 'error'); }
  }
}

// ── Pagamento: valor (sugestão = preço da oferta), forma, parcelas e data ──
// Vai pro Financeiro como renda da MENTORIA (separada dos clientes): sql/mentoria-pagamento.sql
function _modalPagamento(l) {
  if (!l) return;
  const o = _M?.oferta || {};
  const z = n => String(n).padStart(2, '0'), d = l.pago_em ? new Date(l.pago_em) : new Date();
  const dataIni = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
  let forma = l.pago_forma || (l.reserva_forma === 'cartao' ? 'cartao' : l.reserva_forma === 'pix' ? 'pix' : '');
  const valorIni = l.pago_valor != null ? l.pago_valor : (o.precoHoje ?? '');
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = `<div class="modal"><div class="modal-title">✅ Pagamento de ${_esc((l.nome || 'aluna').split(' ')[0])}</div>
    <div class="fi-secao-sub">Entra no Financeiro como renda da mentoria, separada dos clientes.</div>
    <label class="mt-rot2" for="mp-v">Valor recebido (R$)</label>
    <input class="input-field" id="mp-v" type="number" inputmode="decimal" min="0" step="0.01" value="${_esc(valorIni)}">
    <div class="mt-rot2">Forma de pagamento</div>
    <div class="mt-chips">${FORMAS.map(([k, t]) => `<button class="mt-chip${forma === k ? ' on' : ''}" data-forma="${k}" type="button">${t}</button>`).join('')}</div>
    <div id="mp-parc-box"${forma === 'parcelado' ? '' : ' hidden'}><label class="mt-rot2" for="mp-p">Em quantas vezes</label>
      <input class="input-field" id="mp-p" type="number" inputmode="numeric" min="2" max="24" value="${_esc(l.pago_parcelas || o.parcelas || '')}"></div>
    <label class="mt-rot2" for="mp-d">Data do pagamento</label>
    <input class="input-field" id="mp-d" type="date" value="${dataIni}">
    <div class="modal-actions"><button class="btn-secondary" data-x type="button">Cancelar</button><button class="btn-primary" data-ok type="button">Salvar</button></div></div>`;
  document.body.appendChild(ov);
  const fechar = trapModalBack(() => ov.remove());
  ov.querySelector('[data-x]').onclick = () => history.back();
  ov.addEventListener('click', e => { if (e.target === ov) history.back(); });
  ov.querySelectorAll('[data-forma]').forEach(b => b.onclick = () => {
    forma = b.dataset.forma;
    ov.querySelectorAll('[data-forma]').forEach(x => x.classList.toggle('on', x === b));
    ov.querySelector('#mp-parc-box').hidden = forma !== 'parcelado';
  });
  ov.querySelector('[data-ok]').onclick = async () => {
    const valor = parseFloat(String(ov.querySelector('#mp-v').value).replace(',', '.'));
    if (!(valor >= 0)) return showToast('Coloque o valor recebido', 'error');
    if (!forma) return showToast('Escolha a forma de pagamento', 'error');
    const parc = forma === 'parcelado' ? parseInt(ov.querySelector('#mp-p').value, 10) || null : null;
    const dia = ov.querySelector('#mp-d').value;
    const pagoEm = dia ? new Date(`${dia}T12:00:00`).toISOString() : new Date().toISOString();
    const patch = { pago_em: pagoEm, pago_valor: Math.round(valor * 100) / 100, pago_forma: forma, pago_parcelas: parc, nao_agora: false };
    if (!l.pago_em) { patch.funil = _funil(l, 'aluna'); tirarLembrete(l.funil?.lembrete); }
    try { await salvarLead(l.id, patch); Object.assign(l, patch); history.back(); desenhar(); showToast('Pagamento salvo 🎓', 'success'); }
    catch (e) {
      showToast(/pago_valor|pago_forma|pago_parcelas|column/i.test(e.message) ? 'Falta rodar o SQL mentoria-pagamento.sql no Supabase' : 'Não consegui salvar: ' + e.message, 'error');
    }
  };
  setTimeout(() => ov.querySelector('#mp-v').focus(), 60);
  return fechar;
}

function _adicionar() {
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.innerHTML = `<div class="modal"><div class="modal-title">➕ Adicionar pessoa</div>
    <div class="fi-secao-sub">Entra em <b>${CAMINHOS[_cam || 'direto'].cols[0].nome}</b>, no caminho ${_cam === 'entrada' ? 'do workshop' : 'da reunião'}.</div>
    <input class="input-field" id="mt-n" placeholder="Nome" autocomplete="off">
    <input class="input-field" id="mt-z" type="tel" inputmode="tel" placeholder="WhatsApp com DDD">
    <div class="modal-actions"><button class="btn-secondary" data-x type="button">Cancelar</button><button class="btn-primary" data-ok type="button">Adicionar</button></div></div>`;
  document.body.appendChild(ov);
  const fechar = trapModalBack(() => ov.remove());
  ov.querySelector('[data-x]').onclick = () => history.back();
  ov.addEventListener('click', e => { if (e.target === ov) history.back(); });
  ov.querySelector('[data-ok]').onclick = async () => {
    try {
      const novo = await criarLeadManual({ nome: ov.querySelector('#mt-n').value, contato: ov.querySelector('#mt-z').value,
        funil: _funil({}, CAMINHOS[_cam || 'direto'].cols[0].k, { caminho: _cam || 'direto' }) });
      _leads.unshift(novo); history.back(); desenhar();
    } catch (e) { showToast(e.message, 'error'); }
  };
  setTimeout(() => ov.querySelector('#mt-n').focus(), 60);
  return fechar;
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 10: KANBAN (mover, marcar reunião, como foi, repescagem)
// ═══════════════════════════════════════════════════════════════
// Monta o funil da coluna nova. O que é só da coluna antiga (reunião, prazo, motivo, retorno) sai.
function _funil(l, col, extra = {}) {
  const cam = extra.caminho || caminhoDe(l);
  const base = { caminho: cam, col, desde: new Date().toISOString() };
  if (col === 'negociando') base.prazo = somaDias(isoDia(), CAMINHOS[cam].prazo);
  return { ...base, ...extra };
}
async function _mover(l, col, extra = {}, msg = '') {
  const velho = l.funil?.lembrete, novo = _funil(l, col, extra);
  const patch = { funil: novo, nao_agora: col === 'repescagem' };
  if (extra._notas !== undefined) { patch.notas = extra._notas; delete novo._notas; }
  try {
    await salvarLead(l.id, patch); Object.assign(l, patch);
    if (velho && velho.id !== novo.lembrete?.id) tirarLembrete(velho);
    desenhar(); if (msg) showToast(msg, 'success');
    return true;
  } catch (e) { showToast('Não consegui salvar: ' + e.message, 'error'); return false; }
}
// Compromisso + aviso no celular. Falhou: o Kanban continua valendo (o 🔔 aparece no dia do mesmo jeito).
async function _lembrar(l, dia, hora, titulo, resto) {
  try { return await porLembrete({ dia, hora, titulo, desc: [l.nome, resto].filter(Boolean).join(' · ') }); }
  catch (e) { console.warn('[mentoria] lembrete:', e); return null; }
}

async function _passo(l, a) {
  const ac = acaoDe(l), hoje = isoDia();
  if (a === 'feito') {
    if (!ac?.key) return;
    const followup = { ...(l.followup || {}), [ac.key]: new Date().toISOString() };
    if (!ac.vai) return _salvar(l, { followup });
    // Do workshop pra Negociando o prazo conta do dia do workshop, não de hoje
    const extra = ac.vai === 'negociando' ? { prazo: somaDias(isoDia(l.funil?.desde || Date.now()), CAMINHOS[caminhoDe(l)].prazo) } : {};
    try { await salvarLead(l.id, { followup }); l.followup = followup; } catch (e) { return showToast('Não consegui salvar: ' + e.message, 'error'); }
    return _mover(l, ac.vai, extra);
  }
  if (a === 'marcar') return _modalReuniao(l);
  if (a === 'desfecho') return _modalDesfecho(l);
  if (a === 'pagou') return _modalPagamento(l);
  if (a === 'foi') return _mover(l, 'participou', {}, 'Anotado: ela foi ao workshop');
  if (a === 'naofoi') return _mover(l, 'repescagem', { motivo: 'Não foi ao workshop' }, 'Foi pra 🔁 Repescagem');
  if (a === 'repescar') return _mover(l, 'repescagem', { motivo: 'Não decidiu no prazo' }, 'Foi pra 🔁 Repescagem');
  if (a === 'mais') return _mover(l, 'negociando', { prazo: somaDias(hoje, 3) }, 'Mais 3 dias de prazo');
  if (a === 'reabrir') return _mover(l, 'negociando', {}, 'Voltou pra 🤝 Negociando');
  if (a === 'repescagem') return _modalDesfecho(l, 'repescagem');
}

function _modalMk(html) {
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.innerHTML = `<div class="modal mt-perm-modal mk-modal">${html}</div>`;
  document.body.appendChild(ov);
  const fechar = trapModalBack(() => ov.remove());
  ov.querySelector('[data-x]')?.addEventListener('click', fechar);
  return { ov, fechar };
}
function _ligarNotas(box, l) {
  const t = box.querySelector('[data-notas]'); if (!t) return;
  t.onchange = () => { const v = t.value.trim(); if (v === (l.notas || '')) return;
    salvarLead(l.id, { notas: v }).then(() => { l.notas = v; desenhar(); showToast('Anotação salva', 'success'); }).catch(e => showToast('Não consegui salvar: ' + e.message, 'error')); };
}

function _abrirPessoa(l) {
  if (!l) return;
  const { ov, fechar } = _modalMk(_detalhe(l));
  ov.addEventListener('click', e => { if (e.target === ov) fechar(); });
  _ligarNotas(ov, l);
  ov.querySelectorAll('[data-ir]').forEach(b => b.onclick = () => {
    const k = b.dataset.ir;
    if (k === colunaDe(l) && k !== 'repescagem') return;
    fechar();
    if (k === 'reuniao') return _modalReuniao(l);
    if (k === 'repescagem') return _modalDesfecho(l, 'repescagem');
    if (k === 'aluna') return _modalPagamento(l);
    _mover(l, k);
  });
  ov.querySelector('[data-trocar]')?.addEventListener('click', () => {
    const cam = caminhoDe(l) === 'direto' ? 'entrada' : 'direto', col = colunaDe(l);
    const fica = CAMINHOS[cam].cols.some(c => c.k === col);
    fechar(); _cam = cam;
    _mover(l, fica ? col : CAMINHOS[cam].cols[0].k, fica ? { ...l.funil, caminho: cam, col } : { caminho: cam }, `Agora ela está em ${CAMINHOS[cam].nome}`);
  });
  ov.querySelector('#mk-prazo')?.addEventListener('change', e => { if (e.target.value) _mover(l, 'negociando', { ...l.funil, caminho: caminhoDe(l), col: 'negociando', desde: new Date().toISOString(), prazo: e.target.value }, 'Prazo salvo'); });
  ov.querySelectorAll('[data-msg]').forEach(b => b.onclick = () => {
    const link = _linkDe(l, b.dataset.msg);
    if (!link) return showToast('Essa pessoa não tem WhatsApp cadastrado.', 'error');
    window.open(link, '_blank');
    b.classList.add('feito');
    _salvar(l, { followup: { ...(l.followup || {}), [b.dataset.msg]: new Date().toISOString() } });
  });
  ov.querySelectorAll('[data-acao]').forEach(b => b.onclick = async () => { if (await _acao(l, b.dataset.acao)) fechar(); });
}

function _modalReuniao(l) {
  const r = l.funil?.reuniao || '', amanha = somaDias(isoDia(), 1);
  const { ov, fechar } = _modalMk(`<div class="modal-title">📅 Reunião com ${_esc((l.nome || 'ela').split(' ')[0])}</div>
    <div class="fi-secao-sub">Entra no teu Ritual como compromisso, com aviso na hora.</div>
    <div class="obj-linha"><label class="obj-mini"><span class="mt-rot2">Dia</span><input class="input-field" id="mk-d" type="date" min="${isoDia()}" value="${r.slice(0, 10) || amanha}"></label>
      <label class="obj-mini"><span class="mt-rot2">Hora</span><input class="input-field" id="mk-h" type="time" value="${r.slice(11, 16)}"></label></div>
    <div class="modal-actions"><button class="btn-secondary" data-x type="button">Cancelar</button><button class="btn-primary" data-ok type="button">Salvar</button></div>`);
  ov.querySelector('[data-ok]').onclick = async e => {
    const d = ov.querySelector('#mk-d').value, h = ov.querySelector('#mk-h').value;
    if (!d || !h) return showToast('Coloque o dia e a hora', 'error');
    if (new Date(`${d}T${h}`) <= new Date()) return showToast('Esse horário já passou', 'error');
    e.target.disabled = true;
    const lembrete = await _lembrar(l, d, h, 'Reunião da mentoria');
    if (await _mover(l, 'reuniao', { reuniao: `${d}T${h}`, ...(lembrete ? { lembrete } : {}) }, 'Reunião marcada 📅')) fechar();
    else { e.target.disabled = false; tirarLembrete(lembrete); }
  };
}

// "Como foi a reunião?" e também a Repescagem (fixo = 'repescagem': só motivo, dia e parecer)
function _modalDesfecho(l, fixo = '') {
  const f = l.funil || {}, hoje = isoDia(), nome = _esc((l.nome || 'ela').split(' ')[0]);
  let res = fixo, ret = fixo && colunaDe(l) === 'repescagem' ? f.retorno || '' : '';
  const OPS = [['aluna', '🎓 Virou aluna'], ['negociando', '🤝 Ficou de decidir'], ['repescagem', '🔁 Repescagem'], ['faltou', '🚫 Não apareceu']];
  const { ov, fechar } = _modalMk(`<div class="modal-title">${fixo ? `🔁 ${nome} na Repescagem` : `📝 Como foi com ${nome}?`}</div>
    ${fixo ? '' : `<div class="mt-chips">${OPS.map(([k, t]) => `<button class="mt-chip" data-res="${k}" type="button">${t}</button>`).join('')}</div>
      <div class="mt-nota" id="mk-neg" hidden>Ela tem 3 dias pra decidir, contando da reunião.</div>`}
    <div id="mk-rep"${fixo ? '' : ' hidden'}>
      <label class="mt-rot2" for="mk-mot">O que aconteceu</label>
      <input class="input-field" id="mk-mot" maxlength="120" placeholder="Ex.: pediu 7 dias pra conseguir pagar" value="${_esc(fixo && colunaDe(l) === 'repescagem' ? f.motivo || '' : '')}">
      <div class="mt-rot2">Me avisa pra voltar a falar em</div>
      <div class="mt-chips">${[7, 15, 30].map(n => `<button class="mt-chip" data-ret="${somaDias(hoje, n)}" type="button">${n} dias</button>`).join('')}<button class="mt-chip" data-ret="" type="button">Sem aviso</button></div>
      <input class="input-field" id="mk-ret" type="date" min="${hoje}" value="${ret}" aria-label="Dia de voltar a falar"></div>
    <label class="mt-rot2" for="mk-par">Teu parecer sobre ela e a reunião</label>
    <textarea class="input-field mt-notas" id="mk-par" rows="4" placeholder="O que ela busca, o que travou, se tem perfil…">${_esc(l.notas || '')}</textarea>
    <div class="modal-actions"><button class="btn-secondary" data-x type="button">Cancelar</button><button class="btn-primary" data-ok type="button">Salvar</button></div>`);
  const $ = s => ov.querySelector(s), inRet = $('#mk-ret');
  const pintar = () => ov.querySelectorAll('[data-ret]').forEach(b => b.classList.toggle('on', b.dataset.ret === inRet.value));
  ov.querySelectorAll('[data-ret]').forEach(b => b.onclick = () => { inRet.value = b.dataset.ret; pintar(); });
  inRet.onchange = pintar; pintar();
  ov.querySelectorAll('[data-res]').forEach(b => b.onclick = () => {
    res = b.dataset.res;
    ov.querySelectorAll('[data-res]').forEach(x => x.classList.toggle('on', x === b));
    $('#mk-rep').hidden = res !== 'repescagem'; $('#mk-neg').hidden = res !== 'negociando';
  });
  $('[data-ok]').onclick = async e => {
    if (!res) return showToast('Escolha como foi', 'error');
    const _notas = $('#mk-par').value.trim(), dia = (f.reuniao || hoje).slice(0, 10), bt = e.target;
    bt.disabled = true;
    let ok = false;
    if (res === 'aluna') {
      try { await salvarLead(l.id, { notas: _notas }); l.notas = _notas; } catch (er) { bt.disabled = false; return showToast('Não consegui salvar: ' + er.message, 'error'); }
      fechar(); return _modalPagamento(l);
    }
    if (res === 'negociando') ok = await _mover(l, 'negociando', { _notas, prazo: somaDias(dia > hoje ? hoje : dia, CAMINHOS.direto.prazo) }, 'Agora ela está em 🤝 Negociando');
    if (res === 'faltou') ok = await _mover(l, 'conversando', { _notas, faltou: dia }, 'Voltou pra 💬 Conversando, pra remarcar');
    if (res === 'repescagem') {
      const motivo = $('#mk-mot').value.trim(), retorno = inRet.value, mesmo = f.lembrete && f.retorno === retorno && colunaDe(l) === 'repescagem';
      const lembrete = mesmo ? f.lembrete : retorno ? await _lembrar(l, retorno, '09:00', 'Voltar a falar: mentoria', motivo) : null;
      ok = await _mover(l, 'repescagem', { _notas, motivo, ...(retorno ? { retorno } : {}), ...(lembrete ? { lembrete } : {}) }, retorno ? `Te aviso dia ${_dBR(retorno)} 🔔` : 'Salvo em 🔁 Repescagem');
      if (!ok && lembrete && !mesmo) tirarLembrete(lembrete);
    }
    if (ok) fechar(); else bt.disabled = false;
  };
}
