# 한 뼘 쌓기 M1 — 여행 모드 설계서 (정본)

M1의 질문: **목표가 있는 짧은 스테이지가 "한 번만 더"를 만드는가?** 1·2세계 16스테이지로 확인한다.
`CONTRACT-v4-reference.md`(M0)의 결정성·모듈·저장 원칙은 그대로 유효하다. 다르면 이 문서가 우선한다.

## 0. 범위
- 포함: 스테이지 데이터와 목표 판정(F06), 방해 요소 공통 구조(F07), 황금 시간(F08), 첫 판 안내와 결과 화면(F09), 세계 지도, 별, 막힘 방지.
- 제외(M2): 준비 아이템 선택과 강화, 아이템 직접 사용, 광고, 보스 뒤 보너스 방, 배경 음악, 공유 카드.
- 무한 모드는 황금 시간이 FEVER를 대체하는 것 말고는 M0와 같다.

## 1. 모듈
빌드 순서: core → **stages(신규, HBStages)** → sim → platform → bg → audio → **art(신규, HBArt)** → view → ui → main.
`HBStages`는 데이터와 조회만 가진다: `list`(배열), `get(id)`, `next(id)`, `worlds[{no,name,needStars}]`.
sim.js에 스테이지 id를 직접 비교하는 코드를 쓰지 않는다. 새 스테이지는 데이터 추가만으로 만든다.

## 2. 스테이지 데이터
필드: `id, world, no, name, v(1층 속도), a(층당 증가), goal{t,n,k?,w?}, max?(층 제한), stars[2]{t,n}, cat?, boss?, gust?{kind,push}, cargo?, plan?[], items?{at[],pool[]}, guide?`
속도 = (v + (층-1)×a) × rhythmMult × (감속 아이템이면 SLOW_MULT). 스테이지에서는 기존 기후를 쓰지 않는다(climate ['none']).

| id | 이름 | v | a | 목표 | 방해·특징 | 별 2 | 별 3 |
|---|---|---|---|---|---|---|---|
| 1-1 | 첫 판 | 115 | 1 | height 8 | guide 3 | perfect 2 | width 140 |
| 1-2 | 고양이 손님 | 130 | 2 | height 12 | cat | perfect 4 | width 120 |
| 1-3 | 반듯하게 | 130 | 1.5 | perfect 5 | | floors 11 | combo 3 |
| 1-4 | 굽은 기둥 | 130 | 2 | height 12 | plan [24,24,-24,-24] | perfect 5 | width 130 |
| 1-5 | 짐 배달 | 130 | 1.5 | cargo 15, k 2 | cargo | parcels 3 | width 90 |
| 1-6 | 넓은 지붕 | 135 | 2 | width 12, w 80 | cat | width 120 | perfect 5 |
| 1-7 | 갈지자 탑 | 150 | 2.5 | height 18 | cat, plan [30,-30,30,-30] | perfect 6 | width 80 |
| 1-8 | 심술 고양이 | 140 | 2 | height 18 | boss 'cat' | perfect 6 | width 70 |
| 2-1 | 깃발이 펄럭 | 135 | 1.5 | height 14 | gust 12 | perfect 4 | width 110 |
| 2-2 | 망설이지 않기 | 150 | 3 | contact 14, max 16 | gust 12 | floors 14 | perfect 4 |
| 2-3 | 바람 속 배달 | 125 | 1 | cargo 15, k 2 | gust 12, cargo | parcels 3 | width 80 |
| 2-4 | 바람 사이로 | 135 | 1 | perfect 5 | gust 12 | floors 12 | combo 3 |
| 2-5 | 휘어진 풍차 | 145 | 2 | height 16 | gust 16, plan [26,26,26,-26,-26,-26] | perfect 4 | width 80 |
| 2-6 | 언덕 위 지붕 | 135 | 1.5 | width 14, w 70 | gust 16 | width 110 | perfect 5 |
| 2-7 | 바람과 고양이 | 140 | 1.5 | height 18 | gust 12, cat | perfect 5 | width 70 |
| 2-8 | 큰 연 | 142 | 1.5 | height 20 | gust kite 34 (boss 'kite') | perfect 6 | width 80 |

아이템: 1-6부터 모든 스테이지에 `items:{at:[6],pool:['precision','slow','expand']}`. 그 층에 도달하면 pool에서 `rng(seed, ITEM, n)`으로 하나를 띄운다. 황금 별과 다른 아이템은 스테이지에 나오지 않는다.

