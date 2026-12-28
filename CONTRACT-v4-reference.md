# 한 뼘 쌓기 v4 — M0 기반 정비 설계서 (정본)

목적: 플레이 감각은 v3.1을 유지하면서 ① 같은 판을 완전히 재현하고 ② 플레이 데이터를 남기고 ③ 토스 미니앱에 연결할 수 있는 구조로 바꾼다.
M0에서 새 콘텐츠(여행 모드, 새 방해 요소, 새 아이템)는 만들지 않는다.

`work-v3/`는 읽기 전용이다. 이 폴더(`work-v4/`)만 수정한다. `tests/`와 이 문서는 설계자 소유이므로 구현자가 수정하지 않는다.

## 1. 모듈 (모두 ES5, 전역 하나씩, 빌드에서 이 순서로 합침)
| 파일 | 전역 | 역할 | 금지 |
|---|---|---|---|
| src/core.js | HBCore | 순수 규칙·수치 | DOM, 시계, Math.random/sin/cos/exp/pow |
| src/sim.js | HBSim | 한 판의 진행(상태·입력·이벤트·재생) | 위와 같음, 타이머 |
| src/platform.js | HBPlatform, HBSave | 저장·기록 전송·토스 연결·앱 전환 | 게임 규칙 |
| src/bg.js, src/audio.js | HBBg, HBAudio | v3 그대로 | |
| src/view.js | HBView | 탑·판·입자·하늘 아이템 그리기 | 점수·판정 계산 |
| src/ui.js | HBUi | HUD·시트·모달·토스트·슬롯 | 점수·판정 계산 |
| src/main.js | (없음) | 부팅·루프·입력 연결 | 점수·판정 계산 |

`engine-v3-reference.js`는 v3 엔진 사본이다. 동작과 연출의 기준으로 읽기만 한다.
문법: var/function만. 화살표 함수, let/const, class, 템플릿 리터럴, 기본 인자, 구조분해, async/await 금지. Promise는 platform.js에서 토스 API를 받을 때만 쓴다.

## 2. 결정성 원칙
- 1틱 = 1/240초. 게임에 영향을 주는 모든 시간은 정수 틱이다.
- 논리 세계 폭은 항상 390. 화면 폭 차이는 view의 배율로만 처리한다. 화면 높이는 규칙에 영향을 주지 않는다.
- 난수는 `HBCore.rng(seed, stream, index)`만 쓴다. 유저의 행동이 다른 난수의 순서를 바꾸면 안 된다.
- JS 엔진(V8, JavaScriptCore)마다 값이 다를 수 있는 Math.sin/cos/exp/pow/random, Date를 core.js·sim.js에서 쓰지 않는다. 사칙연산, `%`, Math.floor/round/min/max/abs/imul만 허용한다.

## 3. core.js 변경 (v3 사본 수정)
- `CFG.RULES_VERSION = 4`, `CFG.WORLD_W = 390`, `CFG.TICK_HZ = 240` 추가.
- `CFG.SPEED_FLOOR_ADD = 2.5`, `CFG.SPEED_ADD_MAX = 160`(난이도 1차 조정). 다른 수치는 유지.
- `sinTurn(u)`: 1회전 단위 사인. `u - Math.floor(u)`로 줄이고 1/4 대칭으로 접은 뒤 x^13 항까지의 테일러 다항식. 오차 1e-7 이하. windOffset, orbitOffset, rhythmMult는 이것을 쓴다.
- `rng(seed, stream, index)`: uint32 세 값을 Math.imul 혼합해 만든 초기 상태로 0 이상 1 미만의 수를 차례로 돌려주는 함수를 반환. 같은 인자면 항상 같은 수열.
- `STREAM = {CHAOS:1, ITEM:2, INTERVAL:3, SNOW:4, BONUS:5, POS:6}`.
- `climateFor(floor, seed)`: 순수 함수. 61층 이상은 `chaosClimates(rng(seed, STREAM.CHAOS, block))`. `chaosMemo`는 삭제.
- 주석의 함수 설명도 고친다.

