# M1e — 20층 크기 회복, 안내 말풍선 (정본)
앞선 CONTRACT와 다르면 이 문서가 우선한다. `RULES_VERSION = 9`.

## 1. 20층마다 크기 회복 (무한 쌓기만)
- `HBStages.endless.refill = {every: 20, ratio: 0.5}`(얼리지 않음, sim이 create 때 읽음).
- 20, 40, 60…층에 닿는 착지에서(보너스 타임의 자동 착지 포함) 맨 위 판의 폭을 **잃은 폭의 절반만큼** 되돌린다: `새 폭 = w + max(0, BASE_W − w) × ratio`. 이미 BASE_W 이상이면 그대로.
- 쉼터(applyRest)와 같은 자리에서 그다음에 widenTop으로 적용한다. 판의 중심을 지키고 벽은 넘지 않는다. 다음 판, 기준 자리, 과학자 구간도 함께 갱신된다. 해시에 반영된다.
- `refill{floor, from, gain, w}`를 낸다(회복량 0이어도 낸다). 부활해서 같은 층을 다시 밟아도 한 판에 층마다 한 번만.
- 화면(view): 쉼터보다 크고 또렷하게. 맨 위 판이 0.45초에 걸쳐 넓어지며 초록→금빛으로 빛나고, 늘어난 양쪽에 빛기둥과 별가루. 놓을 자리와 움직이는 판을 가리지 않는다. 소리는 `HBAudio.rest()` 다음에 `HBAudio.zoneClear()`가 아닌 새 함수 `HBAudio.refill()`(5음 음계로 올라가는 넉넉한 화음 0.6초).

## 2. 안내 말풍선
### 2-1 자리와 모습
- 아래쪽 막대의 한 줄(`#itemHint`)을 **안내 고양이 + 말풍선**으로 바꾼다. 놀이 판 안에는 아무것도 띄우지 않는다. 고양이는 막대 왼쪽 끝에 서 있고(높이 36~40px, `cat_point.png` 기본, `cat_cheer.png` 축하, `cat_oops.png` 조심), 말풍선은 그 오른쪽에 꼬리가 고양이를 향하게. 아래 막대 높이는 지금보다 10px 넘게 커지지 않고, 말풍선이 있을 때와 없을 때 높이가 같다.
- 말할 것이 없으면 말풍선은 사라지고 고양이만 남는다. 나타날 때 0.18초 톡 튀고, 사라질 때 0.15초. reduced-motion이면 투명도만.
- 글자 13px(320px 폭 화면 12px), 한 줄, 잘리지 않음. 색: 보통 = 크림색, 축하(cheer) = 금색, 조심(warn) = 연한 주황.
- 예전 기본 문구("화면을 탭해 판을 쌓아 보세요…")는 없앤다. `setItemHint`가 내던 아이템 문장도 이 말풍선으로 낸다(id 'item', 중요도 2).

### 2-2 고르는 규칙 — 새 모듈 `src/guide.js` (HBGuide, DOM 없음, SCRIPTS에서 sim.js 바로 뒤)
- `HBGuide.create({mission:bool, first:bool, best:기록 층, goalText:문자열|null})` → `{event(ev, state, now), say(msg, now), current(now), reset()}`. now는 ms. `event`는 착지처럼 여러 이벤트가 한꺼번에 와도 된다. `current(now)`는 지금 보일 `{id, text, face:'point'|'cheer'|'oops', tone:'normal'|'cheer'|'warn'}` 또는 null. `Math.random`을 쓰지 않는다.
- 메시지마다 중요도 p와 보이는 시간. p3 = 2000ms, p2 = 1800ms, p1 = 1600ms.
- 더 중요한 것은 바로 바꾼다. 같은 중요도는 지금 것이 900ms 넘게 보였으면 바꾸고, 아니면 버린다. 덜 중요한 것은 버린다(조심 글은 하나만 최대 3.4초 기다렸다가 이어서 낸다). 다만 p3끼리는 버리지 않고 두 개까지 줄을 세워 앞의 것이 1400ms 보인 뒤 잇는다. 줄에서 5초 넘게 기다린 것은 버린다.
- 같은 id는 정해진 쉬는 시간 안에 다시 나오지 않는다(표). "구간"은 `state.zone.index`가 바뀌면 다시 가능.
- p1은 마지막 메시지가 끝나고 1500ms가 지나야 나온다(수다스럽지 않게).

