'use strict';
// M4 합격 테스트: 번개·소행성·폭탄, 5단 블록·20단 보너스·새 점수 3배·구급상자, 높이별 균형, 출발 아이템·광고 횟수·상품 진열.
var fs = require('fs'), path = require('path'), vm = require('vm'), S = path.join(__dirname, '..', 'src'), pass = 0, fail = [];
function T(n, c, i) { if (c) pass++; else { fail.push(n); console.log('  FAIL ' + n + (i === undefined ? '' : ' (' + JSON.stringify(i) + ')')); } }
var b = {}; vm.createContext(b);
vm.runInContext(['core.js', 'stages.js', 'sim.js', 'meta.js', 'shop.js', 'ads.js', 'platform.js'].map(function (f) { return fs.readFileSync(path.join(S, f), 'utf8'); }).join('\n') + '\n;this.C=HBCore;this.G=HBStages;this.S=HBSim;this.M=HBMeta;this.V=HBSave;this.Shop=HBShop;this.A=HBAds;', b);
var C = b.C, F = C.CFG, Sim = b.S, M = b.M, V = b.V, Shop = b.Shop, A = b.A, E = b.G.endless;
function J(x) { return JSON.parse(JSON.stringify(x)); }
function near(p, q, e) { return Math.abs(p - q) < (e || 1e-6); }
function dc(s) { return (s.fly.x + s.fly.w / 2) - (s.target.x + s.windCur + s.target.w / 2); }
function drain(o, log) { o.drainEvents().forEach(function (e) { if (log) log.push(e); }); }
// off만큼 어긋나게 한 판 놓는다
function land(o, off, log, lim) {
  var n = 0, want = o.state.floors + 1;
  while (o.state.floors < want && o.state.phase !== 'over' && n++ < (lim || 20000)) { o.step(); drain(o, log); if (o.state.phase === 'fly' && !o.state.shock && Math.abs(dc(o.state) - (off || 0)) < 1) { o.tap(); drain(o, log); } }
}
function toFly(o, log) { var n = 0; while (o.state.phase !== 'fly' && o.state.phase !== 'over' && n++ < 9000) { o.step(); drain(o, log); } }
function of(log, t) { return log.filter(function (e) { return e.type === t; }); }
// floors가 있으면 그 높이로 옮기고, 밀린 보너스가 끝난 뒤 구간의 첫 층에서 멈춘다
function mk(seed, floors) { var o = Sim.create({ seed: seed }), n = 0; land(o, 0); land(o, 14); if (floors) { o.debugFloors(floors); land(o, 14); toFly(o); } while (floors && (o.state.floors - E.first) % E.len !== 1 && o.state.phase !== 'over' && n++ < 30) { land(o, n % 2 ? 14 : -14); toFly(o); } return o; }
function same(n, o) { T(n + ' 재생 일치', JSON.stringify(Sim.replay(J(o.replay()))) === JSON.stringify(o.result())); }

