# REVIEW: 커튼 소리 길이 표기 바로잡기

`public/sounds/02_Stage/01_curtain_close.mp3`가 다시 바뀌었다. 지금 파일은 **1.0초**이고, 끝의 부딪히는 저음은 파일 안에서 이미 지워져 있다(뒤쪽은 무음). 직전 작업에서 적은 0.68초가 맞지 않으므로 바로잡는다. 파일은 건드리지 않는다.

1. `lib/sound/manifest.ts`: `curtainClose`의 길이를 `0.68`에서 `1`로 되돌린다.
2. `docs/decisions.md` "사운드" 절: "커튼이 내려올 때는 끝의 부딪히는 소리를 잘라 낸 0.68초 파일을 재생한다." → "커튼이 내려오는 소리는 끝의 부딪히는 저음을 지운 파일을 쓴다."로 바꾼다.

다른 파일과 gain(`PICK_SFX_DB` 포함)은 바꾸지 않는다. `npm test`, `npm run lint`, `npx tsc --noEmit`를 통과시키고 바꾼 파일을 짧게 요약한다.
