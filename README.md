# 포켓트윈 AI 코디 배틀

포켓트윈 코디 이미지 8개를 공통 주제 하나로 AI 심사위원 5명이 채점하고 순위를 매기는 1라운드 배틀이다. 기획, 점수 규칙, API 계약은 [CLAUDE.md](CLAUDE.md)가 기준 문서다.

## 실행

```powershell
npm install
```

`.env.example`을 `.env.local`로 복사하고 값을 채운다. API 키는 이 파일에만 두고 커밋하지 않는다.

| 변수 | 설명 |
|---|---|
| `JUDGE_PROVIDER` | `gemini`(비워 두면 기본) · `anthropic` · `openai` · `mock`. 현재 실제 심사는 `openai`를 쓴다. |
| `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_REASONING_EFFORT`, `OPENAI_IMAGE_DETAIL` | 기본값 `gpt-6-luna`, `medium`, `high` |
| `GEMINI_*`, `ANTHROPIC_*` | 다른 제공사를 쓸 때만 필요 |
| `MOCK_JUDGE_DELAY_MS` | mock 응답 지연(ms). 대기 화면 확인용 |
| `JUDGE_BATTLE_TIMEOUT_MS` | 배틀 전체 심사 제한 시간(ms). 기본 240000. 배포 함수 제한인 300초보다 짧게 설정한다. |
| `JUDGE_MAX_CONCURRENT_BATTLES` | 서버 인스턴스당 동시 배틀 수. 기본 2. |
| `JUDGE_RATE_LIMIT_PER_HOUR` | 서버 인스턴스에서 IP당 최근 1시간 동안 허용하는 유효 요청 수. 기본 20. |

API 키 없이 개발하려면 `JUDGE_PROVIDER=mock`으로 둔다. `battle-contract.json`의 샘플 점수를 쓰고, 샘플에 없는 코디는 outfitId로 정해지는 고정 점수를 쓴다.

`POST /api/judge`는 시간당 요청 한도나 동시 배틀 한도에 도달하면 HTTP 429 `rate_limited`를 반환한다.

| 명령 | 용도 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm test` | vitest 단위 테스트 (실제 API 호출 없음) |
| `npx tsc --noEmit` | 타입 검사 |
| `npm run lint` | lint |
| `npm run judge:smoke -- --single` | 코디 1장을 실제 모델로 1회 심사 (요금 발생) |
| `npm run judge:smoke -- --rounds 4` | 코디 2장 × N회 반복 심사, 토큰·안정성 요약 (요금 발생) |

## 구조

```
app/api/judge/route.ts     POST /api/judge: 요청 검증 → 호출 제한 → runBattle → HTTP 응답
lib/judge/battle.ts        코디 8개 동시 심사(최대 4), 실패 판정, 평균 보정, 순위
lib/judge/client.ts        코디 1장 심사: 이미지 읽기, 프롬프트, 재시도, 응답 검증
lib/judge/score.ts         응답 검증, 점수 계산(buildOutfitScore), 순위(rankOutfits)
lib/judge/schema.ts        Zod 스키마, 심사위원 ID, OutfitScore 타입
lib/judge/prompt.ts        심사 프롬프트
lib/judge/image.ts         sharp로 긴 변 1024px JPEG 변환, 메모리 캐시
lib/judge/providers/       gemini · anthropic · openai · mock 제공자
data/themes.ts, data/outfits.ts   등록된 주제와 코디
public/outfits/            코디 이미지 (화면과 모델이 같은 파일을 쓴다)
battle-contract.json       화면 요청, 모델 입출력, 화면 응답(성공·평균 보정·취소·호출 제한) 예시
scripts/judge-smoke.ts     실제 모델 반복 호출 측정
```

## 진행 상황 (2026-12-04 기준)

| 영역 | 상태 |
|---|---|
| 코디 1장 심사 (`lib/judge`) | 완료. 점수 5개 출력, 서버 점수 계산, 재시도 |
| 배틀 심사 API (`POST /api/judge`) | 완료. 실패 처리 4가지, 평균 보정 로그 |
| mock 제공자 | 완료 |
| 실제 모델 측정 | OpenAI `gpt-6-luna` medium으로 통과. [테스트 결과](docs/llm-judge-test-result.md) |
| 테스트 | vitest 156개, tsc, lint 통과 |
| 화면 `/`, `/battle`, `/battle/result` | **미구현.** `app/page.tsx`는 Next.js 기본 템플릿 |
| 코디 등록 | **2개뿐** (outfit-01, 02). 8개가 아니면 API가 400으로 거절한다 |
| `npm run build` | 미확인 (Codex 샌드박스에서 Google 폰트 다운로드 차단) |

## 다음 할 일

1. **코디 03~08 등록.** 이미지를 `public/outfits/outfit-0N.png`로 넣고 `data/outfits.ts`에 추가한다.
2. **화면 구현.** CLAUDE.md의 "역할과 화면 흐름" 표를 따른다. API 상태별 화면 동작과 문구는 [결정 기록](docs/decisions.md#상태별-화면-동작과-문구)에 있다. 키 없이 `JUDGE_PROVIDER=mock`으로 만들 수 있다.
3. **실제 8명 배틀 확인.** 코디 8개 등록 후 개발 서버로 `/api/judge`를 실제 모델과 연결해 끝까지 돌린다. 제출 영상에는 이 흐름을 담는다.
4. **`npm run build` 확인.**
5. **제출물.** 데모, 저장소, 소개 PDF, 2~3분 시연 영상. 예선 마감 2026-12-13 23:59 KST.

## 문서

| 문서 | 내용 |
|---|---|
| [CLAUDE.md](CLAUDE.md) | 기획, 화면 흐름, 점수 규칙, 실패 처리, API 계약, 작업 방식 |
| [docs/decisions.md](docs/decisions.md) | 모델·비용 결정과 이유, 상태별 화면 문구 |
| [docs/llm-judge-test-plan.md](docs/llm-judge-test-plan.md) | 심사 연동 설계와 검증 기준 |
| [docs/llm-judge-test-result.md](docs/llm-judge-test-result.md) | 실제 모델 측정 결과 |
| PLAN.md, REVIEW.md | 마지막 작업 지시서와 리뷰 (작업마다 덮어씀, 이력 아님) |
