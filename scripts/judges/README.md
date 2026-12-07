# 심사위원 캐릭터 그림 만들기 (3차 시안, 2026-12-07)

심사석·시작 화면·취소 안내의 심사위원 5명은 직접 그린 SVG에서 **GPT 이미지 모델로 만든 원본 캐릭터 그림**으로 바뀌었다.
화면에서는 `app/game/_components/judge-rig/`가 그림을 WebGL 메시에 입혀 움직인다. 이 폴더는 그림을 만들고 리그 값을 뽑은 과정을 남긴다.
게임 실행에는 필요 없다(`public/judges/*.webp`만 쓴다).

## 결과물

| 위치 | 내용 |
|---|---|
| `public/judges/{id}-{pose}.webp` | 512×512, 투명 배경. 심사석 12장 + 눈 감은 그림 2장(`rest-blink`, `raise-blink`), 자유 시선 2장(`free`, `free-blink`). 5명 × 16장 = 80장, 약 5MB |
| `lib/judge-rig/data.ts` | 팻말 들기 순서(`RAISE_SEQUENCE`), 그림별 팻말 면(`PADDLE_BOXES`), 얼굴·눈 영역, 들기 타이밍(`raiseTimeline`) |
| `app/game/_components/judge-rig/` | WebGL 리그(`engine.ts`)와 React 컴포넌트(`judge-canvas.tsx`) |
| `docs/prototypes/judge-motion/` | 모션 시안(독립 HTML)과 프레임 시트(`frames.jpg`) |

## 과정

1. **캐릭터 디자인** — `generate-designs.mjs`. 코디 이미지 2장(`public/outfits/outfit-01.png`, `outfit-20.png`)을 **그림체 참고용**으로만 넣고, 심사위원 유형별 역할·대표색·소품을 글로 정해 전신 그림을 만든다. 참고 이미지의 얼굴·머리·옷·소품은 따라 하지 않도록 프롬프트에 적었다. 겹치는 요소(모자, 안경 등)는 2차에서 정리했다.
2. **자유 시선 그림** — 2차 전신 그림의 위쪽 정사각형을 시작 화면·취소 안내용 `free`로 쓴다(`crop-free.mjs`). 눈 감은 그림 `free-blink`는 `generate-poses.mjs ... blink`.
3. **심사석 포즈** — `generate-poses.mjs`. 디자인 그림을 기준으로 책상 쪽(왼쪽 아래)을 보는 상반신 `rest`(팔 내림, 들고 있는 것 없음)를 만들고, 같은 구도로 `raise`(자기 팔로 빈 팻말을 머리 위로 든 그림)와 사이 그림을 만든다.
   - 사이 그림은 앞뒤 두 장을 함께 넣어 "정확히 중간" 그림을 만든다(`mid` → `low`·`high` → `p1`·`p3`·`p5`·`p7` → `half`/`desc`).
   - 마지막 단계(30fps)는 심사위원마다 팻말이 가장 많이 움직이는 칸 3곳에만 넣었다. 팻말 높이가 앞 장과 거의 같게 나온 그림은 자세를 글로 더 구체적으로 적어 다시 만들었고, 여러 번 시도해도 안 움직이는 칸(디자이너형 어깨→반쯤)은 다른 칸으로 바꿨다. 최종 순서는 `sequence.json`.
   - 사용: 프로젝트 루트에서 `node --env-file=.env.local scripts/judges/generate-poses.mjs <outFile> <pose> <input.png> [input2.png]`. 키는 `OPENAI_API_KEY`(출력하지 않는다). 한 장에 30~40초.
4. **검사와 리그 값** — 모든 그림은 몸·얼굴이 1~2px 안에서 겹쳐야 장면이 흔들리지 않는다.
   - `analyze-frames.mjs`: 오른쪽 절반(팔을 들지 않는 쪽) 경계 상자로 정렬을 확인하고, 크림색 팻말 면을 자동으로 찾아 512px 축소본을 만든다. `SEQ=scripts/judges/sequence.json node scripts/judges/analyze-frames.mjs <원본 폴더> <출력 폴더>`
   - `measure-paddle.mjs`: 새로 만든 그림 몇 장의 정렬·팻말 높이만 빠르게 잰다.
   - `find-eyes.mjs`: 원본과 눈 감은 그림의 차이(홍채 → 피부색)로 눈 영역을 찾는다.
   - `contact-sheet.mjs`: 심사위원별 한 줄로 프레임 시트를 만든다(새로 넣은 장은 노란 배경).
5. **팻말 원근 검사** — `check-paddle-fold.mjs [감쇠 폭]`. 자리별 원근 변형에서 격자 삼각형이 뒤집히지 않는지(최소 행렬식 > 0) 확인한다. 0.02에서는 가장 먼 자리의 '머리 위' 그림에서 뒤집혀 0.035로 정했다.
6. **WebP 변환** — 512px PNG를 `sharp().webp({ quality: 90, alphaQuality: 100 })`로 `public/judges/`에 넣었다.

## 시안 보기

```
node scripts/judges/serve.mjs
```

→ http://127.0.0.1:5179/docs/prototypes/judge-motion/ (WebGL 텍스처는 `file://`에서 막히므로 서버로 연다)
