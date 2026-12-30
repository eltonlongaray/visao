// ─── ÍNDICE ──────────────────────────────────────────────────
// 🗺️ MAPAS DE AÇÃO (só adm): Ajustes → 🛡️ Admin. O mapa de R$ 97 do Altas Vendas.
// Escreve o mapa do cliente, copia o link único e vê quem abriu e quem pagou.
//   BLOCO 1: dados (tabela mapas_acao, só o adm)   BLOCO 2: ler o mapa colado
//   BLOCO 3: abrir e lista                         BLOCO 4: escrever o mapa
//   BLOCO 5: ações (link, WhatsApp, pago, apagar)
// Mapa novo já abre com o castelo inteiro (js/mapa-molde.js): a ordem é fixa, o "modelo" é de cada negócio.
// SQL: sql/mapas-acao.sql · Pix: supabase/functions/mapa-pix · página do cliente: altasvendasai.github.io/mapa/
// ─────────────────────────────────────────────────────────────
import { supabase } from './config-supabase.js';
import { showToast, confirmModal } from './aviso-tela.js';
import { trapModalBack } from './modal-voltar.js';
import { MOLDE_CASTELO } from './mapa-molde.js';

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
// "Andar: ..." diz a parte do castelo. "Modelo:" abre as linhas "Rótulo: conteúdo", que são só daquele negócio.
// "(difícil)" no título liga o botão da mentoria.
export function lerMapaColado(texto) {
  const etapas = []; let e = null, parte = 'resumo';
  for (const crua of String(texto || '').replace(/\r/g, '').split('\n')) {
    const l = crua.replace(/\*\*/g, '').trim();
    const t = l.match(/^#{1,4}\s*(?:etapa\s*\d+\s*[:.–—-]\s*)?(.+)$/i) || l.match(/^etapa\s*\d+\s*[:.–—-]\s*(.+)$/i);
    if (t) {
      e = { titulo: t[1].replace(/\s*\(dif[ií]cil\)\s*/i, '').trim(), andar: '', resumo: '', modelo: '', completo: '', dificil: /\(dif[ií]cil\)/i.test(t[1]) };
      etapas.push(e); parte = 'resumo'; continue;
    }
    if (!e) continue;
    const r = l.match(/^resumo\s*:\s*(.*)$/i), p = l.match(/^passo a passo\s*:\s*(.*)$/i);
    const a = l.match(/^andar\s*:\s*(.+)$/i), mo = l.match(/^modelo\s*:\s*(.*)$/i);
    if (a && !e.andar) { e.andar = a[1]; continue; }
    if (mo) { parte = 'modelo'; e.modelo = mo[1]; continue; }
    if (r) { parte = 'resumo'; e.resumo = r[1]; continue; }
    if (p) { parte = 'completo'; e.completo = p[1]; continue; }
    if (!l) { if (parte === 'resumo' && e.resumo) parte = 'completo'; continue; }
    // lista já é passo a passo, mesmo sem o aviso
    if (parte === 'resumo' && /^(\d+[.)]|[-•])\s/.test(l)) parte = 'completo';
    e[parte] += (e[parte] ? (parte === 'resumo' ? ' ' : '\n') : '') + l;
  }
  return etapas.filter(x => x.titulo);
}
// Linhas do modelo que ainda estão só com o rótulo ("Cores:")
const _vazias = e => String(e.modelo || '').split('\n').map(l => l.trim()).filter(l => /:$/.test(l));
const _pronta = e => !!(e.titulo && e.resumo && e.completo) && !_vazias(e).length;

// === BLOCO 3: ABRIR E LISTA ===
let _mapas = [], _m = null, _corpo = null, _fechar = null, _antes = '';
const _situacao = m => m.pago_em ? `✅ Pagou em ${_dia(m.pago_em)}${m.pago_como === 'manual' ? ' (tu marcou)' : ''}`
  : !m.etapas.length ? '✏️ Rascunho, sem etapas'
  : !m.etapas.every(_pronta) ? `✏️ Rascunho: ${m.etapas.filter(_pronta).length} de ${m.etapas.length} etapas prontas`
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
  _corpo.querySelector('[data-novo]').onclick = () => editar({ nome: '', negocio: '', whatsapp: '', etapas: lerMapaColado(MOLDE_CASTELO) });
  _corpo.querySelectorAll('[data-id]').forEach(b => b.onclick = () => editar(_mapas.find(m => m.id === b.dataset.id)));
}

