"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { EmoteId } from "../../../../data/emotes";
import {
  balloonPlacement,
  cooldownRemaining,
  EMOTE_COOLDOWN_MS,
  MAX_BALLOONS,
  MAX_MESSAGES,
  normalizeChatText,
  planEchoEmote,
  planReplyToPlayer,
  planScoreReactions,
  planSubjectIntro,
  planSubjectOutro,
  type BalloonPlacement,
  type BotAction,
  type ChatPayload,
} from "../../../../lib/game/chat";
import type { Participant, ParticipantId } from "../../../../lib/game/types";

/*
 * 심사 연출 공유 채팅 상태(게임 하나 동안, 메모리에만). 심사 연출 화면은 참가자마다 다시 마운트되므로
 * 메시지·열림 상태·쓰던 글·쿨타임·떠오르는 풍선은 모두 여기(게임 화면 맨 위)에 둔다.
 * 가상 상대의 반응은 심사 연출이 알려 주는 사건(참가자 등장·팻말 공개·연출 끝)에 맞춰 예약하고,
 * 심사 연출 화면을 떠나면 남은 예약을 모두 취소한다.
 */
export type ChatMessage = { id: number; senderId: ParticipantId } & ChatPayload;
export type Balloon = { id: number; emoteId: EmoteId; senderId: ParticipantId; createdAt: number } & BalloonPlacement;

/** 심사 연출이 채팅에 알리는 사건. key는 라운드·참가자별로 달라 StrictMode 등으로 두 번 와도 한 번만 반응한다. */
export type ShowEvent =
  | { type: "subject"; key: string; subjectId: ParticipantId }
  | { type: "score"; key: string; subjectId: ParticipantId; score: number }
  | { type: "done"; key: string; subjectId: ParticipantId; total: number };

type ChatContextValue = {
  participants: readonly Participant[];
  playerId: ParticipantId;
  messages: readonly ChatMessage[];
  balloons: readonly Balloon[];
  open: boolean;
  unread: number;
  draft: string;
  /** 이모티콘별 플레이어가 마지막으로 보낸 시각(performance.now). 쿨타임 표시를 이어 그릴 때 쓴다. */
  lastEmoteAt: Readonly<Partial<Record<EmoteId, number>>>;
  /** 플레이어가 지금 쿨타임 중인 이모티콘. */
  cooling: ReadonlySet<EmoteId>;
  setOpen: (open: boolean) => void;
  setDraft: (draft: string) => void;
  sendText: (text: string) => boolean;
  sendEmote: (emoteId: EmoteId) => boolean;
  notifyShow: (event: ShowEvent) => void;
  cancelPending: () => void;
};

const ChatContext = createContext<ChatContextValue | null>(null);

export function useEmoteChat(): ChatContextValue {
  const value = useContext(ChatContext);
  if (!value) throw new Error("useEmoteChat must be used inside EmoteChatProvider.");
  return value;
}

/** 채팅이 없는 화면에서도 심사 연출 사건을 보낼 수 있게(없으면 아무것도 하지 않음). */
export function useOptionalEmoteChat(): ChatContextValue | null {
  return useContext(ChatContext);
}

