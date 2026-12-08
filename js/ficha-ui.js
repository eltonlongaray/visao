// ─── ÍNDICE ──────────────────────────────────────────────────
// FICHA DE ATENDIMENTO — lado da PROFISSIONAL (dentro da Agenda Online).
//   secaoFichaHtml / wireSecaoFicha → bloco "📋 Ficha de atendimento" na Agenda
//     (profissão, link geral, tipos de massagem, demonstração, novas fichas)
//   perfilFichaHtml / wirePerfilFicha → botões da ficha no perfil do cliente
//   abrirFicha → tela com a ficha respondida (respostas + mapa do corpo)
//   🩺 Sessões do cliente (dor ao pressionar, medidas, observações) → ficha-sessoes-ui.js
// Dados: ficha.js · Modelos: ficha-modelo.js · Página do cliente: ficha-publica.js
// ─────────────────────────────────────────────────────────────
import { getFichas, criarConviteFicha, ligarFichaCliente, excluirFicha, salvarFichaCfg, pedirFalta } from './ficha.js';
import { MODELOS, PROFISSOES, SUGESTOES_TIPOS, fichaTemDor, FRENTE, COSTAS, TIPOS_MARCA, NIVEIS, nomeDa, ladoDa, temMarca, mesmoNumero, faltando } from './ficha-modelo.js';
import { showToast, confirmModal } from './aviso-tela.js';
import { trapModalBack } from './modal-voltar.js';
import { carregarSessoes, sessoesPerfilHtml, wireSessoesPerfil } from './ficha-sessoes-ui.js';
import { fichaDoServico } from './fotos-guiadas.js';
import { blocosDe, usaFichaUnica, queixaDoModelo } from './ficha-modelo.js';
import { paletaDe } from './cartao-presente.js';

// === BLOCO 1: ESTADO E AJUDANTES ===
let _fichas = [], _erroSql = false, _demo = false;
const _esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const _dataBr = iso => { try { const d = new Date(iso); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; } catch { return ''; } };
const _primeiro = s => String(s || '').trim().split(/\s+/)[0] || '';
const _cfgFicha = cfg => (cfg && cfg.ficha_cfg && typeof cfg.ficha_cfg === 'object') ? cfg.ficha_cfg : {};
export const fichaAtiva = cfg => !!MODELOS[_cfgFicha(cfg).profissao];
const _linkGeral = cfg => `${location.origin}/ficha/${cfg.slug}`;
// q = queixas que já vêm marcadas na ficha única (dor, corpo, pele, relax)
const _linkCliente = (cfg, f, q = []) => `${location.origin}/ficha/${cfg.slug}/${f.codigo}${f.modelo === 'geral' && q.length ? '?q=' + q.join(',') : ''}`;
function _waLink(zap, msg) {
  let d = String(zap || '').replace(/\D/g, '').replace(/^0+/, '');   // "051 9…" (0 do DDD) também
  if (!d) return null;
  if (!d.startsWith('55') && d.length <= 11) d = '55' + d;
  return `https://wa.me/${d}${msg ? '?text=' + encodeURIComponent(msg) : ''}`;
}
// Fichas de um cliente da Agenda: pelo WhatsApp (ignora 9º dígito) ou, sem WhatsApp, pelo nome.
function _fichasDoCliente(c) {
  return _fichas.filter(f => c.contato
    ? mesmoNumero(f.cliente_digitos || f.cliente_contato, c.contato)
    : (!f.cliente_digitos && (f.cliente_nome || '').trim().toLowerCase() === (c.nome || '').trim().toLowerCase()));
}
// Fichas respondidas que não batem com nenhum cliente da Agenda → "Novas fichas".
function _fichasSemCliente(clientes) {
  return _fichas.filter(f => f.respondida_em && !clientes.some(c => c.contato
    ? mesmoNumero(f.cliente_digitos || f.cliente_contato, c.contato)
    : (!f.cliente_digitos && (f.cliente_nome || '').trim().toLowerCase() === (c.nome || '').trim().toLowerCase())));
}

// Demonstração (demo-profissional.html): fichas de exemplo, nada é enviado nem salvo.
export function demoFichas(lista) { _fichas = lista; _demo = true; }

export async function carregarFichas(cfg) {
  if (_demo) return;
  _erroSql = false;
  if (!fichaAtiva(cfg)) { _fichas = []; return; }
  const [f] = await Promise.all([getFichas().catch(() => null), carregarSessoes()]);
  if (f) _fichas = f; else { _fichas = []; _erroSql = true; }
}

