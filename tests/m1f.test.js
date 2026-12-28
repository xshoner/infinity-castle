'use strict';
// 합격 테스트: 얼음·도깨비, 풀·불꽃 장작·멈춤 시계, 이어 쌓기, 보상과 저장 (CONTRACT-M1f)
var fs = require('fs'), path = require('path'), vm = require('vm'), S = path.join(__dirname, '..', 'src'), pass = 0, fail = [];
function T(n, c, i) { if (c) pass++; else { fail.push(n); console.log('  FAIL ' + n + (i === undefined ? '' : ' (' + JSON.stringify(i) + ')')); } }
var b = {}; vm.createContext(b);
vm.runInContext(['core.js', 'stages.js', 'sim.js', 'guide.js', 'meta.js', 'platform.js'].map(function (f) { return fs.readFileSync(path.join(S, f), 'utf8'); }).join('\n') + '\n;this.C=HBCore;this.S=HBSim;this.M=HBMeta;this.V=HBSave;', b);
var C = b.C, Sim = b.S, M = b.M, V = b.V, J = function (x) { return JSON.parse(JSON.stringify(x)); };
function dc(s) { return (s.fly.x + s.fly.w / 2) - (s.target.x + s.windCur + s.target.w / 2); }
function drive(o, stop, off) { var ev = [], n = 0; function dr() { var d = o.drainEvents(); for (var i = 0; i < d.length; i++) ev.push(d[i]); }
  while (!stop(o.state, ev) && o.state.phase !== 'over' && n++ < 200000) { o.step(); dr(); var s = o.state; if (s.phase === 'fly' && !(s.goblin && !s.goblin.done) && Math.abs(dc(s) - (off ? off(s) : 0)) < 0.9) { o.tap(); dr(); } } return ev; }
function count(ev, t) { return ev.filter(function (e) { return e.type === t; }).length; }
function same(o, n) { T(n + ' 재생 일치', JSON.stringify(Sim.replay(J(o.replay()))) === JSON.stringify(o.result())); }

