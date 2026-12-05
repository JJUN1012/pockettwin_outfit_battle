import { expect, it } from "vitest";
import { outfitLabel, OUTFITS } from "./outfits";

it("prefers the outfit title over its numbered label", () => {
  expect(outfitLabel({ ...OUTFITS[0], title: "별빛 코디" })).toBe("별빛 코디");
});

it("uses the registered position for an untitled outfit", () => {
  expect(outfitLabel({ ...OUTFITS[0] })).toBe("코디 1");
  expect(outfitLabel(OUTFITS[7])).toBe("코디 8");
});
