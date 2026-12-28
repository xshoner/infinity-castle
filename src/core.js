/* 한 뼘 쌓기 v4 — HBCore (순수 로직 모듈, ES5)
 * DOM·window·localStorage·시계·비결정적 Math(random/sin/cos/exp/pow) 접근 없음.
 * 정본: CONTRACT-v4.md §2, §3.
 */
var HBCore = (function () {
  'use strict';

  /* ===================== 1. CFG: 밸런스 상수 (§3) ===================== */
  var CFG = {
    // v11 규칙·세계·틱
    GAME_VERSION: '5.4.2', // toss/package.json의 version과 같아야 한다(build 테스트가 검사)
    RULES_VERSION: 17, WORLD_W: 390, TICK_HZ: 240,
    // 판 크기·판정
    INIT_W: 168, BASE_W: 210, GROW: 12, MAX_W: 204, PERFECT_TOL: 2, MIN_W: 6,
    BLK_H: 30, FLY_GAP: 26, STAGE_FLOORS: 10,
    // 이동·낙하 (v4 난이도 1차 조정: FLOOR_ADD 2.5, ADD_MAX 160)
    SPEED_STAGE1: 142, SPEED_FLOOR_ADD: 2.5, SPEED_ADD_MAX: 160,
    STORM_SPEED_MULT: 1.18, SLOW_MULT: 0.7,
    RHYTHM_AMP: 0.04, RHYTHM_PERIOD: 5.2,
    FALL_SPEED: 980, GRAVITY_FALL_MULT: 0.9,
    // 기후
    WIND_RATIO: 0.08, WIND_PERIOD: 2.0, SNOW_RATIO: 0.12, SNOW_DELAY: 0.15,
    FIRE_RATIO: 0.10, FIRE_MIN_W: 20, CLIMATE_EASE: 0.65, EASE_FLOORS: 3,
    ORBIT_RATIO: 0.22, ORBIT_PERIOD: 2.8,
    CHAOS_FROM: 61, CHAOS_SCALE: 0.8,
    // v3.1 바람 방향 속도 차이: 저레벨 10% → 스테이지마다 +4%p → 상한 30%, 방향은 5층마다 교대
    WIND_DIFF_BASE: 0.10, WIND_DIFF_STEP: 0.04, WIND_DIFF_MAX: 0.30, WIND_DIR_FLOORS: 5,
    // v3.1 원터치 보너스: 벽 0회 +100%, 벽 접촉 1회마다 -10%p (10회 이상 0%)
    CONTACT_BONUS: 1.0, CONTACT_STEP: 0.10,
    // 콤보·점수
    COMBO_STEPS: [{n: 2, m: 1.2}, {n: 3, m: 1.5}, {n: 5, m: 2}, {n: 7, m: 3}, {n: 10, m: 5}, {n: 15, m: 8}],
    MILESTONES: {5: 100, 10: 200, 20: 200, 30: 500},
    FLOOR_POINTS: 100, PERFECT_POINTS: 100, STAGE_POINTS: 1000,
    NEAR_MISS_RATIO: 0.22, NEAR_MISS_BONUS: 50,
    FLOOR_BADGES: {10: 300, 20: 500, 30: 800, 50: 1200, 75: 2000, 100: 3000},
    // 스타(게임 안 재화. 코드 안 이름은 coin): 층마다, PERFECT마다, 구간 통과마다, 황금 스타
    COIN_FLOOR: 1, COIN_PERFECT: 1, COIN_STAGE: 5, GOLDEN_POINTS: 500, GOLDEN_COINS: 20,
    // 아이템·슬롯
    SLOT_CAP: 3, ITEM_COMMON: 0.68, CALM_FLOORS: 10,   // 이 층까지는 무한 쌓기든 미션이든 장애물이 없다
    ITEM_FIRST_FLOOR: 5, ITEM_SPAWN_MIN: 8, ITEM_SPAWN_MAX: 12,
    ITEM_STAGE_BONUS_EVERY: 2,
    ITEM_TTL: 6.0, ITEM_GOLD_TTL: 5.0, GOLDEN_CHANCE: 0.15,
    EXPAND_MULT: 1.3, PRECISION_MULT: 1.3,
    // M1 규칙 (설계도·짐·고양이·돌풍·황금 시간)
    PLAN_STEP_RATIO: 0.4,
    CARGO_GROUP_FLOORS: 5, CARGO_CUT_LIMIT: 12,
    CAT_SWITCH_FLOORS: 3, CAT_BOSS_FAST: 1.18, CAT_BOSS_SLOW: 0.88,
    GUST_WARN_TICKS: 192, GUST_CALM_END: 216, GUST_BLOW_START: 408,
    // 돌풍: 왼쪽이나 오른쪽에서 3~6초 분다. 바람을 타면 빨라지고 거스르면 느려진다(10~35%, 높을수록 세다)
    GUST_DUR_MIN: 720, GUST_DUR_SPAN: 720, GUST_UP: 14, GUST_DOWN: 48,
    GUST_LOW: [0.10, 0.18], GUST_HIGH: [0.23, 0.35], GUST_FULL_FLOOR: 120,
    GUST_KITE_PERIOD: 1200, GUST_KITE_CALM_END: 528, GUST_KITE_BLOW_START: 720,
    GUST_KITE_UP: 96, GUST_KITE_HOLD: 288, GUST_KITE_DOWN: 96,
    GAUGE_MAX: 100, GAUGE_PERFECT: 12, GAUGE_CONTACT: 2, GAUGE_NEAR: 5,
    GOLDEN_TICKS: 1920, GOLDEN_COOLDOWN_TICKS: 4800, GOLDEN_SCORE_MULT: 2, GOLDEN_COIN_BONUS: 1,
    // M1b·M1c·M1d 규칙 (안개·구간 완화·미션 쉼터·대포·돕는 손길·과학자·새)
    FOG_PERIOD: 840, FOG_CALM_END: 288, FOG_ON_START: 480,
    ZONE_EASE_FLOORS: 2, STAGE_REST_GAIN: 24,
    CANNON_MIN_W: 24, CANNON_HIT_TICKS: 36, CANNON_AFTER_TICKS: 24,
    SUPPORT_TICKS: 7200, SCI_TURNS: 3, SCI_HALF_RATIO: 0.20, SCI_SPEED_MULT: 0.5,
    BIRD_CARRY_TICKS: 168,
    // M1f 규칙 (녹는 얼음·도깨비·이어 쌓기)
    ICE_GRACE_TICKS: 168, ICE_RATE: 0.08, ICE_MIN_RATIO: 0.75, ICE_MIN_W: 24,
    GOBLIN_MIN: 0.45, GOBLIN_SPAN: 0.30, GOBLIN_MIN_TICKS: 14, GOBLIN_REACT_TICKS: 72, GOBLIN_REACT_FAST: 44,
    CONTINUE_MIN_W: 90, COMBO3_MULT: 2,
    // 성 키우기(상점에서 스타로 올리는 단계). 무한 쌓기에만 듣는다: 단계마다 첫 판 폭(px), 황금 시간(틱)
    PERK_MAX: 5, PERK_BASE_W: 6, PERK_REST: 0.12, PERK_GOLD_TICKS: 120,
    // M2 규칙 (높이·머무는 대포·특수블록·보호막·떨어지는 아이템)
    M_PER_FLOOR: 2,
    CANNON_FUSE_TICKS: 96, CANNON_FIRST_MIN: 132, CANNON_FIRST_SPAN: 180, CANNON_GAP_MIN: 132, CANNON_GAP_SPAN: 180,
    CANNON_CUT_MIN: 0.10, CANNON_CUT_SPAN: 0.10, CANNON_BIG_CHANCE: 0.10, CANNON_BIG_CUT: 0.35, CANNON_MIN_SHOTS: 2,
    SPECIAL_FIRST_TICKS: 7200, SPECIAL_EVERY_TICKS: 4800, SPECIAL_PROBS: [0.05, 0.075, 0.10, 0.125, 0.15],
    REGEN_RATIO: 0.35, MAGNET_PROBS: [1, 0.75, 0.5], LUCKY_CHANCE: 0.5, LUCKY_TURNS: 3,
    // M3 규칙 (블록 점수·태풍 등급·기울기·이어하기권)
    BLOCK_POINTS: [200, 240, 300, 360, 440, 600], BLOCK_WEIGHTS: [0.30, 0.24, 0.18, 0.14, 0.09, 0.05],
    SPECIAL_POINTS_MULT: 10, PTS_WALL: 0.10, PTS_FIRE: 0.15, PTS_MIN: 0.20,
    // 태풍: 등급마다 [가장 작게, 가장 크게]. 판이 이 각도로 좌우로 휘둘리고, 빠르기가 이 비율로 빨라졌다 느려졌다 한다
    GALE_TILT: [[20, 28], [26, 36], [34, 45]], GALE_SPEED: [[0.10, 0.16], [0.14, 0.23], [0.20, 0.30]],
    GALE_SWING_MIN: 62, GALE_SWING_SPAN: 46, GALE_SEG_MIN: 60, GALE_SEG_SPAN: 84, GALE_SMOOTH: 0.09,
    TILT_SPEED: 0.035, TILT_FULL_FLOOR: 100, TILT_SMOOTH: 0.12,
    TICKET_MIN: 0.001, TICKET_MAX: 0.01, TICKET_FULL_FLOOR: 100, CONTINUE_MAX: 3,
    // M4 규칙 (번개·소행성·폭탄·5단 블록·20단 보너스·메딕·새 ×3). 높이별 빈도와 세기는 아래 LEVELS 표에 있다
    BOLT_MIN: 12, BOLT_REACT: 48, BOLT_LATE_SPAN: 110, BOLT_EARLY: 0.8, BOLT_STUN_MIN: 120, BOLT_STUN_SPAN: 360,
    ASTRO_PRE: 0.45, ASTRO_PRE_TICKS: 138, ASTRO_MIN: 60, ASTRO_LATE_SPAN: 100, ASTRO_FLY_TICKS: 156, ASTRO_RAMP: 36, ASTRO_CALM: 0.14, ASTRO_DODGE_POINTS: 300,
    BOMB_CUT: 0.15, BOMB_MIN_W: 24, MEDIC_MIN: 0.10, MEDIC_SPAN: 0.05, MEDIC_MIN_GAIN: 6,
    STACK_FLOORS: 5, BIRD_MULT: 3, BIG_TTL: 0.5,
    // 하늘에는 한 번에 하나만 떨어진다. SKY_GAP: 앞의 것이 사라진 뒤 쉬는 시간(틱), SKY_WAIT: 줄 설 수 있는 수, SKY_REROLL: 겹치는 종류를 피해 다시 뽑는 횟수
    SKY_GAP: 216, SKY_WAIT: 3, SKY_REROLL: 4, BOMB_TTL: 0.75
  };

  var LEVEL_FLOORS = 10;   // 레벨 표시용(누적 10층마다 +1). 슬롯 수와는 무관.
  var TWO_PI = 6.283185307179586;
  var STREAM = {CHAOS: 1, ITEM: 2, INTERVAL: 3, SNOW: 4, BONUS: 5, POS: 6, CANNON: 7, SUPPORT: 8, BIRD: 9, GOBLIN: 10, SPECIAL: 11, MAGNET: 12, LUCKY: 13, COLOR: 14, STORM: 15, GALE: 16, TILT: 17, TICKET: 18, BOLT: 19, ASTRO: 20, BOMB: 21, MEDIC: 22, BIGBOX: 23, GUST: 24};

  /* ===================== 2. 결정적 수학·난수·공통 보조 ===================== */
  // 1회전 단위 사인: [0, 1)로 줄이고 1/4 대칭 접기 후 x^13 테일러 다항식 (오차 < 1e-7)
  function sinTurn(u) {
    var f = u - Math.floor(u);
    var sign = 1;
    var q;
    if (f <= 0.25) {
      q = f;
    } else if (f <= 0.5) {
      q = 0.5 - f;
    } else if (f <= 0.75) {
      sign = -1;
      q = f - 0.5;
    } else {
      sign = -1;
      q = 1 - f;
    }
    var x = TWO_PI * q;
    var x2 = x * x;
    var poly = 1 - x2 * (1 / 6 - x2 * (1 / 120 - x2 * (1 / 5040 - x2 * (1 / 362880 - x2 * (1 / 39916800 - x2 / 6227020800)))));
    return sign * x * poly;
  }

  function mix32(h) {
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return (h ^ (h >>> 16)) >>> 0;
  }

  // 결정적 PRNG: (seed, stream, index) uint32 세 값을 Math.imul 혼합해 [0, 1) 수열 생성 함수 반환
  function rng(seed, stream, index) {
    var s = ((seed >>> 0) ^ 0x9e3779b9) >>> 0;
    s = mix32(s ^ Math.imul(((stream >>> 0) + 1) >>> 0, 0x9e3779b1));
    s = mix32(s ^ Math.imul(((index >>> 0) + 1) >>> 0, 0x85ebca77));
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rnd(r) { return (typeof r === 'function') ? r() : 0; }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  // 0~1 난수를 [0, n) 정수 인덱스로
  function pickIndex(r, n) { return Math.floor(clamp(rnd(r), 0, 0.9999) * n); }

  function toFloor(floor) { return Math.max(1, Math.floor(floor || 1)); }

  // 배열에 기후 id가 있는지. 'storm'은 바람 흔들림을 포함하므로 'wind' 질의에 true.
  function hasClimate(list, id) {
    if (!list) return false;
    for (var i = 0; i < list.length; i++) {
      if (list[i] === id) return true;
      if (id === 'wind' && list[i] === 'storm') return true;
    }
    return false;
  }

  /* ===================== 3. 스테이지·기후 ===================== */
  var STAGES = [
    {index: 1, name: '기초', climates: ['none']},
    {index: 2, name: '바람', climates: ['wind']},
    {index: 3, name: '눈', climates: ['snow']},
    {index: 4, name: '화염벽', climates: ['fire']},
    {index: 5, name: '폭풍', climates: ['storm', 'wind']},
    {index: 6, name: '무중력', climates: ['gravity']},
    {index: 7, name: '혼돈', climates: ['a', 'b']}
  ];
  var CHAOS_POOL = ['wind', 'snow', 'fire', 'storm', 'gravity'];

  function stageFor(floor) {
    var f = toFloor(floor);
    var sf = CFG.STAGE_FLOORS;
    var idx = Math.min(7, Math.floor((f - 1) / sf) + 1);
    var s = STAGES[idx - 1];
    var from = (Math.floor((f - 1) / sf)) * sf + 1;
    return {index: s.index, name: s.name, from: from, to: from + sf - 1, climates: s.climates.slice()};
  }

  function chaosClimates(r) {
    var a = CHAOS_POOL[pickIndex(r, CHAOS_POOL.length)];
    var rest = [];
    for (var i = 0; i < CHAOS_POOL.length; i++) {
      var c = CHAOS_POOL[i];
      // 중복 금지 + 폭풍/바람 짝은 사실상 같은 효과라 제외
      if (c === a) continue;
      if ((a === 'storm' && c === 'wind') || (a === 'wind' && c === 'storm')) continue;
      rest.push(c);
    }
    var b = rest[pickIndex(r, rest.length)];
    return [a, b];
  }

  function climateFor(floor, seed) {
    var f = toFloor(floor);
    if (f < CFG.CHAOS_FROM) return stageFor(f).climates;
    var block = Math.floor((f - CFG.CHAOS_FROM) / CFG.STAGE_FLOORS);
    return chaosClimates(rng(seed, STREAM.CHAOS, block));
  }

  // 스테이지 진입 첫 3층 0.65, 이후 1. 혼돈(61+)은 상한 0.8로 완화.
  function climateScale(floor) {
    var f = toFloor(floor);
    var inStage = (f - 1) % CFG.STAGE_FLOORS;   // 0부터: 스테이지 진입 첫 층 = 0
    var s = inStage < CFG.EASE_FLOORS ? CFG.CLIMATE_EASE : 1;
    if (f >= CFG.CHAOS_FROM) s = Math.min(s, CFG.CHAOS_SCALE);
    return s;
  }

  /* ===================== 4. 고도 밴드 (HBBg.BANDS와 동일) ===================== */
  var BANDS = [
    {index: 0, id: 'sky', name: '도심 하늘', from: 1, to: 12, sub: '뭉게구름 · 풍선 · 새 떼'},
    {index: 1, id: 'dusk', name: '상공 노을', from: 13, to: 32, sub: '비행기 비행운 · 열기구 · 노을 · 무지개'},
    {index: 2, id: 'night', name: '성층권 밤하늘', from: 33, to: 60, sub: '별 · 별똥별 · 오로라'},
    {index: 3, id: 'space', name: '심우주', from: 61, to: 9999, sub: 'UFO · 행성 · 달 · 인공위성'}
  ];

  function bandFor(floor) {
    var f = toFloor(floor);
    var b = BANDS[BANDS.length - 1];
    for (var i = 0; i < BANDS.length; i++) {
      if (f >= BANDS[i].from && f <= BANDS[i].to) { b = BANDS[i]; break; }
    }
    return {index: b.index, id: b.id, name: b.name, from: b.from, to: b.to, sub: b.sub};
  }

  /* ===================== 5. 기후 효과 수치 ===================== */
  function windAmp(w) { return w * CFG.WIND_RATIO; }

  function windOffset(w, tSec) {
    return windAmp(w) * sinTurn(tSec / CFG.WIND_PERIOD);
  }

  // 바람 방향(±1): 5층마다 교대. +1 = 오른쪽으로 붊, -1 = 왼쪽으로 붊
  function windDirFor(floor) {
    var f = toFloor(floor);
    return ((Math.floor((f - 1) / CFG.WIND_DIR_FLOORS) % 2) === 0) ? 1 : -1;
  }

  // 바람 스테이지의 순풍↔역풍 속도 차이 비율 d: 스테이지 2(바람) 10% → 스테이지마다 +4%p → 상한 30%
  function windDiffFor(floor) {
    var lv = stageFor(toFloor(floor)).index;
    var d = CFG.WIND_DIFF_BASE + CFG.WIND_DIFF_STEP * Math.max(0, lv - 2);
    return Math.min(CFG.WIND_DIFF_MAX, d);
  }

  // 이동 방향(+1 오른쪽 / -1 왼쪽)에 따른 바람 속도 배율. 순풍 1+d/2, 역풍 1-d/2 → 두 속도 차이 = d
  function windSpeedMult(floor, moveDir, climates) {
    var cl = climates || stageFor(floor).climates;
    if (!hasClimate(cl, 'wind')) return 1;
    var d = windDiffFor(floor);
    var wd = windDirFor(floor);
    var md = (moveDir < 0) ? -1 : 1;
    return 1 + (wd === md ? 1 : -1) * (d / 2);
  }

  function snowSlip(w, dir, ratio) {
    var r = (ratio === undefined || ratio === null) ? CFG.SNOW_RATIO : ratio;
    return r * w * (dir < 0 ? -1 : 1);
  }

  // 눈 미끄러짐 방향 추첨 (±1)
  function snowDir(r) { return rnd(r) < 0.5 ? -1 : 1; }

  function burnWidth(w) { return (1 - CFG.FIRE_RATIO) * w; }

  // 화염벽에 1번 닿을 때의 폭: 정확히 10% 감소(width*0.9). 게임 불가능 방지 하한 FIRE_MIN_W(20px) 유지
  function burnOnce(w) {
    var nw = burnWidth(w);
    var floorW = Math.min(w, CFG.FIRE_MIN_W);
    return nw < floorW ? floorW : nw;
  }

  // 판이 좌/우 벽에 닿았는지 (화염벽 판정용)
  function touchesWall(x, w, worldW) { return x <= 0.5 || x + w >= worldW - 0.5; }

  function orbitOffset(tSec, w) {
    return w * CFG.ORBIT_RATIO * sinTurn(tSec / CFG.ORBIT_PERIOD);
  }

  /* ===================== 6. 이동·낙하 속도·리듬 ===================== */
  // mods: {slow:bool, climates:[...]} — climates 생략 시 stageFor(floor) 기준
  function moveSpeed(floor, mods) {
    var m = mods || {};
    var f = toFloor(floor);
    var v = CFG.SPEED_STAGE1 + Math.min((f - 1) * CFG.SPEED_FLOOR_ADD, CFG.SPEED_ADD_MAX);
    var cl = m.climates || stageFor(f).climates;
    if (hasClimate(cl, 'storm')) v *= 1 + (CFG.STORM_SPEED_MULT - 1) * climateScale(f);
    if (m.slow) v *= CFG.SLOW_MULT;
    return v;
  }

  // floor ≤ 3은 1. 이후 1 + 0.04·sinTurn(t/5.2)·ramp, ramp = min(1,(floor-3)/8)
  function rhythmMult(tSec, floor) {
    var f = toFloor(floor);
    if (f <= 3) return 1;
    var ramp = Math.min(1, (f - 3) / 8);
    return 1 + CFG.RHYTHM_AMP * sinTurn((tSec || 0) / CFG.RHYTHM_PERIOD) * ramp;
  }

  function fallSpeed(floor, mods) {
    var m = mods || {};
    var cl = m.climates || stageFor(floor).climates;
    return CFG.FALL_SPEED * (hasClimate(cl, 'gravity') ? CFG.GRAVITY_FALL_MULT : 1);
  }

  /* ===================== 7. 겹침 판정·위치 보간 (v2 계승) ===================== */
  function resolve(prevX, prevW, flyX, flyW, worldW, tol) {
    var t = (tol === undefined || tol === null) ? CFG.PERFECT_TOL : tol;
    var cutL = Math.max(0, prevX - flyX);
    var cutR = Math.max(0, (flyX + flyW) - (prevX + prevW));
    var kept = flyW - cutL - cutR;
    var kx = flyX + cutL;
    var dc = Math.abs((flyX + flyW / 2) - (prevX + prevW / 2));

    if (kept <= 0) {
      return {hit: false, perfect: false, reason: 'miss', x: kx, w: 0, cut: null, dc: dc, kept: 0,
              width: 0, cx: flyX + flyW / 2};
    }
    if (kept < CFG.MIN_W) {
      return {hit: false, perfect: false, reason: 'thin', x: kx, w: kept, cut: null, dc: dc, kept: kept,
              width: kept, cx: flyX + flyW / 2};
    }
    if (dc <= t) {
      // PERFECT: 폭 +GROW(최대 MAX_W), 직전 판 중심 유지
      var g = Math.max(0, Math.min(CFG.GROW, CFG.MAX_W - flyW));
      var nw = flyW + g;
      var nx = (prevX + prevW / 2) - nw / 2;
      if (nx < 0) nx = 0;
      if (nx + nw > worldW) nx = Math.max(0, worldW - nw);
      return {hit: true, perfect: true, reason: null, x: nx, w: nw, cut: null, dc: dc, kept: kept,
              width: nw, cx: nx + nw / 2};
    }
    var cut = null;
    if (cutL > 0.5) cut = {x: flyX, w: cutL, side: -1};
    else if (cutR > 0.5) cut = {x: prevX + prevW, w: cutR, side: 1};
    return {hit: true, perfect: false, reason: null, x: kx, w: kept, cut: cut, dc: dc, kept: kept,
            width: kept, cx: kx + kept / 2};
  }

  // 아슬아슬 착지: PERFECT가 아닌 성공 중 남은 폭이 직전 폭의 22% 이하
  function isNearMiss(res, prevW) {
    return !!(res && res.hit && !res.perfect && res.kept > 0 && res.kept <= prevW * CFG.NEAR_MISS_RATIO);
  }

  function posAfter(x, vx, dt, w, worldW) {
    var max = Math.max(0, worldW - w);
    if (max <= 0) return 0;
    var span = max, period = 2 * span;
    var t = x + vx * dt;
    var m = ((t % period) + period) % period;
    return m > span ? period - m : m;
  }

  // v3.1: 이동 판을 dt초 진행시키며 벽 반사(터치) 횟수와 좌우(1=오른쪽 벽, -1=왼쪽 벽)를 기록한다.
  function advanceFly(x, vx, dt, w, worldW) {
    var max = Math.max(0, worldW - w);
    var pos = clamp(x, 0, max), v = vx, left = Math.max(0, dt || 0), bounces = 0, sides = [];
    if (max <= 0) return {x: 0, vx: v, bounces: 0, sides: sides};
    var guard = 0;
    while (left > 1e-9 && guard++ < 16) {
      if (v > 0) {
        var tr = (max - pos) / v;
        if (tr <= left) { pos = max; left -= tr; v = -v; bounces += 1; sides.push(1); }
        else { pos += v * left; left = 0; }
      } else if (v < 0) {
        var tl = pos / (-v);
        if (tl <= left) { pos = 0; left -= tl; v = -v; bounces += 1; sides.push(-1); }
        else { pos += v * left; left = 0; }
      } else { break; }
    }
    return {x: pos, vx: v, bounces: bounces, sides: sides};
  }

  /* ===================== 8. 콤보·FEVER·점수 ===================== */
  var COMBO_LABELS = {1.2: 'COMBO ×1.2', 1.5: 'COMBO ×1.5', 2: 'COMBO ×2 🔥', 3: 'COMBO ×3 🔥🔥', 5: 'COMBO ×5 ⚡', 8: 'FEVER'};

  function comboMult(combo) {
    var m = 1, s = CFG.COMBO_STEPS;
    for (var i = 0; i < s.length; i++) { if (combo >= s[i].n) m = s[i].m; }
    return m;
  }

  function comboLabel(combo) {
    var m = comboMult(combo);
    return m === 1 ? '' : (COMBO_LABELS[m] || ('COMBO ×' + m));
  }

  function isFever(combo) { return comboMult(combo) >= 8; }

  function milestoneBonus(combo) { return CFG.MILESTONES[combo] || 0; }

  function lastComboN() { var s = CFG.COMBO_STEPS; return s[s.length - 1].n; }

  // 다음 콤보 단계 임계 n (없으면 마지막 15)
  function nextComboAt(combo) {
    var c = combo || 0, s = CFG.COMBO_STEPS;
    for (var i = 0; i < s.length; i++) { if (s[i].n > c) return s[i].n; }
    return lastComboN();
  }

  // 현재 단계 임계(없으면 0) → 다음 단계 임계까지 0~1 진행도. 15 이상은 1.
  function feverProgress(combo) {
    var c = Math.max(0, combo || 0), s = CFG.COMBO_STEPS;
    if (c >= lastComboN()) return 1;
    var prev = 0;
    for (var i = 0; i < s.length; i++) { if (s[i].n <= c) prev = s[i].n; }
    var next = nextComboAt(c);
    if (next <= prev) return 1;
    return clamp((c - prev) / (next - prev), 0, 1);
  }

  function floorPoints(perfect, combo) {
    var m = comboMult(combo);
    return Math.round(CFG.FLOOR_POINTS * m) + (perfect ? Math.round(CFG.PERFECT_POINTS * m) : 0);
  }

  function nearMissPoints(combo) { return Math.round(CFG.NEAR_MISS_BONUS * comboMult(combo)); }

  function stageClearPoints(combo) { return Math.round(CFG.STAGE_POINTS * comboMult(combo)); }

  function floorBadgeBonus(floor) { return CFG.FLOOR_BADGES[floor] || 0; }

  function isStageClear(floor) { return floor > 0 && floor % CFG.STAGE_FLOORS === 0; }

  // v3.1: 스테이지 클리어 보너스 아이템은 격스테이지(20·40·60…)에서만
  function isStageBonusFloor(floor) {
    var f = Math.floor(floor || 0);
    return f > 0 && f % (CFG.STAGE_FLOORS * CFG.ITEM_STAGE_BONUS_EVERY) === 0;
  }

  // v3.1 원터치 보너스율: 벽 0회 1.0(100%), 1회마다 -0.10 → 10회 이상 0
  function contactBonusRate(bounces) {
    var b = Math.max(0, Math.floor(bounces || 0));
    var r = CFG.CONTACT_BONUS - b * CFG.CONTACT_STEP;
    return r < 0 ? 0 : (r > CFG.CONTACT_BONUS ? CFG.CONTACT_BONUS : r);
  }

  function contactBonusPoints(points, bounces) {
    return Math.round((points || 0) * contactBonusRate(bounces));
  }

  /* ===================== 8-2. 블록 점수·태풍 등급·기울기 (M3) ===================== */
  // 층마다 판 색(0~5)을 뽑는다. 귀한 색일수록 기본 점수가 높다.
  function blockBand(seed, floor) {
    var v = rng(seed, STREAM.COLOR, floor)(), w = CFG.BLOCK_WEIGHTS;
    for (var i = 0; i < w.length - 1; i++) {
      if (v < w[i]) return i;
      v -= w[i];
    }
    return w.length - 1;
  }

  function blockBase(band, special) {
    var p = CFG.BLOCK_POINTS;
    return special ? p[0] * CFG.SPECIAL_POINTS_MULT : p[(band || 0) % p.length];
  }

  // 처음 점수 base의 rate만큼 깎는다. 처음 점수의 20% 밑으로는 내려가지 않는다.
  function blockLose(base, cur, rate) {
    return Math.max(Math.min(cur, Math.round(base * CFG.PTS_MIN)), cur - Math.round(base * rate));
  }

  // 놓은 판의 점수: 판 점수 × 콤보, PERFECT는 두 배
  function landPoints(pts, perfect, combo) {
    return Math.round((pts || 0) * comboMult(combo)) * (perfect ? 2 : 1);
  }

  var GALE_NAMES = ['태풍', '중형 태풍', '대형 태풍'];

  function galeName(grade) { return GALE_NAMES[grade] || GALE_NAMES[0]; }

  // n번째 돌풍: 부는 쪽(+1 오른쪽으로), 부는 시간(틱), 세기(빠르기에 더하고 빼는 비율). k는 난이도 0~1
  function gustFor(seed, n, k) {
    var r = rng(seed, STREAM.GUST, n);
    var q = clamp(k || 0, 0, 1);
    var lo = CFG.GUST_LOW[0] + (CFG.GUST_HIGH[0] - CFG.GUST_LOW[0]) * q;
    var hi = CFG.GUST_LOW[1] + (CFG.GUST_HIGH[1] - CFG.GUST_LOW[1]) * q;
    return {dir: r() < 0.5 ? -1 : 1, dur: CFG.GUST_DUR_MIN + Math.floor(r() * (CFG.GUST_DUR_SPAN + 1)), power: lo + (hi - lo) * r()};
  }

  // 태풍이 서 있는 쪽(side)과 등급(0 일반, 1 중형, 2 대형). 높을수록 큰 태풍이 잦다.
  function galeFor(seed, zoneIndex, floor) {
    var r = rng(seed, STREAM.STORM, zoneIndex);
    var side = r() < 0.5 ? -1 : 1;
    var f = toFloor(floor);
    var big = clamp((f - 20) / 160, 0.05, 0.5);
    var mid = clamp(0.25 + f / 300, 0.25, 0.5);
    var v = r();
    return {side: side, grade: v < big ? 2 : (v < big + mid ? 1 : 0)};
  }

  // 기울기 종류. deg는 가장 클 때의 각도, w는 뽑힐 비중[낮은 층, 높은 층]
  var TILTS = [
    {id: 'lean', deg: 3.5, w: [1, 0.3]},
    {id: 'steep', deg: 7, w: [0.4, 0.8]},
    {id: 'seesaw', deg: 6, w: [0.4, 0.8]},
    {id: 'flip', deg: 5.5, w: [0.15, 0.8]},
    {id: 'shake', deg: 6.5, w: [0.05, 0.8]}
  ];

  function tiltFor(seed, floor) {
    var r = rng(seed, STREAM.TILT, floor);
    var k = clamp(toFloor(floor) / CFG.TILT_FULL_FLOOR, 0, 1);
    var i, sum = 0, w = [];
    for (i = 0; i < TILTS.length; i++) {
      w.push(TILTS[i].w[0] + (TILTS[i].w[1] - TILTS[i].w[0]) * k);
      sum += w[i];
    }
    var v = r() * sum;
    for (i = 0; i < TILTS.length - 1 && v >= w[i]; i++) v -= w[i];
    return {kind: TILTS[i].id, amp: TILTS[i].deg * (1 + 0.5 * k), roll: r};
  }

  function ticketChance(floor) {
    return CFG.TICKET_MIN + (CFG.TICKET_MAX - CFG.TICKET_MIN) * clamp((floor || 0) / CFG.TICKET_FULL_FLOOR, 0, 1);
  }

  /* ===================== 9. 스타 ===================== */
  function coinFor(kind) {
    if (kind === 'floor') return CFG.COIN_FLOOR;
    if (kind === 'perfect') return CFG.COIN_PERFECT;
    if (kind === 'stage') return CFG.COIN_STAGE;
    if (kind === 'gold') return CFG.GOLDEN_COINS;
    return 0;
  }

  /* ===================== 10. 아이템 (§2-2 정확히) ===================== */
  // dur: 남은 횟수(precision 3회, slow 10층), 0 = 즉시 발동(슬롯 미사용)
  // 새 아이템은 이 표에 한 줄을 더하면 추첨·도감·화면에 함께 나온다.
  // w: 하늘에서 뽑힐 비중 [땅 가까이, 높은 곳], from: 이 층부터 나온다. w가 없으면 추첨에 넣지 않는다.
  var ITEMS = [
    {id: 'precision', name: '정밀 안경', short: '안경', icon: '👓', grade: 'common', dur: 3,
     use: 'PERFECT 쉽게', did: '안경 덕분에 PERFECT 폭이 넓어요',
     desc: '다음 3번의 낙하에서 PERFECT 판정 폭이 30% 넓어져요', hint: 'PERFECT 폭 +30% · 3회', accent: '#5B8DEF', w: [12, 8]},
    {id: 'magnet', name: '자석', short: '자석', icon: '🧲', grade: 'rare', dur: 1,
     use: '자동 PERFECT', did: '자석이 PERFECT로 붙였어요',
     desc: '다음 낙하 1회를 무조건 PERFECT로 붙여요 (판 폭도 회복)', hint: '다음 낙하 무조건 PERFECT', accent: '#E0565B', w: [4, 6]},
    {id: 'expand', name: '확장', short: '확장', icon: '↔️', grade: 'common', dur: 0,
     use: '판 넓히기', did: '맨 위 판이 30% 넓어졌어요',
     desc: '지금 맨 위 판을 30% 넓혀요 (즉시 발동, 슬롯 미사용)', hint: '맨 위 판 30% 넓힘 · 즉시', accent: '#4CB782', w: [11, 9]},
    {id: 'revive', name: '부활권', short: '부활', icon: '🪄', grade: 'rare', dur: 1,
     use: '떨어지면 부활', did: '부활권으로 다시 도전!',
     desc: '떨어졌을 때 1번 다시 기회를 줘요 (같은 판에서 재도전)', hint: '실패 시 1회 부활', accent: '#F2A93B', w: [3, 5]},
    {id: 'slow', name: '감속', short: '감속', icon: '🐌', grade: 'common', dur: 10,
     use: '판이 느려짐', did: '판이 30% 느려졌어요',
     desc: '다음 10층 동안 움직이는 판의 속도가 30% 느려져요', hint: '이동 속도 -30% · 10층', accent: '#7FB3D5', w: [11, 9]},
    {id: 'fireglove', name: '방화 장갑', short: '장갑', icon: '🧤', grade: 'common', dur: 1,
     use: '불 막기', did: '장갑이 불을 막았어요',
     desc: '화염벽에 판이 닿아도 1번은 타지 않아요', hint: '화염 1회 방어', accent: '#E8743B', w: [5, 6]},
    {id: 'antislip', name: '미끄럼 방지', short: '미끄럼', icon: '❄️', grade: 'common', dur: 3,
     use: '미끄럼 막기', did: '미끄러지지 않았어요',
     desc: '눈 미끄러짐 3번을 막아요', hint: '눈 미끄러짐 3회 방어', accent: '#8AA6C1', w: [5, 6]},
    {id: 'seal', name: '콤보 인장', short: '인장', icon: '🛡️', grade: 'rare', dur: 1,
     use: '콤보 지키기', did: '인장이 콤보를 지켰어요',
     desc: '실패해도 콤보를 유지해요 (부활이 없을 때 발동)', hint: '실패 시 콤보 유지', accent: '#B07CD8', w: [4, 3]},
    {id: 'combo3', name: '불꽃 장작', short: '장작', icon: '🔥', grade: 'common', dur: 10,
     use: '점수 2배', did: '점수가 2배로 올랐어요',
     desc: '다음 10층 동안 얻는 점수가 2배가 돼요', hint: '점수 2배 · 10층', accent: '#F07A3C', w: [10, 8]},
    {id: 'glue', name: '목공 풀', short: '풀', icon: '🧴', grade: 'rare', dur: 2,
     use: '안 잘림', did: '풀로 붙여서 안 잘렸어요',
     desc: '빗나가게 놓아도 2번은 잘리지 않아요', hint: '잘림 2회 방어', accent: '#D99A4E', w: [5, 7]},
    {id: 'timestop', name: '멈춤 시계', short: '시계', icon: '⏱️', grade: 'rare', dur: 5,
     use: '방해 멈춤', did: '방해 요소가 멈췄어요',
     desc: '방해 요소가 있는 구간에서 5층 동안 방해를 모두 멈춰요', hint: '방해 멈춤 · 5층', accent: '#4DB8C4', w: [3, 8], from: 11},
    {id: 'shield', name: '보호막', short: '보호막', icon: '🫧', grade: 'rare', dur: 3,
     use: '안 깎임', did: '보호막이 판을 지켰어요',
     desc: '3턴 동안 어긋나게 놓아도 양옆이 깎이지 않아요. 포탄·번개·소행성·폭탄도 막아요', hint: '3턴 동안 안 깎임', accent: '#3FB8E8', w: [4, 9]},
    {id: 'five', name: '5단 블록', short: '5단', icon: '🧱', grade: 'rare', dur: 0,
     use: '한 번에 5층', did: '다음 판은 5단 블록이에요!',
     desc: '다음 판이 똑같은 크기 다섯 장 한 덩어리로 나와요. 한 번 놓으면 5층과 5층치 점수를 받아요', hint: '다음 판 5층 한꺼번에', accent: '#FF7A3D', w: [5, 6], from: 6},
    {id: 'medic', name: '구급상자', short: '구급', icon: '💚', grade: 'common', dur: 0,
     use: '판 회복', did: '판을 치료했어요',
     desc: '누르면 바로 맨 위 판이 10~15% 넓어져요', hint: '맨 위 판 10~15% 회복 · 즉시', accent: '#35B46A', w: [12, 13]},
    {id: 'gold', name: '황금 스타', short: '스타', icon: '⭐', grade: 'gold', dur: 0,
     use: '스타 +20', did: '점수 +500, 스타 +20',
     desc: '터치하면 즉시 점수 +500, 스타 +20을 받아요 (슬롯을 차지하지 않아요)', hint: '즉시 +500점 · 스타 +20', accent: '#F2B93E'},
    {id: 'bonus', name: '보너스 상자', short: '보너스', icon: '🎁', grade: 'gold', dur: 0,
     use: '보너스 타임', did: '10층이 저절로 쌓여요!',
     desc: '터치하면 보너스 타임이 시작되어 10층이 저절로 쌓여요!', hint: '즉시 보너스 타임 10층', accent: '#F2B93E'},
    {id: 'bonus20', name: '큰 보너스 상자', short: '큰 보너스', icon: '🎁', grade: 'gold', dur: 0,
     use: '20층 보너스', did: '20층이 저절로 쌓여요!',
     desc: 'PERFECT를 7번 이어 가면 꼭 나오고, 10층 보너스 뒤에도 가끔 떨어져요. 빨리 떨어지니 얼른 누르세요', hint: '즉시 보너스 타임 20층', accent: '#A25BE8'},
    {id: 'ticket', name: '이어하기권', short: '이어하기', icon: '🎟️', grade: 'gold', dur: 0,
     use: '한 장 모으기', did: '이어하기권을 한 장 모았어요',
     desc: '아주 드물게 떨어져요. 모아 두었다가 떨어진 자리에서 이어 쌓을 때 써요', hint: '모아 두고 이어 쌓기', accent: '#F28A3E'},
    {id: 'bomb', name: '폭탄', short: '폭탄', icon: '💣', grade: 'trap', dur: 0,
     use: '누르지 마세요', did: '펑! 판이 15% 깎였어요',
     desc: '아이템인 척 떨어지는 함정이에요. 누르면 터져서 맨 위 판이 15% 깎여요. 그냥 지나가게 두세요', hint: '누르면 판 15% 손상', accent: '#E5484D'}
  ];

  /* ===================== 10-2. 특수블록·랜드마크 (M2) ===================== */
  var SPECIALS = [
    {id: 'regen', name: '재생블록', tip: '위에 놓으면 길이 35% 복원', did: '잃은 길이를 35% 되찾았어요', color: '#3FBF6B'},
    {id: 'magnet', name: '자석블록', tip: '3번까지 제자리로 당겨요', did: '자석이 제자리로 당겼어요', color: '#E5484D'},
    {id: 'steel', name: '강철블록', tip: '번개·소행성도 끄떡없어요', did: '강철은 끄떡없어요', color: '#7C8CA3'},
    {id: 'lucky', name: '행운블록', tip: '3턴간 보너스 확률 +50%', did: '행운이 찾아왔어요', color: '#F2B21B'}
  ];

  function specialById(id) {
    for (var i = 0; i < SPECIALS.length; i++) { if (SPECIALS[i].id === id) return SPECIALS[i]; }
    return null;
  }

  // 낮은 순서. text는 넘었을 때 크게 보여 주는 글.
  var LANDMARKS = [
    {id: 'pisa', m: 58, name: '피사의 사탑', text: '58m 이탈리아 피사의 사탑을 넘었어요!'},
    {id: 'liberty', m: 93, name: '자유의 여신상', text: '93m 자유의 여신상을 넘었어요!'},
    {id: 'giza', m: 146, name: '기자의 피라미드', text: '146m 이집트 기자의 피라미드를 넘었어요!'},
    {id: 'nseoul', m: 236, name: 'N서울타워', text: '236m N서울타워를 넘었어요!'},
    {id: 'eiffel', m: 330, name: '에펠탑', text: '330m 파리 에펠탑을 넘었어요!'},
    {id: 'empire', m: 381, name: '엠파이어 스테이트 빌딩', text: '381m 미국 뉴욕의 엠파이어 스테이트 빌딩을 넘었어요!'},
    {id: 'lotte', m: 555, name: '롯데월드타워', text: '555m 서울 롯데월드타워를 넘었어요!'},
    {id: 'skytree', m: 634, name: '도쿄 스카이트리', text: '634m 도쿄 스카이트리를 넘었어요!'},
    {id: 'burj', m: 828, name: '부르즈 할리파', text: '828m 두바이의 부르즈 할리파를 넘었어요!'},
    {id: 'baekdu', m: 2744, name: '백두산', text: '2,744m 백두산을 넘었어요!'}
  ];

  function heightOf(floors) { return Math.max(0, Math.floor(floors || 0)) * CFG.M_PER_FLOOR; }

  function commaNum(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  function heightText(floors) { return commaNum(heightOf(floors)) + 'm'; }

  // 이 층수로 넘은 랜드마크 수(0~10)
  function landmarksPassed(floors) {
    var h = heightOf(floors), n = 0;
    while (n < LANDMARKS.length && h >= LANDMARKS[n].m) n += 1;
    return n;
  }

  function nextLandmark(floors) { return LANDMARKS[landmarksPassed(floors)] || null; }

  /* ===================== 10-3. 높이별 균형표 (M4) ===================== */
  // from층부터 적용한다. 높이에 따라 달라지는 빈도와 세기는 모두 여기서 고친다.
  // gap: 하늘 아이템 간격(층), gold: 황금 스타 비율, bomb: 떨어지는 것이 폭탄일 확률
  // bolt: 번개 구간에서 한 판이 맞을 확률, bolt2: 두 번 맞을 확률
  // astro: 소행성 구간에서 한 판에 날아올 확률, sway: 탑이 휘청이는 폭(px), beat: 한 번 오가는 시간(틱)
  var LEVELS = [
    {from: 0, gap: [7, 10], gold: 0.08, bomb: 0, bolt: 0.55, bolt2: 0, astro: 0.55, sway: 15, beat: 408},
    {from: 12, gap: [7, 10], gold: 0.08, bomb: 0.20, bolt: 0.6, bolt2: 0, astro: 0.6, sway: 17, beat: 396},
    {from: 30, gap: [6, 9], gold: 0.08, bomb: 0.25, bolt: 0.65, bolt2: 0.1, astro: 0.65, sway: 20, beat: 372},
    {from: 60, gap: [6, 8], gold: 0.07, bomb: 0.30, bolt: 0.72, bolt2: 0.2, astro: 0.72, sway: 24, beat: 348},
    {from: 90, gap: [5, 8], gold: 0.07, bomb: 0.35, bolt: 0.8, bolt2: 0.3, astro: 0.8, sway: 28, beat: 324},
    {from: 150, gap: [5, 7], gold: 0.06, bomb: 0.40, bolt: 0.88, bolt2: 0.4, astro: 0.88, sway: 32, beat: 300}
  ];
  var LEVEL_FULL_FLOOR = 120;   // 아이템 비중이 '높은 곳' 값에 닿는 층

  function levelRule(floor) {
    var f = Math.max(0, floor || 0), L = LEVELS[0];
    for (var i = 1; i < LEVELS.length && f >= LEVELS[i].from; i++) L = LEVELS[i];
    return L;
  }

  // 시작할 때 들고 가는 1회용 아이템(광고 보상·선물). 점수나 판정을 바꾸는 것은 넣지 않는다.
  var BOOSTS = ['shield', 'revive', 'five'];

  function isBoost(id) {
    for (var i = 0; i < BOOSTS.length; i++) { if (BOOSTS[i] === id) return true; }
    return false;
  }

  var GRADE_NAMES = {common: '일반', rare: '희귀', gold: '황금', trap: '함정'};

  function gradeName(grade) { return GRADE_NAMES[grade] || ''; }

  function itemById(id) {
    for (var i = 0; i < ITEMS.length; i++) { if (ITEMS[i].id === id) return ITEMS[i]; }
    return null;
  }

  // 이 높이에서 아이템이 뽑힐 비중. 0이면 나오지 않는다.
  function itemWeight(item, floor) {
    if (!item || !item.w || (floor || 0) < (item.from || 0)) return 0;
    return item.w[0] + (item.w[1] - item.w[0]) * clamp((floor || 0) / LEVEL_FULL_FLOOR, 0, 1);
  }

  // 높이별 비중으로 아이템 하나를 뽑는다
  function rollItem(r, floor) {
    var i, sum = 0, last = null;
    for (i = 0; i < ITEMS.length; i++) sum += itemWeight(ITEMS[i], floor);
    var v = clamp(typeof r === 'function' ? r() : (r || 0), 0, 0.999999) * sum;
    for (i = 0; i < ITEMS.length; i++) {
      var w = itemWeight(ITEMS[i], floor);
      if (w <= 0) continue;
      last = ITEMS[i];
      if (v < w) return last;
      v -= w;
    }
    return last;
  }

  // 하늘 아이템 등장 추첨: 높이별 비율로 황금 스타, 아니면 rollItem
  function rollSpawn(r, floor) {
    if (rnd(r) < levelRule(floor).gold) return {item: itemById('gold'), golden: true};
    return {item: rollItem(r, floor), golden: false};
  }

  // 다음 하늘 아이템까지 층 간격(높을수록 촘촘하다)
  function spawnInterval(r, floor) {
    var g = levelRule(floor).gap;
    return g[0] + pickIndex(r, g[1] - g[0] + 1);
  }

  function expandWidth(w) { return w * CFG.EXPAND_MULT; }

  function precisionTol(tol) { return tol * CFG.PRECISION_MULT; }

  // 층수별 기본 PERFECT 허용 오차: 초반은 관대하고 고층에서 ±2px로 수렴(완만한 난이도 곡선)
  function perfectTolFor(floor) {
    var f = Math.max(1, Math.floor(floor || 1));
    if (f <= 5) return 5;
    if (f <= 10) return 4;
    if (f <= 20) return 3;
    if (f <= 30) return 2.5;
    return CFG.PERFECT_TOL;
  }

  /* ===================== 11. 슬롯·레벨 ===================== */
  function slotCount(level) { return CFG.SLOT_CAP; }

  function levelFor(totalFloors) { return Math.floor(Math.max(0, totalFloors || 0) / LEVEL_FLOORS) + 1; }

  /* ===================== 12. 공개 API ===================== */
  return {
    CFG: CFG, SLOT_CAP: CFG.SLOT_CAP, ITEMS: ITEMS, BANDS: BANDS, GRADE_NAMES: GRADE_NAMES, STREAM: STREAM,
    // 결정적 수학·난수
    sinTurn: sinTurn, rng: rng,
    // 스테이지·기후·밴드
    stageFor: stageFor, chaosClimates: chaosClimates, climateFor: climateFor, climateScale: climateScale,
    bandFor: bandFor, hasClimate: hasClimate,
    windAmp: windAmp, windOffset: windOffset, snowSlip: snowSlip, snowDir: snowDir,
    windDirFor: windDirFor, windDiffFor: windDiffFor, windSpeedMult: windSpeedMult,
    burnWidth: burnWidth, burnOnce: burnOnce, touchesWall: touchesWall, orbitOffset: orbitOffset,
    // 속도
    moveSpeed: moveSpeed, rhythmMult: rhythmMult, fallSpeed: fallSpeed,
    // 판정
    resolve: resolve, isNearMiss: isNearMiss, posAfter: posAfter, advanceFly: advanceFly,
    // 콤보·점수·스타
    comboMult: comboMult, comboLabel: comboLabel, isFever: isFever, milestoneBonus: milestoneBonus,
    feverProgress: feverProgress, nextComboAt: nextComboAt,
    floorPoints: floorPoints, nearMissPoints: nearMissPoints, stageClearPoints: stageClearPoints,
    floorBadgeBonus: floorBadgeBonus, isStageClear: isStageClear, isStageBonusFloor: isStageBonusFloor,
    blockBand: blockBand, blockBase: blockBase, blockLose: blockLose, landPoints: landPoints,
    gustFor: gustFor, galeFor: galeFor, galeName: galeName, TILTS: TILTS, tiltFor: tiltFor, ticketChance: ticketChance,
    contactBonusRate: contactBonusRate, contactBonusPoints: contactBonusPoints, coinFor: coinFor,
    // 아이템·슬롯
    SPECIALS: SPECIALS, specialById: specialById, LANDMARKS: LANDMARKS, heightOf: heightOf, heightText: heightText,
    landmarksPassed: landmarksPassed, nextLandmark: nextLandmark,
    LEVELS: LEVELS, levelRule: levelRule, itemWeight: itemWeight, BOOSTS: BOOSTS, isBoost: isBoost,
    itemById: itemById, gradeName: gradeName, rollItem: rollItem, rollSpawn: rollSpawn,
    spawnInterval: spawnInterval, slotCount: slotCount, levelFor: levelFor,
    expandWidth: expandWidth, precisionTol: precisionTol, perfectTolFor: perfectTolFor
  };
})();

/* ===================== 함수 한 줄 설명 =====================
 * sinTurn(u)               : 1회전 단위 결정적 사인(x^13 테일러, 오차 1e-7 이하).
 * rng(seed,stream,index)   : uint32 세 값 혼합 기반 결정적 [0,1) PRNG 함수 반환.
 * STREAM                   : 난수 스트림 상수 {CHAOS,ITEM,INTERVAL,SNOW,BONUS,POS}.
 * stageFor(floor)          : 층(1~)의 스테이지 {index,name,from,to,climates}. 61층+는 index 7 혼돈.
 * chaosClimates(r)         : 혼돈용 서로 다른 기후 2개(폭풍+바람 짝 제외).
 * climateFor(floor,seed)   : 그 층의 기후 배열(순수 함수). 61층+는 rng(seed,STREAM.CHAOS,block) 사용.
 * climateScale(floor)      : 스테이지 진입 3층 0.65, 이후 1. 혼돈(61+)은 최대 0.8.
 * bandFor(floor)           : 배경 고도 밴드 {index,id,name,from,to,sub} (sky/dusk/night/space).
 * hasClimate(list,id)      : 기후 포함 여부(storm은 wind 포함으로 간주).
 * windAmp(w)               : 바람 진폭 = 폭의 8%.
 * windOffset(w,tSec)       : 주기 2.0초 사인 바람 흔들림 x 오프셋(sinTurn 사용).
 * windDirFor(floor)        : 바람 방향 ±1 (5층마다 교대: +1 오른쪽 / -1 왼쪽).
 * windDiffFor(floor)       : 순풍↔역풍 속도 차이 비율 d (스테이지2 0.10 → 스테이지마다 +0.04 → 상한 0.30).
 * windSpeedMult(f,dir,cl)  : 풍향 활성 시 순풍 1+d/2, 역풍 1-d/2, 아니면 1.
 * snowSlip(w,dir)          : 눈 미끄러짐 거리 = 폭 12% × 방향(±1).
 * snowDir(r)               : 눈 미끄러짐 방향 ±1 추첨.
 * burnWidth(w)             : 화염벽 접촉 후 폭(90%).
 * burnOnce(w)              : 화염벽 1회 접촉 폭 감소(10% 감소, 하한 FIRE_MIN_W=20px).
 * touchesWall(x,w,W)       : 판이 좌우 벽에 닿았는지.
 * orbitOffset(tSec,w)      : 무중력 궤도 x 오프셋(진폭 폭의 22%, 주기 2.8초, sinTurn 사용).
 * moveSpeed(floor,mods)    : 이동 속도 px/s (142 + min((f-1)*2.5,160), 폭풍 ×1.18·ease, 감속 ×0.7).
 * rhythmMult(tSec,floor)   : 미세 리듬 배율 1±4%(주기 5.2초, 4층부터 8층에 걸쳐 램프, sinTurn 사용), 3층 이하 1.
 * fallSpeed(floor,mods)    : 낙하 속도 px/s (무중력 ×0.9).
 * resolve(...)             : 겹침/절단 판정 + PERFECT 시 폭 +12(최대 204, 중심 유지), MIN_W 미만 'thin'.
 * isNearMiss(res,prevW)    : 비PERFECT 성공 중 남은 폭 ≤ 직전 폭 22%이면 true.
 * posAfter(x,vx,dt,w,W)    : 벽 반사를 반영한 dt초 뒤 x(프레임 사이 탭 보간).
 * advanceFly(x,vx,dt,w,W)  : dt초 진행 + 벽 반사 횟수/좌우 기록 {x,vx,bounces,sides}.
 * isStageBonusFloor(floor) : 격스테이지 클리어(20·40·60…) 여부.
 * contactBonusRate(b)      : 원터치 보너스율 max(0, 1.0 - b*0.10) (0회 100% … 10회+ 0%).
 * contactBonusPoints(p,b)  : 착지 점수 p × 원터치 보너스율(반올림).
 * comboMult(combo)         : 콤보 배수 1/1.2/1.5/2/3/5/8.
 * comboLabel(combo)        : 화면 표기 문자열('' ~ 'FEVER').
 * isFever(combo)           : FEVER(×8) 여부.
 * milestoneBonus(combo)    : 5/10/20/30 콤보 마일스톤 보너스, 없으면 0.
 * nextComboAt(combo)       : 다음 콤보 단계 임계 n(없으면 15).
 * feverProgress(combo)     : 현재 단계→다음 단계 진행도 0~1(15 이상 1).
 * floorPoints(perfect,c)   : 층 점수 100 (+PERFECT 100), 콤보 배수 적용.
 * nearMissPoints(c)        : 아슬아슬 보너스 50 × 콤보 배수(반올림).
 * stageClearPoints(c)      : 스테이지 클리어 1000 × 콤보 배수.
 * floorBadgeBonus(floor)   : 층 돌파 배지 보너스(10/20/30/50/75/100층), 없으면 0.
 * isStageClear(floor)      : 10층 단위 스테이지 클리어 층인지.
 * coinFor(kind)            : floor/perfect/stage/gold → 받는 스타(1/1/5/20).
 * blockBand/blockBase/blockLose : 판 색 추첨, 색별 기본 점수(특수 ×10), 접촉·화상 감점.
 * landPoints(pts,perfect,c): 놓은 판 점수 = 판 점수 × 콤보, PERFECT 두 배.
 * gustFor(seed,n,k)         : n번째 돌풍의 방향·시간(틱)·세기.
 * galeFor(seed,zone,floor) : 태풍 위치(±1)와 등급(0~2).
 * tiltFor(seed,floor)      : 보스 고양이 기울기 종류·각도.
 * ticketChance(floor)      : 이어하기권 등장 확률 0.1% → 1%(100층).
 * ITEMS                    : 아이템 정의(§2-2). 한 줄 더하면 추첨·도감에 함께 나온다.
 * SPECIALS / specialById   : 특수블록 4종(재생·자석·강철·행운).
 * LANDMARKS                : 높이 랜드마크 10곳. heightOf(층)=층×2m, landmarksPassed(층)=넘은 수.
 * itemById(id)             : id로 아이템 정의 조회(없으면 null).
 * gradeName(grade)         : 등급 표시명 일반/희귀/황금.
 * LEVELS / levelRule(층)   : 높이별 균형표(아이템 간격·황금 스타·폭탄·번개·소행성).
 * itemWeight(item,층)      : 그 높이에서 아이템이 뽑힐 비중.
 * rollItem(r,층)           : 비중대로 아이템 하나.
 * rollSpawn(r,층)          : 황금 스타 {item,golden:true}, 아니면 rollItem {item,golden:false}.
 * spawnInterval(r,층)      : 다음 하늘 아이템까지 층 간격.
 * BOOSTS                   : 시작할 때 들고 가는 1회용 아이템.
 * slotCount(level)         : 항상 3.
 * levelFor(totalFloors)    : 누적 층 10층마다 레벨 +1.
 * expandWidth(w)           : 확장 아이템 폭 ×1.3.
 * precisionTol(tol)        : 정밀 안경 PERFECT 허용 오차 ×1.3.
 */