## 4. sim.js
### 4-1. API
```
var sim = HBSim.create({seed: uint32, carryCombo: 0});
sim.step();                 // 1틱 진행
sim.advanceTo(tick);        // 해당 틱까지 진행(이미 지났으면 아무것도 안 함)
sim.tap();                  // 현재 틱에 판을 놓음. 받아들이면 true, phase가 'fly'가 아니면 false
sim.pick(uid);              // 현재 틱에 하늘 아이템 획득. 성공 true
sim.state                   // 읽기용 상태(아래)
sim.drainEvents();          // 쌓인 이벤트 배열을 돌려주고 비움
sim.result();               // {v, seed, carry, ticks, floors, score, coins, bestCombo, perfects, cause, items, carryOut, hash}
sim.replay();               // {v, seed, carry, inputs, endTick}
HBSim.replay(rep);          // 새 sim으로 재생해 result() 반환. 거부된 입력·버전 불일치·틱 역행이면 null
HBSim.createDriver(sim);    // 4-5
```
- 받아들여진 입력만 `inputs`에 `[tick, 't']` 또는 `[tick, 'p', uid]`로 남긴다. 입력은 "그 틱까지 step이 끝난 직후" 적용한다.
- `hash`: 착지마다 층·판의 x·폭(1/1000px 정수)·점수를 섞은 uint32. 재생 비교용.
- 'over'가 된 뒤 step은 아무것도 바꾸지 않는다(tick도 고정). `endTick`은 그 틱이다.
- 테스트·디버그용 주입은 `sim.debugGive(id)`, `sim.debugSpawn(id)`로 두고 `/*DEBUG-BEGIN*/ ... /*DEBUG-END*/`로 감싼다.

### 4-2. state
`tick, phase('fly'|'wait'|'over'), floors, score, combo, bestCombo, coins, perfects, contacts, climate[], stage{index,name,from,to}, windDir, windDiff, windCur, topX, topW, flyW, fly{x(판정에 쓰는 실효 x), w, vx, bounces, slow} 또는 null, blocks[{x,w,band}], inv[{id,dur,age}], field[{uid,id,golden,baseX,bornTick,dieTick}], runItems[], cause(null|'miss'|'thin'), landErr[](착지마다 부호 있는 중심 오차 px, 소수 1자리)`
- blocks의 x는 바람 흔들림(windCur)을 뺀 값이다. 화면 위치는 x + windCur.

### 4-3. 규칙 (v3 엔진의 drop/launch/update/metaOn*을 그대로 옮김)
- 시작: floors 0, 폭 INIT_W, 받침 폭 BASE_W 중앙, 첫 판은 화면 중앙에서 오른쪽으로 출발, 이후 짝수 층 왼쪽 벽·홀수 층 오른쪽 벽에서 출발. 콤보는 carryCombo로 시작.
- 층이 정해지면 climate, stage, 바람 방향을 갱신하고 속도 = moveSpeed × rhythmMult(tick/240, floor). 방향별 바람 배율은 v3와 같다.
- 매 틱: ① windCur += (목표 - windCur) × 0.05666455 ② 판 이동과 벽 반사, 화염이면 닿을 때마다 burnOnce(방화 장갑이 먼저 막음) ③ 눈 미끄러짐 ④ 대기 종료 시 다음 판 ⑤ 하늘 아이템 만료 ⑥ 예약된 보너스 아이템.
- 실효 x는 무중력이면 orbitOffset × climateScale을 더하고 0~390-w로 제한. 판정 목표는 topX + windCur.
- 착지 후 대기: round(0.088 × FALL_SPEED / fallSpeed × 240)틱. 부활 후 대기: 125틱.
- 눈: 착지 84틱 뒤 시작, 62틱 동안 1-(1-k)^3로 이동. 방향은 rng(seed, SNOW, 착지층). 미끄럼 방지가 있으면 시작 시점에 소모하고 취소. 그 사이 새 판이 쌓이면 취소.
- 점수 순서: 착지 점수 → 마일스톤 → 화염 벽 착지 → 원터치 보너스 → 아슬 착지 → 층 배지 → 스테이지 클리어. 값은 모두 v3와 같다.
- 아이템: 자석 > 정밀 안경 우선, 감속은 launch 때 정한 slow가 true인 착지에서만 1 감소, 부활은 콤보 유지, 인장은 result().carryOut으로 콤보 전달. 슬롯 3칸·같은 아이템 충전·가장 오래된 것 교체·확장 즉시 적용·황금 별 +500점 +25코인도 v3와 같다.
- 등장: 5층에 첫 아이템, 다음은 spawnInterval(rng(seed, INTERVAL, n)). 종류는 rollSpawn(rng(seed, ITEM, n)), n은 등장 순번. 20·40·60…층 클리어 보너스는 120틱 뒤, 25% 황금 별·나머지 희귀, rng(seed, BONUS, 층). 이미 over면 취소.
- 수명: 일반 1440틱, 황금 1200틱. baseX는 84~236 안에서 rng(seed, POS, uid)로 정한다. 떠 있는 다른 아이템과 84px 미만이면 최대 8번 다시 뽑는다.

