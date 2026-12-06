"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent } from "react";
import { playSfx } from "../../../lib/sound/engine";
import { JudgeAvatar } from "./judge-avatar";
import { Screen } from "./screen";
import { useMusic } from "./sound";

export type CancelKind = "cancelled" | "rate_limited";

const AUTO_HOME_MS = 3000;

const MESSAGES: Record<CancelKind, string> = {
  cancelled: "심사위원들이 결론을 내리지 못했어요. 이번 게임은 취소되었습니다.",
  rate_limited: "잠시 후 다시 시도해 주세요.",
};

export function CancelNotice({ kind }: { kind: CancelKind }) {
  useMusic(null);
  const router = useRouter();
  // 취소된 /game 기록을 홈으로 교체한다. push면 뒤로 가기가 보존된 취소 화면으로 돌아가 안내와 이동이 반복된다.
  const goHome = useEffectEvent(() => router.replace("/"));

  useEffect(() => {
    const timer = setTimeout(goHome, AUTO_HOME_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => playSfx(kind === "rate_limited" ? "limit" : "cancel"), 0);
    return () => clearTimeout(timer);
  }, [kind]);

  return (
    <Screen
      center
      bottom={
        <button
          type="button"
          onClick={() => {
            playSfx("home");
            router.replace("/");
          }}
          className="ui-btn w-full text-lg"
        >
          처음으로
        </button>
      }
    >
      <div role="alert" className="ui-card animate-rise-in px-6 pb-8 pt-7 text-center">
        <div className="mx-auto mb-4 flex justify-center gap-1" aria-hidden>
          <JudgeAvatar judgeId="theme" className="h-16 w-16 origin-bottom animate-ponder" />
          <JudgeAvatar judgeId="story" className="h-16 w-16 origin-bottom animate-ponder [animation-delay:-1.1s]" />
        </div>
        <p className="ui-label text-rose">Show cancelled</p>
        <p className="mt-3 font-display text-lg leading-relaxed">{MESSAGES[kind]}</p>
        <p className="mt-2 text-sm text-ink-soft">잠시 후 처음 화면으로 이동해요.</p>
      </div>
    </Screen>
  );
}
