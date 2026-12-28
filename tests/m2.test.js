'use strict';
// 설계자 소유 합격 테스트: M2(머무는 대포·특수블록·보호막·떨어지는 아이템·높이와 랜드마크·뱃지).
var fs = require('fs'), path = require('path'), vm = require('vm'), S = path.join(__dirname, '..', 'src'), pass = 0, fail = [];
function T(n, c, i) { if (c) pass++; else { fail.push(n); console.log('  FAIL ' + n + (i === undefined ? '' : ' (' + JSON.stringify(i) + ')')); } }
var b = {}; vm.createContext(b); vm.runInContext(['core.js', 'stages.js', 'sim.js', 'meta.js'].map(function (f) { return fs.readFileSync(path.join(S, f), 'utf8'); }).join('\n') + '\n;this.C=HBCore;this.G=HBStages;this.S=HBSim;this.M=HBMeta;', b);
var C = b.C, Sim = b.S, M = b.M, F = C.CFG;
function dc(s) { return (s.fly.x + s.fly.w / 2) - (s.target.x + s.windCur + s.target.w / 2); }
// off만큼 어긋나게 놓는다. each(e, state)
function land(o, off, each, lim) {
  var n = 0, want = o.state.floors + 1;
  while (o.state.floors < want && o.state.phase !== 'over' && n++ < (lim || 20000)) {
    o.step(); o.drainEvents().forEach(function (e) { if (each) each(e, o.state); });
    if (o.state.phase === 'fly' && Math.abs(dc(o.state) - off) < 1) { o.tap(); o.drainEvents().forEach(function (e) { if (each) each(e, o.state); }); }
  }
}
function toFly(o, each) { var n = 0; while (o.state.phase !== 'fly' && o.state.phase !== 'over' && n++ < 9000) { o.step(); o.drainEvents().forEach(function (e) { if (each) each(e, o.state); }); } }

var SH = process.argv[2] === undefined ? -1 : +process.argv[2];   // 0~5를 주면 그 구간만(병렬 실행용). 구간끼리는 서로 기대지 않는다
function on(k) { return SH < 0 || SH === k; }
var sd, o, g, k, evs = [];
function log(e) { evs.push(e); }

if (on(0)) {
// 1. 머무는 대포
var vis = [], ratios = [], big = 0, inFly = 0, inWait = 0, okW = true, keepFly = true, cn = 0;
for (var sd = 1; sd < 1200 && cn < 90; sd++) {
  var cz = [10, 11, 12].map(function (k) { return Sim.zoneFor(sd, b.G.endless.first + (k - 1) * b.G.endless.len + 1); }).filter(function (z) { return z.hazards[0] === 'cannon'; })[0]; if (!cz) continue; cn++;
  var o = Sim.create({ seed: sd }), v = null, w0 = 0, fw = 0;
  var each = function (e, s) {
    if (e.type === 'cannonIn') v = { from: s.floors, shots: 0, out: null };
    if (e.type === 'cannonShot') v.shots++;
    if (e.type === 'cannonHit') { ratios.push(e.ratio); if (e.big) big++; if (s.phase === 'fly') { inFly++; if (fw && Math.abs(s.fly.w - fw) > 1e-6) keepFly = false; } else inWait++; if (Math.abs(s.topW - e.w) > 1e-6 || Math.abs(s.target.w - e.w) > 1e-6 || Math.abs(e.w + e.cutW - w0) > 1e-6) okW = false; }
    if (e.type === 'cannonOut') { v.out = s.floors; vis.push([v.out - v.from, v.shots]); }
  };
  var g = 0;
  while (o.state.floors < cz.from + 5 && o.state.phase !== 'over' && g++ < 90000) { o.step(); o.drainEvents().forEach(function (e) { each(e, o.state); }); w0 = o.state.topW; fw = o.state.fly ? o.state.fly.w : 0; if (o.state.phase === 'fly' && Math.abs(dc(o.state) - (o.state.floors < 9 ? 0 : 4)) < 0.9) { o.tap(); o.drainEvents().forEach(function (e) { each(e, o.state); }); w0 = o.state.topW; } }
}
T('대포가 떠남', vis.length >= 25, vis.length);
T('2턴 이상 머묾', vis.every(function (q) { return q[0] >= 2 && q[0] <= 5; }) && vis.filter(function (q) { return q[0] <= 4; }).length > vis.length * 0.8, vis);
T('2~4발', vis.every(function (q) { return q[1] >= 2 && q[1] <= 4; }), vis);
T('날고 있을 때도 쏨', inFly > 20 && inWait > 0, [inFly, inWait]);
T('맞으면 폭이 줄고 기준이 따라감', okW); T('나는 판의 폭은 그대로', keepFly);
var norm = ratios.filter(function (r) { return r < 0.3; });
T('10~20% 또는 35%', ratios.every(function (r) { return (r >= 0.0999 && r <= 0.2001) || Math.abs(r - 0.35) < 1e-6; }), ratios.slice(0, 9));
T('큰 손상은 10% 안팎', big / ratios.length > 0.03 && big / ratios.length < 0.2, [big, ratios.length]);
}

