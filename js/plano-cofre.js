// ─── ÍNDICE ──────────────────────────────────────────────────
// (26/12/2026, Élton) Plano do cofrinho: guardar um valor toda semana. Se uma semana falhar,
// o que faltou soma na próxima. Conta pelo que entrou DE VERDADE no cofre (Mercado Pago ou na
// mão), não pelo check da tarefa. Fica em fin_raiox.dados.planos_cofre:
//   { [nome do cofre]: { valor, dia: 0-6 (0 = domingo), ini, fim, meta?, ja?, lembrar?, base? } }   (datas AAAA-MM-DD)
//   meta = quanto quer juntar no total · ja = o que já tinha lá quando o plano começou
//   base = { desde, devia, feitas }: a meta mudou no dia `desde`; até ali devia ter guardado `devia`
//   em `feitas` semanas. O valor novo só vale de `desde` em diante (29/12, Élton: editar não reinicia)
// BLOCO 1 — CONTA (pura, sem banco: testes/plano-cofre)
// BLOCO 2 — LEMBRETES DO RITUAL ("Separar R$ X pro cofrinho Y")
// BLOCO 3 — AO ENTRAR NO APP
// ─────────────────────────────────────────────────────────────

// === BLOCO 1: CONTA ===
const _iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const _cent = n => Math.round((Number(n) || 0) * 100) / 100;
export const normal = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
export const reais = n => 'R$ ' + _cent(n).toLocaleString('pt-BR', { minimumFractionDigits: _cent(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });

export function datasDoPlano(p) {
  const out = [], [y, m, d] = p.ini.split('-').map(Number), dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + ((p.dia - dt.getDay() + 7) % 7));
  while (_iso(dt) <= p.fim && out.length < 520) { out.push(_iso(dt)); dt.setDate(dt.getDate() + 7); }
  return out;
}
// O Mercado Pago manda a hora em -04:00: vale o dia daqui, igual ao resto do Controle
const _dia = v => { const s = String(v || ''), d = new Date(s); return s.length > 10 && !isNaN(d) ? _iso(d) : s.slice(0, 10); };
// Guardou menos o que tirou, desde o começo do plano. Movimentos no formato do Controle financeiro.
export function guardadoNoCofre(movs, nome, ini) {
  const alvo = normal(nome);
  return _cent(movs.filter(i => i.tipo === 'cofre' && i.status === 'approved' && normal(i.cofre) === alvo && _dia(i.data) >= ini)
    .reduce((s, i) => s + (i.direcao === 'guardou' ? 1 : -1) * (Number(i.valor) || 0), 0));
}
// atraso = o que devia estar lá até ontem e não está · proxima = { data, valor } já com o atraso somado
export function situacao(p, guardado, hoje) {
  const b = p.base, antes = b?.feitas || 0, datas = datasDoPlano(b ? { ...p, ini: b.desde } : p);
  const ja = _cent(p.ja), total = p.meta ? Math.max(0, _cent(p.meta - ja)) : _cent(datas.length * p.valor);
  const ate = n => Math.min(total, _cent((b?.devia || 0) + n * p.valor));   // a última semana pode ser menor, pra fechar certo
  const venc = datas.filter(d => d < hoje).length;
  const atraso = Math.max(0, _cent(ate(venc) - guardado));
  let proxima = null;
  for (let k = venc; k < datas.length; k++) {
    const falta = _cent(ate(k + 1) - guardado);
    if (falta > 0) { proxima = { data: datas[k], valor: falta }; break; }
  }
  const daSemana = d => { const k = datas.indexOf(d); return _cent(ate(k + 1) - ate(k)); };
  return { datas, antes, venc, devia: ate(venc), total, ja, daSemana, guardado, atraso, proxima, falta: Math.max(0, _cent(total - guardado)), acabou: venc >= datas.length };
}

