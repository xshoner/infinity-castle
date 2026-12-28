/* 한 뼘 쌓기 v5 — HBView (렌더링·연출·방해 요소·첫 판 안내·하늘 아이템 모듈, ES5)
 * sim.state와 이벤트만 읽는다. 점수·판정·층·별 계산 금지.
 * 그림 파일이 없어도 CSS·캔버스 대체 표현으로 완성된 화면을 그린다.
 */
var HBView = (function () {
  'use strict';

  var C = HBCore.CFG;
  var WORLD_W = C.WORLD_W;
  var BLK_H = C.BLK_H;
  var BASE_H = 28;
  var FLY_GAP = C.FLY_GAP;

  var LADDER_W = 36;
  var LADDER_L_X = 6;
  var LADDER_R_X = WORLD_W - 6 - LADDER_W;
  var LADDER_L_CX = LADDER_L_X + LADDER_W / 2;
  var LADDER_R_CX = LADDER_R_X + LADDER_W / 2;
  var LADDER_ABOVE_FLY = 16;
  var RUNG_STEP = 24;
  var CAT_SIZE = 60;
  var CAT_BOSS_SIZE = 72;
  var CAT_VIS_L = 0.10;
  var CAT_VIS_R = 0.84;
  var CAT_EDGE_PAD = 1;
  var CAT_FOOT_RATIO = {
    'cat_idle.png': 1114 / 1254,
    'cat_walk.png': 1146 / 1254,
    'cat_sit.png': 1093 / 1254,
    'cat_grumpy.png': 1094 / 1254,
    'cat_cheer.png': 1100 / 1254,
    'cat_oops.png': 1165 / 1254
  };
  var HAND_SIZE = 76;
  var HAND_VIS_L = 0.29;
  var HAND_VIS_R = 0.70;
  var HAND_VIS_T = 0.17;
  var HAND_VIS_B = 0.86;
  var HAND_RIPPLE_MAX_R = 25;
  var HAND_PILL_LEFT = 57;
  var BIG_KITE_W = 190;
  var BIG_KITE_ART_SIZE = 217;
  var BIG_KITE_VIS_L = 0.04;
  var BIG_KITE_VIS_R = 0.96;
  var BIG_KITE_VIS_T = 0.16;
  var BIG_KITE_VIS_B = 0.895;
  var CANNON_W = 54;
  var CANNON_H = 46;
  var CANNON_ART_SIZE = 60;
  var CANNON_VIS_L = 0.08;
  var CANNON_VIS_R = 0.95;
  var CANNON_EDGE_PAD = 4;
  var CANNON_MUZZLE_X = 0.88;
  var CANNON_MUZZLE_Y = 0.40;
  var CANNON_BALL_SIZE = 20;
  var CANNON_BALL_FB_SIZE = 18;
  var MAX_TOTAL_PARTS = 220;
  var MAX_AMB_PARTS = 64;
  var BIRD_W = 120;
  var BIRD_H = 84;
  var CARRY_TICKS = 168;
  var SCI_W = 72;
  var SCI_H = 96;

  // 물들인 나무판 여섯 색. 순서대로 기본 점수가 높다(200·240·300·360·440·600)
  var WOOD = [
    {a: '#F8CE7C', b: '#EAAC4E', c: '#CC872E'},
    {a: '#FFB88A', b: '#EF8850', c: '#C5602C'},
    {a: '#D3E48C', b: '#A6C452', c: '#7A9A30'},
    {a: '#A9DBEC', b: '#66B4D4', c: '#3C88AC'},
    {a: '#D3BDF2', b: '#A584DC', c: '#7857B4'},
    {a: '#FFA6B4', b: '#EC5F78', c: '#B93A55'}
  ];

  // 색 c를 to 쪽으로 k만큼 섞는다
  function blend(c, to, k) {
    var out = '#', i, v;
    for (i = 1; i < 7; i += 2) {
      v = Math.round(parseInt(c.substr(i, 2), 16) * (1 - k) + parseInt(to.substr(i, 2), 16) * k);
      out += (v < 16 ? '0' : '') + v.toString(16);
    }
    return out;
  }

  // 상점에서 고르는 판 꾸미기(색 6벌). 무늬는 styles.css의 .skin-<id>
  function pals(list) {
    var out = [];
    for (var i = 0; i < list.length; i++) out.push({a: list[i][0], b: list[i][1], c: list[i][2]});
    return out;
  }
  // 색이 비슷한 꾸미기는 점수 색을 옅게 섞어 귀한 판을 알아보게 한다
  function tinted(list) {
    var out = pals(list);
    for (var i = 1; i < out.length; i++) {
      out[i] = {a: blend(out[i].a, WOOD[i].a, 0.42), b: blend(out[i].b, WOOD[i].b, 0.42), c: blend(out[i].c, WOOD[i].c, 0.42)};
    }
    return out;
  }
  var SKIN_PALS = {
    wood: WOOD,
    cherry: tinted([['#FFC9C4', '#EFA09C', '#C9706F'], ['#FFD5C8', '#F2AE9A', '#CC7E6A'], ['#FFCFDC', '#EFA5BB', '#C87690'], ['#F9C0B4', '#E3937F', '#B96755'], ['#FFDCD6', '#F4BAB0', '#D08B80'], ['#FBC3CF', '#E896AB', '#BE6881']]),
    stone: tinted([['#DADFE4', '#AEB6BF', '#828B96'], ['#D3D6D0', '#A8ADA4', '#7D8379'], ['#E0DCD3', '#B7B0A2', '#8B8374'], ['#CDD6DC', '#9FACB6', '#74828E'], ['#DEDADF', '#B3ABB5', '#877E8A'], ['#D5DDD8', '#A5B2AB', '#7A8880']]),
    brick: tinted([['#EE9376', '#CF6248', '#9F412C'], ['#F2A27F', '#D6714F', '#A64C30'], ['#E78674', '#C4564A', '#943830'], ['#F0AE86', '#D27F55', '#A25933'], ['#E99A8A', '#C96C5B', '#984538'], ['#F09C6C', '#D26B3E', '#A04723']]),
    jade: tinted([['#BFF0D2', '#76CDA0', '#429A70'], ['#C9F2E2', '#82D2B8', '#4A9F88'], ['#D3F0C0', '#94CC7E', '#619A4E'], ['#B2EBDD', '#63C2AE', '#368F7E'], ['#D8F4D6', '#9BD6A0', '#65A36C'], ['#BDEFE6', '#74CBC4', '#439892']]),
    choco: tinted([['#C89A74', '#98643F', '#6B4024'], ['#B98663', '#875435', '#5C341D'], ['#D9B48E', '#AF7C54', '#7E5333'], ['#A9785C', '#77492F', '#4F2B19'], ['#E3C4A2', '#BF8F66', '#8D6240'], ['#BC8A72', '#8B5842', '#603727']]),
    candy: pals([['#FFB8D9', '#FF85BC', '#DB5490'], ['#BDE6FF', '#82C8F8', '#4E98CF'], ['#FFF0A8', '#FFD85E', '#DBA92E'], ['#C9F5C4', '#8FE08B', '#57B058'], ['#E0CCFF', '#B99AF6', '#8767CB'], ['#FFD0B5', '#FFA67A', '#DB7748']]),
    ice: tinted([['#F0FBFF', '#B8E6FA', '#79BEE0'], ['#EAF6FF', '#ABD8F8', '#6CAEDC'], ['#F0FFFC', '#B4EEEA', '#74C8C6'], ['#EEF3FF', '#B9CDF8', '#7D9ADC'], ['#F4FBFF', '#C6E4F4', '#8ABAD4'], ['#E8FAFF', '#A2DEF4', '#62B2D4']]),
    night: tinted([['#6C73C8', '#434A9C', '#282D6C'], ['#7C68C4', '#54419A', '#342668'], ['#5680C4', '#345898', '#1E3868'], ['#8A66B8', '#61408E', '#3D245F'], ['#5F8CB8', '#3B638E', '#233F60'], ['#6E60B8', '#48398C', '#2C205E']]),
    neon: pals([['#7CF5FF', '#17B8DE', '#0B6E9C'], ['#FF9CE8', '#EE3FB9', '#A31C80'], ['#C6FF8A', '#6FD62B', '#3C8E10'], ['#FFE27A', '#FFAE1C', '#C46F00'], ['#C3A6FF', '#8450F5', '#5222B8'], ['#FFA08A', '#FF4F45', '#B7211F']]),
    palace: pals([['#6FC7A0', '#2F9A6E', '#1B6A4B'], ['#F08A6C', '#CF4A33', '#97291B'], ['#6FA6E0', '#2F6CBB', '#1B4583'], ['#F7D36B', '#E2A421', '#A87410'], ['#8FD3C9', '#3FA598', '#23736A'], ['#E88FA6', '#C24B6C', '#8B2C48']]),
    gold: tinted([['#FFF6C0', '#F8D050', '#C8921C'], ['#FFF0AC', '#F2C03A', '#BC8212'], ['#FFF8D2', '#FADC74', '#CC9E30'], ['#FFEAA0', '#EDB430', '#B4780E'], ['#FFF4B8', '#F6CB48', '#C48C18'], ['#FFFADC', '#FBE288', '#D0A63C']]),
    galaxy: pals([['#9C84F0', '#5B3FC0', '#321F7E'], ['#6FB0FF', '#2C63CF', '#173B8B'], ['#E58CF0', '#A83FBE', '#6C1F80'], ['#62E0E6', '#1F98AE', '#0F6074'], ['#FF9BC0', '#D54684', '#8E2456'], ['#8A9CFF', '#4450D8', '#262E93']]),
    rainbow: pals([['#FFA3A3', '#F76B6B', '#C94343'], ['#FFCB94', '#FB9D45', '#CE7220'], ['#FFF09C', '#F9D544', '#CCA51C'], ['#B4F0A8', '#6ED068', '#44A03F'], ['#A5D8FF', '#58AEF5', '#3380C6'], ['#DCBDFF', '#AE80F2', '#7F52C4']])
  };
  var PAL = WOOD;

  function skinPal(id) { return SKIN_PALS[id] || WOOD; }
  var BONUS_PAL = [
    {a: '#FF9888', b: '#F06A56', c: '#C84736'},
    {a: '#FFB870', b: '#F28E3A', c: '#CC681E'},
    {a: '#FFE376', b: '#F4C036', c: '#CC9618'},
    {a: '#BBE876', b: '#8CCB48', c: '#65A428'},
    {a: '#74E4B4', b: '#3CC28A', c: '#249466'},
    {a: '#74D8F4', b: '#3CB2DC', c: '#2486B2'},
    {a: '#88B4FA', b: '#5888E6', c: '#3862BF'},
    {a: '#BE9CFA', b: '#9670E6', c: '#704ABE'},
    {a: '#F798D2', b: '#E268B2', c: '#B8428C'},
    {a: '#FFF09E', b: '#F7C846', c: '#D8961A'}
  ];
  var BASE_COL = {a: '#A57C58', b: '#7E583A', c: '#5F3F27'};
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var BURN_PX = 96;
  var BURN_SEC = 1.7;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function trans(x, y) { return 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)'; }
  function palIdx(f) { return Math.floor(Math.max(0, f) / 5) % 6; }
  function removeEl(el) { try { if (el && el.parentNode) el.parentNode.removeChild(el); } catch (e) {} }
  function hasHazard(list, id) {
    if (!list) return false;
    for (var i = 0; i < list.length; i++) {
      if (list[i] === id) return true;
    }
    return false;
  }

  function easeOutBack(u) {
    var c1 = 1.45;
    var c3 = c1 + 1;
    var t = u - 1;
    return 1 + c3 * t * t * t + c1 * t * t;
  }

  // 한 프레임에 여러 번 묻는 값이라 질의 객체를 한 번만 만든다
  var motionQuery = null;
  try { if (typeof window !== 'undefined' && window.matchMedia) motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)'); } catch (eMq) {}
  function isReducedMotion() { return !!(motionQuery && motionQuery.matches); }

  function artUrl(name) {
    return (typeof HBArt !== 'undefined' && HBArt && HBArt.url) ? HBArt.url(name) : null;
  }

  function raf(fn) {
    if (typeof window !== 'undefined' && window.requestAnimationFrame) {
      window.requestAnimationFrame(fn);
    } else {
      setTimeout(fn, 16);
    }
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

  function mkBody(a, b, c) {
    var el = document.createElement('div');
    el.className = 'body';
    el.style.setProperty('--a', a);
    el.style.setProperty('--b', b);
    el.style.setProperty('--c', c);
    return el;
  }

  function makeLadder(x) {
    var el = document.createElement('div');
    el.className = 'cat-ladder';
    el.style.display = 'none';
    var railL = document.createElement('div');
    railL.className = 'cat-ladder-rail rail-l';
    var railR = document.createElement('div');
    railR.className = 'cat-ladder-rail rail-r';
    var rungsEl = document.createElement('div');
    rungsEl.className = 'cat-ladder-rungs';
    var platEl = document.createElement('div');
    platEl.className = 'cat-ladder-plat';
    el.appendChild(rungsEl);
    el.appendChild(railL);
    el.appendChild(railR);
    el.appendChild(platEl);
    return {el: el, rungsEl: rungsEl, rungCount: 0, x: x};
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

  function makeBirdSvg(wingDown) {
    var svg = svgNode('svg', {viewBox: '0 0 120 84', width: '120', height: '84', 'aria-hidden': 'true'});
    // 꼬리 깃털
    svg.appendChild(svgNode('path', {
      d: 'M18 44 L4 34 L9 46 L2 52 L20 54 Z',
      fill: '#4888C2', stroke: '#402D1B', 'stroke-width': '3', 'stroke-linejoin': 'round'
    }));
    // 뒤 날개
    svg.appendChild(svgNode('path', {
      d: wingDown
        ? 'M42 48 Q26 68 18 76 Q38 72 56 54 Z'
        : 'M42 36 Q26 12 18 6 Q42 10 58 34 Z',
      fill: '#5CA2DC', stroke: '#402D1B', 'stroke-width': '3', 'stroke-linejoin': 'round'
    }));
    // 몸통
    svg.appendChild(svgNode('ellipse', {
      cx: '58', cy: '48', rx: '34', ry: '22',
      fill: '#72B8EB', stroke: '#402D1B', 'stroke-width': '3'
    }));
    // 배 (크림색)
    svg.appendChild(svgNode('path', {
      d: 'M34 52 Q56 70 84 54 Q74 68 54 68 Q40 67 34 52 Z',
      fill: '#FFF6E2'
    }));
    // 앞 날개
    svg.appendChild(svgNode('path', {
      d: wingDown
        ? 'M44 46 Q48 76 30 80 Q58 76 70 52 Z'
        : 'M44 42 Q50 10 34 6 Q64 12 72 38 Z',
      fill: '#8ED0F8', stroke: '#402D1B', 'stroke-width': '3', 'stroke-linejoin': 'round'
    }));
    // 머리 장식 깃
    svg.appendChild(svgNode('path', {
      d: 'M78 28 Q84 18 90 24 Q86 28 84 31 Z',
      fill: '#F6C64E', stroke: '#402D1B', 'stroke-width': '2.5', 'stroke-linejoin': 'round'
    }));
    // 부리 (아래로 판을 물기 좋게)
    svg.appendChild(svgNode('path', {
      d: 'M88 42 L114 48 L92 56 Z',
      fill: '#F59F2E', stroke: '#402D1B', 'stroke-width': '3', 'stroke-linejoin': 'round'
    }));
    svg.appendChild(svgNode('path', {
      d: 'M90 50 L108 57 L88 58 Z',
      fill: '#DE7A1A', stroke: '#402D1B', 'stroke-width': '2.5', 'stroke-linejoin': 'round'
    }));
    // 눈과 볼터치
    svg.appendChild(svgNode('circle', {cx: '82', cy: '40', r: '5.2', fill: '#FFFFFF', stroke: '#402D1B', 'stroke-width': '2.4'}));
    svg.appendChild(svgNode('circle', {cx: '83.8', cy: '40', r: '2.5', fill: '#2E1E0F'}));
    svg.appendChild(svgNode('circle', {cx: '84.8', cy: '38.8', r: '1', fill: '#FFFFFF'}));
    svg.appendChild(svgNode('ellipse', {cx: '75', cy: '47', rx: '4.5', ry: '2.6', fill: '#F79D92', opacity: '0.75'}));
    return svg;
  }

  function makeScientistSvg() {
    var svg = svgNode('svg', {viewBox: '0 0 72 96', width: '72', height: '96', 'aria-hidden': 'true'});
    // 열기구 풍선 몸체
    svg.appendChild(svgNode('path', {
      d: 'M36 4 C16 4 6 18 8 34 C10 47 21 54 25 60 L47 60 C51 54 62 47 64 34 C66 18 56 4 36 4 Z',
      fill: '#2CC5C8', stroke: '#402D1B', 'stroke-width': '2.8', 'stroke-linejoin': 'round'
    }));
    // 줄무늬 패널
    svg.appendChild(svgNode('path', {
      d: 'M36 4 C25 4 21 19 22 35 C23 47 27 54 30 60 L42 60 C45 54 49 47 50 35 C51 19 47 4 36 4 Z',
      fill: '#FFF5DA', stroke: '#402D1B', 'stroke-width': '2.2'
    }));
    svg.appendChild(svgNode('path', {
      d: 'M10 34 Q36 42 62 34',
      fill: 'none', stroke: '#F4B438', 'stroke-width': '5'
    }));
    // 밧줄
    svg.appendChild(svgNode('line', {x1: '27', y1: '60', x2: '24', y2: '72', stroke: '#6E4B28', 'stroke-width': '2.2'}));
    svg.appendChild(svgNode('line', {x1: '45', y1: '60', x2: '48', y2: '72', stroke: '#6E4B28', 'stroke-width': '2.2'}));
    // 과학자 머리 + 흰 머리 + 고글
    svg.appendChild(svgNode('circle', {cx: '36', cy: '63', r: '8', fill: '#FFE2C2', stroke: '#402D1B', 'stroke-width': '2.2'}));
    svg.appendChild(svgNode('path', {
      d: 'M27 61 Q27 53 36 53 Q45 53 45 61 Q41 58 36 58 Q31 58 27 61 Z',
      fill: '#FFFFFF', stroke: '#402D1B', 'stroke-width': '2'
    }));
    svg.appendChild(svgNode('circle', {cx: '32.8', cy: '63.2', r: '2.7', fill: '#8EF2F5', stroke: '#402D1B', 'stroke-width': '1.6'}));
    svg.appendChild(svgNode('circle', {cx: '39.2', cy: '63.2', r: '2.7', fill: '#8EF2F5', stroke: '#402D1B', 'stroke-width': '1.6'}));
    // 바구니
    svg.appendChild(svgNode('rect', {
      x: '20', y: '71', width: '32', height: '20', rx: '5',
      fill: '#DF9B52', stroke: '#402D1B', 'stroke-width': '2.6'
    }));
    svg.appendChild(svgNode('rect', {
      x: '18', y: '69', width: '36', height: '5', rx: '2.5',
      fill: '#F6C674', stroke: '#402D1B', 'stroke-width': '2.2'
    }));
    return svg;
  }

  function makeBonusBoxSvg() {
    var svg = svgNode('svg', {viewBox: '0 0 40 40', width: '34', height: '34', 'aria-hidden': 'true'});
    // 리본 매듭
    svg.appendChild(svgNode('path', {
      d: 'M20 12 C13 4 7 6 10 12 C12 15 17 14 20 13 C23 14 28 15 30 12 C33 6 27 4 20 12 Z',
      fill: '#FF5E6C', stroke: '#402D1B', 'stroke-width': '2.2', 'stroke-linejoin': 'round'
    }));
    // 상자 몸체
    svg.appendChild(svgNode('rect', {
      x: '6', y: '14', width: '28', height: '21', rx: '4',
      fill: '#F8C63D', stroke: '#402D1B', 'stroke-width': '2.4'
    }));
    // 뚜껑
    svg.appendChild(svgNode('rect', {
      x: '4', y: '11', width: '32', height: '7', rx: '3',
      fill: '#FFE278', stroke: '#402D1B', 'stroke-width': '2.4'
    }));
    // 세로 리본
    svg.appendChild(svgNode('rect', {
      x: '17', y: '11', width: '6', height: '24',
      fill: '#FF5E6C', stroke: '#402D1B', 'stroke-width': '1.8'
    }));
    // 별 장식
    svg.appendChild(svgNode('polygon', {
      points: '20,18 21.8,21.6 25.8,22.1 22.9,24.8 23.6,28.8 20,26.8 16.4,28.8 17.1,24.8 14.2,22.1 18.2,21.6',
      fill: '#FFFCE0', stroke: '#402D1B', 'stroke-width': '1.2', 'stroke-linejoin': 'round'
    }));
    return svg;
  }

  function resolveItem(id) {
    var it = (typeof HBCore !== 'undefined' && HBCore && HBCore.itemById) ? HBCore.itemById(id) : null;
    if (it) return it;
    if (id === 'bonus') {
      return {
        id: 'bonus', grade: 'gold', dur: 0,
        name: '보너스 상자', use: '보너스 타임', did: '10층이 저절로 쌓여요!',
        accent: '#F5B82E', icon: '🎁'
      };
    }
    return null;
  }

  function perfPalette(combo) {
    var c = combo || 1;
    if (c >= 10) {
      return {
        main: '#FFE169', hi: '#FFFFFF', deep: '#FF78B4', rainbow: true,
        cols: ['#FF6B6B', '#FFA94D', '#FFE066', '#69DB7C', '#4DABF7', '#B197FC', '#F783AC']
      };
    }
    if (c >= 7) {
      return {
        main: '#C28EFF', hi: '#F0E4FF', deep: '#824CE0', rainbow: false,
        cols: ['#F0E4FF', '#C28EFF', '#9660F2', '#7CE6FF']
      };
    }
    if (c >= 5) {
      return {
        main: '#FF78B4', hi: '#FFE0EF', deep: '#E0428A', rainbow: false,
        cols: ['#FFE0EF', '#FF8CC0', '#F4569C', '#FFE08A']
      };
    }
    if (c >= 3) {
      return {
        main: '#FFA044', hi: '#FFE6C4', deep: '#E8681C', rainbow: false,
        cols: ['#FFE6C4', '#FFB258', '#FF7E30', '#FFE066']
      };
    }
    return {
      main: '#FFE169', hi: '#FFF8CC', deep: '#F2A91E', rainbow: false,
      cols: ['#FFF8CC', '#FFE169', '#F4B832', '#FFD147']
    };
  }

  // 특수블록 판 색(어느 꾸미기를 써도 똑같이 보여 바로 알아본다)
  var SP_PAL = {
    regen: {a: '#C9F7CF', b: '#58D283', c: '#1F9A55'},
    magnet: {a: '#FFB3A8', b: '#F0584F', c: '#B9272B'},
    steel: {a: '#F1F6FA', b: '#A9BACA', c: '#66798D'},
    lucky: {a: '#FFF6B8', b: '#FFD23F', c: '#E09A12'}
  };

  var KITE_LINES = ['헤헷, 안 보이지?', '다 가려버리겠어!', '너의 실력을 보여봐', '어디 한번 맞혀 봐!', '눈 감고도 쌓을 수 있어?'];

  function bonusReasonText(reason, floors, total) {
    if (reason === 'item' && total >= 20) return '큰 보너스 상자!';
    if (reason === 'combo') return 'PERFECT 5번 달성!';
    if (reason === 'item') return '보너스 상자!';
    if (reason === 'floor') {
      var milestone = (floors && floors >= 50) ? (Math.floor(floors / 50) * 50) : 50;
      return milestone + '층 돌파!';
    }
    if (reason === 'rescue') return '위기 탈출!';
    if (reason === 'lucky') return '행운이 터졌어요!';
    return '10층이 저절로 쌓여요!';
  }

  function fillItemGraphic(container, item) {
    while (container.firstChild) container.removeChild(container.firstChild);
    var u = item ? artUrl('item_' + item.id + '.png') : null;
    if (u) container.appendChild(mkImg(u));
    else if (item && item.id === 'bonus') container.appendChild(makeBonusBoxSvg());
    else container.textContent = item ? (item.icon || '') : '';
  }

  function create(opts) {
    opts = opts || {};
    var appEl = opts.appEl || null;
    var stageEl = opts.stageEl || null;
    var worldBgEl = opts.worldBgEl || null;
    var gustStripesEl = opts.gustStripesEl || null;
    var worldEl = opts.worldEl || null;
    var stackEl = opts.stackEl || null;
    var canvasEl = opts.canvasEl || null;
    var layerEl = opts.layerEl || null;
    var slotsEl = opts.slotsEl || null;
    var bannerEl = opts.bannerEl || (typeof document !== 'undefined' ? document.getElementById('banner') : null);
    var nextZoneCueEl = opts.nextZoneCueEl || (typeof document !== 'undefined' ? document.getElementById('nextZoneCue') : null);
    var fxLineEl = opts.fxLineEl || (typeof document !== 'undefined' ? document.getElementById('fxLine') : null);
    var onPick = typeof opts.onPick === 'function' ? opts.onPick : null;

    var ctx2d = null;
    try {
      if (canvasEl && canvasEl.getContext) ctx2d = canvasEl.getContext('2d');
    } catch (e0) {
      ctx2d = null;
    }

    var W = WORLD_W;
    var H = 640;
    var scale = 1;
    var DPR = 1;
    var baseBottom = H - 46;

    var stageDef = null;
    var camY = 0;
    var camTarget = 0;
    var shakeMag = 0;
    var shakeDur = 0.001;
    var shakeLeft = 0;
    var sx = 0;
    var sy = 0;
    var zoom = 1;
    var zoomTarget = 1;
    var zoomUntil = 0;
    var flash = 0;

    var runToken = 0;
    var blockEls = [];
    var goldRimMap = {};
    var bonusColorMap = {};
    var transientEls = [];
    var parts = [];
    var amb = [];
    var perfRays = null;
    var perfMeteors = [];
    var fireworkShells = [];
    var itemFlyTrails = [];
    var sciGhosts = [];
    var recentFrameMs = 16;
    var lastFrameT = 0;
    var partThrottleFlip = false;
    var flashTimes = [];
    var skyBright = 0;
    var failDim = 0;
    var goldTrailTimer = 0;
    var sciGhostTimer = 0;
    var lastZoneClearTick = -1;
    var lastRecordFwAt = -9999;

    var bonusActive = false;
    var bonusSkyAlpha = 0;
    var bonusRayAngle = 0;
    var bonusTotal = 10;
    var bonusCount = 0;
    var bonusPoints = 0;
    var bonusBannerTk = 0;
    var bonusBannerTimers = [];

    var pendingFall = null;
    var birdAnim = {
      mode: 'hidden', // 'hidden' | 'carry' | 'exit'
      startTick: 0,
      ratio: 1,
      side: -1,
      exitElapsed: 0,
      exitDur: 0.45,
      lastX: 0,
      lastY: 0,
      flapT: 0,
      flapDown: false
    };

    var sciMode = 'hidden'; // 'hidden' | 'enter' | 'active' | 'exit'
    var sciSide = 1;
    var sciCurX = W + 20;
    var sciCurY = 0;
    var sciAnim = null;
    var sciBubbleUntil = 0;
    var sciShownOnce = false;
    var sciLeftShown = -1;
    var sciOnPrev = false;

    var fieldMap = {};
    var fieldList = [];

    var lastFly = null;
    var flyBand = -1;
    var flyShownW = -1;
    var lastLandCx = W / 2;
    var lastLandY = 0;

    var catMood = 'sit';
    var catMoodUntil = 0;
    var catShownArt = '';
    var catFootRatio = 1;
    var parcelShownArt = '';
    var gustKind = '';

    var ladderFloors = -1;
    var ladderCurY = 0;
    var ladderAnim = null;
    var ladderMode = 'hidden'; // 'hidden' | 'enter' | 'active' | 'exit'
    var lastCatSide = 1;
    var lastCatBoss = false;
    var exitCat = null;
    var catJump = null;
    var fogLastY = 0;

    var bestFloor = 0;
    var bestPassed = false;
    var bestShownFloor = -1;

    var kiteState = 'hidden'; // 'hidden' | 'warn' | 'blow' | 'exit'
    var kiteT = 0;
    var kiteDir = 1;
    var kiteLastX = (W - BIG_KITE_W) / 2;
    var kiteLastY = 0;

    var cannonActiveSide = 0;
    var cannonBallAnim = null;

    var sideT = 0;             // 양옆 불기둥·태풍이 흐른 시간
    var fireK = 0;
    var stormK = 0;
    var galeSide = 1;
    var galeSize = 0;      // 0 일반, 1 중형, 2 대형
    var gustK = 0;         // 돌풍 구름이 나온 정도
    var gustB = 0;         // 부는 정도
    var gustDir = 1;
    var gustPow = 0;
    var boltSeed = 1;
    var boltA = 0;
    var auraT = 0;
    var regenTimer = 0;
    var pullFrom = null;       // 자석블록이 판을 당겨 오기 전 자리
    var kiteLine = -1;


    // 영구 재사용 요소: 최고 기록 줄, 양쪽 나무 사다리, 대포 사다리, 받침, 설계도 윤곽 3개, 폭 눈금, 첫 판 안내, 조준선, 고양이, 대포, 안개, 큰 연, 움직이는 판+짐
    var bestLineEl = document.createElement('div');
    bestLineEl.className = 'best-record-line';
    bestLineEl.style.display = 'none';
    bestLineEl.appendChild(mkSpan('best-record-flag', ''));
    var bestLineTxt = mkSpan('best-record-txt', '');
    bestLineEl.appendChild(bestLineTxt);
    if (stackEl) stackEl.appendChild(bestLineEl);
    // 친구 도전장으로 들어왔을 때 친구가 쌓은 층
    var rivalFloor = 0;
    var rivalLineEl = document.createElement('div');
    rivalLineEl.className = 'best-record-line rival';
    rivalLineEl.style.display = 'none';
    rivalLineEl.appendChild(mkSpan('best-record-flag', ''));
    var rivalLineTxt = mkSpan('best-record-txt', '');
    rivalLineEl.appendChild(rivalLineTxt);
    if (stackEl) stackEl.appendChild(rivalLineEl);

    // 다음 랜드마크 높이를 알리는 작은 푯말(화면 오른쪽 끝, 탑 뒤)
    var markLineEl = document.createElement('div');
    markLineEl.className = 'mark-line';
    markLineEl.style.display = 'none';
    var markIcoEl = mkSpan('mark-ico', '');
    var markTxtEl = mkSpan('mark-txt', '');
    markLineEl.appendChild(markTxtEl);
    markLineEl.appendChild(markIcoEl);
    if (stackEl) stackEl.appendChild(markLineEl);
    var markShown = '';

    var ladderLeft = makeLadder(LADDER_L_X);
    var ladderRight = makeLadder(LADDER_R_X);
    var cannonLadderL = makeLadder(LADDER_L_X);
    var cannonLadderR = makeLadder(LADDER_R_X);
    if (stackEl) {
      stackEl.appendChild(ladderLeft.el);
      stackEl.appendChild(ladderRight.el);
      stackEl.appendChild(cannonLadderL.el);
      stackEl.appendChild(cannonLadderR.el);
    }

    var baseEl = document.createElement('div');
    baseEl.className = 'blk base';
    baseEl.appendChild(mkBody(BASE_COL.a, BASE_COL.b, BASE_COL.c));
    if (stackEl) stackEl.appendChild(baseEl);

    var planEls = [];
    for (var pi = 0; pi < 3; pi++) {
      var pe = document.createElement('div');
      pe.className = 'plan-outline step-' + pi;
      pe.style.height = BLK_H + 'px';
      pe.style.display = 'none';
      if (stackEl) stackEl.appendChild(pe);
      planEls.push(pe);
    }

    var guideZoneEl = document.createElement('div');
    guideZoneEl.className = 'guide-zone';
    guideZoneEl.style.height = BLK_H + 'px';
    guideZoneEl.style.display = 'none';
    if (stackEl) stackEl.appendChild(guideZoneEl);

    var widthRulerEl = document.createElement('div');
    widthRulerEl.className = 'width-ruler';
    widthRulerEl.style.display = 'none';
    var widthRulerBar = document.createElement('div');
    widthRulerBar.className = 'width-ruler-bar';
    widthRulerEl.appendChild(widthRulerBar);
    if (stackEl) stackEl.appendChild(widthRulerEl);

    var catShadowEl = document.createElement('div');
    catShadowEl.className = 'cat-shadow';
    catShadowEl.style.display = 'none';
    if (stackEl) stackEl.appendChild(catShadowEl);
    // 태풍에 휘둘리는 판이 떨어질 자리
    var galeShadowEl = document.createElement('div');
    galeShadowEl.className = 'cat-shadow gale-shadow';
    galeShadowEl.style.display = 'none';
    if (stackEl) stackEl.appendChild(galeShadowEl);
    var galeLean = 0;
    // 폭 조건을 눈으로 보여 주는 선: 빨강은 미션 목표, 금색은 왕관 조건. 탑 맨 위에 겹쳐 그린다
    var widthMarks = [];
    ['goal', 'star'].forEach(function (kind) {
      var m = document.createElement('div');
      m.className = 'width-mark ' + kind;
      m.style.display = 'none';
      if (stackEl) stackEl.appendChild(m);
      widthMarks.push(m);
    });

    var aimEl = document.createElement('div');
    aimEl.className = 'aim';
    aimEl.style.opacity = '0';
    if (stackEl) stackEl.appendChild(aimEl);

    var catEl = document.createElement('div');
    catEl.className = 'cat-actor';
    catEl.style.display = 'none';
    if (stackEl) stackEl.appendChild(catEl);

    var cannonAimEl = document.createElement('div');
    cannonAimEl.className = 'cannon-aim-mark';
    cannonAimEl.style.display = 'none';
    if (stackEl) stackEl.appendChild(cannonAimEl);

    var cannonImgUrl = artUrl('hz_cannon.png');
    var hasCannonArt = !!cannonImgUrl;

    function makeCannonSlot(side, lad) {
      var el = document.createElement('div');
      el.className = 'cannon-actor' + (hasCannonArt ? ' has-art' : '') + (side > 0 ? ' flip' : '');
      el.style.display = 'none';
      var vis = document.createElement('div');
      vis.className = 'cannon-visual';
      if (cannonImgUrl) {
        vis.appendChild(mkImg(cannonImgUrl));
      } else {
        var cfb = document.createElement('div');
        cfb.className = 'cannon-fb';
        cfb.appendChild(mkSpan('cannon-barrel', ''));
        cfb.appendChild(mkSpan('cannon-muzzle-ring', ''));
        cfb.appendChild(mkSpan('cannon-carriage', ''));
        cfb.appendChild(mkSpan('cannon-wheel', ''));
        vis.appendChild(cfb);
      }
      vis.appendChild(mkSpan('cannon-fuse', ''));
      vis.appendChild(mkSpan('cannon-spark', ''));
      el.appendChild(vis);
      if (stackEl) stackEl.appendChild(el);
      return {
        side: side,
        ladder: lad,
        el: el,
        mode: 'hidden',
        y: 0,
        anim: null,
        recoilUntil: 0
      };
    }

    var cannonSlotL = makeCannonSlot(-1, cannonLadderL);
    var cannonSlotR = makeCannonSlot(1, cannonLadderR);
    var cannonSlots = [cannonSlotL, cannonSlotR];

    var cannonBallUrl = artUrl('hz_cannonball.png');
    var hasCannonBallArt = !!cannonBallUrl;
    var cannonBallEl = document.createElement('div');
    cannonBallEl.className = hasCannonBallArt ? 'cannon-ball has-art' : 'cannon-ball';
    cannonBallEl.style.display = 'none';
    if (cannonBallUrl) cannonBallEl.appendChild(mkImg(cannonBallUrl));
    else cannonBallEl.appendChild(mkSpan('cannon-ball-fb', ''));
    if (stackEl) stackEl.appendChild(cannonBallEl);

    var fogBandEl = document.createElement('div');
    fogBandEl.className = 'fog-band';
    var fogSideLEl = document.createElement('div');
    fogSideLEl.className = 'fog-side side-l';
    var fogSideREl = document.createElement('div');
    fogSideREl.className = 'fog-side side-r';
    var fogCoreEl = document.createElement('div');
    fogCoreEl.className = 'fog-core';
    var fogMidEl = document.createElement('div');
    fogMidEl.className = 'fog-mid';
    var fogImgUrl = artUrl('hz_fog.png');
    if (fogImgUrl) {
      var fogImg = mkImg(fogImgUrl);
      fogImg.className = 'fog-core-img';
      fogMidEl.appendChild(fogImg);
    }
    fogCoreEl.appendChild(fogMidEl);

    var fogTopPuffs = [
      {x: -10, y: 12, d: 68},
      {x: 34,  y: -6, d: 86},
      {x: 94,  y: 18, d: 46},
      {x: 124, y: 4,  d: 76},
      {x: 178, y: -10, d: 90},
      {x: 244, y: 16, d: 44},
      {x: 272, y: 0,  d: 80},
      {x: 328, y: 15, d: 52},
      {x: 362, y: -5, d: 84},
      {x: 420, y: 12, d: 60}
    ];
    var fogBotPuffs = [
      {x: -8,  y: 132, d: 64},
      {x: 36,  y: 144, d: 44},
      {x: 62,  y: 120, d: 88},
      {x: 128, y: 140, d: 50},
      {x: 162, y: 126, d: 78},
      {x: 220, y: 146, d: 42},
      {x: 244, y: 118, d: 90},
      {x: 312, y: 138, d: 56},
      {x: 348, y: 124, d: 82},
      {x: 408, y: 134, d: 66}
    ];
    var fpi, fpf, fpEl;
    for (fpi = 0; fpi < fogTopPuffs.length; fpi++) {
      fpf = fogTopPuffs[fpi];
      fpEl = document.createElement('div');
      fpEl.className = 'fog-puff fog-puff-top';
      fpEl.style.left = fpf.x + 'px';
      fpEl.style.top = fpf.y + 'px';
      fpEl.style.width = fpf.d + 'px';
      fpEl.style.height = fpf.d + 'px';
      fogCoreEl.appendChild(fpEl);
    }
    for (fpi = 0; fpi < fogBotPuffs.length; fpi++) {
      fpf = fogBotPuffs[fpi];
      fpEl = document.createElement('div');
      fpEl.className = 'fog-puff fog-puff-bot';
      fpEl.style.left = fpf.x + 'px';
      fpEl.style.top = fpf.y + 'px';
      fpEl.style.width = fpf.d + 'px';
      fpEl.style.height = fpf.d + 'px';
      fogCoreEl.appendChild(fpEl);
    }
    fogBandEl.appendChild(fogSideLEl);
    fogBandEl.appendChild(fogSideREl);
    fogBandEl.appendChild(fogCoreEl);
    if (stackEl) stackEl.appendChild(fogBandEl);

    // 큰 연 (#stack 내부 z-index:5, 놓을 자리와 맨 위 판 앞, 움직이는 판 6보다 뒤)
    var bigKiteImgUrl = artUrl('hz_kite_big.png');
    var hasBigKiteArt = !!bigKiteImgUrl;
    var bigKiteEl = document.createElement('div');
    bigKiteEl.className = hasBigKiteArt ? 'big-kite has-art' : 'big-kite';
    bigKiteEl.style.display = 'none';
    bigKiteEl.appendChild(mkSpan('big-kite-string', ''));
    if (bigKiteImgUrl) {
      var bkArt = document.createElement('div');
      bkArt.className = 'big-kite-art';
      bkArt.appendChild(mkImg(bigKiteImgUrl));
      bigKiteEl.appendChild(bkArt);
    } else {
      var bkShield = document.createElement('div');
      bkShield.className = 'big-kite-shield';
      var bkCrest = document.createElement('div');
      bkCrest.className = 'big-kite-crest';
      var smallKiteUrl = artUrl('hz_kite.png');
      if (smallKiteUrl) bkCrest.appendChild(mkImg(smallKiteUrl));
      else bkCrest.appendChild(mkSpan('big-kite-crest-face', '연'));
      bkShield.appendChild(bkCrest);
      bigKiteEl.appendChild(bkShield);
      var bkTails = document.createElement('div');
      bkTails.className = 'big-kite-tails';
      bkTails.appendChild(mkSpan('big-kite-tail', ''));
      bkTails.appendChild(mkSpan('big-kite-tail mid', ''));
      bkTails.appendChild(mkSpan('big-kite-tail', ''));
      bigKiteEl.appendChild(bkTails);
    }
    var kiteBubbleEl = mkSpan('kite-bubble', '');
    bigKiteEl.appendChild(kiteBubbleEl);
    if (stackEl) stackEl.appendChild(bigKiteEl);

    var flyEl = document.createElement('div');
    flyEl.className = 'blk fly';
    flyEl.style.height = BLK_H + 'px';
    flyEl.style.display = 'none';
    var flyBodyEl = mkBody(PAL[0].a, PAL[0].b, PAL[0].c);
    flyEl.appendChild(flyBodyEl);

    var flyMarkEl = mkSpan('sp-mark', '');
    flyMarkEl.style.display = 'none';
    flyEl.appendChild(flyMarkEl);
    var flyMarkId = '';
    var flyShieldEl = mkSpan('fly-shield', '');
    flyShieldEl.style.display = 'none';
    flyEl.appendChild(flyShieldEl);
    var flyTagEl = mkSpan('fly-tag', '');
    flyTagEl.style.display = 'none';
    flyEl.appendChild(flyTagEl);
    var flyTagTxt = '';
    var flyCharEl = mkSpan('char', '');
    flyCharEl.style.display = 'none';
    flyEl.insertBefore(flyCharEl, flyMarkEl);
    var flyPtsEl = mkSpan('blk-pts', '');
    flyEl.appendChild(flyPtsEl);
    var flyPts = -1;
    var flyPtsFloor = -1;

    // 불붙은 판 끝: 불꽃을 그리는 작은 캔버스. 놓인 뒤에는 그 판을 따라간다
    var burnEl = document.createElement('canvas');
    burnEl.className = 'burn-fx';
    burnEl.width = burnEl.height = BURN_PX * 2;
    burnEl.style.display = 'none';
    var burnCtx = burnEl.getContext ? burnEl.getContext('2d') : null;
    if (burnCtx) burnCtx.scale(2, 2);
    if (stackEl) stackEl.appendChild(burnEl);
    var burning = null;

    var parcelEl = document.createElement('div');
    parcelEl.className = 'cargo-parcel side-r';
    parcelEl.style.display = 'none';
    flyEl.appendChild(parcelEl);
    if (stackEl) stackEl.appendChild(flyEl);

    // 도깨비가 옮겨 놓을 자리(움직이는 판 6보다 뒤)
    var goblinEl = document.createElement('div');
    goblinEl.className = 'goblin-ghost';
    goblinEl.style.height = BLK_H + 'px';
    goblinEl.style.display = 'none';
    var goblinFace = mkSpan('goblin-face', '');
    var goblinUrl = artUrl('hz_goblin.png') || artUrl('hz_goblin.svg');
    if (goblinUrl) goblinFace.appendChild(mkImg(goblinUrl));
    else goblinFace.textContent = '👺';
    goblinEl.appendChild(goblinFace);
    if (stackEl) stackEl.appendChild(goblinEl);
    var iceDripTimer = 0;
    var flameTimer = 0;
    var glueNext = false;

    // 과학자 느려지는 구간 띠 (#stack 내부 z-index:4, 움직이는 판 6보다 뒤)
    var sciZoneEl = document.createElement('div');
    sciZoneEl.className = 'sci-zone';
    sciZoneEl.style.height = BLK_H + 'px';
    sciZoneEl.style.display = 'none';
    var sciZonePerfEl = document.createElement('div');
    sciZonePerfEl.className = 'sci-zone-perf';
    var sciPostLEl = document.createElement('div');
    sciPostLEl.className = 'sci-zone-post post-l';
    var sciPostREl = document.createElement('div');
    sciPostREl.className = 'sci-zone-post post-r';
    sciZoneEl.appendChild(sciZonePerfEl);
    sciZoneEl.appendChild(sciPostLEl);
    sciZoneEl.appendChild(sciPostREl);
    if (stackEl) stackEl.appendChild(sciZoneEl);

    // 과학자 열기구 (#stack 내부 z-index:4, 폭 72px, 바구니 불빛 3개, 말풍선 1초)
    var sciImgUrl = artUrl('npc_scientist.png');
    var sciEl = document.createElement('div');
    sciEl.className = 'sci-actor' + (sciImgUrl ? ' has-art' : '');
    sciEl.style.display = 'none';
    var sciArtWrap = document.createElement('div');
    sciArtWrap.className = 'sci-art';
    if (sciImgUrl) sciArtWrap.appendChild(mkImg(sciImgUrl));
    else sciArtWrap.appendChild(makeScientistSvg());
    sciEl.appendChild(sciArtWrap);
    var sciLightsEl = document.createElement('div');
    sciLightsEl.className = 'sci-lights';
    var sciLightDots = [];
    for (var sli = 0; sli < 3; sli++) {
      var slDot = document.createElement('i');
      sciLightsEl.appendChild(slDot);
      sciLightDots.push(slDot);
    }
    sciEl.appendChild(sciLightsEl);
    var sciBubbleEl = document.createElement('div');
    sciBubbleEl.className = 'sci-bubble';
    sciBubbleEl.textContent = '내가 도와줄게!';
    sciEl.appendChild(sciBubbleEl);
    if (stackEl) stackEl.appendChild(sciEl);

    // 새가 문/떨어지는 판 재사용 요소 (#stack 내부 z-index:6)
    var fallEl = document.createElement('div');
    fallEl.className = 'blk fly falling-blk';
    fallEl.style.height = BLK_H + 'px';
    fallEl.style.display = 'none';
    var fallBodyEl = mkBody(PAL[0].a, PAL[0].b, PAL[0].c);
    fallEl.appendChild(fallBodyEl);
    var fallPtsEl = mkSpan('blk-pts', '');
    fallEl.appendChild(fallPtsEl);
    var fallPts = 0;
    if (stackEl) stackEl.appendChild(fallEl);

    // 큰 새 (#stack 내부 z-index:7, 폭 120px, 날갯짓 art/SVG)
    var birdUpUrl = artUrl('hz_bird.png');
    var birdDownUrl = artUrl('hz_bird_down.png');
    var birdHasBothArt = !!(birdUpUrl && birdDownUrl);
    var birdSingleUrl = birdUpUrl || birdDownUrl || null;
    var birdEl = document.createElement('div');
    birdEl.className = 'bird-actor' + (birdSingleUrl ? ' has-art' : '');
    birdEl.style.display = 'none';
    var birdVisEl = document.createElement('div');
    birdVisEl.className = 'bird-visual';
    var birdFrameUp = document.createElement('div');
    birdFrameUp.className = 'bird-frame up';
    var birdFrameDown = document.createElement('div');
    birdFrameDown.className = 'bird-frame down';
    if (birdHasBothArt) {
      birdFrameUp.appendChild(mkImg(birdUpUrl));
      birdFrameDown.appendChild(mkImg(birdDownUrl));
    } else if (birdSingleUrl) {
      birdFrameUp.appendChild(mkImg(birdSingleUrl));
      birdFrameDown.style.display = 'none';
    } else {
      birdFrameUp.appendChild(makeBirdSvg(false));
      birdFrameDown.appendChild(makeBirdSvg(true));
    }
    birdFrameDown.style.display = 'none';
    birdVisEl.appendChild(birdFrameUp);
    birdVisEl.appendChild(birdFrameDown);
    birdEl.appendChild(birdVisEl);
    if (stackEl) stackEl.appendChild(birdEl);

    // 보너스 타임 1~10 카운터 (#stack 내부 z-index:7)
    var bonusCountEl = document.createElement('div');
    bonusCountEl.className = 'bonus-counter';
    bonusCountEl.style.display = 'none';
    if (stackEl) stackEl.appendChild(bonusCountEl);

    // 무대 기준 오버레이 요소: 돌풍 깃발, 보너스 큰 글자 배너 (#stage 기준 좌표)
    var stageHost = stageEl || layerEl;
    var bonusBannerEl = (typeof document !== 'undefined') ? document.getElementById('bonusBanner') : null;
    if (!bonusBannerEl) {
      bonusBannerEl = document.createElement('div');
      bonusBannerEl.id = 'bonusBanner';
      bonusBannerEl.className = 'bonus-banner';
      bonusBannerEl.setAttribute('aria-live', 'polite');
      bonusBannerEl.appendChild(document.createElement('b'));
      bonusBannerEl.appendChild(document.createElement('span'));
      if (stageHost) stageHost.appendChild(bonusBannerEl);
    } else if (!bonusBannerEl.parentNode && stageHost) {
      stageHost.appendChild(bonusBannerEl);
    }
    var bonusBannerTitleEl = bonusBannerEl.getElementsByTagName('b')[0];
    if (!bonusBannerTitleEl) {
      bonusBannerTitleEl = document.createElement('b');
      bonusBannerEl.appendChild(bonusBannerTitleEl);
    }
    var bonusBannerSubEl = bonusBannerEl.getElementsByTagName('span')[0];
    if (!bonusBannerSubEl) {
      bonusBannerSubEl = document.createElement('span');
      bonusBannerEl.appendChild(bonusBannerSubEl);
    }
    var gustFlagEl = document.createElement('div');
    gustFlagEl.className = 'gust-flag calm dir-r';
    gustFlagEl.style.display = 'none';
    var gustFlagArt = document.createElement('span');
    gustFlagArt.className = 'gust-flag-art';
    var flagUrl = artUrl('hz_flag.png');
    if (flagUrl) gustFlagArt.appendChild(mkImg(flagUrl));
    else gustFlagArt.appendChild(mkSpan('gust-flag-fb', ''));
    var gustFlagArrow = mkSpan('gust-flag-arrow', '바람 대기');
    gustFlagEl.appendChild(gustFlagArt);
    gustFlagEl.appendChild(gustFlagArrow);
    if (stageHost) stageHost.appendChild(gustFlagEl);

    var guideHandEl = document.createElement('div');
    guideHandEl.className = 'guide-hand';
    guideHandEl.style.display = 'none';
    var guideRippleEl = document.createElement('span');
    guideRippleEl.className = 'guide-hand-ripple';
    var guideHandArt = document.createElement('span');
    guideHandArt.className = 'guide-hand-art';
    var handUrl = artUrl('ui_hand.png');
    if (handUrl) guideHandArt.appendChild(mkImg(handUrl));
    else guideHandArt.textContent = '👆';
    var guideNowPill = mkSpan('guide-now-pill', '지금!');
    guideHandEl.appendChild(guideRippleEl);
    guideHandEl.appendChild(guideHandArt);
    guideHandEl.appendChild(guideNowPill);
    if (layerEl) layerEl.appendChild(guideHandEl);

    // 번개·소행성·폭탄·5단 블록 연출은 hazfx.js가 맡는다
    var hazFx = HBHazFx.create({
      stackEl: stackEl, flyEl: flyEl,
      artUrl: artUrl, mkImg: mkImg, mkSpan: mkSpan, isReducedMotion: isReducedMotion,
      W: function () { return W; },
      camY: function () { return camY; },
      topY: topY, flyY: flyY, towerTopY: towerTopY,
      blockEls: function () { return blockEls; },
      palFor: function (fl) { return SP_PAL[fl.sp] || PAL[(fl.band || 0) % PAL.length]; },
      pushPart: pushPart, trackTransient: trackTransient, setShake: setShake, flashEdge: flashEdge,
      popNum: popNum, boom: spawnBoom, poof: spawnPoof,
      shieldSpark: function (x, w, y, by) {
        spawnShieldSpark(x, w, y, by === 'golden' ? ['#FFF6C4', '#FFD447'] : (by === 'steel' ? ['#FFFFFF', '#FFD86B', '#B8C6D4'] : ['#E4F8FF', '#6FD0FF', '#2FA8E8']));
      },
      resizeTop: function (blk, idx, tick, cls) { animateTopBlockResize(blk, idx, 0.2, cls, null, tick); },
      healTop: function (state, ev) {
        var i = state.blocks.length - 1;
        var b = i >= 0 ? state.blocks[i] : null;
        if (!b) return;
        animateTopBlockResize(b, i, 0.4, 'refill-glow', ev.from, state.tick);
        spawnRefillFx(b.x, b.w, topY(i), ev.gain);
        spawnShieldSpark(b.x, b.w, topY(i), ['#D6FFDC', '#5BDB86', '#FFFFFF']);
        popNum(Math.min(W - 34, b.x + b.w + 26), topY(i) - 8, '+' + Math.round(ev.gain), 'good');
        syncPlan(state);
      },
      // 다섯 장이 아래에서 위로 차례로 다져진다
      landPile: function (ev, state) {
        for (var f = ev.from + 1; f <= ev.to; f++) {
          var i = f - 1;
          var b = state.blocks[i];
          if (!b) continue;
          if (blockEls[i]) removeEl(blockEls[i].el);
          blockEls[i] = makeBlockEl(b.x, topY(i), b.w, b.band, true, i, null, 'pile-land', b.sp, b.pts, b.burn);
          blockEls[i].el.style.setProperty('--pd', ((f - ev.from) * 45) + 'ms');
          spawnDust(b.x + b.w / 2, topY(i) + BLK_H + camY, b.w, b.band);
        }
        popNum(clamp(ev.x + ev.w + 30, 40, W - 40), topY(ev.to - 3), '+' + ev.n + '층!', 'good big');
        spawnConfetti(ev.x + ev.w / 2, topY(ev.to - 1) + camY - 10, 18);
        setShake(5, 0.2);
      }
    });

    function topY(i) { return baseBottom - BASE_H - (i + 1) * BLK_H; }
    function towerTopY(floors) { return baseBottom - BASE_H - floors * BLK_H; }
    function flyY(floors) { return towerTopY(floors) - FLY_GAP - BLK_H; }
    function activeHighRatio(state) {
      if (!state) return 1;
      if (pendingFall && pendingFall.high > 1) return pendingFall.high;
      if (state.phase === 'carry' && state.bird && state.bird.ratio > 1) return state.bird.ratio;
      if (state.fly && state.fly.high > 1) return state.fly.high;
      return 1;
    }
    function fxBottomScreenPx() {
      var base = 40;
      if (fxLineEl) {
        try {
          var cs = (typeof window !== 'undefined' && window.getComputedStyle) ? window.getComputedStyle(fxLineEl) : null;
          var topV = cs ? parseFloat(cs.top) : NaN;
          var maxH = cs ? parseFloat(cs.maxHeight) : NaN;
          var offH = fxLineEl.offsetHeight || 0;
          if (!isFinite(topV)) topV = 6;
          var h = Math.max(offH, isFinite(maxH) ? maxH : 34);
          if (topV + h > base) base = topV + h;
        } catch (eFxB) {}
      }
      return base;
    }
    function cueBottomScreenPx() {
      var isNarrow = !!(stageEl && stageEl.clientWidth > 0 && stageEl.clientWidth <= 350);
      var base = isNarrow ? 66 : 70;
      if (nextZoneCueEl && !nextZoneCueEl.hidden && (!nextZoneCueEl.classList || !nextZoneCueEl.classList.contains('high-hide'))) {
        try {
          var topV = nextZoneCueEl.offsetTop;
          var offH = nextZoneCueEl.offsetHeight;
          if (offH > 0 && (topV + offH) > base) base = topV + offH;
        } catch (eCuB) {}
      }
      return base;
    }
    function highSafeLayout(ratio) {
      var sc = scale || 1;
      var fxSafeW = Math.max(46, Math.ceil((fxBottomScreenPx() + 6) / sc));
      if (!(ratio > 1)) return {safeTop: fxSafeW, hideCue: false};
      var cueWanted = !!(nextZoneCueEl && !nextZoneCueEl.hidden);
      if (!cueWanted) return {safeTop: fxSafeW, hideCue: false};
      var cueSafeW = Math.max(fxSafeW, Math.ceil((cueBottomScreenPx() + 6) / sc));
      var safeBot = H - 56;
      var idealGap = ratio * FLY_GAP;
      var availWithCue = safeBot - cueSafeW - BLK_H;
      if (availWithCue >= idealGap) {
        return {safeTop: cueSafeW, hideCue: false};
      }
      return {safeTop: fxSafeW, hideCue: true};
    }
    function visualFlyGap(floors, ratio) {
      if (!(ratio > 1)) return FLY_GAP;
      var lay = highSafeLayout(ratio);
      var idealGap = ratio * FLY_GAP;
      var safeBot = H - 56;
      var availGap = safeBot - lay.safeTop - BLK_H;
      if (availGap < FLY_GAP) availGap = FLY_GAP;
      return Math.min(idealGap, availGap);
    }
    function flyYFor(floors, ratio) {
      if (!(ratio > 1)) return flyY(floors);
      return towerTopY(floors) - visualFlyGap(floors, ratio) - BLK_H;
    }
    function fogY(floors) { return towerTopY(floors) - 65; }
    function ladderTargetY(floors) { return flyY(floors) - LADDER_ABOVE_FLY; }
    function camFor(floors) { return Math.max(0, H * 0.42 - towerTopY(floors)); }
    function camForHigh(floors, ratio) {
      var baseCam = camFor(floors);
      if (!(ratio > 1)) return baseCam;
      var lay = highSafeLayout(ratio);
      var fyH = flyYFor(floors, ratio);
      var neededCam = lay.safeTop - fyH;
      var maxCam = (H - 56) - towerTopY(floors);
      var target = Math.max(baseCam, neededCam);
      if (target > maxCam) target = maxCam;
      return target < 0 ? 0 : target;
    }
    function camForState(state) {
      if (!state) return 0;
      if (pendingFall && pendingFall.high > 1) {
        return camForHigh(pendingFall.idx, pendingFall.high);
      }
      if (state.phase === 'carry' && state.bird && state.bird.ratio > 1) {
        return camForHigh(state.floors, state.bird.ratio);
      }
      if (state.fly && state.fly.high > 1) {
        return camForHigh(state.floors, state.fly.high);
      }
      return camFor(state.floors);
    }
    function syncHighCue(state) {
      if (!nextZoneCueEl || !nextZoneCueEl.classList) return;
      var ratio = activeHighRatio(state);
      if (!(ratio > 1) || !state || state.phase === 'over' || state.phase === 'bonus') {
        nextZoneCueEl.classList.remove('high-hide');
        return;
      }
      var lay = highSafeLayout(ratio);
      var hide = !!lay.hideCue;
      if (!hide && !nextZoneCueEl.hidden && state.phase === 'fly' && state.fly && state.fly.high > 1) {
        var flyScrY = (flyYFor(state.floors, ratio) + camY) * (scale || 1);
        if (flyScrY < cueBottomScreenPx() + 2) hide = true;
      }
      if (hide) nextZoneCueEl.classList.add('high-hide');
      else nextZoneCueEl.classList.remove('high-hide');
    }

    function ensureLadderRungs(lad, h) {
      while (12 + lad.rungCount * RUNG_STEP < h) {
        var r = document.createElement('div');
        r.className = 'cat-ladder-rung';
        r.style.bottom = (12 + lad.rungCount * RUNG_STEP) + 'px';
        lad.rungsEl.appendChild(r);
        lad.rungCount += 1;
      }
    }

    function ladderBottomY() {
      var minBottom = H - camY + 84;
      if (baseBottom <= minBottom) return baseBottom;
      var stepsBelow = Math.floor((baseBottom - minBottom) / RUNG_STEP);
      return baseBottom - stepsBelow * RUNG_STEP;
    }

    function positionLadder(lad, topVal) {
      var bot = ladderBottomY();
      var h = Math.max(20, bot - topVal);
      ensureLadderRungs(lad, h);
      lad.el.style.height = h.toFixed(2) + 'px';
      lad.el.style.transform = trans(lad.x, topVal);
    }

    function cannonLadderBottomY() {
      var cannonBoxH = hasCannonArt ? CANNON_ART_SIZE : CANNON_H;
      var minBottom = H - camY + cannonBoxH + 40;
      if (baseBottom <= minBottom) {
        var stepsAbove = Math.ceil((minBottom - baseBottom) / RUNG_STEP);
        return baseBottom + stepsAbove * RUNG_STEP;
      }
      var stepsBelow = Math.floor((baseBottom - minBottom) / RUNG_STEP);
      return baseBottom - stepsBelow * RUNG_STEP;
    }

    function cannonLeftX(side) {
      if (!hasCannonArt) {
        return side < 0 ? 4 : (W - CANNON_W - 4);
      }
      var flip = side > 0;
      var visL = (flip ? (1 - CANNON_VIS_R) : CANNON_VIS_L) * CANNON_ART_SIZE;
      var visR = (flip ? (1 - CANNON_VIS_L) : CANNON_VIS_R) * CANNON_ART_SIZE;
      var visCx = (visL + visR) / 2;
      var ladCx = flip ? LADDER_R_CX : LADDER_L_CX;
      var minLeft = CANNON_EDGE_PAD - visL;
      var maxLeft = W - CANNON_EDGE_PAD - visR;
      return clamp(ladCx - visCx, minLeft, maxLeft);
    }

    function cannonTopY(platY) {
      return hasCannonArt ? (platY - CANNON_ART_SIZE) : (platY - CANNON_H + 4);
    }

    function cannonMuzzle(side, platY) {
      if (!hasCannonArt) {
        return {
          x: side < 0 ? 52 : (W - 52),
          y: platY - BLK_H / 2
        };
      }
      var cx = cannonLeftX(side);
      var cy = cannonTopY(platY);
      var rx = side > 0 ? (1 - CANNON_MUZZLE_X) : CANNON_MUZZLE_X;
      return {
        x: cx + CANNON_ART_SIZE * rx,
        y: cy + CANNON_ART_SIZE * CANNON_MUZZLE_Y
      };
    }

    function positionCannonLadder(lad, topVal) {
      var bot = cannonLadderBottomY();
      var h = Math.max(20, bot - topVal);
      ensureLadderRungs(lad, h);
      lad.el.style.height = h.toFixed(2) + 'px';
      lad.el.style.transform = trans(lad.x, topVal);
    }

    function snapLadder(state) {
      ladderFloors = state ? state.floors : 0;
      ladderCurY = ladderTargetY(ladderFloors);
      ladderAnim = null;
    }

    function trackTransient(el, ms) {
      transientEls.push(el);
      setTimeout(function () {
        removeEl(el);
        var idx = transientEls.indexOf(el);
        if (idx >= 0) transientEls.splice(idx, 1);
      }, ms);
    }

    function setShake(mag, dur) {
      if (isReducedMotion()) {
        shakeLeft = 0;
        sx = 0;
        sy = 0;
        return;
      }
      shakeMag = mag;
      shakeDur = dur > 0.001 ? dur : 0.001;
      shakeLeft = dur;
    }

    function getPartCap() {
      return recentFrameMs > 24 ? Math.floor(MAX_TOTAL_PARTS / 2) : MAX_TOTAL_PARTS;
    }

    function canBigFlash(nowT) {
      if (isReducedMotion()) return false;
      var t = (typeof nowT === 'number' && isFinite(nowT)) ? nowT : Date.now();
      for (var i = flashTimes.length - 1; i >= 0; i--) {
        if (t - flashTimes[i] >= 1000) flashTimes.splice(i, 1);
      }
      if (flashTimes.length >= 3) return false;
      flashTimes.push(t);
      return true;
    }

    function pushPart(p, isAmb) {
      if (!p) return;
      var cap = getPartCap();
      if (recentFrameMs > 24) {
        partThrottleFlip = !partThrottleFlip;
        if (partThrottleFlip) return;
      }
      if (isAmb) {
        var ambCap = recentFrameMs > 24 ? Math.floor(MAX_AMB_PARTS / 2) : MAX_AMB_PARTS;
        if (amb.length >= ambCap || (parts.length + amb.length) >= cap) return;
        amb.push(p);
        return;
      }
      while (parts.length + amb.length >= cap) {
        if (amb.length > 0) amb.shift();
        else if (parts.length > 0) parts.shift();
        else break;
      }
      parts.push(p);
    }

    function clearBonusBannerTimers() {
      for (var i = 0; i < bonusBannerTimers.length; i++) {
        try { clearTimeout(bonusBannerTimers[i]); } catch (e) {}
      }
      bonusBannerTimers.length = 0;
    }

    function showBonusBanner(title, sub, durMs, nextTitle, nextDurMs) {
      if (!bonusBannerEl) return;
      clearBonusBannerTimers();
      var tk = ++bonusBannerTk;
      bonusBannerTitleEl.textContent = title || '';
      bonusBannerSubEl.textContent = sub || '';
      bonusBannerEl.className = 'bonus-banner on';
      if (durMs > 0) {
        var t1 = setTimeout(function () {
          if (tk !== bonusBannerTk) return;
          if (nextTitle) {
            bonusBannerTitleEl.textContent = nextTitle;
            bonusBannerSubEl.textContent = '';
            bonusBannerEl.className = 'bonus-banner on ready';
            var t2 = setTimeout(function () {
              if (tk === bonusBannerTk && bonusBannerEl) {
                bonusBannerEl.className = 'bonus-banner';
              }
            }, nextDurMs || 400);
            bonusBannerTimers.push(t2);
          } else {
            bonusBannerEl.className = 'bonus-banner';
          }
        }, durMs);
        bonusBannerTimers.push(t1);
      }
    }

    function hideBonusBanner() {
      bonusBannerTk += 1;
      clearBonusBannerTimers();
      if (bonusBannerEl) bonusBannerEl.className = 'bonus-banner';
    }

    function spawnPerfGoldSides(bx, bw, byScreen, combo) {
      var pal = perfPalette(combo);
      var cols = pal.cols;
      var n = Math.min(28, 16 + Math.min(combo || 1, 6) * 2);
      var i, side, sx0, sy0;
      // 양옆 불꽃 분수 (위로 솟았다 퍼짐)
      for (i = 0; i < n; i++) {
        side = (i % 2 === 0) ? -1 : 1;
        sx0 = side < 0 ? (bx + Math.random() * 8) : (bx + bw - Math.random() * 8);
        sy0 = byScreen + 2 + Math.random() * (BLK_H - 4);
        var fountain = (i < 12);
        pushPart({
          x: sx0,
          y: sy0,
          vx: side * (fountain ? (55 + Math.random() * 145) : (105 + Math.random() * 185)),
          vy: fountain ? (-145 - Math.random() * 155) : (-45 + Math.random() * 155),
          g: fountain ? 540 : 620,
          ttl: 0.44 + Math.random() * 0.34,
          life: 1,
          s: 2.8 + Math.random() * 3.4,
          rot: Math.random() * 6.28,
          vr: (Math.random() - 0.5) * 18,
          c: cols[i % cols.length],
          sq: (i % 3 !== 2)
        });
      }
      // 떠오르는 별가루
      var starN = Math.min(16, 8 + Math.min(combo || 1, 8));
      for (i = 0; i < starN; i++) {
        pushPart({
          x: bx + Math.random() * bw,
          y: byScreen + Math.random() * (BLK_H * 0.7),
          vx: (Math.random() - 0.5) * 52,
          vy: -42 - Math.random() * 86,
          g: -18,
          ttl: 0.52 + Math.random() * 0.36,
          life: 1,
          s: 4.0 + Math.random() * 3.4,
          rot: Math.random() * 6.28,
          vr: (Math.random() - 0.5) * 6,
          c: i % 2 === 0 ? pal.hi : cols[i % cols.length],
          shape: 'star'
        });
      }
    }

    function spawnPerfBeamsAndWave(bx, bw, by, combo) {
      if (!stackEl || isReducedMotion()) return;
      var pal = perfPalette(combo);
      var cy = by + BLK_H / 2;
      var bl = document.createElement('div');
      bl.className = 'perf-beam dir-l';
      bl.style.setProperty('--pb-pos', trans(bx - 92, cy));
      bl.style.setProperty('--perf-col', pal.main);
      bl.style.setProperty('--perf-hi', pal.hi);
      stackEl.appendChild(bl);
      trackTransient(bl, 360);

      var br = document.createElement('div');
      br.className = 'perf-beam dir-r';
      br.style.setProperty('--pb-pos', trans(bx + bw, cy));
      br.style.setProperty('--perf-col', pal.main);
      br.style.setProperty('--perf-hi', pal.hi);
      stackEl.appendChild(br);
      trackTransient(br, 360);

      // 두 겹 충격파
      var wv1 = document.createElement('div');
      wv1.className = 'perf-wave';
      wv1.style.width = bw.toFixed(1) + 'px';
      wv1.style.height = BLK_H + 'px';
      wv1.style.setProperty('--pw-pos', trans(bx, by));
      wv1.style.setProperty('--perf-col', pal.main);
      stackEl.appendChild(wv1);
      trackTransient(wv1, 400);

      var wv2 = document.createElement('div');
      wv2.className = 'perf-wave outer';
      wv2.style.width = bw.toFixed(1) + 'px';
      wv2.style.height = BLK_H + 'px';
      wv2.style.setProperty('--pw-pos', trans(bx, by));
      wv2.style.setProperty('--perf-col', pal.hi);
      stackEl.appendChild(wv2);
      trackTransient(wv2, 460);
    }

    function spawnConfetti(cx, cy, count) {
      if (isReducedMotion()) return;
      var cols = ['#FF6B6B', '#FFA94D', '#FFE066', '#69DB7C', '#4DABF7', '#B197FC', '#F783AC'];
      var n = count || 24;
      for (var i = 0; i < n; i++) {
        var a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
        var sp = 95 + Math.random() * 190;
        pushPart({
          x: cx + (Math.random() - 0.5) * 70,
          y: cy + (Math.random() - 0.5) * 24,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 40,
          g: 220,
          drag: 1.4,
          ttl: 0.95 + Math.random() * 0.65,
          life: 1,
          s: 4.5 + Math.random() * 3.5,
          rot: Math.random() * 6.28,
          vr: (Math.random() - 0.5) * 14,
          c: cols[i % cols.length],
          shape: 'confetti'
        });
      }
    }

    function spawnConfettiCannons(state) {
      if (isReducedMotion()) return;
      var cols = ['#FF6B6B', '#FFA94D', '#FFE066', '#69DB7C', '#4DABF7', '#B197FC', '#F783AC'];
      var ty = state ? (towerTopY(state.floors) + camY) : (H * 0.45);
      var launchY = clamp(ty + 18, H * 0.25, H - 30);
      var sides = [-1, 1];
      for (var s = 0; s < sides.length; s++) {
        var side = sides[s];
        var sx0 = side < 0 ? 12 : (W - 12);
        for (var i = 0; i < 16; i++) {
          var dirIn = side < 0 ? 1 : -1;
          pushPart({
            x: sx0,
            y: launchY + (Math.random() - 0.5) * 18,
            vx: dirIn * (110 + Math.random() * 165),
            vy: -190 - Math.random() * 160,
            g: 260,
            drag: 1.2,
            ttl: 0.9 + Math.random() * 0.65,
            life: 1,
            s: 4.5 + Math.random() * 3.5,
            rot: Math.random() * 6.28,
            vr: (Math.random() - 0.5) * 16,
            c: cols[(i + s * 3) % cols.length],
            shape: 'confetti'
          });
        }
      }
    }

    function spawnWidenBeams(bx, bw, by) {
      if (!stackEl || isReducedMotion()) return;
      var edges = [bx, bx + bw - 10];
      for (var i = 0; i < edges.length; i++) {
        var el = document.createElement('div');
        el.className = 'widen-beam';
        el.style.setProperty('--wb-pos', trans(edges[i], by - 64));
        stackEl.appendChild(el);
        trackTransient(el, 480);
      }
    }

    function spawnRefillFx(bx, bw, by, gain) {
      var byScreen = by + camY;
      if (stackEl && !isReducedMotion()) {
        var pillarEdges = [clamp(bx - 12, 0, W - 18), clamp(bx + bw - 6, 0, W - 18)];
        for (var pi = 0; pi < pillarEdges.length; pi++) {
          var pel = document.createElement('div');
          pel.className = 'refill-beam';
          pel.style.setProperty('--rb-pos', trans(pillarEdges[pi], by - 94));
          stackEl.appendChild(pel);
          trackTransient(pel, 650);
        }
      }
      var cols = ['#6CE894', '#B6FFD0', '#FFE169', '#FFF8CC', '#F5B82E'];
      var sideSpan = clamp((gain || 0) * 0.5, 12, 48);
      for (var s = 0; s < 2; s++) {
        var dir = s === 0 ? -1 : 1;
        var baseEdge = dir < 0 ? bx : (bx + bw);
        for (var k = 0; k < 14; k++) {
          var px = dir < 0
            ? (baseEdge - 4 + Math.random() * sideSpan)
            : (baseEdge + 4 - Math.random() * sideSpan);
          pushPart({
            x: clamp(px, 2, W - 2),
            y: byScreen + 2 + Math.random() * (BLK_H - 4),
            vx: dir * (16 + Math.random() * 82) + (Math.random() - 0.5) * 24,
            vy: -58 - Math.random() * 118,
            g: 115,
            ttl: 0.56 + Math.random() * 0.42,
            life: 1,
            s: 3.8 + Math.random() * 3.8,
            rot: Math.random() * 6.28,
            vr: (Math.random() - 0.5) * 9,
            c: cols[k % cols.length],
            shape: (k % 4 === 3) ? 'circle' : 'star'
          });
        }
      }
    }

    function spawnBonusLandFx(bx, bw, by, n) {
      var pal = BONUS_PAL[(Math.max(1, n) - 1) % BONUS_PAL.length];
      var cols = [pal.a, pal.b, '#FFFCE0', '#FFFFFF'];
      var byScreen = by + camY;
      for (var i = 0; i < 14; i++) {
        pushPart({
          x: bx + Math.random() * bw,
          y: byScreen + BLK_H * 0.5,
          vx: (Math.random() - 0.5) * 190,
          vy: -55 - Math.random() * 115,
          g: 280,
          ttl: 0.42 + Math.random() * 0.28,
          life: 1,
          s: 3.4 + Math.random() * 3.2,
          rot: Math.random() * 6.28,
          vr: (Math.random() - 0.5) * 14,
          c: cols[i % cols.length],
          shape: i % 2 === 0 ? 'star' : 'circle'
        });
      }
      if (stackEl && !isReducedMotion()) {
        var wv = document.createElement('div');
        wv.className = 'perf-wave';
        wv.style.width = bw.toFixed(1) + 'px';
        wv.style.height = BLK_H + 'px';
        wv.style.setProperty('--pw-pos', trans(bx, by));
        wv.style.setProperty('--perf-col', pal.a);
        stackEl.appendChild(wv);
        trackTransient(wv, 360);
      }
    }

    function triggerFireworks(count, big) {
      if (isReducedMotion()) return;
      var n = (typeof count === 'number' && count > 0) ? Math.min(8, Math.floor(count)) : 2;
      var palette = ['#FFE169', '#FF8E6B', '#FF78B4', '#69DB7C', '#74D8F4', '#C28EFF'];
      var presets = [
        {x: W * 0.14, tx: W * 0.18, ty: H * 0.34},
        {x: W * 0.86, tx: W * 0.82, ty: H * 0.30},
        {x: W * 0.24, tx: W * 0.28, ty: H * 0.22},
        {x: W * 0.76, tx: W * 0.72, ty: H * 0.24},
        {x: W * 0.50, tx: W * 0.50, ty: H * 0.18},
        {x: W * 0.38, tx: W * 0.36, ty: H * 0.28}
      ];
      for (var i = 0; i < n; i++) {
        var sp = presets[i % presets.length];
        fireworkShells.push({
          x: sp.x,
          y: H - 14,
          fromX: sp.x,
          fromY: H - 14,
          toX: sp.tx + (i >= 6 ? (Math.random() - 0.5) * 40 : 0),
          toY: sp.ty + (i >= 6 ? (Math.random() - 0.5) * 24 : 0),
          elapsed: -i * 0.06,
          dur: 0.26 + (i % 3) * 0.05,
          col: palette[i % palette.length],
          big: !!big
        });
      }
    }

    function burstFirework(cx, cy, mainCol, big) {
      var cols = [mainCol || '#FFE169', '#FFF6D0', '#79D4B8', '#FF9670', '#8AC6F2', '#F783AC'];
      var cnt = big ? 20 : 14;
      for (var i = 0; i < cnt; i++) {
        var a = (i / cnt) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
        var sp = (big ? 90 : 68) + Math.random() * (big ? 135 : 110);
        pushPart({
          x: cx,
          y: cy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 18,
          g: 250,
          ttl: (big ? 0.58 : 0.46) + Math.random() * 0.34,
          life: 1,
          s: (big ? 3.2 : 2.4) + Math.random() * 2.8,
          rot: Math.random() * 6.28,
          vr: (Math.random() - 0.5) * 12,
          c: cols[i % cols.length],
          shape: (i % 3 === 0) ? 'star' : (i % 2 === 0 ? 'square' : 'circle')
        });
      }
    }

    function spawnPerfMeteors() {
      if (isReducedMotion()) return;
      for (var i = 0; i < 3; i++) {
        var fromLeft = (i % 2 === 0);
        perfMeteors.push({
          x: fromLeft ? (W * (0.06 + i * 0.14)) : (W * (0.94 - i * 0.12)),
          y: H * (0.06 + i * 0.06),
          vx: (fromLeft ? 1 : -1) * (290 + Math.random() * 90),
          vy: 145 + Math.random() * 65,
          len: 54 + Math.random() * 26,
          elapsed: -i * 0.12,
          dur: 0.58
        });
      }
    }

    function spawnSnowSlide(ev, state) {
      if (!stackEl || !state || !state.blocks.length) return;
      var idx = state.blocks.length - 1;
      var blk = state.blocks[idx];
      if (!blk) return;
      var fromX = (typeof ev.from === 'number') ? ev.from : blk.x;
      var toX = (typeof ev.to === 'number') ? ev.to : fromX;
      var dir = (typeof ev.dir === 'number' && ev.dir !== 0) ? (ev.dir > 0 ? 1 : -1) : (toX >= fromX ? 1 : -1);
      var y = topY(idx);

      // 판 아래 하얀 미끄러짐 자국
      var minX = Math.min(fromX, toX);
      var maxX = Math.max(fromX, toX) + blk.w;
      var trail = document.createElement('div');
      trail.className = 'snow-trail';
      trail.style.width = Math.max(18, maxX - minX).toFixed(1) + 'px';
      trail.style.transform = trans(minX, y + BLK_H - 4);
      stackEl.appendChild(trail);
      trackTransient(trail, 470);

      // 이동 방향 작은 화살표 0.4초
      var ax = dir > 0
        ? clamp(Math.max(fromX, toX) + blk.w + 4, 4, W - 28)
        : clamp(Math.min(fromX, toX) - 28, 4, W - 28);
      var ay = y + BLK_H / 2 - 11;
      var arrow = document.createElement('div');
      arrow.className = 'snow-arrow';
      arrow.textContent = dir > 0 ? '→' : '←';
      arrow.style.setProperty('--sa-from', trans(ax - dir * 5, ay));
      arrow.style.setProperty('--sa-mid', trans(ax, ay));
      arrow.style.setProperty('--sa-to', trans(ax + dir * 4, ay));
      arrow.style.transform = trans(ax, ay);
      stackEl.appendChild(arrow);
      trackTransient(arrow, 420);

      // 눈가루 입자
      var syScreen = y + BLK_H + camY - 2;
      for (var i = 0; i < 12; i++) {
        pushPart({
          x: fromX + Math.random() * blk.w,
          y: syScreen,
          vx: -dir * (35 + Math.random() * 95) + (Math.random() - 0.5) * 30,
          vy: -20 - Math.random() * 55,
          g: 220,
          ttl: 0.34 + Math.random() * 0.24,
          life: 1,
          s: 2.2 + Math.random() * 2.8,
          rot: Math.random() * 6,
          vr: (Math.random() - 0.5) * 10,
          c: i % 3 === 0 ? 'rgba(210,236,255,0.95)' : 'rgba(255,255,255,0.96)',
          sq: false
        });
      }
    }

    function spawnCannonSmoke(mx, myScreen, dir) {
      var i;
      for (i = 0; i < 9; i++) {
        pushPart({
          x: mx, y: myScreen,
          vx: dir * (170 + Math.random() * 240), vy: (Math.random() - 0.5) * 150, g: 60, drag: 3.2,
          ttl: 0.20 + Math.random() * 0.18, life: 1, s: 5 + Math.random() * 6, rot: Math.random() * 6, vr: 6,
          c: ['#FFF7CF', '#FFD24A', '#FF8A2A'][i % 3], shape: i % 2 ? 'star' : 'circle'
        });
      }
      for (i = 0; i < 14; i++) {
        pushPart({
          x: mx,
          y: myScreen + (Math.random() - 0.5) * 12,
          vx: dir * (30 + Math.random() * 130),
          vy: -20 - Math.random() * 55,
          g: -30,
          drag: 1.6,
          ttl: 0.5 + Math.random() * 0.45,
          life: 1,
          s: 9 + Math.random() * 12,
          rot: Math.random() * 6,
          vr: (Math.random() - 0.5) * 5,
          c: i % 3 === 0 ? 'rgba(150,142,132,0.8)' : 'rgba(238,233,226,0.85)',
          sq: false
        });
      }
    }

    // 포탄이 터지는 자리: 뾰족 섬광 + 충격 고리 + 회색 연기
    function spawnBoom(cx, y, big) {
      if (stackEl && !isReducedMotion()) {
        var b = document.createElement('div');
        b.className = big ? 'boom big' : 'boom';
        b.style.left = cx.toFixed(1) + 'px';
        b.style.top = (y + BLK_H / 2).toFixed(1) + 'px';
        b.appendChild(document.createElement('i'));
        b.appendChild(document.createElement('b'));
        stackEl.appendChild(b);
        trackTransient(b, 460);
      }
      for (var i = 0; i < (big ? 16 : 10); i++) {
        var a = Math.random() * Math.PI * 2;
        var sp = 40 + Math.random() * (big ? 170 : 120);
        pushPart({
          x: cx, y: y + BLK_H / 2 + camY, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30, g: -40, drag: 2.4,
          ttl: 0.45 + Math.random() * 0.4, life: 1, s: 9 + Math.random() * 13, rot: 0, vr: 0,
          c: i % 3 === 0 ? 'rgba(255,170,60,0.9)' : (i % 3 === 1 ? 'rgba(112,104,98,0.8)' : 'rgba(214,206,196,0.8)'), shape: 'circle'
        });
      }
    }

    // 탑 옆에서 떠오르는 작은 숫자(놓는 자리는 가리지 않는다)
    function popNum(cx, y, txt, cls) {
      if (!stackEl) return;
      var el = mkSpan('pop-num ' + (cls || ''), txt);
      el.style.left = clamp(cx, 34, W - 34).toFixed(1) + 'px';
      el.style.top = y.toFixed(1) + 'px';
      stackEl.appendChild(el);
      trackTransient(el, 950);
    }

    // 파란 보호막 조각이 양 끝에서 튄다
    function spawnShieldSpark(bx, bw, y, cols) {
      for (var i = 0; i < 18; i++) {
        var s = i % 2 ? 1 : -1;
        pushPart({
          x: s < 0 ? bx : bx + bw, y: y + camY + Math.random() * BLK_H,
          vx: s * (50 + Math.random() * 160), vy: -40 - Math.random() * 120, g: 260,
          ttl: 0.4 + Math.random() * 0.3, life: 1, s: 4 + Math.random() * 6, rot: Math.random() * 6, vr: 9,
          c: cols[i % cols.length], shape: i % 3 ? 'star' : 'square'
        });
      }
    }

    function spawnCannonShatter(cutX, cutW, y, band, side) {
      var p = PAL[(band || 0) % PAL.length];
      var cols = [p.a, p.b, p.c, '#6B421A'];
      var dir = side < 0 ? -1 : 1;
      var wSpan = Math.max(8, cutW || 16);
      var yScreen = y + BLK_H / 2 + camY;
      for (var i = 0; i < 18; i++) {
        pushPart({
          x: cutX + Math.random() * wSpan,
          y: yScreen + (Math.random() - 0.5) * (BLK_H * 0.8),
          vx: dir * (70 + Math.random() * 140) + (Math.random() - 0.5) * 45,
          vy: -80 - Math.random() * 130,
          g: 680,
          ttl: 0.45 + Math.random() * 0.32,
          life: 1,
          s: 5 + Math.random() * 5,
          rot: Math.random() * 6.28,
          vr: (Math.random() - 0.5) * 18,
          c: cols[i % cols.length],
          sq: true
        });
      }
    }

    function spawnDust(x, y, w, band) {
      var dustN = clamp(Math.round((w || 100) / 14), 6, 15);
      var chipN = clamp(Math.round((w || 100) / 26), 3, 8);
      var p = PAL[(band || 0) % PAL.length];
      var i;
      for (i = 0; i < dustN; i++) {
        pushPart({
          x: x + (Math.random() - 0.5) * w * 0.96,
          y: y - Math.random() * 3,
          vx: (Math.random() - 0.5) * (95 + w * 0.4),
          vy: -18 - Math.random() * 82,
          g: 560,
          ttl: 0.38 + Math.random() * 0.30,
          life: 1,
          s: 1.8 + Math.random() * 3.0,
          rot: Math.random() * 6,
          vr: (Math.random() - 0.5) * 12,
          c: i % 2 === 0 ? 'rgba(214,174,122,0.92)' : 'rgba(246,232,202,0.88)',
          sq: false
        });
      }
      var chipCols = [p.a, p.b, p.c, '#8C5A2B'];
      for (i = 0; i < chipN; i++) {
        pushPart({
          x: x + (Math.random() - 0.5) * w * 0.92,
          y: y - 2 - Math.random() * 4,
          vx: (Math.random() - 0.5) * (120 + w * 0.45),
          vy: -45 - Math.random() * 95,
          g: 680,
          ttl: 0.42 + Math.random() * 0.28,
          life: 1,
          s: 2.8 + Math.random() * 2.6,
          rot: Math.random() * 6.28,
          vr: (Math.random() - 0.5) * 18,
          c: chipCols[i % chipCols.length],
          shape: 'wood'
        });
      }
    }

    function spawnGold(x, y) {
      for (var i = 0; i < 12; i++) {
        var a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
        var sp = 80 + Math.random() * 170;
        pushPart({
          x: x, y: y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          g: 680,
          ttl: 0.34 + Math.random() * 0.24,
          life: 1,
          s: 1.8 + Math.random() * 2.4,
          rot: Math.random() * 6,
          vr: (Math.random() - 0.5) * 16,
          c: 'rgba(246,196,74,1)',
          sq: false
        });
      }
    }

    function fireSparks(side, cyScreen) {
      var ex = side < 0 ? 6 : W - 6;
      var dirIn = side < 0 ? 1 : -1;
      for (var i = 0; i < 14; i++) {
        pushPart({
          x: ex,
          y: cyScreen + (Math.random() - 0.5) * BLK_H,
          vx: dirIn * (30 + Math.random() * 120),
          vy: -30 - Math.random() * 120,
          g: -10,
          ttl: 0.5 + Math.random() * 0.4,
          life: 1,
          s: 2 + Math.random() * 3,
          rot: Math.random() * 6,
          vr: (Math.random() - 0.5) * 8,
          c: i % 3 === 0 ? 'rgba(255,210,90,1)' : 'rgba(255,110,36,1)',
          sq: false
        });
      }
    }

    function spawnPop(cx, cy, accent, golden) {
      var cols = [accent || '#F2B93E', '#FFF3C4', '#FFFFFF', 'rgba(246,196,74,1)'];
      var n = golden ? 24 : 20;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2;
        var sp = 90 + Math.random() * 240;
        pushPart({
          x: cx, y: cy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 40,
          g: 480,
          ttl: 0.45 + Math.random() * 0.35,
          life: 1,
          s: 2.4 + Math.random() * 3.6,
          rot: Math.random() * 6,
          vr: (Math.random() - 0.5) * 16,
          c: cols[i % cols.length],
          sq: (i % 3 === 0)
        });
      }
    }

    function spawnLostParcel(side) {
      if (!stackEl) return;
      var el = document.createElement('div');
      el.className = 'parcel-drop';
      var u = artUrl('hz_parcel_lost.png') || artUrl('hz_parcel.png');
      if (u) el.appendChild(mkImg(u));
      else el.appendChild(mkSpan('parcel-fb', ''));
      var px = lastLandCx + (side > 0 ? 24 : -68);
      var py = lastLandY - 36.21;
      el.style.transform = trans(px, py);
      stackEl.appendChild(el);
      trackTransient(el, 760);

      var tk = runToken;
      raf(function () {
        if (tk !== runToken) return;
        el.style.transition = 'transform .68s cubic-bezier(.3,.04,.85,.5), opacity .68s ease-in';
        el.style.transform = trans(px + side * 66, py + 210) + ' rotate(' + (side * 85) + 'deg)';
        el.style.opacity = '0';
      });
    }

    function spawnCut(cut, y, band) {
      if (!cut || !(cut.w > 0.5)) return;
      var p = PAL[band % PAL.length];
      var dir = cut.side || 1;
      if (cut.w < 8) {
        var chipCols = [p.a, p.b, p.c, '#8C5A2B'];
        var chipCount = 3 + (Math.random() < 0.5 ? 1 : 0);
        var yScreen = y + camY;
        for (var ci = 0; ci < chipCount; ci++) {
          pushPart({
            x: cut.x + Math.random() * cut.w,
            y: yScreen + 3 + (ci + Math.random() * 0.6) * ((BLK_H - 6) / chipCount),
            vx: dir * (48 + Math.random() * 88),
            vy: -45 - Math.random() * 75,
            g: 620,
            ttl: 0.42 + Math.random() * 0.24,
            life: 1,
            s: 3.2 + Math.random() * 2.6,
            rot: Math.random() * 6.28,
            vr: dir * (8 + Math.random() * 14),
            c: chipCols[ci % chipCols.length],
            sq: true
          });
        }
        return;
      }
      if (!stackEl) return;
      var el = document.createElement('div');
      el.className = 'blk cut';
      el.style.width = cut.w.toFixed(2) + 'px';
      el.style.height = BLK_H + 'px';
      el.style.transform = trans(cut.x, y);
      el.appendChild(mkBody(p.a, p.b, p.c));
      stackEl.appendChild(el);
      trackTransient(el, 780);

      var ddx = dir * (62 + Math.random() * 78);
      var ddy = 200 + Math.random() * 170;
      var rot = dir * (44 + Math.random() * 46);
      var tk = runToken;
      raf(function () {
        if (tk !== runToken) return;
        el.style.transition = 'transform .66s cubic-bezier(.32,.02,.86,.52), opacity .66s ease-in';
        el.style.transform = trans(cut.x + ddx, y + ddy) + ' rotate(' + rot.toFixed(1) + 'deg)';
        el.style.opacity = '0.12';
      });
    }

    function spawnFailShatter(bx, byScreen, bw, band) {
      var p = PAL[(band || 0) % PAL.length];
      var cols = [p.a, p.b, p.c, '#6B421A', '#402D1B'];
      var n = clamp(Math.round((bw || 100) / 10), 10, 18);
      for (var i = 0; i < n; i++) {
        var rx = bx + ((i + 0.5) / n) * bw + (Math.random() - 0.5) * 8;
        var ry = byScreen + 3 + Math.random() * (BLK_H - 6);
        var spread = ((i + 0.5) / n - 0.5) * 2;
        pushPart({
          x: rx,
          y: ry,
          vx: spread * (110 + Math.random() * 90) + (Math.random() - 0.5) * 60,
          vy: -70 - Math.random() * 140,
          g: 620,
          ttl: 0.58 + Math.random() * 0.42,
          life: 1,
          s: 4.5 + Math.random() * 4.5,
          rot: Math.random() * 6.28,
          vr: (Math.random() - 0.5) * 20,
          c: cols[i % cols.length],
          shape: 'wood'
        });
      }
    }

    function tumbleLastFly(shatter) {
      if (!lastFly) return;
      var lf = lastFly;
      lastFly = null;
      if (shatter) {
        spawnFailShatter(lf.x, lf.y + camY, lf.w, lf.band);
      }
      if (!stackEl) return;
      var p = SP_PAL[lf.sp] || PAL[lf.band % PAL.length];
      var el = document.createElement('div');
      el.className = 'blk fly';
      el.style.width = lf.w.toFixed(2) + 'px';
      el.style.height = BLK_H + 'px';
      el.style.transform = trans(lf.x, lf.y);
      el.appendChild(mkBody(p.a, p.b, p.c));
      stackEl.appendChild(el);
      trackTransient(el, 900);

      var dir = (lf.x + lf.w / 2) < W / 2 ? -1 : 1;
      var tk = runToken;
      raf(function () {
        if (tk !== runToken) return;
        el.style.transition = 'transform .85s cubic-bezier(.3,.06,.86,.5), opacity .85s ease-in';
        el.style.transform = trans(lf.x + dir * 46, lf.y + H * 0.55) + ' rotate(' + (dir * 72) + 'deg)';
        el.style.opacity = '0';
      });
    }

    function spawnSlotBurst(wx, wy, accent) {
      var cols = [accent || '#F2B93E', '#FFF8D6', '#FFFFFF', '#FFE066'];
      for (var i = 0; i < 14; i++) {
        var a = (i / 14) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
        var sp = 55 + Math.random() * 115;
        pushPart({
          x: wx,
          y: wy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 20,
          g: 260,
          ttl: 0.34 + Math.random() * 0.24,
          life: 1,
          s: 3.0 + Math.random() * 2.8,
          rot: Math.random() * 6.28,
          vr: (Math.random() - 0.5) * 14,
          c: cols[i % cols.length],
          shape: i % 2 === 0 ? 'star' : 'circle'
        });
      }
    }

    function flyToSlot(item, cx, cy, targetIdx) {
      if (!appEl || !item) return;
      var el = document.createElement('div');
      el.className = 'itemfly';
      fillItemGraphic(el, item);
      el.style.setProperty('--accent', item.accent || '#F2B93E');

      var ar = {left: 0, top: 0, width: W * scale};
      var lr = {left: 0, top: 0};
      try { ar = appEl.getBoundingClientRect(); } catch (e0) {}
      var sx0 = cx * scale - 20;
      var sy0 = cy * scale - 20;
      try {
        if (layerEl) {
          lr = layerEl.getBoundingClientRect();
          sx0 = lr.left - ar.left + cx * scale - 20;
          sy0 = lr.top - ar.top + cy * scale - 20;
        }
      } catch (e1) {}
      el.style.transform = trans(sx0, sy0);
      appEl.appendChild(el);
      if (el.offsetWidth === 0) { /* reflow */ }

      var tx = (ar.width || W * scale) / 2 - 20;
      var ty = 34;
      var toWx = W / 2;
      var toWy = 34 / (scale || 1);
      if (targetIdx === -2 && lastFly) {     // 슬롯이 아니라 판으로 날아간다
        toWx = clamp(lastFly.x + lastFly.w / 2, 24, W - 24);
        toWy = lastFly.y + camY;
        tx = lr.left - ar.left + toWx * scale - 20;
        ty = lr.top - ar.top + toWy * scale - 20;
      }
      if (targetIdx >= 0 && slotsEl && slotsEl.children[targetIdx]) {
        try {
          var sr = slotsEl.children[targetIdx].getBoundingClientRect();
          tx = sr.left - ar.left + sr.width / 2 - 20;
          ty = sr.top - ar.top + sr.height / 2 - 20;
          toWx = clamp((sr.left + sr.width / 2 - lr.left) / (scale || 1), 16, W - 16);
          toWy = clamp((sr.top + sr.height / 2 - lr.top) / (scale || 1), 16, H - 8);
        } catch (e2) {}
      }

      if (!isReducedMotion()) {
        itemFlyTrails.push({
          fromX: cx,
          fromY: cy,
          toX: toWx,
          toY: toWy,
          elapsed: 0,
          dur: 0.32,
          col: item.accent || '#F2B93E'
        });
      }

      var tk = runToken;
      trackTransient(el, 340);
      raf(function () {
        if (tk !== runToken) { removeEl(el); return; }
        el.style.transition = 'transform .32s cubic-bezier(.3,.7,.4,1), opacity .32s ease-in';
        el.style.transform = trans(tx, ty) + ' scale(.85)';
        el.style.opacity = '0.3';
      });
    }

    function ptsText(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

    function setPts(el, pts, w) {
      el.textContent = pts > 0 ? ptsText(pts) : '';
      el.className = 'blk-pts' + (w < 44 ? ' sm' : '');
    }

    function charCls(bits) { return 'char' + (bits & 1 ? ' l' : '') + (bits & 2 ? ' r' : ''); }

    function igniteFly(side) { burning = {side: side < 0 ? -1 : 1, t: 0, idx: -1}; }

    // 타는 끝을 따라 불꽃을 그린다. 움직이는 판이면 lastFly, 놓인 판이면 그 층
    function syncBurn(state, dt) {
      if (!burning || !burnCtx) return;
      burning.t += dt;
      var blk = burning.idx >= 0 ? state.blocks[burning.idx] : null;
      var at = burning.idx >= 0 ? (blk ? {x: blk.x, w: blk.w, y: topY(burning.idx)} : null) : (state.fly ? lastFly : null);
      if (burning.t >= BURN_SEC || (!at && burning.idx >= 0)) {
        burning = null;
        burnEl.style.display = 'none';
        return;
      }
      burnEl.style.display = at ? '' : 'none';
      if (!at) return;
      var ex = burning.side < 0 ? at.x : at.x + at.w;
      burnEl.style.transform = trans(ex - BURN_PX / 2, at.y + BLK_H - BURN_PX + 8);
      burnCtx.clearRect(0, 0, BURN_PX, BURN_PX);
      var k = Math.min(1, burning.t * 8) * Math.min(1, (BURN_SEC - burning.t) * 2.2);
      HBSide.burnEnd(burnCtx, BURN_PX, isReducedMotion() ? 0.3 : burning.t, k, burning.side, Math.min(at.w, 74), BLK_H);
      if (!isReducedMotion() && Math.random() < dt * 30) {
        pushPart({
          x: ex - burning.side * Math.random() * 26, y: at.y + camY, vx: (Math.random() - 0.5) * 40,
          vy: -50 - Math.random() * 90, g: -30, ttl: 0.6, life: 1, s: 2 + Math.random() * 3, rot: 0, vr: 0,
          c: Math.random() < 0.5 ? '#FFD24A' : '#FF7A24', shape: 'circle'
        });
      }
    }

    function makeBlockEl(x, y, w, band, landed, idx, customPal, extraCls, sp, pts, burn) {
      var p = customPal || SP_PAL[sp] || (idx !== undefined && bonusColorMap[idx]) || PAL[(band || 0) % PAL.length];
      var el = document.createElement('div');
      var cls = landed ? 'blk landed' : 'blk';
      if (idx !== undefined && goldRimMap[idx]) cls += ' perf-gold-rim';
      if (extraCls) cls += ' ' + extraCls;
      if (sp) cls += ' sp sp-' + sp;
      el.className = cls;
      el.style.width = w.toFixed(2) + 'px';
      el.style.height = BLK_H + 'px';
      el.style.transform = trans(x, y);
      el.appendChild(mkBody(p.a, p.b, p.c));
      if (burn) el.appendChild(mkSpan(charCls(burn), ''));
      if (sp) {
        var mk = mkSpan('sp-mark', '');
        HBBadge.mark(mk, sp);
        el.appendChild(mk);
      }
      var pe = mkSpan('blk-pts', '');
      setPts(pe, pts || 0, w);
      el.appendChild(pe);
      if (stackEl) stackEl.appendChild(el);
      return {el: el, pe: pe, x: x, w: w, y: y, transTk: 0, animStartX: x, animStartW: w, animTick: -1};
    }

    function animateTopBlockResize(blk, idx, durSec, glowCls, forceFromW, tick) {
      var entry = blockEls[idx];
      if (!entry || !entry.el || !blk) return;
      var el = entry.el;
      var tk = ++entry.transTk;
      var d = (durSec && durSec > 0) ? durSec : 0.25;
      var ms = Math.max(Math.round(d * 1000) + 120, glowCls === 'refill-glow' ? 580 : 380);
      var sameTick = (typeof tick === 'number' && entry.animTick === tick);
      if (!sameTick) {
        entry.animStartX = entry.x;
        entry.animStartW = entry.w;
        entry.animTick = (typeof tick === 'number') ? tick : -1;
      }
      var startW = entry.animStartW;
      var startX = entry.animStartX;
      if (forceFromW && forceFromW > 0 && Math.abs(startW - blk.w) < 0.01 && forceFromW < blk.w) {
        startW = forceFromW;
        startX = clamp(blk.x + (blk.w - forceFromW) / 2, 0, Math.max(0, W - forceFromW));
      }

      if (isReducedMotion()) {
        el.style.transition = '';
        el.style.width = blk.w.toFixed(2) + 'px';
        el.style.transform = trans(blk.x, entry.y);
      } else {
        el.style.transition = 'none';
        el.style.width = startW.toFixed(2) + 'px';
        el.style.transform = trans(startX, entry.y);
        if (el.offsetWidth === 0) { /* reflow */ }
        el.style.transition = 'width ' + d.toFixed(2) + 's ease, transform ' + d.toFixed(2) + 's ease';
        el.style.width = blk.w.toFixed(2) + 'px';
        el.style.transform = trans(blk.x, entry.y);
      }
      entry.x = blk.x;
      entry.w = blk.w;
      if (el.classList) {
        el.classList.remove('rest-glow');
        el.classList.remove('refill-glow');
        if (glowCls) {
          if (el.offsetWidth === 0) { /* reflow */ }
          el.classList.add(glowCls);
        }
      }
      setTimeout(function () {
        if (entry.transTk === tk) {
          el.style.transition = '';
          if (glowCls && el && el.classList) {
            try { el.classList.remove(glowCls); } catch (e0) {}
          }
        }
      }, ms);
    }

    function ensureParcelArt() {
      var u = artUrl('hz_parcel.png') || 'fb';
      if (parcelShownArt === u) return;
      parcelShownArt = u;
      while (parcelEl.firstChild) parcelEl.removeChild(parcelEl.firstChild);
      if (u !== 'fb') parcelEl.appendChild(mkImg(u));
      else parcelEl.appendChild(mkSpan('parcel-fb', ''));
    }

    function pickCatSprite(cat, jumping, nowT) {
      if (catMoodUntil && nowT > catMoodUntil) {
        catMood = 'sit';
        catMoodUntil = 0;
      }
      var list;
      if (jumping) {
        list = ['cat_walk.png', 'cat_idle.png'];
      } else if (cat.boss) {
        list = ['cat_grumpy.png', 'cat_sit.png', 'cat_idle.png'];
      } else if (catMood === 'cheer') {
        list = ['cat_cheer.png', 'cat_sit.png', 'cat_idle.png'];
      } else if (catMood === 'oops') {
        list = ['cat_oops.png', 'cat_sit.png', 'cat_idle.png'];
      } else {
        list = ['cat_sit.png', 'cat_idle.png'];
      }
      for (var i = 0; i < list.length; i++) {
        var u = artUrl(list[i]);
        if (u) {
          return {name: list[i], url: u, footRatio: CAT_FOOT_RATIO[list[i]] || 0.92};
        }
      }
      return {name: '', url: null, footRatio: 1};
    }

    function renderCatArt(cat, jumping, nowT) {
      var sp = pickCatSprite(cat, jumping, nowT);
      catFootRatio = sp.footRatio;
      var key = (cat.boss ? 'b:' : 'n:') + (sp.name || (jumping ? 'walk' : catMood));
      if (catShownArt === key) return;
      catShownArt = key;
      while (catEl.firstChild) catEl.removeChild(catEl.firstChild);
      if (sp.url) {
        catEl.appendChild(mkImg(sp.url));
      } else {
        var fb = document.createElement('div');
        fb.className = 'cat-fb';
        var face = cat.boss ? 'òωó' : (catMood === 'cheer' ? '^ω^' : (catMood === 'oops' ? 'o_o' : '•ω•'));
        fb.appendChild(mkSpan('cat-fb-face', face));
        catEl.appendChild(fb);
      }
    }

    /* ---------- 설계도·폭 눈금·고양이·안개·돌풍·첫 판 안내 동기화 ---------- */
    function getEndlessPlanPattern() {
      var d = (typeof HBStages !== 'undefined' && HBStages && HBStages.endless && HBStages.endless.defs)
        ? HBStages.endless.defs.plan : null;
      if (d && d.plan && d.plan.length > 0) return d.plan;
      return [24, 24, -24, -24];
    }

    function syncPlan(state) {
      var isStagePlan = !!(stageDef && stageDef.plan && stageDef.plan.length > 0 && state && state.floors >= C.CALM_FLOORS);
      var zone = (!stageDef && state && state.zone) ? state.zone : null;
      var isEndlessPlan = !!(zone && hasHazard(zone.hazards, 'plan'));
      var show = (isStagePlan || isEndlessPlan) && state && state.target && state.phase !== 'over' && state.phase !== 'bonus';
      if (!show) {
        for (var k = 0; k < planEls.length; k++) planEls[k].style.display = 'none';
        return;
      }
      var plan = isStagePlan ? stageDef.plan : getEndlessPlanPattern();
      var tw = state.target.w;
      var lim = tw * C.PLAN_STEP_RATIO;
      var maxX = Math.max(0, WORLD_W - tw);
      var goalMax = isStagePlan
        ? ((stageDef.goal && stageDef.goal.t === 'height') ? stageDef.goal.n : 999)
        : (zone && zone.to ? zone.to : 999);

      var curX = state.target.x;
      for (var step = 0; step < 3; step++) {
        var flIdx = state.floors + step; // 0-indexed block slot
        var el = planEls[step];
        if (flIdx >= goalMax) {
          el.style.display = 'none';
          continue;
        }
        if (step > 0) {
          var pIdx = isStagePlan
            ? ((flIdx - C.CALM_FLOORS) % plan.length)
            : (Math.max(0, (flIdx + 1) - (zone.from || 1)) % plan.length);
          var raw = plan[pIdx];
          var stp = clamp(raw, -lim, lim);
          curX = clamp(curX + stp, 0, maxX);
        }
        el.style.display = '';
        el.style.width = tw.toFixed(2) + 'px';
        el.style.transform = trans(curX, topY(flIdx));
      }
    }

    function syncWidthRuler(state) {
      var show = !!(stageDef && stageDef.goal && stageDef.goal.t === 'width' && state && state.target && state.phase !== 'over' && state.phase !== 'bonus');
      if (!show) {
        widthRulerEl.style.display = 'none';
        return;
      }
      var reqW = stageDef.goal.w || 80;
      var cx = state.target.x + state.target.w / 2;
      var rx = clamp(cx - reqW / 2, 0, Math.max(0, WORLD_W - reqW));
      var ry = towerTopY(state.floors) + 2;
      widthRulerEl.style.display = '';
      widthRulerEl.style.width = reqW.toFixed(1) + 'px';
      widthRulerEl.style.transform = trans(rx, ry);
      var low = state.topW < reqW;
      widthRulerEl.className = low ? 'width-ruler low' : 'width-ruler';
    }

    function positionCatActor(catObj, cx, footY, flip, nowT, jumping) {
      renderCatArt(catObj, jumping, nowT);
      catEl.style.display = '';
      var catSize = catObj.boss ? CAT_BOSS_SIZE : CAT_SIZE;
      var visL = (flip ? (1 - CAT_VIS_R) : CAT_VIS_L) * catSize;
      var visR = (flip ? (1 - CAT_VIS_L) : CAT_VIS_R) * catSize;
      var minLeft = CAT_EDGE_PAD - visL;
      var maxLeft = W - CAT_EDGE_PAD - visR;
      var catLeftX = clamp(cx - catSize / 2, minLeft, maxLeft);
      var catTopY = footY - catSize * catFootRatio;
      catEl.style.width = catSize + 'px';
      catEl.style.height = catSize + 'px';
      catEl.className = 'cat-actor' + (catObj.boss ? ' boss' : '') + (flip ? ' flip' : '');
      catEl.style.transform = trans(catLeftX, catTopY);
    }

    function syncCat(state, nowT) {
      var cat = state ? state.cat : null;
      if (!cat) {
        catShadowEl.style.display = 'none';
        catJump = null;
        if (ladderMode === 'enter' || ladderMode === 'active') {
          if (isReducedMotion()) {
            ladderMode = 'hidden';
            ladderAnim = null;
            exitCat = null;
          } else {
            exitCat = {side: lastCatSide, boss: lastCatBoss};
            var endY = Math.min(baseBottom, H - camY + 84);
            ladderMode = 'exit';
            ladderAnim = {from: ladderCurY, to: endY, elapsed: 0, dur: 0.40, kind: 'exit'};
          }
        }
        if (ladderMode === 'exit' && exitCat) {
          ladderLeft.el.style.display = '';
          ladderRight.el.style.display = '';
          positionLadder(ladderLeft, ladderCurY);
          positionLadder(ladderRight, ladderCurY);
          var eSide = exitCat.side > 0 ? 1 : -1;
          var eCx = eSide > 0 ? LADDER_R_CX : LADDER_L_CX;
          positionCatActor(exitCat, eCx, ladderCurY, eSide > 0, nowT, false);
          return;
        }
        ladderLeft.el.style.display = 'none';
        ladderRight.el.style.display = 'none';
        catEl.style.display = 'none';
        ladderAnim = null;
        ladderFloors = -1;
        return;
      }

      lastCatSide = cat.side > 0 ? 1 : -1;
      lastCatBoss = !!cat.boss;
      exitCat = null;

      if (ladderMode === 'hidden' || ladderMode === 'exit') {
        ladderFloors = state.floors;
        var enterTarget = ladderTargetY(state.floors);
        if (isReducedMotion()) {
          ladderCurY = enterTarget;
          ladderAnim = null;
          ladderMode = 'active';
        } else {
          var startY = Math.min(baseBottom, H - camY + 80);
          if (ladderMode !== 'exit' || ladderCurY > startY) {
            ladderCurY = startY;
          }
          ladderMode = 'enter';
          ladderAnim = {from: ladderCurY, to: enterTarget, elapsed: 0, dur: 0.50, kind: 'enter'};
        }
      } else if (state.floors !== ladderFloors) {
        ladderFloors = state.floors;
        var nextY = ladderTargetY(state.floors);
        if (isReducedMotion()) {
          ladderCurY = nextY;
          ladderAnim = null;
          ladderMode = 'active';
        } else if (ladderMode === 'enter' && ladderAnim) {
          ladderAnim.to = nextY;
        } else {
          ladderAnim = {from: ladderCurY, to: nextY, elapsed: 0, dur: 0.30, kind: 'step'};
        }
      }

      ladderLeft.el.style.display = '';
      ladderRight.el.style.display = '';
      positionLadder(ladderLeft, ladderCurY);
      positionLadder(ladderRight, ladderCurY);

      var jumping = !!catJump;
      var cx, footY, flip;
      if (jumping) {
        var ju = clamp(catJump.elapsed / catJump.dur, 0, 1);
        cx = catJump.fromX + (catJump.toX - catJump.fromX) * ju;
        footY = ladderCurY - 4 * catJump.arcH * ju * (1 - ju);
        flip = catJump.dir < 0;
      } else {
        var side = cat.side > 0 ? 1 : -1;
        cx = side > 0 ? LADDER_R_CX : LADDER_L_CX;
        footY = ladderCurY;
        flip = side > 0;
      }
      positionCatActor(cat, cx, footY, flip, nowT, jumping);

      if (state.fly && state.phase === 'fly') {
        var lx = state.fly.x - state.windCur;
        catShadowEl.style.display = '';
        catShadowEl.style.width = state.fly.w.toFixed(2) + 'px';
        catShadowEl.style.transform = trans(lx, towerTopY(state.floors) - 4);
      } else {
        catShadowEl.style.display = 'none';
      }
    }

    function syncMarkLine(state) {
      var lm = (!stageDef && state && state.phase !== 'over') ? HBCore.nextLandmark(state.floors) : null;
      var my = lm ? towerTopY(Math.ceil(lm.m / C.M_PER_FLOOR)) - 13 : 0;
      if (!lm || (my + camY) < 4 || (my + camY) > H + 36) {
        markLineEl.style.display = 'none';
        return;
      }
      if (markShown !== lm.id) {
        markShown = lm.id;
        HBBadge.fill(markIcoEl, lm.id, true);
        markTxtEl.textContent = lm.m + 'm';
      }
      markLineEl.style.display = '';
      markLineEl.style.transform = 'translate3d(' + (-(state.windCur || 0)).toFixed(2) + 'px,' + my.toFixed(2) + 'px,0)';
    }

    function syncRivalLine(state) {
      var ry = rivalFloor ? towerTopY(rivalFloor) - 11 : 0;
      if (!rivalFloor || stageDef || !state || state.phase === 'over' || (ry + camY) < -36 || (ry + camY) > H + 36) {
        rivalLineEl.style.display = 'none';
        return;
      }
      rivalLineEl.className = state.floors > rivalFloor ? 'best-record-line rival passed' : 'best-record-line rival';
      rivalLineEl.style.display = '';
      rivalLineEl.style.transform = trans(-(state.windCur || 0), ry - (rivalFloor === bestFloor ? 20 : 0));
    }

    function setRivalFloor(n) {
      rivalFloor = n > 0 ? n : 0;
      rivalLineTxt.textContent = '친구 ' + rivalFloor + '층';
    }

    function syncBestLine(state) {
      syncMarkLine(state);
      syncRivalLine(state);
      if (!bestLineEl) return;
      var show = !!(!stageDef && bestFloor >= 5 && state && state.phase !== 'over');
      if (!show) {
        bestLineEl.style.display = 'none';
        return;
      }
      var by = towerTopY(bestFloor) - 11;
      if ((by + camY) < -36 || (by + camY) > H + 36) {
        bestLineEl.style.display = 'none';
        return;
      }
      if (bestShownFloor !== bestFloor) {
        bestShownFloor = bestFloor;
        bestLineTxt.textContent = '최고 ' + bestFloor + '층';
      }
      var isPass = bestPassed || (state.floors > bestFloor);
      var cls = isPass ? 'best-record-line passed flutter' : 'best-record-line';
      if (bestLineEl.className !== cls) bestLineEl.className = cls;
      bestLineEl.style.display = '';
      bestLineEl.style.transform = trans(-(state.windCur || 0), by);
    }

    function syncFog(state) {
      var f = state ? state.fog : null;
      var ph = (f && state.phase !== 'over') ? (f.phase || 'calm') : 'calm';
      if (ph === 'warn' || ph === 'on') {
        fogLastY = fogY(state.floors);
      }
      fogBandEl.style.transform = trans(0, fogLastY);
      var cls = ph === 'on' ? 'fog-band on' : (ph === 'warn' ? 'fog-band warn' : 'fog-band');
      if (fogBandEl.className !== cls) fogBandEl.className = cls;
      if (ph === 'on') {
        var density;
        if (f && typeof f.density === 'number' && isFinite(f.density)) {
          density = clamp(f.density, 0, 1);
        } else if (state && state.zone && state.zone.to > state.zone.from) {
          density = clamp(((state.floors + 1) - state.zone.from) / (state.zone.to - state.zone.from), 0, 1);
        } else {
          density = 0.5;
        }
        var coreOp = 0.78 + 0.22 * density;
        if (density >= 0.8 && coreOp < 0.96) coreOp = 0.96;
        fogCoreEl.style.opacity = clamp(coreOp, 0, 1).toFixed(3);
      } else {
        fogCoreEl.style.opacity = '0';
      }
    }

    function syncGust(state, dt) {
      var g = state ? state.gust : null;
      var stepDt = (typeof dt === 'number' && dt > 0) ? dt : 0;
      if (!g || state.phase === 'over') {
        gustFlagEl.style.display = 'none';
        if (gustStripesEl) gustStripesEl.className = 'gust-stripes';
        if (kiteState !== 'hidden') {
          kiteState = 'hidden';
          bigKiteEl.style.display = 'none';
        }
        return;
      }
      var dirCls = g.dir > 0 ? 'dir-r' : 'dir-l';
      var phCls = g.phase || 'calm';
      gustFlagEl.style.display = '';
      gustFlagEl.className = 'gust-flag ' + phCls + ' ' + dirCls;
      if (phCls === 'calm') {
        gustFlagArrow.textContent = '잠잠';
      } else if (phCls === 'warn') {
        gustFlagArrow.textContent = g.dir > 0 ? '→ 돌풍 예고' : '← 돌풍 예고';
      } else {
        gustFlagArrow.textContent = (g.dir > 0 ? '→→ ' : '←← ') + (g.power ? '돌풍 ' + Math.round(g.power * 100) + '%' : '바람!');
      }

      var isKite = !!((stageDef && (stageDef.boss === 'kite' || (stageDef.gust && stageDef.gust.kind === 'kite'))) ||
        (state.zone && hasHazard(state.zone.hazards, 'kite')) ||
        gustKind === 'kite');
      // 옆줄 무늬는 큰 연에만 쓴다. 돌풍은 바람 구름(HBSide.gust)이 알려 준다
      if (gustStripesEl) gustStripesEl.className = isKite && phCls !== 'calm' ? 'gust-stripes ' + phCls + ' ' + dirCls : 'gust-stripes';
      if (!isKite) {
        kiteState = 'hidden';
        bigKiteEl.style.display = 'none';
        return;
      }

      var kiteVisL = hasBigKiteArt ? (BIG_KITE_ART_SIZE * BIG_KITE_VIS_L) : 0;
      var kiteVisR = hasBigKiteArt ? (BIG_KITE_ART_SIZE * BIG_KITE_VIS_R) : BIG_KITE_W;
      var kiteVisT = hasBigKiteArt ? (BIG_KITE_ART_SIZE * BIG_KITE_VIS_T) : 0;
      var kiteVisCx = (kiteVisL + kiteVisR) / 2;
      var minBaseX = 4 - kiteVisL;
      var maxBaseX = W - 4 - kiteVisR;
      var minBlowX = 2 - kiteVisL;
      var maxBlowX = W - 2 - kiteVisR;
      var targetCx = state.target.x + state.target.w / 2;
      var baseX = clamp(targetCx - kiteVisCx, minBaseX, Math.max(minBaseX, maxBaseX));
      var holdY = towerTopY(state.floors) - BLK_H - 4 - kiteVisT;
      var kx, ky, u, eu;

      if (phCls === 'warn') {
        if (kiteState !== 'warn') {
          kiteState = 'warn';
          kiteT = 0;
          var kl = Math.floor(Math.random() * KITE_LINES.length);
          if (kl === kiteLine) kl = (kl + 1) % KITE_LINES.length;
          kiteLine = kl;
          kiteBubbleEl.textContent = KITE_LINES[kl];
          kiteDir = g.dir > 0 ? 1 : -1;
        }
        kiteT += stepDt;
        u = isReducedMotion() ? 1 : clamp(kiteT / 0.78, 0, 1);
        eu = 1 - (1 - u) * (1 - u) * (1 - u);
        var startY = -camY - (hasBigKiteArt ? (Math.ceil(BIG_KITE_ART_SIZE * BIG_KITE_VIS_B) + 24) : 136);
        kx = baseX;
        ky = startY + (holdY - startY) * eu;
        kiteLastX = kx;
        kiteLastY = ky;
        bigKiteEl.style.display = '';
        bigKiteEl.style.opacity = '1';
        bigKiteEl.style.transform = trans(kx, ky);
        kiteBubbleEl.className = u > 0.35 ? 'kite-bubble on' : 'kite-bubble';
      } else if (phCls === 'blow') {
        if (kiteState !== 'blow') {
          kiteState = 'blow';
          kiteT = 0;
          kiteDir = g.dir > 0 ? 1 : -1;
        }
        kiteT += stepDt;
        kiteBubbleEl.className = kiteT < 1.5 ? 'kite-bubble on' : 'kite-bubble';
        var sway = isReducedMotion() ? 0 : (Math.sin(kiteT * 5.2) * 14);
        var tilt = isReducedMotion() ? 0 : (Math.sin(kiteT * 5.2) * 3.5);
        kx = clamp(baseX + sway, minBlowX, Math.max(minBlowX, maxBlowX));
        ky = holdY;
        kiteLastX = kx;
        kiteLastY = ky;
        bigKiteEl.style.display = '';
        bigKiteEl.style.opacity = '1';
        bigKiteEl.style.transform = trans(kx, ky) + (tilt ? (' rotate(' + tilt.toFixed(1) + 'deg)') : '');
      } else {
        if (kiteState === 'blow' || kiteState === 'warn') {
          kiteBubbleEl.className = 'kite-bubble';
          if (isReducedMotion()) {
            kiteState = 'hidden';
            bigKiteEl.style.display = 'none';
          } else {
            kiteState = 'exit';
            kiteT = 0;
          }
        }
        if (kiteState === 'exit') {
          kiteT += stepDt;
          u = clamp(kiteT / 0.55, 0, 1);
          eu = u * u;
          kx = kiteLastX + kiteDir * 240 * eu;
          ky = kiteLastY - 260 * eu;
          bigKiteEl.style.display = '';
          bigKiteEl.style.opacity = (1 - u).toFixed(2);
          bigKiteEl.style.transform = trans(kx, ky) + ' rotate(' + (kiteDir * 18 * eu).toFixed(1) + 'deg)';
          if (u >= 1) {
            kiteState = 'hidden';
            bigKiteEl.style.display = 'none';
          }
        } else {
          bigKiteEl.style.display = 'none';
        }
      }
    }

    function syncCannon(state, dt, nowT) {
      var can = (state && state.cannon) ? state.cannon : null;
      var isOver = !!(state && state.phase === 'over');
      var stepDt = (typeof dt === 'number' && dt > 0) ? dt : 0;
      var cannonBoxH = hasCannonArt ? CANNON_ART_SIZE : CANNON_H;
      var hideY = H - camY + cannonBoxH + 16;

      var desiredSide = 0;
      if (can && can.phase !== 'idle') {
        desiredSide = (typeof can.side === 'number' && can.side !== 0)
          ? (can.side > 0 ? 1 : -1)
          : (cannonActiveSide || 1);
      }

      var isAim = !!(can && can.phase === 'aim' && !isOver);
      var targetPlatY = towerTopY(state ? state.floors : 0);

      if (desiredSide === 0) {
        if (cannonActiveSide !== 0) {
          var prevSlot = cannonActiveSide < 0 ? cannonSlotL : cannonSlotR;
          if (prevSlot.mode === 'enter' || prevSlot.mode === 'active') {
            if (isReducedMotion()) {
              prevSlot.mode = 'hidden';
              prevSlot.anim = null;
            } else {
              prevSlot.mode = 'exit';
              prevSlot.anim = {from: prevSlot.y, to: hideY, elapsed: 0, dur: 0.40, kind: 'exit'};
            }
          }
          cannonActiveSide = 0;
        }
      } else {
        if (cannonActiveSide !== 0 && cannonActiveSide !== desiredSide) {
          var oldSlot = cannonActiveSide < 0 ? cannonSlotL : cannonSlotR;
          if (oldSlot.mode === 'enter' || oldSlot.mode === 'active') {
            if (isReducedMotion()) {
              oldSlot.mode = 'hidden';
              oldSlot.anim = null;
            } else {
              oldSlot.mode = 'exit';
              oldSlot.anim = {from: oldSlot.y, to: hideY, elapsed: 0, dur: 0.25, kind: 'exit'};
            }
          }
        }
        cannonActiveSide = desiredSide;
        var curSlot = desiredSide < 0 ? cannonSlotL : cannonSlotR;
        if (curSlot.mode === 'hidden' || curSlot.mode === 'exit') {
          if (isReducedMotion()) {
            curSlot.y = targetPlatY;
            curSlot.anim = null;
            curSlot.mode = 'active';
          } else {
            if (curSlot.mode === 'hidden' || curSlot.y > hideY) {
              curSlot.y = hideY;
            }
            curSlot.mode = 'enter';
            curSlot.anim = {from: curSlot.y, to: targetPlatY, elapsed: 0, dur: 0.34, kind: 'enter'};
          }
        } else if (curSlot.anim) {
          curSlot.anim.to = targetPlatY;
        } else if (Math.abs(curSlot.y - targetPlatY) > 0.5) {
          if (isReducedMotion()) {
            curSlot.y = targetPlatY;
          } else {
            curSlot.anim = {from: curSlot.y, to: targetPlatY, elapsed: 0, dur: 0.24, kind: 'step'};
          }
        }
      }

      for (var si = 0; si < cannonSlots.length; si++) {
        var sl = cannonSlots[si];
        if (sl.anim) {
          if (sl.anim.kind === 'exit') sl.anim.to = hideY;
          sl.anim.elapsed += stepDt;
          var cu = clamp(sl.anim.elapsed / sl.anim.dur, 0, 1);
          var easeC;
          if (sl.anim.kind === 'exit') {
            easeC = cu * cu;
          } else {
            var omt = 1 - cu;
            easeC = 1 - omt * omt * omt;
          }
          sl.y = sl.anim.from + (sl.anim.to - sl.anim.from) * easeC;
          if (cu >= 1) {
            sl.y = sl.anim.to;
            var doneK = sl.anim.kind;
            sl.anim = null;
            if (doneK === 'exit') sl.mode = 'hidden';
            else if (doneK === 'enter') sl.mode = 'active';
          }
        }

        if (sl.mode === 'hidden') {
          sl.ladder.el.style.display = 'none';
          sl.el.style.display = 'none';
          continue;
        }

        sl.ladder.el.style.display = '';
        positionCannonLadder(sl.ladder, sl.y);

        var cx = cannonLeftX(sl.side);
        var cy = cannonTopY(sl.y);
        var slotAim = isAim && (sl.side === desiredSide) && (sl.mode === 'enter' || sl.mode === 'active');
        var slotRecoil = (sl.recoilUntil > nowT);
        var cls = 'cannon-actor'
          + (hasCannonArt ? ' has-art' : '')
          + (sl.side > 0 ? ' flip' : '')
          + (slotAim ? ' aim' : '')
          + (slotRecoil ? ' recoil' : '');
        if (sl.el.className !== cls) sl.el.className = cls;
        sl.el.style.display = '';
        sl.el.style.transform = trans(cx, cy);
      }

      if (isAim && desiredSide !== 0 && state.floors > 0 && state.topW > 24) {
        var markW = clamp(state.topW * 0.20, 14, Math.max(14, state.topW - 24));
        var mx = desiredSide < 0 ? state.topX : (state.topX + state.topW - markW);
        var my = topY(state.floors - 1);
        cannonAimEl.style.display = '';
        cannonAimEl.style.width = markW.toFixed(1) + 'px';
        cannonAimEl.style.transform = trans(mx, my);
      } else {
        cannonAimEl.style.display = 'none';
      }

      if (cannonBallAnim && !isOver) {
        cannonBallAnim.elapsed += stepDt;
        var bu = clamp(cannonBallAnim.elapsed / cannonBallAnim.dur, 0, 1);
        var ballHalf = (hasCannonBallArt ? CANNON_BALL_SIZE : CANNON_BALL_FB_SIZE) / 2;
        var bx = cannonBallAnim.fromX + (cannonBallAnim.toX - cannonBallAnim.fromX) * bu;
        var by = cannonBallAnim.fromY + (cannonBallAnim.toY - cannonBallAnim.fromY) * bu
          - Math.sin(bu * Math.PI) * (cannonBallAnim.arc || 0);
        pushPart({
          x: bx, y: by + camY, vx: (Math.random() - 0.5) * 20, vy: -10, g: -20,
          ttl: 0.3, life: 1, s: 8 + Math.random() * 5, rot: 0, vr: 0,
          c: Math.random() < 0.4 ? 'rgba(255,176,70,0.9)' : 'rgba(170,162,152,0.7)', shape: 'circle'
        });
        cannonBallEl.style.display = '';
        cannonBallEl.style.transform = trans(bx - ballHalf, by - ballHalf);
        if (bu >= 1) {
          cannonBallAnim = null;
          cannonBallEl.style.display = 'none';
        }
      } else {
        cannonBallAnim = null;
        cannonBallEl.style.display = 'none';
      }
    }

    function syncGuide(state) {
      var show = !!(stageDef && stageDef.guide > 0 && state.floors < stageDef.guide && state.fly && state.phase === 'fly');
      if (!show) {
        guideZoneEl.style.display = 'none';
        guideHandEl.style.display = 'none';
        return;
      }
      var tgX = state.target.x;
      var tgW = state.target.w;
      var gy = topY(state.floors);
      var fl = state.fly;
      var tol = HBCore.perfectTolFor(state.floors + 1);
      var inPerf = Math.abs((fl.x + fl.w / 2) - (tgX + state.windCur + tgW / 2)) <= tol;

      guideZoneEl.style.display = '';
      guideZoneEl.style.width = tgW.toFixed(2) + 'px';
      guideZoneEl.style.transform = trans(tgX, gy);
      guideZoneEl.className = inPerf ? 'guide-zone now' : 'guide-zone';

      guideHandEl.style.display = '';
      var visL = HAND_VIS_L * HAND_SIZE;
      var visT = HAND_VIS_T * HAND_SIZE;
      var visB = HAND_VIS_B * HAND_SIZE;
      var visH = visB - visT;
      var visCx = ((HAND_VIS_L + HAND_VIS_R) / 2) * HAND_SIZE;
      var pillW = (guideNowPill && guideNowPill.offsetWidth) ? guideNowPill.offsetWidth : 48;
      var baseBotScreen = baseBottom + camY;
      var neededBelow = 2 + visH + HAND_RIPPLE_MAX_R + 2;
      var minLeftBound = 4 - visL;
      var maxLeftBound = W - 4 - HAND_PILL_LEFT - pillW;
      var hx, hy;

      if (H - baseBotScreen >= neededBelow) {
        hx = clamp(tgX + tgW / 2 - visCx, minLeftBound, Math.max(minLeftBound, maxLeftBound));
        hy = baseBotScreen + 2 - visT;
      } else {
        var towerRight = Math.max((W + C.BASE_W) / 2, tgX + tgW);
        var rightMinLeft = towerRight + 2 - visL;
        if (rightMinLeft <= maxLeftBound) {
          hx = rightMinLeft;
        } else {
          hx = Math.max(minLeftBound, maxLeftBound);
        }
        var flyBotScreen = flyY(state.floors) + BLK_H + camY;
        var minTipY = flyBotScreen + 4 + visH;
        var maxTipY = H - HAND_RIPPLE_MAX_R - 2;
        var tipY = clamp(baseBotScreen + 16, minTipY, Math.max(minTipY, maxTipY));
        hy = tipY - visB;
      }

      guideHandEl.style.left = hx.toFixed(1) + 'px';
      guideHandEl.style.top = hy.toFixed(1) + 'px';
      guideHandEl.className = inPerf ? 'guide-hand now' : 'guide-hand';
    }

    function syncBlocks(state) {
      var blocks = (state && state.blocks) ? state.blocks : [];
      var hideFrom = pendingFall ? pendingFall.idx : blocks.length;
      var visibleLen = Math.min(blocks.length, hideFrom);
      var i, blk, y, entry;
      if (blockEls.length > visibleLen) {
        for (i = visibleLen; i < blockEls.length; i++) {
          if (blockEls[i]) removeEl(blockEls[i].el);
        }
        blockEls.length = visibleLen;
      }
      // 화면 아래로 사라진 판은 이미 지웠으므로 위에서부터 보이는 곳까지만 훑는다
      var firstSeen = 0;
      for (i = visibleLen - 1; i >= 0; i--) {
        if ((topY(i) + camY) > (H + BLK_H * 4)) {
          firstSeen = i + 1;
          break;
        }
      }
      for (i = firstSeen - 1; i >= 0 && blockEls[i]; i--) {
        removeEl(blockEls[i].el);
        blockEls[i] = null;
      }
      for (i = firstSeen; i < visibleLen; i++) {
        blk = blocks[i];
        y = topY(i);
        entry = blockEls[i];
        if (!entry) {
          blockEls[i] = makeBlockEl(blk.x, y, blk.w, blk.band, false, i, null, '', blk.sp, blk.pts, blk.burn);
        } else if (entry.x !== blk.x || entry.w !== blk.w || entry.y !== y) {
          entry.x = blk.x;
          entry.w = blk.w;
          entry.y = y;
          entry.el.style.width = blk.w.toFixed(2) + 'px';
          entry.el.style.transform = trans(blk.x, y);
        }
      }
      if (baseEl) {
        var baseOff = (baseBottom - BASE_H + camY) > (H + BASE_H * 3);
        baseEl.style.display = baseOff ? 'none' : '';
      }
    }

    function hasInv(state, id) {
      var inv = (state && state.inv) ? state.inv : [];
      for (var i = 0; i < inv.length; i++) if (inv[i] && inv[i].id === id) return true;
      return false;
    }

    function invLeft(state, id) {
      var inv = (state && state.inv) ? state.inv : [];
      for (var i = 0; i < inv.length; i++) if (inv[i] && inv[i].id === id) return inv[i].dur || 0;
      return 0;
    }

    function setAppFlag(cls, on) {
      if (appEl && appEl.classList) appEl.classList.toggle(cls, !!on);
    }

    // 화면 가장자리만 번쩍인다(쌓는 자리는 비워 둔다)
    function flashEdge(cls, ms, nowT) {
      if (!appEl || !canBigFlash(nowT)) return;
      appEl.classList.remove(cls);
      if (appEl.offsetWidth === 0) { /* reflow */ }
      appEl.classList.add(cls);
      var tk = runToken;
      setTimeout(function () {
        if (tk === runToken && appEl) appEl.classList.remove(cls);
      }, ms);
    }

    // 도깨비가 다녀간 자리의 연기
    function spawnPoof(cx, cyScreen, cols) {
      for (var i = 0; i < 12; i++) {
        var a = (i / 12) * Math.PI * 2;
        var sp = 40 + Math.random() * 85;
        pushPart({
          x: cx, y: cyScreen,
          vx: Math.cos(a) * sp * 1.5, vy: Math.sin(a) * sp * 0.7,
          g: -20, drag: 3, ttl: 0.36 + Math.random() * 0.2, life: 1,
          s: 5 + Math.random() * 6, rot: 0, vr: 0,
          c: cols[i % cols.length], shape: i % 4 === 0 ? 'star' : 'circle'
        });
      }
    }

    // 놓는 힘이 아래 판 셋으로 전해지는 출렁임
    function nudgeBelow(idx) {
      if (isReducedMotion()) return;
      for (var k = 1; k <= 3; k++) {
        var en = blockEls[idx - k];
        if (!en || !en.el) continue;
        (function (el, n) {
          el.style.setProperty('--nd', (4 - n) + 'px');
          el.classList.remove('landed');
          el.classList.add('nudge');
          setTimeout(function () { try { el.classList.remove('nudge'); } catch (e) {} }, 190);
        })(en.el, k);
      }
    }

    function setSkin(id) {
      var next = SKIN_PALS[id] ? id : 'wood';
      PAL = SKIN_PALS[next];
      flyBand = -1;
      if (stackEl && stackEl.classList) {
        for (var k in SKIN_PALS) stackEl.classList.remove('skin-' + k);
        stackEl.classList.add('skin-' + next);
      }
      for (var i = 0; i < blockEls.length; i++) {
        if (blockEls[i]) removeEl(blockEls[i].el);
      }
      blockEls.length = 0;
    }

    function syncWidthMarks(state) {
      var need = [0, 0];
      if (stageDef && state && state.phase !== 'over') {
        if (stageDef.goal && stageDef.goal.t === 'width') need[0] = stageDef.goal.w;
        for (var i = 0; stageDef.stars && i < stageDef.stars.length; i++) if (stageDef.stars[i].t === 'width') need[1] = stageDef.stars[i].n;
      }
      for (var k = 0; k < 2; k++) {
        var m = widthMarks[k];
        m.style.display = need[k] ? '' : 'none';
        if (!need[k]) continue;
        m.style.width = need[k] + 'px';
        m.style.transform = trans(state.topX + state.topW / 2 - need[k] / 2, towerTopY(state.floors));
        m.classList.toggle('low', state.topW < need[k]);
      }
    }

    function syncFly(state) {
      syncWidthMarks(state);
      var fl = (state && state.fly) ? state.fly : null;
      if (!fl || state.phase === 'bonus' || state.phase === 'carry') {
        flyEl.style.display = 'none';
        aimEl.style.opacity = '0';
        parcelEl.style.display = 'none';
        goblinEl.style.display = 'none';
        galeShadowEl.style.display = 'none';
        return;
      }
      var band = fl.band || 0;
      var spId = fl.sp || '';
      if (band !== flyBand || spId !== flyMarkId) {
        flyBand = band;
        flyMarkId = spId;
        flyMarkEl.style.display = spId ? '' : 'none';
        if (spId) HBBadge.mark(flyMarkEl, spId);
        var p = SP_PAL[spId] || PAL[band];
        flyBodyEl.style.setProperty('--a', p.a);
        flyBodyEl.style.setProperty('--b', p.b);
        flyBodyEl.style.setProperty('--c', p.c);
      }
      if (Math.abs(fl.w - flyShownW) > 0.005) {
        flyShownW = fl.w;
        flyEl.style.width = fl.w.toFixed(2) + 'px';
      }

      var high = (typeof fl.high === 'number' && fl.high > 1) ? fl.high : 1;
      var sciOn = !!(state.scientist && state.scientist.on && state.phase === 'fly');

      // 과학자 느려지는 구간 청록 테두리
      var flyCls = 'blk fly';
      if (sciOn) flyCls += ' sci-slow';
      if (state.ice) flyCls += state.ice.melting ? ' icy melting' : ' icy';
      if (hasInv(state, 'combo3')) flyCls += ' ablaze';
      if (spId) flyCls += ' sp sp-' + spId;
      if (state.shock) flyCls += ' shocked';
      if (fl.stack > 1) flyCls += ' pile';
      if (high > 1) flyCls += ' triple';
      var shieldOn = hasInv(state, 'shield');
      flyShieldEl.style.display = shieldOn ? '' : 'none';
      // 남은 턴을 판 모서리에 작게 단다
      var spSt = state.sp || {};
      var tag = high > 1 ? '점수 ×' + C.BIRD_MULT : (fl.stack > 1 ? '×' + fl.stack : ''); 
      if (!tag) tag = shieldOn ? '🛡' + invLeft(state, 'shield') : (spSt.mag > 0 ? '🧲' + spSt.mag : (spSt.luck > 0 ? '🍀' + spSt.luck : ''));
      if (tag !== flyTagTxt) {
        flyTagTxt = tag;
        flyTagEl.textContent = tag;
        flyTagEl.style.display = tag ? '' : 'none';
      }
      if (flyEl.className !== flyCls) flyEl.className = flyCls;

      flyEl.style.display = '';
      var fy = high > 1 ? flyYFor(state.floors, high) : flyY(state.floors);
      var lx = fl.x - (state.windCur || 0);
      // 심술 고양이가 기울인 만큼 판이 기운다
      var lean = (state.cat && state.cat.lean) || 0;
      // 태풍은 판을 크게 휘두른다. 기운 만큼 들어 올려 탑에 박히지 않게 한다
      galeLean = state.gale ? state.gale.lean * (isReducedMotion() ? 0.25 : 1) : 0;
      if (galeLean) {
        lean += galeLean;
        fy -= Math.abs(Math.sin(galeLean * Math.PI / 180)) * fl.w / 2;
      }
      galeShadowEl.style.display = state.gale && !state.cat ? '' : 'none';
      if (state.gale) {
        galeShadowEl.style.width = fl.w.toFixed(2) + 'px';
        galeShadowEl.style.transform = trans(lx, towerTopY(state.floors) - 4);
      }
      flyEl.style.transform = trans(lx, fy) + (lean ? ' rotate(' + lean.toFixed(2) + 'deg)' : '');
      if (fl.pts !== flyPts || state.floors !== flyPtsFloor) {
        var ptsLost = state.floors === flyPtsFloor && fl.pts < flyPts ? flyPts - fl.pts : 0;
        flyPts = fl.pts;
        flyPtsFloor = state.floors;
        setPts(flyPtsEl, fl.pts, fl.w);
        flyCharEl.className = charCls(fl.burn || 0);
        flyCharEl.style.display = fl.burn ? '' : 'none';
        if (ptsLost > 0) {
          if (flyPtsEl.offsetWidth === 0) { /* reflow */ }
          flyPtsEl.classList.add('hit');
          popNum(lx + (fl.vx > 0 ? 24 : fl.w - 24), fy - 14, '-' + ptsText(ptsLost), burning && burning.t < 0.1 ? 'loss hot' : 'loss');
        }
      }
      lastFly = {x: lx, y: fy, w: fl.w, band: band, high: high, sp: spId};

      var gob = state.goblin;
      if (gob && !gob.done && state.phase === 'fly') {
        goblinEl.style.display = '';
        goblinEl.style.width = fl.w.toFixed(1) + 'px';
        goblinEl.style.transform = trans(gob.x - (state.windCur || 0), fy);
        // 옮겨 갈 때가 가까울수록 또렷해진다
        goblinEl.style.opacity = (0.45 + 0.5 * (1 - gob.left / Math.max(1, gob.total))).toFixed(2);
      } else {
        goblinEl.style.display = 'none';
      }

      // 짐 보따리
      var cargo = state.cargo;
      if (cargo && !cargo.lost[cargo.index]) {
        ensureParcelArt();
        parcelEl.style.display = '';
        parcelEl.className = cargo.side > 0 ? 'cargo-parcel side-r' : 'cargo-parcel side-l';
      } else {
        parcelEl.style.display = 'none';
      }

      // 조준선: 고양이가 있으면 그리지 않는다 (§4-3). 높은 판(high > 1)은 옅은 점선 안내선 하나.
      if (state.cat && !(high > 1)) {
        aimEl.style.opacity = '0';
      } else {
        var cx = lx + fl.w / 2;
        aimEl.style.transform = trans(cx - 1, fy + BLK_H);
        var hh = towerTopY(state.floors) - (fy + BLK_H) - 4;
        aimEl.style.height = (hh > 0 ? hh : 0) + 'px';
        var tgX = state.target ? state.target.x : (state.topX || 0);
        var tgW = state.target ? state.target.w : (state.topW || C.BASE_W);
        var near = Math.abs(cx - (tgX + tgW / 2)) <= 10;
        var aimCls = (high > 1) ? (near ? 'aim high-drop near' : 'aim high-drop') : (near ? 'aim near' : 'aim');
        if (aimEl.className !== aimCls) {
          aimEl.className = aimCls;
          aimEl.__near = near;
        }
        aimEl.style.opacity = '1';
      }
    }

    function setFallBlockVisual(x, y, w, band, sp, pts) {
      if (fallPts !== pts) {
        fallPts = pts;
        setPts(fallPtsEl, pts, w);
      }
      var p = SP_PAL[sp] || PAL[(band || 0) % PAL.length];
      fallBodyEl.style.setProperty('--a', p.a);
      fallBodyEl.style.setProperty('--b', p.b);
      fallBodyEl.style.setProperty('--c', p.c);
      fallEl.style.width = w.toFixed(2) + 'px';
      fallEl.style.transform = trans(x, y);
      fallEl.style.display = '';
    }

    function syncBird(state, dt, nowT) {
      var stepDt = (typeof dt === 'number' && dt > 0) ? dt : 0;
      var inCarry = !!(state && state.phase === 'carry' && state.bird);

      if (inCarry) {
        if (birdAnim.mode !== 'carry') {
          birdAnim.mode = 'carry';
          birdAnim.startTick = state.tick || 0;
          birdAnim.ratio = (state.bird && state.bird.ratio > 1) ? state.bird.ratio : 8;
          birdAnim.side = ((state.floors || 0) % 2 === 0) ? -1 : 1;
          birdAnim.flapT = 0;
          birdAnim.flapDown = false;
        } else if (state.bird && state.bird.ratio > 1) {
          birdAnim.ratio = state.bird.ratio;
        }
      } else if (birdAnim.mode === 'carry') {
        if (state && (state.phase === 'over' || state.phase === 'bonus')) {
          birdAnim.mode = 'hidden';
        } else if (isReducedMotion()) {
          birdAnim.mode = 'hidden';
        } else {
          birdAnim.mode = 'exit';
          birdAnim.exitElapsed = 0;
        }
      }

      if (birdAnim.mode === 'hidden') {
        birdEl.style.display = 'none';
        if (!pendingFall) fallEl.style.display = 'none';
        return;
      }

      // 날갯짓: 두 그림이 있거나 SVG면 교대, 그림 하나만 있으면 상하 흔들기
      var flapBob = 0;
      if (!isReducedMotion()) {
        birdAnim.flapT += stepDt;
        if (birdHasBothArt || !birdSingleUrl) {
          var tickFlap = inCarry
            ? (Math.floor(Math.max(0, (state.tick || 0) - birdAnim.startTick) / 22) % 2 === 1)
            : (Math.floor(birdAnim.flapT / 0.11) % 2 === 1);
          if (tickFlap !== birdAnim.flapDown) {
            birdAnim.flapDown = tickFlap;
            birdFrameUp.style.display = tickFlap ? 'none' : '';
            birdFrameDown.style.display = tickFlap ? '' : 'none';
          }
          flapBob = Math.sin(birdAnim.flapT * 14) * 2.5;
        } else {
          birdFrameUp.style.display = '';
          birdFrameDown.style.display = 'none';
          flapBob = Math.sin(birdAnim.flapT * 18) * 6;
        }
      }

      if (birdAnim.mode === 'carry') {
        var elapsedTicks = Math.max(0, (state.tick || 0) - birdAnim.startTick);
        var u = clamp(elapsedTicks / CARRY_TICKS, 0, 1);
        var carryW = state.flyW || (state.target ? state.target.w : C.INIT_W);
        var tgX = state.target ? state.target.x : (state.topX || (W - carryW) / 2);
        var tgW = state.target ? state.target.w : (state.topW || carryW);
        var blkX = clamp(tgX + (tgW - carryW) / 2, 0, Math.max(0, W - carryW));
        var y0 = flyY(state.floors);
        var y1 = flyYFor(state.floors, birdAnim.ratio);
        var startBirdX = birdAnim.side < 0 ? -BIRD_W : W;
        var centerBirdX = clamp(blkX + carryW / 2 - BIRD_W / 2, -16, W - BIRD_W + 16);
        var bx, by, curBlkY, faceRight;

        if (u < 0.28) {
          var su = u / 0.28;
          var esu = 1 - (1 - su) * (1 - su);
          bx = startBirdX + (centerBirdX - startBirdX) * esu;
          curBlkY = y0;
          by = (y0 - BIRD_H - 22) + (22 + 16) * esu + flapBob;
          faceRight = (birdAnim.side < 0);
        } else if (u < 0.92) {
          var lu = (u - 0.28) / 0.64;
          var elu = lu < 0.5 ? (2 * lu * lu) : (1 - Math.pow(-2 * lu + 2, 2) / 2);
          bx = centerBirdX;
          curBlkY = y0 + (y1 - y0) * elu;
          by = curBlkY - BIRD_H + 16 + flapBob;
          faceRight = (birdAnim.side < 0);
        } else {
          var ru = (u - 0.92) / 0.08;
          bx = centerBirdX + (birdAnim.side < 0 ? 1 : -1) * 18 * ru;
          curBlkY = y1;
          by = y1 - BIRD_H + 16 - 22 * ru + flapBob;
          faceRight = (birdAnim.side < 0);
        }

        birdAnim.lastX = bx;
        birdAnim.lastY = by;
        var bCls = 'bird-actor' + (birdSingleUrl ? ' has-art' : '') + (faceRight ? '' : ' flip');
        if (birdEl.className !== bCls) birdEl.className = bCls;
        birdEl.style.display = '';
        birdEl.style.opacity = '1';
        birdEl.style.transform = trans(bx, by);
        setFallBlockVisual(blkX, curBlkY, carryW, HBCore.blockBand(state.seed, state.floors + 1), '', HBCore.blockBase(HBCore.blockBand(state.seed, state.floors + 1), false));
      } else if (birdAnim.mode === 'exit') {
        if (!pendingFall) fallEl.style.display = 'none';
        birdAnim.exitElapsed += stepDt;
        var eu = clamp(birdAnim.exitElapsed / birdAnim.exitDur, 0, 1);
        var exitDir = birdAnim.side < 0 ? 1 : -1;
        var ex = birdAnim.lastX + exitDir * (W * 0.72) * eu;
        var ey = birdAnim.lastY - 120 * (eu * eu) + flapBob;
        var eCls = 'bird-actor' + (birdSingleUrl ? ' has-art' : '') + (exitDir > 0 ? '' : ' flip');
        if (birdEl.className !== eCls) birdEl.className = eCls;
        birdEl.style.display = '';
        birdEl.style.opacity = (1 - eu * eu).toFixed(2);
        birdEl.style.transform = trans(ex, ey);
        if (eu >= 1) {
          birdAnim.mode = 'hidden';
          birdEl.style.display = 'none';
          birdEl.style.opacity = '1';
        }
      }
    }

    function syncScientist(state, dt, nowT, paused) {
      var sci = (state && state.scientist) ? state.scientist : null;
      var isOver = !!(state && state.phase === 'over');
      var stepDt = (typeof dt === 'number' && dt > 0) ? dt : 0;

      if (!sci || isOver) {
        sciZoneEl.style.display = 'none';
        sciOnPrev = false;
        if (sciMode === 'enter' || sciMode === 'active') {
          if (isReducedMotion() || isOver) {
            sciMode = 'hidden';
            sciAnim = null;
          } else {
            sciMode = 'exit';
            var outX = sciSide > 0 ? (W + 24) : -(SCI_W + 24);
            sciAnim = {fromX: sciCurX, toX: outX, fromY: sciCurY, toY: sciCurY - 96, elapsed: 0, dur: 0.48, kind: 'exit'};
          }
        }
        if (sciMode === 'exit' && sciAnim) {
          sciAnim.elapsed += stepDt;
          var xu = clamp(sciAnim.elapsed / sciAnim.dur, 0, 1);
          var xeu = xu * xu;
          sciCurX = sciAnim.fromX + (sciAnim.toX - sciAnim.fromX) * xeu;
          sciCurY = sciAnim.fromY + (sciAnim.toY - sciAnim.fromY) * xeu;
          sciEl.style.display = '';
          sciEl.style.opacity = (1 - xu).toFixed(2);
          sciEl.style.transform = trans(sciCurX, sciCurY);
          sciBubbleEl.className = 'sci-bubble';
          if (xu >= 1) {
            sciMode = 'hidden';
            sciAnim = null;
            sciEl.style.display = 'none';
            sciEl.style.opacity = '1';
          }
          return;
        }
        sciEl.style.display = 'none';
        sciEl.style.opacity = '1';
        sciShownOnce = false;
        sciLeftShown = -1;
        return;
      }

      // 탑보다 넓은 쪽 가장자리, 움직이는 판보다 2층 아래
      var tgX = state.target ? state.target.x : (state.topX || (W - C.BASE_W) / 2);
      var tgW = state.target ? state.target.w : (state.topW || C.BASE_W);
      var leftRoom = tgX;
      var rightRoom = W - (tgX + tgW);
      sciSide = (rightRoom >= leftRoom) ? 1 : -1;
      var targetX = sciSide > 0 ? (W - SCI_W - 6) : 6;
      var targetY = flyY(state.floors) + 2 * BLK_H - SCI_H * 0.42;

      if (sciMode === 'hidden' || sciMode === 'exit') {
        if (isReducedMotion()) {
          sciCurX = targetX;
          sciCurY = targetY;
          sciAnim = null;
          sciMode = 'active';
        } else {
          sciCurX = sciSide > 0 ? (W + 18) : -(SCI_W + 18);
          sciCurY = targetY - 18;
          sciMode = 'enter';
          sciAnim = {fromX: sciCurX, toX: targetX, fromY: sciCurY, toY: targetY, elapsed: 0, dur: 0.45, kind: 'enter'};
        }
        if (!sciShownOnce) {
          sciShownOnce = true;
          sciBubbleUntil = (nowT || 0) + 1000;
        }
      } else if (sciAnim && sciAnim.kind === 'enter') {
        sciAnim.toX = targetX;
        sciAnim.toY = targetY;
      }

      if (sciAnim && sciAnim.kind === 'enter') {
        sciAnim.elapsed += stepDt;
        var eu = clamp(sciAnim.elapsed / sciAnim.dur, 0, 1);
        var omt = 1 - eu;
        var ease = 1 - omt * omt * omt;
        sciCurX = sciAnim.fromX + (sciAnim.toX - sciAnim.fromX) * ease;
        sciCurY = sciAnim.fromY + (sciAnim.toY - sciAnim.fromY) * ease;
        if (eu >= 1) {
          sciCurX = targetX;
          sciCurY = targetY;
          sciAnim = null;
          sciMode = 'active';
        }
      } else if (stepDt > 0) {
        var f = 1 - Math.exp(-stepDt * 8);
        sciCurX += (targetX - sciCurX) * f;
        sciCurY += (targetY - sciCurY) * f;
      } else {
        sciCurX = targetX;
        sciCurY = targetY;
      }

      var bob = isReducedMotion() ? 0 : Math.sin((nowT || 0) / 420) * 4;
      sciEl.style.display = '';
      sciEl.style.opacity = '1';
      var sciCls = 'sci-actor' + (sciImgUrl ? ' has-art' : '') + (sciSide > 0 ? ' side-r' : ' side-l');
      if (sciEl.className !== sciCls) sciEl.className = sciCls;
      sciEl.style.transform = trans(sciCurX, sciCurY + bob);

      // 말풍선 1초
      var showBub = !!(sciBubbleUntil && (nowT || 0) < sciBubbleUntil);
      var bubCls = showBub ? 'sci-bubble on' : 'sci-bubble';
      if (sciBubbleEl.className !== bubCls) sciBubbleEl.className = bubCls;

      // 남은 횟수 불빛 3개
      var leftN = typeof sci.left === 'number' ? clamp(Math.round(sci.left), 0, 3) : 3;
      if (leftN !== sciLeftShown) {
        sciLeftShown = leftN;
        for (var li = 0; li < 3; li++) {
          sciLightDots[li].className = li < leftN ? 'on' : '';
        }
      }

      // 느려지는 구간 청록색 띠 + 양 끝 기둥 + 가운데 밝은 노랑 PERFECT 자리
      var showZone = !!(state.phase === 'fly' && state.fly);
      if (showZone) {
        var tol = HBCore.perfectTolFor(state.floors + 1);
        var half = (typeof sci.half === 'number' && sci.half > 0) ? sci.half : (tol + tgW * 0.20);
        var tCx = tgX + tgW / 2;
        var zLeft = clamp(tCx - half, 2, W - 16);
        var zRight = clamp(tCx + half, zLeft + 14, W - 2);
        var zW = zRight - zLeft;
        var zY = topY(state.floors);
        var isOn = !!sci.on;

        sciZoneEl.style.display = '';
        sciZoneEl.style.width = zW.toFixed(1) + 'px';
        sciZoneEl.style.transform = trans(zLeft, zY);
        var zCls = isOn ? 'sci-zone on' : 'sci-zone';
        if (sciZoneEl.className !== zCls) sciZoneEl.className = zCls;

        var perfW = clamp(tol * 2 + 6, 10, Math.max(10, zW - 8));
        var perfOff = clamp((tCx - zLeft) - perfW / 2, 2, Math.max(2, zW - perfW - 2));
        sciZonePerfEl.style.left = perfOff.toFixed(1) + 'px';
        sciZonePerfEl.style.width = perfW.toFixed(1) + 'px';

        // 판이 느려지는 구간 안에 들어가면 청록 잔상 생성
        if (isOn && !paused && !isReducedMotion()) {
          sciGhostTimer += stepDt;
          if (!sciOnPrev || sciGhostTimer >= 0.032) {
            sciGhostTimer = 0;
            var fl = state.fly;
            var high = (typeof fl.high === 'number' && fl.high > 1) ? fl.high : 1;
            var fy = high > 1 ? flyYFor(state.floors, high) : flyY(state.floors);
            if (sciGhosts.length >= 5) sciGhosts.shift();
            sciGhosts.push({x: fl.x, y: fy + camY, w: fl.w, life: 1});
          }
        }
        sciOnPrev = isOn;
      } else {
        sciZoneEl.style.display = 'none';
        sciOnPrev = false;
      }
    }

    /* ---------- 하늘 아이템 DOM (직접 터치 + 주변 24px 판정, 배너 아래 6px ~ 움직이는 판 위 76px) ---------- */
    // 하늘 아이템은 화면 위에서 아래로 떨어진다: 좌우로 크게 흔들리고 빨라졌다 느려졌다 한다
    function fallPos(vis, tick) {
      var p = clamp((tick - vis.bornTick) / Math.max(1, vis.dieTick - vis.bornTick), 0, 1);
      var r = vis.path;
      var x = vis.baseX;
      var q = p;
      if (!isReducedMotion()) {
        var n = 1 + Math.floor(r[0] * 2.99);
        q = p + (0.35 + 0.5 * r[1]) * Math.sin(p * Math.PI * 2 * n + r[2] * 6.28) / (Math.PI * 2 * n)
          - (0.35 + 0.5 * r[1]) * Math.sin(r[2] * 6.28) / (Math.PI * 2 * n) * (1 - p)
          - (0.35 + 0.5 * r[1]) * Math.sin(Math.PI * 2 * n + r[2] * 6.28) / (Math.PI * 2 * n) * p;
        x += Math.sin(p * (7 + 9 * r[3]) + r[0] * 6.28) * (26 + 62 * r[2]) + Math.sin(p * (19 + 12 * r[1])) * 13;
      }
      return {x: clamp(x, 6, Math.max(6, W - 74)), y: -72 + (H + 76) * q};
    }

    function layoutFieldVisuals(state) {
      if (!fieldList.length) {
        if (layerEl && layerEl.classList) layerEl.classList.remove('behind-stack');
        return;
      }
      var fl = (state && state.fly && state.phase === 'fly') ? state.fly : null;
      var flHigh = (fl && typeof fl.high === 'number' && fl.high > 1) ? fl.high : 1;
      var flScreenY = fl ? ((flHigh > 1 ? flyYFor(state.floors, flHigh) : flyY(state.floors)) + camY) : -9999;
      var lowY = flyY(state ? state.floors : 0) + camY - 40;
      for (var i = 0; i < fieldList.length; i++) {
        var vis = fieldList[i];
        if (vis.dead) continue;
        var pos = fallPos(vis, state ? state.tick : vis.bornTick);
        vis.x = pos.x;
        vis.y = pos.y;
        // 움직이는 판 높이부터는 손 닿는 자리를 좁혀 판 놓기를 가로채지 않는다
        var low = vis.y > lowY;
        if (!vis.el) continue;
        vis.el.style.transform = trans(vis.x, vis.y);
        if (vis.low !== low) {
          vis.low = low;
          vis.el.classList.toggle('low', low);
        }
        var over = !!(fl && (vis.x + 8) < (fl.x + fl.w) && (vis.x + 60) > fl.x &&
          (vis.y + 8) < (flScreenY + BLK_H) && (vis.y + 60) > flScreenY);
        if (vis.behindFly !== over) {
          vis.behindFly = over;
          vis.el.classList.toggle('behind-fly', over);
        }
      }
    }

    function createFieldVisual(entry, state) {
      if (!layerEl || !entry || fieldMap[entry.uid]) return null;
      var item = resolveItem(entry.id);
      if (!item) return null;

      var vis = {
        uid: entry.uid,
        id: entry.id,
        item: item,
        golden: !!entry.golden,
        baseX: entry.baseX,
        x: entry.baseX,
        y: -72,
        bornTick: entry.bornTick,
        dieTick: entry.dieTick,
        path: entry.path || [0.5, 0.5, 0.5, 0.5],
        low: false,
        picked: false,
        dead: false,
        el: null
      };

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = item.grade === 'trap' ? 'skyitem trap' : ((vis.golden || item.grade === 'gold') ? 'skyitem gold' : 'skyitem');
      if (item.id === 'bonus20') btn.className += ' huge';
      btn.setAttribute('data-item', item.id);
      btn.setAttribute('aria-label', item.name);
      btn.style.setProperty('--accent', item.accent);
      btn.style.transform = trans(vis.x, vis.y);

      var bub = document.createElement('div');
      bub.className = 'skyitem-bubble';
      var icoSpan = document.createElement('span');
      icoSpan.className = 'skyitem-ico';
      fillItemGraphic(icoSpan, item);
      bub.appendChild(icoSpan);
      bub.appendChild(mkSpan('skyitem-ring', ''));
      btn.appendChild(bub);

      function onHit(e) {
        if (e) {
          try { if (e.preventDefault) e.preventDefault(); } catch (e1) {}
          try { if (e.stopPropagation) e.stopPropagation(); } catch (e2) {}
        }
        if (vis.dead || vis.picked) return;
        if (onPick && onPick(vis.uid, e)) {
          vis.picked = true;
        }
      }

      if (typeof window !== 'undefined' && window.PointerEvent) {
        btn.addEventListener('pointerdown', onHit, {passive: false});
      } else {
        btn.addEventListener('touchstart', onHit, {passive: false});
        btn.addEventListener('mousedown', onHit, false);
      }
      btn.addEventListener('click', onHit, false);

      vis.el = btn;
      layerEl.appendChild(btn);
      fieldMap[vis.uid] = vis;
      fieldList.push(vis);
      layoutFieldVisuals(state);
      return vis;
    }

    function detachFieldVisual(uid, animCls, removeDelay) {
      var vis = fieldMap[uid];
      if (!vis) return null;
      delete fieldMap[uid];
      vis.dead = true;
      for (var i = fieldList.length - 1; i >= 0; i--) {
        if (fieldList[i] === vis) {
          fieldList.splice(i, 1);
          break;
        }
      }
      var el = vis.el;
      if (el) {
        if (animCls && el.classList) el.classList.add(animCls);
        if (removeDelay > 0) trackTransient(el, removeDelay);
        else removeEl(el);
      }
      return vis;
    }

    function clearField() {
      for (var i = 0; i < fieldList.length; i++) {
        fieldList[i].dead = true;
        removeEl(fieldList[i].el);
      }
      fieldList.length = 0;
      fieldMap = {};
    }

    function findFieldItemNear(clientX, clientY) {
      if (!fieldList.length || !worldEl) return null;
      var wr;
      try { wr = worldEl.getBoundingClientRect(); } catch (e0) { return null; }
      var wx = (clientX - wr.left) / (scale || 1);
      var wy = (clientY - wr.top) / (scale || 1);
      var bestUid = null;
      var bestD2 = 1e9;
      for (var i = 0; i < fieldList.length; i++) {
        var v = fieldList[i];
        if (v.dead || v.picked) continue;
        var dx = wx - (v.x + 34);
        var dy = wy - (v.y + 34);
        var d2 = dx * dx + dy * dy;
        var hitR = v.id === 'bomb' ? 30 : (v.low ? 42 : 58); // 위에서는 넉넉하게, 판 가까이에서는 아이템만. 폭탄은 정확히 눌렀을 때만
        if (v.id === 'bomb') d2 += 900;                      // 아이템과 겹치면 아이템이 먼저다
        if (d2 <= hitR * hitR + (v.id === 'bomb' ? 900 : 0) && d2 < bestD2) {
          bestD2 = d2;
          bestUid = v.uid;
        }
      }
      return bestUid;
    }

    function updateFieldVisuals(state) {
      var field = (state && state.field) ? state.field : [];
      var alive = {};
      var i, entry, vis;
      for (i = 0; i < field.length; i++) {
        entry = field[i];
        alive[entry.uid] = true;
        if (!fieldMap[entry.uid]) createFieldVisual(entry, state);
      }
      for (i = fieldList.length - 1; i >= 0; i--) {
        vis = fieldList[i];
        if (!alive[vis.uid]) {
          detachFieldVisual(vis.uid, null, 0);
        }
      }
      layoutFieldVisuals(state);
    }

    /* ---------- 기후·돌풍·황금시간 입자 & 캔버스 렌더링 (동시 220개, 24ms 초과 시 자동 절반) ---------- */
    function pushAmb(p) {
      pushPart(p, true);
    }

    function spawnAmb(dt, state, nowT) {
      if (!state || state.still) return;
      var climate = state.climate;
      var windDir = state.windDir;
      function rate(r) { return Math.random() < r * dt; }

      if (climate) {
        for (var i = 0; i < climate.length; i++) {
          var c = climate[i];
          if (c === 'wind' && rate(6)) {
            pushAmb({k: 'w', x: windDir > 0 ? -30 : W + 30, y: Math.random() * H, vx: windDir * (280 + Math.random() * 200), vy: 0, life: 1, ttl: 1.3, n: 30 + Math.random() * 40});
          } else if (c === 'snow' && rate(20)) {
            pushAmb({k: 's', x: Math.random() * W, y: -6, vx: (Math.random() - 0.5) * 30, vy: 40 + Math.random() * 50, life: 1, ttl: 12, n: 1.5 + Math.random() * 2.2});
          } else if (c === 'fire' && rate(14)) {
            pushAmb({k: 'e', x: Math.random() < 0.5 ? Math.random() * 14 : W - Math.random() * 14, y: H * (0.4 + Math.random() * 0.6), vx: (Math.random() - 0.5) * 20, vy: -(30 + Math.random() * 60), life: 1, ttl: 1.6, n: 1.5 + Math.random() * 2});
          } else if (c === 'storm' && rate(46)) {
            pushAmb({k: 'r', x: windDir < 0 ? Math.random() * (W + 180) : W - Math.random() * (W + 180), y: -10, vx: windDir * (230 + galeSize * 70), vy: 560 + Math.random() * 200, life: 1, ttl: 3, n: 22});
          } else if (c === 'gravity' && rate(8)) {
            pushAmb({k: 'g', x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 6, vy: -3 - Math.random() * 6, life: 1, ttl: 4, n: 1 + Math.random() * 1.6});
          }
        }
        if (HBCore.hasClimate(climate, 'storm') && Math.random() < dt * 0.25 && canBigFlash(nowT)) {
          flash = 1;
          boltA = 1;
          boltSeed = Math.floor(Math.random() * 9999);
        }
        // 휘둘리는 판 둘레로 바람이 감긴다. 빨라질 때 더 거세다
        if (state.gale && state.fly && lastFly && rate(26 + 60 * Math.max(0, state.gale.boost))) {
          pushAmb({
            k: 'w', x: state.fly.x + state.fly.w * Math.random(),
            y: lastFly.y + camY + BLK_H / 2 + (Math.random() - 0.5) * 90,
            vx: windDir * (240 + Math.random() * 200), vy: (Math.random() - 0.5) * 120, life: 1, ttl: 0.4, n: 18 + Math.random() * 16
          });
        }
      }

      // 큰 연이 일으키는 바람 줄기
      if (state.gust && !state.gust.power && state.gust.phase === 'blow' && rate(24)) {
        var gd = state.gust.dir > 0 ? 1 : -1;
        pushAmb({
          k: 'w',
          x: gd > 0 ? -40 : W + 40,
          y: Math.random() * H * 0.85,
          vx: gd * (420 + Math.random() * 220),
          vy: (Math.random() - 0.5) * 20,
          life: 1,
          ttl: 0.9,
          n: 44 + Math.random() * 44
        });
      }

      // 황금 시간: 금가루 비 + 반짝임
      if (state.golden) {
        if (rate(26)) {
          pushAmb({
            k: 'goldrain',
            x: Math.random() * W,
            y: -6,
            vx: (Math.random() - 0.5) * 28,
            vy: 62 + Math.random() * 58,
            life: 1,
            ttl: 4.5,
            n: 1.8 + Math.random() * 2.2
          });
        }
        if (rate(10)) {
          pushAmb({
            k: 'gold',
            x: Math.random() * W,
            y: H * (0.15 + Math.random() * 0.75),
            vx: (Math.random() - 0.5) * 20,
            vy: -20 - Math.random() * 32,
            life: 1,
            ttl: 1.3,
            n: 1.8 + Math.random() * 2.0
          });
        }
      }
    }

    function tickParts(dt, state, nowT) {
      var i, p, sh, mt, tr, gh;
      var cap = getPartCap();
      while (parts.length + amb.length > cap) {
        if (amb.length > 0) amb.shift();
        else if (parts.length > 0) parts.shift();
        else break;
      }

      // 보너스 노을 알파 & 빛살 회전
      var wantBonusSky = bonusActive || !!(state && state.phase === 'bonus');
      var targetBonusA = wantBonusSky ? 1 : 0;
      if (Math.abs(targetBonusA - bonusSkyAlpha) > 0.002) {
        bonusSkyAlpha += (targetBonusA - bonusSkyAlpha) * (1 - Math.exp(-dt * 5.5));
      } else {
        bonusSkyAlpha = targetBonusA;
      }
      if (bonusSkyAlpha > 0.005 && !isReducedMotion()) {
        bonusRayAngle += dt * 0.28;
      }

      // 양옆 불기둥·태풍은 서서히 나타나고 사라진다(시간이 멈추면 함께 멈춘다)
      var cl = state ? state.climate : null;
      var onSide = !!(state && state.phase !== 'over');
      if (!(state && state.still) && !isReducedMotion()) sideT += dt;
      fireK = clamp(fireK + (onSide && HBCore.hasClimate(cl, 'fire') ? dt : -dt) * 2.4, 0, 1);
      // 다음 태풍이 다른 쪽·다른 크기면 먼저 스러진 뒤 새로 선다
      var gl = state ? state.gale : null;
      if (gl && stormK < 0.05) {
        galeSide = gl.side;
        galeSize = gl.grade;
      }
      var galeOn = onSide && gl && gl.side === galeSide && gl.grade === galeSize;
      stormK = clamp(stormK + (galeOn ? dt : -dt) * 2.4, 0, 1);
      // 돌풍 구름: 예고 때 나와 숨을 들이마시고, 불고 나면 들어간다. 방향이 바뀌면 먼저 들어간 뒤 반대쪽에서 나온다
      var gs = onSide && state.gust && state.gust.power > 0 && state.gust.phase !== 'calm' ? state.gust : null;
      if (gs && gustK < 0.05) gustDir = gs.dir;
      if (gs && gs.dir === gustDir) gustPow = gs.power;
      else gs = null;
      gustK = clamp(gustK + (gs ? dt : -dt) * (gs ? 4.2 : 3.4), 0, 1);
      gustB = gs ? gs.blow / gs.power : Math.max(0, gustB - dt * 5);
      if (boltA > 0) boltA = Math.max(0, boltA - dt * 3.6);

      // 재생블록 위: 초록 기운이 피어오른다
      auraT += dt;
      if (state && state.sp && state.sp.regen && state.blocks.length && !isReducedMotion()) {
        regenTimer += dt;
        if (regenTimer >= 0.05) {
          regenTimer = 0;
          pushPart({
            x: state.topX + Math.random() * state.topW, y: towerTopY(state.floors) + camY, vx: (Math.random() - 0.5) * 16,
            vy: -40 - Math.random() * 40, g: -20, ttl: 0.5, life: 1, s: 5 + Math.random() * 4, rot: 0, vr: 3,
            c: Math.random() < 0.5 ? '#6BE394' : '#D6FFDC', shape: 'star'
          });
        }
      }

      // 황금 시간: 움직이는 판마다 금 꼬리
      if (state && state.golden && state.fly && state.phase === 'fly' && !isReducedMotion()) {
        goldTrailTimer += dt;
        if (goldTrailTimer >= 0.032) {
          goldTrailTimer = 0;
          var gfl = state.fly;
          var gHigh = (typeof gfl.high === 'number' && gfl.high > 1) ? gfl.high : 1;
          var gfy = (gHigh > 1 ? flyYFor(state.floors, gHigh) : flyY(state.floors)) + camY;
          var tailDir = (typeof gfl.dir === 'number' && gfl.dir !== 0) ? (gfl.dir > 0 ? -1 : 1) : -1;
          var tailX = tailDir < 0 ? (gfl.x + 4) : (gfl.x + gfl.w - 4);
          pushPart({
            x: tailX + (Math.random() - 0.5) * 6,
            y: gfy + 4 + Math.random() * (BLK_H - 8),
            vx: tailDir * (24 + Math.random() * 38),
            vy: (Math.random() - 0.5) * 18,
            g: -8,
            ttl: 0.34 + Math.random() * 0.22,
            life: 1,
            s: 3.2 + Math.random() * 3.0,
            rot: Math.random() * 6.28,
            vr: (Math.random() - 0.5) * 8,
            c: Math.random() < 0.45 ? '#FFF8CC' : '#FFD447',
            shape: 'star'
          });
        }
      }

      // 녹는 얼음 물방울 · 불꽃 장작 불티 (판 뒤쪽·아래쪽으로만)
      if (state && state.fly && state.phase === 'fly' && !isReducedMotion()) {
        var ffl = state.fly;
        var ffy = flyYFor(state.floors, (ffl.high > 1) ? ffl.high : 1) + camY;
        if (state.ice && state.ice.melting) {
          iceDripTimer += dt;
          if (iceDripTimer >= 0.07) {
            iceDripTimer = 0;
            var edge = Math.random() < 0.5 ? 2 : ffl.w - 2;
            pushPart({
              x: ffl.x + edge, y: ffy + BLK_H - 2, vx: (Math.random() - 0.5) * 12, vy: 20 + Math.random() * 30, g: 520,
              ttl: 0.4, life: 1, s: 3 + Math.random() * 2.2, rot: 0, vr: 0,
              c: Math.random() < 0.5 ? '#D8F4FF' : '#7CC8F0', shape: 'circle'
            });
          }
        }
        if (hasInv(state, 'combo3')) {
          flameTimer += dt;
          if (flameTimer >= 0.035) {
            flameTimer = 0;
            var fdir = ffl.vx > 0 ? -1 : 1;
            pushPart({
              x: fdir < 0 ? ffl.x + 3 : ffl.x + ffl.w - 3, y: ffy + Math.random() * BLK_H,
              vx: fdir * (30 + Math.random() * 55), vy: -26 - Math.random() * 46, g: -60,
              ttl: 0.3 + Math.random() * 0.2, life: 1, s: 4 + Math.random() * 5, rot: 0, vr: 0,
              c: ['#FFE27A', '#FF9A3C', '#F2582A'][Math.floor(Math.random() * 3)], shape: 'circle'
            });
          }
        }
      }

      // 아이템 날아가는 빛 꼬리 + 도착 시 칸 폭발
      for (i = itemFlyTrails.length - 1; i >= 0; i--) {
        tr = itemFlyTrails[i];
        tr.elapsed += dt;
        var tu = clamp(tr.elapsed / tr.dur, 0, 1);
        var te = 1 - (1 - tu) * (1 - tu);
        var tx = tr.fromX + (tr.toX - tr.fromX) * te;
        var ty = tr.fromY + (tr.toY - tr.fromY) * te - Math.sin(tu * Math.PI) * 18;
        pushPart({
          x: tx + (Math.random() - 0.5) * 6,
          y: ty + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 28,
          vy: (Math.random() - 0.5) * 28,
          g: 0,
          ttl: 0.22 + Math.random() * 0.14,
          life: 1,
          s: 3.2 + Math.random() * 2.4,
          rot: Math.random() * 6.28,
          vr: (Math.random() - 0.5) * 10,
          c: Math.random() < 0.5 ? tr.col : '#FFFCE0',
          shape: 'star'
        });
        if (tu >= 1) {
          spawnSlotBurst(tr.toX, tr.toY, tr.col);
          itemFlyTrails.splice(i, 1);
        }
      }

      // 과학자 청록 잔상 감쇠
      for (i = sciGhosts.length - 1; i >= 0; i--) {
        gh = sciGhosts[i];
        gh.life -= dt * 5.2;
        if (gh.life <= 0) sciGhosts.splice(i, 1);
      }

      for (i = parts.length - 1; i >= 0; i--) {
        p = parts[i];
        if (p.drag) {
          var dr = Math.exp(-p.drag * dt);
          p.vx *= dr;
        }
        p.vy += p.g * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        p.life -= dt / p.ttl;
        if (p.life <= 0) parts.splice(i, 1);
      }
      if (perfRays) {
        perfRays.elapsed += dt;
        if (perfRays.elapsed >= perfRays.dur) perfRays = null;
      }
      for (i = fireworkShells.length - 1; i >= 0; i--) {
        sh = fireworkShells[i];
        sh.elapsed += dt;
        if (sh.elapsed < 0) continue;
        var su = clamp(sh.elapsed / sh.dur, 0, 1);
        var seu = 1 - (1 - su) * (1 - su);
        sh.x = sh.fromX + (sh.toX - sh.fromX) * seu;
        sh.y = sh.fromY + (sh.toY - sh.fromY) * seu;
        if (su >= 1) {
          burstFirework(sh.toX, sh.toY, sh.col, sh.big);
          fireworkShells.splice(i, 1);
        }
      }
      for (i = perfMeteors.length - 1; i >= 0; i--) {
        mt = perfMeteors[i];
        mt.elapsed += dt;
        if (mt.elapsed > 0) {
          mt.x += mt.vx * dt;
          mt.y += mt.vy * dt;
        }
        if (mt.elapsed >= mt.dur) perfMeteors.splice(i, 1);
      }
      spawnAmb(dt, state, nowT);
      for (i = amb.length - 1; i >= 0; i--) {
        p = amb[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt / p.ttl;
        if (p.life <= 0 || p.y > H + 20 || p.x > W + 60 || p.x < -60 || p.y < -20) amb.splice(i, 1);
      }
      if (flash > 0) flash = Math.max(0, flash - dt * 4);
      if (skyBright > 0) skyBright = Math.max(0, skyBright - dt / 0.6);
      if (failDim > 0) failDim = Math.max(0, failDim - dt / 0.32);
    }

    // 자석블록이 듣는 동안: 탑 꼭대기에서 판으로 뻗는 자기장 줄
    function drawMagnet(state) {
      if (!state || !state.sp || !(state.sp.mag > 0) || !state.fly || state.phase !== 'fly') return;
      var y0 = towerTopY(state.floors) + camY;
      var y1 = flyYFor(state.floors, state.fly.high > 1 ? state.fly.high : 1) + camY + BLK_H;
      ctx2d.save();
      ctx2d.lineWidth = 3;
      ctx2d.lineCap = 'round';
      if (ctx2d.setLineDash) ctx2d.setLineDash([9, 8]);
      ctx2d.lineDashOffset = isReducedMotion() ? 0 : auraT * 70;
      for (var i = 0; i < 6; i++) {
        var u = i / 5;
        var tx = state.topX + state.topW * u;
        var fx = state.fly.x + state.fly.w * u;
        ctx2d.strokeStyle = i % 2 ? '#FFFFFF' : '#F0584F';
        ctx2d.globalAlpha = 0.85;
        ctx2d.beginPath();
        ctx2d.moveTo(tx, y0);
        ctx2d.bezierCurveTo(tx, y0 - 22, fx, y1 + 22, fx, y1);
        ctx2d.stroke();
      }
      ctx2d.restore();
    }

    function drawParts(climate, nowT, state) {
      if (!ctx2d) return;
      try {
        var i, p, a;
        ctx2d.clearRect(0, 0, W, H);

        // 보너스 타임 황금 노을 하늘 + 천천히 도는 빛살 (탑·움직이는 판 뒤)
        if (bonusSkyAlpha > 0.005) {
          ctx2d.save();
          ctx2d.globalAlpha = bonusSkyAlpha;
          var bgGrad = ctx2d.createLinearGradient(0, 0, 0, H);
          bgGrad.addColorStop(0, 'rgba(255,148,54,0.44)');
          bgGrad.addColorStop(0.52, 'rgba(255,204,78,0.34)');
          bgGrad.addColorStop(1, 'rgba(244,128,68,0.42)');
          ctx2d.fillStyle = bgGrad;
          ctx2d.fillRect(0, 0, W, H);

          var sunX = W * 0.5;
          var sunY = H * 0.24;
          var beamR = Math.max(W, H) * 0.95;
          var beamCount = 12;
          ctx2d.translate(sunX, sunY);
          ctx2d.rotate(bonusRayAngle);
          for (i = 0; i < beamCount; i++) {
            var ba = (i / beamCount) * Math.PI * 2;
            var bsp = 0.11;
            var brg = ctx2d.createLinearGradient(0, 0, Math.cos(ba) * beamR, Math.sin(ba) * beamR);
            brg.addColorStop(0, 'rgba(255,248,192,0.34)');
            brg.addColorStop(0.55, 'rgba(255,214,96,0.14)');
            brg.addColorStop(1, 'rgba(255,214,96,0)');
            ctx2d.fillStyle = brg;
            ctx2d.beginPath();
            ctx2d.moveTo(0, 0);
            ctx2d.lineTo(Math.cos(ba - bsp) * beamR, Math.sin(ba - bsp) * beamR);
            ctx2d.lineTo(Math.cos(ba + bsp) * beamR, Math.sin(ba + bsp) * beamR);
            ctx2d.closePath();
            ctx2d.fill();
          }
          ctx2d.restore();
        }

        // PERFECT 탑 뒤 부채꼴 빛살 (콤보별 색상 / 10+ 무지개)
        if (perfRays && !isReducedMotion()) {
          var ru = clamp(perfRays.elapsed / perfRays.dur, 0, 1);
          var rAlpha = (ru < 0.2 ? (ru / 0.2) : (1 - (ru - 0.2) / 0.8)) * (perfRays.combo >= 3 ? 0.58 : 0.36);
          var maxLen = (120 + Math.min(perfRays.combo || 1, 10) * 16) * (0.45 + 0.55 * ru);
          var rayCnt = perfRays.combo >= 3 ? 9 : 6;
          var rPal = perfPalette(perfRays.combo);
          ctx2d.save();
          ctx2d.translate(perfRays.cx, perfRays.cy);
          for (i = 0; i < rayCnt; i++) {
            var ang = -Math.PI * 0.92 + (i / (rayCnt - 1)) * (Math.PI * 0.84);
            var spread = 0.055;
            var rayCol = rPal.rainbow ? rPal.cols[i % rPal.cols.length] : rPal.main;
            var rg = ctx2d.createLinearGradient(0, 0, Math.cos(ang) * maxLen, Math.sin(ang) * maxLen);
            rg.addColorStop(0, rPal.hi);
            rg.addColorStop(0.55, rayCol);
            rg.addColorStop(1, 'rgba(255,255,255,0)');
            ctx2d.globalAlpha = rAlpha;
            ctx2d.fillStyle = rg;
            ctx2d.beginPath();
            ctx2d.moveTo(0, 0);
            ctx2d.lineTo(Math.cos(ang - spread) * maxLen, Math.sin(ang - spread) * maxLen);
            ctx2d.lineTo(Math.cos(ang + spread) * maxLen, Math.sin(ang + spread) * maxLen);
            ctx2d.closePath();
            ctx2d.fill();
          }
          ctx2d.restore();
        }

        // 과학자 느려지는 구간 청록 잔상 (움직이는 판 뒤)
        for (i = 0; i < sciGhosts.length; i++) {
          var gh = sciGhosts[i];
          ctx2d.save();
          ctx2d.globalAlpha = clamp(gh.life * 0.34, 0, 0.36);
          ctx2d.fillStyle = '#3AE8EC';
          ctx2d.strokeStyle = '#9CFBFF';
          ctx2d.lineWidth = 2;
          ctx2d.fillRect(gh.x, gh.y, gh.w, BLK_H);
          ctx2d.strokeRect(gh.x + 1, gh.y + 1, Math.max(0, gh.w - 2), BLK_H - 2);
          ctx2d.restore();
        }

        // PERFECT 콤보 10+ 하늘 별똥별
        for (i = 0; i < perfMeteors.length; i++) {
          var mt = perfMeteors[i];
          if (mt.elapsed < 0) continue;
          var mu = clamp(mt.elapsed / mt.dur, 0, 1);
          var ma = mu < 0.15 ? (mu / 0.15) : (1 - (mu - 0.15) / 0.85);
          var mag = Math.sqrt(mt.vx * mt.vx + mt.vy * mt.vy) || 1;
          var tx = mt.x - (mt.vx / mag) * mt.len;
          var ty = mt.y - (mt.vy / mag) * mt.len;
          var mg = ctx2d.createLinearGradient(mt.x, mt.y, tx, ty);
          mg.addColorStop(0, 'rgba(255,252,224,' + ma.toFixed(3) + ')');
          mg.addColorStop(0.4, 'rgba(255,220,96,' + (ma * 0.72).toFixed(3) + ')');
          mg.addColorStop(1, 'rgba(255,220,96,0)');
          ctx2d.save();
          ctx2d.strokeStyle = mg;
          ctx2d.lineWidth = 2.6;
          ctx2d.lineCap = 'round';
          ctx2d.beginPath();
          ctx2d.moveTo(mt.x, mt.y);
          ctx2d.lineTo(tx, ty);
          ctx2d.stroke();
          ctx2d.fillStyle = 'rgba(255,254,236,' + ma.toFixed(3) + ')';
          ctx2d.beginPath();
          ctx2d.arc(mt.x, mt.y, 2.8, 0, Math.PI * 2);
          ctx2d.fill();
          ctx2d.restore();
        }

        // 폭죽 상승 궤적
        for (i = 0; i < fireworkShells.length; i++) {
          var sh = fireworkShells[i];
          if (sh.elapsed < 0) continue;
          ctx2d.save();
          ctx2d.fillStyle = sh.col || '#FFE169';
          ctx2d.beginPath();
          ctx2d.arc(sh.x, sh.y, sh.big ? 3.8 : 3.2, 0, Math.PI * 2);
          ctx2d.fill();
          ctx2d.strokeStyle = 'rgba(255,244,190,0.75)';
          ctx2d.lineWidth = sh.big ? 2.4 : 2;
          ctx2d.beginPath();
          ctx2d.moveTo(sh.x, sh.y);
          ctx2d.lineTo(sh.x, sh.y + 18);
          ctx2d.stroke();
          ctx2d.restore();
        }

        HBSide.storm(ctx2d, W, H, sideT, stormK, galeSide, galeSize);
        if (gustK > 0.01) {
          var gcy = flyYFor(state.floors, 1) + camY + BLK_H / 2;
          HBSide.gust(ctx2d, W, H, sideT, gustDir, gustK, gustB, gustPow, gcy);
          if (state.fly && gustB > 0.02) HBSide.windMark(ctx2d, state.fly.x + state.fly.w / 2, gcy - 34, sideT, gustDir, state.fly.vx * gustDir > 0, gustB);
        }
        HBSide.flames(ctx2d, W, H, sideT, fireK);
        if (boltA > 0 && stormK > 0.3) HBSide.bolt(ctx2d, W, H, boltSeed, boltA, galeSide);
        drawMagnet(state);
        for (i = 0; i < amb.length; i++) {
          p = amb[i];
          a = Math.min(1, p.life * 2);
          ctx2d.globalAlpha = a;
          if (p.k === 'w') {
            ctx2d.strokeStyle = 'rgba(255,255,255,0.72)';
            ctx2d.lineWidth = 1.6;
            ctx2d.beginPath();
            ctx2d.moveTo(p.x, p.y);
            ctx2d.lineTo(p.x - (p.vx < 0 ? -p.n : p.n), p.y);
            ctx2d.stroke();
          } else if (p.k === 'r') {
            ctx2d.strokeStyle = 'rgba(170,195,230,0.6)';
            ctx2d.lineWidth = 1.2;
            ctx2d.beginPath();
            ctx2d.moveTo(p.x, p.y);
            ctx2d.lineTo(p.x + p.n * 0.36, p.y - p.n);
            ctx2d.stroke();
          } else if (p.k === 'gold' || p.k === 'goldrain') {
            ctx2d.fillStyle = p.k === 'goldrain' ? 'rgba(255,234,118,0.92)' : 'rgba(255,224,96,0.92)';
            ctx2d.beginPath();
            ctx2d.arc(p.x, p.y, p.n, 0, Math.PI * 2);
            ctx2d.fill();
          } else {
            ctx2d.fillStyle = p.k === 's' ? 'rgba(255,255,255,0.9)' : (p.k === 'e' ? 'rgba(255,130,50,0.9)' : 'rgba(255,250,215,0.85)');
            ctx2d.beginPath();
            ctx2d.arc(p.x, p.y, p.n, 0, Math.PI * 2);
            ctx2d.fill();
          }
        }
        for (i = 0; i < parts.length; i++) {
          p = parts[i];
          a = p.life > 1 ? 1 : (p.life < 0 ? 0 : p.life);
          ctx2d.save();
          ctx2d.globalAlpha = a;
          ctx2d.translate(p.x, p.y);
          ctx2d.rotate(p.rot);
          ctx2d.fillStyle = p.c;
          if (p.shape === 'confetti') {
            var cw = p.s * 1.45 * (0.4 + 0.6 * Math.abs(Math.cos(p.rot * 2)));
            var ch = p.s * 0.72;
            ctx2d.fillRect(-cw / 2, -ch / 2, cw, ch);
          } else if (p.shape === 'wood') {
            ctx2d.fillRect(-p.s * 0.85, -p.s * 0.34, p.s * 1.7, p.s * 0.68);
          } else if (p.shape === 'star') {
            var sr = p.s * 0.62;
            var ir = sr * 0.34;
            ctx2d.beginPath();
            ctx2d.moveTo(0, -sr);
            ctx2d.lineTo(ir, -ir);
            ctx2d.lineTo(sr, 0);
            ctx2d.lineTo(ir, ir);
            ctx2d.lineTo(0, sr);
            ctx2d.lineTo(-ir, ir);
            ctx2d.lineTo(-sr, 0);
            ctx2d.lineTo(-ir, -ir);
            ctx2d.closePath();
            ctx2d.fill();
          } else if (p.shape === 'square' || p.sq) {
            ctx2d.fillRect(-p.s / 2, -p.s / 2, p.s, p.s);
          } else {
            ctx2d.beginPath();
            ctx2d.arc(0, 0, p.s / 2, 0, Math.PI * 2);
            ctx2d.fill();
          }
          ctx2d.restore();
        }
        ctx2d.globalAlpha = 1;
        if (skyBright > 0 && !isReducedMotion()) {
          ctx2d.fillStyle = 'rgba(255,250,224,' + (skyBright * 0.32).toFixed(3) + ')';
          ctx2d.fillRect(0, 0, W, H);
        }
        if (flash > 0 && !isReducedMotion()) {
          ctx2d.fillStyle = 'rgba(255,255,255,' + (flash * 0.35).toFixed(3) + ')';
          ctx2d.fillRect(0, 0, W, H);
        }
        hazFx.draw(ctx2d, state);
        if (failDim > 0 && !isReducedMotion()) {
          ctx2d.fillStyle = 'rgba(16,12,20,' + (failDim * 0.36).toFixed(3) + ')';
          ctx2d.fillRect(0, 0, W, H);
        }
      } catch (e) {}
    }

    function setBestFloor(n) {
      bestFloor = (typeof n === 'number' && n >= 5) ? Math.floor(n) : 0;
      bestPassed = false;
      bestShownFloor = -1;
    }

    function markBestPassed() {
      bestPassed = true;
      var tNow = Date.now();
      lastRecordFwAt = tNow;
      if (bestLineEl && bestLineEl.classList) {
        bestLineEl.classList.add('passed');
        bestLineEl.classList.add('flutter');
      }
      triggerFireworks(5, true);
      spawnConfetti(W * 0.5, H * 0.28, 28);
    }

    /* ---------- 공개 메서드 ---------- */
    function setStage(def) {
      stageDef = def || null;
      if (worldBgEl) {
        var bgName = stageDef ? (stageDef.world === 2 ? 'bg_w2_windhill.png' : 'bg_w1_alley.png') : null;
        var u = bgName ? artUrl(bgName) : null;
        if (u) {
          worldBgEl.style.backgroundImage = 'url("' + u + '")';
          worldBgEl.classList.add('on');
        } else {
          worldBgEl.style.backgroundImage = '';
          worldBgEl.classList.remove('on');
        }
      }
    }

    function measure(state) {
      var r = null;
      try { if (stageEl) r = stageEl.getBoundingClientRect(); } catch (e0) { r = null; }
      var stageW = Math.max(240, (r && r.width) || (typeof window !== 'undefined' && window.innerWidth) || WORLD_W);
      var stageH = Math.max(320, (r && r.height) || (typeof window !== 'undefined' && window.innerHeight) || 700);
      scale = stageW / WORLD_W;
      W = WORLD_W;
      H = stageH / scale;
      baseBottom = H - 44;

      try { DPR = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1); } catch (e1) { DPR = 1; }
      var fxScale = DPR * scale;

      if (worldEl) {
        worldEl.style.width = WORLD_W + 'px';
        worldEl.style.height = H.toFixed(2) + 'px';
        worldEl.style.transform = 'scale(' + scale.toFixed(6) + ')';
      }
      if (canvasEl) {
        canvasEl.width = Math.max(1, Math.round(W * fxScale));
        canvasEl.height = Math.max(1, Math.round(H * fxScale));
        canvasEl.style.width = W + 'px';
        canvasEl.style.height = H.toFixed(2) + 'px';
        if (ctx2d && ctx2d.setTransform) ctx2d.setTransform(fxScale, 0, 0, fxScale, 0, 0);
      }

      if (baseEl) {
        baseEl.style.width = C.BASE_W + 'px';
        baseEl.style.height = BASE_H + 'px';
        baseEl.style.transform = trans((W - C.BASE_W) / 2, baseBottom - BASE_H);
      }


      if (state) {
        camTarget = camForState(state);
        if (activeHighRatio(state) > 1 && camY < camTarget) {
          camY = camTarget;
        }
        syncHighCue(state);
        if (state.cat) {
          snapLadder(state);
          ladderMode = 'active';
        }
        catJump = null;
        if (state.cannon) {
          var cSideM = (typeof state.cannon.side === 'number' && state.cannon.side !== 0) ? (state.cannon.side > 0 ? 1 : -1) : (cannonActiveSide || 1);
          var cPlatM = towerTopY(state.floors);
          for (var cm = 0; cm < cannonSlots.length; cm++) {
            if (cannonSlots[cm].side === cSideM && cannonSlots[cm].mode === 'active') {
              cannonSlots[cm].y = cPlatM;
              cannonSlots[cm].anim = null;
            }
          }
        }
        syncBlocks(state);
        syncBestLine(state);
        syncPlan(state);
        syncWidthRuler(state);
        syncCat(state, 0);
        syncCannon(state, 0, 0);
        syncFog(state);
        syncGust(state, 0);
        syncBird(state, 0, 0);
        syncScientist(state, 0, 0, true);
        syncFly(state);
        syncGuide(state);
        layoutFieldVisuals(state);
      }
    }

    function reset(state) {
      runToken += 1;
      var i;
      for (i = 0; i < blockEls.length; i++) {
        if (blockEls[i]) removeEl(blockEls[i].el);
      }
      blockEls.length = 0;
      goldRimMap = {};
      bonusColorMap = {};
      for (i = 0; i < transientEls.length; i++) removeEl(transientEls[i]);
      transientEls.length = 0;

      clearField();
      hazFx.reset();
      parts.length = 0;
      amb.length = 0;
      perfRays = null;
      perfMeteors.length = 0;
      fireworkShells.length = 0;
      itemFlyTrails.length = 0;
      sciGhosts.length = 0;
      flashTimes.length = 0;
      flash = 0;
      skyBright = 0;
      failDim = 0;
      goldTrailTimer = 0;
      sciGhostTimer = 0;
      lastZoneClearTick = -1;
      lastRecordFwAt = -9999;
      lastFrameT = 0;
      recentFrameMs = 16;
      partThrottleFlip = false;

      bonusActive = false;
      bonusSkyAlpha = 0;
      bonusRayAngle = 0;
      bonusTotal = 10;
      bonusCount = 0;
      bonusPoints = 0;
      hideBonusBanner();
      if (bonusCountEl) bonusCountEl.style.display = 'none';

      pendingFall = null;
      birdAnim.mode = 'hidden';
      birdAnim.startTick = 0;
      birdAnim.ratio = 1;
      birdAnim.exitElapsed = 0;
      birdAnim.flapT = 0;
      birdAnim.flapDown = false;
      if (birdEl) {
        birdEl.style.display = 'none';
        birdEl.style.opacity = '1';
      }
      if (fallEl) fallEl.style.display = 'none';

      sciMode = 'hidden';
      sciSide = 1;
      sciAnim = null;
      sciBubbleUntil = 0;
      sciShownOnce = false;
      sciLeftShown = -1;
      sciOnPrev = false;
      if (sciEl) {
        sciEl.style.display = 'none';
        sciEl.style.opacity = '1';
      }
      if (sciZoneEl) sciZoneEl.style.display = 'none';
      if (sciBubbleEl) sciBubbleEl.className = 'sci-bubble';
      if (layerEl && layerEl.classList) layerEl.classList.remove('behind-stack');

      camY = 0;
      camTarget = 0;
      zoom = 1;
      zoomTarget = 1;
      zoomUntil = 0;
      shakeLeft = 0;
      sx = 0;
      sy = 0;
      lastFly = null;
      flyBand = -1;
      flyPts = -1;
      flyPtsFloor = -1;
      burning = null;
      burnEl.style.display = 'none';
      flyShownW = -1;
      catMood = 'sit';
      catMoodUntil = 0;
      catShownArt = '';
      gustKind = '';
      ladderFloors = -1;
      ladderAnim = null;
      ladderMode = 'hidden';
      exitCat = null;
      catJump = null;
      kiteState = 'hidden';
      kiteT = 0;
      cannonActiveSide = 0;
      cannonBallAnim = null;
      fireK = 0;
      stormK = 0;
      gustK = 0;
      gustB = 0;
      boltA = 0;
      pullFrom = null;
      flyMarkId = '';
      flyMarkEl.style.display = 'none';
      kiteBubbleEl.className = 'kite-bubble';
      bestPassed = false;

      for (i = 0; i < cannonSlots.length; i++) {
        cannonSlots[i].mode = 'hidden';
        cannonSlots[i].y = 0;
        cannonSlots[i].anim = null;
        cannonSlots[i].recoilUntil = 0;
        if (cannonSlots[i].ladder && cannonSlots[i].ladder.el) cannonSlots[i].ladder.el.style.display = 'none';
        if (cannonSlots[i].el) cannonSlots[i].el.style.display = 'none';
      }

      if (aimEl) {
        aimEl.className = 'aim';
        aimEl.__near = false;
        aimEl.style.opacity = '0';
      }
      if (baseEl) baseEl.style.display = '';
      if (gustStripesEl) gustStripesEl.className = 'gust-stripes';
      if (bigKiteEl) bigKiteEl.style.display = 'none';
      if (cannonAimEl) cannonAimEl.style.display = 'none';
      if (cannonBallEl) cannonBallEl.style.display = 'none';
      if (nextZoneCueEl && nextZoneCueEl.classList) nextZoneCueEl.classList.remove('high-hide');
      if (appEl) {
        appEl.classList.remove('golden-burst');
        appEl.classList.remove('perf-edge-gold');
        appEl.classList.remove('perf-edge-rainbow');
        appEl.classList.remove('zone-edge');
        appEl.classList.remove('bonus-mode');
        appEl.classList.remove('time-still');
      }
      glueNext = false;
      goblinEl.style.display = 'none';
      if (fogBandEl) {
        fogBandEl.style.transition = 'none';
        fogBandEl.className = 'fog-band';
        fogCoreEl.style.opacity = '0';
        if (fogBandEl.offsetWidth === 0) { /* reflow */ }
        fogBandEl.style.transition = '';
      }

      if (state) {
        camTarget = camForState(state);
        if (activeHighRatio(state) > 1 && camY < camTarget) {
          camY = camTarget;
        }
        syncHighCue(state);
        fogLastY = fogY(state.floors);
        syncBlocks(state);
        syncBestLine(state);
        syncPlan(state);
        syncWidthRuler(state);
        syncCat(state, 0);
        syncCannon(state, 0, 0);
        syncFog(state);
        syncGust(state, 0);
        syncBird(state, 0, 0);
        syncScientist(state, 0, 0, true);
        syncFly(state);
        syncGuide(state);
      }
    }

    function applyLandEffects(ev, state, nowT) {
      var idx = ev.floor - 1;
      var y = topY(idx);
      if (ev.perfect && ev.combo >= 5) {
        goldRimMap[idx] = true;
      }
      if (blockEls[idx]) removeEl(blockEls[idx].el);
      blockEls[idx] = makeBlockEl(ev.x, y, ev.w, ev.band, true, idx, null, '', ev.sp, ev.pts, ev.burn);
      if (burning && burning.idx < 0) burning.idx = idx;
      if (galeLean && !isReducedMotion()) {
        // 기울어 있던 판이 반듯해지며 내려앉는다
        blockEls[idx].el.style.setProperty('--ln', galeLean.toFixed(1) + 'deg');
        blockEls[idx].el.classList.add('unlean');
        galeLean = 0;
      }
      if (ev.mult > 1) {
        popNum(clamp(ev.x + ev.w / 2, 60, W - 60), Math.max(96, y - 128), '높이 점수 ×' + ev.mult + '!', 'good big');
        spawnConfetti(ev.x + ev.w / 2, y + camY - 20, 20);
      }
      if (ev.lost > 0 && ev.cut) popNum(ev.cut.x + ev.cut.w / 2, y - 16, '-' + ptsText(ev.lost), 'loss');
      if (ev.pulled && pullFrom !== null && !isReducedMotion()) {
        // 자석이 끌어오는 모습: 놓은 자리에서 정위치로 미끄러진다
        blockEls[idx].el.style.transform = trans(pullFrom, y);
        if (blockEls[idx].el.offsetWidth === 0) { /* reflow */ }
        blockEls[idx].el.style.transition = 'transform .16s cubic-bezier(.3,0,.2,1.2)';
        blockEls[idx].el.style.transform = trans(ev.x, y);
      }
      pullFrom = null;
      if (ev.sp) {
        spawnPoof(ev.x + ev.w / 2, y + BLK_H / 2 + camY, [SP_PAL[ev.sp].a, SP_PAL[ev.sp].b, '#FFFFFF']);
      }

      if (!ev.perfect) {
        setShake(ev.high > 1 ? 4.0 : 3.6, 0.13);
      }
      if (ev.cut) spawnCut(ev.cut, y, ev.band);
      var cx = ev.x + ev.w / 2;
      lastLandCx = cx;
      lastLandY = y;

      spawnDust(cx, y + BLK_H + camY, ev.w, ev.band);
      nudgeBelow(idx);
      if (glueNext) {
        glueNext = false;
        spawnPoof(ev.x + 4, y + BLK_H + camY, ['#FFFDF0', '#F6E3A8', '#D9F0B8']);
        spawnPoof(ev.x + ev.w - 4, y + BLK_H + camY, ['#FFFDF0', '#F6E3A8', '#D9F0B8']);
      }
      camTarget = camForState(state);

      if (ev.perfect) {
        var pal = perfPalette(ev.combo);
        // 1) 양 끝 빛줄기 + 두 겹 충격파 (움직이는 판보다 뒤)
        spawnPerfBeamsAndWave(ev.x, ev.w, y, ev.combo);
        // 2) 양옆 불꽃 분수 + 떠오르는 별가루 (콤보별 색상)
        spawnPerfGoldSides(ev.x, ev.w, y + camY, ev.combo);
        // 3) 탑을 타고 내려가는 빛의 물결 (위에서 아래로 최대 8개 판, 40ms 간격)
        if (!isReducedMotion()) {
          var tkP = runToken;
          var maxWave = Math.min(8, idx + 1);
          for (var wi = 0; wi < maxWave; wi++) {
            (function (targetIdx, delayMs, waveCol) {
              setTimeout(function () {
                if (tkP !== runToken) return;
                var bEntry = blockEls[targetIdx];
                if (!bEntry || !bEntry.el || !bEntry.el.classList) return;
                var bEl = bEntry.el;
                bEl.style.setProperty('--perf-col', waveCol);
                bEl.classList.remove('perf-glow');
                if (bEl.offsetWidth === 0) { /* reflow */ }
                bEl.classList.add('perf-glow');
                setTimeout(function () {
                  try { if (bEl && bEl.classList) bEl.classList.remove('perf-glow'); } catch (eG) {}
                }, 280);
              }, delayMs);
            })(idx - wi, wi * 40, pal.rainbow ? pal.cols[wi % pal.cols.length] : pal.main);
          }
        }
        // 4) 화면 흔들림 4 이하
        setShake(Math.min(4, 2.5 + Math.min(ev.combo || 1, 7) * 0.2), 0.16);
        if (!isReducedMotion()) {
          zoomTarget = 1.012 + Math.min(ev.combo || 1, 5) * 0.006;
          zoomUntil = nowT + 170;
        }
        // 5) 배경 빛살 (모든 PERFECT, 콤보에 따라 색·크기 강화)
        perfRays = {cx: cx, cy: y + BLK_H / 2 + camY, elapsed: 0, dur: ev.combo >= 3 ? 0.52 : 0.36, combo: ev.combo || 1};
        // 6) 콤보 3+: 양옆 폭죽 1발씩 / 콤보 5+: 양옆 폭죽 2발씩 + 색종이
        if (ev.combo >= 5) {
          triggerFireworks(4, false);
          spawnConfetti(cx, y + camY - 24, 22);
        } else if (ev.combo >= 3) {
          triggerFireworks(2, false);
        }
        if (ev.combo >= 5 && ev.combo < 10) flashEdge('perf-edge-gold', 600, nowT);
        // 7) 콤보 10+: 화면 가장자리 무지개 빛 + 별똥별 3개 + 하늘 전체 0.6초 밝아짐 (광과민 제한 준수)
        if (ev.combo >= 10) {
          if (canBigFlash(nowT)) {
            skyBright = 1;
            if (appEl) {
              appEl.classList.remove('perf-edge-rainbow');
              if (appEl.offsetWidth === 0) { /* reflow */ }
              appEl.classList.add('perf-edge-rainbow');
              var tkE = runToken;
              setTimeout(function () {
                if (tkE === runToken && appEl) appEl.classList.remove('perf-edge-rainbow');
              }, 600);
            }
          }
          spawnPerfMeteors();
        }
        if (state.cat && !state.cat.boss) {
          catMood = 'cheer';
          catMoodUntil = nowT + 650;
        }
      }
      syncBestLine(state);
      syncPlan(state);
      syncWidthRuler(state);
      syncCat(state, nowT);
    }

    function syncPendingFall(state, nowT) {
      if (!pendingFall || !state) return;
      var pf = pendingFall;
      var span = Math.max(1, pf.endTick - pf.startTick);
      var elapsed = (state.tick || 0) - pf.startTick;
      var u = clamp(elapsed / span, 0, 1);
      var curY = pf.startY + (pf.endY - pf.startY) * (u * u);
      setFallBlockVisual(pf.startX, curY, pf.w, pf.band, pf.ev.sp, pf.ev.pts);
      if ((state.tick || 0) >= pf.endTick) {
        fallEl.style.display = 'none';
        pendingFall = null;
        applyLandEffects(pf.ev, state, nowT);
      }
    }

    function onEvent(ev, state, nowT) {
      if (!ev || !state) return;
      var t = ev.type;
      var idx, y, cy, blk;

      if (hazFx.onEvent(ev, state, nowT)) return;
      if (t === 'launch') {
        if (pendingFall) {
          var pfFlush = pendingFall;
          pendingFall = null;
          fallEl.style.display = 'none';
          applyLandEffects(pfFlush.ev, state, nowT);
        }
        camTarget = camForState(state);
        if (state.fly && state.fly.high > 1 && camY < camTarget) {
          camY = camTarget;
        }
        syncHighCue(state);
        syncBestLine(state);
        syncPlan(state);
        syncWidthRuler(state);
        syncCat(state, nowT);
        syncCannon(state, 0, nowT);
        syncFog(state);
        syncGust(state, 0);
        syncBird(state, 0, nowT);
        syncScientist(state, 0, nowT, false);
        syncFly(state);
        syncGuide(state);
      } else if (t === 'bonusStart') {
        bonusActive = true;
        bonusTotal = (typeof ev.total === 'number' && ev.total > 0) ? ev.total : 10;
        bonusCount = 0;
        bonusPoints = 0;
        if (appEl) appEl.classList.add('bonus-mode');
        if (bonusCountEl) bonusCountEl.style.display = 'none';
        showBonusBanner('BONUS TIME!', bonusReasonText(ev.reason, state.floors, ev.total), 520);
        spawnGold(W / 2, H * 0.28);
        syncFly(state);
        syncCat(state, nowT);
        syncCannon(state, 0, nowT);
        syncFog(state);
        syncGust(state, 0);
        syncBird(state, 0, nowT);
      } else if (t === 'bonusLand') {
        bonusActive = true;
        if (appEl) appEl.classList.add('bonus-mode');
        var bn = (typeof ev.n === 'number' && ev.n > 0) ? ev.n : (bonusCount + 1);
        if (bn === 1) hideBonusBanner();
        bonusCount = bn;
        bonusPoints += (ev.add || 0);
        idx = (ev.floor || state.floors) - 1;
        y = topY(idx);
        var bPal = BONUS_PAL[(bn - 1) % BONUS_PAL.length];
        bonusColorMap[idx] = bPal;
        if (blockEls[idx]) removeEl(blockEls[idx].el);
        blockEls[idx] = makeBlockEl(ev.x, y, ev.w, palIdx(idx), false, idx, bPal, 'bonus-drop', null, ev.add);
        lastLandCx = ev.x + ev.w / 2;
        lastLandY = y;
        spawnBonusLandFx(ev.x, ev.w, y, bn);
        if (bonusCountEl) {
          var side = (ev.x + ev.w / 2) <= W / 2 ? 1 : -1;
          var cntX = side > 0 ? Math.min(W - 46, ev.x + ev.w + 8) : Math.max(8, ev.x - 42);
          bonusCountEl.textContent = String(bn);
          bonusCountEl.style.display = '';
          bonusCountEl.style.setProperty('--bc-pos', trans(cntX, y - 8));
          bonusCountEl.style.setProperty('--bc-col', bPal.a);
          bonusCountEl.className = (bn % 2 === 0) ? 'bonus-counter pop-a' : 'bonus-counter pop-b';
        }
        camTarget = camForState(state);
        if (bn >= bonusTotal) {
          triggerFireworks(6, true);
          spawnConfetti(W * 0.5, H * 0.26, 36);
        }
        syncBestLine(state);
        syncPlan(state);
        syncWidthRuler(state);
        syncCat(state, nowT);
        syncCannon(state, 0, nowT);
      } else if (t === 'bonusEnd') {
        bonusActive = false;
        if (appEl) appEl.classList.remove('bonus-mode');
        if (bonusCountEl) bonusCountEl.style.display = 'none';
        var doneFloors = (typeof ev.floors === 'number' && ev.floors > 0) ? ev.floors : (bonusCount || bonusTotal || 10);
        var donePts = (typeof ev.points === 'number') ? ev.points : bonusPoints;
        showBonusBanner('+' + doneFloors + '층!', '+' + donePts + '점', 450, '준비!', 400);
        camTarget = camForState(state);
        syncBestLine(state);
      } else if (t === 'birdCarry') {
        birdAnim.mode = 'carry';
        birdAnim.startTick = state.tick || 0;
        birdAnim.ratio = (typeof ev.ratio === 'number' && ev.ratio > 1) ? ev.ratio : ((state.bird && state.bird.ratio > 1) ? state.bird.ratio : 8);
        birdAnim.side = ((state.floors || 0) % 2 === 0) ? -1 : 1;
        birdAnim.flapT = 0;
        birdAnim.flapDown = false;
        camTarget = camForState(state);
        syncHighCue(state);
        syncBird(state, 0, nowT);
        syncFly(state);
      } else if (t === 'sciIn') {
        sciShownOnce = true;
        sciBubbleUntil = (nowT || 0) + 1000;
        syncScientist(state, 0, nowT, false);
      } else if (t === 'sciTurn') {
        syncScientist(state, 0, nowT, false);
      } else if (t === 'sciOut') {
        sciBubbleUntil = 0;
        syncScientist(state, 0, nowT, false);
      } else if (t === 'zone' || t === 'stageHazard') {
        gustKind = hasHazard(ev.hazards, 'kite') ? 'kite' : '';
        syncPlan(state);
        syncCat(state, nowT);
        syncCannon(state, 0, nowT);
        syncFog(state);
        syncGust(state, 0);
      } else if (t === 'zoneClear') {
        if (lastZoneClearTick !== state.tick) {
          lastZoneClearTick = state.tick;
          spawnConfettiCannons(state);
          triggerFireworks(3, false);
          flashEdge('zone-edge', 700, nowT);
        }
      } else if (t === 'iceMelt') {
        if (state.fly) spawnPoof(state.fly.x + state.fly.w / 2, flyY(state.floors) + camY + BLK_H, ['#FFFFFF', '#CDEFFF', '#8FD2F4']);
      } else if (t === 'goblinSwap') {
        cy = flyY(state.floors) + camY + BLK_H / 2;
        spawnPoof(ev.from + ev.w / 2, cy, ['#C9A6F5', '#8D62D6', '#F4E8FF']);
        spawnPoof(ev.to + ev.w / 2, cy, ['#C9A6F5', '#FFE27A', '#F4E8FF']);
        goblinEl.style.display = 'none';
        // 남겨 두면 판이 새로 나올 때마다 다시 재생되므로 끝나면 지운다
        if (!isReducedMotion()) {
          flyBodyEl.style.animation = 'goblinPop .2s ease-out';
          setTimeout(function () { flyBodyEl.style.animation = ''; }, 210);
        }
      } else if (t === 'stillOn') {
        setAppFlag('time-still', true);
        spawnPoof(W / 2, H * 0.2, ['#D7ECFF', '#8FC0F0', '#FFFFFF']);
        syncFog(state);
        syncCannon(state, 0, nowT);
        syncPlan(state);
      } else if (t === 'stillOff') {
        setAppFlag('time-still', false);
        syncPlan(state);
      } else if (t === 'itemUse') {
        if (ev.id === 'glue') glueNext = true;
        if (ev.id === 'shield' && ev.saved && state.fly) {
          spawnShieldSpark(state.fly.x, state.fly.w, flyY(state.floors), ['#E4F8FF', '#6FD0FF', '#2FA8E8']);
        }
      } else if (t === 'continue') {
        failDim = 0;
        catMood = 'cheer';
        catMoodUntil = nowT + 1200;
        idx = state.blocks.length - 1;
        blk = idx >= 0 ? state.blocks[idx] : null;
        if (blk) {
          animateTopBlockResize(blk, idx, 0.45, 'refill-glow', null, state.tick);
          spawnRefillFx(blk.x, blk.w, topY(idx), 40);
        }
        triggerFireworks(4, true);
        flashEdge('perf-edge-gold', 600, nowT);
        syncPlan(state);
      } else if (t === 'rest') {
        if (state.blocks && state.blocks.length > 0) {
          idx = state.blocks.length - 1;
          blk = state.blocks[idx];
          animateTopBlockResize(blk, idx, 0.30, 'rest-glow', null, state.tick);
          if ((ev.gain || 0) > 0 && blk) {
            spawnWidenBeams(blk.x, blk.w, topY(idx));
          }
        }
        if (!stageDef && lastZoneClearTick !== state.tick) {
          lastZoneClearTick = state.tick;
          spawnConfettiCannons(state);
        }
        syncPlan(state);
        syncWidthRuler(state);
      } else if (t === 'refill') {
        if (state.blocks && state.blocks.length > 0) {
          idx = state.blocks.length - 1;
          blk = state.blocks[idx];
          if (blk) {
            var rFrom = (typeof ev.from === 'number' && ev.from > 0) ? ev.from : blk.w;
            var rGain = (typeof ev.gain === 'number' && ev.gain > 0) ? ev.gain : 0;
            animateTopBlockResize(blk, idx, 0.45, 'refill-glow', rFrom, state.tick);
            spawnRefillFx(blk.x, blk.w, topY(idx), rGain);
          }
        }
        syncPlan(state);
        syncWidthRuler(state);
      } else if (t === 'fogWarn' || t === 'fogOn' || t === 'fogOff') {
        syncFog(state);
      } else if (t === 'cannonAim' || t === 'cannonIn' || t === 'cannonOut') {
        syncCannon(state, 0, nowT);
      } else if (t === 'cannonShot') {
        var sDir = (ev.side > 0) ? 1 : -1;
        var shotSlot = sDir < 0 ? cannonSlotL : cannonSlotR;
        shotSlot.recoilUntil = nowT + 300;
        setShake(2.6, 0.12);
        cannonAimEl.style.display = 'none';
        var shotPlatY = (shotSlot.mode === 'enter' || shotSlot.mode === 'active')
          ? shotSlot.y
          : towerTopY(state.floors);
        var muzzle = cannonMuzzle(sDir, shotPlatY);
        var muzzleX = muzzle.x;
        var muzzleY = muzzle.y;
        if (stackEl && !isReducedMotion()) {
          var mf = document.createElement('div');
          mf.className = sDir > 0 ? 'cannon-muzzle-flash flip' : 'cannon-muzzle-flash';
          mf.style.left = muzzleX.toFixed(2) + 'px';
          mf.style.top = muzzleY.toFixed(2) + 'px';
          stackEl.appendChild(mf);
          trackTransient(mf, 280);
        }
        spawnCannonSmoke(muzzleX, muzzleY + camY, sDir < 0 ? 1 : -1);
        var ballHalf = (hasCannonBallArt ? CANNON_BALL_SIZE : CANNON_BALL_FB_SIZE) / 2;
        var targetEdgeCx = sDir < 0 ? (state.topX + ballHalf) : (state.topX + state.topW - ballHalf);
        var targetCy = towerTopY(state.floors) + BLK_H / 2;
        cannonBallAnim = {
          fromX: muzzleX,
          fromY: muzzleY,
          arc: 14,
          toX: targetEdgeCx,
          toY: targetCy,
          elapsed: 0,
          dur: 0.15
        };
        syncCannon(state, 0, nowT);
      } else if (t === 'cannonHit') {
        cannonBallAnim = null;
        cannonBallEl.style.display = 'none';
        cannonAimEl.style.display = 'none';
        idx = state.blocks.length - 1;
        blk = idx >= 0 ? state.blocks[idx] : null;
        y = idx >= 0 ? topY(idx) : lastLandY;
        var hitSide = (ev.side > 0) ? 1 : -1;
        var cutX = (typeof ev.cutX === 'number') ? ev.cutX : (blk ? (hitSide < 0 ? blk.x - (ev.cutW || 16) : blk.x + blk.w) : W / 2);
        var cutW = (typeof ev.cutW === 'number' && ev.cutW > 0) ? ev.cutW : 16;
        spawnCannonShatter(cutX, cutW, y, blk ? blk.band : 0, hitSide);
        spawnBoom(hitSide < 0 ? cutX + cutW : cutX, y, !!ev.big);
        popNum(cutX + cutW / 2 + hitSide * 30, y - 8, '−' + Math.round((ev.ratio || 0) * 100) + '%', ev.big ? 'bad big' : 'bad');
        if (ev.big) flashEdge('hit-edge', 420, nowT);
        setShake(ev.big ? 7 : 4.6, ev.big ? 0.26 : 0.18);
        if (blk && blockEls[idx] && blockEls[idx].el) {
          var hitEntry = blockEls[idx];
          hitEntry.transTk += 1;
          hitEntry.el.style.transition = '';
          hitEntry.x = blk.x;
          hitEntry.w = blk.w;
          hitEntry.el.style.width = blk.w.toFixed(2) + 'px';
          hitEntry.el.style.transform = trans(blk.x, y);
          if (!isReducedMotion() && hitEntry.el.classList) {
            hitEntry.el.classList.remove('cannon-hit-shake');
            if (hitEntry.el.offsetWidth === 0) { /* reflow */ }
            hitEntry.el.classList.add('cannon-hit-shake');
            (function (elRef) {
              setTimeout(function () {
                try { if (elRef && elRef.classList) elRef.classList.remove('cannon-hit-shake'); } catch (eC) {}
              }, 240);
            })(hitEntry.el);
          }
        }
        syncPlan(state);
        syncWidthRuler(state);
        syncCannon(state, 0, nowT);
      } else if (t === 'cannonBlock') {
        // 튕겨 나간 포탄은 온 쪽으로 되돌아간다
        var bSide = ev.side > 0 ? 1 : -1;
        var bEdge = bSide < 0 ? ev.x : ev.x + ev.w;
        y = topY(Math.max(0, state.blocks.length - 1));
        cannonBallAnim = {fromX: bEdge, fromY: y + BLK_H / 2, toX: bEdge + bSide * 120, toY: y + 130, arc: 74, elapsed: 0, dur: 0.5};
        spawnShieldSpark(ev.x, ev.w, y, ev.by === 'golden' ? ['#FFF6C4', '#FFD447'] : (ev.by === 'steel' ? ['#FFFFFF', '#FFD86B', '#B8C6D4'] : ['#E4F8FF', '#6FD0FF', '#2FA8E8']));
        popNum(bEdge + bSide * 26, y - 8, '팅!', 'good');
        setShake(2.4, 0.1);
        syncCannon(state, 0, nowT);
      } else if (t === 'special') {
        syncFly(state);
        if (state.fly && SP_PAL[ev.id]) {
          var spFy = flyYFor(state.floors, state.fly.high > 1 ? state.fly.high : 1) + camY + BLK_H / 2;
          spawnPoof(state.fly.x + state.fly.w / 2, spFy, [SP_PAL[ev.id].a, SP_PAL[ev.id].b, '#FFFFFF']);
        }
      } else if (t === 'magPull') {
        pullFrom = ev.ok ? ev.from : null;
      } else if (t === 'regen') {
        idx = state.blocks.length - 1;
        blk = idx >= 0 ? state.blocks[idx] : null;
        if (blk) {
          animateTopBlockResize(blk, idx, 0.45, 'refill-glow', ev.from, state.tick);
          spawnRefillFx(blk.x, blk.w, topY(idx), ev.gain);
          spawnShieldSpark(blk.x, blk.w, topY(idx), ['#D6FFDC', '#5BDB86', '#FFFFFF']);
          if (ev.gain >= 1) popNum(blk.x + blk.w + 26, topY(idx) - 8, '+' + Math.round(ev.gain), 'good');
        }
        syncPlan(state);
        syncWidthRuler(state);
      } else if (t === 'luck') {
        if (ev.hit) {
          spawnConfetti(W / 2, H * 0.26, 26);
          spawnPoof(lastLandCx, lastLandY + camY, ['#35B45A', '#FFE27A', '#C9F7CF']);
        }
      } else if (t === 'landmark') {
        triggerFireworks(8, true);
        spawnConfettiCannons(state);
        spawnConfetti(W * 0.25, H * 0.2, 24);
        spawnConfetti(W * 0.75, H * 0.2, 24);
        flashEdge('perf-edge-gold', 700, nowT);
      } else if (t === 'land') {
        if (pendingFall) {
          var prevPf = pendingFall;
          pendingFall = null;
          fallEl.style.display = 'none';
          applyLandEffects(prevPf.ev, state, nowT);
        }
        var fallTicks = (typeof ev.fall === 'number' && ev.fall > 0) ? Math.round(ev.fall) : 0;
        if (fallTicks > 0) {
          var fIdx = ev.floor - 1;
          var fHigh = (typeof ev.high === 'number' && ev.high > 1) ? ev.high : ((lastFly && lastFly.high > 1) ? lastFly.high : 1);
          var fStartX = lastFly ? lastFly.x : ev.x;
          var fStartY = lastFly ? lastFly.y : flyYFor(fIdx, fHigh);
          var fW = lastFly ? lastFly.w : ev.w;
          pendingFall = {
            ev: ev,
            idx: fIdx,
            high: fHigh,
            startTick: state.tick || 0,
            endTick: (state.tick || 0) + fallTicks,
            startX: fStartX,
            startY: fStartY,
            endY: topY(fIdx),
            w: fW,
            band: ev.band
          };
          flyEl.style.display = 'none';
          aimEl.style.opacity = '0';
          syncPendingFall(state, nowT);
        } else {
          applyLandEffects(ev, state, nowT);
        }
      } else if (t === 'catMove') {
        var toSide = ev.side > 0 ? 1 : -1;
        var toX = toSide > 0 ? LADDER_R_CX : LADDER_L_CX;
        var fromX = catJump ? catJump.curX : (toSide > 0 ? LADDER_L_CX : LADDER_R_CX);
        if (isReducedMotion()) {
          catJump = null;
        } else {
          catJump = {
            fromX: fromX,
            toX: toX,
            curX: fromX,
            dir: toX >= fromX ? 1 : -1,
            elapsed: 0,
            dur: 0.45,
            arcH: 36
          };
        }
        syncCat(state, nowT);
      } else if (t === 'parcelLost') {
        var lostSide = (ev.index % 2 === 0) ? 1 : -1;
        spawnLostParcel(lostSide);
      } else if (t === 'parcelDone') {
        spawnGold(lastLandCx, lastLandY + camY);
      } else if (t === 'gustWarn' || t === 'gustOn' || t === 'gustOff') {
        if (ev.kind) gustKind = ev.kind;
        else if (t === 'gustOff' && !state.gust) gustKind = '';
        syncGust(state, 0);
      } else if (t === 'goldenStart') {
        spawnGold(W / 2, H * 0.35);
        if (appEl && canBigFlash(nowT)) {
          appEl.classList.remove('golden-burst');
          if (appEl.offsetWidth === 0) { /* reflow */ }
          appEl.classList.add('golden-burst');
          var tkG = runToken;
          setTimeout(function () {
            if (tkG === runToken && appEl) appEl.classList.remove('golden-burst');
          }, 580);
        }
      } else if (t === 'clear') {
        spawnGold(W / 2, H * 0.34);
        catMood = 'cheer';
        catMoodUntil = nowT + 3000;
        clearField();
      } else if (t === 'burn') {
        if (ev.flying) {
          cy = flyY(state.floors) + camY + BLK_H / 2;
          fireSparks(ev.side, cy);
          igniteFly(ev.side);
          if (!ev.atMin) setShake(4, 0.16);
        } else {
          idx = state.blocks.length - 1;
          blk = idx >= 0 ? state.blocks[idx] : null;
          y = idx >= 0 ? topY(idx) : lastLandY;
          cy = y + camY + BLK_H / 2;
          fireSparks(ev.side, cy);
          igniteFly(ev.side);
          burning.idx = idx;
          if (blk && blockEls[idx]) {
            setPts(blockEls[idx].pe, blk.pts, blk.w);
            var ch = blockEls[idx].el.querySelector('.char');
            if (!ch) {
              ch = mkSpan('char', '');
              blockEls[idx].el.insertBefore(ch, blockEls[idx].pe);
            }
            ch.className = charCls(blk.burn || 0);
            if (ev.lost > 0) popNum(ev.side < 0 ? blk.x + 20 : blk.x + blk.w - 20, y - 14, '-' + ptsText(ev.lost), 'loss hot');
          }
          if (!ev.atMin && blk) animateTopBlockResize(blk, idx);
          setShake(4, 0.18);
        }
      } else if (t === 'near') {
        setShake(3, 0.1);
      } else if (t === 'snowStart') {
        idx = state.blocks.length - 1;
        if (idx >= 0 && blockEls[idx] && blockEls[idx].el) {
          blockEls[idx].transTk += 1;
          blockEls[idx].el.style.transition = '';
        }
        spawnSnowSlide(ev, state);
      } else if (t === 'itemSpawn') {
        if (state.field) {
          for (idx = 0; idx < state.field.length; idx++) {
            if (state.field[idx].uid === ev.uid) {
              createFieldVisual(state.field[idx], state);
              break;
            }
          }
        }
      } else if (t === 'itemPick') {
        var it = resolveItem(ev.id);
        var vis = ev.uid > 0 ? detachFieldVisual(ev.uid, 'touched', 220) : null;
        if (vis && it) {
          var pcx = vis.x + 34;
          var pcy = vis.y + 34;
          spawnPop(pcx, pcy, it.accent, vis.golden);
          if (ev.id === 'bonus' || ev.id === 'bonus20') {
            spawnConfetti(pcx, pcy, ev.id === 'bonus20' ? 34 : 20);
          } else if (ev.id === 'bomb') {
            hazFx.boomAt(pcx, pcy - camY, 120);
          } else if (ev.id === 'medic' || ev.id === 'five') {
            flyToSlot(it, pcx, pcy, -2);
          } else {
            flyToSlot(it, pcx, pcy, ev.slot);
          }
        }
        if (ev.id === 'expand' && state.blocks && state.blocks.length > 0) {
          idx = state.blocks.length - 1;
          animateTopBlockResize(state.blocks[idx], idx);
        }
      } else if (t === 'itemMiss') {
        detachFieldVisual(ev.uid, 'out', 300);
      } else if (t === 'revive') {
        pendingFall = null;
        fallEl.style.display = 'none';
        setShake(3.6, 0.13);
        tumbleLastFly(false);
      } else if (t === 'over') {
        pendingFall = null;
        fallEl.style.display = 'none';
        bonusActive = false;
        if (bonusCountEl) bonusCountEl.style.display = 'none';
        hideBonusBanner();
        if (appEl) appEl.classList.remove('bonus-mode');
        catMood = 'oops';
        catMoodUntil = nowT + 3000;
        cannonBallAnim = null;
        cannonBallEl.style.display = 'none';
        cannonAimEl.style.display = 'none';
        if (!isReducedMotion()) failDim = 1;
        setAppFlag('time-still', false);
        setShake(8, 0.28);
        if (ev.cause !== 'goal') tumbleLastFly(true);
        if (nextZoneCueEl && nextZoneCueEl.classList) nextZoneCueEl.classList.remove('high-hide');
        clearField();
      }
    }

    function update(dt, nowT, state, paused) {
      if (!state) return;
      if (lastFrameT > 0 && nowT > lastFrameT) {
        var rawMs = clamp(nowT - lastFrameT, 4, 100);
        recentFrameMs = recentFrameMs * 0.75 + rawMs * 0.25;
      }
      lastFrameT = nowT || lastFrameT;

      var stepDt = paused ? 0 : dt;
      if (!paused) {
        syncPendingFall(state, nowT);
        camTarget = camForState(state);
        if (Math.abs(camTarget - camY) > 0.05) {
          camY += (camTarget - camY) * (1 - Math.exp(-dt * 13));
        } else {
          camY = camTarget;
        }

        if (ladderAnim) {
          ladderAnim.elapsed += dt;
          var lu = ladderAnim.elapsed / ladderAnim.dur;
          if (lu >= 1) {
            ladderCurY = ladderAnim.to;
            var doneKind = ladderAnim.kind;
            ladderAnim = null;
            if (doneKind === 'enter') ladderMode = 'active';
            else if (doneKind === 'exit') {
              ladderMode = 'hidden';
              exitCat = null;
            }
          } else {
            var easeVal;
            if (ladderAnim.kind === 'enter') {
              var omt = 1 - lu;
              easeVal = 1 - omt * omt * omt;
            } else if (ladderAnim.kind === 'exit') {
              easeVal = lu * lu;
            } else {
              easeVal = easeOutBack(lu);
            }
            ladderCurY = ladderAnim.from + (ladderAnim.to - ladderAnim.from) * easeVal;
          }
        }

        if (catJump) {
          catJump.elapsed += dt;
          var ju = catJump.elapsed / catJump.dur;
          if (ju >= 1) {
            catJump = null;
          } else {
            catJump.curX = catJump.fromX + (catJump.toX - catJump.fromX) * ju;
          }
        }

        if (shakeLeft > 0) {
          shakeLeft -= dt;
          var amp = shakeMag * Math.max(0, shakeLeft / shakeDur);
          sx = (Math.random() * 2 - 1) * amp;
          sy = (Math.random() * 2 - 1) * amp;
          if (shakeLeft <= 0) { sx = 0; sy = 0; }
        } else {
          sx = 0;
          sy = 0;
        }

        if (zoomUntil && nowT > zoomUntil) {
          zoomUntil = 0;
          zoomTarget = 1;
        }
        if (Math.abs(zoomTarget - zoom) > 0.0004) {
          zoom += (zoomTarget - zoom) * (1 - Math.exp(-dt * 16));
        } else {
          zoom = zoomTarget;
        }

        tickParts(dt, state, nowT);
        updateFieldVisuals(state);
      }

      syncBlocks(state);
      syncBestLine(state);
      syncPlan(state);
      syncWidthRuler(state);
      syncCat(state, nowT);
      syncCannon(state, stepDt, nowT);
      syncFog(state);
      syncGust(state, stepDt);
      syncBird(state, stepDt, nowT);
      syncScientist(state, stepDt, nowT, paused);
      syncFly(state);
      hazFx.sync(state, stepDt);
      syncBurn(state, stepDt);
      syncHighCue(state);
      syncGuide(state);

      if (stackEl) {
        stackEl.style.transform = 'translate3d(' + (sx + (state.windCur || 0)).toFixed(2) + 'px,' + (camY + sy).toFixed(2) + 'px,0) scale(' + zoom.toFixed(4) + ')';
      }
      drawParts(state.climate, nowT, state);
    }

    function publicTriggerFireworks(count, big) {
      if (count === undefined && (Date.now() - lastRecordFwAt) < 80) return;
      triggerFireworks(count, big);
    }

    function getMetrics() {
      return {w: W, h: H, scale: scale};
    }

    return {
      setStage: setStage,
      setBestFloor: setBestFloor,
      setRivalFloor: setRivalFloor,
      markBestPassed: markBestPassed,
      setSkin: setSkin,
      triggerFireworks: publicTriggerFireworks,
      measure: measure,
      reset: reset,
      onEvent: onEvent,
      update: update,
      clearField: clearField,
      findFieldItemNear: findFieldItemNear,
      getMetrics: getMetrics
    };
  }

  return {
    create: create,
    skinPal: skinPal
  };
})();
