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

이번 구현 단위는 **샘플 코디 8개, 공통 랜덤 주제 1개, 1라운드, AI 심사위원 5명**이다. 실행 흐름은 코디 확인 → 주제 공개 → 이미지 심사 → 심사위원별 점수 공개 → 최종 순위다. 원 기획의 3라운드, 실시간 매칭, 채팅, 던전은 후속 범위다. 예선 마감은 2026년 12월 13일 23:59(KST)이며 제출물은 데모, 코드 저장소, 소개 PDF, 2~3분 시연 영상 링크다.

## 역할과 화면 흐름

- 성운은 Next.js 화면과 API 연동, 이준서는 이미지 심사 프롬프트와 점수 검증·순위 집계, 정연우는 직접 사용 근거와 소개 PDF·영상을 맡는다.
- Next.js 프로젝트는 생성 예정이다(아직 `package.json` 없음). 생성 후에는 패키지 관리자, 스크립트, 디렉터리 구조를 먼저 확인한다. 아래 경로는 App Router 기준이며 프로젝트가 `src/app`을 쓰면 그 아래에 둔다.

| 주소 | 구현 파일 | 동작 |
|---|---|---|
| `/` | `app/page.tsx` | 샘플 코디 8개를 표시한다. 배틀 시작 시 주제를 한 번 뽑고 주제 ID와 참가 코디 ID를 저장한다. |
| `/battle` | `app/battle/page.tsx` | 뽑은 주제를 공개한다. 심사 시작 시 API를 호출하고 대기 상태를 표시한 뒤, 각 코디의 심사위원 점수 5개를 공개한다. |
| `POST /api/judge` | `app/api/judge/route.ts` | ID를 검증하고 실제 코디 이미지로 심사한다. 서버가 점수를 합산하고 순위를 계산해 반환한다. |
| `/battle/result` | `app/battle/result/page.tsx` | 같은 배틀 응답에서 코디별 총점과 순위를 표시한다. 사진은 outfitId로, 심사위원별 점수는 judgeId로 연결한다. |

주제와 결과는 한 탭의 `sessionStorage`에 보관해 결과 화면 새로고침 시 복원한다. 심사 요청 중에는 중복 제출을 막는다. 실패 시 기존 주제와 코디로 재시도한다.

## 이미지 심사와 점수 규칙

서버가 각 outfitId에 등록된 이미지와 화면에 공개한 주제를 이미지 입력 지원 모델에 전달한다. imageRef는 서버 조회용 키다. 모델이 실제 이미지 바이트나 접근 가능한 이미지 URL을 받도록 연결한다. 코디 이미지 한 장에는 항상 캐릭터 두 명(한 쌍)이 있으며, 두 캐릭터를 하나의 코디로 묶어 심사한다. 의상·소품·배경·말풍선·글자 카드 등 이미지에 보이는 요소는 모두 게임에서 꾸민 것이므로 전부 평가 대상이다. 아이템명은 보조 정보로 쓴다. 가격·희귀도·출시 시점은 채점에서 제외한다. 모델 API 키는 서버 환경 변수로 관리한다.

| judgeId | 심사위원 | 개별 기준 50점 |
|---|---|---|
| theme | 정석형 | 주제의 세부 설정을 의상·소품으로 구체화한 정도 |
| artist | 예술가형 | 아이템 조합의 독창성 |
| design | 디자이너형 | 색상·실루엣·소품의 조화 |
| story | 스토리텔러형 | 착장에서 인물의 행동이나 사건이 읽히는 정도 |
| impact | 개성형 | 시선을 끌고 기억에 남는 시각적 특징 |

코디마다 주제 적합성 기준점 `themeReference`를 정석형 관점에서 한 번 산정한다(0~50 정수). 모든 심사위원이 같은 기준점에서 출발한다.

1. `themeAdjustment`는 정석형 0, 나머지는 기준을 해석한 차이에 따라 −5~+5 정수다.
2. `commonScore = min(50, max(0, themeReference + themeAdjustment))`
3. `score = commonScore + individualScore`. 개별 점수는 0~50 정수, 심사위원당 만점은 100점이다.
4. 서버가 위 수식으로 파생 점수를 계산한다. 모델이 파생 점수까지 반환하면 서버 계산과 일치하는지 검증한다.
5. `total`은 다섯 score의 합(500점 만점)이다. 총점 내림차순으로 정렬하며 동점은 공동 순위로 표시한다(1, 2, 2, 4). 동점 그룹의 표시 순서는 outfitId 오름차순이다.

## 화면과 서버가 공유하는 데이터

- 화면 요청은 `{ themeId, outfitIds }`. 등록된 주제 1개와 서로 다른 등록 코디 ID 8개가 필요하다.
- 모델 입력은 주제, 해당 코디 이미지, 심사위원 ID와 기준, 점수 규칙이다. 코디별 모델 출력은 `{ outfitId, themeReference, reviews }`이며 reviews에는 서로 다른 심사위원 5명이 정확히 한 번씩 들어간다.
- 각 review의 필드는 `judgeId, themeAdjustment, commonScore, individualScore, score`다. **평가는 숫자만 반환한다.** 점수 근거 문장이나 심사평(comment)은 생성하거나 화면에 표시하지 않는다.
- API 성공 응답은 `{ theme: { id, title }, rankings: [{ outfitId, themeReference, reviews, total, rank }] }`다. 세부 점수와 순위를 화면에서 다시 계산하지 않는다.
- 기존 샘플 파일 `battle-contract.json`의 `uiRequest`, `modelCalls`, `uiResponse`는 각각 화면 요청, 모델 입출력 예시, 화면 응답에 대응한다. 샘플 화면과 실제 심사 응답의 필드명을 일치시킨다.

## 완료 확인

- [ ] 샘플 8개로 시작해 새로고침 없이 최종 순위까지 진행할 수 있다.
- [ ] 화면에 공개한 주제와 모델에 전달한 주제가 같고, 화면 사진과 실제 모델 이미지가 같은 outfitId에 연결된다.
- [ ] 8개 코디 각각에 고유 심사위원 5명의 점수가 있고, 공통점수 상·하한과 합계·공동 순위가 규칙에 맞는다.
- [ ] 모델 응답에서 심사위원이 누락·중복되거나 점수가 범위를 벗어나면 완성된 순위로 표시하지 않고 재시도할 수 있다.
- [ ] 샘플 JSON으로 확인한 화면과 실제 이미지 API까지 연결해 확인한 결과를 구분해 보고한다. 제출 영상에는 실제 연동을 확인한 흐름을 담는다.
