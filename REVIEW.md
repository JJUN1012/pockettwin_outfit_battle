# REVIEW: 코디 버튼 절반 크기 — 1차 검토

## 문제

`app/game/_components/pick-phase.tsx`에서 다른 참가자가 고른 코디의 아바타를
`<ParticipantAvatar participant={owner} size="sm" className="h-3 w-3 text-[0.45rem]" />`로 그린다.
`ParticipantAvatar`는 `size="sm"`일 때 `h-8 w-8 text-base`를 붙이므로 `h-3 w-3`와 클래스가 충돌하고,
Tailwind가 생성한 CSS 순서상 `h-8 w-8 text-base`가 이긴다. 브라우저에서 확인하니 아바타가 32px로 그려져,
다른 참가자가 고른 코디 칸만 다른 칸보다 높아진다(절반 크기 목표가 깨짐).

## 수정

1. `app/game/_components/participant-avatar.tsx`의 `SIZES`에 `xs: "h-3 w-3 text-[0.45rem]"`을 추가한다
   (`sm` 앞에 둔다). 다른 크기는 바꾸지 않는다.
2. `pick-phase.tsx`의 해당 아바타를 `<ParticipantAvatar participant={owner} size="xs" />`로 바꾸고
   충돌하던 `className`을 지운다.
3. 다른 화면은 바꾸지 않는다.

## 확인

`npm run lint`, `npx tsc --noEmit`, `npm test`를 실행한다. 커밋하지 않는다.