## 3. 목표와 별
- 착지 처리가 끝날 때마다 판정한다. 달성하면 `phase='over', cause='clear'`.
- `height`: 층 ≥ n. `perfect`: 누적 PERFECT ≥ n. `contact`: 벽에 닿지 않은 착지 누적 ≥ n.
- `width`: n층에 도달한 순간 꼭대기 폭 ≥ w면 성공, 아니면 실패. `cargo`: n층에 도달한 순간 배달한 짐 ≥ k면 성공, 아니면 실패.
- `max`층에 도달했는데 목표를 못 채웠으면 실패. 목표 실패의 cause는 `'goal'`.
- 별 1은 클리어. 별 2·3은 클리어한 순간의 값으로 판정: `perfect`(누적 ≥ n), `width`(꼭대기 폭 ≥ n), `floors`(층 ≤ n), `combo`(최고 콤보 ≥ n), `parcels`(배달 ≥ n).
- 별은 스테이지마다 가장 좋았던 결과를 항목별로 합친다(한 번에 다 딸 필요 없음).

## 4. 새 규칙 (sim.js, 모두 정수 틱)
### 4-1. 설계도(plan)
- 2층째부터 판정 기준이 맨 위 판이 아니라 **윤곽**이다. 윤곽 폭 = topW, 윤곽 x = topX + step, step = plan[(floors-1) % 길이]를 ±topW×0.4로 제한. 0~390-topW로 제한.
- `resolve`의 기준 자리에 윤곽을 넣는다. 윤곽 밖으로 나간 부분이 잘린다. PERFECT 판정과 폭 회복도 윤곽 기준이다.
- `state.target = {x, w}`: 항상 현재 판정 기준(바람 제외). 설계도가 없으면 topX, topW와 같다.
### 4-2. 짐(cargo)
- 짐은 움직이는 판의 한쪽 끝에 실린다. 5층이 한 묶음이고 묶음마다 오른쪽, 왼쪽, 오른쪽 순서다.
- 짐이 있는 쪽이 **12px 이상** 잘리면 그 묶음의 짐을 잃는다. 다시 생기지 않는다. 5층을 채우면 배달 완료.
- `state.cargo = {side, index, lost[], delivered}` 또는 null.
### 4-3. 고양이(cat, boss 'cat')
- 3층마다 자리를 바꾼다: side = floor(floors/3)가 짝수면 +1, 홀수면 -1.
- 고양이가 있으면 조준선을 그리지 않는다. 대신 탑 위에 판의 그림자를 그린다. 판정에는 영향이 없다.
- boss 'cat'은 고양이가 앉은 쪽으로 움직일 때 속도 ×1.18, 반대쪽은 ×0.88. 화면에서는 판이 그쪽으로 3도 기운다.
- `state.cat = {side, boss}` 또는 null.
### 4-4. 돌풍(gust)
- 움직이는 판을 실제로 옆으로 민다. **보이는 위치가 곧 판정 위치**다. flyEff에 더하고 벽 제한을 적용한다. 방향은 주기마다 오른쪽, 왼쪽 교대.
- 기본: 주기 768틱. 0~215 잠잠, 216~407 예고(0.8초), 408~767 세 번 분다. 한 박자 120틱 = 18틱 오름, 48틱 유지, 18틱 내림, 36틱 쉼.
- kite: 주기 1200틱. 0~527 잠잠, 528~719 예고, 720~1199 한 번 민다. 96틱 오름, 288틱 유지, 96틱 내림.
- 틱은 판 시작부터 센다. `state.gust = {phase:'calm'|'warn'|'blow', dir, offset}` 또는 null.
### 4-5. 황금 시간 (모든 모드, FEVER 대체)
- 게이지: PERFECT +12, 원터치 +2, 아슬 착지 +5. 최대 100. create의 `gauge`로 이어받고 `result().gaugeOut`으로 넘긴다.
- 100이면 다음 판이 출발할 때 발동: 1920틱(8초) 유지, 게이지 0. 발동 중과 끝난 뒤 4800틱(20초) 동안은 채워지지 않는다. 100인데 쉬는 중이면 끝난 뒤 첫 출발에 발동한다.
- 발동 중 착지: 조금이라도 걸치면(hit) 잘리지 않고 놓은 위치와 폭을 유지한다. PERFECT 판정은 그대로다. 짐도 잃지 않는다. MIN_W 미만으로 걸친 것은 기존처럼 실패다.
- 발동 중 착지 점수, 마일스톤, 원터치, 아슬 점수 ×2. 착지마다 코인 +3.
- `state.gauge`, `state.golden = {until}` 또는 null. 기존 'fever' 이벤트와 `HBCore.isFever` 사용은 없앤다. 콤보 배율은 유지.
### 4-6. 스테이지에서 끄는 것
층 배지, 10층 스테이지 클리어 보너스, 격스테이지 보너스 아이템, 기후, 바람, 눈, 화염.
### 4-7. API 변경
- `HBSim.create({seed, carryCombo, gauge, stage: id 또는 null, assist: boolean})`. 없는 id면 예외.
- assist가 true면 부활권 1개를 가지고 시작한다.
- `state.goal = {t, need, have, done}`(없으면 null), `state.stageId`.
- `result()`에 `stage, gauge, gaugeOut, assist, cleared, stars[bool×3], goldens, parcels, width` 추가. `replay()`에 `stage, gauge, assist` 추가. `HBSim.replay`는 모르는 스테이지, 0~100 밖의 gauge면 null.
- 무한 모드의 난수 순서와 규칙은 M0와 같다. `CFG.RULES_VERSION = 5`.
### 4-8. 추가 이벤트
`gustWarn{dir,kind}`, `gustOn{dir,kind}`, `gustOff{}`, `catMove{side}`(자리가 바뀐 뒤 launch 직전), `parcelLost{index}`, `parcelDone{index}`, `goldenStart{until}`, `goldenEnd{}`, `goal{have,need}`(값이 바뀔 때), `clear{stars}`. 클리어 때는 `over`를 내지 않는다.

