# PLAN: POST /api/judge 라우트 (실패 처리 포함)

## 배경

심사 로직(`lib/judge`)은 코디 한 장 단위로 완성되어 있다. 이제 화면이 부를 배틀 단위 API를 만든다. **CLAUDE.md의 "화면과 서버가 공유하는 데이터", "이미지 심사와 점수 규칙", "심사 실패 처리" 절을 먼저 읽고 그대로 따른다.** 화면(`/`, `/battle`, `/battle/result`)은 이번 범위가 아니다.

## 요청과 응답

- `POST /api/judge`, 본문 `{ themeId, outfitIds }`
- 요청 검증 실패 → HTTP 400 `{ error: { code: "invalid_request", message } }`
  - JSON이 아님, themeId가 등록된 주제가 아님(`data/themes.ts`), outfitIds가 배열이 아님, 정확히 8개가 아님, 중복, 등록되지 않은 코디(`data/outfits.ts`)
  - 이때는 모델을 호출하지 않는다.
- 성공 → HTTP 200 `{ theme: { id, title }, rankings: [{ outfitId, themeReference, reviews, total, rank, fallback? }] }`
  - `rankOutfits`로 정렬·공동 순위를 계산한다. 화면이 다시 계산하지 않는다.
- 게임 취소 → HTTP 503 `{ error: { code: "game_cancelled", reason: "multiple_failures" | "unrecoverable", failedOutfitIds } }`
  - 오류 상세(detail, status, 제공사 메시지)는 응답에 넣지 않는다. 서버 로그(`console.error`)에만 남긴다. 키 값은 이미 마스킹되어 있다.

## 처리 흐름 (`lib/judge/battle.ts` 새 파일 + 얇은 `app/api/judge/route.ts`)

로직은 `lib/judge/battle.ts`의 `runBattle(theme, outfits, { provider?, random?, concurrency? })`에 둔다. route는 요청 검증, `runBattle` 호출, HTTP 응답 변환만 한다. 테스트는 `runBattle` 위주로 쓴다.

1. 8개 코디를 `judgeOutfit`으로 심사한다. 동시 실행은 최대 4개(`concurrency` 기본 4)로 제한한다. 외부 라이브러리 없이 간단한 풀로 구현한다. provider는 요청마다 한 번만 만든다(`createJudgeProvider()`).
2. 실패 분류: `judgeOutfit` 결과에 `retryable: boolean`을 추가한다(`JudgeFailure` 공통 필드).
   - `api` 단계: `ProviderApiError.transient`가 false면 retryable false(크레딧 소진, 401, 400 등).
   - `image` 단계(서버 이미지 파일 문제): retryable false.
   - 그 밖(refusal, schema·range 등 응답 검증 실패, 재시도 소진한 일시적 오류): retryable true. 즉 "그 코디만의 실패"로 센다.
3. 조기 중단: retryable false 실패가 하나라도 나오거나 실패가 2개가 되면, 아직 시작하지 않은 코디는 시작하지 않는다(토큰 절약). 이미 진행 중인 호출은 끝나기를 기다리되 결과는 버린다.
4. 판정 (CLAUDE.md 표 그대로):
   - retryable false 실패가 하나라도 있음 → 취소, reason `unrecoverable`
   - 실패 2개 이상 → 취소, reason `multiple_failures`
   - 실패 1개 → 평균으로 채움
   - 실패 0개 → 정상
   - `failedOutfitIds`는 outfitId 오름차순이다.
5. 평균 채우기: 성공한 7개의 모델 점수를 심사위원별로 평균 내 반올림한다(`Math.round`). theme은 각 결과의 `themeReference`, 나머지는 각 review의 `individualScore`를 평균한다. 이 다섯 값을 `score.ts`의 점수 규칙에 그대로 넣어 OutfitScore를 만든다. 단, 정석형 보정은 0으로 고정한다. 이를 위해 `score.ts`에서 "모델 점수 5개 → OutfitScore" 계산 부분을 별도 함수(예: `buildOutfitScore(outfitId, scores, random)`)로 분리하고 `parseJudgeResponse`와 평균 채우기가 함께 쓴다. 결과 항목에 `fallback: "average"`를 붙인다.
6. 서버 로그: 코디별 provider/model, 시도 수, 성공 여부, 실패 단계, 토큰 합계를 한 줄씩 남긴다. 키 값과 이미지 base64는 남기지 않는다.

`app/api/judge/route.ts`:
- `export const runtime = "nodejs"` (fs, sharp 사용)
- 예상하지 못한 예외(provider 생성 실패 = 키 없음 등)는 HTTP 503 `game_cancelled` / `unrecoverable`로 응답하고 로그를 남긴다. failedOutfitIds는 요청한 8개 전부다.

## 문서

- `battle-contract.json`에 `uiErrorResponse`(취소 응답 예시)를 추가한다. 기존 `uiResponse`는 그대로 둔다. 1명이 평균으로 채워진 예시는 `uiResponseWithFallback`으로 추가한다. 값은 실제 규칙과 맞아야 한다(나머지 7명 평균, 반올림, 정석형 보정 0, total·rank 재계산).
- `docs/llm-judge-test-plan.md`에 실패 처리 표와 API 응답 형식을 추가한다.

## 테스트 (vitest, 실제 API 호출 금지)

`runBattle`은 가짜 provider(코디별로 성공/일시적 실패/비일시적 실패/검증 실패를 지정)로 테스트한다. 이미지 읽기가 필요하면 `public/outfits/outfit-01.png`처럼 실제 파일을 쓰거나 `readOutfitImage`를 mock한다. 재시도 대기는 `sleep` 주입이나 fake timer로 0에 가깝게 만든다.

- 8개 모두 성공 → rankings 8개, fallback 없음, 공동 순위 규칙 확인
- 1개가 검증 실패(재시도 소진) → rankings 8개, 그 코디만 `fallback: "average"`, 점수가 나머지 7개 평균과 규칙대로 일치
- 2개 실패 → `multiple_failures`, failedOutfitIds 정렬
- 1개가 비일시적 API 오류(예: 401 / insufficient_quota) → `unrecoverable`, 재시도 없음
- 조기 중단: 첫 코디가 비일시적 오류면 시작하지 않은 코디의 provider 호출이 일어나지 않는다(concurrency 1로 확인)
- 동시 실행 수가 concurrency를 넘지 않는다
- route: 잘못된 본문 6가지 → 400, 모델 호출 없음. 정상 요청 → 200 (provider를 mock 제공자 또는 가짜로). 취소 → 503, 응답에 detail 없음.
  - 등록 코디가 아직 2개뿐이므로 route 테스트는 `data/outfits.ts`를 vi.mock해서 8개(이미지는 outfit-01/02 파일 재사용)로 만든다. 실제 `data/outfits.ts`는 바꾸지 않는다.

## 완료 조건

- `npm test`, `npx tsc --noEmit`, `npm run lint` 통과.
- 실제 API는 호출하지 않는다. `npm run build`는 시도해 보고 결과를 보고한다(샌드박스 문제로 실패하면 그대로 적는다).
