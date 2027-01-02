// ─── ÍNDICE ──────────────────────────────────────────────────
// (02/01/2027, Élton) Identidade do cofrinho: cada um tem um id fixo, e o nome é só um apelido que pode mudar.
// Antes o Falcon reconhecia pelo nome: mudou no Mercado Pago, nascia um repetido e o saldo antigo parava.
// Tudo aqui é conta pura, em cima de fin_raiox.dados (testes/cofres). Nada apaga transação.
//   cofres = { [id]: { nome, nomes: [todos os que já teve], apelido?, conta?, conferido?, rende?, ajustes: [{ em, de, para, motivo, rendeu? }] } }
//   saldos['cofre:'+nome], planos_cofre, cofres_metas, cofres_sem_meta e cofres_ocultos continuam pelo nome ATUAL
//   cofres_copia = { em, dados }: como tudo estava antes da identidade (pra poder voltar)
//   cofres_juntados = [{ em, fica, foi, antes }]: cada junção guarda os dois como eram (pra desfazer)
// BLOCO 1 — NOMES (de um nome qualquer pro cofrinho dele)
// BLOCO 2 — CADASTRO (primeira vez, cofrinho novo, mudar o nome)
// BLOCO 3 — SALDO E AJUSTES
// BLOCO 4 — JUNTAR E DESFAZER
// BLOCO 5 — PARECIDOS (sugestões de "é o mesmo?")
// ─────────────────────────────────────────────────────────────
import { normal, editarPlano } from './plano-cofre.js';

const cent = n => Math.round((Number(n) || 0) * 100) / 100;
const copia = x => x === undefined ? undefined : JSON.parse(JSON.stringify(x));
const PRE = 'cofre:';
const LISTAS = ['planos_cofre', 'cofres_metas', 'cofres_sem_meta', 'cofres_ocultos'];

// === BLOCO 1: NOMES ===
export const cofres = d => d?.cofres || {};
export const idDe = (d, nome) => { const n = normal(nome); return Object.keys(cofres(d)).find(id => [cofres(d)[id].nome, ...(cofres(d)[id].nomes || [])].some(x => normal(x) === n)) || ''; };
export const nomeAtual = (d, nome) => cofres(d)[idDe(d, nome)]?.nome || nome;
// Troca o nome antigo pelo atual em cada movimento, sem mexer no original (o nome que veio fica em cofreVeio)
export function comNomes(d, itens) {
  const mapa = new Map();
  for (const c of Object.values(cofres(d))) for (const n of [c.nome, ...(c.nomes || [])]) mapa.set(normal(n), c.nome);
  if (!mapa.size) return itens;
  const tr = n => mapa.get(normal(n)) ?? n, conta = c => String(c || '').startsWith(PRE) ? PRE + tr(c.slice(6)) : c;
  return itens.map(i => {
    const nc = i.cofre ? tr(i.cofre) : i.cofre, t = i.manual, a = t && conta(t.conta), b = t && conta(t.destino);
    if (nc === i.cofre && (!t || (a === t.conta && b === t.destino))) return i;
    return { ...i, ...(i.cofre ? { cofre: nc, cofreVeio: i.cofre } : {}), ...(t ? { manual: { ...t, conta: a, destino: b } } : {}) };
  });
}

