import { currentTheme, roundNumber } from "../../../lib/game/flow";
import type { GameState } from "../../../lib/game/types";
import { JUDGE_IDS } from "../../../lib/judge/judges";
import { JudgeAvatar } from "./judge-avatar";
import { ThemeHud } from "./round-badge";
import { Screen } from "./screen";

/** 심사 대기: 무대 뒤 심사석에서 심사위원들이 고민하는 장면 */
export function JudgingPhase({ state }: { state: GameState }) {
  return (
    <Screen center tone="dark" curtain top={<ThemeHud round={roundNumber(state)} title={currentTheme(state).title} tone="dark" />}>
      <section className="text-center" aria-busy>
        <p className="ui-label text-gold">Backstage</p>
        <div className="relative mx-auto mt-6 max-w-[22rem]" aria-hidden>
          <div className="pointer-events-none absolute -inset-x-10 -top-16 h-56 bg-[radial-gradient(closest-side,rgba(255,236,205,0.16),transparent)]" />
          <div className="relative flex items-end justify-center">
            {JUDGE_IDS.map((judgeId, index) => (
              <div key={judgeId} className="flex w-1/5 justify-center">
                <JudgeAvatar
                  judgeId={judgeId}
                  className="h-[4.4rem] w-[4.4rem] origin-bottom animate-ponder"
                  // 심사위원마다 고개를 갸웃거리는 박자를 다르게 한다.
                  style={{ animationDelay: `${index * -0.45}s` }}
                />
              </div>
            ))}
          </div>
          <div className="-mt-3 h-2 rounded-t-sm bg-gold-soft" />
          <div className="h-8 rounded-b-md border-t-2 border-gold bg-gradient-to-b from-[#7a1a31] to-[#5a1123]" />
        </div>
        <p role="status" className="mt-8 font-display text-[1.35rem] font-bold leading-snug">
          심사위원 5명이
          <br />
          코디 8벌을 살펴보는 중…
        </p>
        <div className="mt-5 flex justify-center gap-2" aria-hidden>
          {[0, 1, 2].map((dot) => (
            <span key={dot} className="h-1.5 w-1.5 animate-pulse rounded-full bg-gold" style={{ animationDelay: `${dot * 0.25}s` }} />
          ))}
        </div>
      </section>
    </Screen>
  );
}
