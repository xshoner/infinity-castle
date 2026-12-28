// 한 뼘 쌓기 v5 — 토스 미니앱 SDK 브리지 (ES 모듈)
// @apps-in-toss/web-framework 에서 필요한 API만 꺼내 window.HBToss 에 연결한다.
import * as sdk from '@apps-in-toss/web-framework';

const bridge = {
  User: sdk.User || null,
  Storage: sdk.Storage || null,
  Game: sdk.Game || null,
  Analytics: sdk.Analytics || null,
  Screen: sdk.Screen || null,
  Share: sdk.Share || null,
  Device: sdk.Device || null,
  File: sdk.File || null,
  IAP: sdk.IAP || null,
  Ads: sdk.Ads || null,
  Environment: sdk.Environment || null,
  graniteEvent: sdk.graniteEvent || null,
};

if (typeof window !== 'undefined') {
  window.HBToss = bridge;
}

export default bridge;
