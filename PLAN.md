# PLAN: 매칭 완료음 켜고 심사 시작 버튼음 끄기

## 배경

사용자 요청:
1. "매칭 완료!"가 뜰 때 나는 소리(`matchReady`)를 다시 켠다. 커밋 4187a1c에서 뺐던 소리다.
2. 코디를 다 고르고 누르는 "심사 시작" 버튼 소리(`judgeConfirm`)를 끈다. 커튼이 내려오는 소리(`curtainClose`)는 그대로 둔다.

사운드 파일과 `lib/sound/manifest.ts`의 목록 항목은 바꾸지 않는다(둘 다 보관).

## 바꿀 내용

1. `app/game/_components/matching-phase.tsx`
   - `import { playSfx } from "../../../lib/sound/engine";`를 다시 추가한다.
   - "매칭 완료" `useEffect`(`if (!done) return;` 아래)를 4187a1c 이전 모양으로 되돌린다:
     ```ts
     const ready = setTimeout(() => playSfx("matchReady"), 0);
     const timer = setTimeout(() => setClosing(true), MATCH_COMPLETE_MS);
     return () => {
       clearTimeout(ready);
       clearTimeout(timer);
       setClosing(false);
     };
     ```
     (`setTimeout(…, 0)`은 StrictMode의 이펙트 두 번 실행 때 정리 함수가 첫 번째 예약을 지워 소리가 한 번만 나게 하려는 것이다.)
2. `app/game/_components/pick-phase.tsx`
   - `submit()`에서 `playSfx("judgeConfirm");` 한 줄만 지운다. `playSfx`는 다른 곳에서도 쓰므로 import는 남긴다.
3. `docs/decisions.md` 96행의 사운드 결정을 고친다: "매칭 완료부터 주제 공개까지는 커튼이 내려오는 소리만 재생한다" → "매칭 완료부터 주제 공개까지는 매칭 완료음과 커튼이 내려오는 소리만 재생한다", 그리고 문장 끝에 "심사 시작 버튼은 바로 이어지는 커튼 소리와 겹쳐 버튼음을 빼고 커튼 소리만 낸다(2026-12-07)."를 덧붙인다. 빼는 소리 목록에 "심사 시작 버튼"을 넣는다.

## 확인

`npm run lint`, `npx tsc --noEmit`, `npm test`를 실행한다. 사운드 관련 테스트가 `judgeConfirm`/`matchReady` 사용 여부를 검사하면 이 계획에 맞게 고친다. 커밋하지 않는다.