// === BLOCO 2: SEÇÃO NA AGENDA ===
export function secaoFichaHtml(cfg, clientes) {
  const fc = _cfgFicha(cfg);
  if (!fichaAtiva(cfg)) {
    return `<div class="fi-secao">
      <div class="fi-secao-tit">📋 Ficha de atendimento</div>
      <div class="fi-secao-sub">Seus clientes respondem uma ficha antes da sessão (onde dói, o que procuram, saúde) e ela aparece no perfil de cada um. Qual é a sua profissão?</div>
      <div class="fi-prof">
        ${PROFISSOES.map(p => `<button class="fi-prof-btn" data-fi-prof="${p.k}" type="button">${p.emoji} ${_esc(p.nome)}</button>`).join('')}
        <div class="fi-prof-breve">Outras profissões em breve</div>
      </div>
    </div>`;
  }
  const novas = _fichasSemCliente(clientes);
  const prof = PROFISSOES.find(p => p.k === fc.profissao);
  return `<div class="fi-secao">
    <div class="fi-secao-tit">📋 Ficha de atendimento <span class="fi-secao-prof">${prof ? prof.emoji + ' ' + _esc(prof.nome) : ''}</span></div>
    ${_erroSql ? '<div class="fi-aviso">Falta rodar o SQL da ficha no Supabase (sql/ficha.sql).</div>' : ''}
    <div class="fi-secao-sub">Pra mandar pra um cliente específico, abra o cliente em 👥 Clientes. O link geral serve pra quem ainda não é cliente: a ficha cai no perfil pelo WhatsApp.</div>
    <div class="fi-botoes">
      <button class="fi-btn" id="fi-demo" type="button">👁️ Ver como o cliente vê</button>
      ${fc.profissao === 'massoterapia' ? '<button class="fi-btn" id="fi-tipos" type="button">💆 Tipos de massagem que você atende</button>' : ''}
    </div>
    <div class="input-field-label" style="margin-top:10px">Link geral da ficha</div>
    <div class="ag-link-box">
      <input id="fi-link" readonly value="${_esc(_linkGeral(cfg))}">
      <button id="fi-copiar" class="btn-secondary" type="button">Copiar</button>
    </div>
    ${novas.length ? `<div class="input-field-label" style="margin-top:12px">🆕 Novas fichas <span class="ag-lbl-opt">— de quem ainda não é cliente</span></div>
      <div class="ag-lista">${novas.map(f => `<button class="ag-cli-row" data-fi-abrir="${_esc(f.id)}" type="button">
        <div class="ag-cli-row-info"><b>${_esc(f.cliente_nome || 'Sem nome')}</b><small>${_esc(f.cliente_contato || '')} · ${_dataBr(f.respondida_em)}</small></div>
        <span class="ag-cli-row-ch">›</span></button>`).join('')}</div>` : ''}
  </div>`;
}

export function wireSecaoFicha(corpo, { cfg, clientes, redesenhar }) {
  corpo.querySelectorAll('[data-fi-prof]').forEach(b => b.addEventListener('click', async () => {
    const novo = { ..._cfgFicha(cfg), profissao: b.dataset.fiProf };
    b.disabled = true;
    try { await salvarFichaCfg(novo); cfg.ficha_cfg = novo; await carregarFichas(cfg); redesenhar(); showToast('📋 Ficha ativada!', 'success'); }
    catch (e) { showToast(e.message, 'error'); b.disabled = false; }
  }));
  corpo.querySelector('#fi-demo')?.addEventListener('click', () => abrirPaginaFicha(`/ficha/${cfg.slug}?demo=1&p=${usaFichaUnica(_cfgFicha(cfg).profissao) ? 'geral' : _cfgFicha(cfg).profissao}`, 'Demonstração'));
  corpo.querySelector('#fi-tipos')?.addEventListener('click', () => _popupTipos(cfg));
  corpo.querySelector('#fi-copiar')?.addEventListener('click', async () => {
    const inp = corpo.querySelector('#fi-link');
    try { await navigator.clipboard.writeText(inp.value); showToast('🔗 Link da ficha copiado!', 'success'); }
    catch { inp.focus(); inp.select(); showToast('Segure no link e copie', 'info'); }
  });
  corpo.querySelectorAll('[data-fi-abrir]').forEach(b => b.addEventListener('click', () => {
    const f = _fichas.find(x => x.id === b.dataset.fiAbrir); if (f) abrirFicha(f, { cfg, clientes, redesenhar });
  }));
}

// === BLOCO 3: TIPOS DE MASSAGEM (a única parte ajustável da ficha) ===
function _popupTipos(cfg) {
  const fc = { desligados: [], extras: [], ..._cfgFicha(cfg) };
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = 'fi-tipos-ov';
  ov.innerHTML = `<div class="modal ag-fmodal"><div class="ag-fcorpo">
    <div class="ag-fhead">💆 Tipos de massagem</div>
    <div class="fi-secao-sub">Marque o que você atende. Desmarcado não aparece pro cliente. "Não sei, quero que a profissional indique" aparece sempre.</div>
    <div class="fi-tipos" id="fi-tipos-lista"></div>
    <div class="fi-tipo-add">
      <input id="fi-tipo-novo" placeholder="Acrescentar: ex. Massagem com bambu" maxlength="60">
      <button class="btn-secondary" id="fi-tipo-add" type="button">Adicionar</button>
    </div>
    <div class="ag-fbtns">
      <button class="btn-secondary" id="fi-tipos-cancelar" type="button">Fechar</button>
      <button class="btn-primary" id="fi-tipos-salvar" type="button">Salvar</button>
    </div>
  </div></div>`;
  document.body.appendChild(ov);
  const close = trapModalBack(() => ov.remove());
  ov.addEventListener('click', e => { if (e.target === ov) close(); });
  const pintar = () => {
    ov.querySelector('#fi-tipos-lista').innerHTML =
      SUGESTOES_TIPOS.map(t => `<button class="fi-tipo ${fc.desligados.includes(t) ? '' : 'on'}" data-t="${_esc(t)}" type="button"><span class="fi-chk"></span>${_esc(t)}</button>`).join('') +
      fc.extras.map(t => `<div class="fi-tipo on extra"><span class="fi-chk"></span><span style="flex:1">${_esc(t)}</span><button class="fi-tipo-rm" data-rm="${_esc(t)}" type="button" aria-label="Remover">×</button></div>`).join('');
  };
  pintar();
  ov.querySelector('#fi-tipos-lista').addEventListener('click', e => {
    const rm = e.target.closest('[data-rm]');
    if (rm) { fc.extras = fc.extras.filter(x => x !== rm.dataset.rm); pintar(); return; }
    const b = e.target.closest('[data-t]'); if (!b) return;
    const t = b.dataset.t;
    fc.desligados = fc.desligados.includes(t) ? fc.desligados.filter(x => x !== t) : fc.desligados.concat(t);
    pintar();
  });
  const add = () => {
    const inp = ov.querySelector('#fi-tipo-novo'); const v = inp.value.trim();
    if (!v) return;
    if (!SUGESTOES_TIPOS.includes(v) && !fc.extras.includes(v)) fc.extras.push(v);
    inp.value = ''; pintar();
  };
  ov.querySelector('#fi-tipo-add').onclick = add;
  ov.querySelector('#fi-tipo-novo').onkeydown = e => { if (e.key === 'Enter') add(); };
  ov.querySelector('#fi-tipos-cancelar').onclick = () => close();
  ov.querySelector('#fi-tipos-salvar').onclick = async () => {
    const btn = ov.querySelector('#fi-tipos-salvar'); btn.disabled = true; btn.textContent = 'Salvando…';
    try { await salvarFichaCfg(fc); cfg.ficha_cfg = fc; close(); showToast('✅ Tipos de massagem salvos', 'success'); }
    catch (e) { showToast(e.message, 'error'); btn.disabled = false; btn.textContent = 'Salvar'; }
  };
}

