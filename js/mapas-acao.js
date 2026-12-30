// ─── ÍNDICE ──────────────────────────────────────────────────
// 🗺️ MAPAS DE AÇÃO (só adm): Ajustes → 🛡️ Admin. O mapa de R$ 97 do Altas Vendas.
// Escreve o mapa do cliente, copia o link único e vê quem abriu e quem pagou.
//   BLOCO 1: dados (tabela mapas_acao, só o adm)   BLOCO 2: ler o mapa colado
//   BLOCO 3: abrir e lista                         BLOCO 4: escrever o mapa
//   BLOCO 5: ações (link, WhatsApp, pago, apagar)
// SQL: sql/mapas-acao.sql · Pix: supabase/functions/mapa-pix · página do cliente: altasvendasai.github.io/mapa/
// ─────────────────────────────────────────────────────────────
import { supabase } from './config-supabase.js';
import { showToast, confirmModal } from './aviso-tela.js';
import { trapModalBack } from './modal-voltar.js';

// === BLOCO 1: DADOS ===
const PAGINA = 'https://altasvendasai.github.io/mapa/?c=';
const CAMPOS = 'id, codigo, nome, negocio, whatsapp, etapas, pago_em, pago_como, aberto_em, criado_em';
const _ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const lerMapas = async () => _ok(await supabase.from('mapas_acao').select(CAMPOS).order('criado_em', { ascending: false }));
const gravar = async (id, d) => id
  ? _ok(await supabase.from('mapas_acao').update({ ...d, mudado_em: new Date().toISOString() }).eq('id', id).select(CAMPOS).single())
  : _ok(await supabase.from('mapas_acao').insert(d).select(CAMPOS).single());

const _esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const _dia = iso => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const _digitos = s => { const d = String(s || '').replace(/\D/g, ''); return d.length > 11 && d.startsWith('55') ? d.slice(2) : d; };
const VOLTAR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M10 6l-6 6 6 6"/></svg>';

// === BLOCO 2: LER O MAPA COLADO ===
// Cada linha que começa com # (ou "Etapa 1:") abre uma etapa. "Resumo:" até a linha em branco ou "Passo a passo:" é o resumo.
// "(difícil)" no título liga o botão da mentoria.
export function lerMapaColado(texto) {
  const etapas = []; let e = null, parte = 'resumo';
  for (const crua of String(texto || '').replace(/\r/g, '').split('\n')) {
    const l = crua.replace(/\*\*/g, '').trim();
    const t = l.match(/^#{1,4}\s*(?:etapa\s*\d+\s*[:.–—-]\s*)?(.+)$/i) || l.match(/^etapa\s*\d+\s*[:.–—-]\s*(.+)$/i);
    if (t) {
      e = { titulo: t[1].replace(/\s*\(dif[ií]cil\)\s*/i, '').trim(), resumo: '', completo: '', dificil: /\(dif[ií]cil\)/i.test(t[1]) };
      etapas.push(e); parte = 'resumo'; continue;
    }
    if (!e) continue;
    const r = l.match(/^resumo\s*:\s*(.*)$/i), p = l.match(/^passo a passo\s*:\s*(.*)$/i);
    if (r) { parte = 'resumo'; e.resumo = r[1]; continue; }
    if (p) { parte = 'completo'; e.completo = p[1]; continue; }
    if (!l) { if (parte === 'resumo' && e.resumo) parte = 'completo'; continue; }
    // lista já é passo a passo, mesmo sem o aviso
    if (parte === 'resumo' && /^(\d+[.)]|[-•])\s/.test(l)) parte = 'completo';
    e[parte] += (e[parte] ? (parte === 'resumo' ? ' ' : '\n') : '') + l;
  }
  return etapas.filter(x => x.titulo);
}

// === BLOCO 3: ABRIR E LISTA ===
let _mapas = [], _m = null, _corpo = null, _fechar = null, _antes = '';
const _situacao = m => m.pago_em ? `✅ Pagou em ${_dia(m.pago_em)}${m.pago_como === 'manual' ? ' (tu marcou)' : ''}`
  : !m.etapas.length ? '✏️ Rascunho, sem etapas'
  : m.aberto_em ? `👀 Abriu em ${_dia(m.aberto_em)}, não pagou` : '📨 Ainda não abriu o link';

