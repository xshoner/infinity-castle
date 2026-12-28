'use strict';
// M3 합격 테스트: 블록 점수·태풍 방향과 등급·기울기·이어하기권·상품 지급·공유 그림.
var fs = require('fs'), path = require('path'), vm = require('vm'), R = path.join(__dirname, '..'), S = path.join(R, 'src'), pass = 0, fail = [];
function T(n, c, i) { if (c) pass++; else { fail.push(n); console.log('  FAIL ' + n + (i === undefined ? '' : ' (' + JSON.stringify(i) + ')')); } }
function src(f) { return fs.readFileSync(path.join(S, f), 'utf8'); }
var b = { document: { baseURI: 'https://game.example/', addEventListener: function () {} }, URL: URL, setTimeout: setTimeout, clearTimeout: clearTimeout, console: console };
b.window = b; vm.createContext(b);
vm.runInContext(['core.js', 'stages.js', 'sim.js', 'meta.js', 'shop.js', 'platform.js'].map(src).join('\n') + '\n;this.C=HBCore;this.S=HBSim;this.G=HBStages;this.M=HBMeta;this.P=HBPlatform;this.V=HBSave;this.Shop=HBShop;', b);
var C = b.C, Sim = b.S, M = b.M, F = C.CFG, V = b.V, P = b.P, Shop = b.Shop, i, f, o;
function dc(s) { return (s.fly.x + s.fly.w / 2) - (s.target.x + s.windCur + s.target.w / 2); }
function climb(o, n) { var g = 0; while (o.state.floors < n && o.state.phase !== 'over' && g++ < 400000) { o.step(); if (o.state.phase === 'fly' && Math.abs(dc(o.state)) < 1.5) o.tap(); } }
function toFly(o) { var g = 0; while (o.state.phase !== 'fly' && g++ < 9000) o.step(); }

// 1. 블록 점수
var seen = [0, 0, 0, 0, 0, 0]; for (f = 1; f <= 6000; f++) seen[C.blockBand(3, f)]++;
T('색마다 나오는 비율', seen.every(function (n, k) { return Math.abs(n / 6000 - F.BLOCK_WEIGHTS[k]) < 0.03; }), seen);
T('색마다 점수가 다르다', F.BLOCK_POINTS.every(function (p, k) { return !k || p > F.BLOCK_POINTS[k - 1]; }));
T('특수블록은 10배', C.blockBase(4, true) === F.BLOCK_POINTS[0] * 10);
T('벽에 닿으면 준다', C.blockLose(200, 200, F.PTS_WALL) === 180 && C.blockLose(200, 180, F.PTS_WALL) === 160);
T('바닥 점수 아래로는 안 준다', C.blockLose(200, 45, F.PTS_WALL) === 40 && C.blockLose(200, 40, F.PTS_FIRE) === 40 && C.blockLose(200, 30, F.PTS_WALL) === 30);
o = Sim.create({ seed: 4 }); toFly(o); var p0 = o.state.fly.pts, nb = o.state.fly.bounces; while (o.state.fly.bounces === nb) o.step();
T('벽에 처음 닿는 건 봐준다', o.state.fly.pts === p0, [p0, o.state.fly.pts]);
nb = o.state.fly.bounces; while (o.state.fly.bounces === nb) o.step(); T('반대쪽 벽도 처음은 봐준다', o.state.fly.pts === p0, [p0, o.state.fly.pts]);
nb = o.state.fly.bounces; while (o.state.fly.bounces === nb) o.step(); T('같은 벽에 다시 닿으면 준다', o.state.fly.pts === C.blockLose(o.state.fly.base, p0, F.PTS_WALL), [p0, o.state.fly.pts]);
p0 = o.state.fly.pts; nb = o.state.fly.bounces; while (o.state.fly.bounces === nb) o.step(); T('반대쪽도 두 번째부터 준다', o.state.fly.pts === C.blockLose(o.state.fly.base, p0, F.PTS_WALL), [p0, o.state.fly.pts]);
o = Sim.create({ seed: 4 }); climb(o, 3); toFly(o); while (Math.abs(dc(o.state) - 20) > 1) o.step(); var fp = o.state.fly.pts, fw = o.state.fly.w; o.drainEvents(); o.tap(); var ld = o.drainEvents().filter(function (e) { return e.type === 'land'; })[0];
T('잘린 만큼 준다', ld && !ld.perfect && ld.pts < fp && ld.pts >= Math.round(ld.base * F.PTS_MIN) && Math.abs(ld.pts / fp - ld.w / fw) < 0.02, [fp, fw, ld]);