if (on(1) || on(4) || on(5)) {   // 씨앗 400개를 셋으로 나눈다
// 2. 특수블록 등장
var first = [], gap = [], got = {}, rolls = 0, hit = 0;
for (sd = SH < 0 ? 1 : 1 + [1, 4, 5].indexOf(SH); sd <= 400; sd += SH < 0 ? 1 : 3) { o = Sim.create({ seed: sd }); var last = 0; o.advanceTo(7200 + 4800 * 5 + 1); o.drainEvents().forEach(function (e) { if (e.type !== 'specialRoll') return; rolls++; if (!last) first.push(e.tick); else gap.push(e.tick - last); last = e.tick; if (e.id) { hit++; got[e.id] = (got[e.id] || 0) + 1; } }); }
T('첫 추첨 30초', first.every(function (t) { return t === 7200; })); T('20초마다', gap.every(function (t) { return t === 4800; })); T('네 종류 모두', Object.keys(got).length === 4, got);
o = Sim.create({ stage: '1-2', seed: 3 }); o.advanceTo(20000); T('미션엔 없음', o.drainEvents().every(function (e) { return e.type !== 'specialRoll' && e.type !== 'landmark'; }));

}

if (on(1)) {
// 3. 재생블록
o = Sim.create({ seed: 5 }); land(o, 0); land(o, 40); land(o, 40); o.debugSpecial('regen'); evs = [];
land(o, 0, log); T('재생블록이 날아옴', evs.some(function (e) { return e.type === 'special' && e.id === 'regen'; }) && o.state.blocks[3].sp === 'regen'); var wr = o.state.topW; evs = [];
land(o, 25, log); var rg = evs.filter(function (e) { return e.type === 'regen'; })[0]; T('35% 복원', rg && Math.abs(rg.gain - (F.BASE_W - rg.from) * 0.35) < 0.01 && o.state.topW > rg.from, rg); evs = []; land(o, 0, log); T('한 번만', !evs.some(function (e) { return e.type === 'regen'; }));
}

if (on(2)) {
// 4. 자석블록
var mg = [[0, 0], [0, 0], [0, 0]];
for (sd = 1; sd <= 300; sd++) { o = Sim.create({ seed: sd }); land(o, 0); o.debugSpecial('magnet'); land(o, 0); for (var k = 0; k < 3; k++) { evs = []; land(o, 30, log); var mp = evs.filter(function (e) { return e.type === 'magPull'; })[0], ld = evs.filter(function (e) { return e.type === 'land'; })[0]; if (!mp || !ld) break; mg[k][1]++; if (mp.ok) { mg[k][0]++; if (!ld.perfect) mg[k][0] = -999; } } }
T('자석 100·75·50%', mg[0][0] === mg[0][1] && Math.abs(mg[1][0] / mg[1][1] - 0.75) < 0.08 && Math.abs(mg[2][0] / mg[2][1] - 0.5) < 0.09, mg);
o = Sim.create({ seed: 2 }); land(o, 0); o.debugSpecial('magnet'); land(o, 0); toFly(o); for (g = 0; g < 2000 && Math.abs(dc(o.state)) < 185; g++) o.step(); o.drainEvents(); o.tap(); T('완전히 빗나가도 당김', o.state.phase !== 'over' && o.state.combo > 0, [o.state.phase, o.state.combo]);

// 5. 강철블록
['storm', 'fire', 'gravity', 'gust', 'ice', 'goblin', 'bosscat'].forEach(function (hz) {
  var q = Sim.create({ seed: 8 }); for (var i = 0; i < 7; i++) land(q, 0); toFly(q); q.debugHazard(hz); q.debugSpecial('steel'); land(q, 0); toFly(q); var ok = q.state.fly && q.state.fly.sp === 'steel', w = q.state.fly.w, v0 = Math.abs(q.state.fly.vx), px = q.state.fly.x, mx = 0;
  for (i = 0; i < 900; i++) { q.step(); mx = Math.max(mx, Math.abs(q.state.fly.x - px)); px = q.state.fly.x; if (Math.abs(q.state.fly.w - w) > 1e-6 || Math.abs(Math.abs(q.state.fly.vx) - v0) > 1e-6) ok = false; }
  T('강철은 ' + hz + ' 무시', ok && mx <= v0 / 240 + 1e-6, [mx, v0 / 240]);
});
}

