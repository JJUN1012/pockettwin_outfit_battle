# PLAN: GitHub에서 코디 이미지를 한 번에 보는 갤러리 문서

## 요구 (사용자, 2026-12-11)

GitHub에서 OUTFIT 이미지(`public/outfits/`, 현재 82장)를 한 페이지에서 한꺼번에 검토하고 싶다.

## 설계

- 저장소에 마크다운 문서 `docs/outfits.md`를 둔다. GitHub는 저장소 안 마크다운의 상대 경로 이미지를 그대로 그려 주므로, 이 파일을 열면 전체 코디가 격자로 보인다.
- 코디는 계속 늘어나므로 손으로 쓰지 않고 기존 `npm run outfits` 파이프라인(`scripts/generate-outfits.mjs`)이 `data/outfits.generated.ts`와 함께 이 문서도 다시 만든다. `predev`·`prebuild`·`pretest`에서 이미 돌기 때문에 따로 명령을 늘리지 않는다.

### 1. `scripts/outfit-files.mjs`에 순수 함수 추가

```js
/** @param {{ outfitId: string, imageRef: string }[]} outfits */
export function renderOutfitGallery(outfits) { ... } // string 반환
```

출력 형식 (정확히 이 모양, 줄 끝은 `\n`):

```
<!-- 자동 생성 파일. 직접 고치지 말고 npm run outfits 로 다시 만든다. -->
# 코디 이미지 갤러리

`public/outfits/`의 코디 N장. 게임의 코디 고르기 화면과 같은 순서다. 이미지를 누르면 원본이 열린다.

<table>
<tr>
<td align="center"><a href="../public/outfits/outfit-01.png"><img src="../public/outfits/outfit-01.png" width="200" alt="outfit-01"></a><br><sub>outfit-01</sub></td>
... (한 줄에 4칸)
</tr>
<tr>
...
</tr>
</table>
```

- `N`은 `outfits.length`.
- 경로는 `../public/${imageRef}`. `imageRef`의 파일 이름은 HTML 속성에 들어가므로 `&`, `"`, `<`, `>`를 이스케이프한다(현재 파일명은 `outfit-NN.png`뿐이지만 방어). 공백 등은 `encodeURI`로 인코딩한다(이스케이프 전에 인코딩).
- 한 행에 4칸(`GALLERY_COLUMNS = 4`, 파일 안 상수). 마지막 행이 덜 차도 빈 `<td>`를 채우지 않는다.
- 코디가 0개면 `<table>` 대신 `코디 이미지가 없다.` 한 줄.

### 2. `scripts/generate-outfits.mjs`

- `data/outfits.generated.ts`를 쓰는 것과 같은 방식(내용이 같으면 쓰지 않음)으로 `docs/outfits.md`에 `renderOutfitGallery(outfits)` 결과를 쓴다.
- 그 밖의 동작(이름 바꾸기, 오류 처리, 로그)은 바꾸지 않는다.

### 3. 테스트 `scripts/outfit-files.test.ts`

- 5개 코디 → 행 2개(4칸 + 1칸), 개수 문구 `코디 5장`, 경로 `../public/outfits/outfit-01.png` 확인.
- 0개 → `코디 이미지가 없다.` 포함, `<table>` 없음.
- 파일명에 `&`·공백이 있으면 이스케이프·인코딩된다.

### 4. 생성물

- `npm run outfits`를 실행해 `docs/outfits.md`를 만든다(82장).

## 범위 제한

- 이 작업에서 고칠 파일: `scripts/outfit-files.mjs`, `scripts/generate-outfits.mjs`, `scripts/outfit-files.test.ts`, 새 파일 `docs/outfits.md`. 다른 파일은 건드리지 않는다. 작업 트리에 이미 있는 커튼 관련 미커밋 변경(`app/`, `lib/game/`, `PLAN.md` 등)은 그대로 둔다.
- 커밋하지 않는다.

## 확인

- `npx vitest run scripts/outfit-files.test.ts` 통과.
- `npm run lint` 오류 없음(바꾼 파일 기준).
