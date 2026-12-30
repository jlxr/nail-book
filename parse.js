/* Nail Book: turns a typed line like "ava nails jan 12 6pm" into a visit.
   Runs only on the phone. No network. */
(function (root) {
  'use strict';
  var MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTH_RE = '(jan|feb|mar|apr|may|jun|jul|aug|sept|sep|oct|nov|dec)[a-z]*\\.?';
  var SERVICES = ['nails', 'nail', 'gel', 'gels', 'acrylic', 'acrylics', 'fill', 'fills', 'infill', 'mani', 'manicure', 'pedi', 'pedicure', 'toes', 'polish', 'biab', 'removal', 'soak', 'set', 'refill', 'touchup', 'touch-up', 'art', 'extensions', 'overlay'];
  var CHECKED_MARK = /^[\u2611\u2713\u2714\u2705\u25CF\u25C9]/; // ☑ ✓ ✔ ✅ ● ◉
  var MARK = /^\s*(?:[-*\u2022\u25E6\u25CB\u25CF\u25C9\u2610\u2611\u2713\u2714\u2705]+\s*)?(?:\[( |x|X)\]\s*)?/;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(y, m, d) { return y + '-' + pad(m + 1) + '-' + pad(d); }
  function daysIn(y, m) { return new Date(y, m + 1, 0).getDate(); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function todayParts(today) {
    var t = today || new Date();
    return { y: t.getFullYear(), m: t.getMonth(), d: t.getDate(), ms: new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime() };
  }

  // Pick the year that puts the date closest to today (within about six months).
  function pickYear(m, d, today) {
    var t = todayParts(today), best = null, bestGap = Infinity;
    [t.y - 1, t.y, t.y + 1].forEach(function (y) {
      if (d > daysIn(y, m)) return;
      var gap = Math.abs(new Date(y, m, d).getTime() - t.ms);
      if (gap < bestGap) { bestGap = gap; best = y; }
    });
    return best;
  }

  function parseLine(text, today) {
    var raw = String(text == null ? '' : text);
    var trimmed = raw.replace(/^\s+/, '');
    var checked = null;
    var mk = trimmed.match(MARK);
    if (mk && mk[0]) {
      if (mk[1] === 'x' || mk[1] === 'X' || CHECKED_MARK.test(trimmed)) checked = true;
      else if (mk[1] === ' ' || /^[\u2610\u25CB\u25E6]/.test(trimmed)) checked = false;
      trimmed = trimmed.slice(mk[0].length);
    }
    var t = trimmed.toLowerCase().replace(/[,;]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t) return null;
    var re = new RegExp('^(.*?)\\s*\\b' + MONTH_RE + '\\s*(\\d{1,2})(?:st|nd|rd|th)?\\b(.*)$');
    var m = t.match(re);
    if (!m) return null;
    var who = m[1].trim();
    if (!who) return null;
    var month = MONTHS[m[2]];
    var day = parseInt(m[3], 10);
    if (!(day >= 1 && day <= 31)) return null;
    var year = pickYear(month, day, today);
    if (year == null) return null;

    var words = who.split(' ');
    var si = -1;
    for (var i = 1; i < words.length; i++) { if (SERVICES.indexOf(words[i]) !== -1) { si = i; break; } }
    if (words.length === 1 && SERVICES.indexOf(words[0]) !== -1) return null;
    var name = si === -1 ? words.join(' ') : words.slice(0, si).join(' ');
    var svc = si === -1 ? '' : words.slice(si).join(' ');

    var amt = null, timeBits = [], paid = checked;
    m[4].trim().split(' ').forEach(function (tok) {
      if (!tok) return;
      if (/^(paid|pd)$/.test(tok)) { paid = true; return; }
      var money = tok.match(/^\$(\d+(?:\.\d{1,2})?)$/) || tok.match(/^(\d+(?:\.\d{1,2})?)\$?$/);
      if (money && (tok.charAt(0) === '$' || parseFloat(money[1]) >= 20)) { amt = parseFloat(money[1]); return; }
      timeBits.push(tok);
    });
    return {
      name: name.split(' ').map(cap).join(' '),
      svc: svc,
      date: iso(year, month, day),
      time: timeBits.length ? timeBits.join(' ') : null,
      amt: amt,
      paid: paid
    };
  }

  function dateParts(isoDate) {
    var p = isoDate.split('-');
    return { y: +p[0], m: +p[1] - 1, d: +p[2] };
  }

  // Back to the way she types it, for editing and for the text backup.
  function formatLine(v) {
    var p = dateParts(v.date);
    var bits = [v.name.toLowerCase()];
    if (v.svc) bits.push(v.svc);
    bits.push(MON[p.m].toLowerCase() + ' ' + p.d);
    if (v.time) bits.push(v.time);
    if (v.amt != null) bits.push(String(v.amt));
    return bits.join(' ');
  }

  var api = { parseLine: parseLine, formatLine: formatLine, dateParts: dateParts, iso: iso, MON: MON };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NBParse = api;
})(this);
