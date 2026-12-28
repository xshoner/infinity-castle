/* 한 뼘 쌓기 v5 — art.js (HBArt) ES5
 * 빌드 시 art/ 그림을 데이터 URL로 주입받아 제공한다. 그림이 없어도 안전하게 동작한다.
 */
var HBArt = (function () {
  'use strict';

  var MAP = /*ART-MAP-BEGIN*/{}/*ART-MAP-END*/;

  function has(name) {
    return typeof name === 'string' &&
      Object.prototype.hasOwnProperty.call(MAP, name) &&
      typeof MAP[name] === 'string' &&
      MAP[name].length > 0;
  }

  function url(name) {
    return has(name) ? MAP[name] : null;
  }

  function keys() {
    var out = [];
    for (var k in MAP) {
      if (Object.prototype.hasOwnProperty.call(MAP, k)) out.push(k);
    }
    return out;
  }

  return {
    has: has,
    url: url,
    keys: keys
  };
})();
