/* 한 뼘 쌓기 v5 — main.js (화면 흐름·저장·잠금 해제·막힘 방지·기록·디버그 연결, ES5)
 * 규칙·점수·목표·별 판정은 HBSim과 HBCore에 위임하고, 이 모듈은 조립과 흐름만 담당한다.
 */
(function () {
  'use strict';

  var C = HBCore.CFG;
  var UI_SEL = '#title, #slots, #btnItemGuide, #btnSettings, #btnPause, .hud, .slot-bar, .sheet, .modal, #itemDesc, .skyitem, #guide, #records, #pause, #exit';

  function $(id) { return document.getElementById(id); }

  function nowMs() {
    try { return (window.performance && window.performance.now) ? window.performance.now() : Date.now(); }
    catch (e) { return Date.now(); }
  }

  function eventTimeMs(e) {
    var now = nowMs();
    if (e && typeof e.timeStamp === 'number' && isFinite(e.timeStamp) && e.timeStamp > 0) {
      if (Math.abs(e.timeStamp - now) <= 1000) return e.timeStamp;
    }
    return now;
  }

  function eventClientXY(e) {
    if (!e) return null;
    if (typeof e.clientX === 'number' && typeof e.clientY === 'number') {
      return {x: e.clientX, y: e.clientY};
    }
    if (e.touches && e.touches.length > 0) {
      return {x: e.touches[0].clientX, y: e.touches[0].clientY};
    }
    if (e.changedTouches && e.changedTouches.length > 0) {
      return {x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY};
    }
    return null;
  }

  function raf(fn) {
    if (typeof window !== 'undefined' && window.requestAnimationFrame) {
      window.requestAnimationFrame(fn);
    } else {
      setTimeout(function () { fn(nowMs()); }, 16);
    }
  }

  function makeSeed() {
    try {
      if (typeof crypto !== 'undefined' && crypto && typeof crypto.getRandomValues === 'function') {
        var arr = new Uint32Array(1);
        crypto.getRandomValues(arr);
        return arr[0] >>> 0;
      }
    } catch (e) {}
    return (Math.floor(Math.random() * 4294967296)) >>> 0;
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function dateTimeStr() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  // 오늘 날짜(기기 시각 기준) 'YYYY-MM-DD'
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function cloneObj(o) { return JSON.parse(JSON.stringify(o)); }

  function sumCoins(list) {
    var n = 0;
    for (var i = 0; i < list.length; i++) n += list[i].coins || 0;
    return n;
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

  function errStats(arr) {
    if (!arr || !arr.length) return {mean: 0, sd: 0};
    var sum = 0;
    var i;
    for (i = 0; i < arr.length; i++) sum += arr[i];
    var mean = sum / arr.length;
    var vsum = 0;
    for (i = 0; i < arr.length; i++) {
      var d = arr[i] - mean;
      vsum += d * d;
    }
    var sd = Math.sqrt(vsum / arr.length);
    return {
      mean: Math.round(mean * 100) / 100,
      sd: Math.round(sd * 100) / 100
    };
  }

  function buzz(p) {
    try { HBAudio.vibrate(p); } catch (e) {}
  }

  function bgmUnlock() {
    try { if (typeof HBBgm !== 'undefined' && HBBgm && typeof HBBgm.unlock === 'function') HBBgm.unlock(); } catch (e) {}
  }

  function bgmSetEnabled(b) {
    try { if (typeof HBBgm !== 'undefined' && HBBgm && typeof HBBgm.setEnabled === 'function') HBBgm.setEnabled(!!b); } catch (e) {}
  }

  function bgmPlay(track) {
    try { if (typeof HBBgm !== 'undefined' && HBBgm && typeof HBBgm.play === 'function') HBBgm.play(track); } catch (e) {}
  }

  function bgmSetMode(m) {
    try { if (typeof HBBgm !== 'undefined' && HBBgm && typeof HBBgm.setMode === 'function') HBBgm.setMode(m); } catch (e) {}
  }

  function bgmDuck() {
    try { if (typeof HBBgm !== 'undefined' && HBBgm && typeof HBBgm.duck === 'function') HBBgm.duck(); } catch (e) {}
  }

  function bgmStop() {
    try { if (typeof HBBgm !== 'undefined' && HBBgm && typeof HBBgm.stop === 'function') HBBgm.stop(); } catch (e) {}
  }

  function bgmVisible(v) {
    try { if (typeof HBBgm !== 'undefined' && HBBgm && typeof HBBgm.visible === 'function') HBBgm.visible(!!v); } catch (e) {}
  }

  function uiClick() {
    bgmUnlock();
    try {
      HBAudio.init();
      HBAudio.resume();
      HBAudio.uiClick();
    } catch (e) {}
  }

  function bindDown(el, fn) {
    if (!el || !el.addEventListener) return;
    if (typeof window !== 'undefined' && window.PointerEvent) {
      el.addEventListener('pointerdown', fn, {passive: false});
    } else {
      el.addEventListener('touchstart', fn, {passive: false});
      el.addEventListener('mousedown', fn, false);
    }
  }

  function updateWide() {
    try {
      if (window.innerWidth >= 600) document.documentElement.setAttribute('data-wide', '');
      else document.documentElement.removeAttribute('data-wide');
    } catch (e) {}
  }

  function isDocHidden() {
    try {
      return !!(typeof document !== 'undefined' && document && (document.hidden || document.visibilityState === 'hidden'));
    } catch (e) {
      return false;
    }
  }

  var appEl = $('app');
  var bgCanvas = $('bg');

  var save = HBSave.defaults();
  var mode = 'home';          // 'home' | 'play' | 'clear' | 'over'
  var currentStageId = null;
  var lastRunStageId = null;
  var clearNextId = '';
  var currentSeed = null;
  var runBestFloor = 0;
  var bestRecordBroken = false;
  var paused = false;
  var hiddenDuringPlay = false;
  var appHidden = false;
  var loadedReady = false;
  var startQueued = null;     // {kind: 'stage'|'endless'|'sheet'|'map', id?: string}
  var pendingSound = null;
  var pendingBgm = null;
  var pendingVibrate = null;
  var lastBgmVisible = null;
  var runBanked = true;        // 이 판의 기록·스타를 저장에 더했는가
  var runSnap = null;          // 더하기 직전의 저장(이어 쌓기 때 되돌린다)
  var runDebt = 0;             // 이어 쌓기 값: 다음 정산 때 뺀다
  var runTickets = 0;          // 이어 쌓기에 쓴 이어하기권: 다음 정산 때 뺀다
  var shareInfo = null;        // 자랑하기 그림에 넣을 마지막 판
  var runId = '';              // 한 판의 번호. 이어 쌓아도 같다
  var firstTapped = true;      // 첫 실행에서 첫 탭까지 걸린 시간을 한 번만 적는다
  var lostAt = [];             // 짐을 놓친 층
  var catShown = -1;           // 이번 판에서 이미 축하한 고양이 등급
  var runZones = 0;
  var zoneStars = 0;           // 방금 통과한 구간에서 받은 스타(안내 글에 쓴다)
  var rivalFloor = 0;          // 친구 도전장으로 들어왔을 때 친구가 쌓은 층(없으면 0)
  var rivalBeaten = false;
  var prevSciOn = false;
  var pendingLand = null;
  var lastHudState = {score: 0, floors: 0, combo: 0};
  var guide = null;
  var guideNow = 0;

  var demoSim = null;          // 홈에 있을 때 놀이 화면을 비워 두는 판
  var sim = null;
  var driver = null;

  var view = null;
  var ui = null;
  var bg = null;

  var lastT = 0;
  var runStartMs = 0;
  var overAtMs = 0;
  var lastOverFloors = 0;
  var overToken = 0;
  var resumeAt = 0;
  var tutorialStartMs = 0;
  var tutorialTries = 0;

  function isBgmOn(sv) {
    return (sv && typeof sv.bgm === 'boolean') ? sv.bgm : true;
  }

  function copySupport(sup) {
    if (!sup || typeof sup !== 'object') return {t: 0, s: 0, b: 0, k: 0};
    var t = Math.floor(Number(sup.t) || 0);
    var s = Math.floor(Number(sup.s) || 0);
    var b = Math.floor(Number(sup.b) || 0);
    var k = Math.floor(Number(sup.k) || 0);
    if (!isFinite(k) || k < 0 || k > 624) k = 0;
    if (!isFinite(t) || t < 0) t = 0; else if (t > 7199) t = 7199;
    if (!isFinite(s) || s < 0) s = 0; else if (s > 5) s = 5;
    if (!isFinite(b) || b < 0) b = 0; else if (b > 4) b = 4;
    return {t: t, s: s, b: b, k: k};
  }

  function worldNeedStars(worldNo) {
    if (typeof HBStages !== 'undefined' && HBStages && HBStages.worlds) {
      for (var i = 0; i < HBStages.worlds.length; i++) {
        var w = HBStages.worlds[i];
        if (w && w.no === worldNo && typeof w.needStars === 'number') {
          return w.needStars > 0 ? w.needStars : 0;
        }
      }
    }
    return worldNo === 2 ? 14 : 0;
  }

  function findFirstNeedStarStage(sv, worldNo) {
    var list = (typeof HBStages !== 'undefined' && HBStages && HBStages.list) ? HBStages.list : [];
    var stages = (sv && sv.stages) ? sv.stages : {};
    for (var i = 0; i < list.length; i++) {
      var st = list[i];
      if (!st || st.world !== worldNo) continue;
      var e = stages[st.id];
      var bits = e ? (e.s & 7) : 0;
      if (bits !== 7) return st;
    }
    return null;
  }

  function isBonusActive() {
    return !!(mode === 'play' && sim && sim.state && (sim.state.phase === 'bonus' || sim.state.bonus));
  }

  function bonusReasonText(reason, floors) {
    if (reason === 'combo') return 'PERFECT 5번 달성!';
    if (reason === 'item') return '보너스 상자!';
    if (reason === 'floor') {
      var f = (typeof floors === 'number' && floors >= 50) ? (Math.floor(floors / 50) * 50) : 50;
      return f + '층 돌파!';
    }
    if (reason === 'rescue') return '위기 탈출!';
    if (reason === 'lucky') return '행운이 터졌어요!';
    return '보너스 타임!';
  }

  function syncBgmVisible(v) {
    var b = !!v;
    if (b === lastBgmVisible) return;
    lastBgmVisible = b;
    bgmVisible(b);
  }

  /* 무한 쌓기 한 판의 기록·스타·보상을 저장에 더한다(화면은 건드리지 않는다). 한 판에 한 번만 더해진다. */
  function bankEndless(quit) {
    if (runBanked || !sim || !sim.state || sim.state.stageId) return null;
    runBanked = true;
    var res = sim.result();
    runSnap = cloneObj(save);
    var out = {res: res, rewards: [], prevBestFloor: save.bestFloor || 0, isNewBest: false, coins: 0};
    save.gauge = res.gaugeOut;
    save.carryCombo = res.carryOut || 0;
    if (res.supportOut) save.support = copySupport(res.supportOut);
    if (res.floors <= 0 && quit) return out;
    out.isNewBest = res.score > save.bestScore;
    if (out.isNewBest) save.bestScore = res.score;
    if (res.floors > save.bestFloor) save.bestFloor = res.floors;
    if (res.bestCombo > save.bestCombo) save.bestCombo = res.bestCombo;
    save.plays += 1;
    save.totalFloors += res.floors;
    var earned = HBMeta.runStars(save, res.coins);
    save.coins += earned;
    if (runDebt > 0) {
      HBMeta.spend(save, Math.min(runDebt, save.coins));
    }
    HBMeta.gainTicket(save, res.tickets || 0);
    HBMeta.useTickets(save, runTickets);
    save.recentRuns.unshift({s: res.score, f: res.floors, c: res.bestCombo, d: dateTimeStr()});
    if (save.recentRuns.length > 5) save.recentRuns = save.recentRuns.slice(0, 5);
    out.rewards = HBMeta.applyRun(save, runFacts(res), todayKey());
    out.coins = earned + sumCoins(out.rewards);
    var cat = HBMeta.catIndex(save.bestFloor);
    if (cat > HBMeta.catIndex(out.prevBestFloor)) out.rewards.unshift({kind: 'cat', id: HBMeta.CATS[cat].id, text: '고양이 등급 · ' + HBMeta.CATS[cat].name, coins: 0});
    HBPlatform.holdLog('run_final', finalFacts(res, out, !!quit));
    return out;
  }

  // 한 판의 마지막 결과. 이어 쌓으면 다음 정산이 덮어쓰므로 한 판에 한 번만 나간다
  function finalFacts(res, out, quit) {
    return {
      run_id: runId, attempts: (res.continues || 0) + 1, quit: quit, cause: res.cause || '',
      floors: res.floors, score: res.score, play_ms: Math.round(res.ticks / C.TICK_HZ * 1000),
      stars: out.coins, best: res.floors > out.prevBestFloor, rules: C.RULES_VERSION
    };
  }

  function newRunId() { return (Date.now() % 1e10).toString(36) + Math.floor(Math.random() * 1e6).toString(36); }

  function runFacts(res) {
    return {
      floors: res.floors,
      combo: res.bestCombo,
      perfects: res.perfects,
      items: res.items ? res.items.length : 0,
      zones: runZones,
      bonuses: res.bonuses || 0,
      contacts: sim.state.contacts || 0,
      goldens: res.goldens || 0
    };
  }

  // 판을 떠날 때: 아직 더하지 않았으면 지금까지의 기록과 스타를 저장한다
  function leaveRun() {
    var b = bankEndless(true);
    if (!b) return null;
    HBSave.commit(save);
    if (b.isNewBest) HBPlatform.submitScore(b.res.score);
    return b;
  }

  // 앱이 숨겨질 때: 그대로 꺼져도 잃지 않도록 저장해 두고, 놀이는 이어지게 메모리만 되돌린다
  function safetySave() {
    if (!loadedReady || mode !== 'play' || !bankEndless(true)) return;
    HBSave.commit(save);
    save = runSnap;
    runSnap = null;
    runBanked = false;
  }

  function continueCost() {
    return (save.daily.d === todayKey() && save.daily.c) ? HBMeta.CONTINUE_COST : 0;
  }

  // 이어 쌓기 안내: null이면 못 한다
  function continueOffer() {
    if (!sim || !sim.canContinue || !sim.canContinue()) return null;
    var n = sim.state.continues || 0;
    // 오늘 첫 번째는 무료. 스타 값은 한 판에서 이어 쌓을 때마다 두 배가 된다. 이어하기권은 늘 한 장
    var cost = n ? HBMeta.CONTINUE_COST * Math.pow(2, n) : continueCost();
    return {first: !n, cost: cost, ok: save.coins >= cost, tickets: HBMeta.ticketCount(save)};
  }

  var bonusEndAt = -1e9;
  var BONUS_SUM_MS = 900;
  function zoneBanner(ev) {
    var wait = bonusEndAt + BONUS_SUM_MS - nowMs();
    if (!(wait > 0)) { ui.showZoneBanner(ev); return; }
    var tk = overToken;
    setTimeout(function () { if (tk === overToken && mode === 'play') ui.showZoneBanner(ev); }, wait);
  }

  /* ---------- 광고 보고 받는 혜택 (HBAds) ---------- */
  var adBusy = false;
  var runDoubled = false;                // 스타 두 배는 한 판에 한 번
  var priceMap = {};

  // 이어 쌓기로 되돌아가도 남아야 하는 것은 되돌릴 저장에도 함께 넣는다
  function bothSaves(fn) {
    fn(save);
    if (runSnap) fn(runSnap);
  }

  function adOf(slot) {
    if (HBAds.left(save, slot, todayKey()) <= 0 || (slot === 'coin2' && runDoubled)) return 'no';
    if (HBShop.hasFlag(save, 'noads')) return 'free';
    var st = HBPlatform.adState();
    return st === 'ready' ? 'ok' : (st === 'none' ? 'no' : 'wait');
  }

  // 광고를 끝까지 봤을 때만 give를 부른다
  function watchAd(slot, give) {
    var st = adOf(slot);
    if (adBusy || (st !== 'ok' && st !== 'free')) {
      if (st === 'wait') ui.toast('광고를 불러오는 중이에요');
      return;
    }
    var tk = overToken;
    var from = mode;
    function pay() {
      bothSaves(function (s) { HBAds.take(s, slot, todayKey()); });
      HBSave.commit(save);             // 이어 쌓기는 저장을 되돌리므로 그 전에 적어 둔다
      give(tk === overToken && mode === from);
      if (ui) ui.syncOffers();
    }
    if (st === 'free') { pay(); return; }
    adBusy = true;
    HBPlatform.log('ad_show', {slot: slot});
    try { HBAudio.stopLoops(); } catch (e) {}
    syncBgmVisible(false);
    HBPlatform.adShow(function (earned) {
      adBusy = false;
      syncBgmVisible(!appHidden);
      HBPlatform.log('ad_end', {slot: slot, earned: earned});
      if (earned) pay();
      else ui.toast('끝까지 보면 받을 수 있어요');
    });
  }

  // 출발 아이템: 가진 것은 들고 갈지 고르고, 없으면 광고를 보고 하나 받는다. go면 바로 다시 시작한다
  function useBoost(id, go) {
    function start() {
      bothSaves(function (s) { HBMeta.armBoost(s, id, true); });
      if (go && mode === 'over') startEndless(true);
    }
    if (HBMeta.boostCount(save, id) > 0) {
      if (go) start();
      else HBMeta.armBoost(save, id);
      HBSave.commit(save);
      ui.syncOffers();
      return;
    }
    watchAd('boost', function (here) {
      bothSaves(function (s) {
        HBMeta.gainBoost(s, id, 1);
        HBMeta.armBoost(s, id, true);
      });
      HBSave.commit(save);
      HBPlatform.log('boost_get', {id: id});
      try { HBAudio.itemGet('rare'); } catch (e) {}
      if (here) start();
      if (!go) ui.toast(HBCore.itemById(id).name + ' 들고 시작해요!');
    });
  }

  function coinTwice() {
    var add = overCoins;
    if (!(add > 0)) return;
    watchAd('coin2', function (here) {
      overCoins = 0;
      runDoubled = true;
      bothSaves(function (s) { s.coins += add; });
      HBSave.commit(save);
      try { HBAudio.reward(); } catch (e) {}
      if (here) ui.doubleCoins(add * 2);
      else ui.toast('스타 +' + add);
    });
  }

  /* 떨어진 까닭에 맞춰 하나만 권한다 {id, why} */
  var HURT = {cannonHit: 'cannon', bolt: 'lightning', astroHit: 'asteroid', bombHit: 'bomb'};
  var HURT_WHY = {
    cannon: '포탄은 보호막이 막아 줘요', lightning: '번개는 보호막이 막아 줘요',
    asteroid: '소행성은 보호막이 막아 줘요', bomb: '폭탄도 보호막이 막아 줘요'
  };
  var lastHurt = null;
  var overCoins = 0;

  function pickTip(res, best) {
    var gap = best - res.floors;
    if (lastHurt && res.floors - lastHurt.floor <= 4) return {id: 'shield', why: HURT_WHY[lastHurt.id]};
    if (gap > 0 && gap <= 8) return {id: 'five', why: '한 번에 5층! 기록이 코앞이에요'};
    if (res.cause === 'thin') return {id: 'shield', why: '보호막이면 3턴 동안 안 깎여요'};
    return {id: 'revive', why: '떨어져도 한 번 더 살아나요'};
  }

  // 게임이 끝난 뒤의 이어하기권 선물. 이어 쌓기로 되돌아가도 남도록 되돌릴 저장에도 넣는다
  function giftTicket(rewards) {
    var roll = Math.random();
    var got = HBMeta.giftTicket(save, todayKey(), roll);
    if (!got) return;
    if (runSnap) HBMeta.giftTicket(runSnap, todayKey(), roll);
    rewards.unshift(got);
  }

  function continueRun(how) {
    var off = continueOffer();
    var byTicket = how === 'ticket';
    var byAd = how === 'ad';
    if (mode !== 'over' || !off || !(byTicket ? off.tickets > 0 : (byAd ? off.first : off.ok)) || !runSnap || !sim.continueRun()) return false;
    var keep = {sound: save.sound, bgm: save.bgm, vibrate: save.vibrate};
    save = runSnap;
    runSnap = null;
    save.sound = keep.sound;
    save.bgm = keep.bgm;
    save.vibrate = keep.vibrate;
    HBMeta.syncDay(save, todayKey());
    if (byTicket) runTickets += 1;
    else if (!byAd) {
      if (off.cost === 0) save.daily.c = 1;
      runDebt += off.cost;
    }
    runBanked = false;
    overToken += 1;
    mode = 'play';
    hiddenDuringPlay = false;
    ui.hideOver();
    ui.renderHud(sim.state, hudOpts(false));
    createGuide({mission: false, first: false, best: save.bestFloor || 0, goalText: null});
    if (driver) driver.resume(nowMs());
    bgmSetMode('play');
    processEvents(sim.drainEvents());
    syncGuideView();
    syncPause();
    syncLoops();
    HBPlatform.log('continue', {run_id: runId, attempt_no: (sim.state.continues || 0) + 1, floors: sim.state.floors, cost: byTicket || byAd ? 0 : off.cost, ticket: byTicket, ad: byAd});
    return true;
  }

  // 모은 왕관·층·PERFECT를 할 일과 업적에도 더한다(미션)
  function bankMission(res) {
    var out = HBMeta.applyRun(save, runFacts(res), todayKey());
    runSnap = null;
    giftTicket(out);
    return out;
  }

  function cancelPendingLand() {
    pendingLand = null;
  }

  function missionGoalText(stDef) {
    if (!stDef || !stDef.goal) return null;
    var g = stDef.goal;
    if (g.t === 'height') return g.n + '층까지 쌓아봐요';
    if (g.t === 'perfect') return 'PERFECT ' + g.n + '번을 해봐요';
    if (g.t === 'cargo') return '짐 ' + g.k + '개를 배달해요';
    if (g.t === 'width') return g.n + '층까지 빨간 선보다 넓게!';
    if (g.t === 'contact') return '벽 안 닿고 ' + g.n + '층 쌓아봐요';
    return null;
  }

  function createGuide(opts) {
    guideNow = 0;
    if (typeof HBGuide !== 'undefined' && HBGuide && typeof HBGuide.create === 'function') {
      guide = HBGuide.create(opts);
    } else {
      guide = null;
    }
  }

  function syncGuideView() {
    if (!ui || !ui.renderGuide) return;
    if (mode !== 'play' || !guide) {
      ui.renderGuide(null);
      return;
    }
    var cur = null;
    try { cur = guide.current(guideNow); } catch (e) { cur = null; }
    ui.renderGuide(cur);
  }

  function feedGuide(ev, st) {
    if (!guide || !ev || mode !== 'play') return;
    try { guide.event(ev, st, guideNow); } catch (e) {}
  }

  function sayGuide(msg) {
    if (!msg) return;
    if (guide && mode === 'play') {
      try { guide.say(msg, guideNow); } catch (e) {}
      syncGuideView();
    } else if (ui && ui.renderGuide && mode === 'play') {
      ui.renderGuide(msg);
    }
  }

  function activeState() {
    if (mode === 'home') return demoSim ? demoSim.state : null;
    return sim ? sim.state : null;
  }

  function currentScreen() {
    if (ui && ui.isExitOpen()) return 'exit';
    if (ui && ui.isTitleOpen()) return 'title';
    if (ui && ui.isPauseOpen()) return 'pause';
    if (mode === 'clear' || (ui && ui.isClearOpen())) return 'clear';
    if (mode === 'over' || (ui && ui.isOverOpen())) return 'over';
    if (ui && ui.isStageSheetOpen()) return 'stage';
    if (ui && ui.isMapOpen()) return 'map';
    if (mode === 'play') return 'play';
    return 'home';
  }

  function hudOpts(pop) {
    var st = activeState();
    var totalCoins = save.coins;
    if (mode === 'play' && st) totalCoins = save.coins + st.coins;
    return {
      bestScore: save.bestScore,
      totalCoins: totalCoins,
      soundOn: save.sound,
      bgmOn: isBgmOn(save),
      isOver: mode === 'over' || mode === 'clear',
      pop: !!pop,
      seed: currentSeed,
      frozenHud: pendingLand ? pendingLand.frozenHud : null
    };
  }

  function syncLoops() {
    var live = (mode === 'play' && !paused && !hiddenDuringPlay && sim && sim.state.phase !== 'over');
    var cl = (live && sim) ? sim.state.climate : null;
    try { HBAudio.wind(live && HBCore.hasClimate(cl, 'wind')); } catch (e1) {}
    try { HBAudio.fire(live && HBCore.hasClimate(cl, 'fire')); } catch (e2) {}
    try { HBAudio.storm(live && HBCore.hasClimate(cl, 'storm')); } catch (e3) {}
  }

  function applySettings() {
    var bgmOn = isBgmOn(save);
    try {
      HBAudio.setEnabled(save.sound);
      HBAudio.setVibrateEnabled(save.vibrate);
    } catch (e) {}
    bgmSetEnabled(bgmOn);
    if (ui) {
      ui.syncSwitches(save.sound, save.vibrate, bgmOn);
      ui.renderHud(activeState(), hudOpts(false));
    }
    syncLoops();
  }

  function syncPause() {
    var shouldPause = (ui && ui.isAnyModalOpen()) || hiddenDuringPlay;
    if (shouldPause === paused) return;
    paused = shouldPause;
    if (paused) {
      if (mode === 'play' && driver) driver.pause();
      if ((ui && ui.isPauseOpen()) || hiddenDuringPlay) {
        try { HBAudio.stopLoops(); } catch (e) {}
      }
      if (mode === 'play' && !hiddenDuringPlay) {
        bgmSetMode('low');
      }
    } else {
      var t = nowMs();
      lastT = 0;
      if (mode === 'play' && driver) driver.resume(t);
      syncLoops();
      if (mode === 'play') {
        bgmSetMode(isBonusActive() ? 'bonus' : 'play');
      }
    }
  }

  function onBgEvent(kind) {
    try {
      if (kind === 'balloon') HBAudio.balloon();
      else if (kind === 'plane') HBAudio.plane();
      else if (kind === 'shooting') HBAudio.shootingStar();
      else if (kind === 'ufo') HBAudio.ufo();
    } catch (e) {}
  }

  function resizeBg() {
    if (!bg) return;
    try {
      bg.resize(window.innerWidth, window.innerHeight, Math.min(2, window.devicePixelRatio || 1));
    } catch (e) {}
  }

  function drawBg(dt, t) {
    if (!bg) return;
    try {
      var tSec = t / 1000;
      var st = activeState();
      var goldenOn = (mode === 'play' && st && !!st.golden);
      bg.setEnv({
        fever: !!goldenOn,
        climate: st ? st.climate : ['none'],
        paused: paused
      });
      bg.update(paused ? 0 : dt, tSec);
      bg.draw(tSec);
    } catch (e) {}
  }

  /* ---------- 스테이지 클리어 처리 ---------- */
  function onStageClear() {
    if (!sim) return;
    cancelPendingLand();
    prevSciOn = false;
    mode = 'clear';
    hiddenDuringPlay = false;
    overAtMs = nowMs();
    var res = sim.result();
    var id = res.stage;
    var stDef = HBStages.get(id);

    try { HBAudio.stopLoops(); } catch (e0) {}
    bgmSetMode('low');

    save.gauge = res.gaugeOut;
    save.stagePlays += 1;
    save.totalFloors += res.floors;

    var oldEntry = (save.stages && save.stages[id]) ? save.stages[id] : {s: 0, f: 0, k: false};
    var oldBits = (oldEntry.s || 0) & 7;
    var had2 = HBSave.unlocked(save, '2-1');
    var wasCleared = !!(oldBits & 1);
    var earnedBits = (res.stars[0] ? 1 : 0) | (res.stars[1] ? 2 : 0) | (res.stars[2] ? 4 : 0);
    var mergedBits = (oldBits | earnedBits) & 7;
    var newlyBits = mergedBits & (~oldBits);
    var newStars = ((newlyBits & 1) ? 1 : 0) + ((newlyBits & 2) ? 1 : 0) + ((newlyBits & 4) ? 1 : 0);

    // 스타: 판에서 번 것 + 첫 클리어 30(반복 10) + 새로 딴 왕관 하나당 10
    var clearBonus = wasCleared ? 10 : 30;
    var starBonus = newStars * 10;
    var coinsGained = HBMeta.runStars(save, res.coins) + clearBonus + starBonus;
    save.coins += coinsGained;
    save.stages[id] = {s: mergedBits, f: 0, k: !!oldEntry.k};

    var firstClear11 = (id === '1-1' && !wasCleared);

    if (id === '1-1' && !save.tutorialDone) {
      save.tutorialDone = true;
      HBPlatform.log('tutorial_done', {
        duration_ms: Math.max(0, Math.round(overAtMs - (tutorialStartMs || runStartMs))),
        tries: Math.max(1, tutorialTries)
      });
    }

    var rewards = bankMission(res);
    HBSave.commit(save);

    var goal = sim.state.goal || {have: 0, need: 0};
    var starTotal = (res.stars[0] ? 1 : 0) + (res.stars[1] ? 1 : 0) + (res.stars[2] ? 1 : 0);
    var es = errStats(sim.state.landErr);
    HBPlatform.log('stage_end', {
      run_id: runId,
      lost_at: lostAt.join('+'),
      id: id,
      cleared: true,
      cause: 'clear',
      floors: res.floors,
      have: goal.have,
      need: goal.need,
      stars: starTotal,
      duration_ms: Math.max(0, Math.round(overAtMs - runStartMs)),
      goldens: res.goldens || 0,
      err_mean: es.mean,
      err_sd: es.sd
    });

    ui.renderHud(sim.state, hudOpts(false));
    ui.setGolden(false);
    try { HBAudio.record(); } catch (e1) {}
    try { if (HBAudio.confetti) HBAudio.confetti(); } catch (e1c) {}

    var opened2 = !had2 && HBSave.unlocked(save, '2-1');
    // 이번 판으로 열렸어도 1장에 깰 미션이 남아 있으면 그쪽을 먼저 권한다
    var follow = HBStages.next(id);
    var followDone = !follow || follow.world > 1 || !!(save.stages[follow.id] && (save.stages[follow.id].s & 1));
    var nextSt = opened2 && followDone ? HBStages.get('2-1') : follow;
    clearNextId = nextSt ? nextSt.id : '';
    var nextUnlocked = nextSt ? HBSave.unlocked(save, nextSt.id) : false;
    var w1Stars = HBSave.starCount(save, 1);

    var tk = ++overToken;
    setTimeout(function () {
      if (tk === overToken && mode === 'clear') {
        ui.showClear({
          stageDef: stDef,
          res: res,
          save: save,
          coinsGained: coinsGained + sumCoins(rewards),
          rewards: rewards,
          clearBonus: clearBonus,
          starBonus: starBonus,
          firstClear11: firstClear11,
          nextStage: nextSt,
          nextUnlocked: nextUnlocked,
          opened2: opened2,
          w1Stars: w1Stars
        });
      }
    }, 220);
  }

  /* ---------- 실패 / 게임오버 처리 (여행 모드 · 무한 모드 분기) ---------- */
  function onRunOver() {
    if (!sim) return;
    cancelPendingLand();
    prevSciOn = false;
    mode = 'over';
    hiddenDuringPlay = false;
    overAtMs = nowMs();
    if (driver) driver.pause();
    var res = sim.result();
    lastOverFloors = res.floors;

    try { HBAudio.stopLoops(); } catch (e0) {}
    bgmSetMode('low');

    if (res.stage) {
      save.gauge = res.gaugeOut;
      var id = res.stage;
      var stDef = HBStages.get(id);
      save.stagePlays += 1;
      save.totalFloors += res.floors;
      var stageStars = HBMeta.runStars(save, res.coins);
      save.coins += stageStars;

      var oldEntry = (save.stages && save.stages[id]) ? save.stages[id] : {s: 0, f: 0, k: false};
      var nextFails = (oldEntry.f || 0) + 1;
      save.stages[id] = {s: (oldEntry.s || 0) & 7, f: nextFails, k: !!oldEntry.k};
      var failRewards = bankMission(res);
      overCoins = stageStars + sumCoins(failRewards);
      HBSave.commit(save);

      var goal = sim.state.goal || {have: 0, need: 0};
      var esSt = errStats(sim.state.landErr);
      HBPlatform.log('stage_end', {
      run_id: runId,
      lost_at: lostAt.join('+'),
        id: id,
        cleared: false,
        cause: res.cause || '',
        floors: res.floors,
        have: goal.have,
        need: goal.need,
        stars: 0,
        duration_ms: Math.max(0, Math.round(overAtMs - runStartMs)),
        goldens: res.goldens || 0,
        err_mean: esSt.mean,
        err_sd: esSt.sd
      });

      ui.renderHud(sim.state, hudOpts(false));
      ui.setGolden(false);
      try { HBAudio.gameover(); } catch (e1) {}

      var nextSt = HBStages.next(id);
      var alreadyCleared = !!((oldEntry.s || 0) & 1);
      var canSkip = !!(nextSt && stDef && nextSt.world === stDef.world && !alreadyCleared && nextFails >= 8);

      var tkSt = ++overToken;
      setTimeout(function () {
        if (tkSt === overToken && mode === 'over') {
          ui.showStageOver({
            stageDef: stDef,
            res: res,
            goal: goal,
            fails: nextFails,
            coins: overCoins,
            rewards: failRewards,
            canSkip: canSkip
          });
        }
      }, 240);
      return;
    }

    // 무한 쌓기
    var rankBefore = save.rank;
    var bank = bankEndless(false);
    if (!bank) return;
    if (res.floors >= 5) giftTicket(bank.rewards);
    var prevBestFloor = bank.prevBestFloor;
    var isNewBest = bank.isNewBest;

    var markN = HBCore.landmarksPassed(res.floors);
    var mark = markN ? HBCore.LANDMARKS[markN - 1] : null;
    shareInfo = {
      floors: res.floors,
      height: HBCore.heightText(res.floors),
      score: String(res.score).replace(/\B(?=(\d{3})+$)/g, ','),
      badge: mark ? mark.id : null,
      mark: mark ? mark.name : null,
      markN: markN,
      best: isNewBest
    };

    HBSave.commit(save);
    if (isNewBest) HBPlatform.submitScore(res.score);

    var zObj = sim.state.zone || null;
    var zoneNum = (res.zone !== undefined && res.zone !== null) ? res.zone : (zObj ? (zObj.index || 0) : 0);
    var hazardStr = (zObj && zObj.hazards && zObj.hazards.length > 0) ? zObj.hazards.join('+') : '';
    if (!hazardStr && sim.state.climate && sim.state.climate.length > 0 && sim.state.climate[0] !== 'none') {
      hazardStr = sim.state.climate.join('+');
    }

    var es = errStats(sim.state.landErr);
    HBPlatform.log('run_end', {
      run_id: runId,
      attempt_no: (res.continues || 0) + 1,
      nth: save.plays,
      floors: res.floors,
      score: res.score,
      cause: res.cause || '',
      duration_ms: Math.max(0, Math.round(overAtMs - runStartMs)),
      stage: sim.state.stage ? sim.state.stage.index : 1,
      zone: zoneNum,
      hazard: hazardStr,
      perfects: res.perfects,
      contacts: sim.state.contacts,
      items: res.items ? res.items.length : 0,
      err_mean: es.mean,
      err_sd: es.sd,
      continues: res.continues || 0,
      stars: bank.coins,
      rival: rivalFloor,
      best: isNewBest
    });

    ui.renderHud(sim.state, hudOpts(false));
    ui.setGolden(false);

    try { HBAudio.gameover(); } catch (e2) {}
    if (isNewBest || (res.floors > prevBestFloor && res.floors > 0)) {
      try { HBAudio.record(); } catch (e3) {}
      bgmDuck();
    }

    overCoins = bank.coins;
    var tk = ++overToken;
    setTimeout(function () {
      if (tk === overToken && mode === 'over') {
        ui.showEndlessOver(res, save, {
          isNewBest: isNewBest,
          prevBestFloor: prevBestFloor,
          rival: rivalFloor,
          nextBuy: HBMeta.nextBuy(save),
          coins: bank.coins,
          rewards: bank.rewards,
          offer: continueOffer(),
          tip: pickTip(res, prevBestFloor)
        });
        if (isNewBest || res.floors > prevBestFloor) view.triggerFireworks(6, true);
        if (save.rank > rankBefore) { try { HBAudio.rankUp(); } catch (eRk) {} }
        else if (bank.rewards.length) { try { HBAudio.reward(); } catch (eRw) {} }
      }
    }, 240);
  }

  /* ---------- 시뮬레이션 이벤트 처리 ---------- */
  function emitFxBatch(fxParts, fxSolo, fxPerfectCombo, fxHasBestBreak) {
    if (mode !== 'play' || !ui) return;
    if (fxSolo) {
      if (fxHasBestBreak) {
        ui.showFxParts([{text: '최고 기록 돌파!'}, {text: fxSolo.text, itemId: fxSolo.itemId || null}], 'gold');
      } else {
        ui.showFx(fxSolo.text, fxSolo.tone, {itemId: fxSolo.itemId || null});
      }
      return;
    }
    if (!fxParts || !fxParts.length) return;
    var chosen;
    if (fxParts.length <= 2) {
      chosen = fxParts;
    } else {
      var priIdx = -1;
      var perfIdx = -1;
      for (var p = 0; p < fxParts.length; p++) {
        if (fxParts[p].isPriority && priIdx < 0) priIdx = p;
        if (fxParts[p].isPerfect && perfIdx < 0) perfIdx = p;
      }
      if (priIdx >= 0 && perfIdx >= 0 && priIdx !== perfIdx) {
        chosen = [fxParts[priIdx], fxParts[perfIdx]];
      } else if (priIdx >= 2) {
        chosen = [fxParts[0], fxParts[priIdx]];
      } else if (perfIdx >= 2) {
        chosen = [fxParts[0], fxParts[perfIdx]];
      } else {
        chosen = [fxParts[0], fxParts[1]];
      }
    }
    var tone = 'info';
    var hasPerf = false;
    for (var c = 0; c < chosen.length; c++) {
      if (chosen[c].isPerfect) hasPerf = true;
      if (chosen[c].tone === 'gold') tone = 'gold';
      else if (chosen[c].tone === 'warn' && tone !== 'gold') tone = 'warn';
    }
    ui.showFxParts(chosen, tone, {perfectCombo: hasPerf ? fxPerfectCombo : 0});
  }

  function isDeferrableLandTail(type) {
    return type === 'milestone' || type === 'contact' || type === 'near' ||
      type === 'badge' || type === 'stageClear' || type === 'zoneClear' ||
      type === 'rest' || type === 'refill' || type === 'goldenStart' || type === 'sciTurn' ||
      type === 'sciOut' || type === 'goal' || type === 'astroDodge' || isSpecialEvent(type);
  }

  // 특수블록·랜드마크처럼 판이 내려앉은 뒤에 보여 줄 일
  function isSpecialEvent(t) {
    return t === 'landmark' || t === 'regen' || t === 'specialLand' || t === 'luck';
  }

  function runSpecialEvent(ev, st, nowT, pushFx) {
    var t = ev.type;
    view.onEvent(ev, st, nowT);
    if (t === 'landmark') {
      var lm = HBCore.LANDMARKS[ev.index];
      ui.showLandmark(lm, save.badges.indexOf(lm.id) < 0);
      try { HBAudio.landmark(); } catch (e0) {}
      bgmDuck();
      buzz([20, 40, 20, 40, 60]);
      HBPlatform.log('landmark', {id: lm.id, floor: st.floors});
    } else if (t === 'regen') {
      try { HBAudio.regen(); } catch (e1) {}
      buzz([10, 20, 10]);
      pushFx(ev.gain >= 1 ? '재생! 길이 35% 복원' : '재생! 이미 가득해요', 'gold', false, null, true);
    } else if (t === 'specialLand') {
      buzz(16);
      if (ev.id === 'steel') { try { HBAudio.steelLand(); } catch (e2) {} }
      var say = {regen: '다음 판이 길어져요', magnet: '자석 3턴 시작!', steel: '강철은 끄떡없어요', lucky: '3턴 안에 행운이 올까?'};
      pushFx(say[ev.id] || '', 'gold', false, null, true);
    } else if (t === 'luck') {
      if (ev.hit) pushFx('행운 당첨!', 'gold', false, null, true);
      else if (ev.left <= 0) pushFx('행운은 다음 기회에', 'info');
    }
    ui.renderHud(st, hudOpts(false));
  }

  // M4 장애물·아이템 이벤트: 그림은 hazfx.js, 소리·진동·글은 HBCues 표에서 나온다
  function runCue(ev, st, nowT, pushFx) {
    var cue = HBCues[ev.type];
    view.onEvent(ev, st, nowT);
    if (cue.snd) { try { cue.snd(HBAudio, ev); } catch (e0) {} }
    if (cue.duck) bgmDuck();
    if (cue.buzz) buzz(cue.buzz);
    if (cue.fx) {
      var say = cue.fx(ev);
      pushFx(say[0], say[1], false, null, !!say[2]);
    }
    ui.renderHud(st, hudOpts(false));
  }

  // 친구 도전장의 층을 처음 넘은 순간
  function passRival(st, floor, pushFx) {
    if (st.stageId || !rivalFloor || rivalBeaten || floor <= rivalFloor) return;
    rivalBeaten = true;
    view.triggerFireworks();
    try { HBAudio.record(); } catch (e) {}
    buzz([14, 36, 18]);
    pushFx('친구 기록 돌파!', 'gold', false, null, true);
  }

  function firePendingLand(nowT) {
    var pl = pendingLand;
    pendingLand = null;
    if (!pl || mode !== 'play' || !sim) return;
    var st = sim.state;
    var ev = pl.ev;
    var fxParts = [];
    var fxSolo = null;
    var fxPerfectCombo = 0;
    var fxHasBestBreak = false;
    var hasZoneClear = false;

    function pushFx(text, tone, isPerfect, itemId, isPriority) {
      if (!text) return;
      fxParts.push({
        text: text,
        tone: tone || 'info',
        isPerfect: !!isPerfect,
        itemId: itemId || null,
        isPriority: !!isPriority
      });
    }

    var prevFloor = Math.max(0, ev.floor - 1);
    var prevCombo = ev.perfect ? Math.max(0, ev.combo - 1) : 0;
    try {
      if (HBAudio.highLand) HBAudio.highLand(!!ev.perfect);
      else HBAudio.tap(prevFloor, prevCombo);
    } catch (eHl) {}
    if (ev.cut) {
      try { HBAudio.cut(); } catch (eCu) {}
    }
    if (ev.perfect) {
      try { HBAudio.perfect(ev.combo, pl.golden); } catch (ePe) {}
      if (ev.combo >= 3) { try { if (HBAudio.firework) HBAudio.firework(); } catch (eFw) {} }
      if (ev.combo >= 5) { try { if (HBAudio.confetti) HBAudio.confetti(); } catch (eCf) {} }
      if (ev.combo === 10) bgmDuck();
      if (ev.combo >= 5) buzz([14, 42, 18]);
      else buzz(12);
      fxPerfectCombo = ev.combo || 1;
      pushFx('PERFECT' + (ev.combo > 1 ? (' ×' + ev.combo) : '') + ' +' + ev.add, 'gold', true);
    } else {
      buzz(8);
    }
    if (ev.mult > 1) {
      try { HBAudio.triple(); } catch (eTr) {}
      pushFx('높이 점수 ×' + ev.mult + '! +' + ev.add, 'gold', false, null, true);
    }
    feedGuide(ev, st);

    passRival(st, ev.floor, pushFx);
    if (!st.stageId && !bestRecordBroken && runBestFloor >= 5 && ev.floor > runBestFloor) {
      bestRecordBroken = true;
      fxHasBestBreak = true;
      view.markBestPassed();
      view.triggerFireworks();
      try { HBAudio.record(); } catch (eBr) {}
      try { if (HBAudio.firework) HBAudio.firework(); } catch (eBf) {}
      bgmDuck();
      buzz([14, 36, 18]);
      pushFx('최고 기록 돌파!', 'gold', false, null, true);
    }

    for (var i = 0; i < pl.tailEvents.length; i++) {
      var te = pl.tailEvents[i];
      var tt = te.type;
      feedGuide(te, st);
      if (isSpecialEvent(tt)) {
        runSpecialEvent(te, st, nowT, pushFx);
      } else if (HBCues[tt]) {
        runCue(te, st, nowT, pushFx);
      } else if (tt === 'zoneClear') {
        runZones += 1;
        view.onEvent(te, st, nowT);
        try { HBAudio.zoneClear(); } catch (eZc) {}
        try { if (HBAudio.confetti) HBAudio.confetti(); } catch (eZcf) {}
        hasZoneClear = true;
        fxSolo = {text: '구간 통과! 스타 +' + te.coins, tone: 'gold'};
        zoneStars = te.coins;
      } else if (tt === 'rest') {
        view.onEvent(te, st, nowT);
        var gainPx = Math.round(te.gain || 0);
        if (hasZoneClear) {
          fxSolo = {text: '구간 통과! ' + (gainPx > 0 ? '폭 +' + gainPx + ' · ' : '') + '스타 +' + zoneStars, tone: 'gold'};
        } else {
          try { HBAudio.rest(); } catch (eRe) {}
          fxSolo = {text: gainPx > 0 ? ('쉼터! 폭 +' + gainPx) : '쉼터!', tone: 'gold'};
        }
      } else if (tt === 'refill') {
        view.onEvent(te, st, nowT);
        try { if (HBAudio.refill) HBAudio.refill(); } catch (eRf) {}
        buzz([12, 24, 16]);
      } else if (tt === 'milestone') {
        view.onEvent(te, st, nowT);
        try { HBAudio.milestone(); } catch (eMi) {}
        pushFx('마일스톤 +' + te.points, 'gold');
      } else if (tt === 'contact') {
        view.onEvent(te, st, nowT);
        try { HBAudio.contact(te.bounces === 0); } catch (eCo) {}
        if (te.bounces === 0) pushFx('원터치!', 'info');
        else if (te.points > 0) pushFx('벽 ' + te.bounces + '회 +' + te.points, 'info');
      } else if (tt === 'near') {
        view.onEvent(te, st, nowT);
        try { HBAudio.nearMiss(); } catch (eNe) {}
        pushFx('아슬 +' + te.points, 'warn');
      } else if (tt === 'badge') {
        view.onEvent(te, st, nowT);
        try { HBAudio.milestone(); } catch (eBa) {}
        if (te.points > 0) pushFx('+' + te.points, 'gold');
      } else if (tt === 'stageClear') {
        view.onEvent(te, st, nowT);
        try { HBAudio.stage(); } catch (eSc) {}
        pushFx('스테이지 +' + te.points, 'gold');
      } else if (tt === 'goldenStart') {
        view.onEvent(te, st, nowT);
        try { HBAudio.goldenOn(); } catch (eGs) {}
        ui.setGolden(true);
        pushFx('✨ 황금 시간 시작!', 'gold');
        HBPlatform.log('golden', {floor: st.floors, mode: st.stageId ? 'stage' : 'endless'});
      } else if (tt === 'sciTurn') {
        view.onEvent(te, st, nowT);
      } else if (tt === 'sciOut') {
        view.onEvent(te, st, nowT);
        try { if (HBAudio.sciOut) HBAudio.sciOut(); } catch (eSo) {}
        pushFx('과학자가 떠났어요', 'info');
      }
    }

    emitFxBatch(fxParts, fxSolo, fxPerfectCombo, fxHasBestBreak);
    lastHudState = {score: st.score, floors: st.floors, combo: st.combo};
    ui.renderHud(st, hudOpts(true));
    syncGuideView();
  }

  // 이번 판에서 처음으로 넘은 고양이 등급을 그 자리에서 축하한다
  function cheerCat(st) {
    if (st.stageId || mode !== 'play') return;
    var i = HBMeta.catIndex(st.floors);
    if (i <= catShown) return;
    catShown = i;
    ui.showCatRank(HBMeta.CATS[i]);
    try { HBAudio.rankUp(); } catch (e) {}
    bgmDuck();
    buzz([20, 40, 20, 40, 60]);
    HBPlatform.log('cat_rank', {id: HBMeta.CATS[i].id, floor: st.floors});
  }

  function processEvents(evs) {
    runEvents(evs);
    if (evs && evs.length && sim) cheerCat(sim.state);
  }

  function runEvents(evs) {
    if (!evs || !evs.length || !sim) return;
    var st = sim.state;
    var nowT = nowMs();
    var fxTick = null;
    var fxParts = [];
    var fxSolo = null;
    var fxPerfectCombo = 0;
    var fxHasBestBreak = false;
    var hasZoneClear = false;

    function pushFx(text, tone, isPerfect, itemId, isPriority) {
      if (!text) return;
      fxParts.push({
        text: text,
        tone: tone || 'info',
        isPerfect: !!isPerfect,
        itemId: itemId || null,
        isPriority: !!isPriority
      });
    }

    function flushFx() {
      emitFxBatch(fxParts, fxSolo, fxPerfectCombo, fxHasBestBreak);
      fxParts.length = 0;
      fxSolo = null;
      fxPerfectCombo = 0;
      fxHasBestBreak = false;
      hasZoneClear = false;
    }

    for (var i = 0; i < evs.length; i++) {
      var ev = evs[i];
      if (!ev) continue;
      if (pendingLand && typeof ev.tick === 'number' && ev.tick >= pendingLand.targetTick) {
        flushFx();
        firePendingLand(nowT);
      }
      if (fxTick !== null && ev.tick !== fxTick) {
        flushFx();
      }
      fxTick = ev.tick;
      var t = ev.type;
      if (HURT[t]) lastHurt = {id: HURT[t], floor: st.floors};

      if (pendingLand && ev.tick === pendingLand.landTick && isDeferrableLandTail(t)) {
        pendingLand.tailEvents.push(ev);
        continue;
      }

      if (!(t === 'land' && ev.high > 1)) {
        feedGuide(ev, st);
      }

      if (t === 'launch') {
        if ((st.fly && st.fly.high > 1) || (ev.high && ev.high > 1)) {
          ui.hideBanner();
          try { if (HBAudio.birdRelease) HBAudio.birdRelease(); } catch (eBrls) {}
        }
        view.onEvent(ev, st, nowT);
        if (bg) { try { bg.setFloor(st.stageId ? 1 : ev.floor); } catch (eB) {} }
        syncLoops();
        lastHudState = {score: st.score, floors: st.floors, combo: st.combo};
        ui.renderHud(st, hudOpts(false));
      } else if (isSpecialEvent(t)) {
        runSpecialEvent(ev, st, nowT, pushFx);
      } else if (HBCues[t]) {
        runCue(ev, st, nowT, pushFx);
      } else if (t === 'special') {
        view.onEvent(ev, st, nowT);
        var spec = HBCore.specialById(ev.id);
        try { HBAudio.special(ev.id); } catch (eSp) {}
        buzz([10, 24, 10]);
        if (spec) pushFx(spec.name + ' 등장!', 'gold', false, null, true);
        HBPlatform.log('special', {id: ev.id, floor: ev.floor});
      } else if (t === 'magPull') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.magPull(ev.ok); } catch (eMp) {}
        pushFx(ev.ok ? '자석이 당겼어요!' : '자석이 놓쳤어요', ev.ok ? 'gold' : 'warn', false, null, true);
      } else if (t === 'zone' || t === 'stageHazard') {
        view.onEvent(ev, st, nowT);
        zoneBanner(ev);
        ui.renderHud(st, hudOpts(false));
      } else if (t === 'zoneClear') {
        runZones += 1;
        view.onEvent(ev, st, nowT);
        try { HBAudio.zoneClear(); } catch (eZc) {}
        try { if (HBAudio.confetti) HBAudio.confetti(); } catch (eZcf) {}
        hasZoneClear = true;
        fxSolo = {text: '구간 통과! 스타 +' + ev.coins, tone: 'gold'};
        zoneStars = ev.coins;
        ui.renderHud(st, hudOpts(false));
      } else if (t === 'rest') {
        view.onEvent(ev, st, nowT);
        var gainPx = Math.round(ev.gain || 0);
        if (hasZoneClear) {
          fxSolo = {
            text: '구간 통과! ' + (gainPx > 0 ? '폭 +' + gainPx + ' · ' : '') + '스타 +' + zoneStars,
            tone: 'gold'
          };
        } else {
          try { HBAudio.rest(); } catch (eRe) {}
          fxSolo = {
            text: gainPx > 0 ? ('쉼터! 폭 +' + gainPx) : '쉼터!',
            tone: 'gold'
          };
        }
        ui.renderHud(st, hudOpts(false));
      } else if (t === 'refill') {
        view.onEvent(ev, st, nowT);
        try { if (HBAudio.refill) HBAudio.refill(); } catch (eRf) {}
        buzz([12, 24, 16]);
        ui.renderHud(st, hudOpts(false));
      } else if (t === 'bonusStart') {
        view.onEvent(ev, st, nowT);
        try { if (HBAudio.bonusStart) HBAudio.bonusStart(); } catch (eBs) {}
        bgmSetMode('bonus');
        bgmDuck();
        buzz([14, 30, 14, 30, 20]);
        syncLoops();
        ui.renderHud(st, hudOpts(false));
      } else if (t === 'bonusLand') {
        view.onEvent(ev, st, nowT);
        try { if (HBAudio.bonusLand) HBAudio.bonusLand(ev.n); } catch (eBl) {}
        buzz(8);
        var bonusTotal = (st.bonus && st.bonus.total) ? st.bonus.total : 10;
        if (ev.n >= bonusTotal) {
          try { if (HBAudio.firework) HBAudio.firework(); } catch (eBfw) {}
          try { if (HBAudio.confetti) HBAudio.confetti(); } catch (eBcf) {}
        }
        if (bg) { try { bg.setFloor(ev.floor); } catch (eBbl) {} }
        passRival(st, ev.floor, pushFx);
        if (!st.stageId && !bestRecordBroken && runBestFloor >= 5 && ev.floor > runBestFloor) {
          bestRecordBroken = true;
          fxHasBestBreak = true;
          view.markBestPassed();
          view.triggerFireworks();
          try { HBAudio.record(); } catch (eBbr) {}
          try { if (HBAudio.firework) HBAudio.firework(); } catch (eBbf) {}
          bgmDuck();
          buzz([14, 36, 18]);
          pushFx('최고 기록 돌파!', 'gold', false, null, true);
        }
        pushFx('BONUS ' + (ev.n || 1) + '층 +' + (ev.add || 0), 'gold');
        lastHudState = {score: st.score, floors: st.floors, combo: st.combo};
        ui.renderHud(st, hudOpts(true));
      } else if (t === 'bonusEnd') {
        view.onEvent(ev, st, nowT);
        try { if (HBAudio.bonusEnd) HBAudio.bonusEnd(); } catch (eBe) {}
        bgmSetMode(paused ? 'low' : 'play');
        buzz(12);
        bonusEndAt = nowMs();          // '+N층!'이 떠 있는 동안 구간 안내를 미룬다
        syncLoops();
        lastHudState = {score: st.score, floors: st.floors, combo: st.combo};
        ui.renderHud(st, hudOpts(true));
      } else if (t === 'birdCarry') {
        view.onEvent(ev, st, nowT);
        try { if (HBAudio.birdCarry) HBAudio.birdCarry(); } catch (eBc) {}
      } else if (t === 'sciIn') {
        view.onEvent(ev, st, nowT);
        try { if (HBAudio.sciIn) HBAudio.sciIn(); } catch (eSi) {}
        buzz(10);
        pushFx('과학자 등장! 3번 도와줘요', 'info', false, null, true);
      } else if (t === 'sciTurn') {
        view.onEvent(ev, st, nowT);
      } else if (t === 'sciOut') {
        view.onEvent(ev, st, nowT);
        try { if (HBAudio.sciOut) HBAudio.sciOut(); } catch (eSo) {}
        pushFx('과학자가 떠났어요', 'info');
      } else if (t === 'supportRoll' || t === 'specialRoll') {
        // 표시 없음
      } else if (t === 'fogWarn') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.fogWarn(); } catch (eFw) {}
      } else if (t === 'fogOn') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.fogOn(); } catch (eFo) {}
      } else if (t === 'fogOff') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.fogOff(); } catch (eFf) {}
      } else if (t === 'cannonIn') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.cannonIn(); } catch (eCi) {}
        buzz(10);
      } else if (t === 'cannonOut') {
        view.onEvent(ev, st, nowT);
      } else if (t === 'cannonBlock') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.deflect(); } catch (eCb) {}
        buzz([8, 16, 8]);
        pushFx(ev.by === 'shield' ? '보호막이 막았어요!' : (ev.by === 'steel' ? '강철이 막았어요!' : '황금 시간이 막았어요!'), 'gold', false, null, true);
      } else if (t === 'cannonAim') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.cannonAim(); } catch (eCa) {}
      } else if (t === 'cannonShot') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.cannonShot(); } catch (eCs) {}
        buzz(14);
      } else if (t === 'cannonHit') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.cannonHit(!!ev.big); } catch (eCh) {}
        buzz(ev.big ? [30, 30, 50] : [18, 20, 14]);
        var cutPct = Math.round((ev.ratio || 0) * 100);
        pushFx((ev.big ? '크게 맞았어요! ' : '대포! ') + '\u2212' + cutPct + '%', 'warn', false, null, true);
        ui.renderHud(st, hudOpts(false));
      } else if (t === 'iceMelt') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.iceMelt(); } catch (eIm) {}
      } else if (t === 'goblinWarn') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.goblinWarn(); } catch (eGb1) {}
      } else if (t === 'goblinSwap') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.goblinSwap(); } catch (eGb2) {}
        buzz(12);
      } else if (t === 'stillOn') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.timeStop(); } catch (eTs) {}
        pushFx('장애물이 멈췄어요', 'info', false, 'timestop', true);
        ui.renderHud(st, hudOpts(false));
      } else if (t === 'stillOff') {
        view.onEvent(ev, st, nowT);
        pushFx('시계가 다시 가요', 'info', false, 'timestop');
        ui.renderHud(st, hudOpts(false));
      } else if (t === 'continue') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.continueRun(); } catch (eCr) {}
        buzz([14, 30, 14]);
        pushFx('이어 쌓아요!', 'gold', false, null, true);
        ui.renderHud(st, hudOpts(false));
      } else if (t === 'bounce') {
        view.onEvent(ev, st, nowT);
      } else if (t === 'burn') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.burn(); } catch (eBu) {}
        if (ev.flying && !ev.atMin) buzz(8);
        pushFx(ev.atMin ? '🔥 최소 폭' : (ev.flying ? '🔥 -10%' : '🔥 벽 -10%'), 'warn');
      } else if (t === 'land') {
        if (ev.high > 1) {
          var fallTicks = (typeof ev.fall === 'number' && ev.fall > 0)
            ? Math.round(ev.fall)
            : Math.max(1, Math.round(ev.high * 24 / 980 * C.TICK_HZ));
          view.onEvent(ev, st, nowT);
          try { if (HBAudio.fall) HBAudio.fall(fallTicks / C.TICK_HZ); } catch (eFa) {}
          pendingLand = {
            targetTick: (typeof ev.tick === 'number' ? ev.tick : st.tick) + fallTicks,
            landTick: ev.tick,
            ev: ev,
            golden: !!st.golden,
            frozenHud: {score: lastHudState.score, floors: lastHudState.floors, combo: lastHudState.combo},
            tailEvents: []
          };
        } else {
          var prevFloor = Math.max(0, ev.floor - 1);
          var prevCombo = ev.perfect ? Math.max(0, ev.combo - 1) : 0;
          try { HBAudio.tap(prevFloor, prevCombo); } catch (eTa) {}
          if (ev.cut) {
            try { HBAudio.cut(); } catch (eCu) {}
          }
          if (ev.perfect) {
            try { HBAudio.perfect(ev.combo, !!st.golden); } catch (ePe) {}
            if (ev.combo >= 3) { try { if (HBAudio.firework) HBAudio.firework(); } catch (eLfw) {} }
            if (ev.combo >= 5) { try { if (HBAudio.confetti) HBAudio.confetti(); } catch (eLcf) {} }
            if (ev.combo === 10) bgmDuck();
            if (ev.combo >= 5) buzz([14, 42, 18]);
            else buzz(12);
            fxPerfectCombo = ev.combo || 1;
            pushFx('PERFECT' + (ev.combo > 1 ? (' ×' + ev.combo) : '') + ' +' + ev.add, 'gold', true);
          } else {
            buzz(8);
          }
          view.onEvent(ev, st, nowT);
          passRival(st, ev.floor, pushFx);
          if (!st.stageId && !bestRecordBroken && runBestFloor >= 5 && ev.floor > runBestFloor) {
            bestRecordBroken = true;
            fxHasBestBreak = true;
            view.markBestPassed();
            view.triggerFireworks();
            try { HBAudio.record(); } catch (eBr) {}
            try { if (HBAudio.firework) HBAudio.firework(); } catch (eBrf) {}
            bgmDuck();
            buzz([14, 36, 18]);
            pushFx('최고 기록 돌파!', 'gold', false, null, true);
          }
          lastHudState = {score: st.score, floors: st.floors, combo: st.combo};
          ui.renderHud(st, hudOpts(true));
        }
      } else if (t === 'milestone') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.milestone(); } catch (eMi) {}
        pushFx('마일스톤 +' + ev.points, 'gold');
        ui.renderHud(st, hudOpts(false));
      } else if (t === 'contact') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.contact(ev.bounces === 0); } catch (eCo) {}
        if (ev.bounces === 0) pushFx('원터치!', 'info');
        else if (ev.points > 0) pushFx('벽 ' + ev.bounces + '회 +' + ev.points, 'info');
        ui.renderHud(st, hudOpts(false));
      } else if (t === 'near') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.nearMiss(); } catch (eNe) {}
        pushFx('아슬 +' + ev.points, 'warn');
        ui.renderHud(st, hudOpts(false));
      } else if (t === 'badge') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.milestone(); } catch (eBa) {}
        if (ev.points > 0) pushFx('+' + ev.points, 'gold');
        ui.renderHud(st, hudOpts(false));
      } else if (t === 'stageClear') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.stage(); } catch (eSc) {}
        pushFx('스테이지 +' + ev.points, 'gold');
        ui.renderHud(st, hudOpts(false));
      } else if (t === 'stage') {
        ui.showStageBanner(ev.index, ev.name, ev.climate);
      } else if (t === 'gustWarn') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.gustWarn(); } catch (eGw) {}
        if (ev.kind === 'kite') { try { HBAudio.kiteGiggle(); } catch (eKg) {} }
      } else if (t === 'gustOn') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.gustBlow(); } catch (eGb) {}
      } else if (t === 'gustOff') {
        view.onEvent(ev, st, nowT);
      } else if (t === 'catMove') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.meow(); } catch (eMe) {}
      } else if (t === 'parcelLost') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.parcelLost(); } catch (ePl) {}
        buzz([15, 25, 20]);
        lostAt.push(st.floors);
        pushFx('📦 짐 놓침', 'warn');
      } else if (t === 'parcelSaved') {
        try { HBAudio.parcelDone(); } catch (ePs) {}
        buzz(12);
        pushFx('🪄 짐을 지켰어요!', 'gold', false, null, true);
      } else if (t === 'parcelDone') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.parcelDone(); } catch (ePd) {}
        buzz(12);
        pushFx('📦 배달 완료', 'gold');
      } else if (t === 'goldenStart') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.goldenOn(); } catch (eGs) {}
        ui.setGolden(true);
        ui.renderHud(st, hudOpts(false));
        pushFx('✨ 황금 시간 시작!', 'gold');
        HBPlatform.log('golden', {
          floor: st.floors,
          mode: st.stageId ? 'stage' : 'endless'
        });
      } else if (t === 'goldenEnd') {
        view.onEvent(ev, st, nowT);
        try { HBAudio.goldenOff(); } catch (eGe) {}
        ui.setGolden(false);
        ui.renderHud(st, hudOpts(false));
      } else if (t === 'goal') {
        ui.renderHud(st, hudOpts(false));
      } else if (t === 'clear') {
        flushFx();
        syncGuideView();
        view.onEvent(ev, st, nowT);
        onStageClear();
      } else if (t === 'snowStart') {
        view.onEvent(ev, st, nowT);
      } else if (t === 'itemSpawn') {
        view.onEvent(ev, st, nowT);
        var itS = HBCore.itemById(ev.id);
        try {
          if (ev.id === 'bomb') HBAudio.bombFuse();
          else HBAudio.itemSpawn(itS ? itS.grade : 'common');
        } catch (eIs) {}
      } else if (t === 'itemPick') {
        view.onEvent(ev, st, nowT);
        if (ev.uid > 0) {
          try { HBAudio.itemTouch(); HBAudio.itemFly(); } catch (eIt) {}
          buzz(12);
          HBPlatform.log('item_pick', {id: ev.id, floor: st.floors});
        }
        if (ev.id === 'gold' || ev.id === 'bonus' || ev.id === 'bonus20') {
          try { HBAudio.golden(); } catch (eGo) {}
        } else if (ev.id === 'bomb' || ev.id === 'medic') {
          // 뒤따르는 이벤트가 소리를 낸다
        } else if (ev.id === 'expand') {
          try { HBAudio.itemUse(); } catch (eEx) {}
        } else {
          var itP = HBCore.itemById(ev.id);
          try { HBAudio.itemGet(itP ? itP.grade : 'common'); } catch (eIg) {}
          if (ev.id === 'combo3') { try { HBAudio.combo3(); } catch (eC3) {} }
          if (ev.id === 'shield') { try { HBAudio.shieldOn(); } catch (eS3) {} }
        }
        ui.onItemPick(ev, st);
        ui.renderHud(st, hudOpts(ev.id === 'gold' || ev.id === 'bonus' || ev.id === 'bonus20'));
      } else if (t === 'itemMiss') {
        view.onEvent(ev, st, nowT);
        if (ev.id === 'bomb') continue;       // 폭탄은 안 누르는 게 맞다
        ui.onItemMiss();
        HBPlatform.log('item_miss', {id: ev.id, floor: st.floors});
      } else if (t === 'itemUse') {
        // 층마다 하나씩 줄어드는 아이템은 끝날 때만 알린다
        var perFloor = ev.id === 'slow' || ev.id === 'combo3' || ev.id === 'timestop' || ev.id === 'shield';
        if (!perFloor || ev.left <= 0) {
          ui.onItemUse(ev, st);
          if (ev.id === 'glue') { try { HBAudio.glue(); } catch (eGl) {} }
          else if (ev.id !== 'timestop') { try { HBAudio.itemUse(); } catch (eIu) {} }
        }
        if (ev.id === 'glue' || ev.id === 'combo3' || ev.id === 'shield') view.onEvent(ev, st, nowT);
        if (ev.id === 'shield') {
          if (ev.saved) {
            try { HBAudio.shieldBlock(); } catch (eSb) {}
            buzz([8, 14, 8]);
            pushFx('보호막! 안 깎였어요', 'gold', false, 'shield', true);
          } else if (ev.left <= 0) pushFx('보호막이 사라졌어요', 'info', false, 'shield');
        }
        if (ev.id === 'glue') pushFx('안 잘렸어요!', 'gold', false, 'glue', true);
        else if (ev.id === 'combo3' && ev.left <= 0) pushFx('불꽃이 꺼졌어요', 'info', false, 'combo3');
        if (ev.id === 'precision') pushFx('정밀 안경', 'info', false, 'precision');
        else if (ev.id === 'magnet') pushFx('자석', 'gold', false, 'magnet');
        else if (ev.id === 'seal') pushFx('콤보 유지', 'info', false, 'seal');
        else if (ev.id === 'fireglove') pushFx('불 막기', 'info', false, 'fireglove');
        else if (ev.id === 'antislip') pushFx('미끄럼 막기', 'info', false, 'antislip');
        else if (ev.id === 'slow' && ev.left <= 0) pushFx('감속 종료', 'info', false, 'slow');
      } else if (t === 'revive') {
        try { HBAudio.tap(st.floors, st.combo); } catch (eRt) {}
        buzz(8);
        view.onEvent(ev, st, nowT);
        pushFx('부활! 한 번 더!', 'gold', false, 'revive');
      } else if (t === 'over') {
        flushFx();
        syncGuideView();
        if (ev.cause !== 'goal') {
          try { HBAudio.tap(st.floors, st.combo); } catch (eOt) {}
          buzz(8);
        }
        try { HBAudio.fail(); } catch (eOf) {}
        buzz([0, 45, 35, 70]);
        view.onEvent(ev, st, nowT);
        onRunOver();
      }
    }
    flushFx();
    syncGuideView();
  }

  /* ---------- 화면 전환 및 게임 시작 ---------- */
  function startStage(stageId, isRetry) {
    var stDef = HBStages.get(stageId);
    if (!stDef) return false;
    leaveRun();
    HBPlatform.flushLog();
    runId = newRunId();
    lostAt = [];
    cancelPendingLand();
    prevSciOn = false;
    runBanked = true;
    runDebt = 0;
    runDoubled = false;
    runTickets = 0;
    runZones = 0;
    startQueued = null;
    overToken += 1;
    mode = 'play';
    currentStageId = stDef.id;
    lastRunStageId = stDef.id;
    currentSeed = null;
    runBestFloor = 0;
    bestRecordBroken = false;
    hiddenDuringPlay = false;
    lastHudState = {score: 0, floors: 0, combo: 0};

    if (stDef.id === '1-1' && !save.tutorialDone) {
      if (!tutorialStartMs) {
        tutorialStartMs = nowMs();
        firstTapped = false;
      }
      tutorialTries += 1;
    }

    ui.showHome(false);
    ui.showMap(false);
    ui.hideStageSheet();
    ui.closeSheet();
    ui.hideClear();
    ui.hideOver();

    var entry = (save.stages && save.stages[stDef.id]) ? save.stages[stDef.id] : null;
    var fails = entry ? (entry.f || 0) : 0;
    var assist = fails >= 5;
    var gauge = save.gauge || 0;
    var seed = makeSeed();

    var t0 = nowMs();
    sim = HBSim.create({
      seed: seed,
      carryCombo: 0,
      gauge: gauge,
      stage: stDef.id,
      assist: assist
    });
    driver = HBSim.createDriver(sim);
    runStartMs = t0;
    lastT = 0;
    driver.start(t0);

    view.setStage(stDef);
    view.setBestFloor(0);
    view.reset(sim.state);
    ui.reset(sim.state, save, hudOpts(false));
    createGuide({
      mission: true,
      first: !!(!save.tutorialDone && stDef.id === '1-1'),
      best: 0,
      goalText: missionGoalText(stDef)
    });
    if (bg) { try { bg.setFloor(1); } catch (eB) {} }

    bgmPlay('mission');
    bgmSetMode('play');

    HBPlatform.log('stage_start', {
      run_id: runId,
      id: stDef.id,
      try: fails + 1,
      assist: assist
    });

    processEvents(sim.drainEvents());
    syncGuideView();
    if (assist) ui.showFx('🪄 응원 보너스 · ' + (stDef.cargo ? '짐 보호 1회' : '부활권 1개'), 'gold');
    syncPause();
    syncLoops();

    if (!isRetry) {
      try { HBAudio.stage(); } catch (eSt) {}
      buzz(10);
    }
    return true;
  }

  function startEndless(isRetry, forcedSeed) {
    leaveRun();
    HBPlatform.flushLog();
    runId = newRunId();
    catShown = HBMeta.catIndex(save.bestFloor);
    cancelPendingLand();
    prevSciOn = false;
    startQueued = null;
    overToken += 1;
    mode = 'play';
    currentStageId = null;
    lastRunStageId = null;
    runDebt = 0;
    runDoubled = false;
    runTickets = 0;
    runZones = 0;
    runSnap = null;
    lastHurt = null;
    runBestFloor = (save && save.bestFloor >= 5) ? save.bestFloor : 0;
    bestRecordBroken = false;
    hiddenDuringPlay = false;
    lastHudState = {score: 0, floors: 0, combo: 0};

    ui.showHome(false);
    ui.showMap(false);
    ui.hideStageSheet();
    ui.closeSheet();
    ui.hideClear();
    ui.hideOver();

    var seed = (typeof forcedSeed === 'number' && isFinite(forcedSeed)) ? (forcedSeed >>> 0) : makeSeed();
    currentSeed = seed;
    var carry = save.carryCombo || 0;
    save.carryCombo = 0;
    var gauge = save.gauge || 0;

    var t0 = nowMs();
    if (isRetry) {
      HBPlatform.log('retry', {
        delay_ms: Math.max(0, Math.round(t0 - overAtMs)),
        floors: lastOverFloors
      });
    }

    var boosts = HBMeta.takeBoosts(save);
    if (boosts.length) HBSave.commit(save);
    sim = HBSim.create({
      seed: seed,
      carryCombo: carry,
      gauge: gauge,
      boosts: boosts,
      stage: null,
      assist: false,
      support: copySupport(save.support),
      perks: {w: HBMeta.perkLevel(save, 'w'), g: HBMeta.perkLevel(save, 'g')}
    });
    runBanked = false;
    driver = HBSim.createDriver(sim);
    runStartMs = t0;
    lastT = 0;
    driver.start(t0);

    view.setStage(null);
    view.setBestFloor(runBestFloor);
    view.setRivalFloor(rivalFloor);
    rivalBeaten = false;
    view.reset(sim.state);
    ui.reset(sim.state, save, hudOpts(false));
    createGuide({
      mission: false,
      first: !!(!save.tutorialDone && (save.plays || 0) === 0 && (save.stagePlays || 0) === 0),
      best: (save && typeof save.bestFloor === 'number' && save.bestFloor > 0) ? save.bestFloor : 0,
      goalText: null
    });
    if (bg) { try { bg.setFloor(1); } catch (eB) {} }

    bgmPlay('endless');
    bgmSetMode('play');

    HBPlatform.log('run_start', {
      run_id: runId,
      nth: save.plays + 1,
      seed: seed,
      rules: C.RULES_VERSION,
      boosts: boosts.join('+'),
      carry: carry
    });

    processEvents(sim.drainEvents());
    if (boosts.length) ui.showFxParts([{text: boosts.length > 1 ? '아이템 ' + boosts.length + '개 들고 시작!' : HBCore.itemById(boosts[0]).name + ' 들고 시작!', itemId: boosts[0]}], 'gold');
    syncGuideView();
    syncPause();
    syncLoops();

    if (!isRetry) {
      try { HBAudio.stage(); } catch (eSt) {}
      buzz(10);
    }
    return true;
  }

  // 나가면서 받은 보상을 홈에서 알려 준다
  function tellLeft(b) {
    if (b && b.coins > 0) ui.toast('스타 +' + b.coins + ' 받았어요');
  }

  function goHome() {
    var left = leaveRun();
    HBPlatform.flushLog();
    cancelPendingLand();
    prevSciOn = false;
    guide = null;
    guideNow = 0;
    if (ui && ui.renderGuide) ui.renderGuide(null, true);
    overToken += 1;
    mode = 'home';
    currentStageId = null;
    currentSeed = null;
    hiddenDuringPlay = false;
    try { HBAudio.stopLoops(); } catch (e0) {}

    ui.closeSheet();
    ui.hideClear();
    ui.hideOver();
    ui.hideStageSheet();
    ui.showMap(false);
    ui.showPause(false);
    ui.setGolden(false);

    view.setStage(null);
    view.setBestFloor(0);
    if (demoSim) {
      view.reset(demoSim.state);
      ui.renderHud(demoSim.state, hudOpts(false));
    }
    ui.showHome(true, save);
    bgmPlay('home');
    bgmSetMode('home');
    syncPause();
    tellLeft(left);
  }

  // 스타로 산 뒤의 뒷일. 성 키우기와 물건이 함께 쓴다
  function starBuy(kind, id, r) {
    if (r !== 'bought') {
      try { HBAudio.nope(); } catch (e0) {}
      return r;
    }
    var got = HBMeta.settle(save);
    HBSave.commit(save);
    try { HBAudio.buy(); } catch (e1) {}
    buzz([14, 30, 14]);
    HBPlatform.log('star_buy', {kind: kind, id: id, coins: save.coins});
    if (got.length) ui.toast(got[0].text + ' · 스타 +' + got[0].coins);
    ui.renderHome(save);
    return r;
  }

  // 상점에서 산 출발 아이템은 다음 판에 바로 들고 가도록 골라 둔다
  function armBought(p) {
    var ids = Object.keys(p.give.boosts || {});
    ids.forEach(function (id) { HBMeta.armBoost(save, id, true); });
    if (!ids.length) return;
    HBSave.commit(save);
    ui.renderHome(save);
    ui.toast(ids.length > 1 ? '다음 판에 들고 시작해요' : HBCore.itemById(ids[0]).name + ' 들고 시작해요');
  }

  function shareText() {
    var s = shareInfo;
    return '무한성 쌓기에서 ' + s.floors + '층, ' + s.height + '까지 쌓았어요!' + (s.mark ? ' ' + s.mark + ' 돌파!' : '') + ' 나보다 높이 쌓을 수 있어요?';
  }

  // 기록: ask 보내기를 누름 → shared 공유 창에서 끝냄 · copied 글 복사 · cancel 스스로 닫음 · fail 실패
  function shareSend(file) {
    var floors = shareInfo.floors;
    HBPlatform.log('share', {step: 'ask', floors: floors});
    HBPlatform.share(shareText(), function (how) {
      if (how === 'copied') ui.toast('자랑 글을 복사했어요');
      else if (how === null) ui.toast('지금은 공유할 수 없어요');
      HBPlatform.log('share', {step: how || 'fail', floors: floors});
    }, {image: 'share_' + shareInfo.markN + '.jpg', file: file, beat: shareInfo.floors});
  }

  // 산 것을 저장에 넣고 바로 기록한다
  function grantOrder(sku, orderId) {
    var p = HBShop.bySku(sku);
    if (!p) return false;
    bothSaves(function (s) { HBShop.grant(s, p.id, orderId); });
    if (save.orders.indexOf(String(orderId || '')) < 0) return false;
    HBSave.commit(save);
    ui.renderHome(save);
    return true;
  }

  function openMap() {
    if (!loadedReady) {
      startQueued = {kind: 'map'};
      return;
    }
    ui.showHome(false);
    ui.showMap(true, save);
    bgmPlay('home');
    bgmSetMode('home');
    syncPause();
  }

  function closeMap() {
    ui.showMap(false);
    ui.showHome(true, save);
    bgmPlay('home');
    bgmSetMode('home');
    syncPause();
  }

  function goMap() {
    leaveRun();
    HBPlatform.flushLog();
    cancelPendingLand();
    prevSciOn = false;
    guide = null;
    guideNow = 0;
    if (ui && ui.renderGuide) ui.renderGuide(null, true);
    overToken += 1;
    mode = 'home';
    currentStageId = null;
    currentSeed = null;
    hiddenDuringPlay = false;
    try { HBAudio.stopLoops(); } catch (e0) {}

    ui.closeSheet();
    ui.hideClear();
    ui.hideOver();
    ui.hideStageSheet();
    ui.showPause(false);
    ui.showHome(false);
    ui.setGolden(false);

    view.setStage(null);
    view.setBestFloor(0);
    if (demoSim) {
      view.reset(demoSim.state);
      ui.renderHud(demoSim.state, hudOpts(false));
    }
    ui.showMap(true, save);
    bgmPlay('home');
    bgmSetMode('home');
    syncPause();
  }

  function requestStageSheet(stageId) {
    if (!loadedReady) {
      startQueued = {kind: 'sheet', id: stageId};
      return;
    }
    bgmPlay('home');
    bgmSetMode('home');
    ui.showStageSheet(stageId, save);
  }

  function requestStartStage(stageId) {
    if (!loadedReady) {
      startQueued = {kind: 'stage', id: stageId};
      return;
    }
    startStage(stageId, false);
  }

  function requestStartEndless() {
    if (!loadedReady) {
      startQueued = {kind: 'endless'};
      return;
    }
    startEndless(false);
  }

  function handleRetry() {
    if (lastRunStageId) {
      startStage(lastRunStageId, true);
    } else {
      startEndless(true);
    }
  }

  function handleSkip() {
    var id = lastRunStageId;
    if (!id) return;
    var curSt = HBStages.get(id);
    var nextSt = HBStages.next(id);
    if (!curSt || !nextSt || nextSt.world !== curSt.world) return;
    var oldEntry = (save.stages && save.stages[id]) ? save.stages[id] : {s: 0, f: 0, k: false};
    save.stages[id] = {s: (oldEntry.s || 0) & 7, f: oldEntry.f || 0, k: true};
    HBSave.commit(save);
    HBPlatform.log('stage_skip', {id: id});

    if (HBSave.unlocked(save, nextSt.id)) {
      goMap();
      ui.showStageSheet(nextSt.id, save);
    } else {
      goMap();
      ui.toast('앞 미션을 먼저 클리어해 주세요');
    }
  }

  function handleClearNext() {
    var nextSt = clearNextId ? HBStages.get(clearNextId) : null;
    if (nextSt && HBSave.unlocked(save, nextSt.id)) {
      goMap();
      ui.showStageSheet(nextSt.id, save);
    } else if (nextSt) {
      var curSt = HBStages.get(lastRunStageId);
      var targetWorld = curSt ? curSt.world : 1;
      var needSt = findFirstNeedStarStage(save, targetWorld);
      goMap();
      if (needSt) ui.showStageSheet(needSt.id, save);
    } else {
      goHome();
    }
  }

  function handlePick(uid, e) {
    bgmUnlock();
    if (paused || mode !== 'play' || !driver || !sim) return false;
    if (ui.isHomeOpen() || ui.isMapOpen() || ui.isStageSheetOpen()) return false;
    try { HBAudio.init(); HBAudio.resume(); } catch (e0) {}
    var tMs = eventTimeMs(e);
    if (driver.pick(tMs, uid)) {
      processEvents(sim.drainEvents());
      return true;
    }
    return false;
  }

  function onDown(e) {
    bgmUnlock();
    var tgt = e && e.target;
    try { if (tgt && closestSel(tgt, UI_SEL)) return; } catch (e0) {}
    if (e && e.preventDefault) { try { e.preventDefault(); } catch (e1) {} }
    if (paused) return;
    try { HBAudio.init(); HBAudio.resume(); } catch (e2) {}
    if (ui.isDescOpen()) ui.closeItemDesc();

    if (mode === 'play' && driver && sim) {
      // 하늘 아이템 주변 24px까지 아이템 터치 우선 처리 (§6-2)
      var pt = eventClientXY(e);
      if (pt && view) {
        var nearUid = view.findFieldItemNear(pt.x, pt.y);
        if (nearUid !== null) {
          handlePick(nearUid, e);
          return;
        }
      }
      var ph = sim.state ? sim.state.phase : '';
      if (ph === 'bonus' || ph === 'carry') return;
      if (!pendingLand && sim.state) {
        lastHudState = {score: sim.state.score, floors: sim.state.floors, combo: sim.state.combo};
      }
      var tMs = eventTimeMs(e);
      if (driver.tap(tMs)) {
        if (!firstTapped) {
          firstTapped = true;
          HBPlatform.log('first_tap', {ms: Math.max(0, Math.round(nowMs() - runStartMs)), stage: currentStageId || ''});
        }
        processEvents(sim.drainEvents());
      }
    }
  }

  function resumeFromPause() {
    var t = nowMs();
    if (t - resumeAt < 250) return;
    resumeAt = t;
    uiClick();
    hiddenDuringPlay = false;
    ui.showPause(false);
    syncPause();
  }

  function openPauseSheet() {
    if (mode !== 'play') return;
    try { HBAudio.stopLoops(); } catch (e) {}
    bgmSetMode('low');
    var totalCoins = save.coins + (sim ? sim.state.coins : 0);
    ui.showPause(true, totalCoins);
    syncPause();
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

    // 홈과 미션 지도는 그림이 화면을 다 덮는다. 뒤의 놀이판은 그리지 않는다(배터리)
    if (mode === 'home') {
      raf(loop);
      return;
    }

    try {
      if (!paused) {
        if (mode === 'play' && driver && sim) {
          guideNow += dt * 1000;
          driver.frame(tt);
          if (pendingLand && sim.state && sim.state.tick >= pendingLand.targetTick) {
            firePendingLand(tt);
          }
          processEvents(sim.drainEvents());
          if (mode === 'play' && sim && sim.state) {
            var curSciOn = !!(sim.state.phase !== 'over' && sim.state.scientist && sim.state.scientist.on);
            if (curSciOn && !prevSciOn) {
              try { if (HBAudio.sciOn) HBAudio.sciOn(); } catch (eSciOn) {}
            }
            prevSciOn = curSciOn;
            if (sim.state.golden && ui) {
              ui.updateGoldBar(sim.state);
            }
            syncGuideView();
          }
        }
      }
      var st = activeState();
      if (st && view) {
        view.update(dt, tt, st, paused);
      }
    } catch (e1) {
      reportErr(e1);
    }

    drawBg(dt, tt);
    raf(loop);
  }

  // 타이틀을 넘기면 미뤄 둔 일(지난 기록 보상 알림, 첫 실행, 오늘의 선물)을 이어서 한다
  var titleTapped = false;
  var afterTitle = null;
  function leaveTitle() {
    if (!ui.isTitleOpen()) return;
    try { HBAudio.special('lucky'); } catch (e) {}
    buzz(12);
    ui.hideTitle();
    syncPause();
    bgmPlay('home');
    var fn = afterTitle;
    afterTitle = null;
    if (fn) fn();
  }

  function boot() {
    HBPlatform.init();
    appHidden = isDocHidden();

    view = HBView.create({
      appEl: appEl,
      stageEl: $('stage'),
      worldBgEl: $('worldBg'),
      gustStripesEl: $('gustStripes'),
      worldEl: $('world'),
      stackEl: $('stack'),
      canvasEl: $('fx'),
      layerEl: $('layer'),
      slotsEl: $('slots'),
      bannerEl: $('banner'),
      nextZoneCueEl: $('nextZoneCue'),
      fxLineEl: $('fxLine'),
      onPick: handlePick
    });

    ui = HBUi.create({
      onTitleSound: function () {
        try { HBAudio.init(); } catch (e) {}
        bgmUnlock();
        ui.titleSound(false);
      },
      onTitle: function () {
        bgmUnlock();
        try { HBAudio.init(); HBAudio.resume(); } catch (e) {}
        if (loadedReady) leaveTitle();
        else titleTapped = true;
      },
      onModalChange: syncPause,
      onUiClick: uiClick,
      onToggleSound: function () {
        save.sound = !save.sound;
        try { HBAudio.init(); } catch (e) {}
        bgmUnlock();
        applySettings();
        if (loadedReady) {
          HBSave.commit(save);
        } else {
          pendingSound = save.sound;
        }
        uiClick();
      },
      onToggleBgm: function () {
        save.bgm = !isBgmOn(save);
        try { HBAudio.init(); } catch (e) {}
        bgmUnlock();
        applySettings();
        if (loadedReady) {
          HBSave.commit(save);
        } else {
          pendingBgm = save.bgm;
        }
        uiClick();
      },
      onToggleHomeMute: function () {
        var nextOn = !(save.sound || isBgmOn(save));
        save.sound = nextOn;
        save.bgm = nextOn;
        try { HBAudio.init(); } catch (e) {}
        bgmUnlock();
        applySettings();
        if (loadedReady) {
          HBSave.commit(save);
        } else {
          pendingSound = save.sound;
          pendingBgm = save.bgm;
        }
        uiClick();
      },
      onToggleVibrate: function () {
        save.vibrate = !save.vibrate;
        applySettings();
        if (loadedReady) {
          HBSave.commit(save);
        } else {
          pendingVibrate = save.vibrate;
        }
        uiClick();
      },
      onPause: function () {
        uiClick();
        openPauseSheet();
      },
      onResume: resumeFromPause,
      onPauseHome: function () {
        uiClick();
        goHome();
      },
      onExitYes: function () {
        uiClick();
        leaveRun();
        if (HBPlatform.close()) {
          bgmStop();
        } else {
          ui.showExit(false);
          syncPause();
        }
      },
      onExitNo: function () {
        uiClick();
        ui.showExit(false);
        syncPause();
      },
      onSelectStage: function (stageId) {
        requestStageSheet(stageId);
      },
      onOpenMap: function () {
        openMap();
      },
      onMapBack: function () {
        closeMap();
      },
      onMapPlay: function (stageId) {
        if (!loadedReady) {
          startQueued = {kind: 'continue'};
          return;
        }
        requestStageSheet(stageId);
      },
      onContinue: function (stageId) {
        if (!loadedReady) {
          startQueued = {kind: 'continue'};
          return;
        }
        requestStageSheet(stageId);
      },
      onStartStage: function (stageId) {
        requestStartStage(stageId);
      },
      onStartEndless: function () {
        requestStartEndless();
      },
      getRival: function () { return rivalFloor; },
      adOf: adOf,
      offerNow: function () { return mode === 'over' ? continueOffer() : null; },
      priceOf: function (sku) { return priceMap[sku] || ''; },
      onBoost: useBoost,
      onCoin2: coinTwice,
      onContinueRun: function (how) {
        if (how === 'ad') {
          watchAd('continue', function (here) { if (here) continueRun('ad'); });
          return;
        }
        if (!continueRun(how)) ui.toast(how === 'ticket' ? '이어하기권이 없어요' : '스타가 모자라요');
      },
      onBuy: function (id, done) {
        HBPlatform.buy(HBShop.byId(id).sku, grantOrder, function (ok) {
          if (ok) {
            try { HBAudio.buy(); } catch (e) {}
          } else ui.toast('구매하지 못했어요');
          done();
        });
      },
      onSkin: function (id) {
        var r = HBMeta.chooseSkin(save, id);
        if (r === 'short' || r === null) {
          try { HBAudio.nope(); } catch (e0) {}
          return r;
        }
        view.setSkin(save.skin);
        var got = r === 'bought' ? HBMeta.settle(save) : [];
        try { if (r === 'bought') HBAudio.buy(); else HBAudio.uiClick(); } catch (e1) {}
        buzz(r === 'bought' ? [14, 30, 14] : 8);
        HBSave.commit(save);
        if (r === 'bought') HBPlatform.log('skin_buy', {id: id, coins: save.coins});
        if (got.length) ui.toast(got[0].text + ' · 스타 +' + got[0].coins);
        ui.renderHome(save);
        return r;
      },
      onPerk: function (id) { return starBuy('perk', id, HBMeta.buyPerk(save, id)); },
      onGood: function (id) {
        var r = starBuy('good', id, HBShop.buy(save, id));
        if (r === 'bought') armBought(HBShop.goodById(id));
        return r;
      },
      onAttend: function () {
        var c = HBMeta.attend(save, todayKey());
        if (!c) return null;
        HBSave.commit(save);
        try { HBAudio.stamp(); } catch (e) {}
        buzz([14, 30, 18]);
        HBPlatform.log('attend', {n: save.att.n, coins: c.coins || 0});
        ui.renderHome(save);
        return c;
      },
      getShareInfo: function () { return shareInfo; },
      onShareSend: function (canvas) {
        if (HBPlatform.kind() === 'toss' || !canvas.toBlob || typeof File === 'undefined') {
          shareSend(null);
          return;
        }
        canvas.toBlob(function (b) {
          shareSend(b ? new File([b], 'infinity-castle.jpg', {type: 'image/jpeg'}) : null);
        }, 'image/jpeg', 0.9);
      },
      onShareSave: function (canvas) {
        HBPlatform.saveImage(canvas.toDataURL('image/jpeg', 0.9), 'infinity-castle-' + shareInfo.floors + '.jpg', function (ok) {
          ui.toast(ok ? '그림을 저장했어요' : '이 앱에서는 저장할 수 없어요');
        });
      },
      onLeaderboard: function () {
        if (!HBPlatform.openLeaderboard()) ui.toast('점수 순위는 토스 앱에서 볼 수 있어요');
      },
      getDay: todayKey,
      onClearNext: handleClearNext,
      onTryEndless: function () {
        startEndless(false);
      },
      onClearReplay: function () {
        if (lastRunStageId) startStage(lastRunStageId, true);
      },
      onGoHome: goHome,
      onRetry: handleRetry,
      onSkip: handleSkip,
      onStarStamp: function (n) {
        try { HBAudio.star(n); } catch (e) {}
        buzz(10);
      },
      onGuideSay: sayGuide,
      getSave: function () { return save; },
      getInv: function () {
        var st = activeState();
        return st ? st.inv : [];
      },
      getSeed: function () {
        return currentSeed;
      }
    });

    try {
      bg = (typeof HBBg !== 'undefined' && bgCanvas)
        ? HBBg.create(bgCanvas, {onEvent: onBgEvent})
        : null;
    } catch (eB) {
      bg = null;
    }

    updateWide();
    resizeBg();
    if (bg) { try { bg.setFloor(1); } catch (eB2) {} }

    // 홈 배경 시연용 sim
    demoSim = HBSim.create({seed: makeSeed(), carryCombo: 0});
    demoSim.drainEvents();

    if (typeof save.bgm !== 'boolean') save.bgm = true;
    save.support = copySupport(save.support);

    view.measure(demoSim.state);
    view.reset(demoSim.state);
    ui.reset(demoSim.state, save, hudOpts(false));
    ui.showHome(true, save);
    applySettings();
    syncPause();
    bgmSetMode('home');

    // 입력 연결
    bindDown(appEl, onDown);

    // visibilitychange → HBBgm.visible()
    if (typeof document !== 'undefined' && document && document.addEventListener) {
      document.addEventListener('visibilitychange', function () {
        syncBgmVisible(!isDocHidden());
      });
    }

    // 앱 전환·뒤로 가기
    HBPlatform.onHide(function () {
      appHidden = true;
      syncBgmVisible(false);
      HBPlatform.log('app_hide', {
        state: mode,
        floors: (mode === 'play' && sim) ? sim.state.floors : 0
      });
      try { HBAudio.stopLoops(); } catch (e) {}
      safetySave();
      if (mode === 'play') {
        hiddenDuringPlay = true;
        if (driver) driver.pause();
        paused = true;
      }
    });

    HBPlatform.onShow(function () {
      appHidden = false;
      syncBgmVisible(true);
      if (hiddenDuringPlay && mode === 'play') {
        hiddenDuringPlay = false;
        openPauseSheet();
      }
    });

    // 광고는 미리 하나 불러와 둔다. 준비되면 버튼이 켜진다
    HBPlatform.onAdChange(function () { if (ui) ui.syncOffers(); });
    HBPlatform.adLoad(HBAds.GROUP);
    if (HBShop.OPEN) HBPlatform.prices(function (m) { priceMap = m; });

    HBPlatform.onBack(function () {
      if (ui.isExitOpen()) {
        ui.showExit(false);
        syncPause();
        return;
      }
      if (ui.isSettingsOpen()) {
        ui.openSettings(false);
        syncPause();
        return;
      }
      if (ui.openSheetId()) {
        ui.closeSheet();
        syncPause();
        return;
      }
      if (ui.isGuideOpen()) {
        ui.closeGuide();
        syncPause();
        return;
      }
      if (ui.isRecordsOpen()) {
        ui.closeRecords();
        syncPause();
        return;
      }
      if (ui.isDescOpen()) {
        ui.closeItemDesc();
        return;
      }
      if (ui.isPauseOpen()) {
        resumeFromPause();
        return;
      }
      if (ui.isStageSheetOpen()) {
        ui.hideStageSheet();
        return;
      }
      if (ui.isMapOpen()) {
        closeMap();
        return;
      }
      if (mode === 'play') {
        openPauseSheet();
        return;
      }
      if (mode === 'clear' || mode === 'over') {
        goHome();
        return;
      }
      ui.showExit(true);
      syncPause();
    });

    // 리사이즈·회전
    var rt = 0;
    function onResize(delay) {
      try { clearTimeout(rt); } catch (e) {}
      rt = setTimeout(function () {
        updateWide();
        resizeBg();
        view.measure(activeState());
        ui.renderHud(activeState(), hudOpts(false));
      }, delay);
    }
    if (window.addEventListener) {
      window.addEventListener('resize', function () { onResize(120); });
      window.addEventListener('orientationchange', function () { onResize(220); });
    }

    // 저장 불러오기 (M0: 불러오기 전 설정 보존·시작 예약 유지 + M1: 첫 실행 판정은 불러오기 완료 후)
    HBSave.load(function (loaded) {
      loadedReady = true;
      save = HBSave.normalize(loaded);
      if (typeof save.bgm !== 'boolean') {
        save.bgm = (loaded && typeof loaded.bgm === 'boolean') ? loaded.bgm : true;
      }
      save.support = copySupport((loaded && loaded.support) ? loaded.support : save.support);
      var hasPendingSettings = false;
      if (pendingSound !== null) {
        save.sound = pendingSound;
        pendingSound = null;
        hasPendingSettings = true;
      }
      if (pendingBgm !== null) {
        save.bgm = pendingBgm;
        pendingBgm = null;
        hasPendingSettings = true;
      }
      if (pendingVibrate !== null) {
        save.vibrate = pendingVibrate;
        pendingVibrate = null;
        hasPendingSettings = true;
      }
      if (hasPendingSettings) {
        HBSave.commit(save);
      }
      var owed = HBMeta.settle(save);
      if (owed.length) {
        HBSave.commit(save);
      }

      applySettings();
      view.setSkin(save.skin);
      ui.renderHome(save);
      ui.renderHud(activeState(), hudOpts(false));

      HBPlatform.flushLog();
      HBPlatform.log('app_open', {
        kind: HBPlatform.kind(),
        plays: save.plays,
        best_floor: save.bestFloor
      });

      rivalFloor = HBPlatform.beatFloor();
      if (rivalFloor) HBPlatform.log('rival_open', {floors: rivalFloor});
      ui.renderHome(save);

      afterTitle = function () {
      if (owed.length && mode === 'home') ui.toast('지난 기록 보상 · 스타 +' + sumCoins(owed));
      var canAutoAct = !appHidden && !isDocHidden() && !(ui && ui.isAnyModalOpen());
      if (startQueued) {
        var q = startQueued;
        startQueued = null;
        if (mode === 'home' && canAutoAct) {
          if (q.kind === 'map') openMap();
          else if (q.kind === 'continue') ui.showStageSheet(ui.getContinueId(), save);
          else if (q.kind === 'stage' && q.id) startStage(q.id, false);
          else if (q.kind === 'endless') startEndless(false);
          else if (q.kind === 'sheet' && q.id) ui.showStageSheet(q.id, save);
        }
        return;
      }

      // 첫 실행(tutorialDone 아님, plays 0): 홈을 거치지 않고 바로 1-1 (§6-1)
      if (!save.tutorialDone && save.plays === 0 && mode === 'home' && canAutoAct) {
        tutorialStartMs = nowMs();
        firstTapped = false;
        tutorialTries = 0;
        startStage('1-1', false);
      }
      };
      HBPlatform.restoreOrders(grantOrder);
      ui.titleReady();
      if (titleTapped) {
        leaveTitle();
        return;
      }
      // 첫 화면 음악: 저절로 틀 수 없는 기기에서는 켜기 단추를 보여 준다
      bgmPlay('title');
      bgmUnlock();
      setTimeout(function () {
        if (ui.isTitleOpen()) ui.titleSound(isBgmOn(save) && !HBBgm.audible());
      }, 900);
    });

    raf(loop);
  }

  /*DEBUG-BEGIN*/
  window.__HB = {
    title: function () { leaveTitle(); },
    special: function (id) { return sim ? sim.debugSpecial(id) : null; },
    hazard: function (id, g) { return sim ? sim.debugHazard(id, g) : false; },
    floors: function (n) { if (sim) sim.debugFloors(n); },
    stats: function () {
      var st = activeState();
      var fl = st ? st.floors : 0;
      var band = HBCore.bandFor(fl + 1);
      var stage = HBCore.stageFor(fl + 1);
      var items = [];
      var field = [];
      var i;
      if (st) {
        for (i = 0; i < st.inv.length; i++) {
          items.push({id: st.inv[i].id, dur: st.inv[i].dur, age: st.inv[i].age});
        }
        for (i = 0; i < st.field.length; i++) {
          field.push({uid: st.field[i].uid, id: st.field[i].id, golden: st.field[i].golden, baseX: st.field[i].baseX});
        }
      }
      var dispCoins = (mode === 'play' && st) ? (save.coins + st.coins) : save.coins;
      return {
        state: mode === 'play' ? (st ? st.phase : 'over') : mode,
        screen: currentScreen(),
        stageId: st ? st.stageId : null,
        floors: fl,
        score: st ? st.score : 0,
        combo: st ? st.combo : 0,
        coins: dispCoins,
        gauge: st ? st.gauge : save.gauge,
        golden: !!(st && st.golden),
        best: save.bestScore,
        bestFloor: save.bestFloor,
        totalPlays: save.plays,
        totalFloors: save.totalFloors,
        bestCombo: save.bestCombo,
        paused: !!paused,
        over: mode === 'over' || mode === 'clear',
        stage: stage.index,
        stageName: stage.name,
        zone: (st && st.zone) ? st.zone.index : null,
        band: band.id,
        climate: st ? st.climate.slice() : ['none'],
        items: items,
        itemsOnField: field,
        flyX: (st && st.fly) ? st.fly.x : 0,
        flyW: (st && st.fly) ? st.fly.w : (st ? st.flyW : 0),
        topX: st ? st.topX : 0,
        topW: st ? st.topW : 0,
        windCur: st ? st.windCur : 0,
        bgm: isBgmOn(save),
        bonus: !!(st && st.bonus),
        bonusStreak: (st && typeof st.bonusStreak === 'number') ? st.bonusStreak : 0,
        bonusReady: !!(st && st.bonusReady),
        scientist: (st && st.scientist) ? st.scientist.left : 0
      };
    },
    tap: function () {
      onDown(null);
    },
    sim: function () {
      return sim || demoSim;
    },
    screen: function () {
      return currentScreen();
    },
    startStage: function (id) {
      return startStage(id, false);
    },
    save: function () { return save; },
    rival: function (n) { rivalFloor = n; ui.renderHome(save); },
    continueRun: function () { return continueRun(); },
    startEndless: function (seed) {
      return startEndless(false, (typeof seed === 'number' && isFinite(seed)) ? seed : undefined);
    },
    setSave: function (obj) {
      save = HBSave.normalize(obj);
      if (typeof save.bgm !== 'boolean') {
        save.bgm = (obj && typeof obj.bgm === 'boolean') ? obj.bgm : true;
      }
      save.support = copySupport((obj && obj.support) ? obj.support : save.support);
      HBSave.commit(save);
      applySettings();
      view.setSkin(save.skin);
      if (ui) {
        ui.renderHome(save);
        ui.renderHud(activeState(), hudOpts(false));
      }
      return save;
    },
    give: function (id) {
      if (mode !== 'play' || !sim || !sim.debugGive) return false;
      var ok = sim.debugGive(id);
      if (ok) processEvents(sim.drainEvents());
      return ok;
    },
    spawn: function (id) {
      if (mode !== 'play' || !sim || !sim.debugSpawn) return null;
      var ent = sim.debugSpawn(id);
      if (ent) processEvents(sim.drainEvents());
      return ent;
    },
    autoTap: function (tol) {
      if (mode !== 'play' || paused || !sim || !driver) return false;
      var t0 = nowMs();
      driver.frame(t0);
      if (pendingLand && sim.state && sim.state.tick >= pendingLand.targetTick) {
        firePendingLand(t0);
      }
      processEvents(sim.drainEvents());
      var st = sim.state;
      if (st.phase !== 'fly' || !st.fly) return false;
      var tgX = st.target ? st.target.x : st.topX;
      var tgW = st.target ? st.target.w : st.topW;
      var dc = Math.abs((st.fly.x + st.fly.w / 2) - (tgX + st.windCur + tgW / 2));
      if (dc <= (tol === undefined ? 1.6 : tol)) {
        if (!pendingLand && sim.state) {
          lastHudState = {score: sim.state.score, floors: sim.state.floors, combo: sim.state.combo};
        }
        if (driver.tap(t0)) {
          processEvents(sim.drainEvents());
          return true;
        }
      }
      return false;
    }
  };
  /*DEBUG-END*/

  boot();
})();
