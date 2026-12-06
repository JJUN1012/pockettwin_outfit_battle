# PLAN: 코디 이미지 자동 등록 — 폴더에 있는 만큼 전부 코디로 인식

## 배경

지금은 `public/outfits/`에 이미지를 넣을 때마다 `data/outfits.ts`의 `OUTFITS`에 손으로 한 줄씩 추가해야 한다. 이미지를 넣기만 하면 그 수만큼 코디로 인식되게 한다.

`data/outfits.ts`는 화면(클라이언트)과 `lib/game`에서도 import하므로 `node:fs`로 폴더를 읽을 수 없다. 그래서 **스크립트가 폴더를 읽어 목록 파일을 생성**하고, `data/outfits.ts`는 그 생성 파일을 import한다. 개발 서버·빌드·테스트 전에 스크립트가 자동으로 돈다.

## 규칙

- 인식 대상: `public/outfits/` 바로 아래의 `.png`, `.jpg`, `.jpeg` 파일(대소문자 무시). 하위 폴더와 그 밖의 파일은 무시한다.
- 파일 이름 형식은 `outfit-NN.<확장자>`(NN은 숫자, 최소 두 자리)이고 outfitId는 확장자를 뺀 이름(`outfit-07`)이다.
- **형식에 안 맞는 이미지 파일**(예: `ChatGPT 이미지 ….png`, `asd.png`)은 스크립트가 자동으로 이름을 바꾼다: 수정 시각이 오래된 것부터(같으면 파일 이름 순), 지금 쓰인 가장 큰 번호 다음 번호부터 `outfit-NN`으로 붙인다. 확장자는 소문자로 바꾸되 png/jpg/jpeg 종류는 유지한다(`.JPEG` → `.jpeg`). 바꾼 내역을 콘솔에 `renamed: <이전> -> <새 이름>`으로 출력한다. 번호 자리 수는 2자리, 99를 넘으면 그 숫자 그대로(`outfit-100`).
- 같은 번호가 확장자만 달라 겹치면(`outfit-03.png`와 `outfit-03.jpg`) 오류로 종료한다(코드 1, 겹친 파일 이름 출력).
- 목록 순서는 번호 오름차순(숫자 비교. `outfit-9` < `outfit-10`).
- 등록 코디가 8개 미만이면 경고만 출력한다(오류 아님. 시작 버튼 비활성화는 기존 `lib/game/create.ts`가 처리한다).

## 바꿀 파일

1. **`scripts/outfit-files.mjs`** (새 파일, 순수 함수만)
   - `planOutfitFiles(entries)` : `entries`는 `{ name, mtimeMs }[]`. 반환 `{ renames: [{ from, to }], outfits: [{ outfitId, imageRef }], errors: string[] }`. 파일 시스템을 건드리지 않는다. 위 규칙을 모두 여기서 계산한다(`imageRef`는 `outfits/<최종 파일 이름>`).
   - `renderOutfitsModule(outfits)` : 생성 파일 내용 문자열을 반환한다.
2. **`scripts/generate-outfits.mjs`** (새 파일, 실행 스크립트)
   - `public/outfits/`를 읽어 `planOutfitFiles`에 넘기고, errors가 있으면 출력 후 `process.exit(1)`. renames를 실제로 적용(`fs.renameSync`, 대상 파일이 이미 있으면 덮어쓰지 말고 오류로 종료)한 뒤 `data/outfits.generated.ts`를 쓴다. 내용이 같으면 파일을 다시 쓰지 않는다(개발 서버가 불필요하게 다시 빌드하지 않도록).
   - 마지막에 `outfits: N registered`를 출력한다.
3. **`data/outfits.generated.ts`** (생성 파일, 저장소에 커밋한다)
   - 맨 위 주석: `// 자동 생성 파일. 직접 고치지 말고 npm run outfits 로 다시 만든다.`
   - `export const OUTFIT_FILES = [ { outfitId: "outfit-01", imageRef: "outfits/outfit-01.png" }, ... ] as const;`
   - eslint가 이 파일을 문제 삼으면 내용이 아니라 eslint 설정의 ignore에 이 파일을 추가하지 말고, 생성 형식을 lint를 통과하는 형태로 맞춘다.
