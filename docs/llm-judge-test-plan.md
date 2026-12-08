# LLM 이미지 심사 연동 테스트 계획

## 목표

샘플 주제 1개와 코디 이미지 2장을 실제 LLM에 보내, 점수 JSON이 **반복 호출해도 안정적으로** 파싱되고 범위 검증을 통과하는지 확인한다. `POST /api/judge`는 같은 코디별 심사 로직을 재사용한다.

이번 테스트에서 확인하는 것:

1. 모델이 이미지 바이트를 실제로 받아 심사한다.
2. 응답이 정해진 JSON 형태로 파싱된다.
3. 모델이 반환한 다섯 점수가 0~50 정수이고, 서버가 계산한 공통점수·심사위원 점수·총점이 규칙을 따른다.
4. 같은 입력을 여러 번 보냈을 때 실패율과 점수 흔들림이 허용 범위 안이다.

8개 코디 배틀의 순위와 실패 처리는 가짜 제공자를 사용하는 API 테스트에서 확인한다.

## 샘플 데이터

### 주제

| 필드 | 값 |
|---|---|
| id | `cheer-second` |
| title | `네가 응원하는데 어떻게 2등을 해` |

### 코디 이미지 위치

```
public/outfits/outfit-01.png
public/outfits/outfit-02.png
```

- Next.js가 `public/`을 그대로 서빙하므로 화면은 `/outfits/outfit-01.png`로 같은 파일을 보여 준다.
- 서버는 같은 파일을 디스크에서 읽어 base64로 모델에 보낸다. 이렇게 하면 "화면 사진과 모델 이미지가 같은 outfitId"라는 조건이 파일 하나로 보장된다.
- 파일명은 `outfitId`와 똑같이 두 자리로 맞춘다(`outfit-01` ~ `outfit-08`). 문자열 정렬과 숫자 순서가 일치한다.
- 형식은 PNG 또는 JPEG, 한 변 1568px 이하를 권장한다(그 이상은 API가 축소하므로 토큰만 늘어난다).

### 심사 범위 (결정됨)

- 포켓트윈은 캐릭터가 항상 두 명 한 쌍이다. 이미지 한 장의 두 캐릭터를 **하나의 코디**로 묶어 심사한다. 한 명만 따로 평가하지 않는다.
- 이미지에 보이는 것은 모두 게임 안에서 꾸민 요소다. 의상, 소품, 배경, 말풍선, 글자 카드를 모두 코디의 일부로 평가한다.
- 프롬프트에 이 두 가지를 명시한다.

### 코디 메타데이터

`data/outfits.ts`(또는 `.json`)에 등록한다. `imageRef`는 서버가 이미지 경로를 찾는 키다.

```ts
{ outfitId: "outfit-01", imageRef: "outfits/outfit-01.png", items: ["...", "..."] }
```

`battle-contract.json`의 `modelCalls`에는 다섯 모델 점수 예시가, `uiResponse`에는 서버가 계산한 점수와 순위 예시가 있다. 테스트는 모델 점수와 예시 보정값으로 화면 응답을 재현한다.

`items`는 보조 정보로만 프롬프트에 넣는다. 가격·희귀도·출시 시점은 넣지 않는다.

## 모델 호출 방식