export async function abrirMapasAcao() {
  document.getElementById('mapas-ov')?.remove();
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = 'mapas-ov';
  ov.innerHTML = '<div class="modal ag-modal"><div class="ag-corpo"><div class="ag-load">Carregando…</div></div></div>';
  document.body.appendChild(ov);
  _corpo = ov.querySelector('.ag-corpo'); _m = null;
  _fechar = trapModalBack(() => ov.remove());
  await recarregar();
}
async function recarregar() {
  try { _mapas = await lerMapas(); lista(); }
  catch (e) {
    const falta = /mapas_acao/.test(e.message);
    _corpo.innerHTML = `<div class="ag-erro">Não deu pra abrir os mapas.<br><small>${falta ? 'Falta rodar o SQL dos mapas no Supabase.' : _esc(e.message)}</small><br><br><button class="btn-primary" data-de-novo>Tentar de novo</button></div>`;
    _corpo.querySelector('[data-de-novo]').onclick = recarregar;
  }
}
const _topo = t => `<div class="ag-header"><button class="fr-voltar" data-voltar type="button" aria-label="Voltar">${VOLTAR}</button><div class="ag-title">${t}</div></div>`;

function lista() {
  _m = null;
  _corpo.innerHTML = `${_topo('🗺️ Mapas de ação')}
    <div class="ag-scroll"><button class="btn-primary mpa-larg" data-novo type="button">＋ Novo mapa</button>
      ${_mapas.length ? _mapas.map(m => `<button class="mpa-item" type="button" data-id="${m.id}"><b>${_esc(m.nome)}</b><span>${_esc(m.negocio)}</span><small>${_situacao(m)}</small></button>`).join('')
        : '<p class="mpa-dica">Cada cliente ganha um link só dele. Ele vê a prévia e o passo a passo abre quando pagar.</p>'}</div>`;
  _corpo.querySelector('[data-voltar]').onclick = () => _fechar();
  _corpo.querySelector('[data-novo]').onclick = () => editar({ nome: '', negocio: '', whatsapp: '', etapas: [] });
  _corpo.querySelectorAll('[data-id]').forEach(b => b.onclick = () => editar(_mapas.find(m => m.id === b.dataset.id)));
}

// === BLOCO 4: ESCREVER O MAPA ===
const _campo = (rotulo, k, v, extra = '') => `<label class="input-field"><div class="input-field-label">${rotulo}</div><input data-k="${k}" value="${_esc(v)}" ${extra}></label>`;
const _area = (rotulo, k, v, dica, linhas) => `<label class="input-field"><div class="input-field-label">${rotulo}</div><textarea data-k="${k}" rows="${linhas}" placeholder="${_esc(dica)}">${_esc(v)}</textarea></label>`;
const _foto = () => JSON.stringify([_m.nome, _m.negocio, _m.whatsapp, _m.etapas]);

