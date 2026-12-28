/* 한 뼘 쌓기 v3 — engine.js 1부 (골격: 레이아웃·판정·기후·점수·HUD·기록·루프·입력·boot). 2부가 meta* 훅을 채운다. ES5 */
(function () {
  'use strict';

  var C = HBCore.CFG;
  var PAL = [
    {a: '#F3C47E', b: '#E1A556', c: '#C6873C'}, {a: '#F3AC8E', b: '#DE8468', c: '#C2654C'},
    {a: '#BFD69E', b: '#9FB97E', c: '#809B60'}, {a: '#B2BEDA', b: '#8E9CC2', c: '#6F7EA6'},
    {a: '#DCB7D0', b: '#BF91B2', c: '#A2708F'}, {a: '#F4DE9A', b: '#E4C25E', c: '#C9A03C'}
  ];
  var BASE_COL = {a: '#B0855A', b: '#8D6238', c: '#6C4826'};
  var CL_NAME = {none: '맑음', wind: '바람', snow: '눈', fire: '화염', storm: '폭풍', gravity: '무중력'};
  var CL_IC = {none: '☀️', wind: '≈', snow: '❄️', fire: '🔥', storm: '⛈️', gravity: '🪐'};
  var STAGE_SUB = ['기후 효과 없음', '바람 방향 따라 빠르거나 느려져요', '쌓은 판이 미끄러져요', '벽에 닿을 때마다 판이 10% 타요',
    '더 빠르게, 바람까지', '궤도가 휘어요', ''];

  function $(id) { return document.getElementById(id); }
  var appEl = $('app'), stageEl = $('stage'), stackEl = $('stack'), canvasEl = $('fx'), layerEl = $('layer');
  var elScore = $('score'), elBest = $('best'), elFloor = $('floor'), elCombo = $('combo'), elCoin = $('coin');
  var elClimate = $('climate'), bannerEl = $('banner'), bannerTitle = $('bannerTitle'), bannerSub = $('bannerSub');
  var startEl = $('start'), overEl = $('over'), settingsEl = $('settings');
  var elOverMsg = $('overMsg'), elOverScore = $('overScore'), elOverBest = $('overBest'), elOverFloor = $('overFloor');
  var elOverStage = $('overStage'), elOverItems = $('overItems'), elNew = $('newRecord');
  var elOverCombo = $('overCombo'), elOverBestCombo = $('overBestCombo');
  var elFeverFill = $('feverFill'), elStageBadge = $('stageBadge'), elStageFill = $('stageFill');
  var elBtnMute = $('btnMute'), elItemHint = $('itemHint'), bgCanvas = $('bg');
  var elWindDir = $('windDir'), elWindArrow = $('windArrow'), elWindText = $('windText');
  var ctx2d = null, aimEl = null;
  try { if (canvasEl && canvasEl.getContext) ctx2d = canvasEl.getContext('2d'); } catch (e0) { ctx2d = null; }

  function nowMs() {
    try { return (window.performance && window.performance.now) ? window.performance.now() : Date.now(); }
    catch (e) { return Date.now(); }
  }
  function raf(fn) {
    if (window.requestAnimationFrame) window.requestAnimationFrame(fn);
    else setTimeout(function () { fn(nowMs()); }, 16);
  }
  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, String(v)); } catch (e) {} }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function trans(x, y) { return 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)'; }
  function removeEl(el) { try { if (el && el.parentNode) el.parentNode.removeChild(el); } catch (e) {} }
  function buzz(p) { try { HBAudio.vibrate(p); } catch (e) {} }

  /* ---------- 2부가 채울 훅 (기본값) ---------- */
  // 2부와 공유하는 아이템 상태
  var inv = [], runItems = [], fieldItems = [], nextItemAt = 0, ageSeq = 0;   // inv: [{id, dur, age}]
  var bg = null;                                                              // HBBg 인스턴스
  var guideOpenFlag = false, recordsOpenFlag = false, descOpenFlag = false;   // 2부가 갱신
  function metaReset() {}
  function metaOnLand(res, info) {}
  function metaOnPerfect(combo) {}
  function metaOnFail() { return false; }
  function metaOnStage(stage, floor) {}
  function metaOnFloor(landedFloor) {}
  function metaOnFrame(dt, t) {}
  function metaTol() { return HBCore.CFG.PERFECT_TOL; }
  function metaForcePerfect() { return false; }
  function metaSlow() { return false; }
  function metaOnTap() { return false; }
  function renderSlots() {}
  function acquireItem(item, source) {}
  function bindExtraUi() {}
  function updateFieldItems(dt, t) {}
  function onBgEvent(kind) {}

  var toastTk = 0;
  function toast(text) {   // 2부가 같은 이름으로 재정의해도 됨
    var el = $('toast');
    if (!el) return;
    el.textContent = text;
    el.classList.add('on');
    var tk = ++toastTk;
    setTimeout(function () { if (tk === toastTk) el.classList.remove('on'); }, 1400);
  }

  // 방화 장갑·미끄럼 방지 같은 1회 방어 아이템 소모(보유 시 true)
  function useGuard(id) {
    for (var i = 0; i < inv.length; i++) {
      if (inv[i].id === id) {
        inv[i].dur -= 1;
        if (inv[i].dur <= 0) inv.splice(i, 1);
        renderSlots();
        var itG = HBCore.itemById(id);
        toast((itG ? itG.name : id) + ' 사용');
        try { HBAudio.itemUse(); } catch (eG) {}
        return true;
      }
    }
    return false;
  }

  /* ---------- 상태 ---------- */
  var W = 0, H = 0, DPR = 1, BLK_H = C.BLK_H, BASE_H = 28, FLY_GAP = C.FLY_GAP;
  var baseBottom = 0, camY = 0, camTarget = 0;
  var shakeMag = 0, shakeDur = 0.001, shakeLeft = 0, sx = 0, sy = 0;
  var zoom = 1, zoomTarget = 1, zoomUntil = 0;
  var blocks = [], floors = 0, score = 0, combo = 0, coins = 0;
  var best = 0, bestFloor = 0, totalFloors = 0, plays = 0, bestCombo = 0, recentRuns = [];
  var runBestCombo = 0, isNewBest = false, nearCount = 0, saved = {};
  var topX = 0, topW = 0, flyW = 0;
  var state = 'idle';       // idle | fly | wait | over
  var fly = {x: 0, y: 0, w: 0, vx: 0, t: 0, base: 0, bounces: 0};
  var flyEl = null, baseEl = null, waitUntil = 0, overToken = 0, bannerTk = 0, lastT = 0;
  var parts = [], amb = [], transientEls = [], paused = false;
  var curCl = ['none'], curScale = 1, curStage = HBCore.stageFor(1), curBlock = -1;
  var windT = 0, windCur = 0, gravT = 0, flash = 0;
  var curWindDir = 1, curWindDiff = 0;   // v3.1: 현재 판의 바람 방향(±1)과 순풍↔역풍 차이 비율
  var lastContactRate = -1, lastContactBonus = 0, lastContactBounces = -1, lastBasePoints = 0, spawnLog = [];
  var contactTagEl = null;
  var snowPend = null, snowAnim = null;
  var soundOn = true, vibOn = true;

  function topY(i) { return baseBottom - BASE_H - (i + 1) * BLK_H; }
  function towerTopY() { return baseBottom - BASE_H - floors * BLK_H; }
  function flyY() { return towerTopY() - FLY_GAP - BLK_H; }
  function baseRect() { return {x: (W - C.BASE_W) / 2, w: C.BASE_W}; }
  function camFor() { return Math.max(0, H * 0.40 - towerTopY()); }
  function hasCl(id) { return HBCore.hasClimate(curCl, id); }
  function syncLoops() {
    var live = state !== 'over' && state !== 'idle';
    try { HBAudio.wind(live && hasCl('wind')); } catch (e1) {}
    try { HBAudio.fire(live && hasCl('fire')); } catch (e2) {}
    try { HBAudio.storm(live && hasCl('storm')); } catch (e3) {}
  }
  function closestSel(node, sel) {
    var n = node;
    while (n && n.nodeType !== 1) n = n.parentNode;
    if (!n) return null;
    if (n.closest) { try { return n.closest(sel); } catch (e0) {} }
    while (n) {
      if (n.matches && n.matches(sel)) return n;
      if (n.msMatchesSelector && n.msMatchesSelector(sel)) return n;
      n = n.parentNode;
    }
    return null;
  }
  function palIdx(f) { return Math.floor(Math.max(0, f) / 5) % 6; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function dateTimeStr() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  /* ---------- 기록 (stack_* 개별 키, 로드 시 쓰기 없음) ---------- */
  function readInt(key, oldKey) {
    var v = lsGet(key);
    if (v === null || v === undefined) v = oldKey ? lsGet(oldKey) : null;
    var n = parseInt(v, 10);
    return (n > 0) ? n : 0;
  }
  function loadRecords() {
    best = readInt('stack_best_score', 'hb2.best');
    bestFloor = readInt('stack_best_floor', 'hb2.bestFloor');
    plays = readInt('stack_total_plays', 'hb2.plays');
    totalFloors = readInt('stack_total_floors', 'hb2.totalFloors');
    bestCombo = readInt('stack_best_combo', null);
    coins = readInt('stack_coins', 'hb2.coins');
    soundOn = lsGet('stack_sound') !== '0';
    vibOn = lsGet('stack_vibrate') !== '0';
    recentRuns = [];
    try {
      var rr = JSON.parse(lsGet('stack_recent_runs') || '[]');
      if (rr && Object.prototype.toString.call(rr) === '[object Array]') recentRuns = rr.slice(0, 5);
    } catch (e) { recentRuns = []; }
    // 현재 저장소에 실제로 있는 값(새 키 기준) 스냅숏 — 달라진 키만 쓰기 위함
    saved = {
      stack_best_score: lsGet('stack_best_score'), stack_best_floor: lsGet('stack_best_floor'),
      stack_total_plays: lsGet('stack_total_plays'), stack_total_floors: lsGet('stack_total_floors'),
      stack_best_combo: lsGet('stack_best_combo'), stack_coins: lsGet('stack_coins'),
      stack_recent_runs: lsGet('stack_recent_runs')
    };
  }
  function putIfChanged(key, val) {
    var s = String(val);
    if (saved[key] === s) return;
    lsSet(key, s);
    saved[key] = s;
  }
  function saveRecords() {
    putIfChanged('stack_best_score', best);
    putIfChanged('stack_best_floor', bestFloor);
    putIfChanged('stack_total_plays', plays);
    putIfChanged('stack_total_floors', totalFloors);
    putIfChanged('stack_best_combo', bestCombo);
    putIfChanged('stack_coins', coins);
    var rj = '[]';
    try { rj = JSON.stringify(recentRuns.slice(0, 5)); } catch (e) {}
    putIfChanged('stack_recent_runs', rj);
  }

  /* ---------- 레이아웃 ---------- */
  function measure(keep) {
    var r, nW, nH;
    try { r = stageEl.getBoundingClientRect(); } catch (e) { r = null; }
    nW = Math.max(240, Math.round((r && r.width) || window.innerWidth || 375));
    nH = Math.max(320, Math.round((r && r.height) || window.innerHeight || 700));
    var oldW = W;
    W = nW; H = nH;
    try { DPR = Math.min(2, window.devicePixelRatio || 1); } catch (e3) { DPR = 1; }
    if (canvasEl && canvasEl.getContext) {
      canvasEl.width = Math.round(W * DPR); canvasEl.height = Math.round(H * DPR);
      canvasEl.style.width = W + 'px'; canvasEl.style.height = H + 'px';
      if (ctx2d && ctx2d.setTransform) ctx2d.setTransform(DPR, 0, 0, DPR, 0, 0);
    }
    baseBottom = H - 46;
    if (keep && oldW > 0 && Math.abs(oldW - W) > 0.5 && blocks.length) {
      var k = W / oldW;
      for (var i = 0; i < blocks.length; i++) { blocks[i].x *= k; blocks[i].w *= k; }
      topX *= k; topW *= k; flyW *= k;
      if (flyEl) fly.x *= k;
    }
    if (floors === 0) { var br = baseRect(); topX = br.x; topW = br.w; }
    if (baseEl) {
      baseEl.style.width = C.BASE_W + 'px'; baseEl.style.height = BASE_H + 'px';
      baseEl.style.transform = trans((W - C.BASE_W) / 2, baseBottom - BASE_H);
    }
    for (var j = 0; j < blocks.length; j++) {
      var b = blocks[j];
      if (b.el) { b.el.style.width = b.w.toFixed(2) + 'px'; b.el.style.transform = trans(b.x, topY(j)); }
    }
    if (flyEl) { fly.w = flyW; fly.y = flyY(); fly.x = clamp(fly.x, 0, Math.max(0, W - fly.w)); drawFly(); }
    camTarget = camFor();
    if (bg) { try { bg.resize(window.innerWidth, window.innerHeight, Math.min(2, window.devicePixelRatio || 1)); } catch (e4) {} }
  }
  function updateWide() {
    try {
      if (window.innerWidth >= 600) document.documentElement.setAttribute('data-wide', '');
      else document.documentElement.removeAttribute('data-wide');
    } catch (e) {}
  }

  /* ---------- HUD ---------- */
  function bump(el, cls) {
    if (!el || !el.classList) return;
    try { el.classList.remove(cls); var w = el.offsetWidth; if (w === 0) { /* reflow */ } el.classList.add(cls); } catch (e) {}
  }
  function climateLabel() {
    var n = [], i;
    for (i = 0; i < curCl.length; i++) if (CL_NAME[curCl[i]]) n.push(CL_NAME[curCl[i]]);
    return n.join('+') || CL_NAME.none;
  }
  function hud(pop) {
    if (elScore) elScore.textContent = String(score);
    if (pop && elScore) bump(elScore, 'pop');
    if (elBest) elBest.textContent = String(Math.max(best, score));
    if (elFloor) elFloor.textContent = floors + '층';
    if (elCoin) elCoin.textContent = String(coins);
    if (elCombo) {
      var lb = HBCore.comboLabel(combo);
      elCombo.textContent = lb || '×1';
      if (lb) { elCombo.classList.add('on'); if (pop) bump(elCombo, 'pop'); } else elCombo.classList.remove('on');
    }
    if (elFeverFill) elFeverFill.style.width = (HBCore.feverProgress(combo) * 100).toFixed(1) + '%';
    if (appEl) { if (state !== 'over' && HBCore.isFever(combo)) appEl.classList.add('fever'); else appEl.classList.remove('fever'); }
    if (elBtnMute) {
      elBtnMute.setAttribute('aria-pressed', soundOn ? 'false' : 'true');
      elBtnMute.setAttribute('aria-label', soundOn ? '소리 끄기' : '소리 켜기');
      elBtnMute.textContent = soundOn ? '🔊' : '🔇';
    }
    if (elClimate) {
      var ic = elClimate.querySelector('.ic'), nm = elClimate.querySelector('.climate-name');
      if (ic) ic.textContent = CL_IC[curCl[0]] || CL_IC.none;
      if (nm) nm.textContent = climateLabel();
      elClimate.setAttribute('data-climate', curCl.join(' '));
    }
    if (elWindDir) {
      var windOn = hasCl('wind');
      elWindDir.hidden = !windOn;
      if (windOn) {
        elWindDir.setAttribute('data-dir', curWindDir > 0 ? '1' : '-1');
        if (elWindArrow) elWindArrow.textContent = curWindDir > 0 ? '→' : '←';
        if (elWindText) elWindText.textContent = '바람 ' + Math.round(curWindDiff * 100) + '%';
      }
    }
    if (elStageBadge) {
      var sNext = HBCore.stageFor(floors + 1);
      elStageBadge.textContent = sNext.index + '스테이지 · ' + HBCore.bandFor(floors + 1).name;
    }
    if (elStageFill) elStageFill.style.width = ((floors % C.STAGE_FLOORS) / C.STAGE_FLOORS * 100).toFixed(1) + '%';
  }

  /* ---------- 기후·스테이지 ---------- */
  function applyClimate() {
    var fl = floors + 1;
    curCl = HBCore.climateFor(fl, Math.random);
    curScale = HBCore.climateScale(fl);
    curStage = HBCore.stageFor(fl);
    curWindDir = HBCore.windDirFor(fl);
    curWindDiff = HBCore.windDiffFor(fl);
    if (bg) { try { bg.setFloor(fl); } catch (e0) {} }
    syncLoops();
    hud();
  }
  function stageCheck() {
    var b = Math.floor(floors / C.STAGE_FLOORS);
    if (b === curBlock) return;
    curBlock = b;
    bannerTitle.textContent = 'STAGE ' + curStage.index + ' · ' + curStage.name;
    bannerSub.textContent = curStage.index === 7 ? climateLabel() : STAGE_SUB[curStage.index - 1];
    bannerEl.classList.remove('milestone');
    bannerEl.classList.add('on');
    var tk = ++bannerTk;
    setTimeout(function () { if (tk === bannerTk) bannerEl.classList.remove('on'); }, 1200);
    // 스테이지 팡파르는 drop()의 스테이지 클리어(floors>0)와 begin()(첫 스테이지)에서 울린다 — 중복 재생 방지
    metaOnStage(curStage, floors + 1);
  }

  /* ---------- 날아다니는 블록 ---------- */
  function mkBody(a, b, c) {
    var el = document.createElement('div');
    el.className = 'body';
    el.style.setProperty('--a', a); el.style.setProperty('--b', b); el.style.setProperty('--c', c);
    return el;
  }
  function flyEff(gt) {
    var x = fly.x;
    if (hasCl('gravity')) x += HBCore.orbitOffset(gt, fly.w) * curScale;
    return clamp(x, 0, Math.max(0, W - fly.w));
  }
  // v3.1 바람: 순풍 1+d/2, 역풍 1-d/2 (d=스테이지별 10%~30%)
  function windSpeedFor(dir) {
    if (!hasCl('wind')) return 1;
    var md = (dir < 0) ? -1 : 1;
    return 1 + ((curWindDir === md) ? 1 : -1) * (curWindDiff / 2);
  }
  function flySpeedFor(dir) {
    var md = (dir < 0) ? -1 : 1;
    return md * (fly.base || 0) * windSpeedFor(md);
  }
  // 블록 위에 붙는 실시간 원터치 보너스 태그
  function updateContactTag() {
    if (!contactTagEl) return;
    if (!flyEl || (state !== 'fly' && state !== 'idle')) { contactTagEl.style.opacity = '0'; return; }
    var b = fly.bounces || 0, rate = Math.round(HBCore.contactBonusRate(b) * 100);
    contactTagEl.textContent = b === 0 ? ('원터치 +' + rate + '%') : ('벽 ' + b + '회 · +' + rate + '%');
    contactTagEl.className = 'contact-tag' + (b === 0 ? ' one' : (rate <= 0 ? ' zero' : ' moved'));
    var cx = clamp(flyEff(gravT) + fly.w / 2, 46, W - 46);
    contactTagEl.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + (fly.y + camY - 12).toFixed(1) + 'px,0) translate(-50%,-100%)';
    contactTagEl.style.opacity = '1';
  }
  function drawFly() {
    if (!flyEl) return;
    var ex = flyEff(gravT);
    flyEl.style.transform = trans(ex - windCur, fly.y);
    if (aimEl) {
      var cx = ex + fly.w / 2 - windCur;
      aimEl.style.transform = trans(cx - 1, fly.y + BLK_H);
      var hh = towerTopY() - (fly.y + BLK_H) - 4;
      aimEl.style.height = (hh > 0 ? hh : 0) + 'px';
      var live = (state === 'fly' || state === 'idle');
      var near = live && Math.abs(cx - (topX + topW / 2)) <= 10;
      if (near !== aimEl.__near) { aimEl.__near = near; aimEl.className = near ? 'aim near' : 'aim'; }
      aimEl.style.opacity = live ? '1' : '0';
    }
    updateContactTag();
  }
  function launch() {
    removeEl(flyEl);
    applyClimate();
    var p = PAL[palIdx(floors)];
    flyEl = document.createElement('div');
    flyEl.className = 'blk fly';
    flyEl.style.width = flyW.toFixed(2) + 'px'; flyEl.style.height = BLK_H + 'px';
    flyEl.appendChild(mkBody(p.a, p.b, p.c));
    stackEl.appendChild(flyEl);
    fly.w = flyW; fly.y = flyY();
    fly.slow = metaSlow();
    var s = HBCore.moveSpeed(floors + 1, {slow: fly.slow, climates: curCl}) * HBCore.rhythmMult(nowMs() / 1000, floors + 1);
    fly.base = s; fly.bounces = 0;
    if (floors === 0) { fly.x = clamp((topX + topW / 2) - fly.w / 2, 0, Math.max(0, W - fly.w)); fly.vx = flySpeedFor(1); }
    else {
      var fromLeft = (floors % 2 === 0);
      fly.x = fromLeft ? 0 : Math.max(0, W - fly.w);
      fly.vx = flySpeedFor(fromLeft ? 1 : -1);
    }
    fly.t = nowMs();
    camTarget = camFor();
    drawFly();
  }

  /* ---------- 게임 흐름 ---------- */
  function setShake(mag, dur) { shakeMag = mag; shakeDur = dur; shakeLeft = dur; }

  function begin() {
    if (state !== 'idle') return;
    state = 'fly';
    if (flyEl) {
      fly.x = clamp((topX + topW / 2) - fly.w / 2, 0, Math.max(0, W - fly.w));
      fly.vx = Math.abs(fly.vx) || HBCore.moveSpeed(1, {climates: curCl});
      fly.t = nowMs();
    }
    if (startEl) startEl.classList.remove('on');
    launch();
    stageCheck();
    renderSlots();
    try { HBAudio.stage(); } catch (e) {}
    buzz(10);
  }

  function forcePerfect(tx, fw) {
    var g = Math.max(0, Math.min(C.GROW, C.MAX_W - fw)), nw = fw + g;
    var nx = clamp(tx + topW / 2 - nw / 2, 0, Math.max(0, W - nw));
    return {hit: true, perfect: true, reason: null, x: nx, w: nw, cut: null, dc: 0, kept: nw, width: nw, cx: nx + nw / 2};
  }

  function drop() {
    if (state !== 'fly' || !flyEl) return;
    // 눈 미끄러짐은 안착 0.35초 뒤 update에서 자연스럽게 일어난다.
    // 여기서 강제로 적용하면 플레이어가 조준한 뒤 판이 순간이동해 판정이 어긋난다.
    var t = nowMs();
    var dts = Math.min(0.05, Math.max(0, (t - fly.t) / 1000));
    var adv = HBCore.advanceFly(fly.x, fly.vx, dts, fly.w, W);
    fly.x = adv.x; fly.vx = adv.vx; fly.t = t;
    if (adv.bounces > 0) { for (var bi = 0; bi < adv.bounces; bi++) onFlyBounce(adv.sides[bi]); }
    var px = flyEff(gravT + dts), tgX = topX + windCur;   // 실효 판정 기준(바람 포함)
    var tol = metaTol();
    var res = HBCore.resolve(tgX, topW, px, fly.w, W, tol);
    // 자석: 이번 낙하가 PERFECT가 아니면(잘림·빗나감 모두) 1회 소모하고 정확히 붙인다.
    if (!res.perfect && metaForcePerfect()) res = forcePerfect(tgX, fly.w);
    var landingY = towerTopY() - BLK_H, band = palIdx(floors), fs = HBCore.fallSpeed(floors + 1, {climates: curCl});
    var prevTopW = topW;

    state = 'wait';
    if (aimEl) aimEl.style.opacity = '0';
    if (contactTagEl) contactTagEl.style.opacity = '0';
    try { HBAudio.tap(floors, combo); } catch (e1) {}
    buzz(8);
    setShake(4.2, 0.13);

    if (!res.hit) {
      var dead = flyEl; flyEl = null;
      tumble(dead, px - windCur, fly.y);
      if (metaOnFail()) { waitUntil = t + 520; return; }   // 부활: 같은 판 위에서 계속
      try { HBAudio.fail(); } catch (e2) {}
      buzz([0, 45, 35, 70]);
      setShake(10, 0.32);
      finish(res.reason);
      return;
    }

    if (res.perfect) combo += 1; else combo = 0;
    if (combo > runBestCombo) runBestCombo = combo;
    floors += 1;
    var bounces = fly.bounces || 0;
    var add = HBCore.floorPoints(res.perfect, combo);
    score += add;
    lastBasePoints = add;
    coins += HBCore.coinFor('floor') + (res.perfect ? HBCore.coinFor('perfect') : 0);
    var bonus = res.perfect ? HBCore.milestoneBonus(combo) : 0;
    score += bonus;

    var lx = res.x - windCur;
    var el = flyEl; flyEl = null;
    el.style.width = res.w.toFixed(2) + 'px';
    el.style.transform = trans(lx, landingY);
    if (el.classList) { el.classList.remove('landed'); var rw = el.offsetWidth; if (rw === 0) { /* reflow */ } el.classList.add('landed'); }
    var blk = {x: lx, w: res.w, band: band, el: el};
    blocks.push(blk);
    topX = lx; topW = res.w; flyW = res.w;

    if (res.cut) {
      spawnCut({x: res.cut.x - windCur, w: res.cut.w, side: res.cut.side}, landingY, band);
      try { HBAudio.cut(); } catch (e3) {}
    }
    spawnDust(res.x + res.w / 2 - windCur, landingY + BLK_H + camY, res.w);

    // 기후: 화염벽(즉시 폭 감소, 벽 반대쪽 정렬) / 눈(0.35초 뒤 미끄러짐 예약)
    if (hasCl('fire') && HBCore.touchesWall(res.x, res.w, W) && !useGuard('fireglove')) burn(blk, res.x, landingY);
    if (hasCl('snow')) snowPend = {at: t + C.SNOW_DELAY * 1000, b: blk, dir: HBCore.snowDir(Math.random), sc: curScale};

    hud(true);
    camTarget = camFor();
    waitUntil = t + 88 * (C.FALL_SPEED / fs);

    if (res.perfect) {
      var cx = res.x + res.w / 2 - windCur, cy = landingY + camY + BLK_H / 2;
      showPerfect(cx, cy - 26, combo, add);
      try { HBAudio.perfect(combo, HBCore.isFever(combo)); } catch (e4) {}
      buzz([10, 24, 14]);
      spawnGold(cx, landingY + camY);
      setShake(6, 0.17);
      zoomTarget = 1.012 + Math.min(combo, 5) * 0.007; zoomUntil = t + 170;
      if (bonus) {
        showBonus('+' + bonus + ' PERFECT BONUS', cx, cy - 64);
        try { HBAudio.milestone(); } catch (e5) {}
      }
    }

    // v3.1 원터치 보너스: 벽 0회 +100%, 벽 접촉 1회마다 -10%p → 착지 점수(add)의 bonusRate만큼 추가 지급
    var cbRate = HBCore.contactBonusRate(bounces);
    var cbPts = HBCore.contactBonusPoints(add, bounces);
    lastContactRate = cbRate; lastContactBonus = cbPts; lastContactBounces = bounces;
    if (cbPts > 0) {
      score += cbPts;
      var ccx = res.x + res.w / 2 - windCur, ccy = landingY + camY + BLK_H / 2 + 38;
      if (bounces === 0) showContact(ccx, ccy, '✨ 원터치 +100% · +' + cbPts, true);
      else showContact(ccx, ccy, '벽 ' + bounces + '회 · 보너스 +' + Math.round(cbRate * 100) + '% · +' + cbPts, false);
      try { HBAudio.contact(bounces === 0); } catch (eC) {}
    }

    // 아슬아슬 착지 보너스 (PERFECT 아님 + 남은 폭이 직전 폭의 22% 이하)
    if (!res.perfect && HBCore.isNearMiss(res, prevTopW)) {
      var np = HBCore.nearMissPoints(combo);
      score += np; nearCount += 1;
      showNear(res.x + res.w / 2 - windCur, landingY + camY - 20, np);
      try { HBAudio.nearMiss(); } catch (e6) {}
      setShake(3, 0.1);
    }

    metaOnLand(res, {perfect: res.perfect, w: topW, x: topX, floor: floors, climate: curCl, slow: !!fly.slow});
    if (res.perfect) metaOnPerfect(combo);

    // 층 돌파 배지
    var badge = HBCore.floorBadgeBonus(floors);
    if (badge > 0) {
      score += badge;
      showBonus('🏅 ' + floors + '층 돌파! +' + badge, W / 2, landingY + camY - 80);
      try { HBAudio.milestone(); } catch (e7) {}
    }
    // 스테이지 클리어
    if (HBCore.isStageClear(floors)) {
      var sp = HBCore.stageClearPoints(combo);
      score += sp; coins += HBCore.coinFor('stage');
      showBonus('STAGE CLEAR +' + sp, W / 2, landingY + camY - (badge > 0 ? 124 : 80));
      try { HBAudio.stage(); } catch (e8) {}
    }
    metaOnFloor(floors);
    hud();
  }

  function fireSparks(side, cyScreen) {
    var ex = side < 0 ? 6 : W - 6, dirIn = side < 0 ? 1 : -1;
    for (var i = 0; i < 14; i++) {
      pushPart({x: ex, y: cyScreen + (Math.random() - 0.5) * BLK_H, vx: dirIn * (30 + Math.random() * 120), vy: -30 - Math.random() * 120,
        g: -10, ttl: 0.5 + Math.random() * 0.4, life: 1, s: 2 + Math.random() * 3, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8,
        c: i % 3 === 0 ? 'rgba(255,210,90,1)' : 'rgba(255,110,36,1)', sq: false});
    }
  }
  function showBurn(cx, cy, text) {
    var el = document.createElement('div');
    el.className = 'perfect burn';
    el.style.left = clamp(cx, 60, W - 60).toFixed(1) + 'px'; el.style.top = Math.max(56, cy).toFixed(1) + 'px';
    el.appendChild(mkSpan('ptxt', text));
    layerEl.appendChild(el);
    setTimeout(function () { removeEl(el); }, 820);
  }
  function showContact(cx, cy, text, one) {
    var el = document.createElement('div');
    el.className = 'perfect contact' + (one ? ' one' : '');
    el.style.left = clamp(cx, 90, W - 90).toFixed(1) + 'px'; el.style.top = Math.max(60, cy).toFixed(1) + 'px';
    el.appendChild(mkSpan('ptxt', text));
    layerEl.appendChild(el);
    setTimeout(function () { removeEl(el); }, 1050);
  }
  // v3.1: 비행 중 블록이 좌/우 벽에 닿은 순간(1회마다 호출)
  function onFlyBounce(side) {
    fly.bounces = (fly.bounces || 0) + 1;
    var dir = fly.vx > 0 ? 1 : -1;
    fly.vx = flySpeedFor(dir);
    if (state === 'fly' && hasCl('fire')) {
      if (!useGuard('fireglove')) burnFlying(side);
    }
    updateContactTag();
  }
  // 화염벽 비행 중 접촉: 즉시 10% 감소(하한 20px) + 불꽃 파티클·불티 사운드·"🔥 -10%" 표시
  function burnFlying(side) {
    var w0 = fly.w, nw = HBCore.burnOnce(w0);
    var ey = fly.y + camY + BLK_H / 2;
    fireSparks(side, ey);
    if (nw < w0 - 0.01) {
      fly.w = nw; flyW = nw;
      fly.x = side < 0 ? 0 : Math.max(0, W - nw);
      if (flyEl) flyEl.style.width = nw.toFixed(2) + 'px';
      showBurn(side < 0 ? 54 : W - 54, ey - 4, '🔥 -10%');
      try { HBAudio.burn(); } catch (e1) {}
      setShake(4.5, 0.16);
      buzz(8);
      drawFly();
    } else {
      showBurn(side < 0 ? 54 : W - 54, ey - 4, '🔥 최소 폭');
      try { HBAudio.burn(); } catch (e2) {}
    }
  }
  function burn(blk, sxPos, landingY) {
    var w0 = blk.w, nw = HBCore.burnOnce(w0);
    var left = sxPos <= 0.5;
    fireSparks(left ? -1 : 1, landingY + camY + BLK_H / 2);
    if (nw < w0 - 0.01) {
      var nx = (left ? sxPos + (w0 - nw) : sxPos) - windCur;
      blk.x = nx; blk.w = nw; topX = nx; topW = nw; flyW = nw;
      if (blk.el) {
        blk.el.style.transition = 'width .25s ease, transform .25s ease';
        blk.el.style.width = nw.toFixed(2) + 'px';
        blk.el.style.transform = trans(nx, landingY);
      }
    }
    showBurn(left ? 54 : W - 54, landingY + camY + BLK_H / 2 - 4, nw < w0 - 0.01 ? '🔥 벽! -10%' : '🔥 최소 폭');
    try { HBAudio.burn(); } catch (eB) {}
    setShake(5, 0.2);
  }

  function startSnow() {
    var s = snowPend; snowPend = null;
    if (!s || blocks[blocks.length - 1] !== s.b) return;
    if (useGuard('antislip')) return;
    var b = s.b, to = clamp(b.x + HBCore.snowSlip(b.w, s.dir) * s.sc, 0, Math.max(0, W - b.w));
    snowAnim = {b: b, from: b.x, to: to, t0: nowMs(), dur: 260};
  }
  function applySnow(k) {
    var a = snowAnim, e = 1 - Math.pow(1 - k, 3);
    a.b.x = a.from + (a.to - a.from) * e;
    if (a.b.el) a.b.el.style.transform = trans(a.b.x, topY(blocks.length - 1));
    if (a.b === blocks[blocks.length - 1]) topX = a.b.x;
  }
  function finishSnow() {
    // 더 이상 최상단 판이 아니면 예약된 미끄러짐을 취소한다.
    if (snowPend && blocks[blocks.length - 1] !== snowPend.b) snowPend = null;
    if (snowAnim && snowAnim.b !== blocks[blocks.length - 1]) { snowAnim = null; }
  }

  function finish(reason) {
    state = 'over';
    runToken += 1;
    clearFieldItems();
    try { HBAudio.wind(false); HBAudio.fire(false); HBAudio.storm(false); } catch (e) {}
    isNewBest = score > best;
    if (isNewBest) best = score;
    if (floors > bestFloor) bestFloor = floors;
    if (runBestCombo > bestCombo) bestCombo = runBestCombo;
    plays += 1; totalFloors += floors;
    recentRuns.unshift({s: score, f: floors, c: runBestCombo, d: dateTimeStr()});
    recentRuns = recentRuns.slice(0, 5);
    saveRecords();
    hud();
    if (appEl) appEl.classList.remove('fever');
    try { HBAudio.gameover(); } catch (e1) {}
    if (isNewBest) { try { HBAudio.record(); } catch (e2) {} }
    var tk = ++overToken;
    setTimeout(function () { if (tk === overToken) showOver(reason); }, 240);
  }

  function showOver(reason) {
    if (elOverMsg) elOverMsg.textContent = reason === 'miss' ? '완전히 빗나갔어요' : reason === 'thin' ? '한 뼘도 남지 않았어요' : '무너졌어요';
    if (elOverScore) elOverScore.textContent = String(score);
    if (elOverBest) elOverBest.textContent = best + '점 · ' + bestFloor + '층';
    if (elOverFloor) elOverFloor.textContent = String(floors);
    var st = HBCore.stageFor(floors + 1);
    if (elOverStage) elOverStage.textContent = 'STAGE ' + st.index + ' · ' + st.name;
    if (elOverCombo) elOverCombo.textContent = String(runBestCombo);
    if (elOverBestCombo) elOverBestCombo.textContent = String(Math.max(bestCombo, runBestCombo));
    if (elNew) { if (isNewBest) elNew.classList.add('on'); else elNew.classList.remove('on'); }
    if (elOverItems) {
      while (elOverItems.firstChild) elOverItems.removeChild(elOverItems.firstChild);
      for (var i = 0; i < runItems.length; i++) {
        var it = HBCore.itemById(runItems[i]);
        if (!it) continue;
        var li = document.createElement('li');
        li.className = 'item';
        li.title = it.name;
        li.style.setProperty('--accent', it.accent);
        li.textContent = it.icon + ' ' + it.name;
        elOverItems.appendChild(li);
      }
    }
    refreshStartStats();
    if (overEl) overEl.classList.add('on');
  }
  function setText(id, txt) { var el = $(id); if (el) el.textContent = txt; }
  function refreshStartStats() {
    setText('startBest', String(best));
    setText('startBestFloor', bestFloor + '층');
    setText('startPlays', plays + '판');
    setText('startCombo', String(bestCombo));
  }

  function restart() {
    overToken += 1;
    if (overEl) overEl.classList.remove('on');
    reset();
  }

  function reset() {
    for (var i = 0; i < blocks.length; i++) removeEl(blocks[i].el);
    blocks.length = 0;
    removeEl(flyEl); flyEl = null;
    floors = 0; score = 0; combo = carryCombo; carryCombo = 0; isNewBest = false; runItems = []; runBestCombo = 0; nearCount = 0;
    snowPend = null; snowAnim = null; windCur = 0; windT = 0; gravT = 0; curBlock = -1; flash = 0;
    var br = baseRect(); topX = br.x; topW = br.w; flyW = C.INIT_W;
    camY = 0; camTarget = 0; zoom = 1; zoomTarget = 1; zoomUntil = 0; sx = 0; sy = 0; shakeLeft = 0;
    parts.length = 0; amb.length = 0;
    for (var j = 0; j < transientEls.length; j++) removeEl(transientEls[j]);
    transientEls.length = 0;
    metaReset();
    if (aimEl) aimEl.className = 'aim';
    state = 'fly';
    launch();
    stageCheck();
    renderSlots();
    hud();
  }

  /* ---------- 연출 ---------- */
  function spawnCut(cut, y, band) {
    if (!cut || !(cut.w > 0.5)) return;
    var p = PAL[band], el = document.createElement('div');
    el.className = 'blk cut';
    el.style.width = cut.w.toFixed(2) + 'px'; el.style.height = BLK_H + 'px';
    el.style.transform = trans(cut.x, y);
    el.appendChild(mkBody(p.a, p.b, p.c));
    stackEl.appendChild(el);
    transientEls.push(el);
    var dir = cut.side || 1, ddx = dir * (62 + Math.random() * 78), ddy = 200 + Math.random() * 170, rot = dir * (44 + Math.random() * 46);
    raf(function () {
      el.style.transition = 'transform .66s cubic-bezier(.32,.02,.86,.52), opacity .66s ease-in';
      el.style.transform = trans(cut.x + ddx, y + ddy) + ' rotate(' + rot.toFixed(1) + 'deg)';
      el.style.opacity = '0.12';
    });
    setTimeout(function () { removeEl(el); var kk = transientEls.indexOf(el); if (kk >= 0) transientEls.splice(kk, 1); }, 780);
  }
  function tumble(el, x, y) {
    if (!el) return;
    transientEls.push(el);
    var wv = 0;
    try { wv = parseFloat(el.style.width) || 0; } catch (e) {}
    var dir = (x + wv / 2) < W / 2 ? -1 : 1;
    raf(function () {
      el.style.transition = 'transform .85s cubic-bezier(.3,.06,.86,.5), opacity .85s ease-in';
      el.style.transform = trans(x + dir * 46, y + H * 0.55) + ' rotate(' + (dir * 72) + 'deg)';
      el.style.opacity = '0';
    });
    setTimeout(function () { removeEl(el); var kk = transientEls.indexOf(el); if (kk >= 0) transientEls.splice(kk, 1); }, 900);
  }
  function mkSpan(cls, txt) { var s = document.createElement('span'); s.className = cls; s.textContent = txt; return s; }
  function showPerfect(cx, cy, comboN, add) {
    var el = document.createElement('div');
    el.className = 'perfect';
    el.style.left = cx.toFixed(1) + 'px'; el.style.top = cy.toFixed(1) + 'px';
    el.appendChild(mkSpan('ptxt', 'PERFECT'));
    if (comboN > 1) el.appendChild(mkSpan('pcombo', '×' + comboN));
    el.appendChild(mkSpan('padd', '+' + add));
    layerEl.appendChild(el);
    setTimeout(function () { removeEl(el); }, 900);
    var ring = document.createElement('div');
    ring.className = 'ring';
    ring.style.left = cx.toFixed(1) + 'px'; ring.style.top = (cy + 18).toFixed(1) + 'px';
    layerEl.appendChild(ring);
    setTimeout(function () { removeEl(ring); }, 700);
  }
  function showBonus(text, cx, cy) {
    var el = document.createElement('div');
    el.className = 'perfect bonus';
    el.style.left = clamp(cx, 70, W - 70).toFixed(1) + 'px'; el.style.top = Math.max(60, cy).toFixed(1) + 'px';
    el.appendChild(mkSpan('ptxt', text));
    layerEl.appendChild(el);
    setTimeout(function () { removeEl(el); }, 1000);
  }
  function showNear(cx, cy, pts) {
    var el = document.createElement('div');
    el.className = 'perfect near';
    el.style.left = clamp(cx, 60, W - 60).toFixed(1) + 'px'; el.style.top = Math.max(50, cy).toFixed(1) + 'px';
    el.appendChild(mkSpan('ptxt', '아슬! +' + pts));
    layerEl.appendChild(el);
    setTimeout(function () { removeEl(el); }, 900);
  }
  function pushPart(p) { parts.push(p); if (parts.length > 160) parts.splice(0, parts.length - 160); }
  function spawnDust(x, y, w) {
    for (var i = 0; i < 9; i++) {
      pushPart({x: x + (Math.random() - 0.5) * w * 0.92, y: y - Math.random() * 3, vx: (Math.random() - 0.5) * 130, vy: -Math.random() * 95,
        g: 620, ttl: 0.40 + Math.random() * 0.30, life: 1, s: 1.6 + Math.random() * 3, rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 13, c: 'rgba(198,150,96,0.92)', sq: true});
    }
  }
  function spawnGold(x, y) {
    for (var i = 0; i < 18; i++) {
      var a = -Math.PI / 2 + (Math.random() - 0.5) * 2.5, sp = 120 + Math.random() * 270;
      pushPart({x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 700, ttl: 0.55 + Math.random() * 0.45, life: 1,
        s: 2 + Math.random() * 3.4, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 18, c: 'rgba(246,196,74,1)', sq: false});
    }
  }

  /* 배경 파티클(기후별): k = w 바람줄기 / s 눈 / e 잔불 / r 빗줄기 / g 별 */
  function spawnAmb(dt) {
    if (amb.length > 120) return;
    function rate(r) { return Math.random() < r * dt; }
    var i;
    for (i = 0; i < curCl.length; i++) {
      var c = curCl[i];
      if (c === 'wind' && rate(6)) amb.push({k: 'w', x: curWindDir > 0 ? -30 : W + 30, y: Math.random() * H, vx: curWindDir * (280 + Math.random() * 200), vy: 0, life: 1, ttl: 1.3, n: 30 + Math.random() * 40});
      else if (c === 'snow' && rate(22)) amb.push({k: 's', x: Math.random() * W, y: -6, vx: (Math.random() - 0.5) * 30, vy: 40 + Math.random() * 50, life: 1, ttl: 12, n: 1.5 + Math.random() * 2.2});
      else if (c === 'fire' && rate(14)) amb.push({k: 'e', x: Math.random() < 0.5 ? Math.random() * 14 : W - Math.random() * 14, y: H * (0.4 + Math.random() * 0.6), vx: (Math.random() - 0.5) * 20, vy: -(30 + Math.random() * 60), life: 1, ttl: 1.6, n: 1.5 + Math.random() * 2});
      else if (c === 'storm' && rate(40)) amb.push({k: 'r', x: Math.random() * (W + 100), y: -10, vx: -120, vy: 520 + Math.random() * 180, life: 1, ttl: 3, n: 14});
      else if (c === 'gravity' && rate(8)) amb.push({k: 'g', x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 6, vy: -3 - Math.random() * 6, life: 1, ttl: 4, n: 1 + Math.random() * 1.6});
    }
    if (hasCl('storm') && Math.random() < dt * 0.25) flash = 1;
  }
  function tickParts(dt) {
    var i, p;
    for (i = parts.length - 1; i >= 0; i--) {
      p = parts[i];
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.life -= dt / p.ttl;
      if (p.life <= 0) parts.splice(i, 1);
    }
    spawnAmb(dt);
    for (i = amb.length - 1; i >= 0; i--) {
      p = amb[i];
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt / p.ttl;
      if (p.life <= 0 || p.y > H + 20 || p.x > W + 40 || p.x < -40 || p.y < -20) amb.splice(i, 1);
    }
    if (flash > 0) flash = Math.max(0, flash - dt * 4);
  }
  function drawParts() {
    if (!ctx2d) return;
    try {
      var i, p, a;
      ctx2d.clearRect(0, 0, W, H);
      if (hasCl('fire')) {
        var wa = 0.16 + 0.06 * Math.sin(nowMs() / 160), gl = ctx2d.createLinearGradient(0, 0, 26, 0);
        gl.addColorStop(0, 'rgba(255,90,30,' + wa + ')'); gl.addColorStop(1, 'rgba(255,90,30,0)');
        ctx2d.fillStyle = gl; ctx2d.fillRect(0, 0, 26, H);
        ctx2d.save(); ctx2d.translate(W, 0); ctx2d.scale(-1, 1); ctx2d.fillRect(0, 0, 26, H); ctx2d.restore();
      }
      for (i = 0; i < amb.length; i++) {
        p = amb[i];
        a = Math.min(1, p.life * 2);
        ctx2d.globalAlpha = a;
        if (p.k === 'w') { ctx2d.strokeStyle = 'rgba(255,255,255,0.55)'; ctx2d.lineWidth = 1.2; ctx2d.beginPath(); ctx2d.moveTo(p.x, p.y); ctx2d.lineTo(p.x - (p.vx < 0 ? -p.n : p.n), p.y); ctx2d.stroke(); }
        else if (p.k === 'r') { ctx2d.strokeStyle = 'rgba(170,195,230,0.6)'; ctx2d.lineWidth = 1.2; ctx2d.beginPath(); ctx2d.moveTo(p.x, p.y); ctx2d.lineTo(p.x + 3, p.y - p.n); ctx2d.stroke(); }
        else {
          ctx2d.fillStyle = p.k === 's' ? 'rgba(255,255,255,0.9)' : (p.k === 'e' ? 'rgba(255,130,50,0.9)' : 'rgba(255,250,215,0.85)');
          ctx2d.beginPath(); ctx2d.arc(p.x, p.y, p.n, 0, Math.PI * 2); ctx2d.fill();
        }
      }
      for (i = 0; i < parts.length; i++) {
        p = parts[i];
        a = p.life > 1 ? 1 : (p.life < 0 ? 0 : p.life);
        ctx2d.save(); ctx2d.globalAlpha = a; ctx2d.translate(p.x, p.y); ctx2d.rotate(p.rot); ctx2d.fillStyle = p.c;
        if (p.sq) ctx2d.fillRect(-p.s / 2, -p.s / 2, p.s, p.s);
        else { ctx2d.beginPath(); ctx2d.arc(0, 0, p.s / 2, 0, Math.PI * 2); ctx2d.fill(); }
        ctx2d.restore();
      }
      ctx2d.globalAlpha = 1;
      if (flash > 0) { ctx2d.fillStyle = 'rgba(255,255,255,' + (flash * 0.35).toFixed(3) + ')'; ctx2d.fillRect(0, 0, W, H); }
    } catch (e) {}
  }

  /* ---------- 루프 ---------- */
  function update(dt, t) {
    if (paused) return;
    gravT += dt; windT += dt;
    var wt = hasCl('wind') ? HBCore.windOffset(topW, windT) * curScale : 0;
    windCur += (wt - windCur) * (1 - Math.exp(-dt * 14));
    if ((state === 'fly' || state === 'idle') && flyEl) {
      var adv = HBCore.advanceFly(fly.x, fly.vx, dt, fly.w, W);
      fly.x = adv.x; fly.vx = adv.vx; fly.t = t;
      if (state === 'fly' && adv.bounces > 0) {
        for (var bi = 0; bi < adv.bounces; bi++) onFlyBounce(adv.sides[bi]);
      } else if (state === 'idle') {
        fly.vx = flySpeedFor(fly.vx > 0 ? 1 : -1);
      }
      drawFly();
    }
    if (snowPend && !snowAnim && t >= snowPend.at) startSnow();
    if (snowAnim) {
      var k = Math.min(1, (t - snowAnim.t0) / snowAnim.dur);
      applySnow(k);
      if (k >= 1) snowAnim = null;
    }
    if (Math.abs(camTarget - camY) > 0.05) camY += (camTarget - camY) * (1 - Math.exp(-dt * 13)); else camY = camTarget;
    if (shakeLeft > 0) {
      shakeLeft -= dt;
      var amp = shakeMag * Math.max(0, shakeLeft / shakeDur);
      sx = (Math.random() * 2 - 1) * amp; sy = (Math.random() * 2 - 1) * amp;
      if (shakeLeft <= 0) { sx = 0; sy = 0; }
    } else { sx = 0; sy = 0; }
    if (zoomUntil && t > zoomUntil) { zoomUntil = 0; zoomTarget = 1; }
    if (Math.abs(zoomTarget - zoom) > 0.0004) zoom += (zoomTarget - zoom) * (1 - Math.exp(-dt * 16)); else zoom = zoomTarget;
    if (state === 'wait' && t >= waitUntil) {
      state = 'fly';
      launch();
      stageCheck();
    }
    tickParts(dt);
    metaOnFrame(dt, t);
    updateFieldItems(dt, t);
  }
  function render() {
    stackEl.style.transform = 'translate3d(' + (sx + windCur).toFixed(2) + 'px,' + (camY + sy).toFixed(2) + 'px,0) scale(' + zoom.toFixed(4) + ')';
    drawParts();
  }
  // 배경: 일시정지 중에도 그리기는 계속(정지 화면 유지), 갱신은 dt 0
  function drawBg(dt, t) {
    if (!bg) return;
    try {
      var tSec = t / 1000;
      bg.setEnv({fever: state !== 'over' && HBCore.isFever(combo), climate: curCl, paused: paused});
      bg.update(paused ? 0 : dt, tSec);
      bg.draw(tSec);
    } catch (e) {}
  }
  var errCount = 0;
  function reportErr(err) {
    if (errCount >= 5) return;
    errCount += 1;
    setTimeout(function () { throw err; }, 0);
  }
  function loop() {
    var tt = nowMs();
    if (!lastT) lastT = tt;
    var dt = (tt - lastT) / 1000;
    lastT = tt;
    if (!(dt > 0)) dt = 0;
    if (dt > 0.05) dt = 0.05;
    // 예외가 나도 루프는 살리되, 콘솔에는 보고되도록 비동기로 다시 던진다
    try { update(dt, tt); } catch (e1) { reportErr(e1); }
    try { render(); } catch (e2) { reportErr(e2); }
    drawBg(dt, tt);
    raf(loop);
  }

  /* ---------- 입력·설정 ---------- */
  var UI_SEL = '#slots, #btnItemGuide, #btnSettings, #btnMute, .slot-bar, .sheet, .modal, #itemDesc, .skyitem, #guide, #records';
  function onDown(e) {
    var tgt = e && e.target;
    try { if (tgt && closestSel(tgt, UI_SEL)) return; } catch (e0) {}
    if (e && e.preventDefault) { try { e.preventDefault(); } catch (e2) {} }
    if (paused) return;
    try { HBAudio.init(); HBAudio.resume(); } catch (e3) {}
    if (metaOnTap()) return;
    if (state === 'idle') { begin(); return; }
    if (state === 'fly') { drop(); return; }
  }
  var retryAt = 0, startAt = 0;
  function onRetry(e) {
    if (e && e.stopPropagation) e.stopPropagation();
    if (e && e.preventDefault) { try { e.preventDefault(); } catch (e2) {} }
    try { HBAudio.init(); HBAudio.resume(); } catch (e3) {}
    var t = nowMs();
    if (t - retryAt < 400) return;   // pointerdown + click 중복 방지
    if (state === 'over' && !paused) { retryAt = t; restart(); }
  }
  function onStartBtn(e) {
    if (e && e.stopPropagation) e.stopPropagation();
    if (e && e.preventDefault) { try { e.preventDefault(); } catch (e2) {} }
    try { HBAudio.init(); HBAudio.resume(); } catch (e3) {}
    var t = nowMs();
    if (t - startAt < 400) return;
    if (!paused && state === 'idle' && !guideOpenFlag && !recordsOpenFlag) { startAt = t; begin(); }
  }
  function bindDown(el, fn) {
    if (!el || !el.addEventListener) return;
    if (window.PointerEvent) el.addEventListener('pointerdown', fn, {passive: false});
    else { el.addEventListener('touchstart', fn, {passive: false}); el.addEventListener('mousedown', fn, false); }
  }
  function setSwitch(el, on) {
    if (!el) return;
    el.setAttribute('aria-checked', on ? 'true' : 'false');
    if (on) el.classList.add('on'); else el.classList.remove('on');
  }
  function openSettings(on) {
    if (on) { if (typeof closeItemDesc === 'function') closeItemDesc(); }
    if (settingsEl) { if (on) settingsEl.classList.add('on'); else settingsEl.classList.remove('on'); }
    syncPause();
    if (!on) { fly.t = nowMs(); lastT = 0; }
  }
  function applySettings() {
    try { HBAudio.setEnabled(soundOn); HBAudio.setVibrateEnabled(vibOn); } catch (e) {}
    setSwitch($('setSound'), soundOn); setSwitch($('setVibrate'), vibOn);
    syncLoops();
    hud();
  }
  function click(id, fn) {
    var el = $(id);
    if (el && el.addEventListener) el.addEventListener('click', function (e) {
      if (e && e.preventDefault) e.preventDefault();
      if (e && e.stopPropagation) e.stopPropagation();
      fn(e);
    });
  }
  function uiClick() { try { HBAudio.init(); HBAudio.resume(); HBAudio.uiClick(); } catch (e) {} }

  function boot() {
    loadRecords();
    baseEl = document.createElement('div');
    baseEl.className = 'blk base';
    baseEl.appendChild(mkBody(BASE_COL.a, BASE_COL.b, BASE_COL.c));
    stackEl.appendChild(baseEl);
    aimEl = document.createElement('div');
    aimEl.className = 'aim';
    stackEl.appendChild(aimEl);
    contactTagEl = document.createElement('div');
    contactTagEl.className = 'contact-tag';
    contactTagEl.style.opacity = '0';
    layerEl.appendChild(contactTagEl);
    measure(false);
    try { bg = (typeof HBBg !== 'undefined' && bgCanvas) ? HBBg.create(bgCanvas, {onEvent: function (k) { onBgEvent(k); }}) : null; } catch (eb) { bg = null; }
    if (bg) {
      try { bg.resize(window.innerWidth, window.innerHeight, Math.min(2, window.devicePixelRatio || 1)); bg.setFloor(1); } catch (eb2) {}
    }
    updateWide();
    var br = baseRect();
    topX = br.x; topW = br.w; flyW = C.INIT_W;
    state = 'idle';
    launch();
    hud();
    applySettings();
    metaReset();
    refreshStartStats();
    if (startEl) startEl.classList.add('on');
    bindDown(appEl, onDown);
    bindDown($('btnRetry'), onRetry);
    click('btnRetry', onRetry);
    bindDown($('btnStart'), onStartBtn);
    click('btnStart', onStartBtn);
    click('btnSettings', function () { uiClick(); openSettings(true); });
    click('btnCloseSettings', function () { uiClick(); openSettings(false); });
    click('btnMute', function () {
      soundOn = !soundOn;
      lsSet('stack_sound', soundOn ? '1' : '0');
      try { HBAudio.init(); HBAudio.setEnabled(soundOn); } catch (e) {}
      syncLoops();
      setSwitch($('setSound'), soundOn);
      hud();
      uiClick();
    });
    click('setSound', function () { soundOn = !soundOn; lsSet('stack_sound', soundOn ? '1' : '0'); applySettings(); uiClick(); });
    click('setVibrate', function () { vibOn = !vibOn; lsSet('stack_vibrate', vibOn ? '1' : '0'); applySettings(); uiClick(); });
    bindExtraUi();
    var rt = 0;
    function onResize(d) {
      try { clearTimeout(rt); } catch (e) {}
      rt = setTimeout(function () { updateWide(); measure(true); hud(); }, d);
    }
    if (window.addEventListener) {
      window.addEventListener('resize', function () { onResize(120); });
      window.addEventListener('orientationchange', function () { onResize(220); });
      // 기록은 finish()에서만 저장 — pagehide에서는 사운드 루프만 정지
      window.addEventListener('pagehide', function () { try { HBAudio.stopLoops(); } catch (e) {} });
    }
    raf(loop);
  }

  window.__HB = {
    stats: function () {
      var band = HBCore.bandFor(floors + 1), items = [], field = [], i, fi;
      for (i = 0; i < inv.length; i++) items.push({id: inv[i].id, dur: inv[i].dur, age: inv[i].age});
      for (i = 0; i < fieldItems.length; i++) {
        fi = fieldItems[i];
        field.push({id: fi.item ? fi.item.id : fi.id, golden: !!fi.golden, x: fi.x, y: fi.y, ttl: fi.ttl});
      }
      return {
        state: state, floors: floors, score: score, combo: combo, runBestCombo: runBestCombo,
        stage: curStage.index, stageName: curStage.name,
        band: band.id, bandId: band.id, bandName: band.name, bandIndex: band.index,
        climate: curCl.slice(), coins: coins, level: HBCore.levelFor(totalFloors),
        slots: HBCore.slotCount(1), slotCap: HBCore.CFG.SLOT_CAP,
        items: items, itemsOnField: field,
        best: best, bestFloor: bestFloor, totalPlays: plays, totalFloors: totalFloors, bestCombo: bestCombo,
        recentRuns: recentRuns.slice(),
        over: state === 'over', guideOpen: !!guideOpenFlag, recordsOpen: !!recordsOpenFlag, descOpen: !!descOpenFlag,
        settingsOpen: !!(settingsEl && settingsEl.classList.contains('on')), paused: !!paused,
        flyX: flyEff(gravT), flyW: fly.w, topX: topX, topW: topW, windCur: windCur, targetX: topX + windCur, nearCount: nearCount,
        windDir: curWindDir, windDiff: curWindDiff, windMult: windSpeedFor(fly.vx >= 0 ? 1 : -1),
        flyBounces: fly.bounces || 0, flyVx: fly.vx, flyBase: fly.base || 0,
        nextItemAt: nextItemAt, spawnLog: spawnLog.slice(),
        lastContactRate: lastContactRate, lastContactBonus: lastContactBonus, lastContactBounces: lastContactBounces, lastBasePoints: lastBasePoints
      };
    },
    tap: function () { onDown(null); }
  };

  /* ======================================================================
   * 2부 — 아이템 슬롯 3칸 · 하늘 아이템 직접 터치 · 설명/도감/기록 · 배경 이벤트
   * ====================================================================== */
  var carryCombo = 0;   // 콤보 인장: 다음 판으로 이월할 콤보
  var runToken = 0;     // 판 세대 토큰(지연 스폰·비행 연출이 새 판으로 새지 않게)
  var elSlotsEl = $('slots'), elItemDesc = $('itemDesc'), elGuide = $('guide'), elGuideList = $('guideList'), elRecords = $('records');
  var descTk = 0, descHideT = 0, hintTk = 0, missToastAt = -99999;
  var HINT_BASE = '하늘 아이템을 직접 터치해서 획득! · ? 로 도감';
  var EXPAND_CAP = C.MAX_W * 1.3;

  /* ---------- 공통 헬퍼 ---------- */
  function rarityText(g) { return g === 'gold' ? '황금' : (g === 'rare' ? '희귀' : '일반'); }
  function durText(it, dur) { return (it && it.id === 'slow') ? (dur + '층') : (dur + '회'); }
  function setItemHint(text) {
    if (!elItemHint) return;
    elItemHint.textContent = text;
    var tk = ++hintTk;
    if (text === HINT_BASE) return;
    setTimeout(function () { if (tk === hintTk && elItemHint) elItemHint.textContent = HINT_BASE; }, 3000);
  }
  function itemTagText(it, golden) {
    if (golden) return '⭐ 황금 별 · 즉시 +500점';
    return it.icon + ' ' + it.short + ' · ' + it.hint;
  }
  function findInv(id) {
    for (var i = 0; i < inv.length; i++) if (inv[i].id === id) return i;
    return -1;
  }
  function hasItem(id) { return findInv(id) >= 0; }
  function useItem(id) {
    var k = findInv(id);
    if (k < 0) return -1;
    inv[k].dur -= 1;
    var left = inv[k].dur;
    if (left <= 0) { inv.splice(k, 1); left = 0; }
    renderSlots();
    return left;
  }
  function oldestIdx() {
    var k = 0;
    for (var i = 1; i < inv.length; i++) if (inv[i].age < inv[k].age) k = i;
    return k;
  }
  function syncPause() {
    paused = !!(guideOpenFlag || recordsOpenFlag || (settingsEl && settingsEl.classList.contains('on')));
    if (!paused) { fly.t = nowMs(); lastT = 0; }
  }
  function slotAnim(idx, cls, ms) {
    if (!elSlotsEl || idx < 0) return;
    var el = elSlotsEl.children[idx];
    if (!el || !el.classList) return;
    el.classList.remove(cls);
    var w = el.offsetWidth; if (w === 0) { /* reflow */ }
    el.classList.add(cls);
    setTimeout(function () { try { el.classList.remove(cls); } catch (e) {} }, ms || 560);
  }

  /* ---------- 슬롯 렌더 ---------- */
  function renderSlots() {
    if (!elSlotsEl) return;
    while (elSlotsEl.firstChild) elSlotsEl.removeChild(elSlotsEl.firstChild);
    for (var i = 0; i < C.SLOT_CAP; i++) {
      var s = document.createElement('div');
      s.setAttribute('data-slot', String(i));
      var e = inv[i], it = e ? HBCore.itemById(e.id) : null;
      if (it) {
        s.className = 'slot on';
        s.style.setProperty('--accent', it.accent);
        s.setAttribute('aria-label', it.name + ' ' + durText(it, e.dur));
        s.appendChild(mkSpan('slot-icon', it.icon));
        s.appendChild(mkSpan('slot-name', it.short));
        s.appendChild(mkSpan('slot-dur', durText(it, e.dur)));
      } else {
        s.className = 'slot empty';
        s.setAttribute('aria-label', '빈 슬롯');
        s.textContent = '+';
      }
      elSlotsEl.appendChild(s);
    }
  }

  /* ---------- 확장(v2 로직) ---------- */
  function applyExpand() {
    var b = blocks.length ? blocks[blocks.length - 1] : null, ow, nw, nx;
    if (b) {
      ow = b.w; nw = Math.min(HBCore.expandWidth(ow), W, Math.max(ow, EXPAND_CAP));
      nx = clamp(b.x + ow / 2 - nw / 2, 0, Math.max(0, W - nw));
      if (snowAnim && snowAnim.b === b) {
        var dx = nx - b.x;
        snowAnim.from += dx; snowAnim.to = clamp(snowAnim.to + dx, 0, Math.max(0, W - nw));
      }
      b.x = nx; b.w = nw; topX = nx; topW = nw; flyW = nw;
      if (b.el) {
        var be = b.el;
        be.style.transition = 'width .25s ease, transform .25s ease';
        be.style.width = nw.toFixed(2) + 'px';
        be.style.transform = trans(nx, topY(blocks.length - 1));
        setTimeout(function () { be.style.transition = ''; }, 320);
      }
    } else {
      ow = flyW; nw = Math.min(HBCore.expandWidth(ow), W, Math.max(ow, EXPAND_CAP)); flyW = nw;
    }
    if (flyEl) {
      var fw0 = fly.w;
      fly.w = nw; flyW = nw;
      fly.x = clamp(fly.x - (nw - fw0) / 2, 0, Math.max(0, W - nw));
      flyEl.style.width = nw.toFixed(2) + 'px';
      drawFly();
    }
  }

  /* ---------- 획득 ---------- */
  function acquireItem(item, source) {
    if (!item) return;
    if (item.id === 'gold') {
      score += C.GOLDEN_POINTS;
      coins += HBCore.coinFor('gold');
      runItems.push('gold');
      showBonus('⭐ 황금 별! +' + C.GOLDEN_POINTS, W / 2, 120);
      toast('⭐ 황금 별! +' + C.GOLDEN_POINTS + '점 · +' + HBCore.coinFor('gold') + '코인');
      try { HBAudio.golden(); } catch (e1) {}
      hud(true);
      setItemHint(item.icon + ' ' + item.name + ' — ' + item.hint);
      return;
    }
    if (item.id === 'expand') {
      applyExpand();
      runItems.push('expand');
      toast('↔️ 확장! 맨 위 판이 넓어졌어요');
      try { HBAudio.itemUse(); } catch (e2) {}
      hud();
      setItemHint(item.icon + ' ' + item.name + ' — ' + item.hint);
      return;
    }
    var k = findInv(item.id), idx, cls = 'pop';
    if (k >= 0) {
      inv[k].dur += item.dur;
      inv[k].age = ++ageSeq;
      idx = k;
      toast(item.icon + ' ' + item.name + ' 충전 (총 ' + durText(item, inv[k].dur) + ')');
    } else if (inv.length < C.SLOT_CAP) {
      inv.push({id: item.id, dur: item.dur, age: ++ageSeq});
      idx = inv.length - 1;
      toast(item.icon + ' ' + item.name + ' 획득 (' + durText(item, item.dur) + ')');
    } else {
      idx = oldestIdx();
      var old = HBCore.itemById(inv[idx].id);
      inv[idx] = {id: item.id, dur: item.dur, age: ++ageSeq};
      cls = 'replaced';
      toast("슬롯 가득! '" + (old ? old.short : '?') + "' → '" + item.short + "' 교체");
    }
    runItems.push(item.id);
    renderSlots();
    slotAnim(idx, cls, cls === 'replaced' ? 600 : 380);
    try { HBAudio.itemGet(item.grade); } catch (e3) {}
    setItemHint(item.icon + ' ' + item.name + ' — ' + item.hint);
  }

  /* ---------- 하늘 아이템 (직접 터치만) ---------- */
  function pickRare() {
    var pool = [], i;
    for (i = 0; i < HBCore.ITEMS.length; i++) if (HBCore.ITEMS[i].grade === 'rare') pool.push(HBCore.ITEMS[i]);
    return pool.length ? pool[Math.floor(Math.random() * pool.length) % pool.length] : HBCore.rollItem(Math.random);
  }
  function spawnFieldItem(opts) {
    opts = opts || {};
    if (state === 'over') return null;
    if (startEl && startEl.classList.contains('on')) return null;
    var item = null, golden = false;
    if (opts.forceId) {
      item = HBCore.itemById(opts.forceId);
      if (!item) return null;
      golden = (opts.forceGolden === undefined || opts.forceGolden === null) ? item.id === 'gold' : !!opts.forceGolden;
      if (golden && item.id !== 'gold') golden = false;
    } else if (opts.forceGolden) {
      item = HBCore.itemById('gold'); golden = true;
    } else if (opts.bonus || opts.guaranteeRare) {
      if (Math.random() < 0.25) { item = HBCore.itemById('gold'); golden = true; }
      else { item = pickRare(); golden = false; }
    } else {
      var r = HBCore.rollSpawn(Math.random);
      item = r.item; golden = !!r.golden;
    }
    if (!item) return null;
    spawnLog.push({floor: (opts.atFloor !== undefined ? opts.atFloor : floors), id: item.id, golden: golden, reason: opts.bonus ? 'bonus' : (opts.forceId ? 'force' : 'interval')});
    if (spawnLog.length > 40) spawnLog.splice(0, spawnLog.length - 40);
    var xMax = Math.max(0, W - 238), x = 84 + Math.random() * xMax, y = 24 + Math.random() * 34;
    // 기존 필드 아이템과 태그가 겹치지 않게 자리 재시도(8회)
    for (var tryN = 0; tryN < 8; tryN++) {
      var okPos = true;
      for (var fi2 = 0; fi2 < fieldItems.length; fi2++) {
        if (Math.abs(fieldItems[fi2].baseX - x) < 84 && Math.abs(fieldItems[fi2].y - y) < 70) { okPos = false; break; }
      }
      if (okPos) break;
      x = 84 + Math.random() * xMax; y = 24 + Math.random() * 48;
    }
    var it = {
      item: item, id: item.id, golden: golden, x: x, baseX: x, y: y,
      vy: (golden ? 28 : 34) + Math.random() * 6,
      ttl: golden ? C.ITEM_GOLD_TTL : C.ITEM_TTL,
      sway: Math.random() * 6.28, age: 0, dead: false, el: null
    };
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = golden ? 'skyitem gold' : 'skyitem';
    btn.setAttribute('data-item', item.id);
    btn.setAttribute('aria-label', item.name + ' 잡기');
    btn.style.setProperty('--accent', item.accent);
    btn.style.transform = trans(x, y);
    var bub = document.createElement('div');
    bub.className = 'skyitem-bubble';
    bub.appendChild(mkSpan('skyitem-ico', item.icon));
    bub.appendChild(mkSpan('skyitem-ring', ''));
    btn.appendChild(bub);
    btn.appendChild(mkSpan('skyitem-tag', itemTagText(item, golden)));
    function onHit(e) {
      if (e) {
        try { if (e.preventDefault) e.preventDefault(); } catch (e1) {}
        try { if (e.stopPropagation) e.stopPropagation(); } catch (e2) {}
      }
      if (it.dead) return;
      touchFieldItem(it);
    }
    if (window.PointerEvent) btn.addEventListener('pointerdown', onHit, {passive: false});
    else { btn.addEventListener('touchstart', onHit, {passive: false}); btn.addEventListener('mousedown', onHit, false); }
    btn.addEventListener('click', onHit, false);
    it.el = btn;
    layerEl.appendChild(btn);
    fieldItems.push(it);
    try { HBAudio.itemSpawn(item.grade); } catch (e3) {}
    return it;
  }
  function expireFieldItem(fi) {
    fi.dead = true;
    var el = fi.el;
    if (el && el.classList) el.classList.add('out');
    setTimeout(function () { removeEl(el); }, 300);
    for (var i = fieldItems.length - 1; i >= 0; i--) if (fieldItems[i] === fi) fieldItems.splice(i, 1);
    var t = nowMs();
    if (t - missToastAt >= 2000) { missToastAt = t; toast('아이템을 놓쳤어요'); }
  }
  function updateFieldItems(dt, t) {
    if (paused || state === 'over' || state === 'idle') return;
    for (var i = fieldItems.length - 1; i >= 0; i--) {
      var fi = fieldItems[i];
      if (!fi || fi.dead) { fieldItems.splice(i, 1); continue; }
      fi.age += dt; fi.ttl -= dt; fi.y += fi.vy * dt;
      var cx = clamp(fi.baseX + Math.sin(fi.age * 2.6 + fi.sway) * 16, 6, Math.max(6, W - 74));
      fi.x = cx;
      if (fi.el) fi.el.style.transform = trans(fi.x, fi.y);
      if (fi.ttl <= 0 || fi.y > H - 24) expireFieldItem(fi);
    }
  }
  function spawnPop(cx, cy, accent, golden) {
    var cols = [accent || '#F2B93E', '#FFF3C4', '#FFFFFF', 'rgba(246,196,74,1)'];
    var n = golden ? 24 : 20;
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 90 + Math.random() * 240;
      pushPart({x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, g: 480,
        ttl: 0.45 + Math.random() * 0.35, life: 1, s: 2.4 + Math.random() * 3.6, rot: Math.random() * 6,
        vr: (Math.random() - 0.5) * 16, c: cols[i % cols.length], sq: (i % 3 === 0)});
    }
  }
  function clearFieldItems() {
    for (var i = 0; i < fieldItems.length; i++) {
      fieldItems[i].dead = true;
      removeEl(fieldItems[i].el);
    }
    fieldItems = [];
  }
  function flyToSlot(item, cx, cy, targetIdx) {
    var el = document.createElement('div');
    el.className = 'itemfly';
    el.textContent = item.icon;
    el.style.setProperty('--accent', item.accent);
    var ar = appEl ? appEl.getBoundingClientRect() : {left: 0, top: 0, width: W};
    var sx = cx - 20, sy = cy - 20;
    try {
      var lr = layerEl.getBoundingClientRect();
      sx = lr.left - ar.left + cx - 20;
      sy = lr.top - ar.top + cy - 20;
    } catch (e1) {}
    el.style.transform = trans(sx, sy);
    appEl.appendChild(el);
    var w = el.offsetWidth; if (w === 0) { /* reflow */ }
    var tx = (ar.width || W) / 2 - 20, ty = 34, slotEl = null;
    if (targetIdx >= 0 && elSlotsEl && elSlotsEl.children[targetIdx]) {
      slotEl = elSlotsEl.children[targetIdx];
      try {
        var sr = slotEl.getBoundingClientRect();
        tx = sr.left - ar.left + sr.width / 2 - 20;
        ty = sr.top - ar.top + sr.height / 2 - 20;
      } catch (e2) {}
    }
    var tk = runToken;
    raf(function () {
      if (tk !== runToken) { removeEl(el); return; }
      el.style.transition = 'transform .32s cubic-bezier(.3,.7,.4,1), opacity .32s ease-in';
      el.style.transform = trans(tx, ty) + ' scale(.85)';
      el.style.opacity = '0.3';
    });
    setTimeout(function () { removeEl(el); }, 340);
  }
  function touchFieldItem(fi) {
    if (!fi || fi.dead || paused || state === 'over' || state === 'idle') return false;
    if (startEl && startEl.classList && startEl.classList.contains('on')) return false;
    fi.dead = true;
    for (var i = fieldItems.length - 1; i >= 0; i--) if (fieldItems[i] === fi) fieldItems.splice(i, 1);
    var el = fi.el;
    if (el && el.classList) el.classList.add('touched');
    setTimeout(function () { removeEl(el); }, 220);
    try { HBAudio.init(); HBAudio.resume(); HBAudio.itemTouch(); HBAudio.itemFly(); } catch (e) {}
    buzz(12);
    var item = fi.item, cx = fi.x + 34, cy = fi.y + 34;
    spawnPop(cx, cy, item.accent, fi.golden);
    var idx = -1;
    if (item.id !== 'gold' && item.id !== 'expand') {
      var k = findInv(item.id);
      if (k >= 0) idx = k;
      else if (inv.length < C.SLOT_CAP) idx = inv.length;
      else idx = oldestIdx();
    }
    flyToSlot(item, cx, cy, idx);
    acquireItem(item, 'touch');
    return true;
  }

  /* ---------- 진행 훅 ---------- */
  function metaOnFloor(landedFloor) {
    if (floors >= nextItemAt) {
      spawnFieldItem();
      nextItemAt = floors + HBCore.spawnInterval(Math.random);
    }
    // v3.1: 스테이지 클리어 보너스는 격스테이지(20·40·60…)에서만
    if (HBCore.isStageBonusFloor(landedFloor)) {
      var tk = runToken;
      setTimeout(function () {
        if (tk === runToken && !paused && state !== 'over' && state !== 'idle') spawnFieldItem({bonus: true, atFloor: landedFloor});
      }, 500);
    }
  }
  function metaReset() {
    runToken += 1;
    inv = []; runItems = [];
    clearFieldItems();
    nextItemAt = C.ITEM_FIRST_FLOOR; ageSeq = 0;
    spawnLog = [];
    lastContactRate = -1; lastContactBonus = 0; lastContactBounces = -1; lastBasePoints = 0;
    closeItemDesc();
    renderSlots();
    hintTk += 1;
    setItemHint(HINT_BASE);
  }
  function metaOnFrame(dt, t) {}
  function metaOnTap() {
    if (descOpenFlag) closeItemDesc();
    return false;
  }

  /* ---------- 효과 훅 ---------- */
  function metaTol() {
    if (hasItem('magnet')) return HBCore.perfectTolFor(floors + 1);   // 자석이 확정 PERFECT를 주므로 정밀 안경을 낭비하지 않는다
    var base = HBCore.perfectTolFor(floors + 1);
    var left = useItem('precision');
    if (left >= 0) {
      toast('👓 정밀 안경 ×' + left);
      try { HBAudio.itemUse(); } catch (eT) {}
      return HBCore.precisionTol(base);
    }
    return base;
  }
  function metaForcePerfect() {
    if (useItem('magnet') >= 0) {
      toast('🧲 자석 발동! PERFECT');
      try { HBAudio.itemUse(); } catch (e) {}
      return true;
    }
    return false;
  }
  function metaSlow() { return hasItem('slow'); }
  function metaOnLand(res, info) {
    if (!info || !info.slow) return;   // 실제로 감속이 적용된 낙하에서만 횟수를 줄인다
    var k = findInv('slow');
    if (k < 0) return;
    inv[k].dur -= 1;
    if (inv[k].dur <= 0) { inv.splice(k, 1); toast('🐌 감속 종료'); try { HBAudio.itemUse(); } catch (eS) {} }
    renderSlots();
  }
  function metaOnPerfect(comboN) {}
  function metaOnFail() {
    if (useItem('revive') >= 0) {
      toast('🪄 부활! 한 번 더!');
      try { HBAudio.itemUse(); } catch (e) {}
      return true;
    }
    if (combo > 0 && useItem('seal') >= 0) {
      carryCombo = combo;
      toast('🛡️ 콤보 인장! 다음 판도 콤보 유지');
      try { HBAudio.itemUse(); } catch (e2) {}
    }
    return false;
  }
  function metaOnStage(stage, floor) {}

  /* ---------- 설명 UI ---------- */
  function openItemDesc(i) {
    var e = inv[i], it = e ? HBCore.itemById(e.id) : null;
    if (!it) { toast('빈 슬롯 — 하늘 아이템을 직접 터치해 잡으세요!'); return; }
    setText('itemDescIcon', it.icon);
    setText('itemDescName', it.name);
    setText('itemDescGrade', rarityText(it.grade));
    setText('itemDescDur', durText(it, e.dur));
    setText('itemDescText', it.desc);
    if (elItemDesc) {
      elItemDesc.style.setProperty('--accent', it.accent);
      elItemDesc.classList.add('on');
    }
    descOpenFlag = true;
    setItemHint(it.icon + ' ' + it.name + ' — ' + it.hint);
    slotAnim(i, 'flash', 440);
    var tk = ++descTk;
    try { clearTimeout(descHideT); } catch (e1) {}
    descHideT = setTimeout(function () { if (tk === descTk) closeItemDesc(); }, 3500);
  }
  function closeItemDesc() {
    descTk += 1;
    try { clearTimeout(descHideT); } catch (e) {}
    if (elItemDesc) elItemDesc.classList.remove('on');
    descOpenFlag = false;
  }

  function fillGuide() {
    if (!elGuideList) return;
    while (elGuideList.firstChild) elGuideList.removeChild(elGuideList.firstChild);
    for (var i = 0; i < HBCore.ITEMS.length; i++) {
      var it = HBCore.ITEMS[i];
      var card = document.createElement('div');
      card.className = 'guide-item';
      card.style.setProperty('--accent', it.accent);
      var head = document.createElement('div');
      head.className = 'guide-head';
      head.appendChild(mkSpan('guide-ico', it.icon));
      head.appendChild(mkSpan('guide-name', it.name));
      var gr = mkSpan('guide-grade' + (it.grade === 'rare' ? ' rare' : (it.grade === 'gold' ? ' gold' : '')), rarityText(it.grade));
      gr.setAttribute('data-grade', it.grade);
      head.appendChild(gr);
      var dur = (it.id === 'gold' || it.id === 'expand') ? '즉시' : (it.id === 'slow' ? it.dur + '층' : it.dur + '회');
      head.appendChild(mkSpan('guide-dur', dur));
      card.appendChild(head);
      var p = document.createElement('p');
      p.className = 'guide-desc';
      p.textContent = it.desc;
      card.appendChild(p);
      elGuideList.appendChild(card);
    }
  }
  function openGuide() {
    closeItemDesc();
    fillGuide();
    guideOpenFlag = true;
    if (elGuide) elGuide.classList.add('on');
    syncPause();
    uiClick();
  }
  function closeGuide() {
    guideOpenFlag = false;
    if (elGuide) elGuide.classList.remove('on');
    syncPause();
    uiClick();
  }

  function fillRecords() {
    setText('recBestScore', String(best));
    setText('recBestFloor', bestFloor + '층');
    setText('recTotalPlays', plays + '판');
    setText('recTotalFloors', totalFloors + '층');
    setText('recBestCombo', String(bestCombo));
    var ul = $('recRuns');
    if (!ul) return;
    while (ul.firstChild) ul.removeChild(ul.firstChild);
    for (var i = 0; i < recentRuns.length; i++) {
      var r = recentRuns[i];
      if (!r) continue;
      var li = document.createElement('li');
      li.textContent = r.d + ' · ' + r.s + '점 · ' + r.f + '층 · 콤보 ' + r.c;
      ul.appendChild(li);
    }
  }
  function openRecords() {
    closeItemDesc();
    fillRecords();
    recordsOpenFlag = true;
    if (elRecords) elRecords.classList.add('on');
    syncPause();
    uiClick();
  }
  function closeRecords() {
    recordsOpenFlag = false;
    if (elRecords) elRecords.classList.remove('on');
    syncPause();
    uiClick();
  }

  /* ---------- 이벤트 연결 ---------- */
  function bindExtraUi() {
    if (elSlotsEl && elSlotsEl.addEventListener) {
      elSlotsEl.addEventListener('click', function (e) {
        if (e && e.preventDefault) e.preventDefault();
        if (e && e.stopPropagation) e.stopPropagation();
        var tgt = e && e.target, s = null;
        try { s = tgt ? closestSel(tgt, '.slot') : null; } catch (e0) { s = null; }
        if (!s) return;
        var idx = parseInt(s.getAttribute('data-slot'), 10);
        if (inv[idx]) { openItemDesc(idx); uiClick(); }
        else toast('빈 슬롯 — 하늘 아이템을 직접 터치해 잡으세요!');
      });
    }
    click('btnItemGuide', function () { openGuide(); });
    click('btnGuideStart', function () { openGuide(); });
    click('btnOverGuide', function () { openGuide(); });
    click('btnCloseGuide', function () { closeGuide(); });
    click('btnRecordsStart', function () { openRecords(); });
    click('btnOverRecords', function () { openRecords(); });
    click('btnCloseRecords', function () { closeRecords(); });
    click('itemDescClose', function () { closeItemDesc(); uiClick(); });
  }

  function onBgEvent(kind) {
    try {
      if (kind === 'balloon') HBAudio.balloon();
      else if (kind === 'plane') HBAudio.plane();
      else if (kind === 'shooting') HBAudio.shootingStar();
      else if (kind === 'ufo') HBAudio.ufo();
      // bird / hotair / satellite: 소리 없음
    } catch (e) {}
  }

  /* ---------- 테스트 훅 확장 ---------- */
  window.__HB.giveItem = function (id) { acquireItem(HBCore.itemById(id), 'test'); };
  window.__HB.spawnItem = function (id, golden) { return spawnFieldItem({forceId: id, forceGolden: golden}); };
  window.__HB.touchItem = function (i) { var fi = fieldItems[i]; return fi ? touchFieldItem(fi) : false; };
  // 테스트용: 지금 프레임의 실제 위치로 조준 오차를 계산해 tol 안이면 실제 drop() 경로를 호출한다
  window.__HB.autoTap = function (tol) {
    if (state !== 'fly' || paused) return false;
    var t0 = nowMs();
    var dts = Math.min(0.05, Math.max(0, (t0 - fly.t) / 1000));
    var px = flyEff(gravT + dts), tg = topX + windCur;
    var dc = Math.abs((px + fly.w / 2) - (tg + topW / 2));
    if (dc <= (tol === undefined ? 1.6 : tol)) { drop(); return true; }
    return false;
  };
  window.__HB.touchItemAt = window.__HB.touchItem;
  window.__HB.openGuide = openGuide; window.__HB.closeGuide = closeGuide;
  window.__HB.openRecords = openRecords; window.__HB.closeRecords = closeRecords;
  window.__HB.openItemDesc = openItemDesc; window.__HB.closeItemDesc = closeItemDesc;

  boot();
})();