export function EmoteChatProvider({ participants, children }: { participants: readonly Participant[]; children: ReactNode }) {
  const playerId = participants.find(({ isPlayer }) => isPlayer)?.participantId ?? "p1";
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [balloons, setBalloons] = useState<Balloon[]>([]);
  const [open, setOpenState] = useState(false);
  const [unread, setUnread] = useState(0);
  const [draft, setDraft] = useState("");
  const [lastEmoteAt, setLastEmoteAt] = useState<Partial<Record<EmoteId, number>>>({});
  const [cooling, setCooling] = useState<ReadonlySet<EmoteId>>(() => new Set());

  const nextIdRef = useRef(1);
  const openRef = useRef(false);
  const participantsRef = useRef(participants);
  const botTimersRef = useRef(new Set<ReturnType<typeof setTimeout>>());
  /** 풍선 지우기·쿨타임 끝내기 타이머(화면 연출용, 게임을 떠날 때만 정리). */
  const uiTimersRef = useRef(new Set<ReturnType<typeof setTimeout>>());
  const handledRef = useRef(new Set<string>());
  /** 보낸 사람·이모티콘별 마지막 전송 시각. 가상 상대도 쿨타임을 지킨다. */
  const sentAtRef = useRef(new Map<string, number>());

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

  const post = useCallback((senderId: ParticipantId, payload: ChatPayload) => {
    const now = performance.now();
    if (payload.kind === "emote") {
      const key = `${senderId}:${payload.emoteId}`;
      if (cooldownRemaining(sentAtRef.current.get(key), now) > 0) return false;
      sentAtRef.current.set(key, now);
    }
    const id = nextIdRef.current++;
    const message = { id, senderId, ...payload } as ChatMessage;
    setMessages((list) => (list.length >= MAX_MESSAGES ? [...list.slice(list.length - MAX_MESSAGES + 1), message] : [...list, message]));
    if (!openRef.current) setUnread((count) => count + 1);
    if (payload.kind === "emote") {
      const balloon: Balloon = { id, emoteId: payload.emoteId, senderId, createdAt: now, ...balloonPlacement() };
      setBalloons((list) => [...list.slice(Math.max(0, list.length - MAX_BALLOONS + 1)), balloon]);
      const timer = setTimeout(() => {
        uiTimersRef.current.delete(timer);
        setBalloons((list) => list.filter((item) => item.id !== id));
      }, balloon.durationMs + 100);
      uiTimersRef.current.add(timer);
    }
    return true;
  }, []);

  const schedule = useCallback(
    (actions: readonly BotAction[]) => {
      for (const { delayMs, senderId, ...payload } of actions) {
        const timer = setTimeout(() => {
          botTimersRef.current.delete(timer);
          post(senderId, payload as ChatPayload);
        }, delayMs);
        botTimersRef.current.add(timer);
      }
    },
    [post],
  );

  const setOpen = useCallback((next: boolean) => {
    openRef.current = next;
    setOpenState(next);
    if (next) setUnread(0);
  }, []);

  const sendText = useCallback(
    (text: string) => {
      const clean = normalizeChatText(text);
      if (!clean) return false;
      post(playerId, { kind: "text", text: clean });
      schedule(planReplyToPlayer(participantsRef.current, clean));
      return true;
    },
    [playerId, post, schedule],
  );

  const sendEmote = useCallback(
    (emoteId: EmoteId) => {
      if (!post(playerId, { kind: "emote", emoteId })) return false;
      setLastEmoteAt((previous) => ({ ...previous, [emoteId]: performance.now() }));
      setCooling((previous) => new Set(previous).add(emoteId));
      const timer = setTimeout(() => {
        uiTimersRef.current.delete(timer);
        setCooling((previous) => {
          const next = new Set(previous);
          next.delete(emoteId);
          return next;
        });
      }, EMOTE_COOLDOWN_MS);
      uiTimersRef.current.add(timer);
      schedule(planEchoEmote(participantsRef.current, emoteId));
      return true;
    },
    [playerId, post, schedule],
  );

  const notifyShow = useCallback(
    (event: ShowEvent) => {
      const key = `${event.type}:${event.key}`;
      if (handledRef.current.has(key)) return;
      handledRef.current.add(key);
      const list = participantsRef.current;
      if (event.type === "subject") schedule(planSubjectIntro(list, event.subjectId));
      else if (event.type === "score") schedule(planScoreReactions(list, event.subjectId, event.score));
      else schedule(planSubjectOutro(list, event.subjectId, event.total));
    },
    [schedule],
  );

  // 심사 연출을 떠날 때: 남은 반응 예약을 지우고, 같은 사건이 다시 오면(StrictMode의 다시 마운트 등) 다시 반응하게 한다.
  const cancelPending = useCallback(() => {
    botTimersRef.current.forEach(clearTimeout);
    botTimersRef.current.clear();
    handledRef.current.clear();
  }, []);

  const value = useMemo<ChatContextValue>(
    () => ({
      participants,
      playerId,
      messages,
      balloons,
      open,
      unread,
      draft,
      lastEmoteAt,
      cooling,
      setOpen,
      setDraft,
      sendText,
      sendEmote,
      notifyShow,
      cancelPending,
    }),
    [participants, playerId, messages, balloons, open, unread, draft, lastEmoteAt, cooling, setOpen, sendText, sendEmote, notifyShow, cancelPending],
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}