| 항목 | 결정 |
|---|---|
| 제공사 선택 | `JUDGE_PROVIDER`로 선택한다. `gemini`(비워 두면 기본), `anthropic`, `openai`, `mock`을 지원한다. **현재 실제 심사는 `openai`를 쓴다**([결정 기록](decisions.md)). `mock`은 API 호출 없이 `battle-contract.json` 샘플 점수를 반환한다. |
| SDK | Gemini는 `@google/genai`, Claude는 `@anthropic-ai/sdk`, OpenAI는 `openai`(Responses API)를 사용한다. |
| 모델 | Gemini는 `GEMINI_MODEL`(기본 `gemini-3.8-flash`), Claude는 `claude-opus-5-5`, OpenAI는 `OPENAI_MODEL`(기본 `gpt-6-luna`). |
| 호출 단위 | 코디 1장당 1회 호출. 배틀에서는 최대 4개씩 동시에 보낸다. |
| 이미지 전달 | 서버가 sharp로 긴 변 1024px JPEG로 바꾼 뒤 base64로 보낸다. Gemini는 `inlineData`, Claude는 `image.source`, OpenAI는 `input_image`(data URL, `OPENAI_IMAGE_DETAIL` 기본 `high`). |
| 출력 형식 | 같은 Zod 스키마를 사용한다. Gemini는 `responseJsonSchema`, Claude는 `output_config.format`, OpenAI는 `text.format`으로 구조화된 JSON을 요청한다. |
| 추론 강도 | Gemini `GEMINI_THINKING_LEVEL`(기본 `LOW`), Claude `ANTHROPIC_EFFORT`(기본 `low`), OpenAI `OPENAI_REASONING_EFFORT`(기본 `medium`). |
| 거절 처리 | Gemini의 차단 응답, Claude의 `refusal`, OpenAI의 `content_filter`는 거절로 처리한다. Claude는 서버 측 fallback(`fallbacks: "default"`)을 사용한다. |
| API 키 | `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`를 서버 환경에서 읽는다. 오류 상세에서는 키와 이미지 base64를 가린다. `.env.example`의 키 값은 비워 둔다. |

코디마다 따로 호출하는 이유: 한 코디의 응답이 실패해도 그 코디만 다시 시도할 수 있고, 이미지 여러 장이 한 응답에서 섞일 위험이 없다.

## 모델 출력 스키마

모델은 `outfitId`와 심사위원별 `scores`를 반환한다. 다섯 점수는 모두 0~50 정수이며, 두 객체 모두 지정된 필드만 허용한다.

```json
{
  "outfitId": "outfit-01",
  "scores": { "theme": 38, "artist": 30, "design": 36, "story": 44, "impact": 33 }
}
```

## 서버 점수 계산

검증에 통과하면 서버가 정석형 점수에 곡선을 한 번 적용한 뒤 `OutfitScore`를 만든다. 다음은 위 응답의 정석형 38점을 44점으로 바꾸고 보정값 +1을 적용한 예시다.

```json
{
  "outfitId": "outfit-01",
  "themeReference": 44,
  "reviews": [
    { "judgeId": "theme",  "themeAdjustment": 1, "commonScore": 45, "individualScore": 44, "score": 89 },
    { "judgeId": "artist", "themeAdjustment": 0, "commonScore": 44, "individualScore": 30, "score": 74 },
    { "judgeId": "design", "themeAdjustment": 0, "commonScore": 44, "individualScore": 36, "score": 80 },
    { "judgeId": "story",  "themeAdjustment": 0, "commonScore": 44, "individualScore": 44, "score": 88 },
    { "judgeId": "impact", "themeAdjustment": 0, "commonScore": 44, "individualScore": 33, "score": 77 }
  ],
  "total": 408
}
```

| 필드 | 의미 | 범위 |
|---|---|---|
| themeReference | `curveThemeScore(scores.theme)` 값. (0,0) (5,3) (10,7) (15,12) (20,19) (25,30) (30,37) (35,42) (40,45) (45,48) (50,50)을 잇는 선형 보간 후 반올림 | 0~50 정수 |
| themeAdjustment | 정석형은 `themeReference`가 0 또는 50이면 0, 그 외에는 `Math.floor(random() * 3) - 1`로 뽑은 값이다. 나머지 네 심사위원은 항상 0이다. | −1, 0, +1 |
| commonScore (공통점수) | theme은 `min(50, max(0, themeReference + themeAdjustment))`, 나머지는 `themeReference` | 0~50 |
| individualScore (개별점수) | 정석형은 `themeReference`, 나머지는 `scores[judgeId]` | 0~50 정수 |
| score (심사위원 점수) | `commonScore + individualScore` | **0~100** |
| total (코디 총점) | 다섯 score의 합 | 0~500 |

서버는 `JUDGE_IDS` 순서로 리뷰를 만들고, 유효한 응답마다 정석형의 보정값을 한 번 뽑는다.

## 파싱과 검증 순서

모델 응답 하나당 다음을 순서대로 검사한다. 하나라도 실패하면 그 응답은 **무효**이며 점수로 쓰지 않는다.