## 5. 저장 (HBSave, schema 2)
- 추가 필드: `stages:{id:{s:0~7 비트, f:연속 실패 수, k:건너뜀}}, gauge, tutorialDone, stagePlays`. schema 1은 손실 없이 읽는다. 키는 `hb4.save` 그대로.
- merge: 별은 비트 OR, k는 OR, f는 a 우선, gauge는 a 우선, tutorialDone은 OR, stagePlays는 큰 값.
- `HBSave.starCount(save, world)`, `HBSave.unlocked(save, id)`: 앞 스테이지가 클리어(비트 1) 또는 건너뜀이면 열린다. 2-1은 추가로 1세계 별 12개 이상.
- `HBSave.endlessUnlocked(save)`: 1-5 클리어, 또는 plays > 0(기존 유저).
- plays, bestScore, bestFloor, recentRuns, 리더보드 제출은 무한 모드만 쓴다.
- 코인: 기존 층·PERFECT 코인 + 첫 클리어 30(반복 10) + 새로 딴 별 하나당 10.

## 6. 화면
### 6-1. 흐름
- 첫 실행(tutorialDone 아님, plays 0): 홈을 거치지 않고 바로 1-1. 기존 유저는 홈.
- 홈 `#home`: 세계 지도(스테이지 원 8개가 이어진 길, 별 표시, 잠금), 큰 `#btnContinue`("이어하기 1-4"), `#btnEndless`(잠겨 있으면 "1-5를 깨면 열려요"), 기록·도감·설정. 기존 #start를 대체한다.
- 스테이지 시작 `#stageSheet`: 이름, 목표 한 줄, 별 조건 2개, `#btnStageStart`. 다시 도전할 때는 이 창을 거치지 않는다.
- 클리어 `#clear`: 별이 0.35초 간격으로 하나씩 찍힘, 코인, `#btnNext`(크게), `#btnReplay`, `#btnHome`.
- 실패 `#over`: **남은 거리를 가장 크게**("목표까지 2층!", "PERFECT 1번만 더!", "폭이 12px 모자랐어요", "짐이 하나 모자랐어요"), `#btnRetry`(크게), 홈. 무한 모드는 M0 화면.
- 5번 연속 실패부터 부활권을 가지고 시작한다고 알린다. 8번부터 `#btnSkip`(별 0개로 다음 열기)을 보인다. 클리어하면 연속 실패는 0.
### 6-2. 플레이 화면
- 상단은 네 가지만: 목표 진행도(`#goalBar`, 무한 모드는 층수), 점수, 황금 시간 게이지(`#goldBar`), 일시정지(`#btnPause`). 음소거와 코인은 일시정지 창과 홈으로 옮긴다. 일시정지 창에 `#btnPauseHome` 추가.
- 판을 따라다니던 원터치 표시는 없앤다. 놓은 순간의 결과 표시만 남긴다.
- 하늘 아이템 주변 24px까지는 아이템 터치로 처리한다.
- 목표별 표시: 설계도는 다음 자리에 점선 윤곽과 옅은 채움, 이후 2층을 더 옅게. 폭은 탑 위에 필요한 폭의 가는 눈금. 짐은 판 끝의 보따리.
### 6-3. 첫 판 안내 (글을 읽지 않아도 끝낼 수 있어야 함)
- guide 3: 처음 세 층은 놓을 자리를 밝게 칠하고, 판이 PERFECT 범위에 들어오면 색이 바뀌며 손가락 그림이 눌린다. 문장은 "지금!" 하나. 속도는 바꾸지 않는다.
- 새 규칙이 처음 나오는 스테이지(1-2, 1-3, 1-4, 1-5, 1-6, 2-1, 2-8)는 시작 창에 그림 한 개와 12자 안팎의 설명 한 줄.
### 6-4. 예고
- 돌풍 예고: 깃발이 바람 방향으로 서고 화면 가장자리에 같은 방향 줄무늬, 짧은 휘파람 소리. 색만으로 알리지 않는다.
- 황금 시간: 시작 때 화면 가장자리 금빛과 상승음, 남은 시간은 게이지가 줄어드는 것으로. `prefers-reduced-motion`이면 번쩍임 없음.
- 소리는 audio.js에 함수만 추가한다: `gustWarn, gustBlow, meow, parcelLost, parcelDone, star(n), goldenOn, goldenOff`. 외부 파일 금지.
### 6-5. 그림체
기준은 `art/00_style_key.png`. 판은 짙은 갈색 #402D1B 외곽선 2.5px, 위쪽 밝은 면, 오른쪽 어두운 면, 옅은 나뭇결을 CSS로 그린다. 판의 나무색 계열을 기본으로 하고 5층마다 색조만 조금 바꾼다. 화면 창과 버튼의 색 체계는 유지한다.

