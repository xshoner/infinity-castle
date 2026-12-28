import { defineConfig } from '@apps-in-toss/web-framework/config';

export default defineConfig({
  // 앱인토스 콘솔에 등록한 앱 ID (표시 이름: 무한성 쌓기)
  appName: 'infinity-castle',
  permissions: [],
  // 연타하는 게임이라 화면 당김, 새로고침, 옆으로 밀어 뒤로 가기를 끈다.
  webView: {
    bounces: false,
    pullToRefreshEnabled: false,
    overScrollMode: 'never',
    allowsBackForwardNavigationGestures: false,
    // 첫 화면부터 배경음악이 나오게 한다
    allowsInlineMediaPlayback: true,
    mediaPlaybackRequiresUserAction: false,
  },
  webBundleDir: 'dist',
});