function editar(m) {
  _m = JSON.parse(JSON.stringify(m)); _antes = _foto(); desenhar();
}
function desenhar(rolar = 0) {
  const m = _m, n = m.etapas.length;
  _corpo.innerHTML = `${_topo(m.id ? _esc(m.nome) : 'Novo mapa')}
    <div class="ag-scroll">
      ${m.id ? `<p class="mpa-sit">${_situacao(m)}</p>
      ${m.etapas.length ? `<div class="mpa-duo"><button class="btn-primary" data-zap type="button">Mandar no WhatsApp</button><button class="btn-secondary" data-copiar type="button">Copiar link</button></div>
      <div class="mpa-duo"><button class="btn-secondary" data-ver type="button">Ver como o cliente</button><button class="btn-secondary" data-pago type="button">${m.pago_em ? 'Desmarcar pago' : 'Marcar como pago'}</button></div>` : ''}` : ''}
      <div class="mpa-tit">Cliente</div>
      ${_campo('Nome', 'nome', m.nome, 'placeholder="Como ele quer ser chamado" autocomplete="off"')}
      ${_campo('Negócio', 'negocio', m.negocio, 'placeholder="Ex.: Estúdio de sobrancelhas" autocomplete="off"')}
      ${_campo('WhatsApp com DDD', 'whatsapp', m.whatsapp, 'inputmode="tel" autocomplete="off"')}
      <div class="mpa-tit">Etapas do mapa</div>
      ${m.etapas.map((e, i) => `<section class="mpa-etapa" data-i="${i}">
        <div class="mpa-etapa-top"><b>Etapa ${i + 1}</b><span>
          <button type="button" data-sobe aria-label="Subir a etapa ${i + 1}"${i ? '' : ' disabled'}>↑</button><button type="button" data-desce aria-label="Descer a etapa ${i + 1}"${i < n - 1 ? '' : ' disabled'}>↓</button><button type="button" data-tira aria-label="Tirar a etapa ${i + 1}">✕</button></span></div>
        ${_campo('Título', 'titulo', e.titulo, 'autocomplete="off"')}
        ${_area('Resumo (o cliente vê metade antes de pagar)', 'resumo', e.resumo, 'De 3 a 5 linhas, com conteúdo de verdade', 4)}
        ${_area('Passo a passo (só depois de pagar)', 'completo', e.completo, '1. Primeiro passo\n2. Segundo passo\nPronto quando: …', 7)}
        <label class="mpa-dif"><input type="checkbox" data-dif${e.dificil ? ' checked' : ''}> Etapa difícil: mostra o botão da mentoria</label></section>`).join('')}
      <button class="btn-secondary mpa-larg" data-mais type="button">＋ Etapa</button>
      <details class="mpa-colar"${n ? '' : ' open'}><summary>Colar o mapa inteiro</summary>
        <p class="mpa-dica">Cada etapa começa com #. Escreve (difícil) no título pra ligar o botão da mentoria.</p>
        <label class="input-field"><div class="input-field-label">Texto do mapa</div><textarea data-colado rows="8" placeholder="${_esc('# Título da etapa\nResumo: do que se trata\nPasso a passo:\n1. Primeiro passo\n2. Segundo passo')}"></textarea></label>
        <button class="btn-secondary mpa-larg" data-separar type="button">Separar em etapas</button></details>
      ${m.id ? '<button class="mpa-apagar" data-apagar type="button">Apagar mapa</button>' : ''}
    </div>
    <div class="mpa-pe"><button class="btn-primary" data-salvar type="button">Salvar mapa</button></div>`;
  const q = s => _corpo.querySelector(s), rolo = q('.ag-scroll'); rolo.scrollTop = rolar;
  const troca = f => { f(); desenhar(rolo.scrollTop); };
  _corpo.querySelectorAll('[data-k]').forEach(c => c.oninput = () => {
    const s = c.closest('[data-i]'); (s ? m.etapas[+s.dataset.i] : m)[c.dataset.k] = c.value;
  });
  _corpo.querySelectorAll('[data-i]').forEach(s => {
    const i = +s.dataset.i, muda = d => troca(() => { m.etapas.splice(i + d, 0, m.etapas.splice(i, 1)[0]); });
    s.querySelector('[data-dif]').onchange = e => { m.etapas[i].dificil = e.target.checked; };
    s.querySelector('[data-sobe]').onclick = () => muda(-1);
    s.querySelector('[data-desce]').onclick = () => muda(1);
    s.querySelector('[data-tira]').onclick = async () => {
      const e = m.etapas[i];
      if ((e.titulo || e.resumo || e.completo) && !await confirmModal({ title: `Tirar a etapa ${i + 1}?`, message: 'Só vale depois que tu salvar o mapa.', confirmText: 'Tirar', danger: true })) return;
      troca(() => m.etapas.splice(i, 1));
    };
  });
  q('[data-voltar]').onclick = async () => {
    if (_foto() !== _antes && !await confirmModal({ title: 'Sair sem salvar?', message: 'O que tu mudou nesse mapa se perde.', confirmText: 'Sair', cancelText: 'Continuar aqui', danger: true })) return;
    lista();
  };
  q('[data-mais]').onclick = () => { m.etapas.push({ titulo: '', resumo: '', completo: '', dificil: false }); desenhar(rolo.scrollTop); [..._corpo.querySelectorAll('.mpa-etapa')].pop().scrollIntoView(); };
  q('[data-separar]').onclick = async () => {
    const novas = lerMapaColado(q('[data-colado]').value);
    if (!novas.length) return showToast('Não achei nenhuma etapa. Cada uma precisa começar com #.', 'error');
    if (n && !await confirmModal({ title: 'Trocar as etapas?', message: `As ${n} de agora saem e entram as ${novas.length} do texto. Só vale depois que tu salvar.`, confirmText: 'Trocar' })) return;
    m.etapas = novas; desenhar(); showToast(`${novas.length} etapas separadas. Confere e salva.`, 'success');
  };
  q('[data-salvar]').onclick = salvar;
  if (m.id) { q('[data-apagar]').onclick = apagar; }
  if (q('[data-zap]')) { q('[data-zap]').onclick = mandar; q('[data-copiar]').onclick = copiar; q('[data-pago]').onclick = marcarPago; q('[data-ver]').onclick = () => { if (_salvo()) window.open(PAGINA + m.codigo, '_blank', 'noopener'); }; }
}