// === BLOCO 4: PÁGINA DA FICHA DENTRO DO APP (demonstração / preencher junto) ===
// prefill (opcional): { R, marcas } mandados pra página assim que ela avisa que carregou.
export function abrirPaginaFicha(url, titulo, onFechar, prefill) {
  const ov = document.createElement('div');
  ov.className = 'fi-pagina-ov';
  ov.innerHTML = `<div class="fi-pagina-top"><span>${_esc(titulo || 'Ficha')}</span>
    <button class="fi-pagina-x" type="button" aria-label="Fechar">✕</button></div>
    <iframe class="fi-pagina-frame" src="${_esc(url)}" title="Ficha de atendimento"></iframe>`;
  document.body.appendChild(ov);
  const frame = ov.querySelector('iframe');
  const aoPronto = e => {
    if (e.source !== frame.contentWindow || e.data?.tipo !== 'ficha-pronta' || !prefill) return;
    frame.contentWindow.postMessage({ tipo: 'ficha-prefill', R: prefill.R || {}, marcas: prefill.marcas || {} }, location.origin);
  };
  window.addEventListener('message', aoPronto);
  const close = trapModalBack(() => { window.removeEventListener('message', aoPronto); ov.remove(); onFechar?.(); });
  ov.querySelector('.fi-pagina-x').onclick = () => close();
  return close;
}

// === BLOCO 4B: SITUAÇÃO DA FICHA (o que falta, sem precisar abrir) ===
// Quais fichas essa cliente precisa: pelos serviços que ela agendou (ex: Deusa → estética,
// terapêutica → massoterapia) + as que ela já respondeu. Sem nada: a da profissão.
const _NOME_MOD = { estetica: '✨ Estética', massoterapia: '💆 Massoterapia', pele: '🌸 Pele e acne', geral: '📋 Ficha única' };
function _modeloDoServico(cfg, nome) {
  const servs = cfg?.servicos || [], n = String(nome || '').trim(); if (!n) return null;
  const s = servs.find(x => x.nome === n) || servs.find(x => n.startsWith(String(x.nome).split(' (')[0]));
  if (!s) return null;
  return usaFichaUnica(_cfgFicha(cfg).profissao) ? 'geral' : fichaDoServico(s, _cfgFicha(cfg).profissao);
}
// Queixa de cada serviço (ficha única): Esculpe → corpo, limpeza de acne → pele, terapêutica → dor…
function _queixasDosServicos(cfg, nomes) {
  const servs = cfg?.servicos || [], out = new Set();
  for (const nome of nomes) {
    const n = String(nome || '').trim(); if (!n) continue;
    const s = servs.find(x => x.nome === n) || servs.find(x => n.startsWith(String(x.nome).split(' (')[0]));
    if (s) out.add(queixaDoModelo(fichaDoServico(s, _cfgFicha(cfg).profissao), s.nome));
  }
  return [...out];
}
const _queixasDoCliente = (cfg, c) => _queixasDosServicos(cfg, (c.ags || []).flatMap(a => String(a.servico || '').split(' + ')));
function _modelosDoCliente(cfg, c) {
  const prof = _cfgFicha(cfg).profissao, set = new Set();
  const ags = (c.ags || []).slice().sort((a, b) => (a.data < b.data ? 1 : -1));   // mais recente primeiro
  for (const a of ags) for (const nome of String(a.servico || '').split(' + ')) { const m = _modeloDoServico(cfg, nome); if (m) set.add(m); }
  for (const f of _fichasDoCliente(c)) if (f.modelo) set.add(f.modelo);
  const out = [...set].filter(m => MODELOS[m]);
  return out.length ? out : [usaFichaUnica(prof) ? 'geral' : prof];
}
function _situacao(c, modelo = null) {
  const fs = _fichasDoCliente(c).filter(f => !modelo || (f.modelo || 'massoterapia') === modelo);
  const resps = fs.filter(f => f.respondida_em).sort((a, b) => (a.respondida_em < b.respondida_em ? -1 : 1));
  const resp = resps[resps.length - 1] || null;
  const rasc = fs.filter(f => f.rascunho && f.rascunho_em && (!resp || f.rascunho_em > resp.respondida_em))
    .sort((a, b) => (a.rascunho_em < b.rascunho_em ? 1 : -1))[0] || null;
  const falta = resp ? faltando(MODELOS[resp.modelo] || MODELOS.massoterapia, resp.respostas, resp.mapa) : [];
  return { resps, resp, rasc, falta, saude: falta.some(x => x.saude) };
}
const _txtFalta = st => `${st.falta.length} em branco${st.saude ? ' · ⚠️ saúde' : ''}`;
// "a, b e c"
const _lista = arr => arr.length > 1 ? arr.slice(0, -1).join(', ') + ' e ' + arr[arr.length - 1] : (arr[0] || '');
// Frase embaixo do botão da ficha: "Maria está com a ficha incompleta. Não respondeu: sono e alergia."
function _fraseFalta(c, st) {
  if (!st.resp || !st.falta.length) return '';
  const saude = st.falta.filter(x => x.saude).map(x => x.curta);
  const outras = st.falta.filter(x => !x.saude).map(x => x.curta);
  return `<div class="fi-perfil-falta${saude.length ? ' saude' : ''}"><b>${_esc(_primeiro(c.nome))}</b> está com a ficha incompleta.
    ${saude.length ? `<br>⚠️ <b>Saúde:</b> não respondeu ${_esc(_lista(saude))}.` : ''}
    ${outras.length ? `<br>Não respondeu ${_esc(_lista(outras))}.` : ''}</div>`;
}

