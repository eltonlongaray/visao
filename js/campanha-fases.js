// ═══════════════════════════════════════════════════════════════
// CAMPANHA EM PALAVRAS SIMPLES + REGISTRO DO QUE MUDOU (04/12/2026)
// Cada mudança anotada abre uma "fase"; mostra o que aconteceu em cada uma.
// Dados: sql/campanha-mudancas.sql (campanha_resumo, campanha_mudancas_listar/salvar/apagar).
// Usado no 📣 Campanhas da profissional e no relatório da agência.
// ═══════════════════════════════════════════════════════════════
import { supabase } from './config-supabase.js';
import { showToast } from './aviso-tela.js';

// === BLOCO 1: UTILITÁRIOS ===
const _esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const _brl = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const _iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const _hoje = () => _iso(new Date());
const _dm = iso => iso ? iso.split('-').reverse().slice(0, 2).join('/') : '';
const _menos = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() - n); return _iso(d); };
const _dias = (de, ate) => Math.round((new Date(ate + 'T12:00:00') - new Date(de + 'T12:00:00')) / 864e5) + 1;
const _pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const INICIO_CONTAGEM = '2026-11-26';   // a página começou a contar visitas aqui

async function _resumo(slug, de, ate, origem) {
  const { data, error } = await supabase.rpc('campanha_resumo', { p_slug: slug, p_de: de, p_ate: ate || null });
  if (error || !data?.ok) throw error || new Error('sem acesso');
  const T = origem === '*', so = x => T || x.origem === origem;   // (10/12) '*' = todas as campanhas juntas
  const pg = data.pagina || [];
  const daCamp = pg.filter(so).reduce((s, p) => ({ entraram: s.entraram + +p.entraram, abriram_agenda: s.abriram_agenda + +p.abriram_agenda, agendaram: s.agendaram + +p.agendaram }), { entraram: 0, abriram_agenda: 0, agendaram: 0 });
  const fora = pg.filter(p => !so(p)).reduce((s, p) => ({ entraram: s.entraram + p.entraram, agendaram: s.agendaram + p.agendaram }), { entraram: 0, agendaram: 0 });
  const g = data.google || {};
  const vd = (data.vendas || []).filter(so).reduce((s, v) => { for (const k in s) s[k] += +v[k] || 0; return s; }, { atendidas: 0, pagaram: 0, recebido: 0, clientes: 0, contratado: 0 });
  const leitura = (data.leitura || []).filter(so).sort((a, b) => a.ordem - b.ordem);
  const semContagem = de < INICIO_CONTAGEM, antesDaContagem = (ate || _hoje()) < INICIO_CONTAGEM;
  return { de, ate, g: { imp: +g.impressoes || 0, cli: +g.cliques || 0, custo: +g.custo || 0, ate: g.ate },
    entraram: semContagem ? Math.max(daCamp.entraram, +g.cliques || 0) : daCamp.entraram,
    agenda: daCamp.abriram_agenda, marcaram: daCamp.agendaram, pagaram: +vd.pagaram || 0, recebido: +vd.recebido || 0, clientes: +vd.clientes || 0, contratado: +vd.contratado || 0, lista: (data.lista || []).filter(so), fora, semContagem, antesDaContagem, leitura };
}