async function salvar(ev) {
  const d = { nome: _m.nome.trim(), negocio: _m.negocio.trim(), whatsapp: _m.whatsapp.trim(), etapas: _m.etapas.map(e => ({ titulo: e.titulo.trim(), resumo: e.resumo.trim(), completo: e.completo.trim(), dificil: !!e.dificil })) };
  if (d.nome.length < 2) return showToast('Coloca o nome do cliente', 'error');
  const ruim = d.etapas.findIndex(e => !e.titulo || !e.resumo || !e.completo);
  if (ruim >= 0) return showToast(`Falta preencher a etapa ${ruim + 1}: título, resumo e passo a passo`, 'error');
  const b = ev.currentTarget; b.disabled = true; b.textContent = 'Salvando…';
  try {
    const novo = await gravar(_m.id, d), i = _mapas.findIndex(x => x.id === novo.id);
    i < 0 ? _mapas.unshift(novo) : _mapas[i] = novo;
    editar(novo); showToast('Mapa salvo', 'success');
  } catch (e) { b.disabled = false; b.textContent = 'Salvar mapa'; showToast('Não salvou: ' + e.message, 'error'); }
}

// === BLOCO 5: AÇÕES ===
const _salvo = () => _foto() === _antes || (showToast('Salva o mapa primeiro, pra o cliente ver a versão certa', 'error'), false);
async function copiar() {
  if (!_salvo()) return;
  try { await navigator.clipboard.writeText(PAGINA + _m.codigo); showToast('Link copiado', 'success'); }
  catch { showToast('Não consegui copiar. Usa o botão do WhatsApp.', 'error'); }
}
function mandar() {
  if (!_salvo()) return;
  const d = _digitos(_m.whatsapp);
  if (d.length < 10) return showToast('Confere o WhatsApp com DDD', 'error');
  window.open(`https://wa.me/55${d}?text=${encodeURIComponent(`Oi, ${_m.nome.split(' ')[0]}! Teu mapa de ação ficou pronto. A prévia tá aqui: ${PAGINA}${_m.codigo}`)}`, '_blank', 'noopener');
}
async function marcarPago() {
  if (!_salvo()) return;
  const tirar = !!_m.pago_em;
  if (!await confirmModal({ title: tirar ? 'Desmarcar o pagamento?' : 'Marcar como pago?', message: tirar ? 'O passo a passo fecha de novo pra esse cliente.' : 'O passo a passo abre na hora no link do cliente.', confirmText: tirar ? 'Desmarcar' : 'Marcar como pago', danger: tirar })) return;
  try {
    const novo = await gravar(_m.id, tirar ? { pago_em: null, pago_como: null } : { pago_em: new Date().toISOString(), pago_como: 'manual' });
    _mapas[_mapas.findIndex(x => x.id === novo.id)] = novo; editar(novo); showToast(tirar ? 'Pagamento desmarcado' : 'Liberado pro cliente', 'success');
  } catch (e) { showToast('Não deu: ' + e.message, 'error'); }
}
async function apagar() {
  if (!await confirmModal({ title: `Apagar o mapa de ${_m.nome}?`, message: `${_m.pago_em ? 'Esse cliente JÁ PAGOU. ' : ''}O link dele para de abrir e não dá pra desfazer.`, confirmText: 'Apagar', danger: true })) return;
  try { _ok(await supabase.from('mapas_acao').delete().eq('id', _m.id)); _mapas = _mapas.filter(x => x.id !== _m.id); lista(); showToast('Mapa apagado', 'success'); }
  catch (e) { showToast('Não apagou: ' + e.message, 'error'); }
}
