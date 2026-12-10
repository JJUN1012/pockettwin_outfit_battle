"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { EMOTES, findEmote, type Emote } from "../../../../data/emotes";
import { EMOTE_COOLDOWN_MS, MAX_TEXT_LENGTH } from "../../../../lib/game/chat";
import { ParticipantAvatar } from "../participant-avatar";
import { usePrefersReducedMotion } from "../use-count-up";
import { useEmoteChat, type Balloon, type ChatMessage } from "./chat-provider";
import "./emote-chat.css";

/**
 * 쇼 화면(런웨이·심사석) 안에 겹치는 공유 채팅 층.
 * - 풍선 이모티콘: 누가 이모티콘을 보내면 무대 높이에서 떠올라 헬륨 풍선처럼 흔들리며 올라가 사라진다.
 * - 떠 있는 채팅 버튼: 오른쪽 아래 사진기자 카메라 바로 위(아래 TOTAL 카드 위쪽). 안 읽은 메시지 수를 표시한다.
 * - 채팅 창: 버튼 위로 떠오르는 창. 메시지 목록, 이모티콘 10개(쿨타임 1초), 글 입력.
 * 쇼 화면 밖으로 나가지 않으며 점수 카운터·팻말 계산에는 관여하지 않는다.
 */
/**
 * 쇼 화면 틀(frame) 위에 그대로 겹치는 공유 채팅 층: 풍선 이모티콘 + 채팅 버튼·창.
 * 틀은 참가자마다 새로 만들어지지만 이 층은 바깥에 남아 있어서, 참가자가 바뀌어도 채팅 창이 다시 그려지지 않는다.
 * 틀의 화면 위치를 따라가며(fixed), 틀처럼 둥근 모서리로 풍선을 잘라 낸다. 커튼(z-50)보다 아래에 둔다.
 */
export function ChatLayer({ frame }: { frame: HTMLElement | null }) {
  const [rect, setRect] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    if (!frame) return;
    const update = () => {
      const { left, top, width, height } = frame.getBoundingClientRect();
      setRect((previous) =>
        previous && previous.left === left && previous.top === top && previous.width === width && previous.height === height
          ? previous
          : { left, top, width, height },
      );
    };
    // ResizeObserver는 observe 직후 한 번 알려 주므로 처음 위치도 여기서 정해진다.
    const observer = new ResizeObserver(update);
    observer.observe(frame);
    observer.observe(document.documentElement);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [frame]);
  if (!rect) return null;
  return (
    <div className="chat-layer" style={rect}>
      <BalloonLayer />
      <ChatDock />
    </div>
  );
}

function BalloonLayer() {
  const { balloons } = useEmoteChat();
  const reducedMotion = usePrefersReducedMotion();
  return (
    <div className="pointer-events-none absolute inset-0 z-[15] overflow-hidden" aria-hidden>
      {balloons.map((balloon) => (
        <FloatingEmote key={balloon.id} balloon={balloon} reducedMotion={reducedMotion} />
      ))}
    </div>
  );
}

function FloatingEmote({ balloon, reducedMotion }: { balloon: Balloon; reducedMotion: boolean }) {
  const riseRef = useRef<HTMLDivElement>(null);
  const swayRef = useRef<HTMLSpanElement>(null);
  const emote = findEmote(balloon.emoteId);
  // 참가자 화면이 바뀌어 다시 그려져도 풍선이 처음부터 다시 오르지 않게, 이미 지난 시간만큼 애니메이션을 앞당긴다.
  useLayoutEffect(() => {
    const elapsed = Math.max(0, performance.now() - balloon.createdAt);
    for (const element of [riseRef.current, swayRef.current]) {
      if (element) element.style.animationDelay = `${-elapsed}ms`;
    }
  }, [balloon.createdAt]);
  if (!emote) return null;
  return (
    <div
      ref={riseRef}
      className={reducedMotion ? "emote-balloon-still" : "emote-balloon-rise"}
      style={{ left: `${balloon.x}%`, animationDuration: `${reducedMotion ? 900 : balloon.durationMs}ms` }}
    >
      <span
        ref={swayRef}
        className={reducedMotion ? "emote-balloon-body" : "emote-balloon-body emote-balloon-sway"}
        style={{
          ["--drift" as string]: `${balloon.drift * 14}px`,
          ["--tilt" as string]: `${balloon.drift * -9}deg`,
          ["--scale" as string]: balloon.scale,
          animationDuration: `${Math.round(balloon.durationMs / 2.2)}ms`,
        }}
      >
        <span className="emote-balloon-char">{emote.char}</span>
        <span className="emote-balloon-string" />
      </span>
    </div>
  );
}

