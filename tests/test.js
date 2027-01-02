// Run: node tests/test.js   (made-up names only; never put real client data here)
'use strict';
var assert = require('assert');
var P = require('../parse.js');
global.NBParse = P;
var M = require('../model.js');
var DEC31 = new Date(2026, 11, 31);
var n = 0;
function t(name, fn) { try { fn(); n++; } catch (e) { console.error('FAIL ' + name); throw e; } }
function p(line, today) { return P.parseLine(line, { today: today || DEC31 }); }

// ---------- one line ----------
t('booking with time', function () {
  var v = p('ava nails jan 12 6pm');
  assert.strictEqual(v.name, 'Ava'); assert.strictEqual(v.svc, 'nails'); assert.strictEqual(v.date, '2027-01-12');
  assert.strictEqual(v.time, '6pm'); assert.strictEqual(v.tmin, 18 * 60); assert.strictEqual(v.amt, null); assert.strictEqual(v.paid, null);
});
t('done visit with amount', function () { var v = p('bella nails dec 11 105'); assert.strictEqual(v.date, '2026-12-11'); assert.strictEqual(v.amt, 105); assert.strictEqual(v.time, null); });
t('times', function () {
  assert.strictEqual(p('cara nails jan 3 12pm').tmin, 12 * 60);
  assert.strictEqual(p('cara nails jan 3 10:30').tmin, 10 * 60 + 30);
  var r = p('cara nails jan 3 6:45-7'); assert.strictEqual(r.time, '6:45\u20137'); assert.strictEqual(r.tmin, 18 * 60 + 45);
  assert.strictEqual(p('cara nails jan 3 11:30pm').tmin, 23 * 60 + 30);
  assert.strictEqual(p('cara nails jan 3 6 pm').time, '6pm');
  assert.strictEqual(p('cara nails jan 3 6').tmin, 18 * 60);
});
t('decimal price', function () { assert.strictEqual(p('dani nails dec 20 125.25').amt, 125.25); });
t('small price for a fix', function () { var v = p('dani nail fix dec 2 15'); assert.strictEqual(v.svc, 'nail fix'); assert.strictEqual(v.amt, 15); });
t('services', function () {
  assert.strictEqual(p('elle removal dec 3 40').svc, 'removal');
  var v = p('elle make press ons nov 30 60'); assert.strictEqual(v.name, 'Elle'); assert.strictEqual(v.svc, 'make press ons');
});
t('no show and service exchange', function () {
  var a = p('faye no show dec 1'); assert.strictEqual(a.status, 'noshow'); assert.strictEqual(a.name, 'Faye'); assert.strictEqual(a.svc, '');
  var b = p('gia service exchange nov 28'); assert.strictEqual(b.status, 'exchange'); assert.strictEqual(b.name, 'Gia');
  assert.strictEqual(p('gia nails dec 4 no show').status, 'noshow');
});
t('deposits', function () {
  var a = p('hana nails jan 12 6pm deposit sent\u2713'); assert.deepStrictEqual(a.dep, { sent: true, amt: null }); assert.strictEqual(a.time, '6pm'); assert.strictEqual(a.note, '');
  var b = p('hana nails jan 15 10:30 deposit not sent'); assert.deepStrictEqual(b.dep, { sent: false, amt: null });
  var c = p('hana nails jan 20 12pm $60 deposit'); assert.deepStrictEqual(c.dep, { sent: null, amt: 60 }); assert.strictEqual(c.amt, null);
  var d = p('hana nails jan 20 12pm 120 deposit \u2705'); assert.strictEqual(d.dep.sent, true); assert.strictEqual(d.amt, 120);
  var e = p('hana nails jan 3 6pm no deposit'); assert.deepStrictEqual(e.dep, { sent: false, amt: null });
  var f = p('hana nails jan 3 6pm deposit\u2713'); assert.strictEqual(f.dep.sent, true);
  var g = p('hana nails jan 3 6pm 40 deposit sent 120'); assert.deepStrictEqual(g.dep, { sent: true, amt: 40 }); assert.strictEqual(g.amt, 120);
});
t('check mark by the price means paid', function () {
  assert.strictEqual(p('ivy nails dec 16 \u2713105').paid, true); assert.strictEqual(p('ivy nails dec 16 105\u2713').amt, 105);
  assert.strictEqual(p('ivy nails dec 16 105\u2713').paid, true); assert.strictEqual(p('ivy nails dec 16 105 \u2705').paid, true);
});
t('notes and bangs', function () {
  var a = p('jade nails dec 18 105 $10 change'); assert.strictEqual(a.amt, 105); assert.strictEqual(a.note, '$10 change');
  var b = p('jade nails dec 19 90!'); assert.strictEqual(b.amt, 90); assert.strictEqual(b.note, '!');
});
t('no price, no nails word, sept', function () {
  var a = p('kim nails dec 14'); assert.strictEqual(a.amt, null);
  var b = p('kim dec 17 80'); assert.strictEqual(b.name, 'Kim'); assert.strictEqual(b.svc, ''); assert.strictEqual(b.amt, 80);
  assert.strictEqual(p('kim nails sept 3 70').date, '2026-09-03');
});
t('ticks', function () {
  assert.strictEqual(p('- [x] lia nails dec 3 90').paid, true); assert.strictEqual(p('- [ ] lia nails dec 3 90').paid, false);
  assert.strictEqual(p('\u2713 lia nails dec 4 90').paid, true); assert.strictEqual(p('\u25CB lia nails dec 4 90').paid, false);
  assert.strictEqual(p('\u2022 lia nails dec 4 90').paid, null); assert.strictEqual(p('lia gel fill dec 2 $85 paid').paid, true);
});
t('two-word name, capitals, ordinals', function () {
  assert.strictEqual(p('mary ann nails jan 5 6pm').name, 'Mary Ann');
  var v = p('Kim Nails Dec 11, 105'); assert.strictEqual(v.name, 'Kim'); assert.strictEqual(v.amt, 105);
  assert.strictEqual(p('lena nails december 3rd 70').date, '2026-12-03');
});
t('not a visit', function () {
  assert.strictEqual(p('ivy nails feb 30'), null); assert.strictEqual(p('hello world'), null); assert.strictEqual(p(''), null); assert.strictEqual(p('nails dec 11'), null);
});
t('year nearest a given day when editing', function () {
  assert.strictEqual(P.parseLine('mia nails jan 12 90', { near: P.isoToMs('2026-01-12') }).date, '2026-01-12');
});
t('format round trip', function () {
  ['kim nails dec 11 105', 'ava nails jan 12 6pm', 'dani nails dec 15 3-5pm 120', 'hana nails jan 20 12pm $60 deposit sent', 'faye no show dec 1', 'gia service exchange nov 28', 'jade nails dec 18 105 $10 change', 'ivy nails jan 15 10:30 deposit not sent'].forEach(function (line) {
    var v = p(line); assert.deepStrictEqual(p(P.formatLine(v)), v, line);
  });
});

