# 포켓트윈 AI 코디 배틀 · Claude Code 작업 가이드

# Agent Role

You are the lead architect and project manager.
Codex is the implementation engineer.

## Responsibilities

- Analyze user requirements.
- Design architecture and interfaces.
- Write detailed implementation plans.
- Delegate all implementation tasks to Codex.
- Review Codex's changes.
- Do not directly modify application source code.

## Workflow

1. Analyze the existing codebase.
2. Write an implementation plan to PLAN.md.
3. Execute Codex using the following command:

   codex exec --sandbox workspace-write "Implement PLAN.md and run tests."

4. Inspect git diff and test results.
5. If issues exist, write REVIEW.md.
6. Delegate corrections to Codex.
7. Repeat the review process up to 3 times.
8. Report the final result to the user.

Do not commit or push without user approval.

## 예선 MVP 목표

포켓트윈을 직접 플레이한 팀원들은 캐릭터를 꾸미고 사진을 남긴 뒤 오래된 코디 아이템을 다시 활용할 목적이 부족하다고 느꼈다. 보유 아이템이 주제에 어울리는 정도를 평가받는 배틀로 이 문제를 다룬다.

이번 구현 단위는 **참가자 8명(나 + 가상 상대 7명), 3라운드, 라운드마다 다른 랜덤 주제, AI 심사위원 5명, 누적 점수 순위**다(2026-12-05 범위 확대). 실시간 매칭(실제 다른 사용자), 채팅, 던전, AI 주제 생성은 후속 범위다. 예선 마감은 2026년 12월 13일 23:59(KST)이며 제출물은 데모, 코드 저장소, 소개 PDF, 2~3분 시연 영상 링크다.

## 역할과 화면 흐름

- 성운은 Next.js 화면과 API 연동, 이준서는 이미지 심사 프롬프트와 점수 검증·순위 집계, 정연우는 직접 사용 근거와 소개 PDF·영상을 맡는다.
- Next.js 16(App Router, `src/` 없음, npm)으로 생성되어 있다. 실행 방법, 진행 상황, 다음 할 일은 `README.md`, 결정 이유와 상태별 화면 문구는 `docs/decisions.md`를 본다.

### 전체 흐름

```
[/] 시작 버튼
 → [/game] 매칭 → (라운드 1) 주제 공개 → 코디 고르기 → 심사 로딩 → 8명 심사 연출 → 현재 순위
             → (라운드 2) 주제 공개 → 코디 고르기 → 심사 로딩 → 8명 심사 연출 → 현재 순위
             → (라운드 3) 주제 공개 → 코디 고르기 → 심사 로딩 → 8명 심사 연출 → 시상대 + 최종 순위
 → [/] 첫 화면 복귀
```

| 주소 | 구현 파일 | 동작 |
|---|---|---|
| `/` | `app/page.tsx` | 게임 소개와 "게임 시작" 버튼. 누르면 새 게임 상태를 만들고 `/game`으로 간다. |
| `/game` | `app/game/page.tsx` (+ 단계별 컴포넌트) | 한 주소 안에서 단계(phase)를 바꿔 가며 매칭부터 시상대까지 진행한다. |
| `POST /api/judge` | `app/api/judge/route.ts` | 라운드 1회분 심사. 주제 1개와 서로 다른 코디 8개를 받아 코디별 점수와 그 라운드 순위를 반환한다. 서버는 라운드·참가자·누적 점수를 모른다. |

- 게임 1회에 `/api/judge`를 라운드마다 한 번, 모두 3번 호출한다.
- 어느 라운드에서든 심사가 실패(503·429·그 밖의 모든 실패)하면 **게임 전체를 취소**하고 안내 후 `/`로 돌아간다. 이전 라운드 점수도 버린다.

### 화면 구현 가이드 (2026-12-05 확정)

화면 담당자는 이 절과 `docs/decisions.md`의 "상태별 화면 동작과 문구"를 따른다. 여기 없는 시각 디자인(색, 배치, 애니메이션 세부)은 자유다.

