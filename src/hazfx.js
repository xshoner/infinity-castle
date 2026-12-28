/* 무한성 쌓기 — HBHazFx·HBCues (M4 장애물·아이템 연출 모듈, ES5)
 * 번개, 소행성, 폭탄, 5단 블록, 구급상자, 새 ×3의 그림과 소리를 한곳에서 다룬다.
 * 규칙·점수 계산은 하지 않는다. sim.state와 이벤트만 읽는다.
 * 새 장애물을 더할 때: HBCues에 소리·글을 한 줄, onEvent에 그림을 한 갈래 더하면 된다.
 */
var HBCues = (function () {
  'use strict';

  function secs(t) { return (t || 0) / 240; }

  // 이벤트 → {snd: 소리, buzz: 진동, fx: [글, 색, 먼저 보일지], log: 기록할지}
  return {
    bolt: {snd: function (A, ev) { A.bolt(secs(ev.dur)); }, buzz: [30, 20, 60], fx: function () { return ['찌릿! 멈췄어요', 'warn', true]; }, duck: true},
    boltEnd: {snd: function (A) { A.boltEnd(); }, buzz: 8},
    boltBlock: {snd: function (A) { A.deflect(); }, buzz: [8, 14, 8], fx: function (ev) { return [guardText(ev.by, '번개'), 'gold', true]; }},
    astroWarn: {snd: function (A, ev) { A.asteroidIn(ev.side, secs(ev.dur)); }},
    astroHit: {snd: function (A, ev) { A.asteroidHit(ev.side); }, buzz: [40, 30, 90], fx: function () { return ['쿵! 탑이 휘청여요', 'warn', true]; }, duck: true},
    astroBlock: {snd: function (A) { A.deflect(); }, buzz: [8, 14, 8], fx: function (ev) { return [guardText(ev.by, '소행성'), 'gold', true]; }},
    astroDodge: {snd: function (A, ev) { A.asteroidMiss(ev.side); }, buzz: 12, fx: function (ev) { return ['빨라서 피했다! +' + ev.points, 'gold', true]; }},
    quakeEnd: {},
    bombHit: {snd: function (A) { A.bombHit(); }, buzz: [50, 30, 110], fx: function (ev) { return ['펑! 판 ' + Math.round((ev.ratio || 0) * 100) + '% 깎임', 'warn', true]; }, duck: true},
    bombBlock: {snd: function (A) { A.deflect(); }, buzz: [8, 14, 8], fx: function (ev) { return [guardText(ev.by, '폭탄'), 'gold', true]; }},
    medic: {snd: function (A) { A.medic(); }, buzz: [10, 20, 10], fx: function (ev) { return ['회복! 판 +' + Math.round(ev.from > 0 ? (ev.w - ev.from) / ev.from * 100 : 0) + '%', 'gold', true]; }},
    stackReady: {snd: function (A) { A.stackReady(); }, buzz: [8, 10, 8, 10, 8]},
    stackLand: {snd: function (A) { A.stackLand(); }, buzz: [16, 20, 16, 20, 40], fx: function (ev) { return [ev.n + '층 한꺼번에! +' + ev.add, 'gold', true]; }},
    bigBox: {snd: function (A) { A.bigBox(); }, buzz: [14, 30, 14, 30, 40], fx: function () { return ['PERFECT 7번! 큰 상자를 잡아요', 'gold', true]; }}
  };

  function guardText(by, what) {
    var who = by === 'shield' ? '보호막이 ' : (by === 'steel' ? '강철이 ' : '황금 시간이 ');
    return who + what + (what === '번개' ? '를' : '을') + ' 막았어요';
  }
})();

