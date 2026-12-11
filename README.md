# 포켓트윈 AI 코디 배틀

플레이어 1명과 가상 상대 7명이 참가하는 3라운드 코디 배틀이다. 라운드마다 다른 주제로 코디 8개를 고르면 AI 심사위원 5명이 채점한다. 3라운드 누적 점수로 최종 순위와 시상대를 정한다. 기획, 점수 규칙, API 계약은 [CLAUDE.md](CLAUDE.md)가 기준 문서다.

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
| `JUDGE_RATE_LIMIT_PER_HOUR` | 서버 인스턴스에서 IP당 최근 1시간 동안 허용하는 유효 요청 수. 기본 30(게임 10회 분량). |

API 키 없이 개발하려면 `JUDGE_PROVIDER=mock`으로 둔다. `battle-contract.json`의 샘플 점수를 쓰고, 샘플에 없는 코디는 outfitId로 정해지는 고정 점수를 쓴다.

실제 모델 제공자를 쓸 때 `POST /api/judge`는 시간당 요청 한도나 동시 배틀 한도에 도달하면 HTTP 429 `rate_limited`를 반환한다. mock에서는 두 호출 제한이 모두 적용되지 않는다.

| 명령 | 용도 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm test` | vitest 단위 테스트 (실제 API 호출 없음) |
| `npx tsc --noEmit` | 타입 검사 |
| `npm run lint` | lint |
| `npm run judge:smoke -- --single` | 코디 1장을 실제 모델로 1회 심사 (요금 발생) |
| `npm run judge:smoke -- --rounds 4` | 코디 2장 × N회 반복 심사, 토큰·안정성 요약 (요금 발생) |

코디를 추가하려면 `public/outfits/`에 PNG 또는 JPEG를 넣고 `npm run dev`(또는 `npm run outfits`)를 실행한다. 형식에 맞지 않는 파일 이름은 `outfit-NN` 형식으로 바뀌고 이미지가 자동 등록된다. `npm run outfits`는 등록 후 긴 변이 1024px를 넘는 이미지를 줄이고, PNG는 투명도를 유지하는 팔레트 PNG로, 크기를 줄인 JPEG는 품질 85로 저장한다. 변환 결과의 용량이 더 크면 원본을 유지한다. 이미지와 생성된 `data/outfits.generated.ts`를 함께 커밋한다.

## 구조

```
app/page.tsx, app/start-button.tsx   시작 화면: 게임 소개, "게임 시작"(새 게임 생성 후 /game)
app/game/page.tsx          게임 화면 진입점
app/game/_components/      단계별 화면(매칭·주제·고르기·심사·심사 연출·순위·시상대·취소), 런웨이(runway-scene)·3D 심사석(jury-scene), 카운터 훅
app/game/_components/judge-rig/  움직이는 심사위원(WebGL 메시 리그 engine.ts, React 컴포넌트 judge-canvas.tsx)
lib/judge-rig/data.ts      심사위원 그림 프레임 순서, 팻말·눈 영역, 팻말 들기 타이밍
public/judges/             심사위원 그림(WebP 80장). 만든 과정은 scripts/judges/README.md
app/api/judge/route.ts     POST /api/judge: 요청 검증 → 호출 제한 → runBattle → HTTP 응답
lib/judge/battle.ts        코디 8개 동시 심사(최대 4), 실패 판정, 평균 보정, 순위
lib/judge/client.ts        코디 1장 심사: 이미지 읽기, 프롬프트, 재시도, 응답 검증
lib/judge/score.ts         응답 검증, 점수 계산(buildOutfitScore), 순위(rankOutfits)
lib/judge/schema.ts        모델 출력 검증용 Zod 스키마
lib/judge/judges.ts        심사위원 ID, 표시 순서, 한국어 이름
lib/judge/api-types.ts     화면과 서버가 공유하는 API 요청·응답 타입
lib/judge/prompt.ts        심사 프롬프트
lib/judge/image.ts         sharp로 긴 변 1024px JPEG 변환, 메모리 캐시
lib/judge/providers/       gemini · anthropic · openai · mock 제공자
data/themes.ts, data/outfits.ts   등록된 주제와 코디
data/opponents.ts          가상 상대 프로필, 플레이어 아바타
lib/game/                  게임 상태 생성·저장·복원, 누적 순위, 시상대
lib/game/flow.ts           단계 전환 순수 함수(코디 고르기, 심사 시작, 결과 저장, 다음 라운드)
lib/game/judge-response.ts /api/judge 응답을 성공·한도 초과·취소로 판정
lib/game/reveal.ts         심사 연출 계산(런웨이·화면 이동 시간, 팻말 공개 지연, 카운터 값, 시작 총점)
public/outfits/            코디 이미지 (화면과 모델이 같은 파일을 쓴다)
battle-contract.json       화면 요청, 모델 입출력, 화면 응답(성공·평균 보정·취소·호출 제한) 예시
scripts/judge-smoke.ts     실제 모델 반복 호출 측정
```

## 진행 상황

| 영역 | 상태 |
|---|---|
| 코디 1장 심사 (`lib/judge`) | 완료. 점수 5개 출력, 서버 점수 계산, 재시도 |
| 배틀 심사 API (`POST /api/judge`) | 완료. 실패 처리 4가지, 평균 보정 로그 |
| mock 제공자 | 완료 |
| 실제 모델 측정 | OpenAI `gpt-6-luna` medium으로 통과. [테스트 결과](docs/llm-judge-test-result.md) |
| 테스트 | Vitest 697개, tsc, lint 통과. 등록한 코디 이미지 전체를 8장씩 묶어 mock 배틀 확인 |
| 화면 | `/`, `/game` 구현 완료. mock으로 브라우저에서 1라운드 전체(매칭 → 주제 → 고르기 → 심사 → 8명 연출 → 현재 순위)와 연출 중 새로고침 확인. 2·3라운드와 시상대 전환은 단위 테스트로만 확인 |
| 코디 등록 | 폴더 이미지 자동 등록·최적화, 현재 82개 |
| `npm run build` | 통과 (2026-12-05) |

## 다음 할 일

1. **화면 전체 흐름 브라우저 확인.** `JUDGE_PROVIDER=mock`으로 3라운드와 시상대, 심사 중 새로고침(게임 취소), 실패 응답 안내 화면까지 직접 눌러 본다. mock에서는 호출 제한이 없다.
2. **실제 8명 배틀 확인.** 등록된 코디 중 8개를 골라 개발 서버의 `/api/judge`를 실제 모델과 연결해 끝까지 돌린다. 제출 영상에는 이 흐름을 담는다.
3. **제출물.** 데모, 저장소, 소개 PDF, 2~3분 시연 영상. 예선 마감 2026-12-13 23:59 KST.

## 문서

| 문서 | 내용 |
|---|---|
| [CLAUDE.md](CLAUDE.md) | 기획, 화면 흐름, 점수 규칙, 실패 처리, API 계약, 작업 방식 |
| [docs/decisions.md](docs/decisions.md) | 모델·비용 결정과 이유, 상태별 화면 문구 |
| [docs/llm-judge-test-plan.md](docs/llm-judge-test-plan.md) | 심사 연동 설계와 검증 기준 |
| [docs/llm-judge-test-result.md](docs/llm-judge-test-result.md) | 실제 모델 측정 결과 |
| [scripts/judges/README.md](scripts/judges/README.md) | 심사위원 캐릭터 그림 생성·분석 과정, 모션 시안 보는 법 |
| PLAN.md, REVIEW.md | 마지막 작업 지시서와 리뷰 (작업마다 덮어씀, 이력 아님) |