// Segunda-feira da semana desse dia
export function segundaDe(iso) {
  const [y, m, d] = iso.split('-').map(Number), dt = new Date(y, m - 1, d);
  dt.setDate(d - (dt.getDay() + 6) % 7);
  return _iso(dt);
}
// (29/12/2026, Élton) Meta criada (ou reiniciada) depois do dia de guardar, numa semana em que já entrou
// dinheiro no cofre: essa semana conta, e o aviso sai mesmo com depósito parcial. Sem nada guardado na
// semana, começa na próxima. Só de 28/12 em diante, pra não criar falta em semana antiga.
export function comecoReal(p, guardado) {
  if (!p || p.base || p.ini < '2026-12-28') return p;
  const seg = segundaDe(p.ini), [y, m, d] = seg.split('-').map(Number), prox = _iso(new Date(y, m - 1, d + 7));
  const dia = _iso(new Date(y, m - 1, d + (p.dia + 6) % 7));
  if (dia >= p.ini || _cent(guardado(seg) - guardado(prox)) <= 0) return p;
  return { ...p, ini: seg, ja: _cent((p.ja || 0) - guardado(seg) + guardado(p.ini)) };
}

// Quanto por semana pra chegar na meta (arredonda pra cima no centavo: nunca falta no fim)
export function porSemana(meta, ja, plano) {
  const n = datasDoPlano(plano).length;
  return n ? Math.ceil(Math.round(Math.max(0, meta - ja) * 1000 / n) / 10) / 100 : 0;
}

// (29/12/2026, Élton) Editar a meta não reinicia o cronograma: o início, o que já guardou e o que
// faltou continuam. novo = { meta, tem, dia, ini, fim, lembrar } (tem = quanto tem no cofre agora)
// guardado = função (data) → quanto entrou no cofre desde essa data
export function editarPlano(velho, novo, guardado, hoje) {
  const { meta, tem, dia, ini, fim, lembrar } = novo, g = _cent(guardado(ini)), sv = situacao(velho, _cent(guardado(velho.ini)), hoje);
  const p = { meta, ja: _cent(tem - g), dia, ini, fim, lembrar }, igual = (a, b) => Math.abs(a - b) < 0.005;
  const mesmo = dia === velho.dia && fim === velho.fim && igual(meta, velho.meta || sv.ja + sv.total) && igual(tem, sv.ja + sv.guardado);
  if (ini !== velho.ini || ini >= hoje) {   // corrigiu o começo: conta tudo de novo a partir dele, com o mesmo valor se ele fechar a meta
    p.valor = mesmo && datasDoPlano(p).length * velho.valor >= meta - p.ja - 0.005 ? velho.valor : porSemana(meta, p.ja, p);
    return p;
  }
  if (mesmo) return { ...p, valor: velho.valor, ...(velho.base ? { base: velho.base } : {}) };
  // Prazo já tinha acabado: o que falta se divide pelas semanas novas, não vira atraso
  const devia = Math.max(0, Math.min(sv.devia, _cent(meta - p.ja), velho.fim < hoje ? g : Infinity));
  p.base = { desde: hoje, devia: _cent(devia), feitas: sv.antes + sv.venc };
  p.valor = porSemana(meta, p.ja + devia, { ...p, ini: hoje }) || velho.valor;
  return p;
}

// (02/01/2027, Élton) Conta com "Dia 07" no nome: retirada até `antes` dias antes ou 10 depois do vencimento pode ser o
// pagamento dela. Mais longe que isso, não é. Nome sem dia: não dá pra saber, vale.
export function pertoDoDia(nome, dia, antes = 7) {
  const m = /\bdia\s*(\d{1,2})((?:\s*(?:e|,|\/)\s*\d{1,2}\b(?![.,]\d))*)/i.exec(String(nome || '')); if (!m) return true;
  const ds = [m[1], ...(m[2].match(/\d+/g) || [])].map(Number).filter(n => n >= 1 && n <= 31); if (!ds.length) return true;
  const [a, mes, x] = dia.split('-').map(Number), hoje = Date.UTC(a, mes - 1, x);
  return ds.some(v => [-1, 0, 1].some(k => { const f = Math.round((Date.UTC(a, mes - 1 + k, Math.min(v, new Date(Date.UTC(a, mes + k, 0)).getUTCDate())) - hoje) / 864e5); return f <= antes && f >= -10; }));
}

