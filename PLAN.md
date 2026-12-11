# PLAN: 새 코디 이미지 20장 등록 + 코디 이미지 전체 용량 줄이기

## 요구 (사용자, 2026-12-11)

1. `public/outfits/`에 새로 넣은 이미지 20장(`ChatGPT 이미지 2026년 12월 11일 오후 06_59_59.png` ~ `07_03_02.png`, 아직 Git에 없음)을 코디로 등록한다.
2. 코디 이미지를 전부 줄인다. 목적은 Vercel 배포다. `/api/judge` 함수에 `public/outfits/**` 전체가 포함되는데(`next.config.ts`의 `outputFileTracingIncludes`), 지금 82장이 약 177MB(한 장 평균 2MB)라 함수 크기 한도 250MB에 가깝다.

## 현재 상태 (설계자가 확인함)

- 이미지 82장 모두 PNG이고 **모두 투명 배경**이다(알파 최솟값 0). 런웨이(`runway-scene.tsx`의 SVG `<image>`)가 투명 배경에 기대므로 **JPEG로 바꾸면 안 된다.**
- 해상도는 1448×1086(60장), 1536×1024(14장), 1617×973(8장).
- 서버(`lib/judge/image.ts`)는 심사 때 긴 변 1024px로 줄이고 흰 배경 JPEG로 바꿔 모델에 보낸다. 화면은 썸네일(`next/image`, 74~100px)과 런웨이(SVG 236×172 단위)에서 쓴다. 따라서 긴 변 1024px이면 모델 입력은 지금과 같고 화면 품질도 충분하다.
- 샘플 비교(긴 변 1024px): 일반 PNG 650~1650KB, **팔레트 PNG(quality 90) 155~385KB**, WebP 96~340KB. 팔레트 PNG는 눈으로 봐도 차이가 거의 없고, **확장자가 그대로라 `imageRef`·코드·데이터를 바꿀 필요가 없다.** WebP는 등록 스크립트와 `image.ts`의 확장자 검사를 바꿔야 해서 택하지 않는다.

## 바꾸지 않는 것

- `lib/judge/**`, `next.config.ts`, 화면 코드(`app/**`), `data/outfits.ts`.
- `scripts/outfit-files.mjs`의 등록·이름 바꾸기 규칙과 `scripts/generate-outfits.mjs`의 동작.
- 이미지 파일 이름·확장자·`outfitId`. 기존 `outfit-01`~`outfit-62`의 번호는 그대로다.
- 새 npm 패키지 없음(`sharp`는 이미 의존성에 있다).

## 구현

### 1. 이미지 최적화 스크립트 `scripts/optimize-outfits.mjs` (새 파일)

- `public/outfits/`의 `.png`, `.jpg`, `.jpeg` 파일(점으로 시작하는 파일 제외)을 처리한다.
- 판단 규칙은 테스트할 수 있게 순수 함수로 분리한다(예: `scripts/outfit-optimize.mjs`에 `needsOptimization(metadata, extension)`와 출력 옵션 함수). 스크립트 본문은 파일 입출력만 한다.
- 처리 방식:
  - 긴 변이 1024px보다 크면 `resize(1024, 1024, { fit: "inside", withoutEnlargement: true })`.
  - PNG: `png({ palette: true, quality: 90, compressionLevel: 9 })`. 알파 채널을 유지한다(`flatten` 금지).
  - JPEG: `jpeg({ quality: 85, mozjpeg: true })`.
- **멱등성:** 이미 최적화된 파일은 건드리지 않는다. 기준: 긴 변 ≤ 1024이고, PNG면 팔레트 PNG(`sharp` metadata의 `isPalette` 또는 `paletteBitDepth`로 판단; 이 버전의 sharp에서 실제로 어떤 필드가 있는지 확인해서 쓴다). JPEG는 긴 변 ≤ 1024면 건너뛴다. 두 번 실행하면 두 번째에는 아무 파일도 바뀌지 않아야 한다.
- 결과가 원본보다 크면 원본을 유지한다.
- 같은 폴더의 임시 파일에 쓴 뒤 `rename`으로 교체한다(중간에 실패해도 원본이 깨지지 않게).
- 출력: 바꾼 파일 수, 건너뛴 파일 수, 전후 총용량(MB). 오류가 있으면 `process.exitCode = 1`.

