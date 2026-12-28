/* 무한성 쌓기 — HBHowto (튜토리얼: 직접 눌러 보는 연습판과 짧은 설명, ES5) */
var HBHowto = (function () {
  'use strict';

  var C = HBCore.CFG;
  var TABS = [
    {id: 'stack', name: '쌓는 법'},
    {id: 'perfect', name: 'PERFECT'},
    {id: 'points', name: '점수'},
    {id: 'items', name: '아이템'},
    {id: 'hazards', name: '장애물'},
    {id: 'special', name: '특수블록'}
  ];

  var AVOID = {
    gust: '왼쪽이나 오른쪽에서 3~6초 세게 불어요. 바람을 타면 빨라지고 거스르면 느려져요. 높이 갈수록 세져요.',
    kite: '큰 연이 판을 멀리 밀어요. 연이 물러날 때 놓아요.',
    cat: '조준선이 사라져요. 판 아래 그림자를 보고 맞춰요.',
    bosscat: '판이 기울어요. 내려가는 쪽은 빠르고 올라가는 쪽은 느려요. 높이 갈수록 시소, 뒤집기처럼 더 심해져요.',
    plan: '탑이 휘어요. 점선으로 그린 자리에 맞춰 놓아요.',
    fog: '놓을 자리를 가려요. 안개가 걷히는 틈에 놓아요.',
    wind: '바람을 탈 때 빠르고 거스를 때 느려요.',
    snow: '놓은 판이 옆으로 미끄러져요. 멈춘 자리를 보고 다음 판을 놓아요.',
    fire: '벽에 닿은 끝이 타요. 길이와 점수가 줄어드니 벽에 가기 전에 놓아요.',
    storm: '판이 크게 휘둘리고 빨라졌다 느려졌다 해요. 기울기는 보지 말고 탑 위 그림자를 맞춰 놓아요.',
    gravity: '판이 출렁이며 움직여요. 조준선이 가운데로 올 때 놓아요.',
    cannon: '아무 때나 포탄이 날아와 판을 부숴요. 보호막과 강철블록이 막아 줘요.',
    bird: '판을 높이 들고 올라가요. 높은 데서 맞히면 점수가 3배예요.',
    lightning: '번개를 맞으면 판이 0.5~2초 멈춰요. 풀리자마자 다시 움직이니 기다렸다 놓아요.',
    asteroid: '소행성에 맞으면 판을 놓을 때까지 탑이 휘청여요. 날아오기 전에 놓으면 피하고 점수도 받아요. 보호막과 강철블록이 막아 줘요.',
    ice: '0.7초가 지나면 녹아서 좁아져요. 일찍 놓아요.',
    goblin: '그림자가 또렷해지면 판이 그 자리로 옮겨 가요. 옮긴 뒤에 놓아요.'
  };

  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt !== undefined) e.textContent = txt;
    return e;
  }

  function block(pal, w, pts) {
    var b = el('div', 'blk');
    var body = el('div', 'body');
    body.style.setProperty('--a', pal.a);
    body.style.setProperty('--b', pal.b);
    body.style.setProperty('--c', pal.c);
    b.appendChild(body);
    b.appendChild(el('span', 'blk-pts', pts ? String(pts) : ''));
    b.style.width = w + 'px';
    b.style.height = '30px';
    return b;
  }

  function note(title, text) {
    var n = el('div', 'ht-note');
    n.appendChild(el('strong', '', title));
    n.appendChild(el('p', '', text));
    return n;
  }

  function row(icon, title, text, extra) {
    var r = el('div', 'ht-row');
    r.appendChild(icon);
    var t = el('div', 'ht-row-tx');
    t.appendChild(el('strong', '', title));
    t.appendChild(el('p', '', text));
    r.appendChild(t);
    if (extra) r.appendChild(extra);
    return r;
  }

  /* ---------- 연습판: 점수도 실패도 없이 눌러 보는 작은 탑 ---------- */
  var live = null;

  function stop() {
    if (live) live.on = false;
    live = null;
  }

  function practice(pals, tol, startMsg) {
    stop();
    var W = 300, ROW = 30, LIFT = 30;
    var box = el('button', 'ht-play');
    box.type = 'button';
    box.setAttribute('aria-label', '눌러서 판 놓기 연습');
    var stage = el('div', 'ht-stage');
    var msg = el('div', 'ht-msg', startMsg);
    box.appendChild(stage);
    box.appendChild(msg);
    var me = {on: true};
    live = me;
    var pile = [], fly = null, x = 0, dir = 1, n = 0, last = 0, hold = 0, streak = 0;

    function put(b, bx, level) { b.style.transform = 'translate3d(' + bx.toFixed(1) + 'px,' + (150 - level * ROW) + 'px,0)'; }

    function layout() {
      var base = Math.max(0, pile.length - 3);
      for (var i = 0; i < pile.length; i++) {
        pile[i].e.style.display = i < base - 1 ? 'none' : '';
        put(pile[i].e, pile[i].x, i - base);
      }
    }

    function spawn() {
      var top = pile[pile.length - 1];
      n += 1;
      fly = {e: block(pals[n % pals.length], top.w, 0), w: top.w};
      fly.e.className = 'blk fly';
      dir = n % 2 ? 1 : -1;
      x = dir > 0 ? 0 : W - top.w;
      stage.appendChild(fly.e);
    }

    function clear() {
      while (stage.firstChild) stage.removeChild(stage.firstChild);
      pile = [{e: block(pals[0], 130, 0), x: 85, w: 130}];
      stage.appendChild(pile[0].e);
      streak = 0;
      layout();
      spawn();
    }

    function say(t, cls) {
      msg.className = 'ht-msg ' + (cls || '');
      msg.textContent = t;
    }

    function drop() {
      if (!fly || hold > 0) return;
      var top = pile[pile.length - 1];
      var r = HBCore.resolve(top.x, top.w, x, fly.w, W, tol);
      if (!r.hit) {
        say('탑 밖으로 떨어졌어요. 다시 해 봐요!', 'bad');
        fly.e.style.transition = 'transform .5s ease-in, opacity .5s';
        put(fly.e, x, -4);
        fly.e.style.opacity = '0';
        fly = null;
        hold = 0.7;
        me.after = clear;
        return;
      }
      if (r.perfect) {
        streak += 1;
        say(streak > 1 ? 'PERFECT ' + streak + '번 연속!' : 'PERFECT! 판이 넓어졌어요', 'good');
        r.w = Math.min(r.w, 170);
        r.x = top.x + top.w / 2 - r.w / 2;
      } else {
        streak = 0;
        var off = x + fly.w / 2 - (top.x + top.w / 2);
        say((off > 0 ? '오른쪽' : '왼쪽') + '이 삐져나와 잘렸어요', '');
        var c = block(pals[n % pals.length], Math.abs(off), 0);
        c.className = 'blk cut';
        stage.appendChild(c);
        var cx = off > 0 ? top.x + top.w : x;
        put(c, cx, Math.min(pile.length, 3));
        if (c.offsetWidth === 0) { /* reflow */ }
        c.style.transition = 'transform .6s ease-in, opacity .6s';
        put(c, cx + (off > 0 ? 30 : -30), -4);
        c.style.opacity = '0';
        setTimeout(function () { if (c.parentNode) c.parentNode.removeChild(c); }, 650);
      }
      fly.e.className = 'blk landed';
      fly.e.style.width = r.w + 'px';
      pile.push({e: fly.e, x: r.x, w: r.w});
      if (pile.length > 6) {
        var old = pile.shift();
        if (old.e.parentNode) old.e.parentNode.removeChild(old.e);
      }
      fly = null;
      layout();
      hold = 0.35;
      me.after = r.w < 34 ? clear : spawn;
    }

    function tick(now) {
      if (!me.on) return;
      var dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (hold > 0) {
        hold -= dt;
        if (hold <= 0 && me.after) me.after();
      } else if (fly) {
        var a = HBCore.advanceFly(x, dir * 125, dt, fly.w, W);
        x = a.x;
        dir = a.vx < 0 ? -1 : 1;
        put(fly.e, x, Math.min(pile.length, 3) + LIFT / ROW);
        var top = pile[pile.length - 1];
        stage.classList.toggle('near', Math.abs(x + fly.w / 2 - top.x - top.w / 2) <= tol);
      }
      requestAnimationFrame(tick);
    }

    box.addEventListener('click', function (e) {
      e.stopPropagation();
      drop();
    });
    clear();
    requestAnimationFrame(tick);
    return box;
  }

  /* ---------- 쪽마다 내용 ---------- */
  function pageStack(b, h) {
    b.appendChild(practice(h.pals, 4, '판이 가운데 왔을 때 눌러 보세요'));
    b.appendChild(note('탭하면 놓여요', '판은 좌우로 오가요. 아래 판과 겹치는 순간 화면 아무 데나 탭해요.'));
    b.appendChild(note('어긋난 만큼 잘려요', '삐져나온 쪽은 떨어지고 다음 판도 그만큼 좁아져요. 완전히 빗나가면 끝나요.'));
    b.appendChild(note('높이 올라가요', '한 층은 ' + C.M_PER_FLOOR + 'm예요. 유명한 건물 높이를 넘으면 뱃지를 받아요. 오를수록 판이 빨라지고 장애물이 나와요.'));
  }

  function pagePerfect(b, h) {
    b.appendChild(practice(h.pals, 6, '아래 판과 가운데를 딱 맞춰 보세요'));
    b.appendChild(note('가운데를 맞춰요', '판의 끝이 아니라 가운데를 봐요. 판에서 내려온 조준선이 밝아지는 순간이 놓을 때예요.'));
    b.appendChild(note('PERFECT면 좋은 점', '판이 잘리지 않고 오히려 조금 넓어져요. 점수는 두 배예요.'));
    var steps = el('div', 'ht-steps');
    for (var i = 0; i < C.COMBO_STEPS.length; i++) {
      var s = el('span', 'ht-step');
      s.appendChild(el('b', '', '×' + C.COMBO_STEPS[i].m));
      s.appendChild(el('i', '', C.COMBO_STEPS[i].n + '연속'));
      steps.appendChild(s);
    }
    var n = note('이어 갈수록 점수가 커져요', '무한 쌓기에서 5번 이어 가면 10층이 저절로 쌓이고, 7번 이어 가면 20층짜리 큰 상자가 떨어져요.');
    n.appendChild(steps);
    b.appendChild(n);
    b.appendChild(note('쉽게 하는 요령', '판이 지나가는 박자를 한 번 센 뒤에 놓아요. 정밀 안경은 맞는 범위를 넓혀 주고, 자석은 한 번 저절로 맞춰 줘요.'));
  }

  function pagePoints(b, h) {
    var grid = el('div', 'ht-pal');
    for (var i = 0; i < C.BLOCK_POINTS.length; i++) {
      var e = block(h.pals[i], 88, C.BLOCK_POINTS[i]);
      grid.appendChild(e);
    }
    var n = note('판마다 점수가 달라요', '판은 색에 따라 처음 점수를 갖고 나와요. 귀한 색일수록 높고, 특수블록은 ' + HBCore.blockBase(0, true) + '점이에요.');
    n.appendChild(grid);
    b.appendChild(n);
    b.appendChild(note('판 안의 숫자가 놓을 때 받을 점수예요', '양쪽 벽에 처음 한 번씩 닿는 건 괜찮아요. 그다음부터는 닿을 때마다 ' + C.PTS_WALL * 100 + '%씩 줄고, 불에 타면 ' + Math.round(C.PTS_FIRE * 100) + '%가 더 줄어요. 모퉁이가 잘리면 잘린 만큼 줄어요.'));
    b.appendChild(note('점수를 키우는 법', '한 번 오가기 전에, PERFECT로 놓아요. PERFECT는 두 배, 이어 가면 최대 8배까지 곱해져요.'));
  }

  function pageItems(b, h) {
    b.appendChild(note('떨어지는 아이템을 눌러요', '손가락으로 직접 눌러 잡아요. 잡은 아이템은 알맞은 때에 저절로 써져요. 세 칸이 차면 오래된 것부터 바뀌어요.'));
    b.appendChild(note('붉은 고리는 폭탄이에요', '높이 갈수록 자주 섞여 떨어져요. 누르지 말고 그냥 지나가게 두세요.'));
    for (var i = 0; i < HBCore.ITEMS.length; i++) {
      var it = HBCore.ITEMS[i];
      var ic = el('span', 'ht-ic');
      h.fillItem(ic, it);
      b.appendChild(row(ic, it.name, it.desc));
    }
  }

  function pageHazards(b, h) {
    var defs = HBStages.endless.defs;
    for (var id in defs) {
      if (!Object.prototype.hasOwnProperty.call(defs, id) || !AVOID[id]) continue;
      var r = row(h.hazardIcon(id), defs[id].name, AVOID[id]);
      if (id === 'storm') {
        var g = el('div', 'ht-steps');
        for (var k = 0; k < 3; k++) {
          var s = el('span', 'ht-step');
          s.appendChild(el('b', '', HBCore.galeName(k)));
          s.appendChild(el('i', '', C.GALE_TILT[k][0] + '~' + C.GALE_TILT[k][1] + '°'));
          g.appendChild(s);
        }
        r.querySelector('.ht-row-tx').appendChild(g);
      }
      b.appendChild(r);
    }
  }

  function pageSpecial(b, h) {
    b.appendChild(note('특수블록', '무한 쌓기에서 30초 뒤부터 가끔 나와요. 점수가 기본 판의 ' + C.SPECIAL_POINTS_MULT + '배예요.'));
    for (var i = 0; i < HBCore.SPECIALS.length; i++) {
      var sp = HBCore.SPECIALS[i];
      var ic = el('span', 'ht-ic');
      h.specialIcon(ic, sp.id);
      b.appendChild(row(ic, sp.name, sp.tip + '.'));
    }
    b.appendChild(note('황금 시간', 'PERFECT와 벽에 안 닿고 놓기로 해 모양 게이지를 채우면 8초 동안 판이 잘리지 않고 점수가 두 배예요.'));
    b.appendChild(note('과학자', '열기구를 타고 와서 세 번 동안 놓을 자리 근처에서 판을 느리게 해 줘요.'));
    b.appendChild(note('이어하기권', '떨어진 자리에서 이어 쌓을 수 있어요. 무한 쌓기에서 드물게 떨어지고, 게임이 끝난 뒤 하루 두 번까지 선물로 나와요. 쓰지 않으면 계속 모여요.'));
  }

  var PAGES = {stack: pageStack, perfect: pagePerfect, points: pagePoints, items: pageItems, hazards: pageHazards, special: pageSpecial};

  // h: {pals, fillItem(el, item), hazardIcon(id), specialIcon(el, id)}
  function show(tabsEl, bodyEl, id, h, onTab) {
    stop();
    while (tabsEl.firstChild) tabsEl.removeChild(tabsEl.firstChild);
    while (bodyEl.firstChild) bodyEl.removeChild(bodyEl.firstChild);
    for (var i = 0; i < TABS.length; i++) {
      (function (t) {
        var b = el('button', 'ht-tab' + (t.id === id ? ' on' : ''), t.name);
        b.type = 'button';
        b.setAttribute('data-tab', t.id);
        b.setAttribute('aria-pressed', t.id === id ? 'true' : 'false');
        b.addEventListener('click', function (e) {
          e.stopPropagation();
          onTab(t.id);
        });
        tabsEl.appendChild(b);
      })(TABS[i]);
    }
    PAGES[id](bodyEl, h);
    bodyEl.scrollTop = 0;
  }

  return {TABS: TABS, AVOID: AVOID, show: show, stop: stop};
})();