// (02/01/2027, Élton) Tirou de um cofrinho com meta (ou da Reserva de Segurança) = pegou emprestado de si mesmo.
// O valor da semana é aporte e não paga o empréstimo: só o que passar dele abate. Com meta, a conta segue a
// própria meta (situacao), pra bater com o "Faltou até aqui" do cofrinho. Sem meta, tudo que entrar depois abate.
// Devolve { pegou: tirado entre ini e fim, falta: ainda por repor até hoje }. soMeta = objetivo que não é
// segurança: depois do prazo ou de já ter juntado tudo, usar o dinheiro é o combinado, não é empréstimo.
export function aRepor(p, movs, nome, { desde, hoje, ini, fim, soMeta }) {
  const alvo = normal(nome), meus = movs.filter(i => i.tipo === 'cofre' && i.status === 'approved' && normal(i.cofre) === alvo)
    .map(i => ({ d: _dia(i.data), t: Date.parse(i.data) || 0, v: Number(i.valor) || 0, tira: i.direcao !== 'guardou' }))
    .filter(x => x.d <= hoje).sort((a, b) => a.d.localeCompare(b.d) || a.t - b.t);
  const noPeriodo = x => x.d >= ini && x.d <= fim;
  let falta = 0, pegou = 0;
  if (p?.valor && p.fim < hoje && soMeta) return { pegou, falta };
  if (!p?.valor || p.fim < hoje) {
    for (const x of meus) { if (x.d < desde) continue; if (x.tira) { falta += x.v; if (noPeriodo(x)) pegou += x.v; } else falta = Math.max(0, _cent(falta - x.v)); }
    return { pegou: _cent(pegou), falta: _cent(falta) };
  }
  const total = situacao(p, 0, p.ini).total, conta = meus.filter(x => x.d >= p.ini);
  let net = 0, k = 0;
  const [y, m, d] = segundaDe(p.ini > desde ? p.ini : desde).split('-').map(Number);
  for (let n = 1; ; n++) {
    const prox = _iso(new Date(y, m - 1, d + 7 * n));   // segunda seguinte: a parte dessa semana já conta
    for (; k < conta.length && conta[k].d < prox; k++) {
      const x = conta[k], pronto = soMeta && net >= total - 0.005;
      net += x.tira ? -x.v : x.v;
      if (x.tira && x.d >= desde && !pronto) { falta += x.v; if (noPeriodo(x)) pegou += x.v; }
    }
    falta = Math.min(_cent(falta), situacao(p, _cent(net), prox).atraso);
    if (prox > hoje) break;
  }
  return { pegou: _cent(pegou), falta: _cent(falta) };
}

// === BLOCO 2: LEMBRETES DO RITUAL ===
// Só mexe em tarefa não feita, de hoje em diante, com o texto exato que o plano escreve.
const _RE = /^Separar R\$ [\d.,]+ pro cofrinho (.+)$/;
// Cofrinho que ganhou complemento no nome ("Férias" → "Férias - 19/02 _175"): o lembrete antigo ainda é dele
const _doCofre = (t, nome, todos) => {
  const n = normal(_RE.exec(t.title || '')?.[1]), alvo = normal(nome);
  return !!n && (n === alvo || (alvo.startsWith(n + ' - ') && !todos.some(x => normal(x) === n) && todos.filter(x => normal(x).startsWith(n + ' - ')).length < 2));
};
export function textosDosLembretes(tarefas, nome, p, s, hoje, todos = [nome]) {
  const mudar = [];
  for (const t of tarefas) {
    if (t.done || t.day < hoje || !_doCofre(t, nome, todos) || !s.datas.includes(t.day)) continue;
    const ehProx = s.proxima?.data === t.day, semana = s.daSemana(t.day), extra = ehProx ? _cent(s.proxima.valor - semana) : 0;
    const title = `Separar ${reais(ehProx ? s.proxima.valor : semana)} pro cofrinho ${nome}`;
    const desc = `${s.antes + s.datas.indexOf(t.day) + 1} de ${s.antes + s.datas.length} (total ${reais(s.total)})` + (extra > 0 ? ` · ${reais(semana)} de hoje + ${reais(extra)} que faltou antes` : '');
    if (title !== t.title || desc !== (t.description || '')) mudar.push({ id: t.id, day: t.day, title, desc });
  }
  return mudar;
}
export async function atualizarLembretes(planos, movs, hoje = _iso(new Date()), todos = Object.keys(planos)) {
  const [{ supabase }, { updateDayTask }] = await Promise.all([import('./config-supabase.js'), import('./banco-dados.js')]);
  const { data, error } = await supabase.from('tasks').select('id,day,title,description,done')
    .gte('day', hoje).eq('done', false).like('title', 'Separar R$ % pro cofrinho %').order('day').limit(500);
  if (error) throw error;
  let n = 0;
  for (const [nome, salvo] of Object.entries(planos)) {
    const p = comecoReal(salvo, d => guardadoNoCofre(movs, nome, d)), s = situacao(p, guardadoNoCofre(movs, nome, p.ini), hoje);
    for (const t of textosDosLembretes(data || [], nome, p, s, hoje, todos)) { await updateDayTask(t.day, t.id, { title: t.title, desc: t.desc }); n++; }
  }
  return n;
}