// === BLOCO 2: CADASTRO ===
const _novoId = d => { let id; do id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); while (cofres(d)[id]); return id; };
export function registrar(d, nome) {
  const achou = idDe(d, nome); if (achou) return achou;
  const id = _novoId(d); d.cofres = { ...cofres(d), [id]: { nome: String(nome).trim(), nomes: [String(nome).trim()], ajustes: [] } };
  return id;
}
// Deixa tudo guardado no nome atual de cada cofrinho (nome velho ou com acento diferente vira um só)
function _arrumarNomes(d) {
  for (const l of LISTAS) {
    const novo = {}; for (const [n, v] of Object.entries(d[l] || {})) { const a = nomeAtual(d, n); if (!(a in novo) || n === a) novo[a] = v; }
    if (d[l]) d[l] = novo;
  }
  if (d.saldos) {
    const s = {};
    for (const [c, v] of Object.entries(d.saldos)) { const a = c.startsWith(PRE) ? PRE + nomeAtual(d, c.slice(6)) : c; if (!s[a] || String(v.em) > String(s[a].em)) s[a] = v; }
    d.saldos = s;
  }
}
const _soCofres = d => ({ ...Object.fromEntries(LISTAS.map(l => [l, copia(d[l] || {})])), saldos: copia(Object.fromEntries(Object.entries(d.saldos || {}).filter(([c]) => c.startsWith(PRE)))) });
// Primeira vez: guarda a cópia e dá um id pra cada nome que já existe. nomes = os que aparecem nos movimentos
export function comecar(d, nomes, agora = new Date().toISOString()) {
  if (d.cofres) return false;
  d.cofres_copia ||= { em: agora, dados: _soCofres(d) };
  d.cofres = {};
  const guardados = [...LISTAS.flatMap(l => Object.keys(d[l] || {})), ...Object.keys(d.saldos || {}).filter(c => c.startsWith(PRE)).map(c => c.slice(6))];
  for (const n of [...nomes, ...guardados]) if (String(n || '').trim()) registrar(d, n);
  _arrumarNomes(d);
  return true;
}
// Volta os cofrinhos pra como estavam antes (saldos, metas e repetidos). Transações não entram: nunca mudaram.
export function voltarCopia(d) {
  const c = d.cofres_copia?.dados; if (!c) return false;
  for (const l of LISTAS) d[l] = copia(c[l]);
  d.saldos = { ...Object.fromEntries(Object.entries(d.saldos || {}).filter(([k]) => !k.startsWith(PRE))), ...copia(c.saldos) };
  delete d.cofres; delete d.cofres_juntados; delete d.cofres_diferentes; d.cofres_voltou = true;   // não mexe de novo nas metas
  return true;
}
// ehConta = a regra do nome ("Dia 10"). Mudar o apelido não muda o tipo do cofrinho.
export function mudarNome(d, id, novo, ehConta) {
  const c = cofres(d)[id]; novo = String(novo || '').replace(/\s+/g, ' ').trim();
  if (!c || !novo) return 'Diga o nome do cofrinho';
  const dono = idDe(d, novo); if (dono && dono !== id) return 'Já existe um cofrinho com esse nome. Se é o mesmo, use Juntar com outro.';
  const tipo = c.conta ?? ehConta(c.nome);
  c.nomes = [...new Set([...(c.nomes || []), c.nome, novo])]; c.nome = novo; c.apelido = true;
  if (tipo !== ehConta(novo)) c.conta = tipo; else delete c.conta;
  _arrumarNomes(d);
  return '';
}

// === BLOCO 3: SALDO E AJUSTES ===
// O saldo é sempre: último valor informado + o que entrou − o que saiu depois. Informar de novo nunca troca em
// silêncio: fica anotado quanto o Falcon achava (de), quanto era (para), o dia e o motivo.
export const MOTIVOS = { rendimento: 'Rendimento', faltou: 'Movimento que faltou', correcao: 'Correção' };
// Diferença grande não é rendimento: provavelmente faltou registrar algum movimento
export const ehGrande = (de, para) => de !== null && Math.abs(cent(para - de)) > Math.max(2, Math.abs(de) * 0.02);
export const motivoProvavel = (de, para) => ehGrande(de, para) ? 'faltou' : cent(para - de) > 0 ? 'rendimento' : 'correcao';
// de = o que o Falcon mostrava (null = não informado) · guardado = data → quanto entrou desde ela · plano = o real (com o saldo)
export function ajustar(d, nome, { de, para, motivo, rendeu = 0, guardado, plano, hoje, agora = new Date().toISOString(), conferiu = true }) {
  const id = registrar(d, nome), c = d.cofres[id], k = PRE + c.nome, mudou = de === null || para === null || Math.abs(cent(para - de)) > 0.005;
  d.saldos = { ...(d.saldos || {}) };
  if (para === null) delete d.saldos[k]; else d.saldos[k] = { valor: cent(para), em: agora };
  // rendeu = o rendimento estimado que já estava no saldo desde a última conferência: fica anotado junto
  const re = rendeu >= 0.005 ? { rendeu: cent(rendeu) } : {};
  if (mudou || re.rendeu) c.ajustes = [...(c.ajustes || []), { em: agora, de: de === null ? null : cent(de), para: para === null ? null : cent(para), motivo: para === null ? 'parou' : de === null ? 'inicial' : !mudou ? 'conferiu' : motivo || motivoProvavel(de, para), ...re }].slice(-200);
  if (conferiu && para !== null) c.conferido = agora;
  // O valor da semana sai do saldo: mudou o saldo, divide de novo o que falta. A falta até aqui continua.
  if (mudou && para !== null && plano && guardado) {
    const alvo = plano.meta || 0;
    if (alvo) d.planos_cofre = { ...(d.planos_cofre || {}), [c.nome]: editarPlano(plano, { meta: alvo, tem: cent(para), dia: plano.dia, ini: plano.ini, fim: plano.fim, lembrar: plano.lembrar }, guardado, hoje) };
  }
  return id;
}

