/* 무한성 쌓기 — HBShop (상점: 스타로 사는 물건, 나중에 열 현금 상품, ES5)
 * 스타 물건(GOODS)은 늘 열려 있다. 판 꾸미기와 성 키우기는 HBMeta에 있다.
 * 현금 상품(PRODUCTS)은 문을 닫아 두었다(OPEN = false). 닫혀 있으면 화면에 아무것도 나오지 않는다.
 * 열 때: 콘솔에 상품을 등록하고 sku를 채운 뒤 OPEN을 true로 바꾼다. 자세한 검토는 유료상품_검토.md.
 * 지급은 주문 번호로 한 번만 한다. 화면·결제창은 다루지 않는다.
 */
var HBShop = (function () {
  'use strict';

  var OPEN = false;
  var MAX_ORDERS = 200;

  /* give: tix 이어하기권 장수, boosts 출발 아이템 {id: 개수}, coins 스타, skins 판 꾸미기, flag 켜 둘 기능
   * price: 스타 값, once: 한 번만 살 수 있다, why: 살 까닭 한 줄, icon: 그림(아이템 id) */
  var GOODS = [
    {id: 'first', name: '첫 성벽 꾸러미', price: 400, give: {tix: 2, boosts: {shield: 2, five: 2}}, once: true, icon: 'five', tag: '처음 한 번', why: '이어하기권과 아이템을 반값에'},
    {id: 'tix1', name: '이어하기권', price: 200, give: {tix: 1}, icon: 'ticket', why: '떨어진 자리에서 이어 쌓아요'},
    {id: 'shield1', name: '보호막', price: 80, give: {boosts: {shield: 1}}, icon: 'shield', why: '방해를 막아 줘요'},
    {id: 'five1', name: '5단 블록', price: 100, give: {boosts: {five: 1}}, icon: 'five', why: '첫 판이 한 번에 5층'},
    {id: 'revive1', name: '부활권', price: 150, give: {boosts: {revive: 1}}, icon: 'revive', why: '실수를 한 번 지워요'},
    {id: 'pack', name: '출발 꾸러미', price: 700, give: {tix: 1, boosts: {shield: 3, five: 3, revive: 2}}, icon: 'five', why: '세 가지를 넉넉히 담았어요'}
  ];

  // 현금 상품. 스타를 채우거나 광고를 건너뛴다. 스타 값과 같은 물건을 현금으로 따로 팔지 않는다
  var PRODUCTS = [
    {id: 'star1', name: '스타 2,000', give: {coins: 2000}, icon: 'gold', why: '판 꾸미기 하나를 바로', sku: ''},
    {id: 'star2', name: '스타 7,000', give: {coins: 7000}, icon: 'gold', tag: '많이 사요', why: '성 키우기를 넉넉히', sku: ''},
    {id: 'star3', name: '스타 20,000', give: {coins: 20000}, icon: 'gold', why: '은하수 판까지 한 번에', sku: ''},
    {id: 'noads', name: '광고 건너뛰기', give: {flag: 'noads'}, once: true, icon: 'skip', why: '광고 없이 혜택을 바로 받아요 (하루 횟수는 같아요)', sku: ''}
  ];

  function find(list, key, v) {
    for (var i = 0; i < list.length; i++) if (v && list[i][key] === v) return list[i];
    return null;
  }

  function byId(id) { return find(PRODUCTS, 'id', id); }
  function bySku(sku) { return find(PRODUCTS, 'sku', sku); }
  function goodById(id) { return find(GOODS, 'id', id); }

  function owned(save, id) { return (save.own || []).indexOf(id) >= 0; }

  // 하나씩 살 때의 값을 더한 것. 꾸러미가 얼마나 싼지 보여 줄 때 쓴다
  function worth(p) {
    var g = p.give;
    var n = (g.tix || 0) * goodById('tix1').price;
    for (var b in g.boosts) if (Object.prototype.hasOwnProperty.call(g.boosts, b)) n += g.boosts[b] * goodById(b + '1').price;
    return n;
  }

  // 지금 진열할 스타 물건(한 번만 사는 것은 사고 나면 빠진다)
  function goods(save) {
    return GOODS.filter(function (p) { return !(p.once && owned(save, p.id)); });
  }

  // 지금 팔 수 있는 현금 상품. 닫혀 있으면 빈 목록이라 화면에도 나오지 않는다
  function list(save) {
    if (!OPEN) return [];
    return PRODUCTS.filter(function (p) { return p.sku && !(p.once && owned(save, p.id)); });
  }

  function put(save, p) {
    var g = p.give;
    if (g.tix) HBMeta.gainTicket(save, g.tix);
    if (g.coins) save.coins += g.coins;
    for (var b in g.boosts) if (Object.prototype.hasOwnProperty.call(g.boosts, b)) HBMeta.gainBoost(save, b, g.boosts[b]);
    if (p.once && !owned(save, p.id)) save.own.push(p.id);
  }

  // 스타로 산다. 결과: 'bought' | 'short' | 'owned' | null
  function buy(save, id) {
    var p = goodById(id);
    if (!p) return null;
    if (p.once && owned(save, id)) return 'owned';
    if (!HBMeta.spend(save, p.price)) return 'short';
    put(save, p);
    return 'bought';
  }

  // 결제한 것을 저장에 넣는다. 같은 주문이 다시 와도 한 번만 준다
  function grant(save, id, orderId) {
    var p = byId(id);
    var key = String(orderId || '');
    if (!p || !key) return false;
    if (save.orders.indexOf(key) >= 0) return true;
    put(save, p);
    save.orders.push(key);
    if (save.orders.length > MAX_ORDERS) save.orders = save.orders.slice(-MAX_ORDERS);
    return true;
  }

  function hasFlag(save, flag) {
    return PRODUCTS.some(function (p) { return p.give.flag === flag && owned(save, p.id); });
  }

  return {
    OPEN: OPEN, GOODS: GOODS, PRODUCTS: PRODUCTS, byId: byId, bySku: bySku, goodById: goodById,
    goods: goods, list: list, worth: worth, buy: buy, grant: grant, owned: owned, hasFlag: hasFlag
  };
})();
