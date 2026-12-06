// ─── ÍNDICE ──────────────────────────────────────────────────
// Hub "Rifa Solidária" (lado do DONO). Lista as rifas do usuário, cria/edita
// (as perguntas certas pra montar tudo), mostra o link pra compartilhar, quem
// pegou cada número (nome+WhatsApp) e o SORTEIO AO VIVO (aleatório ou manual).
// Pagamento = chave Pix do próprio criador (ele confirma quem pagou).
// ─────────────────────────────────────────────────────────────
import {
  getMinhasRifas, criarRifa, atualizarRifa, excluirRifa,
  getParticipantes, marcarPago, removerParticipante, sortearPremio, definirStatusSorteio,
  getExpirados, apagarExpirado, prazoPagar, PRAZO_PAGAR_H, prazoDaRifa, devolverExpirado,
  getMpConta, iniciarConexaoMp, desconectarMp,
} from './rifas.js';
import { showToast, confirmModal } from './aviso-tela.js';
import { trapModalBack } from './modal-voltar.js';

const WA_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" style="flex:none"><path d="M17.5 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.06 2.88 1.21 3.08c.15.2 2.09 3.2 5.07 4.49.71.31 1.26.49 1.69.63.71.23 1.35.19 1.86.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.42-.07-.12-.27-.19-.57-.34zM12 2a10 10 0 0 0-8.55 15.2L2 22l4.9-1.28A10 10 0 1 0 12 2zm5.9 15.9A8 8 0 0 1 7.6 19.2l-.28-.17-2.9.76.77-2.83-.18-.29A8 8 0 1 1 17.9 17.9z"/></svg>';
// Seta de voltar (mesmo desenho da Caixa de Ferramentas / comunidade)
const SVG_VOLTAR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M11 19l-7-7 7-7"/></svg>';
// Menu de 3 pontinhos (kebab) do card da rifa
const SVG_KEBAB = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';

let _rifas = [], _sel = null, _parts = [], _exp = [], _premios = [], _close = null, _mpConta = null;

const _esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const _preco = v => (v == null || v === '' ? '' : Number(v).toFixed(2).replace('.', ','));
const _pad2 = n => String(n).padStart(2, '0');
function _waLink(zap, msg) {
  let d = String(zap || '').replace(/\D/g, ''); if (!d) return null;
  if (!d.startsWith('55') && d.length <= 11) d = '55' + d;
  return `https://wa.me/${d}${msg ? `?text=${encodeURIComponent(msg)}` : ''}`;
}
// timestamptz ↔ valor do <input type="datetime-local"> (hora local).
function _toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso); if (isNaN(d)) return '';
  return `${d.getFullYear()}-${_pad2(d.getMonth() + 1)}-${_pad2(d.getDate())}T${_pad2(d.getHours())}:${_pad2(d.getMinutes())}`;
}
const _fromLocalInput = s => (s ? new Date(s).toISOString() : null);
function _fmtSorteio(iso) {
  if (!iso) return null;
  const d = new Date(iso); if (isNaN(d)) return null;
  return `${_pad2(d.getDate())}/${_pad2(d.getMonth() + 1)}/${d.getFullYear()} às ${_pad2(d.getHours())}:${_pad2(d.getMinutes())}`;
}
const _linkDe = slug => `${location.origin}/rifa/${slug}`;

// ═══════════════════════════════════════════════════════════════
// BLOCO 1: ABRIR + LISTA
// ═══════════════════════════════════════════════════════════════
export async function abrirRifas() {
  _sel = null; _parts = []; _exp = []; _premios = [];
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = 'rifas-ov';
  ov.innerHTML = `<div class="modal ag-modal"><div class="ag-corpo rf-corpo"><div class="ag-load">Carregando…</div></div></div>`;
  document.body.appendChild(ov);
  ov.addEventListener('click', (e) => { if (e.target === ov) _close?.(); });
  _close = trapModalBack(() => ov.remove());
  try { [_rifas, _mpConta] = await Promise.all([getMinhasRifas(), getMpConta().catch(() => ({ connected: false }))]); }
  catch (e) {
    const c = ov.querySelector('.ag-corpo');
    if (c) c.innerHTML = `<div class="ag-erro">Não deu pra carregar suas rifas.<br><small>${_esc(e.message)}</small><br><br><small>Se aparecer erro de tabela/coluna, falta rodar o SQL <b>rifa-self-service.sql</b> no Supabase.</small></div>`;
    return;
  }
  desenharLista();
}

function _corpo() { return document.querySelector('#rifas-ov .rf-corpo'); }

