'use strict';
// 설계자 소유 합격 테스트: 보너스 타임, 돕는 손길, 과학자, 새 (CONTRACT-M1d 1~4절)
var fs = require('fs'), path = require('path'), vm = require('vm'), S = path.join(__dirname, '..', 'src'), pass = 0, fail = [];
function T(n, c, i) { if (c) pass++; else { fail.push(n); console.log('  FAIL ' + n + (i === undefined ? '' : ' (' + JSON.stringify(i) + ')')); } }
var b = {}; vm.createContext(b); vm.runInContext(['core.js', 'stages.js', 'sim.js'].map(function (f) { return fs.readFileSync(path.join(S, f), 'utf8'); }).join('\n') + '\n;this.C=HBCore;this.G=HBStages;this.S=HBSim;', b);
var C = b.C, E = b.G.endless, Sim = b.S, G = C.CFG;
function dc(s) { return (s.fly.x + s.fly.w / 2) - (s.target.x + s.windCur + s.target.w / 2); }
// off(s): 노릴 어긋남. each(이벤트|null, 상태, sim)
function play(opts, floor, each, off, max) { var o = Sim.create(opts), n = 0; function dr() { o.drainEvents().forEach(function (e) { each && each(e, o.state, o); }); }
  while (o.state.floors < floor && o.state.phase !== 'over' && n++ < (max || 200000)) { o.step(); dr(); each && each(null, o.state, o); if (o.state.phase === 'fly' && Math.abs(dc(o.state) - (off ? off(o.state) : 0)) < 0.9) { o.tap(); dr(); } } return o; }
// 1. 연속 5번 보너스
var ev = [], tapBad = 0, hz = 0, cb = null, w0, c0, inp0, inp1, sn = [];
var o = play({ seed: 7 }, 110, function (e, s, q) {
  if (e) { ev.push(e); if (e.type === 'bonusStart') { cb = cb || [s.combo, s.perfects]; e._f = s.floors; e._c = s.combo; e._w = s.topW; e._x = s.topX; e._sc = s.score; } if (e.type === 'bonusEnd') { e._f = s.floors; e._c = s.combo; e._p = s.perfects; e._sc = s.score; } return; }
  if (s.phase === 'bonus') { if (q.tap() !== false) tapBad++; if (s.gust || s.fog || s.cat || s.cannon || s.bird || s.climate.join() !== 'none') hz++; }
  if (s.phase === 'fly' && s.zone && s.zone.index !== Sim.zoneFor(7, s.floors + 1).index) sn.push(s.floors); });