### 2. npm 스크립트 연결 (`package.json`)

- `"outfits": "node scripts/generate-outfits.mjs && node scripts/optimize-outfits.mjs"`로 바꾼다.
- **순서가 중요하다.** `generate-outfits.mjs`는 이름이 형식에 맞지 않는 새 파일을 수정 시각(mtime) 순서로 번호를 매긴다. 최적화가 먼저 돌면 mtime이 바뀌어 번호 순서가 달라지므로 반드시 등록(이름 바꾸기) 다음에 최적화한다.
- `predev`, `prebuild`, `pretest`는 계속 `npm run outfits`를 쓴다. 이미 최적화된 파일은 메타데이터만 읽고 건너뛰므로 빠르다. Vercel 빌드에서는 커밋된 파일이 이미 최적화되어 있어 아무것도 바꾸지 않는다.

### 3. 실행

- `npm run outfits`를 실행해 새 이미지 20장을 `outfit-63`~`outfit-82`로 등록하고(`data/outfits.generated.ts` 갱신), 82장 전체를 최적화한다.
- 실행 전후 `public/outfits` 총용량을 기록한다.

### 4. 테스트 (Vitest)

- 순수 판단 함수 테스트: 큰 PNG → 처리, 1024 이하 팔레트 PNG → 건너뜀, 1024 이하 일반(비팔레트) PNG → 처리, 큰 JPEG → 처리, 1024 이하 JPEG → 건너뜀.
- 실제 `sharp`로 작은 투명 PNG(예: 2000×1500, 일부 픽셀 알파 0)를 임시 폴더에 만들어 최적화한 뒤: 긴 변이 1024, 알파 채널 유지, 투명 픽셀이 투명한 채로 남음, 두 번째 실행에서 파일 내용이 바뀌지 않음을 확인한다. 임시 폴더는 테스트 후 지운다. 스크립트가 폴더 경로를 인자로 받거나 처리 함수를 export해서 `public/outfits`를 건드리지 않고 테스트할 수 있게 한다.
- 기존 테스트(`data/outfits.test.ts` 등)가 코디 개수를 고정값으로 확인하면 82개에 맞게 고친다.

### 5. 문서

- `README.md` 36행 근처의 코디 추가 안내에 "`npm run outfits`가 이미지를 긴 변 1024px 팔레트 PNG(JPEG는 품질 85)로 자동으로 줄인다"를 추가한다.
- `README.md` 진행 상황 표의 "코디 등록" 개수를 82개로, 테스트 개수를 실제 값으로 고친다.
- `docs/decisions.md`에 결정 한 줄 추가(2026-12-11): Vercel 함수 크기 때문에 코디 이미지를 긴 변 1024px 팔레트 PNG로 저장한다. 투명 배경을 지켜야 해서 JPEG는 쓰지 않고, 확장자를 유지하려고 WebP 대신 팔레트 PNG를 쓴다.

## 완료 확인

- `npm test`, `npx tsc --noEmit`, `npm run lint` 통과.
- `public/outfits`에 `outfit-01`~`outfit-82` 82장, 이름이 `ChatGPT …`인 파일이 남지 않음.
- 모든 이미지의 긴 변 ≤ 1024, 모든 PNG가 알파 채널을 유지.
- `npm run outfits`를 한 번 더 실행하면 바뀌는 파일 0개.
- 전후 총용량을 결과에 적는다(목표: 약 177MB → 30MB 이하).
- 커밋하지 않는다.