function desenharLista() {
  const corpo = _corpo(); if (!corpo) return;
  corpo.innerHTML = `
    <div class="ag-header">
      <button class="fr-voltar" id="rf-hub-back" type="button" aria-label="Voltar">${SVG_VOLTAR}</button>
      <div class="ag-title">🎟️ Rifa Solidária</div>
    </div>
    <div class="ag-scroll">
      <div class="rf-intro">Crie sua rifa, compartilhe o link e acompanhe quem escolheu cada número. O dinheiro cai direto na <b>sua conta</b>.</div>
      <button class="btn-primary rf-nova-btn" id="rf-nova" type="button">➕ Criar nova rifa</button>
      <div class="rf-minhas" id="rf-minhas">
        ${_rifas.length ? _rifas.map(r => `
          <div class="rf-card2" data-card="${_esc(r.id)}">
            <button class="rf-card2-main" data-rifa="${_esc(r.id)}" type="button">
              <div class="rf-card2-top">
                <span class="rf-card2-nome">${_esc(r.titulo || 'Rifa')}</span>
                <span class="rf-card2-tag ${r.ativo ? 'on' : 'off'}">${r.ativo ? 'ativa' : 'pausada'}</span>
              </div>
              <div class="rf-card2-sub">${r.total_numeros || 0} números${r.valor_numero ? ` · R$ ${_preco(r.valor_numero)} cada` : ''}${r.sorteio_status === 'encerrado' ? ' · ✅ sorteada' : ''}</div>
            </button>
            <button class="rf-card2-kebab" data-kebab="${_esc(r.id)}" type="button" aria-label="Opções">${SVG_KEBAB}</button>
          </div>`).join('') : '<div class="ag-vazio">Você ainda não tem rifas. Crie a primeira! 🎟️</div>'}
      </div>
    </div>`;
  // history.back() (não _close direto): deixa o popstate chegar antes da remoção
  // do overlay pra guarda do hub Ferramentas funcionar (senão fecha o hub junto
  // e cai na Home). Igual ao back físico do Android.
  corpo.querySelector('#rf-hub-back')?.addEventListener('click', () => history.back());   // volta pro hub Ferramentas
  corpo.querySelector('#rf-nova').onclick = () => abrirEditor(null);
  corpo.querySelectorAll('[data-rifa]').forEach(b => b.onclick = () => {
    abrirEditor(_rifas.find(r => r.id === b.dataset.rifa));
  });
  corpo.querySelectorAll('[data-kebab]').forEach(b => b.onclick = (e) => {
    e.stopPropagation();
    _abrirMenuRifa(_rifas.find(r => r.id === b.dataset.kebab));
  });
}

// ── Menu de 3 pontinhos do card: Editar / Excluir ──
function _abrirMenuRifa(rifa) {
  if (!rifa) return;
  const ov = document.createElement('div');
  ov.className = 'modal-overlay rf-menu-ov';
  ov.innerHTML = `
    <div class="rf-menu-sheet">
      <div class="rf-menu-title">${_esc(rifa.titulo || 'Rifa')}</div>
      <button class="rf-menu-item" data-act="editar" type="button">✏️ Editar</button>
      <button class="rf-menu-item danger" data-act="excluir" type="button">🗑 Excluir</button>
      <button class="rf-menu-item cancel" data-act="cancel" type="button">Cancelar</button>
    </div>`;
  document.body.appendChild(ov);
  const fechar = trapModalBack(() => ov.remove());
  ov.addEventListener('click', (e) => { if (e.target === ov) fechar(); });
  ov.querySelector('[data-act="editar"]').onclick = () => { fechar(); abrirEditor(rifa); };
  ov.querySelector('[data-act="excluir"]').onclick = () => { fechar(); _excluirRifa(rifa); };
  ov.querySelector('[data-act="cancel"]').onclick = () => fechar();
}

async function _excluirRifa(rifa) {
  if (!rifa?.id) return;
  const ok = await confirmModal({
    title: 'Excluir esta rifa?',
    message: `A rifa "${rifa.titulo || 'Rifa'}" e todos os números já escolhidos vão ser apagados. Isso não tem volta.`,
    confirmText: 'Excluir', cancelText: 'Cancelar', danger: true,
  });
  if (!ok) return;
  try {
    await excluirRifa(rifa.id);
    _rifas = _rifas.filter(r => r.id !== rifa.id);
    showToast('Rifa excluída', 'info');
    desenharLista();
  } catch (e) { showToast('Erro: ' + e.message, 'error'); }
}

// ═══════════════════════════════════════════════════════════════
// BLOCO 2: EDITOR (criar / editar uma rifa)
// ═══════════════════════════════════════════════════════════════
async function abrirEditor(rifa) {
  _sel = rifa ? { ...rifa } : _novaRifaVazia();
  _premios = Array.isArray(_sel.premios) ? _sel.premios.slice() : [];
  _parts = []; _exp = [];
  if (rifa?.id) {
    try { _parts = await getParticipantes(rifa.id); } catch {}
    _exp = await getExpirados(rifa.id);
  }
  desenharEditor();
}

function _novaRifaVazia() {
  return { id: null, titulo: '', subtitulo: '', descricao: '', total_numeros: 100,
    valor_numero: '', valor_meta: '', sorteio_em: '', whatsapp: '', premios: [],
    pix_chave: '', pix_nome: '', pix_cidade: '', sorteio_status: 'agendado', ativo: true };
}

