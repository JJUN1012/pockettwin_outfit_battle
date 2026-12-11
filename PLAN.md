# PLAN: 이모티콘 풍선 → 상단 프로필 말풍선으로 바꾸기

## 요구 (사용자, 2026-12-11)

1. 심사 연출(`reveal`)의 이모티콘 **풍선 효과를 없앤다**(쇼 화면 안에서 떠오르는 풍선).
2. 이모티콘을 보내면 **보낸 사람의 상단 프로필**(심사 연출 화면 위쪽 참가자 8명 아바타 줄, `reveal-phase.tsx`의 `lineup`)에 **말풍선**으로 보인다.
3. 한 사람당 **가장 최근에 보낸 이모티콘 하나만** 보인다. 새로 보내면 이전 것을 바로 바꾸고, **보낸 시점부터 4초 뒤 사라진다**(다시 보내면 4초를 새로 잰다).
4. 이모티콘은 **여러 번 계속 누를 수 있다**. "참가자 한 명 동안 종류마다 한 번만"(`claimEmoteFloat`) 제한과 버튼 비활성(흐림) 표시를 없앤다.

가상 상대 7명의 자동 반응(`planScoreReactions`, `planSubjectOutro`)은 그대로 두고, 그들의 이모티콘도 같은 규칙으로 **각자 프로필 위 말풍선**에 보인다.

## 바꾸지 않는 것

- 서버, `/api/judge`, `lib/judge/*`, `GameState`·sessionStorage 형식. 이모티콘은 점수와 무관하고 저장하지 않는다(메모리에만).
- 점수판의 "점수"/"이모티콘" 탭 구조, 탭 상태 유지, 점수판 초점 이어 주기(`rememberPanelFocus`/`takePanelFocus`).
- `RunwayScene`의 `behindModel`, `JuryScene`의 `behindJudges` 슬롯 prop 자체는 남긴다(SVG 층 구조를 다시 건드리지 않기 위해). `participant-reveal.tsx`에서 `<EmoteBalloons />`를 넘기던 것만 뺀다.
- 새 npm 패키지 추가 금지.

## 구현

### 1. `lib/game/emote-reactions.ts`

- 삭제: `claimEmoteFloat`, `FloatedEmotes`, `MAX_BALLOONS`, `BalloonPlacement`, `balloonPlacement`.
- 추가: `export const EMOTE_BUBBLE_MS = 4000;` (말풍선이 보이는 시간)
- 추가(순수 함수, 테스트 대상):
  ```ts
  export type EmoteBubble = { emoteId: EmoteId; sentAt: number; seq: number };
  export type EmoteBubbles = ReadonlyMap<ParticipantId, EmoteBubble>;
  /** 보낸 사람의 말풍선을 이번 이모티콘으로 바꾼 새 Map(이전 것은 덮어쓴다). */
  export function setEmoteBubble(bubbles: EmoteBubbles, senderId: ParticipantId, bubble: EmoteBubble): EmoteBubbles;
  /** 말풍선이 그 seq 그대로일 때만 지운 새 Map을, 아니면(이미 새 이모티콘으로 바뀜) 같은 Map을 돌려준다. */
  export function clearEmoteBubble(bubbles: EmoteBubbles, senderId: ParticipantId, seq: number): EmoteBubbles;
  ```
- 파일 맨 위 주석을 새 규칙(말풍선, 사람당 최근 1개, 4초, 횟수 제한 없음)으로 고친다. "플레이어가 누를 이모티콘이 남도록" 같은 옛 설명은 지운다. `planScoreReactions`/`planSubjectOutro`/`moodForScore`는 그대로.

### 2. `app/game/_components/emote-reactions/emote-provider.tsx`

- `balloons`, `floated` 상태와 `Balloon` 타입을 없애고 `bubbles: EmoteBubbles` 상태로 바꾼다.
- `post(senderId, emoteId)`: 언제나 보낸다(반환값 없음 또는 항상 true). `seq = nextIdRef.current++`, `sentAt = performance.now()`로 `setEmoteBubble`. 그 사람의 이전 지우기 타이머가 있으면 `clearTimeout`하고 `EMOTE_BUBBLE_MS` 뒤 `clearEmoteBubble(…, senderId, seq)`를 예약한다. 사람별 타이머는 `Map<ParticipantId, Timeout>` ref로 관리하고 언마운트 때 모두 정리한다.
- `sendEmote(emoteId)`: `post(playerId, emoteId)`. 반환 타입은 `void`로.
- `notifyShow`의 `subject` 처리: 떠오른 목록 비우기는 없앤다. 앞 참가자에게 예약한 가상 상대 반응 취소(`clearBotTimers`)는 유지한다. **말풍선은 참가자가 바뀌어도 4초가 다 될 때까지 그대로 둔다.**
- `cancelPending`(심사 연출을 떠날 때): 지금 하던 것에 더해 말풍선과 그 타이머도 모두 지운다(다음 라운드에 이전 말풍선이 남지 않게).
- 컨텍스트 값에서 `balloons`, `floated`를 빼고 `bubbles`를 넣는다. 파일 위 주석도 새 규칙으로 고친다.

### 3. 풍선 삭제

- `app/game/_components/emote-reactions/emote-balloons.tsx` 파일을 삭제한다.
- `participant-reveal.tsx`: `EmoteBalloons` import와 `behindModel={<EmoteBalloons />}`, `behindJudges={<EmoteBalloons />}`를 뺀다.
- `emote-reactions.css`: `.emote-balloon-*` 규칙과 `@keyframes emote-balloon-*` 세 개를 지운다. `.emote-key.is-used` 규칙도 지운다.

