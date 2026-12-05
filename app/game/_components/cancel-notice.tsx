"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent } from "react";
import { JudgeAvatar } from "./judge-avatar";
import { Screen } from "./screen";

export type CancelKind = "cancelled" | "rate_limited";

const AUTO_HOME_MS = 3000;

const MESSAGES: Record<CancelKind, string> = {
  cancelled: "심사위원들이 결론을 내리지 못했어요. 이번 게임은 취소되었습니다.",
  rate_limited: "잠시 후 다시 시도해 주세요.",
};

export function CancelNotice({ kind }: { kind: CancelKind }) {
  const router = useRouter();
  // 취소된 /game 기록을 홈으로 교체한다. push면 뒤로 가기가 보존된 취소 화면으로 돌아가 안내와 이동이 반복된다.
  const goHome = useEffectEvent(() => router.replace("/"));

  useEffect(() => {
    const timer = setTimeout(goHome, AUTO_HOME_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <Screen
      center
      bottom={
        <button type="button" onClick={() => router.replace("/")} className="pt-btn w-full py-4 text-xl">
          처음으로
        </button>
      }
    >
      <div role="alert" className="pt-card animate-pop-in px-5 pb-7 pt-6 text-center">
        <div className="mx-auto mb-3 flex justify-center gap-1" aria-hidden>
          <JudgeAvatar judgeId="theme" className="h-20 w-20 animate-tilt" />
          <JudgeAvatar judgeId="story" className="h-20 w-20 animate-tilt [animation-delay:0.3s]" />
        </div>
        <p className="text-xl leading-relaxed text-ink">{MESSAGES[kind]}</p>
        <p className="mt-2 text-sm text-foreground/60">잠시 후 처음 화면으로 이동해요.</p>
      </div>
    </Screen>
  );
}