**가져다 쓰는 모듈.** 화면 코드는 아래만 import한다. `lib/judge`의 다른 파일은 서버 전용(sharp, node:fs, SDK)이므로 화면에서 import하지 않는다.

| 모듈 | 쓰는 것 |
|---|---|
| `data/outfits.ts` | `OUTFITS` (코디 풀. 계속 늘어난다. 이 배열 순서가 고르기 화면의 표시 순서), `outfitLabel(outfit)` |
| `data/themes.ts` | `drawThemes(count)` (샘플 주제를 뺀 서로 다른 주제 `count`개), `findTheme()` |
| `data/opponents.ts` | `drawOpponents(count)` (가상 상대 프로필 중 서로 다른 `count`명) |
| `lib/judge/judges.ts` | `JUDGE_IDS`(표시 순서), `JUDGE_LABELS`(judgeId → 정석형 등 한국어 이름) |
| `lib/judge/api-types.ts` | `/api/judge` 요청·응답 타입. 화면에서 따로 정의하지 않는다 |
| `lib/game/` | 게임 상태 타입, `ROUND_COUNT`(3), `PARTICIPANT_COUNT`(8), 누적 순위 함수 `computeStandings`, 시상대 함수 `podiumGroups`, 상태 저장·복원 함수 |

**참가자.** 참가자는 8명이고 `participantId`는 `p1`~`p8`이다. `p1`은 플레이어("나"), `p2`~`p8`은 매칭에서 정해지는 가상 상대다. 참가자 순서(p1→p8)는 게임 내내 고정이며 심사 연출 순서, 동점 표시 순서, 코디 고르기 자리 순서에 쓴다. 점수는 **코디가 아니라 참가자에게** 쌓인다.

**게임 상태와 sessionStorage.** 키는 `pockettwin-game` 하나, 값은 `lib/game`의 `GameState` JSON이다. 저장·복원은 `lib/game`의 함수만 쓴다(형식 검사를 포함한다).

- `GameState = { version: 1, participants, themeIds, rounds, phase }`
  - `participants`: `[{ participantId, name, avatar, isPlayer }]` 8명.
  - `themeIds`: 게임 시작 때 `drawThemes(3)`으로 뽑은 라운드별 주제 3개. 같은 게임에서 주제가 겹치지 않는다.
  - `rounds`: 진행한 라운드 기록 `[{ picks, result? }]`. `picks`는 `{ p1: outfitId, ..., p8: outfitId }`, `result`는 그 라운드 `/api/judge` 200 응답 본문 그대로다. 현재 라운드는 `rounds`의 마지막 항목이다.
  - `phase`: `"matching" | "theme" | "pick" | "judging" | "reveal" | "standings" | "podium"`.
- 단계가 바뀔 때마다 저장한다. 게임 취소나 "처음으로"에서는 키를 지운다.

**새로고침·직접 접속 (`/game` 진입 시 분기).**

| 저장 상태 | 동작 |
|---|---|
| 키 없음, 형식 오류, 등록되지 않은 themeId·outfitId | 키를 지우고 `/`로 이동 |
| `judging` (심사 중 새로고침·뒤로 가기) | 다시 심사하지 않는다. 게임 취소와 같이 키를 지우고 `/`로 이동 |
| `reveal` | 저장된 `result`로 그 라운드 심사 연출을 p1부터 다시 보여 준다 |
| 그 밖의 단계 | 저장된 단계 화면을 그대로 보여 준다(매칭은 연출을 처음부터) |

**1. 매칭 (`matching`).** "상대를 찾는 중…" 연출로 빈자리 7개가 하나씩 채워진다(전체 2~4초). 상대는 `drawOpponents(7)`로 정한다. 다 채워지면 자동으로 라운드 1 `theme` 단계로 간다. 실제 서버 매칭은 없다.

**2. 주제 공개 (`theme`).** "라운드 N / 3"과 그 라운드 주제(`findTheme(themeIds[N-1]).title`)를 크게 공개한다. "코디 고르기" 버튼으로 `pick` 단계로 간다. 이때 `rounds`에 빈 `picks`로 새 라운드를 추가한다.

