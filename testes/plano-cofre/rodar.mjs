// Conta do plano do cofrinho. Rodar: node testes/plano-cofre/rodar.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../../js/plano-cofre.js', import.meta.url), 'utf8');
const P = await import('data:text/javascript,' + encodeURIComponent(src));
const p = { valor: 50, dia: 1, ini: '2026-12-28', fim: '2027-04-26' };
const s = (g, h) => P.situacao(p, g, h);
assert.equal(P.datasDoPlano(p).length, 18); assert.equal(s(0, '2026-12-26').total, 900);
assert.deepEqual(s(0, '2026-12-26').proxima, { data: '2026-12-28', valor: 50 });
assert.equal(s(0, '2026-12-28').atraso, 0);                                              // no próprio dia ainda não falhou
assert.deepEqual([s(0, '2026-12-29').atraso, s(0, '2026-12-29').proxima], [50, { data: '2027-01-04', valor: 100 }]);   // falhou 1
assert.deepEqual([s(0, '2027-01-05').atraso, s(0, '2027-01-05').proxima.valor], [100, 150]);                           // falhou 2
assert.equal(s(50, '2026-12-30').atraso, 0);                                             // guardou na quarta
assert.deepEqual([s(30, '2026-12-29').atraso, s(30, '2026-12-29').proxima.valor], [20, 70]);                           // guardou parte
assert.deepEqual(s(100, '2027-01-04').proxima, { data: '2027-01-11', valor: 50 });       // compensou
assert.deepEqual(s(120, '2026-12-28').proxima, { data: '2027-01-11', valor: 30 });       // adiantou
assert.deepEqual([s(900, '2027-04-27').falta, s(850, '2027-04-27').falta, s(850, '2027-04-27').proxima], [0, 50, null]);
const mv = (data, valor, direcao = 'guardou', cofre = 'ipva ', status = 'approved') => ({ tipo: 'cofre', data, valor, direcao, cofre, status });
assert.equal(P.guardadoNoCofre([mv('2026-12-21T10:00', 99), mv('2026-12-28T10:00', 50), mv('2026-12-29T10:00', 10, 'resgatou'), mv('2026-12-29T10:00', 5, 'guardou', 'Outro'), mv('2026-12-29T10:00', 7, 'guardou', 'IPVA', 'rejected')], 'IPVA', p.ini), 40);
const T = (day, title, done = false) => ({ id: day + title, day, title, description: '', done });
const l = P.textosDosLembretes([T('2027-01-04', 'Separar R$ 50 pro cofrinho IPVA'), T('2027-01-11', 'Separar R$ 50 pro cofrinho IPVA'), T('2027-01-04', 'Separar R$ 50 pro cofrinho Floripa'), T('2027-01-04', 'Separar roupa'), T('2027-01-18', 'Separar R$ 50 pro cofrinho IPVA', true)], 'IPVA', p, s(0, '2026-12-29'), '2026-12-29');
assert.deepEqual(l.map(x => x.title), ['Separar R$ 100 pro cofrinho IPVA', 'Separar R$ 50 pro cofrinho IPVA']);
assert.match(l[0].desc, /2 de 18 \(total R\$ 900\) · R\$ 50 de hoje \+ R\$ 50 que faltou antes/);
// Meta: 1.000 com 200 já guardados, em 3 semanas = 266,67 (última menor, fecha certo)
const base = { meta: 1000, ja: 200, dia: 1, ini: '2026-12-26', fim: '2027-01-11' }, v = P.porSemana(1000, 200, base), m = { ...base, valor: v };
assert.equal(v, 266.67); assert.equal(P.porSemana(150, 0, base), 50);
const sm = P.situacao(m, 0, '2026-12-26');
assert.deepEqual([sm.total, sm.daSemana('2026-12-28'), sm.daSemana('2027-01-11')], [800, 266.67, 266.66]);
assert.deepEqual(P.situacao(m, 266.67, '2027-01-05').proxima, { data: '2027-01-11', valor: 533.33 });
assert.equal(P.situacao(m, 800, '2027-01-05').falta, 0);
console.log('plano-cofre: tudo certo');
