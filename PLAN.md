# PLAN: 코디 고르기 효과음 10dB 줄이기

## 배경

사용자 피드백: 코디 고르기 화면에서 나는 소리가 너무 크다. 아래 네 효과음의 볼륨을 **10dB 낮춘다**(배율 10^(-10/20) ≈ 0.316). 파일은 바꾸지 않고 `lib/sound/manifest.ts`의 `gain`만 바꾼다.

| id | 쓰는 곳 | 지금 gain | 바뀐 gain |
|---|---|---|---|
| seatTap | 자리 선택, "워킹 건너뛰기" | 1 | 1 × 0.316 |
| equip | 코디를 자리에 넣기 | 1 | 1 × 0.316 |
| unavailable | 이미 쓴 코디 누르기 | 0.8 | 0.8 × 0.316 |
| shuffle | 빈자리 무작위 채우기 | 1 | 1 × 0.316 |

"심사 시작"(`judgeConfirm`)과 다른 효과음·BGM은 바꾸지 않는다.

**먼저 읽을 것:** `lib/sound/manifest.ts`, `lib/sound/manifest.test.ts`.

## 할 일

1. `manifest.ts`에 dB를 배율로 바꾸는 작은 함수(예: `dbToGain(db: number) = 10 ** (db / 20)`)와 상수 `PICK_SFX_DB = -10`을 두고, 위 네 항목의 gain을 `원래 gain × dbToGain(PICK_SFX_DB)`로 정한다. 나중에 귀로 조정할 때 이 상수 하나만 바꾸면 되게 한다.
2. `manifest.test.ts`에 검사 추가: `dbToGain(-10)`이 약 0.316(소수 셋째 자리까지)이고, 네 항목의 gain이 원래 값(1, 1, 0.8, 1) × `dbToGain(-10)`과 같다.
3. `docs/decisions.md` "사운드" 절에 한 줄 추가: 코디 고르기 화면의 자리 선택·코디 넣기·이미 쓴 코디·무작위 채우기 효과음은 너무 커서 10dB 낮췄다(`PICK_SFX_DB`).

## 바꾸지 않는 것

`lib/sound/engine.ts`, `public/sounds/`, 화면 컴포넌트, 다른 소리의 gain, BGM, `/api/judge`, `lib/judge/*`, `lib/game/*`, CLAUDE.md.

## 확인

1. `npm test`, `npm run lint`, `npx tsc --noEmit`가 통과한다.
2. 바꾼 파일을 짧게 요약한다.