// 1. 번개: 날던 판이 0.5~2초 멈췄다가 이어서 움직인다
var stun = [], frozen = true, resume = true, sd, o, ev, i, k;
for (sd = 1; sd <= 40; sd++) {
  o = mk(sd, 0); toFly(o); o.debugHazard('lightning');
  for (k = 0; k < 5 && stun.length < sd * 2; k++) {
    toFly(o); ev = []; var g = 0, x0 = null;
    while (o.state.phase === 'fly' && g++ < 900) {
      o.step(); drain(o, ev);
      if (o.state.shock) { if (x0 === null) { x0 = o.state.fly.x; } if (!near(o.state.fly.x, x0)) frozen = false; }
      if (of(ev, 'boltEnd').length) { var x1 = o.state.fly.x; for (i = 0; i < 5; i++) o.step(); if (near(o.state.fly.x, x1)) resume = false; break; }
    }
    of(ev, 'bolt').forEach(function (e) { stun.push(e.dur / 240); });
    if (o.state.phase === 'fly') land(o, 14);
    if (o.state.phase === 'over') break;
  }
}
T('번개가 친다', stun.length > 20, stun.length); T('0.5~2초 멈춤', stun.every(function (s) { return s >= 0.499 && s <= 2.001; }) && Math.max.apply(null, stun) - Math.min.apply(null, stun) > 0.8, [Math.min.apply(null, stun), Math.max.apply(null, stun)]);
T('멈춘 동안 판이 그대로', frozen); T('풀리면 다시 움직임', resume);
// 멈춘 동안 누르면 멈춘 그 자리에 떨어진다
var dropped = 0, atX = true; for (sd = 1; sd <= 30; sd++) { o = mk(sd, 0); toFly(o); o.debugHazard('lightning'); land(o, 14); toFly(o); for (i = 0; i < 900 && o.state.phase === 'fly' && !o.state.shock; i++) { o.step(); drain(o); } if (!o.state.shock) continue; for (i = 0; i < 60; i++) o.step(); drain(o); if (!o.state.shock) continue; var hx = o.state.fly.x, tx = o.state.target.x + o.state.windCur; ev = []; o.tap(); drain(o, ev); var dl = of(ev, 'land')[0]; if (!dl) continue; dropped++; if (!dl.perfect && !near(o.state.topX, Math.max(hx, tx), 1)) atX = false; } T('멈춘 자리에 떨어짐', dropped > 3 && atX, dropped);
function block(hz, give, sp, n) { var log = []; for (var q = 1; q <= (n || 14); q++) { var z = mk(q, 0); toFly(z); if (sp) z.debugSpecial(sp); else z.debugGive(give); z.debugHazard(hz); land(z, 0, log); toFly(z, log); land(z, 0, log); } return log; }
ev = block('lightning', 'shield'); T('보호막이 번개를 막음', of(ev, 'boltBlock').length > 0 && !of(ev, 'bolt').length, [of(ev, 'boltBlock').length, of(ev, 'bolt').length]);

// 2. 소행성: 받치는 탑이 놓을 때까지 흔들리고, 움직이는 판은 흔들리지 않는다
var hits = 0, sway = 0, blockSame = true, endOk = true, amps = {};
for (sd = 1; sd <= 30; sd++) [6, 160].forEach(function (fl) {
  o = mk(sd, fl); toFly(o); o.debugHazard('asteroid'); land(o, 0); ev = []; g = 0;
  toFly(o, ev);
  while (o.state.phase === 'fly' && !of(ev, 'astroHit').length && g++ < 700) { o.step(); drain(o, ev); }
  if (!o.state.quake) return; hits++; amps[fl] = Math.max(amps[fl] || 0, o.state.quake.amp);
  var lo = 1e9, hi = -1e9; for (i = 0; i < 700 && o.state.phase === 'fly'; i++) { o.step(); drain(o, ev); lo = Math.min(lo, o.state.windCur); hi = Math.max(hi, o.state.windCur); }
  if (o.state.phase !== 'fly') return; if (hi - lo > 6) sway++; if (!o.state.quake) endOk = false; land(o, 0, ev); if (o.state.phase !== 'over' && (o.state.quake || !of(ev, 'quakeEnd').length)) endOk = false;
});
T('소행성이 부딪힌다', hits > 15, hits); T('탑이 좌우로 흔들림', sway >= hits * 0.9, [sway, hits]); T('놓을 때까지만 흔들림', endOk); T('높을수록 크게 흔들림', amps[160] > amps[6], amps);
ev = block('asteroid', 'shield'); T('보호막은 소행성 면역', of(ev, 'astroBlock').length > 0 && !of(ev, 'astroHit').length, [of(ev, 'astroBlock').length, of(ev, 'astroHit').length]);
// 강철 블록이 받치는 탑 위에서는 흔들리지 않는다
var stHit = 0, stBlock = 0; for (sd = 1; sd <= 20; sd++) { o = mk(sd, 0); toFly(o); o.debugHazard('asteroid'); o.debugSpecial('steel'); land(o, 0); toFly(o); if (o.state.fly && o.state.fly.sp === 'steel') { ev = []; land(o, 0, ev); stHit += of(ev, 'astroHit').length; stBlock += of(ev, 'astroBlock').length; } }
T('강철 블록은 소행성 면역', stHit === 0, [stHit, stBlock]);

