# PLAN: 연출용 이모티콘 반응 (심사 연출 중)

## 배경

실제 채팅은 후속 범위다(CLAUDE.md). 대신 **8명 심사 연출(`reveal`) 화면에서 이모티콘 반응**을 띄워 "같이 보는 관객" 느낌을 낸다. 플레이어는 버튼으로 이모티콘을 날리고, 가상 상대 7명은 팻말 공개에 맞춰 **실제 유저처럼** 이모티콘을 날린다(연타, 콤보, 따라 하기 등).

**먼저 읽을 것:** CLAUDE.md "화면 구현 가이드" 중 "5. 8명 심사 연출", `lib/game/types.ts`, `data/opponents.ts`. Next.js 16 API는 `AGENTS.md` 안내대로 `node_modules/next/dist/docs/`를 확인한다.

**현재 상태:** `/game` 화면(`app/game/page.tsx`)은 아직 없다. 그래서 이번에는 (1) 순수 로직, (2) 심사 연출 화면에 그대로 끼워 넣을 수 있는 독립 컴포넌트, (3) 개발용 미리보기 페이지를 만든다. `/game` 화면을 새로 만들지 않는다.

**공통 제약**

- 서버, `/api/judge`, `lib/judge/*`, `GameState`·sessionStorage 형식은 바꾸지 않는다. 반응은 저장하지 않는다(새로고침하면 사라져도 된다).
- 이모티콘 반응은 점수·순위에 아무 영향이 없다. 심사위원 점수를 바꾸거나 화면에서 다시 계산하지 않는다.
- 무작위가 필요한 함수는 모두 `random = Math.random` 인자를 받는다.
- 새 npm 패키지를 추가하지 않는다. 스타일은 Tailwind(이미 설정됨)와 필요하면 `app/globals.css`의 `@keyframes`.
- `lib/game/reactions.ts`, `data/emotes.ts`는 서버 전용 모듈(`node:`, sharp, SDK)을 import하지 않는다.

## 1. 이모티콘 목록 (`data/emotes.ts`, 새 파일)

```ts
export type EmoteId = "clap" | "fire" | "love" | "wow" | "laugh" | "thumbs" | "think" | "sweat";
export type Emote = { id: EmoteId; char: string; label: string; mood: "hype" | "good" | "meh" };
export const EMOTES: readonly Emote[];   // 버튼 표시 순서
export function findEmote(id: string): Emote | undefined;
```

| id | char | label | mood |
|---|---|---|---|
| clap | 👏 | 박수 | hype |
| fire | 🔥 | 불타요 | hype |
| love | 😍 | 반했어 | hype |
| wow | 😮 | 오! | good |
| laugh | 🤣 | 웃겨 | good |
| thumbs | 👍 | 좋아 | good |
| think | 🤔 | 음… | meh |
| sweat | 😅 | 아이고 | meh |

## 2. 반응 계획 로직 (`lib/game/reactions.ts`, 새 파일, 순수 함수)

가상 상대의 반응을 **참가자 화면 1개 단위로 미리 계획**한다. 컴포넌트는 계획표를 받아 시간에 맞춰 띄우기만 한다.

### 타입

```ts
export type ReactionEvent = {
  atMs: number;              // 참가자 화면이 나타난 시점부터 ms
  senderId: ParticipantId;
  emoteId: EmoteId;
};

export type JudgeRevealCue = { atMs: number; score: number };  // 팻말 공개 시점(화면의 무작위 지연)과 그 score(0~100)

export type BotStyle = "spammer" | "chatty" | "calm" | "quiet";
```

### `assignBotStyles(participants, random?): Record<ParticipantId, BotStyle>`

- 게임마다(컴포넌트가 처음 마운트될 때) 한 번 정한다. `isPlayer`인 참가자는 결과에서 뺀다.
- 7명 중 `spammer` 정확히 1~2명, `quiet` 1명, 나머지는 `chatty`/`calm` 무작위. 같은 게임 안에서는 고정(참가자 화면이 바뀌어도 성격이 유지되어야 "그 사람"처럼 보인다).

### `planBotReactions(input, random?): ReactionEvent[]`

```ts
input = {
  participants: Participant[];
  styles: Record<ParticipantId, BotStyle>;
  subjectId: ParticipantId;          // 지금 심사 연출 중인 참가자
  cues: JudgeRevealCue[];            // 5개
}
```

반환값은 `atMs` 오름차순. 규칙:

