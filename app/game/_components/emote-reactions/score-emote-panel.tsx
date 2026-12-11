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
  const { sendEmote } = useEmoteReactions();
  return (
    <div className="grid w-full grid-cols-10 gap-1" role="group" aria-label="이모티콘 보내기">
      {EMOTES.map((emote) => (
        <EmoteKey key={emote.id} emote={emote} onSend={() => sendEmote(emote.id)} />
      ))}
    </div>
  );
}

/** 누를 때마다 이모티콘을 보내고 프로필 말풍선의 표시 시간을 새로 잰다. */
function EmoteKey({ emote, onSend }: { emote: Emote; onSend: () => void }) {
  const label = `${emote.label} 보내기`;
  return (
    <button
      type="button"
      data-focus-key={`emote-${emote.id}`}
      onClick={onSend}
      aria-label={label}
      title={label}
      className="emote-key flex aspect-[4/5] items-center justify-center rounded-xl"
    >
      <span className="emote-key-char" aria-hidden>
        {emote.char}
      </span>
    </button>
  );
}
