// Identidade, ajustes e junção dos cofrinhos. Rodar: node testes/cofres/rodar.mjs
import assert from 'node:assert/strict';
import * as C from '../../js/cofres.js';
import { situacao } from '../../js/plano-cofre.js';
const ehConta = n => /\bdia\s*\d/i.test(n);
const m = (data, cofre, valor = 10, direcao = 'guardou') => ({ id: data + cofre, tipo: 'cofre', cofre, direcao, valor, status: 'approved', data: data + 'T10:00:00-03:00' });
const cru = () => ({ outra: 1, saldos: { Dinheiro: { valor: 5, em: '2026-12-01' }, 'cofre:Faculdade - Dia 05': { valor: 100, em: '2026-12-01T10:00:00Z' }, 'cofre:Férias': { valor: 30, em: '2026-12-02T10:00:00Z' } },
  planos_cofre: { ferias: { meta: 1000, valor: 50, dia: 1, ini: '2026-12-28', fim: '2027-03-01', ja: 10 } } });
// Começar: cópia, um id por nome, e "ferias"/"Férias" viram um só
let d = cru(); const itens = [m('2026-11-05', 'Faculdade - Dia 05'), m('2027-01-02', 'FIAP - Dia 05 208,75$'), m('2026-12-30', 'Inner AI - Dia 10 $26,34'), m('2026-12-29', 'Internet Casa -Dia 10 $20,50'), m('2027-01-01', 'Inner AI - Dia 10 $26,34'), m('2027-01-01', 'Internet Casa -Dia 10 $20,50')];
assert.equal(C.comecar(d, [...itens.map(i => i.cofre), 'Férias']), true); assert.equal(C.comecar(d, ['X']), false);
assert.equal(Object.keys(d.cofres).length, 5); assert.deepEqual(Object.keys(d.planos_cofre), ['Férias']); assert.equal(d.saldos.Dinheiro.valor, 5);
// Voltar a cópia devolve tudo, e o que não é cofrinho fica
const v = structuredClone(d); v.saldos['cofre:Férias'].valor = 999; v.saldos.Dinheiro.valor = 7; C.voltarCopia(v);
assert.deepEqual(v.planos_cofre, cru().planos_cofre); assert.equal(v.saldos['cofre:Férias'].valor, 30); assert.equal(v.saldos.Dinheiro.valor, 7); assert.equal(v.cofres, undefined);
// Parecidos: só o que parou antes de o outro começar
const r = C.repetidos(d, itens); assert.equal(r.length, 1);
assert.deepEqual([d.cofres[r[0].fica].nome, d.cofres[r[0].foi].nome], ['FIAP - Dia 05 208,75$', 'Faculdade - Dia 05']);
assert.equal(C.semelhanca('Internet Cel - Dia 29', 'Internet Cel - Dia 29 $13,95'), 1); assert.equal(C.semelhanca('Internet Casa - Dia 10', 'Internet Cel - Dia 29'), 0);
assert.equal(C.semelhanca('Férias Floripa - 19/02 $175', 'Reserva de Férias Floripa'), 1); assert.ok(C.semelhanca('Reserva de Mudança Floripa', 'Férias Floripa') < 0.5);
assert.equal(C.semelhanca('Cartão Airbnb - 24,70$', 'Cartão Airbnb'), 1); assert.ok(C.semelhanca('Dia a Dia', 'Lazer') < 0.3); assert.ok(C.semelhanca('Carro - Dia 5 e 17', 'FIAP - Dia 05') < 0.5);
// Juntar: um id, os dois nomes, o saldo que existia; movimentos dos dois caem no mesmo
const antes = structuredClone(d); C.juntar(d, r[0].fica, r[0].foi, '', '2027-01-02T12:00:00Z');
assert.equal(Object.keys(d.cofres).length, 4); assert.equal(d.saldos['cofre:FIAP - Dia 05 208,75$'].valor, 100); assert.ok(!('cofre:Faculdade - Dia 05' in d.saldos));
assert.deepEqual(C.comNomes(d, itens).slice(0, 2).map(i => i.cofre), ['FIAP - Dia 05 208,75$', 'FIAP - Dia 05 208,75$']); assert.equal(itens[0].cofre, 'Faculdade - Dia 05');
const man = C.comNomes(d, [{ id: 't', tipo: 'gasto', manual: { conta: 'cofre:faculdade - dia 05', destino: '' } }])[0]; assert.equal(man.manual.conta, 'cofre:FIAP - Dia 05 208,75$');
// Desfazer volta igual e não sugere de novo
assert.ok(C.desfazer(d, '2027-01-02T12:00:00Z')); assert.deepEqual(d.cofres, antes.cofres); assert.deepEqual(d.saldos, antes.saldos); assert.equal(C.repetidos(d, itens).length, 0);
// Duas junções no mesmo: só a última desfaz primeiro
const [a, b, c] = Object.keys(d.cofres); C.juntar(d, a, b, '', 'e1'); C.juntar(d, a, c, '', 'e2'); assert.equal(C.desfazer(d, 'e1'), null); assert.ok(C.desfazer(d, 'e2')); assert.ok(C.desfazer(d, 'e1')); assert.deepEqual(d.cofres, antes.cofres);
// Mudar o nome: o movimento com o nome velho continua dele, e conta fixa segue conta fixa
const f = C.idDe(d, 'FIAP - Dia 05 208,75$'); assert.equal(C.mudarNome(d, f, 'Faculdade nova', ehConta), ''); assert.equal(d.cofres[f].conta, true); assert.equal(C.nomeAtual(d, 'fiap - dia 05 208,75$'), 'Faculdade nova');
assert.match(C.mudarNome(d, f, 'férias', ehConta), /Já existe/);
// Nome novo do Mercado Pago não vira cofrinho sozinho: pergunta, com o parecido na frente
const nv = C.desconhecidos(d, [...itens, m('2027-02-01', 'Férias Floripa - 19/02 $175'), m('2027-02-01', 'Zebra')]);
assert.deepEqual(nv.map(x => [x.nome, x.sugestoes.map(i => d.cofres[i].nome)[0]]), [['Férias Floripa - 19/02 $175', 'Férias'], ['Zebra', undefined]]);
// Ajuste: anota de, para, motivo; a meta recalcula pelo saldo e a falta continua
const p = { meta: 1000, valor: 50, dia: 1, ini: '2026-12-28', fim: '2027-02-22', ja: 600 }, g = () => 20, sv = situacao(p, 20, '2027-01-02'); assert.equal(sv.atraso, 30);
d.planos_cofre['Férias'] = p; C.ajustar(d, 'Férias', { de: 620, para: 500, guardado: g, plano: p, hoje: '2027-01-02' });
const q = d.planos_cofre['Férias'], s2 = situacao(q, 20, '2027-01-02'); assert.equal(s2.ja + s2.guardado, 500); assert.equal(s2.atraso, 30); assert.equal(q.valor, Math.ceil((1000 - 480 - 50) / 8 * 100) / 100);
assert.equal(s2.proxima.valor, Math.round((q.valor + 30) * 100) / 100); assert.equal(situacao(q, 520, '2027-02-23').falta, 0);
assert.deepEqual(d.cofres[C.idDe(d, 'Férias')].ajustes.map(x => [x.de, x.para, x.motivo]), [[620, 500, 'faltou']]);
C.ajustar(d, 'Novo', { de: null, para: 0 }); assert.equal(d.saldos['cofre:Novo'].valor, 0); assert.equal(d.cofres[C.idDe(d, 'Novo')].ajustes[0].motivo, 'inicial');
C.ajustar(d, 'Novo', { de: 0, para: 0 }); assert.equal(d.cofres[C.idDe(d, 'Novo')].ajustes.length, 1);
assert.equal(C.motivoProvavel(393, 393.17), 'rendimento'); assert.equal(C.motivoProvavel(50, 49.9), 'correcao'); assert.equal(C.motivoProvavel(100, 150), 'faltou');
{ const e = {}, h = [m('2027-01-01', 'Inner AI - Dia 10'), m('2027-01-02', 'Internet Casa - Dia 10')]; C.comecar(e, h.map(i => i.cofre)); assert.equal(C.repetidos(e, h).length, 0); }   // mesma semana, só o Dia igual: são dois
console.log('cofres: tudo certo');