### 4. 점수판 이모티콘 버튼 (`score-emote-panel.tsx`)

- `EmoteRow`/`EmoteKey`에서 `floated`·`usedBy`·`aria-disabled`·`is-used`를 모두 없앤다. 버튼은 항상 눌리고 누를 때마다 `sendEmote`.
- 라벨: `${emote.label} 보내기`(aria-label, title).
- 버튼 컴포넌트 주석을 고친다. `.emote-key:not([aria-disabled="true"])` 선택자는 `.emote-key`로 단순화한다.

### 5. 상단 프로필 말풍선 (`reveal-phase.tsx` lineup + 새 컴포넌트)

- 새 파일 `app/game/_components/emote-reactions/emote-bubble.tsx`: `export function EmoteBubble({ participantId, align }: { participantId: ParticipantId; align: "start" | "center" | "end" })`.
  - `useOptionalEmoteReactions()`가 없거나 그 사람 말풍선이 없으면 `null`.
  - 있으면 `findEmote(bubble.emoteId).char`를 담은 작은 흰(크림색) 말풍선을 **아바타 바로 아래**에 절대 위치로 그린다. 꼬리(작은 삼각형)는 위쪽을 향해 아바타를 가리킨다. 아바타 줄 아래 쇼 화면 위로 겹쳐 보이며 레이아웃을 밀지 않는다.
  - `align`: 첫 참가자는 `start`(말풍선 왼쪽을 아바타 왼쪽에 맞춤), 마지막은 `end`, 나머지는 `center`. 화면 밖으로 잘리지 않게 하기 위함이다. 꼬리는 항상 아바타 가운데를 가리킨다.
  - **`key={bubble.seq}`**로 그려서 같은 이모티콘을 다시 보내도 등장 애니메이션이 처음부터 다시 나온다.
  - 애니메이션: 등장 때 살짝 튀어 오르며 커짐(약 0.25초), 4초 끝 무렵 약 0.3초 동안 흐려지며 사라짐. CSS 하나로 `animation-duration: 4000ms`(= `EMOTE_BUBBLE_MS`, 인라인 style로 상수 사용) keyframes에 등장·유지·사라짐 구간을 둔다. `prefers-reduced-motion`(`usePrefersReducedMotion`)이면 튀거나 커지지 않고 불투명도만 바뀌게(또는 애니메이션 없이 보였다가 사라지게) 한다.
  - 장식이므로 `aria-hidden`. `pointer-events-none`.
  - 쌓임: 헤더(`sticky z-30`) 안에 있으므로 아래 쇼 화면 위에 그려진다. 말풍선에 `z-10` 정도를 준다. 이모티콘 글자 약 1.1rem, 말풍선 패딩은 작게(아바타 28px 폭 대비 너무 커지지 않게), 은은한 그림자.
- `reveal-phase.tsx`의 `lineup` 각 `<li>`에 `relative`를 주고 아바타 아래에 `<EmoteBubble participantId={item.participantId} align={…} />`를 넣는다. 기존 흐림(opacity-30/70)은 아바타에만 적용되어 있으니 말풍선은 흐려지지 않는다(지나간 참가자의 말풍선도 선명하게).
- CSS는 `emote-reactions.css`에 `.emote-bubble`, `.emote-bubble-tail`, `@keyframes emote-bubble-life` 등으로 추가한다.

### 6. 테스트 (`lib/game/emote-reactions.test.ts`)

- `claimEmoteFloat` 테스트와 "leaves most emotes free for the player…" 테스트를 지운다.
- 추가:
  - `setEmoteBubble`가 같은 사람의 말풍선을 새 이모티콘으로 덮어쓰고 다른 사람 것은 그대로 두며, 원본 Map을 바꾸지 않는다.
  - 같은 이모티콘을 연달아 보내도(같은 emoteId, 다른 seq) 덮어써진다.
  - `clearEmoteBubble`가 seq가 같을 때만 지우고, 그 사이 새로 보냈으면(seq 다름) 남긴다.
  - `EMOTE_BUBBLE_MS === 4000`.
- 나머지 가상 상대 반응 테스트는 그대로 통과해야 한다.

### 7. 문서

- `CLAUDE.md` "5-1. 이모티콘 반응" 문단을 새 규칙으로 고쳐 쓴다(날짜 2026-12-11 개편 유지 또는 "2026-12-11 말풍선으로 변경" 표기). 핵심: 풍선 없음, 보낸 사람의 상단 프로필(아바타 줄) 아래 말풍선, 사람당 가장 최근 1개, 4초 뒤 사라짐, 같은 이모티콘도 몇 번이든 보낼 수 있음(버튼 비활성 없음), 가상 상대도 같은 방식, 참가자가 바뀌어도 4초까지 유지, 심사 연출을 떠나면 지움, 점수와 무관·저장 안 함. `claimEmoteFloat`·불투명도 0.5·70% 크기·"배경과 캐릭터 사이" 등 풍선 관련 문구는 모두 뺀다.
- `docs/plans/emote-reactions.md`는 옛 계획 기록이므로 건드리지 않는다.

## 확인

- `npx tsc --noEmit` 통과.
- `npm run lint` 통과(새 경고 없음).
- `npm test` 통과.
- `git grep -n "EmoteBalloons\|claimEmoteFloat\|balloonPlacement\|emote-balloon\|floated"` 결과 없음(app/, lib/, data/ 기준. docs/plans 제외).