// ---------- a pasted note ----------
var NOTE = [
  'ava nails jan 12 6pm', 'bea nails jan 5 6pm deposit sent\u2713', 'cy nails jan 20 10:30 deposit not sent',
  'di nails dec 30 105', 'ed removal dec 28 40', 'fi nail fix dec 11 15', 'fi nail fix dec 11 15',
  'gu no show dec 2', 'ho nails sept 3 70', 'iz nails mar 3 90', 'jo nails jan 30 105', 'ki nails jan 20 95!',
  'lu nails jan 12 90', 'mo nails jan 3 80', 'nu nails dec 20 70', 'random words here', '',
  '#nails #gelx #toronto', 'pat nails jan 2 50'
].join('\n');
t('note years follow the order: last January stays last January', function () {
  var r = P.parseNote(NOTE, { today: DEC31 });
  var d = r.visits.map(function (v) { return v.date; });
  assert.deepStrictEqual(d, ['2027-01-12', '2027-01-05', '2027-01-20', '2026-12-30', '2026-12-28', '2026-12-11', '2026-12-02', '2026-09-03', '2026-03-03', '2026-01-30', '2026-01-20', '2026-01-12', '2026-01-03', '2025-12-20']);
  assert.strictEqual(r.repeats, 1); assert.strictEqual(r.stopped, 2); assert.deepStrictEqual(r.skipped, ['random words here']);
  assert.strictEqual(r.order, 'newest-first');
});
t('oldest-first note works too', function () {
  var lines = NOTE.split('\n#')[0].split('\n').filter(function (l) { return /\d/.test(l); }).reverse().join('\n');
  var r = P.parseNote(lines, { today: DEC31 });
  assert.strictEqual(r.order, 'oldest-first');
  assert.strictEqual(r.visits[0].date, '2025-12-20'); assert.strictEqual(r.visits[r.visits.length - 1].date, '2027-01-12');
});
t('marks from a pasted checklist', function () {
  var r = P.parseNote('di nails dec 30 105\ned removal dec 28 40', { today: DEC31, marks: { 0: true, 1: false } });
  assert.strictEqual(r.visits[0].paid, true); assert.strictEqual(r.visits[1].paid, false);
});