// 3. 폭탄: 누르면 받치는 판의 15%, 그냥 두면 아무 일 없다
o = mk(3, 30); toFly(o); var w0 = o.state.topW, fw = o.state.fly.w, it = o.debugSpawn('bomb'); ev = []; o.pick(it.uid); drain(o, ev);
T('폭탄은 15% 깎음', near(o.state.topW, w0 * 0.85, 1e-3) && of(ev, 'bombHit').length === 1, [w0, o.state.topW]); T('나는 판은 그대로', near(o.state.fly.w, fw)); T('폭탄은 칸을 안 차지함', !o.state.inv.length);
o = mk(3, 30); toFly(o); w0 = o.state.topW; o.debugSpawn('bomb'); for (i = 0; i < 2200; i++) { o.step(); drain(o); } T('안 누르면 안전', near(o.state.topW, w0) && !o.state.field.some(function (f) { return f.id === 'bomb'; }));
o = mk(3, 30); toFly(o); o.debugGive('shield'); w0 = o.state.topW; it = o.debugSpawn('bomb'); ev = []; o.pick(it.uid); drain(o, ev); T('보호막이 폭탄을 막음', near(o.state.topW, w0) && of(ev, 'bombBlock').length === 1);
// 떨어지는 것 가운데 폭탄의 몫. 하늘에는 한 번에 하나만 있고, 앞의 것이 사라진 뒤 쉬었다가 다음 것이 나온다
var skyMax = 0, gapMin = 1e9, twice = 0, twoBombs = 0, drops = 0;
function share(fl, seeds, floors) {
  var n = 0, m = 0;
  for (var q = 1; q <= seeds; q++) {
    var z = Sim.create({ seed: q * 13 }), last = null, gone = -1e9, end; land(z, 0); land(z, 14); if (fl) z.debugFloors(fl); end = z.state.floors + floors;
    var was = z.state.floors, off = 0, lim = z.state.tick + 40000;
    while (z.state.floors < end && z.state.phase !== 'over' && z.state.tick < lim) {
      z.step(); var st = z.state;
      z.drainEvents().forEach(function (e) {
        if (e.type === 'itemMiss') gone = st.tick;
        if (e.type !== 'itemSpawn') return;
        m++; drops++; if (e.id === 'bomb') { n++; if (last === 'bomb') twoBombs++; } if (e.id === last) twice++; last = e.id;
        gapMin = Math.min(gapMin, st.tick - gone);
      });
      skyMax = Math.max(skyMax, st.field.length);
      if (st.floors !== was) { was = st.floors; off = st.floors % 4 === 3 ? 8 : 0; }
      if (st.phase === 'fly' && !st.shock && Math.abs(dc(st) - off) < 1.5) z.tap();
    }
  }
  return [n, m];
}
var s0 = share(0, 20, 10), s1 = share(30, 40, 50), s2 = share(160, 40, 80);
T('낮은 곳에는 폭탄 없음', s0[0] === 0 && s0[1] > 10, s0); T('폭탄은 높을수록 자주', (s1[0] + s2[0]) / (s1[1] + s2[1]) > 0.05 && [12, 30, 60, 90, 150].every(function (f, k, L) { return C.levelRule(f).bomb > C.levelRule(k ? L[k - 1] : 0).bomb; }), [s1, s2]);
T('하늘에는 한 번에 하나', skyMax === 1, skyMax); T('사이에 쉰다', gapMin >= F.SKY_GAP, gapMin); T('폭탄이 잇달아 안 나옴', twoBombs === 0, twoBombs); T('같은 것이 잇달아 나오는 일은 드물다', twice / drops < 0.05, [twice, drops]);

// 4. 구급상자: 누르는 즉시 10~15%, 시작 폭을 넘지 않는다
var med = []; for (sd = 1; sd <= 40; sd++) { o = Sim.create({ seed: sd }); land(o, 0); land(o, 40); land(o, -30); toFly(o); if (o.state.phase !== 'fly') continue; w0 = o.state.topW; it = o.debugSpawn('medic'); ev = []; o.pick(it.uid); drain(o, ev); if (of(ev, 'medic').length) med.push(o.state.topW / w0 - 1); }
T('10~15% 회복', med.length > 25 && med.every(function (r) { return r >= 0.0999 && r <= 0.1501; }) && Math.max.apply(null, med) - Math.min.apply(null, med) > 0.02, [med.length, Math.min.apply(null, med), Math.max.apply(null, med)]);
o = mk(5, 0); toFly(o); it = o.debugSpawn('medic'); o.pick(it.uid); T('시작 폭을 넘지 않음', o.state.topW <= Math.max(F.BASE_W, F.MAX_W));

