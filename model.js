/* Nail Book: groups visits into Owes, Upcoming and Paid, and adds up totals. */
(function (root) {
  'use strict';
  function todayIso(today) {
    var t = today || new Date();
    var m = t.getMonth() + 1, d = t.getDate();
    return t.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (d < 10 ? '0' : '') + d;
  }
  function sum(list) { return list.reduce(function (s, v) { return s + (v.amt || 0); }, 0); }
  function monthKey(isoDate) { return isoDate.slice(0, 7); }

  function buildView(visits, today, shownMonth) {
    var t = todayIso(today);
    var past = function (v) { return v.date < t; };
    var byDateAsc = function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : (a.created || 0) - (b.created || 0); };
    var byDateDesc = function (a, b) { return -byDateAsc(a, b); };
    var owes = visits.filter(function (v) { return past(v) && !v.paid; }).sort(byDateDesc);
    var upcoming = visits.filter(function (v) { return !past(v); }).sort(byDateAsc);
    var paidPast = visits.filter(function (v) { return past(v) && v.paid; }).sort(byDateDesc);
    var groups = [], idx = {};
    paidPast.forEach(function (v) {
      var k = monthKey(v.date);
      if (!(k in idx)) { idx[k] = groups.length; groups.push({ key: k, visits: [] }); }
      groups[idx[k]].visits.push(v);
    });
    groups.forEach(function (g) { g.total = sum(g.visits); });
    var mk = shownMonth || monthKey(t);
    var inMonth = visits.filter(function (v) { return v.paid && monthKey(v.date) === mk; });
    return {
      today: t,
      owes: owes,
      upcoming: upcoming,
      paidGroups: groups,
      month: mk,
      monthTotal: sum(inMonth),
      monthCount: inMonth.length,
      owedTotal: sum(owes),
      owedCount: owes.length,
      owedNoAmount: owes.filter(function (v) { return v.amt == null; }).length
    };
  }

  function shiftMonth(key, delta) {
    var y = +key.slice(0, 4), m = +key.slice(5, 7) - 1 + delta;
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    return y + '-' + (m + 1 < 10 ? '0' : '') + (m + 1);
  }

  function sameVisit(a, b) {
    return a.name.toLowerCase() === b.name.toLowerCase() && a.date === b.date && (a.time || '') === (b.time || '') && (a.amt == null ? null : a.amt) === (b.amt == null ? null : b.amt);
  }

  // Checks a backup file before it replaces anything.
  function readBackup(obj) {
    if (!obj || obj.app !== 'nail-book' || !Array.isArray(obj.visits)) return null;
    var ok = obj.visits.filter(function (v) {
      return v && typeof v.name === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.date || '') && (v.amt == null || typeof v.amt === 'number');
    }).map(function (v, i) {
      return { id: String(v.id || ('r' + i + '-' + Date.now())), name: v.name.slice(0, 60), svc: String(v.svc || '').slice(0, 40), date: v.date, time: v.time ? String(v.time).slice(0, 30) : null, amt: v.amt == null ? null : v.amt, paid: !!v.paid, created: +v.created || Date.now() };
    });
    return ok;
  }

  var api = { buildView: buildView, shiftMonth: shiftMonth, sameVisit: sameVisit, readBackup: readBackup, todayIso: todayIso, sum: sum };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NBModel = api;
})(this);
