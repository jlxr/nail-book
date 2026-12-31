/* Nail Book: reads a line the way she types it in Notes, like
   "ava nails jan 12 6pm deposit sent ✓" or "bella removal dec 11 105".
   Runs only on the phone. No network. */
(function (root) {
  'use strict';
  var MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 };
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTH_RE = '(jan|feb|mar|apr|may|jun|jul|aug|sept|sep|oct|nov|dec)[a-z]*\\.?';
  var DAY = 86400000;

  // Words that start the service part of a line (everything before is the name).
  var SERVICE_WORDS = ['nails', 'nail', 'gel', 'gels', 'gelx', 'gel-x', 'acrylic', 'acrylics', 'fill', 'fills', 'infill', 'mani', 'manicure', 'pedi', 'pedicure', 'toes', 'polish', 'biab', 'builder', 'shellac', 'removal', 'remove', 'soak', 'soakoff', 'soak-off', 'set', 'refill', 'touchup', 'touch-up', 'art', 'extensions', 'overlay', 'fix', 'repair', 'redo', 'press', 'presson', 'pressons', 'press-on', 'press-ons', 'make', 'french', 'design', 'noshow', 'no-show', 'exchange', 'trade'];
  var CHECKS = /[\u2611\u2713\u2714\u2705]\uFE0F?/g;           // ☑ ✓ ✔ ✅
  var CROSSES = /[\u274C\u2717\u2718\u2612]\uFE0F?/g;           // ❌ ✗ ✘ ☒
  var DEPWORD = /^(deposit|deposits|dep|dp)$/;
  var NOTEWORD = /^(change|tip|tips|extra|off|discount|cash|etransfer|e-transfer|back|refund|left|owes|owed|balance)$/;
  var LEAD_MARK = /^\s*(?:[-*\u2022\u25E6\u25CB\u25CF\u25C9\u2610\u2611\u2612\u2713\u2714\u2705\u274C\u2717\u2718]\uFE0F?\s*)?(?:\[( |x|X)\]\s*)?/;

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(y, m, d) { return y + '-' + pad(m + 1) + '-' + pad(d); }
  function daysIn(y, m) { return new Date(y, m + 1, 0).getDate(); }
  function cap(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
  function dayMs(y, m, d) { return new Date(y, m, d).getTime(); }
  function startOf(t) { t = t || new Date(); return dayMs(t.getFullYear(), t.getMonth(), t.getDate()); }
  function dateParts(isoDate) { var p = isoDate.split('-'); return { y: +p[0], m: +p[1] - 1, d: +p[2] }; }
  function isoToMs(isoDate) { var p = dateParts(isoDate); return dayMs(p.y, p.m, p.d); }
  function strip(tok) { return String(tok || '').replace(CHECKS, '').replace(CROSSES, '').replace(/!+$/, ''); }

  // ---------- times ----------
  // "6pm", "12pm", "10:30", "6:45-7", "11:30pm". Returns the text to show and minutes after midnight for sorting.
  var TIME_RE = /^(\d{1,2})(?::(\d{2}))?(am|pm|a|p)?(?:-(\d{1,2})(?::(\d{2}))?(am|pm|a|p)?)?$/;
  function timeInfo(txt) {
    var m = String(txt).match(TIME_RE);
    if (!m) return null;
    var h = +m[1], mi = m[2] ? +m[2] : 0;
    if (h > 23 || mi > 59) return null;
    if (m[4] && (+m[4] > 23 || (m[5] && +m[5] > 59))) return null;
    if (!m[2] && !m[3] && !m[4] && !m[6]) return null; // a bare number is decided by the caller
    var ap = m[3] || m[6] || '';
    var hh = h;
    if (ap.charAt(0) === 'p' && h < 12) hh = h + 12;
    else if (ap.charAt(0) === 'a' && h === 12) hh = 0;
    else if (!ap && h >= 1 && h <= 7) hh = h + 12; // no am/pm: 1 to 7 means afternoon or evening
    return { text: txt.replace('-', '\u2013'), min: hh * 60 + mi };
  }

  // ---------- the year ----------
  function candidates(m, d, ty) {
    var out = [];
    for (var y = ty - 4; y <= ty + 1; y++) { if (d <= daysIn(y, m)) out.push({ y: y, ms: dayMs(y, m, d) }); }
    return out;
  }
  // The year that puts the date nearest a given day (today when adding, the old date when editing).
  function nearestYear(m, d, near) {
    var t = near != null ? near : startOf(), best = null, gap = Infinity;
    candidates(m, d, new Date(t).getFullYear()).forEach(function (c) {
      var g = Math.abs(c.ms - t); if (g < gap) { gap = g; best = c.y; }
    });
    return best;
  }

  // ---------- one line ----------
  function isService(words, i) {
    var w = words[i];
    if (SERVICE_WORDS.indexOf(w) !== -1) return true;
    if (w === 'no' && words[i + 1] === 'show') return true;
    if (w === 'service' && /^(exchange|trade)$/.test(words[i + 1] || '')) return true;
    return false;
  }

  // The parts of a line, without the year: { name, svc, mon, day, time, tmin, amt, dep, note, status, mark }.
  function parseParts(text) {
    var raw = String(text == null ? '' : text).replace(/[\u00A0\u2007\u202F]/g, ' ');
    var mark = null;
    var lead = raw.match(LEAD_MARK);
    var rest = raw;
    if (lead && lead[0]) {
      var head = lead[0];
      if (/[xX]/.test(lead[1] || '') || /[\u2611\u2713\u2714\u2705\u25CF\u25C9]/.test(head)) mark = true;
      else if (lead[1] === ' ' || /[\u2610\u25CB\u25E6\u2612\u274C\u2717\u2718]/.test(head)) mark = false;
      rest = raw.slice(head.length);
    }
    var t = rest.toLowerCase().replace(/[\u2013\u2014]/g, '-').replace(/(\d)\s*-\s*(\d)/g, '$1-$2').replace(/[,;]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!t) return null;
    var re = new RegExp('^(.*?)\\s*\\b' + MONTH_RE + '\\s*(\\d{1,2})(?:st|nd|rd|th)?(?![\\d:])(?:\\s+(20\\d\\d)(?![\\d:.]))?(.*)$');
    var m = t.match(re);
    if (!m) return null;
    var month = MONTHS[m[2]], day = parseInt(m[3], 10);
    var year = m[4] ? +m[4] : null; // "dec 11 2026": a year typed right after the day
    m[4] = m[5];
    if (!(day >= 1 && day <= daysIn(2028, month))) return null; // Feb 29 is checked again once the year is known

    // name and service come before the date
    var words = m[1].trim().split(' ').filter(Boolean);
    // a year can sit anywhere: "2026 ava nails dec 11" or "ava nails dec 11 105 2026"
    words = words.filter(function (w) { if (!year && /^20[2-3]\d$/.test(w)) { year = +w; return false; } return true; });
    if (!words.length) return null;
    if (words.length === 1 && SERVICE_WORDS.indexOf(words[0]) !== -1) return null;
    var si = -1;
    for (var i = 1; i < words.length; i++) { if (isService(words, i)) { si = i; break; } }
    var nameWords = si === -1 ? words : words.slice(0, si);
    var svcWords = si === -1 ? [] : words.slice(si);

    // everything after the date
    var after = m[4].replace(/(\d)\s+(am|pm)\b/g, '$1$2').trim();
    var toks = after ? after.split(' ') : [];
    var time = null, tmin = null, status = '', notes = [], money = [];
    var depSeen = false, depSent = null, inlineCross = false, depCheck = false, priceCheck = false;
    var leadMark = mark;
    var DEPSTATE = /^(sent|received|recieved|in|done|paid|not|no)$/;

    for (var k = 0; k < toks.length; k++) {
      var orig = toks[k];
      if (orig.replace(CHECKS, '') !== orig) {
        // a check mark belongs to the deposit when it sits on or right after the deposit words, else to the price
        var bare = strip(orig), before = strip(toks[k - 1]);
        if (DEPWORD.test(bare) || (DEPSTATE.test(bare) && (depSeen || DEPWORD.test(before))) || (!bare && (DEPWORD.test(before) || (depSeen && DEPSTATE.test(before))))) depCheck = true;
        else priceCheck = true;
      }
      if (orig.replace(CROSSES, '') !== orig) inlineCross = true;
      if (/!$/.test(orig.replace(CHECKS, '').replace(CROSSES, ''))) notes.push('!');
      var tok = strip(orig).replace(/^[(]+|[)]+$/g, '');
      if (!tok) continue;
      var next = strip(toks[k + 1]);

      if (DEPWORD.test(tok)) { depSeen = true; continue; }
      if (depSeen && (tok === 'not' || tok === 'no') && /^(sent|paid|received|recieved|in)$/.test(next)) { depSent = false; k++; continue; }
      if (depSeen && /^(sent|received|recieved|in|done)$/.test(tok)) { if (depSent == null) depSent = true; continue; }
      if (depSeen && /^(pending|needed|need)$/.test(tok)) { depSent = false; continue; }
      if (tok === 'no' && DEPWORD.test(next)) { depSeen = true; depSent = false; k++; continue; }
      if (/^(paid|pd)$/.test(tok)) { if (depSeen) { if (depSent == null) depSent = true; } else mark = true; continue; }
      if (tok === 'no' && next === 'show') { status = 'noshow'; k++; continue; }
      if (/^(noshow|no-show)$/.test(tok)) { status = 'noshow'; continue; }
      if (tok === 'service' && /^(exchange|trade)$/.test(next)) { status = 'exchange'; k++; continue; }
      if (/^(exchange|trade)$/.test(tok)) { status = 'exchange'; continue; }

      if (!year && /^20[2-3]\d$/.test(tok)) { year = +tok; continue; } // 202x is the year, never a price
      var dollar = tok.match(/^\$(\d+(?:\.\d{1,2})?)\$?$/) || tok.match(/^(\d+(?:\.\d{1,2})?)\$$/);
      if (dollar) { money.push({ i: k, val: parseFloat(dollar[1]), dollar: true }); continue; }
      var plain = tok.match(/^(\d+(?:\.\d{1,2})?)$/);
      if (plain) {
        var val = parseFloat(plain[1]);
        var whole = /^\d{1,2}$/.test(plain[1]);
        if (!time && whole && val >= 1 && val <= 12) { time = plain[1]; tmin = (val <= 7 ? val + 12 : val) * 60; continue; }
        if (!time && /^\d{1,2}\.\d{2}$/.test(plain[1]) && val < 13) {
          var ti0 = timeInfo(plain[1].replace('.', ':'));
          if (ti0) { time = ti0.text; tmin = ti0.min; continue; }
        }
        money.push({ i: k, val: val }); continue;
      }
      var ti = !time && timeInfo(tok);
      if (ti) { time = ti.text; tmin = ti.min; continue; }
      if (SERVICE_WORDS.indexOf(tok) !== -1 && !notes.length && money.length === 0) { svcWords.push(tok); continue; }
      notes.push(tok);
    }

    // Which amount is the price, which is a deposit ("$60 deposit"), which is a side note ("$10 change").
    var price = null, depAmt = null;
    money.forEach(function (mo) {
      var nx = strip(toks[mo.i + 1]), pv = strip(toks[mo.i - 1]);
      // "$60 deposit" or "deposit 40" is the deposit; a bigger plain number next to the word is still the price
      if ((DEPWORD.test(nx) || DEPWORD.test(pv)) && (mo.dollar || mo.val < 75) && depAmt == null) { depAmt = mo.val; depSeen = true; return; }
      if (NOTEWORD.test(nx)) {
        var ix = notes.indexOf(nx);
        if (ix !== -1) notes.splice(ix, 1, money0(mo.val) + ' ' + nx); else notes.push(money0(mo.val) + ' ' + nx);
        return;
      }
      price = mo.val; // the last plain amount on the line is the price
    });
    var dep = null;
    if (depSeen) {
      var sent = depSent;
      if (sent == null && inlineCross) sent = false;
      if (sent == null && depCheck) sent = true;
      if (priceCheck) { if (sent == null) sent = true; else if (mark == null) mark = true; } // "deposit sent 105✓": paid
      dep = { sent: sent, amt: depAmt };
    } else if (priceCheck && mark == null) {
      mark = true; // a check mark by the price, with no deposit on the line, means paid
    }

    var svc = svcWords.join(' ');
    if (/\bno show\b|\bno-?show\b/.test(svc)) { status = 'noshow'; svc = svc.replace(/\s*\bno[ -]?show\b\s*/, ' ').trim(); }
    if (/\b(exchange|trade)\b/.test(svc)) { status = 'exchange'; svc = svc.replace(/\s*\b(service )?(exchange|trade)\b\s*/, ' ').trim(); }

    return {
      name: nameWords.map(cap).join(' ').slice(0, 60),
      svc: svc.slice(0, 40),
      mon: month, day: day,
      time: time, tmin: tmin,
      amt: price,
      dep: dep,
      note: notes.join(' ').replace(/\s+/g, ' ').trim().slice(0, 80),
      status: status,
      mark: mark,
      leadMark: leadMark,
      year: year
    };
  }
  function money0(n) { return '$' + (Math.round(n * 100) / 100); }

  function finish(p, y) {
    if (y == null || p.day > daysIn(y, p.mon)) return null;
    return { name: p.name, svc: p.svc, date: iso(y, p.mon, p.day), time: p.time, tmin: p.tmin, amt: p.amt, dep: p.dep, note: p.note, status: p.status, paid: p.mark };
  }

  // One typed line. opts.near: a day (ms) to pick the year nearest to; default today.
  function parseLine(text, opts) {
    opts = opts || {};
    var p = parseParts(text);
    if (!p) return null;
    var near = opts.near != null ? opts.near : startOf(opts.today);
    return finish(p, p.year || nearestYear(p.mon, p.day, near));
  }

  // ---------- a whole pasted note ----------
  // Her note has no years. It is newest first: bookings at the top in any order, then the past going back.
  // So each line takes the latest year that keeps it at or before the line above it (give or take a few
  // weeks, in case two lines are swapped). The other order is tried too, and whichever fits better wins.
  function walkYears(list, t0) {
    var ty = new Date(t0).getFullYear(), prev = null, back = 0, years = [];
    list.forEach(function (p) {
      var limit = (prev == null || prev > t0) ? t0 + 200 * DAY : prev + 45 * DAY;
      // A line with a price and no time or deposit is a visit that already happened.
      if (p.amt != null && !p.time && !p.dep && !p.status) limit = Math.min(limit, t0);
      var cs = candidates(p.mon, p.day, ty), pick = null;
      if (p.year) { cs = [{ y: p.year, ms: dayMs(p.year, p.mon, p.day) }]; limit = Infinity; } // the year she typed wins
      cs.forEach(function (c) { if (c.ms <= limit && (!pick || c.ms > pick.ms)) pick = c; });
      if (!pick) pick = cs[0];
      if (prev != null && prev <= t0 && pick.ms > prev + DAY) back++; // a past line newer than the one above it
      prev = pick.ms;
      years.push(pick.y);
    });
    return { years: years, back: back };
  }
  function assignYears(parts, today) {
    var t0 = startOf(today);
    var down = walkYears(parts, t0);
    var up = walkYears(parts.slice().reverse(), t0);
    if (parts.length > 2 && up.back * 2 < down.back) return { years: up.years.reverse(), order: 'oldest-first' };
    return { years: down.years, order: 'newest-first' };
  }

  // A pasted note. opts.today, opts.marks (line index -> true/false, from the pasted checklist if it carried ticks).
  // Returns { visits, skipped, repeats, stopped, order, ticks } (ticks: lines whose checklist tick came across).
  function parseNote(text, opts) {
    opts = opts || {};
    var lines = String(text || '').split(/\r?\n/);
    var parts = [], skipped = [], stopped = 0, ticks = 0;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (!line.trim()) continue;
      var tags = line.match(/(^|\s)#[^\s#]+/g);
      if ((tags && tags.length >= 2) || /^\s*#[^\s#]/.test(line)) { stopped = lines.slice(i).filter(function (l) { return l.trim(); }).length; break; }
      var p = parseParts(line);
      if (!p) { skipped.push(line.trim()); continue; }
      if (opts.marks && opts.marks[i] != null && p.leadMark == null) { p.mark = opts.marks[i]; p.leadMark = opts.marks[i]; }
      if (p.leadMark != null) ticks++;
      p.src = line.trim().slice(0, 160);
      parts.push(p);
    }
    var ys = assignYears(parts, opts.today);
    var visits = [], seen = {}, repeats = 0;
    parts.forEach(function (p, j) {
      var v = finish(p, ys.years[j]);
      if (!v) { skipped.push(p.src); return; }
      v.src = p.src;
      var key = sameKey(v);
      if (seen[key]) { repeats++; return; }
      seen[key] = true;
      visits.push(v);
    });
    return { visits: visits, skipped: skipped, repeats: repeats, stopped: stopped, order: ys.order, ticks: ticks };
  }
  function sameKey(v) {
    return [v.name.toLowerCase(), v.date, v.time || '', v.amt == null ? '' : v.amt, v.status || ''].join('|');
  }

  // Back to the way she types it, for editing and the text copy.
  function formatLine(v) {
    var p = dateParts(v.date);
    var bits = [v.name.toLowerCase()];
    if (v.svc) bits.push(v.svc);
    if (v.status === 'noshow') bits.push('no show');
    if (v.status === 'exchange') bits.push('service exchange');
    bits.push(MON[p.m].toLowerCase() + ' ' + p.d);
    if (Math.abs(isoToMs(v.date) - startOf()) > 200 * DAY) bits.push(String(p.y)); // a far-off date keeps its year when edited
    if (v.time) bits.push(v.time.replace('\u2013', '-'));
    if (v.amt != null) bits.push(String(v.amt));
    if (v.dep) {
      var d = (v.dep.amt != null ? '$' + v.dep.amt + ' ' : '') + 'deposit';
      if (v.dep.sent === true) d += ' sent';
      else if (v.dep.sent === false) d += ' not sent';
      bits.push(d);
    }
    if (v.note) bits.push(v.note);
    return bits.join(' ');
  }

  var api = { parseLine: parseLine, parseParts: parseParts, parseNote: parseNote, assignYears: assignYears, formatLine: formatLine, dateParts: dateParts, isoToMs: isoToMs, iso: iso, startOf: startOf, nearestYear: nearestYear, timeInfo: timeInfo, sameKey: sameKey, MON: MON };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NBParse = api;
})(this);
