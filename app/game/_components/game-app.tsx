"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { roundOutfitIds } from "../../../lib/game/create";
import {
  applyResult,
  currentRound,
  currentTheme,
  fillEmptyPicks,
  finishMatching,
  finishReveal,
  nextRound,
  setPick,
  startJudging,
  startPicking,
} from "../../../lib/game/flow";
import { classifyJudgeResponse, type JudgeOutcome } from "../../../lib/game/judge-response";
import { recordGameReward } from "../../../lib/game/daily-rewards";
import { clearGame, loadGame, saveGame } from "../../../lib/game/storage";
import type { GameState, ParticipantId } from "../../../lib/game/types";
import { judgeImageSources } from "../../../lib/judge-rig/data";
import { CancelNotice, type CancelKind } from "./cancel-notice";
import { EmoteReactionsProvider } from "./emote-reactions/emote-provider";
import { JudgingPhase } from "./judging-phase";
import { preloadJudgeImages } from "./judge-rig/engine";
import { MatchingPhase } from "./matching-phase";
import { PickPhase } from "./pick-phase";
import { PodiumPhase } from "./podium-phase";
import { RevealPhase } from "./reveal-phase";
import { StandingsPhase } from "./standings-phase";
import { ThemePhase } from "./theme-phase";

type Screen =
  | { kind: "redirect" }
  | { kind: "cancelled"; reason: CancelKind }
  | { kind: "playing"; state: GameState };

const subscribeNothing = () => () => {};

function Loading() {
  return (
    <main className="flex flex-1 items-center justify-center">
      <p className="animate-pulse font-display text-lg text-foreground/60">불러오는 중…</p>
    </main>
  );
}

/**
 * sessionStorage는 브라우저에만 있으므로 클라이언트에서만 게임을 연다.
 *
 * cacheComponents에서는 Next.js가 떠난 페이지를 <Activity>로 숨겨 상태를 보존한다.
 * push·replace로 새로 들어오면(새 게임 시작 등) bfcacheId가 바뀌어 저장 상태부터 다시 읽고,
 * 뒤로·앞으로 가기에서는 보존된 화면을 쓰되 다시 보일 때 저장 상태와 맞춘다(GameRoot).
 */
export function GameApp() {
  const isClient = useSyncExternalStore(subscribeNothing, () => true, () => false);
  const { bfcacheId } = useRouter();
  return isClient ? <GameRoot key={bfcacheId} /> : <Loading />;
}

function loadInitialScreen(): Screen {
  const state = loadGame();
  if (!state) return { kind: "redirect" };
  // 심사 중 새로고침·뒤로 가기: 다시 심사하지 않고 게임을 취소한다.
  if (state.phase === "judging") return { kind: "cancelled", reason: "cancelled" };
  return { kind: "playing", state };
}

async function requestJudgement(themeId: string, outfitIds: string[], signal: AbortSignal): Promise<JudgeOutcome> {
  const response = await fetch("/api/judge", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ themeId, outfitIds }),
    // 리다이렉트를 따라가면 최종 200만 보이므로, 리다이렉트도 실패(취소)로 처리한다.
    redirect: "error",
    signal,
  });
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    return { kind: "cancelled" };
  }
  return classifyJudgeResponse(response.status, body, { themeId, outfitIds });
}