1. **등장 반응.** 화면 등장 후 300~1200ms 사이에 0~2명이 `wow`/`thumbs` 1회. 대상이 봇 자신이면 그 봇은 반드시 자기 응원 연타(아래 3번)를 한다.
2. **팻말 반응.** 각 cue마다 봇별로 성격에 따른 확률로 반응한다(spammer 0.9, chatty 0.6, calm 0.35, quiet 0.1). 반응 시작은 `cue.atMs + 200~900ms`(사람 반응 속도). 이모티콘은 score로 고른다: score ≥ 80 → hype 중 하나, 50~79 → good 중 하나, < 50 → meh 중 하나(가끔 15% 확률로 반대 분위기 `laugh` — 장난치는 유저).
3. **연타(burst).** 반응 1회는 같은 이모티콘을 여러 번 보내는 묶음이다. 횟수: spammer 4~10, chatty 1~4, calm 1~2, quiet 1. 연타 간격은 70~180ms 사이에서 **한 번 한 번 따로** 뽑는다(일정한 간격은 기계처럼 보인다). spammer는 30% 확률로 연타 중간에 다른 hype 이모티콘으로 바꿔 끝까지 친다.
4. **몰아치기(bandwagon).** 한 cue에서 같은 이모티콘을 3명 이상이 쓰면, 반응 안 한 봇 중 1~2명이 300~800ms 뒤에 같은 이모티콘으로 따라 친다.
5. **최고점 폭발.** 5개 cue 중 score가 가장 높은 cue의 score가 90 이상이면, 그 cue에는 quiet를 뺀 모든 봇이 반응한다.
6. **마무리.** 마지막 cue + 600~1400ms에 chatty/spammer 중 1~3명이 `clap` 연타(대상의 이번 라운드 총점과 무관한 박수 — 예의상 박수).
7. **상한.** 한 참가자 화면에서 이벤트 합계 최대 `MAX_EVENTS_PER_SUBJECT = 80`. 넘으면 늦은 이벤트부터 버린다. 모든 `atMs`는 `마지막 cue.atMs + 2500` 이하로 자른다(다음 참가자로 넘어가면 어차피 정리된다).
8. 대상 참가자 본인이 봇일 때는 자기 팻말에 meh 이모티콘을 쓰지 않는다(아쉬우면 `sweat` 대신 `laugh`).

### `planEchoReactions(input, random?): ReactionEvent[]`

플레이어가 이모티콘을 누를 때마다 호출한다. `input = { participants, styles, emoteId, atMs, recentPlayerCount }`.

- `recentPlayerCount`는 최근 1.5초 안에 플레이어가 보낸 수. 3 이상이면(플레이어가 연타 중이면) chatty/spammer 중 1명이 400~1000ms 뒤 같은 이모티콘으로 2~5연타 따라 친다. 같은 봇이 2초 안에 다시 따라 치지 않도록, 직전 따라 치기 시각을 `input.lastEchoAtByBot`(선택)로 받아 거른다.
- 그 밖에는 25% 확률로 봇 1명이 1회 따라 친다.

### `comboCount(events, senderId, emoteId, nowMs, windowMs = 600): number`

한 사람이 같은 이모티콘을 `windowMs` 이내 간격으로 연속 보낸 개수(현재 이벤트 포함). 다른 사람의 이벤트는 건너뛴다. 같은 사람의 이모티콘이 바뀌거나 전송 간격이 `windowMs`를 넘으면 콤보가 끊긴다. 화면의 "×N" 표시에 쓴다.

## 3. 컴포넌트 (`app/game/_components/EmoteReactions.tsx`, 새 파일, `"use client"`)

심사 연출 화면이 아래처럼 쓴다. 화면 담당자가 나중에 `reveal` 단계 컴포넌트에 끼워 넣는다.

```tsx
<EmoteReactions
  participants={state.participants}
  subjectId={currentParticipantId}       // 바뀌면 진행 중 반응을 모두 정리하고 새로 계획
  cues={judgeCues}                       // 화면이 정한 5명의 공개 지연(ms)과 score
  startedAt={subjectShownAt}             // performance.now() 기준 참가자 화면 등장 시각
/>
```