var st = ev.filter(function (e) { return e.type === 'bonusStart'; }), en = ev.filter(function (e) { return e.type === 'bonusEnd'; }), bl = ev.filter(function (e) { return e.type === 'bonusLand'; });
T('110층 진행', o.state.floors >= 110, [o.state.floors, o.state.cause]);
T('첫 보너스는 PERFECT 5번', st.length > 1 && st[0].reason === 'combo' && st[0].total === 10 && ev.slice(0, ev.indexOf(st[0])).filter(function (e) { return e.type === 'land'; }).slice(-5).every(function (e) { return e.perfect; }) && st[0]._f <= 7, st[0]);
T('자동 10층', en.length > 1 && en[0]._f - st[0]._f === 10 && en[0].floors === 10 && bl.slice(0, 10).every(function (e, i) { return e.n === i + 1 && e.floor === st[0]._f + i + 1; }), [st[0], en[0]]);
T('보너스 박자', bl[0].tick - st[0].tick >= 120 && bl[0].tick - st[0].tick <= 157 && bl.slice(1, 10).every(function (e, i) { return e.tick - bl[i].tick === 36; }) && en[0].tick - bl[9].tick === 96, bl.slice(0, 10).map(function (e) { return e.tick - st[0].tick; }));
T('보너스 판 폭과 자리', bl.slice(0, 10).every(function (e, i) { var pw = i ? bl[i - 1].w : st[0]._w, px = i ? bl[i - 1].x : st[0]._x; if (i && bl[i - 1].floor === E.first) return e.w >= pw; /* 구간 쉼터에서 넓어진 다음 판 */ return Math.abs(e.w - Math.max(pw, Math.min(pw + 3, G.MAX_W))) < 1e-6 && (Math.abs(e.x + e.w / 2 - px - pw / 2) < 1e-6 || e.x < 1e-6 || e.x + e.w > G.WORLD_W - 1e-6); }), bl.slice(0, 3));
T('보너스 점수', bl.every(function (e) { return e.add === C.floorPoints(true, 5); }) && en[0]._sc - st[0]._sc >= 10 * C.floorPoints(true, 5) && en[0].points >= 10 * C.floorPoints(true, 5), en[0]);
T('콤보·PERFECT 수 그대로', en[0]._c === st[0]._c && en[0]._p === cb[1]); T('보너스 중 탭 무시', tapBad === 0, tapBad); T('보너스 중 장애물 없음', hz === 0, hz); T('끝난 뒤 구간 맞음', sn.length === 0, sn.slice(0, 5));
T('쉬는 층 12', st.every(function (e, i) { return !i || e.reason !== 'combo' || e._f - en[i - 1]._f >= 17; }) && st.some(function (e, i) { return i && e.reason === 'combo'; }), st.map(function (e) { return [e.reason, e._f]; }));
T('구간 통과 이벤트 빠짐없음', (function () { var z = ev.filter(function (e) { return e.type === 'zoneClear'; }).map(function (e) { return e.index; }); return z.length > 12 && z.every(function (v, i) { return v === i; }); })(), ev.filter(function (e) { return e.type === 'zoneClear'; }).map(function (e) { return e.index; }));
T('횟수 결과', o.result().bonuses === en.length || o.result().bonuses === st.length, o.result().bonuses);
T('보너스 포함 재생', JSON.stringify(Sim.replay(JSON.parse(JSON.stringify(o.replay())))) === JSON.stringify(o.result()));
// 연속이 아니어도 5번이면 된다
var pc = 0, mis = 0, at = null; play({ seed: 21 }, 30, function (e) { if (!e) return; if (e.type === 'land' && !at) { if (e.perfect) pc++; else mis++; } if (e.type === 'bonusStart' && !at) at = [e.reason, pc, mis]; }, function (s) { return s.floors % 2 ? 9 : 0; }); T('합쳐서 5번', at && at[0] === 'combo' && at[1] === 5 && at[2] >= 2, at);
// 50층, 위기 탈출
var fl = null; play({ seed: 11 }, 62, function (e, s) { if (e && e.type === 'bonusStart' && e.reason === 'floor' && !fl) fl = s.floors; if (e && e.type === 'bonusStart' && e.reason !== 'floor' && s.floors >= 50 && !fl) fl = -s.floors; }, function (s) { return s.floors % 3 === 2 ? 5 : 0; }); T('50층 보너스', fl === null || (fl >= 50 && fl <= 52), fl);
T('50층 보너스가 실제로 나옴', [11, 12, 13, 14].some(function (sd) { var r = false; play({ seed: sd }, 62, function (e) { if (e && e.type === 'bonusStart' && e.reason === 'floor') r = true; }, function (s) { return s.topW > 90 && s.floors % 3 === 2 ? 5 : 0; }); return r; }));
var rs = null, nar = false; play({ seed: 5 }, 40, function (e, s) { if (e && e.type === 'bonusStart' && !rs) rs = [e.reason, s.topW]; }, function (s) { if (s.topW > 50 && !nar) return Math.min(24, s.topW * 0.3); nar = true; return 0; }); T('위기 탈출', rs && rs[0] === 'rescue' && rs[1] <= 75, rs);
// 2. 추첨 확률과 이어짐
function roll(sup, N) { var a = 0, c = 0, ok = true; for (var i = 1; i <= N; i++) { var q = Sim.create({ seed: i * 7919, support: sup }), got = null; for (var k = 0; k < 3; k++) { q.step(); q.drainEvents().forEach(function (e) { if (e.type === 'supportRoll') got = e; }); } if (!got) { ok = false; continue; } if (got.sci) a++; if (got.bonus) c++; var u = q.result().supportOut; if (u.t > 3 || u.s !== (got.sci ? 0 : Math.min(5, sup.s + 1)) || u.b !== (got.bonus ? 0 : Math.min(4, sup.b + 1))) ok = false; } return [a / N, c / N, ok]; }
var r0 = roll({ t: 7199, s: 0, b: 0 }, 4000), r5 = roll({ t: 7199, s: 5, b: 4 }, 4000); T('과학자 5%→15%', Math.abs(r0[0] - 0.05) < 0.014 && Math.abs(r5[0] - 0.15) < 0.022, [r0, r5]); T('보너스 상자 1%→5%', Math.abs(r0[1] - 0.01) < 0.007 && Math.abs(r5[1] - 0.05) < 0.014, [r0, r5]); T('단계 이어짐', r0[2] && r5[2]);
var rt = []; play({ seed: 3 }, 400, function (e) { if (e && e.type === 'supportRoll') rt.push(e.tick); }, null, 23000); T('30초마다', rt.length >= 2 && rt.every(function (t, i) { return t === (i + 1) * 7200; }), rt);
T('추첨에 bonus 없음', (function () { for (var i = 0; i < 1000; i++) if (C.rollItem(i / 1000).id === 'bonus') return false; return true; })() && C.itemById('bonus').grade === 'gold');
// 보너스 상자
var bs = null, sd; for (sd = 1; sd < 400 && !bs; sd++) { var pk = null, q1 = play({ seed: sd, support: { t: 7100, s: 0, b: 4 } }, 9, function (e, s, q) { if (!e || bs) return; if (e.type === 'itemSpawn' && e.id === 'bonus') { pk = [e.uid]; pk[1] = q.pick(e.uid); } if (pk && e.type === 'bonusStart') bs = [e.reason, pk[1], q]; }, function (s) { return 6; }); } T('상자를 잡으면 보너스', bs && bs[0] === 'item' && bs[1], bs && bs.slice(0, 2));
// 3. 과학자
var sc = null; for (sd = 1; sd < 200 && !sc; sd++) { var t = Sim.create({ seed: sd, support: { t: 7199, s: 5, b: 0 } }); t.step(); if (t.drainEvents().some(function (e) { return e.type === 'supportRoll' && e.sci; })) sc = sd; }
var se = [], half = [], slow = [], fast = [], onBad = 0, px = null; var os = play({ seed: sc, support: { t: 7199, s: 5, b: 0 } }, 7, function (e, s) { if (e) { if (/^sci/.test(e.type) || e.type === 'land') se.push(e.type + (e.left === undefined ? '' : e.left)); px = null; return; } if (s.phase !== 'fly' || !s.scientist) { px = null; return; } half.push([s.scientist.half, s.target.w]); var d = Math.abs(dc(s)); if (s.scientist.on !== (d <= s.scientist.half + 1e-6) && Math.abs(d - s.scientist.half) > 2) onBad++; if (px !== null && d < s.scientist.half - 2) slow.push(Math.abs(s.fly.x - px) / Math.abs(s.fly.vx / 240)); if (px !== null && d > s.scientist.half + 3) fast.push(Math.abs(s.fly.x - px) / Math.abs(s.fly.vx / 240)); px = s.fly.x; }, function () { return 6; });
function med(a) { return a.slice().sort(function (p, q) { return p - q; })[a.length >> 1]; }
T('과학자 3턴', /sciIn.*land.*land.*land,sciOut/.test(se.join().replace(/sciTurn\d,?/g, '')) && (se.join().split('sciOut')[0].split('sciIn')[1].match(/land/g) || []).length === 3, se); T('구간 폭 20%', half.length > 0 && half.every(function (h) { return h[0] > h[1] * 0.2 && h[0] < h[1] * 0.2 + 25; }), half[0]); T('구간 표시 상태', onBad === 0, onBad); T('절반 속도', slow.length > 5 && Math.abs(med(slow) - 0.5) < 0.02 && Math.abs(med(fast) - 1) < 0.02, [med(slow), med(fast)]);
T('support 재생', JSON.stringify(Sim.replay(JSON.parse(JSON.stringify(os.replay())))) === JSON.stringify(os.result())); T('잘못된 support 거부', [{ t: 7200, s: 0, b: 0 }, { t: 0, s: 6, b: 0 }, { t: 0, s: 0, b: 5 }, { t: 0.5, s: 0, b: 0 }, 'x'].every(function (x) { var r = JSON.parse(JSON.stringify(os.replay())); r.support = x; return Sim.replay(r) === null; }));
// 4. 새
E.bonus.combo = E.bonus.everyFloor = E.bonus.rescueN = 1e9;
var rat = [], cn = 0, bOk = true, wait = [], bf = []; for (sd = 1; sd < 500 && cn < 15; sd++) if (Sim.zoneFor(sd, 29).hazards[0] === 'bird') { cn++; var ct = 0, ld = null; play({ seed: sd }, 34, function (e, s, q) {
  if (!e) { if (s.phase === 'carry' && q.tap() !== false) bOk = false; if (s.phase === 'fly') { var isB = s.zone.hazards[0] === 'bird' && (s.floors + 1 - s.zone.from) % 2 === 0; if ((s.fly.high > 1) !== isB || !!s.bird !== (s.zone.hazards[0] === 'bird')) bOk = false; if (ct) { if (s.tick - ct !== 168) bOk = false; ct = 0; } if (ld) { wait.push(s.tick - ld[0] - ld[1]); ld = null; } } else if (ld && s.phase === 'carry') ld = null; return; }
  if (e.type === 'birdCarry') { rat.push(e.ratio); ct = e.tick; if (cn === 1) bf.push(s.floors + 1); } if (e.type === 'land' && e.high > 1) { if (e.fall !== Math.round(e.high * 24 / 980 * 240)) bOk = false; ld = [e.tick, e.fall]; } }); }