// === BLOCO 4: JUNTAR E DESFAZER ===
function _estado(d, id) {
  const c = cofres(d)[id], o = { c: copia(c), saldo: copia(d.saldos?.[PRE + c.nome]) };
  for (const l of LISTAS) o[l] = copia(d[l]?.[c.nome]);
  return o;
}
function _tirar(d, id) { const n = cofres(d)[id]?.nome; if (d.saldos) delete d.saldos[PRE + n]; for (const l of LISTAS) if (d[l]) delete d[l][n]; delete d.cofres[id]; }
function _por(d, id, e) {
  d.cofres[id] = copia(e.c); d.saldos ||= {};
  if (e.saldo) d.saldos[PRE + e.c.nome] = copia(e.saldo);
  for (const l of LISTAS) if (e[l] !== undefined) (d[l] ||= {})[e.c.nome] = copia(e[l]);
}
// fica = o cofrinho que continua (mantém o id) · foi = o que entra nele · nome = como vai se chamar
export function juntar(d, fica, foi, nome, agora = new Date().toISOString()) {
  const a = cofres(d)[fica], b = cofres(d)[foi]; if (!a || !b || fica === foi) return false;
  const ea = _estado(d, fica), eb = _estado(d, foi);
  _tirar(d, fica); _tirar(d, foi);
  const novo = nome || ea.c.nome, e = copia(ea);
  e.c = { ...ea.c, nome: novo, nomes: [...new Set([...(ea.c.nomes || []), ea.c.nome, ...(eb.c.nomes || []), eb.c.nome])],
    ajustes: [...(ea.c.ajustes || []), ...(eb.c.ajustes || [])].sort((x, y) => x.em.localeCompare(y.em)) };
  delete e.c.conta; const dono = novo === eb.c.nome ? eb.c : ea.c; if (dono.conta !== undefined) e.c.conta = dono.conta; if (eb.c.apelido) e.c.apelido = true; if (!e.c.valorConta && eb.c.valorConta) e.c.valorConta = eb.c.valorConta; if (!e.c.rende && eb.c.rende) e.c.rende = copia(eb.c.rende);
  // Saldo: vale o que foi informado por último. Meta: a de quem fica; se não tem, a do outro.
  e.saldo = [ea.saldo, eb.saldo].filter(Boolean).sort((x, y) => String(y.em).localeCompare(String(x.em)))[0];
  const m = ea.planos_cofre || ea.cofres_metas ? ea : eb;
  e.planos_cofre = m.planos_cofre; e.cofres_metas = m.cofres_metas; e.cofres_ocultos = undefined;
  e.cofres_sem_meta = m.planos_cofre || m.cofres_metas ? undefined : ea.cofres_sem_meta ?? eb.cofres_sem_meta;
  _por(d, fica, e);
  d.cofres_juntados = [...(d.cofres_juntados || []), { em: agora, fica, foi, antes: { fica: ea, foi: eb } }].slice(-20);
  return true;
}
// Só dá pra desfazer do mais novo pro mais antigo quando o mesmo cofrinho entrou em mais de uma junção
export const podeDesfazer = (d, x) => { const l = d.cofres_juntados || [], k = l.indexOf(x); return k >= 0 && !!cofres(d)[x.fica] && !l.slice(k + 1).some(y => [y.fica, y.foi].includes(x.fica)); };
export function desfazer(d, em) {
  const x = (d.cofres_juntados || []).find(y => y.em === em); if (!x || !podeDesfazer(d, x)) return null;
  const agora = cofres(d)[x.fica].nome; _tirar(d, x.fica);
  _por(d, x.fica, x.antes.fica); _por(d, x.foi, x.antes.foi);
  d.cofres_juntados = d.cofres_juntados.filter(y => y !== x);
  diferentes(d, x.fica, x.foi);   // desfez: não sugere os mesmos dois de novo
  return [agora, x.antes.fica.c.nome, x.antes.foi.c.nome];
}
const _par = (a, b) => [a, b].sort().join('|');
export function diferentes(d, a, b) { d.cofres_diferentes = [...new Set([...(d.cofres_diferentes || []), _par(a, b)])].slice(-200); }