function desenharEditor() {
  const corpo = _corpo(); if (!corpo) return;
  const r = _sel, novo = !r.id;
  corpo.innerHTML = `
    <div class="ag-header">
      <button class="fr-voltar" id="rf-back" type="button" aria-label="Voltar">${SVG_VOLTAR}</button>
      <div class="ag-title">${novo ? '🎟️ Nova rifa' : 'Minhas rifas'}</div>
    </div>
    <div class="ag-scroll">
      <div class="ag-title" style="margin:2px 0 12px">${novo ? '🎟️ Nova rifa' : '✏️ ' + _esc(r.titulo || 'Rifa')}</div>

      <div class="rf-sec-lbl">📝 Sobre a rifa</div>
      <label class="input-field"><div class="input-field-label">Título *</div>
        <input id="rf-titulo" value="${_esc(r.titulo || '')}" placeholder="Ex: Rifa Solidária pela saúde do meu pet"></label>
      <label class="input-field"><div class="input-field-label">Subtítulo <span class="ag-lbl-opt">— uma linha de chamada</span></div>
        <input id="rf-subtitulo" value="${_esc(r.subtitulo || '')}" placeholder="Ex: Toda ajuda aproxima a gente da meta"></label>
      <label class="input-field"><div class="input-field-label">História / descrição <span class="ag-lbl-opt">— explique a causa</span></div>
        <textarea id="rf-descricao" rows="4" placeholder="Conte a história e por que a rifa está sendo feita.">${_esc(r.descricao || '')}</textarea></label>

      <div class="rf-sec-lbl">🎟️ Números e valor</div>
      <div class="ag-frow">
        <label class="input-field" style="flex:1"><div class="input-field-label">Quantos números</div>
          <input id="rf-total" type="number" inputmode="numeric" min="1" step="1" value="${r.total_numeros || 100}"></label>
        <label class="input-field" style="flex:1"><div class="input-field-label">R$ por número</div>
          <input id="rf-valor" type="text" inputmode="decimal" value="${_preco(r.valor_numero)}" placeholder="10,00"></label>
      </div>
      <label class="input-field"><div class="input-field-label">Meta de arrecadação (R$) <span class="ag-lbl-opt">— opcional</span></div>
        <input id="rf-meta" type="text" inputmode="decimal" value="${_preco(r.valor_meta)}" placeholder="Ex: 2000,00"></label>

      <div class="rf-sec-lbl">🏆 Prêmios</div>
      <div class="rf-premios-ed" id="rf-premios"></div>
      <button class="ag-serv-add-btn" id="rf-premio-add" type="button">➕ Adicionar prêmio</button>

      <div class="rf-sec-lbl">💳 Como você recebe</div>
      ${_pagamentoHtml(r)}

      <div class="rf-sec-lbl">📅 Sorteio ao vivo</div>
      <label class="input-field"><div class="input-field-label">Data e hora do sorteio</div>
        <input id="rf-sorteio" type="datetime-local" value="${_toLocalInput(r.sorteio_em)}"></label>
      <label class="input-field"><div class="input-field-label">💬 Seu WhatsApp <span class="ag-lbl-opt">— botão de contato no link</span></div>
        <input id="rf-whatsapp" inputmode="tel" value="${_esc(r.whatsapp || '')}" placeholder="(DDD) 9 9999-9999"></label>

      <div class="rf-sec-lbl">⏰ Prazo pra pagar</div>
      <label class="input-field"><div class="input-field-label">Quem reserva e não paga nesse prazo perde o número <span class="ag-lbl-opt">— sem prazo, o número fica reservado até você liberar</span></div>
        <select id="rf-prazo">
          ${[[0, 'Sem prazo (recomendado se o Pix cai na tua chave)'], [24, '24 horas'], [48, '48 horas'], [72, '3 dias']].map(([v, t]) => `<option value="${v}" ${(prazoDaRifa(r) || 0) === v ? 'selected' : ''}>${t}</option>`).join('')}
        </select></label>

      <label class="ag-ativar" style="margin-top:14px">
        <input type="checkbox" id="rf-ativo" ${r.ativo ? 'checked' : ''}>
        <span><b>Rifa ativa</b> — ligada, o link funciona e as pessoas podem escolher números.</span>
      </label>

      ${novo ? '' : `
      <div class="rf-sec-lbl">🔗 Link pra compartilhar</div>
      <div class="ag-link-box">
        <input id="rf-link" readonly value="${_esc(_linkDe(r.slug))}">
        <button id="rf-copiar" class="btn-secondary" type="button">Copiar</button>
      </div>
      ${_participantesHtml()}
      ${_sorteioHtml()}`}
    </div>
    <div class="ag-rodape">
      <button class="btn-primary" id="rf-salvar" type="button" style="flex:1">${novo ? 'Criar rifa' : 'Salvar'}</button>
    </div>`;
  pintarPremios();
  wireEditor(corpo);
}

