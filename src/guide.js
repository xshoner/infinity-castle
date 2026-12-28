/* 한 뼘 쌓기 v6 — HBGuide (안내 말풍선 규칙 모듈, ES5)
 * 순수 상태 기계: DOM·시계·난수 접근 없음.
 * 정본: CONTRACT-M1e.md §2-2.
 */
var HBGuide = (function () {
  'use strict';

  var DUR = {1: 1600, 2: 1800, 3: 2000};
  var SAME_P_MIN = 900;
  var P3_HANDOFF = 1400;
  var P3_QUEUE_MAX = 2;
  var P3_WAIT_MAX = 5000;
  var P1_GAP = 1500;
  var COOLDOWN_12S = 12000;
  var HELD_MAX = 3400;

  var ZONE_MSGS = {
    snow: {id: 'snow', text: '눈길이에요. 놓으면 미끄러져요', p: 2, face: 'oops', tone: 'warn'},
    fire: {id: 'fire', text: '불타는 벽에 닿기 전에 놓아요', p: 2, face: 'oops', tone: 'warn'},
    cat: {id: 'cat', text: '고양이가 장난쳐요. 침착하게!', p: 2, face: 'oops', tone: 'warn'},
    bosscat: {id: 'cat', text: '고양이가 장난쳐요. 침착하게!', p: 2, face: 'oops', tone: 'warn'},
    plan: {id: 'plan', text: '점선 자리에 맞춰 놓아봐요', p: 2, face: 'point', tone: 'normal'},
    storm: {id: 'storm', text: '태풍이에요! 그림자를 보고 놓아요', p: 2, face: 'oops', tone: 'warn'},
    wind: {id: 'storm', text: '바람이 불어요. 흔들림을 보세요', p: 2, face: 'oops', tone: 'warn'},
    ice: {id: 'ice', text: '얼음판이에요. 녹기 전에 놓아요', p: 2, face: 'oops', tone: 'warn'},
    gravity: {id: 'gravity', text: '둥실둥실, 천천히 노려봐요', p: 2, face: 'point', tone: 'normal'},
    lightning: {id: 'lightning', text: '번개가 쳐요. 멈췄다 풀릴 때 조심!', p: 2, face: 'oops', tone: 'warn'},
    asteroid: {id: 'asteroid', text: '소행성이 오기 전에 얼른 놓아요', p: 2, face: 'oops', tone: 'warn'}
  };

  function makeActive(item, at) {
    return {
      id: item.id,
      text: item.text,
      p: item.p,
      face: item.face,
      tone: item.tone,
      dur: item.dur,
      rank: item.rank || 0,
      at: at,
      until: at + item.dur
    };
  }

  function zoneKey(state, ev) {
    if (state && state.zone && typeof state.zone.index === 'number') return state.zone.index;
    if (ev && ev.type === 'zone' && typeof ev.index === 'number') return ev.index;
    return -1;
  }

  function create(opts) {
    opts = opts || {};
    var isMission = !!opts.mission;
    var isFirst = !!opts.first;
    var best = (typeof opts.best === 'number' && opts.best > 0) ? Math.floor(opts.best) : 0;
    var goalText = (typeof opts.goalText === 'string' && opts.goalText.length > 0) ? opts.goalText : null;

    var cur;
    var queue;
    var held;                  // 축하 글이 끝나길 기다리는 조심 글 하나
    var lastEndAt;
    var lastNow;
    var started;
    var ended;
    var recordDone;
    var nearRecordDone;
    var skyDone;
    var bombDone;
    var missionSoonDone;
    var bonusSoonDone;
    var seenZone;
    var seenFloor;
    var seenRefill;
    var seenRefillSoon;
    var lastTimed;
    var lastComboShown;

    function reset() {
      cur = null;
      queue = [];
      held = null;
      lastEndAt = -1e9;
      lastNow = 0;
      started = false;
      ended = false;
      recordDone = false;
      nearRecordDone = false;
      skyDone = false;
      bombDone = false;
      missionSoonDone = false;
      bonusSoonDone = false;
      seenZone = {};
      seenFloor = {};
      seenRefill = {};
      seenRefillSoon = {};
      lastTimed = {};
      lastComboShown = 0;
    }

    reset();

    function normNow(now) {
      if (typeof now === 'number' && !isNaN(now)) {
        lastNow = now;
        return now;
      }
      return lastNow;
    }

    function pruneQueue(now) {
      var i = 0;
      while (i < queue.length) {
        if (now - queue[i].queuedAt > P3_WAIT_MAX) {
          queue.splice(i, 1);
        } else {
          i += 1;
        }
      }
    }

    function advance(now) {
      while (cur !== null) {
        if (cur.p === 3 && queue.length > 0) {
          var switchAt = cur.at + P3_HANDOFF;
          if (queue[0].queuedAt > switchAt) switchAt = queue[0].queuedAt;
          if (switchAt > cur.until) switchAt = cur.until;
          if (now < switchAt) break;
          while (queue.length > 0 && switchAt - queue[0].queuedAt > P3_WAIT_MAX) {
            queue.shift();
          }
          if (queue.length > 0) {
            var nxt = queue.shift();
            cur = makeActive(nxt, switchAt);
            continue;
          }
        }
        if (now >= cur.until) {
          lastEndAt = cur.until;
          cur = null;
          break;
        }
        break;
      }
      if (cur === null && held !== null) {
        var hd = held;
        held = null;
        if (now - hd.at <= HELD_MAX) cur = makeActive(hd.item, now);
      }
      pruneQueue(now);
    }

    function tryOffer(item, now) {
      advance(now);
      var p = item.p;
      if (p === 1) {
        if (cur !== null) return false;
        if (now - lastEndAt < P1_GAP) return false;
        cur = makeActive(item, now);
        if (item.onAccept) item.onAccept();
        return true;
      }

      if (cur === null) {
        cur = makeActive(item, now);
        if (item.onAccept) item.onAccept();
        return true;
      }

      if (p > cur.p) {
        cur = makeActive(item, now);
        if (item.onAccept) item.onAccept();
        return true;
      }

      if (p < cur.p) {
        if (item.tone !== 'warn') return false;
        held = {item: item, at: now};
        if (item.onAccept) item.onAccept();
        return true;
      }

      if (p === 3) {
        pruneQueue(now);
        if (now === cur.at && (item.rank || 0) > (cur.rank || 0)) {
          var prev = cur;
          cur = makeActive(item, now);
          queue.unshift({
            id: prev.id,
            text: prev.text,
            p: 3,
            face: prev.face,
            tone: prev.tone,
            dur: prev.dur,
            rank: prev.rank || 0,
            queuedAt: now
          });
          if (queue.length > P3_QUEUE_MAX) queue.length = P3_QUEUE_MAX;
          if (item.onAccept) item.onAccept();
          return true;
        }
        if (queue.length < P3_QUEUE_MAX) {
          queue.push({
            id: item.id,
            text: item.text,
            p: 3,
            face: item.face,
            tone: item.tone,
            dur: item.dur,
            rank: item.rank || 0,
            queuedAt: now
          });
          if (item.onAccept) item.onAccept();
          return true;
        }
        if (now === cur.at && (item.rank || 0) > (queue[queue.length - 1].rank || 0)) {
          queue.push({
            id: item.id,
            text: item.text,
            p: 3,
            face: item.face,
            tone: item.tone,
            dur: item.dur,
            rank: item.rank || 0,
            queuedAt: now
          });
          queue.sort(function (a, b) { return (b.rank || 0) - (a.rank || 0); });
          queue.length = P3_QUEUE_MAX;
          if (item.onAccept) item.onAccept();
          return true;
        }
        return false;
      }

      if (now - cur.at > SAME_P_MIN) {
        cur = makeActive(item, now);
        if (item.onAccept) item.onAccept();
        return true;
      }
      return false;
    }

    function offerZoneOnce(id, text, face, tone, state, ev, now) {
      var zk = zoneKey(state, ev);
      if (seenZone[id] === zk) return false;
      return tryOffer({
        id: id,
        text: text,
        p: 2,
        face: face,
        tone: tone,
        dur: DUR[2],
        onAccept: function () { seenZone[id] = zk; }
      }, now);
    }

    function offerTimed(id, text, face, tone, now) {
      if (lastTimed[id] !== undefined && now - lastTimed[id] < COOLDOWN_12S) return false;
      return tryOffer({
        id: id,
        text: text,
        p: 1,
        face: face,
        tone: tone,
        dur: DUR[1],
        onAccept: function () { lastTimed[id] = now; }
      }, now);
    }

    function triggerStart(now) {
      if (started || ended) return;
      started = true;
      var text;
      if (isFirst) {
        text = '화면을 탭하면 블록이 놓여요';
      } else if (isMission && goalText) {
        text = goalText;
      } else {
        text = '안전하게 블록을 쌓아봐요';
      }
      tryOffer({
        id: 'start',
        text: text,
        p: 2,
        face: 'point',
        tone: 'normal',
        dur: DUR[2]
      }, now);
    }

    function isEndless(state) {
      return !isMission && !(state && state.stageId);
    }

    function checkRecord(fl, now) {
      if (best > 0 && !recordDone && fl > best) {
        recordDone = true;
        tryOffer({
          id: 'record',
          text: '신기록이에요! 계속 가요!',
          p: 3,
          face: 'cheer',
          tone: 'cheer',
          dur: DUR[3],
          rank: 3
        }, now);
      }
    }

    function event(ev, state, now) {
      var t = normNow(now);
      if (!ev || !ev.type) return;
      var tp = ev.type;

      if (tp === 'over' || tp === 'clear') {
        cur = null;
        queue = [];
      held = null;
        ended = true;
        started = true;
        lastEndAt = t;
        return;
      }

      if (ended) return;

      if (tp === 'launch') {
        triggerStart(t);
        return;
      }

      // 이미 최대 폭이라 되돌릴 것이 없으면 회복했다고 말하지 않는다
      if (tp === 'refill' && !(ev.gain > 0.5)) return;
      if (tp === 'refill') {
        var rfl = (typeof ev.floor === 'number') ? ev.floor : (state ? state.floors : 0);
        if (rfl > 0 && !seenRefill[rfl]) {
          tryOffer({
            id: 'refill',
            text: rfl + '층 보너스! 50% 크기 회복!',
            p: 3,
            face: 'cheer',
            tone: 'cheer',
            dur: DUR[3],
            rank: 5,
            onAccept: function () { seenRefill[rfl] = true; }
          }, t);
        }
        return;
      }

      if (tp === 'bonusStart') {
        bonusSoonDone = false;
        tryOffer({
          id: 'bonus',
          text: '보너스 타임! ' + (ev.total || 10) + '층을 쌓아 드려요',
          p: 3,
          face: 'cheer',
          tone: 'cheer',
          dur: DUR[3],
          rank: 2
        }, t);
        return;
      }

      if (tp === 'bonusEnd') {
        bonusSoonDone = false;
        tryOffer({
          id: 'bonusEnd',
          text: '준비됐죠? 다시 쌓아봐요',
          p: 2,
          face: 'point',
          tone: 'normal',
          dur: DUR[2]
        }, t);
        return;
      }

      if (tp === 'bonusLand') {
        var bfl = (state && typeof state.floors === 'number') ? state.floors : (ev.floor || 0);
        checkRecord(bfl, t);
        return;
      }

      if (tp === 'revive') {
        tryOffer({
          id: 'revive',
          text: '다시 기회를 얻었어요!',
          p: 3,
          face: 'cheer',
          tone: 'cheer',
          dur: DUR[3],
          rank: 1
        }, t);
        return;
      }

      if (tp === 'fogOn') {
        offerZoneOnce('fog', '조심해요, 안개 때문에 보이지 않아요', 'oops', 'warn', state, ev, t);
        return;
      }

      if (tp === 'gustWarn') {
        if (ev.kind === 'kite') {
          offerZoneOnce('kite', '큰 연이 와요. 자리를 기억해요!', 'oops', 'warn', state, ev, t);
        } else if (ev.kind === 'basic') {
          offerZoneOnce('gust', '바람을 타면 빠르고, 거스르면 느려요', 'oops', 'warn', state, ev, t);
        }
        return;
      }

      if (tp === 'cannonIn') {
        offerZoneOnce('cannon', '대포가 왔어요! 아무 때나 쏴요', 'oops', 'warn', state, ev, t);
        return;
      }

      // 특수블록이 나올 때마다 무엇을 해 주는지 짧게 말한다
      if (tp === 'special') {
        var sp = HBCore.specialById(ev.id);
        if (sp) {
          tryOffer({id: 'special-' + sp.id, text: sp.name + '! ' + sp.tip, p: 2, face: 'cheer', tone: 'cheer', dur: DUR[2]}, t);
        }
        return;
      }

      if (tp === 'goblinWarn') {
        offerZoneOnce('goblin', '그림자를 보세요! 곧 옮겨 가요', 'oops', 'warn', state, ev, t);
        return;
      }

      if (tp === 'stillOn') {
        offerZoneOnce('still', '장애물이 모두 멈췄어요!', 'cheer', 'cheer', state, ev, t);
        return;
      }

      if (tp === 'continue') {
        tryOffer({
          id: 'continue',
          text: '다시 일어섰어요! 이어 가요',
          p: 3,
          face: 'cheer',
          tone: 'cheer',
          dur: DUR[3],
          rank: 1
        }, t);
        return;
      }

      if (tp === 'birdCarry') {
        offerZoneOnce('bird', '높이 올라가요. 점선을 보세요!', 'oops', 'warn', state, ev, t);
        return;
      }

      if (tp === 'catMove') {
        offerZoneOnce('cat', '고양이가 장난쳐요. 침착하게!', 'oops', 'warn', state, ev, t);
        return;
      }

      if (tp === 'zone' || tp === 'stageHazard') {
        var hz = (ev.hazards && ev.hazards.length)
          ? ev.hazards[0]
          : (state && state.zone && state.zone.hazards && state.zone.hazards.length ? state.zone.hazards[0] : null);
        if (hz && Object.prototype.hasOwnProperty.call(ZONE_MSGS, hz)) {
          var zm = ZONE_MSGS[hz];
          offerZoneOnce(zm.id, zm.text, zm.face, zm.tone, state, ev, t);
        }
        return;
      }

      if (tp === 'sciIn') {
        tryOffer({
          id: 'sci',
          text: '과학자 도착! 청록 구간은 느려져요',
          p: 2,
          face: 'cheer',
          tone: 'cheer',
          dur: DUR[2]
        }, t);
        return;
      }

      if (tp === 'goldenStart') {
        tryOffer({
          id: 'golden',
          text: '황금 시간! 점수가 더 커져요',
          p: 2,
          face: 'cheer',
          tone: 'cheer',
          dur: DUR[2]
        }, t);
        return;
      }

      if (tp === 'itemSpawn') {
        if (ev.id === 'bonus') {
          tryOffer({
            id: 'box',
            text: '보너스 상자예요! 얼른 터치해요',
            p: 2,
            face: 'point',
            tone: 'cheer',
            dur: DUR[2]
          }, t);
        } else if (ev.id === 'bonus20') {
          tryOffer({
            id: 'box20',
            text: '20층 상자! 금방 떨어져요, 얼른!',
            p: 2,
            face: 'cheer',
            tone: 'cheer',
            dur: DUR[2]
          }, t);
        } else if (ev.id === 'bomb') {
          if (!bombDone) {
            tryOffer({
              id: 'bomb',
              text: '붉은 고리는 폭탄! 누르지 마세요',
              p: 2,
              face: 'oops',
              tone: 'warn',
              dur: DUR[2],
              onAccept: function () { bombDone = true; }
            }, t);
          }
        } else if (!skyDone) {
          tryOffer({
            id: 'sky',
            text: '하늘 아이템을 터치해 보세요',
            p: 1,
            face: 'point',
            tone: 'normal',
            dur: DUR[1],
            onAccept: function () { skyDone = true; }
          }, t);
        }
        return;
      }

      if (tp === 'goal') {
        if (!isEndless(state) && !missionSoonDone) {
          var need = (typeof ev.need === 'number') ? ev.need : (state && state.goal ? state.goal.need : 0);
          var have = (typeof ev.have === 'number') ? ev.have : (state && state.goal ? state.goal.have : 0);
          if (need - have === 2) {
            tryOffer({
              id: 'missionSoon',
              text: '조금만 더! 목표가 코앞이에요',
              p: 1,
              face: 'cheer',
              tone: 'normal',
              dur: DUR[1],
              onAccept: function () { missionSoonDone = true; }
            }, t);
          }
        }
        return;
      }

      if (tp === 'land') {
        var fl = (state && typeof state.floors === 'number') ? state.floors : (ev.floor || 0);
        var inBonus = !!(state && state.phase === 'bonus');
        var endlessMode = isEndless(state);
        var topW = (state && typeof state.topW === 'number') ? state.topW : ev.w;

        if (!state || state.bonusStreak < 4) {
          bonusSoonDone = false;
        }
        if (!ev.perfect || (typeof ev.combo === 'number' && ev.combo < lastComboShown)) {
          lastComboShown = 0;
        }

        // p3: 20층마다와 50층 축하 (보너스 타임 제외, 무한만)
        if (endlessMode && !inBonus && fl > 0 && (fl % 20 === 0 || fl === 50) && !seenFloor[fl]) {
          tryOffer({
            id: 'floor',
            text: '축하해요, ' + fl + '층을 넘었어요!',
            p: 3,
            face: 'cheer',
            tone: 'cheer',
            dur: DUR[3],
            rank: 4,
            onAccept: function () { seenFloor[fl] = true; }
          }, t);
        }

        // p3: 신기록
        checkRecord(fl, t);

        // p1: 신기록 예고
        if (!inBonus && best >= 10 && !nearRecordDone && (best - fl === 3)) {
          tryOffer({
            id: 'nearRecord',
            text: '신기록까지 3층 남았어요!',
            p: 1,
            face: 'point',
            tone: 'normal',
            dur: DUR[1],
            onAccept: function () { nearRecordDone = true; }
          }, t);
        }

        // p1: 보너스 임박
        if (!inBonus && state && state.bonusReady && state.bonusStreak === 4 && !bonusSoonDone) {
          tryOffer({
            id: 'bonusSoon',
            text: 'PERFECT 한 번 더! 곧 보너스예요',
            p: 1,
            face: 'point',
            tone: 'normal',
            dur: DUR[1],
            onAccept: function () { bonusSoonDone = true; }
          }, t);
        }

        // p1: 크기 회복 임박
        var every = HBStages.endless.refill.every;
        if (endlessMode && !inBonus && fl > 0 && (fl % every === every - 4) && typeof topW === 'number' && topW < 150 && !seenRefillSoon[fl]) {
          tryOffer({
            id: 'refillSoon',
            text: '4층만 더! 크기가 돌아와요',
            p: 1,
            face: 'point',
            tone: 'normal',
            dur: DUR[1],
            onAccept: function () { seenRefillSoon[fl] = true; }
          }, t);
        }

        // p1: PERFECT 연속 3, 7, 12
        if (ev.combo === 3 || ev.combo === 7 || ev.combo === 12) {
          if (ev.combo > lastComboShown) {
            var cbN = ev.combo;
            tryOffer({
              id: 'combo',
              text: '좋아요! PERFECT 연속 ' + cbN + '번!',
              p: 1,
              face: 'cheer',
              tone: 'cheer',
              dur: DUR[1],
              onAccept: function () { lastComboShown = cbN; }
            }, t);
          }
        }

        // p1: 블록이 좁음 / 크게 잘림
        if (typeof topW === 'number' && topW < 60) {
          offerTimed('thin', '블록이 좁아요. 침착하게!', 'oops', 'warn', t);
        } else if (!ev.perfect && typeof topW === 'number' && topW >= 60 && ev.cut && typeof ev.cut.w === 'number' && typeof ev.w === 'number') {
          var beforeW = ev.w + ev.cut.w;
          if (beforeW > 0 && ev.cut.w > beforeW * 0.25) {
            offerTimed('cut', '괜찮아요, 천천히 맞춰봐요', 'point', 'normal', t);
          }
        }
      }
    }

    function say(msg, now) {
      var t = normNow(now);
      if (ended || !msg) return false;
      var item;
      if (typeof msg === 'string') {
        if (!msg.length) return false;
        item = {id: 'item', text: msg, p: 2, face: 'point', tone: 'normal', dur: DUR[2]};
      } else if (typeof msg === 'object') {
        if (typeof msg.text !== 'string' || !msg.text.length) return false;
        var p = (msg.p === 1 || msg.p === 2 || msg.p === 3) ? msg.p : 2;
        var face = (msg.face === 'cheer' || msg.face === 'oops' || msg.face === 'point') ? msg.face : 'point';
        var tone = (msg.tone === 'cheer' || msg.tone === 'warn' || msg.tone === 'normal') ? msg.tone : 'normal';
        var dur = (typeof msg.dur === 'number' && msg.dur > 0) ? msg.dur : DUR[p];
        item = {
          id: (typeof msg.id === 'string' && msg.id.length) ? msg.id : 'item',
          text: msg.text,
          p: p,
          face: face,
          tone: tone,
          dur: dur
        };
      } else {
        return false;
      }
      return tryOffer(item, t);
    }

    function current(now) {
      var t = normNow(now);
      if (!started && !ended) {
        triggerStart(t);
      }
      advance(t);
      if (!cur) return null;
      return {
        id: cur.id,
        text: cur.text,
        face: cur.face,
        tone: cur.tone
      };
    }

    return {
      event: event,
      say: say,
      current: current,
      reset: reset
    };
  }

  return {
    create: create
  };
})();
