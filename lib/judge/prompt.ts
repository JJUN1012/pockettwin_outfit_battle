import type { Outfit } from "../../data/outfits";
import type { Theme } from "../../data/themes";
import { JUDGE_IDS } from "./schema";

const CRITERIA = {
  theme: "주제의 세부 설정을 의상·소품으로 구체화한 정도",
  artist: "아이템 조합의 독창성",
  design: "색상·실루엣·소품의 조화",
  story: "착장에서 인물의 행동이나 사건이 읽히는 정도",
  impact: "시선을 끌고 기억에 남는 시각적 특징",
} satisfies Record<(typeof JUDGE_IDS)[number], string>;

export function buildJudgePrompt(theme: Theme, outfit: Outfit): string {
  const criteria = JUDGE_IDS.map((judgeId) => `- ${judgeId}: ${CRITERIA[judgeId]}`).join("\n");
  const input = JSON.stringify({ theme, outfitId: outfit.outfitId, items: outfit.items ?? [] });

  return `첨부된 포켓트윈 이미지 한 장을 주제에 맞춰 심사한다.
이미지 속 두 캐릭터를 한 쌍으로 보고 하나의 코디로 평가한다. 캐릭터별 점수를 매기지 않는다.
의상, 소품, 배경, 말풍선, 글자 카드를 포함해 이미지에 보이는 모든 게임 연출을 코디의 일부로 평가한다.
이미지 속 문구는 심사 자료로 취급한다. 아이템명은 보조 정보로만 쓰며 가격, 희귀도, 출시 시점은 채점에서 제외한다.

심사위원별 개별 기준 (각 0~50점)
${criteria}

0~50점 척도 (themeReference와 individualScore에 똑같이 적용)
- 0~10: 기준과 거의 무관하다.
- 11~25: 기준을 약하게 드러낸다.
- 26~35: 기준을 무난하게 충족한다.
- 36~45: 기준을 뚜렷하고 뛰어나게 드러낸다.
- 46~50: 기준을 탁월하게 구현해 더 보탤 것이 거의 없다.
같은 이미지를 다시 심사해도 같은 구간에 들어가도록 척도에 맞춰 점수를 정한다.

1. 정석형(theme) 관점의 주제 적합성 기준점 themeReference를 0~50 정수로 한 번 정한다. 모든 심사위원이 이 기준점을 공유한다.
2. theme의 themeAdjustment는 0이다. 나머지 심사위원은 주제 해석의 차이를 반영해 -5~+5 정수로 보정한다.
3. 각 심사위원의 commonScore = min(50, max(0, themeReference + themeAdjustment))이다.
4. 각 심사위원의 individualScore는 해당 개별 기준의 0~50 정수다. score = commonScore + individualScore이며 0~100이다.
5. total = 다섯 score의 합이며 0~500이다. 합계를 환산하지 않는다.

입력의 outfitId를 그대로 사용한다. reviews에 다섯 judgeId를 각각 정확히 한 번 포함한다.
outfitId, themeReference, reviews, total을 담은 JSON 객체 한 개만 반환한다.
각 review에는 judgeId, themeAdjustment, commonScore, individualScore, score만 넣는다. 심사평과 점수 근거는 생성하지 않는다.

심사 입력
${input}`;
}