4. **`data/outfits.ts`**
   - 손으로 쓴 `OUTFITS` 배열을 없애고 `OUTFIT_FILES`로 만든다.
   - 제목·아이템·임시 표시는 선택적으로 덧붙일 수 있게 `OUTFIT_DETAILS: Partial<Record<string, Pick<Outfit, "title" | "items" | "placeholder">>>`(빈 객체)를 두고 `OUTFITS = OUTFIT_FILES.map((f) => ({ ...f, ...OUTFIT_DETAILS[f.outfitId] }))`로 합친다. 주석으로 "이미지는 public/outfits/에 넣기만 하면 등록된다. 제목·아이템을 붙이려면 여기에 outfitId로 적는다."를 단다.
   - `Outfit` 타입, `findOutfit`, `outfitLabel`의 동작은 그대로다.
5. **`package.json` scripts**
   - `"outfits": "node scripts/generate-outfits.mjs"`
   - `"predev"`, `"prebuild"`, `"pretest"`를 모두 `"npm run outfits"`로 추가한다.
6. **테스트**
   - `scripts/outfit-files.test.ts`(새 파일): `planOutfitFiles` 단위 테스트 — 형식 맞는 파일만 있을 때 번호순 정렬(9 < 10), 형식 안 맞는 파일을 수정 시각 순으로 다음 번호에 붙이기, 확장자 소문자화(`.JPEG`→`.jpeg`), png/jpg/jpeg 외 파일과 숨김 파일 무시, 같은 번호 확장자 충돌 시 errors, 99 초과 번호. vitest 설정의 include가 `scripts/`를 포함하지 않으면 포함되게 한다.
   - `app/api/judge/route.integration.test.ts`: 지금은 01–08, 09–16 두 묶음을 고정으로 쓴다. 등록 코디를 앞에서부터 8개씩 묶어 모두 심사하도록 바꾼다(마지막 묶음이 8개보다 적으면 마지막 8개를 쓴다. 등록이 8개 미만이면 이 테스트는 건너뛴다). 개수를 하드코딩하지 않는다.
   - `data/outfits.test.ts`의 `outfitLabel(OUTFITS[15])` 같은 16개 전제 단정은 마지막 항목(`OUTFITS.at(-1)`)이 `코디 ${OUTFITS.length}`인지로 바꾼다.
   - `data/outfits.test.ts`: 개수를 16으로 고정한 테스트가 있으면 "`OUTFITS`가 `public/outfits/`에 있는 `outfit-NN` 이미지 파일과 정확히 같은 목록(같은 순서)이고 각 파일이 실제로 있다"로 바꾼다. outfitId 중복 없음도 확인한다.
7. **문서**
   - `README.md`: 코디 추가 방법을 한 문단으로 적는다("`public/outfits/`에 PNG/JPEG를 넣고 `npm run dev`(또는 `npm run outfits`)를 실행하면 이름이 `outfit-NN`으로 바뀌고 자동 등록된다. 생성된 `data/outfits.generated.ts`도 함께 커밋한다."). 진행 상황 표의 코디 등록 칸은 "폴더 이미지 자동 등록, 현재 N개"로 고친다(N은 실제 개수). 테스트 수는 이번 `npm test` 결과로 맞춘다.
   - `docs/decisions.md`: 결정 한 줄 추가 — "코디 목록은 `public/outfits/` 이미지에서 스크립트로 생성한다. 화면 코드가 `node:fs`를 쓸 수 없어서 실행 시점 폴더 읽기 대신 생성 파일을 쓴다."

## 하지 않을 것

- 화면 컴포넌트, 심사 로직(`lib/judge`), 점수 규칙, `battle-contract.json`은 바꾸지 않는다. `lib/judge/image.ts`가 PNG·JPEG를 이미 받는지 확인만 하고, 받지 않으면 보고만 한다.
- 커밋하지 않는다.

## 확인

`npm run outfits`(지금 폴더에서 이름 바꿀 파일 없이 16개 등록이 나와야 한다), `npm run lint`, `npx tsc --noEmit`, `npm test`를 실행하고 결과를 보고한다.