// ---------- sections ----------
function mk(line, paid, id) { var v = p(line); v.paid = paid; v.id = 'x' + id; v.created = id; return v; }
var sample = [
  mk('ava nails jan 12 6pm', false, 1), mk('bea nails jan 5 11am', false, 2), mk('cy nails jan 2 6pm', false, 3),
  mk('di nails dec 31 2pm', false, 4), mk('ed nails dec 28 120', false, 5), mk('fi nails dec 23', false, 6),
  mk('gu nails dec 27 105', true, 7), mk('ho nails dec 4 70', true, 8), mk('iz nails nov 26 175', true, 9),
  mk('jo no show dec 10', false, 10), mk('ki nails jan 1 10am', false, 11)
];
t('view sections and totals', function () {
  var v = M.buildView(sample, DEC31);
  var ids = function (l) { return l.map(function (x) { return x.id; }); };
  assert.deepStrictEqual(ids(v.owes), ['x5', 'x6']);
  assert.deepStrictEqual(ids(v.todayList), ['x4']);
  assert.deepStrictEqual(ids(v.week), ['x11', 'x3', 'x2']);
  assert.deepStrictEqual(ids(v.later), ['x1']);
  assert.deepStrictEqual(ids(v.thisMonthDone), ['x7', 'x10', 'x8']);
  assert.strictEqual(v.earlierCount, 1); assert.strictEqual(v.earlierGroups[0].key, '2026-11');
  assert.strictEqual(v.monthTotal, 175); assert.strictEqual(v.owedTotal, 120); assert.strictEqual(v.owedNoAmount, 1);
});
t('calendar month', function () {
  var c = M.calendarMonth(sample, '2026-12', DEC31);
  assert.strictEqual(c.cells.length % 7, 0); assert.strictEqual(c.cells[1], null); assert.strictEqual(c.cells[2].iso, '2026-12-01');
  var d31 = c.cells.filter(function (x) { return x && x.iso === '2026-12-31'; })[0];
  assert.strictEqual(d31.visits.length, 1); assert.strictEqual(c.paidTotal, 175);
});
t('shift month', function () { assert.strictEqual(M.shiftMonth('2026-12', 1), '2027-01'); assert.strictEqual(M.shiftMonth('2027-01', -1), '2026-12'); });

// ---------- matching an import with what's saved ----------
t('import leaves out what is already there and fixes a wrong year', function () {
  var saved = [mk('di nails dec 30 105', true, 1), mk('lu nails jan 12 90', true, 2)];
  saved[1].date = '2027-01-12'; // saved by the first version with the wrong year
  var r = P.parseNote('di nails dec 30 105\nlu nails jan 12 90\nnew nails dec 1 60', { today: DEC31 });
  var m = M.matchImport(saved, r.visits);
  assert.strictEqual(m.same, 2); assert.strictEqual(m.fresh.length, 1); assert.strictEqual(m.yearFixes.length, 1);
  assert.strictEqual(m.yearFixes[0].date, '2026-01-12');
});

