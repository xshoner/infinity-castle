'use strict';
// 설계자 소유 합격 테스트
var fs = require('fs'), path = require('path'), vm = require('vm'), S = path.join(__dirname, '..', 'src'), pass = 0, fail = [];
function T(n, c, i) { if (c) pass++; else { fail.push(n); console.log('  FAIL ' + n + (i === undefined ? '' : ' (' + JSON.stringify(i) + ')')); } }
var b = { setTimeout: setTimeout, clearTimeout: clearTimeout }; b.window = b; vm.createContext(b); vm.runInContext(['core.js', 'stages.js', 'platform.js'].map(function (f) { return fs.readFileSync(path.join(S, f), 'utf8'); }).join('\n') + '\n;this.V=HBSave;', b);
var V = b.V, n = V.normalize({ schema: 1, bestScore: 500, coins: 9, plays: 3, sound: false });
T('schema 1 → 2', n.schema === 2 && n.bestScore === 500 && n.coins === 9 && n.sound === false && Object.keys(n.stages).length === 0 && n.gauge === 0 && n.tutorialDone === false, n);
n = V.normalize({ schema: 2, gauge: 900, stages: { '1-1': { s: 7, f: 2 }, '1-2': { s: 99, f: -4, k: 1 }, '9-9': { s: 1 }, '__proto__': { s: 1 }, '1-3': 'x' } });
T('손상값 정리', n.gauge >= 0 && n.gauge <= 100 && n.stages['1-1'].s === 7 && n.stages['1-2'].s >= 0 && n.stages['1-2'].s <= 7 && n.stages['1-2'].f === 0 && !n.stages['9-9'], n);
var m = V.merge(V.normalize({ stages: { '1-1': { s: 3, f: 1 } }, gauge: 20 }), V.normalize({ stages: { '1-1': { s: 5, f: 4 }, '1-2': { s: 1 } }, gauge: 80, tutorialDone: true }));
T('별 합치기', m.stages['1-1'].s === 7 && m.stages['1-1'].f === 1 && m.stages['1-2'].s === 1 && m.gauge === 20 && m.tutorialDone === true, m);
function sv(o) { return V.normalize(o); } var full = {}; for (var i = 1; i <= 8; i++) full['1-' + i] = { s: 1 };
T('처음엔 1-1만', V.unlocked(sv({}), '1-1') && !V.unlocked(sv({}), '1-2')); T('클리어하면 다음', V.unlocked(sv({ stages: { '1-1': { s: 1 } } }), '1-2')); T('건너뛰어도 다음', V.unlocked(sv({ stages: { '1-1': { s: 0, k: 1 } } }), '1-2'));
T('모두 1개씩(8개)이면 2장 잠김', V.starCount(sv({ stages: full }), 1) === 8 && !V.unlocked(sv({ stages: full }), '2-1')); for (i = 1; i <= 8; i++) full['1-' + i].s = i < 8 ? 3 : 1; T('왕관 15개면 2장 잠김', V.starCount(sv({ stages: full }), 1) === 15 && !V.unlocked(sv({ stages: full }), '2-1')); full['1-8'].s = 3; T('왕관 16개면 2장 열림', V.starCount(sv({ stages: full }), 1) === 16 && V.unlocked(sv({ stages: full }), '2-1')); for (i = 1; i <= 7; i++) full['1-' + i].s = 7; full['1-8'] = { s: 0, k: 1 }; T('16개 넘어도 1-8을 못 깨면 잠김', !V.unlocked(sv({ stages: full }), '2-1')); full['1-8'] = { s: 7 }; T('별 24개면 2장 열림', V.unlocked(sv({ stages: full }), '2-1') && !V.unlocked(sv({ stages: full }), '2-2'));
full['2-1'] = { s: 1 }; T('장 안에서는 별 1개로 다음', V.unlocked(sv({ stages: full }), '2-2')); var su = sv({ support: { t: 7300, s: 9, b: -1 } }).support, s2 = sv({ support: { t: 100, s: 5, b: 4 } }).support; T('support 저장', sv({}).support.t === 0 && su.t === 0 && su.s === 0 && su.b === 0 && s2.t === 100 && s2.s === 5 && s2.b === 4, [su, s2]); T('bgm 저장', sv({}).bgm === true && sv({ bgm: false }).bgm === false && sv({ bgm: 3 }).bgm === true);
T('무한 쌓기는 처음부터 열림', V.endlessUnlocked(sv({})) === true);
console.log('통과 ' + pass + ' / ' + (pass + fail.length)); process.exit(fail.length ? 1 : 0);