// === BLOCO 5: PARECIDOS ===
const _VAZIAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'o', 'a', 'pra', 'para', 'dia', 'reserva', 'cofrinho', 'cofre', 'conta']);
export function pedacos(nome) {
  let s = ' ' + normal(nome) + ' ';
  const dia = s.match(/\bdia\s*(\d{1,2}(?:\s*e\s*\d{1,2})*)/), dias = dia ? dia[1].match(/\d+/g).map(Number).join('-') : '';
  s = s.replace(/\bdia\s*\d{1,2}(\s*e\s*\d{1,2})*/g, ' ').replace(/\d{1,2}\/\d{1,2}(\/\d{2,4})?/g, ' ').replace(/(r\$|[$_])?\s*\d+([.,]\d+)*\s*\$?/g, ' ');
  const todas = s.split(/[^a-z0-9]+/).filter(Boolean), p = todas.filter(x => !_VAZIAS.has(x));
  return { dias, palavras: p.length ? p : todas };
}
// 0 a 1. Mesmas palavras = o mesmo; só o mesmo "Dia" = talvez (Faculdade - Dia 05 e FIAP - Dia 05)
export function semelhanca(a, b) {
  const x = pedacos(a), y = pedacos(b); if (x.dias && y.dias && x.dias !== y.dias) return 0;
  const B = new Set(y.palavras), igual = new Set(x.palavras.filter(p => B.has(p))).size, t = igual / (Math.min(new Set(x.palavras).size, B.size) || 1);
  return t >= 0.99 ? 1 : x.dias && x.dias === y.dias ? 0.5 + t * 0.3 : t * 0.6;
}
// Quando cada nome teve movimento no Mercado Pago: [primeiro, último]
export function periodos(itens) {
  const o = {};
  for (const i of itens) { if (i.manual || i.tipo !== 'cofre' || !i.cofre) continue; const k = normal(i.cofreVeio || i.cofre), t = Date.parse(i.data) || 0; const p = o[k] ||= [t, t]; p[0] = Math.min(p[0], t); p[1] = Math.max(p[1], t); }
  return o;
}
// Dois nomes usados na mesma época no Mercado Pago são dois cofrinhos, não um renomeado
const _mesmaEpoca = (p, q) => !!p && !!q && p[0] <= q[1] && q[0] <= p[1];
const _epoca = (per, c) => { const l = [c.nome, ...(c.nomes || [])].map(n => per[normal(n)]).filter(Boolean); return l.length ? [Math.min(...l.map(x => x[0])), Math.max(...l.map(x => x[1]))] : null; };
// Fica o que teve movimento por último no Mercado Pago (é o nome que vale hoje lá)
export const quemFica = (d, per, a, b) => (_epoca(per, cofres(d)[b])?.[1] || 0) > (_epoca(per, cofres(d)[a])?.[1] || 0) ? [b, a] : [a, b];
// Pares que podem ser o mesmo: [{ fica, foi, nome }]. 
export function repetidos(d, itens, fora = () => false) {
  const per = periodos(itens), ids = Object.keys(cofres(d)).filter(id => !fora(cofres(d)[id].nome)), nao = new Set(d.cofres_diferentes || []), out = [], usados = new Set();
  const pares = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const a = cofres(d)[ids[i]], b = cofres(d)[ids[j]], s = semelhanca(a.nome, b.nome), pa = _epoca(per, a), pb = _epoca(per, b);
    // Só o "Dia" igual é pista fraca: não vale se os dois mexeram na mesma época ou na mesma semana, nem se nenhum veio do Mercado Pago
    if (s < 0.5 || nao.has(_par(ids[i], ids[j])) || _mesmaEpoca(pa, pb) || (s < 1 && (!pa && !pb || pa && pb && Math.abs(pa[1] - pb[1]) < 7 * 864e5))) continue;
    const [fica, foi] = quemFica(d, per, ids[i], ids[j]);
    pares.push({ fica, foi, s });
  }
  for (const p of pares.sort((x, y) => y.s - x.s)) { if (usados.has(p.fica) || usados.has(p.foi)) continue; usados.add(p.fica); usados.add(p.foi); out.push(p); }
  return out;
}
// Nome que o Mercado Pago mandou e ninguém conhece: [{ nome, sugestoes: [ids do mais parecido pro menos] }]
export function desconhecidos(d, itens) {
  if (!d?.cofres) return [];
  const per = periodos(itens), vistos = new Map();
  for (const i of itens) if (!i.manual && i.tipo === 'cofre' && i.cofre && !idDe(d, i.cofre)) vistos.set(normal(i.cofre), i.cofre);
  return [...vistos.values()].map(nome => ({ nome, sugestoes: Object.entries(cofres(d))
    .map(([id, c]) => ({ id, s: _mesmaEpoca(per[normal(nome)], _epoca(per, c)) ? 0 : semelhanca(nome, c.nome) })).filter(x => x.s >= 0.3).sort((a, b) => b.s - a.s).map(x => x.id).slice(0, 3) }));
}
