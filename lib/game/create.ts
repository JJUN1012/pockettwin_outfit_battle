import { drawOpponents, PLAYER_AVATAR } from "../../data/opponents";
import { OUTFITS } from "../../data/outfits";
import { drawThemes } from "../../data/themes";
import { PARTICIPANT_COUNT, PARTICIPANT_IDS, ROUND_COUNT, type GameState, type RoundRecord } from "./types";

export function createGame(random = Math.random): GameState {
  const profiles = [{ name: "나", avatar: PLAYER_AVATAR }, ...drawOpponents(PARTICIPANT_COUNT - 1, random)];
  return {
    version: 1,
    participants: PARTICIPANT_IDS.map((participantId, index) => ({
      ...profiles[index],
      participantId,
      isPlayer: index === 0,
    })),
    themeIds: drawThemes(ROUND_COUNT, random).map(({ id }) => id),
    rounds: [],
    phase: "matching",
  };
}

export function canStartGame(): boolean {
  return OUTFITS.length >= PARTICIPANT_COUNT;
}

export function roundOutfitIds(picks: RoundRecord["picks"]): string[] {
  const outfitIds = PARTICIPANT_IDS.map((id) => {
    const outfitId = picks[id];
    if (!outfitId) throw new Error(`Missing outfit for ${id}.`);
    return outfitId;
  });
  if (new Set(outfitIds).size !== PARTICIPANT_COUNT) {
    throw new Error("Round outfits must be unique.");
  }
  return outfitIds;
}
