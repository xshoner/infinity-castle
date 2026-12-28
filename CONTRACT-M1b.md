# M1b — 무한 쌓기 모드와 미션 모드 (정본)

플레이해 본 의견: "할 만하면 목표가 달성되고 넘어가서 재미가 없다." → 모드를 둘로 나누고, 무한 쌓기를 주인공으로 한다. 미션은 길게 늘린다.
`CONTRACT-M1.md`와 다르면 이 문서가 우선한다. `RULES_VERSION = 6`.

## 1. 모드
- **무한 쌓기**: 처음부터 열려 있다. 실패할 때까지 쌓는다. 6층마다 새 구간에 들어가고 장애물이 바뀐다. 점수, 최고 기록, 리더보드는 이 모드만 쓴다.
- **미션**: 기존 여행 모드 16개. 목표 층수를 늘리고 중간에 쉼터를 둔다.

## 2. 무한 쌓기 구간 (sim.js + HBStages.endless 데이터)
`HBStages.endless = {v, a, addMax, first, len, rest, fixed[], shuffle[], chaos{pool[], ban[[a,b]...], pushStep, pushMax}, defs{id:{name, tip, ...}}}`
- 속도 = (v + min((층-1)×a, addMax)) × rhythmMult × (감속) × (storm이면 기존 배율). 초기값 v 132, a 2.2, addMax 150.
- 구간 0은 1~first층(5층, 장애물 없음). 이후 len(6)층씩 구간 1, 2, 3….
- 구간 1~3은 `fixed` 순서: gust, cat, plan (배우는 순서).
- 다음은 `shuffle`을 `rng(seed, STREAM.CHAOS, 1)`로 섞은 순서: snow, fire, bosscat, fog, kite, gravity, storm. **판마다 순서가 다르다.**
- 그다음부터는 혼합 구간: `chaos.pool`에서 `rng(seed, STREAM.CHAOS, 1000+구간 번호)`로 서로 다른 2개를 고른다. `ban`에 있는 짝은 나오지 않는다(cat-bosscat, gust-kite, wind-storm, fog-cat, fog-bosscat). 바로 앞 구간과 똑같은 짝도 나오지 않는다. 혼합 구간이 하나 지날 때마다 돌풍과 연의 세기가 pushStep(2)씩, 최대 pushMax(8)까지 커진다.
- 구간은 `launch` 때만 바뀐다. 판이 움직이는 중에는 바뀌지 않는다.
### 장애물 id
| id | 이름 | 규칙 |
|---|---|---|
| gust | 돌풍 | M1 4-4 기본, push 12. 주기 틱은 **구간이 시작된 틱부터** 센다 |
| kite | 큰 연 | M1 4-4 kite, push 30 |
| cat / bosscat | 고양이 / 심술 고양이 | M1 4-3. 자리 바꿈은 구간 시작 층부터 센다 |
| plan | 굽은 탑 | M1 4-1, [24,24,-24,-24,-24,24](6층 합이 0이라 탑이 벽 쪽으로 밀리지 않는다). 구간 시작 층부터 센다. 구간을 나가면 기준은 다시 맨 위 판 |
| fog | 안개 | 신규. 주기 1080틱: 0~527 맑음, 528~719 예고, 720~1079(1.5초) 안개. 판정에 영향 없음 |
| wind, snow, fire, storm, gravity | 기존 기후 | 기존 규칙 그대로. storm은 ['storm','wind'] |
- 활성 장애물의 기후 id가 `state.climate`가 된다(없으면 ['none']). `curScale`은 구간의 처음 2층 0.65, 이후 1.
- 미션 모드는 `cat`, `boss`, `gust`, `plan` 데이터를 지금처럼 쓴다. 두 모드가 같은 장애물 함수를 쓰게 한다.
### 구간 통과
- 구간의 마지막 층을 쌓으면(구간 0 포함): 기존 10층 스테이지 클리어 점수(`HBCore.stageClearPoints`)와 코인을 구간마다 준다. 기존 10층마다의 'stageClear', 'stage' 이벤트는 없앤다.
- **쉼터**: 맨 위 판과 다음 판의 폭이 `rest`(16px) 넓어진다. 최대는 시작 폭(BASE_W). 가운데를 유지하고 0~390 안으로 제한한다. 확장 아이템과 같은 방식으로 적용한다.
### 상태와 이벤트
- `state.zone = {index, name, hazards[], from, to, chaos}` (무한 모드) 또는 null(미션). `state.stage`는 zone의 index(+1)와 name으로 채운다.
- `state.fog = {phase:'calm'|'warn'|'on'}` 또는 null.
- 이벤트: `zone{index,name,hazards,chaos}`(새 구간의 launch 직전, 구간 0은 내지 않음), `zoneClear{index,points,coins}`, `rest{gain,w}`, `fogWarn{}`, `fogOn{}`, `fogOff{}`. 장애물이 사라질 때 진행 중이던 돌풍과 안개는 gustOff, fogOff를 낸다.
- `HBSim.zoneFor(seed, floor)` → `{index, name, hazards, from, to, chaos}` 순수 함수.
- `result()`에 `zone`(도달한 구간 번호) 추가.

## 3. 미션 (HBStages.list 데이터와 sim.js)
- 새 필드 `rest:[층...]`: 그 층을 쌓으면 폭이 24px 넓어진다(위 쉼터와 같은 처리, `rest` 이벤트).
- 짐 배달은 묶음 5층 그대로, 20층이면 짐이 4개다.