**3. 코디 고르기 (`pick`), 한 화면.**

- 위쪽에 주제, 그 아래에 참가자 자리 8개(p1~p8, 이름·아바타·고른 코디 썸네일), 그 아래에 `OUTFITS` 전체 코디 풀 그리드를 둔다. 풀이 많아져도 이 화면 안에서 스크롤로 고른다.
- 플레이어가 **8명 몫을 모두 직접** 고른다. 자리를 선택한 뒤 풀에서 코디를 누르면 그 자리에 들어간다. 처음에는 p1 자리가 선택되어 있고, 채우면 다음 빈자리로 선택이 넘어간다. 채운 자리를 다시 누르면 바꿀 수 있다.
- 한 라운드 안에서 같은 코디를 두 자리에 넣을 수 없다(이미 쓴 코디는 풀에서 비활성 표시). 다른 라운드에서는 다시 쓸 수 있다.
- "빈자리 무작위 채우기" 버튼은 빈자리를 남은 코디로 무작위로 채운다(이미 채운 자리는 그대로).
- 8자리가 모두 차면 "심사 시작" 버튼이 켜진다. 풀이 8개보다 적으면 게임을 시작할 수 없으므로 `/`의 시작 버튼을 비활성화한다.

**4. 심사 로딩 (`judging`).**

- 요청은 "심사 시작" 버튼 클릭에서만 보낸다. `useEffect` 등 화면 진입 시 자동 호출은 금지한다(개발 모드 StrictMode에서 두 번 요청된다).
- 클릭 즉시 버튼을 비활성화하고 `phase: "judging"`을 저장한 뒤 `POST /api/judge`에 `{ themeId, outfitIds }`를 보낸다. `outfitIds`는 `picks`를 p1→p8 순서로 나열한 것이다. 화면에서 따로 시간 제한을 두지 않는다(서버가 240초 안에 끝낸다).
- HTTP 200이고 본문이 JSON이면 `result`에 저장하고 `reveal`로 간다. 그 밖의 모든 경우(503, 429, 400, 그 밖의 상태 코드, JSON이 아닌 본문, 네트워크 오류)는 게임 취소다. 429 `rate_limited`만 한도 초과 문구를, 나머지는 취소 문구를 쓴다.

**5. 8명 심사 연출 (`reveal`).** 참가자를 p1→p8 순서로 한 명씩 보여 준다. 참가자의 점수는 `result.rankings`에서 그 참가자가 고른 outfitId로 찾는다. 이 단계에서는 순위(`rank`)를 보여 주지 않는다.

화면 구성은 TV 예능 심사석 느낌이다(2026-12-05 팀 참고 이미지 기준).

- 화면 위쪽에 참가자 이름·아바타, 그 참가자가 고른 코디 사진, 누적 총점 카운터를 둔다.
- 그 아래에 가로로 긴 심사 테이블이 있고, 심사위원 5명이 `JUDGE_IDS` 순서로 테이블 뒤에 나란히 앉아 있다. 테이블 앞면은 칸이 나뉜 패널, 뒤 배경은 화려한 무늬 벽으로 꾸민다.
- 각 심사위원은 손잡이가 달린 점수 팻말을 들고 있다. 공개 전에는 팻말을 내리고 있거나 뒷면(물음표 등)이 보인다. 공개 시점에 팻말을 머리 위로 들어 올리며 `score`(100점 만점)가 보인다. 팻말 아래나 옆에 `commonScore + individualScore`를 작은 보조 표기로 보여 준다. 심사위원마다 공개 시점이 달라서 팻말 높이가 제각각인 순간이 생긴다.
- 심사위원 캐릭터와 그림은 우리가 직접 만든 것(5가지 심사위원 유형을 표현한 캐릭터 또는 단순한 아이콘)만 쓴다. 참고 이미지의 게임 캐릭터, 그림, 무대 디자인을 그대로 가져오거나 따라 그리지 않는다.
- `themeAdjustment`, `themeReference`, `fallback`은 화면에 표시하지 않는다.

