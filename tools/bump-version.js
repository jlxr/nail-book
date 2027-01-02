// Run before every push to main: node tools/bump-version.js
// Sets one new version (today's date, plus -2, -3 on a second push the same day) in app.js,
// sw.js, version.json and the ?v= links in index.html, so the phone sees the update on its next open.
'use strict';
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
function rd(f) { return fs.readFileSync(path.join(root, f), 'utf8'); }
function wr(f, s) { fs.writeFileSync(path.join(root, f), s); }
var cur = JSON.parse(rd('version.json')).version;
var d = new Date(), day = d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0');
var next = day;
if (cur.indexOf(day) === 0) { var m = cur.match(/-(\d+)$/); next = day + '-' + (m ? +m[1] + 1 : 2); }
var esc = cur.replace(/[.\-]/g, '\\$&');
wr('version.json', '{ "version": "' + next + '" }\n');
wr('app.js', rd('app.js').replace(new RegExp("var VERSION = '" + esc + "'"), "var VERSION = '" + next + "'"));
wr('sw.js', rd('sw.js').replace(new RegExp("var VERSION = '" + esc + "'"), "var VERSION = '" + next + "'"));
wr('index.html', rd('index.html').replace(new RegExp('\\?v=' + esc + '"', 'g'), '?v=' + next + '"'));
console.log(cur + ' -> ' + next);
