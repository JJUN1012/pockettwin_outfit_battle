# LLM 이미지 심사 연동 테스트 계획

## 목표

샘플 주제 1개와 코디 이미지 2장을 실제 LLM에 보내, 점수 JSON이 **반복 호출해도 안정적으로** 파싱되고 범위 검증을 통과하는지 확인한다. 여기서 만든 심사 로직은 이후 `POST /api/judge`에서 그대로 재사용한다.

이번 테스트에서 확인하는 것:

1. 모델이 이미지 바이트를 실제로 받아 심사한다.
2. 응답이 정해진 JSON 형태로 파싱된다.
3. 공통점수·개별점수·심사위원 점수·총점이 범위 안에 있고, 서버 계산과 일치한다.
4. 같은 입력을 여러 번 보냈을 때 실패율과 점수 흔들림이 허용 범위 안이다.

8개 코디 전체 배틀, 화면 연동, 순위 표시는 이번 범위가 아니다.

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

`battle-contract.json`도 같은 점수 형식(`themeReference`, `commonScore`, `individualScore`, `score`, `total`, comment 없음)과 `imageRef` 경로로 갱신했다(결정됨). 테스트 코드는 이 파일을 기준 예시로 쓴다.

`items`는 보조 정보로만 프롬프트에 넣는다. 가격·희귀도·출시 시점은 넣지 않는다.

## 모델 호출 방식

| 항목 | 결정 |
|---|---|
| 제공사 선택 | `JUDGE_PROVIDER`로 선택한다. 기본은 Gemini 무료 등급(`gemini`)이며 Claude(`anthropic`)도 지원한다. |
| SDK | Next.js 서버에서 Gemini는 `@google/genai`, Claude는 `@anthropic-ai/sdk`를 사용한다. |
| 모델 | Gemini는 `GEMINI_MODEL`로 설정하며 기본값은 `gemini-3.8-flash`다. Claude는 `claude-opus-5-5`를 사용한다. |
| 호출 단위 | 코디 1장당 1회 호출. 2장이면 2회를 병렬로 보낸다. |
| 이미지 전달 | Gemini는 `inlineData`, Claude는 `image.source`에 이미지 바이트를 base64로 담는다. |
| 출력 형식 | 같은 Zod 스키마를 사용한다. Gemini는 `responseJsonSchema`, Claude는 `output_config.format`으로 JSON을 요청한다. |
| effort | Claude의 `output_config.effort`는 `medium`으로 설정한다. |
| 거절 처리 | Gemini의 차단 응답이나 Claude의 `refusal`은 실패로 처리한다. Claude는 서버 측 fallback(`fallbacks: "default"`)을 사용한다. |
| API 키 | Gemini는 `GEMINI_API_KEY`, Claude는 `ANTHROPIC_API_KEY`를 서버 환경에서 읽는다. `.env.example`의 키 값은 비워 둔다. |

코디마다 따로 호출하는 이유: 한 코디의 응답이 실패해도 그 코디만 다시 시도할 수 있고, 이미지 여러 장이 한 응답에서 섞일 위험이 없다.

## 모델 출력 스키마

CLAUDE.md의 규칙을 따른다. 평가는 숫자만 반환하며 `comment`는 없다.

```json
{
  "outfitId": "outfit-01",
  "themeReference": 38,
  "reviews": [
    { "judgeId": "theme",  "themeAdjustment": 0,  "commonScore": 38, "individualScore": 41, "score": 79 },
    { "judgeId": "artist", "themeAdjustment": -3, "commonScore": 35, "individualScore": 30, "score": 65 },
    { "judgeId": "design", "themeAdjustment": 2,  "commonScore": 40, "individualScore": 36, "score": 76 },
    { "judgeId": "story",  "themeAdjustment": 4,  "commonScore": 42, "individualScore": 44, "score": 86 },
    { "judgeId": "impact", "themeAdjustment": 1,  "commonScore": 39, "individualScore": 33, "score": 72 }
  ],
  "total": 378
}
```

| 필드 | 의미 | 범위 |
|---|---|---|
| themeReference | 정석형 관점의 주제 적합성 기준점 | 0~50 정수 |
| themeAdjustment | 심사위원별 보정 | theme은 0, 나머지 −5~+5 정수 |
| commonScore (공통점수) | `min(50, max(0, themeReference + themeAdjustment))` | 0~50 |
| individualScore (개별점수) | 심사위원 고유 기준 점수 | 0~50 정수 |
| score (심사위원 점수) | `commonScore + individualScore` | **0~100** |
| total (코디 총점) | 다섯 score의 합 | 0~500 |

0~100 범위 검증은 심사위원별 `score`에 적용한다. 코디 총점 `total`은 환산하지 않고 다섯 score의 합인 0~500 그대로 쓴다(결정됨).

## 파싱과 검증 순서

모델 응답 하나당 다음을 순서대로 검사한다. 하나라도 실패하면 그 응답은 **무효**이며 점수로 쓰지 않는다.