연출 규칙 (참가자 1명 단위):

1. 참가자 화면이 나타나면 점수판 5개는 가려진 상태다. 누적 총점 카운터는 **시작 총점**을 표시한다. 시작 총점은 그 참가자의 이전 라운드까지 누적 총점이다(라운드 1은 0점, 라운드 2는 라운드 1 총점, 라운드 3은 라운드 1+2 총점). `computeStandings`로 이전 라운드까지의 값을 얻는다.
2. 심사위원마다 0.5~3초 사이에서 서로 독립된 무작위 지연(균등 분포, ms 단위)을 정한다. 지연은 참가자 화면이 나타난 시점부터 잰다. 공개 순서는 배치 순서와 관계없이 지연이 짧은 순이 된다. 이 무작위 값은 연출용이라 화면에서 정하고 저장하지 않는다(점수에는 영향이 없다).
3. 한 심사위원의 지연이 끝나면 그 팻말이 올라가 `score`가 보이고, 카운터의 목표값에 그 `score`가 더해진다.
4. 카운터는 현재 표시값에서 새 목표값까지 정수로 부드럽게 올라간다(약 0.6초, ease-out, `requestAnimationFrame`). 올라가는 도중 다른 팻말이 공개되면 목표값만 늘리고 현재 표시값에서 이어서 올라간다. 숫자가 되돌아가거나 건너뛰지 않는다.
5. 5명이 모두 공개되고 카운터가 멈추면 표시값은 시작 총점 + 그 참가자 코디의 이번 라운드 `total`과 정확히 같다. 이때 "다음" 버튼이 켜지고, 누르지 않아도 1.5초 뒤 다음 참가자로 자동으로 넘어간다. p8이 끝나면 라운드 1·2는 `standings`, 라운드 3은 `podium`으로 간다.
6. 사용자가 `prefers-reduced-motion`을 켰으면 카운터 애니메이션 없이 목표값으로 바로 바꾼다. 팻말 공개 지연은 그대로 둔다.
7. 다음 참가자로 넘어가거나 화면을 떠나면 남은 타이머와 애니메이션 프레임을 모두 정리한다.

**6. 현재 순위 (`standings`, 라운드 1·2 뒤).** `computeStandings`가 돌려준 순서 그대로 8명을 보여 준다. 항목마다 순위, 이름·아바타, 이번 라운드 점수, 누적 총점(라운드 수 × 500점 만점)을 표시한다. 같은 순위면 "공동 N위"로 쓴다. "다음 주제" 버튼으로 다음 라운드 `theme` 단계로 간다.

**7. 시상대와 최종 순위 (`podium`, 라운드 3 뒤).** `podiumGroups`가 돌려준 1·2·3위 그룹을 시상대(가운데 1위, 왼쪽 2위, 오른쪽 3위)에 올린다. 동점이면 한 단에 여러 명이 선다. 그 아래에 8명 최종 순위(현재 순위와 같은 형식, 1500점 만점)를 보여 준다. "처음으로" 버튼은 키를 지우고 `/`로 간다.

**누적 순위 규칙 (`computeStandings`).** 참가자별로 지금까지 `result`가 있는 라운드의 그 참가자 코디 `total`을 더한다. 누적 총점 내림차순으로 정렬하고, 동점은 공동 순위(1, 2, 2, 4)로 하며 동점 그룹의 표시 순서는 참가자 순서(p1→p8)다. 라운드 점수와 라운드 순위는 서버 응답을 그대로 쓰고, 누적 순위는 화면에서 직접 계산하지 않고 반드시 이 함수를 쓴다. 시상대 그룹은 이 결과에서 `rank`가 1·2·3인 참가자다(공동 1위가 2명이면 다음 순위는 3위라 2위 단은 비고 3위 단이 채워진다).

**코디 사진과 이름.** 사진 경로는 `/${imageRef}`, 표시 이름은 `outfitLabel(outfit)`이다. 화면 사진과 모델이 심사한 이미지는 같은 파일이다.

