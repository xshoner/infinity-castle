/* 한 뼘 쌓기 v5 — bgm.js (HBBgm) ES5
 * 배경음악 4곡(첫 화면·홈·미션·무한)을 이중 <audio>(A/B) 등전력(cos/sin) 4초 겹치기로 이음매 없이 재생한다.
 * 빌드 시 음원 맵을 주입받으며, 주소가 없으면 조용히 아무것도 하지 않는다.
 */
var HBBgm = (function () {
  'use strict';

  var SRC_MAP = /*__HB_BGM__*/{};

  var TRACKS = {
    title: { file: 'Wobbly_Peak', loopAt: 60.0 },
    home: { file: 'The_Tidy_Drop', loopAt: 146.667 },
    mission: { file: 'Pocket_Sized_Victory', loopAt: 149.333 },
    endless: { file: 'Just_One_More_Move', loopAt: 144.0 }
  };

  var MODE_VOL = {
    home: 0.42,
    play: 0.34,
    low: 0.16,
    bonus: 0.46
  };

  var XFADE_SEC = 4.0;
  var XFADE_START_POS = 0.05;
  var SWITCH_FADE_SEC = 1.2;
  var FIRST_FADE_SEC = 2.0;
  var MODE_FADE_SEC = 0.4;
  var HIDE_FADE_SEC = 0.25;
  var SHOW_FADE_SEC = 0.6;
  var DUCK_RATIO = 0.6;
  var DUCK_HOLD_SEC = 0.5;
  var DUCK_ATK_SEC = 0.04;
  var DUCK_REL_SEC = 0.22;
  var RESUME_WINDOW_MS = 60000;
  var POLL_MS = 100;

  // 등전력(cos/sin) 곡선 표(65점) — WebAudio setValueCurveAtTime 용
  var CURVE_N = 65;
  var COS_CURVE = null;
  var SIN_CURVE = null;
  (function buildCurves() {
    if (typeof Float32Array === 'undefined') return;
    COS_CURVE = new Float32Array(CURVE_N);
    SIN_CURVE = new Float32Array(CURVE_N);
    for (var i = 0; i < CURVE_N; i++) {
      var u = i / (CURVE_N - 1);
      var ang = u * Math.PI * 0.5;
      COS_CURVE[i] = Math.cos(ang);
      SIN_CURVE[i] = Math.sin(ang);
    }
  })();

  // ==================== 내부 상태 ====================
  var enabled = true;
  var unlocked = false;
  var isVisible = true;
  var hasStartedOnce = false;
  var playRejected = false;
  var retryBound = false;

  var currentMode = 'home';
  var currentTrack = null;     // 현재 재생(또는 유지) 중인 트랙 키
  var desiredTrack = null;     // 재생되어야 할 목표 트랙 키

  var ctx = null;
  var bgmGain = null;          // 최종 BGM 마스터(visible·enabled 페이드)
  var modeGain = null;         // 모드 볼륨(home/play/low/bonus)
  var duckGain = null;         // 효과음 덕킹 게인
  var graphReady = false;
  var useWebAudio = false;

  // 폴백(element.volume) 및 디버그 추적용 스칼라 램프 상태
  var bgmRamp = { from: 1, to: 1, t0: 0, dur: 0 };
  var modeRamp = { from: MODE_VOL.home, to: MODE_VOL.home, t0: 0, dur: 0 };
  var duckRamp = { from: 1, to: 1, t0: 0, dur: 0 };
  var duckTimer = null;
  var isDucking = false;

  var visToken = 0;
  var pollTimer = null;
  var trackObjs = {};          // key -> 지연 생성된 트랙 객체

  // ==================== 시간 · 보간 · URL 유틸리티 ====================

  function nowMs() {
    try {
      return (typeof performance !== 'undefined' && performance && performance.now)
        ? performance.now() : Date.now();
    } catch (e) {
      return Date.now();
    }
  }

  function clamp01(v) {
    if (!(v > 0)) return 0;
    return v > 1 ? 1 : v;
  }

  function evalRamp(r, ms) {
    if (!r || !(r.dur > 0)) return r ? r.to : 0;
    var u = (ms - r.t0) / r.dur;
    if (u <= 0) return r.from;
    if (u >= 1) return r.to;
    return r.from + (r.to - r.from) * u;
  }

  function setRamp(r, target, durSec, ms) {
    var cur = evalRamp(r, ms);
    r.from = cur;
    r.to = target;
    r.t0 = ms;
    r.dur = durSec > 0 ? durSec * 1000 : 0;
    return cur;
  }

  function resolveKey(track) {
    if (!track || typeof track !== 'string') return null;
    if (Object.prototype.hasOwnProperty.call(TRACKS, track)) return track;
    for (var k in TRACKS) {
      if (Object.prototype.hasOwnProperty.call(TRACKS, k) && TRACKS[k].file === track) return k;
    }
    return null;
  }

  function rawUrlFor(key) {
    var def = TRACKS[key];
    if (!def || !SRC_MAP) return null;
    if (!Object.prototype.hasOwnProperty.call(SRC_MAP, def.file)) return null;
    var u = SRC_MAP[def.file];
    return (typeof u === 'string' && u.length > 0) ? u : null;
  }

  // data:audio/mpeg;base64,... 주소를 atob로 디코딩해 Blob URL로 변환한다
  function makePlayableUrl(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl) return null;
    if (rawUrl.indexOf('data:') !== 0) return rawUrl;
    var comma = rawUrl.indexOf(',');
    if (comma < 0) return rawUrl;
    var head = rawUrl.slice(5, comma);
    var semi = head.indexOf(';');
    var mime = (semi >= 0 ? head.slice(0, semi) : head) || 'audio/mpeg';
    var b64 = rawUrl.slice(comma + 1);
    try {
      if (typeof atob === 'function' && typeof Uint8Array !== 'undefined' &&
          typeof Blob !== 'undefined' && typeof URL !== 'undefined' && URL.createObjectURL) {
        var bin = atob(b64);
        var len = bin.length;
        var bytes = new Uint8Array(len);
        for (var i = 0; i < len; i++) {
          bytes[i] = bin.charCodeAt(i);
        }
        var blob = new Blob([bytes], { type: mime });
        return URL.createObjectURL(blob);
      }
    } catch (e) {}
    return rawUrl;
  }

  // ==================== WebAudio 버스 초기화 및 램프 ====================

  function ensureGraph() {
    if (graphReady) return;
    graphReady = true;
    try {
      if (typeof HBAudio !== 'undefined' && HBAudio && typeof HBAudio.context === 'function') {
        ctx = HBAudio.context();
      }
      if (!ctx) {
        useWebAudio = false;
        return;
      }
      var dest = (typeof HBAudio.output === 'function' && HBAudio.output()) || ctx.destination;
      modeGain = ctx.createGain();
      duckGain = ctx.createGain();
      bgmGain = ctx.createGain();

      var ms = nowMs();
      modeGain.gain.value = evalRamp(modeRamp, ms);
      duckGain.gain.value = evalRamp(duckRamp, ms);
      bgmGain.gain.value = evalRamp(bgmRamp, ms);

      modeGain.connect(duckGain);
      duckGain.connect(bgmGain);
      bgmGain.connect(dest);
      useWebAudio = true;
    } catch (e) {
      ctx = null;
      modeGain = null;
      duckGain = null;
      bgmGain = null;
      useWebAudio = false;
    }
  }

  function rampParam(node, rampObj, target, durSec) {
    var ms = nowMs();
    var cur = setRamp(rampObj, target, durSec, ms);
    if (useWebAudio && ctx && node && node.gain) {
      try {
        var t = ctx.currentTime;
        var v = node.gain.value;
        if (!(v >= 0) || !isFinite(v)) v = cur;
        node.gain.cancelScheduledValues(t);
        node.gain.setValueAtTime(v, t);
        if (durSec > 0) {
          node.gain.linearRampToValueAtTime(target, t + durSec);
        } else {
          node.gain.setValueAtTime(target, t);
        }
      } catch (e) {}
    }
    syncFallbackVolumes(ms);
  }

  function scheduleCosSin(slotOut, slotIn, durSec) {
    if (!useWebAudio || !ctx) return;
    var t = ctx.currentTime;
    var ok = false;
    if (COS_CURVE && SIN_CURVE && slotOut.gainNode && slotIn.gainNode) {
      try {
        slotOut.gainNode.gain.cancelScheduledValues(t);
        slotIn.gainNode.gain.cancelScheduledValues(t);
        slotOut.gainNode.gain.setValueCurveAtTime(COS_CURVE, t, durSec);
        slotIn.gainNode.gain.setValueCurveAtTime(SIN_CURVE, t, durSec);
        ok = true;
      } catch (e1) {
        ok = false;
      }
    }
    if (!ok) {
      try {
        var steps = 8;
        if (slotOut.gainNode) {
          slotOut.gainNode.gain.cancelScheduledValues(t);
          slotOut.gainNode.gain.setValueAtTime(1, t);
        }
        if (slotIn.gainNode) {
          slotIn.gainNode.gain.cancelScheduledValues(t);
          slotIn.gainNode.gain.setValueAtTime(0, t);
        }
        for (var i = 1; i <= steps; i++) {
          var u = i / steps;
          var ang = u * Math.PI * 0.5;
          var at = t + durSec * u;
          if (slotOut.gainNode) slotOut.gainNode.gain.linearRampToValueAtTime(Math.cos(ang), at);
          if (slotIn.gainNode) slotIn.gainNode.gain.linearRampToValueAtTime(Math.sin(ang), at);
        }
      } catch (e2) {}
    }
  }

  function setSlotGainImmediate(slot, val) {
    slot.gainVal = clamp01(val);
    if (slot.webAudio && ctx && slot.gainNode) {
      try {
        var t = ctx.currentTime;
        slot.gainNode.gain.cancelScheduledValues(t);
        slot.gainNode.gain.setValueAtTime(slot.gainVal, t);
      } catch (e) {}
    }
  }

  // ==================== 트랙 · 요소 지연 생성 ====================

  function safeSeek(el, sec) {
    if (!el) return;
    try {
      if (el.readyState >= 1) {
        el.currentTime = sec;
        return;
      }
    } catch (e) {}
    try {
      var onMeta = function () {
        try { el.removeEventListener('loadedmetadata', onMeta); } catch (e0) {}
        try { el.currentTime = sec; } catch (e1) {}
      };
      el.addEventListener('loadedmetadata', onMeta);
    } catch (e2) {}
  }

  function makeAudioEl(url) {
    if (typeof Audio !== 'undefined') {
      var a = new Audio();
      a.loop = false;
      a.preload = 'auto';
      try { a.setAttribute('playsinline', ''); } catch (e0) {}
      a.src = url;
      return a;
    }
    if (typeof document !== 'undefined' && document.createElement) {
      var el = document.createElement('audio');
      el.loop = false;
      el.preload = 'auto';
      try { el.setAttribute('playsinline', ''); } catch (e1) {}
      el.src = url;
      return el;
    }
    return null;
  }

  function createSlot(tr, idx, url) {
    var el = makeAudioEl(url);
    var slot = {
      name: idx === 0 ? 'A' : 'B',
      el: el,
      srcNode: null,
      gainNode: null,
      webAudio: false,
      gainVal: idx === 0 ? 1 : 0
    };
    if (!el) return slot;

    if (useWebAudio && ctx && tr.trackGain) {
      try {
        slot.srcNode = ctx.createMediaElementSource(el);
        slot.gainNode = ctx.createGain();
        slot.gainNode.gain.value = slot.gainVal;
        slot.srcNode.connect(slot.gainNode);
        slot.gainNode.connect(tr.trackGain);
        slot.webAudio = true;
      } catch (e) {
        slot.srcNode = null;
        slot.gainNode = null;
        slot.webAudio = false;
      }
    }

    // loop 속성을 쓰지 않으므로 타이머 지연으로 끝까지 도달한 경우 안전장치로 교차 전환
    try {
      el.addEventListener('ended', function () {
        if (currentTrack === tr.key && tr.active === idx && !tr.xfade && enabled && isVisible && unlocked) {
          startCrossfade(tr);
        }
      });
    } catch (eEnd) {}

    return slot;
  }

  function getOrCreateTrack(key) {
    if (trackObjs[key]) return trackObjs[key];
    var raw = rawUrlFor(key);
    if (!raw) return null;

    ensureGraph();
    var playable = makePlayableUrl(raw);
    if (!playable) return null;

    var trGain = null;
    if (useWebAudio && ctx && modeGain) {
      try {
        trGain = ctx.createGain();
        trGain.gain.value = 0;
        trGain.connect(modeGain);
      } catch (e) {
        trGain = null;
      }
    }

    var def = TRACKS[key];
    var tr = {
      key: key,
      file: def.file,
      loopAt: def.loopAt,
      url: playable,
      trackGain: trGain,
      trackRamp: { from: 0, to: 0, t0: 0, dur: 0 },
      slots: [],
      active: 0,
      xfade: null,
      fadeToken: 0,
      savedTime: 0,
      pausedAt: 0,
      playing: false
    };
    tr.slots.push(createSlot(tr, 0, playable));
    tr.slots.push(createSlot(tr, 1, playable));

    if (!tr.slots[0].el || !tr.slots[1].el) return null;
    trackObjs[key] = tr;
    return tr;
  }

  // ==================== 재생 · 재시도 · 폴백 볼륨 ====================

  function bindRetryGesture() {
    if (retryBound || typeof document === 'undefined' || !document.addEventListener) return;
    retryBound = true;
    var onGesture = function () {
      unbindRetryGesture();
      if (playRejected && unlocked && enabled && isVisible && desiredTrack) {
        unlock();
      }
    };
    bindRetryGesture._fn = onGesture;
    try {
      document.addEventListener('pointerdown', onGesture, true);
      document.addEventListener('touchstart', onGesture, true);
      document.addEventListener('mousedown', onGesture, true);
      document.addEventListener('keydown', onGesture, true);
    } catch (e) {}
  }

  function unbindRetryGesture() {
    if (!retryBound || typeof document === 'undefined' || !document.removeEventListener) return;
    retryBound = false;
    var fn = bindRetryGesture._fn;
    if (!fn) return;
    try {
      document.removeEventListener('pointerdown', fn, true);
      document.removeEventListener('touchstart', fn, true);
      document.removeEventListener('mousedown', fn, true);
      document.removeEventListener('keydown', fn, true);
    } catch (e) {}
  }

  function playSlot(slot) {
    if (!slot || !slot.el) return;
    try {
      var p = slot.el.play();
      if (p && typeof p.then === 'function') {
        p.then(function () {
          playRejected = false;
          unbindRetryGesture();
        }, function () {
          playRejected = true;
          bindRetryGesture();
        });
      } else {
        playRejected = false;
        unbindRetryGesture();
      }
    } catch (e) {
      playRejected = true;
      bindRetryGesture();
    }
  }

  function pauseSlot(slot) {
    if (!slot || !slot.el) return;
    try { slot.el.pause(); } catch (e) {}
  }

  function syncFallbackVolumes(ms) {
    var bgmV = evalRamp(bgmRamp, ms);
    var modeV = evalRamp(modeRamp, ms);
    var duckV = evalRamp(duckRamp, ms);
    var masterMul = clamp01(bgmV * modeV * duckV);

    for (var k in trackObjs) {
      if (!Object.prototype.hasOwnProperty.call(trackObjs, k)) continue;
      var tr = trackObjs[k];
      var trV = clamp01(evalRamp(tr.trackRamp, ms));
      for (var i = 0; i < tr.slots.length; i++) {
        var sl = tr.slots[i];
        if (!sl || !sl.el || sl.webAudio) continue;
        try {
          sl.el.volume = clamp01(sl.gainVal * trV * masterMul);
        } catch (e) {}
      }
    }
  }

  // ==================== 이중 요소 4초 등전력 교차 루프 ====================

  function startCrossfade(tr) {
    if (!tr || tr.xfade) return;
    var fromIdx = tr.active;
    var toIdx = 1 - fromIdx;
    var fromSlot = tr.slots[fromIdx];
    var toSlot = tr.slots[toIdx];
    if (!fromSlot || !toSlot || !toSlot.el) return;

    safeSeek(toSlot.el, XFADE_START_POS);
    setSlotGainImmediate(fromSlot, 1);
    setSlotGainImmediate(toSlot, 0);
    playSlot(toSlot);

    var ms = nowMs();
    tr.xfade = {
      from: fromIdx,
      to: toIdx,
      t0: ms,
      dur: XFADE_SEC * 1000
    };
    scheduleCosSin(fromSlot, toSlot, XFADE_SEC);
    syncFallbackVolumes(ms);
  }

  function finishCrossfade(tr) {
    if (!tr || !tr.xfade) return;
    var xf = tr.xfade;
    tr.xfade = null;
    var fromSlot = tr.slots[xf.from];
    var toSlot = tr.slots[xf.to];
    tr.active = xf.to;

    setSlotGainImmediate(fromSlot, 0);
    setSlotGainImmediate(toSlot, 1);
    pauseSlot(fromSlot);
    safeSeek(fromSlot.el, XFADE_START_POS);
  }

  function pollTick() {
    var ms = nowMs();
    var anyActive = false;

    for (var k in trackObjs) {
      if (!Object.prototype.hasOwnProperty.call(trackObjs, k)) continue;
      var tr = trackObjs[k];
      if (tr.playing) anyActive = true;

      // 진행 중인 4초 등전력 교차 진행률 갱신
      if (tr.xfade) {
        anyActive = true;
        var u = (ms - tr.xfade.t0) / tr.xfade.dur;
        if (u >= 1) {
          finishCrossfade(tr);
        } else {
          if (u < 0) u = 0;
          var ang = u * Math.PI * 0.5;
          tr.slots[tr.xfade.from].gainVal = Math.cos(ang);
          tr.slots[tr.xfade.to].gainVal = Math.sin(ang);
        }
      } else if (tr.playing && k === currentTrack && enabled && isVisible && unlocked) {
        var cur = tr.slots[tr.active];
        if (cur && cur.el && !cur.el.paused) {
          var ct = cur.el.currentTime || 0;
          if (ct >= tr.loopAt || cur.el.ended) {
            startCrossfade(tr);
          }
        }
      }
    }

    syncFallbackVolumes(ms);

    if (!anyActive && !isDucking) {
      stopPoll();
    }
  }

  function ensurePoll() {
    if (pollTimer) return;
    pollTimer = setInterval(pollTick, POLL_MS);
  }

  function stopPoll() {
    if (!pollTimer) return;
    try { clearInterval(pollTimer); } catch (e) {}
    pollTimer = null;
  }

  // ==================== 트랙 페이드 아웃 / 시작 ====================

  function fadeOutTrack(tr, durSec) {
    if (!tr) return;
    tr.fadeToken += 1;
    var tok = tr.fadeToken;
    rampParam(tr.trackGain, tr.trackRamp, 0, durSec);

    var delay = Math.max(20, Math.round(durSec * 1000) + 40);
    setTimeout(function () {
      if (tok !== tr.fadeToken) return;
      if (tr.xfade) {
        finishCrossfade(tr);
      }
      var act = tr.slots[tr.active];
      if (act && act.el) {
        var ct = act.el.currentTime || 0;
        if (ct > 0 && ct < tr.loopAt) {
          tr.savedTime = ct;
          tr.pausedAt = Date.now();
        }
      }
      pauseSlot(tr.slots[0]);
      pauseSlot(tr.slots[1]);
      tr.playing = false;
    }, delay);
  }

  function startTrack(key, customFadeSec) {
    var tr = getOrCreateTrack(key);
    if (!tr) return false;

    if (typeof HBAudio !== 'undefined' && HBAudio && typeof HBAudio.resume === 'function') {
      HBAudio.resume();
    }

    // 이전 곡 1.2초 페이드아웃
    if (currentTrack && currentTrack !== key && trackObjs[currentTrack]) {
      fadeOutTrack(trackObjs[currentTrack], SWITCH_FADE_SEC);
    }

    tr.fadeToken += 1;
    currentTrack = key;

    var fadeInSec = (typeof customFadeSec === 'number' && customFadeSec >= 0)
      ? customFadeSec
      : (hasStartedOnce ? SWITCH_FADE_SEC : FIRST_FADE_SEC);
    hasStartedOnce = true;

    // 이미 재생 중(페이드아웃 도중 복귀 포함)이면 위치를 유지한 채 다시 페이드인
    var actSlot = tr.slots[tr.active];
    var otherSlot = tr.slots[1 - tr.active];

    if (tr.playing && actSlot && actSlot.el && !actSlot.el.paused) {
      rampParam(tr.trackGain, tr.trackRamp, 1, fadeInSec);
      ensurePoll();
      return true;
    }

    // 60초 안에 돌아오면 저장된 위치에서 이어서 재생
    var resumePos = 0;
    if (tr.pausedAt > 0 && (Date.now() - tr.pausedAt) <= RESUME_WINDOW_MS &&
        tr.savedTime > 0 && tr.savedTime < tr.loopAt - 1) {
      resumePos = tr.savedTime;
    }

    if (tr.xfade) {
      tr.xfade = null;
    }
    pauseSlot(otherSlot);
    setSlotGainImmediate(otherSlot, 0);
    setSlotGainImmediate(actSlot, 1);

    if (resumePos > 0) {
      safeSeek(actSlot.el, resumePos);
    } else if (actSlot.el && actSlot.el.currentTime > 0) {
      safeSeek(actSlot.el, 0);
    }

    rampParam(tr.trackGain, tr.trackRamp, 0, 0);
    tr.playing = true;
    playSlot(actSlot);
    rampParam(tr.trackGain, tr.trackRamp, 1, fadeInSec);
    ensurePoll();
    return true;
  }

  // ==================== 공개 API ====================

  // 첫 터치(또는 재생 거부 후 다음 터치) 시 호출해 재생을 연다
  function unlock() {
    unlocked = true;
    try {
      if (typeof HBAudio !== 'undefined' && HBAudio && typeof HBAudio.resume === 'function') {
        HBAudio.resume();
      }
    } catch (e) {}
    if (!enabled || !isVisible || !desiredTrack) return;

    var tr = trackObjs[desiredTrack];
    if (currentTrack === desiredTrack && tr && tr.playing) {
      var act = tr.slots[tr.active];
      if (playRejected || (act && act.el && act.el.paused)) {
        playSlot(act);
        if (tr.xfade) playSlot(tr.slots[tr.xfade.to]);
        ensurePoll();
      }
      return;
    }
    startTrack(desiredTrack);
  }

  // 배경음악 켜기/끄기
  function setEnabled(b) {
    var next = !!b;
    if (next === enabled) return;
    enabled = next;

    if (!enabled) {
      visToken += 1;
      var tok = visToken;
      if (duckTimer) {
        try { clearTimeout(duckTimer); } catch (eD) {}
        duckTimer = null;
        isDucking = false;
        rampParam(duckGain, duckRamp, 1, 0);
      }
      rampParam(bgmGain, bgmRamp, 0, HIDE_FADE_SEC);
      setTimeout(function () {
        if (tok !== visToken || enabled) return;
        for (var k in trackObjs) {
          if (!Object.prototype.hasOwnProperty.call(trackObjs, k)) continue;
          var tr = trackObjs[k];
          if (tr.xfade) finishCrossfade(tr);
          var act = tr.slots[tr.active];
          if (act && act.el && !act.el.paused) {
            var ct = act.el.currentTime || 0;
            if (ct > 0 && ct < tr.loopAt) {
              tr.savedTime = ct;
              tr.pausedAt = Date.now();
            }
          }
          pauseSlot(tr.slots[0]);
          pauseSlot(tr.slots[1]);
          tr.playing = false;
        }
      }, Math.round(HIDE_FADE_SEC * 1000) + 30);
      return;
    }

    // 다시 켤 때
    visToken += 1;
    if (isVisible) {
      var fadeSec = hasStartedOnce ? SHOW_FADE_SEC : FIRST_FADE_SEC;
      rampParam(bgmGain, bgmRamp, 1, fadeSec);
      if (unlocked && desiredTrack) {
        startTrack(desiredTrack, fadeSec);
      }
    }
  }

  function isEnabled() {
    return enabled;
  }

  // 트랙 재생("title"|"home"|"mission"|"endless"), 같은 곡이면 끊기지 않고 이어서 재생
  function play(track) {
    var key = resolveKey(track);
    if (!key || !rawUrlFor(key)) return;
    desiredTrack = key;

    if (!unlocked || !enabled || !isVisible) return;

    // 같은 곡이 이미 재생 중이면 끊지 않는다(무한 쌓기 재시작 등)
    var curTr = trackObjs[key];
    if (currentTrack === key && curTr && curTr.playing) {
      var act = curTr.slots[curTr.active];
      if (playRejected || (act && act.el && act.el.paused)) {
        playSlot(act);
      }
      if (curTr.trackRamp.to < 1) {
        curTr.fadeToken += 1;
        rampParam(curTr.trackGain, curTr.trackRamp, 1, SWITCH_FADE_SEC);
      }
      ensurePoll();
      return;
    }

    startTrack(key);
  }

  // 상황별 볼륨 모드 전환("home"|"play"|"low"|"bonus", 0.4초 램프)
  function setMode(mode) {
    if (!mode || !Object.prototype.hasOwnProperty.call(MODE_VOL, mode)) return;
    currentMode = mode;
    rampParam(modeGain, modeRamp, MODE_VOL[mode], MODE_FADE_SEC);
  }

  // 큰 효과음 시 0.5초 동안 60%로 줄였다가 부드럽게 복구한다
  function duck() {
    if (!enabled || !unlocked) return;
    isDucking = true;
    ensurePoll();

    if (duckTimer) {
      try { clearTimeout(duckTimer); } catch (e) {}
      duckTimer = null;
    }

    rampParam(duckGain, duckRamp, DUCK_RATIO, DUCK_ATK_SEC);
    duckTimer = setTimeout(function () {
      duckTimer = null;
      rampParam(duckGain, duckRamp, 1, DUCK_REL_SEC);
      setTimeout(function () {
        if (!duckTimer) isDucking = false;
      }, Math.round(DUCK_REL_SEC * 1000) + 30);
    }, Math.round(DUCK_HOLD_SEC * 1000));
  }

  // 모든 배경음악을 정지한다(위치는 기억해 60초 내 복귀 시 이어 재생 가능)
  function stop() {
    desiredTrack = null;
    var prev = currentTrack;
    currentTrack = null;
    if (prev && trackObjs[prev]) {
      fadeOutTrack(trackObjs[prev], HIDE_FADE_SEC);
    }
    for (var k in trackObjs) {
      if (!Object.prototype.hasOwnProperty.call(trackObjs, k) || k === prev) continue;
      fadeOutTrack(trackObjs[k], HIDE_FADE_SEC);
    }
  }

  // 화면 숨김(0.25초 페이드아웃 후 일시정지) / 복귀(0.6초 페이드인)
  function visible(b) {
    var next = !!b;
    if (next === isVisible) return;
    isVisible = next;
    visToken += 1;
    var tok = visToken;

    if (!isVisible) {
      rampParam(bgmGain, bgmRamp, 0, HIDE_FADE_SEC);
      setTimeout(function () {
        if (tok !== visToken || isVisible) return;
        for (var k in trackObjs) {
          if (!Object.prototype.hasOwnProperty.call(trackObjs, k)) continue;
          var tr = trackObjs[k];
          if (tr.xfade) finishCrossfade(tr);
          var act = tr.slots[tr.active];
          if (act && act.el && !act.el.paused) {
            var ct = act.el.currentTime || 0;
            if (ct > 0 && ct < tr.loopAt) {
              tr.savedTime = ct;
              tr.pausedAt = Date.now();
            }
          }
          pauseSlot(tr.slots[0]);
          pauseSlot(tr.slots[1]);
          tr.playing = false;
        }
        stopPoll();
      }, Math.round(HIDE_FADE_SEC * 1000) + 30);
      return;
    }

    // 화면 복귀
    if (!enabled) return;
    var resumeFade = hasStartedOnce ? SHOW_FADE_SEC : FIRST_FADE_SEC;
    rampParam(bgmGain, bgmRamp, 1, resumeFade);
    if (unlocked && desiredTrack) {
      startTrack(desiredTrack, resumeFade);
    }
  }

  // 지금 정말 소리가 나고 있는지(자동 재생이 막혔으면 false)
  function audible() {
    var tr = currentTrack ? trackObjs[currentTrack] : null;
    if (!enabled || !isVisible || !tr || !tr.playing || playRejected) return false;
    var el = tr.slots[tr.active].el;
    return !!el && !el.paused && (!useWebAudio || !ctx || ctx.state === 'running');
  }

  // 개발·검증용 현재 상태 스냅샷(곡 이름, 요소별 currentTime·paused·gain)
  function debugState() {
    var ms = nowMs();
    var tr = currentTrack ? trackObjs[currentTrack] : null;
    var els = [];
    if (tr) {
      for (var i = 0; i < tr.slots.length; i++) {
        var sl = tr.slots[i];
        var g = sl.gainVal;
        if (sl.webAudio && sl.gainNode) {
          try { g = sl.gainNode.gain.value; } catch (e) {}
        }
        els.push({
          slot: sl.name,
          currentTime: (sl.el && typeof sl.el.currentTime === 'number') ? sl.el.currentTime : 0,
          paused: sl.el ? !!sl.el.paused : true,
          gain: Math.round(g * 10000) / 10000
        });
      }
    }
    var mGain = evalRamp(modeRamp, ms);
    var dGain = evalRamp(duckRamp, ms);
    var bGain = evalRamp(bgmRamp, ms);
    if (useWebAudio) {
      try {
        if (modeGain) mGain = modeGain.gain.value;
        if (duckGain) dGain = duckGain.gain.value;
        if (bgmGain) bGain = bgmGain.gain.value;
      } catch (e2) {}
    }
    return {
      track: currentTrack,
      file: currentTrack && TRACKS[currentTrack] ? TRACKS[currentTrack].file : null,
      desired: desiredTrack,
      mode: currentMode,
      enabled: enabled,
      unlocked: unlocked,
      visible: isVisible,
      webAudio: useWebAudio,
      ducking: isDucking,
      modeGain: Math.round(mGain * 10000) / 10000,
      duckGain: Math.round(dGain * 10000) / 10000,
      bgmGain: Math.round(bGain * 10000) / 10000,
      elements: els
    };
  }

  return {
    unlock: unlock,
    setEnabled: setEnabled,
    isEnabled: isEnabled,
    play: play,
    setMode: setMode,
    duck: duck,
    stop: stop,
    visible: visible,
    audible: audible,
    debugState: debugState
  };
})();