if (on(3)) {
// 6. 행운블록
var lk = 0, late = 0; for (sd = 1; sd <= 300; sd++) { o = Sim.create({ seed: sd }); land(o, 0); o.debugSpecial('lucky'); land(o, 20); var bs = null, fl0 = o.state.floors; for (k = 0; k < 3 && !bs; k++) land(o, k % 2 ? 12 : -12, function (e, s) { if (e.type === 'bonusStart') bs = e; }); toFly(o, function (e) { if (e.type === 'bonusStart') bs = e; }); if (bs && bs.reason === 'lucky') lk++; else if (bs) late++; }
T('행운 50%', Math.abs(lk / 300 - 0.5) < 0.09, [lk, late]);

// 7. 보호막
o = Sim.create({ seed: 6 }); land(o, 0); o.debugGive('shield'); var ws = o.state.topW, sv = []; evs = [];[30, -30, 30].forEach(function (d) { land(o, d, log); sv.push(o.state.topW); });
T('3턴 안 깎임', sv.every(function (w) { return Math.abs(w - sv[0]) < 1e-6; }) && !o.state.inv.length, sv); T('남은 턴 알림', evs.filter(function (e) { return e.type === 'itemUse' && e.id === 'shield' && e.saved; }).map(function (e) { return e.left; }).join() === '2,1,0'); evs = []; land(o, 30, log); T('그 뒤엔 깎임', evs.some(function (e) { return e.type === 'land' && e.cut && e.cut.w > 25; }));
o = Sim.create({ seed: 6 }); land(o, 0); toFly(o); o.debugGive('shield'); o.debugHazard('cannon'); evs = []; land(o, 0, log); for (g = 0; g < 1600; g++) { o.step(); o.drainEvents().forEach(log); } T('보호막이 포탄을 튕김', evs.some(function (e) { return e.type === 'cannonBlock' && e.by === 'shield'; }) && !evs.some(function (e) { return e.type === 'cannonHit'; }), evs.map(function (e) { return e.type; }).filter(function (t) { return /cannon/.test(t); }));

// 8. 떨어지는 아이템
var ttl = []; for (sd = 1; sd <= 60; sd++) { o = Sim.create({ seed: sd }); var it = o.debugSpawn('slow'); ttl.push(it.dieTick - it.bornTick); if (it.path.length !== 4) ttl.push(0); } T('떨어지는 시간이 제각각', Math.min.apply(null, ttl) >= 1020 && Math.max.apply(null, ttl) <= 1440 && Math.max.apply(null, ttl) - Math.min.apply(null, ttl) > 300);

// 9. 높이·랜드마크
T('1층 2m', C.heightOf(29) === 58 && C.heightText(1372) === '2,744m'); T('랜드마크 수', C.landmarksPassed(28) === 0 && C.landmarksPassed(29) === 1 && C.landmarksPassed(1372) === 10 && C.nextLandmark(29).id === 'liberty' && C.nextLandmark(2000) === null);
var lm = []; o = Sim.create({ seed: 12 }); for (k = 0; k < 60 && o.state.phase !== 'over'; k++) land(o, 0, function (e, s) { if (e.type === 'landmark') lm.push([e.id, s.floors]); }); T('넘는 층에서 한 번씩', lm[0] && lm[0][0] === 'pisa' && lm[0][1] === 29 && lm[1] && lm[1][0] === 'liberty' && lm[1][1] === 47 && lm.length === 2, lm); T('결과에 높이', o.result().height === o.result().floors * 2);

// 10. 재생(다시 보기) 일치
var same = true; for (sd = 1; sd <= 12; sd++) { o = Sim.create({ seed: sd }); o.advanceTo(3); for (k = 0; k < 70 && o.state.phase !== 'over'; k++) land(o, (k * 7 + sd) % 5 - 2); var r = Sim.replay(o.replay()); if (!r || r.hash !== o.result().hash || r.floors !== o.result().floors) same = false; } T('다시 보기 같음', same);

// 11. 뱃지
if (M.badgeList) {
  var save = { bestFloor: 50, badges: [], coins: 0 }, out = M.checkBadges(save, []); T('뱃지 소급', save.badges.join() === 'pisa,liberty' && out.length === 2 && save.coins > 0, save); T('두 번 주지 않음', M.checkBadges(save, []).length === 0); T('장식장 목록', M.badgeList(save).length === 10 && M.badgeList(save)[0].got && !M.badgeList(save)[2].got);
} else T('뱃지 함수', false);
}

console.log('통과 ' + pass + ' / ' + (pass + fail.length)); process.exit(fail.length ? 1 : 0);