1. `stop_reason` 단계에서 응답이 `end_turn`으로 끝났는지 확인한다.
2. `json` 단계에서 응답을 JSON으로 파싱한다.
3. `schema` 단계에서 `outfitId`와 다섯 숫자 필드의 타입을 검증한다. 필드 누락과 추가 필드는 실패로 처리한다.
4. `outfitId` 단계에서 요청한 코디 ID와 일치하는지 확인한다.
5. `range` 단계에서 다섯 점수가 모두 0~50 정수인지 확인한다.

구조화 출력용 Zod 스키마에도 0~50 정수 제약을 둔다. Claude SDK는 최소·최대 값을 설명에 넣으므로 서버에서 다섯 값의 범위를 검증한다.

무효 응답은 같은 입력으로 최대 2회까지 재시도한다. 그래도 실패하면 오류로 반환한다.

재시도 규칙 (리뷰 후 확정):

- 모델 거절(`refusal`)은 재시도하지 않는다.
- 일시적인 API 오류는 무효 응답과 별도로 최대 2회, 1초·2초 간격으로 재시도한다. Gemini는 429, 408, 500, 502, 503, 504 및 상태 코드 없는 연결 오류·타임아웃을 재시도한다. Claude는 기존의 일시적 오류 분류를 유지한다. 400은 재시도하지 않는다.
- 실패한 요청도 모두 attempts에 기록한다. 1차 검증 통과율은 API 오류를 건너뛴 첫 모델 응답으로 계산한다.
- 두 제공사 모두 사고 토큰을 포함해 최대 출력 토큰을 16000으로 설정하고, 요청 타임아웃은 120초로 둔다.

## 배틀 API와 실패 처리

`POST /api/judge`에 `{ themeId, outfitIds }`를 보낸다. 등록된 주제 ID와 서로 다른 등록 코디 ID 8개가 필요하다. 요청이 유효하지 않으면 모델 호출 없이 HTTP 400으로 `{ error: { code: "invalid_request", message } }`를 반환한다.

| 심사 결과 | 처리 |
|---|---|
| 8개 모두 성공 | HTTP 200으로 점수와 순위를 반환한다. |
| 코디 1개만 복구 가능한 실패 | 성공한 7개의 `themeReference`와 나머지 심사위원별 `individualScore`를 각각 평균 내고 반올림한다. 평균으로 채운 코디에는 정석형 보정을 0으로 적용하고 `fallback: "average"`를 표시한 뒤 HTTP 200으로 반환한다. |
| 코디 2개 이상이 복구 가능한 실패 | HTTP 503으로 취소하고 사유를 `multiple_failures`로 반환한다. |
| 재시도해도 해결되지 않는 오류가 하나 이상 발생 | HTTP 503으로 취소하고 사유를 `unrecoverable`로 반환한다. 이미지 파일 오류, 인증 실패, 크레딧 소진 등이 해당한다. |

- 성공 응답은 `{ theme: { id, title }, rankings: [{ outfitId, themeReference, reviews, total, rank, fallback? }] }` 형식이다. 서버가 총점과 공동 순위를 계산한다.
- 취소 응답은 `{ error: { code: "game_cancelled", reason, failedOutfitIds } }` 형식이다. 실패한 코디 ID는 오름차순이다. 제공자 설정 오류처럼 배틀 실행 중 예외가 발생하면 요청한 ID 8개를 반환한다. 오류 상세, 제공자 HTTP 상태와 메시지는 서버 로그에만 남긴다.
- 코디는 최대 4개씩 동시에 심사한다. 취소 조건을 충족하면 새 심사를 시작하지 않고 진행 중인 심사가 끝날 때까지 기다린다. 진행 중인 심사에서도 복구 불가능한 실패가 확인되면 `unrecoverable`을 우선한다.
- `battle-contract.json`의 `uiResponse`, `uiResponseWithFallback`, `uiErrorResponse`에서 정상, 평균 대체, 취소 응답을 확인할 수 있다.

## 파일 구성