// === BLOCO 2: TRADUÇÃO PRA LEIGO ===
function _deCada10(parte, todo) { return todo ? Math.round(parte / todo * 10) : 0; }
function _leitura(r) {
  if (!r.entraram && r.g.ate && !r.g.custo) return 'O anúncio ficou parado nesse período: ninguém chegou por ele.';
  if (!r.entraram && !r.g.ate) return 'Ainda não chegou ninguém pelo anúncio nesse período.';
  if (!r.entraram) return 'O anúncio gastou mas ninguém chegou na página ainda.';
  if (r.marcaram && !r.g.custo) return `${_pl(r.marcaram, 'pessoa marcou', 'pessoas marcaram')} horário. O gasto do Google ainda não chegou pra fazer a conta.`;
  if (r.marcaram && r.g.custo) return `Cada horário marcado custou <b>${_brl(r.g.custo / r.marcaram)}</b> de anúncio.`;
  if (!r.agenda) return `${_pl(r.entraram, 'pessoa entrou', 'pessoas entraram')} na página e ninguém abriu a agenda. As pessoas olham e saem: o que precisa melhorar é a página (oferta, preço, fotos, explicação).`;
  return `${_pl(r.agenda, 'pessoa abriu', 'pessoas abriram')} a agenda mas ninguém marcou. Pode ser que os horários livres não sirvam, ou bateu dúvida na hora de marcar.`;
}
function _linhaPasso(ic, num, txt) { return `<div class="cf-passo"><span class="cf-ic">${ic}</span><b>${num}</b><span>${txt}</span></div>`; }
// (10/12, Élton) RESULTADO pra mandar pra profissional. O que importa é o que o anúncio TROUXE (agendado já conta,
// pago ou não) — bem grande. Quanto cada cliente já pagou e o que falta fica numa observação pequena embaixo.
function _resultadoHtml(r) {
  if (!r.clientes) return '';
  const total = Math.max(r.contratado, r.recebido);
  const obs = c => { const falta = Math.max(0, +c.contratado - +c.pago);
    return `<li><b>${_esc(c.nome)}</b> · ${_esc(c.servico)} · ${+c.pago && !falta ? `pagou ${_brl(c.pago)} ✓` : +c.pago ? `pagou ${_brl(c.pago)}, faltam ${_brl(falta)}` : `${_brl(c.contratado)}, paga no dia do atendimento`}</li>`; };
  return `<div class="cf-result">
    <div class="cf-result-t">🎯 O que o anúncio te trouxe</div>
    <div class="cf-result-big">${_brl(total)}</div>
    <div class="cf-result-sub">em atendimentos agendados por ${_pl(r.clientes, 'cliente nova', 'clientes novas')}</div>
    <div class="cf-result-n"><div><b>${r.g.ate ? _brl(r.g.custo) : '…'}</b><small>investidos no anúncio</small></div>
      ${r.g.custo ? `<div><b>${_brl(total / r.g.custo)}</b><small>voltaram pra cada R$ 1 investido</small></div>` : ''}</div>
    ${r.lista.length ? `<div class="cf-result-obs">Obs.: ${_brl(r.recebido)} já pagos${total > r.recebido ? `, ${_brl(total - r.recebido)} ainda a pagar` : ''}.<ul>${r.lista.map(obs).join('')}</ul></div>` : ''}
  </div>`;
}
// (10/12) números do resultado (desde o início) pro relatório simples em PDF
// (12/12) 💳 saldo do Google: gasto total desde o início + média por dia dos últimos 7 dias
export async function gastoGoogle(slug) {
  const [a, b] = await Promise.all([_resumo(slug, _menos(_hoje(), 364), null, 'google'), _resumo(slug, _menos(_hoje(), 7), _menos(_hoje(), 1), 'google')]);
  return { total: a.g.custo, ate: a.g.ate, media: b.g.custo / 7 };
}
export async function resultadoDados(slug, origem = 'google') { return _resumo(slug, _menos(_hoje(), 364), null, origem); }
// (10/12) o mesmo Resultado pra ir no relatório em PDF (desde o início da campanha)
export async function resultadoHtml(slug, origem = 'google') {
  try { return _resultadoHtml(await _resumo(slug, _menos(_hoje(), 364), null, origem)); } catch { return ''; }
}
function _resumoHtml(r) {
  return `${_resultadoHtml(r)}<div class="cf-passos">
      ${r.g.ate ? `${_linhaPasso('💰', _brl(r.g.custo), 'investidos no anúncio')}
      ${_linhaPasso('👀', r.g.imp.toLocaleString('pt-BR'), 'vezes que o anúncio apareceu no Google')}` : _linhaPasso('💰', '…', 'o Google ainda não mandou o gasto desses dias (manda 1 vez por dia)')}
      ${_linhaPasso('👆', r.entraram, r.entraram === 1 ? 'pessoa clicou e entrou na tua página' : 'pessoas clicaram e entraram na tua página')}
      ${_linhaPasso('📅', r.agenda, r.agenda === 1 ? 'abriu a agenda pra ver horários' : 'abriram a agenda pra ver horários')}
      ${_linhaPasso('✅', r.marcaram, r.marcaram === 1 ? 'marcou horário' : 'marcaram horário')}
      ${_linhaPasso('💵', r.pagaram, `${r.pagaram === 1 ? 'pagou' : 'pagaram'}${r.recebido ? ` (${_brl(r.recebido)} recebidos)` : ''}${r.marcaram > r.pagaram ? ' · quem ainda não foi atendida entra aqui quando tu registrar o pagamento' : ''}`)}
    </div>
    ${_leituraHtml(r)}
    ${r.entraram ? `<div class="cf-taxa">De cada 10 pessoas que entram, <b>${_deCada10(r.agenda, r.entraram)}</b> ${_deCada10(r.agenda, r.entraram) === 1 ? 'abre' : 'abrem'} a agenda.</div>` : ''}
    <div class="cf-leitura">💡 ${_leitura(r)}</div>
    ${r.fora.entraram ? `<div class="fin-sub">Fora do anúncio (Instagram, WhatsApp, link direto): ${_pl(r.fora.entraram, 'entrou', 'entraram')} · ${_pl(r.fora.agendaram, 'marcou', 'marcaram')}.</div>` : ''}
    ${r.g.ate && r.g.ate < _menos(r.ate || _hoje(), 0) ? `<div class="fin-sub">Os números do Google chegam 1 vez por dia (por enquanto até ${_dm(r.g.ate)}).</div>` : ''}`;
}