// ── Pagamento: Mercado Pago automático × chave Pix do criador ──
function _pagamentoHtml(r) {
  // Modo especial 'mp' (rifa do Pitter): recebe pela conta do app (token do servidor)
  // e confirma automático. Não é editável aqui — travado pra não virar estático sem querer.
  if (r.pix_modo === 'mp') {
    return `<div class="rf-dica-box">⚡ <b>Mercado Pago (conta do app).</b> Esta rifa recebe pela conta configurada no servidor e confirma o pagamento automaticamente. Modo especial — não editável por aqui.</div>`;
  }
  const conectado = !!_mpConta?.connected;
  // Modo salvo manda; se a rifa é NOVA (sem pix_modo) e o Mercado Pago já está
  // conectado, o padrão é MP — é o que o Elton espera (o dinheiro já cai na
  // conta MP e confirma sozinho). Sem MP conectado, cai no Pix estático.
  const modo = r.pix_modo === 'mp_connect' ? 'mp_connect'
             : r.pix_modo === 'estatico'   ? 'estatico'
             : (conectado ? 'mp_connect' : 'estatico');
  return `
    <div class="rf-modo">
      <label class="rf-modo-op ${modo === 'mp_connect' ? 'on' : ''}">
        <input type="radio" name="rf-modo" value="mp_connect" ${modo === 'mp_connect' ? 'checked' : ''}>
        <span><b>⚡ Mercado Pago</b><small>Confirma sozinho — cai direto na sua conta MP</small></span>
      </label>
      <label class="rf-modo-op ${modo === 'estatico' ? 'on' : ''}">
        <input type="radio" name="rf-modo" value="estatico" ${modo === 'estatico' ? 'checked' : ''}>
        <span><b>🔑 Minha chave Pix</b><small>Você confere e marca quem pagou</small></span>
      </label>
    </div>
    <div id="rf-modo-mp" ${modo === 'mp_connect' ? '' : 'hidden'}>
      ${conectado
        ? `<div class="rf-dica-box">✅ <b>Mercado Pago conectado.</b> Os pagamentos caem direto na sua conta e o app confirma automático.</div>
           <button class="ag-linkbtn danger" id="rf-mp-desc" type="button">Desconectar Mercado Pago</button>`
        : `<div class="rf-dica-box">Conecte sua conta do Mercado Pago <b>uma vez</b>. Depois toda rifa sua pode receber e confirmar sozinha.</div>
           <button class="btn-primary" id="rf-mp-conectar" type="button">⚡ Conectar meu Mercado Pago</button>`}
    </div>
    <div id="rf-modo-est" ${modo === 'estatico' ? '' : 'hidden'}>
      <div class="rf-dica-box">O dinheiro cai direto na sua chave Pix. Você confirma quem pagou em "Participantes".</div>
      <label class="input-field"><div class="input-field-label">Sua chave Pix *</div>
        <input id="rf-pix" value="${_esc(r.pix_chave || '')}" placeholder="Telefone, e-mail, CPF ou chave aleatória"></label>
      <div class="ag-frow">
        <label class="input-field" style="flex:1"><div class="input-field-label">Nome no Pix</div>
          <input id="rf-pixnome" value="${_esc(r.pix_nome || '')}" placeholder="Seu nome"></label>
        <label class="input-field" style="flex:1"><div class="input-field-label">Cidade</div>
          <input id="rf-pixcidade" value="${_esc(r.pix_cidade || '')}" placeholder="Ex: Porto Alegre"></label>
      </div>
    </div>`;
}

// ── Prêmios (lista dinâmica) ───────────────────────────────────
function pintarPremios() {
  const box = document.querySelector('#rf-premios'); if (!box) return;
  box.innerHTML = _premios.length ? _premios.map((p, i) => `
    <div class="rf-premio-row" data-i="${i}">
      <span class="rf-premio-n">${i + 1}º</span>
      <input class="rf-premio-in" value="${_esc(p)}" placeholder="Ex: 1 vale-presente de R$ 100">
      <button class="ag-serv-x" data-rm-premio="${i}" type="button" aria-label="Remover">✕</button>
    </div>`).join('') : '<div class="ag-serv-vazio">Sem prêmios ainda (opcional).</div>';
  box.querySelectorAll('[data-rm-premio]').forEach(b => b.onclick = () => {
    _syncPremios(); _premios.splice(+b.dataset.rmPremio, 1); pintarPremios();
  });
}
function _syncPremios() {
  const box = document.querySelector('#rf-premios'); if (!box) return;
  box.querySelectorAll('.rf-premio-row').forEach(row => { _premios[+row.dataset.i] = row.querySelector('.rf-premio-in').value; });
}

// ── Participantes (quem pegou cada número) ─────────────────────
function _participantesHtml() {
  const pagos = _parts.filter(p => p.pago).length;
  const arrec = _sel.valor_numero ? pagos * Number(_sel.valor_numero) : null;
  const disp = Math.max(0, (parseInt(_sel.total_numeros, 10) || 0) - _parts.length);
  return `
    <div class="rf-sec-lbl">👥 Participantes <span class="ag-lbl-opt">— ${disp} disponíveis · ${_parts.length} escolhidos · ${pagos} pagos${arrec != null ? ` · R$ ${_preco(arrec)}` : ''}</span></div>
    <div class="rf-golpe">🛡️ Só marca ✅ depois de ver o dinheiro na tua conta: comprovante pode ser falso. Ninguém do Falcon vai te pedir senha nem código.</div>
    <div class="rf-parts">
      ${_parts.length ? _parts.map(p => {
        const wa = _waLink(p.contato, `Oi ${p.nome || ''}! Sobre a ${_sel.titulo || 'rifa'} — número ${p.numero} 🎟️`);
        return `<div class="rf-part ${p.pago ? 'pago' : ''}" data-pid="${_esc(p.id)}">
          <button class="rf-part-check" data-toggle="${_esc(p.id)}" type="button" title="${p.pago ? 'Pago' : 'Marcar como pago'}">${p.pago ? '✅' : '⬜'}</button>
          <span class="rf-part-num">${p.numero}</span>
          <div class="rf-part-info"><b>${_esc(p.nome || '—')}</b>${p.contato ? `<small>${_esc(p.contato)}</small>` : '<small class="ag-sem-zap">sem WhatsApp</small>'}${_prazoHtml(p)}</div>
          ${wa ? `<a class="rf-part-wa" href="${wa}" target="_blank" rel="noopener">${WA_SVG}</a>` : ''}
          <button class="rf-part-x" data-rm-part="${_esc(p.id)}" type="button" aria-label="Remover">🗑</button>
        </div>`;
      }).join('') : '<div class="ag-vazio">Ninguém escolheu número ainda. Compartilhe o link!</div>'}
    </div>
    ${_expiradosHtml()}`;
}

