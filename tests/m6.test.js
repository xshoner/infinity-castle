'use strict';
// v5.4: 고양이 등급, 한 판에 한 번만 나가는 마지막 기록, 공유 취소, 태풍·돌풍이 함께 오지 않음
var fs = require('fs'), path = require('path'), vm = require('vm'), R = path.join(__dirname, '..'), pass = 0, fail = [];
function T(n, c, i) { if (c) pass++; else { fail.push(n); console.log('  FAIL ' + n + (i === undefined ? '' : ' (' + JSON.stringify(i) + ')')); } }
var mem = {}, b = { setTimeout: setTimeout, clearTimeout: clearTimeout, console: console };
b.window = b; b.localStorage = { getItem: function (k) { return k in mem ? mem[k] : null; }, setItem: function (k, v) { mem[k] = String(v); }, removeItem: function (k) { delete mem[k]; } };
vm.createContext(b);
vm.runInContext(['core.js', 'stages.js', 'sim.js', 'meta.js', 'shop.js', 'ads.js', 'platform.js', 'badge.js'].map(function (f) { return fs.readFileSync(path.join(R, 'src', f), 'utf8'); }).join('\n') + '\n;this.C=HBCore;this.G=HBStages;this.S=HBSim;this.M=HBMeta;this.H=HBShop;this.P=HBPlatform;this.B=HBBadge;', b);
var M = b.M, want = [100, 250, 400, 500, 650, 800, 1000, 1200, 1500];
T('등급 9단계', M.CATS.map(function (c) { return c.at; }).join() === want.join() && M.CATS.map(function (c) { return c.name; }).join() === '동별,은별,금별,동훈장,은훈장,금훈장,트로피,스페셜 트로피,레전드 트로피');
T('경계', M.catIndex(99) === -1 && want.every(function (n, i) { return M.catIndex(n) === i && M.catIndex(n - 1) === i - 1; }) && M.catIndex(9999) === 8);
M.CATS.forEach(function (c) { var el = {}; b.B.rank(el, c.id, false); T('잠긴 그림 ' + c.id, /<svg/.test(el.innerHTML) && !/undefined|NaN/.test(el.innerHTML)); });

function names() { return JSON.parse(mem['hb4.events'] || '[]').map(function (e) { return e.name; }); }
b.P.holdLog('run_final', { run_id: 'a', floors: 10 }); b.P.holdLog('run_final', { run_id: 'a', floors: 25 }); T('적어 두기만 하면 안 나간다', names().length === 0);
b.P.flushLog(); b.P.flushLog(); var ev = JSON.parse(mem['hb4.events']); T('마지막 결과만 한 번', ev.length === 1 && ev[0].name === 'run_final' && ev[0].params.floors === 25, ev);

T('근거 없는 상점 글 없음', !/많이 사요|반값/.test(fs.readFileSync(path.join(R, 'src/shop.js'), 'utf8')));
var first = b.H.GOODS.filter(function (g) { return g.id === 'first'; })[0], one = {}; b.H.GOODS.forEach(function (g) { one[g.id] = g.price; });
var alone = first.give.tix * one.tix1 + first.give.boosts.shield * one.shield1 + first.give.boosts.five * one.five1; T('꾸러미 절약액이 글과 같다', first.why.indexOf(String(alone - first.price)) >= 0, [alone, first.price]);

var both = 0, f, z; for (var sd = 0; sd < 300; sd++) for (f = 91; f < 200; f += 6) { z = b.S.zoneFor(sd, f).hazards; if (z.indexOf('gust') >= 0 && (z.indexOf('storm') >= 0 || z.indexOf('wind') >= 0)) both++; if (z.indexOf('storm') >= 0 && z.indexOf('bosscat') >= 0) both++; }
T('비슷한 방해는 함께 오지 않는다', both === 0, both);

function share(err) { return new Promise(function (r) { b.navigator = { share: function () { return err ? Promise.reject(err) : Promise.resolve(); } }; b.P.share('글', r); }); }
(async function () {
  T('공유 끝냄', await share(null) === 'shared'); T('공유 창을 닫으면 취소', await share({ name: 'AbortError' }) === 'cancel'); T('공유 오류는 실패', await share({ name: 'NotAllowedError' }) === null);
  // 10층까지는 어떤 장애물도 없다(무한 쌓기·미션 모두)
(function () {
  var bad = [], late = 0;
  function look(o, id) {
    var n = 0;
    while (o.state.phase !== 'over' && o.state.floors < 12 && n++ < 20000) {
      o.step(); var s = o.state;
      if (s.floors < 10) {
        if (s.cat || s.gust || s.fog || s.gale || s.cannon || s.bird || s.astro || s.shock || s.quake || (s.climate || []).some(function (c) { return c !== 'none'; }) || (s.phase === 'fly' && s.floors && Math.abs(s.target.x - s.topX) > 0.01)) bad.push([id, s.floors]);
        o.drainEvents().forEach(function (e) { if (/^(gust|cat|fog|cannon|bird|bolt|astro|goblin|ice|bomb|snow|stageHazard|zone$)/.test(e.type)) bad.push([id, s.floors, e.type]); });
      } else if (s.cat || s.gust || (s.zone && s.zone.hazards.length)) late++;
      if (s.phase === 'fly' && Math.abs((s.fly.x + s.fly.w / 2) - (s.target.x + s.windCur + s.target.w / 2)) < 3) o.tap();
    }
  }
  for (var i = 1; i <= 80; i++) look(b.S.create({seed: i * 7}), '무한');
  b.G.list.forEach(function (m) { for (var j = 1; j <= 5; j++) look(b.S.create({seed: j * 13, stage: m.id}), m.id); });
  T('10층까지 장애물 없음', bad.length === 0, bad.slice(0, 5)); T('11층부터는 나온다', late > 0);
  T('무한 쌓기 첫 구간 길이', b.G.endless.first === b.C.CFG.CALM_FLOORS);
})();
console.log('통과 ' + pass + ' / ' + (pass + fail.length)); process.exit(fail.length ? 1 : 0);
})();
