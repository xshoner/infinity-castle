/* 한 뼘 쌓기 v5 — platform.js (HBPlatform, HBSave) ES5
 * 저장(schema 2)·기록 전송·토스 연결·앱 전환을 담당한다. 게임 규칙은 포함하지 않는다.
 */
var HBPlatform = (function () {
  'use strict';

  var EVENTS_KEY = 'hb4.events';
  var MAX_EVENTS = 200;
  var USER_KEY_MS = 1000;                // 식별키를 기다리는 시간. 저장 불러오기 제한(1.5초)보다 짧아야 한다

  var inited = false;
  var isHidden = false;
  var hideFns = [];
  var showFns = [];
  var backFns = [];
  var backBound = false;

  function getWin() {
    try { return typeof window !== 'undefined' ? window : null; }
    catch (e) { return null; }
  }

  function getDoc() {
    try { return typeof document !== 'undefined' ? document : null; }
    catch (e) { return null; }
  }

  function getToss() {
    try {
      var w = getWin();
      if (w && w.HBToss && typeof w.HBToss === 'object') return w.HBToss;
    } catch (e) {}
    return null;
  }

  function isArray(v) {
    return Object.prototype.toString.call(v) === '[object Array]';
  }

  function lsGet(k) {
    try {
      var w = getWin();
      if (!w || !w.localStorage) return null;
      var v = w.localStorage.getItem(String(k));
      return (v === undefined || v === null) ? null : String(v);
    } catch (e) {
      return null;
    }
  }

  function lsSet(k, v) {
    try {
      var w = getWin();
      if (!w || !w.localStorage) return false;
      w.localStorage.setItem(String(k), String(v));
      return true;
    } catch (e) {
      return false;
    }
  }

  function emitList(list) {
    for (var i = 0; i < list.length; i++) {
      try { list[i](); } catch (e) {}
    }
  }

  function emitHide() {
    if (isHidden) return;
    isHidden = true;
    emitList(hideFns);
  }

  function emitShow() {
    if (!isHidden) return;
    isHidden = false;
    emitList(showFns);
  }

  function bindBackBridge() {
    if (backBound) return;
    var toss = getToss();
    if (!toss || !toss.graniteEvent || typeof toss.graniteEvent.addEventListener !== 'function') return;
    backBound = true;
    try {
      toss.graniteEvent.addEventListener('backEvent', {
        onEvent: function () { emitList(backFns); },
        onError: function () {}
      });
    } catch (e) {
      backBound = false;
    }
  }

  function sanitizeParams(params) {
    var out = {};
    if (!params || typeof params !== 'object') return out;
    for (var k in params) {
      if (!Object.prototype.hasOwnProperty.call(params, k)) continue;
      var v = params[k];
      var t = typeof v;
      if (t === 'string' || t === 'boolean') {
        out[k] = v;
      } else if (t === 'number' && isFinite(v)) {
        out[k] = v;
      }
    }
    return out;
  }

  function init() {
    if (inited) return;
    inited = true;
    try {
      var doc = getDoc();
      var w = getWin();
      if (doc) {
        try {
          isHidden = !!(doc.hidden || doc.visibilityState === 'hidden');
        } catch (e0) {
          isHidden = false;
        }
        if (typeof doc.addEventListener === 'function') {
          doc.addEventListener('visibilitychange', function () {
            try {
              if (doc.hidden || doc.visibilityState === 'hidden') emitHide();
              else emitShow();
            } catch (e1) {}
          });
        }
      }
      if (w && typeof w.addEventListener === 'function') {
        w.addEventListener('pagehide', emitHide);
        w.addEventListener('pageshow', emitShow);
      }
      if (backFns.length > 0) bindBackBridge();
    } catch (e) {}
  }

  function kind() {
    return getToss() ? 'toss' : 'web';
  }

  function log(name, params) {
    var evName = String(name || '');
    var clean = sanitizeParams(params);
    var toss = getToss();
    if (toss) {
      if (toss.Analytics && typeof toss.Analytics.log === 'function') {
        try {
          var p = toss.Analytics.log({
            log_name: evName,
            log_type: 'event',
            params: clean
          });
          if (p && typeof p.then === 'function') {
            p.then(function () {}, function () {});
          }
        } catch (e) {}
      }
      return;
    }
    try {
      var raw = lsGet(EVENTS_KEY);
      var list = [];
      if (raw) {
        try {
          var parsed = JSON.parse(raw);
          if (isArray(parsed)) list = parsed;
        } catch (e2) {
          list = [];
        }
      }
      list.push({ name: evName, params: clean, t: Date.now() });
      if (list.length > MAX_EVENTS) {
        list = list.slice(list.length - MAX_EVENTS);
      }
      lsSet(EVENTS_KEY, JSON.stringify(list));
    } catch (e3) {}
  }

  /* 한 판의 마지막 결과(run_final)는 이어 쌓기까지 끝난 뒤 한 번만 보낸다.
   * holdLog로 적어 두면 같은 판의 새 결과가 앞의 것을 덮고, flushLog가 보낸다. 앱이 꺼져도 다음에 켤 때 나간다. */
  var HOLD_KEY = 'hb4.hold';

  function holdLog(name, params) {
    lsSet(HOLD_KEY, JSON.stringify({n: String(name), p: sanitizeParams(params)}));
  }

  function flushLog() {
    var raw = lsGet(HOLD_KEY);
    if (!raw) return;
    lsSet(HOLD_KEY, '');
    try {
      var h = JSON.parse(raw);
      if (h && h.n) log(h.n, h.p);
    } catch (e) {}
  }

  function submitScore(score, cb) {
    var doneFlag = false;
    function done(ok) {
      if (doneFlag) return;
      doneFlag = true;
      if (typeof cb === 'function') {
        try { cb(!!ok); } catch (e) {}
      }
    }
    var toss = getToss();
    if (!toss || !toss.Game || typeof toss.Game.setLeaderboardScore !== 'function') {
      done(false);
      return;
    }
    var n = Math.floor(Number(score));
    if (!isFinite(n) || n < 0) n = 0;
    try {
      var p = toss.Game.setLeaderboardScore({ score: String(n) });
      if (p && typeof p.then === 'function') {
        p.then(function (res) {
          done(!!(res && res.statusCode === 'SUCCESS'));
        }, function () {
          done(false);
        });
      } else {
        done(!!(p && p.statusCode === 'SUCCESS'));
      }
    } catch (e) {
      done(false);
    }
  }

  function openLeaderboard() {
    var toss = getToss();
    if (!toss || !toss.Game || typeof toss.Game.openLeaderboard !== 'function') return false;
    try {
      var p = toss.Game.openLeaderboard();
      if (p && typeof p.then === 'function') {
        p.then(function () {}, function () {});
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  // 링크 미리보기 그림(share/ 폴더)을 올려 둔 자리. https://로 시작하고 /로 끝난다.
  // 미니앱 묶음 안의 파일은 출시한 뒤에도 토스 밖에서 열리지 않아(카카오톡이 못 읽는다) 따로 공개된 자리가 필요하다.
  // 비어 있으면 그림 주소를 넣지 않고, 토스가 앱 아이콘과 이름으로 만든 기본 그림이 뜬다.
  var SHARE_BASE = 'https://raw.githubusercontent.com/xshoner/infinity-castle/main/share/';

  function publicUrl(file) {
    return /^https:\/\/.+\/$/.test(SHARE_BASE) ? SHARE_BASE + file : null;
  }

  /* 친구 도전장: 자랑하기 링크에 층수를 넣어 보내고(?beat=층), 그 링크로 들어오면 그 층수를 읽는다. 없거나 이상하면 0 */
  var BEAT_MAX = 3000;
  function beatOf(url) {
    var m = /[?&]beat=(\d{1,4})(?:[&#]|$)/.exec(String(url || ''));
    var n = m ? parseInt(m[1], 10) : 0;
    return (n >= 5 && n <= BEAT_MAX) ? n : 0;
  }

  function beatFloor() {
    var n = 0;
    try {
      var toss = getToss();
      if (toss && toss.Environment) n = beatOf(toss.Environment.initialURL);
    } catch (e) {}
    try { if (!n && typeof window !== 'undefined' && window.location) n = beatOf(window.location.search); } catch (e2) {}
    return n;
  }

  /* 자랑하기: 토스 공유 → 기기 공유 → 글 복사. 결과 'shared' | 'copied' | 'cancel'(스스로 닫음) | null(실패)
   * opt.image: 링크 미리보기에 띄울 그림 파일 이름(토스), opt.file: 함께 보낼 그림 파일(기기 공유) */
  function share(text, cb, opt) {
    var called = false;
    function done(how) {
      if (called) return;
      called = true;
      if (typeof cb === 'function') cb(how);
    }
    function send(p, how, next) {
      if (p && typeof p.then === 'function') p.then(function () { done(how); }, next);
      else done(how);
    }
    var toss = getToss();
    try {
      if (toss && toss.Share && typeof toss.Share.sendMessage === 'function') {
        var tell = function (link) {
          try {
            send(toss.Share.sendMessage({ message: text + (link ? '\n' + link : '') }), 'shared', function () { done(null); });
          } catch (e0) { done(null); }
        };
        if (typeof toss.Share.createLink === 'function') {
          var link = { path: 'intoss://infinity-castle' + (opt && opt.beat >= 5 ? '?beat=' + Math.min(BEAT_MAX, opt.beat) : '') };
          var pic = opt && opt.image ? publicUrl(opt.image) : null;
          var plain = function () { toss.Share.createLink(link).then(tell, function () { tell(''); }); };
          // 그림을 못 붙이는 앱이면 링크만 보낸다
          if (pic) toss.Share.createLink({ path: link.path, ogImageUrl: pic }).then(tell, plain);
          else plain();
        } else {
          tell('');
        }
        return;
      }
      var nav = typeof navigator !== 'undefined' ? navigator : null;
      if (nav && typeof nav.share === 'function') {
        var pack = { text: text };
        if (opt && opt.file && nav.canShare && nav.canShare({ files: [opt.file] })) pack.files = [opt.file];
        send(nav.share(pack), 'shared', function (e) { done(e && e.name === 'AbortError' ? 'cancel' : null); });
      } else if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
        send(nav.clipboard.writeText(text), 'copied', function () { done(null); });
      } else {
        done(null);
      }
    } catch (e) {
      done(null);
    }
  }

  // 그림 저장: 토스는 기기 사진·파일로, 브라우저는 내려받기로. cb(성공)
  function saveImage(dataUrl, name, cb) {
    var toss = getToss();
    var f = toss && toss.File && toss.File.saveBase64;
    try {
      if (toss) {
        if (typeof f !== 'function' || (f.isSupported && !f.isSupported())) { cb(false); return; }
        f({ data: dataUrl.slice(dataUrl.indexOf(',') + 1), fileName: name, mimeType: 'image/jpeg' })
          .then(function () { cb(true); }, function () { cb(false); });
        return;
      }
      var a = getDoc().createElement('a');
      a.href = dataUrl;
      a.download = name;
      a.click();
      cb(true);
    } catch (e) {
      cb(false);
    }
  }

  /* 인앱결제 연결(지금은 파는 상품이 없어 부르지 않는다 — HBShop.OPEN)
   * grant(sku, orderId)는 저장까지 끝낸 뒤 true를 돌려준다. */
  function buy(sku, grant, cb) {
    var toss = getToss();
    var f = toss && toss.IAP && toss.IAP.createOneTimePurchaseOrder;
    var off = null;
    function end(ok) {
      if (typeof off === 'function') off();
      off = null;
      cb(ok);
    }
    if (typeof f !== 'function' || (f.isSupported && !f.isSupported())) { cb(false); return; }
    try {
      off = f({
        options: { sku: sku, processProductGrant: function (o) { return grant(sku, o.orderId); } },
        onEvent: function () { end(true); },
        onError: function () { end(false); }
      });
    } catch (e) {
      cb(false);
    }
  }

  // 돈은 냈는데 못 받은 주문을 다시 지급한다(켤 때 한 번)
  function restoreOrders(grant) {
    var toss = getToss();
    var iap = toss && toss.IAP;
    if (!iap || typeof iap.getPendingOrders !== 'function') return;
    try {
      iap.getPendingOrders().then(function (r) {
        var list = (r && r.orders) || [];
        for (var i = 0; i < list.length; i++) {
          if (grant(list[i].sku, list[i].orderId)) {
            iap.completeProductGrant({ params: { orderId: list[i].orderId } }).then(null, function () {});
          }
        }
      }, function () {});
    } catch (e) {}
  }

  /* ---------- 보상형 광고: 미리 불러와 두고(adLoad) 버튼을 누르면 보여 준다(adShow) ----------
   * 보상은 userEarnedReward가 온 때만 준다. 닫힘 신호(dismissed)를 보내지 않는 옛 앱이 있어,
   * 보상을 받은 뒤 우리 화면을 다시 만지거나 12초가 지나면 닫힌 것으로 본다. */
  var ad = {state: 'none', group: '', tries: 0, fns: []};

  function adApi(name) {
    var toss = getToss();
    var f = toss && toss.Ads && toss.Ads[name];
    if (typeof f !== 'function') return null;
    try { return (!f.isSupported || f.isSupported()) ? f : null; } catch (e) { return null; }
  }

  function adSet(st) {
    if (ad.state === st) return;
    ad.state = st;
    emitList(ad.fns);
  }

  function adLoad(group) {
    if (ad.state !== 'none' || !group) return;
    /*DEBUG-BEGIN*/
    if (kind() === 'web') { ad.group = group; adSet('ready'); return; }
    /*DEBUG-END*/
    var f = adApi('loadFullScreenAd');
    if (!f || !adApi('showFullScreenAd')) return;
    var off = null;
    function drop() { try { if (typeof off === 'function') off(); } catch (e) {} off = null; }
    ad.group = group;
    adSet('loading');
    try {
      off = f({
        options: { adGroupId: group },
        onEvent: function (e) {
          if (!e || e.type !== 'loaded' || ad.state !== 'loading') return;
          ad.tries = 0;
          adSet('ready');
          setTimeout(drop, 0);
        },
        onError: function () {
          if (ad.state !== 'loading') return;
          setTimeout(drop, 0);
          adSet('none');
          // 채울 광고가 없을 때가 있다. 조금씩 늦춰 네 번까지만 다시 부른다
          ad.tries += 1;
          if (ad.tries <= 4) setTimeout(function () { adLoad(group); }, 15000 * ad.tries);
        }
      });
    } catch (e) {
      adSet('none');
    }
  }

  function onAdChange(fn) { if (typeof fn === 'function') ad.fns.push(fn); }

  // cb(보상을 받았는지). 끝나면 다음 광고를 미리 불러온다
  function adShow(cb) {
    if (ad.state !== 'ready') { cb(false); return; }
    var group = ad.group;
    var earned = false;
    var ended = false;
    var off = null;
    var timer = null;
    var w = getWin();
    function touched() { if (earned) end(); }
    function end() {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      if (w && w.removeEventListener) w.removeEventListener('pointerdown', touched, true);
      setTimeout(function () { try { if (typeof off === 'function') off(); } catch (e) {} }, 0);
      adSet('none');
      cb(earned);
      adLoad(group);
    }
    adSet('showing');
    /*DEBUG-BEGIN*/
    if (kind() === 'web') { setTimeout(function () { earned = !(w && w.__HB_AD_FAIL); end(); }, 700); return; }
    /*DEBUG-END*/
    if (w && w.addEventListener) w.addEventListener('pointerdown', touched, true);
    try {
      off = adApi('showFullScreenAd')({
        options: { adGroupId: group },
        onEvent: function (e) {
          var t = e && e.type;
          if (t === 'userEarnedReward') {
            earned = true;
            timer = setTimeout(end, 12000);
          } else if (t === 'dismissed' || t === 'failedToShow') {
            end();
          }
        },
        onError: end
      });
    } catch (e) {
      end();
    }
  }

  /* 파는 값은 토스가 알려 주는 글(예: 1,100원)을 그대로 보여 준다. cb({sku: 값}) */
  function prices(cb) {
    var toss = getToss();
    var f = toss && toss.IAP && toss.IAP.getProductItemList;
    if (typeof f !== 'function') { cb({}); return; }
    try {
      f().then(function (r) {
        var out = {};
        var list = (r && r.products) || [];
        for (var i = 0; i < list.length; i++) out[list[i].sku] = String(list[i].displayAmount || '');
        cb(out);
      }, function () { cb({}); });
    } catch (e) {
      cb({});
    }
  }

  function onHide(fn) {
    if (typeof fn === 'function') hideFns.push(fn);
  }

  function onShow(fn) {
    if (typeof fn === 'function') showFns.push(fn);
  }

  function onBack(fn) {
    if (typeof fn !== 'function') return;
    backFns.push(fn);
    bindBackBridge();
  }

  function close() {
    var toss = getToss();
    if (!toss || !toss.Screen || typeof toss.Screen.close !== 'function') return false;
    try {
      var p = toss.Screen.close();
      if (p && typeof p.then === 'function') {
        p.then(function () {}, function () {});
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  // 토스가 주는 사용자 식별키(미니앱마다 다른 임의의 문자열). 못 받으면 ''. 기록에 남기거나 밖으로 보내지 않는다
  function userKey(cb) {
    var called = false;
    function done(v) {
      if (called) return;
      called = true;
      cb(typeof v === 'string' && v.length <= 256 ? v : '');
    }
    var toss = getToss();
    var u = toss && toss.User;
    if (!u || typeof u.getAnonymousKey !== 'function') { done(''); return; }
    try {
      var ask = u.getAnonymousKey;
      if (typeof ask.isSupported === 'function' && !ask.isSupported()) { done(''); return; }
      setTimeout(function () { done(''); }, USER_KEY_MS);
      u.getAnonymousKey().then(function (r) { done(r && r.hash); }, function () { done(''); });
    } catch (e) {
      done('');
    }
  }

  function storage() {
    var toss = getToss();
    var hasTossSt = !!(toss && toss.Storage &&
      typeof toss.Storage.getItem === 'function' &&
      typeof toss.Storage.setItem === 'function');

    if (hasTossSt) {
      return {
        get: function (key, cb) {
          var called = false;
          function done(err, val) {
            if (called) return;
            called = true;
            if (typeof cb === 'function') cb(err, val);
          }
          try {
            var p = toss.Storage.getItem(String(key));
            if (p && typeof p.then === 'function') {
              p.then(function (v) {
                done(null, (v === undefined || v === null) ? null : String(v));
              }, function (err) {
                done(err || new Error('storage get failed'), null);
              });
            } else {
              done(null, (p === undefined || p === null) ? null : String(p));
            }
          } catch (e) {
            done(e, null);
          }
        },
        set: function (key, value, cb) {
          var called = false;
          function done(err) {
            if (called) return;
            called = true;
            if (typeof cb === 'function') cb(err);
          }
          try {
            var p = toss.Storage.setItem(String(key), String(value));
            if (p && typeof p.then === 'function') {
              p.then(function () {
                done(null);
              }, function (err) {
                done(err || new Error('storage set failed'));
              });
            } else {
              done(null);
            }
          } catch (e) {
            done(e);
          }
        }
      };
    }

    return {
      get: function (key, cb) {
        if (typeof cb !== 'function') return;
        try {
          var w = getWin();
          if (!w || !w.localStorage) {
            cb(new Error('localStorage unavailable'), null);
            return;
          }
          var v = w.localStorage.getItem(String(key));
          cb(null, (v === undefined || v === null) ? null : String(v));
        } catch (e) {
          cb(e, null);
        }
      },
      set: function (key, value, cb) {
        try {
          var w = getWin();
          if (!w || !w.localStorage) {
            if (typeof cb === 'function') cb(new Error('localStorage unavailable'));
            return;
          }
          w.localStorage.setItem(String(key), String(value));
          if (typeof cb === 'function') cb(null);
        } catch (e) {
          if (typeof cb === 'function') cb(e);
        }
      }
    };
  }

  return {
    init: init,
    kind: kind,
    userKey: userKey,
    log: log,
    holdLog: holdLog,
    flushLog: flushLog,
    submitScore: submitScore,
    openLeaderboard: openLeaderboard,
    share: share,
    beatFloor: beatFloor,
    setShareBase: function (u) { SHARE_BASE = String(u || ''); },
    saveImage: saveImage,
    buy: buy,
    restoreOrders: restoreOrders,
    prices: prices,
    adLoad: adLoad,
    adState: function () { return ad.state; },
    adShow: adShow,
    onAdChange: onAdChange,
    onHide: onHide,
    onShow: onShow,
    onBack: onBack,
    close: close,
    storage: storage
  };
})();

var HBSave = (function () {
  'use strict';

  var SAVE_KEY = 'hb4.save';
  var LOAD_TIMEOUT_MS = 1500;
  var MAX_RECENT = 5;

  /* 사용자 식별키로 기록을 나눈다. 저장 안의 uid가 그 기록의 주인이다.
   * 처음 쓴 사람은 원래 칸(SAVE_KEY)을, 같은 휴대폰에서 다른 토스 계정으로 들어온 사람은 'SAVE_KEY@식별키' 칸을 쓴다.
   * 식별키를 못 받으면 마지막에 쓰던 칸으로 그대로 시작한다. */
  var SLOT_KEY = 'hb4.slot';
  var slot = SAVE_KEY;
  var uid = '';

  var tossReadOk = false;
  var remoteBaseline = null;
  var pendingCommit = null;

  function isArray(v) {
    return Object.prototype.toString.call(v) === '[object Array]';
  }

  function toNonNegInt(v) {
    if (typeof v === 'string') {
      if (v === '') return 0;
      v = Number(v);
    }
    if (typeof v !== 'number' || !isFinite(v) || isNaN(v)) return 0;
    v = Math.floor(v);
    return v > 0 ? v : 0;
  }

  function toUid(v) { return typeof v === 'string' && v.length <= 256 ? v : ''; }

  function toGauge(v) {
    var n = toNonNegInt(v);
    return n > 100 ? 100 : n;
  }

  function validIntInRange(v, min, max) {
    if (typeof v !== 'number' || !isFinite(v) || Math.floor(v) !== v) return 0;
    return (v >= min && v <= max) ? v : 0;
  }

  function normalizeSupport(raw) {
    if (!raw || typeof raw !== 'object' || isArray(raw)) {
      return { t: 0, s: 0, b: 0, k: 0 };
    }
    return {
      t: validIntInRange(raw.t, 0, 7199),
      s: validIntInRange(raw.s, 0, 5),
      b: validIntInRange(raw.b, 0, 4),
      k: validIntInRange(raw.k, 0, 624)
    };
  }

  function getStages() {
    try {
      if (typeof HBStages !== 'undefined' && HBStages && typeof HBStages === 'object') return HBStages;
      if (typeof window !== 'undefined' && window.HBStages && typeof window.HBStages === 'object') return window.HBStages;
    } catch (e) {}
    return null;
  }

  function isValidStageId(id) {
    if (typeof id !== 'string' || !id) return false;
    if (id === '__proto__' || id === 'constructor' || id === 'prototype') return false;
    var st = getStages();
    if (st && typeof st.get === 'function') {
      var q = st.get(id);
      return !!(q && typeof q === 'object' && q.id === id);
    }
    return /^[1-9]\d*-[1-9]\d*$/.test(id);
  }

  function popcount3(bits) {
    var b = toNonNegInt(bits) & 7;
    return ((b & 1) ? 1 : 0) + ((b & 2) ? 1 : 0) + ((b & 4) ? 1 : 0);
  }

  function hasTossStorage() {
    try {
      var t = (typeof window !== 'undefined' && window.HBToss && typeof window.HBToss === 'object') ? window.HBToss : null;
      return !!(t && t.Storage && typeof t.Storage.getItem === 'function' && typeof t.Storage.setItem === 'function');
    } catch (e) {
      return false;
    }
  }

  function lsGet(key) {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return null;
      var v = window.localStorage.getItem(String(key));
      return (v === undefined || v === null) ? null : String(v);
    } catch (e) {
      return null;
    }
  }

  function lsSet(key, val) {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return false;
      window.localStorage.setItem(String(key), String(val));
      return true;
    } catch (e) {
      return false;
    }
  }

  function defaults() {
    return {
      schema: 2,
      uid: '',
      bestScore: 0,
      bestFloor: 0,
      plays: 0,
      totalFloors: 0,
      bestCombo: 0,
      coins: 0,
      recentRuns: [],
      sound: true,
      bgm: true,
      vibrate: true,
      carryCombo: 0,
      stages: {},
      gauge: 0,
      support: { t: 0, s: 0, b: 0, k: 0 },
      tutorialDone: false,
      stagePlays: 0,
      spent: 0,
      skin: 'wood',
      skins: ['wood'],
      daily: { d: '', c: 0 },
      perks: { w: 0, g: 0, p: 0 },
      quest: { d: '', p: [0, 0, 0], g: 0 },
      att: { n: 0, last: '' },
      ach: [],
      badges: [],
      stat: { p: 0, i: 0, b: 0 },
      rank: 0,
      tix: { got: 0, used: 0, d: '', g: 0 },
      own: [],
      orders: [],
      ad: { d: '', c: 0, b: 0, x: 0 },
      bst: { got: {}, used: {}, arm: [] }
    };
  }

  /* ---------- 저장 칸 (꾸미기·성 키우기·할 일·출석·업적·등급) ---------- */
  function objOf(v) { return (v && typeof v === 'object' && !isArray(v)) ? v : {}; }

  function toDay(v) { return (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v)) ? v : ''; }

  function idList(raw, first) {
    var out = first ? [first] : [];
    if (!isArray(raw)) return out;
    for (var i = 0; i < raw.length && out.length < 60; i++) {
      if (typeof raw[i] === 'string' && /^[a-z0-9]{1,16}$/.test(raw[i]) && out.indexOf(raw[i]) < 0) out.push(raw[i]);
    }
    return out;
  }

  // 지급을 마친 주문 번호(최근 200건)
  function orderList(raw) {
    var out = [];
    if (!isArray(raw)) return out;
    for (var i = 0; i < raw.length; i++) {
      if (typeof raw[i] === 'string' && raw[i] && raw[i].length <= 100 && out.indexOf(raw[i]) < 0) out.push(raw[i]);
    }
    return out.slice(-200);
  }

  function perkStep(v) { return Math.min(HBCore.CFG.PERK_MAX, toNonNegInt(v)); }

  function normalizeMeta(d, any) {
    var o = objOf(any.daily);
    d.spent = toNonNegInt(any.spent);
    d.skins = idList(any.skins, 'wood');
    d.skin = d.skins.indexOf(any.skin) >= 0 ? any.skin : 'wood';
    d.daily = { d: toDay(o.d), c: o.c ? 1 : 0 };
    o = objOf(any.perks);
    d.perks = { w: perkStep(o.w), g: perkStep(o.g), p: perkStep(o.p) };
    o = objOf(any.quest);
    var p = isArray(o.p) ? o.p : [];
    d.quest = { d: toDay(o.d), p: [toNonNegInt(p[0]), toNonNegInt(p[1]), toNonNegInt(p[2])], g: toNonNegInt(o.g) & 15 };
    o = objOf(any.att);
    d.att = { n: toNonNegInt(o.n), last: toDay(o.last) };
    d.ach = idList(any.ach, null);
    d.badges = idList(any.badges, null);
    o = objOf(any.stat);
    d.stat = { p: toNonNegInt(o.p), i: toNonNegInt(o.i), b: toNonNegInt(o.b) };
    d.rank = Math.min(9, toNonNegInt(any.rank));
    o = objOf(any.tix);
    d.tix = { got: toNonNegInt(o.got), used: toNonNegInt(o.used), d: toDay(o.d), g: toNonNegInt(o.g) };
    d.own = idList(any.own, null);
    d.orders = orderList(any.orders);
    o = objOf(any.ad);
    d.ad = { d: toDay(o.d), c: toNonNegInt(o.c), b: toNonNegInt(o.b), x: toNonNegInt(o.x) };
    o = objOf(any.bst);
    d.bst = { got: boostMap(o.got), used: boostMap(o.used), arm: idList(o.arm, null).filter(HBCore.isBoost) };
    return d;
  }

  // 출발 아이템마다의 개수
  function boostMap(raw) {
    var o = objOf(raw);
    var out = {};
    for (var i = 0; i < HBCore.BOOSTS.length; i++) out[HBCore.BOOSTS[i]] = toNonNegInt(o[HBCore.BOOSTS[i]]);
    return out;
  }

  function maxMap(x, y) {
    var out = {};
    for (var k in x) if (Object.prototype.hasOwnProperty.call(x, k)) out[k] = Math.max(x[k], y[k] || 0);
    return out;
  }

  // 날짜가 다르면 나중 날짜, 같으면 큰 값
  function mergeDays(x, y, same) {
    if (x.d !== y.d) return x.d > y.d ? x : y;
    return same(x, y);
  }

  function mergeMeta(out, na, nb, a) {
    // 번 총합과 쓴 총합을 따로 맞춘다. 그래야 쓴 스타가 되살아나지 않는다.
    out.spent = Math.max(na.spent, nb.spent);
    out.coins = Math.max(0, Math.max(na.coins + na.spent, nb.coins + nb.spent) - out.spent);
    out.skins = idList(na.skins.concat(nb.skins), 'wood');
    out.skin = typeof a.skin === 'string' ? na.skin : nb.skin;
    out.daily = mergeDays(na.daily, nb.daily, function (x, y) {
      return { d: x.d, c: x.c | y.c };
    });
    out.quest = mergeDays(na.quest, nb.quest, function (x, y) {
      return { d: x.d, p: [Math.max(x.p[0], y.p[0]), Math.max(x.p[1], y.p[1]), Math.max(x.p[2], y.p[2])], g: x.g | y.g };
    });
    out.att = { n: Math.max(na.att.n, nb.att.n), last: na.att.last > nb.att.last ? na.att.last : nb.att.last };
    out.ach = idList(na.ach.concat(nb.ach), null);
    out.badges = idList(na.badges.concat(nb.badges), null);
    out.stat = {
      p: Math.max(na.stat.p, nb.stat.p), i: Math.max(na.stat.i, nb.stat.i),
      b: Math.max(na.stat.b, nb.stat.b)
    };
    out.perks = maxMap(na.perks, nb.perks);
    out.rank = Math.max(na.rank, nb.rank);
    var day = mergeDays(na.tix, nb.tix, function (x, y) { return { d: x.d, g: Math.max(x.g, y.g) }; });
    out.tix = { got: Math.max(na.tix.got, nb.tix.got), used: Math.max(na.tix.used, nb.tix.used), d: day.d, g: day.g };
    out.own = idList(na.own.concat(nb.own), null);
    out.orders = orderList(nb.orders.concat(na.orders));
    out.ad = mergeDays(na.ad, nb.ad, function (x, y) { return { d: x.d, c: Math.max(x.c, y.c), b: Math.max(x.b, y.b), x: Math.max(x.x, y.x) }; });
    out.bst = { got: maxMap(na.bst.got, nb.bst.got), used: maxMap(na.bst.used, nb.bst.used), arm: a.bst ? na.bst.arm : nb.bst.arm };
    return out;
  }

  function normalizeStages(raw) {
    var out = {};
    if (!raw || typeof raw !== 'object' || isArray(raw)) return out;
    for (var k in raw) {
      if (!Object.prototype.hasOwnProperty.call(raw, k)) continue;
      if (!isValidStageId(k)) continue;
      var e = raw[k];
      if (!e || typeof e !== 'object' || isArray(e)) continue;
      out[k] = {
        s: toNonNegInt(e.s) & 7,
        f: toNonNegInt(e.f),
        k: !!e.k
      };
    }
    return out;
  }

  function normalizeRuns(raw) {
    var out = [];
    if (!isArray(raw)) return out;
    var lim = raw.length < MAX_RECENT ? raw.length : MAX_RECENT;
    for (var i = 0; i < lim; i++) {
      var r = raw[i];
      if (!r || typeof r !== 'object') continue;
      out.push({
        s: toNonNegInt(r.s),
        f: toNonNegInt(r.f),
        c: toNonNegInt(r.c),
        d: typeof r.d === 'string' ? r.d : ''
      });
    }
    return out;
  }

  function normalize(any) {
    var d = defaults();
    if (!any || typeof any !== 'object' || isArray(any)) return d;
    d.uid = toUid(any.uid);
    d.bestScore = toNonNegInt(any.bestScore);
    d.bestFloor = toNonNegInt(any.bestFloor);
    d.plays = toNonNegInt(any.plays);
    d.totalFloors = toNonNegInt(any.totalFloors);
    d.bestCombo = toNonNegInt(any.bestCombo);
    d.coins = toNonNegInt(any.coins);
    d.recentRuns = normalizeRuns(any.recentRuns);
    d.sound = typeof any.sound === 'boolean' ? any.sound : true;
    d.bgm = typeof any.bgm === 'boolean' ? any.bgm : true;
    d.vibrate = typeof any.vibrate === 'boolean' ? any.vibrate : true;
    d.carryCombo = toNonNegInt(any.carryCombo);
    d.stages = normalizeStages(any.stages);
    d.gauge = toGauge(any.gauge);
    d.support = normalizeSupport(any.support);
    d.tutorialDone = typeof any.tutorialDone === 'boolean' ? any.tutorialDone : false;
    d.stagePlays = toNonNegInt(any.stagePlays);
    return normalizeMeta(d, any);
  }

  function fromLegacy(getter) {
    function get(k) {
      if (typeof getter !== 'function') return null;
      try {
        var v = getter(k);
        return (v === undefined || v === null) ? null : String(v);
      } catch (e) {
        return null;
      }
    }
    function readInt(key, oldKey) {
      var v = get(key);
      if (v === null && oldKey) v = get(oldKey);
      var n = parseInt(v, 10);
      return (n > 0) ? n : 0;
    }

    var runs = [];
    try {
      var rawRuns = get('stack_recent_runs');
      if (rawRuns) {
        var parsed = JSON.parse(rawRuns);
        if (isArray(parsed)) runs = parsed.slice(0, MAX_RECENT);
      }
    } catch (e) {
      runs = [];
    }

    return normalize({
      schema: 2,
      bestScore: readInt('stack_best_score', 'hb2.best'),
      bestFloor: readInt('stack_best_floor', 'hb2.bestFloor'),
      plays: readInt('stack_total_plays', 'hb2.plays'),
      totalFloors: readInt('stack_total_floors', 'hb2.totalFloors'),
      bestCombo: readInt('stack_best_combo', null),
      coins: readInt('stack_coins', 'hb2.coins'),
      recentRuns: runs,
      sound: get('stack_sound') !== '0',
      vibrate: get('stack_vibrate') !== '0',
      carryCombo: 0,
      stages: {},
      gauge: 0,
      tutorialDone: false,
      stagePlays: 0
    });
  }

  function mergeStages(rawA, naStages, nbStages) {
    var out = {};
    var k;
    for (k in nbStages) {
      if (!Object.prototype.hasOwnProperty.call(nbStages, k)) continue;
      var eb = nbStages[k];
      out[k] = { s: eb.s, f: eb.f, k: eb.k };
    }
    var rawAStages = (rawA && rawA.stages && typeof rawA.stages === 'object' && !isArray(rawA.stages)) ? rawA.stages : null;
    for (k in naStages) {
      if (!Object.prototype.hasOwnProperty.call(naStages, k)) continue;
      var ea = naStages[k];
      if (Object.prototype.hasOwnProperty.call(out, k)) {
        var cur = out[k];
        var rawEntry = (rawAStages && Object.prototype.hasOwnProperty.call(rawAStages, k)) ? rawAStages[k] : null;
        var hasAF = !!(rawEntry && typeof rawEntry === 'object' && rawEntry.f !== undefined && rawEntry.f !== null);
        out[k] = {
          s: (ea.s | cur.s) & 7,
          f: hasAF ? ea.f : cur.f,
          k: !!(ea.k || cur.k)
        };
      } else {
        out[k] = { s: ea.s, f: ea.f, k: ea.k };
      }
    }
    return out;
  }

  function merge(a, b) {
    var nb = normalize(b);
    if (!a || typeof a !== 'object' || isArray(a)) return nb;
    var na = normalize(a);
    return mergeMeta({
      schema: 2,
      uid: na.uid || nb.uid,
      bestScore: Math.max(na.bestScore, nb.bestScore),
      bestFloor: Math.max(na.bestFloor, nb.bestFloor),
      plays: Math.max(na.plays, nb.plays),
      totalFloors: Math.max(na.totalFloors, nb.totalFloors),
      bestCombo: Math.max(na.bestCombo, nb.bestCombo),
      coins: Math.max(na.coins, nb.coins),
      recentRuns: na.recentRuns.length > 0 ? na.recentRuns.slice(0, MAX_RECENT) : nb.recentRuns.slice(0, MAX_RECENT),
      sound: typeof a.sound === 'boolean' ? a.sound : nb.sound,
      bgm: typeof a.bgm === 'boolean' ? a.bgm : nb.bgm,
      vibrate: typeof a.vibrate === 'boolean' ? a.vibrate : nb.vibrate,
      carryCombo: (a.carryCombo !== undefined && a.carryCombo !== null) ? na.carryCombo : nb.carryCombo,
      stages: mergeStages(a, na.stages, nb.stages),
      gauge: (a.gauge !== undefined && a.gauge !== null) ? na.gauge : nb.gauge,
      support: (a.support && typeof a.support === 'object' && !isArray(a.support))
        ? { t: na.support.t, s: na.support.s, b: na.support.b, k: na.support.k }
        : { t: nb.support.t, s: nb.support.s, b: nb.support.b, k: nb.support.k },
      tutorialDone: !!(na.tutorialDone || nb.tutorialDone),
      stagePlays: Math.max(na.stagePlays, nb.stagePlays)
    }, na, nb, a);
  }

  function starCount(save, world) {
    if (!save || typeof save !== 'object') return 0;
    var stages = save.stages;
    if (!stages || typeof stages !== 'object' || isArray(stages)) return 0;
    var filterWorld = (world !== undefined && world !== null);
    var total = 0;
    var st = getStages();
    if (st && isArray(st.list)) {
      for (var i = 0; i < st.list.length; i++) {
        var q = st.list[i];
        if (!q || typeof q.id !== 'string') continue;
        if (filterWorld && q.world !== world) continue;
        if (!Object.prototype.hasOwnProperty.call(stages, q.id)) continue;
        var e = stages[q.id];
        if (!e || typeof e !== 'object') continue;
        total += popcount3(e.s);
      }
      return total;
    }
    for (var k in stages) {
      if (!Object.prototype.hasOwnProperty.call(stages, k)) continue;
      if (!isValidStageId(k)) continue;
      if (filterWorld) {
        var dash = k.indexOf('-');
        var w = dash > 0 ? parseInt(k.slice(0, dash), 10) : 0;
        if (w !== world) continue;
      }
      var entry = stages[k];
      if (!entry || typeof entry !== 'object') continue;
      total += popcount3(entry.s);
    }
    return total;
  }

  function worldNeedStars(st, worldNo) {
    if (st && isArray(st.worlds)) {
      for (var i = 0; i < st.worlds.length; i++) {
        var w = st.worlds[i];
        if (w && w.no === worldNo && typeof w.needStars === 'number') {
          return w.needStars > 0 ? w.needStars : 0;
        }
      }
    }
    return worldNo === 2 ? 14 : 0;
  }

  function isStageCleared(save, id) {
    if (!save || typeof save !== 'object') return false;
    var stages = save.stages;
    if (!stages || typeof stages !== 'object' || isArray(stages)) return false;
    if (!Object.prototype.hasOwnProperty.call(stages, id)) return false;
    var e = stages[id];
    if (!e || typeof e !== 'object') return false;
    return !!(toNonNegInt(e.s) & 1);
  }

  function isStagePassed(save, id) {
    if (!save || typeof save !== 'object') return false;
    var stages = save.stages;
    if (!stages || typeof stages !== 'object' || isArray(stages)) return false;
    if (!Object.prototype.hasOwnProperty.call(stages, id)) return false;
    var e = stages[id];
    if (!e || typeof e !== 'object') return false;
    return !!((toNonNegInt(e.s) & 1) || e.k);
  }

  function unlocked(save, id) {
    if (typeof id !== 'string' || !id) return false;
    var st = getStages();
    if (!st || !isArray(st.list) || st.list.length === 0) {
      return id === '1-1';
    }
    var idx = -1;
    for (var i = 0; i < st.list.length; i++) {
      if (st.list[i] && st.list[i].id === id) {
        idx = i;
        break;
      }
    }
    if (idx < 0) return false;
    if (idx === 0) return true;
    var cur = st.list[idx];
    var prev = st.list[idx - 1];
    if (cur.world > 1 && prev.world < cur.world) {
      // 앞 장의 마지막 미션을 깨거나 왕관을 넉넉히 모으면 열린다
      if (isStageCleared(save, prev.id)) return true;
      var need = worldNeedStars(st, cur.world);
      var have = 0;
      for (var wNo = 1; wNo < cur.world; wNo++) {
        have += starCount(save, wNo);
      }
      return need > 0 && have >= need;
    }
    return isStagePassed(save, prev.id);
  }

  function endlessUnlocked(save) {
    return true;
  }

  function parseSaveObj(raw) {
    if (typeof raw !== 'string' || !raw) return null;
    try {
      var obj = JSON.parse(raw);
      if (obj && typeof obj === 'object' && !isArray(obj)) return obj;
    } catch (e) {}
    return null;
  }

  function readLocalSave() {
    var localObj = parseSaveObj(lsGet(slot));
    if (slot !== SAVE_KEY) return normalize(localObj);
    var legacy = fromLegacy(lsGet);
    return localObj ? merge(localObj, legacy) : legacy;
  }

  function ownerOf(raw) {
    var o = parseSaveObj(raw);
    return o ? toUid(o.uid) : '';
  }

  // 어느 칸을 쓸지 정한다. 이미 시작한 뒤(늦음)에는 칸을 옮기지 않는다
  function pickSlot(key, raw, late) {
    if (!key) return;
    var owner = ownerOf(raw) || ownerOf(lsGet(SAVE_KEY));
    var want = owner && owner !== key ? SAVE_KEY + '@' + key : SAVE_KEY;
    if (late && want !== slot) return;
    slot = want;
    uid = key;
    lsSet(SLOT_KEY, slot);
  }

  function load(cb) {
    var called = false;
    function finish(save) {
      if (called) return;
      called = true;
      if (typeof cb === 'function') cb(save);
    }

    slot = SAVE_KEY;
    uid = '';
    if (!hasTossStorage()) {
      finish(readLocalSave());
      return;
    }

    var last = lsGet(SLOT_KEY);
    if (last && last.indexOf(SAVE_KEY + '@') === 0) slot = last;

    var st = HBPlatform.storage();
    var timedOut = false;
    var timer = setTimeout(function () {
      timedOut = true;
      finish(readLocalSave());
    }, LOAD_TIMEOUT_MS);

    // 식별키와 원래 칸을 함께 부르고, 둘 다 오면 칸을 정해 읽는다
    var key = null;
    var base = null;
    function both() {
      if (key === null || !base) return;
      pickSlot(key, base[1], timedOut);
      if (slot === SAVE_KEY) got(base[0], base[1]);
      else st.get(slot, got);
    }
    HBPlatform.userKey(function (k) { key = k; both(); });
    st.get(SAVE_KEY, function (err, raw) { base = [err, raw]; both(); });

    function got(err, raw) {
      if (!timedOut) {
        try { clearTimeout(timer); } catch (e0) {}
      }
      var local = readLocalSave();
      if (err) {
        finish(local);
        return;
      }

      tossReadOk = true;
      var remoteObj = parseSaveObj(raw);
      if (remoteObj && local.uid && toUid(remoteObj.uid) && local.uid !== remoteObj.uid) local = defaults();
      remoteBaseline = remoteObj ? normalize(remoteObj) : null;

      if (!timedOut) {
        var ready = remoteObj ? merge(remoteObj, local) : local;
        // 주인이 아직 안 적힌 기록이면 바로 적어 둔다(예전 버전에서 쌓은 기록은 처음 들어온 사람 것이 된다)
        if (uid && ready.uid !== uid) { ready.uid = uid; commit(ready); }
        finish(ready);
        return;
      }

      // 늦은 읽기 성공: 콜백은 다시 부르지 않고, 대기 중이던 로컬 저장분이 있으면 병합 반영
      if (pendingCommit) {
        var flushed = remoteBaseline ? merge(pendingCommit, remoteBaseline) : normalize(pendingCommit);
        remoteBaseline = flushed;
        pendingCommit = null;
        try {
          if (uid) flushed.uid = uid;
          var json = JSON.stringify(flushed);
          lsSet(slot, json);
          st.set(slot, json, function () {});
        } catch (e1) {}
      }
    }
  }

  function commit(save, cb) {
    var called = false;
    function finish(ok) {
      if (called) return;
      called = true;
      if (typeof cb === 'function') cb(!!ok);
    }

    var clean = normalize(save);
    if (uid) clean.uid = uid;
    var useToss = hasTossStorage();

    if (useToss && !tossReadOk) {
      pendingCommit = clean;
      var localOnlyOk = false;
      try { localOnlyOk = lsSet(slot, JSON.stringify(clean)); } catch (e0) { localOnlyOk = false; }
      finish(localOnlyOk);
      return;
    }

    var toWrite = (useToss && remoteBaseline) ? merge(clean, remoteBaseline) : clean;
    if (useToss) {
      remoteBaseline = toWrite;
      pendingCommit = null;
    }

    var json = '';
    try {
      json = JSON.stringify(toWrite);
    } catch (e1) {
      finish(false);
      return;
    }

    var localOk = lsSet(slot, json);

    if (!useToss) {
      finish(localOk);
      return;
    }

    HBPlatform.storage().set(slot, json, function (err) {
      finish(!err);
    });
  }

  return {
    defaults: defaults,
    normalize: normalize,
    fromLegacy: fromLegacy,
    merge: merge,
    starCount: starCount,
    unlocked: unlocked,
    endlessUnlocked: endlessUnlocked,
    load: load,
    commit: commit
  };
})();