T('새 순서·높이 상태', bOk && bf.join() === '29,31,33', bf); T('높이 7~10배', rat.length === cn * 3 && rat.every(function (r) { return r >= 7 && r <= 10; }) && Math.max.apply(null, rat) - Math.min.apply(null, rat) > 1.5, rat.slice(0, 6)); T('떨어지는 동안 기다림', wait.length > 5 && wait.every(function (w) { return w >= 0; }), wait.slice(0, 6));
T('새 금지 짝', ['fog', 'kite', 'cat', 'bosscat', 'cannon', 'snow'].every(function (h) { return E.chaos.ban.some(function (p) { return p.indexOf('bird') >= 0 && p.indexOf(h) >= 0; }); }) && E.chaos.pool.indexOf('bird') >= 0);
// 미션에는 나오지 않음
E.bonus.combo = 5; var mi = []; ['1-1', '1-2', '1-3'].forEach(function (id) { play({ seed: 2, stage: id }, 20, function (e) { if (e && /^(bonus|support|sci|bird)/.test(e.type)) mi.push(e.type); }, null, 60000); }); T('미션에는 없음', mi.length === 0, mi.slice(0, 3));
console.log('통과 ' + pass + ' / ' + (pass + fail.length)); process.exit(fail.length ? 1 : 0);
