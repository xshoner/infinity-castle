/* 한 뼘 쌓기 v6 — HBSim (결정적 시뮬레이션·재생·드라이버 모듈, ES5)
 * DOM·시계·타이머·비결정적 Math 접근 없음. 1틱 = 1/240초, 논리 세계 폭 = 390.
 * 정본: CONTRACT-v4-reference.md §2, §4, CONTRACT-M1.md §2~§4, CONTRACT-M1b.md §2~§3.
 */
var HBSim = (function () {
  'use strict';

  var WIND_SMOOTH = 0.05666455;
  var SNOW_DELAY_TICKS = 36;
  var SNOW_DUR_TICKS = 62;
  var REVIVE_WAIT_TICKS = 125;
  var BONUS_DELAY_TICKS = 120;
  var ITEM_TTL_MIN = 1020;       // 하늘 아이템이 화면을 지나 떨어지는 시간 4.25~6초
  var ITEM_TTL_SPAN = 420;
  var ITEM_GOLD_TTL_MIN = 900;   // 황금은 3.75~5.75초
  var ITEM_GOLD_TTL_SPAN = 480;
  var POS_MIN = 84;
  var POS_SPAN = 152;        // 84 ~ 236
  var POS_GAP = 84;
  var POS_RETRIES = 8;
  var MAX_FRAME_GAP_MS = 250;
  var FALLBACK_ITEMS = ['precision', 'slow', 'expand'];
  var SUPPORT_TICKS = 7200;
  var SCI_PROBS = [0.05, 0.07, 0.09, 0.11, 0.13, 0.15];
  var BON_PROBS = [0.01, 0.02, 0.03, 0.04, 0.05];
  var SP_CODES = 625;        // 특수블록 4종의 확률 단계(0~4)를 5진수로 묶은 수
  var SCI_TURNS = 3;
  var SCI_HALF_RATIO = 0.20;
  var SCI_SPEED_MULT = 0.5;
  var BIRD_CARRY_TICKS = 168;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function palIdx(f) { return Math.floor(Math.max(0, f) / 5) % 6; }

  function validInt(v, lo, hi) {
    return typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= lo && v <= hi;
  }

  function readSupport(raw) {
    if (!raw || typeof raw !== 'object' || Object.prototype.toString.call(raw) === '[object Array]') {
      return {t: 0, s: 0, b: 0, k: 0};
    }
    return {
      t: validInt(raw.t, 0, SUPPORT_TICKS - 1) ? raw.t : 0,
      s: validInt(raw.s, 0, SCI_PROBS.length - 1) ? raw.s : 0,
      b: validInt(raw.b, 0, BON_PROBS.length - 1) ? raw.b : 0,
      k: validInt(raw.k, 0, SP_CODES - 1) ? raw.k : 0
    };
  }

  // 키운 단계: 0~PERK_MAX 정수만 받는다
  function readPerks(raw) {
    var top = HBCore.CFG.PERK_MAX;
    var o = (raw && typeof raw === 'object') ? raw : {};
    return {w: validInt(o.w, 0, top) ? o.w : 0, g: validInt(o.g, 0, top) ? o.g : 0};
  }

  function mixHash(h, v) {
    return Math.imul((h ^ (v >>> 0)) >>> 0, 16777619) >>> 0;
  }

  function gustEnvelope(inBeat, up, hold, down) {
    if (inBeat < up) return (inBeat + 1) / up;
    if (inBeat < up + hold) return 1;
    if (inBeat < up + hold + down) return (up + hold + down - 1 - inBeat) / down;
    return 0;
  }

  function endlessCfg() {
    return (typeof HBStages !== 'undefined' && HBStages && HBStages.endless) ? HBStages.endless : null;
  }

  // 구간 번호별 이동 속도: knee 구간까지는 zoneStep씩, 그 뒤로는 kneeStep씩 완만하게 빨라진다
  function zoneSpeed(E, idx) {
    var k = (typeof E.knee === 'number') ? E.knee : idx;
    var add = Math.min(idx, k) * E.zoneStep + Math.max(0, idx - k) * (E.kneeStep || 0);
    return E.v + Math.min(add, E.addMax);
  }

  function isBannedPair(a, b, ban) {
    if (!ban) return false;
    for (var i = 0; i < ban.length; i++) {
      var p = ban[i];
      if ((p[0] === a && p[1] === b) || (p[0] === b && p[1] === a)) return true;
    }
    return false;
  }

  function samePair(a, b, prev) {
    if (!prev || prev.length < 2) return false;
    return (prev[0] === a && prev[1] === b) || (prev[0] === b && prev[1] === a);
  }

  function pickChaosPair(seed, zoneIndex, pool, ban, prev) {
    var r = HBCore.rng(seed, HBCore.STREAM.CHAOS, 1000 + zoneIndex);
    var pairs = [];
    for (var i = 0; i < pool.length; i++) {
      for (var j = i + 1; j < pool.length; j++) {
        var a = pool[i];
        var b = pool[j];
        if (a === b) continue;
        if (isBannedPair(a, b, ban)) continue;
        if (samePair(a, b, prev)) continue;
        pairs.push([a, b]);
      }
    }
    if (!pairs.length) return [pool[0], pool[1]];
    var idx = Math.floor(clamp(r(), 0, 0.9999) * pairs.length);
    return pairs[idx];
  }

  function hazardName(defs, id) {
    return (defs && defs[id] && defs[id].name) ? defs[id].name : id;
  }

  // 높이 묶음(E.tiers)마다 순서를 섞어 pick개씩 이어 붙인다
  function tierLen(E) {
    var n = 0;
    for (var i = 0; i < E.tiers.length; i++) n += Math.min(E.tiers[i].pick, E.tiers[i].from.length);
    return n;
  }

  function tierOrder(E, seed) {
    var r = HBCore.rng(seed, HBCore.STREAM.CHAOS, 1);
    var out = [];
    for (var t = 0; t < E.tiers.length; t++) {
      var arr = E.tiers[t].from.slice();
      for (var i = arr.length - 1; i > 0; i--) {
        var j = Math.floor(clamp(r(), 0, 0.9999) * (i + 1));
        var tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
      }
      out = out.concat(arr.slice(0, E.tiers[t].pick));
    }
    return out;
  }

  // 무한 쌓기 구간 순수 조회 함수: {index, name, hazards[], from, to, chaos}
  function zoneFor(seed, floor) {
    var E = endlessCfg();
    var s = (seed !== undefined && seed !== null) ? (seed >>> 0) : 0;
    var f = Math.max(1, Math.floor(floor || 1));
    if (!E) {
      return {index: 0, name: '기초', hazards: [], from: 1, to: HBCore.CFG.CALM_FLOORS, chaos: false};
    }

    var first = E.first;
    var len = E.len;
    if (f <= first) {
      return {index: 0, name: '기초', hazards: [], from: 1, to: first, chaos: false};
    }

    var idx = Math.floor((f - first - 1) / len) + 1;
    var from = first + (idx - 1) * len + 1;
    var to = from + len - 1;
    var defs = E.defs;
    var fixedLen = E.fixed.length;
    var shufLen = tierLen(E);

    if (idx <= fixedLen) {
      var fh = E.fixed[idx - 1];
      return {index: idx, name: hazardName(defs, fh), hazards: [fh], from: from, to: to, chaos: false};
    }

    if (idx <= fixedLen + shufLen) {
      var sh = tierOrder(E, s)[idx - fixedLen - 1];
      return withGale(s, {index: idx, name: hazardName(defs, sh), hazards: [sh], from: from, to: to, chaos: false}, defs);
    }

    var chaosStart = fixedLen + shufLen + 1;
    var prev = null;
    var pair = null;
    for (var z = chaosStart; z <= idx; z++) {
      pair = pickChaosPair(s, z, E.chaos.pool, E.chaos.ban, prev);
      prev = pair;
    }
    var name = hazardName(defs, pair[0]) + ' + ' + hazardName(defs, pair[1]);
    return withGale(s, {index: idx, name: name, hazards: [pair[0], pair[1]], from: from, to: to, chaos: true}, defs);
  }

  // 태풍 구간이면 위치와 등급을 붙이고 이름도 등급에 맞춘다
  function withGale(seed, z, defs) {
    for (var i = 0; i < z.hazards.length; i++) {
      if (z.hazards[i] !== 'storm') continue;
      z.gale = HBCore.galeFor(seed, z.index, z.from);
      z.name = z.name.replace(hazardName(defs, 'storm'), HBCore.galeName(z.gale.grade));
    }
    return z;
  }

  function create(opts) {
    var C = HBCore.CFG;
    var WORLD_W = C.WORLD_W;
    var TICK_HZ = C.TICK_HZ;
    var DT = 1 / TICK_HZ;
    var EXPAND_CAP = C.MAX_W * C.EXPAND_MULT;

    opts = opts || {};
    var seed = (opts.seed !== undefined && opts.seed !== null) ? (opts.seed >>> 0) : 0;
    var initCarry = (opts.carryCombo > 0) ? Math.floor(opts.carryCombo) : 0;
    var initAssist = !!opts.assist;

    var stageId = null;
    var stageDef = null;
    if (opts.stage !== undefined && opts.stage !== null && opts.stage !== '') {
      stageDef = (typeof HBStages !== 'undefined' && HBStages) ? HBStages.get(opts.stage) : null;
      if (!stageDef) throw new Error('Unknown stage: ' + opts.stage);
      stageId = stageDef.id;
    }

    var initGauge = (typeof opts.gauge === 'number' && !isNaN(opts.gauge))
      ? clamp(opts.gauge, 0, C.GAUGE_MAX)
      : 0;

    var E0 = endlessCfg();
    var bSrc = (E0 && E0.bonus) ? E0.bonus : null;
    var BCFG = {
      floors: (bSrc && typeof bSrc.floors === 'number') ? bSrc.floors : 10,
      gap: (bSrc && typeof bSrc.gap === 'number') ? bSrc.gap : 36,
      intro: (bSrc && typeof bSrc.intro === 'number') ? bSrc.intro : 120,
      outro: (bSrc && typeof bSrc.outro === 'number') ? bSrc.outro : 96,
      grow: (bSrc && typeof bSrc.grow === 'number') ? bSrc.grow : 3,
      combo: (bSrc && typeof bSrc.combo === 'number') ? bSrc.combo : 5,
      cooldown: (bSrc && typeof bSrc.cooldown === 'number') ? bSrc.cooldown : 12,
      everyFloor: (bSrc && typeof bSrc.everyFloor === 'number') ? bSrc.everyFloor : 50,
      rescueW: (bSrc && typeof bSrc.rescueW === 'number') ? bSrc.rescueW : 50,
      rescueN: (bSrc && typeof bSrc.rescueN === 'number') ? bSrc.rescueN : 2
    };
    var BIG = (bSrc && bSrc.big) ? bSrc.big : {floors: 20, gap: 18, combo: 7, cooldown: 20, chance: 0.5, lag: 5, span: 12};
    var initBoosts = [];
    (function () {
      var raw = (!stageDef && opts.boosts && opts.boosts.length) ? opts.boosts : [];
      for (var i = 0; i < raw.length && initBoosts.length < C.SLOT_CAP; i++) {
        if (HBCore.isBoost(raw[i])) initBoosts.push(raw[i]);
      }
    })();
    var rSrc = (E0 && E0.refill) ? E0.refill : null;
    var RCFG = {
      every: (rSrc && typeof rSrc.every === 'number') ? rSrc.every : 20,
      ratio: (rSrc && typeof rSrc.ratio === 'number') ? rSrc.ratio : 0.5,
      from: (rSrc && rSrc.from) || 0,
      step: (rSrc && rSrc.step) || 0,
      min: (rSrc && rSrc.min) || 0
    };
    // 상점에서 키운 단계(무한 쌓기에만): w 첫 판 폭, g 황금 시간
    var initPerks = readPerks(stageDef ? null : opts.perks);

    var initSupport = readSupport(opts.support);
    var supT = initSupport.t;
    var supS = initSupport.s;
    var supB = initSupport.b;
    // 특수블록 확률 단계는 판이 끝나도 이어진다
    var spStep = {};
    (function () {
      var code = initSupport.k;
      for (var i = 0; i < HBCore.SPECIALS.length; i++) {
        spStep[HBCore.SPECIALS[i].id] = code % 5;
        code = Math.floor(code / 5);
      }
    })();

    function spCode() {
      var code = 0;
      for (var i = HBCore.SPECIALS.length - 1; i >= 0; i--) code = code * 5 + spStep[HBCore.SPECIALS[i].id];
      return code;
    }
    var supportRollIdx = 0;

    var baseX0 = (WORLD_W - C.BASE_W) / 2;

    var state = {
      seed: seed,
      tick: 0,
      phase: 'fly',
      floors: 0,
      score: 0,
      combo: initCarry,
      bestCombo: 0,
      coins: 0,
      perfects: 0,
      contacts: 0,
      climate: ['none'],
      stage: {index: 1, name: '', from: 1, to: C.STAGE_FLOORS},
      stageId: stageId,
      zone: null,
      goal: null,
      target: {x: baseX0, w: C.BASE_W},
      cargo: null,
      cat: null,
      gust: null,
      fog: null,
      cannon: null,
      bird: null,
      bonus: null,
      bonusStreak: 0,
      bonusReady: !stageDef,
      bigStreak: 0,              // 큰 보너스 상자까지 이어 온 PERFECT 수
      bigNeed: BIG.combo,
      stackNext: 0,              // 다음 판이 몇 단짜리인지(5단 블록)
      shock: null,               // 번개를 맞아 멈춘 동안 {left, total}
      astro: null,               // 날아오는 소행성 {phase, side, from, at}
      quake: null,               // 소행성을 맞아 휘청이는 탑 {amp, beat, t, dir}
      scientist: null,
      ice: null,
      goblin: null,
      still: false,
      sp: {regen: false, mag: 0, luck: 0},
      continues: 0,
      tickets: 0,
      gale: null,
      gauge: initGauge,
      golden: null,
      windDir: 1,
      windDiff: 0,
      windCur: 0,
      topX: baseX0,
      topW: C.BASE_W,
      flyW: C.INIT_W + initPerks.w * C.PERK_BASE_W,
      fly: null,
      blocks: [],
      inv: [],
      field: [],
      runItems: [],
      cause: null,
      landErr: []
    };

    var events = [];
    var inputs = [];
    var hash = 2166136261 >>> 0;
    var carryOut = 0;

    var curScale = 1;
    var flyRawX = 0;
    var flyBase = 0;
    var waitUntilTick = 0;

    // 공용 장애물 내부 상태 (미션·무한 공용)
    var activePlan = null;
    var activePlanFrom = 2;
    var activeCatFrom = 1;
    var stageOpened = false;
    var activeGust = null;
    var gustStartTick = 0;
    var gustSkip = 0;
    var gustPlan = null;       // 지금 불거나 곧 불 돌풍 {dir, dur, power}
    var gustN = 0;
    var fogStartTick = 0;
    var fogSkip = 0;
    var fogLock = false;
    var activeCannon = null;
    var cannonVisit = null;    // 머무는 대포: {side, stay, shots, fired, turns, next, rng, done}
    var activeIce = false;
    var activeGoblin = false;
    var iceT = 0;
    var iceFrom = 0;
    var goblinT = 0;
    var goblinAt = 0;
    var cannonPend = null;
    var tilt = null;           // 보스 고양이가 지금 판을 기울이는 방식
    var tiltAim = 0;
    var tiltNext = 0;
    var galeRng = null;
    var galeNext = 0;          // 다음에 빠르기가 바뀔 틱
    var galeAim = 0;
    var galeSign = 1;
    var swingFrom = 0;         // 태풍에 휘둘리는 각도: from에서 to로 swingAt부터 swingLen 동안
    var swingTo = 0;
    var swingAt = 0;
    var swingLen = 1;
    var activeBird = null;
    var activeBolt = false;
    var activeAstro = false;
    var boltAt = [];           // 이번 판에 번개가 칠 시각들
    var boltRng = null;
    var boltMore = false;      // 풀려난 뒤 한 번 더 친다
    var astroFloor = 0;        // 판이 나오기 전에 이미 소행성을 보낸 층
    var windBase = 0;          // 바람 흔들림. state.windCur = 바람 + 소행성 휘청임
    var quakeOff = 0;
    var bonusTotal = BCFG.floors;
    var bonusGap = BCFG.gap;
    var bonusPendingFloors = 0;
    var bigCooldownUntil = 0;
    var bigAt = [];                     // 20단 상자가 떨어질 층(밀리면 차례로)
    var carryUntilTick = 0;
    var carryRatio = 1;

    // 특수블록 내부 상태 (무한 전용)
    var spNext = null;
    var spRollIdx = 0;
    var spLanded = 0;
    var luckAt = 0;
    var steelFly = false;      // 지금 날고 있는 판이 강철블록인지
    var marks = 0;             // 이번 판에 넘은 랜드마크 수

    // 보너스 타임·과학자 내부 상태 (무한 전용)
    var bonuses = 0;
    var bonusStreak = 0;
    var rescueStreak = 0;
    var bonusCooldownUntil = 0;
    var nextBonusFloor = BCFG.everyFloor > 0 ? BCFG.everyFloor : 0;
    var bonusPendingReason = null;
    var bonusDoneFloors = 0;
    var bonusPoints = 0;
    var bonusNextTick = 0;
    var bonusEndTick = 0;
    var lastAnnouncedZone = -1;
    var forceReapplyZone = false;
    var sciPending = false;
    var refilledFloors = {};

    var snowPend = null;
    var snowAnim = null;
    var bonusPend = [];

    var nextItemAt = C.ITEM_FIRST_FLOOR;
    var skyWait = [];                  // 하늘이 비기를 기다리는 것 {item, golden}
    var skyFreeAt = 0;                 // 이 틱부터 다음 것이 떨어질 수 있다
    var skyLast = null;                // 마지막에 떨어진 것(같은 것이 이어지지 않게)
    var spawnSeq = 0;
    var uidSeq = 0;
    var ageSeq = 0;

    var goldenCooldownUntil = 0;
    var goldens = 0;
    var cleared = false;
    var stars = [false, false, false];
    var prevGoalHave = 0;

    function emit(ev) {
      ev.tick = state.tick;
      events.push(ev);
    }

    function hasCl(id) {
      return HBCore.hasClimate(state.climate, id);
    }

    /* ---------- 보너스 상태·과학자 보조 ---------- */
    function updateBonusState() {
      state.bonusStreak = bonusStreak;
      state.bonusReady = !stageDef && state.phase !== 'bonus' && state.phase !== 'over' && !bonusPendingReason && (state.floors >= bonusCooldownUntil);
    }

    // 포탄·번개·소행성·폭탄을 막아 주는 것: 황금 시간 > 보호막 > 강철(나는 판이나 맨 위 판)
    function guardBy() {
      if (state.golden) return 'golden';
      if (hasItem('shield')) return 'shield';
      var top = state.blocks.length ? state.blocks[state.blocks.length - 1] : null;
      return (steelFly || (top && top.sp === 'steel')) ? 'steel' : null;
    }

    function updateSciHalf() {
      if (!state.scientist) return;
      var fl = state.floors + 1;
      state.scientist.half = HBCore.perfectTolFor(fl) + state.target.w * SCI_HALF_RATIO;
    }

    function updateSciOn() {
      if (!state.scientist) return;
      if (state.phase !== 'fly' || !state.fly) {
        state.scientist.on = false;
        return;
      }
      var flyCenter = state.fly.x + state.fly.w * 0.5;
      var tgtCenter = state.target.x + state.windCur + state.target.w * 0.5;
      state.scientist.on = Math.abs(flyCenter - tgtCenter) <= state.scientist.half;
    }

    /* ---------- 설계도 (plan, 공용) ---------- */
    function updateTarget() {
      var tx = state.topX;
      var tw = state.topW;
      var fl = state.floors + 1;
      if (!state.still && activePlan && activePlan.length > 0 && fl >= activePlanFrom && (!state.zone || fl <= state.zone.to)) {
        var raw = activePlan[(fl - activePlanFrom) % activePlan.length];
        var lim = tw * C.PLAN_STEP_RATIO;
        var stp = clamp(raw, -lim, lim);
        tx = clamp(tx + stp, 0, Math.max(0, WORLD_W - tw));
      }
      state.target.x = tx;
      state.target.w = tw;
      updateSciHalf();
    }

    /* ---------- 짐 (cargo, 미션 전용) ---------- */
    function initCargo() {
      if (!stageDef || !stageDef.cargo) {
        state.cargo = null;
        return;
      }
      // guard: 다섯 번 실패한 뒤 받는 짐 보호. 잘릴 뻔한 짐을 한 번 지켜 준다
      state.cargo = {side: 1, index: 0, lost: [], delivered: 0, guard: initAssist ? 1 : 0};
    }

    function updateCargoOnLand(res, isGolden, tgX, prevTopW, px, fw) {
      if (!state.cargo) return;
      var grp = state.cargo.index;
      if (!isGolden && !res.perfect && !state.cargo.lost[grp]) {
        var cutL = Math.max(0, tgX - px);
        var cutR = Math.max(0, (px + fw) - (tgX + prevTopW));
        var cutSide = (state.cargo.side === 1) ? cutR : cutL;
        if (cutSide >= C.CARGO_CUT_LIMIT && state.cargo.guard > 0) {
          state.cargo.guard -= 1;
          emit({type: 'parcelSaved', index: grp});
        } else if (cutSide >= C.CARGO_CUT_LIMIT) {
          while (state.cargo.lost.length < grp) state.cargo.lost.push(false);
          state.cargo.lost[grp] = true;
          emit({type: 'parcelLost', index: grp});
        }
      }
      if (state.floors % C.CARGO_GROUP_FLOORS === 0) {
        if (!state.cargo.lost[grp]) {
          state.cargo.delivered += 1;
          emit({type: 'parcelDone', index: grp});
        }
        var nextGrp = Math.floor(state.floors / C.CARGO_GROUP_FLOORS);
        state.cargo.index = nextGrp;
        state.cargo.side = (nextGrp % 2 === 0) ? 1 : -1;
      }
    }

    /* ---------- 고양이 (cat / bosscat, 공용) ---------- */
    function updateCatBeforeLaunch() {
      if (!state.cat) return;
      var fl = state.floors + 1;
      var rel = fl - activeCatFrom;
      if (rel < 0) rel = 0;
      var nextSide = (Math.floor(rel / C.CAT_SWITCH_FLOORS) % 2 === 0) ? 1 : -1;
      if (nextSide !== state.cat.side) {
        state.cat.side = nextSide;
        emit({type: 'catMove', side: nextSide});
      }
    }

    // 판이 나올 때마다 기울기 종류를 새로 뽑는다(보스 고양이)
    function startTilt(fl) {
      tilt = null;
      if (!state.cat) return;
      state.cat.lean = 0;
      state.cat.tilt = null;
      if (!state.cat.boss || state.still || steelFly) return;
      tilt = HBCore.tiltFor(seed, fl);
      tilt.from = state.tick;
      tiltAim = state.cat.side * tilt.amp;
      tiltNext = state.tick;
      state.cat.tilt = tilt.kind;
      state.cat.lean = tilt.kind === 'seesaw' ? 0 : tiltAim;
    }

    function stepTilt() {
      if (!tilt || !state.cat) return;
      var t = state.tick - tilt.from;
      var s = state.cat.side;
      if (tilt.kind === 'seesaw') {
        tiltAim = s * tilt.amp * HBCore.sinTurn(t / 336);
      } else if (tilt.kind === 'flip') {
        tiltAim = s * tilt.amp * (Math.floor(t / 150) % 2 ? -1 : 1);
      } else if (tilt.kind === 'shake' && state.tick >= tiltNext) {
        tiltAim = tilt.amp * (tilt.roll() * 2 - 1);
        tiltNext = state.tick + 34 + Math.floor(tilt.roll() * 40);
      }
      state.cat.lean += (tiltAim - state.cat.lean) * C.TILT_SMOOTH;
    }

    /* ---------- 태풍: 판이 좌우로 크게 휘둘리고, 빨라졌다 느려졌다를 되풀이한다 ---------- */
    function galePick(range) { return range[0] + (range[1] - range[0]) * galeRng(); }

    function startGale(fl) {
      if (!state.gale) return;
      galeRng = null;
      state.gale.lean = 0;
      state.gale.boost = 0;
      if (state.still || steelFly) return;
      galeRng = HBCore.rng(seed, HBCore.STREAM.GALE, fl);
      galeSign = galeRng() < 0.5 ? -1 : 1;
      galeAim = 0;
      galeNext = state.tick;
      swingFrom = 0;
      swingTo = (galeRng() < 0.5 ? -1 : 1) * galePick(C.GALE_TILT[state.gale.grade]);
      swingAt = state.tick;
      swingLen = C.GALE_SWING_MIN;
    }

    function stepGale() {
      var g = state.gale;
      if (!g || !galeRng) return;
      if (state.tick - swingAt >= swingLen) {
        swingFrom = swingTo;
        swingTo = (swingFrom > 0 ? -1 : 1) * galePick(C.GALE_TILT[g.grade]);
        swingAt = state.tick;
        swingLen = C.GALE_SWING_MIN + Math.floor(galeRng() * C.GALE_SWING_SPAN);
      }
      var u = (state.tick - swingAt) / swingLen;
      g.lean = swingFrom + (swingTo - swingFrom) * (0.5 - 0.5 * HBCore.sinTurn(u / 2 + 0.25));
      if (state.tick >= galeNext) {
        galeSign = -galeSign;
        galeAim = galeSign * galePick(C.GALE_SPEED[g.grade]);
        galeNext = state.tick + C.GALE_SEG_MIN + Math.floor(galeRng() * C.GALE_SEG_SPAN);
      }
      g.boost += (galeAim - g.boost) * C.GALE_SMOOTH;
    }

    // 지금 틱의 빠르기 배율: 기울기(내리막은 빠르게), 돌풍(타면 빠르게), 태풍(들쭉날쭉)
    function driftMult() {
      if (state.still || steelFly) return 1;
      var md = state.fly.vx < 0 ? -1 : 1;
      var m = 1;
      if (tilt && state.cat) m *= clamp(1 + state.cat.lean * C.TILT_SPEED * md, 0.5, 1.6);
      if (state.gust && state.gust.blow > 0) m *= 1 + (state.gust.dir === md ? 1 : -1) * state.gust.blow;
      if (state.gale) m *= 1 + state.gale.boost;
      return m;
    }

    /* ---------- 돌풍: 한쪽에서 몰아쳐 판의 빠르기를 바꾼다. 방향·시간·세기는 불 때마다 새로 뽑는다 ---------- */
    function gustLevel() {
      return typeof activeGust.k === 'number' ? activeGust.k : (state.floors + 1) / C.GUST_FULL_FLOOR;
    }

    function stepBlow() {
      var g = state.gust;
      if (!gustPlan) gustPlan = HBCore.gustFor(seed, gustN++, gustLevel());
      var p = Math.max(0, state.tick - gustStartTick + gustSkip);
      if (p >= C.GUST_BLOW_START + gustPlan.dur) {
        gustStartTick = state.tick;
        gustSkip = 0;
        gustPlan = HBCore.gustFor(seed, gustN++, gustLevel());
        p = 0;
      }
      var prev = g.phase;
      var b = p - C.GUST_BLOW_START;
      g.phase = p < C.GUST_CALM_END ? 'calm' : (b < 0 ? 'warn' : 'blow');
      g.dir = gustPlan.dir;
      g.power = gustPlan.power;
      g.blow = b < 0 ? 0 : gustPlan.power * gustEnvelope(b, C.GUST_UP, gustPlan.dur - C.GUST_UP - C.GUST_DOWN, C.GUST_DOWN);
      if (g.phase === prev) return;
      if (g.phase === 'warn') emit({type: 'gustWarn', dir: g.dir, kind: 'basic'});
      else if (g.phase === 'blow') emit({type: 'gustOn', dir: g.dir, kind: 'basic', power: g.power, dur: gustPlan.dur});
      else if (prev === 'blow') emit({type: 'gustOff'});
    }

    /* ---------- 큰 연: 판을 옆으로 민다 ---------- */
    function updateGust() {
      if (!state.gust || !activeGust) return;
      if (state.still) {
        if (state.gust.phase !== 'calm') {
          if (state.gust.phase === 'blow') emit({type: 'gustOff'});
          state.gust.phase = 'calm';
          state.gust.offset = 0;
          state.gust.blow = 0;
        }
        gustStartTick = state.tick;
        return;
      }
      var gDef = activeGust;
      if (gDef.kind !== 'kite') {
        stepBlow();
        return;
      }
      var period = C.GUST_KITE_PERIOD;
      var calmEnd = C.GUST_KITE_CALM_END;
      var blowStart = C.GUST_KITE_BLOW_START;
      var elapsed = state.tick - gustStartTick + gustSkip;
      if (elapsed < 0) elapsed = 0;
      var cycle = Math.floor(elapsed / period);
      var p = elapsed % period;
      var dir = (cycle % 2 === 0) ? 1 : -1;
      var prevPhase = state.gust.phase;
      var phase;
      var offset = 0;

      if (p < calmEnd) {
        phase = 'calm';
      } else if (p < blowStart) {
        phase = 'warn';
      } else {
        phase = 'blow';
        var b = p - blowStart;
        offset = dir * gDef.push * gustEnvelope(b, C.GUST_KITE_UP, C.GUST_KITE_HOLD, C.GUST_KITE_DOWN);
      }

      state.gust.phase = phase;
      state.gust.dir = dir;
      state.gust.offset = offset;

      if (phase !== prevPhase) {
        if (phase === 'warn') emit({type: 'gustWarn', dir: dir, kind: gDef.kind});
        else if (phase === 'blow') emit({type: 'gustOn', dir: dir, kind: gDef.kind});
        else if (prevPhase === 'blow') emit({type: 'gustOff'});
      }
    }

    /* ---------- 안개 (fog, 공용) ---------- */
    function updateFog() {
      if (!state.fog) return;
      if (state.still) {
        if (state.fog.phase !== 'calm') {
          state.fog.phase = 'calm';
          emit({type: 'fogOff'});
        }
        fogStartTick = state.tick;
        return;
      }
      if ((fogLock || (state.zone && state.floors + 1 === state.zone.to)) && state.fog.phase === 'on') return;
      var elapsed = state.tick - fogStartTick + fogSkip;
      if (elapsed < 0) elapsed = 0;
      var p = elapsed % C.FOG_PERIOD;
      var prevPhase = state.fog.phase;
      var phase;

      if (p < C.FOG_CALM_END) {
        phase = 'calm';
      } else if (p < C.FOG_ON_START) {
        phase = 'warn';
      } else {
        phase = 'on';
      }

      state.fog.phase = phase;

      if (phase !== prevPhase) {
        if (phase === 'warn') emit({type: 'fogWarn'});
        else if (phase === 'on') emit({type: 'fogOn'});
        else if (prevPhase === 'on') emit({type: 'fogOff'});
      }
    }

    /* ---------- 머무는 대포 (cannon, M2) ---------- */
    function pickInt(range, r) {
      return range[0] + Math.floor(clamp(r(), 0, 0.9999) * (range[1] - range[0] + 1));
    }

    // 구간의 첫째나 둘째 판에 나타나 2~3턴 머문다
    function maybeCannonIn(fl) {
      if (!activeCannon || !state.zone) {
        state.cannon = null;
        return;
      }
      if (cannonVisit || state.still) return;
      var r = HBCore.rng(seed, HBCore.STREAM.CANNON, state.zone.from);
      var wait = r() < 0.5 ? 0 : 1;
      if (fl < state.zone.from + wait || fl >= state.zone.to) return;
      var side = r() < 0.5 ? -1 : 1;
      // 탑이 한쪽으로 치우쳤으면 가운데로 돌아오는 쪽을 깎는다
      var lean = state.topX + state.topW / 2 - WORLD_W / 2;
      if (lean < -25) side = -1;
      else if (lean > 25) side = 1;
      cannonVisit = {
        side: side,
        stay: pickInt(activeCannon.stay, r),
        shots: pickInt(activeCannon.shots, r),
        fired: 0,
        turns: 0,
        next: state.tick + C.CANNON_FIRST_MIN + Math.floor(C.CANNON_FIRST_SPAN * r()),
        rng: r,
        done: false
      };
      state.cannon = {side: side, phase: 'ready'};
      emit({type: 'cannonIn', side: side});
    }

    function maybeCannonOut() {
      var v = cannonVisit;
      if (!v || v.done || cannonPend || v.turns < v.stay || v.fired < C.CANNON_MIN_SHOTS) return;
      v.done = true;
      if (state.cannon) state.cannon.phase = 'idle';
      emit({type: 'cannonOut', side: v.side});
    }

    // 놓기를 기다리지 않는다: 정해 둔 시각이 되면 심지가 타고 쏜다
    function stepCannon() {
      var v = cannonVisit;
      if (!v || v.done || cannonPend || !state.cannon) return;
      if (v.fired >= v.shots) return;
      if (state.still || (state.phase !== 'fly' && state.phase !== 'wait')) {
        v.next += 1;
        state.cannon.phase = 'ready';
        return;
      }
      if (state.tick >= v.next) {
        v.fired += 1;
        var big = v.rng() < C.CANNON_BIG_CHANCE;
        var ratio = big ? C.CANNON_BIG_CUT : (C.CANNON_CUT_MIN + C.CANNON_CUT_SPAN * v.rng());
        cannonPend = {atTick: state.tick + C.CANNON_HIT_TICKS, side: v.side, ratio: ratio, big: big};
        v.next = state.tick + C.CANNON_GAP_MIN + Math.floor(C.CANNON_GAP_SPAN * v.rng());
        state.cannon.phase = 'fire';
        emit({type: 'cannonShot', side: v.side});
      } else if (state.cannon.phase !== 'aim' && state.tick >= v.next - C.CANNON_FUSE_TICKS) {
        state.cannon.phase = 'aim';
        emit({type: 'cannonAim', side: v.side});
      }
    }

    function hitCannon() {
      var cp = cannonPend;
      cannonPend = null;
      if (state.cannon) state.cannon.phase = 'ready';
      var cb = state.blocks.length ? state.blocks[state.blocks.length - 1] : null;
      if (!cb) return;
      var by = guardBy();
      if (by) {
        emit({type: 'cannonBlock', side: cp.side, by: by, x: cb.x, w: cb.w});
        maybeCannonOut();
        return;
      }
      var hit = cutTop(cb, cp.ratio, cp.side, C.CANNON_MIN_W);
      emit({
        type: 'cannonHit',
        side: cp.side,
        ratio: hit.ow > 0 ? hit.cutW / hit.ow : 0,
        big: cp.big,
        x: cb.x,
        w: cb.w,
        cutX: cp.side < 0 ? hit.ox : cb.x + cb.w,
        cutW: hit.cutW
      });
      maybeCannonOut();
    }

    // 맨 위 판을 ratio만큼 깎는다. side -1·1은 그쪽만, 0은 양쪽 똑같이
    function cutTop(cb, ratio, side, minW) {
      var cow = cb.w;
      var cox = cb.x;
      var cnw = cow > minW ? Math.max(minW, cow - cow * ratio) : cow;
      var cutW = cow - cnw;
      var cnx = side < 0 ? cox + cutW : (side > 0 ? cox : cox + cutW / 2);
      if (snowAnim && snowAnim.blk === cb) {
        snowAnim.from += cnx - cox;
        snowAnim.to = clamp(snowAnim.to + cnx - cox, 0, Math.max(0, WORLD_W - cnw));
      }
      cb.x = cnx;
      cb.w = cnw;
      state.topX = cnx;
      state.topW = cnw;
      // 이미 날고 있는 판은 그대로다: 그 판을 PERFECT로 덮으면 폭을 되찾는다
      if (state.phase !== 'fly') state.flyW = cnw;
      updateTarget();
      hash = mixHash(hash, Math.round(cb.x * 1000) | 0);
      hash = mixHash(hash, Math.round(cb.w * 1000) | 0);
      return {ox: cox, ow: cow, cutW: cutW};
    }

    /* ---------- 번개 (M4): 움직이는 판이 갑자기 맞아 0.5~2초 멈춘다 ---------- */
    // 움직이는 판이 다음에 탑 한가운데를 지날 때까지 남은 틱
    function crossTicks() {
      var fc = state.fly.x + state.fly.w / 2;
      var tc = state.target.x + state.target.w / 2;
      var v = Math.max(0.05, Math.abs(state.fly.vx) / TICK_HZ);
      var dir = state.fly.vx < 0 ? -1 : 1;
      var d = (tc - fc) * dir;
      if (d < 0) {                      // 지나쳤다: 벽까지 갔다가 돌아온다
        var wall = dir > 0 ? WORLD_W - state.fly.w - state.fly.x : state.fly.x;
        d = 2 * Math.max(0, wall) - d;
      }
      return Math.floor(d / v);
    }

    // 탑에 닿기 전 [lo, 지나가기 react틱 전] 사이의 시각. 틈이 없거나 뽑히지 않으면 지나간 뒤가 된다
    function strikeAt(r, lo, react, early, lateSpan) {
      var cross = crossTicks();
      var hi = cross - react;
      var before = r() < early && hi > lo;
      var u = r();
      return state.tick + (before ? lo + Math.floor((hi - lo) * u) : cross + 24 + Math.floor(lateSpan * u));
    }

    function planBolt(fl, fromCarry) {
      boltAt = [];
      boltMore = false;
      state.shock = null;
      if (!activeBolt || state.still || steelFly || fromCarry || !state.zone) return;
      var L = HBCore.levelRule(fl);
      boltRng = HBCore.rng(seed, HBCore.STREAM.BOLT, fl);
      var hits = boltRng() < L.bolt || fl === state.zone.from;
      var twice = boltRng() < L.bolt2;
      if (!hits) return;
      boltMore = twice;
      boltAt.push(strikeAt(boltRng, C.BOLT_MIN, C.BOLT_REACT, C.BOLT_EARLY, C.BOLT_LATE_SPAN));
    }

    // 멈춰 있는 틱이면 true
    function stepBolt() {
      if (state.shock) {
        state.shock.left -= 1;
        if (state.shock.left > 0) return true;
        state.shock = null;
        emit({type: 'boltEnd'});
        if (boltMore) {
          boltMore = false;
          boltAt.push(strikeAt(boltRng, C.BOLT_MIN, C.BOLT_REACT, C.BOLT_EARLY, C.BOLT_LATE_SPAN));
        }
        return false;
      }
      if (!boltAt.length || state.tick < boltAt[0]) return false;
      boltAt.shift();
      var by = guardBy();
      if (by) {
        emit({type: 'boltBlock', by: by, x: state.fly.x, w: state.fly.w});
        return false;
      }
      var stun = C.BOLT_STUN_MIN + Math.floor(C.BOLT_STUN_SPAN * boltRng());
      state.shock = {left: stun, total: stun};
      emit({type: 'bolt', x: state.fly.x, w: state.fly.w, dur: stun});
      return true;
    }

    /* ---------- 소행성 (M4): 탑을 때려 판을 놓을 때까지 휘청이게 한다 ---------- */
    // 절반쯤은 다음 판이 나오기 전에 탑을 때리고(preAstro), 나머지는 판이 움직이는 동안 날아온다
    function rollAstro(fl) {
      if (!activeAstro || state.still || !state.zone || state.quake) return null;
      var r = HBCore.rng(seed, HBCore.STREAM.ASTRO, fl);
      if (!(r() < HBCore.levelRule(fl).astro || fl === state.zone.from)) return null;
      return {side: r() < 0.5 ? -1 : 1, pre: r() < C.ASTRO_PRE, r: r};
    }

    // 소행성이 먼저 날아오는 판이면 때릴 때까지 다음 판을 미룬다
    function preAstro(fl) {
      if (astroFloor === fl || spNext === 'steel' || state.floors === 0) return false;
      var a = rollAstro(fl);
      if (!a || !a.pre) return false;
      astroFloor = fl;
      state.astro = {phase: 'wait', side: a.side, from: state.tick, at: state.tick + C.ASTRO_PRE_TICKS};
      state.phase = 'wait';
      waitUntilTick = state.astro.at + 20;
      return true;
    }

    function planAstro(fl, fromCarry) {
      state.astro = null;
      if (steelFly || fromCarry || astroFloor === fl) return;
      var a = rollAstro(fl);
      if (!a) return;
      var at = strikeAt(a.r, C.ASTRO_MIN, C.BOLT_REACT, 1, C.ASTRO_LATE_SPAN);
      state.astro = {phase: 'wait', side: a.side, from: Math.max(state.tick + 1, at - C.ASTRO_FLY_TICKS), at: at};
    }

    function stepAstro() {
      var a = state.astro;
      if (!a || (state.phase !== 'fly' && state.phase !== 'wait')) return;
      if (a.phase === 'wait' && state.tick >= a.from) {
        a.phase = 'fly';
        emit({type: 'astroWarn', side: a.side, dur: a.at - state.tick});
      }
      if (state.tick < a.at) return;
      state.astro = null;
      var by = guardBy();
      if (by) {
        emit({type: 'astroBlock', side: a.side, by: by, x: state.topX, w: state.topW});
        return;
      }
      var L = HBCore.levelRule(state.floors + 1);
      state.quake = {amp: L.sway * curScale, beat: L.beat, t: 0, dir: -a.side};
      emit({type: 'astroHit', side: a.side, amp: state.quake.amp, x: state.topX, w: state.topW});
    }

    // 탑이 휘청인 거리. 놓고 나면 빠르게 가라앉는다
    function stepQuake() {
      var q = state.quake;
      if (!q) {
        quakeOff = Math.abs(quakeOff) < 0.02 ? 0 : quakeOff * (1 - C.ASTRO_CALM);
        return;
      }
      q.t += 1;
      var off = q.dir * q.amp * Math.min(1, q.t / C.ASTRO_RAMP) * HBCore.sinTurn(q.t / q.beat);
      quakeOff = clamp(off, -Math.max(0, state.target.x), Math.max(0, WORLD_W - state.target.w - state.target.x));
    }

    // 놓았다: 휘청임을 멈추고, 날아오던 소행성은 빗나간다
    function endAstro() {
      if (state.quake) {
        state.quake = null;
        emit({type: 'quakeEnd'});
      }
      var a = state.astro;
      state.astro = null;
      if (!a || a.phase !== 'fly') return;
      state.score += C.ASTRO_DODGE_POINTS;
      emit({type: 'astroDodge', side: a.side, points: C.ASTRO_DODGE_POINTS});
    }

    /* ---------- 폭탄·구급상자 (M4) ---------- */
    function hitBomb() {
      var top = state.blocks.length ? state.blocks[state.blocks.length - 1] : null;
      if (!top) return;
      var by = guardBy();
      if (by) {
        emit({type: 'bombBlock', by: by, x: top.x, w: top.w});
        return;
      }
      var hit = cutTop(top, C.BOMB_CUT, 0, C.BOMB_MIN_W);
      emit({type: 'bombHit', x: top.x, w: top.w, cutW: hit.cutW, ratio: hit.ow > 0 ? hit.cutW / hit.ow : 0});
    }

    function applyMedic(uid) {
      var ow = state.blocks.length ? state.topW : state.flyW;
      var r = HBCore.rng(seed, HBCore.STREAM.MEDIC, uid);
      var gain = Math.max(C.MEDIC_MIN_GAIN, ow * (C.MEDIC_MIN + C.MEDIC_SPAN * r()));
      var nw = Math.min(ow + gain, WORLD_W, Math.max(ow, EXPAND_CAP));
      widenTop(nw);
      emit({type: 'medic', from: ow, w: nw, gain: Math.round((nw - ow) * 1000) / 1000});
    }

    /* ---------- 특수블록·랜드마크 (M2) ---------- */
    // 시작 30초부터 20초마다 네 종류를 따로 추첨한다. 안 나온 종류는 5% → 15%로 오른다.
    function stepSpecialRoll() {
      if (state.tick < C.SPECIAL_FIRST_TICKS || (state.tick - C.SPECIAL_FIRST_TICKS) % C.SPECIAL_EVERY_TICKS !== 0) return;
      var r = HBCore.rng(seed, HBCore.STREAM.SPECIAL, spRollIdx++);
      var won = [];
      for (var i = 0; i < HBCore.SPECIALS.length; i++) {
        var id = HBCore.SPECIALS[i].id;
        var at = spStep[id];
        if (r() < C.SPECIAL_PROBS[at]) won.push(id);
        spStep[id] = Math.min(C.SPECIAL_PROBS.length - 1, at + 1);
      }
      var got = (won.length && !spNext) ? won[Math.floor(clamp(r(), 0, 0.9999) * won.length)] : null;
      if (got) {
        spNext = got;
        spStep[got] = 0;
      }
      emit({type: 'specialRoll', id: got});
    }

    function landSpecial(id) {
      if (!id) return;
      spLanded += 1;
      if (id === 'regen') state.sp.regen = true;
      if (id === 'magnet') state.sp.mag = C.MAGNET_PROBS.length;
      if (id === 'lucky') {
        var r = HBCore.rng(seed, HBCore.STREAM.LUCKY, state.floors);
        state.sp.luck = C.LUCKY_TURNS;
        luckAt = r() < C.LUCKY_CHANCE ? 1 + Math.floor(clamp(r(), 0, 0.9999) * C.LUCKY_TURNS) : 0;
      }
      emit({type: 'specialLand', id: id});
    }

    function regenTop() {
      state.sp.regen = false;
      var ow = state.topW;
      var nw = Math.min(ow + Math.max(0, C.BASE_W - ow) * C.REGEN_RATIO, WORLD_W);
      widenTop(nw);
      emit({type: 'regen', from: ow, gain: Math.round((nw - ow) * 1000) / 1000, w: nw});
    }

    function checkLandmark() {
      if (stageDef) return;
      var n = HBCore.landmarksPassed(state.floors);
      while (marks < n) {
        var lm = HBCore.LANDMARKS[marks];
        marks += 1;
        emit({type: 'landmark', id: lm.id, m: lm.m, index: marks - 1});
      }
    }

    function isBirdFloor(fl) {
      if (!activeBird || !activeBird.floors || !state.zone) return false;
      var nth = fl - state.zone.from + 1;
      for (var i = 0; i < activeBird.floors.length; i++) {
        if (activeBird.floors[i] === nth) return true;
      }
      return false;
    }

    function zoneHasHazard(z, id) {
      if (!z || !z.hazards) return false;
      for (var i = 0; i < z.hazards.length; i++) {
        if (z.hazards[i] === id) return true;
      }
      return false;
    }

    function filterEndlessItem(item, r) {
      if (!item || stageDef) return item;
      if (item.id !== 'fireglove' && item.id !== 'antislip') return item;
      var need = (item.id === 'fireglove') ? 'fire' : 'snow';
      var curZ = state.zone || zoneFor(seed, state.floors);
      var nextZ = zoneFor(seed, curZ.to + 1);
      if (zoneHasHazard(curZ, need) || zoneHasHazard(nextZ, need)) return item;
      var idx = Math.floor(clamp(r(), 0, 0.9999) * FALLBACK_ITEMS.length);
      return HBCore.itemById(FALLBACK_ITEMS[idx]);
    }

    /* ---------- 미션·무한 장애물 설정 ---------- */
    function initStageHazards() {
      if (!stageDef) return;
      activePlan = null;
      state.cat = null;
      activeGust = null;
      state.gust = null;
      fogStartTick = 0;
      fogSkip = 0;
      fogLock = false;
      state.fog = null;
      activeCannon = null;
      cannonPend = null;
      cannonVisit = null;
      state.cannon = null;
      activeBird = null;
      state.bird = null;
    }

    // 미션 장애물은 CALM_FLOORS층을 다 쌓은 뒤 다음 판부터 나온다
    function openStageHazards() {
      if (!stageDef || stageOpened || state.floors < C.CALM_FLOORS) return;
      stageOpened = true;
      activePlan = (stageDef.plan && stageDef.plan.length > 0) ? stageDef.plan : null;
      activePlanFrom = C.CALM_FLOORS + 1;
      activeCatFrom = C.CALM_FLOORS + 1;
      if (stageDef.cat || stageDef.boss === 'cat') state.cat = {side: 1, boss: stageDef.boss === 'cat'};
      if (stageDef.gust) {
        activeGust = {kind: stageDef.gust.kind, push: stageDef.gust.push || 0, k: stageDef.gust.k};
        gustStartTick = state.tick;
        gustSkip = 0;
        gustPlan = null;
        state.gust = {phase: 'calm', dir: 1, offset: 0, power: 0, blow: 0};
      }
      var ids = [];
      if (state.cat) ids.push(state.cat.boss ? 'bosscat' : 'cat');
      if (activeGust) ids.push(activeGust.kind === 'kite' ? 'kite' : 'gust');
      if (activePlan) ids.push('plan');
      if (activePlan) updateTarget();
      if (ids.length) emit({type: 'stageHazard', hazards: ids});
    }

    function pushUnique(arr, val) {
      for (var i = 0; i < arr.length; i++) {
        if (arr[i] === val) return;
      }
      arr.push(val);
    }

    function applyZoneHazards(z) {
      var E = endlessCfg();
      var defs = E ? E.defs : null;
      var skip = (E && E.cycleSkip) ? E.cycleSkip : null;
      var climates = [];
      var hasCat = false;
      var isBossCat = false;
      var gustDef = null;
      var gustKey = null;
      var planArr = null;
      var hasFog = false;
      var cannonDef = null;
      var birdDef = null;
      var hasIce = false;
      var hasGoblin = false;
      var hasBolt = false;
      var hasAstro = false;

      var chaosStart = E ? (E.fixed.length + tierLen(E) + 1) : 11;
      var pushAdd = 0;
      if (z.chaos && E && E.chaos) {
        var chaosStep = Math.max(0, z.index - chaosStart);
        pushAdd = Math.min(chaosStep * E.chaos.pushStep, E.chaos.pushMax);
      }

      if (defs && z.hazards) {
        for (var i = 0; i < z.hazards.length; i++) {
          var d = defs[z.hazards[i]];
          if (!d) continue;
          if (d.climates) {
            for (var ci = 0; ci < d.climates.length; ci++) {
              pushUnique(climates, d.climates[ci]);
            }
          }
          if (d.cat) {
            hasCat = true;
            if (d.boss === 'cat') isBossCat = true;
          }
          if (d.gust) {
            gustDef = {kind: d.gust.kind, push: (d.gust.push || 0) + pushAdd};
            gustKey = z.hazards[i];
          }
          if (d.plan) {
            planArr = d.plan;
          }
          if (d.fog) {
            hasFog = true;
          }
          if (d.cannon) {
            cannonDef = d.cannon;
          }
          if (d.bird) {
            birdDef = d.bird;
          }
          if (d.ice) hasIce = true;
          if (d.goblin) hasGoblin = true;
          if (d.bolt) hasBolt = true;
          if (d.astro) hasAstro = true;
        }
      }

      // 이전 구간에서 진행 중이던 돌풍·안개 종료 알림
      if (state.gust && state.gust.phase !== 'calm') {
        emit({type: 'gustOff'});
      }
      if (state.fog && state.fog.phase !== 'calm') {
        emit({type: 'fogOff'});
      }

      state.climate = climates.length ? climates : ['none'];

      activePlan = planArr;
      activePlanFrom = z.from;

      activeCatFrom = z.from;
      if (hasCat) {
        if (!state.cat) {
          state.cat = {side: 1, boss: isBossCat};
        } else {
          state.cat.boss = isBossCat;
        }
      } else {
        state.cat = null;
      }

      state.gale = z.gale ? {side: z.gale.side, grade: z.gale.grade, lean: 0, boost: 0} : null;

      activeGust = gustDef;
      if (activeGust) {
        gustStartTick = state.tick;
        gustSkip = (skip && gustKey && typeof skip[gustKey] === 'number') ? skip[gustKey] : 0;
        gustPlan = null;
        state.gust = {phase: 'calm', dir: 1, offset: 0, power: 0, blow: 0};
      } else {
        gustSkip = 0;
        state.gust = null;
      }

      fogLock = false;
      if (hasFog) {
        fogStartTick = state.tick;
        fogSkip = (skip && typeof skip.fog === 'number') ? skip.fog : 0;
        state.fog = {phase: 'calm', density: 0};
      } else {
        fogSkip = 0;
        state.fog = null;
      }

      activeCannon = cannonDef;
      cannonPend = null;
      cannonVisit = null;
      if (activeCannon) {
        state.cannon = {side: 1, phase: 'idle'};
      } else {
        state.cannon = null;
      }

      activeBird = birdDef;
      if (activeBird) {
        state.bird = {phase: 'idle', ratio: 1};
      } else {
        state.bird = null;
      }

      activeIce = hasIce;
      activeGoblin = hasGoblin;
      activeBolt = hasBolt;
      activeAstro = hasAstro;
      state.ice = null;
      state.goblin = null;

      updateTarget();
    }

    /* ---------- 황금 시간 (golden) ---------- */
    function maybeStartGolden() {
      if (!state.golden && state.gauge >= C.GAUGE_MAX && state.tick >= goldenCooldownUntil) {
        var span = C.GOLDEN_TICKS + initPerks.g * C.PERK_GOLD_TICKS;
        var until = state.tick + span;
        state.golden = {until: until, span: span};
        state.gauge = 0;
        // 키워서 늘어난 만큼 다음 황금 시간이 늦어지지는 않는다
        goldenCooldownUntil = Math.max(until, state.tick + C.GOLDEN_TICKS + C.GOLDEN_COOLDOWN_TICKS);
        goldens += 1;
        emit({type: 'goldenStart', until: until});
      }
    }

    function updateGoldenTick() {
      if (state.golden && state.tick >= state.golden.until) {
        state.golden = null;
        emit({type: 'goldenEnd'});
      }
    }

    function updateGauge(perfect, oneTouch, nearMiss) {
      if (state.golden || state.tick < goldenCooldownUntil) return;
      var gain = 0;
      if (perfect) gain += C.GAUGE_PERFECT;
      if (oneTouch) gain += C.GAUGE_CONTACT;
      if (nearMiss) gain += C.GAUGE_NEAR;
      if (gain > 0) {
        state.gauge = Math.min(C.GAUGE_MAX, state.gauge + gain);
      }
    }

    /* ---------- 스테이지 목표·별 ---------- */
    function goalNeedOf(g) {
      return g.t === 'cargo' ? g.k : g.n;
    }

    function goalHaveOf(g) {
      if (g.t === 'height') return state.floors;
      if (g.t === 'perfect') return state.perfects;
      if (g.t === 'contact') return state.contacts;
      if (g.t === 'width') return state.floors;
      if (g.t === 'cargo') return state.cargo ? state.cargo.delivered : 0;
      return 0;
    }

    function initGoal() {
      if (!stageDef || !stageDef.goal) {
        state.goal = null;
        return;
      }
      var g = stageDef.goal;
      prevGoalHave = 0;
      state.goal = {t: g.t, need: goalNeedOf(g), have: 0, done: false};
    }

    function checkStarCond(cond) {
      if (!cond) return false;
      if (cond.t === 'perfect') return state.perfects >= cond.n;
      if (cond.t === 'width') return state.topW >= cond.n;
      if (cond.t === 'floors') return state.floors <= cond.n;
      if (cond.t === 'combo') return state.bestCombo >= cond.n;
      if (cond.t === 'parcels') return (state.cargo ? state.cargo.delivered : 0) >= cond.n;
      return false;
    }

    function evaluateStars() {
      var st = (stageDef && stageDef.stars) ? stageDef.stars : [];
      return [true, checkStarCond(st[0]), checkStarCond(st[1])];
    }

    function checkStageGoal() {
      if (!stageDef || !stageDef.goal || !state.goal) return false;
      var g = stageDef.goal;
      var have = goalHaveOf(g);
      state.goal.have = have;
      if (have !== prevGoalHave) {
        prevGoalHave = have;
        emit({type: 'goal', have: have, need: state.goal.need});
      }

      var ok = false;
      var failGoal = false;
      if (g.t === 'height') {
        ok = state.floors >= g.n;
      } else if (g.t === 'perfect') {
        ok = state.perfects >= g.n;
      } else if (g.t === 'contact') {
        ok = state.contacts >= g.n;
      } else if (g.t === 'width') {
        if (state.floors >= g.n) {
          if (state.topW >= g.w) ok = true;
          else failGoal = true;
        }
      } else if (g.t === 'cargo') {
        if (state.floors >= g.n) {
          var deliv = state.cargo ? state.cargo.delivered : 0;
          if (deliv >= g.k) ok = true;
          else failGoal = true;
        } else if (state.cargo) {
          // 남은 짐을 다 지켜도 모자라면 끝까지 쌓게 하지 않고 바로 끝낸다
          var gone = 0;
          for (var li = 0; li < state.cargo.lost.length; li++) if (state.cargo.lost[li]) gone += 1;
          if (g.n / C.CARGO_GROUP_FLOORS - gone < g.k) failGoal = true;
        }
      }

      if (!ok && !failGoal && stageDef.max && state.floors >= stageDef.max) {
        failGoal = true;
      }

      if (ok) {
        state.goal.done = true;
        cleared = true;
        stars = evaluateStars();
        state.phase = 'over';
        state.cause = 'clear';
        state.field = [];
        bonusPend = [];
        cannonPend = null;
        emit({type: 'clear', stars: stars.slice()});
        return true;
      }
      if (failGoal) {
        state.phase = 'over';
        state.cause = 'goal';
        state.field = [];
        bonusPend = [];
        cannonPend = null;
        emit({type: 'over', cause: 'goal'});
        return true;
      }
      return false;
    }

    function spawnStageItems() {
      if (!stageDef || !stageDef.items) return;
      var at = stageDef.items.at;
      var pool = stageDef.items.pool;
      if (!at || !pool || !pool.length) return;
      for (var i = 0; i < at.length; i++) {
        if (at[i] === state.floors) {
          var n = spawnSeq++;
          var r = HBCore.rng(seed, HBCore.STREAM.ITEM, n);
          var idx = Math.floor(clamp(r(), 0, 0.9999) * pool.length);
          var item = HBCore.itemById(pool[idx]);
          if (item) dropItem(item, false);
        }
      }
    }

    /* ---------- 이동·기후·인벤토리 ---------- */
    function windSpeedFor(dir) {
      if (!hasCl('wind') || state.gale || state.still || steelFly) return 1;
      var md = (dir < 0) ? -1 : 1;
      return 1 + ((state.windDir === md) ? 1 : -1) * state.windDiff / 2;
    }

    function flySpeedFor(dir) {
      var md = (dir < 0) ? -1 : 1;
      return md * flyBase * windSpeedFor(md);
    }

    function baseMoveSpeed(fl, slow) {
      var v;
      if (stageDef) {
        v = stageDef.v + (fl - 1) * stageDef.a;
        if (slow) v *= C.SLOW_MULT;
        return v;
      }
      var E = endlessCfg();
      if (E) {
        var zIdx = state.zone ? state.zone.index : 0;
        v = zoneSpeed(E, zIdx);
        if (hasCl('storm') && !steelFly) v *= 1 + (C.STORM_SPEED_MULT - 1) * curScale;
        if (slow) v *= C.SLOW_MULT;
        return v;
      }
      return HBCore.moveSpeed(fl, {slow: slow, climates: state.climate});
    }

    function flyEff(tSec) {
      var x = flyRawX;
      if (hasCl('gravity') && state.fly && !steelFly) {
        x += HBCore.orbitOffset(tSec, state.fly.w) * curScale;
      }
      if (state.gust && !steelFly) {
        x += state.gust.offset;
      }
      var w = state.fly ? state.fly.w : state.flyW;
      return clamp(x, 0, Math.max(0, WORLD_W - w));
    }

    function findInv(id) {
      for (var i = 0; i < state.inv.length; i++) {
        if (state.inv[i].id === id) return i;
      }
      return -1;
    }

    function hasItem(id) {
      return findInv(id) >= 0;
    }

    function useItem(id) {
      var k = findInv(id);
      if (k < 0) return -1;
      state.inv[k].dur -= 1;
      var left = state.inv[k].dur;
      if (left <= 0) {
        state.inv.splice(k, 1);
        left = 0;
      }
      return left;
    }

    function useGuard(id) {
      var left = useItem(id);
      if (left >= 0) {
        emit({type: 'itemUse', id: id, left: left});
        return true;
      }
      return false;
    }

    function oldestIdx() {
      var k = 0;
      for (var i = 1; i < state.inv.length; i++) {
        if (state.inv[i].age < state.inv[k].age) k = i;
      }
      return k;
    }

    function applyClimate() {
      var fl = state.floors + 1;
      if (stageDef) {
        state.climate = ['none'];
        curScale = 1;
        state.zone = null;
        state.stage.index = stageDef.world;
        state.stage.name = stageDef.name;
        state.stage.from = 1;
        state.stage.to = stageDef.goal.n;
        state.windDir = 1;
        state.windDiff = 0;
        openStageHazards();
        return;
      }

      var nextZ = zoneFor(seed, fl);
      var zoneChanged = (!state.zone || nextZ.index !== state.zone.index);
      if (zoneChanged || forceReapplyZone) {
        var shouldEmitZone = (nextZ.index > 0 && nextZ.index !== lastAnnouncedZone);
        state.zone = nextZ;
        state.stage.index = nextZ.index + 1;
        state.stage.name = nextZ.name;
        state.stage.from = nextZ.from;
        state.stage.to = nextZ.to;
        forceReapplyZone = false;
        applyZoneHazards(nextZ);
        if (shouldEmitZone) {
          lastAnnouncedZone = nextZ.index;
          var E = endlessCfg();
          var spdMult = E
            ? Math.round((zoneSpeed(E, nextZ.index) / E.v) * 100) / 100
            : 1;
          emit({
            type: 'zone',
            index: nextZ.index,
            name: nextZ.name,
            hazards: nextZ.hazards.slice(),
            chaos: nextZ.chaos,
            gale: nextZ.gale || null,
            speed: spdMult
          });
        } else if (lastAnnouncedZone < 0) {
          lastAnnouncedZone = nextZ.index;
        }
      }
      var inZone = fl - state.zone.from;
      curScale = (inZone < C.ZONE_EASE_FLOORS) ? C.CLIMATE_EASE : 1;
      if (state.zone.chaos) {
        var EC = endlessCfg();
        if (EC && EC.chaos && EC.chaos.scale > 0) curScale = Math.min(curScale, EC.chaos.scale);
      }
      var wantStill = hasItem('timestop') && state.zone.hazards.length > 0;
      if (wantStill !== state.still) {
        state.still = wantStill;
        updateTarget();
        emit({type: wantStill ? 'stillOn' : 'stillOff'});
      }
      if (state.still) curScale = 0;
      // 태풍의 비바람은 태풍이 선 쪽에서 날아온다(그리기용). 보통 바람은 5층마다 바뀐다.
      state.windDir = state.gale ? -state.gale.side : HBCore.windDirFor(fl);
      state.windDiff = HBCore.windDiffFor(fl);
    }

    function launch(fromCarry) {
      applyClimate();
      var fl = state.floors + 1;

      if (!fromCarry && !stageDef && !state.still && spNext !== 'steel' && state.stackNext < 2 && activeBird && state.zone && isBirdFloor(fl)) {
        var bMin = (typeof activeBird.min === 'number') ? activeBird.min : 7;
        var bMax = (typeof activeBird.max === 'number') ? activeBird.max : 10;
        var bRng = HBCore.rng(seed, HBCore.STREAM.BIRD, fl);
        var bRatio = bMin + (bMax - bMin) * bRng();
        carryRatio = bRatio;
        carryUntilTick = state.tick + BIRD_CARRY_TICKS;
        state.phase = 'carry';
        state.fly = null;
        if (!state.bird) {
          state.bird = {phase: 'carry', ratio: bRatio};
        } else {
          state.bird.phase = 'carry';
          state.bird.ratio = bRatio;
        }
        if (state.scientist) state.scientist.on = false;
        emit({type: 'birdCarry', ratio: bRatio});
        return;
      }

      if (!fromCarry && preAstro(fl)) return;

      state.phase = 'fly';
      // 5단 블록이 먼저 나오고, 기다리던 특수블록은 그다음 판으로 미룬다
      var stack = (!fromCarry && state.stackNext > 1) ? state.stackNext : 1;
      var flySp = stack > 1 ? null : spNext;
      if (stack > 1) state.stackNext = 0;
      else spNext = null;
      steelFly = flySp === 'steel';
      var high = fromCarry ? carryRatio : 1;
      if (state.bird) {
        state.bird.phase = 'idle';
        state.bird.ratio = high;
      }

      updateCatBeforeLaunch();
      maybeStartGolden();

      if (!stageDef && sciPending) {
        sciPending = false;
        state.scientist = {left: SCI_TURNS, half: 0, on: false};
        updateSciHalf();
        emit({type: 'sciIn'});
        emit({type: 'sciTurn', left: SCI_TURNS});
      } else if (state.scientist) {
        updateSciHalf();
      }

      if (state.fog && state.zone && !state.still) {
        var zSpan = state.zone.to - state.zone.from;
        state.fog.density = zSpan > 0 ? clamp((fl - state.zone.from) / zSpan, 0, 1) : 1;
        if (fl === state.zone.to) {
          fogLock = true;
          if (state.fog.phase === 'calm') {
            fogStartTick = state.tick;
            fogSkip = C.FOG_CALM_END;
            state.fog.phase = 'warn';
            emit({type: 'fogWarn'});
          }
        } else {
          fogLock = false;
        }
      }

      maybeCannonIn(fl);
      startTilt(fl);
      startGale(fl);

      var slow = hasItem('slow');
      var tSec = state.tick / TICK_HZ;
      flyBase = baseMoveSpeed(fl, slow) * (steelFly ? 1 : HBCore.rhythmMult(tSec, fl));
      var vx;
      if (state.floors === 0) {
        flyRawX = clamp((state.topX + state.topW / 2) - state.flyW / 2, 0, Math.max(0, WORLD_W - state.flyW));
        vx = flySpeedFor(1);
      } else {
        var fromLeft = (state.floors % 2 === 0);
        flyRawX = fromLeft ? 0 : Math.max(0, WORLD_W - state.flyW);
        vx = flySpeedFor(fromLeft ? 1 : -1);
      }
      var band = HBCore.blockBand(seed, fl);
      var base = HBCore.blockBase(band, !!flySp);
      state.fly = {x: 0, w: state.flyW, vx: vx, bounces: 0, wall: 0, slow: slow, high: high, sp: flySp, band: band, base: base, pts: base, burn: 0, stack: stack};
      planBolt(fl, fromCarry);
      planAstro(fl, fromCarry);
      state.fly.x = flyEff(tSec);
      updateSciOn();
      state.ice = null;
      state.goblin = null;
      if (activeIce && !state.still && !steelFly) {
        iceT = 0;
        iceFrom = state.fly.w;
        state.ice = {from: iceFrom, melting: false};
      }
      if (activeGoblin && !state.still && !steelFly && !fromCarry && state.floors > 0) {
        var gRng = HBCore.rng(seed, HBCore.STREAM.GOBLIN, fl);
        var gv = Math.max(1, Math.abs(vx));
        var gTc = state.target.x + state.target.w / 2;
        var gSc = flyRawX + state.fly.w / 2;
        var gHalf = Math.min(Math.abs(gTc - gSc), Math.abs(gTc - (WORLD_W - gSc))) / gv * TICK_HZ;
        // 바뀐 뒤 보고 놓을 시간(0.3초)이 없을 만큼 빠르면, 가운데를 한 번 지나 벽에 다녀오는 동안 바꾼다
        var gPast = 0;
        var gReact = C.GOBLIN_REACT_TICKS;
        if (gHalf < C.GOBLIN_MIN_TICKS + gReact) {
          gReact = C.GOBLIN_REACT_FAST;
          gPast = Math.abs(gTc - gSc) / gv * TICK_HZ;
          gHalf = 2 * Math.min(gTc - state.fly.w / 2, WORLD_W - state.fly.w / 2 - gTc) / gv * TICK_HZ;
        }
        if (gHalf >= C.GOBLIN_MIN_TICKS + gReact) {
          goblinT = 0;
          goblinAt = Math.round(gPast + Math.max(C.GOBLIN_MIN_TICKS, Math.min(gHalf * (C.GOBLIN_MIN + C.GOBLIN_SPAN * gRng()), gHalf - gReact)));
          state.goblin = {done: false, left: goblinAt, total: goblinAt, x: clamp(WORLD_W - state.fly.w - state.fly.x, 0, WORLD_W)};
          emit({type: 'goblinWarn'});
        }
      }
      emit({type: 'launch', floor: fl, climate: state.climate.slice()});
      if (flySp) emit({type: 'special', id: flySp, floor: fl});
      if (stack > 1) emit({type: 'stackReady', n: stack, floor: fl});
    }

    /* ---------- 녹는 얼음·도깨비 (M1f) ---------- */
    function stepIce() {
      if (!state.ice) return;
      iceT += 1;
      if (iceT <= C.ICE_GRACE_TICKS) return;
      var minW = Math.min(iceFrom, Math.max(C.ICE_MIN_W, iceFrom * C.ICE_MIN_RATIO));
      var nw = Math.max(minW, state.fly.w - iceFrom * C.ICE_RATE * DT);
      if (nw < state.fly.w) {
        flyRawX = clamp(flyRawX + (state.fly.w - nw) / 2, 0, Math.max(0, WORLD_W - nw));
        state.fly.w = nw;
        state.flyW = nw;
        if (!state.ice.melting) {
          state.ice.melting = true;
          emit({type: 'iceMelt'});
        }
      }
    }

    function stepGoblin() {
      if (!state.goblin || state.goblin.done) return;
      goblinT += 1;
      var span = Math.max(0, WORLD_W - state.fly.w);
      state.goblin.left = Math.max(0, goblinAt - goblinT);
      if (goblinT >= goblinAt) {
        var fromX = state.fly.x;
        flyRawX = clamp(span - flyRawX, 0, span);
        state.fly.vx = flySpeedFor(state.fly.vx > 0 ? -1 : 1);
        state.fly.x = flyEff(state.tick / TICK_HZ);
        state.goblin.done = true;
        emit({type: 'goblinSwap', from: fromX, to: state.fly.x, w: state.fly.w});
      } else {
        state.goblin.x = clamp(span - state.fly.x, 0, span);
      }
    }

    function burnFlying(side) {
      var w0 = state.fly.w;
      var nw = HBCore.burnOnce(w0);
      var atMin = !(nw < w0 - 0.01);
      if (!atMin) {
        state.fly.w = nw;
        state.flyW = nw;
        flyRawX = side < 0 ? 0 : Math.max(0, WORLD_W - nw);
      }
      state.fly.burn |= side < 0 ? 1 : 2;
      state.fly.pts = HBCore.blockLose(state.fly.base, state.fly.pts, C.PTS_FIRE);
      emit({type: 'burn', side: side, w: state.fly.w, atMin: atMin, flying: true});
    }

    function onFlyBounce(side) {
      state.fly.bounces += 1;
      // 왼쪽·오른쪽 벽에 처음 한 번씩 닿는 것은 봐준다. 같은 벽에 다시 닿을 때부터 점수가 준다
      var wallBit = side < 0 ? 1 : 2;
      if (!steelFly && (state.fly.wall & wallBit)) state.fly.pts = HBCore.blockLose(state.fly.base, state.fly.pts, C.PTS_WALL);
      state.fly.wall |= wallBit;
      var dir = state.fly.vx > 0 ? 1 : -1;
      state.fly.vx = flySpeedFor(dir);
      emit({type: 'bounce', side: side, bounces: state.fly.bounces});
      if (state.phase === 'fly' && hasCl('fire') && !state.still && !steelFly) {
        if (!useGuard('fireglove')) burnFlying(side);
      }
    }

    function forcePerfect(tx, prevW, fw) {
      var g = Math.max(0, Math.min(C.GROW, C.MAX_W - fw));
      var nw = fw + g;
      var nx = clamp(tx + prevW / 2 - nw / 2, 0, Math.max(0, WORLD_W - nw));
      return {hit: true, perfect: true, reason: null, x: nx, w: nw, cut: null, dc: 0, kept: nw, width: nw, cx: nx + nw / 2};
    }

    function addFieldItem(item, golden) {
      var uid = ++uidSeq;
      var rp = HBCore.rng(seed, HBCore.STREAM.POS, uid);
      var bx = POS_MIN + rp() * POS_SPAN;
      for (var tryN = 0; tryN < POS_RETRIES; tryN++) {
        var okPos = true;
        for (var i = 0; i < state.field.length; i++) {
          if (Math.abs(state.field[i].baseX - bx) < POS_GAP) {
            okPos = false;
            break;
          }
        }
        if (okPos) break;
        bx = POS_MIN + rp() * POS_SPAN;
      }
      var ttl = golden
        ? ITEM_GOLD_TTL_MIN + Math.floor(ITEM_GOLD_TTL_SPAN * rp())
        : ITEM_TTL_MIN + Math.floor(ITEM_TTL_SPAN * rp());
      if (item.id === 'bonus20') ttl = Math.round(ttl * C.BIG_TTL);   // 큰 상자는 절반 시간만 보인다
      else if (item.id === 'bomb') ttl = Math.round(ttl * C.BOMB_TTL);   // 폭탄이 하늘을 오래 막지 않게
      skyLast = item.id;
      var entry = {
        uid: uid,
        id: item.id,
        golden: !!golden,
        baseX: bx,
        path: [rp(), rp(), rp(), rp()],
        bornTick: state.tick,
        dieTick: state.tick + ttl
      };
      state.field.push(entry);
      emit({type: 'itemSpawn', uid: uid, id: item.id, golden: !!golden});
      return entry;
    }

    /* ---------- 하늘 차례: 한 번에 하나만 떨어진다 ---------- */
    function skyClear() { return !state.field.length && state.tick >= skyFreeAt; }

    // 꼭 줄 것(상자·이어하기권·미션 아이템)은 하늘이 빌 때까지 줄을 세운다. first면 맨 앞
    function dropItem(item, golden, first) {
      if (!item) return;
      if (skyClear() && !skyWait.length) {
        addFieldItem(item, golden);
        return;
      }
      if (first) skyWait.unshift({item: item, golden: golden});
      else if (stageDef || skyWait.length < C.SKY_WAIT) skyWait.push({item: item, golden: golden});
    }

    // 직전에 떨어졌거나 이미 들고 있는 종류
    function skyRepeat(id) {
      if (id === skyLast) return true;
      for (var i = 0; i < state.inv.length; i++) { if (state.inv[i] && state.inv[i].id === id) return true; }
      return false;
    }

    function stepSky() {
      if (state.phase === 'over' || !skyClear()) return;
      if (skyWait.length) {
        var q = skyWait.shift();
        addFieldItem(q.item, q.golden);
        return;
      }
      if (stageDef || state.floors < nextItemAt) return;
      var fl = state.floors, sn = spawnSeq++;
      nextItemAt = fl + HBCore.spawnInterval(HBCore.rng(seed, HBCore.STREAM.INTERVAL, sn), fl);
      // 폭탄은 이어서 나오지 않고, 저절로 쌓이는 동안에도 나오지 않는다
      if (skyLast !== 'bomb' && state.phase !== 'bonus' && HBCore.rng(seed, HBCore.STREAM.BOMB, sn)() < HBCore.levelRule(fl).bomb) {
        addFieldItem(HBCore.itemById('bomb'), false);
        return;
      }
      var r = HBCore.rng(seed, HBCore.STREAM.ITEM, sn), got = null;
      for (var n = 0; n <= C.SKY_REROLL; n++) {
        got = HBCore.rollSpawn(r, fl);
        got.item = filterEndlessItem(got.item, r);
        if (!skyRepeat(got.item.id)) break;
      }
      addFieldItem(got.item, got.golden);
    }

    function pickRare(r) {
      var pool = [];
      for (var i = 0; i < HBCore.ITEMS.length; i++) {
        if (HBCore.ITEMS[i].grade === 'rare') pool.push(HBCore.ITEMS[i]);
      }
      var idx = Math.floor(clamp(r(), 0, 0.9999) * pool.length);
      return pool[idx];
    }

    function spawnBonusItem(floor) {
      var r = HBCore.rng(seed, HBCore.STREAM.BONUS, floor);
      var item, golden;
      if (r() < 0.25) {
        item = HBCore.itemById('gold');
        golden = true;
      } else {
        item = pickRare(r);
        golden = false;
      }
      dropItem(item, golden);
    }

    function widenTop(newW) {
      var b = state.blocks.length ? state.blocks[state.blocks.length - 1] : null;
      var ow, nw, nx;
      if (b) {
        ow = b.w;
        nw = newW;
        nx = clamp(b.x + ow / 2 - nw / 2, 0, Math.max(0, WORLD_W - nw));
        if (snowAnim && snowAnim.blk === b) {
          var dx = nx - b.x;
          snowAnim.from += dx;
          snowAnim.to = clamp(snowAnim.to + dx, 0, Math.max(0, WORLD_W - nw));
        }
        b.x = nx;
        b.w = nw;
        state.topX = nx;
        state.topW = nw;
        state.flyW = nw;
        updateTarget();
      } else {
        ow = state.flyW;
        nw = newW;
        state.flyW = nw;
      }
      if (state.fly) {
        var fw0 = state.fly.w;
        state.fly.w = nw;
        state.flyW = nw;
        flyRawX = clamp(flyRawX - (nw - fw0) / 2, 0, Math.max(0, WORLD_W - nw));
        state.fly.x = flyEff(state.tick / TICK_HZ);
      }
      return nw;
    }

    function applyExpand() {
      var b = state.blocks.length ? state.blocks[state.blocks.length - 1] : null;
      var ow = b ? b.w : state.flyW;
      var nw = Math.min(HBCore.expandWidth(ow), WORLD_W, Math.max(ow, EXPAND_CAP));
      widenTop(nw);
    }

    function applyRest(gain) {
      var b = state.blocks.length ? state.blocks[state.blocks.length - 1] : null;
      var ow = b ? b.w : state.flyW;
      var cap = Math.max(ow, C.BASE_W);
      var nw = Math.min(ow + gain, WORLD_W, cap);
      widenTop(nw);
      var actualGain = Math.round((nw - ow) * 1000) / 1000;
      emit({type: 'rest', gain: actualGain, w: nw});
    }

    function zoneRest(E) {
      if (state.zone && state.zone.chaos && E.chaos && E.chaos.rest > 0) {
        var deep = state.zone.index - (E.fixed.length + tierLen(E) + 1);
        return Math.max(E.chaos.restMin || 0, E.chaos.rest - deep * (E.chaos.restStep || 0));
      }
      return (state.zone && E.restHigh > 0 && state.zone.index >= E.restHighFrom) ? E.restHigh : E.rest;
    }

    function maybeRefill() {
      if (stageDef) return;
      if (RCFG.every <= 0 || state.floors <= 0 || state.floors % RCFG.every !== 0) return;
      if (refilledFloors[state.floors]) return;
      refilledFloors[state.floors] = true;
      var b = state.blocks.length ? state.blocks[state.blocks.length - 1] : null;
      var ow = b ? b.w : state.flyW;
      var fill = Math.max(Math.min(RCFG.min, RCFG.ratio), RCFG.ratio - Math.max(0, state.floors - RCFG.from) * RCFG.step);
      var nw = Math.min(ow + Math.max(0, C.BASE_W - ow) * fill, WORLD_W);
      widenTop(nw);
      var gain = Math.round((nw - ow) * 1000) / 1000;
      emit({type: 'refill', floor: state.floors, from: ow, gain: gain, w: nw});
    }

    function acquireItem(id, uid) {
      var item = HBCore.itemById(id);
      if (!item) return false;
      if (item.id === 'gold') {
        state.score += C.GOLDEN_POINTS;
        state.coins += HBCore.coinFor('gold');
        state.runItems.push('gold');
        emit({type: 'itemPick', uid: uid, id: 'gold', slot: -1, mode: 'instant', replaced: null});
        return true;
      }
      if (item.id === 'expand') {
        applyExpand();
        state.runItems.push('expand');
        emit({type: 'itemPick', uid: uid, id: 'expand', slot: -1, mode: 'instant', replaced: null});
        return true;
      }
      if (item.id === 'ticket') {
        state.tickets += 1;
        state.runItems.push('ticket');
        emit({type: 'itemPick', uid: uid, id: 'ticket', slot: -1, mode: 'instant', replaced: null});
        return true;
      }
      if (item.id === 'bonus' || item.id === 'bonus20') {
        state.runItems.push(item.id);
        if (!stageDef) queueBonus('item', item.id === 'bonus20' ? BIG.floors : BCFG.floors);
        emit({type: 'itemPick', uid: uid, id: item.id, slot: -1, mode: 'instant', replaced: null});
        return true;
      }
      if (item.id === 'medic') {
        state.runItems.push('medic');
        emit({type: 'itemPick', uid: uid, id: 'medic', slot: -1, mode: 'instant', replaced: null});
        applyMedic(uid);
        return true;
      }
      if (item.id === 'five') {
        state.runItems.push('five');
        state.stackNext = C.STACK_FLOORS;
        emit({type: 'itemPick', uid: uid, id: 'five', slot: -1, mode: 'instant', replaced: null});
        return true;
      }
      if (item.id === 'bomb') {
        emit({type: 'itemPick', uid: uid, id: 'bomb', slot: -1, mode: 'instant', replaced: null});
        hitBomb();
        return true;
      }
      var k = findInv(item.id);
      var slotIdx, mode, replaced = null;
      if (k >= 0) {
        state.inv[k].dur += item.dur;
        state.inv[k].age = ++ageSeq;
        slotIdx = k;
        mode = 'charge';
      } else if (state.inv.length < C.SLOT_CAP) {
        state.inv.push({id: item.id, dur: item.dur, age: ++ageSeq});
        slotIdx = state.inv.length - 1;
        mode = 'new';
      } else {
        slotIdx = oldestIdx();
        replaced = state.inv[slotIdx].id;
        state.inv[slotIdx] = {id: item.id, dur: item.dur, age: ++ageSeq};
        mode = 'replace';
      }
      state.runItems.push(item.id);
      emit({type: 'itemPick', uid: uid, id: item.id, slot: slotIdx, mode: mode, replaced: replaced});
      return true;
    }

    // 보너스 타임을 예약한다. 이미 잡혀 있으면 더 큰 쪽을 남긴다
    function queueBonus(reason, floors) {
      if (bonusPendingReason && bonusPendingFloors >= floors) return;
      bonusPendingReason = reason;
      bonusPendingFloors = floors;
      updateBonusState();
    }

    function startBonus(reason) {
      state.phase = 'bonus';
      bonusTotal = bonusPendingFloors || BCFG.floors;
      bonusGap = bonusTotal >= BIG.floors ? BIG.gap : BCFG.gap;
      bonusPendingReason = null;
      bonusPendingFloors = 0;
      bonuses += 1;
      bonusDoneFloors = 0;
      bonusPoints = 0;
      bonusNextTick = state.tick + BCFG.intro;
      bonusEndTick = bonusTotal > 0 ? 0 : (state.tick + BCFG.outro);
      state.bonus = {left: bonusTotal, total: bonusTotal, reason: reason};
      if (bonusTotal < BIG.floors) {
        var bRng = HBCore.rng(seed, HBCore.STREAM.BIGBOX, state.floors);
        if (bRng() < BIG.chance) bigAt.push(state.floors + bonusTotal + BIG.lag + Math.floor(BIG.span * bRng()));
      }

      if (state.gust && state.gust.phase !== 'calm') emit({type: 'gustOff'});
      if (state.fog && state.fog.phase !== 'calm') emit({type: 'fogOff'});
      state.gust = null;
      activeGust = null;
      state.fog = null;
      fogLock = false;
      state.cat = null;
      state.cannon = null;
      activeCannon = null;
      cannonPend = null;
      cannonVisit = null;
      state.sp.luck = 0;
      luckAt = 0;
      steelFly = false;
      state.bird = null;
      activeBird = null;
      activeIce = false;
      activeGoblin = false;
      activeBolt = false;
      activeAstro = false;
      boltAt = [];
      state.shock = null;
      state.astro = null;
      state.quake = null;
      state.ice = null;
      state.goblin = null;
      activePlan = null;
      state.climate = ['none'];
      state.gale = null;
      snowPend = null;
      snowAnim = null;
      state.fly = null;
      if (state.scientist) state.scientist.on = false;
      updateTarget();
      forceReapplyZone = true;
      updateBonusState();

      emit({type: 'bonusStart', reason: reason, total: bonusTotal});
    }

    // 층 하나를 지날 때의 보상: 층 배지, 구간 통과와 쉼터, 정해진 층마다 채우기. 더한 점수를 돌려준다
    function floorRewards() {
      var got = 0;
      var badge = HBCore.floorBadgeBonus(state.floors);
      if (badge > 0) {
        state.score += badge;
        got += badge;
        emit({type: 'badge', floor: state.floors, points: badge});
      }
      if (state.zone && state.floors === state.zone.to) {
        var zpPts = HBCore.stageClearPoints(state.combo);
        var zpCoins = HBCore.coinFor('stage');
        state.score += zpPts;
        got += zpPts;
        state.coins += zpCoins;
        emit({type: 'zoneClear', index: state.zone.index, points: zpPts, coins: zpCoins});
        var E = endlessCfg();
        if (E && E.rest > 0) applyRest(zoneRest(E) * (1 + initPerks.w * C.PERK_REST));
      }
      maybeRefill();
      return got;
    }

    // 한꺼번에 여러 층을 오를 때 지나는 구간을 따라간다(장애물은 다음 판이 나올 때 적용한다)
    function followZone() {
      var curZ = zoneFor(seed, state.floors);
      if (state.zone && curZ.index === state.zone.index) return;
      state.zone = curZ;
      state.stage.index = curZ.index + 1;
      state.stage.name = curZ.name;
      state.stage.from = curZ.from;
      state.stage.to = curZ.to;
      forceReapplyZone = true;
    }

    // 정해진 층을 지날 때 주는 선물. 보통 아이템과 폭탄은 stepSky가 높이별 균형표(HBCore.LEVELS)에 따라 떨어뜨린다
    function floorSpawns() {
      var fl = state.floors;
      if (HBCore.isStageBonusFloor(fl)) {
        bonusPend.push({atTick: state.tick + BONUS_DELAY_TICKS, floor: fl});
      }
    }

    function stepBonus() {
      if (bonusDoneFloors < bonusTotal) {
        if (state.tick < bonusNextTick) return;
        bonusDoneFloors += 1;
        var n = bonusDoneFloors;
        var prevX = state.topX;
        var prevW = state.topW;
        var nw = Math.max(prevW, Math.min(prevW + BCFG.grow, C.MAX_W));
        var nx = clamp(prevX + prevW / 2 - nw / 2, 0, Math.max(0, WORLD_W - nw));
        var band = palIdx(state.floors);

        state.floors += 1;
        if (nextBonusFloor > 0 && state.floors >= nextBonusFloor) {
          while (state.floors >= nextBonusFloor) {
            nextBonusFloor += BCFG.everyFloor;
          }
        }

        var add = HBCore.floorPoints(true, 5);
        state.score += add;
        bonusPoints += add;
        state.coins += HBCore.coinFor('floor');

        var blk = {x: nx, w: nw, band: band, pts: add};
        state.blocks.push(blk);
        state.topX = nx;
        state.topW = nw;
        state.flyW = nw;
        state.target.x = nx;
        state.target.w = nw;
        state.bonus.left = bonusTotal - bonusDoneFloors;

        checkLandmark();
        emit({type: 'bonusLand', x: nx, w: nw, floor: state.floors, n: n, add: add});

        followZone();
        bonusPoints += floorRewards();

        hash = mixHash(hash, state.floors);
        hash = mixHash(hash, Math.round(blk.x * 1000) | 0);
        hash = mixHash(hash, Math.round(blk.w * 1000) | 0);
        hash = mixHash(hash, state.score);

        floorSpawns();

        if (bonusDoneFloors < bonusTotal) {
          bonusNextTick = state.tick + bonusGap;
        } else {
          bonusEndTick = state.tick + BCFG.outro;
        }
        return;
      }

      if (state.tick >= bonusEndTick) {
        state.bonus = null;
        bonusStreak = 0;
        rescueStreak = 0;
        bonusCooldownUntil = state.floors + BCFG.cooldown;
        if (bonusTotal >= BIG.floors) bigCooldownUntil = state.floors + BIG.cooldown;
        updateBonusState();
        emit({type: 'bonusEnd', floors: bonusDoneFloors, points: bonusPoints});
        if (bonusPendingReason) {      // 보너스 중에 상자를 또 잡았다: 바로 이어진다
          startBonus(bonusPendingReason);
          return;
        }
        launch(false);
        updateBonusState();
      }
    }

    function step() {
      if (state.phase === 'over') return;
      state.tick += 1;
      var tSec = state.tick / TICK_HZ;

      // 0. 30초마다 돕는 손길 추첨 (무한 쌓기만)
      if (!stageDef) {
        supT += 1;
        if (supT >= SUPPORT_TICKS) {
          supT = 0;
          var sIdx = supportRollIdx++;
          var sRng = HBCore.rng(seed, HBCore.STREAM.SUPPORT, sIdx);
          var gotSci = sRng() < SCI_PROBS[supS];
          var gotBon = sRng() < BON_PROBS[supB];
          supS = gotSci ? 0 : (supS < SCI_PROBS.length - 1 ? supS + 1 : SCI_PROBS.length - 1);
          supB = gotBon ? 0 : (supB < BON_PROBS.length - 1 ? supB + 1 : BON_PROBS.length - 1);
          emit({type: 'supportRoll', sci: gotSci, bonus: gotBon});
          if (gotSci) {
            if (state.scientist) {
              state.scientist.left = SCI_TURNS;
              emit({type: 'sciTurn', left: SCI_TURNS});
            } else {
              sciPending = true;
            }
          }
          if (gotBon) {
            var bonItem = HBCore.itemById('bonus');
            dropItem(bonItem, true);
          }
        }
      }

      if (!stageDef) stepSpecialRoll();

      // 보너스 중 황금 시간 종료 시각 유예
      if (state.phase === 'bonus' && state.golden) {
        state.golden.until += 1;
        goldenCooldownUntil += 1;
      }

      // ① 바람 흔들림 보간 및 돌풍·안개·황금 시간 갱신
      var wt = (hasCl('wind') && !state.gale && !steelFly) ? HBCore.windOffset(state.topW, tSec) * curScale : 0;
      windBase += (wt - windBase) * WIND_SMOOTH;
      stepAstro();
      stepQuake();
      state.windCur = windBase + quakeOff;
      updateGust();
      updateFog();
      updateGoldenTick();

      // ② 판 이동과 벽 반사 (+ 화염벽 + 과학자 감속)
      if (state.phase === 'fly' && state.fly && !stepBolt()) {
        var moveDt = DT;
        if (state.scientist) {
          updateSciOn();
          if (state.scientist.on) moveDt = DT * SCI_SPEED_MULT;
        }
        stepTilt();
        stepGale();
        moveDt *= driftMult();
        var adv = HBCore.advanceFly(flyRawX, state.fly.vx, moveDt, state.fly.w, WORLD_W);
        flyRawX = adv.x;
        state.fly.vx = adv.vx;
        if (adv.bounces > 0) {
          for (var bi = 0; bi < adv.bounces; bi++) {
            onFlyBounce(adv.sides[bi]);
          }
        }
        stepIce();
        state.fly.x = flyEff(tSec);
        stepGoblin();
        if (state.scientist) updateSciOn();
      } else if (state.scientist) {
        state.scientist.on = false;
      }

      // ③ 눈 미끄러짐 및 대포 명중
      if (snowPend && !snowAnim && state.tick >= snowPend.atTick) {
        var sp = snowPend;
        snowPend = null;
        if (state.blocks.length && state.blocks[state.blocks.length - 1] === sp.blk) {
          if (!useGuard('antislip')) {
            var sb = sp.blk;
            var fromX = sb.x;
            var maxX = Math.max(0, WORLD_W - sb.w);
            var sDir = sp.dir;
            var to = clamp(fromX + HBCore.snowSlip(sb.w, sDir, sp.ratio), 0, maxX);
            if (Math.abs(to - fromX) < sb.w * 0.10 - 1e-9) {
              var oppDir = -sDir;
              var oppTo = clamp(fromX + HBCore.snowSlip(sb.w, oppDir, sp.ratio), 0, maxX);
              if (Math.abs(oppTo - fromX) > Math.abs(to - fromX)) {
                sDir = oppDir;
                to = oppTo;
              }
            }
            var actualSlipRatio = sb.w > 0 ? Math.abs(to - fromX) / sb.w : 0;
            snowAnim = {blk: sb, from: fromX, to: to, startTick: state.tick, dur: SNOW_DUR_TICKS};
            emit({type: 'snowStart', from: fromX, to: to, ratio: actualSlipRatio, dir: sDir});
          }
        }
      }
      if (snowAnim) {
        if (!state.blocks.length || state.blocks[state.blocks.length - 1] !== snowAnim.blk) {
          snowAnim = null;
        } else {
          var k = (state.tick - snowAnim.startTick) / snowAnim.dur;
          if (k > 1) k = 1;
          var omk = 1 - k;
          var ease = 1 - omk * omk * omk;
          snowAnim.blk.x = snowAnim.from + (snowAnim.to - snowAnim.from) * ease;
          state.topX = snowAnim.blk.x;
          updateTarget();
          if (k >= 1) snowAnim = null;
        }
      }

      stepCannon();
      if (cannonPend && state.tick >= cannonPend.atTick) hitCannon();

      // ④ 보너스 타임·새 운반·대기 종료 시 다음 판
      if (state.phase === 'bonus') {
        stepBonus();
      } else if (state.phase === 'carry') {
        if (state.tick >= carryUntilTick) {
          launch(true);
        }
      } else if (state.phase === 'wait' && state.tick >= waitUntilTick) {
        if (bonusPendingReason) {
          if (!snowPend && !snowAnim) {
            startBonus(bonusPendingReason);
          }
        } else {
          launch(false);
        }
      }

      // ⑤ 하늘 아이템 만료
      var fi = 0;
      while (fi < state.field.length) {
        if (state.tick >= state.field[fi].dieTick) {
          var expired = state.field.splice(fi, 1)[0];
          skyFreeAt = state.tick + C.SKY_GAP;
          emit({type: 'itemMiss', uid: expired.uid, id: expired.id});
        } else {
          fi += 1;
        }
      }

      // ⑥ 예약된 보너스 아이템
      var bp = 0;
      while (bp < bonusPend.length) {
        if (state.tick >= bonusPend[bp].atTick) {
          var bItem = bonusPend.splice(bp, 1)[0];
          if (state.phase !== 'over') spawnBonusItem(bItem.floor);
        } else {
          bp += 1;
        }
      }
      stepSky();
    }

    function advanceTo(targetTick) {
      var t = Math.floor(targetTick);
      while (state.tick < t && state.phase !== 'over') {
        step();
      }
    }

    function tap() {
      if (state.phase !== 'fly' || !state.fly) return false;
      inputs.push([state.tick, 't']);

      var px = state.fly.x;
      var fw = state.fly.w;
      var flyHigh = (state.fly.high > 1) ? state.fly.high : 1;
      var fallTicks = (flyHigh > 1) ? Math.round(flyHigh * 24 / 980 * 240) : 0;
      var tgX = state.target.x + state.windCur;
      var prevTopW = state.target.w;
      var fl = state.floors + 1;
      var fs = HBCore.fallSpeed(fl, {climates: state.climate});
      var band = state.fly.band;
      var basePts = state.fly.base;
      var pts = state.fly.pts;
      var burnt = state.fly.burn;
      var bounces = state.fly.bounces;
      var wasSlow = !!state.fly.slow;
      var isGolden = !!state.golden;
      var wasStill = !!state.still;
      var isHot = hasItem('combo3');
      var stackN = state.fly.stack > 1 ? state.fly.stack : 1;
      // 큰 새가 높이 올려놓은 판을 맞추면 세 배
      var gMult = (isGolden ? C.GOLDEN_SCORE_MULT : 1) * (isHot ? C.COMBO3_MULT : 1) * (flyHigh > 1 ? C.BIRD_MULT : 1);

      // 자석블록: 100% → 75% → 50% 확률로 어디에 놓아도 제자리로 당긴다
      var landSp = state.fly.sp || null;
      var wasSteel = steelFly;
      steelFly = false;
      var pulled = false;
      if (state.sp.mag > 0) {
        var mk = C.MAGNET_PROBS.length - state.sp.mag;
        var mp = C.MAGNET_PROBS[mk];
        pulled = mp >= 1 || HBCore.rng(seed, HBCore.STREAM.MAGNET, fl)() < mp;
        state.sp.mag -= 1;
        emit({type: 'magPull', n: mk + 1, ok: pulled, left: state.sp.mag, from: px, w: fw});
      }

      // 자석 > 정밀 안경 우선
      var baseTol = HBCore.perfectTolFor(fl);
      var tol = baseTol;
      if (!pulled && !hasItem('magnet')) {
        var leftP = useItem('precision');
        if (leftP >= 0) {
          emit({type: 'itemUse', id: 'precision', left: leftP});
          tol = HBCore.precisionTol(baseTol);
        }
      }

      var res = HBCore.resolve(tgX, prevTopW, px, fw, WORLD_W, tol);
      if (pulled) res = forcePerfect(tgX, prevTopW, fw);
      // 벽 때문에 가운데를 맞출 수 없는 넓은 판은 벽에 붙었을 때를 정위치로 본다
      if (!stageDef && res.hit && !res.perfect) {
        var tc = tgX + prevTopW / 2;
        var rc = clamp(tc, fw / 2, WORLD_W - fw / 2);
        if (rc !== tc && Math.abs(px + fw / 2 - rc) <= tol) res = forcePerfect(tgX, prevTopW, fw);
      }
      if (!res.perfect) {
        var leftM = useItem('magnet');
        if (leftM >= 0) {
          emit({type: 'itemUse', id: 'magnet', left: leftM});
          res = forcePerfect(tgX, prevTopW, fw);
        }
      }

      state.fly = null;
      state.ice = null;
      state.goblin = null;
      state.shock = null;
      boltAt = [];
      boltMore = false;

      if (!res.hit) {
        if (stackN > 1) state.stackNext = stackN;
        if (state.scientist) state.scientist.on = false;
        var leftR = useItem('revive');
        if (leftR >= 0) {
          emit({type: 'itemUse', id: 'revive', left: leftR});
          emit({type: 'revive'});
          if (landSp) spNext = landSp;
          state.phase = 'wait';
          waitUntilTick = state.tick + REVIVE_WAIT_TICKS;
          return true;
        }
        if (state.combo > 0) {
          var leftS = useItem('seal');
          if (leftS >= 0) {
            carryOut = state.combo;
            emit({type: 'itemUse', id: 'seal', left: leftS});
          }
        }
        if (landSp) spNext = landSp;
        state.phase = 'over';
        state.cause = res.reason;
        state.field = [];
        bonusPend = [];
        cannonPend = null;
        bonusPendingReason = null;
        bonusPendingFloors = 0;
        updateBonusState();
        var overEv = {type: 'over', cause: res.reason};
        if (flyHigh > 1) overEv.high = flyHigh;
        emit(overEv);
        return true;
      }

      // 황금 시간: 걸치면 잘리지 않고 놓은 위치·폭 유지 (PERFECT 판정은 그대로)
      if (isGolden && !res.perfect) {
        res.x = px;
        res.w = fw;
        res.width = fw;
        res.cut = null;
      }

      // 보호막: 3턴 동안 양옆이 깎이지 않는다 (황금 시간엔 턴을 아낀다)
      if (!isGolden && hasItem('shield')) {
        var saved = !res.perfect && !!res.cut;
        if (!res.perfect) {
          res.x = px;
          res.w = fw;
          res.width = fw;
          res.cut = null;
        }
        emit({type: 'itemUse', id: 'shield', left: Math.max(0, useItem('shield')), saved: saved});
      }

      // 목공 풀: 황금 시간이 아닐 때 잘릴 자리를 붙여 폭을 지킨다
      if (!isGolden && !res.perfect && res.cut) {
        var leftG = useItem('glue');
        if (leftG >= 0) {
          res.x = px;
          res.w = fw;
          res.width = fw;
          res.cut = null;
          emit({type: 'itemUse', id: 'glue', left: leftG});
        }
      }

      // 착지 성공
      var rawErr = (px + fw / 2) - (tgX + prevTopW / 2);
      var err1 = Math.round(rawErr * 10) / 10;
      if (err1 === 0) err1 = 0;
      state.landErr.push(err1);

      if (res.perfect) {
        state.combo += 1;
        state.perfects += 1;
      } else {
        state.combo = 0;
      }
      if (state.combo > state.bestCombo) state.bestCombo = state.combo;
      if (bounces === 0) state.contacts += 1;

      state.floors += 1;

      // 점수 순서 1: 착지 점수
      var fullPts = pts;
      if (!res.perfect && res.cut) pts = Math.max(1, Math.round(pts * clamp(res.w / fw, 0, 1)));
      var add = HBCore.landPoints(pts, res.perfect, state.combo) * gMult;
      state.score += add;
      state.coins += HBCore.coinFor('floor') + (res.perfect ? HBCore.coinFor('perfect') : 0)
        + (isGolden ? C.GOLDEN_COIN_BONUS : 0);

      var lx = res.x - state.windCur;
      var blk = {x: lx, w: res.w, band: band, pts: pts};
      if (burnt) blk.burn = burnt;
      if (landSp) blk.sp = landSp;
      state.blocks.push(blk);
      state.topX = lx;
      state.topW = res.w;
      state.flyW = res.w;
      snowPend = null;
      snowAnim = null;

      var cutEvt = res.cut ? {x: res.cut.x - state.windCur, w: res.cut.w, side: res.cut.side} : null;
      var landEv = {
        type: 'land', x: lx, w: res.w, perfect: res.perfect, cut: cutEvt,
        add: add, combo: state.combo, bounces: bounces, floor: state.floors, band: band,
        pts: pts, base: basePts, lost: fullPts - pts, burn: burnt
      };
      if (landSp) landEv.sp = landSp;
      if (pulled) landEv.pulled = true;
      if (flyHigh > 1) {
        landEv.high = flyHigh;
        landEv.fall = fallTicks;
        landEv.mult = C.BIRD_MULT;
      }
      if (stackN > 1) landEv.stack = stackN;
      emit(landEv);
      endAstro();
      checkLandmark();

      // 과학자 턴 소모 (보너스 중엔 타지 않고, 실패·부활 시엔 위에서 분기되어 줄지 않음)
      if (state.scientist) {
        state.scientist.on = false;
        state.scientist.left -= 1;
        if (state.scientist.left <= 0) {
          state.scientist = null;
          emit({type: 'sciOut'});
        } else {
          emit({type: 'sciTurn', left: state.scientist.left});
        }
      }

      // 점수 순서 2: 마일스톤
      var milestone = (res.perfect ? HBCore.milestoneBonus(state.combo) : 0) * gMult;
      if (milestone > 0) {
        state.score += milestone;
        emit({type: 'milestone', points: milestone});
      }

      // 점수 순서 3: 화염 벽 착지 (+ 눈 예약, 무한 모드 전용)
      if (!stageDef && !wasStill && !wasSteel && hasCl('fire') && HBCore.touchesWall(res.x, res.w, WORLD_W)) {
        if (!useGuard('fireglove')) {
          var bw0 = blk.w;
          var bnw = HBCore.burnOnce(bw0);
          var isLeft = res.x <= 0.5;
          var atMinL = !(bnw < bw0 - 0.01);
          if (!atMinL) {
            var bnx = (isLeft ? res.x + (bw0 - bnw) : res.x) - state.windCur;
            blk.x = bnx;
            blk.w = bnw;
            state.topX = bnx;
            state.topW = bnw;
            state.flyW = bnw;
          }
          blk.burn = (blk.burn || 0) | (isLeft ? 1 : 2);
          var hotPts = HBCore.blockLose(pts, pts, C.PTS_FIRE);
          var lostAdd = add - HBCore.landPoints(hotPts, res.perfect, state.combo) * gMult;
          blk.pts = hotPts;
          state.score -= lostAdd;
          emit({type: 'burn', side: isLeft ? -1 : 1, w: blk.w, atMin: atMinL, flying: false, pts: hotPts, lost: pts - hotPts});
        }
      }
      if (!stageDef && !wasStill && !wasSteel && stackN === 1 && hasCl('snow')) {
        var sRng = HBCore.rng(seed, HBCore.STREAM.SNOW, state.floors);
        var sDir = HBCore.snowDir(sRng);
        var sRatio = 0.10 + 0.10 * sRng();
        snowPend = {atTick: state.tick + SNOW_DELAY_TICKS, blk: blk, dir: sDir, ratio: sRatio};
      }

      // 다음 판 기준(설계도 포함) 갱신
      updateTarget();

      // 원터치: 벽에 안 닿으면 판 점수가 그대로다(따로 더하는 점수는 없다)
      if (bounces === 0) emit({type: 'contact', points: 0, rate: 1, bounces: 0});

      // 점수 순서 5: 아슬 착지
      var isNear = !res.perfect && HBCore.isNearMiss(res, prevTopW);
      if (isNear) {
        var np = HBCore.nearMissPoints(state.combo) * gMult;
        state.score += np;
        emit({type: 'near', points: np});
      }

      // 황금 시간 게이지 및 짐 갱신
      updateGauge(res.perfect, bounces === 0, isNear);
      updateCargoOnLand(res, isGolden, tgX, prevTopW, px, fw);

      // 감속 소모: launch 때 slow가 true였던 착지에서만 1 감소
      if (wasSlow) {
        var leftSl = useItem('slow');
        if (leftSl >= 0) {
          emit({type: 'itemUse', id: 'slow', left: leftSl});
        }
      }
      if (isHot) emit({type: 'itemUse', id: 'combo3', left: Math.max(0, useItem('combo3'))});
      if (wasStill) emit({type: 'itemUse', id: 'timestop', left: Math.max(0, useItem('timestop'))});

      // 점수 순서 6·7: 층 배지 및 구간 통과 / 쉼터
      if (!stageDef) {
        floorRewards();
      } else if (stageDef.rest) {
        for (var ri = 0; ri < stageDef.rest.length; ri++) {
          if (stageDef.rest[ri] === state.floors) {
            applyRest(C.STAGE_REST_GAIN);
            break;
          }
        }
      }

      // 5단 블록: 같은 판이 나머지 네 층을 채우고 층마다 같은 점수를 준다
      if (stackN > 1) {
        var stackAdd = 0;
        for (var sk = 1; sk < stackN; sk++) {
          state.floors += 1;
          state.score += add;
          stackAdd += add;
          state.coins += HBCore.coinFor('floor') + (res.perfect ? HBCore.coinFor('perfect') : 0);
          blk = {x: state.topX, w: state.topW, band: band, pts: pts};
          state.blocks.push(blk);
          checkLandmark();
          if (!stageDef) {
            followZone();
            floorRewards();
            floorSpawns();
          }
        }
        // 도중에 쉼터를 지나 넓어졌어도 한 덩어리는 다섯 장이 모두 같은 크기다
        for (var se = 1; se < stackN; se++) {
          var sb = state.blocks[state.blocks.length - 1 - se];
          if (!sb) break;
          sb.x = state.topX;
          sb.w = state.topW;
        }
        updateTarget();
        emit({type: 'stackLand', from: state.floors - stackN + 1, to: state.floors, n: stackN, add: stackAdd, x: state.topX, w: state.topW, perfect: res.perfect});
      }

      // 특수블록: 재생은 바로 위 판에, 행운은 뒤따르는 3턴에 듣는다
      if (state.sp.regen) regenTop();
      var luckHit = false;
      if (state.sp.luck > 0) {
        state.sp.luck -= 1;
        luckHit = luckAt > 0 && C.LUCKY_TURNS - state.sp.luck === luckAt;
        if (luckHit) state.sp.luck = 0;
        emit({type: 'luck', left: state.sp.luck, hit: luckHit});
      }
      landSpecial(landSp);

      // 착지 해시 갱신
      hash = mixHash(hash, state.floors);
      hash = mixHash(hash, Math.round(blk.x * 1000) | 0);
      hash = mixHash(hash, Math.round(blk.w * 1000) | 0);
      hash = mixHash(hash, state.score);

      // 스테이지 목표 판정
      if (checkStageGoal()) {
        return true;
      }

      // 보너스 타임 조건 판정 (무한 쌓기만)
      if (!stageDef) {
        var inCooldown = (state.floors - 1) < bonusCooldownUntil;
        if (inCooldown) {
          bonusStreak = 0;
          rescueStreak = 0;
        } else if (res.perfect) {
          bonusStreak += 1;
          if (rescueStreak > 0) {
            rescueStreak += 1;
          } else if (prevTopW <= BCFG.rescueW) {
            rescueStreak = 1;
          } else {
            rescueStreak = 0;
          }
        } else {
          rescueStreak = 0;
        }
        var hitEveryFloor = false;
        if (nextBonusFloor > 0 && state.floors >= nextBonusFloor) {
          hitEveryFloor = true;
          while (state.floors >= nextBonusFloor) {
            nextBonusFloor += BCFG.everyFloor;
          }
        }
        if (state.phase !== 'bonus' && !bonusPendingReason) {
          if (luckHit) {
            queueBonus('lucky', BCFG.floors);
          } else if (hitEveryFloor) {
            queueBonus('floor', BCFG.floors);
          } else if (!inCooldown) {
            if (BCFG.rescueN > 0 && rescueStreak >= BCFG.rescueN) {
              queueBonus('rescue', BCFG.floors);
            } else if (BCFG.combo > 0 && bonusStreak >= BCFG.combo) {
              queueBonus('combo', BCFG.floors);
            }
          }
        }
        // PERFECT를 7번 이으면(10단 보너스가 사이에 끼어도 이어진다) 20단 상자가 떨어진다
        state.bigStreak = res.perfect ? Math.min(BIG.combo, state.bigStreak + 1) : 0;
        if (state.bigStreak >= BIG.combo && state.floors >= bigCooldownUntil) {
          state.bigStreak = 0;
          bigCooldownUntil = state.floors + BIG.cooldown;
          dropItem(HBCore.itemById('bonus20'), true, true);
          emit({type: 'bigBox'});
        } else if (bigAt.length && state.floors >= bigAt[0] && state.floors >= bigCooldownUntil) {
          bigAt.shift();
          bigCooldownUntil = state.floors + BIG.cooldown;
          dropItem(HBCore.itemById('bonus20'), true, true);
        }
        updateBonusState();
      }

      // 대기 설정 및 대포가 머문 턴
      state.phase = 'wait';
      var baseWait = Math.round(0.088 * C.FALL_SPEED / fs * TICK_HZ);
      waitUntilTick = state.tick + baseWait + fallTicks;
      if (cannonVisit && !cannonVisit.done) {
        cannonVisit.turns += 1;
        maybeCannonOut();
      }

      // 하늘 아이템 등장 및 격스테이지 보너스 예약
      if (stageDef) {
        spawnStageItems();
      } else {
        floorSpawns();
        if (HBCore.rng(seed, HBCore.STREAM.TICKET, state.floors)() < HBCore.ticketChance(state.floors)) {
          dropItem(HBCore.itemById('ticket'), true);
        }
      }

      return true;
    }

    function pick(uid) {
      if (state.phase === 'over') return false;
      var idx = -1;
      for (var i = 0; i < state.field.length; i++) {
        if (state.field[i].uid === uid) {
          idx = i;
          break;
        }
      }
      if (idx < 0) return false;
      var fi = state.field.splice(idx, 1)[0];
      skyFreeAt = state.tick + C.SKY_GAP;
      inputs.push([state.tick, 'p', uid]);
      acquireItem(fi.id, uid);
      return true;
    }

    // 이어 쌓기: 무한 쌓기에서 떨어진 뒤 한 판에 세 번까지, 같은 자리에서 다시(값은 화면 쪽에서 정한다)
    function canContinue() {
      return !stageDef && state.phase === 'over' && state.continues < C.CONTINUE_MAX &&
        (state.cause === 'miss' || state.cause === 'thin');
    }

    function continueRun() {
      if (!canContinue()) return false;
      inputs.push([state.tick, 'c']);
      state.continues += 1;
      state.cause = null;
      carryOut = 0;
      state.phase = 'wait';
      waitUntilTick = state.tick + REVIVE_WAIT_TICKS;
      state.quake = null;
      state.astro = null;
      var minW = Math.max(state.topW, C.CONTINUE_MIN_W);
      widenTop(minW);
      updateBonusState();
      emit({type: 'continue', w: state.topW});
      return true;
    }

    function drainEvents() {
      var out = events;
      events = [];
      return out;
    }

    function result() {
      return {
        v: C.RULES_VERSION,
        seed: seed,
        carry: initCarry,
        stage: stageId,
        zone: state.zone ? state.zone.index : null,
        gauge: initGauge,
        gaugeOut: state.gauge,
        support: {t: initSupport.t, s: initSupport.s, b: initSupport.b, k: initSupport.k},
        supportOut: {t: supT, s: supS, b: supB, k: spCode()},
        bonuses: bonuses,
        assist: initAssist,
        ticks: state.tick,
        floors: state.floors,
        height: HBCore.heightOf(state.floors),
        specials: spLanded,
        score: state.score,
        coins: state.coins,
        bestCombo: state.bestCombo,
        perfects: state.perfects,
        cause: state.cause,
        cleared: cleared,
        stars: stars.slice(),
        goldens: goldens,
        parcels: state.cargo ? state.cargo.delivered : 0,
        width: state.topW,
        items: state.runItems.slice(),
        carryOut: carryOut,
        continues: state.continues,
        tickets: state.tickets,
        perks: {w: initPerks.w, g: initPerks.g},
        boosts: initBoosts.slice(),
        hash: hash
      };
    }

    function makeReplay() {
      var copy = [];
      for (var i = 0; i < inputs.length; i++) copy.push(inputs[i].slice());
      return {
        v: C.RULES_VERSION,
        seed: seed,
        carry: initCarry,
        stage: stageId,
        gauge: initGauge,
        support: {t: initSupport.t, s: initSupport.s, b: initSupport.b, k: initSupport.k},
        assist: initAssist,
        perks: {w: initPerks.w, g: initPerks.g},
        boosts: initBoosts.slice(),
        inputs: copy,
        endTick: state.tick
      };
    }

    // 시작 초기화 및 첫 판 출발
    // 다섯 번 실패한 미션의 도움: 부활권. 배달 미션은 떨어져서 지는 일이 드물어 짐 보호(initCargo)를 준다
    if (initAssist && !(stageDef && stageDef.cargo)) {
      state.inv.push({id: 'revive', dur: 1, age: ++ageSeq});
    }
    // 들고 시작하는 1회용 아이템
    for (var bi0 = 0; bi0 < initBoosts.length; bi0++) {
      var bDef = HBCore.itemById(initBoosts[bi0]);
      if (bDef.id === 'five') state.stackNext = C.STACK_FLOORS;
      else if (hasItem(bDef.id)) state.inv[findInv(bDef.id)].dur += bDef.dur;
      else state.inv.push({id: bDef.id, dur: bDef.dur, age: ++ageSeq});
    }
    initGoal();
    initCargo();
    initStageHazards();
    updateTarget();
    updateBonusState();
    launch(false);

    var api = {
      step: step,
      advanceTo: advanceTo,
      tap: tap,
      pick: pick,
      canContinue: canContinue,
      continueRun: continueRun,
      state: state,
      drainEvents: drainEvents,
      result: result,
      replay: makeReplay
    };

    /*DEBUG-BEGIN*/
    api.debugGive = function (id) {
      return acquireItem(id, 0);
    };
    api.debugSpawn = function (id) {
      if (state.phase === 'over') return null;
      var item = HBCore.itemById(id);
      if (!item) return null;
      return addFieldItem(item, item.grade === 'gold');
    };
    api.debugSpecial = function (id) {
      if (HBCore.specialById(id)) spNext = id;
      return spNext;
    };
    // 지금 구간의 방해를 바꾸고 다음 판부터 적용한다
    api.debugHazard = function (id, grade) {
      if (stageDef || !state.zone) return false;
      state.zone = {index: state.zone.index, name: id, hazards: [id], from: state.floors + 1, to: state.zone.to + 6, chaos: false};
      if (id === 'storm') state.zone.gale = {side: grade < 0 ? -1 : 1, grade: Math.min(2, Math.abs(grade || 0))};
      applyZoneHazards(state.zone);
      return true;
    };
    api.debugFloors = function (n) { state.floors = n; marks = HBCore.landmarksPassed(n); };
    /*DEBUG-END*/

    return api;
  }

  function replay(rep) {
    if (!rep || typeof rep !== 'object') return null;
    var C = HBCore.CFG;
    if (rep.v !== C.RULES_VERSION) return null;
    if (!rep.inputs || Object.prototype.toString.call(rep.inputs) !== '[object Array]') return null;
    if (typeof rep.endTick !== 'number' || rep.endTick < 0 || Math.floor(rep.endTick) !== rep.endTick) return null;

    var stId = null;
    if (rep.stage !== undefined && rep.stage !== null) {
      if (typeof rep.stage !== 'string') return null;
      if (typeof HBStages === 'undefined' || !HBStages || !HBStages.get(rep.stage)) return null;
      stId = rep.stage;
    }

    var gInit = 0;
    if (rep.gauge !== undefined && rep.gauge !== null) {
      if (typeof rep.gauge !== 'number' || isNaN(rep.gauge) || rep.gauge < 0 || rep.gauge > C.GAUGE_MAX) return null;
      gInit = rep.gauge;
    }

    var supInit = null;
    if (rep.support !== undefined && rep.support !== null) {
      if (typeof rep.support !== 'object' || Object.prototype.toString.call(rep.support) === '[object Array]') return null;
      if (!validInt(rep.support.t, 0, SUPPORT_TICKS - 1)) return null;
      if (!validInt(rep.support.s, 0, SCI_PROBS.length - 1)) return null;
      if (!validInt(rep.support.b, 0, BON_PROBS.length - 1)) return null;
      if (rep.support.k !== undefined && !validInt(rep.support.k, 0, SP_CODES - 1)) return null;
      supInit = {t: rep.support.t, s: rep.support.s, b: rep.support.b, k: rep.support.k || 0};
    }

    var boosts = [];
    if (rep.boosts !== undefined && rep.boosts !== null) {
      if (Object.prototype.toString.call(rep.boosts) !== '[object Array]' || rep.boosts.length > C.SLOT_CAP) return null;
      for (var bx = 0; bx < rep.boosts.length; bx++) { if (!HBCore.isBoost(rep.boosts[bx])) return null; }
      boosts = rep.boosts;
    }

    var sim;
    try {
      sim = create({
        boosts: boosts,
        seed: rep.seed,
        carryCombo: rep.carry || 0,
        stage: stId,
        gauge: gInit,
        support: supInit,
        perks: rep.perks,
        assist: !!rep.assist
      });
    } catch (e) {
      return null;
    }

    var lastTick = 0;
    for (var i = 0; i < rep.inputs.length; i++) {
      var inp = rep.inputs[i];
      if (!inp || inp.length < 2) return null;
      var tk = inp[0];
      var act = inp[1];
      if (typeof tk !== 'number' || tk < lastTick || tk > rep.endTick || Math.floor(tk) !== tk) return null;
      lastTick = tk;
      sim.advanceTo(tk);
      if (sim.state.tick !== tk) return null;
      if (act === 't') {
        if (!sim.tap()) return null;
      } else if (act === 'p') {
        if (!sim.pick(inp[2])) return null;
      } else if (act === 'c') {
        if (!sim.continueRun()) return null;
      } else {
        return null;
      }
      sim.drainEvents();
    }
    sim.advanceTo(rep.endTick);
    if (sim.state.tick !== rep.endTick) return null;
    sim.drainEvents();
    return sim.result();
  }

  function createDriver(sim) {
    var TICK_HZ = HBCore.CFG.TICK_HZ;
    var started = false;
    var paused = false;
    var startMs = 0;
    var lastMs = 0;
    var droppedMs = 0;

    function syncTo(tMs) {
      if (!started || paused) return;
      if (tMs <= lastMs) return;
      var dt = tMs - lastMs;
      if (dt > MAX_FRAME_GAP_MS) {
        droppedMs += (dt - MAX_FRAME_GAP_MS);
      }
      lastMs = tMs;
      var elapsed = (tMs - startMs) - droppedMs;
      var target = Math.floor(elapsed * TICK_HZ / 1000 + 1e-6);
      if (target > sim.state.tick) {
        sim.advanceTo(target);
      }
    }

    return {
      start: function (tMs) {
        started = true;
        paused = false;
        startMs = tMs;
        lastMs = tMs;
        droppedMs = 0;
      },
      frame: function (tMs) {
        if (!started || paused) return;
        syncTo(tMs);
      },
      tap: function (tMs) {
        if (!started || paused) return false;
        syncTo(tMs);
        return sim.tap();
      },
      pick: function (tMs, uid) {
        if (!started || paused) return false;
        syncTo(tMs);
        return sim.pick(uid);
      },
      pause: function () {
        if (!started || paused) return;
        paused = true;
      },
      resume: function (tMs) {
        if (!started || !paused) return;
        paused = false;
        if (tMs > lastMs) {
          droppedMs += (tMs - lastMs);
          lastMs = tMs;
        }
      }
    };
  }

  return {
    create: create,
    replay: replay,
    createDriver: createDriver,
    zoneFor: zoneFor
  };
})();