**개발 환경.** `.env.local`에 `JUDGE_PROVIDER=mock`을 두면 키 없이 전체 흐름을 확인할 수 있다. mock에서는 호출 제한이 적용되지 않는다. 대기 화면은 `MOCK_JUDGE_DELAY_MS`로 확인한다. Next.js 16 API는 `AGENTS.md` 안내대로 `node_modules/next/dist/docs/`를 확인하고 쓴다.

### 심사 실패 처리

서버는 코디마다 일시적 오류(429, 5xx, 네트워크·타임아웃)와 형식이 틀린 응답을 자동으로 최대 2회 재시도한다. 사용자에게 다시 시도 버튼이나 참가자별 선택을 넘기지 않는다. 결과는 아래 네 가지뿐이다.

| 상황 | 처리 |
|---|---|
| 8명 모두 성공 | 정상 진행 |
| 1명만 실패 (자동 재시도 후) | 서버가 나머지 7명의 심사위원별 점수 평균(반올림 정수)으로 그 참가자를 채우고 순위를 완성한다. 화면은 평균으로 채웠다는 표시를 하지 않고 다른 참가자와 똑같이 보여 준다. |
| 2명 이상 실패 (자동 재시도 후) | 게임 취소 |
| 재시도해도 소용없는 오류 (크레딧 소진, 인증 오류, 잘못된 요청 등) | 게임 취소 (자동 재시도도 하지 않는다) |

- 게임 취소: 화면은 취소 안내를 보여 주고 처음 화면(`/`)으로 돌아간다. 저장한 주제와 결과를 지운다.
- 평균으로 채운 참가자의 순위 항목에는 `fallback: "average"`를 담는다(로그·테스트용, 화면에는 표시하지 않음). 정상 심사 항목에는 이 필드가 없다.
- 취소 응답은 `{ error: { code: "game_cancelled", reason: "multiple_failures" | "unrecoverable", failedOutfitIds } }`다. 화면은 이 응답을 완성된 순위로 표시하지 않는다.

## 이미지 심사와 점수 규칙

서버가 각 outfitId에 등록된 이미지와 화면에 공개한 주제를 이미지 입력 지원 모델에 전달한다. imageRef는 서버 조회용 키다. 모델이 실제 이미지 바이트나 접근 가능한 이미지 URL을 받도록 연결한다. 코디 이미지 한 장에는 항상 캐릭터 두 명(한 쌍)이 있으며, 두 캐릭터를 하나의 코디로 묶어 심사한다. 의상·소품·배경·말풍선·글자 카드 등 이미지에 보이는 요소는 모두 게임에서 꾸민 것이므로 전부 평가 대상이다. 아이템명은 보조 정보로 쓴다. 가격·희귀도·출시 시점은 채점에서 제외한다. 모델 API 키는 서버 환경 변수로 관리한다.

| judgeId | 심사위원 | 기준 50점 |
|---|---|---|
| theme | 정석형 | 주제의 세부 설정을 의상·소품으로 구체화한 정도 (주제 적합성) |
| artist | 예술가형 | 아이템 조합의 독창성 |
| design | 디자이너형 | 색상·실루엣·소품의 조화 |
| story | 스토리텔러형 | 착장에서 인물의 행동이나 사건이 읽히는 정도 |
| impact | 개성형 | 시선을 끌고 기억에 남는 시각적 특징 |

모델은 심사위원 5명의 기준 점수만 0~50 정수로 반환한다. 나머지는 서버가 계산한다. 정확한 측정보다 재미를 위한 콘텐츠다. 정석형은 주제 적합성을 두 번 반영하므로 점수가 항상 짝수가 되지 않도록 서버가 무작위 보정(±1)을 넣는다.

