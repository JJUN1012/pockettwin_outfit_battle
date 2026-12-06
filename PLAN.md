# PLAN: 전체 BGM 음량 1.5배

## 배경

사용자 요청: 모든 BGM을 1.5배 크게 한다. 효과음은 바꾸지 않는다.

모든 BGM은 음악 버스(`lib/sound/engine.ts`의 `music` GainNode)를 지나고, 그 음량은 `lib/sound/manifest.ts`의 `MUSIC_BUS_GAIN`(지금 0.35)이다. 곡별 `gain`은 모두 1이다. 그래서 버스 음량 하나만 1.5배로 올린다.

## 바꿀 내용

1. `lib/sound/manifest.ts`: `export const MUSIC_BUS_GAIN = 0.35;` →
   ```ts
   /** BGM 버스 음량. 0.35에서 1.5배로 올렸다(2026-12-07, 약 +3.5dB). */
   export const MUSIC_BUS_GAIN = 0.35 * 1.5;
   ```
   곡별 `music()` gain, 효과음, `SFX_BUS_GAIN`, 사운드 파일은 바꾸지 않는다.
2. `docs/decisions.md` 사운드 절(코디 고르기 효과음 10dB 줄인 줄 바로 아래)에 한 줄 추가:
   `- BGM이 작게 들려 음악 버스 음량을 1.5배(0.35 → 0.525, 약 +3.5dB)로 올렸다(\`MUSIC_BUS_GAIN\`, 2026-12-07). 효과음 음량은 그대로다.`

## 확인

`npm run lint`, `npx tsc --noEmit`, `npm test`를 실행한다. `MUSIC_BUS_GAIN` 값을 직접 검사하는 테스트가 있으면 새 값에 맞춘다. 커밋하지 않는다.
