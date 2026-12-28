/* 무한성 쌓기 — HBMeta (스타·판 꾸미기·성 키우기·출석·할 일·등급·업적, ES5)
 * 화면·시계·난수 접근 없음. 날짜는 'YYYY-MM-DD' 글자로 받는다.
 * 재화는 화면에서 모두 '스타'라고 부른다. 저장 칸과 코드 안 이름은 coins 그대로 둔다(예전 기록을 그대로 쓰기 위해).
 */
var HBMeta = (function () {
  'use strict';

  var CONTINUE_COST = 150;
  var GIFT_TICKETS_A_DAY = 2;
  var GIFT_TICKET_CHANCE = 0.5;
  var QUEST_COINS = 40;
  var QUEST_ALL_COINS = 80;

  var SKINS = [
    {id: 'wood', name: '소나무', price: 0},
    {id: 'cherry', name: '벚나무', price: 300},
    {id: 'stone', name: '돌담', price: 500},
    {id: 'brick', name: '붉은 벽돌', price: 800},
    {id: 'jade', name: '옥돌', price: 1200},
    {id: 'choco', name: '초콜릿', price: 1500},
    {id: 'candy', name: '사탕', price: 1800},
    {id: 'ice', name: '얼음', price: 2200},
    {id: 'night', name: '밤하늘', price: 2600},
    {id: 'neon', name: '네온', price: 3200},
    {id: 'palace', name: '단청', price: 4000},
    {id: 'gold', name: '황금', price: 6000},
    {id: 'rainbow', name: '무지개', price: 8000},
    {id: 'galaxy', name: '은하수', price: 12000}
  ];

  /* 성 키우기: 한 번 올리면 계속 남는다. 규칙에 쓰는 값은 HBCore.CFG(PERK_*)에 있다.
   * w 첫 판 폭, g 황금 시간, p 판에서 버는 스타(단계마다 PURSE%) */
  var PURSE = 10;
  var PERK_PRICES = [200, 600, 1400, 3000, 6000];
  var PERKS = [
    {id: 'w', name: '넓은 주춧돌', icon: 'shield', what: '쉼터 폭', step: Math.round(HBCore.CFG.PERK_REST * 100), unit: '%'},
    {id: 'g', name: '긴 황금 시간', icon: 'timestop', what: '황금 시간', step: HBCore.CFG.PERK_GOLD_TICKS / HBCore.CFG.TICK_HZ, unit: '초'},
    {id: 'p', name: '스타 주머니', icon: 'gold', what: '버는 스타', step: PURSE, unit: '%'}
  ];

  var RANKS = [
    {name: '견습 목수', at: 0, coins: 0},
    {name: '목수', at: 50, coins: 50},
    {name: '도목수', at: 150, coins: 80},
    {name: '문지기', at: 300, coins: 100},
    {name: '성루지기', at: 600, coins: 150},
    {name: '성주', at: 1000, coins: 200},
    {name: '큰 성주', at: 1800, coins: 300},
    {name: '구름 성주', at: 3000, coins: 400},
    {name: '별빛 성주', at: 5000, coins: 600},
    {name: '무한 성주', at: 8000, coins: 1000}
  ];

  // 출석 도장: 스타와 출발 아이템을 번갈아 준다. 7번째는 큰 선물
  var ATTEND = [
    {coins: 50}, {boost: 'shield'}, {coins: 80}, {boost: 'five'}, {coins: 120}, {boost: 'revive'}, {coins: 200, tix: 1}
  ];

  // k: 한 판에서 더할 값. 'max:' 이면 한 판 최고값
  var QUESTS = [
    {id: 'floors', name: '모두 60층 쌓기', n: 60, k: 'floors'},
    {id: 'perfect', name: 'PERFECT 20번', n: 20, k: 'perfects'},
    {id: 'combo', name: 'PERFECT 4번 연속', n: 4, k: 'max:combo'},
    {id: 'items', name: '아이템 5개 잡기', n: 5, k: 'items'},
    {id: 'plays', name: '3판 하기', n: 3, k: 'plays'},
    {id: 'zones', name: '구간 8개 통과', n: 8, k: 'zones'},
    {id: 'bonus', name: '보너스 타임 1번', n: 1, k: 'bonuses'},
    {id: 'golden', name: '황금 시간 2번 켜기', n: 2, k: 'goldens'},
    {id: 'one', name: '벽에 안 닿고 25번 놓기', n: 25, k: 'contacts'},
    {id: 'high', name: '한 판에 25층 쌓기', n: 25, k: 'max:floors'}
  ];

  var ACHS = [
    {id: 'f10', name: '첫 성벽', desc: '10층 도달', k: 'bestFloor', n: 10, coins: 30},
    {id: 'f30', name: '높은 망루', desc: '30층 도달', k: 'bestFloor', n: 30, coins: 80},
    {id: 'f50', name: '구름 위로', desc: '50층 도달', k: 'bestFloor', n: 50, coins: 150},
    {id: 'f75', name: '별 가까이', desc: '75층 도달', k: 'bestFloor', n: 75, coins: 250},
    {id: 'f100', name: '백 층의 성', desc: '100층 도달', k: 'bestFloor', n: 100, coins: 400},
    {id: 'f150', name: '구름 성', desc: '150층 도달', k: 'bestFloor', n: 150, coins: 600},
    {id: 'f200', name: '무한성', desc: '200층 도달', k: 'bestFloor', n: 200, coins: 900},
    {id: 'f300', name: '하늘 끝', desc: '300층 도달', k: 'bestFloor', n: 300, coins: 1500},
    {id: 'c5', name: '손끝 감각', desc: 'PERFECT 5번 연속', k: 'bestCombo', n: 5, coins: 80},
    {id: 'c10', name: '흔들림 없이', desc: 'PERFECT 10번 연속', k: 'bestCombo', n: 10, coins: 250},
    {id: 'p100', name: '정확한 목수', desc: 'PERFECT 모두 100번', k: 'p', n: 100, coins: 100},
    {id: 'p1000', name: '천 번의 손길', desc: 'PERFECT 모두 1000번', k: 'p', n: 1000, coins: 500},
    {id: 'i50', name: '수집가', desc: '아이템 50개 잡기', k: 'i', n: 50, coins: 150},
    {id: 'b10', name: '보너스 단골', desc: '보너스 타임 10번', k: 'b', n: 10, coins: 150},
    {id: 'n50', name: '오늘도 한 층', desc: '무한 쌓기 50판', k: 'plays', n: 50, coins: 200},
    {id: 's3', name: '꾸미기 시작', desc: '판 꾸미기 3개 모으기', k: 'skins', n: 3, coins: 100},
    {id: 's8', name: '꾸미기 장인', desc: '판 꾸미기 8개 모으기', k: 'skins', n: 8, coins: 500},
    {id: 'k5', name: '튼튼한 성', desc: '성 키우기 5번', k: 'perks', n: 5, coins: 200},
    {id: 'm24', name: '골목의 왕', desc: '미션 왕관 24개', k: 'stars', n: 24, coins: 200},
    {id: 'm48', name: '모든 왕관', desc: '미션 왕관 48개', k: 'stars', n: 48, coins: 600}
  ];

  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    return (h ^ (h >>> 13)) >>> 0;
  }

  function skinById(id) {
    for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i];
    return null;
  }

  function hasSkin(save, id) {
    return id === 'wood' || !!(save.skins && save.skins.indexOf(id) >= 0);
  }

  function gain(save, n) { save.coins += n; }

  function spend(save, n) {
    if (!(n >= 0) || save.coins < n) return false;
    save.coins -= n;
    save.spent = (save.spent || 0) + n;
    return true;
  }

  /* ---------- 이어하기권: 얻은 총수와 쓴 총수를 따로 센다(기기끼리 합쳐도 되살아나지 않게) ---------- */
  function ticketCount(save) { return Math.max(0, save.tix.got - save.tix.used); }

  function gainTicket(save, n) { save.tix.got += n; }

  function useTickets(save, n) { save.tix.used += Math.min(n, ticketCount(save)); }

  /* ---------- 출발 아이템: 가지고 시작하는 한 번짜리 아이템. 얻은 수와 쓴 수를 따로 센다 ---------- */
  function boostCount(save, id) { return Math.max(0, (save.bst.got[id] || 0) - (save.bst.used[id] || 0)); }

  function gainBoost(save, id, n) {
    if (HBCore.isBoost(id) && n > 0) save.bst.got[id] = (save.bst.got[id] || 0) + n;
  }

  // 다음 무한 쌓기에 들고 갈지 고른다(가진 것만). 고른 뒤의 상태를 돌려준다
  function armBoost(save, id, on) {
    var i = save.bst.arm.indexOf(id);
    if (on === undefined) on = i < 0;
    if (on && i < 0 && boostCount(save, id) > 0) save.bst.arm.push(id);
    if (!on && i >= 0) save.bst.arm.splice(i, 1);
    return save.bst.arm.indexOf(id) >= 0;
  }

  // 판을 시작할 때 고른 것을 하나씩 쓰고 목록을 돌려준다
  function takeBoosts(save) {
    var out = [];
    for (var i = 0; i < save.bst.arm.length; i++) {
      var id = save.bst.arm[i];
      if (boostCount(save, id) <= 0) continue;
      save.bst.used[id] = (save.bst.used[id] || 0) + 1;
      out.push(id);
    }
    save.bst.arm = [];
    return out;
  }

  // 게임이 끝난 뒤의 선물. roll은 0~1 난수. 하루 두 장까지, 받으면 보상 한 줄을 돌려준다
  function giftTicket(save, day, roll) {
    if (save.tix.d !== day) {
      save.tix.d = day;
      save.tix.g = 0;
    }
    if (save.tix.g >= GIFT_TICKETS_A_DAY || roll >= GIFT_TICKET_CHANCE) return null;
    save.tix.g += 1;
    gainTicket(save, 1);
    return {kind: 'ticket', text: '선물 · 이어하기권', n: 1, coins: 0};
  }

  // 사거나(잠김) 고른다(가짐). 결과: 'bought' | 'picked' | 'short' | null
  function chooseSkin(save, id) {
    var sk = skinById(id);
    if (!sk) return null;
    if (hasSkin(save, id)) {
      save.skin = id;
      return 'picked';
    }
    if (!spend(save, sk.price)) return 'short';
    save.skins.push(id);
    save.skin = id;
    return 'bought';
  }

  /* ---------- 성 키우기 ---------- */
  function perkLevel(save, id) { return Math.min(HBCore.CFG.PERK_MAX, (save.perks && save.perks[id]) || 0); }

  // 다음 단계 값. 끝까지 올렸으면 0
  function perkPrice(save, id) { return PERK_PRICES[perkLevel(save, id)] || 0; }

  // 결과: 'bought' | 'short' | 'max' | null
  function buyPerk(save, id) {
    if (id !== 'w' && id !== 'g' && id !== 'p') return null;
    var cost = perkPrice(save, id);
    if (!cost) return 'max';
    if (!spend(save, cost)) return 'short';
    save.perks[id] += 1;
    return 'bought';
  }

  // 판에서 번 스타에 스타 주머니를 더한 값
  function runStars(save, n) { return Math.round((n || 0) * (100 + PURSE * perkLevel(save, 'p')) / 100); }

  /* 다음에 살 만한 것 하나: 아직 없는 꾸미기와 성 키우기 가운데 가장 싼 것 {kind, id, name, price, left}. 다 샀으면 null */
  function nextBuy(save) {
    var best = null;
    function look(kind, id, name, price) {
      if (price > 0 && (!best || price < best.price)) best = {kind: kind, id: id, name: name, price: price, left: Math.max(0, price - save.coins)};
    }
    for (var i = 0; i < SKINS.length; i++) if (!hasSkin(save, SKINS[i].id)) look('skin', SKINS[i].id, SKINS[i].name + ' 판', SKINS[i].price);
    for (var j = 0; j < PERKS.length; j++) look('perk', PERKS[j].id, PERKS[j].name, perkPrice(save, PERKS[j].id));
    return best;
  }

  function rankIndex(floors) {
    var r = 0;
    for (var i = 0; i < RANKS.length; i++) if (floors >= RANKS[i].at) r = i;
    return r;
  }

  // {index, name, next, left, pct}
  function rankInfo(save) {
    var f = save.totalFloors || 0;
    var i = rankIndex(f);
    var nx = RANKS[i + 1] || null;
    return {
      index: i,
      name: RANKS[i].name,
      next: nx ? nx.name : null,
      left: nx ? nx.at - f : 0,
      pct: nx ? Math.round((f - RANKS[i].at) / (nx.at - RANKS[i].at) * 100) : 100
    };
  }

  function questsFor(day) {
    var pool = QUESTS.slice();
    var out = [];
    for (var i = 0; i < 3; i++) out.push(pool.splice(hashStr('q' + i + ':' + day) % pool.length, 1)[0]);
    return out;
  }

  // 날짜가 바뀌었으면 오늘 칸을 새로 만든다. daily.c: 오늘 무료 이어 쌓기를 썼는가
  function syncDay(save, day) {
    var changed = false;
    if (save.quest.d !== day) {
      save.quest = {d: day, p: [0, 0, 0], g: 0};
      changed = true;
    }
    if (save.daily.d !== day) {
      save.daily = {d: day, c: 0};
      changed = true;
    }
    return changed;
  }

  function questList(save, day) {
    var q = questsFor(day);
    var same = save.quest.d === day;
    var out = [];
    for (var i = 0; i < 3; i++) {
      var p = same ? (save.quest.p[i] || 0) : 0;
      out.push({name: q[i].name, n: q[i].n, p: Math.min(p, q[i].n), done: p >= q[i].n});
    }
    return out;
  }

  function canAttend(save, day) { return day > (save.att.last || ''); }

  // 오늘 도장을 찍고 받은 선물 {coins, boost, tix}를 돌려준다(이미 받았으면 null)
  function attend(save, day) {
    if (!canAttend(save, day)) return null;
    var g = ATTEND[save.att.n % ATTEND.length];
    save.att = {n: save.att.n + 1, last: day};
    if (g.coins) gain(save, g.coins);
    if (g.boost) gainBoost(save, g.boost, 1);
    if (g.tix) gainTicket(save, g.tix);
    return g;
  }

  // 미션 왕관 수(별 1·2·3 비트)
  function crownTotal(save) {
    var n = 0;
    for (var k in save.stages) {
      if (!Object.prototype.hasOwnProperty.call(save.stages, k)) continue;
      var b = save.stages[k].s & 7;
      n += (b & 1) + ((b >> 1) & 1) + ((b >> 2) & 1);
    }
    return n;
  }

  function achValue(save, a) {
    if (a.k === 'bestFloor' || a.k === 'bestCombo' || a.k === 'plays') return save[a.k] || 0;
    if (a.k === 'skins') return (save.skins || []).length;
    if (a.k === 'stars') return crownTotal(save);
    if (a.k === 'perks') return perkLevel(save, 'w') + perkLevel(save, 'g') + perkLevel(save, 'p');
    return (save.stat && save.stat[a.k]) || 0;
  }

  function achList(save) {
    var out = [];
    for (var i = 0; i < ACHS.length; i++) {
      var a = ACHS[i];
      var v = achValue(save, a);
      out.push({id: a.id, name: a.name, desc: a.desc, coins: a.coins, n: a.n, p: Math.min(v, a.n), done: save.ach.indexOf(a.id) >= 0});
    }
    return out;
  }

  function checkAch(save, out) {
    for (var i = 0; i < ACHS.length; i++) {
      var a = ACHS[i];
      if (save.ach.indexOf(a.id) >= 0 || achValue(save, a) < a.n) continue;
      save.ach.push(a.id);
      gain(save, a.coins);
      out.push({kind: 'ach', text: '업적 · ' + a.name, coins: a.coins});
    }
    return out;
  }

  /* ---------- 랜드마크 뱃지 (M2) ---------- */
  var BADGE_COINS = [50, 80, 120, 180, 250, 300, 450, 550, 800, 2000];

  // 최고 층으로 넘은 랜드마크의 뱃지를 준다. 한 번 얻으면 장식장에 계속 남는다.
  function checkBadges(save, out) {
    var n = HBCore.landmarksPassed(save.bestFloor || 0);
    if (!save.badges) save.badges = [];
    for (var i = 0; i < n; i++) {
      var lm = HBCore.LANDMARKS[i];
      if (save.badges.indexOf(lm.id) >= 0) continue;
      save.badges.push(lm.id);
      gain(save, BADGE_COINS[i]);
      out.push({kind: 'badge', id: lm.id, text: '뱃지 · ' + lm.name, coins: BADGE_COINS[i]});
    }
    return out;
  }

  function badgeList(save) {
    var out = [];
    for (var i = 0; i < HBCore.LANDMARKS.length; i++) {
      var lm = HBCore.LANDMARKS[i];
      out.push({id: lm.id, name: lm.name, m: lm.m, coins: BADGE_COINS[i], got: (save.badges || []).indexOf(lm.id) >= 0});
    }
    return out;
  }

  /* ---------- 고양이 등급: 한 번이라도 넘은 가장 높은 층으로 정한다(내려가지 않는다) ----------
   * art/의 rank_id.png를 그림으로 쓰고, 없으면 HBBadge가 SVG로 그린다 */
  var CATS = [
    {id: 'star1', name: '동별', at: 100},
    {id: 'star2', name: '은별', at: 250},
    {id: 'star3', name: '금별', at: 400},
    {id: 'medal1', name: '동훈장', at: 500},
    {id: 'medal2', name: '은훈장', at: 650},
    {id: 'medal3', name: '금훈장', at: 800},
    {id: 'cup1', name: '트로피', at: 1000},
    {id: 'cup2', name: '스페셜 트로피', at: 1200},
    {id: 'cup3', name: '레전드 트로피', at: 1500}
  ];

  // 그 층까지 쌓은 고양이의 등급 번호. 아직 없으면 -1
  function catIndex(floor) {
    var r = -1;
    for (var i = 0; i < CATS.length; i++) if ((floor || 0) >= CATS[i].at) r = i;
    return r;
  }

  function checkRank(save, out) {
    var i = rankIndex(save.totalFloors || 0);
    while (save.rank < i) {
      save.rank += 1;
      gain(save, RANKS[save.rank].coins);
      out.push({kind: 'rank', text: '등급 상승 · ' + RANKS[save.rank].name, coins: RANKS[save.rank].coins});
    }
    return out;
  }

  /* 한 판이 끝난 뒤 부른다. 최고 기록·누적 층·스타는 부르는 쪽에서 먼저 더한다.
   * run: {floors, combo, perfects, items, zones, bonuses, contacts, goldens}
   * 결과: 받은 보상 목록 [{kind, text, coins}] */
  function applyRun(save, run, day) {
    var out = [];
    var i;
    syncDay(save, day);
    save.stat.p += run.perfects || 0;
    save.stat.i += run.items || 0;
    save.stat.b += run.bonuses || 0;
    var q = questsFor(day);
    for (i = 0; i < 3; i++) {
      var k = q[i].k;
      if (k.slice(0, 4) === 'max:') save.quest.p[i] = Math.max(save.quest.p[i], run[k.slice(4)] || 0);
      else if (k === 'plays') save.quest.p[i] += 1;
      else save.quest.p[i] += run[k] || 0;
      if (save.quest.p[i] >= q[i].n && !(save.quest.g & (1 << i))) {
        save.quest.g |= 1 << i;
        gain(save, QUEST_COINS);
        out.push({kind: 'quest', text: '할 일 · ' + q[i].name, coins: QUEST_COINS});
      }
    }
    if ((save.quest.g & 7) === 7 && !(save.quest.g & 8)) {
      save.quest.g |= 8;
      gain(save, QUEST_ALL_COINS);
      out.push({kind: 'quest', text: '오늘의 할 일 모두 완료', coins: QUEST_ALL_COINS});
    }
    checkBadges(save, out);
    checkRank(save, out);
    checkAch(save, out);
    return out;
  }

  // 이미 이룬 기록의 등급·업적 보상을 한꺼번에 준다(불러온 뒤, 꾸미기를 산 뒤)
  function settle(save) { return checkAch(save, checkRank(save, checkBadges(save, []))); }

  return {
    CONTINUE_COST: CONTINUE_COST, QUEST_COINS: QUEST_COINS, SKINS: SKINS, RANKS: RANKS, ATTEND: ATTEND, PERKS: PERKS, QUESTS: QUESTS, ACHS: ACHS,
    ticketCount: ticketCount, gainTicket: gainTicket, useTickets: useTickets, giftTicket: giftTicket,
    boostCount: boostCount, gainBoost: gainBoost, armBoost: armBoost, takeBoosts: takeBoosts,
    perkLevel: perkLevel, perkPrice: perkPrice, buyPerk: buyPerk, runStars: runStars, nextBuy: nextBuy, skinById: skinById, hasSkin: hasSkin, chooseSkin: chooseSkin, spend: spend,
    CATS: CATS, catIndex: catIndex, rankInfo: rankInfo, questsFor: questsFor, questList: questList, syncDay: syncDay,
    checkBadges: checkBadges, badgeList: badgeList, canAttend: canAttend, attend: attend, achList: achList, settle: settle, applyRun: applyRun
  };
})();