// 2. 태풍: 한쪽, 등급, 크게 흔들리는 판, 들쭉날쭉한 빠르기
var gr = [[0, 0, 0], [0, 0, 0]], sides = [0, 0]; for (i = 0; i < 4000; i++) { var g1 = C.galeFor(i, 3, 25), g2 = C.galeFor(i, 3, 150); gr[0][g1.grade]++; gr[1][g2.grade]++; sides[g1.side > 0 ? 1 : 0]++; }
T('양쪽이 고르게 나온다', Math.abs(sides[0] - sides[1]) < 300, sides); T('높을수록 큰 태풍', gr[1][2] > gr[0][2] * 2 && gr[0][0] > gr[1][0], gr);
T('등급 이름', C.galeName(0) === '태풍' && C.galeName(1) === '중형 태풍' && C.galeName(2) === '대형 태풍'); T('등급 세기', F.GALE_TILT.join() === '20,28,26,36,34,45' && F.GALE_SPEED.join() === '0.1,0.16,0.14,0.23,0.2,0.3');
function gale(grade) {
  o = Sim.create({ seed: 21 }); climb(o, 17); toFly(o); o.debugHazard('storm', grade); climb(o, o.state.floors + 1); toFly(o);
  var side = o.state.gale.side, peak = [], up = 0, down = 0, last = 0, dirn = 0, lx = o.state.fly.x, flips = 0, sg = 0, bad = 0;
  for (var k = 0; k < 9000; k++) {
    o.step(); var q = o.state.gale, m = Math.abs(o.state.fly.x - lx) * 240 / Math.abs(o.state.fly.vx); lx = o.state.fly.x;
    var d = q.lean - last; if (dirn && d * dirn < 0) peak.push(Math.abs(last)); if (d) dirn = d > 0 ? 1 : -1; last = q.lean;
    up = Math.max(up, q.boost); down = Math.min(down, q.boost); if (q.boost * sg < 0) flips++; if (q.boost) sg = q.boost;
    if (m > 0.3 && Math.abs(m - 1 - q.boost) > 0.01) bad++;
  }
  return { side: side, lo: Math.min.apply(0, peak), hi: Math.max.apply(0, peak), n: peak.length, up: up, down: down, flips: flips, bad: bad };
}
var G0 = gale(0), G1 = gale(1), G2 = gale(-2), GG = [G0, G1, G2];
T('판이 20~45도로 휘둘린다', GG.every(function (g) { return g.n > 40 && g.lo >= 19.9 && g.hi <= 45; }), GG); T('등급이 오를수록 크게', G0.hi < G1.hi && G1.hi < G2.hi && G0.lo < G1.lo && G1.lo < G2.lo);
T('빨라졌다 느려졌다 되풀이', GG.every(function (g) { return g.flips > 20 && g.up > 0.09 && g.down < -0.09 && g.up <= 0.3 && g.down >= -0.3; }), GG); T('등급이 오를수록 들쭉날쭉', G0.up < G1.up && G1.up < G2.up); T('빠르기가 그대로 반영된다', GG.every(function (g) { return g.bad < 90; }), GG);
T('부호로 쪽이 정해진다', G2.side === -1 && G1.side === 1);

// 3. 기울기
var kinds = {}, lo = 0, hi = 0; for (f = 1; f <= 3000; f++) { var t1 = C.tiltFor(f, 10), t2 = C.tiltFor(f, 120); kinds[t2.kind] = 1; if (t1.kind === 'lean') lo++; if (t2.kind === 'lean') hi++; }
T('기울기 다섯 가지', Object.keys(kinds).length === 5, kinds); T('높을수록 어려운 기울기', hi < lo * 0.5, [lo, hi]); T('높을수록 크게', C.tiltFor(1, 100).amp / C.TILTS.filter(function (t) { return t.id === C.tiltFor(1, 100).kind; })[0].deg > 1.49);

// 4. 이어하기권: 확률, 게임 중 얻기, 선물, 저장
T('등장 확률 0.1~1%', C.ticketChance(0) === 0.001 && Math.abs(C.ticketChance(100) - 0.01) < 1e-9 && C.ticketChance(999) === C.ticketChance(100) && C.ticketChance(50) > 0.004);
o = Sim.create({ seed: 5 }); climb(o, 3); toFly(o); o.debugGive('ticket'); T('게임 중 얻으면 결과에', o.result().tickets === 1);
var s = V.defaults(), day = '2026-12-23'; T('처음은 0장', M.ticketCount(s) === 0);
T('운이 없으면 안 준다', M.giftTicket(s, day, 0.9) === null && M.ticketCount(s) === 0);
var r1 = M.giftTicket(s, day, 0.1), r2 = M.giftTicket(s, day, 0.1), r3 = M.giftTicket(s, day, 0.1); T('하루 두 장까지', r1 && r2 && r3 === null && M.ticketCount(s) === 2 && r1.kind === 'ticket' && r1.coins === 0);
T('다음 날 다시', !!M.giftTicket(s, '2026-12-24', 0.1) && M.ticketCount(s) === 3); M.useTickets(s, 1); T('쓰면 준다', M.ticketCount(s) === 2); M.useTickets(s, 9); T('0장 아래로 안 간다', M.ticketCount(s) === 0);
var old = V.normalize({ tix: { got: 5, used: 1, d: day, g: 1 } }), now = V.normalize({ tix: { got: 5, used: 3, d: day, g: 2 } });
T('합쳐도 쓴 표가 되살아나지 않는다', M.ticketCount(V.merge(old, now)) === 2 && M.ticketCount(V.merge(now, old)) === 2 && V.merge(old, now).tix.g === 2);
T('옛 저장도 열린다', V.normalize({ bestFloor: 9 }).tix.got === 0 && V.normalize({ tix: 7, own: 3, orders: [1, null, 'a'] }).orders.join() === 'a');

