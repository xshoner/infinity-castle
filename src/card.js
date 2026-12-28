/* 무한성 쌓기 — HBCard (자랑하기 그림 한 장, ES5)
 * 캔버스에 그리기만 한다. 크기는 1200×600(메신저 미리보기 비율).
 */
var HBCard = (function () {
  'use strict';

  var W = 1200, H = 600;
  var FONT = "'Jua','Pretendard','Apple SD Gothic Neo','Noto Sans KR','Malgun Gothic',sans-serif";

  function load(name, cb) {
    var u = typeof HBArt !== 'undefined' && HBArt && HBArt.url ? HBArt.url(name) : null;
    if (!u) { cb(null); return; }
    var im = new Image();
    im.onload = function () { cb(im); };
    im.onerror = function () { cb(null); };
    im.src = u;
  }

  function text(ctx, s, x, y, size, color, maxW) {
    ctx.font = '900 ' + size + 'px ' + FONT;
    while (maxW && size > 24 && ctx.measureText(s).width > maxW) {
      size -= 3;
      ctx.font = '900 ' + size + 'px ' + FONT;
    }
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(8, size * 0.17);
    ctx.strokeStyle = '#2B1838';
    ctx.strokeText(s, x, y);
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
  }

  // info: {floors, height, score, badge(이름표 id), mark(넘은 곳 이름), best(신기록이면 true)}
  function draw(canvas, info, done) {
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) { if (done) done(false); return; }
    var got = {}, left = 3;
    function one(key, name) {
      load(name, function (im) {
        got[key] = im;
        left -= 1;
        if (!left) paint();
      });
    }
    function paint() {
      if (got.bg) ctx.drawImage(got.bg, 0, 0, W, H);
      else {
        var g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#3B2A78');
        g.addColorStop(1, '#F08A5C');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      if (got.logo) {
        var lh = 150, lw = lh * got.logo.width / got.logo.height;
        if (lw > 380) { lw = 380; lh = lw * got.logo.height / got.logo.width; }
        ctx.drawImage(got.logo, 48, 30, lw, lh);
      } else text(ctx, '무한성 쌓기', 56, 120, 64, '#FFE9A8');
      text(ctx, info.height, 52, 338, 152, '#FFE169', 560);
      text(ctx, info.floors + '층 · ' + info.score + '점', 56, 418, 54, '#FFFFFF', 620);
      var tail = info.best ? '내 최고 기록!' : (info.mark ? info.mark + ' 돌파!' : '이번엔 어디까지 올라가볼까?');
      if (got.badge) ctx.drawImage(got.badge, 46, 452, 112, 112);
      text(ctx, tail, got.badge ? 176 : 56, 530, 50, '#FFFFFF', got.badge ? 500 : 620);
      if (done) done(true);
    }
    one('bg', 'share_bg.jpg');
    one('logo', 'title_logo.png');
    one('badge', info.badge ? 'badge_' + info.badge + '.png' : '');
  }

  return {draw: draw, W: W, H: H};
})();
