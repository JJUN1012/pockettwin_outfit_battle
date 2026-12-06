# PLAN: 게임 사운드(BGM·효과음) 연결과 음소거 버튼

## 배경

팀이 만든 사운드 파일을 화면 단계와 연출 타이밍에 맞춰 재생한다. 원본 WAV(46개, 106.8MB)는 웹에 그대로 쓰기에 너무 커서, **사전 작업에서 MP3로 바꿔 `public/sounds/`에 둔다**(Codex 실행 전에 Claude가 처리. 아래 "0. 사전 작업" 참고). Codex는 MP3가 이미 있는 상태에서 시작한다.

**먼저 읽을 것:** `docs/sound-assets.csv`(파일별 용도·길이·재생 방식), CLAUDE.md "화면 구현 가이드", `app/layout.tsx`, `app/page.tsx`, `app/start-button.tsx`, `app/game/_components/` 중 `screen.tsx`, `stage-curtain.tsx`, `matching-phase.tsx`, `theme-phase.tsx`, `pick-phase.tsx`, `judging-phase.tsx`, `reveal-phase.tsx`, `participant-reveal.tsx`, `standings-phase.tsx`, `podium-phase.tsx`, `cancel-notice.tsx`, `use-count-up.ts`, `lib/game/transitions.ts`, `lib/game/reveal.ts`. Next.js 16 API는 `AGENTS.md` 안내대로 `node_modules/next/dist/docs/`를 확인한다.

**원칙**

- 사운드는 연출 전용이다. 점수·순위·`GameState`·sessionStorage·`/api/judge`·`lib/judge/*`에 영향이 없다.
- **소리가 없어도 게임은 똑같이 진행된다.** 파일 로드·디코드 실패, AudioContext 생성 실패, 자동 재생 차단 등 어떤 경우에도 예외를 던지거나 화면 진행을 막지 않는다(개발 모드에서만 `console.warn`).
- 기존 화면 전환 시간·타이머·연출 동작은 바꾸지 않는다. 사운드를 위해 화면 진행을 기다리게 하지 않는다.
- 새 npm 패키지를 추가하지 않는다. Web Audio API를 직접 쓴다. lint를 끄는 주석을 쓰지 않는다.
- **StrictMode 중복 방지:** 클릭·타이머 콜백에서 나는 소리는 그 콜백 안에서 재생한다. 화면 진입 시점의 소리는 effect 안에서 `setTimeout`(0ms 포함)으로 예약하고 cleanup에서 취소한다(개발 모드 이중 마운트에서 한 번만 나게). effect 본문에서 동기적으로 효과음을 재생하지 않는다.
- **동작 줄이기(`prefers-reduced-motion`):** 움직임에 붙은 소리(커튼, 화면 밀림, 카메라 이동, 카운터 상승)는 재생하지 않는다. 음악·UI·점수 공개·팡파르는 그대로 재생한다.

## 0. 사전 작업 (Codex 실행 전 Claude가 수행, Codex는 하지 않는다)

1. 원본 WAV 폴더 구조를 그대로 `sound-src/`(저장소 루트)로 옮기고 `.gitignore`에 `sound-src/`를 추가한다. 원본은 지우지 않는다.
2. `public/sounds/asset_index.csv` → `docs/sound-assets.csv`로 옮긴다.
3. ffmpeg로 MP3 변환, 출력은 `public/sounds/<원래 폴더>/<원래 이름>.mp3`. BGM은 `-c:a libmp3lame -b:a 160k`, 효과음은 `-b:a 128k`(48kHz 유지, 끊김 없는 반복용 LAME 헤더는 기본값으로 기록됨).
4. 아래 7개는 **변환하지 않는다**(같은 파일 2개, 완전 무음 5개):
   - 같은 파일: `01_BGM/02_matching.wav`(= `01_lobby`), `01_BGM/06_judges.wav`(= `05_catwalk`)
   - 무음: `02_Stage/07_heels`, `02_Stage/08_camera_flash`, `02_Stage/09_pose_audience`, `04_UI/07_player_join`, `05_Awards/04_applause`
