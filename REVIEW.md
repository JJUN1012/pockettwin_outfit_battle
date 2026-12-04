# REVIEW 8: 정석형 점수가 0점·50점이면 보정하지 않음

CLAUDE.md "이미지 심사와 점수 규칙" 2번이 바뀌었다. `themeReference`가 0 또는 50이면 정석형 `themeAdjustment`는 항상 0이다. 이전에는 50점에 +1(또는 0점에 −1)이 뽑히면 공통점수는 상·하한에 막혀 그대로인데 응답에 `themeAdjustment: 1`이 남았다. 이제 응답의 `themeAdjustment`는 항상 실제로 적용된 값이다.

## 수정 (`lib/judge/score.ts`)

- `buildOutfitScore`에서 `themeReference`가 0 또는 50이면 정석형 보정을 0으로 강제한다. 넘겨받은 `themeAdjustment` 값과 관계없이 적용해서, `parseJudgeResponse`와 평균 보정 경로 모두 같은 규칙을 따르게 한다.
- 나머지 계산(공통점수 상·하한 `min/max`, 다른 심사위원, 합계, 순위)은 바꾸지 않는다.
- 응답 형식은 바꾸지 않는다.

## 테스트 (`lib/judge/score.test.ts`)

- theme 50 + 난수 0.999(원래 +1) → 정석형 `themeAdjustment` 0, `commonScore` 50, `score` 100.
- theme 0 + 난수 0(원래 −1) → 정석형 `themeAdjustment` 0, `commonScore` 0, `score` 0.
- theme 49 + 난수 0.999 → +1, `commonScore` 50. theme 1 + 난수 0 → −1, `commonScore` 0 (경계 바로 안쪽은 지금처럼 보정한다).
- 기존 테스트 중 0점·50점에 ±1을 기대하는 것이 있으면 새 규칙에 맞게 고친다.

## 문서

- `docs/llm-judge-test-plan.md`의 themeAdjustment 설명(표와 고정 난수 테스트 설명)에 "themeReference가 0 또는 50이면 0" 규칙을 반영한다.
- `battle-contract.json`에 0점·50점 예시가 있으면 규칙에 맞는지 확인한다(현재는 없음).

## 완료 조건

`npm test`, `npx tsc --noEmit`, `npm run lint`가 모두 통과한다. 실제 모델 API는 호출하지 않는다. 커밋하지 않는다.
