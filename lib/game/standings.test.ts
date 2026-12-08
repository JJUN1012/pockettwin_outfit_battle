import { expect, it } from "vitest";
import contract from "../../battle-contract.json";
import type { BattleSuccessResponse } from "../judge/api-types";
import { createGame } from "./create";
import { computeStandings, podiumGroups, type Standing } from "./standings";
import { PARTICIPANT_IDS, type RoundRecord } from "./types";

const { participants } = createGame(() => 0);
const round: RoundRecord = {
  picks: Object.fromEntries(PARTICIPANT_IDS.map((id, index) => [id, contract.uiRequest.outfitIds[index]])),
  result: contract.uiResponse as BattleSuccessResponse,
};

it("uses the API's outfit scores for one round and displays ties in participant order", () => {
  const standings = computeStandings({ participants: [...participants].reverse(), rounds: [round] });

  expect(standings.map(({ participant, roundTotals, total, rank }) => [participant.participantId, roundTotals, total, rank]))
    .toEqual([
      ["p8", [466], 466, 1],
      ["p3", [460], 460, 2],
      ["p1", [434], 434, 3],
      ["p5", [416], 416, 4],
      ["p7", [416], 416, 4],
      ["p2", [396], 396, 6],
      ["p4", [391], 391, 7],
      ["p6", [355], 355, 8],
    ]);
});

it("accumulates three rounds by participant after they swap outfits", () => {
  const swapped = { ...round, picks: { ...round.picks, p1: round.picks.p8, p8: round.picks.p1 } };
  const state = { participants, rounds: [round, swapped, swapped] };

  expect(computeStandings(state)[1]).toMatchObject({
    participant: { participantId: "p1" }, roundTotals: [434, 466, 466], total: 1366, rank: 2,
  });
  expect(computeStandings(state, 2).find(({ participant }) => participant.participantId === "p1"))
    .toMatchObject({ roundTotals: [434, 466], total: 900 });
});

it("ignores incomplete rounds and gives everyone joint first before round one", () => {
  const state = { participants, rounds: [round, { picks: {} }] };
  expect(computeStandings(state)).toEqual(computeStandings(state, 1));
  expect(computeStandings(state, 0)).toEqual(participants.map((participant) => ({
    participant, roundTotals: [], total: 0, rank: 1,
  })));
});

it.each([undefined, "missing-outfit"])("rejects a missing score for pick %s", (p1) => {
  expect(() => computeStandings({ participants, rounds: [{ ...round, picks: { ...round.picks, p1 } }] }))
    .toThrow(/p1/);
});

it.each([
  { ranks: [1, 2, 3, 4], first: [0], second: [1], third: [2] },
  { ranks: [1, 1, 3, 4], first: [0, 1], second: [], third: [2] },
  { ranks: [1, 2, 3, 3, 5], first: [0], second: [1], third: [2, 3] },
])("groups the podium when standings ranks are $ranks", ({ ranks, first, second, third }) => {
  const standings: Standing[] = ranks.map((rank, index) => ({
    participant: participants[index], roundTotals: [], total: 0, rank,
  }));

  expect(podiumGroups(standings)).toEqual({
    first: first.map((index) => standings[index]),
    second: second.map((index) => standings[index]),
    third: third.map((index) => standings[index]),
  });
});
