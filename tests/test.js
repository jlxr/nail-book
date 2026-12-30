// Run: node tests/test.js   (made-up names only; never put real client data here)
'use strict';
var assert = require('assert');
var P = require('../parse.js');
var M = require('../model.js');
var DEC30 = new Date(2026, 11, 30);
var n = 0;
function t(name, fn) { fn(); n++; }
function p(line, today) { return P.parseLine(line, today || DEC30); }

t('booking with time', function () {
  var v = p('ava nails jan 12 6pm');
  assert.deepStrictEqual(v, { name: 'Ava', svc: 'nails', date: '2027-01-12', time: '6pm', amt: null, paid: null });
});
t('done visit with amount', function () {
  var v = p('bella nails dec 11 105');
  assert.strictEqual(v.date, '2026-12-11'); assert.strictEqual(v.amt, 105); assert.strictEqual(v.time, null);
});
t('time range', function () { assert.strictEqual(p('cara nails dec 15 3-5pm').time, '3-5pm'); });
t('time range and amount', function () { var v = p('dani nails dec 15 3-5pm 120'); assert.strictEqual(v.time, '3-5pm'); assert.strictEqual(v.amt, 120); });
t('no amount or time', function () { var v = p('elle nails nov 11'); assert.strictEqual(v.amt, null); assert.strictEqual(v.time, null); assert.strictEqual(v.date, '2026-11-11'); });
t('two-word service, $ and paid word', function () { var v = p('faye gel fill dec 2 $85 paid'); assert.strictEqual(v.svc, 'gel fill'); assert.strictEqual(v.amt, 85); assert.strictEqual(v.paid, true); });
t('markdown ticks', function () { assert.strictEqual(p('- [x] gia nails dec 3 90').paid, true); assert.strictEqual(p('- [ ] gia nails dec 3 90').paid, false); });
t('symbol ticks', function () { assert.strictEqual(p('\u2713 hana nails dec 4 90').paid, true); assert.strictEqual(p('\u25CB hana nails dec 4 90').paid, false); assert.strictEqual(p('\u2022 hana nails dec 4 90').paid, null); });
t('two-word name', function () { assert.strictEqual(p('mary ann nails jan 5 6pm').name, 'Mary Ann'); });
t('no service word', function () { var v = p('ivy dec 9 80'); assert.strictEqual(v.name, 'Ivy'); assert.strictEqual(v.svc, ''); });
t('bad date', function () { assert.strictEqual(p('ivy nails feb 30'), null); });
t('nonsense', function () { assert.strictEqual(p('hello world'), null); assert.strictEqual(p(''), null); assert.strictEqual(p('nails dec 11'), null); });
t('bare small number is a time', function () { var v = p('jade nails jan 12 6'); assert.strictEqual(v.time, '6'); assert.strictEqual(v.amt, null); });
t('capital letters and punctuation', function () { var v = p('Kim Nails Dec 11, 105'); assert.strictEqual(v.name, 'Kim'); assert.strictEqual(v.amt, 105); });
t('ordinal and long month', function () { assert.strictEqual(p('lena nails december 3rd 70').date, '2026-12-03'); assert.strictEqual(p('lena nails sept 3 70').date, '2026-09-03'); });
t('year picks nearest', function () { assert.strictEqual(p('mia nails dec 28 100', new Date(2027, 0, 5)).date, '2026-12-28'); assert.strictEqual(p('mia nails jan 3 100', new Date(2026, 10, 20)).date, '2027-01-03'); });
t('format round trip', function () {
  ['kim nails dec 11 105', 'ava nails jan 12 6pm', 'dani nails dec 15 3-5pm 120', 'mary ann gel fill jan 5'].forEach(function (line) {
    var v = p(line); assert.deepStrictEqual(p(P.formatLine(v)), v, line);
  });
});

function mk(line, paid, id) { var v = p(line); v.paid = paid; v.id = id; v.created = id; return v; }
var sample = [
  mk('ava nails jan 12 6pm', false, 1), mk('bella nails jan 5 11am', false, 2),
  mk('cara nails dec 28 120', false, 3), mk('dani nails dec 23', false, 4),
  mk('elle nails dec 27 105', true, 5), mk('faye nails dec 4 70', true, 6),
  mk('gia nails nov 26 175', true, 7), mk('hana nails nov 19 95', true, 8),
  mk('ivy nails dec 30 2pm', false, 9)
];
t('view groups and totals', function () {
  var v = M.buildView(sample, DEC30);
  assert.deepStrictEqual(v.owes.map(function (x) { return x.id; }), [3, 4]);
  assert.deepStrictEqual(v.upcoming.map(function (x) { return x.id; }), [9, 2, 1]);
  assert.strictEqual(v.owedTotal, 120); assert.strictEqual(v.owedCount, 2); assert.strictEqual(v.owedNoAmount, 1);
  assert.strictEqual(v.monthTotal, 175); assert.strictEqual(v.monthCount, 2);
  assert.deepStrictEqual(v.paidGroups.map(function (g) { return [g.key, g.total]; }), [['2026-12', 175], ['2026-11', 270]]);
});
t('other month total', function () { var v = M.buildView(sample, DEC30, '2026-11'); assert.strictEqual(v.monthTotal, 270); });
t('shift month', function () { assert.strictEqual(M.shiftMonth('2026-12', 1), '2027-01'); assert.strictEqual(M.shiftMonth('2026-01', -1), '2025-12'); });
t('same visit', function () { assert.ok(M.sameVisit(p('Ava nails jan 12 6pm'), p('ava nails jan 12 6pm'))); assert.ok(!M.sameVisit(p('ava nails jan 12 6pm'), p('ava nails jan 12 7pm'))); });
t('backup checks', function () {
  assert.strictEqual(M.readBackup({ app: 'other', visits: [] }), null);
  assert.strictEqual(M.readBackup(null), null);
  var r = M.readBackup({ app: 'nail-book', visits: sample.concat([{ name: 'x' }, { name: 'y', date: 'bad' }, { name: 'z', date: '2026-12-01', amt: '5' }]) });
  assert.strictEqual(r.length, sample.length);
});
console.log('ok: ' + n + ' tests passed');