| id | 언제 | 글 | p | 얼굴/색 | 다시 |
|---|---|---|---|---|---|
| start | create 뒤 첫 `launch` 또는 첫 current 호출 | first면 "화면을 탭하면 블록이 놓여요", 미션에서 goalText가 있으면 그 글, 아니면 "안전하게 블록을 쌓아봐요" | 2 | point/normal | 한 판 1번 |
| refill | refill | "{floor}층 보너스! 50% 크기 회복!" | 3 | cheer/cheer | 층마다 |
| floor | floors가 20의 배수이거나 50(보너스 타임 중 제외, 무한만) | "축하해요, {n}층을 넘었어요!" | 3 | cheer/cheer | 층마다 |
| record | best > 0이고 처음 floors > best | "신기록이에요! 계속 가요!" | 3 | cheer/cheer | 한 판 1번 |
| nearRecord | best ≥ 10이고 best − floors = 3 | "신기록까지 3층 남았어요!" | 1 | point/normal | 한 판 1번 |
| bonus | bonusStart | "보너스 타임! 10층을 쌓아 드려요" | 3 | cheer/cheer | 매번 |
| bonusEnd | bonusEnd | "준비됐죠? 다시 쌓아봐요" | 2 | point/normal | 매번 |
| bonusSoon | state.bonusReady이고 bonusStreak = 4 | "PERFECT 한 번 더! 곧 보너스예요" | 1 | point/normal | 횟수마다 |
| refillSoon | floors % 20 = 16이고 topW < 150 (무한) | "4층만 더! 크기가 돌아와요" | 1 | point/normal | 층마다 |
| fog | fogOn | "조심해요, 안개 때문에 보이지 않아요" | 2 | oops/warn | 구간 1번 |
| gust | gustWarn, kind basic | "강풍으로 블록 이동이 불규칙해요" | 2 | oops/warn | 구간 1번 |
| kite | gustWarn, kind kite | "큰 연이 와요. 자리를 기억해요!" | 2 | oops/warn | 구간 1번 |
| cannon | cannonAim | "대포가 노려요! PERFECT로 막아요" | 2 | oops/warn | 구간 1번 |
| bird | birdCarry | "높이 올라가요. 점선을 보세요!" | 2 | oops/warn | 구간 1번 |
| snow | zone에 snow | "눈길이에요. 놓으면 미끄러져요" | 2 | oops/warn | 구간 1번 |
| fire | zone에 fire | "불타는 벽에 닿기 전에 놓아요" | 2 | oops/warn | 구간 1번 |
| cat | zone에 cat 또는 bosscat | "고양이가 장난쳐요. 침착하게!" | 2 | oops/warn | 구간 1번 |
| plan | zone에 plan | "점선 자리에 맞춰 놓아봐요" | 2 | point/normal | 구간 1번 |
| storm | zone에 storm 또는 wind | "바람이 불어요. 흔들림을 보세요" | 2 | oops/warn | 구간 1번 |
| gravity | zone에 gravity | "둥실둥실, 천천히 노려봐요" | 2 | point/normal | 구간 1번 |
| sci | sciIn | "과학자 도착! 청록 구간은 느려져요" | 2 | cheer/cheer | 매번 |
| golden | goldenStart | "황금 시간! 점수가 더 커져요" | 2 | cheer/cheer | 매번 |
| box | itemSpawn, id bonus | "보너스 상자예요! 얼른 터치해요" | 2 | point/cheer | 매번 |
| sky | 그 밖의 첫 itemSpawn | "하늘 아이템을 터치해 보세요" | 1 | point/normal | 한 판 1번 |
| combo | land의 combo가 3, 7, 12 | "좋아요! PERFECT 연속 {n}번!" | 1 | cheer/cheer | 횟수마다 |
| thin | land 뒤 topW < 60 | "블록이 좁아요. 침착하게!" | 1 | oops/warn | 12초 |
| cut | perfect가 아닌 land에서 폭이 25% 넘게 줄고 topW ≥ 60 | "괜찮아요, 천천히 맞춰봐요" | 1 | point/normal | 12초 |
| revive | revive | "다시 기회를 얻었어요!" | 3 | cheer/cheer | 매번 |
| missionSoon | 미션, goal.need − goal.have = 2 (goal 이벤트) | "조금만 더! 목표가 코앞이에요" | 1 | cheer/normal | 한 판 1번 |

- 혼합 구간은 두 장애물의 글이 차례로 나올 수 있게, zone 이벤트로 나오는 글은 첫째 장애물 것만 낸다(둘째는 자기 이벤트가 있으면 그때).
- 미션에서도 장애물 이벤트(fogOn, gustWarn, catMove 처음 → cat)와 cut, thin, combo, sky는 같다. `state.zone`이 없으면 "구간 1번" = 한 판 1번.
- `over`, `clear`가 오면 지금 것과 줄을 모두 지운다.
### 2-3 화면 연결 (ui.js, main.js)
- 판이 열릴 때 create, 이벤트마다 event, 매 프레임 current를 불러 **id나 글이 바뀔 때만** DOM을 고친다. 일시정지 동안 now를 멈춘다(놀이 시간 기준).
- 새의 `fall` 때문에 land가 늦게 보일 때는 guide에도 늦게 넘긴다.
- 같은 말을 두 번 하지 않는다: `#fxLine`에서 birdCarry 글, 10층 배지 글("배지 +500"은 점수만 짧게)을 뺀다. 구간 배너는 그대로.

## 3. 사용자 의견 반영 (2-1보다 우선)
- 고양이와 말풍선을 크게 한다(고양이 64~84px, 글자 14.5~18px). 놀이 화면 맨 아래로 올라와도 된다. 다만 0층의 받침 판과 움직이는 판은 가리지 않고, 터치는 통과시킨다.
- 회복량이 0.5 이하이면(이미 최대 폭) refill 글은 내지 않고 floor 축하 글만 낸다.