## 7. 그림 연결 (HBArt, build_v5.py)
- `art/`에 있는 파일을 빌드할 때 넣는다. 이름은 디자인 요청서와 같다(`cat_walk.png`, `item_*.png`, `bg_w1_alley.png` 등).
- 파일이 없으면 대체 표현(이모지나 CSS 도형)으로 그린다. **그림이 하나도 없어도 게임이 완성된 상태로 동작해야 한다.**
- 크기 변환이 필요한데 이미지 라이브러리가 없으면 원본을 넣지 말고 경고를 출력한다. 한 장 300KB, 전체 6MB를 넘으면 경고. `00_style_key.png`는 넣지 않는다.
- `HBArt.url(name)` → data URL 또는 null, `HBArt.has(name)`.

## 8. 기록 이벤트 추가
| 이름 | 값 |
|---|---|
| stage_start | id, try(연속 실패+1), assist |
| stage_end | id, cleared, cause, floors, have, need, stars, duration_ms, goldens, err_mean, err_sd |
| stage_skip | id |
| golden | floor, mode |
| tutorial_done | duration_ms, tries |

## 9. 난이도 기준 (설계자 시뮬레이션, 아이템·부활 없음, 400판씩)
| 스테이지 | 100ms(서툰) | 70ms(보통) | 40ms(숙련) |
|---|---|---|---|
| 1-1 | 100% | 100% | 100% |
| 1-2 | 90% | 100% | 100% |
| 1-3 | 48% | 88% | 100% |
| 1-4 | 98% | 100% | 100% |
| 1-5 | 54% | 94% | 100% |
| 1-6 | 35% | 83% | 100% |
| 1-7 | 16% | 75% | 100% |
| 1-8 | 19% | 76% | 100% |
| 2-1 | 81% | 99% | 100% |
| 2-2 | 61% | 93% | 100% |
| 2-3 | 48% | 82% | 91% |
| 2-4 | 36% | 71% | 98% |
| 2-5 | 48% | 86% | 100% |
| 2-6 | 31% | 64% | 94% |
| 2-7 | 22% | 72% | 99% |
| 2-8 | 21% | 73% | 100% |

탭 오차를 정규분포로 가정했고, 고양이는 오차가 15% 커진다고 가정했다. 실제 사람의 결과가 아니며 플레이테스트로 확정한다.
황금 시간은 100ms에서 판당 0.53회(무한 모드)로 F08 기준(두 판에 한 번)을 만족한다. 그 대신 무한 모드의 중앙값이 100ms 16→20층, 70ms 25→33층으로 늘어난다.

막힘 방지(100ms, 400판씩): 부활권이 있으면 성공률이 1-7 14→21%, 1-8 16→26%, 2-7 22→25%, 2-8 24→31%로 오른다. 5번 실패 뒤 부활권을 주면 8번 안에 깰 확률은 77~92%이고, 나머지는 건너뛸 수 있다. 매 판이 독립이라고 본 계산이다.
계획서와 다른 점: 한 판 길이는 계획의 20~45초가 아니라 7~17초(70ms 기준)다. 짧은 재도전을 우선했고, 플레이테스트에서 싱겁다는 반응이 나오면 층수를 늘린다.

## 10. 완료 기준
- `node tests/sim.test.js`, `node tests/stage.test.js`, `node tests/platform.test.js`, `node tests/save.test.js`, `node tests/build.test.js` 통과.
- 브라우저: 첫 실행 → 1-1 → 클리어 → 1-2, 실패 → 재도전, 8번 실패 → 건너뛰기, 홈 → 무한 모드가 콘솔 오류 없이 동작. 320×568과 390×844에서 넘침 없음.
- 플레이테스트 통과 기준(사람 10명): 8명 이상이 설명 없이 1-1을 끝낸다. 평균 5스테이지 이상을 스스로 이어서 한다. 실패 직후 재도전 비율 65% 이상.
