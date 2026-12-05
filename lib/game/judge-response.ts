import type { BattleSuccessResponse } from "../judge/api-types";
import { isResult } from "./storage";

export type JudgeOutcome =
  | { kind: "success"; result: BattleSuccessResponse }
  | { kind: "rate_limited" }
  | { kind: "cancelled" };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * `/api/judge` 응답을 화면 처리 세 가지로 나눈다. 네트워크 오류나 JSON이 아닌 본문은
 * 이 함수를 부르기 전에 호출한 쪽에서 cancelled로 처리한다.
 */
export function classifyJudgeResponse(
  status: number,
  body: unknown,
  expected: { themeId: string; outfitIds: readonly string[] },
): JudgeOutcome {
  if (status === 200) {
    const outfitIds = new Set<unknown>(expected.outfitIds);
    if (isResult(body, outfitIds) && body.theme.id === expected.themeId) {
      return { kind: "success", result: body };
    }
    return { kind: "cancelled" };
  }
  if (status === 429 && isRecord(body) && isRecord(body.error) && body.error.code === "rate_limited") {
    return { kind: "rate_limited" };
  }
  return { kind: "cancelled" };
}
