# PLAN: 무대 커튼 천을 번들거리는 벨벳에서 무광 스웨이드 느낌으로 바꾸기

## 배경

사용자 피드백: "커튼이 너무 번들거린다. 스웨이드처럼 바꾸고 싶다."

커튼 천은 WebGL 셰이더(`app/game/_components/curtain-cloth.ts`의 `clothColor`)가 그리고, WebGL을 못 쓰면 CSS 주름 천(`app/globals.css`의 `.stage-curtain-fold`)으로 대신 그린다. 번들거림의 원인은 `clothColor`의 세 줄이다.

```glsl
vec3 base = vec3(0.76, 0.1, 0.19);                                  // 채도 높은 진홍
vec3 sheen = vec3(1.0, 0.45, 0.55);
vec3 col = base * (0.3 + 0.85 * pow(diffuse, 1.3) + 0.22 * fill) * ao; // 강한 명암 대비
col += sheen * rim * pow(diffuse, 2.0) * ao * 0.35;                 // 분홍 테두리 광택 (가장 큰 원인)
col += vec3(1.0, 0.42, 0.5) * crest * diffuse * 0.14;               // 주름 마루 하이라이트
col *= 0.98 + 0.04 * mottle;                                        // 털결 얼룩 거의 없음
```

## 목표

광택 없이 빛을 부드럽게 머금는 무광 스웨이드 천. 주름의 입체감(둥근 기둥처럼 보이는 명암)은 유지하되, 반짝이는 하이라이트와 분홍 광택은 없앤다. 표면에 아주 잔잔한 털결 얼룩이 보인다. 커튼 모양·주름·흔들림·레이스·장식 천은 바꾸지 않는다.

## 구현

### 1. `app/game/_components/curtain-cloth.ts` — `clothColor`만 수정

1. **조명 감싸기(wrap)를 넓혀 대비를 낮춘다.**
   `float diffuse = clamp((dot(n, light) + 0.3) / 1.3, 0.0, 1.0);`
   → `float diffuse = clamp((dot(n, light) + 0.6) / 1.6, 0.0, 1.0);`
2. **기본색을 조금 어둡고 탁한 붉은색으로.** `base = vec3(0.62, 0.14, 0.20)`.
3. **명암 대비를 줄인다.** 
   `vec3 col = base * (0.42 + 0.62 * diffuse + 0.16 * fill) * ao;`
   (pow 제거. 그늘진 비탈이 너무 검어지지 않게, 밝은 면이 하얗게 뜨지 않게.)
4. **분홍 테두리 광택 → 비스듬한 각도에서 먼지 낀 듯한 아주 옅은 밝아짐.**
   기존 `sheen` 줄을 지우고 다음으로 바꾼다.
   ```glsl
   // 스웨이드: 반짝이지 않고, 비스듬한 비탈에서 털끝이 빛을 머금어 아주 옅게 뿌옇게 밝아진다.
   vec3 dusty = mix(base, vec3(0.78, 0.62, 0.62), 0.5);
   col += dusty * rim * diffuse * ao * 0.07;
   ```
5. **주름 마루 하이라이트 줄은 지운다.** `crest` 변수가 더 이상 쓰이지 않으면 선언도 지운다(셰이더 경고·미사용 변수 정리).
6. **털결 얼룩을 조금 더 보이게.** 기존 `mottle`(q * vec2(6, 9)) 외에 한 겹을 더한다. 주석대로 1픽셀 크기 무늬는 천이 흔들릴 때 지직거리므로, 무늬 한 칸이 화면에서 대략 8px 이상이 되도록 천 크기에 맞춰 배율을 정한다.
   ```glsl
   // 잔 털결: 칸 하나가 화면에서 약 8px 이상(픽셀 크기 무늬는 흔들릴 때 지직거린다). 세로로 조금 긴 결.
   vec2 napScale = vec2(uSize.x / 9.0, uClothH / 14.0);
   float nap = vnoise(q * napScale);
   col *= 0.95 + 0.06 * mottle + 0.04 * nap;
   ```
   (`q`는 흔들림을 따라가는 천 좌표라 털결이 천과 함께 움직인다. `uSize`, `uClothH`는 이미 있는 uniform이다.)
7. 파일 맨 위 주석의 "벨벳 빛" 설명 줄을 스웨이드 설명으로 고친다: "스웨이드 빛: 광택 없이 빛을 부드럽게 머금는다. 주름 비탈은 둥글게 밝고 골은 그늘지며, 비스듬한 면은 아주 옅게 뿌옇게 밝아진다. 잔 털결과 얼룩을 옅게 더한다."
8. 그 밖의 부분(디더, 조명 스폿, 위·아래 그늘, `lace`, `sway`, `folds`, uniform, 프레임 루프)은 그대로 둔다.

### 2. `app/globals.css` — CSS 대체 주름 천(WebGL이 없을 때)

- `.stage-curtain-fold`의 가운데 하이라이트가 밝게 번쩍이지 않게 줄인다.
  ```css
  background: linear-gradient(90deg,
    transparent, #5a0e20 10%, #7a1a30 28%,
    color-mix(in srgb, #94283f var(--fold-light), #5a0e20) 50%,
    #80192f 70%, #5a0e20 90%, transparent);
  ```
- `.stage-curtain-folds::before`의 털결 노이즈(`opacity: 0.13`)를 `0.18`로 올린다.
- 장식 천(`.velvet-valance`), 아랫단(`.stage-curtain-hem`), 금색 줄, 레이스 색은 바꾸지 않는다.

### 3. 확인

- `npm test`, `npm run lint`, `npx tsc --noEmit` 통과.
- 셰이더는 문자열이라 타입 검사가 잡지 못한다. GLSL 문법 실수(세미콜론, 미선언 변수, float 리터럴 `1` 대신 `1.0`)가 없는지 직접 다시 읽어 확인한다. 셰이더 컴파일이 실패하면 화면이 조용히 CSS 천으로 돌아가므로 특히 주의한다.

### 4. 문서

- `docs/decisions.md`에서 커튼 천 질감을 설명하는 문장이 있으면 "벨벳 광택" → "무광 스웨이드"로 맞추고, 없으면 커튼 관련 항목 근처에 한 줄 추가: "무대 커튼 천은 번들거림을 줄여 무광 스웨이드 느낌으로 그린다(분홍 광택·주름 마루 하이라이트 제거, 명암 대비 완화, 잔 털결 추가, 2026-12-11)."

## 범위 밖

- 커튼 모양, 움직임, 타이밍, 레이스·장식 천 색, 소리는 바꾸지 않는다.
- 커밋하지 않는다.
