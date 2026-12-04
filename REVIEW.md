# REVIEW 3: 빈 설정 값 처리

## 문제

`GEMINI_THINKING_LEVEL`, `GEMINI_MEDIA_RESOLUTION`, `ANTHROPIC_EFFORT`를 `process.env.X ?? 기본값`으로 읽고 있다. 그래서 `.env.local`에 `GEMINI_THINKING_LEVEL=`처럼 값을 비워 두면 `""`가 그대로 들어가고, provider를 만들 때 오류가 난다. 앞뒤 공백이 붙은 값(`LOW `)도 오류가 된다. `JUDGE_PROVIDER`, `GEMINI_MODEL`은 이미 빈 값을 기본값으로 처리하므로 동작이 서로 다르다.

## 수정

1. 세 변수 모두 `process.env.X?.trim() || 기본값`으로 읽는다. 빈 값이나 공백만 있는 값은 기본값으로 처리한다.
2. 대소문자는 지금처럼 정확히 일치해야 한다(Gemini는 대문자, Anthropic은 소문자). 바꾸지 않는다.
3. 테스트를 추가한다: 세 변수 각각 `""`이면 기본값(`LOW`, `MEDIUM`, `low`)이 쓰이고, `" medium "` 같은 값은 trim된 값이 쓰인다.

다른 코드는 바꾸지 않는다. `npm test`, `npx tsc --noEmit`, `npm run lint`를 실행한다.
