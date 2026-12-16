// ─── ÍNDICE ──────────────────────────────────────────────────
// Modal "Agenda Online" (lado do DONO): escolhe UM dia por vez (abas),
// adiciona horários específicos (agrupados por turno: manhã/tarde/noite),
// pode repetir o dia na semana toda, copia o link público e vê/cancela
// os agendamentos. A página pública (cliente agenda) é a Fase B.
// ─────────────────────────────────────────────────────────────
import { getCancelados, getAgendaConfig, salvarAgendaConfig, getAgendamentos, cancelarAgendamento, sincronizarCompromissos, salvarAgendamentoManual, getAgendamentosTodos, atualizarStatusAgendamento, getAgendamentoById, excluirAtendimento, sincronizarTaskDoAgendamento, atualizarContatoCliente, atualizarCliente, getSlotsOcupados, estaOcupado } from './agenda.js';
import { showToast, confirmModal } from './aviso-tela.js';
import { trapModalBack } from './modal-voltar.js';
import { openTimePicker } from './seletor-horario.js';
import { atendimentoNoHorario } from './proxima-sessao.js';
import { forceRender } from './roteador.js';
import { getTriagens, ligarFichaCliente, excluirFicha } from './ficha.js';
import { respostasEmOrdem } from './triagem-ordem.js';
import { mensagensPerfilHtml, wireMensagensPerfil, textoTriagemDepois } from './mensagens-prontas.js';
import { depoimentosPerfilHtml, wireDepoimentosPerfil } from './depoimentos-ui.js';
import { abrirCupons, gerarCupomCliente, abrirPresente, listarCuponsAtivos, enviarCupomZap } from './cupons-ui.js';
import { abrirIdentidade } from './identidade-ui.js';
import { PROTOCOLOS, ACOMPS, acompDoServico, fichaDoServico, FICHAS_NOMES } from './fotos-guiadas.js';
import { carregarFinanceiro, perfilFinanceiroHtml, wirePerfilFinanceiro, aoFinalizarAtendimento, abrirFinanceiro, abrirCampanhas, abrirProdutos, custoServico, salvarCustos, finCfg } from './financeiro-ui.js';
import { temDirect, abrirResponderInstagram, clientesDoInstagram } from './direct-instagram.js';
import { precoAtual, promoAtiva, dataCurta, servicosHoje } from './promo.js';
import * as LF from './leads-funil.js';
import { interesseDe, vendasDoCliente } from './financeiro-ui.js';
import { datasSessoes } from './ficha-sessoes-ui.js';
import { carregarFichas, secaoFichaHtml, wireSecaoFicha, perfilFichaHtml, wirePerfilFicha, statusFichaClienteHtml, oferecerFichaAposAgendar, resumoFicha, verFichaDoCliente, enviarFichaZap, pedirFaltaZap } from './ficha-ui.js';

const DOWS = [
  { k: 1, lbl: 'Seg', full: 'Segunda' }, { k: 2, lbl: 'Ter', full: 'Terça' },
  { k: 3, lbl: 'Qua', full: 'Quarta' }, { k: 4, lbl: 'Qui', full: 'Quinta' },
  { k: 5, lbl: 'Sex', full: 'Sexta' }, { k: 6, lbl: 'Sáb', full: 'Sábado' },
  { k: 0, lbl: 'Dom', full: 'Domingo' },
];
let _cfg = null, _ags = [], _todos = [], _close = null, _diaSel = 1, _semanaOffset = 0;
let _ocupados = new Map();   // intervalos ocupados por dia (agendamentos + compromissos)
let _triagens = [];          // triagens (/triagem/<slug>) — quem só fez a triagem também é cliente
// (27/11) Clientes num lugar só (Élton): a Agenda Online fica só com os HORÁRIOS; clientes, ficha e
// financeiro abrem pelas Fontes de renda › 💆 Atendimentos. Mesma tela, modo 'clientes'.
let _modo = 'agenda', _tituloClientes = '💆 Atendimentos';
// (04/12, Élton) Os cards abrem telas inteiras por cima (_sub), com o voltar do celular.
// (08/12, Élton) 🧭 Gestão de Leads (Kanban, da captação à venda) separada de 👥 Clientes (ações de quem já é cliente).
let _sub = null, _fecharSub = null;
// (05/12, Élton) A Agenda Online também abre DENTRO de Atendimentos (_sub = 'agenda'), com o voltar do celular
const _verAgenda = () => _modo === 'agenda' || _sub === 'agenda';
// (05/12) 💆 Serviços saiu da Agenda e virou card próprio em Atendimentos (abaixo de Produtos).
// Agenda aberta sozinha (fora de Atendimentos) continua mostrando os serviços dentro dela.
const _verServicos = () => _sub === 'servicos';
const _servNaAgenda = () => _modo === 'agenda';
let _hojeAberto = false;   // 🔔 Pra fazer hoje: false = só as 3 mais urgentes
let _canc = [];            // horários cancelados dos últimos 30 dias (pro "remarcar")
const _feitasLocal = () => { try { return JSON.parse(localStorage.getItem('falcon_leads_feitas') || '{}'); } catch { return {}; } };
const _optsFunil = () => ({
  feitas: { ..._feitasLocal(), ...(_cfg?.crm?.feitas || {}) },
  interesseDe: c => { try { return interesseDe(c, _cfg?.servicos || []).itens.map(i => i.nome); } catch { return []; } },
  // sessão registrada ou compra também faz da pessoa uma cliente, mesmo sem horário na Agenda
  datasDe: c => [...datasSessoes(c), ...vendasDoCliente(c).map(v => v.data)],
  sessaoDe: c => datasSessoes(c).length > 0,
  fichaDe: c => resumoFicha(_cfg, c),
  waLink: _waLink,
});
// Cada serviço diz de qual fonte de renda é (servico.fonteId). No modo 'clientes' aberto por uma
// fonte, a lista mostra só quem marcou serviço daquela fonte; a fonte "padrão" também pega quem
// marcou serviço sem fonte (ou só fez a triagem). (Élton, 27/11: "cada horário escolhe a fonte")
let _fonteFiltro = null, _fontePadrao = true, _fontes = [];
function _fonteDoServicoNome(nome) {
  const sv = (_cfg?.servicos || []).find(x => x.nome === nome);
  if (!sv) return null;
  if (sv.fonteId) return sv.fonteId;
  const base = sv.pacoteDe && (_cfg.servicos || []).find(x => x.id === sv.pacoteDe);
  return base?.fonteId || null;
}
// Campos que o editor de serviços controla (o resto, como horarios/destaque/nota, é preservado no Salvar)
const _CAMPOS_DO_EDITOR = new Set(['id', 'nome', 'duracaoMin', 'preco', 'sessoes', 'acomp', 'pacoteDe', 'ficha', 'fonteId']);
let _doInsta = [];   // (28/11) clientes salvas pelo "💬 Responder no Instagram"
function _clientesVis() {
  const cs = _clientes();
  if (_modo !== 'clientes' || !_fonteFiltro) return cs;
  const fontesOk = new Set(_fontes.map(f => f.id));
  return cs.filter(c => {
    const fs = [...(c.ags || []), ...(c.cancelados || [])].map(a => _fonteDoServicoNome(a.servico)).map(f => (f && fontesOk.has(f) ? f : null));
    if (fs.includes(_fonteFiltro)) return true;
    return _fontePadrao && (fs.length === 0 || fs.every(f => !f));
  });
}

// Carrega os slots ocupados do próximo horizonte (pra marcar no editor de semana).
async function _carregarOcupados() {
  try {
    if (!_cfg?.slug) return;
    const hoje = new Date();
    const ate = new Date(hoje); ate.setMonth(ate.getMonth() + (_cfg.horizonte_meses || 3));
    _ocupados = await getSlotsOcupados(_cfg.slug, _isoDe(hoje), _isoDe(ate));
  } catch { /* silencioso: não bloqueia o painel */ }
}

// Ícone oficial do WhatsApp (SVG inline).
const WA_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" style="flex:none"><path d="M17.5 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.06 2.88 1.21 3.08c.15.2 2.09 3.2 5.07 4.49.71.31 1.26.49 1.69.63.71.23 1.35.19 1.86.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.42-.07-.12-.27-.19-.57-.34zM12 2a10 10 0 0 0-8.55 15.2L2 22l4.9-1.28A10 10 0 1 0 12 2zm5.9 15.9A8 8 0 0 1 7.6 19.2l-.28-.17-2.9.76.77-2.83-.18-.29A8 8 0 1 1 17.9 17.9z"/></svg>';