// 5. 5단 블록: 다음 판이 한 덩어리 5층, 층마다 같은 점수
o = mk(9, 0); toFly(o); it = o.debugSpawn('five'); o.pick(it.uid); T('지금 판은 그대로', o.state.fly.stack === 1); land(o, 14); toFly(o); T('다음 판은 5단', o.state.fly.stack === 5);
var f0 = o.state.floors, s0 = o.state.score, nb = o.state.blocks.length; ev = []; land(o, 14, ev); var L = of(ev, 'land')[0], K = of(ev, 'stackLand')[0];
T('한 번에 5층', o.state.floors === f0 + 5 && K && K.n === 5 && K.to - K.from === 4, [f0, o.state.floors, K]); T('층마다 같은 점수', K && L && near(K.add, L.add * 4), [K && K.add, L && L.add]); T('같은 폭 다섯 장', o.state.blocks.length === nb + 5 && o.state.blocks.slice(-5).every(function (q) { return near(q.w, o.state.topW) && near(q.x, o.state.blocks[o.state.blocks.length - 1].x); }), [nb, o.state.blocks.length, o.state.topW, o.state.blocks.slice(-5)]);
toFly(o); T('그다음은 다시 한 장', o.state.fly && o.state.fly.stack === 1); for (i = 0; i < 6; i++) land(o, i % 2 ? 9 : -9);

// 6. 20단 보너스: 10단의 절반 시간, 10단 보너스 횟수의 절반
function bonusRun(id) { var z = mk(4, 0); toFly(z); var q = z.debugSpawn(id), l = [], ft = z.state.floors, t0 = 0; z.pick(q.uid); var n = 0, ticks = []; while (n++ < 20000 && !of(l, 'bonusEnd').length) { z.step(); var m = l.length; drain(z, l); for (; m < l.length; m++) if (l[m].type === 'bonusLand') ticks.push(z.state.tick); if (z.state.phase === 'fly' && Math.abs(dc(z.state)) < 1) z.tap(); } return { n: ticks.length, gap: (ticks[ticks.length - 1] - ticks[0]) / (ticks.length - 1), up: z.state.floors - ft, ttl: q.dieTick - q.bornTick }; }
var b10 = bonusRun('bonus'), b20 = bonusRun('bonus20'); T('10층과 20층', b10.n === 10 && b20.n === 20, [b10, b20]); T('쌓이는 간격 절반', near(b20.gap, b10.gap / 2, 0.51), [b10.gap, b20.gap]);
var t1 = 0, t2 = 0; for (sd = 1; sd <= 60; sd++) { o = Sim.create({ seed: sd }); t1 += (function (q) { return q.dieTick - q.bornTick; })(o.debugSpawn('bonus')); o = Sim.create({ seed: sd }); t2 += (function (q) { return q.dieTick - q.bornTick; })(o.debugSpawn('bonus20')); } T('떨어지는 시간 절반', near(t2 / t1, 0.5, 0.02), t2 / t1);
var n10 = 0, n20 = 0, n7 = 0; for (sd = 1; sd <= 70; sd++) { o = Sim.create({ seed: sd }); ev = []; g = 0; while (o.state.floors < 160 && o.state.phase !== 'over' && g++ < 400) land(o, g % 3 === 2 ? 0 : (g % 2 ? 7 : -7), ev); n10 += of(ev, 'bonusStart').filter(function (e) { return e.total === 10; }).length; n20 += of(ev, 'itemSpawn').filter(function (e) { return e.id === 'bonus20'; }).length; n7 += of(ev, 'bigBox').length; }
T('20단 상자는 10단 보너스의 절반쯤', n10 > 100 && (n20 - n7) / n10 > 0.3 && (n20 - n7) / n10 < 0.6, [n10, n20, n7]);
o = Sim.create({ seed: 12 }); ev = []; var per = 0; while (!of(ev, 'bigBox').length && per++ < 60) land(o, 0, ev); T('PERFECT 7번이면 큰 상자', of(ev, 'bigBox').length === 1 && of(ev, 'land').filter(function (e) { return e.perfect; }).length === 7, of(ev, 'land').length);

// 7. 새가 높이 올려놓은 판을 맞추면 3배
var tri = []; for (sd = 1; sd <= 60 && tri.length < 6; sd++) { o = mk(sd, 0); toFly(o); o.debugHazard('bird'); for (k = 0; k < 5 && o.state.phase !== 'over'; k++) { toFly(o); var hi2 = o.state.fly && o.state.fly.high > 1; ev = []; land(o, 14, ev); L = of(ev, 'land')[0]; if (hi2 && L) tri.push(L.mult); else if (L && L.mult) tri.push(-1); } }
T('새 점수 3배', tri.length >= 3 && tri.every(function (m) { return m === 3; }), tri);

