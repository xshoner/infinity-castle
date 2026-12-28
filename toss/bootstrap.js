// SDK 브리지를 먼저 평가한 다음, 기존 게임을 일반 스크립트로 실행한다.
import './main.js';

const script = document.createElement('script');
script.src = new URL('./hb-game.js', document.baseURI).href;
script.onerror = function () {
  console.error('무한성 쌓기 게임 스크립트를 불러오지 못했습니다.');
  const message = document.createElement('p');
  message.textContent = '게임을 불러오지 못했어요. 앱을 다시 실행해 주세요.';
  message.style.cssText = 'position:fixed;inset:30% 1rem auto;z-index:99999;text-align:center;color:#333;background:#FFF8E4;padding:14px;border-radius:14px';
  document.body.appendChild(message);
};
document.body.appendChild(script);
