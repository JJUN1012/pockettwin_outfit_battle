import { expect, it } from "vitest";
import { OUTFITS } from "../../data/outfits";
import { THEMES } from "../../data/themes";
import { buildJudgePrompt } from "./prompt";

const theme = THEMES[0];
const outfit = OUTFITS[0];

it("includes the five judge criteria", () => {
  const lines = buildJudgePrompt(theme, outfit).split("\n");

  expect(lines).toContain("- theme: 주제의 세부 설정을 의상·소품으로 구체화한 정도 (주제 적합성)");
  expect(lines).toContain("- artist: 주제를 뻔하지 않은 아이템 조합으로 풀어낸 독창성");
  expect(lines).toContain("- design: 주제의 분위기에 맞춘 색상·실루엣·소품의 조화");
  expect(lines).toContain("- story: 착장에서 주제 속 인물의 행동이나 사건이 읽히는 정도");
  expect(lines).toContain("- impact: 주제를 표현하는 요소 가운데 시선을 끌고 기억에 남는 시각적 특징");
});

it("evaluates all criteria within the theme and caps off-theme scores in the scale", () => {
  const prompt = buildJudgePrompt(theme, outfit);
  const offThemeRule = "주제와 거의 관계없는 코디는 예쁘거나 완성도가 높더라도 다섯 기준 모두 25점 이하로 준다.";

  expect(prompt).toContain("모든 기준은 주제 안에서 평가한다. 주제와 맞는 정도 자체는 theme가 평가하고, artist·design·story·impact는 그 코디가 주제를 표현하는 방식의 질을 평가한다.");
  expect(prompt).toContain("주제와 관계없는 요소의 예쁨, 화려함, 완성도는 어느 기준의 점수에도 넣지 않는다.");
  expect(prompt).toContain(`${offThemeRule}\n같은 이미지를 다시 심사해도`);
});

it("uses the revised scale and places high-score guidance before the off-theme cap", () => {
  const prompt = buildJudgePrompt(theme, outfit);
  const lines = prompt.split("\n");

  expect(lines).toContain("- 0~10: 기준과 거의 무관하다.");
  expect(lines).toContain("- 11~25: 기준을 약하게 드러낸다.");
  expect(lines).toContain("- 26~37: 기준을 어느 정도 충족하지만 눈에 띄는 장점은 적다.");
  expect(lines).toContain("- 38~45: 기준을 뚜렷하게 잘 드러낸다.");
  expect(lines).toContain("- 46~50: 이 기준에서 돋보인다. 흠이 조금 있어도 기준을 잘 살렸다면 이 구간을 준다.");
  expect(prompt).not.toContain("- 26~35:");
  expect(prompt).not.toContain("- 36~45:");
  expect(prompt).not.toContain("더 보탤 것이 거의 없다");

  const guidance = "점수를 아끼지 않는다. 주제를 잘 살린 코디는 각 기준에서 38점 이상이 자연스럽고, 특히 잘한 기준에는 46~50점을 망설이지 말고 준다. 50점은 흠 없는 완벽함이 아니라 이 게임의 코디로 기대할 수 있는 최고 수준이라는 뜻이다.";
  const themeGuidance = "theme는 0~50 전체 범위를 넓게 쓰고, 애매하다고 30점대로 모으지 않는다. 주제의 핵심 인물과 상황이 한눈에 읽히면 세부 설정이 일부 빠져도 42점 이상, 핵심과 세부를 함께 살렸다면 46~50점을 준다. 주제의 일부 요소만 맞으면 15~30점, 주제와 거의 관계없으면 0~10점을 준다.";
  expect(lines).toContain(guidance);
  expect(lines).toContain(themeGuidance);

  const highestBandIndex = prompt.indexOf("- 46~50:");
  const guidanceIndex = prompt.indexOf(guidance);
  const themeGuidanceIndex = prompt.indexOf(themeGuidance);
  const offThemeRuleIndex = prompt.indexOf("주제와 거의 관계없는 코디는 예쁘거나 완성도가 높더라도 다섯 기준 모두 25점 이하로 준다.");
  const consistencyRuleIndex = prompt.indexOf("같은 이미지를 다시 심사해도");

  expect([guidanceIndex, themeGuidanceIndex, offThemeRuleIndex, consistencyRuleIndex]).not.toContain(-1);
  expect(highestBandIndex).toBeLessThan(guidanceIndex);
  expect(guidanceIndex).toBeLessThan(themeGuidanceIndex);
  expect(themeGuidanceIndex).toBeLessThan(offThemeRuleIndex);
  expect(offThemeRuleIndex).toBeLessThan(consistencyRuleIndex);
});

it("keeps the pair-scoring and score-only instructions", () => {
  const prompt = buildJudgePrompt(theme, outfit);

  expect(prompt).toContain("캐릭터별 점수를 매기지 않는다");
  expect(prompt).toContain("심사평과 점수 근거는 생성하지 않는다");
});

it("includes the registered theme and outfit in the input JSON", () => {
  const prompt = buildJudgePrompt(theme, outfit);
  const [, input] = prompt.split("\n심사 입력\n");

  expect(JSON.parse(input)).toMatchObject({
    theme: { id: theme.id, title: theme.title },
    outfitId: outfit.outfitId,
  });
});
