'use strict';
// 설계자 소유 합격 테스트. 인자 0~3을 주면 난이도 측정을 1/4씩 나눠 실행한다.
var fs = require('fs'), path = require('path'), vm = require('vm'), S = path.join(__dirname, '..', 'src'), pass = 0, fail = [];
function T(n, c, i) { if (c) pass++; else { fail.push(n); console.log('  FAIL ' + n + (i === undefined ? '' : ' (' + JSON.stringify(i) + ')')); } }
var b = {}; vm.createContext(b); vm.runInContext(['core.js', 'stages.js', 'sim.js'].map(function (f) { return fs.readFileSync(path.join(S, f), 'utf8'); }).join('\n') + '\n;this.C=HBCore;this.G=HBStages;this.S=HBSim;', b);
var C = b.C, G = b.G, Sim = b.S, SH = process.argv[2] === undefined ? -1 : +process.argv[2];
function mk(id, seed, o) { o = o || {}; return Sim.create({ seed: seed, stage: id, gauge: o.gauge || 0, assist: !!o.assist }); }
function dc(s) { return (s.fly.x + s.fly.w / 2) - (s.target.x + s.windCur + s.target.w / 2); }
// off만큼 비켜 놓기(+는 오른쪽). 벽 반사를 거쳐서라도 그 위치를 지날 때 놓는다
function dropAt(o, off) { var p = null, n = 0; while (n++ < 6000 && o.state.phase !== 'over') { o.step(); var s = o.state; if (s.phase !== 'fly') { p = null; continue; } var d = dc(s) - off; if (Math.abs(d) < 0.8 || (p !== null && (d > 0) !== (p > 0) && Math.abs(d) < 6)) return o.tap(); p = d; } return false; }
function auto(o, off, lim) { var n = 0; while (o.state.phase !== 'over' && n++ < (lim || 90)) dropAt(o, typeof off === 'function' ? off(o.state) : (off || 0)); return o; }
// 장애물이 없는 10층을 다 쌓고 11번째 판이 나올 때까지
function open(o) { auto(o, 0, 10); while (o.state.phase !== 'fly' && o.state.phase !== 'over') o.step(); return o; }
function evs(o, t) { return o.log.filter(function (e) { return e.type === t; }); }
function rec(o) { o.log = []; var st = o.step; o.step = function () { st(); o.log = o.log.concat(o.drainEvents()); }; return o; }
if (SH <= 0) {
  T('16스테이지', G.list.length === 16 && G.list[0].id === '1-1' && G.list[15].id === '2-8' && G.get('9-9') == null);
  T('sim에 스테이지 id 없음', !/['"][12]-[1-8]['"]/.test(fs.readFileSync(path.join(S, 'sim.js'), 'utf8')));
  var want = { '1-3': [122, 0.9, 'perfect', 7], '1-7': [140, 1.3, 'height', 26], '2-2': [140, 1.5, 'contact', 22], '2-6': [128, 0.8, 'width', 22], '2-8': [136, 0.9, 'height', 32] };
  Object.keys(want).forEach(function (i) { var q = G.get(i), w = want[i]; T('데이터 ' + i, q.v === w[0] && q.a === w[1] && q.goal.t === w[2] && q.goal.n === w[3], q); });
  var threw = false; try { mk('9-9', 1); } catch (e) { threw = true; } T('없는 스테이지 예외', threw);
  G.list.forEach(function (q) {
    var o = auto(mk(q.id, 5), 0), r = o.result(); T(q.id + ' 정확히 놓으면 클리어', r.cleared && r.cause === 'clear' && r.stars[0] === true, r);
    T(q.id + ' 재생 일치', JSON.stringify(Sim.replay(JSON.parse(JSON.stringify(o.replay())))) === JSON.stringify(r));
  });
  T('완벽하면 별 3개', G.list.every(function (q) { var r = auto(mk(q.id, 5), 0).result(); return r.stars[1] && r.stars[2]; }), G.list.map(function (q) { return auto(mk(q.id, 5), 0).result().stars; }));
  var rp = auto(mk('1-4', 5), 0).replay(), z = JSON.parse(JSON.stringify(rp)); z.stage = '9-9'; T('모르는 스테이지 재생 거부', Sim.replay(z) === null); z = JSON.parse(JSON.stringify(rp)); z.gauge = 500; T('잘못된 게이지 거부', Sim.replay(z) === null);
  // 설계도
  var o = mk('1-4', 3); dropAt(o, 0); T('10층까지는 설계도 없음', o.state.target.x === o.state.topX); o = open(mk('1-4', 3)); var tx = o.state.topX, tw = o.state.topW; T('설계도 윤곽 +24', Math.abs(o.state.target.x - tx - 24) < 1e-6 && o.state.target.w === tw, [o.state.target, tx]); dropAt(o, 0); T('윤곽에 놓으면 PERFECT', o.state.perfects === 11 && Math.abs((o.state.topX + o.state.topW / 2) - (tx + tw / 2 + 24)) < 3);
  o = mk('1-1', 3); dropAt(o, 0); T('설계도 없으면 기준=맨 위 판', o.state.target.x === o.state.topX && o.state.target.w === o.state.topW);
  // 짐: 오른쪽 묶음
  o = mk('1-5', 3); dropAt(o, 0); T('첫 짐은 오른쪽', o.state.cargo.side === 1); dropAt(o, -20); T('반대쪽이 잘리면 안전', o.state.cargo.lost.length === 0 || !o.state.cargo.lost[0], o.state.cargo); dropAt(o, 8); T('12px 미만은 버팀', !o.state.cargo.lost[0]); dropAt(o, 18); T('12px 이상 잘리면 잃음', !!o.state.cargo.lost[0], o.state.cargo);
  auto(o, 0, 1); T('5층 뒤 짐이 왼쪽', o.state.floors >= 5 && o.state.cargo.side === -1, [o.state.floors, o.state.cargo]); auto(o, 0); T('하나 잃어도 3개면 성공, 별 하나 부족', o.result().cleared && o.result().parcels === 3 && o.result().stars[1] === true && o.result().stars[2] === false, o.result());
  // 폭 목표 실패, 층 제한 실패
  o = auto(mk('1-6', 3), function (s) { return s.golden ? 0 : (s.floors % 2 ? 14 : -14); }); T('폭이 모자라면 goal 실패', !o.result().cleared && (o.result().cause === 'goal' || o.result().cause === 'miss' || o.result().cause === 'thin'), o.result());
  // 고양이
  o = mk('1-2', 3); T('10층까지는 고양이 없음', !o.state.cat); open(o); T('고양이 자리', o.state.cat && o.state.cat.side === 1 && !o.state.cat.boss); auto(o, 0, 3); o.advanceTo(o.state.tick + 60); T('3층 뒤 자리 이동', o.state.cat.side === -1);
  o = open(mk('1-8', 3)); o.advanceTo(o.state.tick + 40); var up = [], dn = [], lx = o.state.fly.x, sp0 = Math.abs(o.state.fly.vx) / 240; for (var q8 = 0; q8 < 900; q8++) { o.step(); var mv = o.state.fly.x - lx, le = o.state.cat.lean; lx = o.state.fly.x; if (Math.abs(le) > 2 && Math.abs(mv) > 0.01) (mv * le > 0 ? dn : up).push(Math.abs(mv) / sp0); } function avg(a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; } T('심술 고양이: 내려갈 때 빠르고 올라갈 때 느리다', avg(dn) > 1.03 && avg(up) < 0.97, [avg(dn), avg(up), dn.length, up.length]);
  // 돌풍: 예고 0.8초, 3~6초, 양쪽 가운데 무작위, 타면 빠르고 거스르면 느리다
  o = open(rec(mk('2-1', 3))); T('10층까지는 돌풍 없음', evs(o, 'gustWarn').length === 0 && o.state.floors === 10); T('11층에서 장애물 알림', evs(o, 'stageHazard').length === 1 && evs(o, 'stageHazard')[0].hazards.join() === 'gust'); var calm = 0, i, ride = [], fight = [], px = null; for (i = 0; i < 30000; i++) { o.step(); var gu = o.state.gust, fs0 = o.state.fly; if (gu.phase !== 'blow' && gu.blow !== 0) calm++; if (px !== null && gu.blow === gu.power) { var mv0 = (fs0.x - px) * 240 / fs0.vx; if (mv0 > 0.3 && mv0 < 2) (fs0.vx * gu.dir > 0 ? ride : fight).push([mv0, gu.power]); } px = fs0.x; }
  var w1 = evs(o, 'gustWarn'), g1 = evs(o, 'gustOn'); T('돌풍 예고 192틱 전', g1.length > 10 && g1.every(function (e, k) { return e.tick - w1[k].tick === 192; })); T('돌풍은 양쪽에서', g1.some(function (e) { return e.dir > 0; }) && g1.some(function (e) { return e.dir < 0; })); T('돌풍 3~6초', g1.every(function (e) { return e.dur >= 720 && e.dur <= 1440; })); T('잠잠할 때 0', calm === 0);
  T('바람을 타면 세기만큼 빠르다', ride.length > 100 && ride.filter(function (q) { return Math.abs(q[0] - 1 - q[1]) > 0.01; }).length < ride.length * 0.03, ride[0]); T('거스르면 세기만큼 느리다', fight.length > 100 && fight.filter(function (q) { return Math.abs(q[0] - 1 + q[1]) > 0.01; }).length < fight.length * 0.03, fight[0]);
  var pw = [[], []]; for (i = 0; i < 3000; i++) { pw[0].push(C.gustFor(i, 1, 0).power); pw[1].push(C.gustFor(i, 1, 1).power); } var mm = pw.map(function (a) { return [Math.min.apply(0, a), Math.max.apply(0, a)]; }); T('돌풍 세기 10~35%, 높을수록 세다', mm[0][0] >= 0.1 && mm[1][1] <= 0.35 && mm[1][0] > mm[0][1], mm);
  // 배달: 모자란 게 확정되면 바로 끝나고, 도움은 짐 보호
  o = rec(mk('1-5', 3)); auto(o, function (s) { return s.cargo.side * 13; }); T('짐 셋을 놓치면 바로 끝', o.state.cause === 'goal' && o.state.floors < 15 && o.state.cargo.lost.filter(Boolean).length === 3, [o.state.floors, o.state.cause, o.state.cargo]);
  o = rec(mk('1-5', 3, { assist: true })); T('배달 도움은 부활권이 아니다', o.state.inv.length === 0 && o.state.cargo.guard === 1); dropAt(o, 0); dropAt(o, 20); T('짐 보호가 한 번 막는다', !o.state.cargo.lost[0] && o.state.cargo.guard === 0, o.state.cargo); dropAt(o, 20); T('두 번째는 놓친다', !!o.state.cargo.lost[0] && evs(o, 'parcelSaved').length === 1);
  o = open(rec(mk('2-8', 3))); for (i = 0; i < 1200; i++) o.step(); T('연 예고 192틱 전', evs(o, 'gustOn')[0].tick - evs(o, 'gustWarn')[0].tick === 192);
  // 황금 시간
  o = mk('1-1', 3, { gauge: 99 }); dropAt(o, 0); T('100이면 다음 출발에 발동', !o.state.golden && o.state.gauge === 100, o.state.gauge); o.advanceTo(o.state.tick + 40); T('발동', !!o.state.golden && o.state.gauge === 0); var tg = o.state.tick, w0 = o.state.topW, sc = o.state.score; dropAt(o, 40); T('잘리지 않음, 점수 2배', o.state.topW === w0 && o.state.score - sc >= 400 && o.state.gauge === 0, [w0, o.state.topW, o.state.score - sc]);
  T('8초 유지', Math.abs(o.state.golden.until - tg) >= 1880 && Math.abs(o.state.golden.until - tg) <= 1920, o.state.golden.until - tg);
  o = Sim.create({ seed: 3, stage: null, gauge: 40 }); T('무한 모드 게이지 이어받기', o.state.gauge === 40 && o.state.goal === null && o.result().gaugeOut === 40);
  // 도움과 아이템
  T('assist 부활권', mk('1-8', 3, { assist: true }).state.inv.some(function (q) { return q.id === 'revive'; }) && mk('1-8', 3).state.inv.length === 0);
  o = rec(mk('1-6', 3)); for (i = 0; i < 400000 && o.state.phase !== 'over'; i++) { o.step(); if (o.state.phase === 'fly' && Math.abs(dc(o.state)) < 0.8) { o.tap(); } } var sp = evs(o, 'itemSpawn'); T('스테이지 아이템은 pool만', sp.length === 2 && sp.every(function (e) { return ['precision', 'slow', 'expand'].indexOf(e.id) >= 0; }), sp);
}
// 난이도 범위: 설계서 9절의 ±(표본 오차 포함) 허용치. 봇은 48틱 앞에서 놓을 시점을 정한다.
var BAND = { '1-1': [88, 92], '1-2': [57, 91], '1-3': [32, 85], '1-4': [74, 92], '1-5': [34, 87], '1-6': [24, 85], '1-7': [17, 79], '1-8': [10, 70], '2-1': [49, 89], '2-2': [33, 84], '2-3': [31, 75], '2-4': [26, 69], '2-5': [32, 87], '2-6': [24, 71], '2-7': [15, 68], '2-8': [15, 79] };
var TOP = { '1-7': 94, '1-8': 85, '2-3': 97, '2-4': 84, '2-6': 97, '2-7': 91, '2-8': 94 }, N = 200;
function bot(q, sd, seed) {
  var o = mk(q.id, seed), r = C.rng(seed, 77, 1), due = -1, k = sd * 0.24 * (q.cat || q.boss === 'cat' ? 1.15 : 1);
  function gs() { return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.283185 * r()); }
  while (o.state.phase !== 'over' && o.state.tick < 72000) { o.step(); var s = o.state; if (s.phase !== 'fly') { due = -1; continue; }
    if (due < 0) { var aim = q.cargo && !s.golden ? -s.cargo.side * Math.min(sd * 0.09, 9) : 0, n = s.floors === 0 ? 1 : -(dc(s) - aim) / (s.fly.vx / 240); if (n >= 0 && n <= 48) due = s.tick + Math.max(0, Math.round(n + gs() * k)); }
    if (due >= 0 && s.tick >= due) { o.tap(); due = -1; } }
  return o.result().cleared;
}
G.list.forEach(function (q, i) { if (SH >= 0 && i % 4 !== SH) return; var out = [100, 70].map(function (sd) { var c = 0; for (var k = 0; k < N; k++) if (bot(q, sd, k * 31 + sd)) c++; return c / N * 100; }); console.log('  ' + q.id + '  100ms ' + out[0] + '%  70ms ' + out[1] + '%'); T(q.id + ' 난이도', out[0] >= BAND[q.id][0] && out[1] >= BAND[q.id][1] && (!TOP[q.id] || out[1] <= TOP[q.id]), out); });
console.log('통과 ' + pass + ' / ' + (pass + fail.length)); process.exit(fail.length ? 1 : 0);