```
public/outfits/outfit-01.png       샘플 이미지 (팀원이 넣음)
public/outfits/outfit-02.png
data/themes.ts                     cheer-second 주제 등록
data/outfits.ts                    outfit-01, outfit-02 메타데이터
lib/judge/schema.ts                Zod 출력 스키마, 심사위원 목록
lib/judge/score.ts                 모델 응답 검증과 서버 점수 계산
lib/judge/prompt.ts                심사 프롬프트 생성
lib/judge/client.ts                제공사 선택, 이미지 base64 변환, 재시도 및 검증
lib/judge/battle.ts                동시 심사, 취소, 평균 대체, 순위 계산
lib/judge/image.ts                 이미지 축소(긴 변 1024px JPEG)와 캐시
lib/judge/providers/               제공사 공통 인터페이스와 Gemini·Anthropic·OpenAI·mock 호출
app/api/judge/route.ts             요청 검증과 HTTP 응답
scripts/judge-smoke.ts             2장 × N회 반복 호출 후 결과 요약
lib/judge/score.test.ts            검증 로직 단위 테스트 (API 호출 없음)
.env.example                       제공사, 키, 모델, 추론 강도 환경 변수 예시
```

## 진행 단계

1. **프로젝트 준비**: Next.js(App Router, TypeScript) 생성, `@google/genai`, `@anthropic-ai/sdk`, `zod`, 테스트 러너(`vitest`) 설치.
2. **샘플 등록**: 이미지 2장을 `public/outfits/`에 넣고 `data/`에 주제와 코디를 등록한다.
3. **검증 로직 먼저**: `score.ts`와 단위 테스트를 작성한다. API 없이 다음 경우를 확인한다.
   - `themeReference`가 1~49일 때 고정 난수 0, 0.5, 0.999로 정석형 보정 −1, 0, +1과 점수·총점을 검증한다. 나머지 심사위원의 보정값은 모두 0이다.
   - `themeReference`가 0 또는 50이면 난수와 관계없이 정석형 보정은 0이다. 기준점 50에서는 공통점수 50점과 최종 점수 100점, 기준점 0에서는 두 점수 모두 0점을 확인한다. 기준점 49에 +1을 적용하면 공통점수는 50점, 기준점 1에 −1을 적용하면 공통점수는 0점이다.
   - 점수 누락, 추가 필드, 범위 밖 점수, 소수, 다른 outfitId, 잘못된 JSON과 종료 사유
   - 모의 전송으로 세 제공사의 구조화 출력 스키마 확인
4. **모델 연동**: `prompt.ts`, `client.ts`를 작성하고 1장으로 1회 호출해 형식을 확인한다.
5. **안정성 측정**: `judge-smoke.ts`로 2장 × 5회(총 10회 호출)를 실행해 아래 기준을 확인한다.
6. **결과 기록**: 실행 결과를 `docs/llm-judge-test-result.md`에 남긴다. 실제 API로 확인한 결과임을 명시한다.

## 통과 기준

| 항목 | 기준 |
|---|---|
| 1차 검증 통과율 | 10회 중 9회 이상이 재시도 없이 유효 |
| 재시도 포함 성공률 | 10회 모두 최종 유효 |
| 점수 흔들림 | 같은 코디의 total 표준편차가 25점(500점의 5%) 이하 |
| 응답 시간 | 호출 1회 p90 30초 이하 (API 라우트 시간 제한 설계에 사용) |

`judge-smoke.ts`는 호출마다 유효 여부, 실패 단계, total, 응답 시간, 토큰 사용량을 표로 출력한다. 코디별 첫 성공 응답의 모델 점수 다섯 개도 한 줄로 출력한다. total의 표준편차에는 모델 점수와 서버의 무작위 보정이 모두 반영된다.

## 비용

Gemini 무료 등급은 일일 요청 한도에 걸려 측정하지 못했다. Claude Opus 5.5는 호출당 약 $0.05로 추정돼 쓰지 않는다. 현재 쓰는 OpenAI `gpt-6-luna`(medium)는 호출당 입력 약 1,000토큰, 출력 약 270토큰으로 코디 24개 평가에 약 $0.005다. 자세한 수치는 [결정 기록](decisions.md#비용-추정-gpt-6-luna-medium)에 있다. 실제 사용량은 스모크 스크립트가 출력하는 토큰 수로 확인하고, 실제 API 호출 전에는 사용자 확인을 받는다.

## 남은 확인

1. **코디 03~08 이미지.** 아직 `outfit-01`, `outfit-02`만 등록되어 있어 실제 8명 배틀은 확인하지 못했다. 8명 경로는 테스트에서 `data/outfits.ts`를 mock해 확인했다.
2. **개발 서버에서 실제 모델로 `/api/judge` 호출.** 코디 8개 등록 후 확인한다.