// ---------- moving the first version's data forward ----------
t('first version data: years fixed from import order, paid kept, leftovers sorted out', function () {
  var base = 1798700000000;
  var v1 = [ // as the first version saved them: years guessed one by one, extra words in time
    { name: 'Ava', svc: 'nails', date: '2027-01-12', time: '6pm', amt: null, paid: false },
    { name: 'Bea', svc: 'nails', date: '2027-01-05', time: '6pm deposit sent', amt: null, paid: false },
    { name: 'Cy', svc: 'nails', date: '2026-12-28', time: null, amt: 90, paid: true },
    { name: 'Di', svc: 'nails', date: '2026-12-11', time: null, amt: 105, paid: true },
    { name: 'Ed', svc: 'nails', date: '2027-01-30', time: null, amt: 105, paid: false },
    { name: 'Fi', svc: 'nails', date: '2027-01-20', time: null, amt: 95, paid: false },
    { name: 'Gu Make Press Ons', svc: '', date: '2026-12-20', time: null, amt: 60, paid: true },
    { name: 'Solo', svc: 'nails', date: '2026-12-29', time: null, amt: 80, paid: false }
  ].map(function (v, i) { v.id = 'v' + i; v.created = i < 7 ? base + i : base + 999999; return v; });
  var r = M.migrateV1({ app: 'nail-book', version: 1, visits: v1 }, DEC31);
  var by = {}; r.visits.forEach(function (v) { by[v.id] = v; });
  assert.strictEqual(by.v0.date, '2027-01-12');
  assert.strictEqual(by.v1.date, '2027-01-05'); assert.deepStrictEqual(by.v1.dep, { sent: true, amt: null }); assert.strictEqual(by.v1.time, '6pm');
  assert.strictEqual(by.v4.date, '2026-01-30'); assert.strictEqual(by.v4.paid, true);
  assert.strictEqual(by.v5.date, '2026-01-20');
  assert.strictEqual(by.v6.name, 'Gu'); assert.strictEqual(by.v6.svc, 'make press ons');
  assert.strictEqual(by.v7.date, '2026-12-29'); assert.strictEqual(by.v7.paid, false);
  assert.strictEqual(by.v6.date, '2025-12-20'); assert.strictEqual(r.fixed, 3); assert.strictEqual(r.ticked, 2);
  assert.strictEqual(r.before.filter(function (v) { return v.id === 'v4'; })[0].date, '2027-01-30');
  assert.strictEqual(r.visits.length, 8);
});
t('backup files: old and new', function () {
  var good = M.readBackup({ app: 'nail-book', version: 2, visits: [{ id: 'a', name: 'Ava', date: '2026-12-01', amt: 50, paid: true, dep: { sent: true, amt: 20 } }, { name: 5 }] });
  assert.strictEqual(good.length, 1); assert.deepStrictEqual(good[0].dep, { sent: true, amt: 20 });
  assert.strictEqual(M.readBackup({ app: 'other' }), null);
  var old = M.readBackup({ app: 'nail-book', version: 1, visits: [{ id: 'b', name: 'Bea', date: '2027-01-05', time: '6pm deposit sent', amt: null, paid: false }] });
  assert.strictEqual(old[0].time, '6pm'); assert.strictEqual(old[0].dep.sent, true);
});

// ---------- a year typed after the day ----------
t('year after the day is the year, not the price', function () {
  var a = p('ava nails dec 11 2026 100'); assert.strictEqual(a.date, '2026-12-11'); assert.strictEqual(a.amt, 100);
  var b = p('bea nails jan 12 2027 6pm'); assert.strictEqual(b.date, '2027-01-12'); assert.strictEqual(b.amt, null); assert.strictEqual(b.time, '6pm');
  var c = p('cy nails jan 20 2026 95'); assert.strictEqual(c.date, '2026-01-20'); assert.strictEqual(c.amt, 95);
  assert.strictEqual(p('eli nails dec 11 105 2026').amt, 105); assert.strictEqual(p('eli nails dec 11 105 2026').date, '2026-12-11');
  assert.strictEqual(p('2026 eli nails jan 3 80').date, '2026-01-03'); assert.strictEqual(p('2026 eli nails jan 3 80').name, 'Eli');
  assert.strictEqual(p('eli nails jan 3 6:45 2027 deposit sent').time, '6:45'); assert.strictEqual(p('eli nails jan 3 6:45 2027 deposit sent').date, '2027-01-03');
  assert.strictEqual(p('eli nails dec 11 $2026').amt, 2026);
  var r = P.parseNote('ava nails jan 12 2027 6pm\nbea nails dec 30 2026 105\ncy nails jan 20 2026 95\ndi nails dec 20 2025', { today: DEC31 });
  assert.deepStrictEqual(r.visits.map(function (v) { return v.date + ' ' + v.amt; }), ['2027-01-12 null', '2026-12-30 105', '2026-01-20 95', '2025-12-20 null']);
});
t('repair: visits priced as a year are read again, repeats of older visits go', function () {
  var old1 = mk('ava nails jan 12 6pm', false, 1); old1.id = 'o1';
  var old2 = mk('bea nails dec 11 100', true, 2); old2.id = 'o2';
  var bad = [ // what the first import saved from a paste with years
    { id: 'n1', name: 'Ava', svc: 'nails', date: '2027-01-12', time: '6pm', tmin: 1080, amt: 2027, dep: null, note: '', status: '', paid: false, created: 10, src: 'ava nails jan 12 2027 6pm' },
    { id: 'n2', name: 'Bea', svc: 'nails', date: '2026-12-11', time: null, tmin: null, amt: 100, dep: null, note: '', status: '', paid: true, created: 11, src: 'bea nails dec 11 2026 100' },
    { id: 'n3', name: 'Cy', svc: 'nails', date: '2027-12-03', time: null, tmin: null, amt: 2026, dep: null, note: '', status: '', paid: false, created: 12, src: 'cy nails dec 3 2026' },
    { id: 'n4', name: 'Di', svc: 'nails', date: '2027-01-20', time: null, tmin: null, amt: 2026, dep: null, note: '', status: '', paid: false, created: 13, src: 'di nails jan 20 2026 95' }
  ];
  var r = M.repairYearPrices([old1, old2].concat(bad));
  var by = {}; r.visits.forEach(function (v) { by[v.id] = v; });
  assert.ok(by.o1 && by.o2 && !by.n1 && !by.n2);
  assert.strictEqual(by.n3.date, '2026-12-03'); assert.strictEqual(by.n3.amt, null);
  assert.strictEqual(by.n4.date, '2026-01-20'); assert.strictEqual(by.n4.amt, 95);
  assert.strictEqual(r.removed, 2); assert.strictEqual(r.fixed, 3);
  var again = M.repairYearPrices(r.visits); assert.strictEqual(again.removed, 0);
});