5. 결과: MP3 39개, 약 8MB 예상.

## 1. 사운드 목록 (`lib/sound/manifest.ts`, 새 파일, 순수 모듈)

DOM·브라우저 API를 쓰지 않는다(테스트 가능).

```ts
export type MusicId = "lobby" | "dressing" | "backstage" | "show" | "standings" | "podium";
export type SfxId = "curtainClose" | "curtainTheme" | "curtainReveal" | "themeReveal" | "roundStart" | "slide"
  | "cameraPan" | "signLift" | "score" | "scoreHigh" | "scoreLow" | "counter" | "finalTally"
  | "gameStart" | "seatTap" | "equip" | "unavailable" | "shuffle" | "judgeConfirm" | "matchReady"
  | "countdown" | "home" | "rankRow" | "winner" | "podiumPlace" | "confetti" | "cancel" | "limit"
  | "emote1" | "emote2" | "emote3" | "emote4" | "combo";
export type SoundId = MusicId | SfxId;
export type SoundDef = { src: string; kind: "music" | "sfx"; loop: boolean; gain: number; durationSec: number };
export const SOUNDS: Record<SoundId, SoundDef>;
```

| id | src (`/sounds/...`) | loop | gain | 길이(초) |
|---|---|---|---|---|
| lobby | 01_BGM/01_lobby.mp3 | ✓ | 1 | 68.571438 |
| dressing | 01_BGM/03_dressing_room.mp3 | ✓ | 1 | 100 |
| backstage | 01_BGM/04_backstage.mp3 | ✓ | 1 | 43.636354 |
| show | 01_BGM/05_catwalk.mp3 | ✓ | 1 | 104 |
| standings | 01_BGM/07_standings.mp3 | ✗ | 1 | 12 |
| podium | 01_BGM/08_podium.mp3 | ✓ | 1 | 49.655167 |
| curtainClose | 02_Stage/01_curtain_close.mp3 | | 1 | 1.0 |
| curtainTheme | 02_Stage/02_curtain_theme.mp3 | | 1 | 1.15 |
| curtainReveal | 02_Stage/03_curtain_judging.mp3 | | 1 | 1.4 |
| themeReveal | 02_Stage/04_theme_reveal.mp3 | | 1 | 1.5 |
| roundStart | 02_Stage/05_round_start.mp3 | | 1 | 0.8 |
| slide | 02_Stage/06_dressing_slide.mp3 | | 1 | 0.38 |
| cameraPan | 02_Stage/10_camera_pan.mp3 | | 1 | 0.64 |
| signLift | 03_Scores/01_sign_lift.mp3 | | 3.0 | 0.3 |
| score | 03_Scores/02_score.mp3 | | 2.2 | 0.4 |
| scoreHigh | 03_Scores/03_high_score.mp3 | | 2.2 | 0.8 |
| scoreLow | 03_Scores/04_low_score.mp3 | | 2.2 | 0.6 |
| counter | 03_Scores/05_counter.mp3 | | 1.2 | 0.6 |
| finalTally | 03_Scores/06_final_tally.mp3 | | 1.5 | 1.0 |
| gameStart | 04_UI/01_game_start.mp3 | | 1 | 0.6 |
| seatTap | 04_UI/02_seat_tap.mp3 | | 1 | 0.15 |
| equip | 04_UI/03_equip.mp3 | | 1 | 0.35 |
| unavailable | 04_UI/04_unavailable.mp3 | | 0.8 | 0.2 |
| shuffle | 04_UI/05_shuffle.mp3 | | 1 | 1.0 |
| judgeConfirm | 04_UI/06_judge_confirm.mp3 | | 1 | 0.7 |
| matchReady | 04_UI/08_match_ready.mp3 | | 1 | 1.2 |
| countdown | 04_UI/09_countdown.mp3 | | 0.8 | 0.1 |
| home | 04_UI/10_home.mp3 | | 1 | 0.3 |
| rankRow | 05_Awards/01_rank_row.mp3 | | 0.6 | 0.3 |
| winner | 05_Awards/02_winner.mp3 | | 1.2 | 3.0 |
| podiumPlace | 05_Awards/03_podium_place.mp3 | | 1.2 | 1.5 |
| confetti | 05_Awards/05_confetti.mp3 | | 1 | 1.0 |
| cancel | 06_Reactions/01_cancel.mp3 | | 1 | 1.0 |
| limit | 06_Reactions/02_limit.mp3 | | 1 | 0.8 |
| emote1~4 | 06_Reactions/03_emoji_1.mp3 ~ 06_emoji_4.mp3 | | 1 | 0.1 |
| combo | 06_Reactions/07_combo.mp3 | | 1 | 0.6 |

