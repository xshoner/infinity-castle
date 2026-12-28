/* 무한성 쌓기 — HBAds (광고 보고 받는 혜택의 종류와 하루 횟수, ES5)
 * 화면·광고창·시계는 다루지 않는다. 광고를 띄우는 일은 HBPlatform.adLoad/adShow가 한다.
 * 혜택을 더할 때: SLOTS에 한 줄, HBSave의 ad 칸에 key 하나, main.js의 watchAd 뒤 지급 한 갈래를 더한다.
 */
var HBAds = (function () {
  'use strict';

  // 토스는 스스로 찾아온 방문자가 500명을 넘어야 광고를 열어 준다(2026-12-26부터). 그때 콘솔에서 받은 보상형 광고 그룹 ID를
  // LIVE_ID에 넣고 다시 올린다. LIVE_ID가 비어 있으면 광고를 부르지 않고 광고 버튼도 모두 숨는다.
  // 광고 버튼을 시험할 때만 TEST_ADS를 true로 바꾼다(토스 공식 테스트 광고). 시험 중에 실제 ID를 쓰면 정책 위반이다.
  var LIVE_ID = '';
  var TEST_ADS = false;
  var TEST_ID = 'ait-ad-test-rewarded-id';

  // key: 저장 칸 이름, limit: 하루에 받을 수 있는 횟수
  var SLOTS = {
    'continue': {key: 'c', limit: 3, name: '이어 쌓기'},
    boost: {key: 'b', limit: 3, name: '출발 아이템'},
    coin2: {key: 'x', limit: 3, name: '스타 두 배'}
  };

  function left(save, slot, day) {
    var s = SLOTS[slot];
    if (!s) return 0;
    return Math.max(0, s.limit - (save.ad.d === day ? save.ad[s.key] : 0));
  }

  // 한 번 썼다고 적는다. 남은 횟수가 없으면 false
  function take(save, slot, day) {
    if (left(save, slot, day) <= 0) return false;
    if (save.ad.d !== day) save.ad = {d: day, c: 0, b: 0, x: 0};
    save.ad[SLOTS[slot].key] += 1;
    return true;
  }

  return {SLOTS: SLOTS, TEST_ID: TEST_ID, GROUP: LIVE_ID || (TEST_ADS ? TEST_ID : ''), left: left, take: take};
})();