// Link do WhatsApp (Brasil): tira não-dígitos e garante o 55.
function _waLink(zap) {
  let d = String(zap || '').replace(/\D/g, '').replace(/^0+/, '');   // "051 9…" (0 do DDD) também
  if (!d) return null;
  if (!d.startsWith('55') && d.length <= 11) d = '55' + d;
  return `https://wa.me/${d}`;
}
// Agrupa os atendimentos por cliente (chave = WhatsApp, ou nome se não tiver).
// (26/11) Mesmo número escrito de jeitos diferentes = mesma cliente: sem 55 e sem o 9 da frente
// (51 99999-0000 = 5551999990000 = 51 9999-0000). Sem número, junta pelo nome.
const _numChave = d => { d = String(d || '').replace(/\D/g, '').replace(/^0+/, '').replace(/^55(?=\d{10,11}$)/, ''); return d.length === 11 ? d.slice(0, 2) + d.slice(3) : d; };
const _nomeChave = n => String(n || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
function _clientes() {
  const map = new Map();
  for (const a of _todos) {
    const nk = _numChave(a.cliente_contato) || _nomeChave(a.cliente_nome);   // agrupa pelo número normalizado
    if (!nk) continue;
    const key = (a.cliente_contato || '').replace(/\D/g, '') || (a.cliente_nome || '').trim().toLowerCase();   // c.key continua igual (outras telas usam)
    if (!map.has(nk)) map.set(nk, { key, nome: a.cliente_nome, contato: a.cliente_contato, ags: [] });
    const c = map.get(nk);
    c.ags.push(a);
    if (!c.contato && a.cliente_contato) c.contato = a.cliente_contato;   // completa o zap se algum tiver
  }
  // Triagens: liga ao cliente pelo WhatsApp (sem o 55); quem só fez a triagem vira cliente "Só triagem"
  const _k = d => String(d || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  for (const t of _triagens) {
    const dig = _k(t.cliente_digitos || t.cliente_contato);
    if (!dig) continue;
    const nk = _numChave(dig), nm = _nomeChave(t.cliente_nome);
    let c = [...map.values()].find(x => _numChave(x.key) === nk || _numChave(x.contato) === nk)
      || [...map.values()].find(x => !x.contato && nm && _nomeChave(x.nome) === nm);   // cadastrada sem WhatsApp
    if (!c) { c = { key: dig, nome: t.cliente_nome, contato: t.cliente_contato, ags: [] }; map.set(nk, c); }
    if (!c.contato && t.cliente_contato) c.contato = t.cliente_contato;
    (c.triagens = c.triagens || []).push(t);
  }
  // (28/11) Clientes do Instagram: com WhatsApp juntam pela mesma regra; sem, pelo nome ou @
  for (const d of _doInsta) {
    const nk = _numChave(d.contato), nm = _nomeChave(d.nome);
    let c = (nk && [...map.values()].find(x => _numChave(x.key) === nk || _numChave(x.contato) === nk))
      || (nm && [...map.values()].find(x => _nomeChave(x.nome) === nm));
    if (!c) {
      const key = (d.contato || '').replace(/\D/g, '') || `ig:${d.instagram || d.nome || d.id}`;
      c = { key, nome: d.nome || ('@' + String(d.instagram || '').replace(/^@+/, '')), contato: d.contato || null, ags: [] };
      map.set(nk || key, c);
    }
    if (!c.contato && d.contato) c.contato = d.contato;
    c.instagram = d.instagram || c.instagram; c.direct = d;
  }
  // (08/12) Cancelados recentes, separados de c.ags (histórico e financeiro não contam cancelado).
  // Quem foi excluída da lista não volta por causa de um horário cancelado antes da exclusão.
  const excl = _cfg?.crm?.excluidos || {};
  for (const a of _canc) {
    const nk = _numChave(a.cliente_contato) || _nomeChave(a.cliente_nome);
    if (!nk || _cfg?.crm?.apagados?.[a.id] || (excl[nk] && Date.parse(a.created_at) <= Date.parse(excl[nk]))) continue;
    let c = map.get(nk) || [...map.values()].find(x => _numChave(x.contato) === nk || (!a.cliente_contato && _nomeChave(x.nome) === nk));
    if (!c) { c = { key: (a.cliente_contato || '').replace(/\D/g, '') || nk, nome: a.cliente_nome, contato: a.cliente_contato, ags: [] }; map.set(nk, c); }
    (c.cancelados = c.cancelados || []).push(a);
  }
  return [...map.values()].sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
}

// Triagem no perfil: indicação, o que vai agendar, 💡 interesse e as respostas
// (02/12) Controle da triagem no perfil: sempre aparece pra quem tem triagem (respondeu ✅ / ainda não ⏳ + botão de enviar)
const _TRIAGEM_DEPOIS = { V83: '/triagem/V83?modelo=completa&depois=1' };   // triagem de quem JÁ agendou
function _triagemPendenteHtml(c) {
  if (!_TRIAGEM_ZAP[_cfg?.slug]) return '';
  return `<div class="pf-sec"><div class="pf-sec-tit">📝 Triagem de interesses</div><div class="pf-sec-sub">O que ela quer tratar e o que tem interesse em comprar.</div></div><div class="ag-tri" style="margin:4px 0 4px">
    <div class="pf-status pend">⏳ Ainda não respondeu</div>
    ${c.contato ? `<button class="ag-cli-wa-ed" id="agp-tri-enviar" type="button">📤 Enviar triagem pelo WhatsApp</button>`
      : '<div style="font-size:12.5px;color:var(--muted)">Sem WhatsApp: edita o contato pra poder enviar.</div>'}
  </div>`;
}
function _triagemTexto(c) {
  const nome = String(c.nome || '').trim().split(/\s+/)[0];
  const oi = `Oi${nome ? ' ' + nome : ''}!`;
  const depois = _TRIAGEM_DEPOIS[_cfg?.slug];
  if (depois && (c.ags || []).some(a => a.status === 'confirmado'))
    return textoTriagemDepois(c, location.origin + depois);   // mesmo texto das mensagens prontas
  return `${oi} 💜 Antes de agendar, responde essa triagem rapidinha (2 min) pra eu entender teu caso e te indicar o cuidado certo. No final tu já escolhe teu horário:
${_linkTriagemZap()}`;
}
function _triagemPerfilHtml(c) {
  const t = (c.triagens || [])[0];
  if (!t) return _triagemPendenteHtml(c);
  const r = t.respostas || {};
  const quando = (t.respondida_em || t.created_at || '').slice(0, 10);
  const linhas = respostasEmOrdem(r);   // (27/11) na ordem das perguntas
  return `<div class="pf-sec"><div class="pf-sec-tit">📝 Triagem de interesses</div><div class="pf-sec-sub">O que ela quer tratar e o que tem interesse em comprar.</div></div><div class="ag-tri">
    <button class="ag-cli-hist-btn" id="agp-tri-btn" type="button">📝 Ver triagem · ✅ respondida${quando ? ` ${_fmtData(quando)}` : ''} <span class="ag-cli-hist-seta" id="agp-tri-seta">▾</span></button>
    <div id="agp-tri" hidden style="padding:6px 2px 10px;font-size:13.5px;line-height:1.5">
      ${r.indicacao ? `<div>✨ <b>Indicação:</b> ${_esc(r.indicacao)}</div>` : ''}
      ${(r.plano || []).length ? `<div>📅 <b>Quer agendar:</b> ${_esc(r.plano.join(' + '))}</div>` : ''}
      ${(r.interesses || []).length ? `<div>💡 <b>Interesse:</b> ${_esc(r.interesses.join(', '))}</div>` : ''}
      ${linhas.length ? `<div style="margin-top:8px;color:var(--muted)">${linhas.map(([k, v]) => `<div>• <b>${_esc(k)}:</b> ${_esc(v)}</div>`).join('')}</div>` : ''}
      ${(r.caminho || []).length ? `<div style="margin-top:10px"><b>🧭 Caminho da cliente</b>
        <div style="margin-top:4px;color:var(--muted)">${r.caminho.map(c => {
          const d = new Date(c.em); const h = isNaN(d) ? '' : d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
          return `<div>${_esc(h)} · ${_esc(c.p)}</div>`; }).join('')}</div>
        <div style="margin-top:4px;font-size:12px;color:var(--muted)">O último passo é onde ela parou.</div></div>` : ''}
    </div>
  </div>`;
}

// Lista corrida dos atendimentos marcados daqui pra frente (todas as semanas).
function _proximosHtml() {
  const hoje = _hojeISO();
  const prox = _todos.filter(a => a.data >= hoje && a.status === 'confirmado')
    .sort((a, b) => (a.data + a.hora < b.data + b.hora ? -1 : 1));
  if (!prox.length) return '<div class="ag-vazio">Nenhum atendimento marcado. Crie um pelo Ritual.</div>';
  return prox.map(a => {
    const fim = _fimHora(a.hora, a.duracao_min);
    return `<div class="ag-prox" data-detalhe="${_esc(a.id)}">
      <div class="ag-prox-info"><b>${_fmtData(a.data)} · ${_esc(a.hora)}${fim ? `–${fim}` : ''}</b>
        <small>${_esc(a.cliente_nome)}${a.servico ? ` · ${_esc(a.servico)}` : ''}${a.cupom ? ` · 🎟️ ${_esc(a.cupom)}` : ''}</small></div>
      <span class="ag-cli-h-seta">›</span>
    </div>`;
  }).join('');
}

// Editar CONTATO de um cliente: nome + WhatsApp (atualiza TODOS os atendimentos dele).
async function _recarregarClientes() {
  _todos = await getAgendamentosTodos().catch(() => _todos);
  _triagens = await getTriagens().catch(() => _triagens);
  _doInsta = await clientesDoInstagram().catch(() => _doInsta);
  _canc = await getCancelados().catch(() => _canc);
}

// Atendimento EXCLUÍDO (lançado errado) também fica "cancelado" no banco: anota pra não pedir pra remarcar.
async function _anotarApagado(id) {
  if (!_cfg) return;
  const lim = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10);
  const apagados = Object.fromEntries(Object.entries({ ...(_cfg.crm?.apagados || {}), [id]: _hojeISO() }).filter(([, d]) => d >= lim));
  _cfg.crm = { ...(_cfg.crm || {}), apagados };
  await salvarAgendaConfig({ crm: _cfg.crm }).catch(e => console.warn('[leads] crm:', e.message));
}

// (26/11) Excluir a cliente: cancela os atendimentos dela e apaga as triagens.
async function _excluirCliente(c) {
  const n = c.ags.length, t = (c.triagens || []).length;
  const partes = [];
  if (n) partes.push(`${n} atendimento${n > 1 ? 's' : ''} (cancelado${n > 1 ? 's' : ''}, sai do Ritual também)`);
  if (t) partes.push(`${t} triagem${t > 1 ? 's' : ''} (apagada${t > 1 ? 's' : ''})`);
  const ok = await confirmModal({ title: `Excluir ${c.nome || 'cliente'}?`, danger: true, confirmText: 'Excluir',
    message: `Some da lista de clientes: ${partes.join(' e ')}. Não dá pra desfazer.` });
  if (!ok) return;
  try {
    for (const a of c.ags) await excluirAtendimento(a);
    for (const x of (c.triagens || [])) await excluirFicha(x.id);
    const nk = _numChave(c.contato) || _nomeChave(c.nome);
    if (nk) { _cfg.crm = { ...(_cfg.crm || {}), excluidos: { ...(_cfg.crm?.excluidos || {}), [nk]: new Date().toISOString() } }; await salvarAgendaConfig({ crm: _cfg.crm }); }
    await _recarregarClientes(); desenhar(); showToast('🗑️ Cliente excluída', 'success');
  } catch (e) { showToast('Erro: ' + e.message, 'error'); }
}

// (26/11) Juntar com outro cliente (a mesma pessoa apareceu 2 vezes): passa tudo pro nome e WhatsApp da escolhida.
function _juntarCliente(c) {
  const outros = _clientes().filter(x => x.key !== c.key).sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt', { sensitivity: 'base' }));
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = 'ag-juntar-ov';
  ov.innerHTML = `<div class="modal ag-fmodal"><div class="ag-fcorpo">
    <div class="ag-fhead">🔗 Juntar ${_esc(c.nome || 'cliente')} com…</div>
    <div class="ag-cli-perfil-sub">Escolha a cliente que é a mesma pessoa. Os atendimentos e triagens passam pra ela.</div>
    <div class="ag-cli-busca" style="margin-top:10px"><span class="ag-cli-lupa">🔍</span><input id="agj-busca" placeholder="Buscar cliente…" autocomplete="off"></div>
    <div class="ag-cli-lista" id="agj-lista" style="max-height:50vh;overflow:auto">
      ${outros.map(x => `<button class="ag-cli-row" data-juntar="${_esc(x.key)}" data-nome="${_esc((x.nome || '').toLowerCase())}" type="button">
        <div class="ag-cli-row-info"><b>${_esc(x.nome)}</b><small>${x.contato ? _esc(x.contato) : 'sem WhatsApp'} · ${x.ags.length} atend.${(x.triagens || []).length ? ' · 📝 triagem ✅' : _TRIAGEM_ZAP[_cfg?.slug] ? ' · 📝 sem triagem' : ''}</small></div><span class="ag-cli-row-ch">›</span></button>`).join('')}
    </div>
    <div class="ag-fbtns"><button class="btn-secondary" id="agj-fechar" type="button">Fechar</button></div>
  </div></div>`;
  document.body.appendChild(ov);
  const close = trapModalBack(() => ov.remove());
  ov.addEventListener('click', e => { if (e.target === ov) close(); });
  ov.querySelector('#agj-fechar').onclick = () => close();
  ov.querySelector('#agj-busca').oninput = e => { const q = e.target.value.trim().toLowerCase();
    ov.querySelectorAll('[data-juntar]').forEach(b => { b.hidden = !!q && !b.dataset.nome.includes(q); }); };
  ov.querySelectorAll('[data-juntar]').forEach(b => b.onclick = async () => {
    const alvo = outros.find(x => x.key === b.dataset.juntar); if (!alvo) return;
    const ok = await confirmModal({ title: 'Juntar as duas?', confirmText: 'Juntar',
      message: `"${c.nome}" vira "${alvo.nome}"${alvo.contato ? ` (${alvo.contato})` : ''}. Os atendimentos e triagens ficam todos numa cliente só.` });
    if (!ok) return;
    try {
      const nome = alvo.nome, contato = alvo.contato || c.contato || '';
      await atualizarCliente([...c.ags, ...alvo.ags].map(a => a.id), { nome, contato });
      for (const t of [...(c.triagens || []), ...(alvo.triagens || [])]) await ligarFichaCliente(t.id, { nome, contato });
      await _recarregarClientes(); close(); desenhar(); showToast('🔗 Clientes juntadas', 'success');
    } catch (e) { showToast('Erro: ' + e.message, 'error'); }
  });
}

async function _editarZapCliente(c) {
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = 'ag-zap-ov';
  ov.innerHTML = `<div class="modal ag-fmodal"><div class="ag-fcorpo">
    <div class="ag-fhead">✏️ Editar contato</div>
    <label class="input-field"><div class="input-field-label">Nome do cliente</div>
      <input id="agz-nome" value="${_esc(c.nome || '')}" placeholder="Nome"></label>
    <label class="input-field"><div class="input-field-label">WhatsApp</div>
      <input id="agz-num" inputmode="tel" value="${_esc(c.contato || '')}" placeholder="(DDD) 9 9999-9999"></label>
    <div class="ag-fbtns">
      <button class="btn-secondary" id="agz-cancelar" type="button">Fechar</button>
      <button class="btn-primary" id="agz-salvar" type="button">Salvar</button>
    </div>
  </div></div>`;
  document.body.appendChild(ov);
  const close = trapModalBack(() => ov.remove());
  ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
  ov.querySelector('#agz-cancelar').onclick = () => close();
  ov.querySelector('#agz-salvar').onclick = async () => {
    const nome = ov.querySelector('#agz-nome').value.trim();
    const num = ov.querySelector('#agz-num').value.trim();
    if (nome.length < 2) { showToast('Escreva o nome do cliente', 'info'); return; }
    const btn = ov.querySelector('#agz-salvar'); btn.disabled = true; btn.textContent = 'Salvando…';
    try {
      await atualizarCliente([...c.ags, ...(c.cancelados || [])].map(a => a.id), { nome, contato: num });
      for (const t of (c.triagens || [])) await ligarFichaCliente(t.id, { nome, contato: num });   // quem só fez triagem também
      await _recarregarClientes();
      close(); desenhar(); showToast('✅ Contato atualizado', 'success');
    } catch (e) { showToast('Erro: ' + e.message, 'error'); if (btn.isConnected) { btn.disabled = false; btn.textContent = 'Salvar'; } }
  };
}

// 👥 Clientes: a lista mostra quem já é cliente; a busca acha todo mundo (com a etapa de cada uma).
function _clientesHtml() {
  const o = _optsFunil();
  const cs = _clientesVis().sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt', { sensitivity: 'base' }));
  if (!cs.length) return '<div class="ag-vazio">Nenhum cliente ainda. Quem for atendido pela primeira vez ou comprar algo aparece aqui.</div>';
  const pend = new Set(LF.pendentesClientes(cs, o).map(x => x.c.key));
  const linhas = cs.map(c => ({ c, cli: LF.ehCliente(c, o) })), n = linhas.filter(x => x.cli).length;
  return `
    ${LF.praFazerHtml(cs, o, _hojeAberto)}
    <div class="lg-col-tit"><span>📋 Lista completa</span><span class="lg-col-n">${n}</span></div>
    <div class="ag-cli-busca">
      <span class="ag-cli-lupa">🔍</span>
      <input id="ag-cli-search" placeholder="Buscar cliente ou lead…" autocomplete="off">
    </div>
    <div class="ag-cli-lista" id="ag-cli-lista">
      ${linhas.map(({ c, cli }) => `<button class="ag-cli-row" data-cli-open="${_esc(c.key)}" data-nome="${_esc((c.nome || '').toLowerCase())}"${cli ? '' : ' data-so-busca style="display:none"'} type="button">
        <div class="ag-cli-row-info"><b>${_esc(c.nome)}</b>
          <small>${LF.etapaDe(c, o)} · ${c.ags.length} atend.${c.contato ? '' : ' · <span class="ag-sem-zap">sem WhatsApp</span>'}${_TRIAGEM_ZAP[_cfg?.slug] ? ((c.triagens || []).length ? ' · 📝 triagem ✅' : ' · 📝 sem triagem') : ''}${statusFichaClienteHtml(_cfg, c)}</small></div>
        ${pend.has(c.key) ? '<span class="lg-sino" aria-label="Tem ação pendente">🔔<i></i></span>' : ''}<span class="ag-cli-row-ch">›</span>
      </button>`).join('')}
      <div class="ag-cli-vazio-busca" id="ag-cli-nada"${n ? ' hidden' : ''}>${n ? 'Ninguém com esse nome.' : 'Ninguém virou cliente ainda. Quem está a caminho fica na 🧭 Gestão de Leads.'}</div>
    </div>`;
}

// Redesenha SÓ a seção da ficha (não perde o que foi digitado e não salvo na Agenda).
function _redesenharFicha() {
  const box = document.querySelector('#agenda-ov .fi-secao'); if (!box) return;
  box.outerHTML = secaoFichaHtml(_cfg, _clientes());
  wireSecaoFicha(document.querySelector('#agenda-ov .ag-corpo'), { cfg: _cfg, clientes: _clientes(), redesenhar: _redesenharFicha });
}

// Perfil do cliente (popup): contato + ações + histórico retrátil.
function _popupCliente(c) {
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = 'ag-cliperfil-ov';
  document.body.appendChild(ov);
  const close = trapModalBack(() => ov.remove());
  ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
  _pintarPerfil(ov, c, close);
}
// Desenha (ou redesenha no lugar, sem fechar) o perfil dentro do popup.
function _pintarPerfil(ov, c, close) {
  const wa = _waLink(c.contato);
  ov.innerHTML = `<div class="modal ag-fmodal"><div class="ag-fcorpo">
    <div class="ag-fhead">${_esc(c.nome)}</div>
    <div class="ag-cli-perfil-sub">${LF.etapaDe(c, _optsFunil())} · ${c.ags.length} atendimento${c.ags.length === 1 ? '' : 's'}${c.contato ? ` · ${_esc(c.contato)}` : ' · sem WhatsApp'}</div>
    <div class="pf-sec"><div class="pf-sec-tit">⚙️ Ações do cliente</div></div>
    <div class="ag-cli-acoes" style="margin:8px 0 8px">
      ${wa ? `<a class="ag-cli-wa" href="${wa}" target="_blank" rel="noopener">${WA_SVG} Chamar no WhatsApp</a>` : ''}
      <button class="ag-cli-wa-ed" id="agp-editar" type="button">✏️ Editar contato</button>
      <button class="ag-cli-wa-ed" id="agp-cupom" type="button">🎟️ Gerar cupom</button>
      <button class="ag-cli-wa-ed" id="agp-juntar" type="button">🔗 Juntar com outro cliente</button>
      <button class="ag-cli-wa-ed ag-cli-excluir" id="agp-excluir" type="button">🗑️ Excluir cliente</button>
    </div>
    ${perfilFinanceiroHtml(c, { servicos: servicosHoje(_cfg) })}
    ${perfilFichaHtml(_cfg, c)}
    ${depoimentosPerfilHtml()}
    ${_triagemPerfilHtml(c)}
    <div class="pf-sec"><div class="pf-sec-tit">🗂️ Mensagens e histórico</div><div class="pf-sec-sub">Mensagens prontas pro WhatsApp e todos os atendimentos dela.</div></div>
    ${mensagensPerfilHtml(c)}
    <button class="ag-cli-hist-btn" id="agp-hist-btn" type="button">📋 Histórico de atendimentos <span class="ag-cli-hist-seta" id="agp-hist-seta">▾</span></button>
    <div class="ag-hist-lista" id="agp-hist" hidden>
      ${c.ags.map((a, i) => { const fim = _fimHora(a.hora, a.duracao_min); return `<div class="ag-cli-h${i > 0 ? ' div' : ''}">
        <span>${_fmtData(a.data)} · ${_esc(a.hora)}${fim ? `–${fim}` : ''}${a.servico ? ` · ${_esc(a.servico)}` : ''}${a.status === 'finalizado' ? ' · ✅' : a.status === 'faltou' ? ' · 🚫' : ''}</span>
      </div>`; }).join('')}
    </div>
    <div class="ag-fbtns"><button class="btn-primary" id="agp-ok" type="button">Fechar</button></div>
  </div></div>`;
  ov.querySelector('#agp-ok').onclick = () => close();
  // (26/11) abre a próxima tela só depois do "voltar" do perfil (antes ela abria e fechava na hora)
  const _depois = fn => { close(); setTimeout(fn, 250); };
  ov.querySelector('#agp-editar').onclick = () => _depois(() => _editarZapCliente(c));
  ov.querySelector('#agp-juntar').onclick = () => _depois(() => _juntarCliente(c));
  ov.querySelector('#agp-excluir').onclick = () => _depois(() => _excluirCliente(c));
  ov.querySelector('#agp-cupom').onclick = () => gerarCupomCliente(c, { linkAgenda: _cfg?.slug ? _linkPublico() : '' });
  wirePerfilFicha(ov, _cfg, c, { clientes: _clientes(), redesenhar: _redesenharFicha,
    // 📅 Agendar próxima sessão (ou reagendar a que já está marcada): salvou → atualiza o perfil no mesmo tratamento
    agendar: (ag, sugestao, tratId) => _formAgendamento(ag, { sugestao, onSaved: () => {
      if (document.querySelector('#agenda-ov .ag-corpo')) desenhar();
      _pintarPerfil(ov, _clientes().find(x => x.key === c.key) || { ...c, ags: [] }, close);
      [...ov.querySelectorAll('[data-trat]')].find(x => x.dataset.trat === tratId)?.scrollIntoView({ block: 'center' });
    } }) });
  wireDepoimentosPerfil(ov, c);
  // compras/pagamentos: depois de salvar, reabre o perfil atualizado
  wirePerfilFinanceiro(ov, c, { servicos: servicosHoje(_cfg), aoMudar: () => {
    close(); const novo = _clientes().find(x => x.key === c.key); if (novo) _popupCliente(novo);
  } });
  wireMensagensPerfil(ov, _cfg, c);
  ov.querySelector('#agp-tri-enviar')?.addEventListener('click', () => {
    const wa = _waLink(c.contato); if (!wa) return;
    window.open(wa + '?text=' + encodeURIComponent(_triagemTexto(c)), '_blank');
  });
  ov.querySelector('#agp-tri-btn')?.addEventListener('click', () => {
    const h = ov.querySelector('#agp-tri'); const s = ov.querySelector('#agp-tri-seta');
    const abrir = h.hidden; h.hidden = !abrir; if (s) s.textContent = abrir ? '▴' : '▾';
  });
  ov.querySelector('#agp-hist-btn').onclick = () => {
    const h = ov.querySelector('#agp-hist'); const s = ov.querySelector('#agp-hist-seta');
    const abrir = h.hidden; h.hidden = !abrir; if (s) s.textContent = abrir ? '▴' : '▾';
  };
}

const _esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const _fmtData = iso => { try { const [, m, d] = iso.split('-'); return `${d}/${m}`; } catch { return iso; } };
const _hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const _SEML = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const _fmtDataLonga = iso => { try { const [y, m, d] = iso.split('-').map(Number); const dt = new Date(y, m - 1, d); return `${_SEML[dt.getDay()]}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`; } catch { return iso; } };
const _fimHora = (hora, dur) => { if (!dur) return null; const [h, m] = hora.split(':').map(Number); const t = h * 60 + m + dur; return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
const _difMin = (a, b) => { try { const [h1, m1] = a.split(':').map(Number); const [h2, m2] = b.split(':').map(Number); return (h2 * 60 + m2) - (h1 * 60 + m1); } catch { return 0; } };

// Renderiza os campos de agendamento DENTRO de um container (inline no modal de
// compromisso do Ritual) — NÃO abre pop-up novo. Devolve helpers pra ler/salvar.
export async function montarAgendaInline(container, { dataISO } = {}) {
  try {
    if (!_cfg) [_cfg, _todos] = await Promise.all([getAgendaConfig(), getAgendamentosTodos().catch(() => [])]);
    if (!Array.isArray(_cfg.servicos)) _cfg.servicos = [];
  } catch (e) { showToast('Não deu pra carregar a agenda: ' + e.message, 'error'); }
  const servs = _cfg?.servicos || [];
  const cls = _clientes();
  container.innerHTML = `
    ${cls.length ? `<label class="input-field"><div class="input-field-label">Cliente já cadastrado?</div>
      <select id="mi-cli"><option value="">— novo cliente —</option>
        ${cls.map(c => `<option value="${_esc(c.key)}">${_esc(c.nome)}${c.contato ? ` · ${_esc(c.contato)}` : ''}</option>`).join('')}
      </select></label>` : ''}
    <label class="input-field"><div class="input-field-label">Nome do cliente</div>
      <input id="mi-nome" placeholder="Nome"></label>
    <label class="input-field"><div class="input-field-label">WhatsApp <span style="color:var(--muted);font-weight:500">(opcional)</span></div>
      <input id="mi-zap" inputmode="tel" placeholder="(DDD) 9 9999-9999"></label>
    ${servs.length ? `<label class="input-field"><div class="input-field-label">Serviço</div>
      <select id="mi-serv"><option value="">— sem serviço —</option>
        ${servs.map(s => `<option value="${_esc(s.id)}" data-dur="${s.duracaoMin || 60}">${_esc(s.nome)} · ${s.duracaoMin || 60}min${precoAtual(_cfg, s) != null ? ` · R$ ${_preco(precoAtual(_cfg, s))}` : ''}</option>`).join('')}
      </select></label>` : ''}`;
  container.querySelector('#mi-cli')?.addEventListener('change', (e) => {
    const c = cls.find(x => x.key === e.target.value);
    if (c) { container.querySelector('#mi-nome').value = c.nome || ''; container.querySelector('#mi-zap').value = c.contato || ''; }
  });
  return {
    onServico(cb) { container.querySelector('#mi-serv')?.addEventListener('change', () => cb(this.duracaoServico())); },
    duracaoServico() { const o = container.querySelector('#mi-serv')?.selectedOptions?.[0]; return o && o.value ? (parseInt(o.dataset.dur, 10) || null) : null; },
    async salvar({ hora, horaFim }) {
      const nome = (container.querySelector('#mi-nome')?.value || '').trim();
      const zap = (container.querySelector('#mi-zap')?.value || '').trim();
      const servId = container.querySelector('#mi-serv')?.value || '';
      if (nome.length < 2) { showToast('Escreva o nome do cliente', 'info'); return null; }
      if (!hora) { showToast('Escolha o horário de início', 'info'); return null; }
      const serv = servs.find(s => s.id === servId) || null;
      let dur = serv?.duracaoMin || null;
      if (horaFim) { const d = _difMin(hora, horaFim); if (d > 0) dur = d; }
      const patch = { id: null, data: dataISO, hora, cliente_nome: nome, cliente_contato: zap, servico: serv?.nome || null, preco: serv ? precoAtual(_cfg, serv) : null, duracao_min: dur };
      const novoId = await salvarAgendamentoManual(patch);
      marcarAgendamentoVisto(novoId);   // o dono criou → não é "novo" pra ele
      await sincronizarCompromissos().catch(() => {});
      oferecerFichaAposAgendar(_cfg, { nome, contato: zap, servico: serv?.nome });   // cliente sem ficha? pergunta se manda
      return patch;
    },
  };
}
function _waLembrete(ag) {
  const wa = _waLink(ag.cliente_contato); if (!wa) return null;
  const msg = `Oi ${ag.cliente_nome || ''}! Passando pra lembrar do seu atendimento em ${_fmtData(ag.data)} às ${ag.hora}${ag.servico ? ` (${ag.servico})` : ''}. Até lá! 🦅`;
  return `${wa}?text=${encodeURIComponent(msg)}`;
}
const _linkPublico = () => `${location.origin}/agenda-online/${_cfg.slug}`;
// Formulário (triagem) de quem tem um: link curto que marca a origem WhatsApp no painel de Campanhas
const _TRIAGEM_ZAP = { V83: '/agenda-online/ale-zap' };
// Link do cupom: pela triagem quando a profissional tem uma (a triagem leva o código até a agenda)
const _linkCupom = () => _TRIAGEM_ZAP[_cfg?.slug] ? location.origin + _TRIAGEM_ZAP[_cfg.slug] : null;   // link do zap (repassa o ?cupom= pra triagem)
let _cupomEnvio = null, _cupomLigado = false, _cuponsAtivos = null, _cupomDestino = 'triagem';   // chave "Enviar com cupom": cupom escolhido ({ c, restam })
const _linkTriagemZap = () => _TRIAGEM_ZAP[_cfg?.slug] ? location.origin + _TRIAGEM_ZAP[_cfg.slug] : null;
const _turno = h => (h < '12:00' ? 'manha' : h < '18:00' ? 'tarde' : 'noite');
const _sid = () => 's' + Math.random().toString(36).slice(2, 8);
const _preco = v => (v == null || v === '' ? '' : Number(v).toFixed(2).replace('.', ','));
// ─── DISPONIBILIDADE POR SEMANA ──────────────────────────────
// offset 0 = semana atual = PADRÃO (`disponibilidade`), que se repete pra frente.
// offset ≥1 = semana específica: exceção guardada em `semanas[<segunda ISO>]`
// (materializada a partir do padrão no 1º ajuste). Semana sem exceção segue o padrão.
const _pad2 = n => String(n).padStart(2, '0');
const _isoDe = d => `${d.getFullYear()}-${_pad2(d.getMonth() + 1)}-${_pad2(d.getDate())}`;
// Segunda-feira da semana (offset em semanas a partir de hoje) — bate com date_trunc('week') do Postgres.
function _segundaDaSemana(offset = 0) {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  const dow = (d.getDay() + 6) % 7;            // 0=segunda .. 6=domingo
  d.setDate(d.getDate() - dow + offset * 7);
  return d;
}
const _segundaISO = (offset = 0) => _isoDe(_segundaDaSemana(offset));
// Data real de um dia-da-semana (k: 0=dom..6=sáb) dentro da semana do offset atual.
function _dataDoDia(k, offset = _semanaOffset) {
  const seg = _segundaDaSemana(offset);
  const delta = (k + 6) % 7;                   // segunda=0 .. domingo=6
  const d = new Date(seg); d.setDate(seg.getDate() + delta);
  return d;
}
// Objeto de disponibilidade EFETIVO da semana atual (só leitura): exceção ou padrão.
function _dispRead() {
  if (_semanaOffset === 0) return _cfg.disponibilidade || {};
  const wk = _cfg.semanas?.[_segundaISO(_semanaOffset)];
  return wk != null ? wk : (_cfg.disponibilidade || {});
}
// Objeto pra ESCREVER (materializa a exceção da semana a partir do padrão).
function _dispWrite() {
  if (_semanaOffset === 0) return (_cfg.disponibilidade ||= {});
  if (!_cfg.semanas) _cfg.semanas = {};
  const key = _segundaISO(_semanaOffset);
  if (_cfg.semanas[key] == null) _cfg.semanas[key] = JSON.parse(JSON.stringify(_cfg.disponibilidade || {}));
  return _cfg.semanas[key];
}
const _temExcecao = () => _semanaOffset > 0 && _cfg.semanas?.[_segundaISO(_semanaOffset)] != null;
const _horasDoDia = k => (_dispRead()?.[String(k)] || []).slice().sort();
// (16/12, Élton) PERÍODO DE ATENDIMENTO: "das 15:00 às 20:00" em vez de horário por horário.
// Fica em disp.faixas = { dow: [["15:00","20:00"]] } e vira a lista de inícios a cada 30 min
// (15:00, 15:30 … 20:00) em disp[dow] — a agenda pública e o servidor seguem lendo a lista de sempre,
// e o que já foi agendado (com a duração do serviço) e os compromissos dela bloqueiam sozinhos.
const PASSO_FAIXA = 30;
const _mDe = h => { const [a, b] = String(h).split(':').map(Number); return a * 60 + (b || 0); };
const _hDe = m => `${_pad2(Math.floor(m / 60))}:${_pad2(m % 60)}`;
const _faixasDoDia = k => (_dispRead()?.faixas?.[String(k)] || []).map(f => f.slice());
const _dentroDeFaixa = (h, fx) => fx.some(([a, b]) => _mDe(h) >= _mDe(a) && _mDe(h) <= _mDe(b));
function _inicios(fx) { const out = []; for (const [a, b] of fx) for (let m = _mDe(a); m <= _mDe(b); m += PASSO_FAIXA) out.push(_hDe(m)); return out; }
// Regrava o dia: inícios de todos os períodos + os horários avulsos que ficam fora deles
function _gravarFaixas(disp, dia, fx) {
  const avulsos = (disp[dia] || []).filter(h => !_dentroDeFaixa(h, _faixasDoDia(_diaSel)) && !_dentroDeFaixa(h, fx));
  if (fx.length) { (disp.faixas ||= {})[dia] = fx; } else if (disp.faixas) { delete disp.faixas[dia]; if (!Object.keys(disp.faixas).length) delete disp.faixas; }
  const tudo = [...new Set([..._inicios(fx), ...avulsos])].sort();
  if (tudo.length) disp[dia] = tudo; else delete disp[dia];
}
// copia/limpa o período junto quando liga/desliga um dia
const _tiraFaixa = (base, k) => { if (base.faixas) { delete base.faixas[k]; if (!Object.keys(base.faixas).length) delete base.faixas; } };
// Rótulo da semana: "Toda semana (padrão)" no offset 0, senão "01–07 set".
const _MESES3 = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
function _labelSemana() {
  if (_semanaOffset === 0) return 'Toda semana (padrão)';
  const seg = _segundaDaSemana(_semanaOffset);
  const dom = new Date(seg); dom.setDate(seg.getDate() + 6);
  const mA = _MESES3[seg.getMonth()], mB = _MESES3[dom.getMonth()];
  return mA === mB
    ? `${_pad2(seg.getDate())}–${_pad2(dom.getDate())} ${mB}`
    : `${_pad2(seg.getDate())} ${mA} – ${_pad2(dom.getDate())} ${mB}`;
}

// ─── NOVOS AGENDAMENTOS (feitos pelos clientes) ──────────────
// Marca quais agendamentos o dono já viu (localStorage por aparelho). Quando
// chega um novo pelo link, mostra um popup na abertura do app.
const _VISTOS_KEY = 'falcon_ag_vistos';
function _vistosSet() { try { return new Set(JSON.parse(localStorage.getItem(_VISTOS_KEY) || '[]')); } catch { return new Set(); } }
export function marcarAgendamentoVisto(id) {
  if (!id) return;
  const s = _vistosSet(); s.add(id);
  try { localStorage.setItem(_VISTOS_KEY, JSON.stringify([...s].slice(-800))); } catch {}
}
function _marcarVistos(ids) { const s = _vistosSet(); ids.forEach(i => s.add(i)); try { localStorage.setItem(_VISTOS_KEY, JSON.stringify([...s].slice(-800))); } catch {} }

// Checa se há agendamentos novos (do cliente, ainda não vistos) e mostra o popup.
// Na PRIMEIRA vez cria a linha de base (marca tudo como visto, sem popup).
export async function checarNovosAgendamentos() {
  let todos = [];
  try { todos = await getAgendamentosTodos(); } catch { return; }
  const hoje = _hojeISO();
  const relevantes = todos.filter(a => a.status === 'confirmado' && a.data >= hoje);
  const primeiraVez = localStorage.getItem(_VISTOS_KEY) == null;
  if (primeiraVez) { _marcarVistos(relevantes.map(a => a.id)); return; }
  const seen = _vistosSet();
  const novos = relevantes.filter(a => !seen.has(a.id))
    .sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
  if (!novos.length) return;
  _popupNovosAgendamentos(novos);
}

function _popupNovosAgendamentos(novos) {
  if (document.getElementById('ag-novos-ov')) return;
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = 'ag-novos-ov';
  ov.innerHTML = `<div class="modal ag-novos">
    <div class="ag-novos-head">📅 ${novos.length === 1 ? 'Novo agendamento!' : `${novos.length} novos agendamentos!`}</div>
    <div class="ag-novos-sub">Um cliente marcou pelo seu link da Agenda:</div>
    <div class="ag-novos-lista">
      ${novos.map(a => { const fim = _fimHora(a.hora, a.duracao_min); return `<div class="ag-novos-item">
        <div class="ag-novos-nome">${_esc(a.cliente_nome)}</div>
        ${a.servico ? `<div class="ag-novos-serv">💆 ${_esc(a.servico)}</div>` : ''}
        <div class="ag-novos-quando">${_fmtDataLonga(a.data)} · <b>${_esc(a.hora)}${fim ? `–${fim}` : ''}</b></div>
      </div>`; }).join('')}
    </div>
    <div class="modal-actions"><button class="btn-primary" id="ag-novos-ok" type="button">Entendi</button></div>
  </div>`;
  document.body.appendChild(ov);
  const fechar = () => { _marcarVistos(novos.map(a => a.id)); close(); };
  const close = trapModalBack(() => ov.remove());
  ov.querySelector('#ag-novos-ok').onclick = fechar;
  ov.addEventListener('click', (e) => { if (e.target === ov) fechar(); });
}

export async function abrirAgenda(opts) {
  _modo = opts?.modo === 'clientes' ? 'clientes' : 'agenda';
  if (_modo === 'clientes' && opts?.titulo) _tituloClientes = opts.titulo;
  _fonteFiltro = _modo === 'clientes' ? (opts?.fonteId || null) : null;
  _fontePadrao = opts?.padrao !== false;
  _sub = null; _fecharSub = null;
  _diaSel = new Date().getDay(); // começa no dia de hoje
  _semanaOffset = 0;             // começa na semana atual (padrão)
  const ov = document.createElement('div');
  ov.className = 'modal-overlay';
  ov.id = 'agenda-ov';
  ov.innerHTML = `<div class="modal ag-modal"><div class="ag-corpo"><div class="ag-load">Carregando…</div></div></div>`;
  document.body.appendChild(ov);
  ov.addEventListener('click', (e) => { if (e.target === ov) _close?.(); });
  _close = trapModalBack(() => ov.remove());
  try {
    [_cfg, _ags, _todos] = await Promise.all([getAgendaConfig(), getAgendamentos().catch(() => []), getAgendamentosTodos().catch(() => [])]);
    if (!_cfg.disponibilidade || typeof _cfg.disponibilidade !== 'object') _cfg.disponibilidade = {};
    if (!_cfg.semanas || typeof _cfg.semanas !== 'object') _cfg.semanas = {};
    if (!Array.isArray(_cfg.servicos)) _cfg.servicos = [];
    sincronizarCompromissos().catch(() => {}); // garante que os recebidos viraram compromissos no Ritual
    _marcarVistos((_todos || []).map(a => a.id));   // abriu a agenda = viu os agendamentos
    await _carregarOcupados();   // slots já tomados (agendamentos + compromissos) pra marcar no editor
    await carregarFichas(_cfg);  // fichas de atendimento (se a profissão estiver escolhida)
    _triagens = await getTriagens().catch(() => []);   // quem fez a triagem (/triagem/<slug>)
    _doInsta = await clientesDoInstagram().catch(() => []);   // quem chegou pelo Direct e foi salva
    _canc = await getCancelados().catch(() => []);     // cancelou há pouco: oferecer remarcar
    await carregarFinanceiro().catch(() => {});        // vendas, custos e campanhas
    _fontes = await import('./renda.js').then(R => R.lerFontes()).then(fs => fs.filter(f => f.tipo !== 'grupo')).catch(() => []);
  } catch (e) {
    const c = ov.querySelector('.ag-corpo');
    if (c) c.innerHTML = `<div class="ag-erro">Não deu pra carregar a agenda.<br><small>${_esc(e.message)}</small><br><br><small>Se aparecer erro de tabela/função, o SQL da agenda ainda não foi rodado no Supabase.</small></div>`;
    return;
  }
  desenhar();
}

// (06/12, Élton) 📣 Campanhas saiu daqui e foi pra raiz do Negócios. A parte "de onde vieram as
// clientes" (triagem → agendou → pagou) abre de lá, com os mesmos dados da agenda.
export async function abrirOrigemClientes() {
  [_cfg, _todos] = await Promise.all([getAgendaConfig(), getAgendamentosTodos().catch(() => [])]);
  _triagens = await getTriagens().catch(() => []);
  _doInsta = await clientesDoInstagram().catch(() => []);
  return abrirCampanhas({ clientes: _clientes(), slug: _cfg?.slug || '' });
}

// Blocos retráteis da Agenda (estilo Ritual: borda colorida à esquerda). O aberto/fechado
// fica guardado no aparelho. Conteúdo fechado continua no DOM (o Salvar lê os campos).
const _BLOCOS_PADRAO = { proximos: true };
let _blocosAbertos = (() => { try { return { ..._BLOCOS_PADRAO, ...JSON.parse(localStorage.getItem('falcon_agenda_blocos') || '{}') }; } catch { return { ..._BLOCOS_PADRAO }; } })();
function _bloco(id, titulo, conteudo, extra = '') {
  const ab = !!_blocosAbertos[id];
  return `<section class="ag-bloco${ab ? ' aberto' : ''}" data-bloco="${id}">
    <button class="ag-bloco-tit" type="button" aria-expanded="${ab}"><span>${titulo}</span>${extra}<span class="ag-bloco-seta">${ab ? '▴' : '▾'}</span></button>
    <div class="ag-bloco-corpo"${ab ? '' : ' hidden'}>${conteudo}</div>
  </section>`;
}
function _wireBlocos(corpo) {
  corpo.querySelectorAll('.ag-bloco-tit:not(.ag-link-tit)').forEach(b => b.addEventListener('click', () => {
    const sec = b.closest('.ag-bloco'), id = sec.dataset.bloco, ab = !_blocosAbertos[id];
    _blocosAbertos[id] = ab;
    try { localStorage.setItem('falcon_agenda_blocos', JSON.stringify(_blocosAbertos)); } catch { /* sem storage */ }
    sec.classList.toggle('aberto', ab); b.setAttribute('aria-expanded', ab);
    sec.querySelector('.ag-bloco-corpo').hidden = !ab; b.querySelector('.ag-bloco-seta').textContent = ab ? '▴' : '▾';
    if (ab && id === 'dias') { pintarTabs(); pintarDiaEditor(); }
  }));
}

function desenhar() {
  const corpo = document.querySelector('#agenda-ov .ag-corpo');
  if (!corpo) return;

  corpo.innerHTML = `
    <div class="ag-header">
      <button class="fr-voltar" id="ag-back" type="button" aria-label="Voltar"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M11 19l-7-7 7-7"/></svg></button>
      <div class="ag-title">${_verServicos() ? '💆 Serviços' : _sub === 'promo' ? '🏷️ Promoção' :!_verAgenda() ? (_sub === 'leads' ? '🧭 Gestão de Leads' : _sub === 'clientes' ? '👥 Clientes' : _sub === 'ficha' ? '📋 Ficha de atendimento' : _esc(_tituloClientes)) : '📅 Agenda Online'}</div>
    </div>
    <div class="ag-scroll">
      ${_verServicos() ? _servicosHtml() : _sub === 'promo' ? `<div data-bloco="promo">${_promoHtml()}</div>` : !_verAgenda() ? _corpoClientes() : `${_bloco('dados', '⚙️ Dados da agenda', `
      <label class="input-field"><div class="input-field-label">Título (o que o cliente vê)</div>
        <input id="ag-titulo" value="${_esc(_cfg.titulo || '')}" placeholder="Ex: Agende sua sessão"></label>
      <label class="input-field"><div class="input-field-label">📍 Endereço de atendimento <span class="ag-lbl-opt">— aparece pro cliente ao agendar</span></div>
        <input id="ag-endereco" value="${_esc(_cfg.endereco || '')}" placeholder="Ex: Rua das Flores, 123 — Centro, Porto Alegre"></label>
      <label class="input-field"><div class="input-field-label">💬 Seu WhatsApp <span class="ag-lbl-opt">— depois de agendar, a cliente te manda a confirmação aqui</span></div>
        <input id="ag-whatsapp" inputmode="tel" value="${_esc(_cfg.whatsapp || '')}" placeholder="(DDD) 9 9999-9999"></label>

      <label class="input-field"><div class="input-field-label">Duração padrão (quando o cliente não escolhe um serviço)</div>
        <select id="ag-dur">
          ${[30, 45, 60, 90, 120].map(m => `<option value="${m}" ${_cfg.duracao_min === m ? 'selected' : ''}>${m} min</option>`).join('')}
        </select></label>

      <label class="input-field"><div class="input-field-label">⏱️ Intervalo entre atendimentos <span class="ag-lbl-opt">— folga pra arrumar a sala. Se um atendimento passar da hora, o próximo horário se ajusta sozinho</span></div>
        <select id="ag-intervalo">
          ${[0, 10, 15, 20, 30].map(m => `<option value="${m}" ${(Number(_cfg.intervalo_min) || 0) === m ? 'selected' : ''}>${m ? m + ' min' : 'Sem intervalo'}</option>`).join('')}
        </select></label>

      <label class="input-field"><div class="input-field-label">Até quando o cliente pode marcar? <span class="ag-lbl-opt">— quanto tempo pra frente o link mostra</span></div>
        <select id="ag-horizonte">
          ${[1, 2, 3, 6].map(m => `<option value="${m}" ${(_cfg.horizonte_meses || 3) === m ? 'selected' : ''}>${m === 1 ? '1 mês' : m + ' meses'}</option>`).join('')}
        </select></label>
      <button class="fi-btn" id="ag-idv" type="button">🎨 Identidade visual (cores e logo)</button>
      <label class="ag-ativar">
        <input type="checkbox" id="ag-ativo" ${_cfg.ativo ? 'checked' : ''}>
        <span><b>Agenda ativa</b> — ligada, o link funciona e as pessoas podem agendar.</span>
      </label>`)}

      ${_servNaAgenda() ? _bloco('servicos', '💆 Serviços que você oferece', _servicosHtml()) : ''}

      ${_servNaAgenda() ? _bloco('promo', '🏷️ Promoção', _promoHtml(), promoAtiva(_cfg) ? `<span class="ag-tit-qtd">até ${dataCurta(_cfg.promo.ate)}</span>` : '') : ''}

      ${_bloco('dias', '📆 Dias e horários', `
      <div class="ag-serv-sub">Dia desligado não aparece pro cliente.</div>
      <div class="ag-diassem" id="ag-diassem">
        ${DOWS.map(d => `<button class="ag-diasem" data-diasem="${d.k}" type="button">${d.lbl}</button>`).join('')}
      </div>
      <div class="ag-horario">
        <button class="ag-horario-head" id="ag-horario-tog" type="button" aria-expanded="false" aria-controls="ag-horario-lista">
          <span class="ag-horario-tit">🕒 Horário de atendimento</span><span class="ag-horario-res" id="ag-horario-res"></span><span class="ag-horario-seta" aria-hidden="true">▾</span></button>
        <div class="ag-horario-lista" id="ag-horario-lista" hidden></div>
      </div>
      <div class="ag-sub-tit">Horários livres pro cliente marcar</div>
      <div class="ag-serv-sub">Use as setas pra abrir semanas futuras.</div>
      <div class="ag-sem-nav">
        <button class="ag-sem-arrow" id="ag-sem-prev" type="button" aria-label="Semana anterior">‹</button>
        <div class="ag-sem-label" id="ag-sem-label">Toda semana (padrão)</div>
        <button class="ag-sem-arrow" id="ag-sem-next" type="button" aria-label="Próxima semana">›</button>
      </div>
      <div class="ag-sem-hint" id="ag-sem-hint"></div>
      <div class="ag-tabs" id="ag-tabs">
        ${DOWS.map(d => `<button class="ag-tab" data-tab="${d.k}" type="button"><span class="ag-tab-dow">${d.lbl}</span><span class="ag-tab-data"></span><i class="ag-tab-dot"></i></button>`).join('')}
      </div>
      <div class="ag-dia-editor" id="ag-dia-editor"></div>`)}

      ${_bloco('link', '🔗 Seu link', `
      <div class="ag-serv-sub">Põe na bio do Instagram.</div>
      <div class="ag-link-box">
        <input id="ag-link" readonly value="${_esc(_linkPublico())}">
        <button id="ag-copiar" class="btn-secondary" type="button">Copiar</button>
      </div>
      ${_linkTriagemZap() ? `<div class="ag-serv-sub" style="margin-top:14px">📝 Formulário (triagem): manda pra cliente antes de agendar.</div>
      <div class="ag-link-box">
        <input id="ag-link-tri" readonly value="${_esc(_linkTriagemZap())}">
        <button id="ag-copiar-tri" class="btn-secondary" type="button">Copiar</button>
      </div>
      ` : ''}
      <button class="ag-chipbtn ${_cupomLigado ? 'on' : ''}" id="ag-cup-tog" type="button" role="switch" aria-checked="${_cupomLigado}" style="margin-top:12px"><span class="ag-cup-rot"><span class="ag-cup-ic" aria-hidden="true">🎟️</span>Enviar com cupom</span><span class="ag-switch" aria-hidden="true"></span></button>
      <div id="ag-cup-sel"></div>
      ${_linkTriagemZap() || _cupomEnvio ? `<button id="ag-zap-tri" class="btn-primary" type="button" style="margin-top:8px">📲 Enviar link no WhatsApp</button>` : ''}`)}

      ${_bloco('proximos', '📅 Próximos atendimentos', `<div class="ag-lista">${_proximosHtml()}</div>`, `<span class="ag-tit-qtd">${_ags.length}</span>`)}`}
    </div>
    ${!_verAgenda() && !_verServicos() ? '' : `<div class="ag-rodape">
      <button class="btn-primary" id="ag-salvar" type="button">Salvar</button>
    </div>`}`;
  wireFixos(corpo);
  _wireBlocos(corpo);
  if (_verServicos()) { pintarServicos(); return; }
  if (!_verAgenda()) return;
  pintarTabs();
  pintarDiasSemana();
  pintarDiaEditor();
  pintarServicos();
}

// Conteúdo do 💆 Serviços (usado no card próprio e, na Agenda sozinha, dentro do bloco)
function _servicosHtml() {
  return `<div class="ag-serv-sub">O cliente escolhe o serviço e a duração vem daqui.<br><b>Custo:</b> quanto te custa fazer (material, óleos), só você vê. <b>Sessões:</b> 1 = sessão avulsa, 5 = pacote de 5. <b>📸 Fotos:</b> o tipo de foto (e medidas) que o app pede nas sessões.</div>
      <div class="ag-servs" id="ag-servs"></div>
      <button class="ag-serv-add-btn" id="ag-serv-add" type="button">➕ Adicionar serviço</button>`;
}

// Modo 'clientes' (Negócios › 💆 Atendimentos): os cards e as telas que eles abrem.
function _corpoClientes() {
  if (_sub === 'leads') return LF.funilHtml(_clientesVis(), _optsFunil());
  if (_sub === 'clientes') return `<div class="ag-lista">${_clientesHtml()}</div>`;
  if (_sub === 'ficha') return secaoFichaHtml(_cfg, _clientes());
  const cs = _clientesVis(), o = _optsFunil();
  const nLeads = cs.filter(c => ![null, 'cliente'].includes(LF.colunaDe(c, o))).length, pLeads = LF.pendentesLeads(cs, o).length;
  const nCli = cs.filter(c => LF.ehCliente(c, o)).length, pCli = LF.pendentesClientes(cs, o).length;
  const sino = n => (n ? '<span class="lg-sino lg-sino-hub" aria-label="Tem ação pendente">🔔<i></i></span>' : '');
  const card = (attr, ic, tit, sub, tag = '') => `<button class="fr-hubcard" ${attr} type="button"><span class="fr-hub-ic">${ic}</span><span class="fr-hub-tx"><b>${tit}</b><small>${sub}</small></span>${tag}</button>`;
  return `<div class="mt-hub lg-hub">
    ${_fonteFiltro ? card('id="ag-camp"', '📣', 'Campanhas', 'Os anúncios desse negócio e os contatos que chegaram') : ''}
    ${card('data-lg-sub="leads"', '🧭', 'Gestão de Leads', `${nLeads} a caminho${pLeads ? ` · 🔔 ${pLeads} pra fazer` : ' · do primeiro contato até virar cliente'}`, sino(pLeads))}
    ${card('data-lg-sub="clientes"', '👥', 'Clientes', `${nCli === 1 ? '1 cliente' : nCli + ' clientes'}${pCli ? ` · 🔔 ${pCli} pra fazer` : ' · fichas, tratamentos e histórico'}`, sino(pCli))}
    ${card('data-lg-sub="agenda"', '📅', 'Agenda Online', 'Seu link de agendamento e horários')}
    ${card('id="ag-fin"', '💰', 'Financeiro', 'Vendas, custos e lucro do mês')}
    ${card('id="ag-prod"', '🧴', 'Produtos', 'O que você vende além dos atendimentos')}
    ${card('data-lg-sub="servicos"', '💆', 'Serviços', 'O que você atende: duração, preço e custo')}
    ${card('id="ag-cup"', '🎟️', 'Cupons', 'Descontos e cortesias')}
    ${card('data-lg-sub="promo"', '🏷️', 'Promoção', promoAtiva(_cfg) ? `✅ ${_esc(_cfg.promo.nome || 'Valendo')} até ${dataCurta(_cfg.promo.ate)}` : 'Preço especial até uma data (ex.: Black Friday)')}
    ${card('id="ag-pres"', '🎁', 'Cartão-presente', 'Uma sessão de presente pra alguém')}
    ${temDirect(_cfg) ? card('id="ag-direct"', '💬', 'Responder no Instagram', 'Respostas prontas pro Direct') : ''}
    ${card('data-lg-sub="ficha"', '📋', 'Ficha de atendimento', 'A ficha das suas clientes')}
  </div>`;
}

// Redesenha sem perder o lugar (a coluna do Kanban e a rolagem)
function _redesenharNoLugar() {
  const q = x => document.querySelector(`#agenda-ov ${x}`), x = q('.lg-funil')?.scrollLeft || 0, y = q('.ag-scroll')?.scrollTop || 0;
  desenhar();
  if (q('.lg-funil')) q('.lg-funil').scrollLeft = x;
  if (q('.ag-scroll')) q('.ag-scroll').scrollTop = y;
}
function _abrirSub(s) {
  _sub = s; _hojeAberto = false;
  if (s === 'agenda') { _diaSel = new Date().getDay(); _semanaOffset = 0; }
  _fecharSub = trapModalBack(() => { _sub = null; _fecharSub = null; desenhar(); });
  desenhar();
  document.querySelector('#agenda-ov .ag-scroll')?.scrollTo(0, 0);
}
// ✓ Feito numa ação do funil: grava no agenda_config.crm (e no aparelho, de reserva)
async function _marcarFeita(k) {
  const feitas = { ..._optsFunil().feitas, [k]: _hojeISO() };
  const lim = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10);
  for (const [kk, v] of Object.entries(feitas)) if (v < lim) delete feitas[kk];
  _cfg.crm = { ...(_cfg.crm || {}), feitas };
  try { localStorage.setItem('falcon_leads_feitas', JSON.stringify(feitas)); } catch { /* sem storage */ }
  _redesenharNoLugar();
  try { await salvarAgendaConfig({ crm: _cfg.crm }); } catch (e) { console.warn('[leads] crm:', e.message); }
}

// Marca no card "Dias que você atende" os dias que têm horário no PADRÃO.
function pintarDiasSemana() {
  const base = _cfg.disponibilidade || {};
  document.querySelectorAll('#agenda-ov .ag-diasem').forEach(b => {
    const k = b.dataset.diasem;
    b.classList.toggle('on', (base[String(k)] || []).length > 0);
  });
  // Chave "Atendo de Seg a Sex": ligada quando Seg–Sex estão ligados e Sáb/Dom não.
  const on = k => (base[k] || []).length > 0;
  const segsex = ['1', '2', '3', '4', '5'].every(on) && !on('6') && !on('0');
  const sw = document.querySelector('#agenda-ov #ag-segsex');
  if (sw) { sw.classList.toggle('on', segsex); sw.setAttribute('aria-checked', segsex ? 'true' : 'false'); }
  pintarHorario();
}
// (16/12, Élton) HORÁRIO DE ATENDIMENTO retrátil no topo (estilo MenuWhats): fechado mostra o resumo,
// aberto lista cada dia ligado com o período; tocar no dia muda o período dele (no PADRÃO).
const _ORDEM = [1, 2, 3, 4, 5, 6, 0];
function _txtDia(base, k) {
  const fx = base.faixas?.[String(k)] || [], hs = base[String(k)] || [];
  if (!hs.length) return '';
  if (fx.length) { const av = hs.filter(h => !_dentroDeFaixa(h, fx)); return fx.map(([a, b]) => `${a} às ${b}`).join(' e ') + (av.length ? ` + ${av.length} avulso${av.length > 1 ? 's' : ''}` : ''); }
  return hs.length <= 3 ? hs.join(', ') : `${hs[0]} a ${hs[hs.length - 1]} (${hs.length} horários)`;
}
function pintarHorario() {
  const lista = document.querySelector('#agenda-ov #ag-horario-lista'), res = document.querySelector('#agenda-ov #ag-horario-res');
  if (!lista || !res) return;
  const base = _cfg.disponibilidade || {};
  const on = _ORDEM.filter(k => (base[String(k)] || []).length);
  const lbl = k => DOWS.find(d => d.k === k);
  const txts = [...new Set(on.map(k => _txtDia(base, k)))];
  const seguidos = on.length > 1 && on.every((k, i) => !i || _ORDEM.indexOf(k) === _ORDEM.indexOf(on[i - 1]) + 1);
  res.textContent = !on.length ? 'nenhum dia ligado'
    : `${on.length === 1 ? lbl(on[0]).lbl : seguidos ? `${lbl(on[0]).lbl} a ${lbl(on[on.length - 1]).lbl}` : `${on.length} dias`}${txts.length === 1 ? ' · ' + txts[0] : ''}`;
  lista.innerHTML = _ORDEM.map(k => { const d = lbl(k), t = _txtDia(base, k);
    return t ? `<button class="ag-horario-dia" type="button" data-hdia="${k}"><b>${d.full}</b><span>${_esc(t)}</span><i aria-hidden="true">✎</i></button>`
      : `<div class="ag-horario-dia fechado"><b>${d.full}</b><span>Fechado</span></div>`; }).join('')
    + (on.length > 1 ? `<button class="ag-linkbtn" id="ag-horario-igual" type="button">📋 Mesmo horário de ${lbl(on[0]).full} em todos os dias</button>` : '')
    + `<div class="ag-serv-sub" style="margin-top:6px">Toque num dia pra mudar o horário. Pra ligar ou desligar um dia, use os botões acima.</div>`;
  const comPadrao = fn => { const o = _semanaOffset, d = _diaSel; _semanaOffset = 0; try { fn(); } finally { _semanaOffset = o; _diaSel = d; } };
  lista.querySelectorAll('[data-hdia]').forEach(b => b.onclick = async () => {
    const k = Number(b.dataset.hdia), d = lbl(k), atual = (base.faixas?.[String(k)] || [])[0] || [(base[String(k)] || [])[0] || '09:00', (base[String(k)] || []).slice(-1)[0] || '18:00'];
    const a = await openTimePicker(atual[0], { title: `${d.full}: começo a atender às` }); if (!a) return;
    const f = await openTimePicker(atual[1], { title: `${d.full}: último horário às` }); if (!f) return;
    if (_mDe(f) <= _mDe(a)) { showToast('O último horário tem que ser depois do primeiro', 'info'); return; }
    comPadrao(() => { _diaSel = k; const disp = (_cfg.disponibilidade ||= {}); delete disp[String(k)]; _tiraFaixa(disp, String(k)); _gravarFaixas(disp, String(k), [[a, f]]); });
    pintarDiasSemana(); pintarTabs(); pintarDiaEditor();
  });
  const igual = lista.querySelector('#ag-horario-igual');
  if (igual) igual.onclick = () => {
    const k0 = String(on[0]), disp = (_cfg.disponibilidade ||= {});
    const fx = (disp.faixas?.[k0] || []).map(x => x.slice()), hs = (disp[k0] || []).slice();
    comPadrao(() => { for (const k of on.slice(1).map(String)) { _diaSel = Number(k); delete disp[k]; _tiraFaixa(disp, k); if (fx.length) _gravarFaixas(disp, k, fx.map(x => x.slice())); else disp[k] = hs.slice(); } });
    pintarDiasSemana(); pintarTabs(); pintarDiaEditor();
    showToast(`Horário de ${lbl(on[0]).full} copiado pros outros dias. Toque em Salvar.`, 'success');
  };
}
// Horários de Seg–Sex guardados ao desligar a chave, pra religar com os mesmos.
let _segsexRef = null;
// Horários "de referência" pra ligar um dia novo (primeiro dia do padrão que tem horário).
function _refTimes() {
  const base = _cfg.disponibilidade || {};
  for (const d of DOWS) { const arr = base[String(d.k)]; if (Array.isArray(arr) && arr.length) return arr.slice(); }
  return null;
}

// Handlers que existem uma vez só (tabs, fechar, copiar, salvar, cancelar).
// (28/11) PROMOÇÃO configurável: nome, válida até e preço na promoção de cada serviço.
// Agenda pública, triagem e mensagens leem daqui; passou da data → preço normal.
function _promoHtml() {
  const p = _cfg.promo || {};
  const servs = (_cfg.servicos || []).filter(sv => (sv.nome || '').trim());   // pacotes também: salvar aqui regrava todos os preços da promoção
  const st = promoAtiva(_cfg) ? `✅ Valendo até ${dataCurta(p.ate)}` : p.ate ? `⏸️ Terminou em ${dataCurta(p.ate)}: valem os preços normais` : 'Sem promoção: valem os preços normais';
  return `
    <div class="ag-serv-sub">Ex.: Black Friday. Até a data, o serviço com preço aqui sai por esse preço na agenda, na triagem e nas mensagens. Depois volta sozinho pro preço normal. Pra estender, é só trocar a data.</div>
    <div class="ag-promo-st">${st}</div>
    <div class="dm-2col">
      <label class="input-field"><div class="input-field-label">Nome da promoção</div><input id="pr-nome" value="${_esc(p.nome || '')}" placeholder="Ex: Black Friday"></label>
      <label class="input-field"><div class="input-field-label">Vale até (inclusive)</div><input id="pr-ate" type="date" value="${_esc(p.ate || '')}"></label>
    </div>
    <div class="ag-sub-tit">Preço na promoção</div>
    <div class="ag-serv-sub">Deixe vazio o serviço que não entra.</div>
    ${servs.map(sv => `<label class="ag-promo-linha"><span>${_esc(sv.nome)}<small>${sv.preco != null ? `normal R$ ${_preco(sv.preco)}` : 'sem preço normal'}</small></span>
      <input class="ag-serv-preco" data-pr-serv="${_esc(sv.id)}" type="text" inputmode="decimal" value="${p.precos?.[sv.id] != null ? _preco(p.precos[sv.id]) : ''}" placeholder="—"></label>`).join('')}
    <div class="ag-fbtns"><button class="btn-secondary" id="pr-limpar" type="button">Encerrar promoção</button><button class="btn-primary" id="pr-salvar" type="button">Salvar promoção</button></div>`;
}
function _wirePromo(corpo) {
  const sec = corpo.querySelector('[data-bloco="promo"]'); if (!sec) return;
  const gravar = async (promo, btn) => {
    btn.disabled = true; const t = btn.textContent; btn.textContent = 'Salvando…';
    try {
      await salvarAgendaConfig({ promo });
      _cfg.promo = promo; desenhar(); showToast(promo ? '✅ Promoção salva' : 'Promoção encerrada: valem os preços normais', 'success');
    } catch (e) { showToast('Erro: ' + e.message, 'error'); if (btn.isConnected) { btn.disabled = false; btn.textContent = t; } }
  };
  sec.querySelector('#pr-salvar')?.addEventListener('click', e => {
    const nome = sec.querySelector('#pr-nome').value.trim(), ate = sec.querySelector('#pr-ate').value;
    const precos = {};
    sec.querySelectorAll('[data-pr-serv]').forEach(i => { const v = String(i.value).replace(',', '.').trim(); if (v !== '' && !isNaN(Number(v))) precos[i.dataset.prServ] = Number(v); });
    if (!nome || !ate) { showToast('Preencha o nome e a data da promoção', 'info'); return; }
    if (!Object.keys(precos).length) { showToast('Coloque o preço na promoção de pelo menos um serviço', 'info'); return; }
    gravar({ nome, ate, precos }, e.currentTarget);
  });
  sec.querySelector('#pr-limpar')?.addEventListener('click', e => gravar(null, e.currentTarget));
}

function wireFixos(corpo) {
  _wirePromo(corpo);
  // history.back() (não _close direto): assim o popstate chega ANTES da remoção
  // do overlay, e a guarda do hub Ferramentas (if #agenda-ov return) funciona —
  // senão o hub fechava junto e caía na Home. Igual ao back físico do Android.
  corpo.querySelector('#ag-back')?.addEventListener('click', () => history.back());
  corpo.querySelectorAll('.ag-tab').forEach(t => {
    t.addEventListener('click', () => { _diaSel = parseInt(t.dataset.tab, 10); pintarTabs(); pintarDiaEditor(); });
  });
  // Setas de navegação de semana (‹ ›): offset 0 = padrão; ≥1 = semana específica.
  const _sp = corpo.querySelector('#ag-sem-prev'); if (_sp) _sp.onclick = () => { if (_semanaOffset > 0) { _semanaOffset--; pintarTabs(); pintarDiaEditor(); } };
  const _sn = corpo.querySelector('#ag-sem-next'); if (_sn) _sn.onclick = () => { if (_semanaOffset < 13) { _semanaOffset++; pintarTabs(); pintarDiaEditor(); } };
  // Card "Dias que você atende" (mexe no PADRÃO): liga/desliga um dia da semana.
  corpo.querySelectorAll('.ag-diasem').forEach(b => b.addEventListener('click', () => {
    const k = String(b.dataset.diasem);
    const base = (_cfg.disponibilidade ||= {});
    if ((base[k] || []).length > 0) { delete base[k]; _tiraFaixa(base, k); }        // desliga
    else {
      const ref = _refTimes();
      if (!ref) { showToast('Adicione horários em um dia primeiro', 'info'); return; }
      base[k] = ref.slice();                                    // liga com os horários de referência
      const refK = DOWS.find(d => (base[String(d.k)] || []).length && String(d.k) !== k)?.k;
      if (refK != null && base.faixas?.[String(refK)]) (base.faixas ||= {})[k] = base.faixas[String(refK)].map(f => f.slice());
    }
    pintarDiasSemana(); pintarTabs(); pintarDiaEditor();
  }));
  corpo.querySelector('#ag-horario-tog')?.addEventListener('click', (e) => {
    const lista = corpo.querySelector('#ag-horario-lista'), abre = lista.hidden;
    lista.hidden = !abre; e.currentTarget.setAttribute('aria-expanded', String(abre));
    e.currentTarget.classList.toggle('aberto', abre);
  });
  corpo.querySelector('#ag-segsex')?.addEventListener('click', (e) => {
    const base = (_cfg.disponibilidade ||= {});
    if (e.currentTarget.classList.contains('on')) {             // desliga: tira Seg–Sex
      _segsexRef = _refTimes();
      ['1', '2', '3', '4', '5'].forEach(k => { delete base[k]; });
      pintarDiasSemana(); pintarTabs(); pintarDiaEditor();
      showToast('Seg a Sex desligados', 'info');
      return;
    }
    const ref = _refTimes() || _segsexRef;
    if (!ref) { showToast('Adicione horários em um dia primeiro', 'info'); return; }
    ['1', '2', '3', '4', '5'].forEach(k => { if (!(base[k] || []).length) base[k] = ref.slice(); });
    delete base['6']; delete base['0'];
    pintarDiasSemana(); pintarTabs(); pintarDiaEditor();
    showToast('Seg a Sex ligados', 'success');
  });
  // Chave "Enviar com cupom": liga → a lista de cupons abre aqui embaixo; toca no cupom → vai junto no link
  const linhaCup = ({ c, restam }) => `<button type="button" class="cp-cup cp-cup-esc" data-cupid="${_esc(c.id)}" aria-pressed="${_cupomEnvio?.c.id === c.id}" ${restam ? '' : 'disabled'}>
    <b>${_esc(c.codigo)}${_cupomEnvio?.c.id === c.id ? ' ✓' : ''}</b> <span>${c.desconto >= 100 ? 'integral' : c.desconto + '%'} · ${restam ? `resta${restam === 1 ? '' : 'm'} ${restam} de ${c.limite}` : 'acabou'}</span>
    ${c.cliente_nome || c.descricao ? `<small>${_esc(c.cliente_nome ? 'Só pra ' + c.cliente_nome : c.descricao)}</small>` : ''}</button>`;
  const pintaCupom = () => {
    const tog = corpo.querySelector('#ag-cup-tog'), box = corpo.querySelector('#ag-cup-sel'); if (!tog || !box) return;
    tog.classList.toggle('on', _cupomLigado); tog.setAttribute('aria-checked', _cupomLigado);
    box.innerHTML = !_cupomLigado ? ''
      : !_cuponsAtivos ? '<div class="fi-vazio">Carregando os cupons…</div>'
      : _cuponsAtivos.length ? `<div class="ag-serv-sub" style="margin-top:8px">Toca no cupom que vai junto no link:</div><div class="cp-lista">${_cuponsAtivos.map(linhaCup).join('')}</div>`
      : '<div class="fi-vazio">Nenhum cupom ativo. Crie em 🎟️ Cupons.</div>';
    // Depois de escolher o cupom: pra onde o link leva (só quem tem triagem escolhe; senão vai direto pra agenda)
    if (_cupomLigado && _cupomEnvio && _linkCupom()) box.insertAdjacentHTML('beforeend', `<div class="ag-serv-sub" style="margin-top:12px">Pra onde o link leva?</div>
      <div class="ag-dest">
        <button type="button" data-dest="triagem" aria-pressed="${_cupomDestino === 'triagem'}"><b>📝 Pela triagem</b><small>Cliente nova: responde as perguntas e depois agenda</small></button>
        <button type="button" data-dest="agenda" aria-pressed="${_cupomDestino === 'agenda'}"><b>📅 Direto na agenda</b><small>Já é cliente e sabe o que quer</small></button>
      </div>`);
    box.querySelectorAll('[data-dest]').forEach(b => b.onclick = () => { _cupomDestino = b.dataset.dest; pintaCupom(); });
    box.querySelectorAll('[data-cupid]').forEach(b => b.onclick = () => {
      const r = _cuponsAtivos.find(x => x.c.id === b.dataset.cupid); if (!r) return;
      _cupomEnvio = r;
      box.querySelectorAll('[data-cupid]').forEach(x => x.setAttribute('aria-pressed', x === b));
      showToast(`🎟️ Cupom ${r.c.codigo} adicionado`, 'success');
      setTimeout(pintaCupom, 250);
    });
    let zap = corpo.querySelector('#ag-zap-tri');
    if (!zap && _cupomEnvio) { box.insertAdjacentHTML('afterend', '<button id="ag-zap-tri" class="btn-primary" type="button" style="margin-top:8px">📲 Enviar link no WhatsApp</button>'); corpo.querySelector('#ag-zap-tri').addEventListener('click', compartilhar); }
    if (zap && !_cupomEnvio && !_linkTriagemZap()) zap.remove();
  };
  corpo.querySelector('#ag-cup-tog')?.addEventListener('click', async () => {
    _cupomLigado = !_cupomLigado;
    if (!_cupomLigado) { _cupomEnvio = null; pintaCupom(); return; }
    pintaCupom();
    try { _cuponsAtivos = await listarCuponsAtivos(); } catch (e) { _cuponsAtivos = []; showToast(e.message, 'error'); }
    pintaCupom();
  });
  pintaCupom();
  corpo.querySelector('#ag-copiar-tri')?.addEventListener('click', async () => {
    const inp = corpo.querySelector('#ag-link-tri');
    try { await navigator.clipboard.writeText(inp.value); showToast('🔗 Link copiado!', 'success'); }
    catch { inp.focus(); inp.select(); showToast('Segure no link e copie', 'info'); }
  });
  function compartilhar() {
    if (_cupomLigado && !_cupomEnvio) { showToast('Toca num cupom da lista primeiro', 'info'); return; }
    if (_cupomEnvio) { { const tri = !!_linkCupom() && _cupomDestino === 'triagem'; enviarCupomZap(_cupomEnvio.c, tri ? _linkCupom() : _linkPublico(), _cupomEnvio.restam, tri); } return; }
    const txt = `Oi! 💜 Antes de agendar, responde essa triagem rapidinha (2 min) pra eu entender teu caso e te indicar o cuidado certo. No final tu já escolhe teu horário:
${_linkTriagemZap()}`;
    window.open('https://wa.me/?text=' + encodeURIComponent(txt), '_blank');
  }
  corpo.querySelector('#ag-zap-tri')?.addEventListener('click', compartilhar);
  const _cp = corpo.querySelector('#ag-copiar'); if (_cp) _cp.onclick = async () => {
    const inp = corpo.querySelector('#ag-link');
    try { await navigator.clipboard.writeText(inp.value); showToast('🔗 Link copiado!', 'success'); }
    catch { inp.focus(); inp.select(); showToast('Segure no link e copie', 'info'); }
  };
  corpo.querySelectorAll('[data-cancel]').forEach(b => {
    b.addEventListener('click', async () => {
      const ok = await confirmModal({ title: 'Cancelar este agendamento?', message: 'O horário fica livre pra outra pessoa marcar.', confirmText: 'Sim, cancelar', cancelText: 'Voltar', danger: true });
      if (!ok) return;
      try {
        await cancelarAgendamento(b.dataset.cancel);
        _ags = _ags.filter(a => a.id !== b.dataset.cancel); await _recarregarClientes();
        desenhar();
        showToast('Agendamento cancelado', 'info');
      } catch (e) { showToast('Erro: ' + e.message, 'error'); }
    });
  });
  corpo.querySelector('#ag-add-ag')?.addEventListener('click', () => _formAgendamento(null));
  corpo.querySelectorAll('[data-edit]').forEach(b => {
    b.addEventListener('click', (e) => { e.stopPropagation(); _formAgendamento(_todos.find(a => a.id === b.dataset.edit)); });
  });
  corpo.querySelectorAll('[data-detalhe]').forEach(row => {
    row.addEventListener('click', () => { const a = _todos.find(x => x.id === row.dataset.detalhe); if (a) abrirDetalheAtendimento(a); });
  });
  // 💆 Atendimentos: cards que abrem tela inteira, botões da ficha no Kanban e o ✓ Feito das ações
  corpo.querySelectorAll('[data-lg-sub]').forEach(b => b.addEventListener('click', () => _abrirSub(b.dataset.lgSub)));
  corpo.querySelector('[data-lg-mais]')?.addEventListener('click', () => { _hojeAberto = !_hojeAberto; _redesenharNoLugar(); });
  corpo.querySelectorAll('[data-lg-ficha]').forEach(b => b.addEventListener('click', async () => {
    const c = _clientes().find(x => x.key === b.dataset.cli); if (!c) return;
    if (b.dataset.lgFicha === 'ver') return verFichaDoCliente(_cfg, c, { clientes: _clientes(), redesenhar: _redesenharNoLugar });
    if (b.dataset.lgFicha === 'enviar') return enviarFichaZap(_cfg, c, b);
    if (await pedirFaltaZap(_cfg, c, b)) _redesenharNoLugar();
  }));
  corpo.querySelectorAll('[data-parar]').forEach(x => x.addEventListener('click', e => e.stopPropagation()));
  corpo.querySelectorAll('[data-acao-feita]').forEach(b => b.addEventListener('click', () => _marcarFeita(b.dataset.acaoFeita)));
  // Clicar num cliente abre o perfil (popup).
  corpo.querySelectorAll('[data-cli-open]').forEach(b => {
    b.addEventListener('click', () => { const c = _clientes().find(x => x.key === b.dataset.cliOpen); if (c) _popupCliente(c); });
  });
  // Busca de clientes (filtra a lista por nome).
  const busca = corpo.querySelector('#ag-cli-search');
  if (busca) busca.addEventListener('input', () => {
    const q = busca.value.trim().toLowerCase();
    let visiveis = 0;
    corpo.querySelectorAll('#ag-cli-lista .ag-cli-row').forEach(row => {
      const ok = q ? (row.dataset.nome || '').includes(q) : !('soBusca' in row.dataset);
      row.style.display = ok ? '' : 'none';
      if (ok) visiveis++;
    });
    const nada = corpo.querySelector('#ag-cli-nada');
    if (nada) nada.hidden = visiveis > 0;
  });
  const _sa = corpo.querySelector('#ag-serv-add'); if (_sa) _sa.onclick = () => {
    _syncServicos();
    _cfg.servicos.push({ id: _sid(), nome: '', duracaoMin: 60, preco: null });
    pintarServicos();
  };
  const _sv = corpo.querySelector('#ag-salvar'); if (_sv) _sv.onclick = salvar;
  // Agenda → Clientes: fecha a agenda e abre o card 💆 Atendimentos (cria se ainda não existe)
  corpo.querySelector('#ag-ir-clientes')?.addEventListener('click', () => {
    history.back();
    setTimeout(async () => {
      try { (await import('./renda-ui.js')).abrirAtendimentos(); }
      catch (e) { abrirAgenda({ modo: 'clientes' }); }
    }, 320);
  });
  corpo.querySelector('#ag-fin')?.addEventListener('click', () => abrirFinanceiro({ clientes: _clientesVis(), servicos: servicosHoje(_cfg), fonteId: _fonteFiltro }));
  corpo.querySelector('#ag-camp')?.addEventListener('click', async () => {
    const f = _fontes.find(x => x.id === _fonteFiltro) || { id: _fonteFiltro, nome: 'Atendimentos' };
    (await import('./anuncios.js')).abrirCampanhasDoNegocio({ ...f, tipo: 'atendimentos', padrao: _fontePadrao });
  });
  corpo.querySelector('#ag-direct')?.addEventListener('click', () => abrirResponderInstagram(_cfg, {
    aoMudarClientes: async () => { await _recarregarClientes(); desenhar(); } }));
  corpo.querySelector('#ag-prod')?.addEventListener('click', () => abrirProdutos());
  const _optsCupom = () => ({ servicos: (_cfg.servicos || []).filter(s => !s.pacoteDe), marca: (String(_cfg.titulo || '').split(' · ')[1] || _cfg.titulo || '').trim(), linkAgenda: _linkPublico(), linkCupom: _linkCupom(), cfg: _cfg });
  corpo.querySelector('#ag-idv')?.addEventListener('click', () => abrirIdentidade(_cfg));
  corpo.querySelector('#ag-cup')?.addEventListener('click', () => abrirCupons(_optsCupom()));
  corpo.querySelector('#ag-pres')?.addEventListener('click', () => abrirPresente(_optsCupom()));
  wireSecaoFicha(corpo, { cfg: _cfg, clientes: _clientes(), redesenhar: _redesenharFicha });
}

// Lê os inputs das linhas de serviço de volta pro _cfg.servicos (antes de re-render/salvar).
function _syncServicos() {
  const box = document.querySelector('#ag-servs');
  if (!box) return;
  box.querySelectorAll('.ag-serv').forEach(row => {
    const s = _cfg.servicos.find(x => x.id === row.dataset.sid);
    if (!s) return;
    s.nome = row.querySelector('.ag-serv-nome').value;
    s.duracaoMin = parseInt(row.querySelector('.ag-serv-dur').value, 10) || 60;
    const p = row.querySelector('.ag-serv-preco').value.replace(',', '.').trim();
    s.preco = p === '' ? null : Number(p);
    const cu = (row.querySelector('.ag-serv-custo')?.value || '').replace(',', '.').trim();
    s._custo = cu === '' ? 0 : (Number(cu) || 0);
    s.sessoes = Math.max(1, parseInt(row.querySelector('.ag-serv-sess')?.value, 10) || 1);
    const fsel = row.querySelector('.ag-serv-fonte'); if (fsel) { if (fsel.value) s.fonteId = fsel.value; else delete s.fonteId; }
    const ac = row.querySelectorAll('.ag-acomp'); if (ac.length) s.acomp = [...ac].filter(b => b.classList.contains('on')).map(b => b.dataset.acomp);
    const fi = row.querySelector('.ag-ficha.on'); if (fi) s.ficha = fi.dataset.ficha;
    // 📦 Pacote dentro do serviço: vira um item escondido (pacoteDe = id do serviço) que a
    // agenda pública mostra como opção do serviço. O id fica o mesmo (vendas e agendamentos apontam pra ele).
    const pacOn = row.querySelector('.ag-pac-on')?.classList.contains('on');
    const pacIdx = _cfg.servicos.findIndex(x => x.pacoteDe === s.id);
    if (pacOn) {
      const n = Math.max(2, parseInt(row.querySelector('.ag-pac-sess')?.value, 10) || 5);
      const pp = (row.querySelector('.ag-pac-preco')?.value || '').replace(',', '.').trim();
      const curto = String(s.nome || '').split(' – ')[0].split(' (')[0].trim();
      const pac = { ...(pacIdx >= 0 ? _cfg.servicos[pacIdx] : { id: s.id + 'p' }), nome: `Pacote ${curto} – ${n} sessões`, duracaoMin: s.duracaoMin,
        preco: pp === '' ? null : Number(pp), sessoes: n, pacoteDe: s.id, ...(Array.isArray(s.acomp) ? { acomp: s.acomp } : {}) };
      if (pacIdx >= 0) _cfg.servicos[pacIdx] = pac; else _cfg.servicos.push(pac);
    } else if (pacIdx >= 0 && row.querySelector('.ag-pac-on')) {
      _cfg.servicos.splice(pacIdx, 1);
    }
  });
}

function pintarServicos() {
  const box = document.querySelector('#ag-servs');
  if (!box) return;
  const base = _cfg.servicos.filter(s => !s.pacoteDe);
  const pacDe = s => _cfg.servicos.find(x => x.pacoteDe === s.id) || null;
  box.innerHTML = base.length ? base.map(s => { const pc = pacDe(s); return `
    <div class="ag-serv" data-sid="${s.id}">
      <input class="ag-serv-nome" value="${_esc(s.nome || '')}" placeholder="Nome do serviço (ex: Massagem relaxante)">
      <div class="ag-serv-linha">
        <span class="ag-serv-lb">⏱️</span>
        <input class="ag-serv-dur" type="number" inputmode="numeric" min="10" step="5" value="${s.duracaoMin || 60}"><span class="ag-serv-un">min</span>
        <span class="ag-serv-lb">R$</span>
        <input class="ag-serv-preco" type="text" inputmode="decimal" value="${_preco(s.preco)}" placeholder="0,00">
        <button class="ag-serv-x" data-rm-serv="${s.id}" type="button" aria-label="Remover">✕</button>
      </div>
      <div class="ag-serv-linha ag-serv-extra">
        <span class="ag-serv-lb" title="Quanto custa pra você fazer (material, óleos…) — só você vê">Custo R$</span>
        <input class="ag-serv-custo" type="text" inputmode="decimal" value="${Number(s._custo ?? custoServico(s.id)) ? _preco(s._custo ?? custoServico(s.id)) : ''}" placeholder="0,00">
        <span class="ag-serv-lb" title="Pacote: quantas sessões a venda cobre (1 = sessão avulsa)">Sessões</span>
        <input class="ag-serv-sess" type="number" inputmode="numeric" min="1" value="${s.sessoes || 1}">
      </div>
      ${_fontes.length ? `<label class="ag-serv-linha ag-serv-fonte-l"><span class="ag-serv-lb">💸 Fonte de renda</span>
        <select class="ag-serv-fonte"><option value="">—</option>${_fontes.map(f => `<option value="${_esc(f.id)}" ${s.fonteId === f.id ? 'selected' : ''}>${_esc(f.icone || '')} ${_esc(f.nome)}</option>`).join('')}</select></label>` : ''}
      <div class="ag-serv-acomp" title="Que fotos (e medidas) o app pede nas sessões desse serviço">
        <span class="ag-serv-lb">📸 Fotos</span>
        ${ACOMPS.map(a => `<button type="button" class="ag-acomp ${acompDoServico(s).includes(a) ? 'on' : ''}" data-acomp="${a}">${PROTOCOLOS[a].icone} ${PROTOCOLOS[a].nome}</button>`).join('')}
      </div>
      ${_cfg.ficha_cfg?.profissao === 'estetica' ? `<div class="ag-serv-acomp ag-serv-ficha" title="Qual ficha a cliente responde quando faz esse serviço">
        <span class="ag-serv-lb">📋 Ficha</span>
        ${Object.entries(FICHAS_NOMES).map(([k, l]) => `<button type="button" class="ag-ficha ${fichaDoServico(s, 'estetica') === k ? 'on' : ''}" data-ficha="${k}">${l}</button>`).join('')}
      </div>` : ''}
      <div class="ag-pac">
        <button type="button" class="ag-pac-on ${pc ? 'on' : ''}" aria-pressed="${!!pc}">📦 Tem pacote</button>
        <span class="ag-pac-campos"${pc ? '' : ' hidden'}>
          <input class="ag-pac-sess" type="number" inputmode="numeric" min="2" value="${pc?.sessoes || 5}" aria-label="Sessões do pacote"><span class="ag-serv-un">sessões</span>
          <span class="ag-serv-lb">R$</span><input class="ag-pac-preco" type="text" inputmode="decimal" value="${pc ? _preco(pc.preco) : ''}" placeholder="0,00" aria-label="Preço do pacote">
        </span>
        <span class="ag-pac-cada">${pc && pc.preco && pc.sessoes ? `R$ ${_preco(pc.preco / pc.sessoes)} cada` : ''}</span>
      </div>
    </div>`; }).join('') : '<div class="ag-serv-vazio">Nenhum serviço ainda. Sem serviços, o cliente agenda com a duração padrão.</div>';
  box.querySelectorAll('.ag-acomp').forEach(b => b.onclick = () => b.classList.toggle('on'));
  box.querySelectorAll('.ag-ficha').forEach(b => b.onclick = () => { b.parentElement.querySelectorAll('.ag-ficha').forEach(x => x.classList.toggle('on', x === b)); });
  box.querySelectorAll('.ag-pac-on').forEach(b => b.onclick = () => {
    const on = !b.classList.contains('on'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    b.parentElement.querySelector('.ag-pac-campos').hidden = !on;
    if (on) b.parentElement.querySelector('.ag-pac-preco')?.focus();
  });
  box.querySelectorAll('.ag-pac-preco, .ag-pac-sess').forEach(i => i.oninput = () => {
    const w = i.closest('.ag-pac'), n = parseInt(w.querySelector('.ag-pac-sess').value, 10) || 0;
    const v = Number(String(w.querySelector('.ag-pac-preco').value).replace(',', '.')) || 0;
    w.querySelector('.ag-pac-cada').textContent = n > 1 && v ? `R$ ${_preco(v / n)} cada` : '';
  });
  box.querySelectorAll('[data-rm-serv]').forEach(b => b.onclick = () => {
    _syncServicos();
    _cfg.servicos = _cfg.servicos.filter(s => s.id !== b.dataset.rmServ && s.pacoteDe !== b.dataset.rmServ);
    pintarServicos();
  });
}

function pintarTabs() {
  const root = document.querySelector('#agenda-ov');
  if (!root) return;
  // Cabeçalho da semana
  const lab = root.querySelector('#ag-sem-label'); if (lab) lab.textContent = _labelSemana();
  const prev = root.querySelector('#ag-sem-prev'); if (prev) prev.disabled = _semanaOffset === 0;
  const hint = root.querySelector('#ag-sem-hint');
  if (hint) {
    if (_semanaOffset === 0) hint.textContent = 'Estes horários se repetem em todas as semanas — salvo nas que você ajustar aqui do lado.';
    else if (_temExcecao()) hint.textContent = 'Semana personalizada — vale só pra esta semana.';
    else hint.textContent = 'Seguindo o padrão. Edite pra deixar horários diferentes só nesta semana.';
  }
  // Abas com o dia + a data real da semana selecionada
  root.querySelectorAll('.ag-tab').forEach(t => {
    const k = parseInt(t.dataset.tab, 10);
    t.classList.toggle('ativo', k === _diaSel);
    t.querySelector('.ag-tab-dot').style.opacity = _horasDoDia(k).length ? '1' : '0';
    const dataEl = t.querySelector('.ag-tab-data');
    if (dataEl) dataEl.textContent = _semanaOffset === 0 ? '' : _pad2(_dataDoDia(k).getDate());
  });
}

function pintarDiaEditor() {
  const box = document.querySelector('#ag-dia-editor');
  if (!box) return;
  const fx = _faixasDoDia(_diaSel);
  const todos = _horasDoDia(_diaSel);
  const times = todos.filter(h => !_dentroDeFaixa(h, fx));   // avulsos (fora dos períodos)
  const g = { manha: [], tarde: [], noite: [] };
  times.forEach(h => g[_turno(h)].push(h));
  // Numa semana específica (offset>0) sabemos a data real → marca o que já está ocupado.
  const dataISO = _semanaOffset > 0 ? _isoDe(_dataDoDia(_diaSel)) : null;
  const chip = h => (dataISO && estaOcupado(_ocupados, dataISO, h, _cfg.duracao_min || 60))
    ? `<span class="ag-chip ocupado" title="Ocupado — já tem agendamento ou compromisso">${h} 🔒</span>`
    : `<span class="ag-chip">${h}<button data-rm="${h}" type="button" aria-label="remover">✕</button></span>`;
  const bloco = (lbl, icon, arr) => arr.length ? `
    <div class="ag-turno">
      <div class="ag-turno-lbl">${icon} ${lbl}</div>
      <div class="ag-chips">${arr.map(chip).join('')}</div>
    </div>` : '';
  const diaFull = DOWS.find(d => d.k === _diaSel)?.full || '';
  const nome = _semanaOffset === 0 ? diaFull : `${diaFull} ${_pad2(_dataDoDia(_diaSel).getDate())}/${_pad2(_dataDoDia(_diaSel).getMonth() + 1)}`;
  box.innerHTML = `
    <div class="ag-dia-nome">${nome}</div>
    <div class="ag-turno">
      <div class="ag-turno-lbl">🕒 Período de atendimento</div>
      ${fx.length ? `<div class="ag-chips">${fx.map(([a, b], i) => `<span class="ag-chip ag-faixa">${a} às ${b}<button data-rmfx="${i}" type="button" aria-label="remover período">✕</button></span>`).join('')}</div>
        <p class="ag-faixa-dica">A cliente vê horários de ${PASSO_FAIXA} em ${PASSO_FAIXA} min dentro do período. O que já foi agendado (com a duração do serviço) e os teus compromissos ficam bloqueados sozinhos.</p>` : ''}
      <button class="btn-secondary ag-add-faixa" id="ag-add-faixa" type="button">+ ${fx.length ? 'Outro período' : 'Atendo das … às …'}</button>
      ${fx.length ? '<button class="ag-linkbtn" id="ag-faixa-todos" type="button">📋 Usar este período em todos os dias que eu atendo</button>' : ''}
    </div>
    ${times.length
      ? `${fx.length ? '<div class="ag-turno-lbl" style="margin-top:12px">Horários avulsos</div>' : ''}` + bloco('Manhã', '🌅', g.manha) + bloco('Tarde', '☀️', g.tarde) + bloco('Noite', '🌙', g.noite)
      : (fx.length ? '' : '<div class="ag-vazio-dia">Nenhum horário neste dia ainda.</div>')}
    <div class="ag-add">
      <button class="btn-secondary" id="ag-add-btn" type="button">+ Adicionar horário${fx.length ? ' avulso' : ''}</button>
    </div>
    <div class="ag-dia-acoes">
      ${todos.length ? '<button class="ag-linkbtn danger" id="ag-limpar" type="button">Limpar dia</button>' : ''}
      ${_semanaOffset > 0 ? '<button class="ag-linkbtn" id="ag-copiar-sem" type="button">📋 Copiar da semana anterior</button>' : ''}
      ${_temExcecao() ? '<button class="ag-linkbtn" id="ag-voltar-padrao" type="button">↩️ Voltar ao padrão nesta semana</button>' : ''}
    </div>`;
  wireEditor(box);
}

function wireEditor(box) {
  box.querySelector('#ag-add-faixa').onclick = async () => {
    const nome = DOWS.find(d => d.k === _diaSel)?.full || '';
    const a = await openTimePicker('09:00', { title: `${nome}: começo a atender às` });
    if (!a) return;
    const b = await openTimePicker(_hDe(Math.min(_mDe(a) + 5 * 60, 23 * 60)), { title: `${nome}: último horário às` });
    if (!b) return;
    if (_mDe(b) <= _mDe(a)) { showToast('O último horário tem que ser depois do primeiro', 'info'); return; }
    const fx = [..._faixasDoDia(_diaSel), [a, b]].sort((x, y) => _mDe(x[0]) - _mDe(y[0]));
    // junta períodos que se encostam
    const junto = []; for (const f of fx) { const u = junto[junto.length - 1]; if (u && _mDe(f[0]) <= _mDe(u[1]) + PASSO_FAIXA) { if (_mDe(f[1]) > _mDe(u[1])) u[1] = f[1]; } else junto.push(f.slice()); }
    _gravarFaixas(_dispWrite(), String(_diaSel), junto);
    pintarTabs(); pintarDiaEditor(); pintarDiasSemana();
  };
  const todos = box.querySelector('#ag-faixa-todos');
  if (todos) todos.onclick = () => {
    const fx = _faixasDoDia(_diaSel), disp = _dispWrite(), sel = _diaSel;
    const dias = DOWS.map(d => String(d.k)).filter(k => (disp[k] || []).length);
    for (const k of dias) { _diaSel = Number(k); _gravarFaixas(disp, k, fx.map(f => f.slice())); }
    _diaSel = sel;
    pintarTabs(); pintarDiaEditor(); pintarDiasSemana();
    showToast(`Período aplicado em ${dias.length} dia${dias.length === 1 ? '' : 's'}. Toque em Salvar.`, 'success');
  };
  box.querySelectorAll('[data-rmfx]').forEach(b => b.onclick = () => {
    const fx = _faixasDoDia(_diaSel); fx.splice(Number(b.dataset.rmfx), 1);
    _gravarFaixas(_dispWrite(), String(_diaSel), fx);
    pintarTabs(); pintarDiaEditor(); pintarDiasSemana();
  });
  box.querySelector('#ag-add-btn').onclick = async () => {
    const nome = DOWS.find(d => d.k === _diaSel)?.full || '';
    const h = await openTimePicker('09:00', { title: `Novo horário — ${nome}` });
    if (!h) return;
    const dia = String(_diaSel);
    const disp = _dispWrite();
    const arr = disp[dia] || [];
    if (arr.includes(h)) { showToast('Esse horário já está no dia', 'info'); return; }
    arr.push(h); arr.sort();
    disp[dia] = arr;
    pintarTabs(); pintarDiaEditor(); pintarHorario();
  };
  box.querySelectorAll('[data-rm]').forEach(b => {
    b.onclick = () => {
      const dia = String(_diaSel);
      const disp = _dispWrite();
      disp[dia] = (disp[dia] || []).filter(h => h !== b.dataset.rm);
      if (!disp[dia].length) delete disp[dia];
      pintarTabs(); pintarDiaEditor(); pintarHorario();
    };
  });
  const lim = box.querySelector('#ag-limpar');
  if (lim) lim.onclick = () => { const disp = _dispWrite(); delete disp[String(_diaSel)]; _tiraFaixa(disp, String(_diaSel)); pintarTabs(); pintarDiaEditor(); pintarDiasSemana(); };
  // Copiar os horários da semana ANTERIOR (exceção dela, ou o padrão) pra esta semana
  const cop = box.querySelector('#ag-copiar-sem');
  if (cop) cop.onclick = () => {
    const antKey = _segundaISO(_semanaOffset - 1);
    const fonte = _semanaOffset - 1 === 0
      ? (_cfg.disponibilidade || {})
      : (_cfg.semanas?.[antKey] != null ? _cfg.semanas[antKey] : (_cfg.disponibilidade || {}));
    _cfg.semanas[_segundaISO(_semanaOffset)] = JSON.parse(JSON.stringify(fonte));
    pintarTabs(); pintarDiaEditor();
    showToast('Horários copiados da semana anterior', 'success');
  };
  // Descartar a exceção → esta semana volta a seguir o padrão
  const volta = box.querySelector('#ag-voltar-padrao');
  if (volta) volta.onclick = () => { delete _cfg.semanas[_segundaISO(_semanaOffset)]; pintarTabs(); pintarDiaEditor(); showToast('Semana voltou ao padrão', 'info'); };
}

// Abre o form de agendamento a partir de FORA (ex.: do Ritual), carregando a
// config/clientes se preciso. dataISO pré-preenche o dia; onSaved roda após salvar.
export async function abrirAgendamentoCliente({ dataISO, onSaved } = {}) {
  try {
    if (!_cfg) [_cfg, _todos] = await Promise.all([getAgendaConfig(), getAgendamentosTodos().catch(() => [])]);
    if (!Array.isArray(_cfg.servicos)) _cfg.servicos = [];
  } catch (e) { showToast('Não deu pra abrir a agenda: ' + e.message, 'error'); return; }
  _formAgendamento(null, { dataISO, onSaved });
}

// Tela de detalhe de um atendimento (tipo o print): status, WhatsApp, lembrete,
// editar, finalizar/faltou, excluir. Chamável do card Clientes e do Ritual.
export async function abrirDetalheAtendimento(agOrId) {
  let ag = agOrId;
  if (typeof agOrId === 'string') {
    ag = _todos.find(a => a.id === agOrId) || await getAgendamentoById(agOrId).catch(() => null);
    if (!ag) { showToast('Atendimento não encontrado', 'error'); return; }
  }
  if (!_cfg) { try { [_cfg, _todos] = await Promise.all([getAgendaConfig(), getAgendamentosTodos().catch(() => [])]); } catch {} }
  if (!Array.isArray(_cfg?.servicos)) { if (_cfg) _cfg.servicos = []; }
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = 'ag-det-ov';
  document.body.appendChild(ov);
  const close = trapModalBack(() => ov.remove());
  ov.addEventListener('click', (e) => { if (e.target === ov) close(); });

  async function recarregar() {
    [_ags, _todos] = await Promise.all([getAgendamentos().catch(() => _ags), getAgendamentosTodos().catch(() => _todos)]);
    if (document.querySelector('#agenda-ov .ag-corpo')) desenhar();
    else if (location.hash.startsWith('#/ritual')) { try { forceRender(); } catch {} }   // reflete no Ritual aberto
  }
  function draw() {
    const wa = _waLink(ag.cliente_contato);
    const fim = _fimHora(ag.hora, ag.duracao_min);
    const stLbl = { confirmado: '🕐 Agendado', finalizado: '✅ Finalizado', faltou: '🚫 Faltou' }[ag.status] || ag.status;
    ov.innerHTML = `<div class="modal ag-det"><div class="ag-det-corpo">
      <div class="ag-det-head"><div class="ag-det-t">📅 Atendimento</div><button class="ag-fechar" id="agd-close" type="button">Fechar</button></div>
      <div class="ag-det-dt">${_fmtDataLonga(ag.data)} · <b>${_esc(ag.hora)}${fim ? `–${fim}` : ''}</b></div>
      <span class="ag-det-status st-${ag.status}">${stLbl}</span>
      <div class="ag-det-cli">
        <div class="ag-det-cli-nome"><b>${_esc(ag.cliente_nome)}</b>${ag.cliente_contato ? `<small>${_esc(ag.cliente_contato)}</small>` : '<small class="ag-sem-zap">sem WhatsApp</small>'}</div>
      </div>
      ${ag.servico ? `<div class="ag-det-serv">💆 ${_esc(ag.servico)}${ag.preco != null ? ` · <b>R$ ${_preco(ag.preco)}</b>` : ''}</div>` : ''}
      ${ag.cupom ? `<div class="ag-cupom-tag">🎟️ Cupom ${_esc(ag.cupom)} · ${ag.cupom_desconto >= 100 ? 'sem custo (cortesia)' : `${ag.cupom_desconto}% de desconto`}</div>` : ''}
      ${_cfg?.endereco ? `<div class="ag-det-serv">📍 ${_esc(_cfg.endereco)}</div>` : ''}
      <div class="ag-det-acoes">
        ${wa ? `<a class="ag-det-btn" href="${_waLembrete(ag)}" target="_blank" rel="noopener">🔔 Lembrete</a>` : ''}
        <button class="ag-det-btn" id="agd-editar" type="button">✏️ Reagendar / Editar</button>
        ${ag.status !== 'finalizado' ? '<button class="ag-det-btn ok" id="agd-finalizar" type="button">✅ Finalizar</button>' : ''}
        ${ag.status !== 'faltou' ? '<button class="ag-det-btn" id="agd-faltou" type="button">🚫 Faltou</button>' : ''}
        <button class="ag-det-btn danger" id="agd-excluir" type="button">🗑 Excluir</button>
      </div>
    </div></div>`;
    ov.querySelector('#agd-close').onclick = () => close();
    ov.querySelector('#agd-editar').onclick = () => { close(); _formAgendamento(ag, { onSaved: recarregar }); };
    ov.querySelector('#agd-finalizar')?.addEventListener('click', () => _setStatus('finalizado'));
    ov.querySelector('#agd-faltou')?.addEventListener('click', () => _setStatus('faltou'));
    ov.querySelector('#agd-excluir').onclick = async () => {
      const ok = await confirmModal({ title: 'Excluir este atendimento?', message: `${ag.cliente_nome || 'Cliente'} · ${_fmtData(ag.data)} às ${ag.hora}. Ele some da agenda e do histórico, e não dá pra desfazer.`, confirmText: 'Sim, excluir', cancelText: 'Voltar', danger: true });
      if (!ok) return;
      try { await excluirAtendimento(ag); await _anotarApagado(ag.id); await recarregar(); close(); showToast('Atendimento excluído', 'info'); }
      catch (e) { showToast('Erro: ' + e.message, 'error'); }
    };
  }
  async function _setStatus(s) {
    try {
      await atualizarStatusAgendamento(ag.id, s); ag.status = s; await recarregar(); draw();
      showToast(s === 'finalizado' ? '✅ Finalizado!' : 'Marcado como falta', 'success');
      // finalizou → lança o pagamento (já preenchido) ou conta a sessão do pacote
      if (s === 'finalizado') aoFinalizarAtendimento(ag, { servicos: servicosHoje(_cfg), todos: _todos });
    }
    catch (e) { showToast('Erro: ' + e.message, 'error'); }
  }
  draw();
}

// Abre DIRETO o form de edição de um atendimento (reagendar/serviço/nome+WhatsApp/
// cancelar) — sem passar pela tela de detalhe. Usado pelo "Editar" do Ritual.
export async function abrirEdicaoAtendimento(agOrId) {
  let ag = agOrId;
  try {
    if (!_cfg) [_cfg, _todos] = await Promise.all([getAgendaConfig(), getAgendamentosTodos().catch(() => [])]);
    if (!Array.isArray(_cfg.servicos)) _cfg.servicos = [];
  } catch (e) { showToast('Não deu pra abrir a agenda: ' + e.message, 'error'); return; }
  if (typeof agOrId === 'string') {
    ag = _todos.find(a => a.id === agOrId) || await getAgendamentoById(agOrId).catch(() => null);
    if (!ag) { showToast('Atendimento não encontrado', 'error'); return; }
  }
  _formAgendamento(ag, { onSaved: async () => {
    [_ags, _todos] = await Promise.all([getAgendamentos().catch(() => _ags), getAgendamentosTodos().catch(() => _todos)]);
    if (document.querySelector('#agenda-ov .ag-corpo')) desenhar();
    else if (location.hash.startsWith('#/ritual')) { try { forceRender(); } catch {} }
  } });
}

// Form do PROFISSIONAL pra criar (ag=null) ou editar um agendamento.
async function _formAgendamento(ag, opts = {}) {
  const isEdit = !!ag;
  const servs = _cfg.servicos || [];
  const sug = (!isEdit && opts.sugestao) || null;   // próxima sessão: cliente, serviço, data e hora já preenchidos
  const _sidIni = (ag?.servico && (servs.find(s => s.nome === ag.servico)?.id)) || sug?.servicoId || '';
  const st = {
    id: ag?.id || null,
    data: ag?.data || sug?.data || opts.dataISO || _hojeISO(),
    hora: ag?.hora || sug?.hora || '09:00',
    servicoId: _sidIni,
    dur: ag?.duracao_min || (servs.find(s => s.id === _sidIni)?.duracaoMin) || 60,
  };
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = 'ag-form-ov';
  ov.innerHTML = `<div class="modal ag-fmodal"><div class="ag-fcorpo">
    <div class="ag-fhead">${isEdit ? '✏️ Editar agendamento' : sug ? '📅 Próxima sessão' : '➕ Novo agendamento'}</div>
    ${!isEdit && !sug && _clientes().length ? `<label class="input-field"><div class="input-field-label">Cliente já cadastrado?</div>
      <select id="agf-cli"><option value="">— novo cliente —</option>
        ${_clientes().map(c => `<option value="${_esc(c.key)}">${_esc(c.nome)}${c.contato ? ` · ${_esc(c.contato)}` : ''}</option>`).join('')}
      </select></label>` : ''}
    <label class="input-field"><div class="input-field-label">Nome do cliente</div>
      <input id="agf-nome" value="${_esc(ag?.cliente_nome || sug?.nome || '')}" placeholder="Nome"></label>
    <label class="input-field"><div class="input-field-label">WhatsApp</div>
      <input id="agf-zap" inputmode="tel" value="${_esc(ag?.cliente_contato || sug?.contato || '')}" placeholder="(DDD) 9 9999-9999"></label>
    ${servs.length ? `<label class="input-field"><div class="input-field-label">Serviço</div>
      <select id="agf-serv"><option value="">— sem serviço —</option>
        ${servs.map(s => `<option value="${_esc(s.id)}" ${st.servicoId === s.id ? 'selected' : ''}>${_esc(s.nome)} · ${s.duracaoMin || 60}min${precoAtual(_cfg, s) != null ? ` · R$ ${_preco(precoAtual(_cfg, s))}` : ''}</option>`).join('')}
      </select></label>` : ''}
    ${sug?.pacote ? `<div class="ag-cupom-tag" id="agf-pac">📦 Sessão ${sug.pacote.n} de ${sug.pacote.total} do pacote · sem cobrança nova</div>` : ''}
    <div class="ag-frow">
      <label class="input-field" style="flex:1"><div class="input-field-label">Data</div>
        <input id="agf-data" type="date" value="${st.data}"></label>
      <div class="input-field" style="flex:1"><div class="input-field-label">Hora início</div>
        <button class="ag-hora-btn" id="agf-hora" type="button">${st.hora}</button></div>
    </div>
    <div class="ag-frow">
      <label class="input-field" style="flex:1"><div class="input-field-label">Duração (min)</div>
        <input id="agf-dur" type="number" inputmode="numeric" min="10" step="5" value="${st.dur}"></label>
      <div class="input-field" style="flex:1"><div class="input-field-label">Termina</div>
        <div class="ag-fim-view" id="agf-fim">${_fimHora(st.hora, st.dur) || '—'}</div></div>
    </div>
    ${sug ? '<div class="fi-aviso" id="agf-choque" hidden></div>' : ''}
    ${isEdit ? '<button class="ag-linkbtn danger" id="agf-cancelar-atend" type="button" style="margin:2px 0 10px">🗑 Cancelar este atendimento</button>' : ''}
    <div class="ag-fbtns">
      <button class="btn-secondary" id="agf-cancelar" type="button">Fechar</button>
      <button class="btn-primary" id="agf-salvar" type="button">${isEdit ? 'Salvar' : 'Adicionar'}</button>
    </div>
  </div></div>`;
  document.body.appendChild(ov);
  const close = trapModalBack(() => ov.remove());
  ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
  ov.querySelector('#agf-cli')?.addEventListener('change', (e) => {
    const c = _clientes().find(x => x.key === e.target.value);
    if (c) { ov.querySelector('#agf-nome').value = c.nome || ''; ov.querySelector('#agf-zap').value = c.contato || ''; }
  });
  ov.querySelector('#agf-cancelar').onclick = () => close();
  ov.querySelector('#agf-cancelar-atend')?.addEventListener('click', async () => {
    const ok = await confirmModal({ title: 'Cancelar este atendimento?', message: 'O horário fica livre pra outra pessoa marcar.', confirmText: 'Sim, cancelar', cancelText: 'Voltar', danger: true });
    if (!ok) return;
    try {
      await cancelarAgendamento(st.id);
      [_ags, _todos, _canc] = await Promise.all([getAgendamentos().catch(() => _ags), getAgendamentosTodos().catch(() => _todos), getCancelados().catch(() => _canc)]);
      close(); if (opts.onSaved) await opts.onSaved(); else desenhar(); showToast('Atendimento cancelado', 'info');
    } catch (e) { showToast('Erro: ' + e.message, 'error'); }
  });
  const upFim = () => { const el = ov.querySelector('#agf-fim'); if (el) el.textContent = _fimHora(st.hora, st.dur) || '—'; verChoque(); };
  // a data/hora é sugestão do app: avisa se já tem outro atendimento em cima
  function verChoque() {
    const el = ov.querySelector('#agf-choque'); if (!el) return;
    const o = atendimentoNoHorario(_todos, ov.querySelector('#agf-data').value, st.hora, st.dur);
    el.hidden = !o; el.textContent = o ? `⚠️ Nesse horário já tem ${(o.cliente_nome || 'outra cliente').split(' ')[0]}, às ${o.hora}. Escolhe outro dia ou hora.` : '';
  }
  ov.querySelector('#agf-data').addEventListener('change', verChoque); verChoque();
  ov.querySelector('#agf-hora').onclick = async () => {
    const h = await openTimePicker(st.hora, { title: 'Horário de início' });
    if (h) { st.hora = h; ov.querySelector('#agf-hora').textContent = h; upFim(); }
  };
  ov.querySelector('#agf-dur')?.addEventListener('input', (e) => { st.dur = parseInt(e.target.value, 10) || 0; upFim(); });
  ov.querySelector('#agf-serv')?.addEventListener('change', (e) => {
    const pac = ov.querySelector('#agf-pac'); if (pac) pac.style.display = e.target.value === sug.servicoId ? '' : 'none';   // trocou o serviço: não é mais do pacote
    const s = servs.find(x => x.id === e.target.value);
    if (s && s.duracaoMin) { st.dur = s.duracaoMin; const di = ov.querySelector('#agf-dur'); if (di) di.value = s.duracaoMin; upFim(); }
  });
  ov.querySelector('#agf-salvar').onclick = async () => {
    const nome = ov.querySelector('#agf-nome').value.trim();
    const zap = ov.querySelector('#agf-zap').value.trim();
    const data = ov.querySelector('#agf-data').value;
    const servId = ov.querySelector('#agf-serv')?.value || '';
    if (nome.length < 2) { showToast('Escreva o nome do cliente', 'info'); return; }
    if (!data) { showToast('Escolha a data', 'info'); return; }
    const serv = servs.find(s => s.id === servId) || null;
    const dur = parseInt(ov.querySelector('#agf-dur')?.value, 10) || serv?.duracaoMin || null;
    const btn = ov.querySelector('#agf-salvar'); btn.disabled = true; btn.textContent = 'Salvando…';
    try {
      const patch = {
        id: st.id, data, hora: st.hora, cliente_nome: nome, cliente_contato: zap,
        servico: serv?.nome || null,
        // mexeu só na data/hora: mantém o preço combinado quando agendou
        // (sem preço também: é sessão de pacote já comprado)
        preco: !serv ? null : (st.id && ag?.servico === serv.nome) ? ag.preco : (sug?.pacote && serv.id === sug.servicoId) ? null : precoAtual(_cfg, serv), duracao_min: dur,
      };
      const savedId = await salvarAgendamentoManual(patch);
      marcarAgendamentoVisto(st.id || savedId);   // o dono criou/editou → não é "novo"
      if (st.id) await sincronizarTaskDoAgendamento(patch, ag?.data).catch(() => {});
      else await sincronizarCompromissos().catch(() => {});
      [_ags, _todos] = await Promise.all([getAgendamentos().catch(() => _ags), getAgendamentosTodos().catch(() => _todos)]);
      close();
      if (opts.onSaved) { try { await opts.onSaved(); } catch {} } else { desenhar(); }
      showToast(st.id ? '✅ Agendamento atualizado' : '✅ Agendamento adicionado', 'success');
      if (!st.id) oferecerFichaAposAgendar(_cfg, { nome, contato: zap, servico: serv?.nome });   // cliente sem ficha? pergunta se manda
    } catch (e) {
      showToast('Erro: ' + e.message, 'error');
      if (btn.isConnected) { btn.disabled = false; btn.textContent = st.id ? 'Salvar' : 'Adicionar'; }
    }
  };
}

// Serviços limpos (só os com nome) + custos (ficam fora da agenda pública: financeiro_cfg)
function _servicosLimpos() {
  _syncServicos();
  return _cfg.servicos
    .filter(s => (s.nome || '').trim())
    // (28/11) mantém os campos extras (horarios, destaque, nota…) — antes o Salvar apagava
    .map(s => ({ ...Object.fromEntries(Object.entries(s).filter(([k]) => !k.startsWith('_') && !_CAMPOS_DO_EDITOR.has(k))), id: s.id, nome: s.nome.trim(), duracaoMin: parseInt(s.duracaoMin, 10) || 60, preco: (s.preco == null || s.preco === '') ? null : Number(s.preco), ...((s.sessoes || 1) > 1 ? { sessoes: s.sessoes } : {}), ...(Array.isArray(s.acomp) ? { acomp: s.acomp } : {}), ...(s.pacoteDe ? { pacoteDe: s.pacoteDe } : {}), ...(s.ficha ? { ficha: s.ficha } : {}), ...(s.fonteId ? { fonteId: s.fonteId } : {}) }));
}
function _custosServicos() {
  const custos = {}; for (const sv of _cfg.servicos) if ((sv.nome || '').trim()) custos[sv.id] = Number(sv._custo ?? custoServico(sv.id)) || 0;
  return custos;
}
// 💆 Serviços em tela própria: grava só serviços + custos (não mexe no resto da agenda)
async function _salvarServicos(corpo) {
  const servicos = _servicosLimpos(), custos = _custosServicos();
  const btn = corpo.querySelector('#ag-salvar'); btn.disabled = true; btn.textContent = 'Salvando…';
  try {
    await salvarAgendaConfig({ servicos });
    _cfg = { ..._cfg, servicos };
    try { await salvarCustos(custos); } catch (e) { showToast('Custos: ' + e.message, 'info'); }
    showToast('✅ Serviços salvos!', 'success');
  } catch (e) {
    showToast('Erro ao salvar: ' + e.message, 'error');
  }
  if (btn.isConnected) { btn.disabled = false; btn.textContent = 'Salvar'; }
}

async function salvar() {
  const corpo = document.querySelector('#agenda-ov .ag-corpo');
  if (!corpo) return;
  if (_verServicos()) return _salvarServicos(corpo);
  const titulo = corpo.querySelector('#ag-titulo').value.trim() || 'Agende comigo';
  const endereco = corpo.querySelector('#ag-endereco').value.trim() || null;
  const whatsapp = corpo.querySelector('#ag-whatsapp')?.value.trim() || null;
  const duracao_min = parseInt(corpo.querySelector('#ag-dur').value, 10) || 60;
  const intervalo_min = parseInt(corpo.querySelector('#ag-intervalo')?.value, 10) || 0;
  const horizonte_meses = parseInt(corpo.querySelector('#ag-horizonte')?.value, 10) || 3;
  const ativo = corpo.querySelector('#ag-ativo').checked;
  // serviços: sincroniza inputs e mantém só os com nome; custos vão pro financeiro_cfg
  const servicos = _servicosLimpos();
  const custos = _custosServicos();
  // limpa dias vazios do PADRÃO
  const disp = {};
  for (const k of Object.keys(_cfg.disponibilidade)) {
    if (k === 'faixas') continue;
    const arr = (_cfg.disponibilidade[k] || []).slice().sort();
    if (arr.length) disp[k] = arr;
  }
  const _fxLimpo = (fx, dias) => { const o = {}; for (const k of Object.keys(fx || {})) if (dias[k] && (fx[k] || []).length) o[k] = fx[k]; return Object.keys(o).length ? o : null; };
  { const f = _fxLimpo(_cfg.disponibilidade.faixas, disp); if (f) disp.faixas = f; }
  // exceções por SEMANA: descarta semanas passadas; mantém a semana mesmo vazia
  // (semana vazia = fechada de propósito, NÃO pode cair no padrão).
  const currentMon = _segundaISO(0);
  const semanas = {};
  for (const wk of Object.keys(_cfg.semanas || {})) {
    if (wk < currentMon) continue;
    const src = _cfg.semanas[wk] || {};
    const clean = {};
    for (const k of Object.keys(src)) {
      if (k === 'faixas') continue;
      const arr = (src[k] || []).slice().sort();
      if (arr.length) clean[k] = arr;
    }
    { const f = _fxLimpo(src.faixas, clean); if (f) clean.faixas = f; }
    semanas[wk] = clean;
  }
  if (ativo && Object.keys(disp).filter(k => k !== 'faixas').length === 0) {
    showToast('Adicione horários em ao menos um dia pra ativar', 'info'); return;
  }
  const btn = corpo.querySelector('#ag-salvar'); btn.disabled = true; btn.textContent = 'Salvando…';
  try {
    await salvarAgendaConfig({ titulo, endereco, whatsapp, duracao_min, intervalo_min, horizonte_meses, disponibilidade: disp, semanas, ativo, servicos });
    _cfg = { ..._cfg, titulo, endereco, whatsapp, duracao_min, intervalo_min, horizonte_meses, disponibilidade: disp, semanas, ativo, servicos };
    try { await salvarCustos(custos); } catch (e) { showToast('Custos: ' + e.message, 'info'); }
    showToast('✅ Agenda salva!', 'success');
  } catch (e) {
    showToast('Erro ao salvar: ' + e.message, 'error');
  }
  if (btn.isConnected) { btn.disabled = false; btn.textContent = 'Salvar'; }
}