// "⏳ faltam 5h pra pagar" no número ainda não pago
function _prazoHtml(p) {
  const fim = prazoPagar(p, _sel); if (!fim) return '';
  const min = Math.round((fim.getTime() - Date.now()) / 60000);
  if (min <= 0) return '<small class="rf-part-prazo fim">⌛ Prazo acabou: o número vai voltar a ficar livre</small>';
  const falta = min < 60 ? `${min} min` : `${Math.floor(min / 60)}h`;
  return `<small class="rf-part-prazo${min < 180 ? ' perto' : ''}">⏳ Faltam ${falta} pra pagar</small>`;
}

// Quem perdeu o número (não pagou em 24h): o dono avisa pra escolher outro
function _expiradosHtml() {
  if (!_exp.length) return '';
  const link = _sel.slug ? _linkDe(_sel.slug) : '';
  return `
    <div class="rf-sec-lbl">⌛ Perderam o número <span class="ag-lbl-opt">— não pagaram no prazo e o número voltou a ficar livre. Pagou? Toque em ↩ pra devolver</span></div>
    <div class="rf-parts">
      ${_exp.map(e => {
        const msg = `Oi ${e.nome || ''}! O prazo de ${prazoDaRifa(_sel) || PRAZO_PAGAR_H}h pra pagar o número ${e.numero} da ${_sel.titulo || 'rifa'} acabou e ele voltou a ficar livre. Se ainda quiser participar, escolhe o número de novo antes de pagar (pode ser o mesmo, se ainda estiver livre): ${link}`;
        const wa = _waLink(e.contato, msg);
        return `<div class="rf-part expirado">
          <span class="rf-part-num">${e.numero}</span>
          <div class="rf-part-info"><b>${_esc(e.nome || '—')}</b>${e.contato ? `<small>${_esc(e.contato)}</small>` : '<small class="ag-sem-zap">sem WhatsApp</small>'}</div>
          ${wa ? `<a class="rf-part-wa" href="${wa}" target="_blank" rel="noopener" title="Avisar no WhatsApp">${WA_SVG}</a>` : ''}
          <button class="rf-part-x" data-dev-exp="${_esc(e.id)}" type="button" aria-label="Devolver o número" title="Devolver o número">↩</button>
          <button class="rf-part-x" data-rm-exp="${_esc(e.id)}" type="button" aria-label="Tirar da lista">✕</button>
        </div>`;
      }).join('')}
    </div>`;
}

// ── Sorteio ao vivo — 1 sorteio POR PRÊMIO (aleatório ou manual) ──
function _premiosList() {
  return (Array.isArray(_sel.premios) && _sel.premios.length) ? _sel.premios : ['Prêmio único'];
}
// Mesma pessoa = mesmo nome (sem maiúscula/acento) OU mesmos 8 últimos dígitos
// do WhatsApp (pega 9 faltando e +55). Igual à regra do banco (rifa_mesma_pessoa).
const _normNome = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
const _normFone = (t) => { const d = String(t || '').replace(/\D/g, ''); return d.length >= 8 ? d.slice(-8) : ''; };
const _mesmaPessoa = (a, b) => !!((_normNome(a?.nome) && _normNome(a.nome) === _normNome(b?.nome))
  || (_normFone(a?.contato) && _normFone(a.contato) === _normFone(b?.contato)));

