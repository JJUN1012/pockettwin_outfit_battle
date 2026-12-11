"use client";

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import { EMOTES, type Emote } from "../../../../data/emotes";
import { useOptionalEmoteReactions, useEmoteReactions, type PanelTab } from "./emote-provider";
import "./emote-reactions.css";

/**
 * 심사 연출 아래 점수판. 왼쪽 위 탭 두 개로 "점수"(참가자와 누적 총점, children)와 "이모티콘"(버튼 10개)을 바꿔 본다.
 * 고른 탭은 참가자가 바뀌어도 그대로다(상태는 EmoteReactionsProvider). 이모티콘 반응이 없는 화면에서는 점수만 보여 준다.
 * 점수 칸을 보고 있지 않아도 누적 총점 카운터는 그대로 올라간다(바꿔 보면 그 순간의 값이 보인다).
 * 점수판은 참가자마다 다시 만들어지므로, 그 안에 있던 키보드 초점을 새 점수판의 같은 버튼으로 옮겨 준다.
 */
export function ScoreEmotePanel({ children }: { children: ReactNode }) {
  const emotes = useOptionalEmoteReactions();
  const baseId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const rememberPanelFocus = emotes?.rememberPanelFocus;
  const takePanelFocus = emotes?.takePanelFocus;
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root || !rememberPanelFocus || !takePanelFocus) return;
    const key = takePanelFocus();
    if (key) root.querySelector<HTMLElement>(`[data-focus-key="${key}"]`)?.focus({ preventScroll: true });
    return () => {
      // 점수판이 사라지기 직전(아직 문서 안): 초점이 안에 있었으면 어느 버튼인지 적어 둔다.
      const active = document.activeElement;
      if (active instanceof HTMLElement && root.contains(active)) rememberPanelFocus(active.dataset.focusKey ?? null);
    };
  }, [rememberPanelFocus, takePanelFocus]);
  if (!emotes) {
    return <div className="mt-3 flex items-center gap-3 rounded-[1.5rem] bg-white/[0.07] px-3 py-2.5">{children}</div>;
  }
  const { tab, setTab } = emotes;
  const tabs: { id: PanelTab; label: string }[] = [
    { id: "score", label: "점수" },
    { id: "emote", label: "이모티콘" },
  ];
  return (
    <div ref={rootRef} className="mt-2.5">
      {/* 탭은 점수판 위 끝에 겹치지 않게 바로 위에 둔다(겹치면 점수판 안 내용이 위로 치우쳐 보인다). */}
      <div role="tablist" aria-label="점수판 보기" className="mb-1.5 flex gap-1 pl-3">
        {tabs.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            role="tab"
            data-focus-key={`tab-${id}`}
            id={`${baseId}-${id}-tab`}
            aria-selected={tab === id}
            aria-controls={`${baseId}-panel`}
            onClick={() => setTab(id)}
            className={`panel-tab ${tab === id ? "is-active" : ""}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id={`${baseId}-panel`}
        aria-labelledby={`${baseId}-${tab}-tab`}
        className="flex min-h-[4.75rem] items-center justify-center gap-3 rounded-[1.5rem] bg-white/[0.07] px-3 py-2.5"
      >
        {tab === "score" ? children : <EmoteRow />}
      </div>
    </div>
  );
}

function EmoteRow() {
  const { floated, participants, playerId, sendEmote } = useEmoteReactions();
  const nameOf = (id: string) => (id === playerId ? "내가" : `${participants.find(({ participantId }) => participantId === id)?.name ?? "누군가"}님이`);
  return (
    <div className="grid w-full grid-cols-10 gap-1" role="group" aria-label="이모티콘 보내기">
      {EMOTES.map((emote) => {
        const by = floated.get(emote.id);
        return <EmoteKey key={emote.id} emote={emote} usedBy={by ? nameOf(by) : null} onSend={() => sendEmote(emote.id)} />;
      })}
    </div>
  );
}

/**
 * 이모티콘 버튼. 이번 참가자 동안 이미 떠오른 종류는 흐려지고 눌러도 아무 일이 없다(다음 참가자에서 다시 켜진다).
 * 진짜 disabled 대신 aria-disabled를 써서, 누르거나 가상 상대가 먼저 띄워도 키보드 초점이 버튼에서 빠지지 않게 한다.
 */
function EmoteKey({ emote, usedBy, onSend }: { emote: Emote; usedBy: string | null; onSend: () => void }) {
  const label = usedBy ? `${emote.label} (이번 참가자에서 ${usedBy} 먼저 띄웠어요)` : `${emote.label} 띄우기`;
  return (
    <button
      type="button"
      data-focus-key={`emote-${emote.id}`}
      onClick={() => {
        if (!usedBy) onSend();
      }}
      aria-disabled={usedBy !== null}
      aria-label={label}
      title={label}
      className={`emote-key flex aspect-[4/5] items-center justify-center rounded-xl ${usedBy ? "is-used" : ""}`}
    >
      <span className="emote-key-char" aria-hidden>
        {emote.char}
      </span>
    </button>
  );
}
