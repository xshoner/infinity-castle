'use strict';
// 설계자 소유 합격 테스트: 구현자는 수정하지 않는다.
var fs = require('fs'), path = require('path'), vm = require('vm'), pass = 0, fail = [];
var src = ['core.js', 'platform.js'].map(function (f) { return fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'); }).join('\n');
function T(n, c, i) { if (c) pass++; else { fail.push(n); console.log('  FAIL ' + n + (i === undefined ? '' : ' (' + JSON.stringify(i) + ')')); } }
function env(ls, toss, broken) {
  var data = Object.assign({}, ls), h = { w: {}, d: {} }, writes = [];
  var L = { getItem: function (k) { if (broken) throw new Error('x'); return k in data ? data[k] : null; }, setItem: function (k, v) { if (broken) throw new Error('x'); writes.push(k); data[k] = String(v); }, removeItem: function (k) { writes.push('-' + k); delete data[k]; } };
  var doc = { visibilityState: 'visible', hidden: false, addEventListener: function (t, f) { (h.d[t] = h.d[t] || []).push(f); } };
  var b = { localStorage: L, document: doc, setTimeout: setTimeout, clearTimeout: clearTimeout, console: { log: function () { }, warn: function () { }, error: function () { } }, Promise: Promise, JSON: JSON, addEventListener: function (t, f) { (h.w[t] = h.w[t] || []).push(f); } };
  b.window = b; if (toss) b.HBToss = toss; vm.createContext(b); vm.runInContext(src + '\n;this.P=HBPlatform;this.V=HBSave;', b);
  b.data = data; b.writes = writes; b.vis = function (v) { doc.visibilityState = v; doc.hidden = v === 'hidden'; (h.d.visibilitychange || []).forEach(function (f) { f({}); }); }; b.win = function (t) { (h.w[t] || []).forEach(function (f) { f({}); }); };
  return b;
}
function mem(init, o) { o = o || {}; var m = Object.assign({}, init), sets = []; return { m: m, sets: sets, getItem: function (k) { return new Promise(function (r, j) { setTimeout(function () { o.fail ? j(new Error('n')) : r(k in m ? m[k] : null); }, o.delay || 0); }); }, setItem: function (k, v) { sets.push([k, v]); m[k] = v; return Promise.resolve(); } }; }
function load(b) { return new Promise(function (r) { var n = 0; b.V.load(function (s) { n++; b.calls = n; if (n === 1) r(s); }); }); }
function commit(b, s) { return new Promise(function (r) { b.V.commit(s, r); }); }
function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
var LEG = { stack_best_score: '3080', stack_best_floor: '6', stack_total_plays: '4', stack_total_floors: '30', stack_best_combo: '5', stack_coins: '16', stack_sound: '0', stack_recent_runs: '[{"s":3080,"f":6,"c":5,"d":"2026-12-21 22:50"}]' };
(async function () {
  T('ES5', !/=>|\blet\b|\bconst\b|\bclass\b|`|async /.test(src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1')));
  var b = env(LEG); b.P.init(); T('웹 판별', b.P.kind() === 'web'); var s = await load(b);
  T('v3 기록 이전', s.bestScore === 3080 && s.bestFloor === 6 && s.plays === 4 && s.totalFloors === 30 && s.bestCombo === 5 && s.coins === 16 && s.sound === false && s.vibrate === true && s.recentRuns.length === 1, s);
  T('불러올 때 기존 키를 쓰지 않음', b.writes.every(function (k) { return k.indexOf('stack_') && k.indexOf('-stack_'); }), b.writes);
  s.bestScore = 5000; T('저장 성공', await commit(b, s) === true); T('저장 키', JSON.parse(b.data['hb4.save']).bestScore === 5000 && b.data.stack_best_score === '3080');
  b = env(b.data); b.P.init(); T('다시 불러오기', (await load(b)).bestScore === 5000);
  b = env({ 'hb2.best': '77', 'hb2.coins': '9' }); b.P.init(); s = await load(b); T('v2 기록 이전', s.bestScore === 77 && s.coins === 9);
  b = env({ 'hb4.save': '{깨진', stack_coins: 'abc' }); b.P.init(); s = await load(b); T('손상된 저장 복구', s.bestScore === 0 && s.coins === 0 && Array.isArray(s.recentRuns) === true || s.recentRuns.length === 0);
  T('normalize 방어', [null, 3, 'x', { bestScore: -5, coins: NaN, recentRuns: 7 }].every(function (v) { var n = b.V.normalize(v); return n.bestScore === 0 && n.coins === 0 && n.recentRuns.length === 0 && n.schema === 2; }));
  b = env({}, null, true); b.P.init(); s = await load(b); T('저장소 차단에도 시작', s.plays === 0); T('저장 실패 보고', await commit(b, s) === false); b.P.log('x', { a: 1 });
  var m = b.V.merge(b.V.normalize({ bestScore: 5, coins: 9, sound: false }), b.V.normalize({ bestScore: 8, coins: 2, recentRuns: [{ s: 1, f: 1, c: 1, d: '' }] })); T('merge', m.bestScore === 8 && m.coins === 9 && m.sound === false && m.recentRuns.length === 1, m);
  // 토스
  var st = mem({ 'hb4.save': JSON.stringify({ schema: 1, bestScore: 9000, coins: 1 }) }), logs = [], back = null, scores = [], closed = 0;
  var toss = { Storage: st, Analytics: { log: function (p) { logs.push(p); return Promise.reject(new Error('n')); } }, Game: { setLeaderboardScore: function (p) { scores.push(p); return Promise.resolve({ statusCode: 'SUCCESS' }); }, openLeaderboard: function () { return Promise.resolve(); } }, Screen: { close: function () { closed++; } }, graniteEvent: { addEventListener: function (n, o) { if (n === 'backEvent') back = o.onEvent; return function () { }; } } };
  b = env(LEG, toss); b.P.init(); T('토스 판별', b.P.kind() === 'toss'); s = await load(b); T('토스 저장소와 v3 기록 병합', s.bestScore === 9000 && s.coins === 16 && s.bestFloor === 6, s);
  await commit(b, s); await wait(5); T('토스 저장소에 기록', st.sets.length >= 1 && JSON.parse(st.m['hb4.save']).coins === 16);
  b.P.log('run_end', { floors: 3 }); T('로그 형식', logs[0] && logs[0].log_name === 'run_end' && logs[0].log_type === 'event' && logs[0].params.floors === 3, logs[0]);
  T('순위 제출', await new Promise(function (r) { b.P.submitScore(1234.7, r); }) === true && /^\d+$/.test(scores[0].score), scores); T('순위 열기', b.P.openLeaderboard() === true);
  var bk = 0; b.P.onBack(function () { bk++; }); back(); T('뒤로 가기', bk === 1); b.P.close(); T('닫기', closed === 1);
  toss.Game.setLeaderboardScore = function () { return Promise.resolve(undefined); }; T('구버전 앱 제출 실패', await new Promise(function (r) { b.P.submitScore(1, r); }) === false);
  // 유실 방지
  st = mem({ 'hb4.save': JSON.stringify({ schema: 1, bestScore: 9000 }) }, { fail: true }); b = env({}, { Storage: st }); b.P.init(); s = await load(b); await commit(b, s); await wait(10);
  T('읽기 실패 시 토스 저장소를 덮어쓰지 않음', st.sets.length === 0 && !!b.data['hb4.save']);
  st = mem({ 'hb4.save': JSON.stringify({ schema: 1, bestScore: 9000 }) }, { delay: 1900 }); b = env({}, { Storage: st }); b.P.init(); var t0 = Date.now(); s = await load(b); var el = Date.now() - t0;
  T('1.5초 안에 시작', el >= 1300 && el < 1850 && s.bestScore === 0, el); s.coins = 7; s.bestScore = 100; await commit(b, s); T('늦은 읽기 전에는 쓰지 않음', st.sets.length === 0); await wait(700);
  T('콜백 한 번', b.calls === 1); await commit(b, s); await wait(10); var fin = JSON.parse(st.m['hb4.save']); T('늦은 읽기 뒤 병합 저장', fin.bestScore === 9000 && fin.coins === 7, fin);
  b = env({}, {}); b.P.init(); b.P.log('a', {}); b.P.onBack(function () { }); b.P.close(); T('빈 브리지에도 정상', (await load(b)).plays === 0 && await new Promise(function (r) { b.P.submitScore(1, r); }) === false && b.P.openLeaderboard() === false);
  // 앱 전환
  b = env({}); b.P.init(); var hi = 0, sh = 0; b.P.onHide(function () { hi++; }); b.P.onShow(function () { sh++; }); b.vis('hidden'); b.win('pagehide'); T('가려짐 한 번', hi === 1, hi); b.vis('visible'); b.win('pageshow'); T('돌아옴 한 번', sh === 1, sh);
  for (var i = 0; i < 260; i++) b.P.log('e', { i: i }); var q = JSON.parse(b.data['hb4.events']); T('웹 기록 200건 유지', q.length === 200 && JSON.stringify(q[199]).indexOf('259') > 0);
  // 사용자 식별키: 기록의 주인을 적고, 같은 휴대폰의 다른 토스 계정은 기록을 따로 둔다
  function user(st, how) { return { Storage: st, User: { getAnonymousKey: function () { return how === 'fail' ? Promise.reject(new Error('n')) : how === 'hang' ? new Promise(function () {}) : Promise.resolve({ type: 'HASH', hash: how }); } } }; }
  var old = JSON.stringify({ schema: 2, bestScore: 900, coins: 70 }), phone = mem({ 'hb4.save': old }), ls = {};
  async function open(how) { var e = env(ls, user(phone, how)); e.P.init(); var t0 = Date.now(), v = await load(e); await wait(20); ls = e.data; e.took = Date.now() - t0; e.s = v; return e; }
  b = await open('A'); T('예전 기록을 이어받고 식별키를 적는다', b.s.bestScore === 900 && b.s.uid === 'A' && JSON.parse(phone.m['hb4.save']).uid === 'A' && JSON.parse(phone.m['hb4.save']).coins === 70, phone.m);
  b.s.bestScore = 1000; await commit(b, b.s); b = await open('A'); T('같은 사람은 이어서 한다', b.s.bestScore === 1000 && b.s.uid === 'A', b.s);
  b = await open('B'); T('다른 계정은 새 기록', b.s.bestScore === 0 && b.s.coins === 0 && b.s.uid === 'B', b.s);
  b.s.bestScore = 55; await commit(b, b.s); T('다른 계정이 처음 기록을 안 건드린다', JSON.parse(phone.m['hb4.save']).bestScore === 1000 && JSON.parse(phone.m['hb4.save@B']).bestScore === 55 && JSON.parse(b.data['hb4.save']).bestScore === 1000, phone.m);
  b = await open('fail'); T('식별키를 못 받으면 마지막 기록으로 시작', b.s.bestScore === 55 && b.s.uid === 'B', b.s);
  b = await open('A'); T('처음 계정으로 돌아오면 그대로', b.s.bestScore === 1000 && b.s.uid === 'A', b.s);
  b = await open('hang'); T('식별키가 안 와도 1.5초 안에 시작', b.s.bestScore === 1000 && b.took < 1500, [b.s.bestScore, b.took]);
  b.s.bestScore = 1200; T('그 뒤에도 토스에 저장', await commit(b, b.s) === true && JSON.parse(phone.m['hb4.save']).bestScore === 1200 && JSON.parse(phone.m['hb4.save']).uid === 'A', phone.m);
  T('식별키를 기록(로그)에 남기지 않는다', !/"A"|"B"/.test(String(b.data['hb4.events'] || '')));

  console.log('통과 ' + pass + ' / ' + (pass + fail.length)); process.exit(fail.length ? 1 : 0);
})();
