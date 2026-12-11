"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { EmoteId } from "../../../../data/emotes";
import {
  clearEmoteBubble,
  EMOTE_BUBBLE_MS,
  planScoreReactions,
  planSubjectOutro,
  setEmoteBubble,
  type BotEmote,
  type EmoteBubbles,
} from "../../../../lib/game/emote-reactions";
import type { Participant, ParticipantId } from "../../../../lib/game/types";

/*
 * 심사 연출 이모티콘 반응 상태(게임 하나 동안, 메모리에만). 심사 연출 화면은 참가자마다 다시 마운트되므로
 * 프로필 말풍선과 아래 점수판에서 고른 탭은 게임 화면 맨 위에서 관리한다.
 * - 말풍선은 보낸 사람마다 가장 최근 이모티콘 하나를 4초간 보여 준다. 심사 대상이 바뀌어도 4초까지 유지한다.
 * - 가상 상대의 반응은 심사 연출이 알려 주는 사건(팻말 공개·연출 끝)에 맞춰 예약하고,
 *   다음 참가자로 넘어가거나 심사 연출 화면을 떠나면 남은 예약을 취소한다.
 */
/** 심사 연출이 알리는 사건. key는 라운드·참가자별로 달라 StrictMode 등으로 두 번 와도 한 번만 반응한다. */
export type ShowEvent =
  | { type: "subject"; key: string; subjectId: ParticipantId }
  | { type: "score"; key: string; subjectId: ParticipantId; score: number }
  | { type: "done"; key: string; subjectId: ParticipantId; total: number };

/** 아래 점수판에서 보여 줄 칸: 점수(누적 총점) 또는 이모티콘 버튼. */
export type PanelTab = "score" | "emote";

type EmoteContextValue = {
  bubbles: EmoteBubbles;
  tab: PanelTab;
  setTab: (tab: PanelTab) => void;
  /**
   * 점수판이 참가자마다 다시 만들어질 때 키보드 초점을 이어 준다. 사라지는 점수판 안에 초점이 있었으면
   * 그 버튼의 data-focus-key를 적어 두고(rememberPanelFocus), 새 점수판이 꺼내 같은 버튼에 초점을 돌려준다(takePanelFocus).
   */
  rememberPanelFocus: (key: string | null) => void;
  takePanelFocus: () => string | null;
  sendEmote: (emoteId: EmoteId) => void;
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
  const [bubbles, setBubbles] = useState<EmoteBubbles>(() => new Map());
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
  const subjectKeyRef = useRef<string | null>(null);
  const participantsRef = useRef(participants);
  const botTimersRef = useRef(new Set<ReturnType<typeof setTimeout>>());
  const bubbleTimersRef = useRef(new Map<ParticipantId, ReturnType<typeof setTimeout>>());
  const handledRef = useRef(new Set<string>());

  useEffect(() => {
    participantsRef.current = participants;
  }, [participants]);

  const clearBotTimers = useCallback(() => {
    botTimersRef.current.forEach(clearTimeout);
    botTimersRef.current.clear();
  }, []);

  const clearBubbleTimers = useCallback(() => {
    bubbleTimersRef.current.forEach(clearTimeout);
    bubbleTimersRef.current.clear();
  }, []);

  useEffect(() => () => {
    clearBotTimers();
    clearBubbleTimers();
  }, [clearBotTimers, clearBubbleTimers]);

  /** 보낸 사람의 말풍선을 교체하고 표시 시간을 새로 잰다. */
  const post = useCallback((senderId: ParticipantId, emoteId: EmoteId) => {
    const seq = nextIdRef.current++;
    const bubble = { emoteId, seq, sentAt: performance.now() };
    setBubbles((current) => setEmoteBubble(current, senderId, bubble));
    const timers = bubbleTimersRef.current;
    clearTimeout(timers.get(senderId));
    const timer = setTimeout(() => {
      if (timers.get(senderId) === timer) timers.delete(senderId);
      setBubbles((current) => clearEmoteBubble(current, senderId, seq));
    }, EMOTE_BUBBLE_MS);
    timers.set(senderId, timer);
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
        // 새 참가자가 무대에 오르면 앞 참가자에게 예약해 둔 반응을 취소한다.
        if (subjectKeyRef.current !== event.key) {
          subjectKeyRef.current = event.key;
          clearBotTimers();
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

  // 심사 연출을 떠날 때 반응과 예약을 정리한다. 다음 라운드에는 빈 말풍선 목록으로 시작한다.
  const cancelPending = useCallback(() => {
    clearBotTimers();
    clearBubbleTimers();
    setBubbles((current) => (current.size ? new Map() : current));
    handledRef.current.clear();
    subjectKeyRef.current = null;
  }, [clearBotTimers, clearBubbleTimers]);

  const value = useMemo<EmoteContextValue>(
    () => ({ bubbles, tab, setTab, rememberPanelFocus, takePanelFocus, sendEmote, notifyShow, cancelPending }),
    [bubbles, tab, rememberPanelFocus, takePanelFocus, sendEmote, notifyShow, cancelPending],
  );

  return <EmoteContext.Provider value={value}>{children}</EmoteContext.Provider>;
}
