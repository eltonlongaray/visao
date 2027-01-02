// Rendimento dos cofrinhos. Rodar: node testes/rendimento/rodar.mjs
process.env.TZ = 'America/Sao_Paulo';
import assert from 'node:assert/strict';
const R = await import('../../js/rendimento.js');
const perto = (a, b, n = 1e-6) => assert.ok(Math.abs(a - b) < n, `${a} ≠ ${b}`), T = s => Date.parse(s);
const cdi = { '2026-12-30': 0.05, '2026-12-31': 0.05, '2027-01-04': 0.05, '2027-01-05': 0.05 };
// Um dia: percentual, teto, prazo e condição
perto(R.rendeNoDia(1000, 0.05, { pct: 115 }, 'x'), 0.575); perto(R.rendeNoDia(6000, 0.05, { pct: 115, teto: 5000 }, 'x'), 2.875 + 0.5);
perto(R.rendeNoDia(1000, 0.05, { pct: 130, ate: '2027-02-11' }, '2027-02-11'), 0.65); perto(R.rendeNoDia(1000, 0.05, { pct: 130, ate: '2027-02-11' }, '2027-02-12'), 0.5);
perto(R.rendeNoDia(1000, 0.05, { pct: 115, condicao: 'x', cumpre: false }, 'x'), 0.5); perto(R.rendeNoDia(1000, 0.05, { pct: 115, condicao: 'x', cumpre: true }, 'x'), 0.575);
assert.equal(R.rendeNoDia(1000, 0.05, { pct: 0 }, 'x'), 0); assert.equal(R.rendeNoDia(-5, 0.05, { pct: 100 }, 'x'), 0); perto(R.rendeNoDia(1000, 0.05, { pct: 80, teto: 500 }, 'x'), 0.4);
// Vários dias: juro sobre juro, só dia útil, depósito do dia só rende no dia útil seguinte, e o dia da conferência não conta
const base = { valor: 1000, em: '2026-12-30T12:00:00-03:00', cdi, regra: () => ({ pct: 100 }), hoje: '2027-01-05' };
const r = R.rendimentos({ ...base, movs: [{ t: T('2026-12-29T10:00:00-03:00'), d: 999 }, { t: T('2027-01-04T23:30:00-03:00'), d: 1000 }] });
assert.deepEqual(r.map(x => x.dia), ['2026-12-31', '2027-01-04', '2027-01-05']); perto(r[0].v, 0.5); perto(r[1].v, 1000.5 * 0.0005); perto(r[2].v, (2000.5 + r[1].v) * 0.0005);
assert.deepEqual(R.rendimentos({ ...base, movs: [], hoje: '2026-12-31' }).map(x => x.dia), ['2026-12-31']); assert.deepEqual(R.rendimentos({ ...base, movs: [], cdi: {} }), []);
assert.equal(R.rendimentos({ ...base, valor: 0, movs: [] }).length, 0);
// Regras: a do cofrinho ganha, mudar vale do dia em diante, no mesmo dia troca, e dá pra voltar pra geral
let g = R.porRegra(null, { pct: 100 }, '2027-01-02'); assert.equal(g[0].desde, ''); g = R.porRegra(g, { pct: 115 }, '2027-01-02'); assert.deepEqual([g.length, g[0].pct, g[0].desde], [1, 115, '']);
g = R.porRegra(g, { pct: 120 }, '2027-01-10'); assert.deepEqual(['2027-01-09', '2027-01-10'].map(d => R.regraDoDia(g, null, d).pct), [115, 120]); g = R.porRegra(g, { pct: 110 }, '2027-01-10'); assert.deepEqual([g.length, R.regraDoDia(g, null, '2027-01-10').pct], [2, 110]);
let c = R.porRegra(null, { pct: 130 }, '2027-01-02'); assert.equal(R.regraDoDia(g, c, '2027-01-02').pct, 130); c = R.porRegra(c, { geral: true }, '2027-01-12'); assert.equal(R.regraDoDia(g, c, '2027-01-12').pct, 110); assert.equal(R.regraDoDia(null, null, '2027-01-12'), null);
// IR: pelo tempo de cada depósito, só sobre o que rendeu
assert.deepEqual([180, 181, 360, 361, 720, 721].map(R.aliquota), [0.225, 0.2, 0.2, 0.175, 0.175, 0.15]);
assert.deepEqual(R.liquido({ saldo: 110, rendeu: 10, movs: [{ t: T('2026-12-01T10:00'), d: 100 }], hoje: '2027-01-02' }), { ir: 2.25, liquido: 107.75 });
assert.deepEqual(R.liquido({ saldo: 210, rendeu: 10, movs: [{ t: T('2024-01-01T10:00'), d: 100 }, { t: T('2026-12-01T10:00'), d: 200 }, { t: T('2026-12-02T10:00'), d: -100 }], hoje: '2027-01-02' }), { ir: 2.25, liquido: 207.75 });
assert.equal(R.liquido({ saldo: 100, rendeu: 0, movs: [], hoje: '2027-01-02' }).liquido, 100);
// O que rendeu sai junto com o resgate
const aj = [{ em: '2026-12-01T10:00:00Z', de: null, para: 100, motivo: 'inicial' }, { em: '2026-12-10T10:00:00Z', de: 104, para: 105, motivo: 'rendimento', rendeu: 4 }];
perto(R.rendeuNoSaldo({ ajustes: aj, movs: [], dias: [{ dia: '2026-12-11', v: 5 }] }), 10); perto(R.rendeuNoSaldo({ ajustes: aj, movs: [{ t: T('2026-12-12T10:00'), d: -55 }], dias: [{ dia: '2026-12-11', v: 5 }] }), 5);
assert.equal(R.rendeuNoSaldo({ ajustes: aj, movs: [{ t: T('2026-12-12T10:00'), d: -110 }], dias: [{ dia: '2026-12-11', v: 5 }] }), 0);
// Banco Central: junta com o que tem guardado, 404 é "sem dia útil", e sem internet usa o guardado
const mem = {}; globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } }; let urls = [], resp;
globalThis.fetch = async u => { urls.push(u); if (!resp) throw new Error('sem internet'); return resp; };
resp = { ok: true, status: 200, json: async () => [{ data: '30/12/2026', valor: '0.050788' }, { data: '31/12/2026', valor: 'x' }] }; let q = await R.lerCdi('2026-12-28', '2027-01-02');
assert.deepEqual(q.serie, { '2026-12-30': 0.050788 }); assert.match(urls[0], /dataInicial=28\/12\/2026&dataFinal=02\/01\/2027/); await R.lerCdi('2026-12-29', '2027-01-02'); assert.equal(urls.length, 1);
const velho = () => { const x = JSON.parse(mem.falcon_cdi); x.em = 0; mem.falcon_cdi = JSON.stringify(x); }; velho(); resp = { ok: false, status: 404 }; q = await R.lerCdi('2026-12-28', '2027-01-03'); assert.ok(!q.erro && q.serie['2026-12-30']);
velho(); resp = null; q = await R.lerCdi('2026-12-28', '2027-01-04'); assert.ok(q.erro && q.serie['2026-12-30']);
console.log('rendimento: tudo certo');
