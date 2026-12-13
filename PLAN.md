# PLAN: 보편적인 주제 3개 추가

## 요구 (사용자, 2026-12-13)

아래 주제 3개를 라운드 주제 풀에 추가한다. 제목 문구는 사용자가 확정한 그대로 쓴다(띄어쓰기·문장부호 포함, 바꾸지 않는다).

| id | title |
|---|---|
| `fairy-forest-festival-invite` | 요정의 숲 축제에 초대받았다 |
| `first-school-day-reunion-walk` | 방학 끝나고 처음 만나는 개학 첫날 등굣길 |
| `heavy-snow-first-date` | 함박눈 내리는 날 첫 데이트 |

## 설계

1. `data/themes.ts`의 `THEMES` 배열에서 마지막 일반 주제 `fairy-tale-newlywed-morning` 바로 뒤, `// battle-contract.json 샘플 화면용 주제` 주석 바로 앞에 `// 보편적인 주제 (2026-12-13)` 주석과 함께 위 표 순서대로 3개를 넣는다. `sample` 필드는 넣지 않는다(뽑기 대상).
2. `data/themes.test.ts`
   - `"registers 137 drawable themes"` 테스트의 이름과 기대값을 140으로 바꾼다.
   - `"uses the injected random source to select themes in draw order"`의 기대 id 배열은 `drawWithoutReplacement`(`data/draw.ts`)의 실제 동작으로 다시 계산해 맞춘다. 알고리즘은 바꾸지 않는다.
3. 그 밖의 파일(화면, 서버, 문서, `battle-contract.json`)은 건드리지 않는다. 주제 id는 서버 프롬프트에 title로만 전달되므로 추가 연결 작업이 없다.

## 확인

- `npx vitest run data/themes.test.ts` 통과
- `npm test`(또는 `npx vitest run`) 전체 통과
- `npx tsc --noEmit` 통과
- id 규칙(소문자 kebab-case, 40자 이하), id·title 중복 없음은 기존 테스트가 확인한다.
