/* 한 뼘 쌓기 v3 — HBBg (배경 캔버스 연출 모듈, ES5)
 * #bg 캔버스(z-index 0)에 고도 밴드 4종(sky/dusk/night/space)과 이벤트를 그린다.
 * 정본: CONTRACT-v3.md §0, §1-1, §3. 외부 리소스 없음, 예외 절대 비전파.
 */
var HBBg = (function () {
  'use strict';

  /* ===================== 1. 상수 · 고도 밴드 · 팔레트 ===================== */
  var BANDS = [
    {index: 0, id: 'sky', name: '도심 하늘', from: 1, to: 12, sub: '뭉게구름 · 풍선 · 새 떼'},
    {index: 1, id: 'dusk', name: '상공 노을', from: 13, to: 32, sub: '비행기 비행운 · 열기구 · 노을 · 무지개'},
    {index: 2, id: 'night', name: '성층권 밤하늘', from: 33, to: 60, sub: '별 · 별똥별 · 오로라'},
    {index: 3, id: 'space', name: '심우주', from: 61, to: 9999, sub: 'UFO · 행성 · 달 · 인공위성'}
  ];

  // 밴드별 3단 하늘 그라데이션 RGB [상단, 중단, 하단]
  var SKY_GRAD = [
    [[106, 178, 232], [178, 221, 245], [247, 238, 216]], // sky: 맑은 파랑 → 연하늘 → 연한 크림
    [[86, 72, 130], [216, 122, 138], [244, 176, 122]],   // dusk: 보라 → 분홍 → 주황 노을
    [[14, 21, 53], [29, 35, 82], [53, 43, 99]],          // night: 짙은 남색 → 성층권 남보라
    [[5, 7, 20], [14, 13, 38], [27, 20, 56]]             // space: 거의 검은 심우주 남보라
  ];

  // 이벤트 종류별 최소 쿨다운(초) 및 소속 밴드 인덱스
  var EVENT_META = {
    balloon: {band: 0, cd: 8.5, minGap: 7.5, maxGap: 13.0},
    bird: {band: 0, cd: 10.5, minGap: 9.5, maxGap: 15.5},
    plane: {band: 1, cd: 12.0, minGap: 11.0, maxGap: 18.0},
    hotair: {band: 1, cd: 11.0, minGap: 10.0, maxGap: 16.5},
    shooting: {band: 2, cd: 6.5, minGap: 5.5, maxGap: 10.5},
    ufo: {band: 3, cd: 14.5, minGap: 13.0, maxGap: 21.0},
    satellite: {band: 3, cd: 11.5, minGap: 10.5, maxGap: 17.5}
  };

  var EVENT_KINDS = ['balloon', 'bird', 'plane', 'hotair', 'shooting', 'ufo', 'satellite'];
  var BALLOON_COLS = ['#EE7B7B', '#F4B960', '#7CC9A6', '#79B6E8', '#C69CE2', '#F29AB3'];
  var HOTAIR_COLS = [
    ['#E87461', '#F7D08A'], ['#6EA8DC', '#F4E8C1'], ['#C689D4', '#F5B8C8'], ['#67B99A', '#F3DC8B']
  ];
  var RAINBOW_COLS = [
    'rgba(240,122,122,0.16)', 'rgba(244,168,108,0.15)', 'rgba(244,218,120,0.14)',
    'rgba(140,210,162,0.14)', 'rgba(122,182,232,0.14)', 'rgba(168,142,222,0.14)'
  ];
  var MAX_ENTITIES = 28; // 정적 별(72)+구름(10)+성운(3)+동적(28) <= 113 (< 상한 120)
  var TRAIL_CAP = 26;

  /* ===================== 2. 순수 수학 · 난수 · 밴드 계산 ===================== */
  // 값을 [lo, hi] 범위로 제한
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  // 선형 보간
  function lerp(a, b, t) { return a + (b - a) * t; }

  // 0~1 부드러운 S곡선 보간
  function smoothstep(t) {
    var x = clamp(t, 0, 1);
    return x * x * (3 - 2 * x);
  }

  // 시드 기반 결정론적 난수 생성기 (Mulberry32, ES5)
  function makeRng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul ? Math.imul(s ^ (s >>> 15), 1 | s) : ((s ^ (s >>> 15)) * (1 | s)) | 0;
      t = (t + (Math.imul ? Math.imul(t ^ (t >>> 7), 61 | t) : ((t ^ (t >>> 7)) * (61 | t)) | 0)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 층수에 해당하는 고도 밴드 반환 (HBCore.bandFor와 동일 규칙)
  function bandFor(floor) {
    var f = Math.max(1, Math.floor(floor || 1));
    var b = BANDS[BANDS.length - 1];
    for (var i = 0; i < BANDS.length; i++) {
      if (f >= BANDS[i].from && f <= BANDS[i].to) { b = BANDS[i]; break; }
    }
    return {index: b.index, id: b.id, name: b.name, from: b.from, to: b.to, sub: b.sub};
  }

  // 층수 기준 경계 ±2층 크로스페이드 가중치 4개를 out 배열에 기록
  function computeWeights(f, out) {
    var t01 = smoothstep((f - 10.5) / 4.0);
    var t12 = smoothstep((f - 30.5) / 4.0);
    var t23 = smoothstep((f - 58.5) / 4.0);
    out[0] = 1 - t01;
    out[1] = t01 * (1 - t12);
    out[2] = t12 * (1 - t23);
    out[3] = t23;
  }

  // 4개 밴드 가중치로 stopIdx(0상/1중/2하) RGB 혼합 문자열 반환
  function blendSkyStop(weights, stopIdx) {
    var r = 0, g = 0, b = 0, i, w, col;
    for (i = 0; i < 4; i++) {
      w = weights[i];
      if (w <= 0.0001) continue;
      col = SKY_GRAD[i][stopIdx];
      r += col[0] * w;
      g += col[1] * w;
      b += col[2] * w;
    }
    return 'rgb(' + Math.round(r) + ',' + Math.round(g) + ',' + Math.round(b) + ')';
  }

  // ES5 호환 타원 경로 생성
  function ellipsePath(ctx, cx, cy, rx, ry, rot) {
    ctx.save();
    ctx.translate(cx, cy);
    if (rot) ctx.rotate(rot);
    ctx.scale(rx, ry);
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.restore();
  }

  // ES5 호환 둥근 사각형 경로 생성
  function roundRectPath(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  /* ===================== 3. 배경 인스턴스 생성 ===================== */
  // 빈 no-op 인스턴스 반환 (ctx가 없거나 초기화 실패 시)
  function createNoop() {
    var noop = function () {};
    return {resize: noop, setFloor: noop, setEnv: noop, update: noop, draw: noop, trigger: noop};
  }

  // 배경 컨트롤러 인스턴스 생성
  function create(canvasEl, opts) {
    var ctx = null;
    try {
      if (canvasEl && canvasEl.getContext) ctx = canvasEl.getContext('2d');
    } catch (e0) { ctx = null; }
    if (!ctx) return createNoop();

    var onEventCb = (opts && typeof opts.onEvent === 'function') ? opts.onEvent : null;
    var W = 375, H = 812, DPR = 1;
    var targetFloor = 1, displayFloor = 1, primaryBand = 0;
    var weights = [1, 0, 0, 0];
    var env = {fever: false, paused: false, tintR: 0, tintG: 0, tintB: 0, tintA: 0};
    var curTint = {r: 0, g: 0, b: 0, a: 0, feverA: 0};
    var animT = 0, hasUpdated = false;

    // 이벤트 쿨다운·타이머 상태
    var lastEventAt = {};
    var nextSpawnAt = {};
    var i;
    for (i = 0; i < EVENT_KINDS.length; i++) {
      lastEventAt[EVENT_KINDS[i]] = -999;
      nextSpawnAt[EVENT_KINDS[i]] = 3.0 + i * 1.1;
    }

    // 시드 기반 정적 오브젝트 풀 (별 72개, 구름 10개, 성운 3개)
    var stars = [];
    var clouds = [];
    var nebulae = [];
    var entities = [];
    var rand = makeRng(20260321);

    // 시드 기반 별·구름·성운 초기 배치
    function initStatic() {
      var rng = makeRng(774913);
      var k, layer, yBias;
      // 별 72개 (앞 46개는 night+space 공용, 뒤 26개는 space 전용 촘촘 별)
      for (k = 0; k < 72; k++) {
        yBias = rng();
        stars.push({
          nx: rng(),
          ny: Math.pow(yBias, 1.25) * 0.86 + 0.02,
          r: (k < 46 ? 0.85 : 0.65) + rng() * 1.35,
          phase: rng() * Math.PI * 2,
          freq: 1.2 + rng() * 2.4,
          spaceOnly: k >= 46,
          tint: rng() < 0.25 ? '#CFE6FF' : (rng() < 0.5 ? '#FFF3D2' : '#FFFFFF')
        });
      }
      // 뭉게구름 10개 (3개 패럴랙스 레이어: 0원경 4개, 1중경 3개, 2근경 3개)
      for (k = 0; k < 10; k++) {
        layer = k < 4 ? 0 : (k < 7 ? 1 : 2);
        clouds.push({
          x: rng(),
          y: 0.09 + layer * 0.13 + rng() * 0.14,
          scale: 0.58 + layer * 0.24 + rng() * 0.22,
          speed: 0.005 + layer * 0.0055 + rng() * 0.003,
          layer: layer,
          puffs: 3 + (k % 2)
        });
      }
      // 심우주 성운 3개
      nebulae.push({nx: 0.22, ny: 0.28, rx: 0.34, ry: 0.16, col: 'rgba(130,86,214,0.16)', phase: 0.4});
      nebulae.push({nx: 0.78, ny: 0.18, rx: 0.30, ry: 0.15, col: 'rgba(58,158,196,0.14)', phase: 2.1});
      nebulae.push({nx: 0.52, ny: 0.42, rx: 0.38, ry: 0.14, col: 'rgba(196,86,154,0.11)', phase: 4.3});
    }
    initStatic();

    /* ===================== 4. 이벤트 스폰 · 콜백 · 예약 ===================== */
    // 새 이벤트 발생 시 onEvent 콜백을 안전하게 호출
    function notifyEvent(kind) {
      lastEventAt[kind] = animT;
      if (!onEventCb) return;
      try { onEventCb(kind); } catch (e) {}
    }

    // 현재 밴드 전환 시 새 밴드 이벤트 타이머를 앞당겨 재예약
    function resetEventTimers(bandIdx) {
      var k, kind, meta;
      for (k = 0; k < EVENT_KINDS.length; k++) {
        kind = EVENT_KINDS[k];
        meta = EVENT_META[kind];
        if (meta.band === bandIdx) {
          nextSpawnAt[kind] = animT + 1.6 + rand() * 3.8;
        } else {
          nextSpawnAt[kind] = animT + meta.minGap + rand() * 4.0;
        }
      }
    }

    // 특정 종류의 활성 엔티티 개수 계산
    function countKind(kind) {
      var c = 0, k;
      for (k = 0; k < entities.length; k++) {
        if (entities[k].kind === kind) c += 1;
      }
      return c;
    }

    // 화면 좌/우 가장자리 중 블록 중앙을 피한 X 좌표 선택
    function pickSideX() {
      return rand() < 0.5 ? (0.08 + rand() * 0.22) * W : (0.70 + rand() * 0.22) * W;
    }

    // 엔티티 1개 추가 (상한 초과 시 가장 오래된 동적 엔티티 제거)
    function pushEntity(ent) {
      if (entities.length >= MAX_ENTITIES) entities.shift();
      entities.push(ent);
    }

    // 이벤트 종류별 시각 엔티티 생성 (forced=true면 밴드 무관 가시화)
    function spawnKind(kind, forced) {
      var meta = EVENT_META[kind];
      if (!meta) return false;
      var dir, startX, startY, k, n, pts, colPair;

      if (kind === 'balloon') {
        n = 2 + (rand() < 0.45 ? 1 : 0);
        startX = pickSideX();
        for (k = 0; k < n; k++) {
          pushEntity({
            kind: 'balloon', band: 0, forced: !!forced,
            x: clamp(startX + (k - 1) * (20 + rand() * 14), 22, W - 22),
            y: H + 26 + k * 24,
            vx: (rand() - 0.5) * 6,
            vy: -(24 + rand() * 14),
            r: 11 + rand() * 5,
            col: BALLOON_COLS[Math.floor(rand() * BALLOON_COLS.length)],
            phase: rand() * Math.PI * 2,
            age: 0, maxAge: 90
          });
        }
      } else if (kind === 'bird') {
        dir = rand() < 0.5 ? 1 : -1;
        startX = dir > 0 ? -45 : W + 45;
        startY = H * (0.14 + rand() * 0.22);
        pushEntity({
          kind: 'bird', band: 0, forced: !!forced,
          x: startX, y: startY,
          vx: dir * (44 + rand() * 20),
          vy: (rand() - 0.5) * 6,
          dir: dir,
          count: 5,
          phase: rand() * Math.PI * 2,
          age: 0, maxAge: 24
        });
      } else if (kind === 'plane') {
        dir = rand() < 0.5 ? 1 : -1;
        startX = dir > 0 ? -36 : W + 36;
        startY = H * (0.14 + rand() * 0.20);
        pts = [];
        for (k = 0; k < TRAIL_CAP; k++) pts.push({x: startX, y: startY, a: 0});
        pushEntity({
          kind: 'plane', band: 1, forced: !!forced,
          x: startX, y: startY,
          vx: dir * (56 + rand() * 20),
          vy: (rand() - 0.5) * 10,
          dir: dir,
          trail: pts, trailHead: 0, trailTimer: 0,
          age: 0, maxAge: 22
        });
      } else if (kind === 'hotair') {
        if (!forced && countKind('hotair') >= 3) return false;
        dir = rand() < 0.5 ? 1 : -1;
        colPair = HOTAIR_COLS[Math.floor(rand() * HOTAIR_COLS.length)];
        pushEntity({
          kind: 'hotair', band: 1, forced: !!forced,
          x: dir > 0 ? -28 : W + 28,
          y: H * (0.20 + rand() * 0.26),
          vx: dir * (11 + rand() * 8),
          vy: 0,
          scale: 0.8 + rand() * 0.35,
          c1: colPair[0], c2: colPair[1],
          phase: rand() * Math.PI * 2,
          age: 0, maxAge: 120
        });
      } else if (kind === 'shooting') {
        dir = rand() < 0.5 ? 1 : -1;
        startX = dir > 0 ? W * (0.10 + rand() * 0.45) : W * (0.45 + rand() * 0.45);
        startY = H * (0.06 + rand() * 0.24);
        pushEntity({
          kind: 'shooting', band: 2, forced: !!forced,
          x: startX, y: startY,
          vx: dir * (250 + rand() * 110),
          vy: 145 + rand() * 85,
          len: 54 + rand() * 34,
          age: 0, maxAge: 1.05 + rand() * 0.35
        });
      } else if (kind === 'ufo') {
        if (!forced && countKind('ufo') >= 1) return false;
        dir = rand() < 0.5 ? 1 : -1;
        pushEntity({
          kind: 'ufo', band: 3, forced: !!forced,
          x: dir > 0 ? -48 : W + 48,
          y: H * (0.17 + rand() * 0.14),
          vx: dir * (34 + rand() * 14),
          dir: dir,
          phase: rand() * Math.PI * 2,
          beamPhase: 0,
          age: 0, maxAge: 26
        });
      } else if (kind === 'satellite') {
        if (!forced && countKind('satellite') >= 2) return false;
        dir = rand() < 0.5 ? 1 : -1;
        pushEntity({
          kind: 'satellite', band: 3, forced: !!forced,
          x: dir > 0 ? -34 : W + 34,
          y: H * (0.13 + rand() * 0.25),
          vx: dir * (22 + rand() * 12),
          vy: (rand() - 0.5) * 7,
          tilt: (rand() - 0.5) * 0.5,
          phase: rand() * Math.PI * 2,
          age: 0, maxAge: 120
        });
      } else {
        return false;
      }

      notifyEvent(kind);
      return true;
    }

    // 현재 활성 밴드별 이벤트 쿨다운을 확인해 자연 발생 처리
    function tickEventScheduler() {
      var k, kind, meta;
      for (k = 0; k < EVENT_KINDS.length; k++) {
        kind = EVENT_KINDS[k];
        meta = EVENT_META[kind];
        if (weights[meta.band] < 0.45) continue;
        if (animT < nextSpawnAt[kind]) continue;
        if (animT - lastEventAt[kind] < meta.cd) continue;
        spawnKind(kind, false);
        nextSpawnAt[kind] = animT + meta.minGap + rand() * (meta.maxGap - meta.minGap);
      }
    }

    /* ===================== 5. 환경 색조 · 엔티티 갱신 ===================== */
    // 기후 배열을 미세 색조 RGBA 목표값으로 변환
    function computeClimateTint(climates) {
      var r = 0, g = 0, b = 0, a = 0, cnt = 0, k, c;
      if (climates && climates.length) {
        for (k = 0; k < climates.length; k++) {
          c = climates[k];
          if (c === 'snow') { r += 150; g += 196; b += 242; a += 0.14; cnt++; }
          else if (c === 'fire') { r += 244; g += 126; b += 58; a += 0.15; cnt++; }
          else if (c === 'storm') { r += 36; g += 48; b += 74; a += 0.22; cnt++; }
          else if (c === 'gravity') { r += 142; g += 102; b += 224; a += 0.15; cnt++; }
          else if (c === 'wind') { r += 186; g += 222; b += 244; a += 0.06; cnt++; }
        }
      }
      if (cnt > 0) {
        env.tintR = r / cnt;
        env.tintG = g / cnt;
        env.tintB = b / cnt;
        env.tintA = Math.min(0.24, a / cnt);
      } else {
        env.tintR = 0; env.tintG = 0; env.tintB = 0; env.tintA = 0;
      }
    }

    // 동적 엔티티 위치·수명·비행운 갱신 및 화면 밖 정리
    function updateEntities(dt) {
      var k, e, out, m, pt;
      for (k = entities.length - 1; k >= 0; k--) {
        e = entities[k];
        e.age += dt;
        out = e.age > e.maxAge;

        if (e.kind === 'balloon') {
          e.x += (e.vx + Math.sin(animT * 1.4 + e.phase) * 9) * dt;
          e.y += e.vy * dt;
          if (e.y < -56) out = true;
        } else if (e.kind === 'bird') {
          e.x += e.vx * dt;
          e.y += (e.vy + Math.sin(animT * 2.0 + e.phase) * 5) * dt;
          if ((e.dir > 0 && e.x > W + 90) || (e.dir < 0 && e.x < -90)) out = true;
        } else if (e.kind === 'plane') {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          e.trailTimer += dt;
          if (e.trailTimer >= 0.075) {
            e.trailTimer = 0;
            pt = e.trail[e.trailHead];
            pt.x = e.x - e.dir * 8;
            pt.y = e.y;
            pt.a = 1;
            e.trailHead = (e.trailHead + 1) % TRAIL_CAP;
          }
          for (m = 0; m < TRAIL_CAP; m++) {
            if (e.trail[m].a > 0) e.trail[m].a = Math.max(0, e.trail[m].a - dt * 0.42);
          }
          if ((e.dir > 0 && e.x > W + 180) || (e.dir < 0 && e.x < -180)) out = true;
        } else if (e.kind === 'hotair') {
          e.x += e.vx * dt;
          e.y += Math.sin(animT * 0.9 + e.phase) * 6 * dt;
          if ((e.vx > 0 && e.x > W + 64) || (e.vx < 0 && e.x < -64)) out = true;
        } else if (e.kind === 'shooting') {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          if (e.x < -120 || e.x > W + 120 || e.y > H + 80) out = true;
        } else if (e.kind === 'ufo') {
          e.x += e.vx * dt;
          e.y += Math.sin(animT * 2.2 + e.phase) * 9 * dt;
          e.beamPhase = 0.5 + 0.5 * Math.sin(animT * 3.2 + e.phase);
          if ((e.dir > 0 && e.x > W + 84) || (e.dir < 0 && e.x < -84)) out = true;
        } else if (e.kind === 'satellite') {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          if ((e.vx > 0 && e.x > W + 64) || (e.vx < 0 && e.x < -64)) out = true;
        }

        if (out) entities.splice(k, 1);
      }
    }

    /* ===================== 6. 그리기: 하늘 · 별 · 성운 · 천체 · 오로라 ===================== */
    // 3단 하늘 그라데이션 채우기
    function drawSkyGrad() {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, blendSkyStop(weights, 0));
      g.addColorStop(0.54, blendSkyStop(weights, 1));
      g.addColorStop(1, blendSkyStop(weights, 2));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    // 심우주 성운 및 밤하늘/우주 별 그리기
    function drawStarsAndNebulae(t) {
      var nightW = weights[2], spaceW = weights[3];
      var baseStarW = clamp(nightW + spaceW, 0, 1);
      var k, n, g, st, tw, a;

      // 심우주 성운 (space 밴드)
      if (spaceW > 0.01) {
        ctx.save();
        for (k = 0; k < nebulae.length; k++) {
          n = nebulae[k];
          var cx = (n.nx + Math.sin(t * 0.08 + n.phase) * 0.03) * W;
          var cy = n.ny * H;
          var rad = Math.max(W * n.rx, H * n.ry);
          g = ctx.createRadialGradient(cx, cy, rad * 0.05, cx, cy, rad);
          g.addColorStop(0, n.col);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = spaceW * 0.85;
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 반짝이는 별 (시드 고정 배치, 사인파 알파)
      if (baseStarW > 0.01) {
        ctx.save();
        for (k = 0; k < stars.length; k++) {
          st = stars[k];
          a = st.spaceOnly ? spaceW : baseStarW;
          if (a <= 0.01) continue;
          tw = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(t * st.freq + st.phase));
          ctx.globalAlpha = a * tw * 0.86;
          ctx.fillStyle = st.tint;
          ctx.beginPath();
          ctx.arc(st.nx * W, st.ny * H, st.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // 도심 하늘 해, 노을 큰 해, 무지개 아치, 밤하늘 초승달 그리기
    function drawCelestials(t) {
      var skyW = weights[0], duskW = weights[1], nightW = weights[2];
      var sx, sy, g, r, k;

      // 도심 하늘 해 (우상단)
      if (skyW > 0.01) {
        sx = W * 0.81; sy = H * 0.14;
        r = 25 + Math.sin(t * 1.1) * 1.5;
        ctx.save();
        ctx.globalAlpha = skyW * 0.85;
        g = ctx.createRadialGradient(sx, sy, r * 0.4, sx, sy, r * 3.1);
        g.addColorStop(0, 'rgba(255,246,204,0.85)');
        g.addColorStop(0.45, 'rgba(255,232,160,0.28)');
        g.addColorStop(1, 'rgba(255,232,160,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(sx, sy, r * 3.1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#FFF6D4';
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // 상공 노을: 낮게 깔린 큰 해 + 옅은 무지개 아치
      if (duskW > 0.01) {
        ctx.save();
        // 옅은 무지개 아치 (상~중단, 하단 중앙 방해 없음)
        ctx.globalAlpha = duskW * 0.85;
        var rbx = W * 0.50, rby = H * 0.62, rbr = Math.min(W, H) * 0.56;
        ctx.lineWidth = 7;
        for (k = 0; k < RAINBOW_COLS.length; k++) {
          ctx.strokeStyle = RAINBOW_COLS[k];
          ctx.beginPath();
          ctx.arc(rbx, rby, rbr - k * 6.5, Math.PI * 1.12, Math.PI * 1.88);
          ctx.stroke();
        }
        // 낮게 깔린 큰 해 (우측 중단, 중앙 하단 회피)
        sx = W * 0.78; sy = H * 0.52; r = 42;
        ctx.globalAlpha = duskW * 0.82;
        g = ctx.createRadialGradient(sx, sy, r * 0.3, sx, sy, r * 2.9);
        g.addColorStop(0, 'rgba(255,214,152,0.82)');
        g.addColorStop(0.45, 'rgba(248,148,112,0.30)');
        g.addColorStop(1, 'rgba(248,148,112,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(sx, sy, r * 2.9, 0, Math.PI * 2); ctx.fill();
        g = ctx.createLinearGradient(sx, sy - r, sx, sy + r);
        g.addColorStop(0, '#FFE4A8');
        g.addColorStop(1, '#F5986E');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // 성층권 밤하늘 초승달 (우상단, 두 곡선으로 크로스페이드 깔끔하게)
      if (nightW > 0.01) {
        sx = W * 0.80; sy = H * 0.16; r = 22;
        ctx.save();
        ctx.globalAlpha = nightW * 0.88;
        g = ctx.createRadialGradient(sx, sy, r * 0.4, sx, sy, r * 2.6);
        g.addColorStop(0, 'rgba(255,244,196,0.34)');
        g.addColorStop(1, 'rgba(255,244,196,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(sx, sy, r * 2.6, 0, Math.PI * 2); ctx.fill();

        ctx.translate(sx, sy);
        ctx.rotate(-0.28);
        ctx.fillStyle = '#FDF2C6';
        ctx.beginPath();
        ctx.arc(0, 0, r, -Math.PI * 0.5, Math.PI * 0.5, true);
        ctx.quadraticCurveTo(-r * 0.68, 0, 0, -r);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // 성층권 오로라 물결 띠 3겹 그리기 (FEVER 시 은은하게 강화)
    function drawAurora(t) {
      var nightW = weights[2];
      if (nightW <= 0.01) return;
      var boost = 1 + curTint.feverA * 2.4;
      var ribbons = [
        {y: 0.16, amp: 18, h: 68, sp: 0.45, ph: 0.0, c1: 'rgba(72,240,180,0.24)', c2: 'rgba(56,210,230,0.0)'},
        {y: 0.22, amp: 22, h: 74, sp: 0.36, ph: 2.1, c1: 'rgba(64,204,238,0.20)', c2: 'rgba(130,104,238,0.0)'},
        {y: 0.27, amp: 16, h: 58, sp: 0.52, ph: 4.0, c1: 'rgba(156,108,242,0.18)', c2: 'rgba(72,240,180,0.0)'}
      ];
      var i, rb, x, y0, g, steps = 14, dx = W / steps, s;

      ctx.save();
      for (i = 0; i < ribbons.length; i++) {
        rb = ribbons[i];
        y0 = H * rb.y;
        g = ctx.createLinearGradient(0, y0 - rb.h * 0.4, 0, y0 + rb.h);
        g.addColorStop(0, rb.c2);
        g.addColorStop(0.35, rb.c1);
        g.addColorStop(1, rb.c2);
        ctx.globalAlpha = clamp(nightW * 0.85 * boost, 0, 0.92);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, y0 + rb.h);
        for (s = 0; s <= steps; s++) {
          x = s * dx;
          ctx.lineTo(x, y0 + Math.sin(s * 0.55 + t * rb.sp + rb.ph) * rb.amp);
        }
        for (s = steps; s >= 0; s--) {
          x = s * dx;
          ctx.lineTo(x, y0 + rb.h + Math.cos(s * 0.45 + t * rb.sp * 0.8 + rb.ph) * (rb.amp * 0.55));
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    /* ===================== 7. 그리기: 구름 · 언덕 · 하늘/노을/밤 이벤트 ===================== */
    // 원경 부드러운 언덕 실루엣 및 3레이어 패럴랙스 뭉게구름 그리기
    function drawCloudsAndHills(t) {
      var skyW = weights[0], duskW = weights[1];
      var cloudW = clamp(skyW + duskW, 0, 1);
      if (cloudW <= 0.01) return;

      // 아주 은은한 원경 언덕 (하단 12%만, 중앙 시인성 유지)
      ctx.save();
      ctx.globalAlpha = cloudW * 0.24;
      ctx.fillStyle = duskW > skyW ? '#8E5A7A' : '#B7D4C5';
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(0, H * 0.90);
      ctx.quadraticCurveTo(W * 0.28, H * 0.85, W * 0.56, H * 0.91);
      ctx.quadraticCurveTo(W * 0.80, H * 0.95, W, H * 0.88);
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // 구름 색: sky는 밝은 흰/크림, dusk는 살구/분홍 노을빛으로 보간
      var mix = duskW / Math.max(0.001, skyW + duskW);
      var cr = Math.round(lerp(255, 252, mix));
      var cg = Math.round(lerp(254, 210, mix));
      var cb = Math.round(lerp(250, 198, mix));
      var fillCol = 'rgb(' + cr + ',' + cg + ',' + cb + ')';
      var k, cl, cx, cy, sc;

      ctx.save();
      ctx.fillStyle = fillCol;
      for (k = 0; k < clouds.length; k++) {
        cl = clouds[k];
        cx = ((cl.x + t * cl.speed) % 1.32 - 0.16) * W;
        cy = cl.y * H;
        sc = cl.scale * 26;
        ctx.globalAlpha = cloudW * (0.48 + cl.layer * 0.13);
        ctx.beginPath();
        ctx.arc(cx - sc * 0.72, cy + sc * 0.14, sc * 0.56, 0, Math.PI * 2);
        ctx.arc(cx - sc * 0.18, cy - sc * 0.14, sc * 0.76, 0, Math.PI * 2);
        ctx.arc(cx + sc * 0.46, cy - sc * 0.04, sc * 0.64, 0, Math.PI * 2);
        if (cl.puffs > 3) ctx.arc(cx + sc * 0.92, cy + sc * 0.18, sc * 0.46, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 색색 풍선 (끈 포함) 그리기
    function drawBalloon(e, a, t) {
      var r = e.r;
      ctx.save();
      ctx.globalAlpha = a * 0.78;
      // 물결치는 끈
      ctx.strokeStyle = 'rgba(130,110,95,0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(e.x, e.y + r * 1.18);
      ctx.quadraticCurveTo(
        e.x + Math.sin(t * 3.0 + e.phase) * 5,
        e.y + r * 1.18 + 14,
        e.x + Math.cos(t * 2.2 + e.phase) * 4,
        e.y + r * 1.18 + 28
      );
      ctx.stroke();
      // 매듭
      ctx.fillStyle = e.col;
      ctx.beginPath();
      ctx.moveTo(e.x - 2.5, e.y + r * 1.2);
      ctx.lineTo(e.x + 2.5, e.y + r * 1.2);
      ctx.lineTo(e.x, e.y + r * 0.95);
      ctx.closePath();
      ctx.fill();
      // 풍선 본체 + 하이라이트
      ellipsePath(ctx, e.x, e.y, r * 0.88, r * 1.08, 0);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.42)';
      ellipsePath(ctx, e.x - r * 0.30, e.y - r * 0.32, r * 0.22, r * 0.34, -0.35);
      ctx.fill();
      ctx.restore();
    }

    // V자 대형 새 떼 (날개짓) 그리기
    function drawBirdFlock(e, a, t) {
      var k, ox, oy, flap, s;
      ctx.save();
      ctx.globalAlpha = a * 0.68;
      ctx.strokeStyle = '#3C546E';
      ctx.lineWidth = 1.7;
      ctx.lineCap = 'round';
      for (k = 0; k < e.count; k++) {
        var rank = Math.ceil(k / 2);
        var side = (k % 2 === 1) ? -1 : 1;
        ox = e.x - e.dir * rank * 14;
        oy = e.y + (k === 0 ? 0 : side * rank * 9);
        flap = Math.sin(t * 7.8 + e.phase + k * 0.9) * 4.5;
        s = 6.2 - rank * 0.5;
        ctx.beginPath();
        ctx.moveTo(ox - s, oy - flap);
        ctx.quadraticCurveTo(ox - s * 0.4, oy - 3 - flap * 0.4, ox, oy);
        ctx.quadraticCurveTo(ox + s * 0.4, oy - 3 - flap * 0.4, ox + s, oy - flap);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 비행기와 점점 사라지는 비행운 그리기
    function drawPlane(e, a) {
      var k, idx, prevIdx, p1, p2;
      ctx.save();
      // 비행운 (링버퍼에서 연속 선분으로 그림)
      ctx.lineCap = 'round';
      for (k = 1; k < TRAIL_CAP; k++) {
        idx = (e.trailHead + k) % TRAIL_CAP;
        prevIdx = (e.trailHead + k - 1) % TRAIL_CAP;
        p1 = e.trail[prevIdx];
        p2 = e.trail[idx];
        if (p1.a <= 0.02 || p2.a <= 0.02) continue;
        if (Math.abs(p2.x - p1.x) > 40) continue;
        ctx.globalAlpha = a * p2.a * 0.58;
        ctx.strokeStyle = 'rgba(255,250,244,1)';
        ctx.lineWidth = 1.2 + p2.a * 2.2;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
      // 비행기 실루엣
      ctx.globalAlpha = a * 0.82;
      ctx.translate(e.x, e.y);
      ctx.rotate(Math.atan2(e.vy, e.vx));
      ctx.fillStyle = '#FFF7EE';
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-9, -2.2);
      ctx.lineTo(-10, 0);
      ctx.lineTo(-9, 2.2);
      ctx.closePath();
      ctx.fill();
      // 주날개 + 꼬리날개
      ctx.beginPath();
      ctx.moveTo(2, 0); ctx.lineTo(-4, -9.5); ctx.lineTo(-6, -9); ctx.lineTo(-2, 0);
      ctx.lineTo(-6, 9); ctx.lineTo(-4, 9.5); ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-7, 0); ctx.lineTo(-11, -4.5); ctx.lineTo(-12, -4); ctx.lineTo(-9.5, 0);
      ctx.lineTo(-12, 4); ctx.lineTo(-11, 4.5); ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 열기구 그리기
    function drawHotAir(e, a) {
      var s = e.scale;
      ctx.save();
      ctx.globalAlpha = a * 0.78;
      ctx.translate(e.x, e.y);
      ctx.scale(s, s);
      // 연결 줄
      ctx.strokeStyle = 'rgba(90,65,55,0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-4, 13); ctx.lineTo(-3, 21);
      ctx.moveTo(4, 13); ctx.lineTo(3, 21);
      ctx.stroke();
      // 바구니
      ctx.fillStyle = '#8C5B38';
      roundRectPath(ctx, -5, 20, 10, 7, 1.5);
      ctx.fill();
      // 풍선 본체
      ctx.fillStyle = e.c1;
      ctx.beginPath();
      ctx.arc(0, -3, 14, Math.PI * 0.82, Math.PI * 2.18);
      ctx.quadraticCurveTo(9, 10, 5, 14);
      ctx.lineTo(-5, 14);
      ctx.quadraticCurveTo(-9, 10, -11.8, 4.5);
      ctx.closePath();
      ctx.fill();
      // 중앙 세로 줄무늬
      ctx.fillStyle = e.c2;
      ellipsePath(ctx, 0, -2, 6.2, 14.5, 0);
      ctx.fill();
      ctx.restore();
    }

    // 별똥별(유성) 그리기
    function drawShootingStar(e, a) {
      var life = 1 - e.age / e.maxAge;
      if (life <= 0) return;
      var spd = Math.sqrt(e.vx * e.vx + e.vy * e.vy) || 1;
      var tx = e.x - (e.vx / spd) * e.len;
      var ty = e.y - (e.vy / spd) * e.len;
      var g = ctx.createLinearGradient(e.x, e.y, tx, ty);
      g.addColorStop(0, 'rgba(255,253,235,0.95)');
      g.addColorStop(0.35, 'rgba(176,222,255,0.55)');
      g.addColorStop(1, 'rgba(176,222,255,0)');

      ctx.save();
      ctx.globalAlpha = a * Math.min(1, life * 1.6) * 0.88;
      ctx.strokeStyle = g;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(e.x, e.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    /* ===================== 8. 그리기: 심우주 행성 · 달 · 위성 · UFO · 틴트 ===================== */
    // 심우주 고리 행성, 줄무늬 가스 행성, 크레이터 달 그리기
    function drawSpaceBodies(t) {
      var spW = weights[3];
      if (spW <= 0.01) return;
      var px, py, r, g;

      ctx.save();
      // 1) 고리 행성 (좌상단)
      px = W * 0.19; py = H * 0.22 + Math.sin(t * 0.35) * 3; r = 21;
      ctx.globalAlpha = spW * 0.82;
      ctx.strokeStyle = 'rgba(232,208,166,0.55)';
      ctx.lineWidth = 4.2;
      ctx.save();
      ctx.translate(px, py); ctx.rotate(-0.34);
      ctx.beginPath(); ctx.scale(1, 0.34); ctx.arc(0, 0, r * 1.85, Math.PI, Math.PI * 2); ctx.stroke();
      ctx.restore();

      g = ctx.createRadialGradient(px - r * 0.35, py - r * 0.35, r * 0.2, px, py, r);
      g.addColorStop(0, '#F0D7A7');
      g.addColorStop(0.65, '#C49A6C');
      g.addColorStop(1, '#6E5042');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();

      ctx.save();
      ctx.translate(px, py); ctx.rotate(-0.34);
      ctx.strokeStyle = 'rgba(244,224,186,0.72)';
      ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.scale(1, 0.34); ctx.arc(0, 0, r * 1.85, 0, Math.PI); ctx.stroke();
      ctx.restore();

      // 2) 줄무늬 가스 행성 (우측 중상단)
      px = W * 0.83; py = H * 0.35 + Math.cos(t * 0.3) * 3; r = 24;
      ctx.save();
      ctx.globalAlpha = spW * 0.78;
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = '#B87B6C';
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
      ctx.fillStyle = 'rgba(240,204,168,0.55)';
      ctx.fillRect(px - r, py - r * 0.65, r * 2, r * 0.28);
      ctx.fillRect(px - r, py - r * 0.05, r * 2, r * 0.24);
      ctx.fillStyle = 'rgba(136,78,88,0.55)';
      ctx.fillRect(px - r, py + r * 0.32, r * 2, r * 0.30);
      // 구면 음영
      g = ctx.createRadialGradient(px - r * 0.35, py - r * 0.35, r * 0.2, px, py, r * 1.1);
      g.addColorStop(0, 'rgba(255,250,240,0.22)');
      g.addColorStop(0.7, 'rgba(20,16,38,0.12)');
      g.addColorStop(1, 'rgba(12,10,28,0.62)');
      ctx.fillStyle = g;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
      ctx.restore();

      // 3) 심우주 보름달 (우상단)
      px = W * 0.76; py = H * 0.14; r = 16;
      ctx.globalAlpha = spW * 0.84;
      g = ctx.createRadialGradient(px, py, r * 0.3, px, py, r * 2.2);
      g.addColorStop(0, 'rgba(232,236,255,0.30)');
      g.addColorStop(1, 'rgba(232,236,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(px, py, r * 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#DCE2EE';
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(138,148,172,0.42)';
      ctx.beginPath(); ctx.arc(px - 5, py - 3, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(px + 5, py + 4, 2.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(px + 2, py - 6, 2.0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 인공위성 (태양전지판 + 점멸 불빛) 그리기
    function drawSatellite(e, a, t) {
      var blink = Math.sin(t * 6.5 + e.phase) > 0.25;
      ctx.save();
      ctx.globalAlpha = a * 0.84;
      ctx.translate(e.x, e.y);
      ctx.rotate(e.tilt);
      // 좌/우 태양전지판
      ctx.fillStyle = '#4B7EC2';
      ctx.strokeStyle = 'rgba(210,232,255,0.65)';
      ctx.lineWidth = 0.8;
      ctx.fillRect(-20, -4.5, 13, 9);
      ctx.strokeRect(-20, -4.5, 13, 9);
      ctx.fillRect(7, -4.5, 13, 9);
      ctx.strokeRect(7, -4.5, 13, 9);
      // 본체 + 안테나
      ctx.fillStyle = '#D7DCE8';
      roundRectPath(ctx, -5.5, -5.5, 11, 11, 2);
      ctx.fill();
      ctx.strokeStyle = '#C8D0E0';
      ctx.beginPath(); ctx.moveTo(0, -5.5); ctx.lineTo(0, -11); ctx.stroke();
      // 점멸 불빛
      ctx.fillStyle = blink ? '#FF6B7A' : '#5EE6D0';
      ctx.beginPath(); ctx.arc(0, -11.5, blink ? 2.4 : 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // 접시형 UFO (돔 · 외계 생명체 실루엣 · 아래로 퍼지는 빔) 그리기
    function drawUfo(e, a, t) {
      var g, k, lx, lit;
      ctx.save();
      ctx.translate(e.x, e.y);

      // 아래로 퍼지는 반투명 빔
      g = ctx.createLinearGradient(0, 6, 0, 74);
      g.addColorStop(0, 'rgba(110,248,214,' + (0.28 + e.beamPhase * 0.16).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(110,248,214,0)');
      ctx.globalAlpha = a * 0.85;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-10, 6);
      ctx.lineTo(10, 6);
      ctx.lineTo(29, 74);
      ctx.lineTo(-29, 74);
      ctx.closePath();
      ctx.fill();

      // 상단 투명 돔 + 외계 생명체 실루엣
      ctx.globalAlpha = a * 0.88;
      ctx.fillStyle = 'rgba(176,244,234,0.42)';
      ctx.beginPath();
      ctx.arc(0, -3, 12.5, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      // 외계 생명체 머리 + 큰 눈 2개
      ctx.fillStyle = '#53B88C';
      ellipsePath(ctx, 0, -7.2, 4.4, 5.2, 0);
      ctx.fill();
      ctx.fillStyle = '#14202C';
      ellipsePath(ctx, -1.8, -7.2, 1.2, 1.7, -0.25); ctx.fill();
      ellipsePath(ctx, 1.8, -7.2, 1.2, 1.7, 0.25); ctx.fill();

      // 접시 본체
      g = ctx.createLinearGradient(-24, -4, 24, 9);
      g.addColorStop(0, '#D4DEEE');
      g.addColorStop(0.5, '#9BA9C4');
      g.addColorStop(1, '#68748E');
      ctx.fillStyle = g;
      ellipsePath(ctx, 0, 1.5, 25, 7.5, 0);
      ctx.fill();

      // 둘레 점멸 램프 5개
      for (k = -2; k <= 2; k++) {
        lx = k * 8.2;
        lit = (Math.floor(t * 6) + k + 5) % 5 === 0;
        ctx.fillStyle = lit ? '#FFF394' : '#7BF2D6';
        ctx.beginPath();
        ctx.arc(lx, 2.2 + Math.abs(k) * 0.4, lit ? 2.1 : 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 동적 엔티티를 지정 종류 그룹으로 필터링해 그리기 (배열 생성 없음)
    function drawEntityGroup(group, t) {
      var k, e, a;
      for (k = 0; k < entities.length; k++) {
        e = entities[k];
        a = e.forced ? 1 : weights[e.band];
        if (a <= 0.02) continue;
        if (group === 0) {
          if (e.kind === 'balloon') drawBalloon(e, a, t);
          else if (e.kind === 'bird') drawBirdFlock(e, a, t);
          else if (e.kind === 'hotair') drawHotAir(e, a);
          else if (e.kind === 'plane') drawPlane(e, a);
        } else if (group === 1) {
          if (e.kind === 'shooting') drawShootingStar(e, a);
        } else if (group === 2) {
          if (e.kind === 'satellite') drawSatellite(e, a, t);
          else if (e.kind === 'ufo') drawUfo(e, a, t);
        }
      }
    }

    // 기후 미세 색조 및 FEVER 금빛 틴트 오버레이
    function drawEnvTint(t) {
      if (curTint.a > 0.003) {
        ctx.save();
        ctx.fillStyle = 'rgba(' + Math.round(curTint.r) + ',' + Math.round(curTint.g) + ',' +
          Math.round(curTint.b) + ',' + curTint.a.toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
      if (curTint.feverA > 0.003) {
        var fa = curTint.feverA * (0.85 + 0.15 * Math.sin(t * 4.2));
        var g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, 'rgba(255,214,102,' + (fa * 1.2).toFixed(3) + ')');
        g.addColorStop(0.55, 'rgba(255,204,88,' + (fa * 0.55).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(255,196,74,' + (fa * 0.85).toFixed(3) + ')');
        ctx.save();
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.restore();
      }
    }

    /* ===================== 9. 공개 컨트롤러 메서드 ===================== */
    // 캔버스 해상도 및 DPR 변환 설정
    function resize(w, h, dpr) {
      try {
        W = Math.max(160, Math.round(w || 375));
        H = Math.max(240, Math.round(h || 812));
        DPR = clamp(dpr || (typeof window !== 'undefined' && window.devicePixelRatio) || 1, 1, 2);
        canvasEl.width = Math.round(W * DPR);
        canvasEl.height = Math.round(H * DPR);
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      } catch (e) {}
    }

    // 현재 층수 반영 (경계 ±2층 블렌딩, 밴드 전환 시 이벤트 타이머 리셋)
    function setFloor(floor) {
      try {
        var f = Math.max(1, Number(floor) || 1);
        targetFloor = f;
        if (Math.abs(targetFloor - displayFloor) > 1.5) {
          displayFloor = targetFloor;
          computeWeights(displayFloor, weights);
        }
        var b = bandFor(f).index;
        if (b !== primaryBand) {
          primaryBand = b;
          resetEventTimers(b);
        }
      } catch (e) {}
    }

    // 게임 환경 상태(FEVER, 기후, 일시정지) 반영
    function setEnv(nextEnv) {
      try {
        if (!nextEnv) return;
        env.fever = !!nextEnv.fever;
        env.paused = !!nextEnv.paused;
        if (nextEnv.climate) computeClimateTint(nextEnv.climate);
      } catch (e) {}
    }

    // 배경 애니메이션·블렌딩·엔티티 프레임 갱신
    function update(dt, tSec) {
      try {
        if (env.paused) return;
        var d = (typeof dt === 'number' && isFinite(dt)) ? clamp(dt, 0, 0.05) : 0.016;
        animT += d;
        hasUpdated = true;

        // 층수 부드러운 보간 및 가중치 갱신
        if (Math.abs(targetFloor - displayFloor) > 0.005) {
          displayFloor += (targetFloor - displayFloor) * Math.min(1, d * 4.5);
        } else {
          displayFloor = targetFloor;
        }
        computeWeights(displayFloor, weights);

        // 기후/FEVER 색조 부드러운 보간
        var k = Math.min(1, d * 3.5);
        curTint.r = lerp(curTint.r, env.tintR, k);
        curTint.g = lerp(curTint.g, env.tintG, k);
        curTint.b = lerp(curTint.b, env.tintB, k);
        curTint.a = lerp(curTint.a, env.tintA, k);
        curTint.feverA = lerp(curTint.feverA, env.fever ? 0.11 : 0, k);

        tickEventScheduler();
        updateEntities(d);
      } catch (e) {}
    }

    // 배경 전체 1프레임 렌더링
    function draw(tSec) {
      try {
        var t = hasUpdated ? animT : (typeof tSec === 'number' ? tSec : 0);
        ctx.clearRect(0, 0, W, H);
        drawSkyGrad();
        drawStarsAndNebulae(t);
        drawCelestials(t);
        drawAurora(t);
        drawCloudsAndHills(t);
        drawEntityGroup(0, t);
        drawEntityGroup(1, t);
        drawSpaceBodies(t);
        drawEntityGroup(2, t);
        drawEnvTint(t);
      } catch (e) {}
    }

    // 지정 종류의 배경 이벤트를 즉시 연출
    function trigger(kind) {
      try {
        if (!EVENT_META[kind]) return;
        spawnKind(kind, true);
      } catch (e) {}
    }

    return {
      resize: resize,
      setFloor: setFloor,
      setEnv: setEnv,
      update: update,
      draw: draw,
      trigger: trigger
    };
  }

  return {
    BANDS: BANDS,
    bandFor: bandFor,
    create: create
  };
})();