function _sorteioHtml() {
  const r = _sel;
  const premios = _premiosList();
  const sorteados = Array.isArray(r.sorteados) ? r.sorteados : [];
  const porOrdem = {}; sorteados.forEach(s => { porOrdem[s.ordem] = s; });
  const faltam = premios.filter((_, i) => !porOrdem[i + 1]).length;
  return `
    <div class="rf-sec-lbl">🎬 Sorteio ao vivo <span class="ag-lbl-opt">— ${premios.length} prêmio${premios.length > 1 ? 's' : ''} = ${premios.length} sorteio${premios.length > 1 ? 's' : ''}</span></div>
    <div class="rf-dica-box">${_fmtSorteio(r.sorteio_em) ? `Marcado pra <b>${_fmtSorteio(r.sorteio_em)}</b>. ` : ''}A contagem aparece no fim do link. Sorteie prêmio por prêmio — cada resultado aparece ao vivo pra todo mundo. <b>Uma pessoa não ganha dois prêmios</b> (mesmo nome ou mesmo WhatsApp), e números <b>pagos têm preferência</b>.<br><br>🔒 As vendas <b>fecham no horário do sorteio</b>. 🤖 Se você não sortear até <b>30 min depois</b>, o sistema sorteia sozinho.</div>
    <div class="rf-sorteio-list">
      ${premios.map((p, i) => {
        const ord = i + 1, g = porOrdem[ord];
        if (g) {
          const wa = _waLink(g.contato, `Parabéns! Você ganhou "${p}" na ${r.titulo || 'rifa'} com o número ${g.numero}! 🎉`);
          // mesma pessoa já ganhou um prêmio ANTERIOR → este precisa ser sorteado de novo
          const antes = g.nome ? sorteados.find(x => x.ordem < ord && x.nome && _mesmaPessoa(x, g)) : null;
          return `<div class="rf-sortlinha ganho${antes ? ' repetido' : ''}">
            <div class="rf-sortlinha-top"><span class="rf-sortlinha-premio">${ord}º · ${_esc(p)}</span><span class="rf-sortlinha-num">🎉 ${g.numero}</span></div>
            <div class="rf-sortlinha-ganhador"><b>${_esc(g.nome || 'Número não vendido')}</b>${g.contato ? ` · ${_esc(g.contato)}` : ''}${wa ? ` <a href="${wa}" target="_blank" rel="noopener" class="rf-part-wa">${WA_SVG}</a>` : ''}${g.auto ? ' <span class="rf-auto-tag">🤖 automático</span>' : ''}</div>
            ${antes ? `<div class="rf-repetido-aviso">⚠️ Essa pessoa já ganhou o <b>${antes.ordem}º prêmio</b>. Sorteie este de novo.</div>` : ''}
            <button class="${antes ? 'btn-primary' : 'ag-linkbtn'} rf-sort-redo" data-sort-redo="${ord}" type="button">🔁 Sortear este de novo</button>
          </div>`;
        }
        return `<div class="rf-sortlinha" data-ord="${ord}">
          <div class="rf-sortlinha-top"><span class="rf-sortlinha-premio">${ord}º · ${_esc(p)}</span></div>
          <div class="rf-sortlinha-acoes">
            <button class="btn-secondary rf-sort-um" data-sort-rand="${ord}" type="button">🎲 Sortear</button>
            <input class="rf-sort-manual" data-manual="${ord}" type="number" inputmode="numeric" min="1" placeholder="ou nº">
            <button class="btn-secondary rf-sort-rev" data-sort-rev="${ord}" type="button" title="Revelar este número">🎯</button>
          </div>
        </div>`;
      }).join('')}
    </div>
    ${faltam > 1 ? `<button class="btn-primary rf-sortear-btn" id="rf-sort-todos" type="button">🎲 Sortear os ${faltam} restantes</button>` : ''}
    ${sorteados.length ? '<button class="ag-linkbtn danger" id="rf-refazer" type="button">↩️ Refazer sorteio (zera tudo)</button>' : ''}`;
}

