// Leitura dos prints dos cofrinhos (linhas inventadas). Rodar: node testes/ler-prints/rodar.mjs
import assert from 'node:assert/strict';
import { valorDoTexto, cofrinhosDoPrint, casar } from '../../js/ler-prints.js';
assert.deepEqual(['R$ 393,17', 'R$1.234,56', 'R$ 0', 'R$ 12.345.678,90', 'R$ so', 'R$ 39,7', '115%'].map(valorDoTexto), [393.17, 1234.56, 0, 12345678.9, null, null, null]);
const L = (conf, ...p) => ({ conf, palavras: p.map(x => { const [t, n] = x.split('@'); return { t, x: +n }; }) });
const lidos = cofrinhosDoPrint([L(38, '1047@82', 'GNR@936', '11%@1238'), L(87, '<@124', 'Cofrinhos@577', 'O@1275'), L(83, 'E@106', 'Luz@288', '-@396', 'Dia@434', '20@529', '$21,88@608', 'R$@1160', 'so@1235'), L(94, '115%@287', 'do@408', 'CDI@476'),
  L(81, '&@95', 'Curso@289', 'Al@430', '-@498', 'Dia@536', '10@630', '$26,34@700', 'R$52,83@1159'), L(71, 'Mercado@288', 'R$0@1273'), L(90, 'Praia@289', 'R$1.016,89@1120'), L(90, 'Carro@289', 'R$39@1160'), L(95, 'Novo@289', 'Um@400', 'R$', 'R$7,00@1200')], 1440);
assert.deepEqual(lidos.map(x => [x.nome, x.valor, x.duvida]), [['Luz - Dia 20 $21,88', null, true], ['Curso Al - Dia 10 $26,34', 52.83, false], ['Mercado', 0, false], ['Praia', 1016.89, false], ['Carro', 39, true], ['Novo Um', 7, false]]);
const r = casar([...lidos, { nome: 'Carro', valor: 39.7, duvida: false }], [{ nome: 'Luz - Dia 20 _21,88' }, { nome: 'Curso AI - Dia 10 _26,34' }, { nome: 'Mercado' }, { nome: 'Praia 19/02', nomes: ['Férias', 'Praia 19/02'] }, { nome: 'Carro' }, { nome: 'Outro' }]);
assert.deepEqual(r.achados.map(x => [x.nome, x.valor, x.duvida]), [['Curso AI - Dia 10 _26,34', 52.83, false], ['Mercado', 0, false], ['Praia 19/02', 1016.89, false], ['Carro', 39.7, false]]);
assert.deepEqual([r.semValor, r.sobra], [['Luz - Dia 20 _21,88'], [{ nome: 'Novo Um', valor: 7 }]]);
console.log('ler-prints: tudo certo');