같은 파일에 함께 둘 것:

- `MUSIC_BUS_GAIN = 0.35`, `SFX_BUS_GAIN = 1`(BGM이 점수 효과음을 덮지 않게). gain 값은 나중에 귀로 조정하므로 이 파일 한 곳에만 둔다.
- `HIGH_SCORE_MIN = 85`, `LOW_SCORE_MAX = 40`, `scoreSoundId(score: number): "scoreHigh" | "score" | "scoreLow"`(85 이상 high, 40 이하 low, 그 사이 score).
- `SCORE_DING_OFFSET_MS = 120`(팻말 소리 뒤 점수 소리까지 간격), `MUSIC_FADE_MS = 600`, `PODIUM_MUSIC_DELAY_MS = 4100`(1위 팡파르가 끝난 뒤 시상대 BGM 시작).
- `SOUND_PREF_KEY = "pockettwin-sound"`, `parseSoundPref(value: string | null): boolean`(음소거면 true. `"off"`만 음소거, 나머지는 켜짐).
- 이모티콘 소리(emote1~4, combo)는 목록에만 넣는다. 이모티콘 반응 화면은 아직 없으므로(`docs/plans/emote-reactions.md`) 이번에 재생 위치를 연결하지 않는다.

## 2. 재생 엔진 (`lib/sound/engine.ts`, 새 파일, 브라우저 전용)

모듈 단일 인스턴스. `typeof window === "undefined"`이면 모든 함수가 아무것도 하지 않는다(서버 렌더링 안전). 어떤 함수도 예외를 밖으로 던지지 않는다.

```ts
export function unlockAudio(): void;                       // 첫 사용자 동작에서 호출
export function playSfx(id: SfxId): void;
export function setMusic(id: MusicId | null): void;        // 같은 id가 이미 재생 중이면 아무것도 하지 않는다(처음부터 다시 틀지 않는다)
export function preload(ids: readonly SoundId[]): void;
export function setMuted(muted: boolean): void;            // localStorage에 저장
export function subscribeMuted(onChange: () => void): () => void;
export function getMuted(): boolean;                       // localStorage 값(파싱은 parseSoundPref)
```