function ChatDock() {
  const { open, setOpen, unread } = useEmoteChat();
  const panelId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  return (
    <>
      {open && <ChatPanel id={panelId} onClose={close} />}
      <button
        ref={buttonRef}
        type="button"
        aria-label={unread ? `공유 채팅 열기, 안 읽은 메시지 ${unread}개` : open ? "공유 채팅 닫기" : "공유 채팅 열기"}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen(!open)}
        className={`chat-fab absolute right-3 z-30 flex size-12 items-center justify-center rounded-full text-cream ${open ? "is-open" : ""}`}
      >
        {open ? (
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-hidden>
            <path d="M12 3.5c-4.97 0-9 3.3-9 7.36 0 2.33 1.33 4.4 3.4 5.75L5.6 20.5l4.3-2.33c.68.12 1.38.19 2.1.19 4.97 0 9-3.3 9-7.36S16.97 3.5 12 3.5Z" />
            <circle cx="8.2" cy="10.9" r="1.25" fill="#2a1430" />
            <circle cx="12" cy="10.9" r="1.25" fill="#2a1430" />
            <circle cx="15.8" cy="10.9" r="1.25" fill="#2a1430" />
          </svg>
        )}
        {!open && unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rose px-1 text-[0.65rem] font-bold leading-none text-cream shadow">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
    </>
  );
}

function ChatPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const { participants, playerId, messages, draft, setDraft, sendText } = useEmoteChat();
  const listRef = useRef<HTMLOListElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const stickToBottomRef = useRef(true);
  const lastMessageId = messages.at(-1)?.id;
  const byId = new Map(participants.map((participant) => [participant.participantId, participant]));

  // 새 메시지가 오면 맨 아래를 보고 있을 때만 따라 내려간다(위로 올려 읽는 중이면 그대로 둔다).
  // 개수가 아니라 마지막 메시지로 판단한다(최대 개수에 닿으면 오래된 것이 빠져 개수가 그대로다).
  useLayoutEffect(() => {
    const list = listRef.current;
    if (list && stickToBottomRef.current) list.scrollTop = list.scrollHeight;
  }, [lastMessageId]);

  // 창이 열리면 키보드 초점을 창으로 옮긴다(입력칸이 아니라 창 자체: 휴대폰 자판이 갑자기 올라오지 않게).
  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (sendText(draft)) {
      setDraft("");
      stickToBottomRef.current = true;
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // 한글 조합 중 Enter는 글자 확정이므로 보내지 않는다.
    if (event.key === "Enter" && event.nativeEvent.isComposing) event.preventDefault();
  }

  return (
    <section
      ref={panelRef}
      id={id}
      role="dialog"
      aria-label="참가자 공유 채팅"
      tabIndex={-1}
      // Escape는 초점이 채팅 안에 있을 때만 채팅을 닫는다(다른 떠 있는 창과 겹쳐 함께 닫히지 않게).
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onClose();
      }}
      className="chat-panel absolute right-3 z-30 flex flex-col overflow-hidden rounded-[1.4rem] text-cream outline-none"
    >
      <header className="flex items-center gap-2 border-b border-white/10 px-3.5 py-2.5">
        <span className="ui-label text-[0.6rem] text-gold">Live chat</span>
        <span className="text-xs text-cream/60">참가자 {participants.length}명</span>
        <button type="button" onClick={onClose} aria-label="채팅 닫기" className="ml-auto flex size-7 items-center justify-center rounded-full bg-white/10 text-cream/80">
          <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </header>

      <ol
        ref={listRef}
        onScroll={(event) => {
          const list = event.currentTarget;
          stickToBottomRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < 24;
        }}
        className="chat-scroll flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-3 py-2.5"
        aria-live="polite"
        aria-relevant="additions"
      >
        {messages.length === 0 && <li className="m-auto text-center text-xs text-cream/45">심사를 보면서 이야기를 나눠 보세요</li>}
        {messages.map((message) => {
          const sender = byId.get(message.senderId);
          return sender ? <MessageRow key={message.id} message={message} mine={message.senderId === playerId} name={sender.isPlayer ? "나" : sender.name} sender={sender} /> : null;
        })}
      </ol>

      <EmoteGrid />

      <form onSubmit={submit} className="flex items-center gap-1.5 border-t border-white/10 px-2.5 py-2">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          maxLength={MAX_TEXT_LENGTH}
          placeholder="메시지 보내기"
          aria-label="보낼 메시지"
          enterKeyHint="send"
          className="min-w-0 flex-1 rounded-full bg-white/10 px-3.5 py-2 text-sm text-cream placeholder:text-cream/40 focus:bg-white/15 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          aria-label="보내기"
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-rose text-cream transition disabled:bg-white/10 disabled:text-cream/35"
        >
          <svg viewBox="0 0 24 24" className="size-4" fill="currentColor" aria-hidden>
            <path d="M3.4 20.6 21 12 3.4 3.4l.02 6.7L15 12 3.42 13.9z" />
          </svg>
        </button>
      </form>
    </section>
  );
}

