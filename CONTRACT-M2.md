# M2 계약 — 높이·뱃지·특수블록·머무는 대포

규칙 버전 11. 숫자는 `src/core.js`의 CFG·SPECIALS·LANDMARKS가 기준이다.

- **높이**: 1층 = 2m. `HBCore.heightOf/heightText`. 랜드마크 10곳(58m~2,744m)을 넘으면 `landmark` 이벤트, 뱃지는 `save.badges`에 영구 보관. 예전 최고 기록은 켤 때 `HBMeta.settle`이 소급한다.
- **특수블록**(무한만): 30초 뒤부터 20초마다 종류별로 5→15% 추첨. 재생(잃은 길이의 35% 복원), 자석(100→75→50%), 강철(방해 무시), 행운(3턴, 보너스 확률 50%p 상승).
- **대포**: `cannonIn → Aim → Shot → Hit|Block → Out`. 2~3턴 머물며 2~4발. 손상 10~20%, 10% 확률로 35%. 보호막·강철·황금 시간이 튕긴다.
- **보호막**: 3턴 동안 어긋나도 깎이지 않는다.
- **하늘 아이템**: `entry.path` 난수로 화면 위에서 아래로 떨어진다.
- **화면 모듈**: `side.js`(불·태풍), `badge.js`(뱃지·문양). `art/badge_*.png`, `art/sb_*.png`, `art/item_shield.png`가 있으면 그림이 우선한다.
