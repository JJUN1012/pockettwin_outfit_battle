# PLAN: 코디 고르기 화면의 코디 버튼 크기 절반으로

## 배경

사용자 요청: 코디 고르기(`pick`) 화면 아래쪽 코디 풀 그리드의 코디 버튼을 **가로·세로 모두 절반**으로 줄인다. 한 화면에 더 많은 코디가 보이게 하려는 것이다.

## 바꿀 파일

`app/game/_components/pick-phase.tsx`의 코디 목록(`<ul aria-label="코디 목록">` 안)만 바꾼다. 참가자 자리, 주제, 버튼 동작(`choose`, 비활성 처리, 접근성 속성)은 그대로 둔다. 다른 파일은 바꾸지 않는다.

## 현재 (화면 최대 너비 440px 기준)

- 그리드 `grid-cols-2 gap-2.5` → 버튼 하나 너비 약 196px.
- 버튼: `rounded-[1.4rem] p-1.5`, 이미지 `aspect-[4/3]` + `rounded-[0.95rem]`, `sizes="200px"`.
- 이름 줄: `px-1 pb-0.5 pt-1.5`, 이름 `text-sm`, "Pick" 배지 `px-2 py-0.5 text-[0.55rem]`, 다른 참가자 표시 `text-[0.65rem]` + 아바타 `h-5 w-5`.

## 바꿀 내용 (모든 치수를 대략 절반으로)

1. 그리드: `grid-cols-2 gap-2.5` → `grid-cols-4 gap-1.5`. (열을 두 배로 늘려 너비가 절반이 되고, 이미지 비율이 4:3이라 이미지 높이도 절반이 된다.)
2. 버튼: `rounded-[1.4rem] p-1.5` → `rounded-[0.7rem] p-[3px]`. 그림자도 절반 크기로: 선택 `shadow-[0_7px_13px_-7px_rgba(183,54,81,0.6)]`, 기본 `shadow-[0_5px_12px_-9px_rgba(42,36,64,0.5)]`.
3. 이미지: `rounded-[0.95rem]` → `rounded-[0.5rem]`, `sizes="200px"` → `sizes="100px"`. `aspect-[4/3] w-full`과 배경은 그대로.
4. 이름 줄을 절반 높이로: `gap-1 px-1 pb-0.5 pt-1.5` → `gap-0.5 px-0.5 pb-0 pt-0.5`. 이름 `text-sm` → `text-[0.6rem] leading-tight`.
5. "Pick" 배지: `px-2 py-0.5 text-[0.55rem]` → `px-1 py-0 text-[0.45rem] leading-tight`.
6. 다른 참가자가 고른 코디 표시: 래퍼 `gap-1 text-[0.65rem]` → `gap-0.5 text-[0.5rem] leading-tight`, 아바타 className `h-5 w-5 text-[0.65rem]` → `h-3 w-3 text-[0.45rem]`. 좁은 칸에서는 이름이 잘리므로 기존 `truncate`를 유지한다.

나머지 클래스(상태별 색, `cursor-not-allowed`, `opacity-40`, `enabled:active:scale-[0.98]`, `relative w-full overflow-hidden text-left transition`)는 그대로 둔다.

## 확인

- `npm run lint`와 `npx tsc --noEmit`이 통과해야 한다.
- `npm test`가 있으면 실행해 기존 테스트가 깨지지 않는지 본다.
- 커밋하지 않는다.