// 8. 높이별 균형표
var LV = C.LEVELS || [0, 12, 30, 60, 90, 150].map(C.levelRule); T('높을수록 폭탄·번개·소행성이 잦음', LV.every(function (q, i) { return !i || (q.bomb >= LV[i - 1].bomb && q.bolt >= LV[i - 1].bolt && q.astro >= LV[i - 1].astro && q.sway > LV[i - 1].sway); })); T('아이템도 조금씩 잦아짐', LV[5].gap[0] + LV[5].gap[1] < LV[0].gap[0] + LV[0].gap[1]);
// 도깨비는 빠른 구간에서도 자리를 바꾼다
var gb = 0, gt = 0; for (sd = 1; sd <= 12; sd++) { o = mk(sd, 80); toFly(o); o.debugHazard('goblin'); land(o, 14); for (k = 0; k < 3; k++) { toFly(o); if (o.state.phase !== 'fly') break; gt++; ev = []; for (i = 0; i < 400 && o.state.phase === 'fly'; i++) { o.step(); drain(o, ev); } if (of(ev, 'goblinSwap').length) gb++; land(o, k % 2 ? 14 : -14); } } T('빠른 구간의 도깨비', gt > 20 && gb > gt * 0.7, [gb, gt]);

// 9. 재생: 새 장애물과 아이템이 섞인 긴 판
for (sd = 1; sd <= 4; sd++) { o = Sim.create({ seed: sd * 101, boosts: sd % 2 ? ['shield', 'five'] : ['revive'] }); g = 0; while (o.state.floors < 130 && o.state.phase !== 'over' && g++ < 300) { land(o, g % 4 === 0 ? 0 : (g % 2 ? 8 : -8)); if (o.state.field.length && g % 3) o.pick(o.state.field[0].uid); } same('긴 판 ' + sd, o); }
// 10. 출발 아이템
o = Sim.create({ seed: 2, boosts: ['shield', 'revive', 'five'] }); T('들고 시작', o.state.inv.map(function (q) { return q.id; }).join() === 'shield,revive' ); toFly(o); T('첫 판이 5단', o.state.fly.stack === 5);
var bad = J(o.replay()); bad.boosts = ['gold']; T('없는 출발 아이템 기록은 거절', Sim.replay(bad) === null);
var sv = V.normalize({}); T('처음엔 없음', M.boostCount(sv, 'five') === 0 && !M.armBoost(sv, 'five')); M.gainBoost(sv, 'five', 2); M.gainBoost(sv, 'gold', 9); T('엉뚱한 아이템은 안 쌓임', !sv.bst.got.gold); T('고르기', M.armBoost(sv, 'five') === true && M.armBoost(sv, 'five') === false && M.armBoost(sv, 'five', true) === true);
T('시작하며 하나 씀', M.takeBoosts(sv).join() === 'five' && M.boostCount(sv, 'five') === 1 && !sv.bst.arm.length && !M.takeBoosts(sv).length); T('저장을 다시 읽어도 그대로', M.boostCount(V.normalize(J(sv)), 'five') === 1);

// 11. 광고 횟수: 칸마다 하루 세 번, 날이 바뀌면 다시
sv = V.normalize({}); T('하루 세 번', [1, 1, 1, 1].map(function () { return A.take(sv, 'boost', '2026-12-24'); }).join() === 'true,true,true,false' && A.left(sv, 'coin2', '2026-12-24') === 3); T('다음 날 다시', A.left(sv, 'boost', '2026-12-25') === 3 && A.take(sv, 'boost', '2026-12-25')); T('모르는 칸은 0', A.left(sv, 'x', 'd') === 0);
T('올리는 게임에 테스트 광고를 넣지 않는다', A.GROUP !== A.TEST_ID, A.GROUP);

// 12. 현금 상품: 닫혀 있으면 살 수 없고 화면에도 나오지 않는다
sv = V.normalize({}); T('닫혀 있으면 살 목록 없음', !Shop.OPEN && !Shop.list(sv).length); T('광고 건너뛰기', !Shop.hasFlag(sv, 'noads') && Shop.grant(sv, 'noads', 'o2') && Shop.hasFlag(sv, 'noads'));

console.log('통과 ' + pass + ' / ' + (pass + fail.length)); process.exit(fail.length ? 1 : 0);