function GameRoot() {
  const router = useRouter();
  const [screen, setScreen] = useState<Screen>(loadInitialScreen);
  const judgingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (screen.kind === "redirect") {
      clearGame();
      router.replace("/");
    } else if (screen.kind === "cancelled") {
      clearGame();
    }
  }, [screen.kind, router]);

  // 보존됐던 화면이 다시 보이면(뒤로·앞으로 가기) 저장 상태를 기준으로 맞춘다.
  // 예: "처음으로"로 키를 지운 뒤 뒤로 가기, 다른 탭 흐름에서 새 게임이 저장된 경우.
  const resyncWithStorage = useEffectEvent(() => {
    if (screen.kind !== "playing") return;
    const stored = loadInitialScreen();
    if (JSON.stringify(stored) !== JSON.stringify(screen)) setScreen(stored);
  });
  useEffect(() => {
    const timer = setTimeout(resyncWithStorage, 0);
    return () => clearTimeout(timer);
  }, []);

  // 심사석 심사위원 그림(약 4MB)을 게임 시작 때 미리 받아 둔다. 매칭·코디 고르기·심사 대기 동안 받아지므로 심사석이 바로 그려진다.
  useEffect(() => preloadJudgeImages(judgeImageSources("jury")), []);

  // 화면을 떠나거나 Activity가 숨기면 진행 중인 심사 요청을 끊는다. 끊긴 심사는 게임 취소로 처리된다.
  useEffect(() => () => abortRef.current?.abort(), []);

  if (screen.kind === "redirect") return <Loading />;
  if (screen.kind === "cancelled") return <CancelNotice kind={screen.reason} />;

  const { state } = screen;

  function update(next: GameState) {
    saveGame(next);
    setScreen({ kind: "playing", state: next });
  }

  function cancel(reason: CancelKind) {
    clearGame();
    setScreen({ kind: "cancelled", reason });
  }

  async function startJudgement() {
    if (judgingRef.current) return;
    judgingRef.current = true;

    const judging = startJudging(state);
    update(judging);
    const round = currentRound(judging);
    if (!round) throw new Error("No round to judge.");
    const outfitIds = roundOutfitIds(round.picks);
    const themeId = currentTheme(judging).id;

    const controller = new AbortController();
    abortRef.current = controller;
    let outcome: JudgeOutcome;
    try {
      outcome = await requestJudgement(themeId, outfitIds, controller.signal);
    } catch {
      outcome = { kind: "cancelled" };
    } finally {
      judgingRef.current = false;
      abortRef.current = null;
    }
    // 심사 중 화면을 떠났으면(뒤로 가기 등) 다시 심사하지 않고 게임을 취소한다.
    // 화면이 아예 사라졌다면 setState는 무시되고 저장 키만 지워진다.
    if (controller.signal.aborted) {
      cancel("cancelled");
      return;
    }

    if (outcome.kind === "success") update(applyResult(judging, outcome.result));
    else cancel(outcome.kind);
  }

  const phaseKey = `${state.phase}-${state.rounds.length}`;

  // 심사 연출 공유 채팅은 게임 하나 동안 이어진다(메모리에만, 저장하지 않음).
  return <EmoteReactionsProvider participants={state.participants}>{renderPhase()}</EmoteReactionsProvider>;

  function renderPhase() {
    switch (state.phase) {
      case "matching":
        return <MatchingPhase key={phaseKey} participants={state.participants} onDone={() => update(finishMatching(state))} />;
      case "theme":
        return <ThemePhase key={phaseKey} state={state} onStart={() => update(startPicking(state))} />;
      case "pick":
        return (
          <PickPhase
            key={phaseKey}
            state={state}
            onPick={(participantId: ParticipantId, outfitId: string) => update(setPick(state, participantId, outfitId))}
            onFillEmpty={() => update(fillEmptyPicks(state))}
            onStartJudging={() => void startJudgement()}
          />
        );
      case "judging":
        return <JudgingPhase key={phaseKey} />;
      case "reveal":
        return (
          <RevealPhase
            key={phaseKey}
            state={state}
            onDone={() => {
              const next = finishReveal(state);
              // 마지막 라운드까지 마치고 시상대로 가면 일일 보상 1번을 쓴다(같은 게임은 한 번만).
              if (next.phase === "podium") recordGameReward(next);
              update(next);
            }}
          />
        );
      case "standings":
        return <StandingsPhase key={phaseKey} state={state} onNext={() => update(nextRound(state))} />;
      case "podium":
        return (
          <PodiumPhase
            key={phaseKey}
            state={state}
            onHome={() => {
              clearGame();
              router.push("/");
            }}
          />
        );
    }
  }
}
