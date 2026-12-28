'use strict';
// 무한 쌓기 난이도 측정. 사람처럼 시간을 틀리고, 아이템을 놓치고, 가끔 폭탄을 누르는 봇으로 잰다.
//   node tests/measure.js [오차ms,...] [판수] [소스폴더]     환경변수 PERK=5 를 주면 성 키우기를 그 단계까지 올린 상태로 잰다
// 실력마다 프로세스를 나눠 동시에 돌린다. 기본: 70(처음) 45(보통) 30(익숙) 18(고수), 160판씩.
var fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process'), os = require('os');
var root = path.resolve(process.argv[4] || path.join(__dirname, '..', 'src'));

function load() {
  var b = {}; vm.createContext(b);
  vm.runInContext(['core.js', 'stages.js', 'sim.js'].map(function (f) { return fs.readFileSync(path.join(root, f), 'utf8'); }).join('\n') + '\n;this.C=HBCore;this.G=HBStages;this.S=HBSim;', b);
  return b;
}

function playOne(b, sd, seed, sup, gauge) {
  var C = b.C, o = b.S.create({seed: seed, support: sup, gauge: gauge || 0, perks: {w: +process.env.PERK || 0, g: +process.env.PERK || 0}}), r = C.rng(seed, 77, 1), due = -1, seen = {}, ev = {}, prevD = null, stunned = false;
  function gs() { return Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.283185 * r()); }
  while (o.state.phase !== 'over' && o.state.floors < 400) {
    o.step();
    var s = o.state;
    o.drainEvents().forEach(function (e) {
      ev[e.type] = (ev[e.type] || 0) + 1;
      if (e.type === 'itemPick') ev['pick:' + e.id] = (ev['pick:' + e.id] || 0) + 1;
      if (e.type === 'itemSpawn') { ev['spawn:' + e.id] = (ev['spawn:' + e.id] || 0) + 1; seen[e.uid] = s.tick + 150 + Math.floor(r() * 260); }
      if (e.type === 'bonusStart') ev['bonus' + e.total] = (ev['bonus' + e.total] || 0) + 1;
    });
    // 아이템: 0.6~1.7초 뒤에 누른다. 바쁘면 놓치고, 폭탄은 100번에 9번 착각한다
    for (var i = 0; i < s.field.length; i++) {
      var f = s.field[i];
      if (seen[f.uid] === undefined || s.tick < seen[f.uid]) continue;
      seen[f.uid] = 1e12;
      if (r() < (f.id === 'bomb' ? 0.09 : 0.72)) { o.pick(f.uid); break; }
    }
    if (s.phase !== 'fly') { due = -1; prevD = null; continue; }
    var d = (s.fly.x + s.fly.w / 2) - (s.target.x + s.windCur + s.target.w / 2);
    var v = prevD === null ? 0 : d - prevD;
    prevD = d;
    // 번개: 놓기 직전(0.15초)이면 손을 멈추지 못한다
    if (s.shock) { if (!stunned && due >= 0 && due - s.tick > 36) due = -1; stunned = true; if (due < 0) continue; } else stunned = false;
    if (due < 0 && Math.abs(v) > 0.05 && Math.abs(v) < 8) {
      var n = s.floors === 0 ? 1 : -d / v;
      var k = sd * 0.24 * (s.cat && !s.still ? 1.15 : 1) * (s.goblin ? 1.2 : 1) * (s.fly.high > 1 ? 1.5 : 1) * (s.quake ? 1.3 : 1) *
        (s.fog && s.fog.phase === 'on' ? 1.3 + 0.5 * s.fog.density : 1) * (s.gust && s.gust.phase === 'blow' ? 1.25 : 1) * (s.gale ? 1.35 : 1);
      if (n >= 0 && n <= 48) due = s.tick + Math.max(0, Math.round(n + gs() * k));
    }
    if (due >= 0 && s.tick >= due) { o.tap(); due = -1; prevD = null; }
  }
  var q = o.result();
  return {floors: q.floors, score: q.score, coins: q.coins, sec: o.state.tick / 240, ev: ev, zone: o.state.zone, sup: q.supportOut, g: q.gaugeOut, seed: seed};
}