// ── Wiring do editor ───────────────────────────────────────────
function wireEditor(corpo) {
  corpo.querySelector('#rf-back').onclick = () => desenharLista();
  corpo.querySelector('#rf-premio-add').onclick = () => { _syncPremios(); _premios.push(''); pintarPremios(); };
  // Modo de recebimento (Mercado Pago × chave Pix)
  corpo.querySelectorAll('input[name="rf-modo"]').forEach(rb => rb.addEventListener('change', () => {
    const v = corpo.querySelector('input[name="rf-modo"]:checked')?.value || 'estatico';
    _sel.pix_modo = v;
    const mp = corpo.querySelector('#rf-modo-mp'), es = corpo.querySelector('#rf-modo-est');
    if (mp) mp.hidden = v !== 'mp_connect';
    if (es) es.hidden = v !== 'estatico';
    corpo.querySelectorAll('.rf-modo-op').forEach(op => op.classList.toggle('on', !!op.querySelector('input')?.checked));
  }));
  corpo.querySelector('#rf-mp-conectar')?.addEventListener('click', async () => {
    try { _snapshotForm(); const url = await iniciarConexaoMp(); showToast('Abrindo o Mercado Pago…', 'info'); location.href = url; }
    catch (e) { showToast('Erro: ' + e.message, 'error'); }
  });
  corpo.querySelector('#rf-mp-desc')?.addEventListener('click', async () => {
    if (!confirm('Desconectar o Mercado Pago? As rifas no automático deixam de confirmar sozinhas.')) return;
    try { await desconectarMp(); _mpConta = { connected: false }; _snapshotForm(); desenharEditor(); showToast('Mercado Pago desconectado', 'info'); }
    catch (e) { showToast('Erro: ' + e.message, 'error'); }
  });
  corpo.querySelector('#rf-salvar').onclick = salvar;
  corpo.querySelector('#rf-copiar')?.addEventListener('click', async () => {
    const inp = corpo.querySelector('#rf-link');
    try { await navigator.clipboard.writeText(inp.value); showToast('🔗 Link copiado!', 'success'); }
    catch { inp.focus(); inp.select(); showToast('Segure no link e copie', 'info'); }
  });
  // Participantes
  corpo.querySelectorAll('[data-toggle]').forEach(b => b.onclick = async () => {
    const p = _parts.find(x => x.id === b.dataset.toggle); if (!p) return;
    try { await marcarPago(p.id, !p.pago); p.pago = !p.pago; _refreshParts(); }
    catch (e) { showToast('Erro: ' + e.message, 'error'); }
  });
  corpo.querySelectorAll('[data-rm-part]').forEach(b => b.onclick = async () => {
    const p = _parts.find(x => x.id === b.dataset.rmPart); if (!p) return;
    if (!confirm(`Remover o número ${p.numero} (${p.nome})?`)) return;
    try { await removerParticipante(p.id); _parts = _parts.filter(x => x.id !== p.id); _refreshParts(); showToast('Número liberado', 'info'); }
    catch (e) { showToast('Erro: ' + e.message, 'error'); }
  });
  corpo.querySelectorAll('[data-dev-exp]').forEach(b => b.onclick = async () => {
    const e = _exp.find(x => x.id === b.dataset.devExp); if (!e) return;
    if (!confirm(`Devolver o número ${e.numero} pra ${e.nome || 'essa pessoa'}?`)) return;
    try {
      await devolverExpirado(e.id);
      _exp = _exp.filter(x => x.id !== e.id);
      try { _parts = await getParticipantes(_sel.id); } catch {}
      _refreshParts(); showToast(`↩ Número ${e.numero} devolvido`, 'success');
    } catch (er) { showToast(er.message, 'error'); }
  });
  corpo.querySelectorAll('[data-rm-exp]').forEach(b => b.onclick = async () => {
    try { await apagarExpirado(b.dataset.rmExp); _exp = _exp.filter(x => x.id !== b.dataset.rmExp); _refreshParts(); }
    catch (e) { showToast('Erro: ' + e.message, 'error'); }
  });
  // Sorteio — prêmio por prêmio
  corpo.querySelectorAll('[data-sort-rand]').forEach(b => b.onclick = () => _sortearPremio(+b.dataset.sortRand, null));
  corpo.querySelectorAll('[data-sort-rev]').forEach(b => b.onclick = () => {
    const ord = +b.dataset.sortRev;
    const n = parseInt(corpo.querySelector(`[data-manual="${ord}"]`)?.value, 10);
    if (!n || n < 1) { showToast('Digite o número (ex.: Loteria Federal)', 'info'); return; }
    _sortearPremio(ord, n);
  });
  corpo.querySelectorAll('[data-sort-redo]').forEach(b => b.onclick = async () => {
    const ord = +b.dataset.sortRedo;
    const ok = await confirmModal({
      title: `Sortear o ${ord}º prêmio de novo?`,
      message: 'Só este prêmio é refeito — os outros resultados continuam. Quem já ganhou outro prêmio fica de fora.',
      confirmText: 'Sortear de novo', cancelText: 'Cancelar',
    });
    if (ok) _sortearDeNovo(ord);
  });
  corpo.querySelector('#rf-sort-todos')?.addEventListener('click', _sortearTodos);
  corpo.querySelector('#rf-refazer')?.addEventListener('click', async () => {
    if (!confirm('Refazer o sorteio? Todos os resultados serão apagados.')) return;
    try {
      await definirStatusSorteio(_sel.slug, 'agendado');
      _snapshotForm();
      _sel.sorteio_status = 'agendado'; _sel.sorteados = [];
      _sincLista(); desenharEditor();
    } catch (e) { showToast('Erro: ' + e.message, 'error'); }
  });
}

// Guarda o que está digitado no form dentro de _sel, pra um re-render não perder
// edições ainda-não-salvas (ex.: marcar "pago" enquanto edita o título).
function _snapshotForm() {
  if (!document.querySelector('#rifas-ov #rf-titulo')) return;
  const f = _lerForm();
  _sel = { ..._sel, ...f, premios: f.premios };
}
// Redesenha o editor preservando o form.
function _refreshParts() {
  if (!document.querySelector('#rifas-ov')) return;
  _snapshotForm();
  desenharEditor();
}

// Sorteia UM prêmio (ordem). numero=null → aleatório; senão revela o número dado.
async function _sortearPremio(ordem, numero) {
  try {
    const res = await sortearPremio(_sel.slug, ordem, numero);
    _snapshotForm();
    _sel.sorteados = Array.isArray(res.sorteados) ? res.sorteados : [];
    _sel.sorteio_status = _sel.sorteados.length >= res.total_premios ? 'encerrado' : 'ao_vivo';
    _sincLista();
    desenharEditor();
    showToast(res.ganhador ? `🎉 ${res.premio}: ${res.ganhador} (nº ${res.numero})` : `${res.premio}: nº ${res.numero} (não vendido)`, 'success');
  } catch (e) { showToast('Erro: ' + e.message, 'error'); }
}

// 🔁 Refaz UM prêmio já sorteado (botão TEMPORÁRIO — Elton vai remover depois).
// O banco ainda só impede o MESMO NÚMERO de ganhar 2×; então, se cair numa
// pessoa que já ganhou outro prêmio, sorteia de novo (até 15×) — cada
// tentativa é aleatória entre os números livres, então o resultado final é
// sorteado só entre pessoas que ainda não ganharam.
async function _sortearDeNovo(ordem) {
  const btn = document.querySelector(`[data-sort-redo="${ordem}"]`);
  if (btn) { btn.disabled = true; btn.textContent = 'Sorteando…'; }
  let res = null, repetido = false;
  try {
    for (let t = 0; t < 15; t++) {
      res = await sortearPremio(_sel.slug, ordem, null);
      const lista = Array.isArray(res.sorteados) ? res.sorteados : [];
      const eu = lista.find(x => x.ordem === ordem);
      repetido = !!(eu?.nome && lista.some(x => x.ordem !== ordem && x.nome && _mesmaPessoa(x, eu)));
      if (!repetido) break;
    }
    _snapshotForm();
    _sel.sorteados = Array.isArray(res.sorteados) ? res.sorteados : [];
    _sel.sorteio_status = _sel.sorteados.length >= res.total_premios ? 'encerrado' : 'ao_vivo';
    _sincLista();
    desenharEditor();
    if (repetido) showToast('Sorteei 15 vezes e só caiu em quem já ganhou. Confere os participantes.', 'error');
    else showToast(res.ganhador ? `🎉 ${res.premio}: ${res.ganhador} (nº ${res.numero})` : `${res.premio}: nº ${res.numero} (não vendido)`, 'success');
  } catch (e) {
    showToast('Erro: ' + e.message, 'error');
    if (btn?.isConnected) { btn.disabled = false; btn.textContent = '🔁 Sortear este de novo'; }
  }
}