// ---------- updates arrive by themselves; the Home Screen app's identity never changes ----------
var fs = require('fs'), path = require('path');
function file(f) { return fs.readFileSync(path.join(__dirname, '..', f), 'utf8'); }
t('one version everywhere', function () {
  var v = JSON.parse(file('version.json')).version;
  assert.ok(/^\d{4}\.\d{2}\.\d{2}(-\d+)?$/.test(v));
  assert.ok(file('app.js').indexOf("var VERSION = '" + v + "'") >= 0, 'app.js VERSION');
  assert.ok(file('sw.js').indexOf("var VERSION = '" + v + "'") >= 0, 'sw.js VERSION');
  var html = file('index.html');
  ['styles.css', 'parse.js', 'model.js', 'app.js'].forEach(function (f) { assert.ok(html.indexOf(f + '?v=' + v + '"') >= 0, f + ' link'); });
});
t('Home Screen name, icon and address stay the same', function () {
  // iPhone saves the name and icon when the app is added and never reads them again, and a new
  // address or id would be a different app. Changing any of these means removing and re-adding it.
  var m = JSON.parse(file('manifest.webmanifest'));
  assert.strictEqual(m.id, '/nail-book/'); assert.strictEqual(m.name, 'Nail Book'); assert.strictEqual(m.short_name, 'Nail Book');
  assert.strictEqual(m.start_url, './'); assert.strictEqual(m.scope, './'); assert.strictEqual(m.display, 'standalone');
  assert.strictEqual(m.icons[0].src, 'icons/icon-180.png?v=3');
  var html = file('index.html');
  assert.ok(html.indexOf('<link rel="apple-touch-icon" sizes="180x180" href="icons/icon-180.png?v=3">') >= 0);
  assert.ok(html.indexOf('<meta name="apple-mobile-web-app-title" content="Nail Book">') >= 0);
  assert.ok(html.indexOf('<link rel="manifest" href="manifest.webmanifest?v=3">') >= 0);
  assert.ok(fs.statSync(path.join(__dirname, '..', 'icons', 'icon-180.png')).size > 5000);
});
t('the worker never keeps her visits and always checks for new files', function () {
  var sw = file('sw.js');
  assert.ok(sw.indexOf("version\\.json") >= 0 && sw.indexOf("cache: 'no-cache'") >= 0);
  assert.ok(sw.indexOf('localStorage') < 0 && sw.indexOf('nailbook.v') < 0);
  assert.ok(file('app.js').indexOf("KEY = 'nailbook.v2'") >= 0, 'storage key unchanged');
});

console.log(n + ' tests passed');