if (process.argv[2] === '--child') {
  var a = JSON.parse(process.argv[3]), bb = load(), out = [], sup, g = 0;
  for (var i = a.from; i < a.to; i++) { var one = playOne(bb, a.sd, i * 31 + a.sd, sup, g); sup = one.sup; g = one.g; out.push(one); }
  process.stdout.write(JSON.stringify(out));
  return;
}

var sds = (process.argv[2] || '70,45,30,18').split(',').map(Number), N = +process.argv[3] || 160, PART = 40, jobs = [], got = {}, live = 0, MAX = Math.max(2, Math.min(10, os.cpus().length - 2)), t0 = Date.now();
sds.forEach(function (sd) { got[sd] = []; for (var f = 0; f < N; f += PART) jobs.push({sd: sd, from: f, to: Math.min(N, f + PART)}); });
function next() {
  while (live < MAX && jobs.length) (function (j) {
    live++;
    cp.execFile(process.execPath, [__filename, '--child', JSON.stringify(j), root], {maxBuffer: 1 << 28}, function (e, so) {
      if (e) { console.error(String(e.message).slice(0, 600)); process.exit(1); }
      got[j.sd] = got[j.sd].concat(JSON.parse(so)); live--; next();
    });
  })(jobs.shift());
  if (!live && !jobs.length) report();
}
function report() {
  var b = load(), E = b.G.endless;
  sds.forEach(function (sd) {
    var L = got[sd], fl = L.map(function (x) { return x.floors; }).sort(function (p, q) { return p - q; }), n = L.length, sum = {}, die = {}, ent = {};
    L.forEach(function (x) {
      Object.keys(x.ev).forEach(function (k) { sum[k] = (sum[k] || 0) + x.ev[k]; });
      for (var z = 0; ; z++) { var zn = b.S.zoneFor(x.seed, z ? E.first + (z - 1) * E.len + 1 : 1), ky = zn.chaos ? '혼합' : (zn.hazards.join('+') || '없음'); ent[ky] = (ent[ky] || 0) + 1; if (x.floors + 1 <= zn.to) { die[ky] = (die[ky] || 0) + 1; break; } }
    });
    function av(f) { return L.reduce(function (p, x) { return p + f(x); }, 0) / n; }
    function per(k) { return ((sum[k] || 0) / n).toFixed(2); }
    console.log('\n■ 오차 ' + sd + 'ms (' + n + '판): 층 하위10% ' + fl[n * .1 | 0] + ' · 중앙 ' + fl[n >> 1] + ' · 상위10% ' + fl[n * .9 | 0] + ' · 평균 ' + av(function (x) { return x.floors; }).toFixed(0) + ' | 한 판 ' + av(function (x) { return x.sec; }).toFixed(0) + '초 | 점수 ' + Math.round(av(function (x) { return x.score; })) + ' 코인 ' + Math.round(av(function (x) { return x.coins; })));
    console.log('  판마다: 보너스10 ' + per('bonus10') + ' 보너스20 ' + per('bonus20') + ' 큰상자 ' + per('spawn:bonus20') + ' 5단 ' + per('stackReady') + ' 메딕 ' + per('medic') + ' 폭탄 ' + per('spawn:bomb') + '(터짐 ' + per('bombHit') + ') 번개 ' + per('bolt') + ' 소행성 ' + per('astroHit') + '(피함 ' + per('astroDodge') + ') 아이템 ' + per('itemPick'));
    console.log('  구간 실패율: ' + Object.keys(ent).map(function (k) { return k + ' ' + Math.round((die[k] || 0) / ent[k] * 100) + '%(' + ent[k] + ')'; }).join(', '));
  });
  console.log('\n' + ((Date.now() - t0) / 1000).toFixed(1) + '초');
}
next();
