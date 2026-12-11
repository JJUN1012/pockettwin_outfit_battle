# REVIEW: 긴 주제 흐름 표시 (PLAN.md) 2차 검토

1차 수정으로 처음·끝 글자가 마스크에 덮이는 문제는 해결됐다(375px에서 끝 위치의 "견"이 또렷함). 고칠 점이 하나 남았다.

## 1. 넘칠 때 뷰포트가 "Theme" 라벨을 덮는다

- 측정값(375px, 끝 위치): 라벨 오른쪽 141.08px, 뷰포트 왼쪽 137.47px. `margin-left: -10px`이 칩 `gap`(0.4rem ≈ 6.4px)보다 커서 뷰포트가 라벨 위로 약 3.6px 올라간다. 끝 위치에서 흐려지는 글자가 라벨 글자에 바로 붙어 보인다.
- 수정: `app/globals.css`의 `--marquee-fade-left`를 칩 간격과 같은 `0.4rem`으로 바꾼다. 그러면 뷰포트 왼쪽이 라벨 오른쪽과 정확히 맞고, 시작 위치의 글자 자리도 지금과 같다. `--marquee-fade-right`(14px)와 나머지 동작은 그대로다.
- `theme-title-marquee.tsx`의 측정은 `getComputedStyle`로 실제 패딩·여백을 읽으므로 바꿀 필요가 없다. 바꿔야 하면 그 이유를 남긴다.

## 확인 방법

- `npx vitest run --pool=threads`, `npx tsc --noEmit`, `npm run lint` 통과. 브라우저를 쓰지 않고, `public/` 아래에 파일을 만들지 않는다.
- 커밋하지 않는다.
