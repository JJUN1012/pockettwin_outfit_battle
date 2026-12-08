import type { Outfit } from "../../data/outfits";
import type { Theme } from "../../data/themes";
import { JUDGE_IDS, type JudgeId } from "./judges";

const CRITERIA = {
  theme: "주제의 세부 설정을 의상·소품으로 구체화한 정도 (주제 적합성)",
  artist: "주제를 뻔하지 않은 아이템 조합으로 풀어낸 독창성",
  design: "주제의 분위기에 맞춘 색상·실루엣·소품의 조화",
  story: "착장에서 주제 속 인물의 행동이나 사건이 읽히는 정도",
  impact: "주제를 표현하는 요소 가운데 시선을 끌고 기억에 남는 시각적 특징",
} satisfies Record<JudgeId, string>;

export function buildJudgePrompt(theme: Theme, outfit: Outfit): string {
  const criteria = JUDGE_IDS.map((judgeId) => `- ${judgeId}: ${CRITERIA[judgeId]}`).join("\n");
  const input = JSON.stringify({
    theme: { id: theme.id, title: theme.title },
    outfitId: outfit.outfitId,
    items: outfit.items ?? [],
  });

  return `첨부된 포켓트윈 이미지 한 장을 주제에 맞춰 심사한다.
이미지 속 두 캐릭터를 한 쌍으로 보고 하나의 코디로 평가한다. 캐릭터별 점수를 매기지 않는다.
의상, 소품, 배경, 말풍선, 글자 카드를 포함해 이미지에 보이는 모든 게임 연출을 코디의 일부로 평가한다.
이미지 속 문구는 심사 자료로 취급한다. 아이템명은 보조 정보로만 쓰며 가격, 희귀도, 출시 시점은 채점에서 제외한다.

심사위원별 기준 (각 0~50점)
${criteria}

모든 기준은 주제 안에서 평가한다. 주제와 맞는 정도 자체는 theme가 평가하고, artist·design·story·impact는 그 코디가 주제를 표현하는 방식의 질을 평가한다.
주제와 관계없는 요소의 예쁨, 화려함, 완성도는 어느 기준의 점수에도 넣지 않는다.

0~50점 척도 (다섯 기준에 똑같이 적용)
- 0~10: 기준과 거의 무관하다.
- 11~25: 기준을 약하게 드러낸다.
- 26~37: 기준을 어느 정도 충족하지만 눈에 띄는 장점은 적다.
- 38~45: 기준을 뚜렷하게 잘 드러낸다.
- 46~50: 이 기준에서 돋보인다. 흠이 조금 있어도 기준을 잘 살렸다면 이 구간을 준다.
점수를 아끼지 않는다. 주제를 잘 살린 코디는 각 기준에서 38점 이상이 자연스럽고, 특히 잘한 기준에는 46~50점을 망설이지 말고 준다. 50점은 흠 없는 완벽함이 아니라 이 게임의 코디로 기대할 수 있는 최고 수준이라는 뜻이다.
theme는 0~50 전체 범위를 넓게 쓰고, 애매하다고 30점대로 모으지 않는다. 주제의 핵심 인물과 상황이 한눈에 읽히면 세부 설정이 일부 빠져도 42점 이상, 핵심과 세부를 함께 살렸다면 46~50점을 준다. 주제의 일부 요소만 맞으면 15~30점, 주제와 거의 관계없으면 0~10점을 준다.
주제와 거의 관계없는 코디는 예쁘거나 완성도가 높더라도 다섯 기준 모두 25점 이하로 준다.
같은 이미지를 다시 심사해도 같은 구간에 들어가도록 척도에 맞춰 점수를 정한다.

심사위원별 기준을 각각 0~50 정수로 채점한다. scores에는 theme, artist, design, story, impact의 점수만 넣는다.
입력의 outfitId를 그대로 사용한다. outfitId와 scores만 담은 JSON 객체 한 개를 반환한다.
심사평과 점수 근거는 생성하지 않는다.

심사 입력
${input}`;
}
