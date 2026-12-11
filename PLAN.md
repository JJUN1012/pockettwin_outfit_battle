# PLAN: 이모티콘 말풍선을 어둡게, 페이지 글씨 드래그(선택) 막기

## 요구 (사용자, 2026-12-11)

1. 상단 프로필 말풍선(`emote-bubble.tsx`)이 크림색이라 어두운 심사 화면에서 튄다. **어두운 말풍선**으로 바꿔 배경과 어울리게 톤다운한다. 자리(아바타 아래, 꼬리는 위로 아바타를 가리킴), 크기, 정렬(start/center/end), 4초 애니메이션 타이밍은 그대로 둔다.
2. 모든 페이지에서 글씨가 마우스 드래그·길게 누르기로 **선택(드래그)되지 않게** 한다.

## 바꾸지 않는 것

- 말풍선 로직(`emote-provider.tsx`, `lib/game/emote-reactions.ts`), 서버, 게임 상태.
- 새 npm 패키지 없음.

## 구현

### 1. 어두운 말풍선 (`app/game/_components/emote-reactions/emote-reactions.css`)

`.emote-bubble`과 `.emote-bubble-tail`만 바꾼다.

- 바탕: 밤 무대 톤의 어두운 보라 반투명. 예: `background: rgba(33, 28, 59, 0.88)`(= `--color-night-2` #211c3b 기반).
- 테두리: 은은한 밝은 선 `border: 1px solid rgba(251, 247, 241, 0.22)`(크림 22%). 너무 하얗게 튀지 않게.
- 그림자: `box-shadow: 0 4px 10px -2px rgba(0, 0, 0, 0.5)`. 필요하면 `backdrop-filter: blur(4px)` (`-webkit-` 접두 포함).
- 테두리가 1px 생겼으므로 `box-sizing`이 말풍선 크기를 바꾸지 않게 기존 폭 계산(`width: calc(100% + var(--bubble-extra-width))`)이 그대로 맞는지 확인한다(Tailwind preflight는 border-box).
- 꼬리: 지금은 border 삼각형(크림색)이다. 어두운 바탕 + 테두리와 이어져 보이도록 **45도 회전한 작은 정사각형**으로 바꾼다.
  - 크기 약 0.5rem, 바탕은 말풍선과 같은 색, 테두리는 위·왼쪽 두 변만 같은 1px 선(`border-top`, `border-left`), 나머지 두 변 없음.
  - `position: absolute; top: 0; left: var(--bubble-tail-x); translate: -50% -50%; rotate: 45deg;` 처럼 말풍선 위 가장자리에 걸쳐 반쯤 나오게 둔다. 말풍선 안쪽 반은 말풍선 바탕에 가려지거나 같은 색이라 경계가 보이지 않아야 한다. 이모티콘 글자가 꼬리 위로 그려지도록(꼬리가 글자를 가리지 않게) 쌓임 순서를 맞춘다(예: 꼬리 `z-index: -1`이 말풍선 바탕 뒤로 숨으면 안 되므로, 이모티콘 글자를 `position: relative`인 span으로 감싸거나 꼬리를 먼저 그리고 글자에 `position: relative`를 준다. `emote-bubble.tsx`에서 글자를 `<span className="emote-bubble-char">`로 감싸도 된다).
  - start/end 정렬일 때도 꼬리가 아바타 가운데를 가리키는 기존 `--bubble-tail-x` 규칙을 그대로 쓴다.
- 이모티콘 글자는 지금 크기(1.1rem) 그대로.

### 2. 글씨 드래그 막기 (`app/globals.css`)

- `body`에 `-webkit-user-select: none; user-select: none; -webkit-touch-callout: none;`을 추가하고 이유를 한 줄 주석으로 적는다(게임 화면이라 글씨가 드래그·길게 누르기로 선택되지 않게).
- 입력이 가능한 요소는 선택을 다시 허용한다: `input, textarea, [contenteditable="true"] { -webkit-user-select: text; user-select: text; }`.
- 이미지가 끌려 나가 고스트 이미지가 생기지 않게 `img { -webkit-user-drag: none; }`도 추가한다(`user-drag`는 표준 속성이 아니므로 `-webkit-` 만).

## 확인

- `npx tsc --noEmit`, `npm run lint`, `npm test` 통과.