// (04/12) até onde leram a página e quanto tempo ficaram (contando desde 04/12)
function _leituraHtml(r) {
  const base = r.entraram;
  if (!base) return '';
  if (!r.leitura.length) return '<div class="fin-sub">📖 Até onde leram e quanto tempo ficaram: começou a contar em 04/12, aparece aqui assim que chegar gente nova.</div>';
  const linha = l => { const n = Math.min(+l.pessoas || 0, base);
    const txt = l.passo.replace(/^Viu: /, 'viram ').replace(/^Chegou no fim da página$/, 'chegaram no fim da página').replace(/^Ficou /, 'ficaram ');
    return `<div class="cf-ler"><span>${_esc(txt)}</span><i style="width:${Math.round(n / base * 100)}%"></i><b>${n}</b></div>`; };
  const partes = r.leitura.filter(l => l.ordem < 41), tempo = r.leitura.filter(l => l.ordem >= 41);
  const ficou10 = +(r.leitura.find(l => l.ordem === 41)?.pessoas || 0);
  const parcial = r.de < '2026-12-04';   // antes disso a página não media
  return `<div class="cf-bloco"><div class="cf-bloco-t">📖 Até onde leram <small>(de ${base} que entraram${parcial ? ' · só conta quem entrou a partir de 04/12' : ''})</small></div>${partes.map(linha).join('') || '<div class="fin-sub">Ninguém rolou a página ainda.</div>'}</div>
    <div class="cf-bloco"><div class="cf-bloco-t">⏱️ Quanto tempo ficaram</div>${tempo.map(linha).join('')}
      ${!parcial && base - ficou10 > 0 ? `<div class="fin-sub">${_pl(base - ficou10, 'pessoa saiu', 'pessoas saíram')} antes de 10 segundos: viu o começo e foi embora.</div>` : ''}</div>`;
}

