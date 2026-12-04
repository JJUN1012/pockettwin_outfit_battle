# PLAN: OpenAI 기본 사고량을 low로 변경

## 배경

gpt-6-luna를 코디 2개 × 3라운드로 다시 측정했다.

| effort | 표준편차 (outfit-01 / 02) | 출력 토큰 6회 | smoke |
|---|---|---|---|
| medium | 10.7 / 14.2 | 3,048 | 통과 |
| low | 8.0 / 10.6 | 2,405 | 통과 |

low도 안정성이 떨어지지 않았고, 비용과 응답 시간이 더 적다. 기본값을 low로 바꾼다.

## 변경

1. `lib/judge/providers/openai.ts`: `OPENAI_REASONING_EFFORT` 기본값 `medium` → `low`. 모델 기본값(`gpt-6-luna`)과 나머지 동작은 그대로 둔다.
2. `.env.example`: `OPENAI_REASONING_EFFORT=low`
3. `lib/judge/providers/openai.test.ts`: 기본값을 기대하는 곳(빈 값·공백 값 포함)만 `low`로 고친다. 환경 변수 덮어쓰기 테스트는 기본값과 다른 값(예: `medium`)을 쓰도록 조정해서 덮어쓰기가 실제로 검증되게 한다.

다른 제공사 설정은 바꾸지 않는다. 실제 API는 호출하지 않는다.

## 완료 조건

`npm test`, `npx tsc --noEmit`, `npm run lint` 통과.