// Plano salvo com "Lembrar no Ritual": deixa 1 lembrete por semana (só cria os que faltam) e
// tira os não feitos que saíram do plano. plano = null tira todos os não feitos desse cofre.
export async function acertarLembretes(nome, plano, hoje = _iso(new Date()), todos = [nome]) {
  const [{ supabase }, { addDayTask, deleteDayTask }] = await Promise.all([import('./config-supabase.js'), import('./banco-dados.js')]);
  const { data, error } = await supabase.from('tasks').select('id,day,title,done')
    .gte('day', hoje).like('title', 'Separar R$ % pro cofrinho %').order('day').limit(500);
  if (error) throw error;
  const meus = (data || []).filter(t => _doCofre(t, nome, todos));
  const s = plano?.lembrar ? situacao(plano, 0, hoje) : null;
  const datas = s ? s.datas.filter(d => d >= hoje && s.daSemana(d) > 0) : [];
  for (const t of meus) if (!t.done && !datas.includes(t.day)) await deleteDayTask(t.day, t.id);
  // kind 'task' de propósito: compromisso com horário ocupa a vaga no link da Agenda Online
  for (const d of datas) {
    if (meus.some(t => t.day === d)) continue;
    await addDayTask(d, { title: `Separar ${reais(s.daSemana(d))} pro cofrinho ${nome}`, desc: `${s.antes + s.datas.indexOf(d) + 1} de ${s.antes + s.datas.length} (total ${reais(s.total)})`,
      icon: '🐷', kind: 'task', startTime: '09:00', categoryId: null, reminderEnabled: true, done: false, order: 99 });
  }
}

// === BLOCO 3: AO ENTRAR NO APP ===
// No máximo de 6 em 6 horas, e só pra quem tem plano. Sem a lista inteira do Mercado Pago não
// mexe em nada (senão cobraria um atraso que não existe).
export async function aoEntrar(uid = '') {
  const K = 'falcon_plano_cofre2_' + uid;
  try { if (Date.now() - Number(localStorage.getItem(K) || 0) < 6 * 3600e3) return; } catch (_) {}
  const { lerRaioX } = await import('./raio-x.js');
  const dados = (await lerRaioX()) || {}, planos = dados.planos_cofre || {}, hoje = _iso(new Date());
  const vivos = Object.fromEntries(Object.entries(planos).filter(([, p]) => p.fim >= hoje && p.ini <= hoje));
  if (!Object.keys(vivos).length) return;
  const [MP, TX, CO] = await Promise.all([import('./mp-conexao.js'), import('./transacoes.js'), import('./cofres.js')]);
  const ini = segundaDe(Object.values(vivos).map(p => p.ini).sort()[0]);
  const movs = (await TX.lerTransacoes(ini, hoje)).map(t => TX.paraMovimento(t).item);
  if (await MP.mpConectado()) {
    for (let [y, m] = ini.split('-').map(Number); `${y}-${String(m).padStart(2, '0')}` <= hoje.slice(0, 7); m++ > 11 && (m = 1, y++)) {
      const j = await MP.lerRecebimentos(`${y}-${String(m).padStart(2, '0')}`);
      if (j.connected === false || j.error || j.total > (j.itens || []).length) return;
      movs.push(...(j.itens || []));
    }
  }
  await atualizarLembretes(vivos, CO.comNomes(dados, movs), hoje, Object.keys(planos));
  try { localStorage.setItem(K, String(Date.now())); } catch (_) {}
}
