'use strict';
// 합격 테스트: 스타 상점, 성 키우기, 친구 도전장, 높은 곳의 난이도, 없앤 것들 (v5.3)
var fs = require('fs'), path = require('path'), vm = require('vm'), R = path.join(__dirname, '..'), S = path.join(R, 'src'), pass = 0, fail = [];
function T(n, c, i) { if (c) pass++; else { fail.push(n); console.log('  FAIL ' + n + (i === undefined ? '' : ' (' + JSON.stringify(i) + ')')); } }
function src(f) { return fs.readFileSync(path.join(S, f), 'utf8'); }
var b = { setTimeout: setTimeout, clearTimeout: clearTimeout, console: console }; b.window = b; vm.createContext(b);
vm.runInContext(['core.js', 'stages.js', 'sim.js', 'meta.js', 'shop.js', 'platform.js'].map(src).join('\n') + '\n;this.C=HBCore;this.G=HBStages;this.Sim=HBSim;this.M=HBMeta;this.Shop=HBShop;this.V=HBSave;this.P=HBPlatform;', b);
var C = b.C, M = b.M, Shop = b.Shop, V = b.V, P = b.P, Sim = b.Sim, J = function (x) { return JSON.parse(JSON.stringify(x)); };
function sv(x) { return V.normalize(x || {}); }

// 1. 스타로 사는 물건
var s = sv(); T('모자라면 못 산다', Shop.buy(s, 'tix1') === 'short' && M.ticketCount(s) === 0 && s.coins === 0);
s = sv({ coins: 1000 }); T('이어하기권 사기', Shop.buy(s, 'tix1') === 'bought' && M.ticketCount(s) === 1 && s.coins === 800 && s.spent === 200);
T('첫 성벽 꾸러미는 한 번만', Shop.buy(s, 'first') === 'bought' && s.coins === 400 && M.ticketCount(s) === 3 && M.boostCount(s, 'shield') === 2 && Shop.buy(s, 'first') === 'owned' && s.coins === 400 && !Shop.goods(s).some(function (p) { return p.id === 'first'; }));
T('꾸러미는 낱개보다 싸다', Shop.GOODS.filter(function (p) { return p.id === 'first' || p.id === 'pack'; }).every(function (p) { return p.price < Shop.worth(p); }));
T('없는 물건', Shop.buy(s, 'nope') === null); T('낱개마다 물건이 있다', C.BOOSTS.every(function (id) { return !!Shop.goodById(id + '1'); }));
T('물건 모양', Shop.GOODS.every(function (p) { return p.name && p.why && p.price > 0 && C.itemById(p.icon) && (p.give.tix || p.give.boosts); }));
T('합쳐도 쓴 스타가 되살아나지 않는다', V.merge(s, sv({ coins: 1000 })).coins === 400 && V.merge(sv({ coins: 1000 }), s).coins === 400);

// 2. 성 키우기
s = sv({ coins: 100000 }); var spent = 0, steps = 0; while (M.perkPrice(s, 'w')) { spent += M.perkPrice(s, 'w'); T('단계 ' + ++steps, M.buyPerk(s, 'w') === 'bought'); }
T('다섯 단계까지', steps === C.CFG.PERK_MAX && M.buyPerk(s, 'w') === 'max' && s.coins === 100000 - spent); T('모르는 것은 거절', M.buyPerk(s, 'constructor') === null && M.buyPerk(s, '') === null); T('모자라면 거절', M.buyPerk(sv(), 'g') === 'short');
T('저장·병합', V.merge(s, sv()).perks.w === 5 && V.merge(sv(), s).perks.w === 5 && sv({ perks: { w: 99, g: -3, p: 'x' } }).perks.w === 5 && sv({ perks: { g: -3 } }).perks.g === 0 && sv({ perks: 7 }).perks.p === 0);
T('스타 주머니', M.runStars(sv(), 100) === 100 && M.runStars(sv({ perks: { p: 5 } }), 100) === 150 && M.runStars(sv({ perks: { p: 1 } }), 0) === 0);
var o0 = Sim.create({ seed: 3 }), o5 = Sim.create({ seed: 3, perks: { w: 5, g: 5 } }), om = Sim.create({ seed: 3, stage: '1-1', perks: { w: 5, g: 5 } }), ox = Sim.create({ seed: 3, perks: { w: 9, g: 1.5 } });
T('첫 판이 넓어진다', o5.state.flyW === o0.state.flyW + 5 * C.CFG.PERK_BASE_W && o5.state.flyW <= C.CFG.MAX_W && o5.state.flyW <= C.CFG.BASE_W); T('미션에는 듣지 않는다', om.state.flyW === C.CFG.INIT_W); T('이상한 단계는 0', ox.state.flyW === C.CFG.INIT_W);
function dc(q) { return (q.fly.x + q.fly.w / 2) - (q.target.x + q.windCur + q.target.w / 2); }
function drive(o, stop) { var n = 0; while (!stop(o.state) && o.state.phase !== 'over' && n++ < 200000) { o.step(); o.drainEvents(); var q = o.state; if (q.phase === 'fly' && !(q.goblin && !q.goblin.done) && Math.abs(dc(q)) < 0.9) { o.tap(); o.drainEvents(); } } }
var span = [0, 5].map(function (g) { var o = Sim.create({ seed: 4, gauge: 99, perks: { g: g } }); drive(o, function (q) { return !!q.golden; }); return o.state.golden ? o.state.golden.span : -1; }); T('황금 시간이 길어진다', span[0] === C.CFG.GOLDEN_TICKS && span[1] === span[0] + 5 * C.CFG.PERK_GOLD_TICKS, span);
function rests(p) { var o = Sim.create({ seed: 6, perks: p }), out = [], n = 0; while (o.state.floors < 90 && o.state.phase !== 'over' && n++ < 400000) { o.step(); o.drainEvents().forEach(function (e) { if (e.type === 'rest') out.push(e.gain); }); var q = o.state; if (q.phase === 'fly' && !(q.goblin && !q.goblin.done) && dc(q) > 6 && dc(q) < 10) o.tap(); } return Math.max.apply(null, out.concat([0])); }
var rg = [rests({}), rests({ w: 5 })]; T('쉼터가 넓어진다', rg[0] > 0 && rg[1] > rg[0], rg);
drive(o5, function (q) { return q.floors >= 40; }); T('키운 판도 재생이 같다', JSON.stringify(Sim.replay(J(o5.replay()))) === JSON.stringify(o5.result()) && o5.result().perks.w === 5);
var cheat = J(o5.replay()); cheat.perks = { w: 0, g: 0 }; T('키운 단계를 속이면 결과가 다르다', JSON.stringify(Sim.replay(cheat)) !== JSON.stringify(o5.result()));

