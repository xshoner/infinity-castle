'use strict';
// 설계자 소유 합격 테스트: 구현자는 수정하지 않는다.
var fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process'), R = path.join(__dirname, '..'), pass = 0, fail = [];
function T(n, c, i) { if (c) pass++; else { fail.push(n); console.log('  FAIL ' + n + (i === undefined ? '' : ' (' + JSON.stringify(i) + ')')); } }
var r = cp.spawnSync('python', ['build_v5.py'], { cwd: R, encoding: 'utf8' }); T('빌드', r.status === 0, r.stderr);
var rel = fs.readFileSync(path.join(R, 'dist/index.html'), 'utf8'), dev = fs.readFileSync(path.join(R, 'dist/index.dev.html'), 'utf8');
T('배포본에 디버그 없음', !/__HB|DEBUG-BEGIN|DEBUG-END|debugGive|debugSpawn|autoTap/.test(rel)); T('개발본에 디버그 있음', /window\.__HB/.test(dev) && /debugGive/.test(dev));
T('외부 요청 없음', !/(src|href)\s*=\s*["']https?:|url\(\s*["']?https?:|@import|fetch\(|XMLHttpRequest/.test(rel));
[['배포', rel], ['개발', dev]].forEach(function (p) { var n = 0; p[1].replace(/<script>([\s\S]*?)<\/script>/g, function (_, c) { n++; try { new vm.Script(c); } catch (e) { T(p[0] + ' 스크립트 문법', false, e.message); } }); T(p[0] + ' 스크립트 존재', n >= 1); });
T('배경음악 4곡 포함', ['Wobbly_Peak', 'The_Tidy_Drop', 'Pocket_Sized_Victory', 'Just_One_More_Move'].every(function (n) { return new RegExp(n + '"?\\s*:\\s*"data:audio/mpeg;base64,').test(rel); })); T('배포본 10MB 미만(등급 심의 수수료 구간)', Buffer.byteLength(rel) < 10e6, Buffer.byteLength(rel)); T('FEVER 제거', !/isFever/.test(fs.readFileSync(path.join(R, 'src/sim.js'), 'utf8') + fs.readFileSync(path.join(R, 'src/main.js'), 'utf8')));
T('화면 버전 = 패키지 버전', /GAME_VERSION: '([^']+)'/.exec(rel)[1] === JSON.parse(fs.readFileSync(path.join(R, 'toss/package.json'), 'utf8')).version); T('id title 하나', rel.split('id="title"').length === 2);
T('LF·BOM 없음', rel.indexOf('\r') < 0 && rel.charCodeAt(0) !== 0xFEFF);
['world', 'pause', 'btnResume', 'exit', 'btnExitYes', 'btnExitNo', 'home', 'setBgm', 'pauseBgm', 'missionMap', 'btnMapBack', 'btnMapPlay', 'btnTryEndless', 'fxLine', 'btnContinue', 'btnEndless', 'stageSheet', 'btnStageStart', 'clear', 'btnNext', 'btnSkip', 'btnPause', 'goalBar', 'goldBar', 'btnRetry', 'slots'].forEach(function (id) { T('id ' + id + ' 하나', rel.split('id="' + id + '"').length === 2); });
['view.js', 'ui.js', 'main.js'].forEach(function (f) { var s = fs.readFileSync(path.join(R, 'src', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1'); T(f + ' ES5', !/=>|\blet\b|\bconst\b|\bclass\b\s+\w+\s*\{|`/.test(s)); T(f + ' 판정 계산 없음', !/HBCore\.(resolve|floorPoints|contactBonusPoints|stageClearPoints|nearMissPoints|burnOnce|advanceFly)/.test(s)); T(f + ' 대화상자 없음', !/\b(alert|confirm|prompt)\(/.test(s)); });
T('v3 원본 보존', require('crypto').createHash('sha256').update(fs.readFileSync(path.join(R, 'engine-v3-reference.js'))).digest('hex') === 'd2ac24a1715bd8058e8e69aa45dabae25a27dfa38a926023a26a20c21f845825');
console.log('통과 ' + pass + ' / ' + (pass + fail.length)); process.exit(fail.length ? 1 : 0);