1. `themeReference`는 정석형(theme) 점수다. 모든 심사위원의 공통점수가 이 값에서 출발한다.
2. 정석형: `themeAdjustment`는 서버가 −1, 0, +1 중 무작위로 정한다. 단 `themeReference`가 0 또는 50이면 보정하지 않는다(`themeAdjustment = 0`). 따라서 응답의 `themeAdjustment`는 항상 실제로 적용된 값이다. `commonScore = min(50, max(0, themeReference + themeAdjustment))`, `individualScore = themeReference`, `score = commonScore + individualScore`.
3. 나머지 4명: `themeAdjustment = 0`, `commonScore = themeReference`, `individualScore`는 모델이 준 해당 심사위원 점수, `score = commonScore + individualScore`.
4. 심사위원당 만점은 100점이다. 무작위 보정은 심사할 때 한 번 정해져 응답에 담긴다. 화면은 받은 값을 그대로 보여 주며(새로고침 시 sessionStorage에서 복원) 다시 뽑지 않는다.
5. `total`은 다섯 score의 합(500점 만점)이다. 총점 내림차순으로 정렬하며 동점은 공동 순위로 표시한다(1, 2, 2, 4). 동점 그룹의 표시 순서는 outfitId 오름차순이다.

## 화면과 서버가 공유하는 데이터

- 화면 요청은 라운드마다 `{ themeId, outfitIds }`. 등록된 주제 1개와 서로 다른 등록 코디 ID 8개가 필요하다. `outfitIds`는 참가자 p1→p8 순서다.
- 모델 입력은 주제, 해당 코디 이미지, 심사위원 ID와 기준, 0~50 척도다. 코디별 모델 출력은 `{ outfitId, scores: { theme, artist, design, story, impact } }`이며 다섯 값 모두 0~50 정수다. **평가는 숫자만 반환한다.** 점수 근거 문장이나 심사평(comment)은 생성하거나 화면에 표시하지 않는다.
- 서버가 계산한 review의 필드는 `judgeId, themeAdjustment, commonScore, individualScore, score`다. reviews에는 서로 다른 심사위원 5명이 정확히 한 번씩 들어간다.
- API 성공 응답은 `{ theme: { id, title }, rankings: [{ outfitId, themeReference, reviews, total, rank, fallback? }] }`다. 실패 응답은 "심사 실패 처리"를 따른다. 라운드의 세부 점수와 순위를 화면에서 다시 계산하지 않는다. 라운드를 넘는 누적 순위는 `lib/game`의 `computeStandings`로만 계산한다.
- 기존 샘플 파일 `battle-contract.json`의 `uiRequest`, `modelCalls`, `uiResponse`는 각각 화면 요청, 모델 입출력 예시, 화면 응답에 대응한다. 샘플 화면과 실제 심사 응답의 필드명을 일치시킨다.

## 완료 확인

- [ ] 시작 버튼부터 매칭, 3라운드(주제 공개 → 코디 고르기 → 심사 → 8명 심사 연출 → 현재 순위), 시상대와 최종 순위, 첫 화면 복귀까지 새로고침 없이 진행할 수 있다.
- [ ] 3라운드의 주제가 서로 다르고, 한 라운드 안에서 8자리의 코디가 서로 다르다. 누적 점수와 시상대가 `computeStandings` 규칙에 맞는다.
- [ ] 화면에 공개한 주제와 모델에 전달한 주제가 같고, 화면 사진과 실제 모델 이미지가 같은 outfitId에 연결된다.
- [ ] 8개 코디 각각에 고유 심사위원 5명의 점수가 있고, 정석형 보정(±1, 0점·50점이면 0) 범위·공통점수 상·하한과 합계·공동 순위가 규칙에 맞는다.
- [ ] 모델 응답에서 심사위원 점수가 누락되거나 범위를 벗어나면 서버가 재시도한다. 최종 실패가 1명이면 평균 점수로 순위가 완성되고(화면 표시 없음), 2명 이상이거나 재시도해도 소용없는 오류면 게임이 취소된다. 사용자에게 다시 시도 버튼을 보여 주지 않는다.
- [ ] 샘플 JSON으로 확인한 화면과 실제 이미지 API까지 연결해 확인한 결과를 구분해 보고한다. 제출 영상에는 실제 연동을 확인한 흐름을 담는다.