// 1. 장애물: 여러 판에서 나오고 재생이 같다
var ice = 0, gob = 0, still = 0, badX = 0; for (var sd = 1; sd <= 8; sd++) { var o = Sim.create({ seed: sd }), ev = drive(o, function (s) { return s.floors >= 90; }); ice += count(ev, 'iceMelt'); gob += count(ev, 'goblinSwap'); still += count(ev, 'stillOn'); ev.forEach(function (e) { if (e.type === 'goblinSwap' && (e.to < -60 || e.to + e.w > 450)) badX++; }); if (sd < 4) same(o, '90층 판 ' + sd); }
var iceZ = 0, narrow = 0; for (sd = 1; sd <= 12 && !narrow; sd++) { o = Sim.create({ seed: sd }); drive(o, function (s) { return s.phase === 'fly' && s.ice && s.floors % 20 > 3; }); if (o.state.phase !== 'fly' || !o.state.ice) continue; iceZ++; var w0 = o.state.fly.w; for (var k = 0; k < 480 && o.state.phase === 'fly'; k++) o.step(); if (o.state.ice && o.state.ice.melting && o.state.fly.w < w0 - 1) narrow++; }
T('얼음은 기다리면 녹는다', iceZ > 0 && narrow > 0, [iceZ, narrow]); T('도깨비가 나온다', gob > 0, gob); T('도깨비 자리는 화면 안', badX === 0);
// 2. 아이템
function give(id, fl) { var o = Sim.create({ seed: 5 }); drive(o, function (s) { return s.floors >= (fl || 3) && s.phase === 'fly'; }); T(id + ' 받기', !!o.debugGive(id) || o.state.inv.some(function (x) { return x.id === id; })); return o; }
var o = give('glue'), w = o.state.topW, ev = drive(o, function (s, e) { return count(e, 'itemUse') > 0 || s.floors > 9; }, function () { return 14; }); T('풀은 잘림을 막는다', Math.abs(o.state.topW - w) < 0.01 || o.state.topW > w, [w, o.state.topW]);
o = give('combo3'); ev = drive(o, function (s) { return s.floors >= 5; }); T('불꽃 장작 사용', ev.some(function (e) { return e.type === 'itemUse' && e.id === 'combo3'; }));
o = give('timestop', 12); ev = drive(o, function (s, e) { return count(e, 'stillOff') > 0 || s.floors > 40; }); T('멈춤 시계', count(ev, 'stillOn') === 1 && count(ev, 'stillOff') === 1, [count(ev, 'stillOn'), count(ev, 'stillOff'), o.state.floors]);
// 3. 이어 쌓기
o = Sim.create({ seed: 9 }); drive(o, function (s) { return s.floors >= 14; }); T('놀이 중에는 못 이어 쌓는다', !o.canContinue()); var g = 0; while (o.state.phase !== 'over' && g++ < 90000) { o.step(); if (o.state.phase === 'fly' && Math.abs(dc(o.state)) > Math.min(o.state.target.w + 6, (390 - o.state.fly.w) / 2 - 8)) o.tap(); }
var f0 = o.state.floors; T('실패 뒤 이어 쌓기 가능', o.state.phase === 'over' && o.canContinue(), o.state.cause); T('이어 쌓기', o.continueRun() && o.state.phase !== 'over' && o.state.topW >= C.CFG.CONTINUE_MIN_W && o.state.floors === f0); drive(o, function (s) { return s.floors >= f0 + 8; }); T('이어서 층이 쌓인다', o.state.floors >= f0 + 8, o.state.floors); g = 0; while (o.state.phase !== 'over' && g++ < 90000) { o.step(); if (o.state.phase === 'fly' && Math.abs(dc(o.state)) > Math.min(o.state.target.w + 6, (390 - o.state.fly.w) / 2 - 8)) o.tap(); } T('두 번 더 이어 쌓을 수 있다', [2, 3].every(function (n) { var ok = o.canContinue() && o.continueRun(); g = 0; while (o.state.phase !== 'over' && g++ < 90000) { o.step(); if (o.state.phase === 'fly' && Math.abs(dc(o.state)) > Math.min(o.state.target.w + 6, (390 - o.state.fly.w) / 2 - 8)) o.tap(); } return ok && o.result().continues === n; })); T('한 판에 세 번까지', !o.canContinue() && !o.continueRun()); same(o, '이어 쌓은 판');
// 4. 보상
function sv(x) { return V.normalize(x || {}); }
var s = sv(); T('출석 첫날은 스타', M.attend(s, '2026-12-22').coins === 50 && s.coins === 50); T('하루 한 번', M.attend(s, '2026-12-22') === null); T('시계를 되돌려도 못 받음', M.attend(s, '2026-12-21') === null); T('빠져도 이어지고 둘째 날은 보호막', M.attend(s, '2026-12-30').boost === 'shield' && s.att.n === 2 && M.boostCount(s, 'shield') === 1);
T('일곱 번째는 스타와 이어하기권', (function () { var q = sv({ att: { n: 6, last: '2026-12-01' } }), g = M.attend(q, '2026-12-02'); return g.coins === 200 && q.coins === 200 && M.ticketCount(q) === 1; })()); T('출석 선물 모양', M.ATTEND.length === 7 && M.ATTEND.every(function (g) { return g.coins > 0 || C.isBoost(g.boost); }));
s = sv(); T('스타가 모자람', M.chooseSkin(s, 'cherry') === 'short' && s.skin === 'wood'); s.coins = 500; T('사면 바로 입힌다', M.chooseSkin(s, 'cherry') === 'bought' && s.skin === 'cherry' && s.coins === 200 && s.spent === 300); T('가진 것은 공짜', M.chooseSkin(s, 'wood') === 'picked' && s.coins === 200); T('없는 꾸미기', M.chooseSkin(s, 'nope') === null);
var run = { floors: 30, combo: 5, perfects: 10, items: 4, zones: 5, bonuses: 1, contacts: 20, goldens: 2 }; s = sv(); s.bestFloor = 30; s.bestCombo = 5; s.totalFloors = 60; var r = M.applyRun(s, run, '2026-12-22'); T('등급 상승', r.some(function (x) { return x.kind === 'rank'; }) && s.rank === 1); T('스타 합계 일치', s.coins === r.reduce(function (a, x) { return a + x.coins; }, 0)); var c = s.coins, r2 = M.applyRun(s, { floors: 1, combo: 0, perfects: 0, items: 0, zones: 0, bonuses: 0, contacts: 0 }, '2026-12-22'); T('같은 선물은 한 번만', !r2.some(function (x) { return x.kind === 'rank' || x.kind === 'ach' || x.kind === 'badge'; }), r2);
M.applyRun(s, run, '2026-12-23'); T('날이 바뀌면 새로', s.quest.d === '2026-12-23' && s.daily.d === '2026-12-23' && s.daily.c === 0);
var ids = {}; for (var d = 1; d <= 28; d++) { var q = M.questsFor('2027-02-' + (d < 10 ? '0' : '') + d); if (q[0].id === q[1].id || q[1].id === q[2].id || q[0].id === q[2].id) ids.dup = 1; q.forEach(function (x) { ids[x.id] = 1; }); } T('할 일은 겹치지 않고 골고루', !ids.dup && Object.keys(ids).length >= 8, Object.keys(ids));
s = sv({ bestFloor: 60, totalFloors: 400 }); r = M.settle(s); T('지난 기록 보상', s.rank === 3 && s.ach.length >= 3 && s.coins > 0 && M.settle(s).length === 0, [s.rank, s.ach]);
// 5. 저장 합치기: 쓴 스타가 되살아나지 않는다
var a = sv({ coins: 1000 }), n = J(a); M.chooseSkin(n, 'stone'); T('쓴 스타 유지', V.merge(n, a).coins === 500 && V.merge(a, n).coins === 500 && V.merge(a, n).skins.indexOf('stone') >= 0); T('망가진 저장도 읽힌다', V.normalize({ skin: 5, skins: 'x', daily: [], quest: null, att: 3, ach: [1, '<b>'], rank: 99, stat: 'z' }).skin === 'wood');
T('오늘 무료 이어 쌓기 표시가 남는다', V.merge(sv({ daily: { d: '2026-12-22', c: 1 } }), sv({ daily: { d: '2026-12-22', f: 9 } })).daily.c === 1);
console.log('  얼음 ' + ice + ' · 도깨비 ' + gob); console.log('통과 ' + pass + ' / ' + (pass + fail.length)); process.exit(fail.length ? 1 : 0);