### 4-4. 이벤트 (view·ui·audio용)
모두 `{type, tick, ...}`: `launch{floor,climate}`, `bounce{side,bounces}`, `burn{side,w,atMin,flying}`, `land{x,w,perfect,cut,add,combo,bounces,floor,band}`, `milestone{points}`, `contact{points,rate,bounces}`, `near{points}`, `badge{floor,points}`, `stageClear{points}`, `stage{index,name,climate}`, `fever{on}`, `snowStart{to}`, `itemSpawn{uid,id,golden}`, `itemPick{uid,id,slot,mode:'new'|'charge'|'replace'|'instant',replaced}`, `itemMiss{uid,id}`, `itemUse{id,left}`, `revive{}`, `over{cause}`

### 4-5. 드라이버 (화면 주사율과 분리)
```
var d = HBSim.createDriver(sim);
d.start(tMs); d.frame(tMs); d.tap(tMs); d.pick(tMs, uid); d.pause(); d.resume(tMs);
```
- 목표 틱 = floor((경과 ms - 버린 시간) × 240 / 1000 + 1e-6).
- 직전 호출과의 간격이 250ms를 넘으면 초과분은 버린다. 정지 중 시간은 흐르지 않는다.
- tap/pick은 그 시각까지 진행한 뒤 적용한다. 이미 지난 시각이면 현재 틱에 적용한다.
- 같은 입력 시각이면 30·60·120·144Hz에서 결과가 같아야 한다(간격 250ms 이하일 때).

## 5. platform.js
### 5-1. HBPlatform
```
HBPlatform.init()                    // 앱 전환 감지 연결, 토스 유무 판단. 예외를 던지지 않는다
HBPlatform.kind()                    // 'toss' | 'web'
HBPlatform.log(name, params)         // 값은 문자열·숫자·불리언만
HBPlatform.submitScore(score, cb)    // cb(true|false). 웹은 false
HBPlatform.openLeaderboard()         // 가능하면 true
HBPlatform.onHide(fn); HBPlatform.onShow(fn);
HBPlatform.onBack(fn)                // 토스: graniteEvent backEvent. 웹: 아무것도 안 함
HBPlatform.close()                   // 토스: Screen.close()
HBPlatform.storage()                 // {get(key, cb(err, valueOrNull)), set(key, value, cb(err))}
```
- 토스 SDK는 `window.HBToss`(toss/main.js가 SDK에서 꺼내 넣어 줌: User, Storage, Game, Analytics, Screen, graniteEvent)로만 접근한다. 없거나 일부만 있거나 실패해도 게임은 계속 진행된다.
- log: 토스면 `Analytics.log({log_name, log_type:'event', params})`. 웹이면 localStorage `hb4.events`에 최근 200건.
- submitScore: `Game.setLeaderboardScore({score: String(정수)})`, statusCode가 'SUCCESS'일 때만 true.
- onHide는 visibilitychange(hidden)와 pagehide, onShow는 visibilitychange(visible)와 pageshow. 연속 중복 호출은 한 번으로 합친다.

### 5-2. HBSave
```
HBSave.defaults()          // {schema:1,bestScore:0,bestFloor:0,plays:0,totalFloors:0,bestCombo:0,coins:0,recentRuns:[],sound:true,vibrate:true,carryCombo:0}
HBSave.normalize(any)      // 손상된 값도 안전한 저장 객체로
HBSave.fromLegacy(getter)  // stack_* → 없으면 hb2.* (v3 loadRecords와 같은 키). getter(key)는 문자열 또는 null. 쓰기 없음
HBSave.merge(a, b)         // 숫자 기록은 큰 값, recentRuns는 a가 비면 b, 설정(sound,vibrate)과 carryCombo는 a 우선
HBSave.load(cb)            // cb(save)
HBSave.commit(save, cb)    // cb(ok)
```
- 저장 키는 `hb4.save`(JSON) 하나. 기존 stack_*·hb2.* 키는 지우거나 고치지 않는다.
- load: 저장소 읽기 → 기존 기록과 merge(저장소가 a). 1500ms 안에 응답이 없거나 실패하면 localStorage 값으로 시작한다.
- **유실 방지**: 토스 저장소 읽기에 성공한 적이 없으면 토스 저장소에 쓰지 않는다. 그동안은 localStorage에만 쓴다. 늦게라도 읽기가 성공하면 그때부터 merge해 쓴다.
- cb는 정확히 한 번만 호출한다.

