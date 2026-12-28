# 무한성 쌓기 v5: 토스 미니앱 연결

이 폴더는 Apps in Toss 웹 SDK 3.x 전용 프로젝트입니다. 일반 웹 배포본 `../dist/index.html`과 토스용 빌드 출력 `toss/dist/`은 서로 분리됩니다. `bootstrap.js`가 SDK 브리지 `main.js`를 먼저 불러온 후 게임을 일반 스크립트로 실행하므로 `HBPlatform.init()`보다 `window.HBToss`가 먼저 준비됩니다.

## 준비와 빌드

1. Apps in Toss 콘솔에서 게임을 등록하고 App Name을 발급받습니다. 리더보드를 사용한다면 콘솔에서 관련 설정과 승인을 확인합니다.
2. `apps-in-toss.config.ts`의 앱 ID는 `infinity-castle`입니다(콘솔 표시 이름: 무한성 쌓기). 3.x에서는 `granite.config.ts`가 아닌 이 설정을 사용합니다.
3. 이 `toss/` 폴더에서 아래 명령을 실행합니다. Node.js 24 이상과 Python 3이 필요합니다.

   ```bash
   npm install
   npm run dev       # 공식 devtools를 포함한 개발 서버
   npm run build:web # 웹 번들만 생성
   npm run build     # 웹 번들 생성 후 .ait 패키징
   ```

   이미 설정 파일을 제공하므로 `npx ait init`으로 덮어쓸 필요는 없습니다. `prepare.py`는 원본을 수정하지 않고 릴리스용 CSS·마크업과 게임 코드를 `index.html` 및 `public/hb-game.js`로 생성하며, 기존 디버그 제거와 외부 요청 검사를 재사용합니다. 이 생성 파일들과 `dist/`는 일반 웹 빌드 산출물이 아닙니다. 일반 웹 빌드는 기존처럼 상위 `work-v5/`에서 `python build_v5.py`를 실행하세요.
4. 로컬 개발 도구에서 먼저 확인하고, 콘솔 QR을 이용한 실제 토스 앱에서 게임 시작, 저장과 재실행, 뒤로 가기, 화면 전환, 점수 제출 및 순위 화면을 확인한 뒤 콘솔에서 앱 번들을 업로드하고 실제 토스 앱 테스트를 진행합니다. 콘솔 설정이나 토스 앱 버전에 따라 일부 기능은 동작하지 않을 수 있습니다.

## 보상형 광고

- 지금은 광고를 부르지 않고 광고 버튼도 모두 숨어 있습니다. 토스는 스스로 찾아온 방문자가 500명을 넘어야 광고를 열어 주기 때문입니다(2026-12-26부터).
- 광고가 열리면 콘솔에서 보상형 광고 그룹을 만들고, 받은 ID를 `../src/ads.js`의 `LIVE_ID`에 넣은 뒤 다시 빌드해 올립니다. 그러면 버튼이 저절로 나옵니다.
- 광고 버튼을 시험하려면 `TEST_ADS`를 `true`로 바꿉니다(토스 공식 테스트 광고). 시험 중에 실제 ID를 쓰면 정책 위반이고, `TEST_ADS`를 켠 채로 출시하면 안 됩니다(테스트가 막습니다).
- 샌드박스 앱에서는 광고가 나오지 않습니다. 콘솔 QR로 토스 앱에서 확인하세요.
- 참고: https://developers-apps-in-toss.toss.im/documentation/api-and-sdk-en/common/monetization/iaa/interstitial-rewarded-ad

## 자랑하기 링크 그림

- 미니앱 묶음 안의 파일은 출시한 뒤에도 토스 밖에서 열리지 않습니다(2026-12-24에 출시된 다른 앱 주소로 확인, 모두 400). 그래서 카카오톡 미리보기 그림은 외부에 공개된 자리에 따로 올려야 합니다.
- 올릴 파일은 `../share/share_0.jpg`~`share_10.jpg`(1200×600)입니다. 다시 만들려면 상위 폴더에서 `python share_cards.py`를 실행합니다.
- 지금은 공개 GitHub 저장소 `xshoner/infinity-castle`의 `share/` 폴더에 있고, 주소는 `../src/platform.js`의 `SHARE_BASE`에 있습니다. 저장소를 비공개로 바꾸거나 지우거나 파일 이름을 바꾸면 카카오톡 그림이 회색으로 빕니다.
- 그림을 바꾸려면 같은 파일 이름으로 저장소에 올리면 되고, 게임을 다시 빌드하지 않아도 됩니다. 자리를 옮기면 `SHARE_BASE`를 새 폴더 주소(`https://…/`, 끝에 `/`)로 고치고 다시 빌드합니다. 비워 두면 토스 기본 그림이 뜹니다.
- 자랑하기 링크에는 쌓은 층수가 붙습니다(`intoss://infinity-castle?beat=57`). 받은 친구가 열면 첫 화면에 '친구 기록 57층에 도전해요!'가 나오고 탑 옆 57층 자리에 친구 줄이 그어집니다. `intoss://` 주소는 앱을 출시한 뒤에만 열리므로, 층수가 전해지는지는 출시 직후 실제 휴대폰에서 확인해야 합니다.
- 카카오톡은 링크 그림을 기억해 둡니다. 새 링크로 확인하거나 https://developers.kakao.com/tool/debugger/sharing 에서 지웁니다.

## 참고

- 이 프로젝트는 SDK `3.13.0`에 맞춰져 있습니다. SDK의 `User`, `Storage`, `Game`, `Analytics`, `Screen`, `Ads`, `graniteEvent`를 `window.HBToss`에 연결합니다. 토스 외 환경에서 네이티브 API 기능까지 보장하지는 않습니다.
- 리더보드는 지원되는 토스 앱 버전 및 콘솔 설정이 필요합니다. 정상 동작과 점수 반환값은 실제 앱에서 확인해야 합니다.
- 토스 상단 UI와 HUD가 겹치면 `../src/styles.css`의 `--hb-top`을 조정한 다음 다시 빌드하세요.
- 일반 웹에서 저장한 데이터가 토스 앱으로 자동 이전되는 것은 아닙니다. 토스 Storage는 공식 문서상 모바일 앱 로컬 저장소입니다.
- SDK 3.x 출시 후에는 2.x 번들로 롤백할 수 없으므로, 출시 전에 콘솔 QR과 토스 앱에서 충분히 테스트하세요.
- 참고: https://developers-apps-in-toss.toss.im/documentation/integration/sdk-3.x
