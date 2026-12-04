# REVIEW 6: 평균 보정 기록 남기기

1명 실패를 7명 평균으로 채우면 결과 항목에 `fallback: "average"`만 붙는다. 나중에 순위가 이상할 때 추적하려면 서버 로그에 보정 근거가 남아야 한다. 화면 응답 형식은 바꾸지 않는다(CLAUDE.md 계약 유지, 화면 표시 없음).

## 수정 (`lib/judge/battle.ts`)

평균으로 채울 때 `console.warn`으로 JSON 한 줄을 남긴다.

```json
{
  "event": "average_fallback",
  "themeId": "late-mage",
  "outfitId": "outfit-03",
  "failure": { "stage": "schema", "attempts": 3 },
  "averagedScores": { "theme": 41, "artist": 35, "design": 37, "story": 40, "impact": 33 },
  "sourceOutfitIds": ["outfit-01", "outfit-02", "..."],
  "total": 389
}
```

- `failure`: 실패한 코디의 마지막 오류 단계와 시도 횟수. 오류 detail이나 키는 넣지 않는다.
- `averagedScores`: 평균 내 반올림한 모델 점수 5개(정석형 보정 0 적용 전 값).
- `sourceOutfitIds`: 평균에 쓴 성공 코디 7개, outfitId 오름차순.
- `total`: 보정으로 만든 총점.
- `runBattle`이 실패 코디의 `JudgeResult`를 보관해 이 정보를 만들 수 있게 필요한 만큼만 고친다.

## 테스트

- 1명 실패 테스트에서 `console.warn`이 위 필드로 한 번 호출된다(값은 테스트 데이터로 확인).
- 8명 모두 성공, 취소 경우에는 `average_fallback` 로그가 없다.

`npm test`, `npx tsc --noEmit`, `npm run lint`를 실행한다. 실제 API는 호출하지 않는다.