### 5-3. 기록 이벤트
| 이름 | 시점 | 값 |
|---|---|---|
| app_open | 부팅 완료 | kind, plays, best_floor |
| run_start | 판 시작 | nth(누적 판), seed, rules, carry |
| run_end | 판 종료 | nth, floors, score, cause, duration_ms, stage, perfects, contacts, items, err_mean, err_sd, best(신기록 여부) |
| retry | 결과 화면에서 다시 하기 | delay_ms, floors |
| item_pick, item_miss | 획득·놓침 | id, floor |
| app_hide | 앱 전환 | state, floors |

## 6. view·ui·main
- v3의 화면, 문구, 소리, 진동, 연출 시간을 유지한다. 저장·설정·기록·도감·일시정지 동작도 유지한다.
- `#stage` 안에 폭 390의 `#world`를 두고 `transform: scale(stageWidth/390)`, 높이는 stageHeight/배율. `#stack`, `#fx`, `#layer`는 `#world` 안으로 옮긴다. fx 캔버스 해상도는 DPR×배율을 반영한다.
- 시작 전 화면은 입력을 주지 않는 시연용 sim을 그린다. 시작하면 새 sim을 만든다.
- 시드는 `crypto.getRandomValues`, 없으면 Math.random으로 main.js에서 만든다.
- 입력 시각은 pointerdown의 `event.timeStamp`를 쓴다. performance.now 기준과 1초 넘게 다르면 performance.now를 쓴다.
- 점수·층·콤보는 항상 sim.state에서 읽는다. view/ui가 따로 계산하지 않는다.
- 앱이 가려지면: 진행 중이면 정지하고 모든 소리를 멈춘다. 돌아오면 "이어하기" 시트(`#pause`, 버튼 `#btnResume`)를 띄우고, 누르면 이어진다. 자동으로 재개하지 않는다.
- 뒤로 가기: 열린 모달·시트 닫기 → 플레이 중이면 이어하기 시트 → 시작·결과 화면이면 종료 확인(`#exit`, `#btnExitYes`, `#btnExitNo`). alert/confirm 금지.
- 토스 닫기 버튼과 겹치지 않도록 `.hud` 위쪽 여백은 `env(safe-area-inset-top)`과 CSS 변수 `--hb-top`(기본 0) 중 큰 값.
- 배포본에 `window.__HB`가 없어야 한다. 개발본에서는 `window.__HB = {stats(), tap(), sim(), give(id), spawn(id), autoTap(tol)}`를 DEBUG 블록 안에 둔다. stats()는 최소 {state, floors, score, combo, coins, best, bestFloor, paused, over}.

## 7. 빌드 (build_v4.py, 표준 라이브러리만)
- `python build_v4.py` → `dist/index.html`(배포: DEBUG 블록 제거), `dist/index.dev.html`(개발: 유지).
- 배포본에 `__HB`나 `DEBUG-BEGIN`이 남으면 오류 코드 1로 끝낸다. DEBUG 짝이 안 맞아도 오류.
- 외부 요청 0. 결과는 LF, UTF-8(BOM 없음).

## 8. toss/ (연결부 소스)
- `toss/main.js`: `@apps-in-toss/web-framework`에서 User, Storage, Game, Analytics, Screen, graniteEvent를 가져와 window.HBToss에 넣는 ES 모듈.
- `toss/README.md`: 콘솔에서 앱 등록 → `npm install @apps-in-toss/web-framework` → `npx ait init` → dist 연결 순서. 앱 이름은 `YOUR_APP_NAME`으로 비워 둔다. npm install은 실행하지 않는다.

## 9. 완료 기준
- `node tests/sim.test.js`, `node tests/platform.test.js`, `node tests/build.test.js` 모두 통과.
- 브라우저에서 시작 → 플레이 → 실패 → 다시 하기, 앱 전환 → 이어하기가 콘솔 오류 없이 동작.