// Sorteia todos os prêmios que ainda faltam (aleatório), um a um.
async function _sortearTodos() {
  const btn = document.querySelector('#rf-sort-todos');
  if (btn) { btn.disabled = true; btn.textContent = 'Sorteando…'; }
  _snapshotForm();
  const premios = _premiosList();
  const feitos = new Set((_sel.sorteados || []).map(s => s.ordem));
  let erro = null;
  for (let ord = 1; ord <= premios.length; ord++) {
    if (feitos.has(ord)) continue;
    try {
      const res = await sortearPremio(_sel.slug, ord, null);
      _sel.sorteados = Array.isArray(res.sorteados) ? res.sorteados : [];
      _sel.sorteio_status = _sel.sorteados.length >= res.total_premios ? 'encerrado' : 'ao_vivo';
    } catch (e) { erro = e; break; }
  }
  _sincLista();
  desenharEditor();
  if (erro) showToast('Parou: ' + erro.message, 'error');
  else showToast('🎉 Sorteio concluído!', 'success');
}

// Mantém _rifas em sincronia com _sel (pra a lista refletir sem re-fetch).
function _sincLista() {
  const i = _rifas.findIndex(x => x.id === _sel.id);
  if (i >= 0) _rifas[i] = { ..._rifas[i], ..._sel };
}

function _lerForm() {
  const q = id => document.querySelector('#rifas-ov ' + id);
  _syncPremios();
  return {
    titulo: q('#rf-titulo')?.value.trim() || '',
    subtitulo: q('#rf-subtitulo')?.value || '',
    descricao: q('#rf-descricao')?.value || '',
    total_numeros: parseInt(q('#rf-total')?.value, 10) || 100,
    valor_numero: (q('#rf-valor')?.value || '').replace(/\./g, '').replace(',', '.').trim(),
    valor_meta: (q('#rf-meta')?.value || '').replace(/\./g, '').replace(',', '.').trim(),
    sorteio_em: _fromLocalInput(q('#rf-sorteio')?.value),
    whatsapp: q('#rf-whatsapp')?.value || '',
    premios: _premios.map(p => String(p).trim()).filter(Boolean),
    pix_chave: q('#rf-pix')?.value || '',
    pix_nome: q('#rf-pixnome')?.value || '',
    pix_cidade: q('#rf-pixcidade')?.value || '',
    pix_modo: _sel?.pix_modo === 'mp' ? 'mp'
      : (q('input[name="rf-modo"]:checked')?.value === 'mp_connect' ? 'mp_connect' : 'estatico'),
    ativo: !!q('#rf-ativo')?.checked,
    ...(q('#rf-prazo') ? { prazo_pagar_h: Number(q('#rf-prazo').value) || null } : {}),
  };
}

async function salvar() {
  const dados = _lerForm();
  if (dados.titulo.length < 3) { showToast('Dê um título pra rifa', 'info'); return; }
  if (dados.pix_modo === 'mp') {
    // conta do app (Pitter) — não exige chave nem conexão
  } else if (dados.pix_modo === 'mp_connect') {
    if (!_mpConta?.connected) { showToast('Conecte o Mercado Pago primeiro, ou escolha "Minha chave Pix".', 'info'); return; }
  } else if (dados.ativo && !String(dados.pix_chave).trim()) {
    showToast('Coloque sua chave Pix pra ativar (ou use o Mercado Pago)', 'info'); return;
  }
  const btn = document.querySelector('#rf-salvar'); btn.disabled = true; btn.textContent = 'Salvando…';
  try {
    if (_sel.id) {
      await atualizarRifa(_sel.id, dados);
      _sel = { ..._sel, ...dados, premios: dados.premios };
      _sincLista();
      showToast('✅ Rifa salva!', 'success');
      desenharEditor();
    } else {
      const nova = await criarRifa(dados);
      _rifas.unshift(nova);
      _sel = { ...nova };
      _premios = Array.isArray(nova.premios) ? nova.premios.slice() : [];
      try { _parts = await getParticipantes(nova.id); } catch { _parts = []; }
      _exp = [];
      showToast('✅ Rifa criada! Copie o link e compartilhe. 🎟️', 'success');
      desenharEditor();
    }
  } catch (e) {
    showToast('Erro: ' + e.message, 'error');
    if (btn?.isConnected) { btn.disabled = false; btn.textContent = _sel.id ? 'Salvar' : 'Criar rifa'; }
  }
}

