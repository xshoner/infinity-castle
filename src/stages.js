/* 한 뼘 쌓기 v6 — HBStages (미션·무한 쌓기 데이터·조회 모듈, ES5)
 * 데이터와 조회만 제공한다. DOM·시계·난수 접근 없음.
 * 정본: CONTRACT-M1.md §1, §2 및 CONTRACT-M1b.md §2, §3.
 */
var HBStages = (function () {
  'use strict';

  var worlds = [
    {no: 1, name: '골목 공방', needStars: 0},
    // 1-8을 깨거나 1장 왕관을 needStars개 모으면 열린다
    {no: 2, name: '바람 언덕', needStars: 14}
  ];

  function stdItems() {
    return {at: [6, 14], pool: ['precision', 'slow', 'expand']};
  }

  var endless = {
    v: 132,
    zoneStep: 15,
    knee: 8,
    kneeStep: 10,
    addMax: 460,
    first: 10,   // HBCore.CFG.CALM_FLOORS와 같게 둔다
    len: 6,
    rest: 16,
    restHighFrom: 8,
    restHigh: 22,
    // 잃은 폭을 every층마다 ratio만큼 채운다. from층부터는 층마다 step씩 줄어 min까지 내려간다(잘하는 사람도 끝이 있게)
    refill: {every: 12, ratio: 0.5, from: 48, step: 0.003, min: 0.12},
    bonus: {
      floors: 10,
      gap: 36,
      intro: 120,
      outro: 96,
      grow: 3,
      combo: 5,
      cooldown: 12,
      everyFloor: 50,
      rescueW: 50,
      rescueN: 2,
      // 20단: 10단 보너스가 한 번 나올 때마다 절반 확률로 lag~lag+span층 뒤에 상자가 떨어진다. 쌓이는 간격도 절반
      big: {floors: 20, gap: 18, combo: 7, cooldown: 20, chance: 0.5, lag: 5, span: 12}
    },
    cycleSkip: {gust: 120, kite: 432, fog: 192},
    fixed: ['gust', 'cat', 'plan'],
    // 높이에 맞춘 장애물 묶음: 앞 묶음에서 pick개를 다 치르고 다음 묶음으로 넘어간다(묶음 안 순서는 판마다 다르다)
    tiers: [
      {pick: 6, from: ['snow', 'ice', 'gravity', 'bird', 'lightning', 'asteroid']},
      {pick: 5, from: ['fire', 'fog', 'kite', 'storm', 'goblin', 'cannon', 'bosscat']}
    ],
    chaos: {
      pool: ['gust', 'kite', 'cat', 'bosscat', 'plan', 'fog', 'wind', 'snow', 'fire', 'storm', 'gravity', 'cannon', 'bird', 'ice', 'goblin', 'lightning', 'asteroid'],
      ban: [
        ['gust', 'wind'],
        ['gust', 'storm'],
        ['bosscat', 'storm'],
        ['cat', 'bosscat'],
        ['gust', 'kite'],
        ['wind', 'storm'],
        ['fog', 'cat'],
        ['fog', 'bosscat'],
        ['cat', 'cannon'],
        ['bosscat', 'cannon'],
        ['snow', 'cannon'],
        ['bird', 'fog'],
        ['bird', 'kite'],
        ['bird', 'cat'],
        ['bird', 'bosscat'],
        ['bird', 'cannon'],
        ['bird', 'snow'],
        ['ice', 'fire'],
        ['ice', 'cannon'],
        ['ice', 'bird'],
        ['goblin', 'bird'],
        ['goblin', 'gravity'],
        ['goblin', 'fog'],
        ['goblin', 'kite'],
        ['lightning', 'gust'],
        ['lightning', 'kite'],
        ['lightning', 'gravity'],
        ['lightning', 'bird'],
        ['lightning', 'fog'],
        ['asteroid', 'wind'],
        ['asteroid', 'storm'],
        ['asteroid', 'kite'],
        ['asteroid', 'gravity'],
        ['asteroid', 'bird'],
        ['asteroid', 'fog'],
        ['asteroid', 'bosscat'],
        ['asteroid', 'cannon']
      ],
      pushStep: 2,
      pushMax: 8,
      rest: 28,
      restStep: 1,   // 혼합 구간이 깊어질수록 쉼터가 조금씩 준다
      restMin: 6,
      scale: 0.8
    },
    defs: {
      gust: {name: '돌풍', tip: '바람을 타면 빨라져요', gust: {kind: 'basic'}},
      kite: {name: '큰 연', tip: '연이 세게 한 번 밀어요', gust: {kind: 'kite', push: 30}},
      cat: {name: '고양이', tip: '고양이가 조준선을 가려요', cat: true},
      bosscat: {name: '심술 고양이', tip: '판이 제멋대로 기울어요', cat: true, boss: 'cat'},
      plan: {name: '굽은 탑', tip: '점선 자리에 맞춰 쌓아요', plan: [24, 24, -24, -24, -24, 24]},
      fog: {name: '안개', tip: '안개가 탑 위를 가려요', fog: true},
      wind: {name: '바람', tip: '탑이 좌우로 흔들려요', climates: ['wind']},
      snow: {name: '눈', tip: '놓은 판이 미끄러져요', climates: ['snow']},
      fire: {name: '화염벽', tip: '벽에 닿으면 판이 타요', climates: ['fire']},
      storm: {name: '태풍', tip: '판이 크게 휘둘려요', climates: ['storm']},
      gravity: {name: '무중력', tip: '판이 둥실둥실 떠다녀요', climates: ['gravity']},
      cannon: {name: '대포', tip: '아무 때나 포탄이 날아와요', cannon: {stay: [2, 3], shots: [2, 4]}},
      bird: {name: '큰 새', tip: '판을 높이 들고 가요', bird: {floors: [1, 3, 5], min: 7, max: 10}},
      ice: {name: '녹는 얼음', tip: '늦게 놓으면 판이 녹아요', ice: true},
      goblin: {name: '도깨비', tip: '판이 반대편으로 뿅 옮겨요', goblin: true},
      lightning: {name: '번개', tip: '맞으면 판이 잠깐 멈춰요', bolt: true},
      asteroid: {name: '소행성', tip: '맞으면 놓을 때까지 휘청여요', astro: true}
    }
  };

  var list = [
    {
      id: '1-1', world: 1, no: 1, name: '첫 판',
      v: 115, a: 1,
      goal: {t: 'height', n: 10},
      guide: 3,
      stars: [{t: 'perfect', n: 3}, {t: 'width', n: 130}]
    },
    {
      id: '1-2', world: 1, no: 2, name: '고양이 손님',
      v: 125, a: 1.3,
      goal: {t: 'height', n: 20},
      rest: [7, 14],
      cat: true,
      stars: [{t: 'perfect', n: 7}, {t: 'width', n: 120}]
    },
    {
      id: '1-3', world: 1, no: 3, name: '반듯하게',
      v: 122, a: 0.9,
      goal: {t: 'perfect', n: 7},
      rest: [6, 12],
      stars: [{t: 'floors', n: 17}, {t: 'combo', n: 3}]
    },
    {
      id: '1-4', world: 1, no: 4, name: '굽은 기둥',
      v: 128, a: 1.3,
      goal: {t: 'height', n: 20},
      rest: [7, 14],
      plan: [24, 24, -24, -24],
      stars: [{t: 'perfect', n: 8}, {t: 'width', n: 130}]
    },
    {
      id: '1-5', world: 1, no: 5, name: '짐 배달',
      v: 125, a: 1,
      goal: {t: 'cargo', n: 20, k: 2},
      rest: [7, 14],
      cargo: true,
      stars: [{t: 'parcels', n: 3}, {t: 'parcels', n: 4}]
    },
    {
      id: '1-6', world: 1, no: 6, name: '넓은 지붕',
      v: 125, a: 1,
      goal: {t: 'width', n: 20, w: 80},
      rest: [5, 10, 15],
      cat: true,
      items: stdItems(),
      stars: [{t: 'width', n: 120}, {t: 'perfect', n: 8}]
    },
    {
      id: '1-7', world: 1, no: 7, name: '갈지자 탑',
      v: 140, a: 1.3,
      goal: {t: 'height', n: 26},
      rest: [7, 14, 20],
      cat: true,
      plan: [30, -30, 30, -30],
      items: stdItems(),
      stars: [{t: 'perfect', n: 9}, {t: 'width', n: 80}]
    },
    {
      id: '1-8', world: 1, no: 8, name: '심술 고양이',
      v: 135, a: 1.1,
      goal: {t: 'height', n: 30},
      rest: [8, 15, 22],
      boss: 'cat',
      items: stdItems(),
      stars: [{t: 'perfect', n: 10}, {t: 'width', n: 70}]
    },
    {
      id: '2-1', world: 2, no: 1, name: '깃발이 펄럭',
      v: 130, a: 1,
      goal: {t: 'height', n: 22},
      rest: [7, 14],
      gust: {kind: 'basic', k: 0.2},
      items: stdItems(),
      stars: [{t: 'perfect', n: 7}, {t: 'width', n: 110}]
    },
    {
      id: '2-2', world: 2, no: 2, name: '망설이지 않기',
      v: 140, a: 1.5,
      goal: {t: 'contact', n: 22},
      max: 25,
      rest: [7, 14],
      gust: {kind: 'basic', k: 0.35},
      items: stdItems(),
      stars: [{t: 'floors', n: 22}, {t: 'perfect', n: 7}]
    },
    {
      id: '2-3', world: 2, no: 3, name: '바람 속 배달',
      v: 132, a: 0.7,
      goal: {t: 'cargo', n: 20, k: 2},
      rest: [7, 14],
      gust: {kind: 'basic', k: 0.4},
      cargo: true,
      items: stdItems(),
      stars: [{t: 'parcels', n: 3}, {t: 'parcels', n: 4}]
    },
    {
      id: '2-4', world: 2, no: 4, name: '바람 사이로',
      v: 124, a: 0.6,
      goal: {t: 'perfect', n: 8},
      rest: [5, 10, 15],
      gust: {kind: 'basic', k: 0.8},
      items: stdItems(),
      stars: [{t: 'floors', n: 21}, {t: 'combo', n: 3}]
    },
    {
      id: '2-5', world: 2, no: 5, name: '휘어진 풍차',
      v: 135, a: 1.2,
      goal: {t: 'height', n: 24},
      rest: [7, 14, 19],
      gust: {kind: 'basic', k: 0.8},
      plan: [26, 26, 26, -26, -26, -26],
      items: stdItems(),
      stars: [{t: 'perfect', n: 7}, {t: 'width', n: 80}]
    },
    {
      id: '2-6', world: 2, no: 6, name: '언덕 위 지붕',
      v: 128, a: 0.8,
      goal: {t: 'width', n: 22, w: 70},
      rest: [5, 10, 16],
      gust: {kind: 'basic', k: 1},
      items: stdItems(),
      stars: [{t: 'width', n: 110}, {t: 'perfect', n: 8}]
    },
    {
      id: '2-7', world: 2, no: 7, name: '바람과 고양이',
      v: 134, a: 0.9,
      goal: {t: 'height', n: 28},
      rest: [7, 14, 21],
      gust: {kind: 'basic', k: 0.5},
      cat: true,
      items: stdItems(),
      stars: [{t: 'perfect', n: 8}, {t: 'width', n: 70}]
    },
    {
      id: '2-8', world: 2, no: 8, name: '큰 연',
      v: 136, a: 0.9,
      goal: {t: 'height', n: 32},
      rest: [8, 16, 24],
      gust: {kind: 'kite', push: 34},
      boss: 'kite',
      items: stdItems(),
      stars: [{t: 'perfect', n: 10}, {t: 'width', n: 80}]
    }
  ];

  var byId = {};
  var indexById = {};
  for (var i = 0; i < list.length; i++) {
    byId[list[i].id] = list[i];
    indexById[list[i].id] = i;
  }

  function get(id) {
    if (typeof id !== 'string') return null;
    return Object.prototype.hasOwnProperty.call(byId, id) ? byId[id] : null;
  }

  function next(id) {
    if (typeof id !== 'string') return null;
    if (!Object.prototype.hasOwnProperty.call(indexById, id)) return null;
    var idx = indexById[id] + 1;
    return idx < list.length ? list[idx] : null;
  }

  return {
    list: list,
    worlds: worlds,
    endless: endless,
    get: get,
    next: next
  };
})();