// Etiqueta pra lista de 👥 Clientes da Agenda.
export function statusFichaClienteHtml(cfg, c) {
  if (!fichaAtiva(cfg)) return '';
  const st = _situacao(c);
  if (st.resp) return st.falta.length
    ? ` · <span class="fi-st aviso${st.saude ? ' saude' : ''}">📋 ${_txtFalta(st)}</span>`
    : ' · <span class="fi-st ok">📋 ficha completa</span>';
  if (st.rasc) return ' · <span class="fi-st aviso">📋 começou e não enviou</span>';
  return ' · <span class="fi-st">📋 sem ficha</span>';
}

// "Preencher/Atualizar junto": abre a ficha do cliente dentro do app, já com o que ele respondeu.
async function _abrirJunto(cfg, c, aoFechar, modelo = null) {
  // busca o mais recente do banco (o cliente pode ter começado a preencher agora há pouco)
  if (!_demo) try { _fichas = await getFichas(); } catch {}
  modelo = modelo || _modelosDoCliente(cfg, c)[0];
  const st = _situacao(c, modelo);
  // o que já foi respondido: rascunho em andamento (se mais novo) ou a última ficha enviada
  const prefill = st.rasc ? st.rasc.rascunho : st.resp ? { R: st.resp.respostas || {}, marcas: st.resp.mapa || {} } : null;
  if (_demo) { abrirPaginaFicha(`/ficha/${cfg.slug}?demo=1&p=${modelo}`, 'Demonstração', null, prefill); return; }
  const f = await _fichaDoClienteOuNova(cfg, c, modelo);
  // ao fechar, recarrega pra ficha aparecer como respondida
  abrirPaginaFicha(_linkCliente(cfg, f, _queixasDoCliente(cfg, c)).replace(location.origin, ''), `Ficha de ${_primeiro(c.nome)}`,
    async () => { await carregarFichas(cfg); aoFechar?.(); }, prefill);
}

// Depois que a PROFISSIONAL marca um atendimento: se o cliente ainda não respondeu a ficha,
// pergunta se quer mandar o link pelo WhatsApp. Espera o popup do agendamento fechar antes.
export async function oferecerFichaAposAgendar(cfg, { nome, contato, servico } = {}) {
  try {
    if (!fichaAtiva(cfg) || String(contato || '').replace(/\D/g, '').length < 10) return;
    await new Promise(r => setTimeout(r, 450));
    if (!_demo) _fichas = await getFichas();
    const c = { nome, contato };
    const modelo = _modeloDoServico(cfg, String(servico || '').split(' + ')[0]) || _cfgFicha(cfg).profissao;
    if (_situacao(c, modelo).resp) return;   // já respondeu essa ficha: nada a perguntar
    const ov = document.createElement('div');
    ov.className = 'modal-overlay'; ov.id = 'fi-oferta-ov';
    ov.innerHTML = `<div class="modal ag-fmodal"><div class="ag-fcorpo">
      <div class="ag-fhead">📋 Enviar a ficha pra ${_esc(_primeiro(nome))} preencher?</div>
      <div class="fi-secao-sub" style="margin-top:0">${_esc(_primeiro(nome))} responde pelo celular antes da sessão (uns 5 minutos) e as respostas aparecem no perfil, em 👥 Clientes.</div>
      <div class="ag-fbtns">
        <button class="btn-secondary" id="fi-oferta-nao" type="button">Agora não</button>
        <button class="btn-primary" id="fi-oferta-sim" type="button">📤 Enviar pelo WhatsApp</button>
      </div>
    </div></div>`;
    document.body.appendChild(ov);
    const close = trapModalBack(() => ov.remove());
    ov.addEventListener('click', e => { if (e.target === ov) close(); });
    ov.querySelector('#fi-oferta-nao').onclick = () => close();
    ov.querySelector('#fi-oferta-sim').onclick = async () => {
      // abre a janela JÁ no clique (senão o navegador bloqueia depois do await)
      const w = window.open('', '_blank');
      try {
        const f = await _fichaDoClienteOuNova(cfg, c, modelo);
        const msg = `Oi ${_primeiro(nome)}! Pra eu te receber já sabendo o que você precisa e deixar tudo pronto, responde essa fichinha por gentileza (leva uns 5 minutos): ${_linkCliente(cfg, f, _queixasDosServicos(cfg, String(servico || '').split(' + ')))}`;
        const url = _waLink(contato, msg);
        if (w) w.location.href = url; else location.href = url;
        close();
      } catch (err) { try { w?.close(); } catch {} showToast('Erro: ' + err.message, 'error'); }
    };
  } catch { /* sem ficha/sem rede: não atrapalha o agendamento */ }
}

// === BLOCO 5: FICHA NO PERFIL DO CLIENTE ===
// O que a tela de sessão precisa saber: profissão, cfg (plano de medidas por cliente) e se a cliente autorizou fotos.
const _ctxSessao = (cfg, resp) => ({ cfg, profissao: _cfgFicha(cfg).profissao, fotos: resp?.respostas?.foto_acomp || null,
  temDor: fichaTemDor(resp) ?? (_cfgFicha(cfg).profissao === 'estetica' ? false : null),
  insta: resp?.respostas?.foto_insta || null, salvarCfg: async fc => { await salvarFichaCfg(fc); cfg.ficha_cfg = fc; } });
