'use strict';
// 설계자 소유 합격 테스트: 무한 쌓기 구간. 인자 m이면 난이도 측정만 한다(m 100 처럼 오차를 줄 수 있다).
var fs = require('fs'), path = require('path'), vm = require('vm'), S = path.join(__dirname, '..', 'src'), pass = 0, fail = [];
function T(n, c, i) { if (c) pass++; else { fail.push(n); console.log('  FAIL ' + n + (i === undefined ? '' : ' (' + JSON.stringify(i) + ')')); } }
var b = {}; vm.createContext(b); vm.runInContext(['core.js', 'stages.js', 'sim.js'].map(function (f) { return fs.readFileSync(path.join(S, f), 'utf8'); }).join('\n') + '\n;this.C=HBCore;this.G=HBStages;this.S=HBSim;', b);
var C = b.C, E = b.G.endless, Sim = b.S;
function dc(s) { return (s.fly.x + s.fly.w / 2) - (s.target.x + s.windCur + s.target.w / 2); }
function bot(sd, seed, g, cap, evs, sup) {
  var o = Sim.create({ seed: seed, gauge: g || 0, support: sup }), r = C.rng(seed, 77, 1), due = -1;
  function gs() { return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.283185 * r()); }
  while (o.state.phase !== 'over' && o.state.floors < cap) { o.step(); var s = o.state, e = o.drainEvents(); if (evs) e.forEach(function (q) { evs.push(q); }); if (s.phase !== 'fly') { due = -1; continue; }
    if (due < 0) { var n = s.floors === 0 ? 1 : -dc(s) / (s.fly.vx * (s.scientist && s.scientist.on ? 0.5 : 1) / 240), k = sd * 0.24 * (s.cat && !s.still ? 1.15 : 1) * (s.goblin ? 1.2 : 1) * (s.fly.high > 1 ? 1.5 : 1) * (s.fog && s.fog.phase === 'on' ? 1.3 + 0.5 * s.fog.density : 1) * (s.gust && s.gust.phase === 'blow' && s.zone && s.zone.hazards.indexOf('kite') >= 0 ? 1.4 : 1); if (n >= 0 && n <= 48) due = s.tick + Math.max(0, Math.round(n + gs() * k)); }
    if (due >= 0 && s.tick >= due) { o.tap(); due = -1; } }
  return o;
}
if (process.argv[2] === 'm') {
  var sd = +process.argv[3], N = +process.argv[4] || 400, fl = [], sec = 0, die = {}, ent = {}, g = 0, gold = 0, i, su, bn = 0, sc = 0, why = {};
  for (i = 0; i < N; i++) { var el = [], o = bot(sd, i * 31 + sd, g, 300, el, su), q = o.result(); g = q.gaugeOut; su = q.supportOut; bn += q.bonuses; el.forEach(function (e) { if (e.type === 'sciIn') sc++; if (e.type === 'bonusStart') why[e.reason] = (why[e.reason] || 0) + 1; }); gold += q.goldens; fl.push(q.floors); sec += o.state.tick / 240; var last = q.floors + 1; for (var z = 0; ; z++) { var zn = Sim.zoneFor(i * 31 + sd, z === 0 ? 1 : E.first + (z - 1) * E.len + 1); var ky = zn.chaos ? '혼합' : (zn.hazards.join('+') || '없음'); ent[ky] = (ent[ky] || 0) + 1; if (last <= zn.to) { die[ky] = (die[ky] || 0) + 1; break; } } }
  fl.sort(function (p, q) { return p - q; });
  console.log(sd + 'ms: 하위10% ' + fl[N * .1 | 0] + ' 중앙 ' + fl[N >> 1] + ' 상위10% ' + fl[N * .9 | 0] + '층, 평균 ' + (sec / N).toFixed(0) + '초, 황금 ' + (gold / N).toFixed(2) + ' 보너스 ' + (bn / N).toFixed(2) + JSON.stringify(why) + ' 과학자 ' + (sc / N).toFixed(3) + ' | 구간 실패율 ' + Object.keys(ent).map(function (k) { return k + ' ' + Math.round((die[k] || 0) / ent[k] * 100) + '%(' + ent[k] + ')'; }).join(', '));
  process.exit(0);
}
// 아래 검사는 보너스 타임 없이 구간만 본다(보너스는 m1d.test.js)
E.bonus.combo = E.bonus.everyFloor = E.bonus.rescueN = 1e9; if (E.bonus.combo !== 1e9) throw new Error('E.bonus를 얼리지 말 것');
// 구간 구성
var orders = {}, okPair = true, okRep = true, k, sdq;
for (sdq = 1; sdq <= 300; sdq++) {
  var ids = [], prev = '';
  for (k = 0; k < 30; k++) { var f = k === 0 ? 1 : E.first + (k - 1) * E.len + 1, z = Sim.zoneFor(sdq, f); if (z.index !== k || z.from !== f || Sim.zoneFor(sdq, z.to).index !== k) okRep = false; if (k && !z.chaos) ids.push(z.hazards.join('+'));
    if (z.chaos) { var pr = z.hazards.slice().sort().join('-'); if (z.hazards.length !== 2 || z.hazards[0] === z.hazards[1] || pr === prev) okPair = false; E.chaos.ban.forEach(function (x) { if (x.slice().sort().join('-') === pr) okPair = false; }); prev = pr; } }
  // 높이별 단계: 앞 단계의 장애물이 다 나온 뒤에 다음 단계에서 뽑는다
  if (ids.slice(0, 3).join() !== 'gust,cat,plan') okRep = false;
  var at = 3; E.tiers.forEach(function (t) { var part = ids.slice(at, at + t.pick); at += t.pick; if (part.length !== t.pick || part.some(function (h, i) { return t.from.indexOf(h) < 0 || part.indexOf(h) !== i; })) okRep = false; }); if (ids.length !== at) okRep = false;
  orders[[4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map(function (q) { return Sim.zoneFor(sdq, E.first + (q - 1) * E.len + 1).hazards[0]; }).join()] = 1;
}
T('구간 번호와 층 범위', okRep); T('혼합 구간 짝 규칙', okPair); T('판마다 순서가 다름', Object.keys(orders).length > 200, Object.keys(orders).length);
T('0구간은 장애물 없음', Sim.zoneFor(1, 1).hazards.length === 0 && Sim.zoneFor(1, E.first).index === 0 && Sim.zoneFor(1, E.first + 1).index === 1);
T('이름과 설명', Object.keys(E.defs).length >= 10 && Object.keys(E.defs).every(function (i) { var d = E.defs[i]; return d.name && d.tip && d.tip.length <= 18; }));
// 진행 중 상태와 이벤트
var evs = [], o1 = bot(0, 7, 0, 60, evs), zs = evs.filter(function (e) { return e.type === 'zone'; }), zc = evs.filter(function (e) { return e.type === 'zoneClear'; });
T('구간 이벤트 순서', zs.length === 10 && zs.every(function (e, i) { return e.index === i + 1 && e.hazards.join() === Sim.zoneFor(7, E.first + i * E.len + 1).hazards.join(); }), zs.length); T('구간 통과 이벤트', zc.length === 10 && zc[0].index === 0, zc.length);
T('예전 이벤트 없음', !evs.some(function (e) { return e.type === 'stage' || e.type === 'stageClear' || e.type === 'fever'; }));
var o2 = Sim.create({ seed: 7 }), bad = [], n = 0, pz = -1, wt = {}, gw = [], fw = [];
while (o2.state.floors < 90 && o2.state.phase !== 'over' && n++ < 300000) {
  o2.step(); var s = o2.state; o2.drainEvents().forEach(function (e) { if (/^gust(Warn|On)|^fog(Warn|On)/.test(e.type)) (e.type[0] === 'g' ? gw : fw).push([e.type, e.tick]); });
  if (s.phase !== 'fly') continue; var zz = Sim.zoneFor(7, s.floors + 1), h = zz.hazards;
  if (s.zone.index !== zz.index) bad.push('zone@' + s.floors); if (!!s.gust !== (h.indexOf('gust') >= 0 || h.indexOf('kite') >= 0)) bad.push('gust@' + s.floors); if (!!s.fog !== (h.indexOf('fog') >= 0)) bad.push('fog@' + s.floors); if (!!s.cat !== (h.indexOf('cat') >= 0 || h.indexOf('bosscat') >= 0)) bad.push('cat@' + s.floors);
  if ((h.indexOf('plan') >= 0) !== (Math.abs(s.target.x - s.topX) > 1e-9) && s.topX > 1 && s.topX + s.topW < 389) bad.push('plan@' + s.floors);
  if (Math.abs(dc(s)) < 0.8) o2.tap();
}
T('구간과 실제 장애물 일치', bad.length === 0, bad.slice(0, 6)); T('90층까지 진행', o2.state.floors >= 90, [o2.state.floors, o2.state.cause]);
function lead(l) { return l.length > 1 && l.every(function (e, i) { return !/On$/.test(e[0]) || (i > 0 && /Warn$/.test(l[i - 1][0]) && e[1] - l[i - 1][1] === 192); }); }
T('돌풍은 0.8초 전에 예고', lead(gw), gw.slice(0, 6)); runTo(find('fog').seed, find('fog').from + 5, function (e) { if (e && /^fog(Warn|On)/.test(e.type)) fw.push([e.type, e.tick]); }); T('안개는 0.8초 전에 예고', lead(fw), fw.slice(0, 6));
// 속도: 구간마다 빨라지고 구간 안에서는 같다
T('속도 데이터', E.a === undefined && E.zoneStep > 0 && E.addMax >= 200); T('zone 이벤트 속도', zs.every(function (e, i) { return Math.abs(e.speed - (E.v + Math.min(Math.min(i + 1, E.knee) * E.zoneStep + Math.max(0, i + 1 - E.knee) * E.kneeStep, E.addMax)) / E.v) < 0.006; }), zs.map(function (e) { return e.speed; }));
// 구간별 검사: 눈, 안개, 대포, 아이템
function find(h) { for (var k = 3; k < 14; k++) for (var q = 1; q < 400; q++) { var f = E.first + k * E.len + 1; if (Sim.zoneFor(q, f).hazards[0] === h) return { seed: q, from: f }; } }
function runTo(sd, floor, each) { var o = Sim.create({ seed: sd }), n = 0; while (o.state.floors < floor && o.state.phase !== 'over' && n++ < 120000) { o.step(); o.drainEvents().forEach(function (e) { each(e, o.state); }); if (o.state.phase === 'fly') { each(null, o.state); var d = dc(o.state); if (Math.abs(d) < 0.9) { o.tap(); o.drainEvents().forEach(function (e) { each(e, o.state); }); } } } return o; }
var sl = [], sn = [0, 0, 0]; [0, 1, 2].forEach(function (j) { var sd = 1, c = 0; for (; ; sd++) if (Sim.zoneFor(sd, 24).hazards[0] === 'snow' && c++ === j) break; var o = runTo(sd, 29, function (e, s) { if (!e) return; if (e.type === 'land' && s.zone.hazards[0] === 'snow' && s.floors < 29) sn[0]++; if (e.type === 'snowStart') { sn[1]++; var w = s.topW; sl.push(Math.abs(e.to - e.from) / w); } }); });
T('눈은 항상 미끄러짐', sn[0] >= 9 && sn[1] >= sn[0] - 3, sn); T('미끄러짐 10~20%', sl.every(function (r) { return r >= 0.0999 && r <= 0.2001; }) && Math.max.apply(null, sl) - Math.min.apply(null, sl) > 0.02, sl);
var fg = find('fog'), f0 = fg.from - 1, ds = [], lastOn = 0, back = 0, pp = ''; runTo(fg.seed, f0 + 6, function (e, s) { if (e || !s.fog || s.floors < f0) return; ds[s.floors - f0] = s.fog.density; if (s.floors === f0 + 5) { if (s.fog.phase === 'on') lastOn++; if (pp === 'on' && s.fog.phase !== 'on') back++; } pp = s.fog.phase; });
T('안개 짙기 0→1', ds.length === 6 && ds[0] === 0 && ds[5] === 1 && ds.every(function (v, i) { return !i || v > ds[i - 1]; }), ds); T('마지막 안개는 걷히지 않음', back === 0, [lastOn, back]);
var o4 = Sim.create({ seed: fg.seed }); n = 0; while (o4.state.floors < f0 + 5 && n++ < 90000) { o4.step(); if (o4.state.phase === 'fly' && Math.abs(dc(o4.state)) < 0.9) o4.tap(); } o4.advanceTo(o4.state.tick + 260); T('마지막 층은 0.9초 안에 안개', o4.state.fog && o4.state.fog.phase === 'on', o4.state.fog); o4.advanceTo(o4.state.tick + 2000); T('계속 안개', o4.state.fog.phase === 'on');
// 머무는 대포(M2)는 m2.test.js에서 확인한다
var cs, wrong = []; for (cs = 1; cs <= 60; cs++) runTo(cs, 60, function (e, s) { if (!e || e.type !== 'itemSpawn' || (e.id !== 'fireglove' && e.id !== 'antislip')) return; var z1 = Sim.zoneFor(cs, s.floors), z2 = Sim.zoneFor(cs, z1.to + 1), z3 = Sim.zoneFor(cs, z2.to + 1), need = e.id === 'fireglove' ? 'fire' : 'snow'; if (z1.hazards.concat(z2.hazards, z3.hazards).indexOf(need) < 0) wrong.push([cs, s.floors, e.id]); }); T('쓸모없는 아이템이 나오지 않음', wrong.length === 0, wrong.slice(0, 4));
T('아이템 쓰임 글자', C.ITEMS.every(function (i) { return i.use && i.use.length <= 10 && i.did; }) && C.itemById('antislip').dur === 3);
// 쉼터: 폭 +16, 시작 폭 이하
var o3 = Sim.create({ seed: 9 }), rs = [], w0 = 0; n = 0;
while (o3.state.floors < 12 && o3.state.phase !== 'over' && n++ < 60000) { o3.step(); if (o3.state.phase === 'fly' && Math.abs(dc(o3.state) - (o3.state.floors === 2 ? 40 : 0)) < 1) { w0 = o3.state.topW; o3.tap(); o3.drainEvents().forEach(function (e) { if (e.type === 'rest') rs.push([e.gain, e.w, o3.state.topW, o3.state.flyW]); }); } }
T('쉼터 폭 증가', rs.length >= 1 && rs[0][0] === 16 && rs[0][1] === rs[0][2] && rs[0][1] <= C.CFG.BASE_W, rs);
T('재생 일치', JSON.stringify(Sim.replay(JSON.parse(JSON.stringify(o2.replay())))) === JSON.stringify(o2.result()));
console.log('통과 ' + pass + ' / ' + (pass + fail.length)); process.exit(fail.length ? 1 : 0);
