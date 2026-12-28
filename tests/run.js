'use strict';
// 모든 테스트를 나눠서 동시에 돌린다: node tests/run.js [이름 일부...]
// 느린 파일은 0~3 인자로 1/4씩 나눈다(파일이 스스로 지원). 코어를 두 개 남겨 컴퓨터가 버벅이지 않게 한다.
var cp = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
var only = process.argv.slice(2), D = __dirname, SHARDS = {'stage.test.js': 4, 'sim.test.js': 4, 'm2.test.js': 6};
var jobs = [];
fs.readdirSync(D).filter(function (f) { return /\.test\.js$/.test(f) && (!only.length || only.some(function (o) { return f.indexOf(o) >= 0; })); }).forEach(function (f) {
  var n = SHARDS[f] || 0;
  if (!n) jobs.push({f: f, a: []});
  for (var i = 0; i < n; i++) jobs.push({f: f, a: [String(i)]});
});
// 느린 것부터 시작한다
var SLOW = ['m2', 'stage', 'sim', 'm4', 'm1e', 'build'];
function weight(j) { for (var i = 0; i < SLOW.length; i++) if (j.f.indexOf(SLOW[i] + '.') === 0) return i; return SLOW.length; }
jobs.sort(function (x, y) { return weight(x) - weight(y); });
var max = Math.max(2, Math.min(10, os.cpus().length - 2)), run = 0, bad = 0, ok = 0, total = 0, t0 = Date.now(), at = 0;
function next() {
  while (run < max && at < jobs.length) start(jobs[at++]);
  if (!run && at >= jobs.length) {
    console.log((bad ? '실패 ' + bad + '묶음' : '모두 통과') + ' · 확인 ' + ok + ' / ' + total + ' · ' + ((Date.now() - t0) / 1000).toFixed(1) + '초');
    process.exit(bad ? 1 : 0);
  }
}
function start(j) {
  run++;
  var out = '', s = Date.now(), p = cp.spawn(process.execPath, [path.join(D, j.f)].concat(j.a));
  p.stdout.on('data', function (d) { out += d; }); p.stderr.on('data', function (d) { out += d; });
  p.on('close', function (c) {
    run--;
    var m = /통과 (\d+) \/ (\d+)/.exec(out), name = j.f.replace('.test.js', '') + (j.a.length ? '[' + j.a[0] + ']' : '');
    if (m) { ok += +m[1]; total += +m[2]; }
    if (c) { bad++; console.log('✗ ' + name + '\n' + out.split('\n').filter(function (l) { return /FAIL|Error|at /.test(l); }).slice(0, 14).join('\n')); }
    else console.log('✓ ' + name + ' ' + (m ? m[1] : '?') + ' (' + ((Date.now() - s) / 1000).toFixed(1) + '초)');
    next();
  });
}
next();