export function perfilFichaHtml(cfg, c) {
  if (!fichaAtiva(cfg)) return '';
  const mods = _modelosDoCliente(cfg, c);
  const respEst = _situacao(c, 'estetica').resp || _situacao(c).resp;
  return `<div class="fi-perfil">
    <div class="pf-sec"><div class="pf-sec-tit">📋 Ficha de cadastro</div><div class="pf-sec-sub">Saúde e histórico: ela responde antes do primeiro atendimento.</div></div>
    ${mods.map(m => _fichaModeloHtml(c, m, mods.length > 1)).join('')}
    ${sessoesPerfilHtml(c, _ctxSessao(cfg, respEst))}
  </div>`;
}
// Cada resposta é um registro (fase 1, 2, 3…): a mais recente em destaque, as anteriores embaixo.
function _fichaModeloHtml(c, modelo, varias) {
  const st = _situacao(c, modelo);
  const { resps, resp } = st;
  return `<div class="fi-perfil-mod">
    ${varias ? `<div class="fi-perfil-mod-tit">📋 Ficha · ${_NOME_MOD[modelo] || modelo}</div>` : ''}
    ${st.rasc ? `<div class="fi-perfil-rasc">✏️ Começou a preencher em ${_dataBr(st.rasc.rascunho_em)} e ainda não enviou. Dá pra continuar junto.</div>` : ''}
    ${resp
      ? `<button class="fi-perfil-ver${st.falta.length ? ' falta' : ''}${st.saude ? ' saude' : ''}" data-fi-ver="${_esc(resp.id)}" type="button"><span>📋 Ver ficha${resps.length > 1 ? ` · fase ${resps.length}` : ''}</span><small>respondida em ${_dataBr(resp.respondida_em)} · ${st.falta.length ? '⚠️ ' + _txtFalta(st) : '✅ completa'}</small></button>
        ${_fraseFalta(c, st)}
        ${st.falta.length && c.contato ? `<button class="fi-btn" data-fi-falta="${_esc(resp.id)}" type="button">📤 ${resp.pedir ? 'Pedir de novo' : 'Pedir'} o que falta pelo WhatsApp</button>` : ''}
        ${st.falta.length && resp.pedir ? `<div class="fi-perfil-pedido">⏳ Pedido em ${_dataBr(resp.pedir_em)}. Ainda não respondeu.</div>` : ''}
        ${resps.length > 1 ? `<div class="fi-fases">${resps.slice(0, -1).reverse().map(f => `<button class="fi-fase" data-fi-ver="${_esc(f.id)}" type="button">Fase ${resps.indexOf(f) + 1} · ${_dataBr(f.respondida_em)} ›</button>`).join('')}</div>` : ''}`
      : `<div class="pf-status pend">⏳ Ainda não respondida</div>`}
    <div class="fi-perfil-acoes">
      ${!resp && c.contato ? `<button class="fi-btn" data-fi-enviar="${modelo}" type="button">📤 Enviar ficha pelo WhatsApp</button>` : ''}
      ${!resp ? `<button class="fi-btn" data-fi-junto="${modelo}" type="button">✍️ ${st.rasc ? 'Continuar junto agora' : 'Preencher junto agora'}</button>` : ''}
    </div>
  </div>`;
}

// Link do cliente: reaproveita o código de uma ficha dele; senão cria o convite.
async function _fichaDoClienteOuNova(cfg, c, modelo = null) {
  modelo = modelo || _modelosDoCliente(cfg, c)[0];
  const fs = _fichasDoCliente(c).filter(f => (f.modelo || 'massoterapia') === modelo);
  const comCodigo = fs.find(f => !f.respondida_em) || fs[0];
  if (comCodigo) return comCodigo;
  const f = await criarConviteFicha({ nome: c.nome, contato: c.contato, modelo });
  _fichas.unshift(f);
  return f;
}

// (02/12) Pras mensagens prontas: a cliente já respondeu a ficha? e o link dela (cria o convite só quando pede)
export const fichaRespondida = (cfg, c) => !!_situacao(c).resp;
export async function linkFichaDoCliente(cfg, c) {
  if (_demo) return `${location.origin}/ficha/${cfg.slug}?demo=1`;
  const f = await _fichaDoClienteOuNova(cfg, c);
  return _linkCliente(cfg, f, _queixasDoCliente(cfg, c));
}

// (08/12) Resumo da ficha pro Kanban da Gestão de Leads: null = não usa ficha
export function resumoFicha(cfg, c) {
  if (!fichaAtiva(cfg) || _erroSql) return null;
  const { resp, rasc, falta } = _situacao(c), r = resp?.respostas || {};
  return { id: resp?.id || null, comecou: !!rasc, falta: falta.length, pedida: !!resp?.pedir, alerta: resp ? _alertaSaude(r) : [] };
}
// O que a profissional precisa saber antes de atender (cirurgia, gestação, alergia, remédio…)
const _alertaSaude = r => [...[].concat(r.saude || []).filter(x => x && x !== 'Nenhuma dessas'),
  ...(r.alergia === 'Sim' ? [`Alergia${r.alergia_qual ? `: ${r.alergia_qual}` : ''}`] : []),
  ...(r.remedio === 'Sim' ? [`Toma remédio${r.remedio_qual ? `: ${r.remedio_qual}` : ''}`] : [])];
