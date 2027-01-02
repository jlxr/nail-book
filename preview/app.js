/* Nail Book: the screen. Data lives only in this phone's storage. */
(function () {
  'use strict';
  var P = window.NBParse, M = window.NBModel;
  // A half-updated page (new script, old page from the phone's cache): load the fresh page once.
  if (!document.getElementById('viewCal')) {
    try { if (!sessionStorage.getItem('nb-reloaded')) { sessionStorage.setItem('nb-reloaded', '1'); location.reload(); } } catch (e) { /* ignore */ }
    return;
  }
  // VERSION must match version.json, sw.js and the ?v= links in index.html (tests/test.js checks).
  var VERSION = '2027.01.02-9';
  var KEY = 'nailbook.v2', OLD_KEY = 'nailbook.v1', COPIES = 'nailbook.copies';
  var MONTHFULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var DAY = 86400000;
  var $ = function (id) { return document.getElementById(id); };

  // ---------- storage ----------
  // nailbook.v2 holds the book. The first version's nailbook.v1 is never changed or deleted.
  function readJson(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function fresh() { return { app: 'nail-book', version: 2, visits: [], lastFileBackup: null, changedAt: null, snoozeUntil: null, notice: null }; }
  function load() {
    var s = readJson(KEY);
    if (s && Array.isArray(s.visits)) return s;
    var old = readJson(OLD_KEY);
    var st = fresh();
    if (old && Array.isArray(old.visits) && old.visits.length) {
      var mig = M.migrateV1(old, new Date());
      st.visits = mig.visits;
      st.lastFileBackup = old.lastBackup || null;
      st.upgradedAt = new Date().toISOString();
      st.changedAt = st.upgradedAt;
      if (mig.fixed) st.notice = { kind: 'years', fixed: mig.fixed, ticked: mig.ticked };
      try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* saved again on the next change */ }
      addCopy(mig.before, 'Before the update');
    }
    return st;
  }
  var copyTimer = null;
  function save() {
    store.changedAt = new Date().toISOString();
    try { localStorage.setItem(KEY, JSON.stringify(store)); }
    catch (e) { say('Couldn\u2019t save on this phone. Try freeing some space.', true); return false; }
    clearTimeout(copyTimer);
    copyTimer = setTimeout(function () { addCopy(store.visits); }, 1200);
    return true;
  }
  // A copy on this phone after every change: the newest 12, one per 10 minutes.
  function readCopies() { var c = readJson(COPIES); return Array.isArray(c) ? c : []; }
  function addCopy(visits, label) {
    var list = readCopies();
    var now = Date.now();
    var item = { at: new Date(now).toISOString(), n: visits.length, label: label || '', visits: visits };
    if (!label && list.length && !list[0].label && now - Date.parse(list[0].at) < 10 * 60000) list[0] = item;
    else list.unshift(item);
    // keep the "before the update" copy as long as possible
    while (list.length > 12) {
      var drop = -1;
      for (var i = list.length - 1; i >= 0; i--) { if (!list[i].label) { drop = i; break; } }
      list.splice(drop === -1 ? list.length - 1 : drop, 1);
    }
    for (var tries = 0; tries < 12; tries++) {
      try { localStorage.setItem(COPIES, JSON.stringify(list)); return; }
      catch (e) { if (list.length <= 1) return; list.pop(); }
    }
  }
  var store = load();
  // First run of a new version: keep a copy of the book on this phone before anything else runs,
  // so an update can always be undone from Menu > Earlier copies. Only one such copy is kept.
  if (store.appVersion !== VERSION) {
    if (store.visits.length) {
      var kept = readCopies().filter(function (c) { return c.label !== 'Before an app update'; });
      try { localStorage.setItem(COPIES, JSON.stringify(kept)); } catch (e) { /* addCopy trims if full */ }
      addCopy(store.visits, 'Before an app update');
    }
    store.appVersion = VERSION;
    try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* saved again on the next change */ }
  }
  // One-time clean-up of a paste that had a year after each date (read as a price before this fix).
  if (!store.repairedYearPrice) {
    var rep = M.repairYearPrices(store.visits);
    store.repairedYearPrice = new Date().toISOString();
    if (rep.fixed || rep.removed) {
      addCopy(store.visits, 'Before the year fix');
      store.visits = rep.visits;
      if (!store.notice) store.notice = { kind: 'yearprice', fixed: rep.fixed, removed: rep.removed };
    }
    try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* saved again on the next change */ }
  }
  if (navigator.storage && navigator.storage.persist) { navigator.storage.persist().catch(function () {}); }

  var tab = 'book';
  var calMonth = M.todayIso().slice(0, 7), calDay = M.todayIso();
  var popId = null;
  var showAllLater = false;

  var HEART = '<svg viewBox="0 0 28 26" aria-hidden="true"><path d="M14 23.5 C6 18 2.5 13.5 2.5 9 C2.5 5.6 5 3 8.3 3 C10.6 3 12.6 4.3 14 6.3 C15.4 4.3 17.4 3 19.7 3 C23 3 25.5 5.6 25.5 9 C25.5 13.5 22 18 14 23.5 Z" fill="#FF9EB8" stroke="#5B3A29" stroke-width="2.2" stroke-linejoin="round"/><circle cx="10.6" cy="11" r="1.4" fill="#5B3A29"/><circle cx="17.4" cy="11" r="1.4" fill="#5B3A29"/><path d="M12 14 Q14 16 16 14" fill="none" stroke="#5B3A29" stroke-width="1.7" stroke-linecap="round"/><ellipse cx="8" cy="14" rx="2" ry="1.2" fill="#FF6F91" opacity="0.6"/><ellipse cx="20" cy="14" rx="2" ry="1.2" fill="#FF6F91" opacity="0.6"/></svg>';
  var CLOUD = '<svg viewBox="0 0 72 46" aria-hidden="true"><path d="M16 40 C7 40 3 34 5 28 C6 23 11 20 16 21 C17 12 25 7 33 9 C38 3 50 3 54 11 C62 10 69 16 67 25 C70 30 67 40 58 40 Z" fill="#FFFFFF" stroke="#5B3A29" stroke-width="2.5" stroke-linejoin="round"/><path d="M25 27 Q28 30 31 27" fill="none" stroke="#5B3A29" stroke-width="2" stroke-linecap="round"/><path d="M41 27 Q44 30 47 27" fill="none" stroke="#5B3A29" stroke-width="2" stroke-linecap="round"/><path d="M33.5 33 Q36 35 38.5 33" fill="none" stroke="#5B3A29" stroke-width="2" stroke-linecap="round"/><ellipse cx="22" cy="32" rx="3" ry="1.8" fill="#FF6F91" opacity="0.5"/><ellipse cx="50" cy="32" rx="3" ry="1.8" fill="#FF6F91" opacity="0.5"/><path d="M57 4 h5 l-5 6 h5" fill="none" stroke="#FFE9A0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M64 0.5 h3.5 l-3.5 4 h3.5" fill="none" stroke="#FFE9A0" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var CLOCK = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 4.6V8l2.3 1.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  // ---------- helpers ----------
  function money(n) { return '$' + (Math.round(n * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function today() { return M.todayIso(); }
  function niceDate(isoDate, withYear) {
    var p = P.dateParts(isoDate);
    var d = new Date(p.y, p.m, p.d);
    var s = DOW[d.getDay()] + ', ' + P.MON[p.m] + ' ' + p.d;
    if (withYear || (p.y !== new Date().getFullYear() && Math.abs(d.getTime() - Date.now()) > 200 * DAY)) s += ', ' + p.y;
    return s;
  }
  function dayLabel(isoDate) {
    var t = today();
    if (isoDate === t) return 'Today';
    if (isoDate === M.addDays(t, 1)) return 'Tomorrow';
    if (isoDate === M.addDays(t, -1)) return 'Yesterday';
    return niceDate(isoDate);
  }
  function monthName(key) { return MONTHFULL[+key.slice(5, 7) - 1] + (+key.slice(0, 4) !== new Date().getFullYear() ? ' ' + key.slice(0, 4) : ''); }
  // Hints show under the box only while she types; confirmations pop up briefly and go away.
  function hint(text, bad) { var m = $('msg'); m.textContent = text || ''; m.hidden = !text; m.classList.toggle('bad', !!bad); }
  var toastTimer = null;
  function say(text, bad) {
    if (bad) { hint(text, true); return; }
    var t = $('toast');
    t.textContent = text; t.hidden = false; t.classList.remove('out');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.add('out'); toastTimer = setTimeout(function () { t.hidden = true; }, 300); }, 2200);
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function isOwed(v) { return v.date < today() && !v.paid && !v.status; }

  // ---------- one visit row ----------
  // opts: { dated: show the date, onTick, open: false for no edit, preview: true for the live preview }
  function chip(cls, text, html) { var c = el('span', 'chip ' + cls); if (html) c.innerHTML = html; c.appendChild(document.createTextNode(text)); return c; }
  function depChip(v) {
    if (!v.dep) return null;
    var amt = v.dep.amt != null ? money(v.dep.amt) + ' ' : '';
    if (v.dep.sent === true) return chip('dep-yes', amt + 'deposit \u2713');
    if (v.dep.sent === false) return chip('dep-no', amt + 'deposit not sent');
    return chip('dep-maybe', amt + 'deposit');
  }
  function row(v, opts) {
    opts = opts || {};
    var owes = !opts.preview && isOwed(v);
    var future = v.date >= today();
    var li = el('li', 'item' + (owes ? ' owes' : '') + (v.status ? ' muted' : ''));
    var tick = el(opts.preview ? 'span' : 'button', 'tick' + (v.paid ? ' on' : ''));
    if (!opts.preview) {
      tick.type = 'button';
      tick.setAttribute('aria-pressed', v.paid ? 'true' : 'false');
      tick.setAttribute('aria-label', (v.paid ? 'Paid: ' : 'Not paid: ') + v.name + ', ' + niceDate(v.date));
      tick.addEventListener('click', function () { (opts.onTick || togglePaid)(v); });
    }
    if (v.paid) { var h = el('span', v.id && v.id === popId ? 'pop' : null); h.innerHTML = HEART; tick.appendChild(h); }
    else tick.appendChild(el('span', 'ring'));
    li.appendChild(tick);

    var interactive = !opts.preview && opts.open !== false;
    var body = el(interactive ? 'button' : 'div', 'body');
    if (interactive) {
      body.type = 'button';
      body.setAttribute('aria-label', 'Change ' + v.name + ', ' + niceDate(v.date));
      body.addEventListener('click', function () { openEdit(v); });
    }
    var txt = el('span', 'txt');
    txt.appendChild(el('span', 'title', v.name));
    var meta = el('span', 'meta');
    var timeRight = future && v.amt == null && v.time;
    if (opts.dated) meta.appendChild(el('span', 'when', opts.preview ? niceDate(v.date, true) : niceDate(v.date)));
    if (v.time && !timeRight) meta.appendChild(chip('time', v.time, CLOCK));
    if (v.svc) meta.appendChild(el('span', 'svc', v.svc));
    if (v.note) meta.appendChild(el('span', 'note', v.note));
    if (meta.childNodes.length) txt.appendChild(meta);
    body.appendChild(txt);

    // The right side is its own button: tapping the price changes just the price, right there.
    var right = el(interactive ? 'button' : 'span', 'right' + (interactive ? ' price-btn' : ''));
    if (interactive) {
      right.type = 'button';
      right.setAttribute('aria-label', (v.amt != null ? 'Change price ' + money(v.amt) : 'Add a price') + ' for ' + v.name);
      right.addEventListener('click', function (ev) { ev.stopPropagation(); editPrice(v, li, right); });
    }
    if (v.amt != null) right.appendChild(el('span', 'amt', money(v.amt)));
    else if (timeRight) right.appendChild(el('span', 'amt time-big', v.time));
    else if (v.status === 'noshow') right.appendChild(el('span', 'amt soft', 'No show'));
    else if (v.status === 'exchange') right.appendChild(el('span', 'amt soft', 'Trade'));
    else if (!future) right.appendChild(el('span', 'amt soft', owes ? 'add $' : '\u2013'));
    var dc = depChip(v);
    if (dc) right.appendChild(dc);
    if (v.amt != null && v.status) right.appendChild(chip('other', v.status === 'noshow' ? 'no show' : 'trade'));
    if (!right.childNodes.length && interactive) right.appendChild(el('span', 'amt soft', 'add $'));
    li.appendChild(body);
    if (right.childNodes.length) li.appendChild(right);
    return li;
  }
  function editPrice(v, li, right) {
    var box = el('span', 'right price-edit');
    var inp = el('input', 'price-input');
    inp.type = 'text'; inp.inputMode = 'decimal'; inp.enterKeyHint = 'done';
    inp.setAttribute('aria-label', 'Price for ' + v.name);
    inp.placeholder = '$';
    inp.value = v.amt != null ? String(v.amt) : '';
    box.appendChild(inp);
    li.replaceChild(box, right);
    var done = false;
    function finish(keep) {
      if (done) return; done = true;
      if (keep) {
        var raw = inp.value.replace(/[$,\s]/g, '');
        var val = raw === '' ? null : parseFloat(raw);
        if (raw !== '' && !(val >= 0 && /^\d+(\.\d{1,2})?$/.test(raw))) { say('That price didn\u2019t look right, so nothing changed.', false); render(); return; }
        if (val !== v.amt) { v.amt = val; save(); say(v.name + (val == null ? ': price taken off' : ': ' + money(val))); }
      }
      render();
    }
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); finish(true); } else if (e.key === 'Escape') finish(false); });
    inp.addEventListener('blur', function () { finish(true); });
    inp.focus(); inp.select();
  }
  function cloudCard(title, sub) {
    var c = el('div', 'cloud');
    var art = el('span'); art.innerHTML = CLOUD; c.appendChild(art);
    var t = el('div');
    t.appendChild(el('div', 'cloud-title', title));
    t.appendChild(el('div', 'cloud-sub', sub));
    c.appendChild(t);
    return c;
  }
  function head(title, hint, cls) {
    var h = el('div', 'sec-head');
    var h2 = el('h2', cls || null, title);
    h.appendChild(h2);
    if (hint) h.appendChild(el('span', 'hint', hint));
    return h;
  }
  function section(title, hint, visits, cls, opts) {
    var s = el('section', 'sec ' + (cls || ''));
    s.appendChild(head(title, hint));
    s.appendChild(list(visits, opts));
    return s;
  }
  // A list, with a small day heading wherever the day changes (opts.byDay).
  function list(visits, opts) {
    opts = opts || {};
    var ul = el('ul', 'list');
    var last = null;
    visits.forEach(function (v) {
      if (opts.byDay && v.date !== last) { ul.appendChild(el('li', 'dayhead', dayLabel(v.date))); last = v.date; }
      ul.appendChild(row(v, opts));
    });
    return ul;
  }
  function fold(title, count, build, cls) {
    var d = el('details', 'sec fold ' + (cls || ''));
    var sm = el('summary', 'sec-head');
    sm.appendChild(el('h2', null, title + ' (' + count + ')'));
    sm.appendChild(el('span', 'hint show', ''));
    d.appendChild(sm);
    d.addEventListener('toggle', function () { if (d.open && !d.dataset.built) { d.dataset.built = '1'; d.appendChild(build()); } });
    return d;
  }

  // ---------- render ----------
  function render() {
    var view = M.buildView(store.visits, new Date());
    $('monthLabel').textContent = MONTHFULL[+view.month.slice(5, 7) - 1];
    $('monthTotal').textContent = money(view.monthTotal);
    $('monthCount').textContent = plural(view.monthCount, 'paid visit', 'paid visits');
    $('owedTotal').textContent = money(view.owedTotal);
    $('owedCount').textContent = view.owedCount ? plural(view.owedCount, 'client', 'clients') + (view.owedNoAmount ? ' \u00b7 ' + view.owedNoAmount + ' no price' : '') : 'All paid up \u2665';

    var lists = $('lists');
    lists.textContent = '';
    if (!store.visits.length) {
      lists.appendChild(cloudCard('No visits yet', 'Type one above, or bring in your note from the \u22EF menu.'));
    }
    if (view.owes.length) lists.appendChild(section('Owes', plural(view.owes.length, 'unpaid', 'unpaid'), view.owes, 'owes', { dated: true }));


    if (view.todayList.length) lists.appendChild(section('Today', niceDate(view.today), view.todayList, 'today'));
    var weekHint = view.week.length ? plural(view.week.length, 'booked', 'booked') : 'nothing booked';
    if (store.visits.length) {
      var ws = el('section', 'sec week');
      ws.appendChild(head('This week', weekHint));
      if (view.week.length) ws.appendChild(list(view.week, { byDay: true }));
      else ws.appendChild(el('p', 'empty', 'Nothing booked in the next 7 days.'));
      lists.appendChild(ws);
    }
    if (view.later.length) {
      var ls = el('section', 'sec up');
      ls.appendChild(head('Upcoming', plural(view.later.length, 'booked', 'booked')));
      var shown = showAllLater ? view.later : view.later.slice(0, 15);
      ls.appendChild(list(shown, { byDay: true }));
      if (shown.length < view.later.length) {
        var more = el('button', 'ghost more', 'Show all ' + view.later.length);
        more.type = 'button';
        more.addEventListener('click', function () { showAllLater = true; render(); });
        ls.appendChild(more);
      }
      lists.appendChild(ls);
    }
    if (view.thisMonthDone.length) {
      var paidNow = M.sum(view.thisMonthDone.filter(function (v) { return v.paid; }));
      lists.appendChild(section('Earlier this month', money(paidNow) + ' paid', view.thisMonthDone, 'paid', { byDay: true }));
    }
    if (view.earlierCount) {
      lists.appendChild(fold('Earlier', view.earlierCount, function () {
        var wrap = el('div', 'earlier-wrap');
        view.earlierGroups.forEach(function (g) {
          var s = el('div', 'sub-sec');
          s.appendChild(head(monthName(g.key), money(g.total), 'small'));
          s.appendChild(list(g.visits, { byDay: true }));
          wrap.appendChild(s);
        });
        return wrap;
      }, 'earlier'));
    }
    if (tab === 'cal') renderCal();
    popId = null;
    showNotice();
  }

  // ---------- calendar ----------
  function dotFor(v) {
    if (v.status) return 'other';
    if (v.paid) return 'paid';
    if (v.date < today()) return 'owes';
    return 'up';
  }
  function renderCal() {
    var cm = M.calendarMonth(store.visits, calMonth, new Date());
    $('calMonth').textContent = monthName(calMonth).replace(/ \d{4}$/, '') + (calMonth.slice(0, 4) !== String(new Date().getFullYear()) ? ' ' + calMonth.slice(0, 4) : '');
    var bits = [];
    if (cm.paidTotal) bits.push(money(cm.paidTotal) + ' paid');
    bits.push(plural(cm.visitCount, 'visit', 'visits'));
    $('calSum').textContent = bits.join(' \u00b7 ');
    var grid = $('calGrid');
    grid.textContent = '';
    for (var r = 0; r < cm.cells.length; r += 7) {
      var rowEl = el('div', 'cal-row');
      rowEl.setAttribute('role', 'row');
      cm.cells.slice(r, r + 7).forEach(function (c) {
        if (!c) { var blank = el('span', 'cal-cell blank'); blank.setAttribute('role', 'gridcell'); rowEl.appendChild(blank); return; }
        var b = el('button', 'cal-cell' + (c.iso === cm.today ? ' today' : '') + (c.iso === calDay ? ' sel' : '') + (c.visits.length ? ' has' : ''));
        b.type = 'button';
        b.setAttribute('role', 'gridcell');
        b.setAttribute('aria-label', niceDate(c.iso) + (c.visits.length ? ', ' + plural(c.visits.length, 'visit', 'visits') : ''));
        b.setAttribute('aria-selected', c.iso === calDay ? 'true' : 'false');
        b.appendChild(el('span', 'num', String(c.d)));
        var dots = el('span', 'dots');
        c.visits.slice(0, 3).forEach(function (v) { dots.appendChild(el('i', 'dot ' + dotFor(v))); });
        if (c.visits.length > 3) dots.appendChild(el('span', 'plus-n', '+' + (c.visits.length - 3)));
        b.appendChild(dots);
        b.addEventListener('click', function () { calDay = c.iso; renderCal(); });
        rowEl.appendChild(b);
      });
      grid.appendChild(rowEl);
    }
    var box = $('calDay');
    box.textContent = '';
    if (calDay.slice(0, 7) !== calMonth) return;
    var dayVisits = store.visits.filter(function (v) { return v.date === calDay; }).sort(M.byWhenAsc);
    var s = el('section', 'sec day');
    var paid = M.sum(dayVisits.filter(function (v) { return v.paid; }));
    s.appendChild(head(dayLabel(calDay) === niceDate(calDay) ? niceDate(calDay) : dayLabel(calDay) + ', ' + niceDate(calDay).replace(/^\w+, /, ''), paid ? money(paid) + ' paid' : (dayVisits.length ? plural(dayVisits.length, 'visit', 'visits') : '')));
    if (dayVisits.length) s.appendChild(list(dayVisits, {}));
    else s.appendChild(el('p', 'empty', 'Nothing on this day.'));
    var add = el('button', 'ghost more', 'Add a visit on this day');
    add.type = 'button';
    add.addEventListener('click', function () { openNew(calDay); });
    s.appendChild(add);
    box.appendChild(s);
  }
  $('calPrev').addEventListener('click', function () { calMonth = M.shiftMonth(calMonth, -1); calDay = calMonth + '-01'; if (calMonth === today().slice(0, 7)) calDay = today(); renderCal(); });
  $('calNext').addEventListener('click', function () { calMonth = M.shiftMonth(calMonth, 1); calDay = calMonth + '-01'; if (calMonth === today().slice(0, 7)) calDay = today(); renderCal(); });

  function setTab(name) {
    tab = name;
    $('viewBook').hidden = name !== 'book';
    $('viewCal').hidden = name !== 'cal';
    $('tabBook').classList.toggle('on', name === 'book');
    $('tabCal').classList.toggle('on', name === 'cal');
    $('tabBook').setAttribute('aria-pressed', name === 'book' ? 'true' : 'false');
    $('tabCal').setAttribute('aria-pressed', name === 'cal' ? 'true' : 'false');
    if (name === 'cal') renderCal();
    window.scrollTo(0, 0);
  }
  $('tabBook').addEventListener('click', function () { setTab('book'); });
  $('tabCal').addEventListener('click', function () { setTab('cal'); });

  // ---------- add, with a live preview ----------
  function showPreview(ul, v) {
    ul.textContent = '';
    if (!v) { ul.hidden = true; return; }
    ul.appendChild(row(v, { preview: true, dated: true }));
    ul.hidden = false;
  }
  $('addInput').addEventListener('input', function () {
    var txt = this.value.trim();
    var v = txt ? P.parseLine(txt) : null;
    if (v) v.paid = !!v.paid;
    showPreview($('addPreview'), v);
    if (!txt) hint('');
    else if (!v) hint('Keep going: a name, then the date, like ava nails jan 12 6pm');
    else hint('Looks right? Tap + to add it. Price, time and deposit find their own spot.');
  });
  $('addInput').addEventListener('focus', function () { if (!this.value.trim()) hint('Like: ava nails jan 12 6pm, or ava removal dec 11 40'); });
  $('addInput').addEventListener('blur', function () { if (!this.value.trim()) hint(''); });
  $('addForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var input = $('addInput');
    var v = P.parseLine(input.value);
    if (!v) { hint('Try it like: ava nails jan 12 6pm, or ava nails dec 11 105', true); return; }
    v.id = newId(); v.created = Date.now(); v.paid = !!v.paid; v.src = input.value.trim().slice(0, 160);
    store.visits.push(v);
    if (!save()) { store.visits.pop(); return; }
    input.value = '';
    showPreview($('addPreview'), null);
    hint('');
    say('Added ' + v.name + ', ' + niceDate(v.date) + (v.time ? ' at ' + v.time : '') + (v.amt != null ? ', ' + money(v.amt) : ''));
    input.blur();
    render();
  });

  function togglePaid(v) {
    v.paid = !v.paid;
    popId = v.paid ? v.id : null;
    save();
    say(v.name + (v.paid ? ' is paid' : ' marked not paid'));
    render();
  }

  // ---------- change a visit (sheet at the top, so the preview stays in view above the keyboard) ----------
  var editing = null, draft = null;
  function openEdit(v) {
    editing = v;
    $('editTitle').textContent = 'Change visit';
    $('editDelete').hidden = false;
    $('editLine').value = P.formatLine(v);
    $('editPaid').checked = !!v.paid;
    $('editMsg').textContent = '';
    refreshEdit();
    $('editDialog').showModal();
  }
  function openNew(isoDate) {
    editing = null;
    $('editTitle').textContent = 'New visit';
    $('editDelete').hidden = true;
    var p = P.dateParts(isoDate);
    $('editLine').value = ' ' + P.MON[p.m].toLowerCase() + ' ' + p.d + ' ';
    $('editPaid').checked = false;
    $('editMsg').textContent = 'Type the name at the start, then the time or price.';
    refreshEdit();
    $('editDialog').showModal();
    var inp = $('editLine');
    setTimeout(function () { inp.focus(); try { inp.setSelectionRange(0, 0); } catch (e) { /* ignore */ } }, 50);
  }
  function editNear() { return editing ? P.isoToMs(editing.date) : undefined; }
  function refreshEdit() {
    var txt = $('editLine').value.trim();
    draft = txt ? P.parseLine(txt, { near: editNear() }) : null;
    if (draft) {
      if (draft.paid == null) draft.paid = $('editPaid').checked; else $('editPaid').checked = draft.paid;
      if (editing) draft.id = editing.id;
      $('editMsg').classList.remove('bad');
      if ($('editMsg').textContent.indexOf('Try it') === 0) $('editMsg').textContent = '';
    }
    showPreview($('editPreview'), draft || null);
    if (!draft) { $('editPreview').hidden = false; $('editPreview').appendChild(el('li', 'item ghostrow', txt ? 'Needs a name and a date, like ava nails jan 12 6pm' : 'Type a name and a date')); }
    var depState = !draft || !draft.dep ? 'none' : draft.dep.sent === true ? 'yes' : draft.dep.sent === false ? 'no' : '';
    Array.prototype.forEach.call(document.querySelectorAll('.seg button'), function (b) {
      var on = b.dataset.dep === depState;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  $('editLine').addEventListener('input', refreshEdit);
  $('editPaid').addEventListener('change', function () { if (draft) { draft.paid = this.checked; showPreview($('editPreview'), draft); } });
  Array.prototype.forEach.call(document.querySelectorAll('.seg button'), function (b) {
    b.addEventListener('click', function () {
      if (!draft) return;
      var keepAmt = draft.dep && draft.dep.amt != null ? draft.dep.amt : null;
      if (b.dataset.dep === 'none') draft.dep = null;
      else draft.dep = { sent: b.dataset.dep === 'yes', amt: keepAmt };
      $('editLine').value = P.formatLine(draft);
      refreshEdit();
    });
  });
  $('editForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var p = P.parseLine($('editLine').value, { near: editNear() });
    if (!p) { $('editMsg').textContent = 'Try it like: ava nails jan 12 6pm'; $('editMsg').classList.add('bad'); return; }
    var paid = $('editPaid').checked;
    var target = editing;
    if (!target) { target = { id: newId(), created: Date.now() }; store.visits.push(target); }
    ['name', 'svc', 'date', 'time', 'tmin', 'amt', 'dep', 'note', 'status'].forEach(function (k) { target[k] = p[k]; });
    target.paid = paid;
    target.src = $('editLine').value.trim().slice(0, 160);
    save();
    $('editDialog').close();
    say((editing ? 'Saved ' : 'Added ') + target.name);
    if (tab === 'cal') { calDay = target.date; calMonth = target.date.slice(0, 7); }
    render();
  });
  $('editCancel').addEventListener('click', function () { $('editDialog').close(); });
  $('editDelete').addEventListener('click', function () {
    if (!editing) return;
    if (!window.confirm('Delete ' + editing.name + ', ' + niceDate(editing.date) + '?')) return;
    var gone = editing;
    store.visits = store.visits.filter(function (v) { return v.id !== gone.id; });
    save();
    $('editDialog').close();
    say('Deleted ' + gone.name);
    render();
  });

  // ---------- import from her note ----------
  var pending = [], fixes = [], marksFromPaste = null, sawTicks = false, previewTimer = null;
  // If the paste carried a checklist (as web pages and some apps do), read which lines were ticked.
  function marksFromHtml(html, text) {
    try {
      var doc = new DOMParser().parseFromString(html, 'text/html');
      var items = [];
      Array.prototype.forEach.call(doc.querySelectorAll('li, p, div'), function (n) {
        if (n.querySelector('li, p, div')) return;
        var t = (n.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
        if (!t) return;
        var cls = ((n.className || '') + ' ' + ((n.parentNode && n.parentNode.className) || '')).toLowerCase();
        var box = n.querySelector('input[type=checkbox]');
        var mark = null;
        if (box) mark = box.hasAttribute('checked');
        else if (/(^|[\s-])(checked|done|complete)/.test(cls) && !/unchecked/.test(cls)) mark = true;
        else if (/unchecked|todo/.test(cls)) mark = false;
        var aria = n.getAttribute('aria-checked') || n.getAttribute('data-checked');
        if (aria === 'true') mark = true; else if (aria === 'false') mark = false;
        items.push({ t: t, mark: mark });
      });
      if (!items.some(function (i) { return i.mark != null; })) return null;
      var lines = text.split(/\r?\n/), out = {}, j = 0;
      lines.forEach(function (line, i) {
        var t = line.replace(/\s+/g, ' ').trim().toLowerCase();
        if (!t) return;
        for (var k = j; k < items.length; k++) { if (items[k].t === t) { if (items[k].mark != null) out[i] = items[k].mark; j = k + 1; return; } }
      });
      return out;
    } catch (e) { return null; }
  }
  $('importText').addEventListener('paste', function (ev) {
    var html = ev.clipboardData && ev.clipboardData.getData('text/html');
    var text = ev.clipboardData && ev.clipboardData.getData('text/plain');
    marksFromPaste = html && text ? marksFromHtml(html, text) : null;
    setTimeout(previewImport, 30);
  });
  $('importText').addEventListener('input', function () { clearTimeout(previewTimer); previewTimer = setTimeout(previewImport, 350); });
  function previewImport() {
    var text = $('importText').value;
    if (!text.trim()) { $('importResult').hidden = true; setAdd(); return; }
    var r = P.parseNote(text, { today: new Date(), marks: marksFromPaste });
    var m = M.matchImport(store.visits, r.visits);
    sawTicks = r.ticks > 0;
    pending = m.fresh.map(function (v, i) { v.id = newId(); v.created = Date.now() + i; v.ticked = v.paid; return v; });
    fixes = m.yearFixes;
    applyPastToggle();
    var bits = [plural(pending.length, 'new visit', 'new visits') + ' found.'];
    if (m.same) bits.push((m.same === 1 ? '1 line is' : m.same + ' lines are') + ' already in your book' + (fixes.length ? ' (' + plural(fixes.length, 'year', 'years') + ' corrected)' : '') + '.');
    if (r.repeats) bits.push(plural(r.repeats, 'repeated line was', 'repeated lines were') + ' left out.');
    if (r.stopped) bits.push('Stopped at your hashtags.');
    if (pending.length) bits.push(sawTicks ? 'Your ticks came across. Check them below.' : 'Ticks don\u2019t come across from Notes, so check who\u2019s paid: tap a heart to change it.');
    $('importSummary').textContent = bits.join(' ');
    $('importPastRow').hidden = !pending.some(function (v) { return v.date < today() && v.ticked == null && !v.status; });
    var box = $('importSkippedBox');
    if (r.skipped.length) {
      box.hidden = false;
      $('importSkippedHead').textContent = plural(r.skipped.length, 'line', 'lines') + ' not understood, left out';
      $('importSkipped').textContent = r.skipped.slice(0, 30).join(' \u00b7 ') + (r.skipped.length > 30 ? ' and ' + (r.skipped.length - 30) + ' more' : '');
    } else box.hidden = true;
    $('importResult').hidden = false;
    $('importText').rows = 3;
    drawImportList();
    setAdd();
  }
  function applyPastToggle() {
    var t = today(), on = $('importPast').checked;
    pending.forEach(function (v) {
      if (v.ticked != null) { v.paid = v.ticked; return; }
      v.paid = on && v.date < t && !v.status;
    });
  }
  function drawImportList() {
    var ul = $('importList');
    ul.textContent = '';
    pending.slice().sort(function (a, b) { return -M.byWhenAsc(a, b); }).forEach(function (v) {
      ul.appendChild(row(v, { open: false, dated: true, onTick: function (x) { x.paid = !x.paid; x.ticked = x.paid; drawImportList(); } }));
    });
  }
  function setAdd() {
    var n = pending.length + fixes.length;
    $('importAdd').disabled = !n;
    $('importAdd').textContent = pending.length ? 'Add ' + pending.length : (fixes.length ? 'Fix ' + plural(fixes.length, 'year', 'years') : 'Add');
  }
  $('importPast').addEventListener('change', function () { applyPastToggle(); drawImportList(); });
  $('openImport').addEventListener('click', function () {
    if ($('moreDialog').open) $('moreDialog').close();
    $('importText').value = ''; $('importText').rows = 5; $('importResult').hidden = true; pending = []; fixes = []; marksFromPaste = null; setAdd();
    $('importDialog').showModal();
  });
  $('importCancel').addEventListener('click', function () { $('importDialog').close(); });
  $('importAdd').addEventListener('click', function () {
    if (!pending.length && !fixes.length) return;
    var before = store.visits.slice();
    var n = pending.length;
    pending.forEach(function (v) { delete v.ticked; });
    fixes.forEach(function (f) { f.existing.date = f.date; });
    store.visits = store.visits.concat(pending);
    if (!save()) { store.visits = before; return; }
    pending = []; fixes = [];
    $('importDialog').close();
    say(n ? 'Imported ' + plural(n, 'visit', 'visits') : 'Years fixed');
    render();
  });

  // ---------- notices: the update, and a weekly copy to Files ----------
  var noticeAction = null;
  function showNotice() {
    var box = $('notice');
    var n = store.notice;
    if (n && n.kind === 'years') {
      $('noticeText').textContent = 'Nail Book got an update. ' + plural(n.fixed, 'visit', 'visits') + ' from your import had the wrong year (last January was showing as next January), so ' + (n.fixed === 1 ? 'it\u2019s' : 'they\u2019re') + ' fixed' + (n.ticked ? ', and ' + n.ticked + ' of them are marked paid like the rest of your past visits' : '') + '.';
      $('noticeNo').textContent = 'Undo'; $('noticeYes').textContent = 'Looks good';
      noticeAction = function (yes) {
        if (!yes) {
          var c = readCopies().filter(function (x) { return x.label === 'Before the update'; })[0];
          if (c && window.confirm('Put the years back the way they were?')) { store.visits = c.visits; }
          else if (!c) { window.alert('The earlier copy isn\u2019t on this phone any more.'); }
        }
        store.notice = null; save(); render();
      };
      box.hidden = false; return;
    }
    if (n && n.kind === 'yearprice') {
      var bits = [];
      if (n.fixed) bits.push(plural(n.fixed, 'visit', 'visits') + ' from your last import had the year read as the price, so ' + (n.fixed === 1 ? 'it\u2019s' : 'they\u2019re') + ' fixed');
      if (n.removed) bits.push(plural(n.removed, 'repeat', 'repeats') + ' of visits already in your book ' + (n.removed === 1 ? 'was' : 'were') + ' taken out');
      $('noticeText').textContent = 'Nail Book got a fix. ' + bits.join(', and ') + '.';
      $('noticeNo').textContent = 'Undo'; $('noticeYes').textContent = 'Looks good';
      noticeAction = function (yes) {
        if (!yes) {
          var c = readCopies().filter(function (x) { return x.label === 'Before the year fix'; })[0];
          if (c && window.confirm('Put your book back the way it was before this fix?')) { store.visits = c.visits; }
          else if (!c) { window.alert('The earlier copy isn\u2019t on this phone any more.'); }
        }
        store.notice = null; save(); render();
      };
      box.hidden = false; return;
    }
    var last = store.lastFileBackup ? Date.parse(store.lastFileBackup) : 0;
    var changed = store.changedAt ? Date.parse(store.changedAt) : 0;
    var snoozed = store.snoozeUntil && Date.parse(store.snoozeUntil) > Date.now();
    if (store.visits.length >= 3 && changed > last && Date.now() - last > 7 * DAY && !snoozed) {
      $('noticeText').textContent = last ? 'Your copy in Files is ' + Math.floor((Date.now() - last) / DAY) + ' days old. Save a fresh one?' : 'Keep a copy in Files in case the phone is lost.';
      $('noticeNo').textContent = 'Not now'; $('noticeYes').textContent = 'Save copy';
      noticeAction = function (yes) {
        if (yes) saveToFiles(function () { render(); });
        else { store.snoozeUntil = new Date(Date.now() + 3 * DAY).toISOString(); persistQuiet(); render(); }
      };
      box.hidden = false; return;
    }
    box.hidden = true; noticeAction = null;
  }
  function persistQuiet() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) { /* ignore */ } }
  $('noticeYes').addEventListener('click', function () { if (noticeAction) noticeAction(true); });
  $('noticeNo').addEventListener('click', function () { if (noticeAction) noticeAction(false); });

  // ---------- backups ----------
  function backupJson() { return JSON.stringify({ app: 'nail-book', version: 2, exportedAt: new Date().toISOString(), visits: store.visits }, null, 1); }
  function stamp() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function markFileSaved() { store.lastFileBackup = new Date().toISOString(); persistQuiet(); showBackupWhen(); }
  function saveToFiles(done) {
    var name = 'nail-book-' + stamp() + '.json';
    var blob = new Blob([backupJson()], { type: 'application/json' });
    var file = null;
    try { file = new File([blob], name, { type: 'application/json' }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'Nail Book copy' }).then(function () {
        $('backupMsg').textContent = 'Copy shared. Pick Save to Files if you haven\u2019t.';
        markFileSaved(); if (done) done();
      }).catch(function (e) {
        if (e && e.name === 'AbortError') $('backupMsg').textContent = 'Copy not saved.';
        else { download(blob, name); if (done) done(); }
      });
    } else { download(blob, name); if (done) done(); }
  }
  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    $('backupMsg').textContent = 'Copy downloaded.';
    markFileSaved();
  }
  function when(isoTime) { var d = new Date(isoTime); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ', ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); }
  function showBackupWhen() {
    var copies = readCopies();
    $('backupWhen').textContent = 'A copy is saved on this phone after every change' + (copies.length ? ' (last one ' + when(copies[0].at) + ')' : '') + '. To keep one safe if the phone is lost or reset, save a copy to Files' + (store.lastFileBackup ? ' (last time ' + new Date(store.lastFileBackup).toLocaleDateString() + ')' : '') + '.';
    var ul = $('copiesList');
    ul.textContent = '';
    copies.forEach(function (c, i) {
      var li = el('li', 'item copy');
      var t = el('span', 'txt');
      t.appendChild(el('span', 'title', (c.label ? c.label + ', ' : '') + when(c.at)));
      t.appendChild(el('span', 'meta', plural(c.n, 'visit', 'visits')));
      li.appendChild(t);
      var b = el('button', 'ghost small', 'Restore');
      b.type = 'button';
      b.addEventListener('click', function () {
        if (!window.confirm('Go back to this copy from ' + when(c.at) + ' (' + plural(c.n, 'visit', 'visits') + ')? Your book now is kept as a copy too.')) return;
        addCopy(store.visits, 'Before a restore');
        store.visits = c.visits;
        save();
        $('backupMsg').textContent = 'Restored the copy from ' + when(c.at) + '.';
        showBackupWhen();
        render();
      });
      li.appendChild(b);
      ul.appendChild(li);
    });
    $('copiesBox').hidden = !copies.length;
  }
  $('openMore').addEventListener('click', function () { $('backupMsg').textContent = ''; showBackupWhen(); $('moreDialog').showModal(); });
  $('moreClose').addEventListener('click', function () { $('moreDialog').close(); });
  $('backupSave').addEventListener('click', function () { saveToFiles(function () { render(); }); });
  $('backupCopy').addEventListener('click', function () {
    var all = store.visits.slice().sort(function (a, b) { return -M.byWhenAsc(a, b); });
    var text = all.map(function (v) { return (v.paid ? '\u2713 ' : '\u25CB ') + P.formatLine(v); }).join('\n');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { $('backupMsg').textContent = 'Copied ' + plural(all.length, 'line', 'lines') + '. Paste them into a note.'; })
        .catch(function () { $('backupMsg').textContent = 'Couldn\u2019t copy. Use Save a copy to Files instead.'; });
    } else $('backupMsg').textContent = 'Couldn\u2019t copy. Use Save a copy to Files instead.';
  });
  $('restoreFile').addEventListener('change', function (ev) {
    var f = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      var visits = null;
      try { visits = M.readBackup(JSON.parse(String(r.result))); } catch (e) { visits = null; }
      if (!visits) { $('backupMsg').textContent = 'That file isn\u2019t a Nail Book copy.'; return; }
      if (!window.confirm('Replace the ' + plural(store.visits.length, 'visit', 'visits') + ' on this phone with the ' + plural(visits.length, 'visit', 'visits') + ' in the file? Your book now is kept as a copy too.')) return;
      addCopy(store.visits, 'Before a restore');
      store.visits = visits;
      save();
      $('backupMsg').textContent = 'Restored ' + plural(visits.length, 'visit', 'visits') + '.';
      showBackupWhen();
      render();
    };
    r.readAsText(f);
  });

  // ---------- install tip, offline, and a new day ----------
  var standalone = window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  if (!standalone && /iPhone|iPad|iPod/.test(navigator.userAgent)) $('installTip').hidden = false;
  var swReg = null;
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (r) { swReg = r; }).catch(function () {});
  }
  // ---------- updates ----------
  // An iPhone Home Screen app usually resumes where it was instead of starting again, so it
  // never sees a new version by itself. Each time Nail Book comes to the front it asks the site
  // which version is live; if it's newer, it reloads, unless she's in the middle of typing or
  // a sheet is open, in which case it waits for the next time she opens it. Her visits are in
  // this phone's storage, which a reload never touches.
  function busy() {
    if (document.querySelector('dialog[open]') || document.querySelector('.price-edit')) return true;
    var a = document.activeElement;
    return !!(a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.value);
  }
  var checking = false;
  function checkForUpdate() {
    if (checking || !navigator.onLine || location.protocol !== 'https:' || !window.fetch) return;
    checking = true;
    fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      checking = false;
      var live = j && typeof j.version === 'string' ? j.version : null;
      if (!live || live === VERSION || busy()) return;
      var tried = null; try { tried = sessionStorage.getItem('nailbook.reloadedFor'); } catch (e) { /* private mode */ }
      if (tried === live) return; // tried once this session; the site may still be publishing
      try { sessionStorage.setItem('nailbook.reloadedFor', live); sessionStorage.setItem('nailbook.justUpdated', '1'); } catch (e) { return; }
      var go = function () { location.reload(); };
      if (swReg && swReg.update) swReg.update().then(go, go); else go();
    }).catch(function () { checking = false; });
  }
  try { if (sessionStorage.getItem('nailbook.justUpdated')) { sessionStorage.removeItem('nailbook.justUpdated'); setTimeout(function () { say('Nail Book updated \u2665'); }, 400); } } catch (e) { /* ignore */ }
  $('appVersion').textContent = 'Version ' + VERSION;
  var shownDay = today();
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible') return;
    if (today() !== shownDay) { shownDay = today(); calDay = shownDay; calMonth = shownDay.slice(0, 7); render(); }
    checkForUpdate();
  });
  window.addEventListener('pageshow', function (e) { if (e.persisted) checkForUpdate(); });
  setTimeout(checkForUpdate, 1500);

  render();
})();
