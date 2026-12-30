// Contas do mentor do treino. Rodar: node testes/mentor-treino/rodar.mjs
import assert from 'node:assert/strict';
import { analisar } from '../../js/mentor-treino.js';
const M = (dia, musculos, exercicios = []) => ({ dia, treino: { modalidades: ['musculacao'], musculos, exercicios } });
const ficha = { 1: { musculos: ['peito', 'triceps'] }, 2: { musculos: ['costas'] }, 4: { musculos: ['quadriceps'] } };
const desde = { 1: '2027-01-01', 2: '2027-01-01', 4: '2027-01-01' };
const A = (hoje, treinos = [], mais = {}) => analisar({ treinos, ficha, desde, faltas: [], hoje, ...mais });
const f = (a) => a.faltou.map(x => [x.dow, x.musculos.join('+'), x.inteiro, x.encaixe]);
// 04/01/2027 = segunda
assert.deepEqual(f(A('2027-01-06')), [[1, 'peito+triceps', true, 3], [2, 'costas', true, 5]]);          // quarta: nada feito
assert.deepEqual(f(A('2027-01-05', [M('2027-01-04', ['peito', 'triceps'])])), []);                      // hoje ainda não falhou
assert.deepEqual(f(A('2027-01-06', [M('2027-01-04', ['peito']), M('2027-01-05', ['costas'])])), [[1, 'triceps', false, 3]]);
assert.deepEqual(f(A('2027-01-07', [M('2027-01-06', ['peito', 'triceps', 'costas'])])), []);            // treinou noutro dia: conta
assert.deepEqual(f(A('2027-01-10', [M('2027-01-10', ['costas'])])), [[1, 'peito+triceps', true, null], [4, 'quadriceps', true, null]]);   // domingo já treinado: sem dia livre
const seg = A('2027-01-11', [M('2027-01-04', ['peito', 'triceps']), M('2027-01-05', ['costas'])]);      // segunda fecha a semana passada
assert.equal(seg.passada, true); assert.deepEqual(f(seg), [[4, 'quadriceps', true, null]]); assert.deepEqual([seg.feitos, seg.naFicha], [2, 3]);
assert.deepEqual(f(A('2027-01-06', [], { desde: { ...desde, 1: '2027-01-05', 2: '2027-01-06' } })), []);   // ficha montada depois do dia
assert.deepEqual(f(analisar({ treinos: [], ficha: { 1: ficha[1] }, desde: {}, faltas: [], hoje: '2026-12-30' })), []);   // ficha antiga, sem data
// músculo 2x na ficha, feito 1x: falta uma
assert.deepEqual(f(A('2027-01-06', [M('2027-01-05', ['costas'])], { ficha: { 1: { musculos: ['costas'] }, 2: { musculos: ['costas'] } } })), [[1, 'costas', true, 3]]);
// outra modalidade não conta como musculação
assert.equal(A('2027-01-06', [{ dia: '2027-01-04', treino: { modalidade: 'luta' } }]).registros, 0);

const ex = (kg, r, o = {}) => [{ m: 'peito', nome: 'Supino reto', s: 4, r, kg, ...o }];
const serie = (n, kg, r, passo = 7) => Array.from({ length: n }, (_, i) => { const d = new Date(2027, 2, 1 + i * passo, 12); return M(`2027-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, ['peito'], ex(typeof kg === 'function' ? kg(i) : kg, typeof r === 'function' ? r(i) : r)); });
const c = (t, hoje) => A(hoje, t).cargas.map(x => [x.kg, x.r, x.dias]);
assert.deepEqual(c(serie(5, 40, 10), '2027-03-30'), [[40, 10, 28]]);
assert.deepEqual(c(serie(4, 40, 10), '2027-03-23'), []);                         // só 3 semanas
assert.deepEqual(c(serie(3, 40, 10, 20), '2027-04-11'), []);                     // poucos treinos
assert.deepEqual(c(serie(5, 40, i => 8 + i), '2027-03-30'), []);                 // repetições subindo
assert.deepEqual(c(serie(8, i => i < 3 ? 35 : 40, 10), '2027-04-20'), [[40, 10, 28]]);   // conta desde que subiu
assert.deepEqual(c(serie(5, 40, 10), '2027-04-20'), []);                         // parou de fazer
assert.equal(A('2027-01-06', [], { faltas: [{ em: '2027-01-02T12:00:00Z', motivo: 'saude' }] }).dor, true);
assert.equal(A('2027-01-30', [], { faltas: [{ em: '2027-01-02T12:00:00Z', motivo: 'saude' }, { em: '2027-01-29T12:00:00Z', motivo: 'rotina' }] }).dor, false);
console.log('mentor do treino: tudo certo');