export function verFichaDoCliente(cfg, c, { clientes, redesenhar } = {}) {
  const f = _situacao(c).resp;
  if (f) abrirFicha(f, { cfg, clientes, redesenhar, cliente: c });
}
// Abre o WhatsApp já com o link. A janela abre JÁ no clique (senão o navegador bloqueia depois do await).
async function _mandarZap(c, btn, montar) {
  if (_demo) { showToast('Na demonstração não envia nada 🙂', 'info'); return false; }
  btn.disabled = true;
  const w = window.open('', '_blank');
  try {
    const url = _waLink(c.contato, await montar());
    if (w) w.location.href = url; else location.href = url;
    return true;
  } catch (err) { try { w?.close(); } catch {} showToast('Erro: ' + err.message, 'error'); return false; }
  finally { btn.disabled = false; }
}
export function enviarFichaZap(cfg, c, btn, modelo = null) {
  return _mandarZap(c, btn, async () => {
    const f = await _fichaDoClienteOuNova(cfg, c, modelo);
    return `Oi ${_primeiro(c.nome)}! Pra eu te receber já sabendo o que você precisa e deixar tudo pronto, responde essa fichinha por gentileza (leva uns 5 minutos): ${_linkCliente(cfg, f, _queixasDoCliente(cfg, c))}`;
  });
}
export function pedirFaltaZap(cfg, c, btn, fichaId = null) {
  const f = fichaId ? _fichas.find(x => x.id === fichaId) : _situacao(c).resp;
  if (!f) return Promise.resolve(false);
  return _mandarZap(c, btn, async () => {
    const r = f.respostas || {};
    // já tem resposta e mesmo assim falta = marcou "Outro" sem dizer qual
    const ids = faltando(MODELOS[f.modelo] || MODELOS.massoterapia, r, f.mapa)
      .map(x => (x.id !== 'mapa' && r[x.id] != null && r[x.id] !== '' && r[x.id].length !== 0) ? x.id + '_outro' : x.id);
    Object.assign(f, await pedirFalta(f.id, ids));
    return `Oi ${_primeiro(c.nome)}! Recebi a tua ficha, obrigada 💛 Ficaram só algumas perguntas em branco, e elas me ajudam a te atender com mais segurança. Consegue completar pra mim? É rapidinho: ${location.origin}/ficha/${cfg.slug}/${f.codigo}?completar=1`;
  });
}

export function wirePerfilFicha(ov, cfg, c, { clientes, redesenhar, agendar } = {}) {
  if (!fichaAtiva(cfg)) return;
  // redesenha só o pedaço da ficha dentro do perfil (o popup continua aberto)
  const atualizar = () => {
    const box = ov.querySelector('.fi-perfil'); if (!box) return;
    box.outerHTML = perfilFichaHtml(cfg, c);
    wirePerfilFicha(ov, cfg, c, { clientes, redesenhar, agendar });
    redesenhar?.();
  };
  wireSessoesPerfil(ov, c, atualizar, { ..._ctxSessao(cfg, _situacao(c, 'estetica').resp || _situacao(c).resp), agendar });
  ov.querySelectorAll('.fi-perfil [data-fi-ver]').forEach(b => b.addEventListener('click', () => {
    const f = _fichas.find(x => x.id === b.dataset.fiVer);
    if (f) abrirFicha(f, { cfg, clientes, redesenhar: atualizar, cliente: c });
  }));
  ov.querySelectorAll('[data-fi-enviar]').forEach(bt => bt.addEventListener('click', e => enviarFichaZap(cfg, c, e.currentTarget, bt.dataset.fiEnviar)));
  // Ficha incompleta: a cliente recebe um link só com as perguntas em branco (entra na mesma ficha)
  ov.querySelectorAll('[data-fi-falta]').forEach(bt => bt.addEventListener('click', async e => {
    if (await pedirFaltaZap(cfg, c, e.currentTarget, bt.dataset.fiFalta)) atualizar();
  }));
  ov.querySelectorAll('[data-fi-junto]').forEach(bt => bt.addEventListener('click', async e => {
    const btn = e.currentTarget; btn.disabled = true;
    try { await _abrirJunto(cfg, c, atualizar, btn.dataset.fiJunto); }
    catch (err) { showToast('Erro: ' + err.message, 'error'); }
    finally { btn.disabled = false; }
  }));
}

