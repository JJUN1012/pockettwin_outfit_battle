"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent } from "react";
import { playSfx } from "../../../lib/sound/engine";
import { JudgeCanvas } from "./judge-rig/judge-canvas";
import { Screen } from "./screen";
import { useMusic } from "./sound";

export type CancelKind = "cancelled" | "rate_limited";

const AUTO_HOME_MS = 3000;
/** 갸웃 위상: 두 심사위원이 서로 반대로 기운다(2.2초 주기에서 1.1초 어긋남). */
const CANCEL_JUDGES = [
  { judgeId: "theme", ponderOffset: 0 },
  { judgeId: "story", ponderOffset: -Math.PI },
] as const;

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
        {/* 두 심사위원이 고개를 갸웃한다(캐릭터 전체가 아래 가운데를 축으로 기운다). 기울어도 잘린 아래 끝이
            비뚤게 보이지 않도록 아래쪽을 부드럽게 흐린다. */}
        <div className="mx-auto mb-3 flex justify-center" aria-hidden>
          {CANCEL_JUDGES.map(({ judgeId, ponderOffset }) => (
            <JudgeCanvas
              key={judgeId}
              judgeId={judgeId}
              set="free"
              options={{ crop: [0.05, 0.02, 0.95, 0.8], pad: 0.03, light: 0.5, mode: "ponder", ponderOffset }}
              className="aspect-[0.96/0.84] w-[7.4rem] [mask-image:linear-gradient(#000_78%,transparent_99%)]"
            />
          ))}
        </div>
        <p className="ui-label text-rose">Show cancelled</p>
        <p className="mt-3 font-display text-lg leading-relaxed">{MESSAGES[kind]}</p>
        <p className="mt-2 text-sm text-ink-soft">잠시 후 처음 화면으로 이동해요.</p>
      </div>
    </Screen>
  );
}
