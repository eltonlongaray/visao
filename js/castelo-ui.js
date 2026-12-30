// ─── ÍNDICE ──────────────────────────────────────────────────
// 🏰 CASTELO: as telas.
//   BLOCO 1: peças comuns (janela, texto, conversa)
//   BLOCO 2: o castelo aberto (o meu, pra preencher; o de outra pessoa, só pra ler e responder)
//   BLOCO 3: primeira vez (aviso de quem vê) e puxar o mapa pago
//   BLOCO 4: lista de quem acompanha e grupos
// Abre por Ferramentas › 🏰 Meu castelo e, pro adm, Ajustes › Admin › 🏰 Castelos.
// Dados: js/castelo.js · etapas em branco: js/mapa-molde.js
// ─────────────────────────────────────────────────────────────
import * as C from './castelo.js';
import { showToast, confirmModal } from './aviso-tela.js';
import { trapModalBack } from './modal-voltar.js';
import { getProfile } from './banco-dados.js';

// === BLOCO 1: PEÇAS COMUNS ===
const DIAGNOSTICO = 'https://altasvendasai.github.io/diagnostico/empresas/';
const _esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const _dia = iso => new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const _hora = iso => `${_dia(iso)} às ${new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
const _pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const _curto = a => String(a || '').split(':')[0];
const _chave = t => String(t || '').trim().toLowerCase();
const _linhas = t => String(t || '').split('\n').map(l => l.trim()).filter(Boolean).map(l => `<p>${_esc(l.replace(/^[-•]\s*/, '• '))}</p>`).join('');
const VOLTAR = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12H4M10 6l-6 6 6 6"/></svg>';
const _topo = t => `<div class="ag-header"><button class="fr-voltar" data-voltar type="button" aria-label="Voltar">${VOLTAR}</button><div class="ag-title">${t}</div></div>`;
const _faltaSql = e => /castelo/.test(e.message) && /(does not exist|could not find|schema cache)/i.test(e.message);

// Janela de tela cheia; o voltar do celular fecha só a de cima
function _janela(id, aoFechar) {
  document.getElementById(id)?.remove();
  const ov = document.createElement('div');
  ov.className = 'modal-overlay'; ov.id = id;
  ov.innerHTML = '<div class="modal ag-modal"><div class="ag-corpo"><div class="ag-load">Carregando…</div></div></div>';
  document.body.appendChild(ov);
  const fechar = trapModalBack(() => { ov.remove(); aoFechar?.(); });
  const corpo = ov.querySelector('.ag-corpo');
  corpo.addEventListener('click', e => { if (e.target.closest('[data-voltar]')) fechar(); });
  return { corpo, fechar, aberta: () => ov.isConnected };
}
function _erro(j, titulo, e, denovo) {
  if (!j.aberta()) return;
  j.corpo.innerHTML = `${_topo(titulo)}<div class="ag-erro">Não deu pra abrir.<br><small>${_faltaSql(e) ? 'Esta parte ainda não foi ligada no banco.' : _esc(e.message)}</small><br><br><button class="btn-primary" data-de-novo type="button">Tentar de novo</button></div>`;
  j.corpo.querySelector('[data-de-novo]').onclick = denovo;
}
const _recado = (r, meu) => `<div class="cst-rec${r.do_mentor === meu ? ' meu' : ''}"><b>${r.do_mentor ? 'Mentor' : 'Dúvida'}</b><p>${_esc(r.texto)}</p><small>${_hora(r.criado_em)}</small></div>`;

// === BLOCO 2: O CASTELO ABERTO ===
export async function abrirMeuCastelo(aoFechar) {
  let grava = null;
  const j = _janela('castelo-ov', () => { grava?.(); aoFechar?.(); });
  const carregar = async () => {
    try {
      const c = await C.lerCastelo(C.meuId());
      if (!j.aberta()) return;
      if (!c) return _primeiraVez(j, carregar);
      const [recados, ve, grupos] = await Promise.all([C.lerRecados(c.dono), C.quemVe().catch(() => null), C.lerGrupos().catch(() => [])]);
      if (j.aberta()) grava = _desenhar(j, c, recados, { ve, souMentor: grupos.some(g => g.mentor === C.meuId()), carregar });
    } catch (e) { _erro(j, '🏰 Meu castelo', e, carregar); }
  };
  await carregar();
}
async function _abrirDeOutro(pessoa, grupos, ehAdm, aoFechar) {
  const j = _janela('castelo-outro-ov', aoFechar);
  const carregar = async () => {
    try {
      const [c, recados] = await Promise.all([C.lerCastelo(pessoa.dono), C.lerRecados(pessoa.dono)]);
      if (!c) throw new Error('Esse castelo não existe mais.');
      if (j.aberta()) _desenhar(j, c, recados, { deOutro: true, grupos, ehAdm });
    } catch (e) { _erro(j, _esc(pessoa.nome || 'Castelo'), e, carregar); }
  };
  await carregar();
}

// Desenha e volta a função que grava o que ficou pendente
function _desenhar(j, c, recados, o) {
  const { corpo } = j, meu = !o.deOutro, L = c.etapas, q = s => corpo.querySelector(s);
  const prontas = () => L.filter(e => e.pronta).length, proxima = () => L.findIndex(e => !e.pronta);
  const doEtapa = e => recados.filter(r => _chave(r.etapa) === _chave(e.titulo));
  const novos = l => l.filter(r => !r.lido_em && r.do_mentor === meu).length;
  const sit = e => { const n = novos(doEtapa(e)), n2 = doEtapa(e).length;
    return `${e.pronta ? `✅ Pronta em ${_dia(e.pronta)}` : '✏️ Por fazer'}${n ? ` · 💬 ${meu ? _pl(n, 'resposta nova', 'respostas novas') : _pl(n, 'dúvida nova', 'dúvidas novas')}` : n2 ? ` · 💬 ${n2}` : ''}`; };
  const resumo = () => { const f = prontas(), i = proxima();
    return `<b>${f} de ${_pl(L.length, 'etapa pronta', 'etapas prontas')}</b><div class="cst-barra"><i style="width:${L.length ? Math.round(f / L.length * 100) : 0}%"></i></div>${i < 0 ? '<span>🏰 Castelo de pé!</span>' : `<span>${meu ? 'Agora' : 'Está em'}: ${i + 1}. ${_esc(L[i].titulo)}</span>`}`; };
  const modelo = (e, i) => { const l = C.linhasModelo(e); if (!l.length) return '';
    return `<div class="cst-tit">${meu ? 'O teu modelo' : 'O modelo'}</div>${meu
      ? l.map(([r, v], k) => `<label class="input-field"><div class="input-field-label">${_esc(r || 'Anotação')}</div><textarea data-linha="${i}-${k}" rows="1">${_esc(v)}</textarea></label>`).join('')
      : `<dl class="cst-dl">${l.map(([r, v]) => `<div>${r ? `<dt>${_esc(r)}</dt>` : ''}<dd${v ? '' : ' class="vazio"'}>${_esc(v || 'Em branco')}</dd></div>`).join('')}</dl>`}`; };
  const etapa = (e, i) => { const p = C.partesEtapa(e);
    return `${e.andar && e.andar !== L[i - 1]?.andar ? `<div class="mpa-andar">${_esc(e.andar)}</div>` : ''}<details class="mpa-etapa" data-i="${i}"><summary><span><b>${i + 1}. ${_esc(e.titulo)}</b><small data-sit>${sit(e)}</small></span></summary>
      ${e.resumo ? `<p class="cst-resumo">${_esc(e.resumo)}</p>` : ''}${modelo(e, i)}
      ${p.fazer ? `<div class="cst-tit">O que fazer</div><div class="cst-texto">${_linhas(p.fazer)}</div>` : ''}
      ${p.blocos.length ? `<details class="cst-apoio"><summary>Como fazer, mastigado</summary>${p.blocos.map(b => `${b.titulo ? `<h4>${_esc(b.titulo)}</h4>` : ''}<div class="cst-texto">${_linhas(b.texto)}</div>`).join('')}</details>` : ''}
      <div class="cst-tit">${meu ? 'Dúvidas desta etapa' : 'Conversa desta etapa'}</div>
      <div data-conversa>${doEtapa(e).map(r => _recado(r, !meu)).join('')}</div>
      <label class="input-field"><div class="input-field-label">${meu ? 'Tua dúvida' : 'Tua resposta'}</div><textarea data-duvida rows="2" maxlength="2000" placeholder="${meu ? 'O que travou nesta etapa?' : 'Responde ou deixa um comentário'}"></textarea></label>
      <button class="btn-secondary mpa-larg" data-mandar type="button">${meu ? 'Mandar dúvida' : 'Mandar resposta'}</button>
      ${meu ? `<button class="${e.pronta ? 'btn-secondary' : 'btn-primary'} mpa-larg" data-pronta type="button">${e.pronta ? 'Desmarcar etapa' : 'Marcar como pronta'}</button>` : ''}</details>`; };
  const quem = o.ve?.grupo ? `Quem vê o teu castelo: Élton${o.ve.mentor ? ` e ${_esc(o.ve.mentor)}` : ''} (grupo ${_esc(o.ve.grupo)}).` : 'Quem vê o teu castelo: tu e o Élton.';
  corpo.innerHTML = `${_topo(meu ? '🏰 Meu castelo' : _esc(c.nome || 'Sem nome'))}<div class="ag-scroll">
    ${meu ? '' : `<p class="mpa-dica">${_esc(c.negocio || 'Negócio não informado')} · mexeu em ${_dia(c.mudado_em)}</p>`}
    <div class="cst-resumao" data-resumao>${resumo()}</div>
    ${meu && proxima() >= 0 ? '<button class="btn-primary mpa-larg" data-ir type="button">Continuar de onde parei</button>' : ''}
    ${meu && o.souMentor ? '<button class="btn-secondary mpa-larg" data-grupo type="button">👥 Castelos do meu grupo</button>' : ''}
    ${meu ? `<label class="input-field"><div class="input-field-label">Teu negócio</div><input data-negocio value="${_esc(c.negocio)}" maxlength="120" placeholder="Ex.: Estúdio de sobrancelhas" autocomplete="off"></label>` : ''}
    ${!meu && o.ehAdm ? `<label class="input-field"><div class="input-field-label">Grupo</div><select data-por-grupo><option value="">Sem grupo</option>${o.grupos.map(g => `<option value="${g.id}"${g.id === c.grupo ? ' selected' : ''}>${_esc(g.nome)}</option>`).join('')}</select></label>` : ''}
    ${L.map(etapa).join('')}
    ${meu ? `${_mapaHtml(c.mapa_id)}<p class="mpa-dica">🔒 ${quem}</p>` : ''}</div>
    ${meu ? '<div class="cst-salvo" data-salvo aria-live="polite">Salva sozinho</div>' : ''}`;

  // Gravar sozinho, um pouco depois da última letra
  let timer = null, mudou = false, gravando = null;
  const salvo = q('[data-salvo]'), diz = t => { if (salvo) salvo.textContent = t; };
  const grava = async () => {
    clearTimeout(timer);
    if (gravando) await gravando;
    if (!mudou) return true;
    mudou = false; diz('Salvando…');
    gravando = C.salvarCastelo({ negocio: c.negocio.trim(), etapas: L }).then(() => { if (!mudou) diz('Salvo ✓'); return true; })
      .catch(() => { mudou = true; diz('Não salvou. Tento de novo em instantes.'); if (j.aberta()) { clearTimeout(timer); timer = setTimeout(grava, 5000); } else showToast('O castelo não salvou. Confere a internet.', 'error'); return false; });
    const r = await gravando; gravando = null; return r;
  };
  const marca = () => { mudou = true; diz('Salvando…'); clearTimeout(timer); timer = setTimeout(grava, 900); };
  const cresce = t => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; };
  const pinta = i => { q(`[data-i="${i}"] [data-sit]`).textContent = sit(L[i]); q('[data-resumao]').innerHTML = resumo(); };

  corpo.querySelectorAll('.mpa-etapa').forEach(s => {
    const i = +s.dataset.i, e = L[i], campo = s.querySelector('[data-duvida]'), bt = s.querySelector('[data-mandar]');
    s.addEventListener('toggle', ev => { if (ev.target === s && s.open) s.querySelectorAll('[data-linha]').forEach(cresce); });
    const linhas = C.linhasModelo(e);
    s.querySelectorAll('[data-linha]').forEach((t, k) => { t.oninput = () => { linhas[k][1] = t.value; e.modelo = C.juntarModelo(linhas); cresce(t); marca(); }; });
    bt.onclick = async () => {
      const texto = campo.value.trim();
      if (!texto) return showToast(meu ? 'Escreve a tua dúvida primeiro' : 'Escreve a resposta primeiro', 'error');
      bt.disabled = true;
      try {
        const r = await C.mandarRecado(c.dono, e.titulo, texto, !meu);
        recados.push(r); campo.value = ''; s.querySelector('[data-conversa]').insertAdjacentHTML('beforeend', _recado(r, !meu)); pinta(i);
        showToast(meu ? 'Dúvida enviada' : 'Resposta enviada', 'success');
      } catch (x) { showToast('Não enviou: ' + x.message, 'error'); }
      bt.disabled = false;
    };
    const p = s.querySelector('[data-pronta]');
    if (p) p.onclick = () => {
      e.pronta = e.pronta ? null : new Date().toISOString();
      p.textContent = e.pronta ? 'Desmarcar etapa' : 'Marcar como pronta'; p.className = `${e.pronta ? 'btn-secondary' : 'btn-primary'} mpa-larg`;
      pinta(i); marca(); if (e.pronta) showToast(proxima() < 0 ? '🏰 Castelo de pé!' : 'Etapa pronta!', 'success');
    };
  });
  const abre = i => { const s = q(`[data-i="${i}"]`); s.open = true; s.scrollIntoView({ block: 'start' }); };
  if (q('[data-ir]')) q('[data-ir]').onclick = () => { const i = proxima(); if (i >= 0) abre(i); };
  if (q('[data-negocio]')) q('[data-negocio]').oninput = ev => { c.negocio = ev.target.value; marca(); };
  if (q('[data-grupo]')) q('[data-grupo]').onclick = () => abrirCastelos();
  if (q('[data-por-grupo]')) q('[data-por-grupo]').onchange = async ev => {
    try { await C.porNoGrupo(c.dono, ev.target.value); c.grupo = ev.target.value || null; showToast('Grupo salvo', 'success'); }
    catch (x) { ev.target.value = c.grupo || ''; showToast('Não salvou: ' + x.message, 'error'); }
  };
  if (meu) _ligarMapa(corpo, async () => {
    if (L.some(e => C.linhasModelo(e).some(([, v]) => v)) && !await confirmModal({ title: 'Trocar o que está no castelo?', message: 'O que tu escreveu nos modelos sai e entra o que está no mapa. As etapas prontas continuam prontas.', confirmText: 'Trocar' })) return false;
    if (await grava()) return true;
    showToast('Ainda tem coisa pra salvar. Confere a internet e tenta de novo.', 'error'); return false;
  }, o.carregar);
  // Quem abriu já viu: a marca de novo some na próxima vez
  if (novos(recados)) C.marcarLidos(c.dono).catch(() => {});
  return grava;
}

// === BLOCO 3: PRIMEIRA VEZ E MAPA PAGO ===
const _mapaHtml = tem => `<details class="mpa-colar" data-mapa><summary>${tem ? 'Meu mapa de ação está ligado ✅' : 'Já tenho meu mapa de ação'}</summary>
  <p class="mpa-dica">${tem ? 'Se o teu mapa mudou, cola o link de novo pra atualizar.' : 'Cola o link do mapa que tu comprou. O castelo já vem preenchido, com o material de cada etapa.'}</p>
  <label class="input-field"><div class="input-field-label">Link do mapa</div><input data-link placeholder="https://altasvendasai.github.io/mapa/?c=…" autocomplete="off"></label>
  <button class="btn-secondary mpa-larg" data-puxar type="button">Trazer meu mapa</button></details>
  ${tem ? '' : `<a class="btn-secondary mpa-larg cst-link" href="${DIAGNOSTICO}" target="_blank" rel="noopener">Quero um mapa: fazer o diagnóstico grátis</a>`}`;
const RESPOSTA = { nao_pago: 'Esse mapa ainda não foi pago.', nao_achei: 'Não achei esse mapa. Confere se o link está inteiro.', outra_conta: 'Esse mapa já está no castelo de outra conta.' };
function _ligarMapa(corpo, antes, depois) {
  const b = corpo.querySelector('[data-puxar]');
  b.onclick = async () => {
    const cod = C.codigoDoMapa(corpo.querySelector('[data-link]').value);
    if (!cod) return showToast('Cola o link do teu mapa', 'error');
    b.disabled = true;
    try {
      if (await antes()) {
        const r = await C.puxarMapa(cod);
        if (r === 'ok') { showToast('Mapa no castelo!', 'success'); return depois(); }
        showToast(RESPOSTA[r] || 'Não deu pra trazer o mapa', 'error');
      }
    } catch (e) { showToast('Não deu: ' + e.message, 'error'); }
    b.disabled = false;
  };
}
function _primeiraVez(j, carregar) {
  j.corpo.innerHTML = `${_topo('🏰 Meu castelo')}<div class="ag-scroll">
    <p class="cst-abre">O teu negócio, construído de baixo pra cima.</p>
    <p class="mpa-dica">São 20 etapas, do ponto de partida até a venda. Em cada uma tu preenche o que é só do teu negócio e marca quando ficar pronta.</p>
    <div class="cst-aviso"><b>Quem vê o teu castelo</b><p>O Élton acompanha todos os castelos, pra te ajudar. Se tu entrar num grupo, o mentor do grupo também vê.</p><p>Eles veem o que tu escreve aqui e as etapas prontas. Tuas finanças, saúde e rotina continuam só tuas.</p></div>
    <div class="mpa-tit">Como tu quer começar?</div>
    <div class="cst-opcao"><b>🗺️ Tenho o mapa de ação</b><p>O castelo já vem preenchido pro teu negócio, com o material de cada etapa.</p>
      <label class="input-field"><div class="input-field-label">Link do teu mapa</div><input data-link placeholder="Cola o link que tu recebeu" autocomplete="off"></label>
      <button class="btn-primary mpa-larg" data-puxar type="button">Começar com meu mapa</button></div>
    <div class="cst-opcao"><b>✏️ Ainda não tenho o mapa</b><p>O castelo começa em branco e tu preenche uma etapa por vez. Se pegar o mapa depois, é só trazer.</p>
      <button class="btn-secondary mpa-larg" data-comecar type="button">Começar em branco</button>
      <a class="cst-diag" href="${DIAGNOSTICO}" target="_blank" rel="noopener">Quero um mapa: fazer o diagnóstico grátis</a></div></div>`;
  const b = j.corpo.querySelector('[data-comecar]');
  b.onclick = async () => {
    b.disabled = true; b.textContent = 'Preparando…';
    try {
      const [{ lerMapaColado }, { MOLDE_CASTELO }, p] = await Promise.all([import('./mapas-acao.js?v=20261230a'), import('./mapa-molde.js'), getProfile().catch(() => null)]);
      const etapas = lerMapaColado(MOLDE_CASTELO).map(({ apoio, ...e }) => ({ ...e, pronta: null }));
      await C.criarCastelo(String(p?.preferredName || p?.fullName || '').trim(), etapas); await carregar();
    } catch (e) { b.disabled = false; b.textContent = 'Começar em branco'; showToast('Não deu: ' + e.message, 'error'); }
  };
  _ligarMapa(j.corpo, async () => true, carregar);
}

// === BLOCO 4: QUEM ACOMPANHA ===
const _parado = iso => { const d = Math.floor((Date.now() - new Date(iso)) / 864e5); return d < 1 ? 'Mexeu hoje' : d < 7 ? `Mexeu há ${_pl(d, 'dia', 'dias')}` : `⏳ Parado há ${d} dias`; };
export async function abrirCastelos() {
  const j = _janela('castelos-ov');
  let lista = [], grupos = [], ehAdm = false, filtro = '';
  const carregar = async () => {
    try {
      const [l, g, p] = await Promise.all([C.lerLista(), C.lerGrupos(), getProfile().catch(() => null)]);
      lista = l; grupos = g; ehAdm = !!p?.isAdmin; if (j.aberta()) desenhar();
    } catch (e) { _erro(j, '🏰 Castelos', e, carregar); }
  };
  const nomeGrupo = id => grupos.find(g => g.id === id)?.nome || '';
  const desenhar = () => {
    const rolar = j.corpo.querySelector('.ag-scroll')?.scrollTop || 0;
    const vis = lista.filter(x => !filtro || (filtro === '-' ? !x.grupo : x.grupo === filtro))
      .sort((a, b) => (b.novas > 0) - (a.novas > 0) || new Date(b.mudado_em) - new Date(a.mudado_em));
    const n = lista.reduce((s, x) => s + x.novas, 0);
    j.corpo.innerHTML = `${_topo('🏰 Castelos')}<div class="ag-scroll">
      <p class="mpa-sit">${_pl(lista.length, 'castelo', 'castelos')}${n ? ` · 💬 ${_pl(n, 'dúvida nova', 'dúvidas novas')}` : ''}</p>
      ${grupos.length && ehAdm ? `<label class="input-field"><div class="input-field-label">Mostrar</div><select data-filtro><option value="">Todos</option>${grupos.map(g => `<option value="${g.id}"${g.id === filtro ? ' selected' : ''}>${_esc(g.nome)}</option>`).join('')}<option value="-"${filtro === '-' ? ' selected' : ''}>Sem grupo</option></select></label>` : ''}
      ${vis.length ? vis.map(x => `<button class="mpa-item" type="button" data-dono="${x.dono}"><b>${_esc(x.nome || 'Sem nome')}</b><span>${_esc([x.negocio, nomeGrupo(x.grupo)].filter(Boolean).join(' · '))}</span>
        <small>${x.proxima ? `${_esc(_curto(x.andar))}${x.andar ? ' · ' : ''}${x.prontas} de ${x.total} prontas` : '🏰 Castelo de pé'}</small><small>${_parado(x.mudado_em)}${x.com_mapa ? ' · 🗺️ Com mapa' : ''}</small>${x.novas ? `<small class="cst-nova">💬 ${_pl(x.novas, 'dúvida nova', 'dúvidas novas')}</small>` : ''}</button>`).join('')
        : `<p class="mpa-dica">${lista.length ? 'Ninguém neste grupo ainda.' : 'Ninguém começou o castelo ainda. Quem abrir Ferramentas, Meu castelo aparece aqui.'}</p>`}
      ${ehAdm ? '<button class="btn-secondary mpa-larg" data-grupos type="button">👥 Grupos</button>' : ''}</div>`;
    j.corpo.querySelector('.ag-scroll').scrollTop = rolar;
    if (j.corpo.querySelector('[data-filtro]')) j.corpo.querySelector('[data-filtro]').onchange = e => { filtro = e.target.value; desenhar(); };
    if (ehAdm) j.corpo.querySelector('[data-grupos]').onclick = () => _abrirGrupos(lista, carregar);
    j.corpo.querySelectorAll('[data-dono]').forEach(b => b.onclick = () => _abrirDeOutro(lista.find(x => x.dono === b.dataset.dono), grupos, ehAdm, carregar));
  };
  await carregar();
}
async function _abrirGrupos(pessoas, aoFechar) {
  const j = _janela('castelo-grupos-ov', aoFechar);
  const carregar = async () => {
    try { const g = await C.lerGrupos(); if (j.aberta()) desenhar(g); } catch (e) { _erro(j, '👥 Grupos', e, carregar); }
  };
  const mentores = m => `<option value="">Só o Élton</option>${pessoas.map(p => `<option value="${p.dono}"${p.dono === m ? ' selected' : ''}>${_esc(p.nome || 'Sem nome')}</option>`).join('')}`;
  const ficha = g => `<div class="mpa-etapa" data-g="${g.id || ''}"><label class="input-field"><div class="input-field-label">Nome do grupo</div><input data-nome value="${_esc(g.nome)}" maxlength="60" placeholder="Ex.: Massoterapeutas" autocomplete="off"></label>
    <label class="input-field"><div class="input-field-label">Mentor do grupo</div><select data-mentor>${mentores(g.mentor)}</select></label>
    <button class="${g.id ? 'btn-secondary' : 'btn-primary'} mpa-larg" data-salva type="button">${g.id ? 'Salvar grupo' : 'Criar grupo'}</button>${g.id ? '<button class="mpa-apagar" data-apaga type="button">Apagar grupo</button>' : ''}</div>`;
  const desenhar = grupos => {
    j.corpo.innerHTML = `${_topo('👥 Grupos')}<div class="ag-scroll"><p class="mpa-dica">O mentor vê e responde só os castelos do grupo dele. Pra aparecer aqui, ele precisa ter começado o próprio castelo. Pra pôr alguém num grupo, abre o castelo da pessoa.</p>
      ${grupos.map(ficha).join('')}<div class="mpa-tit">Grupo novo</div>${ficha({ nome: '', mentor: '' })}</div>`;
    j.corpo.querySelectorAll('[data-g]').forEach(s => {
      const id = s.dataset.g;
      s.querySelector('[data-salva]').onclick = async ev => {
        const nome = s.querySelector('[data-nome]').value.trim();
        if (nome.length < 2) return showToast('Coloca o nome do grupo', 'error');
        ev.currentTarget.disabled = true;
        try { await C.salvarGrupo(id, { nome, mentor: s.querySelector('[data-mentor]').value || null }); showToast('Grupo salvo', 'success'); await carregar(); }
        catch (e) { s.querySelector('[data-salva]').disabled = false; showToast('Não salvou: ' + e.message, 'error'); }
      };
      if (id) s.querySelector('[data-apaga]').onclick = async () => {
        if (!await confirmModal({ title: 'Apagar o grupo?', message: 'Os castelos continuam, só ficam sem grupo.', confirmText: 'Apagar', danger: true })) return;
        try { await C.apagarGrupo(id); showToast('Grupo apagado', 'success'); await carregar(); } catch (e) { showToast('Não apagou: ' + e.message, 'error'); }
      };
    });
  };
  await carregar();
}