// === BLOCO 7: PDF DA FICHA (só as respostas do caso dela, separadas por bloco) ===
// jsPDF vem do cdnjs na hora (só quando a profissional toca no botão).
async function _jsPDF() {
  if (window.jspdf?.jsPDF) return window.jspdf.jsPDF;
  await new Promise((ok, erro) => { const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'; s.onload = ok; s.onerror = () => erro(new Error('Sem internet pra montar o PDF')); document.head.appendChild(s); });
  return window.jspdf.jsPDF;
}
// Helvetica do PDF não tem emoji: tira os símbolos e deixa o texto
const _semEmoji = t => String(t || '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}\u{2B00}-\u{2BFF}]/gu, '').replace(/\s{2,}/g, ' ').trim();
async function _pdfFicha(f, cfg, modelo) {
  const jsPDF = await _jsPDF();
  const r = f.respostas || {}, mapa = f.mapa || {};
  const cor = paletaDe(cfg?.ficha_cfg?.marca).principal || '#7c5ca8';
  const rgb = [1, 3, 5].map(i => parseInt(cor.replace('#', '').slice(i - 1, i + 1), 16) || 0);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, M = 16, LW = W - M * 2;
  let y = 0;
  const novaPag = () => { doc.addPage(); y = M; };
  const cabe = h => { if (y + h > 297 - M) novaPag(); };
  // cabeçalho
  doc.setFillColor(...rgb); doc.rect(0, 0, W, 30, 'F');
  doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(17);
  doc.text(_semEmoji(`Ficha de ${f.cliente_nome || 'cliente'}`), M, 14);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
  const negocio = _semEmoji(cfg?.ficha_cfg?.marca?.nome || String(cfg?.titulo || '').split(' · ')[1] || cfg?.titulo || '');
  doc.text([negocio, [f.cliente_contato, f.respondida_em ? 'respondida em ' + _dataBr(f.respondida_em) : ''].filter(Boolean).join(' · ')].filter(Boolean), M, 21);
  y = 40;
  for (const b of blocosDe(modelo, r)) {
    const linhas = [];
    for (const p of b.perguntas) {
      if (p.tipo === 'aviso' || p.ident) continue;
      if (p.se && !p.se(r)) continue;
      if (p.tipo === 'mapa') {
        const ms = Object.keys(mapa).filter(k => temMarca(mapa[k]));
        if (ms.length) linhas.push([p.q, ms.map(k => { const m = mapa[k];
          return `${nomeDa(k)}${ladoDa(k) ? ' (' + ladoDa(k) + ')' : ''}: ${TIPOS_MARCA.filter(t => m[t.k] > 0).map(t => t.nome.split(' ')[0].toLowerCase() + ' ' + NIVEIS[m[t.k]].toLowerCase()).join(', ')}`; }).join('; ')]);
        continue;
      }
      const t = _valorTxt(p, r); if (t) linhas.push([p.q, t]);
    }
    if (!linhas.length) continue;
    cabe(16);
    doc.setFillColor(...rgb); doc.rect(M, y - 4.5, 1.6, 6.5, 'F');
    doc.setTextColor(...rgb); doc.setFont('helvetica', 'bold'); doc.setFontSize(12.5);
    doc.text(_semEmoji(b.nome), M + 4, y); y += 7;
    for (const [q, a] of linhas) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(90, 90, 100);
      const qq = doc.splitTextToSize(_semEmoji(q), LW);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
      const aa = doc.splitTextToSize(_semEmoji(a), LW);
      cabe(qq.length * 4.4 + aa.length * 5.2 + 3);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); doc.setTextColor(90, 90, 100); doc.text(qq, M, y); y += qq.length * 4.4;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(30, 30, 40); doc.text(aa, M, y); y += aa.length * 5.2 + 3;
    }
    y += 4;
  }
  return doc.output('blob');
}
async function _compartilharPdf(blob, nome, texto) {
  const file = new File([blob], nome, { type: 'application/pdf' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text: texto }); return; } catch { return; } }
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// === BLOCO 6: VER A FICHA RESPONDIDA ===
function _valorTxt(p, r) {
  const v = r[p.id];
  if (v == null || v === '') return '';
  if (p.tipo === 'escala') return `${v} de 10`;
  if (p.tipo === 'data') { const [y, m, d] = String(v).split('-'); return d ? `${d}/${m}/${y}` : v; }
  let t = Array.isArray(v) ? v.join(' · ') : String(v);
  if (r[p.id + '_outro']) t = t.replace('Outro', 'Outro: ' + r[p.id + '_outro']);
  return t;
}
function _mapaSvg(lista, mapa, vista) {
  const ladoEsq = vista === 'frente' ? '_d' : '_e', ladoDir = vista === 'frente' ? '_e' : '_d';
  let out = '';
  for (const r of lista) {
    for (const [suf, esp] of (r.par ? [[ladoEsq, false], [ladoDir, true]] : [['', false]])) {
      const m = mapa[r.id + suf];
      let fill = '';
      if (temMarca(m)) {
        const t = (m.dor || 0) >= (m.inchaco || 0) ? 'dor' : 'inchaco';
        fill = ` style="fill:color-mix(in srgb, ${t === 'dor' ? '#ef4444' : '#3e9bff'} ${[0, 40, 65, 92][m[t]]}%, transparent)"`;
      }
      out += `<path class="fi-r" d="${r.d}"${esp ? ' transform="translate(240,0) scale(-1,1)"' : ''}${fill}/>`;
    }
  }
  return `<svg class="fi-mapa-svg" viewBox="0 0 240 500">${out}</svg>`;
}

