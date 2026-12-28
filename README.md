# 무한성 쌓기

판을 탭해 떨어뜨려 성을 높이 쌓는 게임입니다. 토스 미니앱(`infinity-castle`)과 웹에서 돌아갑니다.

```bash
python build_v5.py        # dist/index.html 만들기 (Python 3, Pillow)
node tests/run.js         # 자동 검사
node tests/measure.js     # 무한 쌓기 난이도 재기
cd toss && npm install && npm run build   # 토스 묶음(.ait) 만들기 (Node.js 24 이상)
```

- 규칙: `CONTRACT-*.md` (가장 최근 것은 `CONTRACT-M5.md`)
- 토스 연결: `toss/README.md`
- `share/`의 그림은 카카오톡 링크 미리보기가 이 저장소 주소로 불러옵니다. 저장소를 비공개로 바꾸거나 파일을 옮기면 그림이 뜨지 않습니다.
