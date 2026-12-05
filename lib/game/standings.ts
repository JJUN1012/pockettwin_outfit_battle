import { PARTICIPANT_IDS, type GameState, type Participant } from "./types";

export type Standing = {
  participant: Participant;
  roundTotals: number[];
  total: number;
  rank: number;
};

export function computeStandings(
  state: Pick<GameState, "participants" | "rounds">,
  uptoRound = state.rounds.length,
): Standing[] {
  const completedRounds = state.rounds.slice(0, uptoRound).flatMap(({ picks, result }) => {
    if (!result) return [];

    const totals = new Map(result.rankings.map(({ outfitId, total }) => [outfitId, total]));
    return [{ picks, totals }];
  });

  const scores = state.participants.map((participant) => {
    const { participantId } = participant;
    const roundTotals = completedRounds.map(({ picks, totals }) => {
      const outfitId = picks[participantId];
      const score = outfitId === undefined ? undefined : totals.get(outfitId);
      if (score === undefined) throw new Error(`Missing round score for ${participantId} (${outfitId}).`);
      return score;
    });

    return { participant, roundTotals, total: roundTotals.reduce((sum, score) => sum + score, 0) };
  });

  scores.sort((left, right) => right.total - left.total
    || PARTICIPANT_IDS.indexOf(left.participant.participantId) - PARTICIPANT_IDS.indexOf(right.participant.participantId));

  let rank = 0;
  return scores.map((score, index) => {
    if (scores[index - 1]?.total !== score.total) rank = index + 1;
    return { ...score, rank };
  });
}

export function podiumGroups(standings: Standing[]) {
  return {
    first: standings.filter(({ rank }) => rank === 1),
    second: standings.filter(({ rank }) => rank === 2),
    third: standings.filter(({ rank }) => rank === 3),
  };
}
