# LLM 이미지 심사 테스트 결과

## 로컬 검증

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

## 실제 이미지 API 검증

### 2026-12-04 Gemini 무료 등급 1차 시도 (실패)

`npm run judge:smoke -- --rounds 1`, 제공사 gemini, 모델 `gemini-3.8-flash`, 주제 cheer-second, 코디 outfit-01·02.

| outfitId | 시도 1 | 시도 2 | 시도 3 | 결과 |
| --- | --- | --- | --- | --- |
| outfit-01 | api 실패 118.4초 | api 실패 79.1초 | HTTP 429, 0.25초 | 실패 |
| outfit-02 | api 실패 118.7초 | api 실패 79.2초 | HTTP 429, 0.22초 | 실패 |

모델 응답을 한 번도 받지 못해 JSON 파싱과 점수 검증은 확인하지 못했다. 시도 1·2의 HTTP 상태는 기록되지 않았다(시도 1은 120초 타임아웃 근처). 직전에 중단한 5라운드 실행도 무료 등급 한도를 썼을 수 있다. 원인 확인에는 API 오류 본문(한도 종류 등)을 기록하도록 고쳐야 한다.

실제 API 호출은 0회다. 형식 확인, 1차 통과율, 최종 성공률, 코디별 총점 표준편차, 호출별 p90은 실제 API 측정 대기 중이다. 두 이미지는 아이템명 없이 이미지 자체로 채점한다.

선택한 제공사의 API 키를 준비한 후 `npm run judge:smoke -- --single`로 이미지 1장의 응답을 확인할 수 있다. 반복 호출은 테스트 계획에 명시된 확인을 거친 뒤 `npm run judge:smoke`로 2장씩 5회 실행한다. Gemini에서 HTTP 429가 발생해 심사에 실패하면 무료 등급 한도 가능성을 표시한다. Gemini 출력 토큰에는 사고 토큰이 포함되며, Claude 사용량에는 캐시 토큰과 서버 측 fallback 시도의 사용량이 포함된다. p90은 재시도와 일시적 API 오류를 포함한 요청별 응답 시간으로 계산하며, 일시적 API 오류 횟수는 따로 출력한다. [Anthropic fallback 응답과 사용량](https://platform.claude.com/docs/en/build-with-claude/refusals-and-fallback)
