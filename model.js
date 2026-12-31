/* Nail Book: what goes in each section, the calendar month, totals, and moving older saved data forward. */
(function (root) {
  'use strict';
  var P = root.NBParse || (typeof require !== 'undefined' ? require('./parse.js') : null);
  var DAY = 86400000;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function isoOf(t) { return t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate()); }
  function todayIso(today) { return isoOf(today || new Date()); }
  function addDays(isoDate, n) { var p = P.dateParts(isoDate); return isoOf(new Date(p.y, p.m, p.d + n)); }
  function sum(list) { return list.reduce(function (s, v) { return s + (v.amt || 0); }, 0); }
  function monthKey(isoDate) { return isoDate.slice(0, 7); }
  function counts(v) { return !v.status; } // no shows and service exchanges don't owe money
  function byWhenAsc(a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    var ta = a.tmin == null ? 9999 : a.tmin, tb = b.tmin == null ? 9999 : b.tmin;
    return ta - tb || (a.created || 0) - (b.created || 0);
  }
  function byWhenDesc(a, b) { return -byWhenAsc(a, b); }

  function buildView(visits, today) {
    var t = todayIso(today), weekEnd = addDays(t, 6), mk = monthKey(t);
    var owes = [], todayList = [], week = [], later = [], thisMonthDone = [], earlier = [];
    visits.forEach(function (v) {
      if (v.date === t) todayList.push(v);
      else if (v.date > t && v.date <= weekEnd) week.push(v);
      else if (v.date > weekEnd) later.push(v);
      else if (!v.paid && counts(v)) owes.push(v);
      else if (monthKey(v.date) === mk) thisMonthDone.push(v);
      else earlier.push(v);
    });
    owes.sort(byWhenDesc); todayList.sort(byWhenAsc); week.sort(byWhenAsc); later.sort(byWhenAsc);
    thisMonthDone.sort(byWhenDesc); earlier.sort(byWhenDesc);
    var groups = [], idx = {};
    earlier.forEach(function (v) {
      var k = monthKey(v.date);
      if (!(k in idx)) { idx[k] = groups.length; groups.push({ key: k, visits: [] }); }
      groups[idx[k]].visits.push(v);
    });
    groups.forEach(function (g) { g.total = sum(g.visits.filter(function (v) { return v.paid; })); });
    var paidMonth = visits.filter(function (v) { return v.paid && monthKey(v.date) === mk; });
    var bookedWeek = todayList.concat(week).filter(function (v) { return counts(v); });
    return {
      today: t, weekEnd: weekEnd, month: mk,
      owes: owes, todayList: todayList, week: week, later: later,
      thisMonthDone: thisMonthDone, earlierGroups: groups, earlierCount: earlier.length,
      monthTotal: sum(paidMonth), monthCount: paidMonth.length,
      owedTotal: sum(owes), owedCount: owes.length,
      owedNoAmount: owes.filter(function (v) { return v.amt == null; }).length,
      weekCount: bookedWeek.length
    };
  }

  // A month for the Calendar tab: weeks of 7 days starting Sunday, each day with its visits.
  function calendarMonth(visits, key, today) {
    var y = +key.slice(0, 4), m = +key.slice(5, 7) - 1;
    var first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate();
    var byDay = {};
    visits.forEach(function (v) { if (monthKey(v.date) === key) (byDay[v.date] = byDay[v.date] || []).push(v); });
    Object.keys(byDay).forEach(function (k) { byDay[k].sort(byWhenAsc); });
    var cells = [];
    for (var i = 0; i < first.getDay(); i++) cells.push(null);
    for (var d = 1; d <= days; d++) { var iso = key + '-' + pad(d); cells.push({ iso: iso, d: d, visits: byDay[iso] || [] }); }
    while (cells.length % 7) cells.push(null);
    var inMonth = visits.filter(function (v) { return monthKey(v.date) === key; });
    var t = todayIso(today);
    return {
      key: key, cells: cells, today: t,
      paidTotal: sum(inMonth.filter(function (v) { return v.paid; })),
      bookedCount: inMonth.filter(function (v) { return v.date >= t && counts(v); }).length,
      visitCount: inMonth.filter(counts).length
    };
  }

  function shiftMonth(key, delta) {
    var y = +key.slice(0, 4), m = +key.slice(5, 7) - 1 + delta;
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    return y + '-' + pad(m + 1);
  }

  // ---------- matching an imported line with one already saved ----------
  function looseKey(v) { return [v.name.toLowerCase(), v.date.slice(5), v.amt == null ? '' : v.amt, v.status || ''].join('|'); }
  // Returns { fresh: [...], same: n, yearFixes: [{ existing, date }] }.
  function matchImport(existing, incoming) {
    var exact = {}, loose = {}, used = {};
    existing.forEach(function (v) {
      var k = P.sameKey(v); (exact[k] = exact[k] || []).push(v);
      var lk = looseKey(v); (loose[lk] = loose[lk] || []).push(v);
    });
    var rest = [], same = 0, fixes = [];
    incoming.forEach(function (v) {
      var hit = (exact[P.sameKey(v)] || []).filter(function (o) { return !used[o.id]; })[0];
      if (hit) { used[hit.id] = true; same++; } else rest.push(v);
    });
    var fresh = [];
    rest.forEach(function (v) {
      var ny = +v.date.slice(0, 4);
      var hit = (loose[looseKey(v)] || []).filter(function (o) { return !used[o.id] && Math.abs(+o.date.slice(0, 4) - ny) === 1 && (o.time || '') === (v.time || ''); })[0];
      if (hit) { used[hit.id] = true; same++; fixes.push({ existing: hit, date: v.date }); }
      else fresh.push(v);
    });
    return { fresh: fresh, same: same, yearFixes: fixes };
  }

  // ---------- checking a backup file ----------
  function cleanVisit(v, i) {
    if (!v || typeof v.name !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v.date || '')) return null;
    if (v.amt != null && typeof v.amt !== 'number') return null;
    var dep = null;
    if (v.dep && typeof v.dep === 'object') dep = { sent: v.dep.sent === true ? true : v.dep.sent === false ? false : null, amt: typeof v.dep.amt === 'number' ? v.dep.amt : null };
    return {
      id: String(v.id || ('r' + i + '-' + Date.now())), name: v.name.slice(0, 60), svc: String(v.svc || '').slice(0, 40),
      date: v.date, time: v.time ? String(v.time).slice(0, 30) : null, tmin: typeof v.tmin === 'number' ? v.tmin : null,
      amt: v.amt == null ? null : v.amt, dep: dep, note: String(v.note || '').slice(0, 80),
      status: v.status === 'noshow' || v.status === 'exchange' ? v.status : '',
      paid: !!v.paid, created: +v.created || Date.now(), src: v.src ? String(v.src).slice(0, 160) : undefined
    };
  }
  function readBackup(obj) {
    if (!obj || obj.app !== 'nail-book' || !Array.isArray(obj.visits)) return null;
    var out = [];
    obj.visits.forEach(function (v, i) {
      var c = cleanVisit(v, i);
      if (!c) return;
      if (obj.version === 1 || obj.version == null) c = upgradeOne(c);
      out.push(c);
    });
    return out;
  }

  // ---------- moving the first version's saved visits forward ----------
  // The first version kept leftover words (like "deposit sent") in the time and guessed each year
  // on its own. Each visit is read again in the new way, keeping its id, its paid tick and its day.
  function upgradeOne(v) {
    var line = [v.name.toLowerCase(), v.svc, P.MON[+v.date.slice(5, 7) - 1].toLowerCase() + ' ' + (+v.date.slice(8, 10)), v.time || '', v.amt != null ? String(v.amt) : ''].filter(Boolean).join(' ');
    var n = P.parseLine(line, { near: P.isoToMs(v.date) });
    if (!n || n.date !== v.date) return v;
    return { id: v.id, name: n.name || v.name, svc: n.svc, date: v.date, time: n.time, tmin: n.tmin, amt: n.amt != null ? n.amt : v.amt, dep: n.dep, note: n.note, status: n.status, paid: !!v.paid, created: v.created };
  }
  // Visits added by one import were saved a few milliseconds apart, in the note's order. That order
  // tells each visit's year, the same way a new import does.
  function importBatches(visits) {
    var sorted = visits.slice().sort(function (a, b) { return (a.created || 0) - (b.created || 0); });
    var batches = [], cur = [];
    sorted.forEach(function (v, i) {
      if (cur.length && (v.created || 0) - (sorted[i - 1].created || 0) > 3000) { batches.push(cur); cur = []; }
      cur.push(v);
    });
    if (cur.length) batches.push(cur);
    return batches.filter(function (b) { return b.length >= 3; });
  }
  // Returns { visits, fixed, ticked, before } where before is the same visits with their old years.
  function migrateV1(old, today) {
    var before = (old && Array.isArray(old.visits) ? old.visits : []).map(cleanVisit).filter(Boolean).map(upgradeOne);
    var visits = before.map(function (v) { return Object.assign({}, v, { dep: v.dep ? Object.assign({}, v.dep) : null }); });
    var fixed = 0, ticked = 0;
    importBatches(visits).forEach(function (batch) {
      var parts = batch.map(function (v) { var p = P.dateParts(v.date); return { mon: p.m, day: p.d, amt: v.amt, time: v.time, dep: v.dep, status: v.status }; });
      var ys = P.assignYears(parts, today);
      var t = todayIso(today);
      // If every visit that was already in the past is ticked, she ticked all past visits when importing;
      // a visit that only now moves into the past was paid too.
      var wasPast = batch.filter(function (v) { return v.date < t && !v.status; });
      var allTicked = wasPast.length >= 3 && wasPast.every(function (v) { return v.paid; });
      batch.forEach(function (v, i) {
        var nd = ys.years[i] + v.date.slice(4);
        if (nd === v.date) return;
        if (allTicked && v.date >= t && nd < t && !v.paid) { v.paid = true; ticked++; }
        v.date = nd; fixed++;
      });
    });
    return { visits: visits, fixed: fixed, ticked: ticked, before: before };
  }

  // ---------- one-time repair: a paste with a year after each date ----------
  // The first import of Nail Book 2 read "dec 11 2026" as a price of $2026. Each imported visit kept
  // the line it came from, so it can be read again. Then any visit that is now the same as one already
  // in the book (same name, day, time, price) is a repeat from that paste and is removed; the older
  // visit, with her own paid tick, is the one kept.
  function repairYearPrices(visits) {
    var out = visits.map(function (v) { return Object.assign({}, v, { dep: v.dep ? Object.assign({}, v.dep) : null }); });
    var fixed = 0, fromYearLine = {};
    out.forEach(function (v) {
      if (!v.src) return;
      var parts = P.parseParts(v.src);
      if (!parts || !parts.year) return;
      fromYearLine[v.id] = true;
      var n = P.parseLine(v.src);
      if (!n) return;
      var before = JSON.stringify([v.date, v.amt, v.time, v.dep, v.note, v.status, v.svc]);
      ['name', 'svc', 'date', 'time', 'tmin', 'amt', 'dep', 'note', 'status'].forEach(function (k) { v[k] = n[k]; });
      if (JSON.stringify([v.date, v.amt, v.time, v.dep, v.note, v.status, v.svc]) !== before) fixed++;
    });
    var groups = {};
    out.forEach(function (v) { var k = P.sameKey(v); (groups[k] = groups[k] || []).push(v); });
    var drop = {}, removed = 0;
    Object.keys(groups).forEach(function (k) {
      var g = groups[k];
      if (g.length < 2) return;
      g.sort(function (a, b) {
        var ya = fromYearLine[a.id] ? 1 : 0, yb = fromYearLine[b.id] ? 1 : 0;
        return ya - yb || (a.created || 0) - (b.created || 0);
      });
      g.slice(1).forEach(function (v) { if (fromYearLine[v.id]) { drop[v.id] = true; removed++; } });
    });
    return { visits: out.filter(function (v) { return !drop[v.id]; }), fixed: fixed, removed: removed };
  }

  var api = { repairYearPrices: repairYearPrices, buildView: buildView, calendarMonth: calendarMonth, shiftMonth: shiftMonth, matchImport: matchImport, readBackup: readBackup, migrateV1: migrateV1, upgradeOne: upgradeOne, todayIso: todayIso, addDays: addDays, sum: sum, monthKey: monthKey, byWhenAsc: byWhenAsc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NBModel = api;
})(this);
