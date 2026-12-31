# 로스트아크 도우미

https://kolyn092.github.io/

- **원정대**: 캐릭터명으로 원정대를 불러와 전투력에 맞는 주간 레이드와 예상 골드를 보여줍니다.
- **주간**: 캐릭터별·원정대 주간 체크리스트. 수요일 오전 6시(KST)에 초기화됩니다.
- **로요일**: 수요일 초기화 전에 끝낼 일, 주간 구매, 보상 수령 체크리스트. 초기화 시각이 다른 항목(월요일 0시, 매월 1일, 매일)은 따로 비워집니다.
- **젬 가공**: 화면 인식(PC 크롬·엣지)이나 직접 입력으로 지금 뜬 항목을 넣으면 목표 달성 확률이 가장 높은 행동을 알려줍니다. 화면은 브라우저 안에서만 처리합니다.

원정대 조회에는 [로스트아크 Open API](https://developer-lostark.game.onstove.com) 키가 필요합니다. 키와 모든 기록은 사용자의 브라우저(localStorage)에만 저장됩니다. **키를 이 저장소에 넣지 마세요.**

## 개발

```sh
npm ci
npm run dev
npm test
npm run build
```

`main`에 병합하면 GitHub Actions가 빌드 결과를 `gh-pages` 브랜치에 올립니다.

게임 수치는 패치마다 바뀝니다. 레이드 표는 `src/lib/raids.ts`, 젬 가공 확률은 `src/lib/gem.ts`, 기본 할 일은 `src/lib/tasks.ts`, 가공 창에서 읽는 위치는 `src/lib/vision.ts`에 있습니다.
