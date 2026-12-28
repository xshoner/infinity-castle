'use strict';
// 설계자 소유 합격 테스트: 20층 크기 회복, 안내 말풍선 (CONTRACT-M1e)
var fs = require('fs'), path = require('path'), vm = require('vm'), S = path.join(__dirname, '..', 'src'), pass = 0, fail = [];
function T(n, c, i) { if (c) pass++; else { fail.push(n); console.log('  FAIL ' + n + (i === undefined ? '' : ' (' + JSON.stringify(i) + ')')); } }
var b = {}; vm.createContext(b); vm.runInContext(['core.js', 'stages.js', 'sim.js', 'guide.js'].map(function (f) { return fs.readFileSync(path.join(S, f), 'utf8'); }).join('\n') + '\n;this.C=HBCore;this.G=HBStages;this.S=HBSim;this.H=HBGuide;', b);
var C = b.C, E = b.G.endless, Sim = b.S, BW = C.CFG.BASE_W;
function dc(s) { return (s.fly.x + s.fly.w / 2) - (s.target.x + s.windCur + s.target.w / 2); }
function play(opts, floor, each, off) { var o = Sim.create(opts), n = 0; function dr() { o.drainEvents().forEach(function (e) { each && each(e, o.state, o); }); } while (o.state.floors < floor && o.state.phase !== 'over' && n++ < 200000) { o.step(); dr(); each && each(null, o.state, o); if (o.state.phase === 'fly' && Math.abs(dc(o.state) - (off ? off(o.state) : 0)) < 0.9) { o.tap(); dr(); } } return o; }
// 1. 크기 회복
var save = [E.bonus.combo, E.bonus.everyFloor, E.bonus.rescueN]; E.bonus.combo = E.bonus.everyFloor = E.bonus.rescueN = 1e9;
var rf = [], ok = true, prev = 0; var o = play({ seed: 7 }, 63, function (e, s) { if (!e) { if (s.phase === 'fly') prev = s.topW; return; } if (e.type === 'refill') { rf.push(e); if (Math.abs(e.w - (e.from + Math.max(0, BW - e.from) / 2)) > 0.01 || Math.abs(s.topW - e.w) > 1e-6 || Math.abs(s.flyW - e.w) > 1e-6 || Math.abs(s.target.w - e.w) > 1e-6 || s.floors !== e.floor || Math.abs(e.gain - (e.w - e.from)) > 0.01) ok = false; } }, function (s) { return s.floors % 12 > 7 ? (s.target.x + s.target.w > 375 ? -9 : 9) : 0; });
T('12층마다 회복', rf.map(function (e) { return e.floor; }).join() === '12,24,36,48,60', [rf, o.state.floors, o.state.cause]); T('잃은 폭의 절반', ok && rf.some(function (e) { return e.gain > 8; }), rf);
T('회복 재생 일치', JSON.stringify(Sim.replay(JSON.parse(JSON.stringify(o.replay())))) === JSON.stringify(o.result()));
E.bonus.combo = save[0]; E.bonus.everyFloor = save[1]; E.bonus.rescueN = save[2];
var inB = false; [7, 8, 9, 10, 11, 12].forEach(function (sd) { var bn = false; play({ seed: sd }, 62, function (e, s) { if (e && e.type === 'refill' && s.phase === 'bonus') inB = true; }, function (s) { return s.floors % (3 + sd % 3) === 1 ? 6 : 0; }); }); T('보너스 타임 중에도 회복', inB);
var mr = 0; play({ seed: 3, stage: '1-2' }, 20, function (e) { if (e && e.type === 'refill') mr++; }); T('미션에는 없음', mr === 0);
// 2. 말풍선
function st(o) { var s = { floors: 3, topW: 180, combo: 0, phase: 'fly', zone: { index: 0, hazards: [] }, bonusReady: true, bonusStreak: 0, stageId: null, goal: null }; for (var k in o) s[k] = o[k]; return s; }
function mk(o) { return b.H.create(o || { mission: false, first: false, best: 0, goalText: null }); }
function txt(g, t) { var c = g.current(t); return c ? c.text : null; }
var g = mk(); g.event({ type: 'launch' }, st({ floors: 0 }), 0); T('시작 글', txt(g, 10) === '안전하게 블록을 쌓아봐요', txt(g, 10)); T('글이 사라짐', g.current(2300) === null);
g = mk({ first: true, best: 0 }); g.event({ type: 'launch' }, st({ floors: 0 }), 0); T('처음 하는 사람', txt(g, 10) === '화면을 탭하면 블록이 놓여요');
g = mk({ mission: true, best: 0, goalText: '10층까지 쌓아봐요' }); g.event({ type: 'launch' }, st({ floors: 0, stageId: '1-1', zone: null }), 0); T('미션 목표 글', txt(g, 10) === '10층까지 쌓아봐요');
g = mk(); g.event({ type: 'launch' }, st({ floors: 0 }), 0); var z1 = st({ zone: { index: 4, hazards: ['fog'] } });
g.event({ type: 'fogOn' }, z1, 5000); T('안개 글', txt(g, 5010) === '조심해요, 안개 때문에 보이지 않아요' && g.current(5010).tone === 'warn' && g.current(5010).face === 'oops', g.current(5010)); g.event({ type: 'fogOn' }, z1, 9000); T('같은 구간에서 되풀이하지 않음', g.current(9010) === null); g.event({ type: 'fogOn' }, st({ zone: { index: 9, hazards: ['fog'] } }), 12000); T('다음 구간에서는 다시', txt(g, 12010) !== null);
g.event({ type: 'gustWarn', kind: 'basic', dir: 1 }, st({ zone: { index: 10, hazards: ['gust'] } }), 20000); T('강풍 글', txt(g, 20010) === '바람을 타면 빠르고, 거스르면 느려요');
// 20층: 회복이 먼저, 이어서 축하
var s20 = st({ floors: 20, topW: 150 }); g.event({ type: 'land', perfect: false, combo: 0, x: 0, w: 120 }, s20, 30000); g.event({ type: 'badge', floor: 20, points: 500 }, s20, 30000); g.event({ type: 'refill', floor: 20, from: 90, gain: 60, w: 150 }, s20, 30000); T('회복 글 먼저', txt(g, 30010) === '20층 보너스! 50% 크기 회복!' && g.current(30010).tone === 'cheer', g.current(30010)); T('이어서 축하 글', txt(g, 31500) === '축하해요, 20층을 넘었어요!', txt(g, 31500));
g.event({ type: 'gustWarn', kind: 'basic', dir: 1 }, st({ zone: { index: 11, hazards: ['gust'] } }), 31600); T('덜 중요한 글이 끊지 않음', txt(g, 31650) === '축하해요, 20층을 넘었어요!'); T('강풍 글은 축하 뒤에 이어짐', txt(g, 33600) === '바람을 타면 빠르고, 거스르면 느려요', txt(g, 33600)); T('모두 끝남', g.current(36000) === null);
var gz = mk(); gz.event({ type: 'launch' }, st({ floors: 0 }), 0); gz.event({ type: 'land', perfect: true, combo: 1, w: 210 }, st({ floors: 20, topW: 210 }), 9000); gz.event({ type: 'refill', floor: 20, from: 210, gain: 0, w: 210 }, st({ floors: 20, topW: 210 }), 9000); T('회복량 0이면 축하만', txt(gz, 9010) === '축하해요, 20층을 넘었어요!' && gz.current(12000) === null, txt(gz, 9010));
g = mk({ best: 12 }); g.event({ type: 'launch' }, st({ floors: 0 }), 0); g.event({ type: 'land', perfect: true, combo: 1, w: 180 }, st({ floors: 9 }), 9000); T('신기록 예고', txt(g, 9010) === '신기록까지 3층 남았어요!', txt(g, 9010)); g.event({ type: 'land', perfect: true, combo: 1, w: 180 }, st({ floors: 13 }), 20000); T('신기록', txt(g, 20010) === '신기록이에요! 계속 가요!', txt(g, 20010)); g.event({ type: 'over' }, st({ phase: 'over' }), 20100); T('끝나면 지움', g.current(20110) === null);
// 실제 판에서: 길이, 수다 정도
var seen = {}, shown = 0, total = 0, long = [], last = '', lt = 0; for (var sd = 1; sd <= 25; sd++) { var gg = mk({ best: 25 }), r = C.rng(sd, 77, 1); last = ''; var oo = play({ seed: sd }, sd % 5 ? 45 : 70, function (e, s) { var now = s.tick / 0.24; if (e) { if (e.type === 'land' || e.type === 'launch') lt = s.tick; gg.event(e, s, now); return; } if (s.tick % 12 || s.tick - lt > 720) return; var c = gg.current(now); total++; if (c) { shown++; if (c.text !== last) seen[c.id] = (seen[c.id] || 0) + 1; if (c.text.length > 22) long.push(c.text); last = c.text; } else last = ''; }, function (s) { return s.floors % 4 ? (sd % 5 ? 5 + s.floors % 3 : 0) : 0; }); }
T('22자 이내', long.length === 0, long.slice(0, 3)); T('말풍선이 쉬는 때가 있음', shown / total < 0.75 && shown / total > 0.2, Math.round(shown / total * 100) + '%'); T('여러 상황의 글', Object.keys(seen).length >= 14, seen);
T('난수·DOM 없음', !/Math\.random|document|window|Date\b|setTimeout/.test(fs.readFileSync(path.join(S, 'guide.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')));
console.log('  보인 시간 ' + Math.round(shown / total * 100) + '%', JSON.stringify(seen)); console.log('통과 ' + pass + ' / ' + (pass + fail.length)); process.exit(fail.length ? 1 : 0);
