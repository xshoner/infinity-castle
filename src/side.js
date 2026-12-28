/* 무한성 쌓기 — HBSide (화면 양옆에 그리는 불기둥·돌풍·태풍, ES5)
 * 캔버스에 그리기만 한다. 규칙·상태·시계에 손대지 않는다. t는 흐른 초, k는 진하기(0~1).
 */
var HBSide = (function () {
  'use strict';

  var TAU = Math.PI * 2;

  // 번호마다 늘 같은 0~1 값
  function h(n) {
    var v = Math.sin(n * 127.1 + 11.7) * 43758.5453;
    return v - Math.floor(v);
  }

  function eachSide(ctx, W, fn) {
    ctx.save();
    fn(0);
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
    fn(1);
    ctx.restore();
  }

  function oneSide(ctx, W, side, fn) {
    ctx.save();
    if (side > 0) {
      ctx.translate(W, 0);
      ctx.scale(-1, 1);
    }
    fn(side > 0 ? 1 : 0);
    ctx.restore();
  }

  /* ---------- 불기둥: 벽을 따라 위로 치솟는 불꽃 혀 ---------- */
  var FLAME = [
    {c: '#C9240F', r: 1.00, l: 1.00, a: 0.88},
    {c: '#F4581A', r: 0.80, l: 0.84, a: 0.95},
    {c: '#FF9A22', r: 0.58, l: 0.64, a: 1},
    {c: '#FFD94A', r: 0.36, l: 0.44, a: 1},
    {c: '#FFF7CF', r: 0.17, l: 0.24, a: 0.95}
  ];
  var FL_STEP = 50;
  var FL_RISE = 88;

  function tongue(ctx, y, reach, len, sway) {
    ctx.moveTo(-8, y + len * 0.30);
    ctx.bezierCurveTo(reach * 0.75, y + len * 0.26, reach * 1.18, y - len * 0.08, reach * 0.70 + sway, y - len * 0.40);
    ctx.quadraticCurveTo(reach * 0.42 + sway, y - len * 0.68, reach * 0.62 + sway * 1.8, y - len);
    ctx.quadraticCurveTo(reach * 0.02, y - len * 0.72, -8, y - len * 0.46);
    ctx.closePath();
  }

  function flames(ctx, W, H, t, k) {
    if (k <= 0.01) return;
    var up = t * FL_RISE;
    eachSide(ctx, W, function (s) {
      var i, id, y, low, f, reach, len;
      var glow = ctx.createLinearGradient(0, 0, 92, 0);
      glow.addColorStop(0, 'rgba(255,92,20,' + (0.62 * k).toFixed(3) + ')');
      glow.addColorStop(0.4, 'rgba(255,120,30,' + (0.26 * k).toFixed(3) + ')');
      glow.addColorStop(1, 'rgba(255,120,30,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 92, H);
      var from = Math.floor((up - H - 140) / FL_STEP);
      var to = Math.ceil((up + 60) / FL_STEP);
      for (i = 0; i < FLAME.length; i++) {
        ctx.globalAlpha = FLAME[i].a * k;
        ctx.fillStyle = FLAME[i].c;
        ctx.beginPath();
        for (id = from; id <= to; id++) {
          y = H + 40 + id * FL_STEP - up + s * 25;
          low = Math.max(0, Math.min(1, y / H));
          f = 0.82 + 0.18 * Math.sin(t * 13 + id * 2.3 + s);
          reach = (24 + 22 * h(id * 3 + s) + 26 * low * low) * f * FLAME[i].r;
          len = (72 + 46 * h(id * 7 + s + 5) + 40 * low) * (0.86 + 0.14 * Math.sin(t * 9 + id * 1.7)) * FLAME[i].l;
          tongue(ctx, y, reach, len, Math.sin(t * 7 + id * 1.3 + s) * 6 * FLAME[i].r);
        }
        ctx.fill();
      }
      // 떨어져 나와 솟는 불티
      for (i = 0; i < 9; i++) {
        var life = (t * (0.55 + 0.5 * h(i + s * 20)) + h(i * 5 + s)) % 1;
        ctx.globalAlpha = (1 - life) * k;
        ctx.fillStyle = i % 2 ? '#FFD24A' : '#FF8A2A';
        ctx.beginPath();
        ctx.arc(18 + 52 * h(i * 9 + s) + Math.sin(t * 5 + i) * 7, H - life * H * (0.6 + 0.4 * h(i * 2)), 3.6 * (1 - life) + 1, 0, TAU);
        ctx.fill();
      }
    });
    ctx.globalAlpha = 1;
  }

  // 그림 파일이 있으면 직접 그린 얼굴 대신 쓴다(없으면 null). 모두 오른쪽을 보는 그림이다
  var pics = {};
  function pic(name) {
    if (!pics[name]) {
      var u = typeof HBArt !== 'undefined' && HBArt && HBArt.url ? HBArt.url(name) : null;
      pics[name] = {im: null};
      if (u && typeof Image !== 'undefined') { pics[name].im = new Image(); pics[name].im.src = u; }
    }
    var im = pics[name].im;
    return im && im.complete && im.naturalWidth > 0 ? im : null;
  }

  /* ---------- 태풍: 위가 넓고 아래가 뾰족하게 도는 깔때기 ---------- */
  var RINGS = 17;

  // size: 0 일반, 1 중형, 2 대형. 클수록 깔때기가 굵고 안쪽으로 들어온다
  function ringAt(u, t, s, H, size) {
    return {
      x: 26 + 7 * size + 10 * u + Math.sin(t * 1.9 + u * 3.6 + s * 2) * (5 + 15 * u),
      y: H * 0.03 + H * 0.85 * u,
      r: (8 + 66 * Math.pow(1 - u, 1.35)) * (1 + 0.24 * size)
    };
  }

  // 태풍은 한쪽(side)에만 선다. 바람은 거기서 반대쪽으로 분다
  function storm(ctx, W, H, t, k, side, size) {
    if (k <= 0.01) return;
    // 하늘이 어두워진다
    var sky = ctx.createLinearGradient(0, 0, 0, H * 0.6);
    sky.addColorStop(0, 'rgba(38,48,68,' + ((0.42 + 0.10 * size) * k).toFixed(3) + ')');
    sky.addColorStop(1, 'rgba(38,48,68,0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H * 0.6);

    oneSide(ctx, W, side, function (s) {
      var j, q, a, d, px, py;
      var ring = [];
      for (j = 0; j < RINGS; j++) ring.push(ringAt(j / (RINGS - 1), t, s, H, size));

      // 뒤로 도는 잔해
      debris(ctx, t, s, H, k, false, size);

      // 깔때기 몸통
      var body = ctx.createLinearGradient(-40, 0, 104, 0);
      body.addColorStop(0, '#3E4B60');
      body.addColorStop(0.45, '#8193A8');
      body.addColorStop(1, '#4C5A70');
      ctx.globalAlpha = 0.80 * k;
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(ring[0].x - ring[0].r, ring[0].y);
      for (j = 1; j < RINGS; j++) ctx.lineTo(ring[j].x - ring[j].r, ring[j].y);
      for (j = RINGS - 1; j >= 0; j--) ctx.lineTo(ring[j].x + ring[j].r, ring[j].y);
      ctx.closePath();
      ctx.fill();

      // 비스듬히 감기며 도는 띠
      ctx.lineCap = 'round';
      for (j = 0; j < RINGS; j++) {
        q = ring[j];
        a = t * (8.5 + 2 * size) + j * 1.05;
        ctx.globalAlpha = 0.55 * k;
        ctx.strokeStyle = '#2F3B4E';
        ctx.lineWidth = 2 + q.r * 0.07;
        ctx.beginPath();
        ctx.ellipse(q.x, q.y + 3, q.r, q.r * 0.24, 0.10, 0, Math.PI);
        ctx.stroke();
        ctx.globalAlpha = 0.92 * k;
        ctx.strokeStyle = j % 3 === 1 ? '#B9C8D8' : '#F3F8FD';
        ctx.lineWidth = 1.8 + q.r * 0.055;
        ctx.beginPath();
        ctx.ellipse(q.x, q.y, q.r + 1, q.r * 0.26, 0.10, a, a + 1.7);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(q.x, q.y, q.r + 5, q.r * 0.30, 0.10, a + 3.1, a + 3.9);
        ctx.stroke();
      }

      // 꼭대기 먹구름
      for (j = 0; j < 7 + size * 2; j++) {
        ctx.globalAlpha = 0.95 * k;
        ctx.fillStyle = j % 2 ? '#56647A' : '#3C485C';
        ctx.beginPath();
        ctx.arc(-14 + j * 22 + Math.sin(t * 0.9 + j) * 4, 4 + (j % 3) * 5, Math.max(9, 21 + size * 3 - Math.abs(j - 2) * 1.8), 0, TAU);
        ctx.fill();
      }

      // 먹구름 얼굴
      var face = pic('storm_face.png');
      if (face) {
        px = 108 + size * 14;
        ctx.globalAlpha = k;
        ctx.drawImage(face, -10 + Math.sin(t * 2.3) * 5, 4 + Math.sin(t * 3.1) * 3, px, px);
      }

      // 발치의 흙먼지
      q = ring[RINGS - 1];
      for (j = 0; j < 8; j++) {
        d = (t * 1.5 + j / 8) % 1;
        a = (j % 2 ? 1 : -1);
        px = q.x + a * d * 38;
        py = q.y + 6 - Math.sin(d * Math.PI) * 14;
        ctx.globalAlpha = 0.6 * (1 - d) * k;
        ctx.fillStyle = '#C9BBA0';
        ctx.beginPath();
        ctx.arc(px, py, 5 + d * 9, 0, TAU);
        ctx.fill();
      }

      debris(ctx, t, s, H, k, true, size);
    });
    ctx.globalAlpha = 1;
  }

  // 나뭇잎과 나무 조각이 깔때기를 돌며 빨려 올라간다
  function debris(ctx, t, s, H, k, front, size) {
    for (var i = 0; i < 9 + size * 4; i++) {
      var u = 1 - ((t * (0.16 + 0.12 * h(i + s * 9)) + h(i * 3 + s)) % 1);
      var a = t * (5.2 + h(i) * 2.4) + i * 2.1;
      if ((Math.sin(a) > 0) !== front) continue;
      var q = ringAt(u, t, s, H, size);
      ctx.save();
      ctx.globalAlpha = Math.min(1, u * 5, (1 - u) * 6 + 0.2) * (front ? 1 : 0.55) * k;
      ctx.translate(q.x + Math.cos(a) * (q.r + 11), q.y + Math.sin(a) * (q.r * 0.3 + 4));
      ctx.rotate(t * 6 + i);
      if (i % 3 === 0) {
        ctx.fillStyle = '#B87432';
        ctx.fillRect(-8, -2.5, 16, 5);
      } else {
        ctx.fillStyle = i % 3 === 1 ? '#7DA84A' : '#D99A3C';
        ctx.beginPath();
        ctx.ellipse(0, 0, 6, 2.8, 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 번개 한 줄기: seed가 같으면 모양도 같다
  function bolt(ctx, W, H, seed, a, side) {
    if (a <= 0.02) return;
    var right = side > 0;
    var x = right ? W - 30 - 40 * h(seed + 1) : 30 + 40 * h(seed + 1);
    var y = 0;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (var i = 0; i < 8; i++) {
      x += (h(seed + i * 2 + 3) - 0.5) * 46;
      y += H * 0.07;
      ctx.lineTo(x, y);
    }
    ctx.globalAlpha = Math.min(1, a);
    ctx.strokeStyle = 'rgba(150,190,255,.65)';
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  // 불붙은 판 끝: 판 모서리가 상자(px×px) 가운데, 판 아랫면이 바닥에서 8px 위에 온다.
  // side가 -1이면 판이 오른쪽으로, 1이면 왼쪽으로 뻗어 있다. len은 불이 번진 길이.
  function burnEnd(ctx, px, t, k, side, len, blkH) {
    if (k <= 0.01) return;
    var base = px - 8;
    var glow = ctx.createRadialGradient(0, base - blkH * 0.6, 4, 0, base - blkH * 0.6, 46);
    glow.addColorStop(0, 'rgba(255,150,40,' + (0.75 * k).toFixed(3) + ')');
    glow.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.save();
    ctx.translate(px / 2, 0);
    if (side > 0) ctx.scale(-1, 1);
    ctx.fillStyle = glow;
    ctx.fillRect(-48, 0, 96, px);
    for (var i = 0; i < FLAME.length; i++) {
      ctx.globalAlpha = FLAME[i].a * k;
      ctx.fillStyle = FLAME[i].c;
      ctx.beginPath();
      for (var j = 0; j < 7; j++) {
        // 끝(j=0)이 가장 높고 안쪽으로 갈수록 잦아든다
        var u = j / 6;
        var x = -7 + u * Math.min(len, 46);
        var y = j === 0 ? base - 2 : base - blkH + 9;
        var tall = (j === 0 ? 76 : 46 * (1 - u * 0.72)) * (0.78 + 0.22 * Math.sin(t * 17 + j * 2.1)) * FLAME[i].l * (0.4 + 0.6 * k);
        var half = (11 - 5 * u) * FLAME[i].r;
        var tip = x - 3 + Math.sin(t * 11 + j * 1.7) * 5;
        ctx.moveTo(x - half, y);
        ctx.quadraticCurveTo(x - half * 1.5, y - tall * 0.42, tip, y - tall);
        ctx.quadraticCurveTo(x + half * 1.6, y - tall * 0.40, x + half, y);
        ctx.quadraticCurveTo(x, y + 5, x - half, y);
        ctx.closePath();
      }
      ctx.fill();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /* ---------- 돌풍: 한쪽 끝에서 볼을 부풀린 바람 구름이 나와 반대쪽으로 세게 분다 ----------
   * dir은 부는 쪽(+1 오른쪽으로), k는 나타난 정도, blow는 부는 정도(0 숨 들이마시기~1), power는 세기 0~0.35, cy는 판 높이 */
  var PUFF = [[-30, 6, 27], [-8, -20, 26], [-10, 20, 25], [14, -10, 25], [14, 13, 23]];

  function blob(ctx, grow, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (var i = 0; i < PUFF.length; i++) {
      ctx.moveTo(PUFF[i][0] + PUFF[i][2] + grow, PUFF[i][1]);
      ctx.arc(PUFF[i][0], PUFF[i][1], PUFF[i][2] + grow, 0, TAU);
    }
    ctx.fill();
  }

  // 굵게 시작해 끝이 말리는 바람 줄기
  function stream(ctx, x, y, len, amp, ph, curl) {
    ctx.moveTo(x, y);
    ctx.bezierCurveTo(x + len * 0.33, y - amp * Math.sin(ph), x + len * 0.66, y + amp * Math.sin(ph + 0.9), x + len, y);
    if (curl) ctx.arc(x + len, y - curl, curl, Math.PI / 2, -Math.PI * 0.85, true);
  }

  function gust(ctx, W, H, t, dir, k, blow, power, cy) {
    if (k <= 0.01) return;
    var hard = 0.55 + 0.45 * Math.min(1, power / 0.35);
    oneSide(ctx, W, dir > 0 ? -1 : 1, function () {
      var i, u, y, len, x, a;
      // 불어오는 쪽이 푸르게 물든다
      var g = ctx.createLinearGradient(0, 0, W * 0.72, 0);
      g.addColorStop(0, 'rgba(58,132,186,' + ((0.16 + 0.34 * blow * hard) * k).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(120,196,232,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W * 0.72, H);

      // 화면을 가로지르는 굵은 바람 줄기
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (i = 0; i < 9 && blow > 0.02; i++) {
        u = (t * (1.05 + 0.5 * h(i * 3 + 1)) * (0.7 + hard * 0.5) + h(i * 7)) % 1;
        y = cy + (i - 4) * 34 + 14 * (h(i * 5 + 2) - 0.5);
        len = 90 + 90 * h(i * 11) + 70 * hard;
        x = -len + (W + len * 1.4) * u;
        a = Math.min(1, u * 6, (1 - u) * 5) * blow * k;
        ctx.beginPath();
        stream(ctx, x, y, len, 13, t * 5 + i, i % 2 ? 0 : 9 + 4 * h(i));
        ctx.globalAlpha = a * 0.85;
        ctx.strokeStyle = '#2F7FB0';
        ctx.lineWidth = 7.5 * hard;
        ctx.stroke();
        ctx.globalAlpha = a;
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 4 * hard;
        ctx.stroke();
      }

      // 함께 날려 가는 잎
      for (i = 0; i < 7 && blow > 0.02; i++) {
        u = (t * (0.85 + 0.6 * h(i + 40)) + h(i * 13 + 4)) % 1;
        ctx.save();
        ctx.globalAlpha = blow * k;
        ctx.translate(-20 + (W + 40) * u, cy + (h(i * 17) - 0.5) * 260 + Math.sin(t * 7 + i * 2) * 16);
        ctx.rotate(t * 9 + i);
        ctx.fillStyle = i % 2 ? '#7DA84A' : '#E09A3A';
        ctx.strokeStyle = '#402D1B';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(0, 0, 7.5, 3.6, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // 바람 구름: 예고 동안 숨을 들이마시고, 불 때 앞으로 내민다
      var puffed = 1 - blow;
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 1.3);
      ctx.translate(-46 + 72 * k + (blow > 0.02 ? Math.sin(t * 34) * 1.6 : -5 * Math.sin(t * 7)), cy);
      ctx.scale(1.06 + 0.10 * puffed, 1.06 + 0.06 * puffed * Math.sin(t * 7));
      var cloud = pic(blow > 0.02 ? 'gust_blow.png' : 'gust_ready.png');
      if (cloud) {
        ctx.drawImage(cloud, -66, -58, 116, 116);
        ctx.restore();
        return;
      }
      blob(ctx, 3.4, '#2C5F80');
      blob(ctx, 0, '#F4FBFF');
      ctx.fillStyle = 'rgba(120,184,220,.42)';
      ctx.beginPath();
      ctx.ellipse(-8, 27, 27, 11, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#2C4A60';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(-3, -17); ctx.lineTo(8, -12); ctx.lineTo(-3, -8);
      ctx.moveTo(18, -17); ctx.lineTo(27, -14);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,138,128,.72)';
      ctx.beginPath();
      ctx.arc(3, 5, 7 + 2.5 * puffed, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#2C4A60';
      ctx.beginPath();
      ctx.ellipse(31, 5, blow > 0.02 ? 6 : 3, blow > 0.02 ? 7.5 : 3.6, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    });
    ctx.globalAlpha = 1;
  }

  // 판 옆의 화살촉: 바람을 타면 초록 ▶▶, 거스르면 주황 ◀◀ (dir은 부는 쪽)
  function windMark(ctx, x, y, t, dir, ride, k) {
    if (k <= 0.02) return;
    ctx.save();
    ctx.translate(x, y);
    if (dir < 0) ctx.scale(-1, 1);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (var i = 0; i < 3; i++) {
      ctx.globalAlpha = k * (0.35 + 0.65 * Math.max(0, Math.sin(t * 12 - i * 1.1)));
      ctx.beginPath();
      ctx.moveTo(-14 + i * 11, -6);
      ctx.lineTo(-7 + i * 11, 0);
      ctx.lineTo(-14 + i * 11, 6);
      ctx.strokeStyle = '#402D1B';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.strokeStyle = ride ? '#5FE08A' : '#FFA23A';
      ctx.lineWidth = 3.6;
      ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  return {burnEnd: burnEnd, flames: flames, storm: storm, bolt: bolt, gust: gust, windMark: windMark};
})();
