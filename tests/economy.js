'use strict';
// 스타 경제 측정: 실력과 하루 판 수를 정해 놓고 60일을 돌려, 무엇을 며칠째에 사는지 본다. 파는 값이나 벌이를 바꾸면 다시 잰다.
//   node tests/economy.js
var fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process'), S = path.join(__dirname, '..', 'src');
var b = {}; vm.createContext(b);
vm.runInContext(['core.js', 'stages.js', 'meta.js', 'platform.js'].map(function (f) { return fs.readFileSync(path.join(S, f), 'utf8'); }).join('\n') + '\n;this.C=HBCore;this.M=HBMeta;this.V=HBSave;', b);
var M = b.M, V = b.V, C = b.C, WHO = [{n: '가볍게(오차 90ms, 하루 3판)', sd: 90, runs: 3}, {n: '보통(60ms, 하루 6판)', sd: 60, runs: 6}, {n: '열심히(35ms, 하루 12판)', sd: 35, runs: 12}];
function day(i) { return new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10); }
function pool(sd, cb) {
  var got = [], left = 2;
  [0, 40].forEach(function (from) {
    var out = '', p = cp.spawn(process.execPath, [path.join(__dirname, 'measure.js'), '--child', JSON.stringify({sd: sd, from: from, to: from + 40}), S]);
    p.stdout.on('data', function (d) { out += d; });
    p.on('close', function () { got = got.concat(JSON.parse(out)); if (!--left) cb(got); });
  });
}
WHO.forEach(function (w) {
  pool(w.sd, function (runs) {
    var s = V.normalize({}), r = C.rng(5, w.sd, 9), log = [], all = 0, earned = [0, 0];
    for (var d = 0; d < 60 && !all; d++) {
      M.attend(s, day(d));
      for (var k = 0; k < w.runs; k++) {
        // 처음 사흘은 아직 서툴다: 못한 판 쪽에서 뽑는다
        var q = runs.slice().sort(function (x, y) { return x.floors - y.floors; })[Math.floor(r() * runs.length * Math.min(1, 0.4 + d * 0.2))];
        s.plays++; s.totalFloors += q.floors; s.bestFloor = Math.max(s.bestFloor, q.floors); s.bestCombo = Math.max(s.bestCombo, 5);
        var c = M.runStars(s, q.coins), got = M.applyRun(s, {floors: q.floors, combo: 4, perfects: Math.round(q.floors * .35), items: q.ev.itemPick || 0, zones: q.ev.zoneClear || 0, bonuses: q.ev.bonusStart || 0, contacts: 10, goldens: q.ev.goldenStart || 0}, day(d));
        s.coins += c; earned[0] += c; got.forEach(function (g) { earned[1] += g.coins; });
        for (var nb = M.nextBuy(s); nb && !nb.left; nb = M.nextBuy(s)) {
          if (nb.kind === 'skin') M.chooseSkin(s, nb.id); else M.buyPerk(s, nb.id);
          M.settle(s); log.push((d + 1) + '일 ' + (k + 1) + '판 ' + nb.name);
        }
        if (!nb && !all) all = d + 1;
      }
    }
    console.log('■ ' + w.n + '\n  하루 벌이 판 ' + Math.round(earned[0] / d) + ' + 보상 ' + Math.round(earned[1] / d) + ' | 산 것 ' + log.length + '개, ' + (all ? all + '일째에 모두 모음' : '60일 뒤 남은 스타 ' + s.coins) + '\n  ' + log.slice(0, 8).join(', ') + ' … ' + log.slice(-3).join(', '));
  });
});