// === BLOCO 4: ESCREVER O MAPA ===
const _campo = (rotulo, k, v, extra = '') => `<label class="input-field"><div class="input-field-label">${rotulo}</div><input data-k="${k}" value="${_esc(v)}" ${extra}></label>`;
const _area = (rotulo, k, v, dica, linhas) => `<label class="input-field"><div class="input-field-label">${rotulo}</div><textarea data-k="${k}" rows="${linhas}" placeholder="${_esc(dica)}">${_esc(v)}</textarea></label>`;
const _falta = e => { const v = _vazias(e).length; return _pronta(e) ? '✅ Pronta' : v && /\(opcional\)/i.test(e.titulo) ? '➕ Opcional: preenche, ou tira no ✕' : v ? `✏️ Falta preencher ${v} ${v > 1 ? 'linhas' : 'linha'} do modelo` : '✏️ Falta título, resumo ou passo a passo'; };
const _foto = () => JSON.stringify([_m.nome, _m.negocio, _m.whatsapp, _m.etapas]);

function editar(m) {
  _m = JSON.parse(JSON.stringify(m)); _antes = _foto(); desenhar();
}
function desenhar(rolar = 0, abertas = []) {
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
      <p class="mpa-dica">A ordem e a lógica são as mesmas pra todo mundo. O que muda é o <b>modelo</b> de cada etapa.</p>
      ${m.etapas.map((e, i) => `${e.andar && e.andar !== m.etapas[i - 1]?.andar ? `<div class="mpa-andar">${_esc(e.andar)}</div>` : ''}<details class="mpa-etapa" data-i="${i}"${abertas.includes(i) ? ' open' : ''}>
        <summary><span><b>${i + 1}. ${_esc(e.titulo || 'Etapa nova')}</b><small data-falta>${_falta(e)}</small></span></summary>
        <div class="mpa-etapa-top">
          <button type="button" data-sobe aria-label="Subir a etapa ${i + 1}"${i ? '' : ' disabled'}>↑</button><button type="button" data-desce aria-label="Descer a etapa ${i + 1}"${i < n - 1 ? '' : ' disabled'}>↓</button><button type="button" data-tira aria-label="Tirar a etapa ${i + 1}">✕</button></div>
        ${_area('Modelo deste negócio (só depois de pagar)', 'modelo', e.modelo, 'Rótulo: o que é só deste cliente', Math.max(6, String(e.modelo || '').split('\n').length + 3))}
        ${_campo('Título', 'titulo', e.titulo, 'autocomplete="off"')}
        ${_campo('Andar do castelo', 'andar', e.andar, 'autocomplete="off"')}
        ${_area('Resumo (o cliente vê metade antes de pagar)', 'resumo', e.resumo, 'De 3 a 5 linhas, com conteúdo de verdade', 6)}
        ${_area('Passo a passo (só depois de pagar)', 'completo', e.completo, '1. Primeiro passo\n2. Segundo passo\nPronto quando: …', 7)}
        <label class="mpa-dif"><input type="checkbox" data-dif${e.dificil ? ' checked' : ''}> Etapa difícil: mostra o botão da mentoria</label></details>`).join('')}
      <button class="btn-secondary mpa-larg" data-mais type="button">＋ Etapa</button>
      <details class="mpa-colar" data-colar${n ? '' : ' open'}><summary>Colar o mapa inteiro</summary>
        <p class="mpa-dica">Copia o castelo, preenche fora daqui e cola pronto. Cada etapa começa com #. Escreve (difícil) no título pra ligar o botão da mentoria.</p>
        <button class="btn-secondary mpa-larg" data-molde type="button">Copiar o castelo em branco</button>
        <label class="input-field"><div class="input-field-label">Texto do mapa</div><textarea data-colado rows="8" placeholder="${_esc('# Título da etapa\nAndar: parte do castelo\nResumo: do que se trata\nModelo:\nRótulo: o que é só deste negócio\nPasso a passo:\n1. Primeiro passo\n2. Segundo passo')}"></textarea></label>
        <button class="btn-secondary mpa-larg" data-separar type="button">Separar em etapas</button></details>
      ${m.id ? '<button class="mpa-apagar" data-apagar type="button">Apagar mapa</button>' : ''}
    </div>
    <div class="mpa-pe"><button class="btn-primary" data-salvar type="button">Salvar mapa</button></div>`;
  const q = s => _corpo.querySelector(s), rolo = q('.ag-scroll'); rolo.scrollTop = rolar;
  const abre = () => [..._corpo.querySelectorAll('details[data-i][open]')].map(d => +d.dataset.i);
  _corpo.querySelectorAll('[data-k]').forEach(c => c.oninput = () => {
    const s = c.closest('[data-i]'); (s ? m.etapas[+s.dataset.i] : m)[c.dataset.k] = c.value;
    if (s) s.querySelector('[data-falta]').textContent = _falta(m.etapas[+s.dataset.i]);
  });
  _corpo.querySelectorAll('[data-i]').forEach(s => {
    const i = +s.dataset.i, muda = d => { const ab = abre().map(x => x === i ? i + d : x === i + d ? i : x); m.etapas.splice(i + d, 0, m.etapas.splice(i, 1)[0]); desenhar(rolo.scrollTop, ab); };
    s.querySelector('[data-dif]').onchange = e => { m.etapas[i].dificil = e.target.checked; };
    s.querySelector('[data-sobe]').onclick = () => muda(-1);
    s.querySelector('[data-desce]').onclick = () => muda(1);
    s.querySelector('[data-tira]').onclick = async () => {
      const e = m.etapas[i];
      if ((e.titulo || e.resumo || e.completo) && !await confirmModal({ title: `Tirar a etapa ${i + 1}?`, message: 'Só vale depois que tu salvar o mapa.', confirmText: 'Tirar', danger: true })) return;
      const ab = abre().filter(x => x !== i).map(x => x > i ? x - 1 : x); m.etapas.splice(i, 1); desenhar(rolo.scrollTop, ab);
    };
  });
  q('[data-voltar]').onclick = async () => {
    if (_foto() !== _antes && !await confirmModal({ title: 'Sair sem salvar?', message: 'O que tu mudou nesse mapa se perde.', confirmText: 'Sair', cancelText: 'Continuar aqui', danger: true })) return;
    lista();
  };
  q('[data-mais]').onclick = () => { m.etapas.push({ titulo: '', andar: m.etapas[n - 1]?.andar || '', resumo: '', modelo: '', completo: '', dificil: false }); desenhar(rolo.scrollTop, [...abre(), n]); [..._corpo.querySelectorAll('.mpa-etapa')].pop().scrollIntoView(); };
  q('[data-molde]').onclick = async () => {
    try { await navigator.clipboard.writeText(MOLDE_CASTELO); showToast('Castelo copiado', 'success'); }
    catch { showToast('Não consegui copiar', 'error'); }
  };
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
  const d = { nome: _m.nome.trim(), negocio: _m.negocio.trim(), whatsapp: _m.whatsapp.trim(), etapas: _m.etapas.map(e => ({ titulo: e.titulo.trim(), andar: String(e.andar || '').trim(), resumo: e.resumo.trim(), modelo: String(e.modelo || '').trim(), completo: e.completo.trim(), dificil: !!e.dificil })) };
  if (d.nome.length < 2) return showToast('Coloca o nome do cliente', 'error');
  const b = ev.currentTarget; b.disabled = true; b.textContent = 'Salvando…';
  try {
    const novo = await gravar(_m.id, d), i = _mapas.findIndex(x => x.id === novo.id);
    i < 0 ? _mapas.unshift(novo) : _mapas[i] = novo;
    const ab = [..._corpo.querySelectorAll('details[data-i][open]')].map(x => +x.dataset.i), rolar = _corpo.querySelector('.ag-scroll').scrollTop;
    editar(novo); desenhar(rolar, ab); showToast('Mapa salvo', 'success');
  } catch (e) { b.disabled = false; b.textContent = 'Salvar mapa'; showToast('Não salvou: ' + e.message, 'error'); }
}

// === BLOCO 5: AÇÕES ===
const _salvo = () => _foto() === _antes || (showToast('Salva o mapa primeiro, pra o cliente ver a versão certa', 'error'), false);
// Dá pra salvar pela metade, mas o link só sai com o castelo inteiro preenchido
const _inteiro = () => { const i = _m.etapas.findIndex(e => !_pronta(e)); return i < 0 || (showToast(`Antes de mandar, termina a etapa ${i + 1}: ${_m.etapas[i].titulo || 'sem título'}`, 'error'), false); };
async function copiar() {
  if (!_salvo() || !_inteiro()) return;
  try { await navigator.clipboard.writeText(PAGINA + _m.codigo); showToast('Link copiado', 'success'); }
  catch { showToast('Não consegui copiar. Usa o botão do WhatsApp.', 'error'); }
}
function mandar() {
  if (!_salvo() || !_inteiro()) return;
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