- **봇 성격:** `assignBotStyles`는 `useState` 초기값으로 한 번만 만든다. `participants` 참조가 바뀌어도 participantId 집합이 같으면 다시 만들지 않는다.
- **봇 반응:** `subjectId`·`cues`가 바뀔 때 `planBotReactions`로 계획하고, 각 이벤트를 `startedAt + atMs` 시점에 띄운다. 타이머는 `setTimeout` 하나를 다음 이벤트까지 재예약하는 방식이나 이벤트별 타이머 중 편한 쪽. **subject가 바뀌거나 언마운트되면 모든 타이머·rAF를 정리한다**(CLAUDE.md 연출 규칙 7). StrictMode에서 effect가 두 번 실행되어도 이벤트가 두 번 뜨지 않아야 한다(정리 함수에서 확실히 취소).
- **관객석:** 화면 아래쪽에 참가자 8명의 작은 아바타 줄(`avatar.emoji`, `avatar.color`, 이름)을 p1→p8 순서로 둔다. 플레이어는 "나"로 표시한다. 지금 심사 대상 자리는 강조 표시.
- **말풍선:** 이벤트가 오면 보낸 사람 아바타 위에서 이모티콘이 떠올라(위로 60~120px, 좌우로 ±20px 흔들림, 약 1.2초) 사라진다. 연타는 이모티콘이 여러 개 겹쳐 솟는다. 같은 사람이 같은 이모티콘으로 콤보 3 이상이면 아바타 옆에 "×N" 배지를 띄우고 갱신한다(마지막 이벤트 0.8초 뒤 사라짐).
- **화면에 동시에 떠 있는 말풍선 최대 40개.** 넘으면 가장 오래된 것부터 지운다.
- **플레이어 이모티콘 바:** 관객석 아래에 `EMOTES` 8개 버튼(char + 작은 label, `aria-label`=label). 누르면 즉시 p1 자리에서 떠오르고 `planEchoReactions` 결과를 예약한다. 연타 가능. 단 플레이어 자신의 전송 간격이 80ms 미만이면 무시한다(키 반복·더블 탭 폭주 방지).
- **`prefers-reduced-motion`:** 떠오르는 움직임 없이 아바타 위에 0.8초 표시 후 사라진다. 반응 타이밍은 그대로.
- 점수 카운터·팻말과 겹치지 않도록 이 컴포넌트는 자기 영역(관객석 + 버튼 바) 안에만 그린다. 말풍선은 관객석 위로 넘쳐 보여도 되지만 `pointer-events: none`.
- 반응 데이터는 저장하지 않는다.

## 4. 개발용 미리보기 (`app/dev/emotes/page.tsx`, 새 파일)

- `/game`이 아직 없으므로 이 컴포넌트를 혼자 확인하는 페이지. `process.env.NODE_ENV === "production"`이면 `notFound()`.
- `createGame()`으로 가짜 참가자 8명을 만들고, 가짜 cue 5개(0.5~3초 무작위 지연, score 20~100 무작위)를 생성해 `EmoteReactions`를 보여 준다. 위쪽에 "대상: pN" 표시와 cue 공개 시점에 맞춰 바뀌는 간단한 점수 숫자 5개(실제 팻말 디자인 아님), "다음 참가자" 버튼(p1→p8 순환, 새 cue 생성), "최고점 테스트" 버튼(한 cue를 95점으로) 정도만 둔다.

## 5. 테스트 (`lib/game/reactions.test.ts`, `data/emotes.test.ts`)

`random`을 고정한 결정적 테스트(시드 있는 간단한 LCG 헬퍼를 테스트 파일 안에 둔다):

- EMOTES id·char 중복 없음, 8개, mood 분포(hype 3, good 3, meh 2).
- `assignBotStyles`: 플레이어 제외 7명, spammer 1~2명, quiet 정확히 1명, 여러 시드에서 성립.
- `planBotReactions`: `atMs` 오름차순, 모든 senderId가 봇(플레이어 아님), 모든 emoteId 등록됨, 이벤트 수 ≤ 80, 모든 `atMs` ≤ 마지막 cue + 2500, cue 반응은 cue.atMs + 200 이후에만 시작.
- spammer는 최소 한 번 4연타 이상, 연타 간격이 70~180ms이고 간격이 모두 같지는 않음.
- score 90 이상 cue가 있으면 quiet 아닌 봇 6명(또는 그 이하인 봇 수 전원)이 그 cue 뒤에 반응.
- 대상이 봇이면 그 봇이 meh 이모티콘을 보내지 않음.
- `planEchoReactions`: `recentPlayerCount >= 3`이면 반드시 봇 1명이 2~5연타, 플레이어 senderId 없음, `lastEchoAtByBot` 2초 이내 봇 제외.
- `comboCount`: 다른 사람의 이벤트는 건너뜀. 같은 사람이 다른 이모티콘을 보내거나 전송 간격이 600ms를 넘으면 끊김.

## 6. 문서

- `README.md` "진행 상황"에 "이모티콘 반응: 컴포넌트·로직·`/dev/emotes` 미리보기 완료, `/game` 심사 연출에 연결 필요" 한 줄, 프로젝트 구조에 새 파일 3개 추가.
- CLAUDE.md "5-1. 이모티콘 반응"에 연결 방법이 이미 적혀 있다. 구현하면서 props나 파일 경로가 바뀌면 그 절도 맞춰 고친다.

## 완료 기준

- `npm test` 전부 통과, `npm run lint` 통과, `npx tsc --noEmit` 통과.
- `npm run build`는 시도하고 결과(샌드박스 `spawn EPERM` 포함)를 그대로 보고한다.
- 변경 파일 목록과, 테스트로 확인한 것 / 브라우저로 확인하지 못한 것을 구분해 보고한다.
