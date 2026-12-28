var HBAudio = (function () {
  'use strict';

  // ==================== 상태 및 상수 ====================
  var ctx = null;          // 공용 AudioContext (없거나 실패 시 null → 모든 효과 무시)
  var master = null;       // 효과음 마스터 게인 노드
  var sfxComp = null;      // 효과음 버스 컴프레서
  var outNode = null;      // 최종 리미터(효과음 + 배경음악 공용 출력, 찌그러짐 방지)
  var reverbSend = null;   // 공용 잔향(0.9초 Convolver) 송신 게인
  var reverbNode = null;   // 공용 ConvolverNode
  var noiseBuf = null;     // 공용 화이트 노이즈 버퍼(2초)
  var inited = false;      // init 시도 여부(실패 시 재시도하지 않음)
  var enabled = true;      // 효과음 on/off (저장은 엔진 담당)
  var vibOn = true;        // 진동 on/off (저장은 엔진 담당)
  var MASTER_VOL = 0.8;    // 효과음 마스터 기본 볼륨
  var MAX_VOICES = 24;     // 동시 발음 최대 수

  var voices = [];         // 활성 보이스 목록 [{start, end, stop}]

  var windLoop = null;     // 바람 루프 핸들 {src, gain, lfo}
  var fireTimer = null;    // 화염 크래클 타이머
  var fireGain = null;     // 화염 버스 게인
  var stormLoop = null;    // 폭풍 루프 핸들 {src, rainSrc, gain, lfo, timer}

  // C 장조 5음 음계 (C D E G A, C4~A7) — 90BPM 배경음악과 조화
  var PENTA = [
    261.63, 293.66, 329.63, 392.00, 440.00,
    523.25, 587.33, 659.25, 783.99, 880.00,
    1046.50, 1174.66, 1318.51, 1567.98, 1760.00,
    2093.00, 2349.32, 2637.02, 3135.96, 3520.00
  ];

  // ==================== 컨텍스트 초기화 · 제어 · 진동 ====================

  // 0.9초 스테레오 잔향 임펄스 응답 버퍼와 Convolver를 생성한다
  function buildReverb(sr) {
    try {
      if (!ctx.createConvolver) return;
      var len = Math.floor(sr * 0.9);
      if (len < 64) return;
      var ir = ctx.createBuffer(2, len, sr);
      var chL = ir.getChannelData(0);
      var chR = ir.getChannelData(1);
      var pre = Math.floor(sr * 0.012);
      var tailLen = len - pre;
      for (var i = 0; i < len; i++) {
        if (i < pre) {
          chL[i] = 0;
          chR[i] = 0;
        } else {
          var p = (i - pre) / tailLen;
          var env = Math.pow(1 - p, 2.7);
          chL[i] = (Math.random() * 2 - 1) * env;
          chR[i] = (Math.random() * 2 - 1) * env;
        }
      }
      reverbNode = ctx.createConvolver();
      reverbNode.buffer = ir;
      reverbSend = ctx.createGain();
      reverbSend.gain.value = 0.28;
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 5200;
      reverbSend.connect(reverbNode);
      reverbNode.connect(lp);
      lp.connect(master);
    } catch (e) {
      reverbNode = null;
      reverbSend = null;
    }
  }

  // AudioContext와 마스터·컴프레서·리미터·잔향 체인을 한 번만 생성한다
  function init() {
    if (inited) return !!ctx;
    inited = true;
    try {
      var AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = enabled ? MASTER_VOL : 0;

      // 최종 리미터(효과음 + 배경음악 합산 출력 보호)
      outNode = null;
      try {
        var lim = ctx.createDynamicsCompressor();
        lim.threshold.value = -2;
        lim.knee.value = 4;
        lim.ratio.value = 20;
        lim.attack.value = 0.002;
        lim.release.value = 0.1;
        lim.connect(ctx.destination);
        outNode = lim;
      } catch (eLim) {
        outNode = ctx.destination;
      }

      // 효과음 버스 컴프레서
      sfxComp = null;
      try {
        sfxComp = ctx.createDynamicsCompressor();
        sfxComp.threshold.value = -14;
        sfxComp.knee.value = 10;
        sfxComp.ratio.value = 4;
        sfxComp.attack.value = 0.003;
        sfxComp.release.value = 0.15;
        master.connect(sfxComp);
        sfxComp.connect(outNode);
      } catch (eComp) {
        sfxComp = null;
        master.connect(outNode);
      }

      var sr = ctx.sampleRate || 44100;
      var len = Math.floor(sr * 2);
      noiseBuf = ctx.createBuffer(1, len, sr);
      var data = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      buildReverb(sr);
      return true;
    } catch (e) {
      ctx = null; master = null; sfxComp = null; outNode = null;
      reverbSend = null; reverbNode = null; noiseBuf = null;
      return false;
    }
  }

  // 공용 AudioContext를 반환한다(배경음악 모듈과 공유)
  function context() {
    if (!inited) init();
    return ctx;
  }

  // 최종 출력 노드(공용 리미터 또는 destination)를 반환한다
  function output() {
    if (!inited) init();
    return outNode || (ctx ? ctx.destination : null);
  }

  // 효과음 재생 가능 여부를 점검하고 필요 시 지연 초기화한다
  function ready() {
    if (!enabled) return false;
    if (!inited) init();
    if (!ctx || !master) return false;
    if (ctx.state === 'suspended') resume();
    return true;
  }

  // 사용자 제스처 뒤 일시 중단된 AudioContext를 재개한다
  function resume() {
    try {
      if (!inited) init();
      if (ctx && ctx.state !== 'running' && ctx.resume) {
        var p = ctx.resume();
        if (p && p.then) p.then(null, function () {});
      }
    } catch (e) {}
  }

  // 소리 사용 여부를 전환한다(off 시 루프 정지 + 마스터 0)
  function setEnabled(b) {
    enabled = !!b;
    try {
      if (!enabled) stopLoops();
      if (master && ctx) {
        master.gain.cancelScheduledValues(ctx.currentTime);
        master.gain.setValueAtTime(enabled ? MASTER_VOL : 0, ctx.currentTime);
      }
    } catch (e) {}
  }

  // 현재 소리 활성화 상태를 반환한다
  function isEnabled() { return enabled; }

  // 진동 사용 여부를 설정한다(저장 금지)
  function setVibrateEnabled(b) { vibOn = !!b; }

  // 진동 패턴을 실행한다(비활성화 또는 미지원 환경에서는 무시)
  function vibrate(pattern) {
    if (!vibOn || pattern === undefined || pattern === null) return;
    try {
      // 토스 앱에서는 기기 진동을 쓴다(아이폰은 navigator.vibrate가 없다)
      var dev = (typeof window !== 'undefined' && window.HBToss) ? window.HBToss.Device : null;
      if (dev && typeof dev.triggerHaptic === 'function') {
        var kind = typeof pattern === 'number' ? (pattern <= 8 ? 'tickWeak' : 'tap')
          : (pattern[0] === 0 ? 'error' : (pattern.length >= 5 ? 'confetti' : 'success'));
        var p = dev.triggerHaptic({ type: kind });
        if (p && p.then) p.then(null, function () {});
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(pattern);
    } catch (e) {}
  }

  // ==================== 합성 유틸리티 (보이스 제한 · 스테레오 팬 · 잔향 · 음계) ====================

  // 컨텍스트 준비 확인 후 효과음 생성 콜백을 예외 안전하게 실행한다
  function run(fn) {
    if (!ready()) return;
    try { fn(ctx.currentTime); } catch (e) {}
  }

  // 나이퀴스트 한계 이하의 안전 주파수를 반환한다
  function clampHz(hz) {
    var nyq = ctx && ctx.sampleRate ? ctx.sampleRate * 0.45 : 18000;
    var maxF = nyq < 18000 ? nyq : 18000;
    return hz < 20 ? 20 : (hz > maxF ? maxF : hz);
  }

  // C 장조 5음 음계 인덱스를 안전하게 주파수로 변환한다
  function penta(idx) {
    var i = Math.round(idx);
    if (i < 0) i = 0;
    if (i >= PENTA.length) i = PENTA.length - 1;
    return PENTA[i];
  }

  // 종료된 보이스를 정리한다
  function pruneVoices(now) {
    var write = 0;
    for (var i = 0; i < voices.length; i++) {
      if (voices[i].end > now) {
        voices[write++] = voices[i];
      }
    }
    voices.length = write;
  }

  // 동시 발음 수를 MAX_VOICES(24) 이하로 유지하며 보이스 슬롯을 확보한다
  function claimVoice(startAt, endAt, stopFn) {
    var now = ctx ? ctx.currentTime : 0;
    pruneVoices(now);
    if (voices.length >= MAX_VOICES) {
      // 가장 빨리 끝나거나 오래된 보이스 하나를 부드럽게 교체한다
      var stealIdx = 0;
      var bestEnd = voices[0].end;
      for (var i = 1; i < voices.length; i++) {
        if (voices[i].end < bestEnd) {
          bestEnd = voices[i].end;
          stealIdx = i;
        }
      }
      var old = voices.splice(stealIdx, 1)[0];
      if (old && old.stop) {
        try { old.stop(now); } catch (e) {}
      }
    }
    voices.push({ start: startAt, end: endAt, stop: stopFn });
  }

  // 스테레오 팬 노드를 생성해 출력에 연결한다(미지원 시 직접 연결)
  function routeOut(srcGain, dest, panVal, wetVal) {
    var target = dest || master;
    var out = srcGain;
    var p = (typeof panVal === 'number' && isFinite(panVal)) ? panVal : 0;
    if (p < -1) p = -1;
    if (p > 1) p = 1;

    if (p !== 0) {
      try {
        if (ctx.createStereoPanner) {
          var sp = ctx.createStereoPanner();
          sp.pan.value = p;
          srcGain.connect(sp);
          out = sp;
        } else if (ctx.createPanner) {
          var pn = ctx.createPanner();
          pn.panningModel = 'equalpower';
          pn.setPosition(p, 0, 1 - Math.abs(p));
          srcGain.connect(pn);
          out = pn;
        }
      } catch (ePan) {
        out = srcGain;
      }
    }
    out.connect(target);

    if (wetVal && wetVal > 0 && reverbSend && target === master) {
      try {
        var wg = ctx.createGain();
        wg.gain.value = wetVal > 1 ? 1 : wetVal;
        out.connect(wg);
        wg.connect(reverbSend);
      } catch (eWet) {}
    }
  }

  // 오실레이터 한 음을 빠른 어택과 지수 감쇠 엔벨로프로 재생한다
  function tone(type, freq, t0, dur, peak, freqEnd, dest, pan, wet) {
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    var d = dur > 0.01 ? dur : 0.01;
    var atk = d * 0.25 < 0.006 ? d * 0.25 : 0.006;
    var pk = peak > 0.0002 ? peak : 0.0002;
    var stopAt = t0 + d + 0.03;

    claimVoice(t0, stopAt, function (now) {
      try {
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(0.0001, now);
        o.stop(now + 0.01);
      } catch (e) {}
    });

    o.type = type;
    o.frequency.setValueAtTime(clampHz(freq), t0);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(clampHz(freqEnd), t0 + d);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(pk, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    o.connect(g);
    routeOut(g, dest, pan, wet === undefined ? 0.16 : wet);
    o.start(t0);
    o.stop(stopAt);
    return o;
  }

  // 필터를 거친 짧은 화이트 노이즈 버스트를 재생한다
  function noise(t0, dur, peak, ftype, f0, f1, q, dest, pan, wet) {
    if (!noiseBuf) return null;
    var s = ctx.createBufferSource();
    var f = ctx.createBiquadFilter();
    var g = ctx.createGain();
    var d = dur > 0.01 ? dur : 0.01;
    var atk = d * 0.2 < 0.004 ? d * 0.2 : 0.004;
    var pk = peak > 0.0002 ? peak : 0.0002;
    var stopAt = t0 + d + 0.03;

    claimVoice(t0, stopAt, function (now) {
      try {
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(0.0001, now);
        s.stop(now + 0.01);
      } catch (e) {}
    });

    s.buffer = noiseBuf;
    f.type = ftype || 'bandpass';
    f.frequency.setValueAtTime(clampHz(f0 || 1000), t0);
    if (f1) f.frequency.exponentialRampToValueAtTime(clampHz(f1), t0 + d);
    f.Q.value = q || 1;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(pk, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    s.connect(f);
    f.connect(g);
    routeOut(g, dest, pan, wet === undefined ? 0.12 : wet);
    s.start(t0, Math.random() * 0.7);
    s.stop(stopAt);
    return s;
  }

  // 기음과 금속성 배음으로 맑은 종소리(벨)를 합성한다
  function bell(freq, t0, dur, peak, pan, wet) {
    var lim = clampHz(18000);
    var p = pan || 0;
    var w = wet === undefined ? 0.42 : wet;
    tone('sine', freq, t0, dur, peak, 0, null, p, w);
    if (freq * 2.76 < lim) tone('sine', freq * 2.76, t0, dur * 0.42, peak * 0.30, 0, null, p, w * 0.8);
    if (freq * 5.4 < lim) tone('triangle', freq * 5.4, t0, dur * 0.16, peak * 0.10, 0, null, p, w * 0.5);
  }

  // 맑고 경쾌한 나무 실로폰 한 음을 합성한다
  function xylo(freq, t0, dur, peak, pan, wet) {
    var lim = clampHz(18000);
    var p = pan || 0;
    var w = wet === undefined ? 0.32 : wet;
    tone('sine', freq, t0, dur, peak, 0, null, p, w);
    if (freq * 3 < lim) tone('triangle', freq * 3, t0, dur * 0.28, peak * 0.24, 0, null, p, w * 0.6);
    noise(t0, 0.014, peak * 0.35, 'bandpass', Math.min(freq * 2.4, 4800), 1800, 2.0, null, p, 0.1);
  }

  // 반복 재생되는 필터 노이즈 채널을 생성한다(바람·폭풍 공용)
  function loopNoise(ftype, freq, q, gainVal, dest) {
    var s = ctx.createBufferSource();
    var f = ctx.createBiquadFilter();
    var g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true;
    f.type = ftype; f.frequency.value = freq; f.Q.value = q;
    g.gain.value = gainVal;
    s.connect(f); f.connect(g); g.connect(dest);
    return { src: s, filter: f, gain: g };
  }

  // 대상 오디오 파라미터에 LFO 변조를 연결하고 시작한다
  function startLfo(rate, depth, param, t0, stopAt) {
    var lfo = ctx.createOscillator();
    var lfoG = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = rate;
    lfoG.gain.value = depth;
    lfo.connect(lfoG);
    lfoG.connect(param);
    lfo.start(t0);
    if (stopAt) lfo.stop(stopAt);
    return lfo;
  }

  // ==================== 환경 루프 (바람 · 화염 · 폭풍) ====================

  // 바람 루프를 켜거나 끈다(같은 상태 중복 호출 무시)
  function wind(on) {
    if (!on) { if (windLoop) stopWind(); return; }
    if (windLoop || !ready() || !noiseBuf) return;
    try {
      var t = ctx.currentTime;
      var ch = loopNoise('lowpass', 380, 0.8, 0.0001, master);
      ch.gain.gain.setValueAtTime(0.0001, t);
      ch.gain.gain.exponentialRampToValueAtTime(0.06, t + 0.6);
      var lfo = startLfo(1 / 1.8, 160, ch.filter.frequency, t);
      ch.src.start(t);
      windLoop = { src: ch.src, gain: ch.gain, lfo: lfo };
    } catch (e) { windLoop = null; }
  }

  // 바람 루프를 페이드아웃 후 정지한다
  function stopWind() {
    var w = windLoop;
    windLoop = null;
    if (!w || !ctx) return;
    try {
      var t = ctx.currentTime;
      w.gain.gain.cancelScheduledValues(t);
      w.gain.gain.setValueAtTime(Math.max(0.0001, w.gain.gain.value), t);
      w.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      w.src.stop(t + 0.35); w.lfo.stop(t + 0.35);
    } catch (e) {}
  }

  // 화염 크래클 한 틱의 짧은 불꽃 노이즈를 생성한다
  function crackleTick() {
    if (!ctx || ctx.state !== 'running' || !fireGain || !enabled) return;
    try {
      var t = ctx.currentTime;
      var n = 1 + Math.floor(Math.random() * 2);
      for (var i = 0; i < n; i++) {
        var dt = Math.random() * 0.07;
        var dur = 0.012 + Math.random() * 0.026;
        noise(t + dt, dur, 0.14 + Math.random() * 0.16, 'bandpass', 1500 + Math.random() * 3200, 0, 1.5, fireGain, (Math.random() - 0.5) * 0.5, 0);
      }
      noise(t, 0.08, 0.05, 'lowpass', 500, 0, 0.7, fireGain, 0, 0);
    } catch (e) {}
  }

  // 화염 크래클 루프를 켜거나 끈다(같은 상태 중복 호출 무시)
  function fire(on) {
    if (!on) { if (fireTimer || fireGain) stopFire(); return; }
    if (fireTimer || !ready()) return;
    try {
      fireGain = ctx.createGain();
      fireGain.gain.value = 0.5;
      fireGain.connect(master);
      crackleTick();
      fireTimer = setInterval(crackleTick, 90);
    } catch (e) { stopFire(); }
  }

  // 화염 루프 타이머와 게인 노드를 정리한다
  function stopFire() {
    if (fireTimer) { try { clearInterval(fireTimer); } catch (e) {} }
    fireTimer = null;
    var g = fireGain;
    fireGain = null;
    if (g && ctx) {
      try {
        var t = ctx.currentTime;
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
        g.gain.linearRampToValueAtTime(0, t + 0.15);
        setTimeout(function () { try { g.disconnect(); } catch (e2) {} }, 250);
      } catch (e) {}
    }
  }

  // 폭풍 루프 중 간헐적으로 먼 천둥 울림을 발생시킨다
  function thunderTick() {
    if (!ctx || ctx.state !== 'running' || !stormLoop || !enabled || Math.random() > 0.45) return;
    try {
      var t = ctx.currentTime;
      var pan = (Math.random() - 0.5) * 0.7;
      noise(t, 0.75, 0.16, 'lowpass', 210, 55, 0.9, stormLoop.gain, pan, 0);
      tone('sine', 65.41, t + 0.03, 0.55, 0.14, 34, stormLoop.gain, pan, 0);
    } catch (e) {}
  }

  // 폭풍 루프를 켜거나 끈다(돌풍 + 빗소리 + 간헐 천둥, 중복 무시)
  function storm(on) {
    if (!on) { if (stormLoop) stopStorm(); return; }
    if (stormLoop || !ready() || !noiseBuf) return;
    try {
      var t = ctx.currentTime;
      var bus = ctx.createGain();
      bus.gain.setValueAtTime(0.0001, t);
      bus.gain.exponentialRampToValueAtTime(0.65, t + 0.7);
      bus.connect(master);
      var gust = loopNoise('lowpass', 300, 1.1, 0.11, bus);
      var rain = loopNoise('bandpass', 1450, 0.6, 0.035, bus);
      var lfo = startLfo(0.42, 150, gust.filter.frequency, t);
      gust.src.start(t);
      rain.src.start(t, 0.35);
      stormLoop = {
        src: gust.src, rainSrc: rain.src, gain: bus, lfo: lfo,
        timer: setInterval(thunderTick, 2600)
      };
    } catch (e) { stopStorm(); }
  }

  // 폭풍 루프의 모든 노이즈·LFO·타이머를 안전하게 정지한다
  function stopStorm() {
    var st = stormLoop;
    stormLoop = null;
    if (!st) return;
    if (st.timer) { try { clearInterval(st.timer); } catch (e) {} }
    if (!ctx) return;
    try {
      var t = ctx.currentTime;
      st.gain.gain.cancelScheduledValues(t);
      st.gain.gain.setValueAtTime(Math.max(0.0001, st.gain.gain.value), t);
      st.gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      st.src.stop(t + 0.36); st.rainSrc.stop(t + 0.36); st.lfo.stop(t + 0.36);
      setTimeout(function () { try { st.gain.disconnect(); } catch (e2) {} }, 450);
    } catch (e) {}
  }

  // 활성화된 모든 환경 루프(바람·화염·폭풍)를 정지한다
  function stopLoops() {
    stopWind();
    stopFire();
    stopStorm();
  }

  // ==================== 핵심 게임플레이 효과음 ====================

  // 블록 착지 "톡": 따뜻한 나무 타격음 + 층·콤보에 따른 미세 음정 상승
  function tap(floor, combo) {
    run(function (t) {
      var f = floor > 0 ? (floor > 40 ? 40 : floor) : 0;
      var c = combo > 0 ? (combo > 10 ? 10 : combo) : 0;
      var hz = 196 + f * 1.1 + c * 2.2;
      tone('sine', hz, t, 0.11, 0.33, hz * 0.66, null, 0, 0.14);
      tone('triangle', hz * 1.5, t, 0.045, 0.12, hz * 0.9, null, 0, 0.12);
      noise(t, 0.028, 0.14, 'bandpass', 2300 + c * 75, 1300, 1.1, null, 0, 0.10);
    });
  }

  // 블록 잘림 "쓱": 밴드패스 노이즈 스윕 + 낮은 퍽
  function cut() {
    run(function (t) {
      noise(t, 0.11, 0.24, 'bandpass', 4200, 950, 1.1, null, 0.18, 0.16);
      noise(t + 0.04, 0.10, 0.15, 'lowpass', 1800, 320, 0.8, null, -0.15, 0.12);
      tone('sine', 146.83, t + 0.015, 0.15, 0.30, 65.41, null, 0, 0.14);
    });
  }

  // PERFECT: 낮은 쿵 + 나무 "딱" + C장조 5음계 종소리 화음 + 위로 구르는 반짝임 (3·5·10 단계 확장)
  function perfect(combo, fever) {
    run(function (t) {
      var c = combo > 0 ? Math.floor(combo) : 1;
      var step = Math.min(Math.max(0, c - 1), 10) + (fever ? 1 : 0);
      var baseIdx = 5 + step; // C5부터 5음계 한 음씩 상승
      var fRoot = penta(baseIdx);
      var fMid = penta(baseIdx + 2);
      var fHigh = penta(baseIdx + 4);

      // 1) 낮은 "쿵" 타격감
      tone('sine', 130.81, t, 0.22, 0.34, 48, null, 0, 0.16);
      // 2) 나무 "딱" 어택
      tone('triangle', Math.min(fRoot * 0.5, 660), t, 0.042, 0.18, 196, null, 0, 0.12);
      noise(t, 0.022, 0.16, 'bandpass', 2400, 1250, 1.5, null, 0, 0.12);

      // 3) 종소리 화음 (스테레오 펼침 + 잔향)
      var pk = fever ? 0.21 : 0.24;
      bell(fRoot, t, 0.36, pk, -0.22, 0.44);
      bell(fMid, t + 0.045, 0.42, pk * 0.92, 0.22, 0.48);

      // 3콤보+: 옥타브·상위 화음 추가
      if (c >= 3 || fever) {
        bell(penta(baseIdx + 5), t + 0.09, 0.48, pk * 0.84, 0, 0.55);
      }

      // 4) 위로 구르는 반짝임 (콤보에 따라 단계 확장)
      var sparkleCount = c >= 10 ? 5 : (c >= 5 ? 4 : (c >= 3 ? 3 : 2));
      for (var i = 0; i < sparkleCount; i++) {
        var spFreq = penta(baseIdx + 3 + i);
        var spPan = sparkleCount > 1 ? (-0.5 + (i / (sparkleCount - 1)) * 1.0) : 0;
        var spAt = t + 0.08 + i * 0.036;
        tone('sine', spFreq, spAt, 0.22, 0.11, 0, null, spPan, 0.52);
      }

      // 5콤보+: 화려한 하모닉 화음 보강
      if (c >= 5) {
        tone('triangle', fHigh, t + 0.11, 0.36, 0.13, 0, null, -0.38, 0.56);
      }
      // 10콤보+: 웅장한 옥타브 반짝임 + 환호 종소리
      if (c >= 10) {
        bell(penta(baseIdx + 7), t + 0.15, 0.58, 0.18, 0.45, 0.65);
        bell(penta(baseIdx + 6), t + 0.19, 0.52, 0.15, -0.45, 0.65);
      }
    });
  }

  // 화염벽 접촉 "치익": 짧은 고역 노이즈 + 낮은 펑
  function burn() {
    run(function (t) {
      noise(t, 0.09, 0.22, 'highpass', 2600, 900, 0.9, null, 0.2, 0.16);
      noise(t + 0.02, 0.12, 0.16, 'bandpass', 1200, 400, 1.0, null, -0.2, 0.14);
      tone('sine', 164.81, t, 0.12, 0.20, 65.41, null, 0, 0.12);
    });
  }

  // 원터치/무빙 보너스 "띠링": C 5음계 밝은 차임
  function contact(one) {
    run(function (t) {
      tone('triangle', one ? 880.0 : 659.25, t, 0.16, 0.18, one ? 1318.51 : 659.25, null, -0.15, 0.32);
      if (one) bell(1318.51, t + 0.06, 0.24, 0.15, 0.2, 0.42);
    });
  }

  // 아슬아슬 착지 "짠!": 짧은 긴장 스릴 화음
  function nearMiss() {
    run(function (t) {
      tone('triangle', 659.25, t, 0.18, 0.24, 648, null, -0.2, 0.24);
      tone('sine', 698.46, t, 0.19, 0.22, 710, null, 0.2, 0.24);
      noise(t, 0.035, 0.10, 'highpass', 3200, 1800, 0.9, null, 0, 0.15);
    });
  }

  // 콤보·층수 마일스톤: C 장조 5음계 4음 상승 아르페지오 + 벨
  function milestone() {
    run(function (t) {
      var idx = [5, 7, 8, 10]; // C5 E5 G5 C6
      for (var i = 0; i < idx.length; i++) {
        var f = penta(idx[i]);
        var p = -0.36 + i * 0.24;
        tone('triangle', f, t + i * 0.058, 0.26, 0.22, 0, null, p, 0.38);
        if (i >= 2) bell(f, t + i * 0.058, 0.34, 0.16, p, 0.48);
      }
    });
  }

  // 스테이지 전환 / 클리어 팡파르: C 장조 5음계 상승 글리산도 + 풍성한 마무리 화음
  function stage() {
    run(function (t) {
      var sweep = [5, 6, 7, 8, 9, 10]; // C5 D5 E5 G5 A5 C6
      for (var i = 0; i < sweep.length; i++) {
        var f = penta(sweep[i]);
        var p = -0.45 + (i / (sweep.length - 1)) * 0.9;
        tone('triangle', f, t + i * 0.045, 0.20, 0.17, 0, null, p, 0.40);
      }
      bell(1046.50, t + 0.27, 0.46, 0.22, -0.3, 0.56);
      bell(1318.51, t + 0.30, 0.48, 0.20, 0.3, 0.56);
      bell(1567.98, t + 0.33, 0.54, 0.18, 0, 0.62);
    });
  }

  // 실패: 낮은 쿵(사인 하강) + 저역 노이즈
  function fail() {
    run(function (t) {
      tone('sine', 130.81, t, 0.46, 0.40, 38, null, 0, 0.22);
      tone('triangle', 87.31, t, 0.24, 0.18, 42, null, 0, 0.18);
      noise(t, 0.16, 0.16, 'lowpass', 620, 110, 0.8, null, 0, 0.20);
    });
  }

  // 게임오버: 차분한 C 5음계 하강 마무리
  function gameover() {
    run(function (t) {
      var notes = [392.00, 329.63, 293.66, 261.63]; // G4 E4 D4 C4
      for (var i = 0; i < notes.length; i++) {
        var dur = i === 3 ? 0.56 : 0.22;
        var pan = 0.24 - i * 0.16;
        tone('triangle', notes[i], t + i * 0.14, dur, 0.24, 0, null, pan, 0.38);
        tone('sine', notes[i] * 0.5, t + i * 0.14, dur, 0.16, 0, null, pan * 0.5, 0.32);
      }
    });
  }

  // 신기록 달성: 풍성한 C 장조 5음계 상승 팡파르 + 스테레오 벨 화음
  function record() {
    run(function (t) {
      var idx = [5, 7, 8, 10, 12]; // C5 E5 G5 C6 E6
      var times = [0, 0.075, 0.15, 0.225, 0.33];
      tone('sine', 130.81, t, 0.34, 0.24, 130.81, null, 0, 0.25);
      for (var i = 0; i < idx.length; i++) {
        var f = penta(idx[i]);
        var dur = i >= 3 ? 0.48 : 0.18;
        var pan = -0.4 + i * 0.2;
        tone('triangle', f, t + times[i], dur, 0.22, 0, null, pan, 0.45);
        if (i >= 2) bell(f, t + times[i], dur + 0.12, 0.18, pan, 0.56);
      }
      bell(1567.98, t + 0.33, 0.58, 0.22, -0.35, 0.62);
      bell(2093.00, t + 0.38, 0.60, 0.18, 0.35, 0.64);
    });
  }

  // ==================== 보너스 타임 · 새 · 과학자 · 축하 효과음 (M1d) ====================

  // 보너스 타임 시작: 화려한 C 장조 5음계 팡파르
  function bonusStart() {
    run(function (t) {
      // 힘찬 C3 저음 베이스
      tone('sine', 130.81, t, 0.36, 0.30, 98, null, 0, 0.24);
      // 빠르게 치솟는 5음계 아르페지오
      var seq = [5, 7, 8, 9, 10, 12]; // C5 E5 G5 A5 C6 E6
      for (var i = 0; i < seq.length; i++) {
        var f = penta(seq[i]);
        var pan = -0.5 + (i / (seq.length - 1)) * 1.0;
        tone('triangle', f, t + i * 0.048, 0.22, 0.20, 0, null, pan, 0.44);
      }
      // 웅장한 마무리 벨 화음 (C6 + E6 + G6 + C7)
      bell(1046.50, t + 0.28, 0.62, 0.24, -0.40, 0.62);
      bell(1318.51, t + 0.31, 0.62, 0.22, 0.40, 0.62);
      bell(1567.98, t + 0.34, 0.66, 0.20, -0.18, 0.65);
      bell(2093.00, t + 0.37, 0.70, 0.17, 0.18, 0.68);
    });
  }

  // 보너스 타임 자동 착지(n: 1~10): 판마다 5음계 한 음씩 오르는 실로폰 10음
  function bonusLand(n) {
    run(function (t) {
      var step = (typeof n === 'number' && isFinite(n)) ? Math.round(n) : 1;
      if (step < 1) step = 1;
      if (step > 10) step = 10;
      var idx = 5 + (step - 1); // C5(1) ~ A6(10)
      var f = penta(idx);
      var pan = -0.45 + ((step - 1) / 9) * 0.9;
      xylo(f, t, 0.28, 0.28, pan, 0.36);
      tone('sine', 130.81, t, 0.08, 0.16, 65.41, null, 0, 0.12);
      if (step >= 10) {
        bell(2093.00, t + 0.03, 0.48, 0.22, 0, 0.58);
      }
    });
  }

  // 보너스 타임 종료: 큰 마무리 화음 + 폭죽 소리
  function bonusEnd() {
    run(function (t) {
      // 풍성한 C 장조 해결 화음
      tone('sine', 261.63, t, 0.65, 0.22, 0, null, 0, 0.45);
      bell(523.25, t, 0.62, 0.20, -0.45, 0.55);
      bell(659.25, t + 0.03, 0.62, 0.19, 0.45, 0.55);
      bell(783.99, t + 0.06, 0.66, 0.20, -0.22, 0.58);
      bell(1046.50, t + 0.09, 0.72, 0.22, 0.22, 0.62);
      bell(1567.98, t + 0.13, 0.74, 0.18, 0, 0.65);

      // 축하 폭죽 터짐 2연발
      noise(t + 0.14, 0.24, 0.26, 'lowpass', 900, 140, 0.9, null, -0.35, 0.45);
      noise(t + 0.18, 0.16, 0.16, 'bandpass', 3400, 1600, 1.4, null, -0.45, 0.52);
      noise(t + 0.30, 0.26, 0.26, 'lowpass', 1000, 150, 0.9, null, 0.38, 0.48);
      noise(t + 0.34, 0.18, 0.17, 'bandpass', 3800, 1700, 1.4, null, 0.48, 0.55);
      tone('sine', 2093.00, t + 0.35, 0.22, 0.12, 0, null, 0.45, 0.60);
    });
  }

  // 큰 새 등장·운반: 울음소리와 날갯짓
  function birdCarry() {
    run(function (t) {
      // 날갯짓 3회 (왼쪽에서 가운데로)
      for (var i = 0; i < 3; i++) {
        var wt = t + i * 0.15;
        var wpan = -0.55 + i * 0.25;
        noise(wt, 0.11, 0.20, 'bandpass', 460, 210, 1.2, null, wpan, 0.22);
      }
      // 귀여운 새 울음 2음절 (C 5음계 고음 지저귐)
      tone('sine', 1567.98, t + 0.04, 0.11, 0.19, 2093.00, null, -0.35, 0.38);
      tone('sine', 2093.00, t + 0.15, 0.09, 0.14, 1760.00, null, -0.20, 0.38);
      tone('sine', 1318.51, t + 0.28, 0.13, 0.20, 2093.00, null, 0.05, 0.40);
    });
  }

  // 큰 새 놓기·날아감: 가벼운 날갯짓과 짧은 인사 울음
  function birdRelease() {
    run(function (t) {
      noise(t, 0.09, 0.18, 'bandpass', 520, 240, 1.2, null, 0.18, 0.20);
      noise(t + 0.11, 0.10, 0.14, 'bandpass', 600, 280, 1.1, null, 0.52, 0.22);
      tone('sine', 1760.00, t + 0.03, 0.11, 0.16, 2349.32, null, 0.35, 0.36);
    });
  }

  // 높은 판 낙하: seconds 동안 떨어지는 휘파람 + 바람 스침
  function fall(seconds) {
    run(function (t) {
      var d = (typeof seconds === 'number' && isFinite(seconds)) ? seconds : 0.45;
      if (d < 0.12) d = 0.12;
      if (d > 2.0) d = 2.0;
      tone('sine', 1318.51, t, d, 0.18, 392.00, null, 0, 0.28);
      tone('triangle', 659.25, t, d, 0.08, 196.00, null, 0, 0.24);
      noise(t, d, 0.10, 'bandpass', 1600, 420, 1.5, null, 0, 0.20);
    });
  }

  // 높은 판 착지: 묵직하고 큰 착지음 (perfect면 맑은 종소리 화음 추가)
  function highLand(perfectFlag) {
    run(function (t) {
      // 묵직한 충격 저음 + 나무 울림 + 먼지 버스트
      tone('sine', 146.83, t, 0.32, 0.44, 36, null, 0, 0.24);
      tone('triangle', 98.00, t, 0.22, 0.24, 42, null, 0, 0.20);
      noise(t, 0.12, 0.28, 'lowpass', 1400, 240, 0.9, null, 0, 0.22);
      noise(t, 0.045, 0.22, 'bandpass', 2400, 900, 1.1, null, 0.15, 0.18);
      if (perfectFlag) {
        bell(1046.50, t + 0.02, 0.46, 0.22, -0.28, 0.54);
        bell(1567.98, t + 0.06, 0.50, 0.20, 0.28, 0.56);
        tone('sine', 2093.00, t + 0.10, 0.30, 0.14, 0, null, 0, 0.60);
      }
    });
  }

  // 과학자 등장: 뽀글뽀글 플라스크 거품 + 반짝임
  function sciIn() {
    run(function (t) {
      var bubbles = [329.63, 440.00, 523.25, 659.25, 783.99];
      for (var i = 0; i < bubbles.length; i++) {
        var bt = t + i * 0.06;
        var bpan = (i % 2 === 0 ? -0.3 : 0.3);
        tone('sine', bubbles[i], bt, 0.065, 0.17, bubbles[i] * 1.85, null, bpan, 0.26);
      }
      bell(1046.50, t + 0.28, 0.36, 0.18, -0.25, 0.52);
      bell(1567.98, t + 0.34, 0.42, 0.18, 0.25, 0.56);
      tone('sine', 2093.00, t + 0.40, 0.26, 0.12, 0, null, 0, 0.58);
    });
  }

  // 과학자 감속 구간 진입: 낮고 부드러운 "우웅"
  function sciOn() {
    run(function (t) {
      tone('sine', 196.00, t, 0.26, 0.20, 130.81, null, -0.12, 0.34);
      tone('triangle', 261.63, t, 0.24, 0.09, 196.00, null, 0.12, 0.36);
    });
  }

  // 과학자 퇴장: 가볍게 떠오르며 작별하는 맑은 차임
  function sciOut() {
    run(function (t) {
      noise(t, 0.18, 0.09, 'bandpass', 600, 1400, 1.6, null, 0.2, 0.24);
      bell(1318.51, t, 0.26, 0.16, -0.2, 0.44);
      bell(1046.50, t + 0.08, 0.32, 0.15, 0.2, 0.48);
    });
  }

  // 색종이 대포: 경쾌한 "팡!" + 스테레오 종이 흩날림 + 반짝임
  function confetti() {
    run(function (t) {
      tone('sine', 220.00, t, 0.09, 0.28, 72, null, 0, 0.18);
      noise(t, 0.06, 0.28, 'bandpass', 1800, 3600, 1.1, null, 0, 0.24);
      var pans = [-0.65, -0.2, 0.25, 0.65];
      for (var i = 0; i < pans.length; i++) {
        noise(t + 0.04 + i * 0.045, 0.09, 0.12, 'highpass', 3000 + i * 450, 1800, 1.2, null, pans[i], 0.36);
      }
      tone('sine', 1567.98, t + 0.05, 0.18, 0.12, 0, null, -0.35, 0.50);
      tone('sine', 2093.00, t + 0.10, 0.22, 0.11, 0, null, 0.35, 0.52);
    });
  }

  // 폭죽: 묵직한 터짐 + 스테레오 불꽃 파직거림 + 고음 반짝임
  function firework() {
    run(function (t) {
      var pan = (Math.random() - 0.5) * 0.9;
      tone('sine', 130.81, t, 0.26, 0.32, 38, null, pan * 0.5, 0.34);
      noise(t, 0.24, 0.28, 'lowpass', 1200, 160, 0.9, null, pan * 0.6, 0.44);
      for (var i = 0; i < 4; i++) {
        var ct = t + 0.04 + i * 0.045;
        var cp = pan + (i - 1.5) * 0.25;
        if (cp < -1) cp = -1;
        if (cp > 1) cp = 1;
        noise(ct, 0.06, 0.16, 'bandpass', 3200 + i * 650, 1400, 1.8, null, cp, 0.50);
      }
      tone('sine', penta(13 + Math.floor(Math.random() * 4)), t + 0.06, 0.26, 0.11, 0, null, pan, 0.60);
    });
  }

  // ==================== 아이템 · UI 효과음 ====================

  // 하늘 아이템 등장 "링": C 5음계 맑은 벨
  function itemSpawn(grade) {
    run(function (t) {
      if (grade === 'gold') {
        bell(1318.51, t, 0.26, 0.22, -0.3, 0.48);
        bell(1567.98, t + 0.065, 0.30, 0.23, 0, 0.50);
        bell(2093.00, t + 0.13, 0.40, 0.24, 0.3, 0.55);
      } else if (grade === 'rare') {
        bell(1174.66, t, 0.26, 0.22, -0.2, 0.46);
        bell(1760.00, t + 0.08, 0.34, 0.23, 0.2, 0.50);
      } else {
        bell(1318.51, t, 0.28, 0.21, 0, 0.42);
        tone('sine', 1567.98, t + 0.07, 0.20, 0.11, 0, null, 0.2, 0.45);
      }
    });
  }

  // 하늘 아이템 직접 터치 "팡!": 팝 노이즈 + 빠른 상승 블립
  function itemTouch() {
    run(function (t) {
      tone('sine', 196.00, t, 0.07, 0.30, 68, null, 0, 0.14);
      noise(t, 0.038, 0.32, 'bandpass', 1500, 3800, 1.3, null, 0, 0.18);
      tone('sine', 329.63, t, 0.055, 0.34, 880.00, null, -0.15, 0.22);
      tone('triangle', 659.25, t + 0.012, 0.095, 0.30, 1567.98, null, 0.15, 0.26);
      tone('sine', 1567.98, t + 0.075, 0.09, 0.18, 1760.00, null, 0, 0.32);
    });
  }

  // 아이템이 슬롯으로 날아가는 "휘익": 0.28초 상승 스윕
  function itemFly() {
    run(function (t) {
      tone('sine', 440.00, t, 0.28, 0.22, 1567.98, null, -0.25, 0.28);
      tone('triangle', 659.25, t + 0.02, 0.24, 0.11, 2093.00, null, 0.25, 0.30);
      noise(t, 0.25, 0.08, 'bandpass', 900, 2800, 1.4, null, 0, 0.18);
    });
  }

  // 슬롯 도착 아르페지오: C 5음계 화음
  function itemGet(grade) {
    run(function (t) {
      if (grade === 'gold') {
        bell(1046.50, t, 0.24, 0.22, -0.3, 0.48);
        bell(1318.51, t + 0.06, 0.28, 0.24, 0, 0.50);
        bell(1567.98, t + 0.12, 0.36, 0.25, 0.3, 0.54);
      } else if (grade === 'rare') {
        tone('triangle', 880.00, t, 0.18, 0.22, 0, null, -0.2, 0.34);
        tone('triangle', 1318.51, t + 0.065, 0.22, 0.24, 0, null, 0.1, 0.38);
        bell(1567.98, t + 0.13, 0.34, 0.22, 0.3, 0.48);
      } else {
        tone('triangle', 880.00, t, 0.14, 0.22, 0, null, -0.15, 0.30);
        tone('sine', 1318.51, t + 0.07, 0.26, 0.24, 0, null, 0.15, 0.36);
        tone('triangle', 1318.51, t + 0.07, 0.18, 0.13, 0, null, 0.15, 0.32);
      }
    });
  }

  // 아이템 발동·소모: 또렷한 C 5음계 2음 차임
  function itemUse() {
    run(function (t) {
      tone('sine', 880.00, t, 0.12, 0.22, 1046.50, null, -0.15, 0.32);
      bell(1318.51, t + 0.055, 0.26, 0.22, 0.15, 0.44);
    });
  }

  // 황금 스타 획득: C 5음계 상승 아르페지오 + 금속 벨 팡파르
  function golden() {
    run(function (t) {
      var notes = [1046.50, 1318.51, 1567.98, 2093.00];
      for (var i = 0; i < notes.length; i++) {
        var p = -0.4 + i * 0.26;
        tone('triangle', notes[i], t + i * 0.055, 0.26, 0.20, 0, null, p, 0.44);
        bell(notes[i], t + i * 0.055, 0.36, 0.18, p, 0.54);
      }
      bell(3135.96, t + 0.22, 0.44, 0.16, 0, 0.62);
    });
  }

  // 버튼·모달 탭: 깔끔하고 탄력 있는 나무·마림바 UI 클릭
  function uiClick() {
    run(function (t) {
      tone('sine', 783.99, t, 0.036, 0.20, 523.25, null, 0, 0.16);
      tone('triangle', 1567.98, t, 0.020, 0.09, 1046.50, null, 0, 0.18);
      noise(t, 0.014, 0.08, 'bandpass', 2800, 1600, 1.3, null, 0, 0.10);
    });
  }

  // ==================== 배경 이벤트 은은한 액센트 (0.05~0.12) ====================

  // 배경 풍선: 가볍고 은은한 상승 팝 블립
  function balloon() {
    run(function (t) {
      tone('sine', 329.63, t, 0.13, 0.08, 523.25, null, -0.3, 0.26);
      noise(t, 0.04, 0.05, 'bandpass', 1200, 1800, 1.5, null, -0.3, 0.20);
    });
  }

  // 배경 비행기: 멀리 지나가는 부드러운 바람 스침
  function plane() {
    run(function (t) {
      noise(t, 0.38, 0.09, 'bandpass', 520, 980, 1.8, null, 0.35, 0.30);
      tone('sine', 196.00, t, 0.36, 0.05, 164.81, null, 0.35, 0.26);
    });
  }

  // 배경 별똥별: 반짝이며 하강하는 은은한 유성음
  function shootingStar() {
    run(function (t) {
      tone('sine', 2637.02, t, 0.24, 0.09, 1046.50, null, -0.4, 0.55);
      tone('triangle', 3135.96, t + 0.03, 0.12, 0.06, 2093.00, null, 0.2, 0.55);
      tone('sine', 2349.32, t + 0.11, 0.14, 0.05, 0, null, 0.5, 0.55);
    });
  }

  // 배경 UFO: 낮은 신비로운 워블 사운드
  function ufo() {
    run(function (t) {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      var stopAt = t + 0.54;
      claimVoice(t, stopAt, function (now) {
        try { g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(0.0001, now); o.stop(now + 0.01); } catch (e) {}
      });
      o.type = 'sine';
      o.frequency.setValueAtTime(261.63, t);
      o.frequency.exponentialRampToValueAtTime(329.63, t + 0.22);
      o.frequency.exponentialRampToValueAtTime(220.00, t + 0.48);
      startLfo(6.5, 24, o.frequency, t, stopAt);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.09, t + 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.50);
      o.connect(g);
      routeOut(g, master, 0.25, 0.40);
      o.start(t); o.stop(stopAt);
    });
  }

  // ==================== M1 여행 모드 효과음 ====================

  // 돌풍 예고: 짧은 휘파람 소리 + 옅은 바람 스침
  function gustWarn() {
    run(function (t) {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      var stopAt = t + 0.35;
      claimVoice(t, stopAt, function (now) {
        try { g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(0.0001, now); o.stop(now + 0.01); } catch (e) {}
      });
      o.type = 'sine';
      o.frequency.setValueAtTime(783.99, t);
      o.frequency.exponentialRampToValueAtTime(1174.66, t + 0.14);
      o.frequency.exponentialRampToValueAtTime(880.00, t + 0.30);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      o.connect(g);
      routeOut(g, master, -0.35, 0.32);
      o.start(t); o.stop(stopAt);
      noise(t, 0.28, 0.11, 'bandpass', 1200, 2200, 2.2, null, -0.25, 0.24);
    });
  }

  // 돌풍 발동: 강한 바람이 밀고 지나가는 소리
  function gustBlow() {
    run(function (t) {
      noise(t, 0.42, 0.24, 'bandpass', 420, 1250, 1.1, null, 0.35, 0.26);
      noise(t + 0.08, 0.34, 0.16, 'lowpass', 760, 260, 0.9, null, -0.25, 0.22);
      tone('sine', 164.81, t, 0.32, 0.12, 98.00, null, 0, 0.20);
    });
  }

  // 고양이 이동: 짧고 귀여운 야옹 소리
  function meow() {
    run(function (t) {
      var o = ctx.createOscillator();
      var o2 = ctx.createOscillator();
      var g = ctx.createGain();
      var stopAt = t + 0.31;
      claimVoice(t, stopAt, function (now) {
        try { g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(0.0001, now); o.stop(now + 0.01); o2.stop(now + 0.01); } catch (e) {}
      });
      o.type = 'triangle';
      o2.type = 'sine';
      o.frequency.setValueAtTime(587.33, t);
      o.frequency.exponentialRampToValueAtTime(880.00, t + 0.09);
      o.frequency.exponentialRampToValueAtTime(523.25, t + 0.26);
      o2.frequency.setValueAtTime(1174.66, t);
      o2.frequency.exponentialRampToValueAtTime(1760.00, t + 0.09);
      o2.frequency.exponentialRampToValueAtTime(1046.50, t + 0.26);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.035);
      g.gain.exponentialRampToValueAtTime(0.11, t + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      o.connect(g); o2.connect(g);
      routeOut(g, master, 0.25, 0.28);
      o.start(t); o2.start(t); o.stop(stopAt); o2.stop(stopAt);
    });
  }

  // 짐 분실: 떨어져 부딪히는 하강음
  function parcelLost() {
    run(function (t) {
      tone('triangle', 440.00, t, 0.16, 0.24, 220.00, null, 0, 0.20);
      tone('sine', 196.00, t + 0.11, 0.18, 0.26, 78, null, 0, 0.20);
      noise(t + 0.10, 0.10, 0.16, 'lowpass', 900, 240, 0.9, null, 0, 0.16);
    });
  }

  // 짐 배달 완료: 경쾌한 C 5음계 3음 상승 차임
  function parcelDone() {
    run(function (t) {
      tone('triangle', 783.99, t, 0.14, 0.22, 0, null, -0.25, 0.34);
      tone('triangle', 1046.50, t + 0.065, 0.16, 0.23, 0, null, 0, 0.38);
      bell(1318.51, t + 0.13, 0.34, 0.24, 0.25, 0.48);
    });
  }

  // 클리어 왕관 찍힘 (n: 1, 2, 3): C6 → E6 → G6+C7 풍성한 종소리
  function star(n) {
    run(function (t) {
      var idx = n >= 3 ? 2 : (n === 2 ? 1 : 0);
      var base = idx === 0 ? 1046.50 : (idx === 1 ? 1318.51 : 1567.98);
      var pan = idx === 0 ? -0.35 : (idx === 1 ? 0 : 0.35);
      bell(base, t, 0.38, 0.25, pan, 0.50);
      tone('triangle', penta(10 + idx + 2), t + 0.045, 0.26, 0.17, 0, null, pan * 0.5, 0.46);
      if (idx === 2) {
        bell(2093.00, t + 0.08, 0.52, 0.24, -0.2, 0.62);
        bell(2637.02, t + 0.13, 0.48, 0.16, 0.25, 0.62);
      }
    });
  }

  // 황금 시간 시작: C 5음계 찬란한 상승 화음
  function goldenOn() {
    run(function (t) {
      var notes = [523.25, 659.25, 783.99, 1046.50, 1318.51, 1567.98];
      for (var i = 0; i < notes.length; i++) {
        var pan = -0.45 + (i / (notes.length - 1)) * 0.9;
        tone('triangle', notes[i], t + i * 0.05, 0.30, 0.20, 0, null, pan, 0.46);
        if (i >= 2) bell(notes[i], t + i * 0.05, 0.40, 0.17, pan, 0.56);
      }
    });
  }

  // 황금 시간 종료: 부드러운 C 5음계 하강
  function goldenOff() {
    run(function (t) {
      tone('triangle', 880.00, t, 0.16, 0.16, 783.99, null, 0.2, 0.36);
      tone('sine', 659.25, t + 0.09, 0.26, 0.14, 523.25, null, -0.2, 0.40);
    });
  }

  // ==================== M1b 무한 쌓기 효과음 (안개 · 구간 통과 · 쉼터) ====================

  // 안개 예고: 양옆에서 스며드는 옅은 바람 소리
  function fogWarn() {
    run(function (t) {
      noise(t, 0.38, 0.10, 'bandpass', 360, 620, 1.4, null, -0.3, 0.32);
      tone('sine', 329.63, t + 0.04, 0.28, 0.06, 293.66, null, 0.3, 0.34);
    });
  }

  // 안개 발동: 묵직하게 내려앉는 안개 소리
  function fogOn() {
    run(function (t) {
      noise(t, 0.46, 0.15, 'lowpass', 520, 220, 0.9, null, 0, 0.34);
      tone('sine', 261.63, t, 0.38, 0.09, 196.00, null, 0, 0.34);
    });
  }

  // 안개 걷힘: 가볍게 열리는 바람 소리
  function fogOff() {
    run(function (t) {
      noise(t, 0.26, 0.10, 'bandpass', 480, 1280, 1.3, null, 0, 0.28);
      tone('triangle', 440.00, t + 0.02, 0.20, 0.08, 587.33, null, 0.2, 0.34);
    });
  }

  // 구간 통과: 경쾌한 C 5음계 상승 차임 + 스테레오 종소리 + 반짝임
  function zoneClear() {
    run(function (t) {
      var notes = [523.25, 659.25, 783.99, 1046.50];
      for (var i = 0; i < notes.length; i++) {
        var pan = -0.4 + i * 0.26;
        tone('triangle', notes[i], t + i * 0.055, 0.22, 0.21, 0, null, pan, 0.42);
      }
      bell(1046.50, t + 0.17, 0.44, 0.22, -0.25, 0.56);
      bell(1567.98, t + 0.21, 0.48, 0.20, 0.25, 0.58);
      tone('sine', 2093.00, t + 0.25, 0.26, 0.12, 0, null, 0, 0.60);
    });
  }

  // 쉼터(판 넓어짐): 따뜻한 C 5음계 2음 상승 차임
  function rest() {
    run(function (t) {
      tone('triangle', 587.33, t, 0.18, 0.20, 0, null, -0.2, 0.36);
      bell(880.00, t + 0.07, 0.34, 0.21, 0.2, 0.48);
      tone('sine', 1318.51, t + 0.12, 0.24, 0.10, 0, null, 0, 0.50);
    });
  }

  // 크기 회복: C 장조 5음계로 올라가는 넉넉한 화음 (0.6초)
  function refill() {
    run(function (t) {
      var idx = [5, 6, 7, 8, 10]; // C5 D5 E5 G5 C6
      tone('sine', 261.63, t, 0.56, 0.22, 0, null, 0, 0.38);
      for (var i = 0; i < idx.length; i++) {
        var f = penta(idx[i]);
        var at = t + i * 0.055;
        var pan = -0.4 + i * 0.2;
        tone('triangle', f, at, 0.34 - i * 0.02, 0.20, 0, null, pan, 0.44);
        if (i >= 2) bell(f, at, 0.36, 0.16, pan, 0.52);
      }
      bell(1046.50, t + 0.22, 0.38, 0.21, -0.25, 0.56);
      bell(1318.51, t + 0.25, 0.36, 0.19, 0.25, 0.56);
      bell(1567.98, t + 0.28, 0.34, 0.17, 0, 0.60);
    });
  }

  // ==================== M1c 대포 효과음 (심지 · 발사 · 명중) ====================

  // 대포 조준(심지 타는 소리): 치지직 불꽃 + 고역 크래클
  function cannonAim() {
    run(function (t) {
      noise(t, 0.34, 0.13, 'highpass', 3200, 1800, 1.2, null, -0.2, 0.20);
      noise(t + 0.06, 0.07, 0.16, 'bandpass', 4200, 2600, 2.0, null, 0.25, 0.22);
      noise(t + 0.18, 0.08, 0.14, 'bandpass', 3600, 2100, 1.8, null, -0.15, 0.22);
      tone('triangle', 523.25, t, 0.11, 0.07, 659.25, null, 0, 0.22);
    });
  }

  // 대포 발사: 가슴을 치는 포성 "쿠웅!" + 폭발음 + 멀어지는 메아리
  function cannonShot() {
    run(function (t) {
      tone('sine', 190, t, 0.46, 0.62, 30, null, 0, 0.30);
      tone('triangle', 92, t, 0.34, 0.36, 28, null, 0, 0.28);
      tone('square', 130, t, 0.09, 0.12, 48, null, 0, 0.20);
      noise(t, 0.40, 0.46, 'lowpass', 2200, 130, 0.9, null, 0, 0.42);
      noise(t, 0.07, 0.36, 'bandpass', 2300, 700, 1.0, null, 0.15, 0.26);
      noise(t + 0.17, 0.42, 0.13, 'lowpass', 520, 90, 0.8, null, -0.3, 0.60);
    });
  }

  // 대포 명중: 쾅 하는 폭발 + 나무가 쪼개지는 소리 + 떨어지는 조각
  function cannonHit(big) {
    run(function (t) {
      var k = big ? 1.25 : 1;
      tone('sine', 240, t, 0.30, 0.46 * k, 38, null, 0, 0.26);
      noise(t, 0.26, 0.40 * k, 'lowpass', 3000, 260, 0.9, null, 0, 0.34);
      noise(t, 0.06, 0.34, 'bandpass', 2600, 900, 1.4, null, -0.22, 0.28);
      noise(t + 0.045, 0.05, 0.26, 'bandpass', 1700, 800, 2.2, null, 0.24, 0.26);
      for (var i = 0; i < (big ? 6 : 4); i++) {
        noise(t + 0.14 + i * 0.065, 0.035, 0.15 - i * 0.018, 'bandpass', 1500 + (i % 2) * 700, 900, 3.2, null, i % 2 ? 0.4 : -0.4, 0.3);
      }
      if (big) tone('sawtooth', 110, t, 0.5, 0.10, 41, null, 0, 0.4);
    });
  }

  // ==================== M2 보호막 · 특수블록 · 랜드마크 ====================

  // 대포가 올라옴: 덜컹덜컹 바퀴
  function cannonIn() {
    run(function (t) {
      for (var i = 0; i < 4; i++) {
        noise(t + i * 0.09, 0.05, 0.17, 'lowpass', 700, 240, 1.4, null, i % 2 ? 0.2 : -0.2, 0.2);
        tone('triangle', i % 2 ? 98 : 116.54, t + i * 0.09, 0.07, 0.14, 82, null, 0, 0.2);
      }
    });
  }

  // 포탄 튕김: 팅!
  function deflect() {
    run(function (t) {
      bell(1567.98, t, 0.55, 0.26, 0, 0.6);
      bell(2349.32, t + 0.012, 0.4, 0.16, 0.25, 0.6);
      noise(t, 0.05, 0.20, 'highpass', 4200, 2600, 1.2, null, 0, 0.3);
      tone('sine', 700, t + 0.04, 0.26, 0.12, 1500, null, -0.4, 0.4);
    });
  }

  // 보호막을 두름: 둥글게 부풀어 오르는 소리
  function shieldOn() {
    run(function (t) {
      tone('sine', 220, t, 0.42, 0.24, 880, null, 0, 0.5);
      tone('sine', 330, t + 0.05, 0.40, 0.14, 1320, null, 0.3, 0.5);
      bell(1760, t + 0.30, 0.6, 0.15, -0.2, 0.6);
    });
  }

  // 보호막이 막아 냄: 유리 방울
  function shieldBlock() {
    run(function (t) {
      tone('sine', 880, t, 0.16, 0.26, 1240, null, 0, 0.45);
      bell(1318.51, t + 0.02, 0.35, 0.18, -0.3, 0.55);
      bell(1975.53, t + 0.07, 0.35, 0.14, 0.3, 0.55);
      noise(t, 0.06, 0.10, 'bandpass', 3600, 5200, 2, null, 0, 0.4);
    });
  }

  // 특수블록 등장: 종류마다 다른 짧은 신호
  var SP_TUNE = {
    regen: [523.25, 659.25, 783.99, 1046.50],
    magnet: [392.00, 587.33, 392.00, 587.33],
    steel: [293.66, 440.00, 587.33, 440.00],
    lucky: [783.99, 987.77, 1174.66, 1567.98]
  };
  function special(id) {
    var n = SP_TUNE[id];
    if (!n) return;
    run(function (t) {
      for (var i = 0; i < 4; i++) {
        if (id === 'steel') tone('square', n[i], t + i * 0.07, 0.12, 0.07, 0, null, 0, 0.4);
        bell(n[i], t + i * 0.07, 0.34, 0.20, i % 2 ? 0.3 : -0.3, 0.5);
      }
    });
  }

  // 재생: 물을 머금고 자라나는 상승음
  function regen() {
    run(function (t) {
      tone('sine', 261.63, t, 0.5, 0.20, 1046.50, null, 0, 0.5);
      for (var i = 0; i < 5; i++) xylo([523.25, 659.25, 783.99, 1046.50, 1318.51][i], t + 0.08 + i * 0.06, 0.24, 0.18, -0.4 + i * 0.2, 0.5);
    });
  }

  // 자석: 윙 하고 당겨 철컥
  function magPull(ok) {
    run(function (t) {
      if (!ok) {
        tone('triangle', 330, t, 0.22, 0.16, 150, null, 0, 0.3);
        return;
      }
      tone('sawtooth', 110, t, 0.17, 0.10, 520, null, 0, 0.3);
      tone('sine', 220, t, 0.17, 0.20, 900, null, 0, 0.3);
      noise(t + 0.16, 0.04, 0.32, 'bandpass', 2600, 1500, 2.4, null, 0, 0.3);
      bell(1174.66, t + 0.17, 0.3, 0.17, 0, 0.45);
    });
  }

  // 강철: 묵직한 쇳소리
  function steelLand() {
    run(function (t) {
      tone('sine', 130.81, t, 0.22, 0.38, 62, null, 0, 0.3);
      bell(622.25, t, 0.6, 0.24, -0.2, 0.55);
      bell(932.33, t + 0.01, 0.5, 0.16, 0.2, 0.55);
      noise(t, 0.04, 0.24, 'highpass', 3000, 2000, 1.2, null, 0, 0.3);
    });
  }

  // 큰 연의 얄미운 웃음
  function kiteGiggle() {
    run(function (t) {
      var f = [659.25, 587.33, 659.25, 554.37];
      for (var i = 0; i < 4; i++) tone('triangle', f[i], t + i * 0.085, 0.07, 0.13, f[i] * 1.22, null, -0.2 + i * 0.13, 0.35);
    });
  }

  // 랜드마크를 넘음: 북소리와 팡파르
  function landmark() {
    run(function (t) {
      var n = [392.00, 523.25, 659.25, 783.99, 659.25, 1046.50];
      var at = [0, 0.13, 0.26, 0.39, 0.56, 0.70];
      for (var i = 0; i < n.length; i++) {
        var last = i === n.length - 1;
        var d = last ? 1.1 : 0.17;
        tone('sawtooth', n[i], t + at[i], d, 0.09, 0, null, -0.3, 0.45);
        tone('triangle', n[i], t + at[i], d, 0.20, 0, null, 0.1, 0.45);
        tone('triangle', n[i] * 1.26, t + at[i], d, 0.12, 0, null, 0.3, 0.45);
        tone('sine', n[i] / 2, t + at[i], d, 0.18, 0, null, 0, 0.3);
      }
      for (var j = 0; j < 3; j++) {
        tone('sine', 120, t + j * 0.35, 0.24, 0.34, 48, null, 0, 0.3);
        noise(t + j * 0.35, 0.10, 0.14, 'lowpass', 900, 220, 1, null, 0, 0.3);
      }
      for (var b = 0; b < 5; b++) bell([1567.98, 2093.00, 2637.02, 3135.96, 2093.00][b], t + 0.78 + b * 0.09, 0.8, 0.13, -0.5 + b * 0.25, 0.7);
    });
  }

  // ==================== M1f 새 장애물 · 아이템 · 보상 ====================

  // 얼음이 녹기 시작함: 맑은 물방울 세 방울
  function iceMelt() {
    run(function (t) {
      for (var i = 0; i < 3; i++) {
        tone('sine', 1180 - i * 190, t + i * 0.075, 0.11, 0.13, 620 - i * 90, null, -0.3 + i * 0.3, 0.5);
      }
      noise(t, 0.12, 0.07, 'highpass', 5200, 3600, 1.4, null, 0, 0.3);
    });
  }

  // 도깨비 예고: 간질간질한 낮은 웃음
  function goblinWarn() {
    run(function (t) {
      var f = [392.00, 329.63, 392.00];
      for (var i = 0; i < 3; i++) tone('triangle', f[i], t + i * 0.07, 0.08, 0.14, f[i] * 1.18, null, 0.25 - i * 0.25, 0.3);
    });
  }

  // 도깨비 바꿔치기: 뿅!
  function goblinSwap() {
    run(function (t) {
      tone('sine', 300, t, 0.16, 0.26, 1500, null, -0.4, 0.4);
      tone('triangle', 1500, t + 0.05, 0.14, 0.13, 520, null, 0.4, 0.4);
      noise(t, 0.14, 0.14, 'bandpass', 1500, 3600, 1.6, null, 0, 0.35);
    });
  }

  // 멈춤 시계: 똑딱, 그리고 길게 가라앉는 종
  function timeStop() {
    run(function (t) {
      noise(t, 0.03, 0.22, 'bandpass', 2600, 2200, 4, null, -0.3, 0.3);
      noise(t + 0.13, 0.03, 0.20, 'bandpass', 1900, 1600, 4, null, 0.3, 0.3);
      bell(783.99, t + 0.25, 0.9, 0.22, 0, 0.7);
      tone('sine', 523.25, t + 0.25, 0.8, 0.13, 261.63, null, 0, 0.6);
    });
  }

  // 목공 풀: 찰싹 붙는 소리
  function glue() {
    run(function (t) {
      tone('sine', 240, t, 0.09, 0.30, 480, null, 0, 0.2);
      noise(t, 0.05, 0.20, 'lowpass', 1200, 420, 1, null, 0, 0.15);
      xylo(1046.50, t + 0.07, 0.24, 0.20, 0.2, 0.45);
      xylo(1318.51, t + 0.13, 0.26, 0.18, -0.2, 0.45);
    });
  }

  // 불꽃 장작: 화르륵
  function combo3() {
    run(function (t) {
      noise(t, 0.42, 0.22, 'lowpass', 420, 2600, 0.9, null, 0, 0.3);
      tone('sawtooth', 146.83, t, 0.34, 0.07, 440, null, 0, 0.3);
      bell(1174.66, t + 0.24, 0.4, 0.16, 0, 0.5);
    });
  }

  // ==================== M4 번개 · 소행성 · 폭탄 · 5단 블록 · 구급상자 ====================

  // 번개: 찢어지는 파열음 + 우르릉 + 멈춰 있는 동안 지직거리는 전기
  function bolt(sec) {
    run(function (t) {
      var d = Math.max(0.4, Math.min(2, sec || 1));
      noise(t, 0.07, 0.62, 'highpass', 5200, 1800, 0.8, null, 0, 0.35);
      noise(t + 0.03, 0.16, 0.44, 'bandpass', 3400, 600, 0.9, null, 0.15, 0.4);
      tone('sawtooth', 1400, t, 0.10, 0.20, 90, null, 0, 0.3);
      tone('sine', 96, t + 0.05, 0.75, 0.50, 30, null, 0, 0.5);
      noise(t + 0.08, 0.80, 0.30, 'lowpass', 700, 70, 0.8, null, -0.2, 0.6);
      tone('square', 120, t + 0.10, d - 0.1, 0.045, 116, null, 0, 0.1);
      for (var i = 0; i < Math.floor(d / 0.13); i++) {
        noise(t + 0.14 + i * 0.13 + Math.random() * 0.05, 0.035, 0.11 + Math.random() * 0.08, 'bandpass', 3200 + Math.random() * 2200, 1600, 2.4, null, i % 2 ? 0.35 : -0.35, 0.15);
      }
    });
  }

  // 감전 풀림: 픽 하고 풀려나는 소리
  function boltEnd() {
    run(function (t) {
      tone('triangle', 330, t, 0.10, 0.20, 880, null, 0, 0.2);
      noise(t, 0.05, 0.14, 'highpass', 4200, 2400, 1, null, 0, 0.15);
    });
  }

  // 소행성이 날아옴: 점점 커지며 내려오는 휘이잉. side 쪽에서 가운데로
  function asteroidIn(side, sec) {
    run(function (t) {
      var d = Math.max(0.25, Math.min(0.8, sec || 0.6));
      var p = side < 0 ? -0.6 : 0.6;
      noise(t, d, 0.30, 'bandpass', 2600, 420, 1.2, null, p, 0.4);
      tone('sawtooth', 620, t, d, 0.075, 130, null, p, 0.35);
      tone('sine', 940, t, d, 0.10, 170, null, p * 0.5, 0.35);
    });
  }

  // 소행성 충돌: 묵직한 쿵 + 돌 부서지는 소리 + 탑이 삐걱
  function asteroidHit(side) {
    run(function (t) {
      var p = side < 0 ? -0.3 : 0.3;
      tone('sine', 150, t, 0.62, 0.68, 26, null, 0, 0.35);
      tone('triangle', 74, t, 0.44, 0.36, 24, null, p, 0.3);
      noise(t, 0.34, 0.50, 'lowpass', 1900, 110, 0.9, null, p, 0.42);
      for (var i = 0; i < 6; i++) noise(t + 0.10 + i * 0.055, 0.045, 0.20 - i * 0.024, 'bandpass', 900 + (i % 3) * 420, 480, 2.6, null, i % 2 ? 0.45 : -0.45, 0.3);
      tone('sawtooth', 210, t + 0.30, 0.30, 0.06, 132, null, -p, 0.35);
      tone('sawtooth', 150, t + 0.62, 0.34, 0.05, 224, null, p, 0.35);
    });
  }

  // 소행성을 피함: 스쳐 지나가는 바람과 밝은 두 음
  function asteroidMiss(side) {
    run(function (t) {
      noise(t, 0.34, 0.24, 'bandpass', 900, 3200, 1.1, null, side < 0 ? 0.5 : -0.5, 0.35);
      bell(1174.66, t + 0.10, 0.26, 0.18, -0.2, 0.45);
      bell(1567.98, t + 0.18, 0.34, 0.20, 0.2, 0.5);
    });
  }

  // 폭탄이 나타남: 심지 타는 치지직(다른 아이템의 종소리와 뚜렷이 다르다)
  function bombFuse() {
    run(function (t) {
      noise(t, 0.55, 0.10, 'highpass', 5200, 6800, 1.6, null, 0.1, 0.12);
      tone('square', 196, t, 0.09, 0.09, 185, null, 0, 0.15);
      tone('square', 185, t + 0.16, 0.12, 0.09, 164, null, 0, 0.15);
    });
  }

  // 폭탄이 터짐
  function bombHit() {
    run(function (t) {
      tone('sine', 210, t, 0.55, 0.70, 28, null, 0, 0.32);
      tone('square', 98, t, 0.16, 0.18, 40, null, 0, 0.2);
      noise(t, 0.46, 0.56, 'lowpass', 3600, 130, 0.9, null, 0, 0.45);
      noise(t, 0.08, 0.42, 'highpass', 3000, 1200, 0.9, null, 0.1, 0.25);
      for (var i = 0; i < 5; i++) noise(t + 0.16 + i * 0.07, 0.04, 0.17 - i * 0.025, 'bandpass', 1500 + (i % 2) * 700, 800, 3, null, i % 2 ? 0.4 : -0.4, 0.3);
    });
  }

  // 구급상자: 따뜻하게 차오르는 세 음
  function medic() {
    run(function (t) {
      var n = [523.25, 659.25, 987.77];
      for (var i = 0; i < 3; i++) {
        tone('sine', n[i], t + i * 0.075, 0.34, 0.20, n[i] * 1.01, null, -0.2 + i * 0.2, 0.5);
        bell(n[i] * 2, t + i * 0.075, 0.34, 0.12, 0.2 - i * 0.2, 0.55);
      }
    });
  }

  // 5단 블록 등장: 착착착착착 포개지는 나무
  function stackReady() {
    run(function (t) {
      var n = [261.63, 329.63, 392.00, 523.25, 659.25];
      for (var i = 0; i < 5; i++) {
        xylo(n[i], t + i * 0.055, 0.18, 0.20, -0.3 + i * 0.15, 0.3);
        noise(t + i * 0.055, 0.03, 0.16, 'bandpass', 900 + i * 180, 500, 1.6, null, 0, 0.15);
      }
    });
  }

  // 5단 블록 착지: 묵직한 쿵 다섯 번이 차곡차곡 올라간다
  function stackLand() {
    run(function (t) {
      var n = [392.00, 523.25, 659.25, 783.99, 1046.50];
      tone('sine', 130, t, 0.34, 0.46, 44, null, 0, 0.25);
      for (var i = 0; i < 5; i++) {
        tone('sine', 150 + i * 22, t + i * 0.045, 0.12, 0.30, 70, null, 0, 0.15);
        tone('triangle', n[i], t + 0.04 + i * 0.05, 0.30, 0.20, 0, null, -0.4 + i * 0.2, 0.42);
      }
      bell(2093.00, t + 0.32, 0.6, 0.18, 0, 0.6);
    });
  }

  // 큰 보너스 상자: 두 번 반짝이고 활짝 열리는 화음
  function bigBox() {
    run(function (t) {
      var n = [783.99, 1046.50, 1318.51, 1567.98, 2093.00, 2637.02];
      for (var i = 0; i < n.length; i++) bell(n[i], t + i * 0.055, 0.42, 0.18, -0.5 + i * 0.2, 0.6);
      tone('triangle', 523.25, t + 0.34, 0.5, 0.16, 0, null, -0.2, 0.5);
      tone('triangle', 783.99, t + 0.34, 0.5, 0.16, 0, null, 0.2, 0.5);
    });
  }

  // 새가 올려놓은 판 맞히기: 높이 솟는 화음
  function triple() {
    run(function (t) {
      tone('sine', 392.00, t, 0.30, 0.18, 1567.98, null, 0, 0.4);
      bell(1318.51, t + 0.12, 0.34, 0.20, -0.3, 0.5);
      bell(1567.98, t + 0.19, 0.36, 0.20, 0, 0.52);
      bell(2093.00, t + 0.26, 0.60, 0.22, 0.3, 0.6);
    });
  }

  // 이어 쌓기: 다시 일어서는 상승음
  function continueRun() {
    run(function (t) {
      var n = [392.00, 523.25, 659.25, 783.99, 1046.50];
      for (var i = 0; i < n.length; i++) {
        tone('triangle', n[i], t + i * 0.07, 0.26, 0.20, 0, null, -0.4 + i * 0.2, 0.42);
        tone('sine', n[i] / 2, t + i * 0.07, 0.24, 0.11, 0, null, 0, 0.3);
      }
      bell(1567.98, t + 0.36, 0.6, 0.18, 0, 0.6);
    });
  }

  // 스타 한 줌
  function coin() {
    run(function (t) {
      bell(1318.51, t, 0.14, 0.15, -0.2, 0.3);
      bell(1975.53, t + 0.06, 0.30, 0.16, 0.2, 0.4);
    });
  }

  // 상점에서 사기: 스타 + 뚝딱 + 완성 화음
  function buy() {
    run(function (t) {
      noise(t, 0.05, 0.28, 'bandpass', 900, 500, 1.6, null, -0.2, 0.2);
      noise(t + 0.13, 0.05, 0.30, 'bandpass', 1100, 600, 1.6, null, 0.2, 0.2);
      bell(1046.50, t + 0.28, 0.5, 0.20, -0.3, 0.5);
      bell(1318.51, t + 0.33, 0.5, 0.18, 0.3, 0.5);
      bell(1567.98, t + 0.38, 0.6, 0.18, 0, 0.55);
    });
  }

  // 스타가 모자람: 짧고 순한 두 음
  function nope() {
    run(function (t) {
      tone('triangle', 311.13, t, 0.10, 0.17, 0, null, 0, 0.15);
      tone('triangle', 246.94, t + 0.10, 0.16, 0.17, 0, null, 0, 0.15);
    });
  }

  // 출석 도장: 쿵 + 스타
  function stamp() {
    run(function (t) {
      tone('sine', 170, t, 0.14, 0.42, 60, null, 0, 0.2);
      noise(t, 0.05, 0.24, 'lowpass', 900, 260, 1, null, 0, 0.15);
      bell(1318.51, t + 0.14, 0.22, 0.17, -0.25, 0.45);
      bell(1760.00, t + 0.21, 0.24, 0.16, 0.25, 0.45);
      bell(2637.02, t + 0.28, 0.36, 0.13, 0, 0.5);
    });
  }

  // 보상 받음
  function reward() {
    run(function (t) {
      xylo(783.99, t, 0.2, 0.18, -0.3, 0.4);
      xylo(1046.50, t + 0.08, 0.2, 0.18, 0, 0.4);
      xylo(1567.98, t + 0.16, 0.36, 0.18, 0.3, 0.5);
    });
  }

  // 등급 상승: 짧은 팡파르
  function rankUp() {
    run(function (t) {
      var n = [523.25, 523.25, 783.99, 1046.50];
      var at = [0, 0.11, 0.20, 0.36];
      for (var i = 0; i < 4; i++) {
        var d = i === 3 ? 0.62 : 0.16;
        tone('sawtooth', n[i], t + at[i], d, 0.09, 0, null, -0.25, 0.4);
        tone('triangle', n[i] * 1.25, t + at[i], d, 0.14, 0, null, 0.25, 0.4);
        tone('sine', n[i] / 2, t + at[i], d, 0.16, 0, null, 0, 0.3);
      }
      bell(2093.00, t + 0.38, 0.8, 0.14, 0, 0.7);
    });
  }

  // ==================== 공개 API ====================
  return {
    init: init, context: context, output: output,
    resume: resume, setEnabled: setEnabled, isEnabled: isEnabled,
    setVibrateEnabled: setVibrateEnabled, vibrate: vibrate, stopLoops: stopLoops,
    wind: wind, fire: fire, storm: storm,
    tap: tap, cut: cut, perfect: perfect, nearMiss: nearMiss,
    milestone: milestone, stage: stage, fail: fail, gameover: gameover, record: record,
    burn: burn, contact: contact,
    itemSpawn: itemSpawn, itemTouch: itemTouch, itemFly: itemFly,
    itemGet: itemGet, itemUse: itemUse, golden: golden, uiClick: uiClick,
    balloon: balloon, plane: plane, shootingStar: shootingStar, ufo: ufo,
    gustWarn: gustWarn, gustBlow: gustBlow, meow: meow,
    parcelLost: parcelLost, parcelDone: parcelDone, star: star,
    goldenOn: goldenOn, goldenOff: goldenOff,
    fogWarn: fogWarn, fogOn: fogOn, fogOff: fogOff,
    zoneClear: zoneClear, rest: rest, refill: refill,
    cannonAim: cannonAim, cannonShot: cannonShot, cannonHit: cannonHit, cannonIn: cannonIn, deflect: deflect,
    shieldOn: shieldOn, shieldBlock: shieldBlock, special: special, regen: regen, magPull: magPull,
    steelLand: steelLand, kiteGiggle: kiteGiggle, landmark: landmark,
    bonusStart: bonusStart, bonusLand: bonusLand, bonusEnd: bonusEnd,
    birdCarry: birdCarry, birdRelease: birdRelease, fall: fall, highLand: highLand,
    sciIn: sciIn, sciOn: sciOn, sciOut: sciOut,
    confetti: confetti, firework: firework,
    iceMelt: iceMelt, goblinWarn: goblinWarn, goblinSwap: goblinSwap, timeStop: timeStop,
    glue: glue, combo3: combo3, continueRun: continueRun,
    bolt: bolt, boltEnd: boltEnd, asteroidIn: asteroidIn, asteroidHit: asteroidHit, asteroidMiss: asteroidMiss,
    bombFuse: bombFuse, bombHit: bombHit, medic: medic, stackReady: stackReady, stackLand: stackLand, bigBox: bigBox, triple: triple,
    coin: coin, buy: buy, nope: nope, stamp: stamp, reward: reward, rankUp: rankUp
  };
})();
