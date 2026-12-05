import type { Opponent } from "../../data/opponents";
import type { BattleSuccessResponse } from "../judge/api-types";

export const PARTICIPANT_IDS = ["p1", "p2", "p3", "p4", "p5", "p6", "p7", "p8"] as const;
export const PARTICIPANT_COUNT = PARTICIPANT_IDS.length;
export const ROUND_COUNT = 3;

export type ParticipantId = (typeof PARTICIPANT_IDS)[number];

export type Participant = Opponent & {
  participantId: ParticipantId;
  isPlayer: boolean;
};

export type RoundRecord = {
  picks: Partial<Record<ParticipantId, string>>;
  result?: BattleSuccessResponse;
};

export const GAME_PHASES = ["matching", "theme", "pick", "judging", "reveal", "standings", "podium"] as const;
export type GamePhase = (typeof GAME_PHASES)[number];

export type GameState = {
  version: 1;
  participants: Participant[];
  themeIds: string[];
  rounds: RoundRecord[];
  phase: GamePhase;
};