- **AudioContext**는 `unlockAudio()`에서 처음 만들고(`latencyHint: "interactive"`), suspended면 `resume()`한다. 그 전에는 소리를 내지 않는다. 연결: source → (소리별 gain) → 음악 버스 또는 효과음 버스 → 마스터 gain → destination.
- **잠금 해제 전 음악:** `setMusic`은 원하는 곡만 기억했다가, 잠금 해제되면 그 곡을 튼다. 효과음은 잠금 해제 전이면 버린다.
- **로드:** `fetch(src)` → `arrayBuffer` → `decodeAudioData`. id별 Promise를 캐시하고, 실패하면 null로 캐시해 다시 요청하지 않는다. 잠금 해제 때 효과음 전부를 미리 받는다(합계 1MB 안쪽). 음악은 필요할 때 받는다.
- **효과음:** 버퍼가 아직 없으면 로드만 시작하고 이번 재생은 건너뛴다. 매번 새 `AudioBufferSourceNode`를 만들어 겹쳐 재생할 수 있다.
- **음악:** 바꿀 때 현재 곡은 `MUSIC_FADE_MS` 동안 gain을 0으로 내린 뒤 정지하고, 새 곡은 로드가 끝났을 때 원하는 곡이 아직 그 곡일 때만 0에서 페이드인한다(로드 도중 다른 곡으로 바뀌었으면 틀지 않는다). `setMusic(null)`은 페이드아웃만 한다. loop 곡은 `source.loop = true`. 디코드한 버퍼가 목록의 `durationSec`보다 5ms 넘게 길면 `loopStart = 0`, `loopEnd = durationSec`으로 둔다(인코더가 붙인 끝 여백을 반복에서 뺀다). `standings`처럼 loop가 아닌 곡은 끝나면 그대로 멈추고, 현재 곡 상태를 비운다.
- **음소거:** 마스터 gain을 50ms 동안 0으로 내린다. 음악은 계속 흘러 위치가 유지된다. 음소거 중에는 효과음을 만들지 않는다. 해제하면 원래 gain으로 되돌린다.
- **탭 숨김:** `visibilitychange`로 숨겨지면 `ctx.suspend()`, 다시 보이면 잠금 해제된 상태에서만 `resume()`.

## 3. React 연결 (`app/game/_components/sound.tsx`, 새 파일, `"use client"`)

- `useMusic(id: MusicId | null)`: effect에서 `setMusic(id)`를 부른다. cleanup에서 음악을 끄지 않는다(다음 단계가 자기 곡을 정한다).
- `usePreloadSounds(ids)`: effect에서 `preload(ids)`를 부른다. 다음 단계 곡을 미리 받는 데 쓴다.
- `SoundUnlocker`: `document`에 `pointerdown`·`keydown` 리스너(capture)를 달아 처음 한 번 `unlockAudio()`를 부르고 리스너를 뗀다. 아무것도 그리지 않는다.
- `SoundToggle({ tone, className })`: `useSyncExternalStore(subscribeMuted, getMuted, () => false)`로 상태를 읽고, 누르면 `unlockAudio()` 후 `setMuted(!muted)`. 직접 그린 스피커 SVG 아이콘(켜짐: 음파 두 줄, 꺼짐: X 표시), 지름 약 36px 둥근 버튼, `aria-label`은 켜짐일 때 "소리 끄기", 꺼짐일 때 "소리 켜기". tone은 `"light" | "dark"`(기존 `Tone`)로 배경색만 바꾼다.

## 4. 배치

- `app/layout.tsx`: `.phone-frame` 안에 `<SoundUnlocker />`를 둔다(레이아웃은 서버 컴포넌트로 유지하고 클라이언트 컴포넌트만 넣는다).
- **음소거 버튼 자리:** `Screen`이 그린다.
  - `top`이 있으면 header 안을 `flex items-start gap-2`로 감싸 `top`은 `min-w-0 flex-1`, 오른쪽 끝에 `SoundToggle`을 둔다.
  - `top`이 없으면 화면 틀 오른쪽 위에 `absolute`로 둔다(`curtain` 화면은 장식 천 위, z는 장식 천 z-40보다 위, StageCurtain z-50보다 아래).
  - `JudgingPhase`는 `Screen`을 쓰지 않으므로 `StageCurtain` children 바깥, 커튼보다 위(z-[60])에 오른쪽 위 `fixed` 버튼을 직접 둔다(심사가 수십 초 걸리는 동안 끌 수 있게).
  - 버튼이 기존 글자·버튼을 가리지 않는지 각 화면에서 확인한다. 특히 `/` 위쪽의 "8 players | 3 rounds" 칩, `ThemeHud`, 심사 연출 HUD의 참가자 줄.