// 5. 상품: 아직 닫힘, 주문은 한 번만 지급
s = V.defaults(); T('현금 상점은 닫혀 있다', Shop.OPEN === false && Shop.list(s).length === 0);
T('지급', Shop.grant(s, 'star1', 'o-1') && s.coins === 2000 && Shop.grant(s, 'noads', 'o-9') && Shop.owned(s, 'noads')); T('같은 주문은 한 번만', Shop.grant(s, 'star1', 'o-1') && s.coins === 2000);
T('주문 번호 없으면 거절', !Shop.grant(s, 'star2', '') && !Shop.grant(s, 'nope', 'o-2')); T('저장해도 남는다', V.normalize(JSON.parse(JSON.stringify(s))).orders[0] === 'o-1' && V.normalize(s).own[0] === 'noads');
T('상품 모양', Shop.PRODUCTS.every(function (p) { return p.id && p.name && p.give && (p.give.skins || []).every(function (k) { return !!M.skinById(k); }); }));
T('sku가 비면 찾지 못한다', Shop.bySku('') === null);

// 6. 튜토리얼 글과 공유 그림
var how = src('howto.js'); T('장애물마다 피하는 법', Object.keys(b.G.endless.defs).filter(function (k) { return k !== 'none' && k !== 'rest'; }).every(function (k) { return new RegExp('\\b' + k + ": '").test(how); }), Object.keys(b.G.endless.defs).filter(function (k) { return !new RegExp('\\b' + k + ": '").test(how); }));
T('공유 그림', C.LANDMARKS.length === 10 && C.LANDMARKS.concat([0]).every(function (_, k) { var x = path.join(R, 'share', 'share_' + k + '.jpg'); return fs.existsSync(x) && fs.statSync(x).size < 300000; }));
(async function () {
  function sh(over) { var log = []; b.HBToss = { Share: { createLink: function (a) { log.push(a); return over && a.ogImageUrl ? Promise.reject(new Error('old')) : Promise.resolve('LINK'); }, sendMessage: function (m) { log.push(m.message); return Promise.resolve(); } } }; return new Promise(function (r) { P.share('글', function (how) { r([how, log]); }, { image: 'share_3.jpg' }); }); }
  var x = await sh(); T('자랑하기 링크에 공개된 그림이 붙는다', x[0] === 'shared' && /^https:\/\/raw\.githubusercontent\.com\/.+\/share\/share_3\.jpg$/.test(x[1][0].ogImageUrl), x);
  P.setShareBase(''); x = await sh(); T('공개된 자리가 없으면 그림 주소를 안 넣는다', x[0] === 'shared' && x[1].length === 2 && !('ogImageUrl' in x[1][0]), x);
  P.setShareBase('https://pic.example/hb/'); x = await sh(); T('링크에 그림을 붙인다', x[0] === 'shared' && x[1][0].ogImageUrl === 'https://pic.example/hb/share_3.jpg' && x[1][1] === '글\nLINK', x);
  x = await sh(true); T('그림을 못 붙이면 링크만', x[0] === 'shared' && x[1].length === 3 && !x[1][1].ogImageUrl && x[1][2] === '글\nLINK', x);
  P.setShareBase('http://pic.example/'); x = await sh(); T('https가 아니면 그림을 안 붙인다', x[1].length === 2 && !x[1][0].ogImageUrl, x);
  var got = []; b.HBToss = { IAP: { createOneTimePurchaseOrder: function (a) { setTimeout(function () { if (a.options.processProductGrant({ orderId: 'z1' })) a.onEvent({ type: 'success' }); }, 5); return function () { got.push('clean'); }; }, getPendingOrders: function () { return Promise.resolve({ orders: [{ orderId: 'z2', sku: 'k' }] }); }, completeProductGrant: function (a) { got.push('done ' + a.params.orderId); return Promise.resolve(true); } } };
  var ok = await new Promise(function (r) { P.buy('k', function (sku, id) { got.push(sku + id); return true; }, r); }); T('결제 연결', ok === true && got.join() === 'kz1,clean', got);
  got = []; P.restoreOrders(function (sku, id) { got.push(sku + id); return true; }); await new Promise(function (r) { setTimeout(r, 10); }); T('못 받은 주문 다시 지급', got.join() === 'kz2,done z2', got);
  b.HBToss = {}; T('결제를 못 쓰는 앱', await new Promise(function (r) { P.buy('k', null, r); }) === false);
  console.log('통과 ' + pass + ' / ' + (pass + fail.length)); process.exit(fail.length ? 1 : 0);
})();
