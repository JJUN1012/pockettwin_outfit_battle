"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { EmoteId } from "../../../../data/emotes";
import {
  balloonPlacement,
  claimEmoteFloat,
  MAX_BALLOONS,
  planScoreReactions,
  planSubjectOutro,
  type BalloonPlacement,
  type BotEmote,
  type FloatedEmotes,
} from "../../../../lib/game/emote-reactions";
import type { Participant, ParticipantId } from "../../../../lib/game/types";

/*
 * 심사 연출 이모티콘 반응 상태(게임 하나 동안, 메모리에만). 심사 연출 화면은 참가자마다 다시 마운트되므로
 * 떠오르는 풍선·이번 참가자 동안 떠오른 이모티콘·아래 점수판에서 고른 탭은 모두 여기(게임 화면 맨 위)에 둔다.
 * - 참가자 한 명이 심사받는 동안 이모티콘 종류마다 처음 보낸 사람 것 하나만 떠오른다(claimEmoteFloat).
 *   다음 참가자가 무대에 오르면(subject 사건) 다시 비운다.
 * - 가상 상대의 반응은 심사 연출이 알려 주는 사건(팻말 공개·연출 끝)에 맞춰 예약하고,
 *   다음 참가자로 넘어가거나 심사 연출 화면을 떠나면 남은 예약을 취소한다.
 */
export type Balloon = { id: number; emoteId: EmoteId; senderId: ParticipantId; createdAt: number } & BalloonPlacement;

/** 심사 연출이 알리는 사건. key는 라운드·참가자별로 달라 StrictMode 등으로 두 번 와도 한 번만 반응한다. */
export type ShowEvent =
  | { type: "subject"; key: string; subjectId: ParticipantId }
  | { type: "score"; key: string; subjectId: ParticipantId; score: number }
  | { type: "done"; key: string; subjectId: ParticipantId; total: number };

/** 아래 점수판에서 보여 줄 칸: 점수(누적 총점) 또는 이모티콘 버튼. */
export type PanelTab = "score" | "emote";

type EmoteContextValue = {
  participants: readonly Participant[];
  playerId: ParticipantId;
  balloons: readonly Balloon[];
  /** 이번 참가자 동안 떠오른 이모티콘과 처음 보낸 사람. */
  floated: FloatedEmotes;
  tab: PanelTab;
  setTab: (tab: PanelTab) => void;
  /**
   * 점수판이 참가자마다 다시 만들어질 때 키보드 초점을 이어 준다. 사라지는 점수판 안에 초점이 있었으면
   * 그 버튼의 data-focus-key를 적어 두고(rememberPanelFocus), 새 점수판이 꺼내 같은 버튼에 초점을 돌려준다(takePanelFocus).
   */
  rememberPanelFocus: (key: string | null) => void;
  takePanelFocus: () => string | null;
  /** 플레이어가 이모티콘을 보낸다. 이번 참가자 동안 이미 떠오른 종류면 띄우지 않고 false. */
  sendEmote: (emoteId: EmoteId) => boolean;
  notifyShow: (event: ShowEvent) => void;
  cancelPending: () => void;
};

const EmoteContext = createContext<EmoteContextValue | null>(null);

export function useEmoteReactions(): EmoteContextValue {
  const value = useContext(EmoteContext);
  if (!value) throw new Error("useEmoteReactions must be used inside EmoteReactionsProvider.");
  return value;
}

/** 이모티콘 반응이 없는 화면에서도 쓸 수 있게(없으면 null). */
export function useOptionalEmoteReactions(): EmoteContextValue | null {
  return useContext(EmoteContext);
}