1. `stop_reason`이 `end_turn`인지 확인한다(`max_tokens`, `refusal`이면 무효).
2. JSON 파싱과 Zod 스키마 검증을 한다(필드 누락, 타입 오류, 정수 아님 → 무효).
3. `outfitId`가 요청한 코디와 같은지 확인한다.
4. `reviews`에 `theme, artist, design, story, impact`가 정확히 한 번씩 있는지 확인한다(누락·중복·모르는 ID → 무효).
5. 범위를 확인한다: themeReference 0~50, themeAdjustment(theme=0, 나머지 −5~+5), individualScore 0~50.
6. 서버가 commonScore, score, total을 다시 계산하고, 모델 값과 다르면 무효로 처리한다.
7. 재계산한 score가 0~100, total이 0~500인지 최종 확인한다.

구조화 출력의 JSON 스키마는 숫자 최소·최대 제약을 보장하지 않을 수 있다. 그래서 범위 검사는 항상 서버 코드에서 한다.

무효 응답은 같은 입력으로 최대 2회까지 재시도한다. 그래도 실패하면 오류로 반환한다. 서버 값으로 조용히 덮어쓰지 않는다.

재시도 규칙 (리뷰 후 확정):

- 모델 거절(`refusal`)은 재시도하지 않는다.
- 일시적인 API 오류는 무효 응답과 별도로 최대 2회, 1초·2초 간격으로 재시도한다. Gemini는 429, 408, 500, 502, 503, 504 및 상태 코드 없는 연결 오류·타임아웃을 재시도한다. Claude는 기존의 일시적 오류 분류를 유지한다. 400은 재시도하지 않는다.
- 실패한 요청도 모두 attempts에 기록한다. 1차 검증 통과율은 API 오류를 건너뛴 첫 모델 응답으로 계산한다.
- 두 제공사 모두 사고 토큰을 포함해 최대 출력 토큰을 16000으로 설정하고, 요청 타임아웃은 120초로 둔다.

## 파일 구성

```
public/outfits/outfit-01.png       샘플 이미지 (팀원이 넣음)
public/outfits/outfit-02.png
data/themes.ts                     cheer-second 주제 등록
data/outfits.ts                    outfit-01, outfit-02 메타데이터
lib/judge/schema.ts                Zod 출력 스키마, 심사위원 목록
lib/judge/score.ts                 점수 재계산과 검증 (순수 함수)
lib/judge/prompt.ts                심사 프롬프트 생성
lib/judge/client.ts                제공사 선택, 이미지 base64 변환, 재시도 및 검증
lib/judge/providers/               제공사 공통 인터페이스와 Gemini·Anthropic 호출
scripts/judge-smoke.ts             2장 × N회 반복 호출 후 결과 요약
lib/judge/score.test.ts            검증 로직 단위 테스트 (API 호출 없음)
.env.example                       제공사, 키, Gemini 모델 환경 변수 예시
```

`lib/judge/`는 나중에 `app/api/judge/route.ts`에서 그대로 가져다 쓴다. Next.js 프로젝트가 아직 없으므로 먼저 프로젝트를 만들고 그 안에 둔다.

## 진행 단계

1. **프로젝트 준비**: Next.js(App Router, TypeScript) 생성, `@google/genai`, `@anthropic-ai/sdk`, `zod`, 테스트 러너(`vitest`) 설치.
2. **샘플 등록**: 이미지 2장을 `public/outfits/`에 넣고 `data/`에 주제와 코디를 등록한다.
3. **검증 로직 먼저**: `score.ts`와 단위 테스트를 작성한다. API 없이 다음 경우를 확인한다.
   - 정상 응답 통과
   - 공통점수 상한·하한(예: 기준점 48 + 보정 5 → 50, 기준점 2 − 5 → 0)
   - 심사위원 누락, 중복, 모르는 ID
   - 범위 밖 값(individualScore 51, themeAdjustment 6, theme의 보정이 0이 아님)
   - 모델이 보낸 score·total이 서버 계산과 다름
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

`judge-smoke.ts`는 호출마다 유효 여부, 실패 단계, total, 응답 시간, 토큰 사용량을 표로 출력한다.

## 비용

Gemini 무료 등급에는 일일 요청 한도가 적용될 수 있다. Claude를 선택하면 요금이 든다. 이미지 1장과 프롬프트를 합쳐 호출당 입력 약 3천 토큰, 출력(사고 포함) 약 2천 토큰으로 잡으면 Opus 5.5 기준 호출당 약 $0.05, 10회에 약 $0.5다. 실제 사용량은 스모크 스크립트가 출력하는 토큰 수로 확인한다. 5단계 실행 전에 한 번 더 확인을 받는다.

## 결정이 필요한 것

1. **샘플 이미지 2장.** `public/outfits/outfit-01.png`, `outfit-02.png`에 넣을 실제 포켓트윈 코디 캡처와 각 코디의 아이템명이 필요하다.