function MessageRow({ message, mine, name, sender }: { message: ChatMessage; mine: boolean; name: string; sender: Parameters<typeof ParticipantAvatar>[0]["participant"] }) {
  const emote = message.kind === "emote" ? findEmote(message.emoteId) : undefined;
  return (
    <li className={`chat-message flex items-end gap-1.5 ${mine ? "flex-row-reverse" : ""}`}>
      {!mine && <ParticipantAvatar participant={sender} size="sm" className="!h-6 !w-6 !text-xs" />}
      <div className={`flex min-w-0 max-w-[78%] flex-col ${mine ? "items-end" : "items-start"}`}>
        {!mine && <span className="mb-0.5 px-1 text-[0.62rem] text-cream/55">{name}</span>}
        {emote ? (
          <span className="text-[1.65rem] leading-none" role="img" aria-label={`${name}: ${emote.label}`}>
            {emote.char}
          </span>
        ) : (
          <span className={`break-words rounded-2xl px-3 py-1.5 text-[0.8rem] leading-snug ${mine ? "rounded-br-md bg-rose text-cream" : "rounded-bl-md bg-white/12 text-cream"}`}>
            {message.kind === "text" ? message.text : null}
          </span>
        )}
      </div>
    </li>
  );
}

function EmoteGrid() {
  const { cooling, lastEmoteAt, sendEmote } = useEmoteChat();
  return (
    <div className="grid grid-cols-5 gap-1.5 border-t border-white/10 px-2.5 py-2" role="group" aria-label="이모티콘 보내기">
      {EMOTES.map((emote) => (
        <EmoteButton key={emote.id} emote={emote} cooling={cooling.has(emote.id)} usedAt={lastEmoteAt[emote.id]} onSend={() => sendEmote(emote.id)} />
      ))}
    </div>
  );
}

/**
 * 이모티콘 버튼. 보내면 1초 동안 옅은 색으로 바뀌고, 아래에서부터 원래 색이 다시 차오르며 남은 쿨타임을 보여 준다.
 * (쿨타임 표시는 정보이므로 동작 줄이기에서도 그대로 채운다.)
 */
function EmoteButton({ emote, cooling, usedAt, onSend }: { emote: Emote; cooling: boolean; usedAt?: number; onSend: () => void }) {
  const fillRef = useRef<HTMLSpanElement>(null);
  // 다시 그려져도(참가자 화면 전환) 차오르는 위치를 이어서 그린다.
  useLayoutEffect(() => {
    if (!cooling || usedAt === undefined || !fillRef.current) return;
    fillRef.current.style.animationDelay = `${-Math.min(EMOTE_COOLDOWN_MS, performance.now() - usedAt)}ms`;
  }, [cooling, usedAt]);
  return (
    <button
      type="button"
      onClick={onSend}
      disabled={cooling}
      aria-label={cooling ? `${emote.label} (잠시 뒤 다시 보낼 수 있어요)` : emote.label}
      title={emote.label}
      className={`emote-key relative flex aspect-[5/4] items-center justify-center overflow-hidden rounded-xl ${cooling ? "is-cooling" : ""}`}
    >
      <span className="emote-key-char" aria-hidden>
        {emote.char}
      </span>
      {cooling && (
        <span key={usedAt} ref={fillRef} className="emote-key-fill" style={{ animationDuration: `${EMOTE_COOLDOWN_MS}ms` }} aria-hidden>
          <span className="emote-key-char">{emote.char}</span>
        </span>
      )}
    </button>
  );
}