var HBHazFx = (function () {
  'use strict';

  var ASTRO_SIZE = 104;
  var TAU = Math.PI * 2;

  // 씨앗마다 같은 0~1 값(번개 모양용)
  function hash(n) {
    var v = Math.sin(n * 91.7 + 4.1) * 24634.6345;
    return v - Math.floor(v);
  }

  function create(host) {
    var C = HBCore.CFG;
    var BLK_H = C.BLK_H;
    var stackEl = host.stackEl;
    var flyEl = host.flyEl;
    var bolts = [];
    var astro = null;           // 화면에 떠 있는 소행성 {mode, side, x, y, ...}
    var wobbleAt = 0;
    var wobbled = [];
    var stackShown = 0;
    var stackBand = -1;
    var shockT = 0;

    var astroEl = document.createElement('div');
    astroEl.className = 'astro';
    astroEl.style.display = 'none';
    var au = host.artUrl('hz_asteroid.png');
    if (au) astroEl.appendChild(host.mkImg(au));
    else astroEl.appendChild(host.mkSpan('astro-fb', '☄️'));
    if (stackEl) stackEl.appendChild(astroEl);

    // 5단 블록: 움직이는 판 위에 네 장을 더 얹어 한 덩어리로 보인다
    var pileEl = document.createElement('div');
    pileEl.className = 'fly-pile';
    pileEl.style.display = 'none';
    for (var pi = 0; pi < C.STACK_FLOORS - 1; pi++) pileEl.appendChild(host.mkSpan('pile-row', ''));
    pileEl.appendChild(host.mkSpan('pile-rope', ''));
    flyEl.insertBefore(pileEl, flyEl.firstChild);

    var shockEl = host.mkSpan('shock-bar', '');
    var shockFill = document.createElement('i');
    shockEl.appendChild(shockFill);
    shockEl.style.display = 'none';
    flyEl.appendChild(shockEl);

    function calm() { return host.isReducedMotion(); }

    function clearWobble() {
      for (var i = 0; i < wobbled.length; i++) wobbled[i].style.translate = '';
      wobbled.length = 0;
    }

    function reset() {
      bolts.length = 0;
      astro = null;
      astroEl.style.display = 'none';
      pileEl.style.display = 'none';
      shockEl.style.display = 'none';
      stackShown = 0;
      stackBand = -1;
      clearWobble();
    }

    /* ---------- 충돌 그림: 폭발 별과 튀는 조각 ---------- */
    function impact(x, y, size) {
      if (stackEl && !calm()) {
        var el = document.createElement('div');
        el.className = 'impact';
        el.style.left = x.toFixed(1) + 'px';
        el.style.top = y.toFixed(1) + 'px';
        el.style.setProperty('--sz', size + 'px');
        var u = host.artUrl('fx_impact.png');
        if (u) el.appendChild(host.mkImg(u));
        stackEl.appendChild(el);
        host.trackTransient(el, 460);
      }
      var cols = ['#8A6A4A', '#5E4632', '#C98A46', '#FFB23E', '#FFE27A'];
      for (var i = 0; i < 20; i++) {
        var a = Math.random() * TAU;
        var sp = 70 + Math.random() * 230;
        host.pushPart({
          x: x, y: y + host.camY(), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 90, g: 640,
          ttl: 0.5 + Math.random() * 0.4, life: 1, s: 4 + Math.random() * 7, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 16,
          c: cols[i % cols.length], shape: i % 3 === 0 ? 'wood' : 'square', sq: true
        });
      }
    }

    function sparks(x, y, w) {
      var cols = ['#FFFFFF', '#FFF27A', '#8FE6FF', '#5CC4FF'];
      for (var i = 0; i < 18; i++) {
        host.pushPart({
          x: x + Math.random() * w, y: y + Math.random() * BLK_H,
          vx: (Math.random() - 0.5) * 260, vy: -60 - Math.random() * 190, g: 520,
          ttl: 0.3 + Math.random() * 0.3, life: 1, s: 3 + Math.random() * 5, rot: Math.random() * 6, vr: 12,
          c: cols[i % cols.length], shape: i % 2 ? 'star' : 'circle'
        });
      }
    }

    /* ---------- 소행성 자리: 화면 위쪽 모서리에서 탑 옆구리로 ---------- */
    function astroPath(state, side) {
      var w = state.topW || C.BASE_W;
      var edge = side < 0 ? state.topX : state.topX + w;
      var hitY = host.towerTopY(state.floors) + BLK_H * 1.6;
      return {x0: side < 0 ? -90 : host.W() + 90, y0: hitY - 340, x1: edge + side * 26, y1: hitY};
    }

    function putAstro(x, y, side, spin, alpha) {
      astroEl.style.display = '';
      astroEl.style.opacity = alpha === undefined ? '1' : alpha.toFixed(2);
      // 그림은 오른쪽 위로 꼬리를 끌며 왼쪽 아래로 간다. 왼쪽에서 올 때는 뒤집는다
      astroEl.style.transform = 'translate3d(' + (x - ASTRO_SIZE / 2).toFixed(1) + 'px,' + (y - ASTRO_SIZE / 2).toFixed(1) + 'px,0) scaleX(' + (side < 0 ? -1 : 1) + ') rotate(' + (spin || 0).toFixed(1) + 'deg)';
    }

    function trail(x, y, side) {
      if (calm()) return;
      host.pushPart({
        x: x + side * 24, y: y - 26 + host.camY(), vx: side * (30 + Math.random() * 50), vy: -30 - Math.random() * 50, g: -20, drag: 1.5,
        ttl: 0.3 + Math.random() * 0.25, life: 1, s: 7 + Math.random() * 9, rot: 0, vr: 0,
        c: Math.random() < 0.5 ? 'rgba(255,150,40,.85)' : 'rgba(255,214,90,.85)', shape: 'circle'
      });
    }

    function syncAstro(state, dt) {
      var a = state.astro;
      if (a && a.phase === 'fly') {
        var p = astroPath(state, a.side);
        var u = Math.max(0, Math.min(1, (state.tick - a.from) / Math.max(1, a.at - a.from)));
        var k = u * u * 0.35 + u * 0.65;
        var x = p.x0 + (p.x1 - p.x0) * k;
        var y = p.y0 + (p.y1 - p.y0) * k;
        astro = {mode: 'fly', side: a.side, x: x, y: y, vx: (p.x1 - p.x0) * 1.5, vy: (p.y1 - p.y0) * 1.5, t: 0};
        putAstro(x, y, a.side, 0);
        if (dt > 0) trail(x, y, a.side);
        return;
      }
      if (!astro) return;
      if (astro.mode === 'fly') {
        astro = null;
        astroEl.style.display = 'none';
        return;
      }
      // 빗나가거나 튕겨 나가는 소행성
      astro.t += dt;
      astro.vy += (astro.mode === 'bounce' ? 900 : 200) * dt;
      astro.x += astro.vx * dt;
      astro.y += astro.vy * dt;
      if (astro.t > 0.7) {
        astro = null;
        astroEl.style.display = 'none';
        return;
      }
      putAstro(astro.x, astro.y, astro.side, astro.mode === 'bounce' ? astro.t * 520 : 0, 1 - Math.max(0, astro.t - 0.45) / 0.25);
      if (astro.mode === 'miss' && dt > 0) trail(astro.x, astro.y, astro.side);
    }

    // 탑 아래쪽 판은 조금 늦게, 뿌리로 갈수록 덜 움직여 채찍처럼 휘청인다. 맨 위 판(놓을 자리)은 판정 그대로 둔다
    function syncWobble(state) {
      var q = state.quake;
      if (!q || calm()) {
        if (wobbled.length) clearWobble();
        return;
      }
      clearWobble();
      var els = host.blockEls();
      var top = els.length - 1;
      var env = Math.min(1, q.t / C.ASTRO_RAMP);
      for (var i = 1; i <= 18; i++) {
        var en = els[top - i];
        if (!en || !en.el) break;
        var at = Math.max(0, q.t - i * 9) / q.beat;
        var off = q.dir * q.amp * env * HBCore.sinTurn(at) * Math.max(0, 1 - i * 0.055) - (state.windCur || 0);
        en.el.style.translate = off.toFixed(1) + 'px 0';
        wobbled.push(en.el);
      }
    }

    function syncPile(state) {
      var fl = state.fly;
      var n = (fl && fl.stack > 1 && state.phase === 'fly') ? fl.stack : 0;
      if (n !== stackShown) {
        stackShown = n;
        pileEl.style.display = n ? '' : 'none';
      }
      if (!n || fl.band === stackBand) return;
      stackBand = fl.band;
      var p = host.palFor(fl);
      pileEl.style.setProperty('--a', p.a);
      pileEl.style.setProperty('--b', p.b);
      pileEl.style.setProperty('--c', p.c);
    }

    function syncShock(state) {
      var s = state.shock;
      shockEl.style.display = s ? '' : 'none';
      if (s) shockFill.style.transform = 'scaleX(' + Math.max(0, s.left / s.total).toFixed(3) + ')';
    }

    function sync(state, dt) {
      syncAstro(state, dt || 0);
      syncWobble(state);
      syncPile(state);
      syncShock(state);
      shockT += dt || 0;
      for (var i = bolts.length - 1; i >= 0; i--) {
        bolts[i].t += dt || 0;
        if (bolts[i].t > 0.42) bolts.splice(i, 1);
      }
    }

    /* ---------- 캔버스: 번개 줄기와 판에 감긴 전기 ---------- */
    function jag(ctx, x0, y0, x1, y1, n, amp, seed) {
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      for (var i = 1; i < n; i++) {
        var u = i / n;
        ctx.lineTo(x0 + (x1 - x0) * u + (hash(seed + i) - 0.5) * amp * 2, y0 + (y1 - y0) * u + (hash(seed + i + 50) - 0.5) * amp * 0.5);
      }
      ctx.lineTo(x1, y1);
    }

    function strokeBolt(ctx, w) {
      ctx.strokeStyle = 'rgba(110,196,255,.45)';
      ctx.lineWidth = w * 4.4;
      ctx.stroke();
      ctx.strokeStyle = '#FFD93A';
      ctx.lineWidth = w * 2.1;
      ctx.stroke();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = w;
      ctx.stroke();
    }

    function draw(ctx, state) {
      var i, b;
      if (!bolts.length && !state.shock) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (i = 0; i < bolts.length; i++) {
        b = bolts[i];
        var step = calm() ? 0 : Math.floor(b.t / 0.055);
        var seed = b.seed + step * 17;
        ctx.globalAlpha = Math.max(0, 1 - b.t / 0.42) * (step % 2 && !calm() ? 0.72 : 1);
        jag(ctx, b.x + (hash(b.seed) - 0.5) * 120, -20, b.x, b.y, 11, 26, seed);
        strokeBolt(ctx, 4.2);
        for (var k = 0; k < 2; k++) {
          var by = b.y * (0.35 + 0.3 * k);
          var dir = hash(seed + k) < 0.5 ? -1 : 1;
          jag(ctx, b.x + (hash(seed + k + 9) - 0.5) * 30, by, b.x + dir * (60 + 40 * hash(seed + k + 3)), by + 70, 5, 14, seed + 31 * (k + 1));
          strokeBolt(ctx, 1.8);
        }
      }
      var f = state.fly;
      if (state.shock && f) {
        var fx = f.x;
        var fy = host.flyY(state.floors) + host.camY();
        var beat = Math.floor(shockT / 0.06);
        for (i = 0; i < 4; i++) {
          var s0 = beat * 7 + i * 13;
          var ax = fx + hash(s0) * f.w;
          var ay = fy + (hash(s0 + 1) < 0.5 ? -5 : BLK_H + 5);
          ctx.globalAlpha = 0.95;
          jag(ctx, ax, ay, Math.max(fx - 8, Math.min(fx + f.w + 8, ax + (hash(s0 + 2) - 0.5) * 90)), fy + hash(s0 + 3) * BLK_H, 5, 9, s0);
          ctx.strokeStyle = i % 2 ? '#BFF2FF' : '#FFF27A';
          ctx.lineWidth = 2.4;
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    /* ---------- 이벤트 ---------- */
    function shrinkTop(state, cls) {
      var idx = state.blocks.length - 1;
      var blk = state.blocks[idx];
      if (blk) host.resizeTop(blk, idx, state.tick, cls);
      return idx;
    }

    // 처리했으면 true
    function onEvent(ev, state, nowT) {
      var t = ev.type;
      var y, idx;
      if (t === 'bolt') {
        y = host.flyY(state.floors) + host.camY();
        bolts.push({x: ev.x + ev.w / 2, y: y + 4, t: 0, seed: (state.tick % 997) + 1});
        shockT = 0;
        sparks(ev.x, y, ev.w);
        host.setShake(5, 0.2);
        host.flashEdge('bolt-edge', 380, nowT);
      } else if (t === 'boltEnd') {
        if (state.fly) sparks(state.fly.x, host.flyY(state.floors) + host.camY(), state.fly.w);
      } else if (t === 'boltBlock') {
        y = host.flyY(state.floors);
        bolts.push({x: ev.x + ev.w / 2, y: y + host.camY() - 8, t: 0.12, seed: (state.tick % 997) + 1});
        host.shieldSpark(ev.x, ev.w, y, ev.by);
        host.popNum(ev.x + ev.w + 22, y - 12, '팅!', 'good');
      } else if (t === 'astroWarn') {
        syncAstro(state, 0);
      } else if (t === 'astroHit') {
        var p = astroPath(state, ev.side);
        astro = null;
        astroEl.style.display = 'none';
        impact(p.x1 - ev.side * 10, p.y1, 150);
        host.setShake(8, 0.34);
        host.flashEdge('hit-edge', 420, nowT);
      } else if (t === 'astroBlock') {
        var q = astroPath(state, ev.side);
        astro = {mode: 'bounce', side: ev.side, x: q.x1, y: q.y1, vx: ev.side * 260, vy: -420, t: 0};
        host.shieldSpark(ev.x, ev.w, host.towerTopY(state.floors), ev.by);
        host.popNum(q.x1 + ev.side * 14, q.y1 - 40, '팅!', 'good');
        host.setShake(3, 0.12);
      } else if (t === 'astroDodge') {
        if (astro) astro = {mode: 'miss', side: ev.side, x: astro.x, y: astro.y, vx: -ev.side * 520, vy: 480, t: 0};
        host.popNum(ev.side < 0 ? 66 : host.W() - 66, host.towerTopY(state.floors) + 26, '피했다! +' + ev.points, 'good');
      } else if (t === 'quakeEnd') {
        clearWobble();
      } else if (t === 'bombHit') {
        idx = shrinkTop(state, 'cannon-hit-shake');
        y = host.topY(idx);
        host.boom(ev.x + ev.w / 2, y, true);
        impact(ev.x + ev.w / 2, y + BLK_H / 2, 130);
        host.popNum(Math.min(host.W() - 40, ev.x + ev.w + 34), y - 8, '−' + Math.round((ev.ratio || 0) * 100) + '%', 'bad big');
        host.setShake(8, 0.3);
        host.flashEdge('hit-edge', 420, nowT);
      } else if (t === 'bombBlock') {
        y = host.topY(Math.max(0, state.blocks.length - 1));
        host.shieldSpark(ev.x, ev.w, y, ev.by);
        host.popNum(ev.x + ev.w + 24, y - 8, '팅!', 'good');
      } else if (t === 'medic') {
        host.healTop(state, ev);
      } else if (t === 'stackReady') {
        if (state.fly) host.poof(state.fly.x + state.fly.w / 2, host.flyY(state.floors) + host.camY() - BLK_H * 2, ['#FFD24A', '#FF8A3D', '#FFFFFF']);
      } else if (t === 'stackLand') {
        host.landPile(ev, state);
      } else if (t === 'bigBox') {
        host.poof(host.W() / 2, 60, ['#C98BFF', '#FFE27A', '#FFFFFF']);
      } else {
        return false;
      }
      return true;
    }

    return {reset: reset, sync: sync, draw: draw, onEvent: onEvent, boomAt: impact};
  }

  return {create: create};
})();