| id | v | a | 목표 | rest | 별 2 | 별 3 |
|---|---|---|---|---|---|---|
| 1-1 | 115 | 1 | height 10 |  | perfect 3 | width 130 |
| 1-2 | 125 | 1.3 | height 20 | 7, 14 | perfect 7 | width 120 |
| 1-3 | 122 | 0.9 | perfect 7 | 6, 12 | floors 17 | combo 3 |
| 1-4 | 128 | 1.3 | height 20 | 7, 14 | perfect 8 | width 130 |
| 1-5 | 125 | 1 | cargo 20, k 3 | 7, 14 | parcels 4 | width 90 |
| 1-6 | 125 | 1 | width 20, w 80 | 5, 10, 15 | width 120 | perfect 8 |
| 1-7 | 140 | 1.3 | height 26 | 7, 14, 20 | perfect 9 | width 80 |
| 1-8 | 135 | 1.1 | height 30 | 8, 15, 22 | perfect 10 | width 70 |
| 2-1 | 130 | 1 | height 22 | 7, 14 | perfect 7 | width 110 |
| 2-2 | 140 | 1.5 | contact 22, max 25 | 7, 14 | floors 22 | perfect 7 |
| 2-3 | 122 | 0.7 | cargo 20, k 3 | 7, 14 | parcels 4 | width 80 |
| 2-4 | 124 | 0.6 | perfect 7 | 5, 10, 15 | floors 21 | combo 3 |
| 2-5 | 135 | 1.2 | height 24 | 7, 14, 19 | perfect 7 | width 80 |
| 2-6 | 128 | 0.8 | width 22, w 70 | 5, 10, 16 | width 110 | perfect 8 |
| 2-7 | 134 | 0.9 | height 28 | 7, 14, 21 | perfect 8 | width 70 |
| 2-8 | 136 | 0.9 | height 32 | 8, 16, 24 | perfect 10 | width 80 |

items는 at을 [6, 14]로 늘린다(기존에 items가 있던 스테이지만). 다른 필드는 그대로 둔다.

## 4. 화면
- 홈 `#home`: 큰 카드 두 장이 위아래로 있다. 위 `#btnEndless` "무한 쌓기"(최고 층, 최고 점수), 아래 `#btnContinue` "미션"(이어할 미션 이름, 모은 별). 기록·도감·설정은 아래 작은 버튼. 기존 세계 지도는 `#missionMap` 화면으로 옮긴다. 미션 카드를 누르면 지도가 열리고, 지도에는 뒤로 가기 `#btnMapBack`와 다음 미션을 바로 여는 큰 버튼 `#btnMapPlay`가 있다. 무한 쌓기 잠금 문구와 잠금 처리는 없앤다.
- 첫 실행은 지금처럼 1-1로 바로 시작한다. 1-1을 처음 깬 클리어 창에는 `#btnNext`(다음 미션)와 `#btnTryEndless`(무한 쌓기 해 보기)를 함께 보인다.
- 화면에 보이는 "여행 모드"는 "미션"으로, "무한 모드"는 "무한 쌓기"로 바꾼다.
- 무한 쌓기 상단: `#goalBar`에 "23층"과 다음 구간까지의 진행 막대. 아래에 작은 글자로 현재 구간 이름.
- **다음 구간 예고**: 구간의 마지막 층을 쌓기 전 층부터 `#fxLine` 아래에 다음 장애물의 그림과 이름을 작은 표로 보인다("다음: 고양이"). 이름은 `HBSim.zoneFor(seed, 층)`에서 얻는다.
- 새 구간 배너: 장애물 그림 + 이름 + 12자 안팎의 설명(defs의 tip), 1.2초, 높이 56px 이내, 판을 가리지 않는다. 혼합 구간은 그림 두 개를 "+"로 잇는다.
- 쉼터: 맨 위 판이 넓어지는 모습을 0.3초 동안 보이고 `#fxLine`에 "구간 통과! 폭 +16"을 보인다.
- 안개: 예고 때 양옆에서 옅은 안개가 들어오고, 안개 때는 **놓을 자리와 탑 위쪽 두 층만** 덮는다(불투명도 0.85). 움직이는 판과 상단 바는 가리지 않는다. 사라질 때 0.25초.
- 배경: 무한 쌓기에서는 지금의 고도별 하늘 배경을 유지한다.
- 고양이 사다리: 구간에 들어올 때 땅에서부터 0.5초에 자라고, 구간이 끝나면 0.4초에 내려간다. 이미 높이 올라간 상태에서도 화면 안에서는 이어져 보인다.
- 무한 쌓기 결과 창: 도달 층을 가장 크게, 최고 기록까지 남은 층, 이번 판에서 만난 장애물 그림들, 다음에 나올 장애물 예고("6층 더 가면: 안개"), `#btnRetry`(크게), 홈.
- 난이도 판단을 화면에서 다시 하지 않는다.

## 5. 저장·기록
- `HBSave.endlessUnlocked`는 항상 true.
- run_end에 `zone`, `hazard`(죽을 때의 장애물 id를 "+"로 이음) 추가.

## 6. 보완 (측정 뒤 결정)
- 무한 쌓기에서는 구간에 들어가면 곧 예고가 시작되도록 주기의 앞부분을 건너뛴다. `HBStages.endless.cycleSkip = {gust:120, kite:432, fog:432}`(틱). 주기 위치 = (현재 틱 - 구간 시작 틱 + cycleSkip) % 주기, 방향 교대도 이 값으로 계산한다. 결과: 구간 시작 0.4초 뒤 예고, 1.2초 뒤 발동. 미션은 건너뛰지 않는다.
- 측정값(봇 400판, 층 중앙값): 오차 100ms 26층, 70ms 43층, 40ms 67층. 미션 성공률은 tests/stage.test.js의 BAND가 정본이다.