// 3. 다음에 살 것
T('처음 목표는 가장 싼 것', M.nextBuy(sv()).price === 200 && M.nextBuy(sv({ coins: 150 })).left === 50 && M.nextBuy(sv({ coins: 999 })).left === 0);
T('다 사면 없음', M.nextBuy(sv({ skins: M.SKINS.map(function (k) { return k.id; }), perks: { w: 5, g: 5, p: 5 } })) === null);
T('값은 갈수록 비싸다', M.SKINS.every(function (k, i) { return !i || k.price > M.SKINS[i - 1].price; }));
var view = src('view.js'), css = src('styles.css'); T('판마다 색과 무늬', M.SKINS.every(function (k) { return new RegExp('\\n    ' + k.id + ':').test(view) && (k.id === 'wood' || css.indexOf('.skin-' + k.id + ' ') >= 0); }));

// 4. 친구 도전장
function beat(url, search) { b.HBToss = url === null ? undefined : { Environment: { initialURL: url } }; b.location = { search: search || '' }; return P.beatFloor(); }
T('링크에서 층수를 읽는다', beat('intoss://infinity-castle?beat=57') === 57 && beat('intoss://infinity-castle?x=1&beat=120&y=2') === 120 && beat(null, '?beat=33') === 33);
T('이상한 값은 무시', [beat('intoss://infinity-castle'), beat('intoss://infinity-castle?beat=2'), beat('?beat=99999'), beat('?beat=-5'), beat('?beat=12abc'), beat('?beat=<b>'), beat(undefined), beat(null, '')].every(function (n) { return n === 0; }));
(async function () {
  var log = []; b.HBToss = { Share: { createLink: function (a) { log.push(a.path); return Promise.resolve('L'); }, sendMessage: function () { return Promise.resolve(); } } };
  function send(opt) { return new Promise(function (r) { P.share('글', r, opt); }); }
  await send({ beat: 57 }); await send({ beat: 3 }); await send({}); await send({ beat: 99999 });
  T('자랑하기 링크에 층수', log.join() === 'intoss://infinity-castle?beat=57,intoss://infinity-castle,intoss://infinity-castle,intoss://infinity-castle?beat=3000', log);

  // 5. 높은 곳: 폭 채우기가 줄어든다
  var E = b.G.endless; T('높은 곳은 덜 채워 준다', E.refill.min < E.refill.ratio && E.chaos.restMin < E.chaos.rest);

  // 6. 없앤 것·바꾼 말이 남아 있지 않다
  var html = src('markup.html'), all = fs.readdirSync(S).filter(function (f) { return /\.(js|html)$/.test(f); }).map(src).join('\n');
  T('오늘의 탑이 없다', !/오늘의 탑|dailySeed|runDaily|btnDaily|nextDaily/.test(all)); T('공방이라는 말이 없다', !/공방/.test(all.replace('골목 공방', '')));
  T('화면 글에 코인이 없다', !/['">][^'"<>\n]*코인/.test(all.replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''))); T('메뉴는 네 개', html.split('class="home-tab"').length === 5);
  T('홈에서 저절로 열리는 창이 없다', !/offerGift|giftShownDay/.test(all)); T('토스 다리에 Environment', /Environment: sdk\.Environment/.test(fs.readFileSync(path.join(R, 'toss/main.js'), 'utf8')));
  T('옛 저장도 그대로 열린다', (function () { var q = sv({ coins: 1234, spent: 50, skins: ['wood', 'jade'], skin: 'jade', daily: { d: '2026-12-22', f: 30, n: 2, r: 7, c: 1 }, stat: { p: 9, i: 3, b: 1, d: 4 } }); return q.coins === 1234 && q.skin === 'jade' && q.daily.c === 1 && q.daily.f === undefined && q.stat.p === 9 && q.perks.w === 0; })());
  // 2장은 1-8 클리어나 1장 왕관 14개로 열리고, 화면 글도 그 수를 쓴다
T('2장 조건 14개', b.G.worlds[1].needStars === 14); ['ui.js', 'main.js'].forEach(function (f) { T(f + '에 옛 조건 글 없음', !/모두 모으면/.test(src(f))); });
console.log('통과 ' + pass + ' / ' + (pass + fail.length)); process.exit(fail.length ? 1 : 0);
})();
