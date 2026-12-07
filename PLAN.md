# PLAN: 주제 공개 화면의 "Round N · Theme" 라벨을 주제 카드 안으로 옮기기

## 바꿀 파일

**`app/game/_components/theme-phase.tsx`**의 `<section>` 안만 고친다.

1. 카드 바깥(카드 위)에 있는 `<p className="ui-label text-gold">Round {round} · Theme</p>`를 카드 `<div>` 안으로 옮긴다. 위치는 대각선 밝은 면 `<div>` 다음, 주제 제목 `<h1>` 바로 위.
2. 카드 안에서 다른 요소처럼 대각선 면 위에 보이도록 `relative`를 붙인다: `className="relative ui-label text-gold"`.
3. 라벨과 제목 사이 간격: `<h1>`에 `mt-3`을 준다.
4. 라벨이 카드 안으로 들어왔으니 카드 `<div>`의 `mt-6`을 지운다(섹션 안 첫 요소가 카드가 된다). 카드 안쪽 여백 `px-6 py-8`은 그대로 둔다.

## 하지 않을 것

- 커튼, 타이밍, 아래 진행 막대, 위쪽 `RoundProgress`, 제목 글자 크기와 페이드 인은 바꾸지 않는다.

## 확인

- `npm run lint`, `npx tsc --noEmit`, `npm test`가 통과해야 한다.
