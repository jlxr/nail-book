/* Nail Book: the screen. Data lives only in this phone's storage. */
(function () {
  'use strict';
  var P = window.NBParse, M = window.NBModel;
  var KEY = 'nailbook.v1';
  var MONTHFULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var $ = function (id) { return document.getElementById(id); };

  // ---------- storage ----------
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && Array.isArray(s.visits)) return s;
    } catch (e) { /* fall through */ }
    return { app: 'nail-book', version: 1, visits: [], lastBackup: null };
  }
  var store = load();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(store)); return true; }
    catch (e) { say('Couldn\u2019t save on this phone. Try freeing some space.', true); return false; }
  }
  if (navigator.storage && navigator.storage.persist) { navigator.storage.persist().catch(function () {}); }

  var shownMonth = null;
  var popId = null;
  var HEART = '<svg viewBox="0 0 28 26" aria-hidden="true"><path d="M14 23.5 C6 18 2.5 13.5 2.5 9 C2.5 5.6 5 3 8.3 3 C10.6 3 12.6 4.3 14 6.3 C15.4 4.3 17.4 3 19.7 3 C23 3 25.5 5.6 25.5 9 C25.5 13.5 22 18 14 23.5 Z" fill="#FF9EB8" stroke="#5B3A29" stroke-width="2.2" stroke-linejoin="round"/><circle cx="10.6" cy="11" r="1.4" fill="#5B3A29"/><circle cx="17.4" cy="11" r="1.4" fill="#5B3A29"/><path d="M12 14 Q14 16 16 14" fill="none" stroke="#5B3A29" stroke-width="1.7" stroke-linecap="round"/><ellipse cx="8" cy="14" rx="2" ry="1.2" fill="#FF6F91" opacity="0.6"/><ellipse cx="20" cy="14" rx="2" ry="1.2" fill="#FF6F91" opacity="0.6"/></svg>';
  var CLOUD = '<svg viewBox="0 0 72 46" aria-hidden="true"><path d="M16 40 C7 40 3 34 5 28 C6 23 11 20 16 21 C17 12 25 7 33 9 C38 3 50 3 54 11 C62 10 69 16 67 25 C70 30 67 40 58 40 Z" fill="#FFFFFF" stroke="#5B3A29" stroke-width="2.5" stroke-linejoin="round"/><path d="M25 27 Q28 30 31 27" fill="none" stroke="#5B3A29" stroke-width="2" stroke-linecap="round"/><path d="M41 27 Q44 30 47 27" fill="none" stroke="#5B3A29" stroke-width="2" stroke-linecap="round"/><path d="M33.5 33 Q36 35 38.5 33" fill="none" stroke="#5B3A29" stroke-width="2" stroke-linecap="round"/><ellipse cx="22" cy="32" rx="3" ry="1.8" fill="#FF6F91" opacity="0.5"/><ellipse cx="50" cy="32" rx="3" ry="1.8" fill="#FF6F91" opacity="0.5"/><path d="M57 4 h5 l-5 6 h5" fill="none" stroke="#FFE9A0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M64 0.5 h3.5 l-3.5 4 h3.5" fill="none" stroke="#FFE9A0" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  // ---------- helpers ----------
  function money(n) { return '$' + (Math.round(n * 100) / 100).toLocaleString('en-US'); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function niceDate(isoDate) {
    var p = P.dateParts(isoDate);
    var d = new Date(p.y, p.m, p.d);
    var s = DOW[d.getDay()] + ', ' + P.MON[p.m] + ' ' + p.d;
    if (p.y !== new Date().getFullYear()) s += ', ' + p.y;
    return s;
  }
  function monthName(key) { return MONTHFULL[+key.slice(5, 7) - 1] + (+key.slice(0, 4) !== new Date().getFullYear() ? ' ' + key.slice(0, 4) : ''); }
  function say(text, bad) { var m = $('msg'); m.textContent = text; m.classList.toggle('bad', !!bad); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  // ---------- rows ----------
  function row(v, opts) {
    opts = opts || {};
    var owes = opts.owes;
    var li = el('li', 'item' + (owes ? ' owes' : ''));
    var tick = el('button', 'tick' + (v.paid ? ' on' : ''));
    tick.type = 'button';
    tick.setAttribute('aria-pressed', v.paid ? 'true' : 'false');
    tick.setAttribute('aria-label', (v.paid ? 'Paid: ' : 'Not paid: ') + v.name + ', ' + niceDate(v.date));
    if (v.paid) {
      var h = el('span', v.id === popId ? 'pop' : null);
      h.innerHTML = HEART;
      tick.appendChild(h);
    } else tick.appendChild(el('span', 'ring'));
    tick.addEventListener('click', function () { (opts.onTick || togglePaid)(v); });
    li.appendChild(tick);

    var body = el(opts.onOpen === false ? 'div' : 'button', 'body');
    if (opts.onOpen !== false) {
      body.type = 'button';
      body.setAttribute('aria-label', 'Change ' + v.name + ', ' + niceDate(v.date));
      body.addEventListener('click', function () { openEdit(v); });
    }
    var txt = el('span', 'txt');
    txt.appendChild(el('span', 'title', v.name + (v.svc ? ' \u00b7 ' + v.svc : '')));
    txt.appendChild(el('span', 'sub', niceDate(v.date) + (v.time ? ' \u00b7 ' + v.time : '') + (owes ? ' \u00b7 owes' : '')));
    body.appendChild(txt);
    body.appendChild(el('span', 'amt', v.amt != null ? money(v.amt) : (owes ? 'amount?' : '')));
    li.appendChild(body);
    return li;
  }
  function cloudCard(title, sub) {
    var c = el('div', 'cloud');
    var art = el('span');
    art.innerHTML = CLOUD;
    c.appendChild(art);
    var t = el('div');
    t.appendChild(el('div', 'cloud-title', title));
    t.appendChild(el('div', 'cloud-sub', sub));
    c.appendChild(t);
    return c;
  }
  function section(title, hint, visits, cls, opts) {
    var s = el('section', 'sec' + (cls ? ' ' + cls : ''));
    var h = el('div', 'sec-head');
    h.appendChild(el('h2', null, title));
    h.appendChild(el('span', 'hint', hint));
    s.appendChild(h);
    var ul = el('ul', 'list');
    visits.forEach(function (v) { ul.appendChild(row(v, opts)); });
    s.appendChild(ul);
    return s;
  }

  // ---------- render ----------
  function render() {
    var view = M.buildView(store.visits, new Date(), shownMonth);
    var thisMonth = M.todayIso().slice(0, 7);
    $('monthLabel').textContent = (view.month === thisMonth ? 'This month' : monthName(view.month));
    $('monthTotal').textContent = money(view.monthTotal);
    $('monthCount').textContent = plural(view.monthCount, 'paid visit', 'paid visits');
    $('owedTotal').textContent = money(view.owedTotal);
    $('owedCount').textContent = plural(view.owedCount, 'client', 'clients') + (view.owedNoAmount ? ' \u00b7 ' + view.owedNoAmount + ' no amount' : '');

    var lists = $('lists');
    lists.textContent = '';
    if (!store.visits.length) {
      lists.appendChild(cloudCard('No visits yet', 'Type one above, or tap Import to bring in your note.'));
    } else if (!view.owes.length && store.visits.some(function (v) { return v.date < view.today; })) {
      lists.appendChild(cloudCard('Everyone\u2019s paid up', 'Nothing owed right now.'));
    }
    if (view.owes.length) lists.appendChild(section('Owes', plural(view.owes.length, 'unpaid', 'unpaid'), view.owes, 'owes', { owes: true }));
    if (view.upcoming.length) lists.appendChild(section('Upcoming', plural(view.upcoming.length, 'booked', 'booked'), view.upcoming, 'up'));
    view.paidGroups.forEach(function (g) {
      var now = g.key === thisMonth;
      lists.appendChild(section(now ? 'Paid this month' : 'Paid in ' + monthName(g.key), money(g.total), g.visits, now ? 'paid' : 'earlier'));
    });
    popId = null;
    backupNudge();
  }

  // ---------- add ----------
  $('addForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var input = $('addInput');
    var v = P.parseLine(input.value, new Date());
    if (!v) { say('Try it like: ava nails jan 12 6pm, or ava nails dec 11 105', true); return; }
    v.id = newId(); v.created = Date.now(); v.paid = !!v.paid;
    store.visits.push(v);
    if (!save()) { store.visits.pop(); return; }
    input.value = '';
    say('Added ' + v.name + ', ' + niceDate(v.date) + (v.time ? ' ' + v.time : '') + (v.amt != null ? ', ' + money(v.amt) : ''));
    render();
  });

  function togglePaid(v) {
    v.paid = !v.paid;
    popId = v.paid ? v.id : null;
    save();
    say(v.name + (v.paid ? ' is paid' : ' marked not paid'));
    render();
  }

  $('prevMonth').addEventListener('click', function () { shownMonth = M.shiftMonth(shownMonth || M.todayIso().slice(0, 7), -1); render(); });
  $('nextMonth').addEventListener('click', function () { shownMonth = M.shiftMonth(shownMonth || M.todayIso().slice(0, 7), 1); render(); });

  // ---------- edit ----------
  var editing = null;
  function openEdit(v) {
    editing = v;
    $('editLine').value = P.formatLine(v);
    $('editPaid').checked = !!v.paid;
    $('editMsg').textContent = '';
    $('editDialog').showModal();
  }
  $('editForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var p = P.parseLine($('editLine').value, new Date());
    if (!p) { $('editMsg').textContent = 'Try it like: ava nails jan 12 6pm'; $('editMsg').classList.add('bad'); return; }
    editing.name = p.name; editing.svc = p.svc; editing.date = p.date; editing.time = p.time; editing.amt = p.amt;
    editing.paid = $('editPaid').checked;
    save();
    $('editDialog').close();
    say('Saved ' + editing.name);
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

  // ---------- import from note ----------
  var pending = [];
  function previewImport() {
    var lines = $('importText').value.split(/\r?\n/);
    var skipped = [], dupes = 0, sawMarks = false;
    pending = [];
    lines.forEach(function (line) {
      if (!line.trim()) return;
      var v = P.parseLine(line, new Date());
      if (!v) { skipped.push(line.trim()); return; }
      if (v.paid !== null) sawMarks = true;
      var dup = store.visits.some(function (o) { return M.sameVisit(o, v); }) || pending.some(function (o) { return M.sameVisit(o, v); });
      if (dup) { dupes++; return; }
      v.id = newId(); v.created = Date.now() + pending.length; v.paid = !!v.paid;
      pending.push(v);
    });
    var ul = $('importList');
    ul.textContent = '';
    pending.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).forEach(function (v) {
      ul.appendChild(row(v, { onOpen: false, owes: false, onTick: function (x) { x.paid = !x.paid; previewRefresh(); } }));
    });
    var sum = plural(pending.length, 'visit', 'visits') + ' found.';
    if (dupes) sum += ' ' + dupes + (dupes === 1 ? ' is' : ' are') + ' already here and will be left out.';
    if (pending.length) sum += sawMarks ? ' Ticks came across from your note: check they match.' : ' Your note\u2019s ticks didn\u2019t come across. Tick the ones that are paid, or tap Tick all past visits.';
    $('importSummary').textContent = sum;
    $('importSkipped').textContent = skipped.length ? 'Not understood, left out: ' + skipped.slice(0, 5).join(' | ') + (skipped.length > 5 ? ' and ' + (skipped.length - 5) + ' more' : '') : '';
    $('importResult').hidden = false;
    $('importAdd').disabled = !pending.length;
    $('importAdd').textContent = pending.length ? 'Add ' + pending.length : 'Add';
  }
  function previewRefresh() {
    var keep = pending;
    var ul = $('importList');
    ul.textContent = '';
    keep.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).forEach(function (v) {
      ul.appendChild(row(v, { onOpen: false, onTick: function (x) { x.paid = !x.paid; previewRefresh(); } }));
    });
  }
  $('openImport').addEventListener('click', function () {
    $('importText').value = ''; $('importResult').hidden = true; $('importAdd').disabled = true; $('importAdd').textContent = 'Add'; pending = [];
    $('importDialog').showModal();
  });
  $('importPreview').addEventListener('click', previewImport);
  $('importTickPast').addEventListener('click', function () {
    var t = M.todayIso();
    pending.forEach(function (v) { if (v.date < t) v.paid = true; });
    previewRefresh();
  });
  $('importCancel').addEventListener('click', function () { $('importDialog').close(); });
  $('importAdd').addEventListener('click', function () {
    if (!pending.length) return;
    var n = pending.length;
    store.visits = store.visits.concat(pending);
    if (!save()) { store.visits = store.visits.slice(0, store.visits.length - n); return; }
    pending = [];
    $('importDialog').close();
    say('Imported ' + plural(n, 'visit', 'visits'));
    render();
  });

  // ---------- backup ----------
  function backupNudge() {
    var tip = $('backupTip');
    if (!store.visits.length) { tip.hidden = true; return; }
    var last = store.lastBackup ? new Date(store.lastBackup) : null;
    var days = last ? Math.floor((Date.now() - last.getTime()) / 86400000) : null;
    if (days === null || days >= 14) {
      tip.textContent = days === null ? 'No backup yet. Tap Backup to save a copy to Files.' : 'Last backup was ' + days + ' days ago. Tap Backup to save a fresh copy.';
      tip.hidden = false;
    } else tip.hidden = true;
  }
  function backupJson() {
    return JSON.stringify({ app: 'nail-book', version: 1, exportedAt: new Date().toISOString(), visits: store.visits }, null, 1);
  }
  function stamp() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function markBackedUp() { store.lastBackup = new Date().toISOString(); save(); showBackupWhen(); render(); }
  function showBackupWhen() {
    $('backupWhen').textContent = (store.lastBackup ? 'Last backup: ' + new Date(store.lastBackup).toLocaleDateString() + '. ' : 'No backup yet. ') + 'A backup file can go to Files or iCloud Drive, and Restore brings it back on this or a new phone.';
  }
  $('openBackup').addEventListener('click', function () { $('backupMsg').textContent = ''; showBackupWhen(); $('backupDialog').showModal(); });
  $('backupClose').addEventListener('click', function () { $('backupDialog').close(); });
  $('backupSave').addEventListener('click', function () {
    var name = 'nail-book-backup-' + stamp() + '.json';
    var blob = new Blob([backupJson()], { type: 'application/json' });
    var file = null;
    try { file = new File([blob], name, { type: 'application/json' }); } catch (e) { file = null; }
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'Nail Book backup' }).then(function () {
        $('backupMsg').textContent = 'Backup shared. Pick Save to Files if you haven\u2019t.';
        markBackedUp();
      }).catch(function (e) {
        if (e && e.name === 'AbortError') $('backupMsg').textContent = 'Backup not saved.';
        else download(blob, name);
      });
    } else download(blob, name);
  });
  function download(blob, name) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    $('backupMsg').textContent = 'Backup file downloaded.';
    markBackedUp();
  }
  $('backupCopy').addEventListener('click', function () {
    var view = M.buildView(store.visits, new Date());
    var all = view.upcoming.slice().reverse().concat(view.owes, [].concat.apply([], view.paidGroups.map(function (g) { return g.visits; })))
      .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    var text = all.map(function (v) { return (v.paid ? '\u2713 ' : '\u25CB ') + P.formatLine(v); }).join('\n');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { $('backupMsg').textContent = 'Copied ' + plural(all.length, 'line', 'lines') + '. Paste them into a note.'; })
        .catch(function () { $('backupMsg').textContent = 'Couldn\u2019t copy. Use Save a backup file instead.'; });
    } else $('backupMsg').textContent = 'Couldn\u2019t copy. Use Save a backup file instead.';
  });
  $('restoreFile').addEventListener('change', function (ev) {
    var f = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      var visits = null;
      try { visits = M.readBackup(JSON.parse(String(r.result))); } catch (e) { visits = null; }
      if (!visits) { $('backupMsg').textContent = 'That file isn\u2019t a Nail Book backup.'; return; }
      if (!window.confirm('Replace the ' + plural(store.visits.length, 'visit', 'visits') + ' on this phone with the ' + plural(visits.length, 'visit', 'visits') + ' in the backup?')) return;
      store.visits = visits;
      save();
      $('backupMsg').textContent = 'Restored ' + plural(visits.length, 'visit', 'visits') + '.';
      render();
    };
    r.readAsText(f);
  });

  // ---------- install tip and offline ----------
  var standalone = window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  if (!standalone && /iPhone|iPad|iPod/.test(navigator.userAgent)) $('installTip').hidden = false;
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }

  render();
})();