export function abrirFicha(f, { cfg, clientes = [], redesenhar, cliente } = {}) {
  const modelo = MODELOS[f.modelo] || MODELOS.massoterapia;
  const r = f.respostas || {};
  const mapa = f.mapa || {};
  const marcas = Object.keys(mapa).filter(k => temMarca(mapa[k]));
  const semCliente = !cliente && !clientes.some(c => c.contato && mesmoNumero(f.cliente_digitos || f.cliente_contato, c.contato));
  const falta = faltando(modelo, r, mapa);
  const blocos = blocosDe(modelo, r).map((b, bi) => {
    const linhas = b.perguntas.filter(p => !['aviso', 'mapa'].includes(p.tipo) && !p.ident).map(p => {
      const t = _valorTxt(p, r);
      return t ? `<div class="fi-qa"><div class="fi-q">${_esc(p.q)}</div><div class="fi-a">${_esc(t)}</div></div>` : '';
    }).join('');
    const ehSaude = b.nome === 'Saúde e segurança';
    const alerta = ehSaude && ((r.saude || []).some(x => x !== 'Nenhuma dessas') || r.alergia === 'Sim' || r.remedio === 'Sim');
    const temMapa = b.perguntas.some(p => p.tipo === 'mapa');
    const mapaHtml = temMapa ? `<div class="fi-q" style="margin-bottom:6px">Onde o corpo pede atenção</div>
      <div class="fi-mapa">${_mapaSvg(FRENTE, mapa, 'frente')}${_mapaSvg(COSTAS, mapa, 'costas')}</div>
      <div class="fi-mapa-leg"><span>Frente</span><span>Costas</span></div>
      ${marcas.length ? marcas.map(k => { const m = mapa[k]; return `<div class="fi-marca">
        <span>${_esc(nomeDa(k))}${ladoDa(k) ? ` <small>(${ladoDa(k)})</small>` : ''}${m.dor > 0 && (m.quando || []).length ? `<br><small>${_esc(m.quando.join(' · ').toLowerCase())}</small>` : ''}</span>
        <span class="fi-marca-tags">${TIPOS_MARCA.filter(t => m[t.k] > 0).map(t => `<span class="fi-tag ${t.k}">${t.nome.split(' ')[0]} ${NIVEIS[m[t.k]].toLowerCase()}</span>`).join('')}</span></div>`; }).join('')
        : '<div class="fi-vazio">Nada marcado no mapa.</div>'}` : '';
    if (!linhas && !mapaHtml) return '';
    return `<div class="fi-bloco${alerta ? ' alerta' : ''}"><div class="fi-bloco-tit">${bi + 1}. ${_esc(b.nome)}${alerta ? ' · ⚠️ atenção' : ''}</div>${mapaHtml}${linhas || (temMapa ? '' : '<div class="fi-vazio">Pulou essa parte.</div>')}</div>`;
  }).join('');

  const ov = document.createElement('div');
  ov.className = 'modal-overlay fi-ver-ov'; ov.id = 'fi-ver-ov';
  ov.innerHTML = `<div class="modal ag-modal"><div class="ag-corpo">
    <div class="ag-header">
      <button class="fr-voltar" id="fi-ver-back" type="button" aria-label="Voltar"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M11 19l-7-7 7-7"/></svg></button>
      <div class="ag-title">📋 Ficha de ${_esc(_primeiro(f.cliente_nome) || 'cliente')}</div>
    </div>
    <div class="ag-scroll">
      <div class="fi-cab"><b>${_esc(f.cliente_nome || '')}</b><small>${_esc(f.cliente_contato || '')}${f.respondida_em ? ' · respondida em ' + _dataBr(f.respondida_em) : ''}</small></div>
      ${cfg ? `<button class="fi-btn fi-editar" id="fi-editar" type="button">✏️ Editar ficha${falta.length ? ' e completar o que falta' : ''}</button>` : ''}
      <button class="fi-btn fi-editar" id="fi-pdf" type="button">📄 Compartilhar PDF da ficha</button>
      ${semCliente && clientes.length ? `<label class="input-field"><div class="input-field-label">Ligar a um cliente da Agenda</div>
        <select id="fi-ligar"><option value="">— é um cliente novo —</option>
          ${clientes.map(c => `<option value="${_esc(c.key)}">${_esc(c.nome)}${c.contato ? ' · ' + _esc(c.contato) : ''}</option>`).join('')}
        </select></label>` : ''}
      ${falta.length ? `<div class="fi-falta${falta.some(x => x.saude) ? ' saude' : ''}">
        <div class="fi-falta-tit">⚠️ Ficou em branco (${falta.length})</div>
        ${[...new Set(falta.map(x => x.bloco))].map(bl => `<div class="fi-falta-bl">${_esc(bl)}</div>
          ${falta.filter(x => x.bloco === bl).map(x => `<div class="fi-falta-q">• ${_esc(x.q)}</div>`).join('')}`).join('')}
      </div>` : '<div class="fi-completa">✅ Ficha completa: todas as perguntas respondidas.</div>'}
      ${blocos}
      <button class="fi-excluir" id="fi-excluir" type="button">🗑 Apagar essa ficha</button>
    </div>
  </div></div>`;
  document.body.appendChild(ov);
  const close = trapModalBack(() => ov.remove());
  ov.querySelector('#fi-ver-back').onclick = () => history.back();
  ov.querySelector('#fi-ligar')?.addEventListener('change', async e => {
    const c = clientes.find(x => x.key === e.target.value); if (!c) return;
    try {
      await ligarFichaCliente(f.id, { nome: c.nome, contato: c.contato });
      Object.assign(f, { cliente_nome: c.nome, cliente_contato: c.contato, cliente_digitos: String(c.contato || '').replace(/\D/g, '') });
      showToast(`✅ Ficha ligada a ${_primeiro(c.nome)}`, 'success'); close(); redesenhar?.();
    } catch (err) { showToast('Erro: ' + err.message, 'error'); }
  });
  ov.querySelector('#fi-pdf').onclick = async e => {
    const b = e.currentTarget; b.disabled = true; const txt0 = b.textContent; b.textContent = 'Montando o PDF…';
    try {
      const blob = await _pdfFicha(f, cfg, modelo);
      const nome = `ficha-${String(f.cliente_nome || 'cliente').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cliente'}.pdf`;
      await _compartilharPdf(blob, nome, `Ficha de ${f.cliente_nome || 'cliente'}`);
    } catch (err) { showToast('Erro: ' + err.message, 'error'); }
    finally { b.disabled = false; b.textContent = txt0; }
  };
  ov.querySelector('#fi-editar')?.addEventListener('click', async () => {
    const c = cliente || { nome: f.cliente_nome, contato: f.cliente_contato };
    // abre por cima; ao terminar, fecha esta ficha (ficou velha) e atualiza o perfil
    try { await _abrirJunto(cfg, c, () => { if (ov.isConnected) close(); redesenhar?.(); }); }
    catch (err) { showToast('Erro: ' + err.message, 'error'); }
  });
  ov.querySelector('#fi-excluir').onclick = async () => {
    if (_demo) { showToast('Na demonstração não apaga nada 🙂', 'info'); return; }
    const ok = await confirmModal({ title: 'Apagar ficha?', message: 'As respostas dessa ficha somem pra sempre.', confirmText: 'Apagar', danger: true });
    if (!ok) return;
    try { await excluirFicha(f.id); _fichas = _fichas.filter(x => x.id !== f.id); close(); redesenhar?.(); showToast('Ficha apagada', 'info'); }
    catch (err) { showToast('Erro: ' + err.message, 'error'); }
  };
}
