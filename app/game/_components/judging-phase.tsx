import { currentTheme, roundNumber } from "../../../lib/game/flow";
import type { GameState } from "../../../lib/game/types";
import { JUDGE_IDS } from "../../../lib/judge/judges";
import { JudgeAvatar } from "./judge-avatar";
import { ThemeHud } from "./round-badge";
import { Screen } from "./screen";

export function JudgingPhase({ state }: { state: GameState }) {
  return (
    <Screen center top={<ThemeHud round={roundNumber(state)} title={currentTheme(state).title} />}>
      <section className="pt-card px-3 pb-7 pt-6 text-center" aria-busy>
        <div className="flex justify-center" aria-hidden>
          {JUDGE_IDS.map((judgeId, index) => (
            <div key={judgeId} className="flex w-1/5 justify-center">
              <JudgeAvatar
                judgeId={judgeId}
                className="h-[4.5rem] w-[4.5rem] animate-tilt"
                // 심사위원마다 고개를 갸웃거리는 박자를 다르게 한다.
                style={{ animationDelay: `${index * 0.2}s` }}
              />
            </div>
          ))}
        </div>
        <p role="status" className="mt-6 text-xl leading-snug text-lav-600">
          심사위원 5명이
          <br />
          코디 8벌을 살펴보는 중…
        </p>
        <div className="mt-4 flex justify-center gap-2" aria-hidden>
          {[0, 1, 2].map((dot) => (
            <span key={dot} className="h-3 w-3 animate-bounce rounded-full bg-lav-300" style={{ animationDelay: `${dot * 0.15}s` }} />
          ))}
        </div>
      </section>
    </Screen>
  );
}