// === BLOCO 3: DESENHAR (resumo + o que mudou + anotar) ===
export async function desenharCampanha(box, slug, { origem = 'google', titulo = '📣 Como está o anúncio', relatorio = null } = {}) {
  if (!box || !slug) return;
  box.innerHTML = `<div class="camp-card"><div class="camp-t">${titulo}</div><div class="fin-sub">Carregando…</div></div>`;
  let mud = [];
  try { const { data, error } = await supabase.rpc('campanha_mudancas_listar', { p_slug: slug }); if (error) throw error; mud = data || []; }
  catch { box.innerHTML = ''; return; }
  const hoje = _hoje();
  const ultima = mud.length ? mud[mud.length - 1].data : null;
  const periodos = [['tudo', 'Desde o início', _menos(hoje, 364)], ultima && ['mud', `Desde a última mudança (${_dm(ultima)})`, ultima], ['7', '7 dias', _menos(hoje, 6)], ['30', '30 dias', _menos(hoje, 29)]].filter(Boolean);
  let sel = periodos[0][0];
  // fases: cada mudança vai até o dia antes da próxima
  const fases = mud.map((m, i) => ({ ...m, ate: i < mud.length - 1 ? _menos(mud[i + 1].data, 1) : hoje })).filter(f => f.ate >= f.data);
  const resFases = await Promise.all(fases.map(f => _resumo(slug, f.data, f.ate, origem).catch(() => null)));

  const desenhar = async () => {
    const p = periodos.find(x => x[0] === sel);
    let r; try { r = await _resumo(slug, p[2], null, origem); } catch { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="camp-card cf">
      <div class="camp-t">${titulo}</div>
      <div class="camp-fchips">${periodos.map(x => `<button type="button" class="camp-fchip${x[0] === sel ? ' sel' : ''}" data-per="${x[0]}">${_esc(x[1])}</button>`).join('')}</div>
      ${_resumoHtml(r)}
      ${relatorio ? '<button type="button" class="btn-primary cf-gerar">📄 Gerar relatório (PDF)</button>' : ''}
    </div>
    <div class="camp-card cf">
      <div class="camp-t">📝 O que mudou e no que deu</div>
      <div class="fin-sub">Cada mudança na campanha abre uma fase nova. Assim dá pra ver o que funcionou.</div>
      ${fases.length ? fases.map((f, i) => ({ f, r: resFases[i] })).reverse().map(({ f, r: x }) => `<div class="cf-fase">
        <div class="cf-fase-t"><b>${_dm(f.data)}${f.ate !== f.data ? ` a ${f.ate === hoje ? 'hoje' : _dm(f.ate)}` : ''}</b><small>${_pl(_dias(f.data, f.ate), 'dia', 'dias')}</small>
          <button type="button" class="cf-x" data-apagar="${_esc(f.id)}" aria-label="Apagar">✕</button></div>
        <div class="cf-fase-o">${_esc(f.texto)}</div>
        ${x ? `<div class="cf-fase-n">💰 ${!x.g.ate ? 'Google ainda não mandou o gasto' : _brl(x.g.custo) + (x.g.ate < f.ate ? ` (Google até ${_dm(x.g.ate)})` : '')} · 👆 ${x.entraram} ${x.entraram === 1 ? 'entrou' : 'entraram'}${x.antesDaContagem ? ' · a página ainda não contava quem abria a agenda' : ` · 📅 ${x.agenda} ${x.agenda === 1 ? 'abriu' : 'abriram'} a agenda · ✅ ${x.marcaram} ${x.marcaram === 1 ? 'marcou' : 'marcaram'} · 💵 ${x.pagaram} ${x.pagaram === 1 ? 'pagou' : 'pagaram'}${x.recebido ? ` (${_brl(x.recebido)})` : ''}`}</div>
          <div class="cf-fase-l">${x.marcaram && x.g.custo ? `${_pl(x.marcaram, 'horário marcado', 'horários marcados')}: cada um custou ${_brl(x.g.custo / x.marcaram)} de anúncio.` : x.antesDaContagem ? "" : x.entraram ? `De cada 10 que entraram, ${_deCada10(x.agenda, x.entraram)} ${_deCada10(x.agenda, x.entraram) === 1 ? 'abriu' : 'abriram'} a agenda.` : 'Ninguém chegou pelo anúncio.'}${x.semContagem && !x.antesDaContagem ? ' <small>(a página só começou a contar em 26/11: números parciais)</small>' : ''}</div>` : ''}
      </div>`).join('') : '<div class="fin-vazio">Nenhuma mudança anotada ainda.</div>'}
      <div class="cf-nova">
        <input type="date" class="cf-data" value="${hoje}">
        <textarea class="cf-texto" rows="2" placeholder="O que mudou? Ex: troquei a foto do anúncio, baixei o preço, mudei o texto da página…"></textarea>
        <button type="button" class="btn-secondary cf-salvar">➕ Anotar mudança</button>
      </div>
    </div>`;
    box.querySelectorAll('[data-per]').forEach(b => b.onclick = () => { sel = b.dataset.per; desenhar(); });
    box.querySelector('.cf-gerar')?.addEventListener('click', () => relatorio());
    box.querySelector('.cf-salvar').onclick = async e => {
      const texto = box.querySelector('.cf-texto').value.trim(), data = box.querySelector('.cf-data').value;
      if (!texto || !data) { showToast('Escreve o que mudou e a data', 'error'); return; }
      e.currentTarget.disabled = true;
      const { data: ok, error } = await supabase.rpc('campanha_mudanca_salvar', { p_slug: slug, p_data: data, p_texto: texto });
      if (error || !ok?.ok) { showToast('Não consegui salvar', 'error'); e.currentTarget.disabled = false; return; }
      showToast('✅ Mudança anotada', 'success'); desenharCampanha(box, slug, { origem, titulo, relatorio });
    };
    box.querySelectorAll('[data-apagar]').forEach(b => b.onclick = async () => {
      if (!confirm('Apagar essa mudança do registro?')) return;
      const { data: ok, error } = await supabase.rpc('campanha_mudanca_apagar', { p_id: b.dataset.apagar });
      if (error || !ok?.ok) { showToast('Não consegui apagar', 'error'); return; }
      desenharCampanha(box, slug, { origem, titulo, relatorio });
    });
  };
  await desenhar();
}