export function EmoteReactionsProvider({ participants, children }: { participants: readonly Participant[]; children: ReactNode }) {
  const playerId = participants.find(({ isPlayer }) => isPlayer)?.participantId ?? "p1";
  const [balloons, setBalloons] = useState<Balloon[]>([]);
  const [floated, setFloated] = useState<FloatedEmotes>(() => new Map());
  const [tab, setTab] = useState<PanelTab>("score");
  const panelFocusRef = useRef<string | null>(null);
  const rememberPanelFocus = useCallback((key: string | null) => {
    panelFocusRef.current = key;
  }, []);
  const takePanelFocus = useCallback(() => {
    const key = panelFocusRef.current;
    panelFocusRef.current = null;
    return key;
  }, []);

  const nextIdRef = useRef(1);
  const floatedRef = useRef<FloatedEmotes>(new Map());
  const subjectKeyRef = useRef<string | null>(null);
  const participantsRef = useRef(participants);
  const botTimersRef = useRef(new Set<ReturnType<typeof setTimeout>>());
  /** 풍선 지우기 타이머(화면 연출용, 게임을 떠날 때만 정리). */
  const uiTimersRef = useRef(new Set<ReturnType<typeof setTimeout>>());
  const handledRef = useRef(new Set<string>());

  useEffect(() => {
    participantsRef.current = participants;
  }, [participants]);

  useEffect(() => {
    const botTimers = botTimersRef.current;
    const uiTimers = uiTimersRef.current;
    return () => {
      botTimers.forEach(clearTimeout);
      uiTimers.forEach(clearTimeout);
      botTimers.clear();
      uiTimers.clear();
    };
  }, []);

  const clearBotTimers = useCallback(() => {
    botTimersRef.current.forEach(clearTimeout);
    botTimersRef.current.clear();
  }, []);

  /** 이모티콘을 보낸다. 이번 참가자 동안 처음 나온 종류일 때만 풍선으로 띄운다. */
  const post = useCallback((senderId: ParticipantId, emoteId: EmoteId) => {
    const next = claimEmoteFloat(floatedRef.current, emoteId, senderId);
    if (!next) return false;
    floatedRef.current = next;
    setFloated(next);
    const id = nextIdRef.current++;
    const balloon: Balloon = { id, emoteId, senderId, createdAt: performance.now(), ...balloonPlacement() };
    setBalloons((list) => [...list.slice(Math.max(0, list.length - MAX_BALLOONS + 1)), balloon]);
    const timer = setTimeout(() => {
      uiTimersRef.current.delete(timer);
      setBalloons((list) => list.filter((item) => item.id !== id));
    }, balloon.durationMs + 100);
    uiTimersRef.current.add(timer);
    return true;
  }, []);

  const schedule = useCallback(
    (actions: readonly BotEmote[]) => {
      for (const { delayMs, senderId, emoteId } of actions) {
        const timer = setTimeout(() => {
          botTimersRef.current.delete(timer);
          post(senderId, emoteId);
        }, delayMs);
        botTimersRef.current.add(timer);
      }
    },
    [post],
  );

  const sendEmote = useCallback((emoteId: EmoteId) => post(playerId, emoteId), [playerId, post]);

  const notifyShow = useCallback(
    (event: ShowEvent) => {
      if (event.type === "subject") {
        // 새 참가자: 떠오른 이모티콘 목록을 비우고, 앞 참가자에게 예약해 둔 반응은 취소한다
        // (늦게 와서 새 참가자의 이모티콘 자리를 차지하지 않게).
        if (subjectKeyRef.current !== event.key) {
          subjectKeyRef.current = event.key;
          clearBotTimers();
          floatedRef.current = new Map();
          setFloated(floatedRef.current);
        }
        return;
      }
      const key = `${event.type}:${event.key}`;
      if (handledRef.current.has(key)) return;
      handledRef.current.add(key);
      const list = participantsRef.current;
      if (event.type === "score") schedule(planScoreReactions(list, event.subjectId, event.score));
      else schedule(planSubjectOutro(list, event.subjectId, event.total));
    },
    [clearBotTimers, schedule],
  );

  // 심사 연출을 떠날 때: 남은 반응 예약을 지우고, 같은 사건이 다시 오면(StrictMode의 다시 마운트 등) 다시 반응하게 한다.
  // 다음 라운드의 첫 참가자는 다시 빈 목록에서 시작한다.
  const cancelPending = useCallback(() => {
    clearBotTimers();
    handledRef.current.clear();
    subjectKeyRef.current = null;
  }, [clearBotTimers]);

  const value = useMemo<EmoteContextValue>(
    () => ({ participants, playerId, balloons, floated, tab, setTab, rememberPanelFocus, takePanelFocus, sendEmote, notifyShow, cancelPending }),
    [participants, playerId, balloons, floated, tab, rememberPanelFocus, takePanelFocus, sendEmote, notifyShow, cancelPending],
  );

  return <EmoteContext.Provider value={value}>{children}</EmoteContext.Provider>;
}
