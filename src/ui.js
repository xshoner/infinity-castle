/* 한 뼘 쌓기 v5 — HBUi (홈 지도·스테이지 시작·클리어·실패·일시정지·간단한 HUD 모듈, ES5)
 * sim.state, result(), 저장 객체만 읽는다. 점수·목표·왕관 재판정 금지.
 * 그림 파일이 없어도 모든 화면이 완성된 모습으로 표시된다.
 */
var HBUi = (function () {
  'use strict';

  var C = HBCore.CFG;
  var CL_NAME = {none: '맑음', wind: '바람', snow: '눈', fire: '화염', storm: '태풍', gravity: '무중력'};
  var CL_IC = {none: '☀️', wind: '≈', snow: '❄️', fire: '🔥', storm: '⛈️', gravity: '🪐'};
  var STAGE_SUB = [
    '기후 효과 없음',
    '바람 방향 따라 빠르거나 느려져요',
    '쌓은 판이 미끄러져요',
    '벽에 닿을 때마다 판이 10% 타요',
    '더 빠르게, 바람까지',
    '궤도가 휘어요',
    ''
  ];
  var INPUT_LOCK_MS = 300;
  var NUM_RE = /([+\u00D7\u2212-]?\d+(?:[.,/:-]\d+)*%?)/g;
  var SVG_NS = 'http://www.w3.org/2000/svg';

  // 무한 쌓기 장애물 메타 폴백 (HBStages.endless.defs가 있으면 이름·설명을 우선 사용)
  var HAZARD_FALLBACK = {
    gust:    {name: '돌풍',       tip: '바람 타면 빨라져요',        art: 'hz_flag.png',                    fb: '🚩'},
    kite:    {name: '큰 연',      tip: '큰 연이 강하게 밀어요',     art: ['hz_kite_big.png', 'hz_kite.png'], fb: '🪁'},
    cat:     {name: '고양이',     tip: '조준선 대신 그림자를 봐요', art: 'cat_sit.png',                    fb: '🐱'},
    bosscat: {name: '심술 고양이', tip: '판이 제멋대로 기울어요',   art: 'cat_grumpy.png',                 fb: '😾'},
    plan:    {name: '굽은 탑',    tip: '점선 윤곽에 맞춰 쌓아요',   art: 'hz_tower.png',                   fb: '📐'},
    fog:     {name: '안개',       tip: '놓을 자리를 잠시 가려요',   art: 'hz_fog.png',                     fb: '🌫️'},
    cannon:  {name: '대포',       tip: 'PERFECT면 덜 부서져요',    art: 'hz_cannon.png',                  fb: '💣'},
    bird:    {name: '큰 새',      tip: '판을 높이 들고 가요',      art: 'hz_bird.png',                    fb: '🦅'},
    wind:    {name: '바람',       tip: '방향 따라 속도가 달라져요', art: 'hz_gust.png',                    fb: '🌬️'},
    snow:    {name: '눈',         tip: '쌓은 판이 옆으로 미끄러져요', art: 'hz_snow.png',                  fb: '❄️'},
    fire:    {name: '화염벽',     tip: '벽에 닿으면 판이 10% 타요', art: 'hz_fire.png',                    fb: '🔥'},
    storm:   {name: '태풍',       tip: '판이 크게 휘둘려요', art: 'hz_storm.png',                   fb: '⛈️'},
    gravity: {name: '무중력',     tip: '판 궤도가 좌우로 휘어요',   art: 'hz_gravity.png',                 fb: '🪐'},
    ice:     {name: '녹는 얼음',  tip: '늦게 놓으면 판이 녹아요',   art: ['hz_ice.png', 'hz_ice.svg'],                     fb: '🧊'},
    goblin:  {name: '도깨비',     tip: '판이 반대편으로 뿅 옮겨요', art: ['hz_goblin.png', 'hz_goblin.svg'],                  fb: '👺'},
    lightning: {name: '번개',     tip: '맞으면 판이 잠깐 멈춰요',   art: 'hz_lightning.png',               fb: '⚡'},
    asteroid: {name: '소행성',    tip: '맞으면 놓을 때까지 휘청여요', art: 'hz_asteroid.png',              fb: '☄️'}
  };

  // M1c 아이템 쓰임(use) · 발동 문장(did) 폴백 (HBCore.ITEMS에 있으면 그 값을 우선 사용)
  var ITEM_USE_FALLBACK = {
    precision: 'PERFECT 쉽게',
    magnet: '자동 PERFECT',
    expand: '판 넓히기',
    revive: '떨어지면 부활',
    slow: '판이 느려짐',
    fireglove: '불 막기',
    antislip: '미끄럼 막기',
    seal: '콤보 지키기',
    gold: '점수 +500',
    bonus: '보너스 타임'
  };

  var ITEM_DID_FALLBACK = {
    precision: '안경 덕분에 PERFECT 폭이 넓어요',
    magnet: '자석이 PERFECT로 붙였어요',
    expand: '맨 위 판이 30% 넓어졌어요',
    revive: '부활권으로 다시 도전!',
    slow: '판이 30% 느려졌어요',
    fireglove: '장갑이 불을 막았어요',
    antislip: '미끄러지지 않았어요',
    seal: '인장이 콤보를 지켰어요',
    gold: '점수 +500, 스타 +20',
    bonus: '10층이 저절로 쌓여요!'
  };

  var BONUS_ITEM_FALLBACK = {
    id: 'bonus',
    name: '보너스 상자',
    short: '보너스',
    icon: '🎁',
    grade: 'gold',
    dur: 0,
    use: '보너스 타임',
    did: '10층이 저절로 쌓여요!',
    desc: '터치하면 즉시 보너스 타임이 시작돼 10층이 저절로 쌓여요 (슬롯을 차지하지 않아요)',
    accent: '#F2B93E'
  };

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

  // 2장을 여는 두 가지 길
  function worldLockText(w1Stars) {
    var need = worldNeedStars(2);
    return '1-8을 깨거나 왕관 ' + need + '개를 모으면 열려요 (지금 ' + (w1Stars || 0) + '개)';
  }

  function itemUseText(it) {
    if (!it) return '';
    return it.use || ITEM_USE_FALLBACK[it.id] || it.short || it.name || '';
  }

  function itemDidText(it) {
    if (!it) return '';
    return it.did || ITEM_DID_FALLBACK[it.id] || it.hint || it.desc || '';
  }

  function itemFullDesc(it) {
    if (!it) return '';
    var d = it.desc || '';
    if (!d && it.id === 'bonus') {
      d = BONUS_ITEM_FALLBACK.desc;
    } else if (!d) {
      d = itemDidText(it);
    }
    if (it.id === 'antislip' && d.indexOf('1번') >= 0) {
      d = d.replace('1번', '3번');
    }
    if (it.dur > 0 && d.indexOf('저절로 써져요') < 0) {
      d = d ? (d + ' · 저절로 써져요') : '저절로 써져요';
    }
    return d;
  }

  function hasHazard(list, id) {
    if (!list) return false;
    for (var i = 0; i < list.length; i++) {
      if (list[i] === id) return true;
    }
    return false;
  }

  // 새 규칙이 처음 나오는 스테이지 안내 (§6-3: 그림 1개 + 12자 안팎 1줄)
  var RULE_INTROS = {
    '1-2': {art: 'cat_sit.png', fb: '🐱', text: '11층부터 고양이가 나와요'},
    '1-3': {art: 'ui_star_on.png', fb: '✨', text: '가운데 맞추면 PERFECT'},
    '1-4': {art: ['hz_tower.png', 'cat_point.png'], fb: '📐', text: '11층부터 점선에 맞춰요'},
    '1-5': {art: 'hz_parcel.png', fb: '📦', text: '짐 쪽이 잘리면 안 돼요'},
    '1-6': {art: 'item_expand.png', fb: '📏', text: '꼭대기 폭을 넓게 지켜요'},
    '2-1': {art: 'hz_flag.png', fb: '🚩', text: '11층부터 돌풍이 불어요'},
    '2-8': {art: ['hz_kite_big.png', 'hz_kite.png'], fb: '🪁', text: '11층부터 큰 연이 밀어요'}
  };

  function $(id) { return document.getElementById(id); }

  function nowMs() {
    try { return (window.performance && window.performance.now) ? window.performance.now() : Date.now(); }
    catch (e) { return Date.now(); }
  }

  function artUrl(name) {
    return (typeof HBArt !== 'undefined' && HBArt && HBArt.url) ? HBArt.url(name) : null;
  }

  function setShown(id, on) {
    var el = $(id);
    if (el) el.hidden = !on;
  }

  function setText(id, txt) {
    var el = $(id);
    if (el) el.textContent = txt;
  }

  function setMixedText(el, str) {
    if (!el) return;
    var s = String(str === undefined || str === null ? '' : str);
    while (el.firstChild) el.removeChild(el.firstChild);
    if (!s) return;
    var wrap = document.createElement('span');
    wrap.className = 'mixed-text';
    var last = 0;
    NUM_RE.lastIndex = 0;
    var m;
    while ((m = NUM_RE.exec(s)) !== null) {
      if (m.index > last) wrap.appendChild(document.createTextNode(s.slice(last, m.index)));
      var sp = document.createElement('span');
      sp.className = 'num';
      sp.textContent = m[0];
      wrap.appendChild(sp);
      last = m.index + m[0].length;
    }
    if (last < s.length) wrap.appendChild(document.createTextNode(s.slice(last)));
    el.appendChild(wrap);
  }

  function setMixedById(id, str) {
    var el = $(id);
    if (el) setMixedText(el, str);
  }

  function mkSpan(cls, txt) {
    var s = document.createElement('span');
    s.className = cls;
    s.textContent = txt;
    return s;
  }

  function mkImg(url) {
    var img = document.createElement('img');
    img.src = url;
    img.alt = '';
    img.draggable = false;
    return img;
  }

  function svgNode(tag, attrs) {
    var el = (typeof document !== 'undefined' && document && document.createElementNS)
      ? document.createElementNS(SVG_NS, tag)
      : document.createElement('span');
    if (attrs && el && el.setAttribute) {
      for (var k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k)) {
          el.setAttribute(k, String(attrs[k]));
        }
      }
    }
    return el;
  }

  function makeBirdSvg() {
    var svg = svgNode('svg', {
      viewBox: '0 0 120 84',
      preserveAspectRatio: 'xMidYMid meet',
      'aria-hidden': 'true'
    });
    svg.appendChild(svgNode('path', {
      d: 'M18 44 L4 34 L9 46 L2 52 L20 54 Z',
      fill: '#4888C2', stroke: '#402D1B', 'stroke-width': '3', 'stroke-linejoin': 'round'
    }));
    svg.appendChild(svgNode('path', {
      d: 'M42 36 Q26 12 18 6 Q42 10 58 34 Z',
      fill: '#5CA2DC', stroke: '#402D1B', 'stroke-width': '3', 'stroke-linejoin': 'round'
    }));
    svg.appendChild(svgNode('ellipse', {
      cx: '58', cy: '48', rx: '34', ry: '22',
      fill: '#72B8EB', stroke: '#402D1B', 'stroke-width': '3'
    }));
    svg.appendChild(svgNode('path', {
      d: 'M34 52 Q56 70 84 54 Q74 68 54 68 Q40 67 34 52 Z',
      fill: '#FFF6E2'
    }));
    svg.appendChild(svgNode('path', {
      d: 'M44 42 Q50 10 34 6 Q64 12 72 38 Z',
      fill: '#8ED0F8', stroke: '#402D1B', 'stroke-width': '3', 'stroke-linejoin': 'round'
    }));
    svg.appendChild(svgNode('path', {
      d: 'M78 28 Q84 18 90 24 Q86 28 84 31 Z',
      fill: '#F6C64E', stroke: '#402D1B', 'stroke-width': '2.5', 'stroke-linejoin': 'round'
    }));
    svg.appendChild(svgNode('path', {
      d: 'M88 42 L114 48 L92 56 Z',
      fill: '#F59F2E', stroke: '#402D1B', 'stroke-width': '3', 'stroke-linejoin': 'round'
    }));
    svg.appendChild(svgNode('path', {
      d: 'M90 50 L108 57 L88 58 Z',
      fill: '#DE7A1A', stroke: '#402D1B', 'stroke-width': '2.5', 'stroke-linejoin': 'round'
    }));
    svg.appendChild(svgNode('circle', {cx: '82', cy: '40', r: '5.2', fill: '#FFFFFF', stroke: '#402D1B', 'stroke-width': '2.4'}));
    svg.appendChild(svgNode('circle', {cx: '83.8', cy: '40', r: '2.5', fill: '#2E1E0F'}));
    svg.appendChild(svgNode('circle', {cx: '84.8', cy: '38.8', r: '1', fill: '#FFFFFF'}));
    svg.appendChild(svgNode('ellipse', {cx: '75', cy: '47', rx: '4.5', ry: '2.6', fill: '#F79D92', opacity: '0.75'}));
    return svg;
  }

  function setArtOrText(el, artName, fbText) {
    if (!el) return;
    while (el.firstChild) el.removeChild(el.firstChild);
    var u = null;
    if (Object.prototype.toString.call(artName) === '[object Array]') {
      for (var i = 0; i < artName.length; i++) {
        u = artUrl(artName[i]);
        if (u) break;
      }
    } else if (artName) {
      u = artUrl(artName);
    }
    if (u) el.appendChild(mkImg(u));
    else el.textContent = fbText || '';
  }

  // 스타(게임 안 재화) 그림
  function setCoinGraphic(el) { if (el) setArtOrText(el, 'ui_star_on.png', '★'); }

  // 미션 왕관. 아직 못 얻은 것은 흐리게
  function setCrownGraphic(el, on) {
    if (!el) return;
    setArtOrText(el, 'ui_crown.png', '♛');
    el.classList.toggle('off', !on);
  }

  function setItemGraphic(el, item) {
    if (!el) return;
    while (el.firstChild) el.removeChild(el.firstChild);
    var u = item ? artUrl('item_' + item.id + '.png') : null;
    if (u) el.appendChild(mkImg(u));
    else el.textContent = (item && item.icon) ? item.icon : (item && item.id === 'bonus' ? '🎁' : '');
  }

  function hazardMeta(id) {
    var fb = HAZARD_FALLBACK[id] || {name: String(id || ''), tip: '', art: null, fb: '⚠️'};
    var defs = (typeof HBStages !== 'undefined' && HBStages && HBStages.endless && HBStages.endless.defs)
      ? HBStages.endless.defs : null;
    var def = (defs && id && Object.prototype.hasOwnProperty.call(defs, id)) ? defs[id] : null;
    return {
      id: id,
      name: (def && def.name) ? def.name : fb.name,
      tip: (def && def.tip) ? def.tip : fb.tip,
      art: fb.art,
      fb: fb.fb
    };
  }

  function makeHazardIcon(id, cls) {
    var m = hazardMeta(id);
    var sp = document.createElement('span');
    sp.className = cls || 'hz-ic';
    if (id === 'bird') {
      var bu = artUrl('hz_bird.png');
      if (bu) sp.appendChild(mkImg(bu));
      else sp.appendChild(makeBirdSvg());
      return sp;
    }
    setArtOrText(sp, m.art, m.fb);
    return sp;
  }

  function zoneDisplayName(z) {
    if (!z) return '준비';
    if (z.name) return z.name;
    var hz = z.hazards || [];
    if (!hz.length) return '준비';
    var parts = [];
    for (var i = 0; i < hz.length; i++) parts.push(hazardMeta(hz[i]).name);
    return parts.join(' + ');
  }

  function queryZone(seed, floor) {
    if (seed === null || seed === undefined) return null;
    if (typeof HBSim === 'undefined' || !HBSim || typeof HBSim.zoneFor !== 'function') return null;
    try {
      return HBSim.zoneFor(seed, floor);
    } catch (e) {
      return null;
    }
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

  function bump(el, cls) {
    if (!el || !el.classList) return;
    try {
      el.classList.remove(cls);
      if (el.offsetWidth === 0) { /* reflow */ }
      el.classList.add(cls);
    } catch (e) {}
  }

  function rarityText(g) { return HBCore.GRADE_NAMES[g] || HBCore.GRADE_NAMES.common; }
  function durText(it, dur) { return dur + ((it && it.id === 'shield') ? '턴' : ((it && (it.id === 'combo3' || it.id === 'timestop')) ? '층' : '번')); }

  function climateLabel(climate) {
    var n = [];
    if (climate) {
      for (var i = 0; i < climate.length; i++) {
        if (CL_NAME[climate[i]]) n.push(CL_NAME[climate[i]]);
      }
    }
    return n.join('+') || CL_NAME.none;
  }

  function setSwitch(el, on) {
    if (!el) return;
    el.setAttribute('aria-checked', on ? 'true' : 'false');
    if (on) el.classList.add('on');
    else el.classList.remove('on');
  }

  function goalDescription(st) {
    if (!st || !st.goal) return '';
    var g = st.goal;
    if (g.t === 'height') return g.n + '층까지 쌓기';
    if (g.t === 'perfect') return 'PERFECT ' + g.n + '번 달성하기';
    if (g.t === 'contact') {
      return '벽에 안 닿고 ' + g.n + '층 쌓기' + (st.max ? ' (' + st.max + '층 안에)' : '');
    }
    if (g.t === 'width') return g.n + '층까지 빨간 선보다 넓게 지키기';
    if (g.t === 'cargo') return g.n + '층까지 짐 ' + g.k + '개 배달하기';
    return '';
  }

  // 다섯 번 실패한 뒤의 도움: 배달 미션은 짐 보호, 나머지는 부활권
  function assistText(st) { return st && st.cargo ? '짐 보호 1회' : '부활권 1개'; }

  function starCondText(cond) {
    if (!cond) return '';
    if (cond.t === 'perfect') return 'PERFECT ' + cond.n + '번 이상';
    if (cond.t === 'width') return '끝날 때 금색 선보다 넓게';
    if (cond.t === 'floors') return cond.n + '층 이하로 클리어';
    if (cond.t === 'combo') return '최고 콤보 ' + cond.n + ' 이상';
    if (cond.t === 'parcels') return '짐 ' + cond.n + '개 이상 배달';
    return '';
  }

  function continueTarget(save) {
    var list = (typeof HBStages !== 'undefined' && HBStages && HBStages.list) ? HBStages.list : [];
    if (!list.length) return null;
    var stages = (save && save.stages) ? save.stages : {};
    var i, st, e;
    // 1순위: 열려 있고 아직 클리어도 건너뜀도 아닌 첫 스테이지
    for (i = 0; i < list.length; i++) {
      st = list[i];
      if (!HBSave.unlocked(save, st.id)) continue;
      e = stages[st.id];
      var passed = !!(e && ((e.s & 1) || e.k));
      if (!passed) return st;
    }
    // 2순위: 열려 있고 왕관 3개를 못 채운 첫 스테이지
    for (i = 0; i < list.length; i++) {
      st = list[i];
      if (!HBSave.unlocked(save, st.id)) continue;
      e = stages[st.id];
      if (!e || (e.s & 7) !== 7) return st;
    }
    return list[list.length - 1];
  }

  function commas(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, ','); }

  function stageRemainText(stageDef, goal, res) {
    var g = (stageDef && stageDef.goal) ? stageDef.goal : null;
    if (!g) return '조금만 더 힘내요!';
    var have = goal ? goal.have : 0;
    var need = goal ? goal.need : g.n;

    if (g.t === 'height') {
      return '목표까지 ' + Math.max(1, need - have) + '층!';
    }
    if (g.t === 'perfect') {
      return 'PERFECT ' + Math.max(1, need - have) + '번만 더!';
    }
    if (g.t === 'contact') {
      return '원터치 ' + Math.max(1, need - have) + '번만 더!';
    }
    if (g.t === 'width') {
      if (res && res.floors >= g.n) {
        var shortPx = Math.max(1, Math.ceil(g.w - (res.width || 0)));
        return '빨간 선보다 ' + shortPx + '만큼 좁아요';
      }
      return '목표까지 ' + Math.max(1, g.n - (res ? res.floors : have)) + '층!';
    }
    if (g.t === 'cargo') {
      var parcels = res ? (res.parcels || 0) : have;
      var lack = Math.max(0, g.k - parcels);
      if (res && res.floors >= g.n && lack > 0) {
        return lack === 1 ? '짐이 하나 모자랐어요' : ('짐이 ' + lack + '개 모자랐어요');
      }
      if (res && res.cause === 'goal') return '짐을 너무 많이 놓쳤어요';
      if (lack === 1) return '짐이 하나 모자랐어요';
      if (lack > 1) return '짐이 ' + lack + '개 모자랐어요';
      return '목표까지 ' + Math.max(1, g.n - (res ? res.floors : 0)) + '층!';
    }
    return '조금만 더 힘내요!';
  }

  function create(handlers) {
    handlers = handlers || {};
    var onModalChange = typeof handlers.onModalChange === 'function' ? handlers.onModalChange : function () {};
    var onUiClick = typeof handlers.onUiClick === 'function' ? handlers.onUiClick : function () {};
    var onToggleSound = typeof handlers.onToggleSound === 'function' ? handlers.onToggleSound : function () {};
    var onToggleBgm = typeof handlers.onToggleBgm === 'function' ? handlers.onToggleBgm : function () {};
    var onToggleHomeMute = typeof handlers.onToggleHomeMute === 'function' ? handlers.onToggleHomeMute : onToggleSound;
    var onToggleVibrate = typeof handlers.onToggleVibrate === 'function' ? handlers.onToggleVibrate : function () {};
    var onPause = typeof handlers.onPause === 'function' ? handlers.onPause : function () {};
    var onResume = typeof handlers.onResume === 'function' ? handlers.onResume : function () {};
    var onPauseHome = typeof handlers.onPauseHome === 'function' ? handlers.onPauseHome : function () {};
    var onExitYes = typeof handlers.onExitYes === 'function' ? handlers.onExitYes : function () {};
    var onExitNo = typeof handlers.onExitNo === 'function' ? handlers.onExitNo : function () {};
    var onSelectStage = typeof handlers.onSelectStage === 'function' ? handlers.onSelectStage : function () {};
    var onStartStage = typeof handlers.onStartStage === 'function' ? handlers.onStartStage : function () {};
    var onStartEndless = typeof handlers.onStartEndless === 'function' ? handlers.onStartEndless : function () {};
    var onOpenMap = typeof handlers.onOpenMap === 'function' ? handlers.onOpenMap : function () {};
    var onMapBack = typeof handlers.onMapBack === 'function' ? handlers.onMapBack : function () {};
    var onMapPlay = typeof handlers.onMapPlay === 'function' ? handlers.onMapPlay : function () {};
    var onContinue = typeof handlers.onContinue === 'function' ? handlers.onContinue : function () {};
    var onClearNext = typeof handlers.onClearNext === 'function' ? handlers.onClearNext : function () {};
    var onTryEndless = typeof handlers.onTryEndless === 'function' ? handlers.onTryEndless : function () {};
    var onClearReplay = typeof handlers.onClearReplay === 'function' ? handlers.onClearReplay : function () {};
    var onGoHome = typeof handlers.onGoHome === 'function' ? handlers.onGoHome : function () {};
    var onRetry = typeof handlers.onRetry === 'function' ? handlers.onRetry : function () {};
    var onSkip = typeof handlers.onSkip === 'function' ? handlers.onSkip : function () {};
    var onStarStamp = typeof handlers.onStarStamp === 'function' ? handlers.onStarStamp : function () {};
    var onGuideSay = typeof handlers.onGuideSay === 'function' ? handlers.onGuideSay : null;
    var getSave = typeof handlers.getSave === 'function' ? handlers.getSave : function () { return HBSave.defaults(); };
    var getInv = typeof handlers.getInv === 'function' ? handlers.getInv : function () { return []; };
    var getRival = typeof handlers.getRival === 'function' ? handlers.getRival : function () { return 0; };
    var onPerk = typeof handlers.onPerk === 'function' ? handlers.onPerk : function () { return null; };
    var onGood = typeof handlers.onGood === 'function' ? handlers.onGood : function () { return null; };
    var onBoost = handlers.onBoost || function () {};
    var offerNow = handlers.offerNow || function () { return null; };
    var priceOf = handlers.priceOf || function () { return ''; };
    var onCoin2 = handlers.onCoin2 || function () {};
    var adOf = handlers.adOf || function () { return 'no'; };
    var onContinueRun = typeof handlers.onContinueRun === 'function' ? handlers.onContinueRun : function () {};
    var onShareSend = typeof handlers.onShareSend === 'function' ? handlers.onShareSend : function () {};
    var onShareSave = typeof handlers.onShareSave === 'function' ? handlers.onShareSave : function () {};
    var onBuy = typeof handlers.onBuy === 'function' ? handlers.onBuy : function () {};
    var getShareInfo = typeof handlers.getShareInfo === 'function' ? handlers.getShareInfo : function () { return null; };
    var onTitleSound = typeof handlers.onTitleSound === 'function' ? handlers.onTitleSound : function () {};
    var onSkin = typeof handlers.onSkin === 'function' ? handlers.onSkin : function () { return null; };
    var onAttend = typeof handlers.onAttend === 'function' ? handlers.onAttend : function () { return null; };
    var onLeaderboard = typeof handlers.onLeaderboard === 'function' ? handlers.onLeaderboard : function () {};
    var getDay = typeof handlers.getDay === 'function' ? handlers.getDay : function () { return ''; };
    var getSeed = typeof handlers.getSeed === 'function' ? handlers.getSeed : function () { return null; };

    var appEl = $('app');
    var elGoalBar = $('goalBar');
    var elGoalLabel = $('goalLabel');
    var elGoalText = $('goalText');
    var elGoalFill = $('goalFill');
    var elGoalZone = $('goalZone');
    var elBonusPips = $('bonusPips');
    var bonusPipNodes = [];
    if (elBonusPips) {
      var bpList = elBonusPips.getElementsByTagName('i');
      for (var bpi = 0; bpi < bpList.length; bpi++) bonusPipNodes.push(bpList[bpi]);
    }
    var lastBonusPipsSig = 'hide:0';
    var elScore = $('score');
    var elCombo = $('combo');
    var elGoldBar = $('goldBar');
    var elGoldFill = $('goldFill');
    var elGoldText = $('goldText');
    var elItemHint = $('itemHint');
    var elGuideCat = $('guideCat');
    var elGuideBubble = $('guideBubble');
    var elGuideText = $('guideText');
    var elSlots = $('slots');

    var nextZoneCueEl = $('nextZoneCue');
    var bannerEl = $('banner');
    var bannerIconsEl = $('bannerIcons');
    var bannerTitle = $('bannerTitle');
    var bannerSub = $('bannerSub');
    var fxLineEl = $('fxLine');
    var toastEl = $('toast');
    var itemDescEl = $('itemDesc');

    var homeEl = $('home');
    var missionMapEl = $('missionMap');
    var worldTabsEl = $('worldTabs');
    var worldMapEl = $('worldMap');
    var worldNoteEl = $('worldNote');
    var btnMapPlayEl = $('btnMapPlay');
    var btnHomeMuteEl = $('btnHomeMute');

    var stageSheetEl = $('stageSheet');
    var stageRuleBoxEl = $('stageRuleBox');
    var stageRuleArtEl = $('stageRuleArt');
    var stageRuleTextEl = $('stageRuleText');
    var stageStarsListEl = $('stageStarsList');
    var stageAssistNoteEl = $('stageAssistNote');

    var clearEl = $('clear');
    var clearStarsEl = $('clearStars');
    var clearStarNotesEl = $('clearStarNotes');
    var clearCoinsEl = $('clearCoins');
    var clearNoticeEl = $('clearNotice');
    var btnNextEl = $('btnNext');
    var btnTryEndlessEl = $('btnTryEndless');

    var overEl = $('over');
    var overAssistNoticeEl = $('overAssistNotice');
    var btnRetryEl = $('btnRetry');
    var btnSkipEl = $('btnSkip');

    // 게임오버 화면에 떠 있는 혜택
    var overOffer = null;
    var overTip = null;
    var overCoins = 0;
    var overFloors = 0;
    var overBest = 0;

    var guideEl = $('guide');
    var guideListEl = $('guideList');
    var recordsEl = $('records');
    var settingsEl = $('settings');
    var pauseEl = $('pause');
    var exitEl = $('exit');

    // 정적 아이콘 그림 연결(없으면 폴백)
    setArtOrText($('goldIcon'), 'ui_golden.png', '✨');
    setCrownGraphic($('homeCrownIc'), true);
    setCrownGraphic($('mapCrownIc'), true);
    setCoinGraphic($('homeCoinIc'));
    setCoinGraphic($('pauseCoinIc'));
    setCoinGraphic($('shopCoinIc'));
    setArtOrText($('clearMascot'), 'cat_cheer.png', '🎉');

    // 안내 고양이: 한 번만 만들고 표정 바뀔 때 src/텍스트만 교체 (프레임당 새 DOM 금지)
    var guideFaceUrls = {
      point: artUrl('cat_point.png'),
      cheer: artUrl('cat_cheer.png'),
      oops: artUrl('cat_oops.png')
    };
    var guideFaceFb = {point: '🐱', cheer: '😺', oops: '😿'};
    var guideCatImg = null;
    if (elGuideCat) {
      var initGuideUrl = guideFaceUrls.point || guideFaceUrls.cheer || guideFaceUrls.oops;
      if (initGuideUrl) {
        guideCatImg = mkImg(initGuideUrl);
        elGuideCat.appendChild(guideCatImg);
      } else {
        elGuideCat.textContent = guideFaceFb.point;
      }
    }

    var toastTk = 0;
    var fxTk = 0;
    var fxTimer = 0;
    var bannerTk = 0;
    var bannerActive = false;
    var lastCueSig = '';
    var lastGuideId = null;
    var lastGuideText = '';
    var lastGuideFace = 'point';
    var guideHideTimer = 0;
    var guidePopTimer = 0;
    var descTk = 0;
    var descHideT = 0;
    var missToastAt = -99999;

    var selectedWorld = 1;
    var userPickedWorld = false;
    var needStarHighlight = false;
    var worldLockMsg = '';
    var sheetStageId = null;
    var continueId = '1-1';
    var clearTk = 0;
    var clearOpenedAt = -99999;
    var overOpenedAt = -99999;

    var homeOpen = false;
    var mapOpen = false;
    var stageSheetOpen = false;
    var clearOpen = false;
    var overOpen = false;
    var guideOpen = false;
    var recordsOpen = false;
    var settingsOpen = false;
    var pauseOpen = false;
    var exitOpen = false;
    var descOpen = false;
    var guideFilled = false;
    var sheetId = null;          // 'shop' | 'gift' | 'ach'

    // 3칸 고정 슬롯 DOM
    var slotNodes = [];
    var lastSlotSig = '';
    var lastSlotOfId = {};
    if (elSlots) {
      while (elSlots.firstChild) elSlots.removeChild(elSlots.firstChild);
      for (var si = 0; si < C.SLOT_CAP; si++) {
        var box = document.createElement('div');
        box.setAttribute('data-slot', String(si));
        box.className = 'slot empty';
        box.setAttribute('aria-label', '빈 슬롯');
        var plusEl = document.createElement('span');
        plusEl.textContent = '+';
        var autoEl = mkSpan('slot-auto', '자동');
        var icoEl = mkSpan('slot-icon', '');
        var nameEl = mkSpan('slot-name', '');
        var durEl = mkSpan('slot-dur', '');
        autoEl.style.display = 'none';
        icoEl.style.display = 'none';
        nameEl.style.display = 'none';
        durEl.style.display = 'none';
        box.appendChild(plusEl);
        box.appendChild(autoEl);
        box.appendChild(icoEl);
        box.appendChild(nameEl);
        box.appendChild(durEl);
        elSlots.appendChild(box);
        slotNodes.push({box: box, plus: plusEl, auto: autoEl, ico: icoEl, name: nameEl, dur: durEl});
      }
    }

    function isPlayingView() {
      return !homeOpen && !mapOpen && !stageSheetOpen && !clearOpen && !overOpen &&
        !guideOpen && !recordsOpen && !settingsOpen && !pauseOpen && !exitOpen && !sheetId;
    }

    function showFxParts(parts, tone, opts) {
      if (!fxLineEl || !parts || !parts.length) return;
      opts = opts || {};
      while (fxLineEl.firstChild) fxLineEl.removeChild(fxLineEl.firstChild);
      for (var i = 0; i < parts.length; i++) {
        var pt = parts[i];
        if (!pt || !pt.text) continue;
        if (fxLineEl.firstChild) {
          fxLineEl.appendChild(mkSpan('fx-sep', '·'));
        }
        var partWrap = document.createElement('span');
        partWrap.className = 'fx-part';
        if (pt.itemId) {
          var it = HBCore.itemById(pt.itemId);
          if (it) {
            var ic = document.createElement('span');
            ic.className = 'fx-item-ic';
            setItemGraphic(ic, it);
            partWrap.appendChild(ic);
          }
        }
        var txtSpan = document.createElement('span');
        setMixedText(txtSpan, pt.text);
        partWrap.appendChild(txtSpan);
        fxLineEl.appendChild(partWrap);
      }
      var perfCombo = (opts.perfectCombo && opts.perfectCombo > 0) ? opts.perfectCombo : 0;
      var scaleVal = perfCombo > 0 ? Math.min(1.35, 1 + Math.max(0, perfCombo - 1) * 0.045) : 1;
      fxLineEl.style.setProperty('--fx-scale', scaleVal.toFixed(3));

      var cls = 'fx-line on';
      if (tone === 'gold') cls += ' gold';
      else if (tone === 'warn') cls += ' warn';
      if (perfCombo > 0) {
        fxLineEl.className = cls;
        if (fxLineEl.offsetWidth === 0) { /* reflow */ }
        fxLineEl.className = cls + ' perf-stamp';
      } else {
        fxLineEl.className = cls;
      }

      var tk = ++fxTk;
      try { clearTimeout(fxTimer); } catch (e0) {}
      fxTimer = setTimeout(function () {
        if (tk === fxTk && fxLineEl) {
          fxLineEl.classList.remove('on');
          fxLineEl.classList.remove('perf-stamp');
        }
      }, perfCombo > 0 ? 850 : 750);
    }

    function showFx(text, tone, opts) {
      if (!text) return;
      opts = opts || {};
      showFxParts([{text: text, itemId: opts.itemId || null}], tone, opts);
    }

    function hideFx() {
      fxTk += 1;
      try { clearTimeout(fxTimer); } catch (e0) {}
      if (fxLineEl) {
        fxLineEl.classList.remove('on');
        fxLineEl.classList.remove('perf-stamp');
      }
    }

    function toast(text) {
      if (!text) return;
      if (isPlayingView()) {
        showFx(text, 'info');
        return;
      }
      if (!toastEl) return;
      setMixedText(toastEl, text);
      toastEl.classList.add('on');
      var tk = ++toastTk;
      setTimeout(function () {
        if (tk === toastTk) toastEl.classList.remove('on');
      }, 1500);
    }

    function setGuideFace(face) {
      var f = (face === 'cheer' || face === 'oops') ? face : 'point';
      if (f === lastGuideFace) return;
      lastGuideFace = f;
      if (!elGuideCat) return;
      var u = guideFaceUrls[f] || guideFaceUrls.point;
      if (u && guideCatImg) {
        guideCatImg.src = u;
      } else if (u) {
        elGuideCat.textContent = '';
        guideCatImg = mkImg(u);
        elGuideCat.appendChild(guideCatImg);
      } else {
        elGuideCat.textContent = guideFaceFb[f] || guideFaceFb.point;
      }
    }

    function renderGuide(msg, immediate) {
      var nextId = (msg && msg.text) ? (msg.id !== undefined && msg.id !== null ? String(msg.id) : '') : null;
      var nextText = (msg && msg.text) ? String(msg.text) : '';
      var nextFace = (msg && msg.text && msg.face) ? msg.face : 'point';
      var nextTone = (msg && msg.text && msg.tone) ? msg.tone : 'normal';

      if (!immediate && nextId === lastGuideId && nextText === lastGuideText) {
        return;
      }

      var wasOpen = (lastGuideId !== null && lastGuideText !== '');
      lastGuideId = nextId;
      lastGuideText = nextText;

      try { clearTimeout(guideHideTimer); } catch (e0) {}
      try { clearTimeout(guidePopTimer); } catch (e1) {}

      setGuideFace(nextFace);

      if (!elGuideBubble || !elGuideText) return;

      if (nextId === null || !nextText) {
        elGuideBubble.classList.remove('on');
        elGuideBubble.classList.remove('pop');
        if (immediate) {
          elGuideText.textContent = '';
          elGuideBubble.className = 'guide-bubble';
        } else {
          guideHideTimer = setTimeout(function () {
            if (lastGuideId === null && elGuideText) {
              elGuideText.textContent = '';
            }
          }, 160);
        }
        return;
      }

      var toneCls = nextTone === 'cheer' ? ' tone-cheer' : (nextTone === 'warn' ? ' tone-warn' : '');
      elGuideText.textContent = nextText;
      if (wasOpen) {
        elGuideBubble.className = 'guide-bubble' + toneCls + ' on';
        if (elGuideBubble.offsetWidth === 0) { /* reflow */ }
        elGuideBubble.className = 'guide-bubble' + toneCls + ' on pop';
        guidePopTimer = setTimeout(function () {
          if (elGuideBubble && elGuideBubble.classList) elGuideBubble.classList.remove('pop');
        }, 190);
      } else {
        elGuideBubble.className = 'guide-bubble' + toneCls + ' on';
      }
    }

    function setItemHint(text, durMs, strong) {
      if (!text) return;
      var msg = {
        id: 'item',
        text: String(text),
        p: 2,
        face: strong ? 'cheer' : 'point',
        tone: strong ? 'cheer' : 'normal'
      };
      if (onGuideSay) {
        onGuideSay(msg);
      } else {
        renderGuide(msg);
      }
    }

    function hideNextZoneCue() {
      lastCueSig = '';
      if (nextZoneCueEl) nextZoneCueEl.hidden = true;
    }

    function renderNextZoneCue(simState, opts) {
      if (!nextZoneCueEl) return;
      var stId = simState ? simState.stageId : null;
      var z = (!stId && simState) ? simState.zone : null;
      var isOver = !!(opts && opts.isOver);
      if (!z || isOver || simState.phase === 'over' || !isPlayingView() || bannerActive) {
        hideNextZoneCue();
        return;
      }
      var curFloor = (simState.floors || 0) + 1;
      if (curFloor < (z.to - 1) || curFloor > z.to) {
        hideNextZoneCue();
        return;
      }
      var seed = (opts && opts.seed !== undefined && opts.seed !== null) ? opts.seed : getSeed();
      var nz = queryZone(seed, z.to + 1);
      if (!nz || !nz.hazards || !nz.hazards.length) {
        hideNextZoneCue();
        return;
      }
      var nzName = zoneDisplayName(nz);
      var sig = (nz.index || 0) + ':' + nz.hazards.join('+') + ':' + nzName;
      nextZoneCueEl.hidden = false;
      if (sig === lastCueSig) return;
      lastCueSig = sig;

      while (nextZoneCueEl.firstChild) nextZoneCueEl.removeChild(nextZoneCueEl.firstChild);
      nextZoneCueEl.appendChild(mkSpan('hz-lbl', '다음:'));
      for (var i = 0; i < nz.hazards.length; i++) {
        if (i > 0) nextZoneCueEl.appendChild(mkSpan('hz-plus', '+'));
        nextZoneCueEl.appendChild(makeHazardIcon(nz.hazards[i], 'hz-ic'));
      }
      nextZoneCueEl.appendChild(mkSpan('hz-name', nzName));
    }

    function showZoneBanner(ev) {
      if (!bannerEl || !ev) return;
      var hz = ev.hazards || [];
      if (bannerIconsEl) {
        while (bannerIconsEl.firstChild) bannerIconsEl.removeChild(bannerIconsEl.firstChild);
        if (hz.length > 0) {
          bannerIconsEl.hidden = false;
          for (var i = 0; i < hz.length; i++) {
            if (i > 0) bannerIconsEl.appendChild(mkSpan('banner-plus', '+'));
            bannerIconsEl.appendChild(makeHazardIcon(hz[i], 'banner-ic'));
          }
        } else {
          bannerIconsEl.hidden = true;
        }
      }
      var title = zoneDisplayName(ev);
      var sub = '';
      if (hz.length === 1) {
        sub = hazardMeta(hz[0]).tip;
      } else if (hz.length >= 2) {
        sub = '두 장애물이 함께 와요';
      }
      if (bannerTitle) {
        while (bannerTitle.firstChild) bannerTitle.removeChild(bannerTitle.firstChild);
        bannerTitle.appendChild(mkSpan('banner-title-main', title));
        if (typeof ev.speed === 'number' && isFinite(ev.speed) && ev.speed > 0) {
          var sp = Math.round(ev.speed * 100) / 100;
          var spStr = (sp % 1 === 0) ? sp.toFixed(1) : String(sp);
          var spEl = mkSpan('banner-speed', '');
          setMixedText(spEl, '속도 ×' + spStr);
          bannerTitle.appendChild(spEl);
        }
      }
      if (bannerSub) bannerSub.textContent = sub;
      bannerEl.classList.remove('milestone');
      bannerEl.classList.add('on');
      bannerActive = true;
      hideNextZoneCue();
      syncBonusPipsBanner();
      var tk = ++bannerTk;
      setTimeout(function () {
        if (tk === bannerTk) {
          bannerActive = false;
          bannerEl.classList.remove('on');
          syncBonusPipsBanner();
        }
      }, 1200);
    }

    function showStageBanner(index, name, climate) {
      if (!bannerEl) return;
      if (bannerIconsEl) bannerIconsEl.hidden = true;
      if (bannerTitle) bannerTitle.textContent = 'STAGE ' + index + ' · ' + name;
      if (bannerSub) bannerSub.textContent = index === 7 ? climateLabel(climate) : (STAGE_SUB[index - 1] || '');
      bannerEl.classList.remove('milestone');
      bannerEl.classList.add('on');
      bannerActive = true;
      syncBonusPipsBanner();
      var tk = ++bannerTk;
      setTimeout(function () {
        if (tk === bannerTk) {
          bannerActive = false;
          bannerEl.classList.remove('on');
          syncBonusPipsBanner();
        }
      }, 1200);
    }

    function hideBanner() {
      bannerTk += 1;
      bannerActive = false;
      if (bannerEl) bannerEl.classList.remove('on');
      syncBonusPipsBanner();
    }

    function setGolden(on) {
      if (!appEl) return;
      if (on) appEl.classList.add('golden');
      else appEl.classList.remove('golden');
    }

    function updateGoldBar(simState) {
      if (!elGoldBar) return;
      var golden = simState && simState.golden;
      if (golden) {
        elGoldBar.classList.add('active');
        var rem = Math.max(0, golden.until - simState.tick);
        var pct = Math.min(100, (rem / (golden.span || C.GOLDEN_TICKS)) * 100);
        if (elGoldFill) elGoldFill.style.width = pct.toFixed(1) + '%';
        if (elGoldText) setMixedText(elGoldText, '황금!');
      } else {
        elGoldBar.classList.remove('active');
        var g = simState ? (simState.gauge || 0) : 0;
        var gp = Math.min(100, Math.max(0, g));
        if (elGoldFill) elGoldFill.style.width = gp.toFixed(0) + '%';
        if (elGoldText) setMixedText(elGoldText, Math.round(gp) + '%');
      }
    }

    function shouldHideBonusPipsForBanner() {
      if (!bannerActive || !elBonusPips || elBonusPips.classList.contains('hide')) return false;
      var w = (appEl && appEl.clientWidth > 0)
        ? appEl.clientWidth
        : ((typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : 390);
      if (w <= 350) return true;
      if (bannerEl && elBonusPips.getBoundingClientRect && bannerEl.getBoundingClientRect) {
        try {
          var wasHidden = elBonusPips.classList.contains('banner-hide');
          if (wasHidden) elBonusPips.classList.remove('banner-hide');
          var r1 = elBonusPips.getBoundingClientRect();
          var r2 = bannerEl.getBoundingClientRect();
          if (wasHidden) elBonusPips.classList.add('banner-hide');
          if (r1.width > 0 && r1.height > 0 && r2.width > 0 && r2.height > 0) {
            if (!(r1.right <= r2.left || r1.left >= r2.right || r1.bottom <= r2.top || r1.top >= r2.bottom)) {
              return true;
            }
          }
        } catch (eBp) {}
      }
      return false;
    }

    function syncBonusPipsBanner() {
      if (!elBonusPips) return;
      var hideForBanner = shouldHideBonusPipsForBanner();
      if (hideForBanner) elBonusPips.classList.add('banner-hide');
      else elBonusPips.classList.remove('banner-hide');
      if (appEl) {
        var visible = !elBonusPips.classList.contains('hide') && !elBonusPips.classList.contains('banner-hide');
        if (visible) appEl.classList.add('has-bonus-pips');
        else appEl.classList.remove('has-bonus-pips');
      }
    }

    function updateBonusPips(simState, isOver) {
      if (!elBonusPips) return;
      var isEndless = !!(simState && !simState.stageId);
      // 다섯 번째 별은 10층, 마지막(일곱 번째) 별은 20층 상자
      var streak = (simState && typeof simState.bigStreak === 'number') ? Math.floor(simState.bigStreak) : 0;
      streak = Math.max(0, Math.min(bonusPipNodes.length, streak));
      var show = isEndless && !isOver && !homeOpen && !mapOpen && simState.phase !== 'over' && streak >= 1;
      var sig = (show ? 'show:' : 'hide:') + (show ? streak : 0);
      if (sig !== lastBonusPipsSig) {
        lastBonusPipsSig = sig;
        if (show) {
          elBonusPips.classList.remove('hide');
          for (var i = 0; i < bonusPipNodes.length; i++) {
            if (i < streak) bonusPipNodes[i].classList.add('on');
            else bonusPipNodes[i].classList.remove('on');
          }
        } else {
          elBonusPips.classList.add('hide');
          for (var j = 0; j < bonusPipNodes.length; j++) {
            bonusPipNodes[j].classList.remove('on');
          }
        }
      }
      syncBonusPipsBanner();
    }

    function renderHud(simState, opts) {
      opts = opts || {};
      var pop = !!opts.pop;
      var isOver = !!opts.isOver;
      var frozen = opts.frozenHud || null;

      if (bannerActive && simState && simState.phase === 'fly' && simState.fly && simState.fly.high > 1) {
        hideBanner();
      }

      var sc = frozen ? frozen.score : (simState ? simState.score : 0);
      var fl = frozen ? frozen.floors : (simState ? simState.floors : 0);
      var cb = frozen ? frozen.combo : (simState ? simState.combo : 0);
      var stId = simState ? simState.stageId : null;
      var stDef = stId ? HBStages.get(stId) : null;
      var goal = simState ? simState.goal : null;

      if (elScore) elScore.textContent = String(sc);
      renderHudCat(stId ? 0 : fl);
      if (pop && elScore) bump(elScore, 'pop');

      if (elCombo) {
        var m = HBCore.comboMult(cb);
        if (m > 1) {
          elCombo.hidden = false;
          elCombo.textContent = '×' + m;
          if (pop) bump(elCombo, 'pop');
        } else {
          elCombo.hidden = true;
        }
      }

      if (elGoalBar) {
        if (stDef && goal) {
          elGoalBar.classList.remove('endless');
          var lbl = '목표';
          var txt = goal.have + '/' + goal.need;
          var pct = goal.need > 0 ? Math.min(100, (goal.have / goal.need) * 100) : 0;
          var warn = false;

          if (goal.t === 'height') {
            lbl = stDef.id + ' 높이';
            txt = goal.have + '/' + goal.need + '층';
          } else if (goal.t === 'perfect') {
            lbl = 'PERFECT';
            txt = goal.have + '/' + goal.need;
          } else if (goal.t === 'contact') {
            lbl = stDef.max ? ('원터치 · ' + fl + '/' + stDef.max + '층') : '원터치';
            txt = goal.have + '/' + goal.need;
            if (stDef.max && (stDef.max - fl) <= Math.max(0, goal.need - goal.have)) warn = true;
          } else if (goal.t === 'width') {
            var curW = Math.round(simState.topW || 0);
            var reqW = stDef.goal.w || 80;
            lbl = '폭 ' + curW + '/' + reqW;
            txt = goal.have + '/' + goal.need + '층';
            warn = curW < reqW;
          } else if (goal.t === 'cargo') {
            lbl = '짐 (' + fl + '/' + stDef.goal.n + '층)';
            txt = goal.have + '/' + goal.need + '개';
          }

          if (warn) elGoalBar.classList.add('warn');
          else elGoalBar.classList.remove('warn');
          if (elGoalLabel) {
            elGoalLabel.hidden = false;
            setMixedText(elGoalLabel, lbl);
          }
          if (elGoalText) setMixedText(elGoalText, txt);
          if (elGoalFill) elGoalFill.style.width = pct.toFixed(1) + '%';
          if (elGoalZone) elGoalZone.hidden = true;
          hideNextZoneCue();
        } else {
          elGoalBar.classList.add('endless');
          elGoalBar.classList.remove('warn');
          var z = simState ? simState.zone : null;
          if (elGoalLabel) {
            elGoalLabel.hidden = true;
            elGoalLabel.textContent = '';
          }
          if (elGoalText) setMixedText(elGoalText, fl + '층 · ' + HBCore.heightText(fl));
          if (z) {
            var zFrom = z.from || 1;
            var zTo = z.to || zFrom;
            var zLen = Math.max(1, zTo - zFrom + 1);
            var zDone = fl - (zFrom - 1);
            if (zDone < 0) zDone = 0;
            if (zDone > zLen) zDone = zLen;
            var zPct = (zDone / zLen) * 100;
            if (elGoalFill) elGoalFill.style.width = zPct.toFixed(1) + '%';
            var zName = zoneDisplayName(z);
            if (simState && simState.climate && !simState.gale && HBCore.hasClimate(simState.climate, 'wind')) {
              zName += (simState.windDir > 0 ? ' →' : ' ←');
            }
            if (elGoalZone) {
              elGoalZone.hidden = false;
              setMixedText(elGoalZone, zName);
            }
          } else {
            var cl = (simState && simState.climate) ? simState.climate : ['none'];
            var eSub = (simState && simState.stage && simState.stage.name) ? simState.stage.name : '준비';
            if (cl && cl[0] && cl[0] !== 'none') {
              eSub = (CL_IC[cl[0]] || '') + ' ' + climateLabel(cl);
              if (HBCore.hasClimate(cl, 'wind')) {
                eSub += (simState.windDir > 0 ? ' →' : ' ←');
              }
            }
            var step10 = fl % C.STAGE_FLOORS;
            if (elGoalFill) elGoalFill.style.width = ((step10 / C.STAGE_FLOORS) * 100).toFixed(1) + '%';
            if (elGoalZone) {
              elGoalZone.hidden = false;
              setMixedText(elGoalZone, eSub);
            }
          }
          renderNextZoneCue(simState, opts);
        }
      }

      if (!frozen) updateBonusPips(simState, isOver);
      updateGoldBar(simState);
      setGolden(!isOver && !!(simState && simState.golden));
      renderSlots(simState ? simState.inv : [], simState);

      if (pauseOpen) {
        setText('pauseCoins', String(opts.totalCoins !== undefined ? opts.totalCoins : getSave().coins));
      }
    }

    function isItemActiveForFloor(id, simState) {
      if (!simState || simState.phase === 'over') return false;
      if (id === 'slow' || id === 'precision' || id === 'magnet' || id === 'glue' || id === 'combo3' || id === 'shield') return true;
      if (id === 'timestop') return !!simState.still;
      if (id === 'fireglove') {
        return !!(HBCore.hasClimate(simState.climate, 'fire') ||
          (simState.zone && hasHazard(simState.zone.hazards, 'fire')));
      }
      if (id === 'antislip') {
        return !!(HBCore.hasClimate(simState.climate, 'snow') ||
          (simState.zone && hasHazard(simState.zone.hazards, 'snow')));
      }
      return false;
    }

    function renderSlots(inv, simState) {
      if (!slotNodes.length) return;
      inv = inv || [];
      var sigParts = [];
      var actives = [];
      var i, e, it, node, act;
      for (i = 0; i < C.SLOT_CAP; i++) {
        e = inv[i];
        act = (e && simState) ? isItemActiveForFloor(e.id, simState) : false;
        actives.push(act);
        sigParts.push(e ? (e.id + ':' + e.dur + (act ? ':1' : ':0')) : '-');
      }
      var sig = sigParts.join('|');
      if (sig === lastSlotSig) return;
      lastSlotSig = sig;

      for (i = 0; i < C.SLOT_CAP; i++) {
        node = slotNodes[i];
        e = inv[i];
        it = e ? HBCore.itemById(e.id) : null;
        if (it) {
          lastSlotOfId[it.id] = i;
          var useTxt = itemUseText(it);
          node.box.className = actives[i] ? 'slot on active-glow' : 'slot on';
          node.box.style.setProperty('--accent', it.accent);
          node.box.setAttribute('aria-label', it.name + ' · ' + useTxt + ' · ' + durText(it, e.dur) + ' · 자동');
          node.plus.style.display = 'none';
          setItemGraphic(node.ico, it);
          node.name.textContent = useTxt;
          setMixedText(node.dur, durText(it, e.dur));
          node.auto.style.display = '';
          node.ico.style.display = '';
          node.name.style.display = '';
          node.dur.style.display = '';
        } else {
          node.box.className = 'slot empty';
          node.box.style.removeProperty('--accent');
          node.box.setAttribute('aria-label', '빈 슬롯');
          node.plus.style.display = '';
          node.auto.style.display = 'none';
          node.ico.style.display = 'none';
          node.name.style.display = 'none';
          node.dur.style.display = 'none';
        }
      }
    }

    function slotAnim(idx, cls, ms) {
      if (idx < 0 || idx >= slotNodes.length) return;
      var el = slotNodes[idx].box;
      if (!el || !el.classList) return;
      el.classList.remove(cls);
      if (el.offsetWidth === 0) { /* reflow */ }
      el.classList.add(cls);
      setTimeout(function () {
        try { el.classList.remove(cls); } catch (e) {}
      }, ms || 560);
    }

    function onItemPick(ev, simState) {
      var item = HBCore.itemById(ev.id);
      if (!item && ev.id === 'bonus') item = BONUS_ITEM_FALLBACK;
      if (!item) return;
      var useTxt = itemUseText(item);
      if (ev.id === 'gold') {
        setItemHint(itemDidText(item), 2000, true);
        showFxParts([{text: '황금 스타 +' + C.GOLDEN_POINTS, itemId: 'gold'}], 'gold');
        return;
      }
      if (ev.id === 'bonus') {
        setItemHint(itemDidText(item), 2000, true);
        showFxParts([{text: item.name || '보너스 상자', itemId: 'bonus'}], 'gold');
        return;
      }
      if (ev.id === 'bomb') return;     // 터졌는지 막았는지는 뒤따르는 이벤트(HBCues)가 알린다
      if (!(item.dur > 0) && ev.id !== 'ticket' && ev.id !== 'expand') {
        setItemHint(itemDidText(item), 2200, true);
        showFxParts([{text: item.name, itemId: ev.id}], 'gold');
        return;
      }
      if (ev.id === 'ticket') {
        setItemHint(itemDidText(item), 2400, true);
        showFxParts([{text: '이어하기권 +1', itemId: 'ticket'}], 'gold');
        return;
      }
      if (ev.id === 'expand') {
        setItemHint(itemDidText(item), 2000, true);
        showFxParts([{text: '판 넓히기 적용', itemId: 'expand'}], 'info');
        return;
      }
      setItemHint(item.name + ': ' + useTxt + ' · 저절로 써져요', 2500, false);
      var inv = simState ? simState.inv : [];
      renderSlots(inv, simState);
      if (ev.mode === 'charge') {
        slotAnim(ev.slot, 'pop', 380);
      } else if (ev.mode === 'new') {
        slotAnim(ev.slot, 'pop', 380);
      } else if (ev.mode === 'replace') {
        var old = HBCore.itemById(ev.replaced);
        showFxParts([{text: (old ? old.short : '?') + ' → ' + item.short + ' 교체', itemId: item.id}], 'info');
        slotAnim(ev.slot, 'replaced', 600);
      }
    }

    function onItemMiss() {
      var t = nowMs();
      if (t - missToastAt >= 2000) {
        missToastAt = t;
        showFx('아이템을 놓쳤어요', 'info');
      }
    }

    function onItemUse(ev, simState) {
      var inv = simState ? simState.inv : [];
      var usedIdx = -1;
      var i;
      for (i = 0; i < inv.length; i++) {
        if (inv[i] && inv[i].id === ev.id) { usedIdx = i; break; }
      }
      if (usedIdx < 0 && Object.prototype.hasOwnProperty.call(lastSlotOfId, ev.id)) {
        usedIdx = lastSlotOfId[ev.id];
      }
      renderSlots(inv, simState);
      if (usedIdx >= 0) slotAnim(usedIdx, 'used-flash', 500);
      var item = HBCore.itemById(ev.id);
      if (item) {
        setItemHint(itemDidText(item), 2000, true);
      }
    }

    /* ---------- 홈 화면 (#home): 타이틀 그림이 이어지는 한 장면. 큰 버튼 하나, 미션, 아래 메뉴 네 개 ---------- */
    function renderHome(save) {
      save = save || getSave();
      var maxStars = (HBStages.list ? HBStages.list.length : 16) * 3;
      var target = continueTarget(save);
      continueId = target ? target.id : '1-1';
      var best = save.bestFloor || 0;
      var next = HBCore.nextLandmark(best);
      var rival = getRival();

      setText('homeCoins', commas(save.coins || 0));
      setMixedById('homeMissionNext', target ? (target.id + ' · ' + target.name) : '모두 완료');
      setText('homeCrowns', HBSave.starCount(save) + '/' + maxStars);

      setShown('homeBest', best > 0);
      setMixedById('homeBestFloor', best + '층');
      setMixedById('homeBestHeight', HBCore.heightText(best));
      setShown('homeNext', best > 0 && !!next);
      if (next) {
        HBBadge.fill($('homeNextIc'), next.id, false);
        setMixedById('homeNextFloor', Math.ceil(next.m / C.M_PER_FLOOR) + '층');
        setText('homeNextName', next.name);
      }
      setShown('homeRival', rival > 0);
      setMixedById('homeRival', rival >= best ? '친구 기록 ' + rival + '층에 도전해요!' : '친구 기록 ' + rival + '층을 넘었어요!');

      renderRank($('homeRank'), save);
      renderHomeCat(best);
      renderBoosts();
      setDot('dotGift', HBMeta.canAttend(save, getDay()));
      var buy = HBMeta.nextBuy(save);
      setDot('dotShop', !!buy && !buy.left);

      if (mapOpen) {
        renderMap(save);
      }
    }

    function setDot(id, on) {
      var el = $(id);
      if (el) el.hidden = !on;
    }

    function emptyEl(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }

    function coinTag(n, cls) {
      var sp = mkSpan(cls || 'coin-tag', '');
      var ic = mkSpan('meta-ic', '');
      setCoinGraphic(ic);
      sp.appendChild(ic);
      sp.appendChild(mkSpan('num', typeof n === 'number' ? commas(n) : String(n)));
      return sp;
    }

    /* ---------- 고양이 등급 ---------- */
    var hudCatAt = -2;
    // 놀이 화면 왼쪽 위: 지금까지의 최고 층과 이번 판 층 가운데 높은 쪽의 등급
    function renderHudCat(floors) {
      var i = HBMeta.catIndex(Math.max(getSave().bestFloor || 0, floors || 0));
      if (i === hudCatAt) return;
      hudCatAt = i;
      var el = $('hudCat');
      if (!el) return;
      el.hidden = i < 0;
      if (i < 0) return;
      HBBadge.rank(el, HBMeta.CATS[i].id, true);
      el.setAttribute('aria-label', '고양이 등급 ' + HBMeta.CATS[i].name);
      bump(el, 'pop');
    }

    function renderHomeCat(best) {
      var el = $('homeCat');
      if (!el) return;
      var i = HBMeta.catIndex(best);
      HBBadge.rank(el, HBMeta.CATS[Math.max(0, i)].id, i >= 0);
      el.classList.toggle('off', i < 0);
      el.setAttribute('aria-label', i < 0 ? '고양이 등급: 아직 없음. 등급 보기' : '고양이 등급: ' + HBMeta.CATS[i].name + '. 등급 보기');
    }

    function renderCats(best) {
      var g = $('catGrid');
      var now = HBMeta.catIndex(best);
      emptyEl(g);
      for (var i = 0; g && i < HBMeta.CATS.length; i++) {
        var k = HBMeta.CATS[i];
        var c = document.createElement('div');
        c.className = 'cat-cell' + (i <= now ? ' got' : '') + (i === now ? ' now' : '') + (i === now + 1 ? ' next' : '');
        var ic = mkSpan('cat-ico', '');
        HBBadge.rank(ic, k.id, i <= now);
        c.appendChild(ic);
        c.appendChild(mkSpan('cat-name', k.name));
        c.appendChild(mkSpan('cat-at num', commas(k.at) + '층'));
        g.appendChild(c);
      }
      var nx = HBMeta.CATS[now + 1];
      setMixedById('catNext', nx ? nx.name + '까지 ' + commas(nx.at - (best || 0)) + '층 남았어요' : '가장 높은 등급이에요!');
    }

    function renderRank(el, save) {
      if (!el) return;
      var r = HBMeta.rankInfo(save);
      el.querySelector('.rank-name').textContent = r.name;
      el.querySelector('.rank-bar i').style.width = r.pct + '%';
      setMixedText(el.querySelector('.rank-left'), r.next ? (r.left + '층 남음') : '가장 높은 등급');
    }

    /* ---------- 상점 · 선물 (놀이 중에는 열지 않는다) ---------- */
    function openSheet(id) {
      var el = $(id);
      if (!el) return;
      closeItemDesc();
      sheetId = id;
      if (id === 'shop') renderShop(shopTab);
      else if (id === 'howto') renderHowto('stack');
      else if (id === 'share') HBCard.draw($('shareCard'), getShareInfo());
      else renderGift(false);
      el.classList.add('on');
      onModalChange();
    }

    function closeSheet() {
      if (!sheetId) return;
      var el = $(sheetId);
      if (el) el.classList.remove('on');
      if (sheetId === 'howto') HBHowto.stop();
      sheetId = null;
      onModalChange();
    }

    function renderHowto(tab) {
      HBHowto.show($('howtoTabs'), $('howtoBody'), tab, {
        pals: HBView.skinPal(getSave().skin),
        fillItem: function (box, it) { setItemGraphic(box, it); },
        hazardIcon: function (id) { return makeHazardIcon(id, 'ht-ic'); },
        specialIcon: function (box, id) { HBBadge.mark(box, id); }
      }, function (next) {
        onUiClick();
        renderHowto(next);
      });
    }

    function ticketTag(n) {
      var sp = mkSpan('coin-tag ticket-tag', '');
      var ic = mkSpan('meta-ic', '');
      setItemGraphic(ic, HBCore.itemById('ticket'));
      sp.appendChild(ic);
      sp.appendChild(mkSpan('num', n));
      return sp;
    }

    /* 상점: 탭 세 개. 모두 스타로 바로 산다 */
    var SHOP_TABS = [['skin', '판 꾸미기'], ['perk', '성 키우기'], ['item', '아이템']];
    var shopTab = 'skin';

    // 탭 줄 하나를 그린다. list: [[id, 이름]]
    function fillTabs(boxId, list, now, pick) {
      var box = $(boxId);
      emptyEl(box);
      for (var i = 0; box && i < list.length; i++) {
        (function (t) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'ht-tab' + (t[0] === now ? ' on' : '');
          b.setAttribute('role', 'tab');
          b.setAttribute('aria-selected', t[0] === now ? 'true' : 'false');
          b.setAttribute('data-tab', t[0]);
          b.textContent = t[1];
          b.addEventListener('click', function (e) {
            e.stopPropagation();
            onUiClick();
            pick(t[0]);
          });
          box.appendChild(b);
        })(list[i]);
      }
    }

    function shortToast(price) { toast('스타 ' + commas(price - getSave().coins) + '개가 더 필요해요'); }

    // 살 물건 한 줄. o: {icon, name, tag, why, gives, price, was, off, done, onBuy}
    function goodRow(o) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'shop-good' + (o.short ? ' short' : '');
      b.disabled = !!o.done;
      b.setAttribute('data-good', o.id);
      var ic = mkSpan('good-ic', '');
      if (o.icon === 'skip') ic.appendChild(mkSpan('good-skip', '▶▶'));
      else setItemGraphic(ic, HBCore.itemById(o.icon));
      b.appendChild(ic);
      var tx = mkSpan('good-tx', '');
      var nm = mkSpan('good-name', o.name);
      if (o.tag) nm.appendChild(mkSpan('good-tag', o.tag));
      tx.appendChild(nm);
      var why = mkSpan('good-why', '');
      setMixedText(why, o.why);
      tx.appendChild(why);
      if (o.more) tx.appendChild(o.more);
      b.appendChild(tx);
      var pr = mkSpan('good-buy', '');
      if (o.was) pr.appendChild(mkSpan('good-was num', commas(o.was)));
      pr.appendChild(o.done ? mkSpan('good-price done', o.done) : (typeof o.price === 'number' ? coinTag(o.price, 'good-price') : mkSpan('good-price', o.price)));
      b.appendChild(pr);
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        o.onBuy();
      });
      return b;
    }

    // 스타로 사고 다시 그린 뒤 산 줄을 튀게 한다
    function buyRow(r, price, id) {
      if (r === 'short') { shortToast(price); return; }
      renderShop();
      var row = $('shopBody').querySelector('[data-good="' + id + '"]');
      if (row && r === 'bought') bump(row, 'got');
    }

    function perkMore(lv) {
      var dots = mkSpan('perk-dots', '');
      for (var d = 0; d < C.PERK_MAX; d++) dots.appendChild(mkSpan(d < lv ? 'on' : '', ''));
      return dots;
    }

    function givesTags(g) {
      var box = mkSpan('good-gives', '');
      if (g.tix) box.appendChild(ticketTag(g.tix + '장'));
      for (var k in g.boosts) {
        if (!Object.prototype.hasOwnProperty.call(g.boosts, k)) continue;
        box.appendChild(boostTag(k, '×' + g.boosts[k]));
      }
      return box;
    }

    function boostTag(id, text) {
      var bt = mkSpan('coin-tag', '');
      var bi = mkSpan('meta-ic', '');
      setItemGraphic(bi, HBCore.itemById(id));
      bt.appendChild(bi);
      bt.appendChild(mkSpan('num', text));
      return bt;
    }

    function perkText(p, lv) {
      var v = Math.round(p.step * lv * 10) / 10;
      return p.what + ' +' + v + p.unit;
    }

    function renderPerks(body, save) {
      HBMeta.PERKS.forEach(function (p) {
        var lv = HBMeta.perkLevel(save, p.id);
        var price = HBMeta.perkPrice(save, p.id);
        body.appendChild(goodRow({
          id: p.id, icon: p.icon, name: p.name, more: perkMore(lv), price: price, done: price ? '' : '끝까지 올렸어요',
          short: save.coins < price,
          why: price ? (lv ? perkText(p, lv) + ' → +' + Math.round(p.step * (lv + 1) * 10) / 10 + p.unit : perkText(p, 1)) : perkText(p, lv),
          onBuy: function () { buyRow(onPerk(p.id), price, p.id); }
        }));
      });
      body.appendChild(mkSpan('shop-note', '한 번 올리면 계속 남아요. 주춧돌은 첫 판도 조금 넓혀요. 폭과 시간은 무한 쌓기에서만 늘어요.'));
    }

    function renderItems(body, save) {
      var have = mkSpan('shop-have', '');
      have.appendChild(mkSpan('shop-have-t', '가진 것'));
      have.appendChild(ticketTag(HBMeta.ticketCount(save) + '장'));
      HBCore.BOOSTS.forEach(function (id) { have.appendChild(boostTag(id, HBMeta.boostCount(save, id) + '개')); });
      body.appendChild(have);
      HBShop.goods(save).forEach(function (p) {
        var set = !!p.give.tix + Object.keys(p.give.boosts || {}).length > 1;
        body.appendChild(goodRow({
          id: p.id, icon: p.icon, name: p.name, tag: p.tag, why: p.why, more: set ? givesTags(p.give) : null,
          price: p.price, was: set ? HBShop.worth(p) : 0, short: save.coins < p.price,
          onBuy: function () { buyRow(onGood(p.id), p.price, p.id); }
        }));
      });
      // 현금 상품은 결제를 연 뒤에만 나온다
      HBShop.list(save).forEach(function (p) {
        body.appendChild(goodRow({
          id: p.id, icon: p.icon, name: p.name, tag: p.tag, why: p.why, price: priceOf(p.sku) || '사기',
          onBuy: function () { onUiClick(); onBuy(p.id, function () { renderShop(); }); }
        }));
      });
    }

    function skinCard(sk, save) {
      var own = HBMeta.hasSkin(save, sk.id);
      var on = save.skin === sk.id;
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'skin-card' + (on ? ' on' : '') + (own ? ' own' : '') + (!own && save.coins < sk.price ? ' short' : '');
      card.setAttribute('data-good', sk.id);
      card.setAttribute('aria-label', sk.name + (on ? ' 쓰는 중' : (own ? ' 고르기' : ' 스타 ' + sk.price + '개')));
      var prev = mkSpan('skin-prev skin-' + sk.id, '');
      var pals = HBView.skinPal(sk.id);
      for (var k = 0; k < 3; k++) {
        var b = mkSpan('blk', '');
        var bd = mkSpan('body', '');
        bd.style.setProperty('--a', pals[(k * 2) % pals.length].a);
        bd.style.setProperty('--b', pals[(k * 2) % pals.length].b);
        bd.style.setProperty('--c', pals[(k * 2) % pals.length].c);
        b.appendChild(bd);
        prev.appendChild(b);
      }
      card.appendChild(prev);
      card.appendChild(mkSpan('skin-name', sk.name));
      if (on) card.appendChild(mkSpan('skin-state', '쓰는 중'));
      else if (own) card.appendChild(mkSpan('skin-state', '고르기'));
      else card.appendChild(coinTag(sk.price, 'coin-tag skin-price'));
      card.addEventListener('click', function (e) {
        if (e && e.stopPropagation) e.stopPropagation();
        buyRow(onSkin(sk.id), sk.price, sk.id);
      });
      return card;
    }

    function renderShop(tab) {
      var save = getSave();
      var body = $('shopBody');
      var moved = tab && tab !== shopTab;
      shopTab = tab || shopTab;
      setText('shopCoins', commas(save.coins || 0));
      fillTabs('shopTabs', SHOP_TABS, shopTab, renderShop);
      if (!body) return;
      emptyEl(body);
      if (shopTab === 'perk') renderPerks(body, save);
      else if (shopTab === 'item') renderItems(body, save);
      else {
        var grid = document.createElement('div');
        grid.className = 'shop-grid';
        HBMeta.SKINS.forEach(function (sk) { grid.appendChild(skinCard(sk, save)); });
        body.appendChild(grid);
      }
      if (moved) body.scrollTop = 0;
    }

    function goalRow(name, sub, p, n, done, coins) {
      var li = document.createElement('li');
      li.className = done ? 'goal-row done' : 'goal-row';
      var main = mkSpan('goal-main', '');
      var nm = mkSpan('goal-name', '');
      setMixedText(nm, name);
      main.appendChild(nm);
      if (sub) {
        var sb = mkSpan('goal-sub', '');
        setMixedText(sb, sub);
        main.appendChild(sb);
      }
      var bar = mkSpan('rank-bar', '');
      var fill = document.createElement('i');
      fill.style.width = Math.round(Math.min(1, p / n) * 100) + '%';
      bar.appendChild(fill);
      main.appendChild(bar);
      li.appendChild(main);
      var side = mkSpan('goal-side', '');
      if (done) side.appendChild(mkSpan('goal-check', '✓'));
      else {
        side.appendChild(coinTag('+' + coins));
        side.appendChild(mkSpan('goal-num num', p + '/' + n));
      }
      li.appendChild(side);
      return li;
    }

    function renderGift(justGot) {
      var save = getSave();
      var day = getDay();
      var can = HBMeta.canAttend(save, day);
      var cur = (can ? save.att.n : Math.max(0, save.att.n - 1)) % HBMeta.ATTEND.length;
      var row = $('stampRow');
      emptyEl(row);
      for (var i = 0; row && i < HBMeta.ATTEND.length; i++) {
        var got = i < cur || (i === cur && !can);
        var c = mkSpan('stamp' + (got ? ' got' : '') + (i === cur ? ' today' : '') + (i === HBMeta.ATTEND.length - 1 ? ' big' : ''), '');
        c.appendChild(mkSpan('stamp-day', (i + 1) + '번째'));
        var gift = HBMeta.ATTEND[i];
        if (gift.coins) c.appendChild(coinTag(gift.coins));
        if (gift.boost) c.appendChild(boostTag(gift.boost, '×1'));
        if (gift.tix) c.appendChild(ticketTag(gift.tix + '장'));
        if (got) c.appendChild(mkSpan('stamp-mark' + (justGot && i === cur ? ' hit' : ''), '✓'));
        row.appendChild(c);
      }
      var btn = $('btnAttend');
      if (btn) {
        btn.disabled = !can;
        btn.textContent = can ? '선물 받기' : '내일 또 만나요';
      }
      var ql = $('questList');
      emptyEl(ql);
      var qs = HBMeta.questList(save, day);
      for (var q = 0; ql && q < qs.length; q++) ql.appendChild(goalRow(qs[q].name, '', qs[q].p, qs[q].n, qs[q].done, HBMeta.QUEST_COINS));
    }

    // 타이틀 화면
    var titleEl = $('title');
    var titleOpen = !!(titleEl && titleEl.classList.contains('on'));
    function setupTitle() {
      if (!titleEl) return;
      if (appEl) appEl.classList.add('title-on');
      var parts = [['titleBg', 'title_bg.png', ''], ['titleTower', 'title_tower.png', ''], ['titleLogo', 'title_logo.png', '무한성 쌓기']];
      for (var i = 0; i < parts.length; i++) {
        var u = artUrl(parts[i][1]);
        var el = $(parts[i][0]);
        if (!u || !el) continue;
        emptyEl(el);
        var im = document.createElement('img');
        im.alt = parts[i][2];
        im.src = u;
        el.appendChild(im);
        el.classList.add('art');
      }
      setText('titleVer', 'v' + C.GAME_VERSION);
      titleEl.addEventListener('click', function (e) {
        if (closestSel(e.target, '#titleSound')) onTitleSound();
        else if (handlers.onTitle) handlers.onTitle();
      });
    }

    function titleSound(on) {
      var b = $('titleSound');
      if (b) b.hidden = !on;
    }

    function titleReady() {
      setText('titleTap', '탭해서 시작');
      if (titleEl) titleEl.classList.add('ready');
    }

    function hideTitle() {
      if (!titleOpen) return;
      titleOpen = false;
      titleEl.classList.remove('on');
      if (appEl) appEl.classList.remove('title-on');
      try { titleEl.blur(); } catch (e) {}
      // 다시 쓰지 않으므로 사라진 뒤 큰 그림을 메모리에서 내린다
      setTimeout(function () { if (titleEl.parentNode) titleEl.parentNode.removeChild(titleEl); }, 700);
    }
    setupTitle();

    // 홈 장면: 타이틀과 같은 그림을 쓴다
    [['homeBg', 'title_bg.png'], ['mapBg', 'title_bg.png'], ['homeTower', 'title_tower.png'], ['homeLogo', 'title_logo.png']].forEach(function (p) {
      var u = artUrl(p[1]);
      var el = $(p[0]);
      if (!u || !el) return;
      emptyEl(el);
      var im = mkImg(u);
      if (p[0] === 'homeLogo') im.alt = '무한성 쌓기';
      el.appendChild(im);
      el.classList.add('art');
    });

    // 내 장식장: 얻은 뱃지는 계속 남고, 못 얻은 자리는 자물쇠로 비워 둔다
    function renderCabinet() {
      var save = getSave();
      var list = HBMeta.badgeList(save);
      var next = HBCore.nextLandmark(save.bestFloor);
      var grid = $('badgeGrid');
      emptyEl(grid);
      for (var i = 0; grid && i < list.length; i++) {
        var b = list[i];
        var c = document.createElement('div');
        c.className = 'badge-cell' + (b.got ? ' got' : '') + (!b.got && next && next.id === b.id ? ' next' : '');
        var ic = mkSpan('badge-ico', '');
        HBBadge.fill(ic, b.id, b.got);
        c.appendChild(ic);
        c.appendChild(mkSpan('badge-m num', (b.m >= 1000 ? Math.floor(b.m / 1000) + ',' + ('00' + b.m % 1000).slice(-3) : b.m) + 'm'));
        c.appendChild(mkSpan('badge-name', b.name));
        if (!b.got) c.appendChild(coinTag('+' + b.coins));
        grid.appendChild(c);
      }
      renderCats(save.bestFloor);
      setMixedById('cabinetBest', '최고 높이 ' + HBCore.heightText(save.bestFloor));
      setMixedById('cabinetNext', next
        ? next.name + '까지 ' + (next.m - HBCore.heightOf(save.bestFloor)) + 'm'
        : '모든 랜드마크를 넘었어요!');
    }

    // 랜드마크를 넘은 순간: 판 위쪽 하늘에 뱃지와 글을 크게 띄운다
    var markQueue = [];
    var markTk = 0;
    function showLandmark(lm, isNew) {
      if (!lm) return;
      markQueue.push({lm: lm, isNew: isNew});
      if (markQueue.length === 1) nextLandmarkShow();
    }

    function showCatRank(cat) {
      markQueue.push({cat: cat, isNew: true});
      if (markQueue.length === 1) nextLandmarkShow();
    }

    function nextLandmarkShow() {
      var el = $('landmark');
      var q = markQueue[0];
      if (!el || !q) return;
      hideBanner();
      hideFx();
      if (q.cat) HBBadge.rank($('landmarkBadge'), q.cat.id, true);
      else HBBadge.fill($('landmarkBadge'), q.lm.id, true);
      setMixedById('landmarkText', q.cat ? commas(q.cat.at) + '층! 고양이가 ' + q.cat.name + (/[별장]$/.test(q.cat.name) ? '을' : '를') + ' 받았어요' : q.lm.text);
      $('landmarkNew').hidden = !q.isNew;
      $('landmarkNew').textContent = q.cat ? '등급 상승!' : '새 뱃지!';
      el.classList.remove('on');
      if (el.offsetWidth === 0) { /* reflow */ }
      el.classList.add('on');
      if (appEl) appEl.classList.add('landmark-on');
      var tk = ++markTk;
      setTimeout(function () {
        if (tk !== markTk) return;
        markQueue.shift();
        el.classList.remove('on');
        if (appEl) appEl.classList.remove('landmark-on');
        if (markQueue.length) nextLandmarkShow();
      }, 2800);
    }

    function hideLandmark() {
      markTk += 1;
      markQueue.length = 0;
      if (appEl) appEl.classList.remove('landmark-on');
      var el = $('landmark');
      if (el) el.classList.remove('on');
    }

    function renderAch() {
      var list = HBMeta.achList(getSave());
      var ul = $('achList');
      var i;
      emptyEl(ul);
      // 아직 못 이룬 것을 위에, 이룬 것을 아래에
      for (var pass = 0; ul && pass < 2; pass++) {
        for (i = 0; i < list.length; i++) {
          if (list[i].done === (pass === 1)) ul.appendChild(goalRow(list[i].name, list[i].desc, list[i].p, list[i].n, list[i].done, list[i].coins));
        }
      }
    }

    // 합계 안에 보상이 들어 있다는 것을 밝힌다: '쌓기 37 + 보상 150'
    function addSplit(el, total, rewards) {
      var got = 0;
      for (var i = 0; rewards && i < rewards.length; i++) got += rewards[i].coins || 0;
      if (got > 0 && total >= got) {
        var sp = mkSpan('earn-split', '');
        setMixedText(sp, '= 쌓기 ' + commas(total - got) + ' + 보상 ' + commas(got));
        el.appendChild(sp);
      }
    }

    // 결과 창의 스타와 보상 목록 (많으면 3줄까지)
    function renderEarn(coinId, listId, coins, rewards) {
      var ce = coinId ? $(coinId) : null;
      if (ce) {
        emptyEl(ce);
        ce.appendChild(coinTag('+' + (coins || 0)));
        ce.appendChild(mkSpan('', '스타'));
        addSplit(ce, coins || 0, rewards);
      }
      var ul = listId ? $(listId) : null;
      if (!ul) return;
      emptyEl(ul);
      rewards = rewards || [];
      ul.hidden = !rewards.length;
      var catUp = null;                                       // 새 고양이 등급은 따로 한 줄
      rewards = rewards.filter(function (x) { if (x.kind === 'cat') catUp = x; return x.kind !== 'cat'; });
      if (listId === 'overRewards' && rewards.length > 1) {   // 게임오버에서는 한 줄로 묶는다
        var sum = 0, big = rewards[0];
        for (var r = 0; r < rewards.length; r++) {
          sum += rewards[r].coins || 0;
          if ((rewards[r].coins || 0) > (big.coins || 0)) big = rewards[r];
        }
        rewards = [{kind: big.kind, id: big.id, n: big.n, coins: sum, text: big.text + ' 외 ' + (rewards.length - 1) + '개'}];
      }
      if (catUp) rewards.unshift(catUp);
      ul.hidden = !rewards.length;
      var show = rewards.length > 3 ? 2 : rewards.length;
      for (var i = 0; i < show; i++) {
        var li = document.createElement('li');
        li.className = 'reward-' + rewards[i].kind;
        li.style.animationDelay = (0.25 + i * 0.14).toFixed(2) + 's';
        var tx = mkSpan('reward-tx', '');
        setMixedText(tx, rewards[i].text);
        if (rewards[i].kind === 'badge') {
          var bi = mkSpan('rw-badge', '');
          HBBadge.fill(bi, rewards[i].id, true);
          tx.insertBefore(bi, tx.firstChild);
        } else if (rewards[i].kind === 'cat') {
          var ci = mkSpan('rw-badge', '');
          HBBadge.rank(ci, rewards[i].id, true);
          tx.insertBefore(ci, tx.firstChild);
        }
        li.appendChild(tx);
        li.appendChild(rewards[i].kind === 'cat' ? mkSpan('rw-new', '등급 상승') : (rewards[i].kind === 'ticket' ? ticketTag('+' + rewards[i].n) : coinTag('+' + rewards[i].coins)));
        ul.appendChild(li);
      }
      if (rewards.length > show) {
        var more = document.createElement('li');
        more.style.animationDelay = '0.55s';
        setMixedText(more, '그 밖에 보상 ' + (rewards.length - show) + '개 더');
        ul.appendChild(more);
      }
    }

    function showHome(on, save) {
      homeOpen = !!on;
      if (homeOpen) {
        closeItemDesc();
        hideFx();
        hideNextZoneCue();
        updateBonusPips(null, true);
        renderHome(save || getSave());
      }
      if (homeEl) {
        if (homeOpen) homeEl.classList.add('on');
        else homeEl.classList.remove('on');
      }
      onModalChange();
    }

    /* ---------- 미션 지도 화면 (#missionMap) ---------- */
    function renderMap(save) {
      save = save || getSave();
      var totalStars = HBSave.starCount(save);
      var maxStars = (HBStages.list ? HBStages.list.length : 16) * 3;
      var w1Stars = HBSave.starCount(save, 1);
      var target = continueTarget(save);
      continueId = target ? target.id : '1-1';
      if (!userPickedWorld && target) selectedWorld = target.world;

      setText('mapStars', totalStars + '/' + maxStars);

      // 세계 탭
      if (worldTabsEl) {
        while (worldTabsEl.firstChild) worldTabsEl.removeChild(worldTabsEl.firstChild);
        var worlds = HBStages.worlds || [];
        for (var wi = 0; wi < worlds.length; wi++) {
          (function (w) {
            var wStars = HBSave.starCount(save, w.no);
            var wUnlocked = w.no === 1 || HBSave.unlocked(save, w.no + '-1');
            var need = (typeof w.needStars === 'number' && w.needStars > 0) ? w.needStars : worldNeedStars(w.no);
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'world-tab' + (selectedWorld === w.no ? ' on' : '') + (!wUnlocked ? ' locked' : '');
            btn.setAttribute('role', 'tab');
            btn.setAttribute('aria-selected', selectedWorld === w.no ? 'true' : 'false');
            btn.appendChild(mkSpan('world-tab-name', w.no + '. ' + w.name));
            var tabStar = mkSpan('world-tab-star', '');
            var tabCrown = mkSpan('meta-ic', '');
            setCrownGraphic(tabCrown, wUnlocked);
            tabStar.appendChild(tabCrown);
            tabStar.appendChild(mkSpan('num', wUnlocked ? wStars + '/24' : Math.min(w1Stars, need) + '/' + need));
            if (!wUnlocked) {
              var tabLock = mkSpan('world-tab-lock', '');
              setArtOrText(tabLock, 'ui_lock.png', '🔒');
              btn.appendChild(tabLock);
            }
            btn.appendChild(tabStar);
            btn.addEventListener('click', function (e) {
              if (e && e.preventDefault) e.preventDefault();
              if (e && e.stopPropagation) e.stopPropagation();
              onUiClick();
              if (!wUnlocked) {
                userPickedWorld = true;
                selectedWorld = 1;
                needStarHighlight = true;
                worldLockMsg = worldLockText(w1Stars);
                renderMap(getSave());
                return;
              }
              userPickedWorld = true;
              selectedWorld = w.no;
              needStarHighlight = false;
              worldLockMsg = '';
              renderMap(getSave());
            });
            worldTabsEl.appendChild(btn);
          })(worlds[wi]);
        }
      }

      // 미션 8개 지도 (S자 길: 윗줄 1-2-3-4, 아랫줄 8-7-6-5)
      if (worldMapEl) {
        while (worldMapEl.firstChild) worldMapEl.removeChild(worldMapEl.firstChild);
        var wList = [];
        for (var i = 0; i < HBStages.list.length; i++) {
          if (HBStages.list[i].world === selectedWorld) wList.push(HBStages.list[i]);
        }
        var topRowStages = wList.slice(0, 4);
        var botRowStages = wList.slice(4, 8).reverse();
        var rows = [
          {cls: 'map-row row-top', items: topRowStages},
          {cls: 'map-row row-bot', items: botRowStages}
        ];

        for (var r = 0; r < rows.length; r++) {
          var rowEl = document.createElement('div');
          rowEl.className = rows[r].cls;
          for (var c = 0; c < rows[r].items.length; c++) {
            (function (st) {
              var open = HBSave.unlocked(save, st.id);
              var entry = (save.stages && save.stages[st.id]) ? save.stages[st.id] : null;
              var bits = entry ? (entry.s & 7) : 0;
              var cleared = !!(bits & 1);
              var skipped = !!(entry && entry.k && !cleared);
              var isCur = (target && target.id === st.id);
              var isNeedStar = !!(needStarHighlight && st.world === 1 && (w1Stars < worldNeedStars(2) ? bits !== 7 : st.no === 8));

              var node = document.createElement('button');
              node.type = 'button';
              node.className = 'map-node stage-node'
                + (open ? '' : ' locked')
                + (cleared ? ' cleared' : '')
                + (skipped ? ' skipped' : '')
                + (isCur ? ' current' : '')
                + (isNeedStar ? ' need-star' : '');
              node.setAttribute('data-stage', st.id);
              node.setAttribute('aria-label', st.id + ' ' + st.name + (open ? '' : ' 잠김'));

              var circle = document.createElement('span');
              circle.className = 'map-circle';
              if (st.boss) {
                circle.appendChild(mkSpan('map-boss', '보스'));
              }
              if (open) {
                circle.appendChild(document.createTextNode(st.id));
              } else {
                var lockIc = document.createElement('span');
                lockIc.className = 'map-lock-ic';
                setArtOrText(lockIc, 'ui_lock.png', '🔒');
                circle.appendChild(lockIc);
              }
              node.appendChild(circle);

              var starsRow = document.createElement('span');
              starsRow.className = 'map-stars';
              for (var b = 0; b < 3; b++) {
                var hasBit = !!(bits & (1 << b));
                var ms = document.createElement('span');
                ms.className = hasBit ? 'mstar on' : 'mstar';
                setCrownGraphic(ms, hasBit);
                starsRow.appendChild(ms);
              }
              node.appendChild(starsRow);
              node.appendChild(mkSpan('map-name', skipped ? '건너뜀' : st.name));

              node.addEventListener('click', function (e) {
                if (e && e.preventDefault) e.preventDefault();
                if (e && e.stopPropagation) e.stopPropagation();
                onUiClick();
                if (!open) {
                  var needW = worldNeedStars(st.world);
                  if (st.world === 2 && st.no === 1 && w1Stars < needW) {
                    toast(worldLockText(w1Stars) + ' (' + w1Stars + '/' + needW + ')');
                  } else {
                    toast('앞 미션을 먼저 클리어해 주세요');
                  }
                  return;
                }
                needStarHighlight = false;
                worldLockMsg = '';
                onSelectStage(st.id);
              });

              rowEl.appendChild(node);
            })(rows[r].items[c]);
          }
          worldMapEl.appendChild(rowEl);
        }
      }

      if (worldNoteEl) {
        if (worldLockMsg) {
          worldNoteEl.hidden = false;
          worldNoteEl.textContent = worldLockMsg;
        } else if (selectedWorld === 2 && !HBSave.unlocked(save, '2-1')) {
          worldNoteEl.hidden = false;
          worldNoteEl.textContent = worldLockText(w1Stars);
        } else {
          worldNoteEl.hidden = true;
        }
      }

      if (btnMapPlayEl) {
        btnMapPlayEl.textContent = target ? ('이어하기 ' + target.id + ' · ' + target.name) : ('이어하기 ' + continueId);
      }
    }

    function showMap(on, save) {
      mapOpen = !!on;
      needStarHighlight = false;
      worldLockMsg = '';
      if (mapOpen) {
        userPickedWorld = false;
        closeItemDesc();
        hideFx();
        hideNextZoneCue();
        updateBonusPips(null, true);
        renderMap(save || getSave());
      }
      if (missionMapEl) {
        if (mapOpen) missionMapEl.classList.add('on');
        else missionMapEl.classList.remove('on');
      }
      onModalChange();
    }

    /* ---------- 스테이지 시작 시트 (#stageSheet) ---------- */
    function showStageSheet(stageId, save) {
      var stDef = HBStages.get(stageId);
      if (!stDef) return;
      save = save || getSave();
      sheetStageId = stDef.id;
      var entry = (save.stages && save.stages[stDef.id]) ? save.stages[stDef.id] : null;
      var bits = entry ? (entry.s & 7) : 0;
      var fails = entry ? (entry.f || 0) : 0;

      setText('stageBadgeId', stDef.id);
      setText('stageName', (stDef.boss ? '보스 · ' : '') + stDef.name);
      setText('stageGoalText', goalDescription(stDef));

      // 새 규칙 첫 등장 안내 (§6-3)
      var intro = RULE_INTROS[stDef.id];
      if (stageRuleBoxEl) {
        if (intro) {
          stageRuleBoxEl.hidden = false;
          setArtOrText(stageRuleArtEl, intro.art, intro.fb);
          if (stageRuleTextEl) stageRuleTextEl.textContent = intro.text;
        } else {
          stageRuleBoxEl.hidden = true;
        }
      }

      // 왕관 조건 3개 (1 클리어 + 2·3)
      if (stageStarsListEl) {
        while (stageStarsListEl.firstChild) stageStarsListEl.removeChild(stageStarsListEl.firstChild);
        var conds = [
          {done: !!(bits & 1), text: '미션 클리어'},
          {done: !!(bits & 2), text: starCondText(stDef.stars && stDef.stars[0])},
          {done: !!(bits & 4), text: starCondText(stDef.stars && stDef.stars[1])}
        ];
        for (var i = 0; i < conds.length; i++) {
          var li = document.createElement('li');
          if (conds[i].done) li.className = 'done';
          var ic = document.createElement('span');
          ic.className = conds[i].done ? 'sstar-ic on' : 'sstar-ic';
          setCrownGraphic(ic, conds[i].done);
          li.appendChild(ic);
          li.appendChild(mkSpan('sstar-txt', conds[i].text));
          stageStarsListEl.appendChild(li);
        }
      }

      if (stageAssistNoteEl) {
        stageAssistNoteEl.hidden = !(fails >= 5);
        stageAssistNoteEl.textContent = '🪄 응원 보너스: ' + assistText(stDef) + '를 가지고 시작해요!';
      }

      stageSheetOpen = true;
      if (stageSheetEl) stageSheetEl.classList.add('on');
      onModalChange();
    }

    function hideStageSheet() {
      stageSheetOpen = false;
      if (stageSheetEl) stageSheetEl.classList.remove('on');
      onModalChange();
    }

    /* ---------- 클리어 시트 (#clear) ---------- */
    function showClear(data) {
      data = data || {};
      var stDef = data.stageDef;
      var res = data.res || {};
      var starsArr = res.stars || [true, false, false];
      clearTk += 1;
      var myTk = clearTk;
      clearOpenedAt = nowMs();

      setText('clearTitle', stDef ? (stDef.id + ' · ' + stDef.name) : '클리어!');

      // 왕관 3개: 처음엔 비우고 0.35초 간격으로 하나씩 찍힘 (§6-1)
      var starEls = [];
      if (clearStarsEl) {
        while (clearStarsEl.firstChild) clearStarsEl.removeChild(clearStarsEl.firstChild);
        for (var i = 0; i < 3; i++) {
          var se = document.createElement('span');
          se.className = 'clear-star';
          setCrownGraphic(se, false);
          clearStarsEl.appendChild(se);
          starEls.push(se);
        }
      }

      for (var s = 0; s < 3; s++) {
        (function (idx) {
          if (!starsArr[idx]) return;
          setTimeout(function () {
            if (myTk !== clearTk || !clearOpen) return;
            var el = starEls[idx];
            if (el) {
              setCrownGraphic(el, true);
              el.classList.add('on');
              el.classList.add('stamp');
            }
            onStarStamp(idx + 1);
          }, 160 + idx * 350);
        })(s);
      }

      // 왕관 조건 결과 목록 (sim result().stars 그대로 표시)
      if (clearStarNotesEl && stDef) {
        while (clearStarNotesEl.firstChild) clearStarNotesEl.removeChild(clearStarNotesEl.firstChild);
        var notes = [
          {ok: !!starsArr[0], txt: '클리어'},
          {ok: !!starsArr[1], txt: starCondText(stDef.stars && stDef.stars[0])},
          {ok: !!starsArr[2], txt: starCondText(stDef.stars && stDef.stars[1])}
        ];
        for (var k = 0; k < notes.length; k++) {
          var li = document.createElement('li');
          if (notes[k].ok) li.className = 'done';
          var ic = document.createElement('span');
          ic.className = notes[k].ok ? 'sstar-ic on' : 'sstar-ic';
          setCrownGraphic(ic, notes[k].ok);
          li.appendChild(ic);
          li.appendChild(mkSpan('', notes[k].txt));
          clearStarNotesEl.appendChild(li);
        }
      }

      // 번 스타
      if (clearCoinsEl) {
        while (clearCoinsEl.firstChild) clearCoinsEl.removeChild(clearCoinsEl.firstChild);
        var cIc = document.createElement('span');
        cIc.className = 'meta-ic';
        setCoinGraphic(cIc);
        clearCoinsEl.appendChild(cIc);
        var cTxt = document.createElement('span');
        setMixedText(cTxt, '+' + (data.coinsGained || 0) + ' 스타');
        clearCoinsEl.appendChild(cTxt);
        addSplit(clearCoinsEl, data.coinsGained || 0, data.rewards);
      }

      renderEarn(null, 'clearRewards', 0, data.rewards);

      if (clearNoticeEl) {
        if (data.opened2) {
          clearNoticeEl.hidden = false;
          clearNoticeEl.textContent = '2장 바람 언덕이 열렸어요!';
        } else if (data.nextStage && !data.nextUnlocked) {
          var needW = worldNeedStars(data.nextStage.world);
          clearNoticeEl.hidden = false;
          clearNoticeEl.textContent = '1장 왕관 ' + Math.max(0, needW - (data.w1Stars || 0)) + '개를 더 모으면 2장이 열려요!';
        } else if (!data.nextStage) {
          clearNoticeEl.hidden = false;
          clearNoticeEl.textContent = '🏆 준비된 모든 미션을 클리어했어요!';
        } else {
          clearNoticeEl.hidden = true;
        }
      }

      if (btnNextEl) {
        if (data.nextStage && data.nextUnlocked) {
          btnNextEl.textContent = '다음 미션 (' + data.nextStage.id + ')';
        } else if (data.nextStage && !data.nextUnlocked) {
          btnNextEl.textContent = '모자란 왕관 모으기';
        } else {
          btnNextEl.textContent = '홈으로';
        }
      }

      if (btnTryEndlessEl) {
        btnTryEndlessEl.hidden = !data.firstClear11;
        emptyEl(btnTryEndlessEl);
        // 첫 랜드마크를 목표로 보여 준다
        var lm0 = HBCore.LANDMARKS[0];
        var teIc = mkSpan('te-ic', '');
        HBBadge.fill(teIc, lm0.id, true);
        btnTryEndlessEl.appendChild(teIc);
        var teTx = mkSpan('te-tx', '');
        teTx.appendChild(mkSpan('te-t', '무한 쌓기 도전'));
        teTx.appendChild(mkSpan('te-s', lm0.name + '까지 ' + Math.ceil(lm0.m / C.M_PER_FLOOR) + '층!'));
        btnTryEndlessEl.appendChild(teTx);
      }

      hideFx();
      hideNextZoneCue();
      updateBonusPips(null, true);
      clearOpen = true;
      if (clearEl) clearEl.classList.add('on');
      onModalChange();
    }

    function hideClear() {
      clearTk += 1;
      clearOpen = false;
      if (clearEl) clearEl.classList.remove('on');
      onModalChange();
    }

    /* ---------- 실패 / 게임오버 시트 (#over) ---------- */
    /* ---------- 게임오버: 큰 층수 하나, 기록까지 막대 하나, 큰 버튼 하나 ---------- */
    // o: {mood, cat, hook, big, small, pct, goal, goalText}
    function paintHero(o) {
      var hero = $('overHero');
      if (hero) hero.className = 'ov-hero ' + o.mood;
      setArtOrText($('overCat'), o.cat, '🐱');
      setText('overHook', o.hook);
      var big = $('overBig');
      if (big) {
        big.className = 'ov-big' + (o.small ? ' text' : '');
        setMixedText(big, o.big);
      }
      setMixedById('overSub', o.sub || '');
      var tr = $('overTrack');
      if (tr) tr.hidden = !o.goal;
      var bar = $('overBar');
      if (bar) {
        // 0에서 차오르게 한 번 비우고 채운다
        bar.style.transition = 'none';
        bar.style.width = '0%';
        if (bar.offsetWidth === 0) { /* reflow */ }
        bar.style.transition = '';
        bar.style.width = Math.max(4, Math.min(100, o.pct || 0)).toFixed(1) + '%';
      }
      setMixedById('overGoal', o.goal || '');
    }

    function openOver() {
      hideFx();
      hideNextZoneCue();
      updateBonusPips(null, true);
      overOpenedAt = nowMs();
      overOpen = true;
      if (overEl) {
        overEl.classList.add('on');
        var card = overEl.querySelector('.over-card');
        if (card) card.scrollTop = 0;
      }
      onModalChange();
    }

    function showStageOver(data) {
      data = data || {};
      var stDef = data.stageDef;
      var res = data.res || {};
      var goal = data.goal || {have: 0, need: 0};
      var need = goal.need || 0;
      overOffer = null;
      overTip = null;
      paintHero({
        mood: need > 0 && goal.have / need >= 0.7 ? 'near' : 'plain',
        cat: 'cat_oops.png',
        hook: stDef ? stDef.id + ' · ' + stDef.name : '',
        big: stageRemainText(stDef, goal, res),
        small: true,
        sub: res.cause === 'miss' ? '완전히 빗나갔어요' : (res.cause === 'thin' ? '한 뼘도 남지 않았어요' : (stDef && stDef.cargo && res.floors < stDef.goal.n ? '남은 짐을 다 지켜도 ' + need + '개가 안 돼요' : '목표를 채우지 못했어요')),
        pct: need > 0 ? goal.have / need * 100 : 0,
        goal: need > 0 ? goal.have + '/' + need : ''
      });
      if (overAssistNoticeEl) {
        overAssistNoticeEl.hidden = !((data.fails || 0) >= 5);
        overAssistNoticeEl.textContent = '🪄 다음 판부터 ' + assistText(stDef) + '를 가지고 시작해요!';
      }
      if (btnSkipEl) btnSkipEl.hidden = !data.canSkip;
      if (btnRetryEl) btnRetryEl.textContent = '다시 도전';
      setShown('btnShare', false);
      setShown('btnOverRecords', false);
      renderEarn('overCoins', 'overRewards', data.coins, data.rewards);
      renderNextBuy(null);
      overCoins = data.coins || 0;
      syncOffers();
      openOver();
    }

    function showEndlessOver(res, save, extra) {
      res = res || {};
      save = save || getSave();
      var opts = extra || {};
      var floors = res.floors || 0;
      var best = opts.prevBestFloor || 0;
      var record = floors > 0 && floors > best;
      var gap = best - floors;
      var mark = HBCore.nextLandmark(floors);
      var rival = opts.rival || 0;
      var hero = {big: floors + '층', cat: 'cat_point.png', mood: 'plain', sub: HBCore.heightText(floors) + ' · ' + commas(res.score || 0) + '점'};
      var markFloor = mark ? Math.ceil(mark.m / HBCore.CFG.M_PER_FLOOR) : 0;

      if (rival && best <= rival) {           // 친구 도전장으로 들어왔으면 친구 기록이 목표다
        var won = floors > rival;
        hero.hook = won ? '친구 기록을 넘었어요!' : (floors === rival ? '친구 기록과 똑같아요!' : '친구 기록까지 ' + (rival - floors) + '층!');
        hero.mood = won ? 'record' : (rival - floors <= 8 ? 'near' : 'plain');
        hero.cat = won ? 'cat_cheer.png' : 'cat_point.png';
        hero.pct = floors / rival * 100;
        hero.goal = '친구 ' + rival + '층';
      } else if (record || gap <= 0) {
        hero.hook = best > 0 ? (record ? '새 기록! ' + (floors - best) + '층 더 높이' : '최고 기록과 똑같아요!') : '첫 기록이에요!';
        hero.mood = record ? 'record' : 'near';
        hero.cat = !record ? 'cat_point.png' : (HBMeta.catIndex(floors) > HBMeta.catIndex(best) ? ['cat_medal.png', 'cat_cheer.png'] : 'cat_cheer.png');
        hero.pct = mark ? floors / markFloor * 100 : 100;
        hero.goal = mark ? mark.name + ' ' + markFloor + '층' : '모든 랜드마크를 넘었어요';
      } else {
        hero.pct = floors / best * 100;
        hero.goal = '최고 ' + best + '층';
        hero.mood = gap <= 5 || floors / best >= 0.85 ? 'near' : 'plain';
        hero.hook = hero.mood === 'near' ? '최고 기록까지 딱 ' + gap + '층!' : '최고 기록까지 ' + gap + '층';
        if (hero.mood === 'plain' && mark && markFloor < best) {      // 기록이 멀면 가까운 랜드마크를 목표로 보여 준다
          hero.hook = mark.name + '까지 ' + (markFloor - floors) + '층!';
          if (markFloor - floors <= 8) hero.mood = 'near';
          hero.pct = floors / markFloor * 100;
          hero.goal = mark.name + ' ' + markFloor + '층';
          hero.sub += ' · 최고 ' + best + '층';
        }
      }
      hideLandmark();
      paintHero(hero);

      if (btnSkipEl) btnSkipEl.hidden = true;
      if (overAssistNoticeEl) overAssistNoticeEl.hidden = true;
      if (btnRetryEl) btnRetryEl.textContent = '한 번 더';
      setShown('btnShare', true);
      setShown('btnOverRecords', true);
      renderEarn('overCoins', 'overRewards', opts.coins, opts.rewards);
      overCoins = opts.coins || 0;
      overFloors = floors;
      overBest = best;
      overOffer = opts.offer || null;
      overTip = opts.tip || null;
      renderNextBuy(opts.nextBuy);
      syncOffers();
      openOver();
    }

    // 다음에 살 것까지 얼마 남았는지. 누르면 홈으로 가서 상점을 연다
    function renderNextBuy(nb) {
      var b = $('btnOverShop');
      if (!b) return;
      b.hidden = !nb;
      emptyEl(b);
      if (!nb) return;
      b.classList.toggle('can', !nb.left);
      b.setAttribute('data-tab', nb.kind);
      b.appendChild(mkSpan('', nb.name + (nb.left ? '까지' : ' 살 수 있어요')));
      b.appendChild(nb.left ? coinTag(nb.left) : mkSpan('ov-next-go', '상점 ›'));
    }

    /* ---------- 혜택 버튼: 이어 쌓기, 출발 아이템, 스타 두 배 ----------
     * adOf(slot): 'ok' 바로 볼 수 있음 | 'wait' 불러오는 중 | 'free' 광고 없이 바로 | 'no' 없음 */
    function adTag(st) { return mkSpan('ad-tag' + (st === 'wait' ? ' wait' : ''), st === 'free' ? '바로' : '광고'); }

    function fillWay(id, on, kids, dim) {
      var b = $(id);
      if (!b) return false;
      b.hidden = !on;
      b.classList.toggle('dim', !!dim);
      emptyEl(b);
      for (var i = 0; on && i < kids.length; i++) b.appendChild(typeof kids[i] === 'string' ? mkSpan('', kids[i]) : kids[i]);
      return on;
    }

    function syncOffers() {
      // 이어 쌓기: 무료가 있으면 그것만, 없으면 광고·이어하기권·스타 가운데 되는 것
      if (overOffer) overOffer = offerNow() || overOffer;
      var off = overOffer;
      var free = !!(off && off.first && off.cost === 0);
      var st = off && off.first && !free ? adOf('continue') : 'no';
      var byAd = st !== 'no';
      var byTix = !!(off && off.tickets > 0 && !free);
      var byCoin = !!(off && (free || off.ok || (off.first && !byAd && !byTix)));
      // 제안은 한 번에 하나만: 아까운 판이면 이어 쌓기, 얼마 못 쌓은 판이면 아이템 들고 다시 하기
      if (off && !free && overFloors < 20 && overFloors < overBest / 2) byAd = byTix = byCoin = false;
      var cont = byAd || byTix || byCoin;
      fillWay('btnContinueAd', byAd, ['무료로 잇기', adTag(st)], st === 'wait');
      fillWay('btnContinueTicket', byTix, ['이어하기권', off ? ticketTag(off.tickets + '장') : ''], false);
      fillWay('btnContinueRun', byCoin, free ? ['이어 쌓기', mkSpan('free-tag', '오늘 한 번 무료')] : ['스타로', off ? coinTag(off.cost) : ''], off && !free && !off.ok);
      setShown('overContinue', cont);
      setMixedById('overContinueT', overFloors + '층에서 이어 쌓기');

      // 이 판에서 도움이 됐을 아이템을 들고 바로 다시 시작
      var tip = overTip;
      var bb = $('btnOverBoost');
      if (bb) {
        var own = tip ? HBMeta.boostCount(getSave(), tip.id) : 0;
        var bs = tip ? adOf('boost') : 'no';
        bb.hidden = !tip || cont || (!own && bs === 'no');
        emptyEl(bb);
        if (!bb.hidden) {
          var it = HBCore.itemById(tip.id);
          var ic = mkSpan('ov-boost-ic', '');
          setItemGraphic(ic, it);
          bb.appendChild(ic);
          var tx = mkSpan('ov-boost-tx', '');
          tx.appendChild(mkSpan('ov-boost-why', tip.why));
          tx.appendChild(mkSpan('ov-boost-do', it.name + ' 들고 다시 하기'));
          bb.appendChild(tx);
          bb.appendChild(own ? mkSpan('own-tag', own + '개') : adTag(bs));
          bb.classList.toggle('dim', !own && bs === 'wait');
        }
      }

      var cs = overCoins >= 10 ? adOf('coin2') : 'no';
      fillWay('btnCoin2', cs !== 'no', ['두 배 받기', adTag(cs)], cs === 'wait');
      renderBoosts();
    }

    // 스타를 두 배로 받은 뒤 숫자를 올린다
    function doubleCoins(total) {
      overCoins = 0;
      renderEarn('overCoins', null, total);
      bump($('overCoins'), 'pop');
      syncOffers();
    }

    // 홈: 다음 무한 쌓기에 들고 갈 아이템
    function renderBoosts() {
      var box = $('homeBoosts');
      if (!box) return;
      var save = getSave();
      var st = adOf('boost');
      var n = 0;
      emptyEl(box);
      box.appendChild(mkSpan('boost-title', '들고 시작'));
      for (var i = 0; i < HBCore.BOOSTS.length; i++) {
        (function (id) {
          var it = HBCore.itemById(id);
          var own = HBMeta.boostCount(save, id);
          var on = own > 0 && save.bst.arm.indexOf(id) >= 0;
          if (!own && st === 'no') return;
          n += 1;
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'boost-chip' + (on ? ' on' : '') + (!own && st === 'wait' ? ' dim' : '');
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
          b.setAttribute('aria-label', it.name + (own ? ' ' + own + '개, ' + (on ? '들고 시작' : '두고 시작') : ' 광고 보고 받기'));
          var ic = mkSpan('boost-ic', '');
          setItemGraphic(ic, it);
          b.appendChild(ic);
          b.appendChild(own ? mkSpan('own-tag', on ? '✓' : own + '개') : adTag(st));
          b.addEventListener('click', function (e) {
            e.stopPropagation();
            onUiClick();
            onBoost(id, false);
          });
          box.appendChild(b);
        })(HBCore.BOOSTS[i]);
      }
      box.hidden = !n;
    }

    function hideOver() {
      overOpen = false;
      if (overEl) overEl.classList.remove('on');
      onModalChange();
    }

    /* ---------- 일시정지 · 종료 · 도감 · 기록 · 설정 · 슬롯 설명 ---------- */
    function showPause(on, coins) {
      pauseOpen = !!on;
      if (pauseOpen) {
        closeItemDesc();
        setText('pauseCoins', String(coins !== undefined ? coins : (getSave().coins || 0)));
      }
      if (pauseEl) {
        if (pauseOpen) pauseEl.classList.add('on');
        else pauseEl.classList.remove('on');
      }
      onModalChange();
    }

    function showExit(on) {
      exitOpen = !!on;
      if (exitOpen) closeItemDesc();
      if (exitEl) {
        if (exitOpen) exitEl.classList.add('on');
        else exitEl.classList.remove('on');
      }
      onModalChange();
    }

    function openItemDesc(idx, inv) {
      inv = inv || [];
      var e = inv[idx];
      var it = e ? HBCore.itemById(e.id) : null;
      if (!it) {
        toast('빈 슬롯 — 하늘 아이템을 직접 터치해 잡으세요!');
        return;
      }
      setItemGraphic($('itemDescIcon'), it);
      setText('itemDescName', it.name);
      setText('itemDescGrade', rarityText(it.grade));
      setMixedById('itemDescDur', durText(it, e.dur));
      setText('itemDescText', itemFullDesc(it));
      if (itemDescEl) {
        itemDescEl.style.setProperty('--accent', it.accent);
        itemDescEl.classList.add('on');
      }
      descOpen = true;
      slotAnim(idx, 'flash', 440);
      var tk = ++descTk;
      try { clearTimeout(descHideT); } catch (e1) {}
      descHideT = setTimeout(function () {
        if (tk === descTk) closeItemDesc();
      }, 3500);
    }

    function closeItemDesc() {
      descTk += 1;
      try { clearTimeout(descHideT); } catch (e) {}
      if (itemDescEl) itemDescEl.classList.remove('on');
      descOpen = false;
    }

    function fillGuide() {
      if (!guideListEl || guideFilled) return;
      guideFilled = true;
      var spl = $('specialList');
      for (var si = 0; spl && si < HBCore.SPECIALS.length; si++) {
        var sp = HBCore.SPECIALS[si];
        var row = document.createElement('div');
        row.className = 'sp-row sp-' + sp.id;
        var sic = mkSpan('sp-row-ico', '');
        HBBadge.mark(sic, sp.id);
        row.appendChild(sic);
        row.appendChild(mkSpan('sp-row-name', sp.name));
        row.appendChild(mkSpan('sp-row-tip', sp.tip));
        spl.appendChild(row);
      }
      while (guideListEl.firstChild) guideListEl.removeChild(guideListEl.firstChild);
      var list = (HBCore.ITEMS || []).slice();
      var hasBonus = false;
      for (var bi = 0; bi < list.length; bi++) {
        if (list[bi] && list[bi].id === 'bonus') { hasBonus = true; break; }
      }
      if (!hasBonus) list.push(BONUS_ITEM_FALLBACK);
      for (var i = 0; i < list.length; i++) {
        var it = list[i];
        if (!it) continue;
        var card = document.createElement('div');
        card.className = 'guide-item';
        card.style.setProperty('--accent', it.accent || '#F2B93E');
        var head = document.createElement('div');
        head.className = 'guide-head';
        var ico = document.createElement('span');
        ico.className = 'guide-ico';
        setItemGraphic(ico, it);
        head.appendChild(ico);
        head.appendChild(mkSpan('guide-name', it.name || (it.id === 'bonus' ? '보너스 상자' : it.id)));
        var gr = mkSpan('guide-grade' + (it.grade && it.grade !== 'common' ? ' ' + it.grade : ''), rarityText(it.grade));
        gr.setAttribute('data-grade', it.grade || 'common');
        head.appendChild(gr);
        var guideDur = (it.id === 'antislip' && it.dur < 3) ? 3 : (it.dur || 0);
        var dur = (it.id === 'gold' || it.id === 'expand' || it.id === 'bonus' || !(guideDur > 0)) ? '즉시' : durText(it, guideDur);
        var durEl = mkSpan('guide-dur', '');
        setMixedText(durEl, dur);
        head.appendChild(durEl);
        card.appendChild(head);
        var p = document.createElement('p');
        p.className = 'guide-desc';
        p.textContent = itemFullDesc(it);
        card.appendChild(p);
        guideListEl.appendChild(card);
      }
    }

    function openGuide() {
      closeItemDesc();
      fillGuide();
      guideOpen = true;
      if (guideEl) guideEl.classList.add('on');
      onModalChange();
      onUiClick();
    }

    function closeGuide() {
      guideOpen = false;
      if (guideEl) guideEl.classList.remove('on');
      onModalChange();
      onUiClick();
    }

    function fillRecords(save) {
      save = save || getSave();
      var totalStages = HBStages.list.length;
      var clearedCnt = 0;
      for (var j = 0; j < totalStages; j++) {
        var st = HBStages.list[j];
        var se = save.stages && save.stages[st.id];
        if (se && (se.s & 1)) clearedCnt += 1;
      }
      setMixedById('recTravelStars', HBSave.starCount(save) + ' / ' + (totalStages * 3));
      setMixedById('recTravelCleared', clearedCnt + ' / ' + totalStages);
      setMixedById('recBestScore', String(save.bestScore));
      setMixedById('recBestFloor', save.bestFloor + '층');
      setMixedById('recBestHeight', HBCore.heightText(save.bestFloor));
      setMixedById('recBadges', (save.badges || []).length + ' / ' + HBCore.LANDMARKS.length);
      setMixedById('recTotalPlays', save.plays + '판');
      setMixedById('recTotalFloors', save.totalFloors + '층');
      setMixedById('recBestCombo', String(save.bestCombo));
      var ul = $('recRuns');
      if (!ul) return;
      while (ul.firstChild) ul.removeChild(ul.firstChild);
      var runs = save.recentRuns || [];
      for (var i = 0; i < runs.length; i++) {
        var r = runs[i];
        if (!r) continue;
        var li = document.createElement('li');
        setMixedText(li, r.d + ' · ' + r.s + '점 · ' + r.f + '층 ' + HBCore.heightText(r.f) + ' · 콤보 ' + r.c);
        ul.appendChild(li);
      }
    }

    // 기록 창: 기록 · 장식장 · 업적
    function showRecTab(tab) {
      var save = getSave();
      var ach = HBMeta.achList(save).filter(function (a) { return a.done; }).length;
      fillTabs('recTabs', [
        ['rec', '기록'],
        ['cab', '장식장 ' + (save.badges || []).length + '/' + HBCore.LANDMARKS.length],
        ['ach', '업적 ' + ach + '/' + HBMeta.ACHS.length]
      ], tab, showRecTab);
      setShown('recPane', tab === 'rec');
      setShown('cabPane', tab === 'cab');
      setShown('achPane', tab === 'ach');
      if (tab === 'cab') renderCabinet();
      else if (tab === 'ach') renderAch();
      else fillRecords(save);
      $(tab + 'Pane').scrollTop = 0;
    }

    function openRecords(tab) {
      closeItemDesc();
      showRecTab(tab === 'cab' ? 'cab' : 'rec');
      var lb = $('btnLeaderboard');
      if (lb) lb.hidden = HBPlatform.kind() !== 'toss';
      recordsOpen = true;
      if (recordsEl) recordsEl.classList.add('on');
      onModalChange();
      onUiClick();
    }

    function closeRecords() {
      recordsOpen = false;
      if (recordsEl) recordsEl.classList.remove('on');
      onModalChange();
      onUiClick();
    }

    function openSettings(on) {
      settingsOpen = !!on;
      if (settingsOpen) closeItemDesc();
      if (settingsEl) {
        if (settingsOpen) settingsEl.classList.add('on');
        else settingsEl.classList.remove('on');
      }
      onModalChange();
    }

    function syncSwitches(soundOn, vibOn, bgmOn) {
      var bgmVal = (bgmOn === undefined) ? !!soundOn : !!bgmOn;
      setSwitch($('setSound'), !!soundOn);
      setSwitch($('setBgm'), bgmVal);
      setSwitch($('setVibrate'), !!vibOn);
      setSwitch($('pauseSound'), !!soundOn);
      setSwitch($('pauseBgm'), bgmVal);
      setSwitch($('pauseVibrate'), !!vibOn);
      if (btnHomeMuteEl) {
        var anyOn = !!(soundOn || bgmVal);
        btnHomeMuteEl.setAttribute('aria-pressed', anyOn ? 'false' : 'true');
        btnHomeMuteEl.setAttribute('aria-label', anyOn ? '소리 끄기' : '소리 켜기');
        btnHomeMuteEl.textContent = anyOn ? '🔊' : '🔇';
      }
    }

    function reset(simState, save, hudOpts) {
      hideLandmark();
      closeItemDesc();
      hideBanner();
      hideFx();
      hideNextZoneCue();
      if (clearOpen) hideClear();
      if (overOpen) hideOver();
      if (stageSheetOpen) hideStageSheet();
      if (pauseOpen) {
        pauseOpen = false;
        if (pauseEl) pauseEl.classList.remove('on');
      }
      if (exitOpen) {
        exitOpen = false;
        if (exitEl) exitEl.classList.remove('on');
      }
      lastSlotSig = '';
      lastSlotOfId = {};
      lastBonusPipsSig = '';
      renderSlots(simState ? simState.inv : [], simState);
      renderGuide(null, true);
      renderHud(simState, hudOpts);
    }

    function bindClick(id, fn) {
      var el = $(id);
      if (el && el.addEventListener) {
        el.addEventListener('click', function (e) {
          if (e && e.preventDefault) e.preventDefault();
          if (e && e.stopPropagation) e.stopPropagation();
          fn(e);
        });
      }
    }

    function isClearLocked() {
      return (nowMs() - clearOpenedAt) < INPUT_LOCK_MS;
    }

    function isOverLocked() {
      return (nowMs() - overOpenedAt) < INPUT_LOCK_MS;
    }

    // 슬롯 탭
    if (elSlots && elSlots.addEventListener) {
      elSlots.addEventListener('click', function (e) {
        if (e && e.preventDefault) e.preventDefault();
        if (e && e.stopPropagation) e.stopPropagation();
        var tgt = e && e.target;
        var s = null;
        try { s = tgt ? closestSel(tgt, '.slot') : null; } catch (e0) { s = null; }
        if (!s) return;
        var idx = parseInt(s.getAttribute('data-slot'), 10);
        var inv = getInv() || [];
        if (inv[idx]) {
          openItemDesc(idx, inv);
          onUiClick();
        } else {
          toast('빈 슬롯 — 하늘 아이템을 직접 터치해 잡으세요!');
        }
      });
    }

    // HUD & 공통 버튼
    bindClick('btnPause', function () { onPause(); });
    bindClick('btnItemGuide', function () { openGuide(); });
    bindClick('btnHowtoHome', function () { onUiClick(); openSettings(false); openSheet('howto'); });
    bindClick('btnContinueTicket', function () {
      if (isOverLocked()) return;
      onContinueRun('ticket');
    });
    bindClick('btnContinueAd', function () { if (isOverLocked()) return; onUiClick(); onContinueRun('ad'); });
    bindClick('btnCoin2', function () { if (isOverLocked()) return; onUiClick(); onCoin2(); });
    bindClick('btnOverBoost', function () { if (isOverLocked() || !overTip) return; onUiClick(); onBoost(overTip.id, true); });
    bindClick('btnShareSend', function () { onUiClick(); onShareSend($('shareCard')); });
    bindClick('btnShareSave', function () { onUiClick(); onShareSave($('shareCard')); });
    bindClick('btnShare', function () { if (isOverLocked()) return; onUiClick(); openSheet('share'); });
    bindClick('btnContinueRun', function () { if (isOverLocked()) return; onContinueRun('coin'); });
    bindClick('btnLeaderboard', function () { onUiClick(); onLeaderboard(); });
    bindClick('btnShopHome', function () { onUiClick(); openSheet('shop'); });
    bindClick('btnWallet', function () { onUiClick(); openSheet('shop'); });
    bindClick('homeRank', function () { openRecords(); });
    bindClick('homeCat', function () { openRecords('cab'); });
    bindClick('btnOverShop', function () {
      if (isOverLocked()) return;
      onUiClick();
      var tab = $('btnOverShop').getAttribute('data-tab');
      onGoHome();
      shopTab = tab === 'perk' ? 'perk' : 'skin';
      openSheet('shop');
    });
    bindClick('btnGiftHome', function () { onUiClick(); openSheet('gift'); });
    bindClick('btnAttend', function () { if (onAttend()) renderGift(true); });
    if (appEl && appEl.querySelectorAll) {
      var closers = appEl.querySelectorAll('[data-close-sheet]');
      for (var ci = 0; ci < closers.length; ci++) {
        closers[ci].addEventListener('click', function (e) {
          if (e && e.stopPropagation) e.stopPropagation();
          onUiClick();
          closeSheet();
        });
      }
    }
    bindClick('btnCloseGuide', function () { closeGuide(); });

    bindClick('btnRecordsHome', function () { openRecords(); });
    bindClick('btnOverRecords', function () { if (isOverLocked()) return; openRecords(); });
    bindClick('btnCloseRecords', function () { closeRecords(); });

    bindClick('itemDescClose', function () { closeItemDesc(); onUiClick(); });
    bindClick('btnSettings', function () { onUiClick(); openSettings(true); });
    bindClick('btnSettingsHome', function () { onUiClick(); openSettings(true); });
    bindClick('btnCloseSettings', function () { onUiClick(); openSettings(false); });

    bindClick('btnHomeMute', function () { onToggleHomeMute(); });
    bindClick('setSound', function () { onToggleSound(); });
    bindClick('setBgm', function () { onToggleBgm(); });
    bindClick('setVibrate', function () { onToggleVibrate(); });
    bindClick('pauseSound', function () { onToggleSound(); });
    bindClick('pauseBgm', function () { onToggleBgm(); });
    bindClick('pauseVibrate', function () { onToggleVibrate(); });

    bindClick('btnResume', function () { onResume(); });
    bindClick('btnPauseHome', function () { onPauseHome(); });
    bindClick('btnExitYes', function () { onExitYes(); });
    bindClick('btnExitNo', function () { onExitNo(); });

    // 홈 & 미션 지도 & 미션 시작
    bindClick('btnContinue', function () {
      onUiClick();
      onOpenMap();
    });
    bindClick('btnMapBack', function () {
      onUiClick();
      onMapBack();
    });
    bindClick('btnMapPlay', function () {
      onUiClick();
      onMapPlay(continueId);
    });
    bindClick('btnEndless', function () {
      onUiClick();
      onStartEndless();
    });
    bindClick('btnStageStart', function () {
      onUiClick();
      if (sheetStageId) onStartStage(sheetStageId);
    });
    bindClick('btnStageClose', function () {
      onUiClick();
      hideStageSheet();
    });

    // 클리어 창 버튼 (0.3초 입력 무시)
    bindClick('btnNext', function () {
      if (isClearLocked()) return;
      onUiClick();
      onClearNext();
    });
    bindClick('btnTryEndless', function () {
      if (isClearLocked()) return;
      onUiClick();
      onTryEndless();
    });
    bindClick('btnReplay', function () {
      if (isClearLocked()) return;
      onUiClick();
      onClearReplay();
    });
    bindClick('btnHome', function () {
      if (isClearLocked()) return;
      onUiClick();
      onGoHome();
    });

    // 실패/게임오버 창 버튼 (0.3초 입력 무시)
    bindClick('btnRetry', function () {
      if (isOverLocked()) return;
      onUiClick();
      onRetry();
    });
    bindClick('btnSkip', function () {
      if (isOverLocked()) return;
      onUiClick();
      onSkip();
    });
    bindClick('btnOverHome', function () {
      if (isOverLocked()) return;
      onUiClick();
      onGoHome();
    });

    return {
      renderHud: renderHud,
      updateGoldBar: updateGoldBar,
      renderSlots: renderSlots,
      slotAnim: slotAnim,
      toast: toast,
      showFx: showFx,
      showFxParts: showFxParts,
      hideFx: hideFx,
      setItemHint: setItemHint,
      renderGuide: renderGuide,
      showZoneBanner: showZoneBanner,
      showStageBanner: showStageBanner,
      titleReady: titleReady,
      hideTitle: hideTitle,
      titleSound: titleSound,
      isTitleOpen: function () { return titleOpen; },
      showLandmark: showLandmark,
      showCatRank: showCatRank,
      hideLandmark: hideLandmark,
      hideBanner: hideBanner,
      setGolden: setGolden,
      renderHome: renderHome,
      showHome: showHome,
      renderMap: renderMap,
      showMap: showMap,
      showStageSheet: showStageSheet,
      hideStageSheet: hideStageSheet,
      showClear: showClear,
      hideClear: hideClear,
      showStageOver: showStageOver,
      showEndlessOver: showEndlessOver,
      hideOver: hideOver,
      syncOffers: syncOffers,
      doubleCoins: doubleCoins,
      showPause: showPause,
      showExit: showExit,
      openGuide: openGuide,
      closeGuide: closeGuide,
      openRecords: openRecords,
      closeRecords: closeRecords,
      openSettings: openSettings,
      syncSwitches: syncSwitches,
      openItemDesc: openItemDesc,
      closeItemDesc: closeItemDesc,
      onItemPick: onItemPick,
      onItemMiss: onItemMiss,
      onItemUse: onItemUse,
      openSheet: openSheet,
      closeSheet: closeSheet,
      openSheetId: function () { return sheetId; },
      reset: reset,
      isHomeOpen: function () { return homeOpen; },
      isMapOpen: function () { return mapOpen; },
      isStageSheetOpen: function () { return stageSheetOpen; },
      isClearOpen: function () { return clearOpen; },
      isOverOpen: function () { return overOpen; },
      isPauseOpen: function () { return pauseOpen; },
      isExitOpen: function () { return exitOpen; },
      isGuideOpen: function () { return guideOpen; },
      isRecordsOpen: function () { return recordsOpen; },
      isSettingsOpen: function () { return settingsOpen; },
      isDescOpen: function () { return descOpen; },
      getContinueId: function () { return continueId; },
      isAnyModalOpen: function () { return !!(titleOpen || sheetId || guideOpen || recordsOpen || settingsOpen || pauseOpen || exitOpen); }
    };
  }

  return {
    create: create
  };
})();
