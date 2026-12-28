'use strict';
// 설계자 소유 합격 테스트: 구현자는 수정하지 않는다.
var fs = require('fs'), path = require('path'), vm = require('vm');
var S = path.join(__dirname, '..', 'src'), pass = 0, fail = [];
function T(n, c, i) { if (c) pass++; else { fail.push(n); console.log('  FAIL ' + n + (i === undefined ? '' : ' (' + JSON.stringify(i) + ')')); } }
function code(f) { return fs.readFileSync(path.join(S, f), 'utf8'); }
function strip(s) { return s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1'); }
// 난수·시계·초월함수를 막은 환경에서 실행한다
function load(sabotage) {
  var box = {}; vm.createContext(box);
  if (sabotage) vm.runInContext("['random','sin','cos','tan','exp','pow','log','sqrt'].forEach(function(k){Math[k]=function(){throw new Error('금지된 Math.'+k)}}); Date = undefined;", box);
  vm.runInContext(code('core.js') + '\n' + code('stages.js') + '\n' + code('sim.js') + '\n;this.C=HBCore;this.S=HBSim;', box);
  return box;
}
['core.js', 'stages.js', 'sim.js'].forEach(function (f) {
  var s = strip(code(f));
  T(f + ' 금지 API 없음', !/Math\.(random|sin|cos|tan|exp|pow|log|sqrt)|Date\b|performance|setTimeout|document|window/.test(s), (s.match(/Math\.(random|sin|cos|exp|pow)|Date\b|performance|setTimeout|document|window/g) || []).slice(0, 5));
  T(f + ' ES5', !/=>|\blet\b|\bconst\b|\bclass\b|`/.test(s));
});
var B = load(true), C = B.C, Sim = B.S;
// 수치
T('규칙 버전', C.CFG.RULES_VERSION === 15); T('세계 폭', C.CFG.WORLD_W === 390); T('틱', C.CFG.TICK_HZ === 240);
T('속도 1층', C.moveSpeed(1, { climates: ['none'] }) === 142); T('속도 11층', Math.abs(C.moveSpeed(11, { climates: ['none'] }) - 167) < 1e-9);
T('속도 상한', C.moveSpeed(500, { climates: ['none'] }) === 302);
var worst = 0; for (var u = -3; u < 3; u += 0.0007) worst = Math.max(worst, Math.abs(C.sinTurn(u) - Math.sin(2 * Math.PI * u)));
T('sinTurn 오차', worst < 1e-7, worst);
function seq(a, b, c, n) { var r = C.rng(a, b, c), o = []; while (n--) o.push(r()); return o; }
T('rng 같은 인자 같은 수열', seq(7, 2, 3, 20).join() === seq(7, 2, 3, 20).join());
T('rng 인자별 다름', seq(7, 2, 3, 5).join() !== seq(7, 2, 4, 5).join() && seq(7, 2, 3, 5).join() !== seq(7, 3, 3, 5).join() && seq(8, 2, 3, 5).join() !== seq(7, 2, 3, 5).join());
var firsts = [], k; for (k = 0; k < 20000; k++) firsts.push(C.rng(k, 2, 1)());
var mean = firsts.reduce(function (a, b) { return a + b; }, 0) / firsts.length;
T('rng 범위·평균', firsts.every(function (x) { return x >= 0 && x < 1; }) && Math.abs(mean - 0.5) < 0.01, mean);
var x1 = C.climateFor(65, 11).join(); C.climateFor(5, 99); C.climateFor(65, 12);
T('혼돈 기후가 다른 조회에 영향받지 않음', C.climateFor(65, 11).join() === x1 && C.climateFor(70, 11).join() === x1);

function dcOf(s) { var f = s.fly; return (f.x + f.w / 2) - (s.target.x + s.windCur + s.target.w / 2); }
// 봇: 중심을 지나는 순간 + 지연 틱에 탭. pickAll이면 하늘 아이템도 잡는다
function play(seed, delay, opt) {
  opt = opt || {}; var sim = (opt.box || Sim).create({ seed: seed, carryCombo: opt.carry || 0 }), prev = null, due = -1, guard = 0, jr = C.rng(seed, 99, 1), evs = [];
  while (sim.state.phase !== 'over' && sim.state.floors < (opt.cap || 80) && guard++ < 400000) {
    sim.step(); var s = sim.state;
    if (opt.pickAll && s.field.length && s.tick - s.field[0].bornTick > 60) sim.pick(s.field[0].uid);
    if (s.phase === 'fly' && s.fly) {
      var d = dcOf(s);
      if (due < 0 && s.floors === 0) due = s.tick + Math.floor(jr() * (delay + 1));   // 첫 판은 중앙에서 출발
      if (due < 0 && prev !== null && (d === 0 || (d > 0) !== (prev > 0) || (Math.abs(d) < 3 && Math.abs(d) > Math.abs(prev)))) due = s.tick + Math.floor(jr() * (delay + 1));
      prev = d;
      if (due >= 0 && s.tick >= due) { sim.tap(); due = -1; prev = null; }
    } else { prev = null; due = -1; }
    if (opt.events) evs = evs.concat(sim.drainEvents()); else sim.drainEvents();
  }
  sim.evs = evs; return sim;
}
// 벽 가까이에서 계속 놓아 탑을 좁힌다. stop(state)이 참이면 멈춘다
function sloppy(o, stop) { var n = 0; o.step(); o.tap(); while (o.state.phase !== 'over' && !stop(o.state) && n++ < 60) { o.advanceTo(o.state.tick + 40); if (o.state.phase === 'fly') o.tap(); } return o; }
function tapNear(o, off) { var n = 0; while (n++ < 5000) { o.step(); if (o.state.phase === 'fly' && Math.abs(dcOf(o.state)) <= off) return o.tap(); } return false; }
function perfectOnce(o) { var prev = null, n = 0; while (n++ < 5000) { o.step(); var s = o.state; if (s.phase !== 'fly') continue; var d = dcOf(s); if (prev !== null && (d > 0) !== (prev > 0)) return o.tap(); prev = d; } return false; }
function key(r) { return JSON.stringify(r); }
// 첫 두 층의 점수: 판 색마다 다른 기본 점수 × 콤보 × PERFECT 두 배
function bp(f) { return C.blockBase(C.blockBand(1, f), false); }
var p1 = C.landPoints(bp(1), true, 1), p2 = p1 + C.landPoints(bp(2), true, 2);
var a = play(1, 0, { cap: 1 }); T('1층 PERFECT 점수', p1 >= 400 && a.state.score === p1, [a.state.score, p1]);
a = play(1, 0, { cap: 2 }); T('2층 누적 점수', a.state.score === p2, [a.state.score, p2]);
T('스타 2층 = 4', a.state.coins === 4, a.state.coins);
T('state 필드', ['tick', 'phase', 'floors', 'score', 'combo', 'climate', 'stage', 'windCur', 'topX', 'topW', 'blocks', 'inv', 'field', 'landErr', 'contacts', 'perfects'].every(function (q) { return a.state[q] !== undefined; }));
// 빗나감
a = sloppy(Sim.create({ seed: 3, carryCombo: 0 }), function () { return false; });
T('대충 놓으면 곧 실패', a.state.phase === 'over' && a.state.floors < 12 && (a.state.cause === 'miss' || a.state.cause === 'thin'), [a.state.phase, a.state.cause, a.state.floors]);
var endT = a.state.tick; a.advanceTo(endT + 500); T('종료 후 고정', a.state.tick === endT && a.tap() === false);
// 재생 1,000판: 지연 0~22틱(0~92ms), 절반은 아이템 획득
var t0 = Date.now(), bad = 0, floors = [], climates = {}, B2 = load(true);
var SH = process.argv[2] === undefined ? -1 : +process.argv[2];   // 0~3을 주면 1,000판의 1/4만(병렬 실행용)
for (k = 0; k < 1000; k++) {
  if (SH >= 0 && k % 4 !== SH) continue;
  var s1 = play(k * 7919 + 1, k % 37, { pickAll: k % 2 === 0, carry: k % 5, cap: 90 }), rep = JSON.parse(JSON.stringify(s1.replay())), r1 = s1.result();
  if (key(B2.S.replay(rep)) !== key(r1)) bad++;
  floors.push(r1.floors);
}
T('1,000판 재생 결과 동일', bad === 0, bad);
floors.sort(function (p, q) { return p - q; });
console.log('  재생 ' + (Date.now() - t0) + 'ms, 층 최소/중앙/최대 ' + floors[0] + '/' + floors[floors.length >> 1] + '/' + floors[floors.length - 1]);
T('다양한 길이의 판', floors[0] < 60 && floors[floors.length - 1] >= 70);
// 조작된 기록 거부
var g = play(5, 6, { cap: 12 }).replay(), z = JSON.parse(JSON.stringify(g)); z.v = 8; T('버전 불일치 null', Sim.replay(z) === null);
z = JSON.parse(JSON.stringify(g)); z.inputs.splice(1, 0, z.inputs[0].slice()); T('중복 탭 null', Sim.replay(z) === null);
z = JSON.parse(JSON.stringify(g)); z.inputs.push([g.endTick, 'p', 9999]); T('없는 아이템 획득 null', Sim.replay(z) === null);
z = JSON.parse(JSON.stringify(g)); z.inputs[3][0] = z.inputs[1][0]; T('틱 역행 null', Sim.replay(z) === null);
// 동시에 두 판이 서로 간섭하지 않음
var p1 = Sim.create({ seed: 21 }), p2 = Sim.create({ seed: 22 }), solo = Sim.create({ seed: 21 }), q;
for (q = 0; q < 3000; q++) { p1.step(); p2.step(); solo.step(); if (q % 260 === 100) { p1.tap(); solo.tap(); } if (q % 170 === 90) p2.tap(); }
T('두 판 동시 진행 간섭 없음', key(p1.result()) === key(solo.result()));
// 층을 건너뛰지 않는 한, 아이템 획득 여부가 추첨 순서를 바꾸지 않는다(보너스 상자와 5단 블록은 층을 건너뛰므로 처음 하나까지만 비교)
function spawns(pick, sd) { var m = play(sd, 16, { cap: 60, pickAll: pick, events: true }), out = []; for (var i = 0; i < m.evs.length; i++) { var e = m.evs[i]; if (e.type === 'bonusStart' || e.type === 'stackLand') break; if (e.type === 'itemSpawn') out.push(e.id); } return out; }
var sn = 0, sok = true; for (var sq = 70; sq < 82; sq++) { var sa = spawns(true, sq), sb = spawns(false, sq), sm = Math.min(sa.length, sb.length); sn += sm; if (sa.slice(0, sm).join() !== sb.slice(0, sm).join()) sok = false; } T('등장 순서 독립', sok && sn >= 12, sn);
// 주사율 독립
function drive(hz, taps, seed) {
  var sim = Sim.create({ seed: seed }), d = Sim.createDriver(sim), i = 0, t = 1000, end = 1000 + 30000, n = 0; d.start(1000);
  while (t < end) { t = 1000 + (++n) * 1000 / hz; while (i < taps.length && taps[i] <= t) d.tap(taps[i++]); d.frame(t); }
  return key([sim.result().hash, sim.result().floors, sim.result().score, sim.replay().inputs]);
}
var okHz = true, deep = 0;
for (k = 0; k < 40; k++) {
  var m = play(k + 500, 5, { cap: 25 }), taps = m.replay().inputs.map(function (v) { return 1000 + v[0] * 1000 / 240 + 1.3; }), base = drive(60, taps, k + 500);
  deep = Math.max(deep, JSON.parse(base)[1]);
  [30, 120, 144].forEach(function (hz) { if (drive(hz, taps, k + 500) !== base) okHz = false; });
}
T('30·60·120·144Hz 결과 동일', okHz); T('주사율 시험이 충분히 깊음', deep >= 20, deep);
var ps = Sim.create({ seed: 1 }), pd = Sim.createDriver(ps); pd.start(0); pd.frame(100); var before = ps.state.tick; pd.pause(); pd.frame(200); pd.resume(90000); pd.frame(90016);
T('정지 중 시간이 흐르지 않음', before === 24 && ps.state.tick >= 26 && ps.state.tick <= 28, [before, ps.state.tick]);
pd.frame(190016); T('긴 멈춤은 250ms까지만', ps.state.tick <= 28 + 60, ps.state.tick);
// 규칙: 슬롯·부활·인장·자석·감속
function give(id, seed) { var o = Sim.create({ seed: seed || 9 }); o.debugGive(id); return o; }
var o = sloppy(give('revive'), function (q) { return q.inv.length === 0; }); T('부활', o.state.phase === 'wait' && o.state.floors >= 1, [o.state.phase, o.state.floors]); o.advanceTo(o.state.tick + 124); T('부활 대기 125틱', o.state.phase === 'wait'); o.advanceTo(o.state.tick + 2); T('부활 후 계속', o.state.phase === 'fly');
o = give('seal'); o.step(); o.tap(); while (o.state.topW > 40 && o.state.phase !== 'over') tapNear(o, Math.min(50, o.state.topW * 0.5)); T('좁은 탑 준비', o.state.phase !== 'over' && o.state.topW <= 40, o.state.topW);
var pOk = perfectOnce(o), cb = o.state.combo; o.advanceTo(o.state.tick + 40); o.tap(); T('콤보 인장 전달', pOk && cb >= 1 && o.state.phase === 'over' && o.result().carryOut === cb, [pOk, cb, o.state.phase, o.result().carryOut]);
o = give('magnet'); o.step(); o.tap(); T('PERFECT엔 자석을 쓰지 않음', o.state.inv.length === 1); o.advanceTo(o.state.tick + 40); o.tap(); T('자석 강제 PERFECT', o.state.combo === 2 && o.state.inv.length === 0, o.state.combo);
o = Sim.create({ seed: 1 });['precision', 'magnet', 'slow'].forEach(function (i) { o.debugGive(i); }); o.debugGive('precision'); T('같은 아이템 충전', o.state.inv.length === 3 && o.state.inv[0].dur === 6); o.debugGive('revive'); T('가장 오래된 아이템 교체', o.state.inv.length === 3 && !o.state.inv.some(function (i) { return i.id === 'magnet'; }), o.state.inv);
// 이벤트
var ev = {}; for (k = 0; k < 40; k++) play(k + 900, k % 16 + (k % 4 === 0 ? 14 : 0), { cap: 75, pickAll: k % 2 === 0, events: true }).evs.forEach(function (e) { ev[e.type] = (ev[e.type] || 0) + 1; });
['launch', 'land', 'contact', 'badge', 'zoneClear', 'zone', 'rest', 'gustOn', 'fogOn', 'catMove', 'snowStart', 'cannonIn', 'cannonAim', 'cannonShot', 'cannonHit', 'cannonOut', 'specialRoll', 'landmark', 'birdCarry', 'bonusStart', 'bonusLand', 'bonusEnd', 'supportRoll', 'itemSpawn', 'itemPick', 'itemMiss', 'itemUse', 'over', 'milestone'].forEach(function (n) { T('이벤트 ' + n, ev[n] > 0); });
console.log('통과 ' + pass + ' / ' + (pass + fail.length)); process.exit(fail.length ? 1 : 0);