## 5. 화면별 재생

시간 값은 기존 `lib/game/transitions.ts`·`lib/game/reveal.ts` 상수를 쓴다. "동작 줄이기 제외"는 reduced motion이면 재생하지 않는다는 뜻이다.

| 화면 | 시점 | 소리 |
|---|---|---|
| `/` | 화면 진입 | `useMusic("lobby")`(새 client 컴포넌트 `LobbyMusic`을 `app/page.tsx`에 넣는다) |
| `/` | "게임 시작" 클릭 | `unlockAudio()` 후 `gameStart`(시작에 실패해 저장소 안내가 뜨면 소리 없음) |
| 매칭 | 진입 | `useMusic("lobby")`(이어서 재생, 다시 틀지 않음), `usePreloadSounds(["dressing"])` |
| 매칭 | 8자리 다 참(`done`) | `matchReady` |
| 공통 | `StageCurtain`이 실제로 움직이기 시작할 때 | `StageCurtain`에 `sound?: SfxId` prop을 추가하고 커튼 요소의 `onAnimationStart`(target === currentTarget)에서 재생. 동작 줄이기 제외. drop은 `curtainClose`(매칭·심사 시작·순위 화면), 주제 화면 rise는 `curtainTheme`, 심사 연출 rise는 `curtainReveal` |
| 주제 공개 | 진입 | `useMusic(null)`(직전 곡을 페이드아웃), 진입 직후 `roundStart` |
| 주제 공개 | 주제 제목이 나타나는 시점(`curtainOpenMs - 200`, 동작 줄이기면 0) | `themeReveal` |
| 주제 공개 | 커튼이 다 열림(`opened`) | `setMusic("dressing")` |
| 주제 공개 | 오른쪽으로 밀려 나가기 시작(`leaving`) | `slide`(동작 줄이기 제외) |
| 코디 고르기 | 진입 | `useMusic("dressing")`(이어서), `usePreloadSounds(["backstage", "show"])` |
| 코디 고르기 | 자리 누름 | `seatTap` |
| 코디 고르기 | 코디 넣기(`choose`) | `equip` |
| 코디 고르기 | 다른 자리가 쓴 코디 누름 | `unavailable`. 지금은 `disabled`라 클릭 이벤트가 오지 않는다. `takenByOther`일 때(제출 중이 아닐 때) `disabled` 대신 `aria-disabled="true"`로 두고, 클릭하면 소리만 내고 아무것도 바꾸지 않는다. 겉모습(흐림, `cursor-not-allowed`)은 그대로 둔다. 제출 중에는 지금처럼 `disabled` |
| 코디 고르기 | "빈자리 무작위 채우기" | `shuffle` |
| 코디 고르기 | "심사 시작" 클릭(`submit`이 실제로 진행될 때) | `judgeConfirm` |
| 심사 로딩 | 진입 | `useMusic("backstage")` |
| 심사 연출 | 진입 | `useMusic("backstage")` 유지. 첫 참가자 워킹 시작 시점(`STAGE_CURTAIN_OPEN_MS`, 동작 줄이기면 0)에 `setMusic("show")`. 8명 내내 같은 곡을 이어서 튼다 |
| 심사 연출 | 런웨이 → 심사석 이동(타이머와 "워킹 건너뛰기" 둘 다), 심사석 → 런웨이 되돌아오기 | `cameraPan`(상태를 바꾸는 콜백 안에서, 동작 줄이기 제외). "워킹 건너뛰기" 클릭은 `seatTap`도 함께 |
| 심사 연출 | 심사위원 팻말 공개(기존 공개 타이머 콜백 안) | 즉시 `signLift`, 동작 줄이기가 아니면 `counter`. `SCORE_DING_OFFSET_MS` 뒤 `scoreSoundId(score)`(이 타이머도 기존 timers 배열에 넣어 cleanup에서 정리) |
| 심사 연출 | 5명 공개 후 카운터 멈춤(`done`) | `finalTally`(참가자당 한 번, ref로 막는다) |
| 현재 순위 | 진입 | `useMusic("standings")`(반복 없음), `usePreloadSounds(["dressing"])` |
| 현재 순위 | 진입 후 행마다 `index * 50ms` | `rankRow`(8번, 기존 행 등장 지연과 같게) |
| 현재 순위 | 남은 시간 3·2·1초(진입 후 7000·8000·9000ms) | `countdown`. 기존 effect 안 타이머로 예약하고 cleanup에서 정리 |
| 시상대 | 진입 | `useMusic(null)`, `usePreloadSounds(["podium"])` |
| 시상대 | 3위 단 아바타 등장(0.3초), 2위(0.7초) | `podiumPlace` 각각(그 단이 비어 있으면 생략) |
| 시상대 | 1위 등장(1.1초) | `winner` + `confetti` |
| 시상대 | 진입 후 `PODIUM_MUSIC_DELAY_MS` | `setMusic("podium")` |
| 시상대 | "처음으로" | `home`(그 뒤 `/`에서 lobby가 이어 받는다) |
| 게임 취소 | 진입 | `useMusic(null)`, `cancel`(kind가 `rate_limited`면 `limit`) |
| 게임 취소 | "처음으로" | `home` |

