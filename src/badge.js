/* 무한성 쌓기 — HBBadge (랜드마크 뱃지·특수블록 문양 그림, ES5)
 * art/에 badge_*.png, sb_*.png가 있으면 그 그림을 쓰고, 없으면 여기 SVG로 그린다.
 */
var HBBadge = (function () {
  'use strict';

  var INK = '#402D1B';

  // 뱃지마다 [하늘 위, 하늘 아래, 그림]. 100×100 메달 안, 땅은 y=78
  var ART = {
    pisa: ['#BFE6F7', '#EAF7F2',
      '<g transform="rotate(9 50 78)"><path d="M39 78V28h22v50z" fill="#FFF9EA"/><path d="M42 28v-8h16v8z" fill="#F4E4C2"/>' +
      '<path d="M37 37h26M37 47h26M37 57h26M37 67h26" stroke-width="3"/><path d="M45 43v3M50 43v3M55 43v3M45 53v3M50 53v3M55 53v3M45 63v3M50 63v3M55 63v3M47 78v-6h6v6" stroke-width="2.4"/></g>'],
    liberty: ['#FFD9B8', '#FFF1DC',
      '<path d="M36 78V66h28v12z" fill="#D9B98A"/><path d="M41 66l4-27h11l5 27z" fill="#6FC3AE"/><path d="M55 43l9-19" stroke="#402D1B" stroke-width="8"/><path d="M55 43l9-19" stroke="#6FC3AE" stroke-width="4"/>' +
      '<circle cx="50" cy="33" r="6" fill="#8AD6C2"/><path d="M43 29l-4-6M47 26l-1-7M53 26l1-7" stroke-width="2.6"/><path d="M60 24h9l-2-4h-5z" fill="#F2B93E"/><path d="M64.500 20c-4-4 1-6 0-10 5 3 5 7 0 10z" fill="#FF8A2A"/>'],
    giza: ['#FFB26B', '#FFE3A8',
      '<circle cx="70" cy="30" r="8" fill="#FFF3C0"/><path d="M58 78l15-24 15 24z" fill="#D79B45"/><path d="M14 78l13-19 13 19z" fill="#D79B45"/><path d="M22 78l28-44 28 44z" fill="#F2C878"/><path d="M50 34l28 44H56z" fill="#C98A3A"/><path d="M36 57h12M30 67h20" stroke-width="2.2"/>'],
    nseoul: ['#FFC9D6', '#FFF0EC',
      '<path d="M14 78c12-20 24-22 36-22s24 2 36 22z" fill="#5FA65A"/><path d="M46 60l2-22h4l2 22z" fill="#FFFDF5"/><path d="M38 38l3-9h18l3 9-5 5H43z" fill="#F6F1E4"/><path d="M41 34h18" stroke="#3FA7C9" stroke-width="3"/><path d="M50 29V11" stroke="#402D1B" stroke-width="5"/><path d="M50 27v-4M50 19v-4" stroke="#E5484D" stroke-width="3"/>'],
    eiffel: ['#D9CBF5', '#F6EEFF',
      '<path d="M48 14h4l3 26 5 16 9 22H58c0-8-4-12-8-12s-8 4-8 12H31l9-22 5-16z" fill="#B0713A"/><path d="M42 42h16M38 57h24" stroke-width="3.4"/><path d="M46 49l8 6M54 49l-8 6" stroke-width="2"/>'],
    empire: ['#FFE08A', '#FFF5D2',
      '<path d="M34 78V52h7V36h5V26h8v10h5v16h7v26z" fill="#CDB496"/><path d="M50 26V11" stroke-width="3"/><path d="M50 40v32M44 46v26M56 46v26M39 58v14M61 58v14" stroke="#7E6447" stroke-width="2.4"/>'],
    lotte: ['#A9E6DC', '#E9FBF4',
      '<path d="M37 78c1-24 5-46 10-62l3 9 3-9c5 16 9 38 10 62z" fill="#A9C6DA"/><path d="M50 25v53" stroke-width="2.4"/><path d="M42 50h16M40 60h20M39 69h22" stroke="#6F93AC" stroke-width="2"/>'],
    skytree: ['#3C5C9C', '#93B8E6',
      '<path d="M39 78l8-46h6l8 46z" fill="#EAF3FB"/><path d="M42 62l14-12M58 62L44 50M41 74l17-12M59 74L42 62" stroke="#7FA3C6" stroke-width="2"/><path d="M42 46h16l-2 6H44z" fill="#DCE9F5"/><path d="M44 31h12l-2 6h-8z" fill="#DCE9F5"/><path d="M50 31V9" stroke-width="3.4"/>'],
    burj: ['#FFD98A', '#FFF1CC',
      '<path d="M33 78V62h6V48h5V34h4V22h4v12h4v14h5v14h6v16z" fill="#D5DEE6"/><path d="M50 22V8" stroke-width="3"/><path d="M50 36v42M44 50v28M56 50v28" stroke="#8DA0B0" stroke-width="2.2"/><path d="M14 78c8-6 14-4 19-2" stroke="#D79B45" stroke-width="4"/>'],
    baekdu: ['#2C3E72', '#8FA8DC',
      '<path d="M10 78l16-38 9 10 8-14 7 9 8-11 9 14 8-9 15 39z" fill="#6E83A6"/><path d="M26 40l9 10-5 5-5-4-4 4zM43 36l7 9-5 4-6-4zM58 34l9 14-6-2-6 3zM75 39l8 17-7-4-5 3-1-7z" fill="#FFFFFF" stroke-width="2"/><ellipse cx="50" cy="66" rx="22" ry="7" fill="#3FA7E0"/><path d="M38 65h9M52 68h10" stroke="#D6F1FF" stroke-width="2.2"/><circle cx="30" cy="24" r="1.600" fill="#FFF6C4" stroke="none"/><circle cx="66" cy="20" r="1.600" fill="#FFF6C4" stroke="none"/><circle cx="48" cy="17" r="1.300" fill="#FFF6C4" stroke="none"/>']
  };

  var LOCKED = '<rect x="38" y="46" width="24" height="20" rx="4" fill="#B9A68B"/><path d="M42 46v-6a8 8 0 0 1 16 0v6" stroke-width="4"/><circle cx="50" cy="55" r="2.500" fill="#402D1B"/>';

  // 특수블록 문양 24×24
  var MARK = {
    regen: '<path d="M12 21C5 16 3 12 3 8.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 9 1.500C21 12 19 16 12 21z" fill="#3FBF6B"/><path d="M12 9v8M8 13h8" stroke="#fff" stroke-width="2.600"/>',
    magnet: '<path d="M4 4v8a8 8 0 0 0 16 0V4h-5v8a3 3 0 0 1-6 0V4z" fill="#E5484D"/><path d="M4 4h5v4H4zM15 4h5v4h-5z" fill="#F4F7FA"/>',
    steel: '<path d="M7 3h10l5 9-5 9H7l-5-9z" fill="#C3D0DC"/><circle cx="12" cy="12" r="4" fill="#6B7F93"/><path d="M9.600 12h4.800" stroke-width="1.600"/>',
    lucky: '<path d="M12 12c-1 4-2 7-5 9" stroke="#1D7A3C" stroke-width="2.400"/><g fill="#35B45A"><circle cx="8.300" cy="7.800" r="4.300"/><circle cx="15.700" cy="7.800" r="4.300"/><circle cx="8.300" cy="14.600" r="4.300"/><circle cx="15.700" cy="14.600" r="4.300"/></g><circle cx="12" cy="11.200" r="1.800" fill="#FFE27A"/>'
  };

  function artOf(name) {
    try { return (typeof HBArt !== 'undefined' && HBArt.url) ? HBArt.url(name) : null; } catch (e) { return null; }
  }

  function put(el, name, html) {
    var u = artOf(name);
    if (u) {
      el.innerHTML = '';
      var im = document.createElement('img');
      im.alt = '';
      im.src = u;
      el.appendChild(im);
    } else {
      el.innerHTML = html;
    }
  }

  function badgeSvg(id, got) {
    var a = ART[id] || ART.pisa;
    var g = 'hbb-' + id;
    return '<svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="' + g + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + (got ? a[0] : '#CFC3AE') + '"/><stop offset="1" stop-color="' + (got ? a[1] : '#E7DDCB') + '"/></linearGradient></defs>' +
      '<circle cx="50" cy="50" r="47" fill="' + (got ? '#F2B93E' : '#B7A68C') + '" stroke="' + INK + '" stroke-width="4"/>' +
      '<circle cx="50" cy="50" r="38.500" fill="url(#' + g + ')" stroke="' + INK + '" stroke-width="3"/>' +
      (got ? '<path d="M15.500 67a38.500 38.500 0 0 0 69 0c-10 7-20 10-34.500 10s-24.500-3-34.500-10z" fill="#9CC977" stroke="none"/>' : '') +
      '<g fill="none" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">' + (got ? a[2] : LOCKED) + '</g>' +
      '<path d="M14 34a40 40 0 0 1 20-19" fill="none" stroke="#FFF3C4" stroke-width="4" stroke-linecap="round" opacity=".9"/></svg>';
  }

  // 뱃지 그림을 el에 채운다. 아직 못 얻은 뱃지는 자물쇠
  function fill(el, id, got) {
    if (!el) return;
    if (got) put(el, 'badge_' + id + '.png', badgeSvg(id, true));
    else el.innerHTML = badgeSvg(id, false);
  }

  function mark(el, id) {
    if (!el || !MARK[id]) return;
    put(el, 'sb_' + id + '.png', '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="' + INK + '" stroke-width="1.900" stroke-linejoin="round" stroke-linecap="round">' + MARK[id] + '</svg>');
  }

  return {fill: fill, mark: mark};
})();
