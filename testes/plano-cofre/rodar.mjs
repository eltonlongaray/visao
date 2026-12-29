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
// (29/12) Editar não reinicia. Exemplo: 116,77 no cofre, 66,61 guardado na semana, meta de 175 por semana
const H = '2026-12-29', G = { '2026-12-28': 66.61 }, g = d => Object.entries(G).reduce((a, [k, v]) => a + (k >= d ? v : 0), 0);
const reiniciado = { meta: 116.77 + 175 * 8, ja: 116.77, dia: 1, ini: H, fim: '2027-02-22', valor: 175, lembrar: true };
assert.equal(P.situacao(reiniciado, g(H), H).atraso, 0);                                    // o defeito: "Em dia"
const novo = { ...reiniciado, tem: 116.77 }, certo = P.editarPlano(reiniciado, { ...novo, ini: '2026-12-28' }, g, H);
const sc = P.situacao(certo, g(certo.ini), H);
assert.deepEqual([certo.valor, certo.ja, sc.atraso, sc.proxima], [175, 50.16, 108.39, { data: '2027-01-04', valor: 283.39 }]);
assert.deepEqual(P.editarPlano(certo, { ...certo, tem: 116.77, lembrar: false }, g, H), { ...certo, lembrar: false });   // salvar sem mudar
const maior = P.editarPlano(certo, { ...certo, tem: 116.77, meta: certo.meta + 400 }, g, H), sM = P.situacao(maior, g(maior.ini), H);
assert.deepEqual([maior.ini, maior.ja, sM.atraso], ['2026-12-28', 50.16, 108.39]);          // meta nova: o que faltou continua igual
assert.ok(maior.valor > 175 && Math.abs(sM.proxima.valor - maior.valor - 108.39) < 0.011);
const tot = sM.datas.reduce((a, d) => a + sM.daSemana(d), 0) + sM.devia; assert.ok(Math.abs(tot - sM.total) < 0.011);   // fecha a meta
const duas = P.editarPlano(maior, { ...maior, tem: 116.77, fim: '2027-03-29' }, g, H), s2 = P.situacao(duas, g(duas.ini), H);
assert.deepEqual([s2.atraso, s2.antes, duas.valor < maior.valor], [108.39, 1, true]);       // editar duas vezes
const sexta = P.editarPlano({ ...certo, ini: '2026-12-29' }, { ...certo, ini: '2026-12-29', dia: 5, tem: 100, meta: certo.meta }, () => 0, '2027-01-02');
assert.equal(P.situacao(sexta, 0, '2027-01-02').atraso, 0);                                 // trocar o dia não cria falta
const venceu = P.editarPlano(certo, { ...certo, tem: 116.77, fim: '2027-06-28' }, g, '2027-03-02');
assert.equal(P.situacao(venceu, 66.61, '2027-03-02').atraso, 0);                            // prazo acabou e escolheu outro
// (29/12) Depósito parcial na semana em que a meta foi criada ou reiniciada: avisa sozinho
const real = (p, dep, h = H) => { const gd = d => Object.entries(dep).reduce((a, [k, v]) => a + (k >= d ? v : 0), 0), r = P.comecoReal(p, gd); return [r, P.situacao(r, gd(r.ini), h)]; };
for (const [dia, ja] of [['2026-12-28', 116.77], ['2026-12-29', 50.16]]) {                  // guardou antes ou no dia em que editou
  const [r, x] = real({ ...reiniciado, ja }, { [dia]: 66.61 });
  assert.deepEqual([r.ini, r.ja, x.atraso, x.proxima], ['2026-12-28', 50.16, 108.39, { data: '2027-01-04', valor: 283.39 }]);
}
assert.equal(real(reiniciado, {})[0], reiniciado);                                          // nada na semana: começa na próxima
assert.equal(real(reiniciado, { '2026-12-26': 66.61 })[0], reiniciado);                     // só na semana passada: idem
assert.equal(real(reiniciado, { '2026-12-28': 175 })[1].atraso, 0);                         // guardou tudo: em dia
assert.equal(real({ ...reiniciado, dia: 5 }, { '2026-12-28': 66.61 })[1].atraso, 0);        // o dia de guardar ainda não chegou
assert.equal(real({ ...reiniciado, ini: '2027-01-01' }, { '2026-12-29': 66.61 }, '2027-01-02')[0].ini, '2026-12-28');   // virada do ano
const antigo = { ...reiniciado, ini: '2026-12-26' }; assert.equal(real(antigo, { '2026-12-26': 10 })[0], antigo);
// Hora do Mercado Pago (-04:00): 23:30 de domingo lá é 00:30 de segunda aqui
if (new Date('2026-12-28T12:00:00Z').getTimezoneOffset() === 180) assert.equal(P.guardadoNoCofre([mv('2026-12-27T23:30:00.000-04:00', 66.61)], 'IPVA', '2026-12-28'), 66.61);
// Lembrete com o nome antigo do cofrinho
const cheio = 'Férias Floripa - 19/02 _175', lem = (...nomes) => P.textosDosLembretes([T('2027-01-04', 'Separar R$ 175 pro cofrinho Férias Floripa')], cheio, certo, sc, H, nomes).map(x => x.title);
assert.deepEqual(lem(cheio, 'Reserva de Férias Floripa'), ['Separar R$ 283,39 pro cofrinho ' + cheio]);
assert.deepEqual(lem(cheio, 'Férias Floripa'), []);                                         // existe outro com esse nome: não mexe
console.log('plano-cofre: tudo certo');