시상대 등장 시점(0.3·0.7·1.1초)은 `podium-phase.tsx`의 `STEPS` delay + 0.3초다. 값을 따로 적지 말고 `STEPS`에서 계산한다.

## 6. 테스트 (`lib/sound/manifest.test.ts`, 새 파일)

- `SOUNDS`의 모든 `src`가 `/sounds/`로 시작하는 `.mp3`이고 `public` 아래 실제 파일이 있다(`node:fs`).
- 변환하지 않은 7개 파일 이름(`02_matching`, `06_judges`, `07_heels`, `08_camera_flash`, `09_pose_audience`, `07_player_join`, `04_applause`)을 가리키는 항목이 없다.
- `kind: "music"`은 `MusicId`의 6개뿐이고 `standings`만 loop가 아니다. 모든 gain·durationSec가 양수다.
- `scoreSoundId` 경계: 40 → scoreLow, 41 → score, 84 → score, 85 → scoreHigh, 0과 100.
- `parseSoundPref`: `null`, `"on"`, 이상한 값 → false(켜짐), `"off"` → true.

엔진(`engine.ts`)은 브라우저 API에 의존하므로 단위 테스트 대상에서 뺀다. 단, 판단 로직(같은 곡이면 유지, 로드 도중 곡이 바뀌면 틀지 않음, 루프 끝 계산)을 순수 함수로 떼어 `manifest.ts` 또는 `lib/sound/music.ts`에 두고 테스트한다.

## 7. 문서

`docs/decisions.md`에 "사운드" 절을 짧게 추가한다. 내용은 소리 없이도 진행된다는 원칙, 첫 터치에서 잠금 해제, 음소거 저장(localStorage `pockettwin-sound`), 화면별 BGM(lobby → 매칭 이어서, 주제 공개 때 dressing 시작 → 고르기 이어서, backstage, 심사 연출 전체 show 한 곡, standings 1회, 시상대 팡파르 뒤 podium), 동작 줄이기에서 빼는 소리, 변환에서 뺀 7개와 그 이유다.

## 바꾸지 않는 것

`/api/judge`, `lib/judge/*`, `GameState`·sessionStorage 형식, 점수·순위 계산, 화면 전환 시간과 타이머 값, 연출 그림, CLAUDE.md, `.codex/hooks.json`, `sound-src/`, `public/sounds/`의 MP3 파일.

## 확인

1. `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`가 모두 통과한다.
2. 작업 결과를 짧게 요약해 출력한다(바꾼 파일, 직접 확인하지 못한 것. 소리는 들을 수 없으므로 "귀로 확인하지 않음"을 분명히 적는다).
