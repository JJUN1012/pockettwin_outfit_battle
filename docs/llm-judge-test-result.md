# LLM 이미지 심사 테스트 결과

## 요약 (2026-12-04 기준)

- **실제 모델:** OpenAI `gpt-6-luna` medium으로 스모크 통과. 형식 오류 0회, 재시도 0회, p90 4초 안팎.
- **로컬 검증:** vitest 135개, tsc, lint 통과. 배틀 API의 성공, 평균 보정, 취소 경로는 가짜 제공자로 확인했다.
- **미확인:** 코디 8개 실제 배틀(코디 2개만 등록), 개발 서버 라우트 호출, `npm run build`.

## 실제 이미지 API 검증 (OpenAI)

공통 조건: `npm run judge:smoke`, 주제 cheer-second, 코디 outfit-01·02, 모델 출력은 점수 5개, 이미지는 긴 변 1024px JPEG, `OPENAI_IMAGE_DETAIL=high`.

| 날짜 | 설정 | 호출 | 1차 통과 | 최종 성공 | p90 | 입력 토큰 | 출력 토큰 | 판정 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-04 | gpt-6-luna, effort medium, 점수 5개 출력 | 8 | 8/8 | 8/8 | 3.86초 | 8,024 | 2,146 | **통과 (현재 설정)** |
| 2026-12-04 | gpt-6-luna, effort low, 점수 5개 출력 | 8 | 8/8 | 8/8 | 3.60초 | 8,024 | 816 | 실패: 점수 흔들림 기준 초과 |
| 2026-12-04 | gpt-6-luna, effort medium, 이전 10개 출력 형식 | 6 | 6/6 | 6/6 | 6.79초 | 7,278 | 3,048 | 통과 |
| 2026-12-04 | gpt-6-luna, effort low, 이전 10개 출력 형식 | 6 | 6/6 | 6/6 | 4.32초 | 7,278 | 2,405 | 통과 |

- 현재 설정은 호출당 입력 약 1,000토큰, 출력 약 270토큰이다. 입력의 약 2/3는 OpenAI 자동 프롬프트 캐시가 적용됐다.
- medium 첫 응답 점수 예: outfit-01 `{ theme 43, artist 37, design 41, story 40, impact 42 }`, outfit-02 `{ theme 14, artist 37, design 41, story 26, impact 40 }`.
- 비용 추정과 모델 선택 이유는 [결정 기록](decisions.md)에 있다.
- 위 수치는 스모크 출력 요약이다. 실제 청구 금액은 OpenAI 대시보드에서 따로 확인하지 않았다.

## 로컬 검증 (초기 기록, 테스트 71개 시점)

아래 표는 Gemini·Claude 연동 초기의 기록이다. 현재 테스트 수는 135개다.

| 검증 | 결과 |
| --- | --- |
| `npm test` | 71개 테스트 통과 |
| `npm run lint` | 통과 |
| `npx tsc --noEmit` | 통과 |
| 샘플 JSON | 모델 응답 8개 검증 통과. 서버가 계산한 합계와 순위가 `battle-contract.json`의 화면 응답과 일치 |
| 모의 API 전송 | 두 제공사 모두 두 PNG의 실제 바이트를 등록된 outfitId와 함께 base64로 전송하고, JSON 스키마, 16000 출력 토큰 제한, 0~50점 척도를 요청에 포함하는지 확인 |
| 모의 응답과 재시도 | Gemini 사고 토큰 합산과 차단 처리, Claude fallback 사용량 합산을 확인. 무효 응답과 일시적 API 오류는 각각 최대 2회 재시도하고, 거절과 HTTP 400은 재시도하지 않음. Gemini 503·429, Claude 529·429는 1초·2초 간격으로 재시도하며 `--single`에서는 요청 1회만 기록 |
| 제공사 선택 | 기본 Gemini, 명시적 Anthropic 선택, 알 수 없는 제공사와 키 누락 오류를 확인 |

동점 테스트에서 총점 내림차순으로 1, 2, 2, 4위를 부여했고, 공동 2위는 outfitId 오름차순(단순 문자열 비교)으로 정렬했다. 모의 실행의 점수, 토큰 수, 응답 시간은 모의 응답을 처리한 결과다.

## 실제 이미지 API 검증 (Gemini, 초기)

### 2026-12-04 Gemini 무료 등급 1차 시도 (실패)

`npm run judge:smoke -- --rounds 1`, 제공사 gemini, 모델 `gemini-3.8-flash`, 주제 cheer-second, 코디 outfit-01·02.

| outfitId | 시도 1 | 시도 2 | 시도 3 | 결과 |
| --- | --- | --- | --- | --- |
| outfit-01 | api 실패 118.4초 | api 실패 79.1초 | HTTP 429, 0.25초 | 실패 |
| outfit-02 | api 실패 118.7초 | api 실패 79.2초 | HTTP 429, 0.22초 | 실패 |

모델 응답을 한 번도 받지 못해 JSON 파싱과 점수 검증은 확인하지 못했다. 시도 1·2의 HTTP 상태는 기록되지 않았다(시도 1은 120초 타임아웃 근처). 직전에 중단한 5라운드 실행도 무료 등급 한도를 썼을 수 있다. 원인 확인에는 API 오류 본문(한도 종류 등)을 기록하도록 고쳐야 한다.

이 시도에서는 성공한 Gemini 호출이 없었다. 이후 OpenAI로 바꿔 측정했다(위 표). 두 이미지는 아이템명 없이 이미지 자체로 채점한다.

선택한 제공사의 API 키를 준비한 후 `npm run judge:smoke -- --single`로 이미지 1장의 응답을 확인할 수 있다. 반복 호출은 테스트 계획에 명시된 확인을 거친 뒤 `npm run judge:smoke`로 2장씩 5회 실행한다. Gemini에서 HTTP 429가 발생해 심사에 실패하면 무료 등급 한도 가능성을 표시한다. Gemini 출력 토큰에는 사고 토큰이 포함되며, Claude 사용량에는 캐시 토큰과 서버 측 fallback 시도의 사용량이 포함된다. p90은 재시도와 일시적 API 오류를 포함한 요청별 응답 시간으로 계산하며, 일시적 API 오류 횟수는 따로 출력한다. [Anthropic fallback 응답과 사용량](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback)
