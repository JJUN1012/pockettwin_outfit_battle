import { JUDGE_IDS, JUDGE_LABELS } from "../lib/judge/judges";
import { JudgeAvatar } from "./game/_components/judge-avatar";
import { Screen } from "./game/_components/screen";
import { StartButton } from "./start-button";

const STEPS = [
  { icon: "🎲", title: "랜덤 주제", body: "라운드마다 3번" },
  { icon: "👗", title: "코디 고르기", body: "8명 몫을 직접" },
  { icon: "🏆", title: "AI 심사", body: "심사위원 5명" },
];

export default function Home() {
  return (
    <Screen
      top={
        <div className="flex items-center justify-between">
          <span className="pt-pill text-sm text-lav-600">
            <span className="animate-sparkle text-butter-deep">✦</span> 8인 · 3라운드
          </span>
          <span className="pt-pill text-sm text-blush-deep">♥ 포켓트윈</span>
        </div>
      }
      bottom={<StartButton />}
    >
      <div className="pt-2 text-center">
        <h1 className="text-[3.25rem] leading-tight text-lav-600 drop-shadow-[0_3px_0_#fff]">AI 코디 배틀</h1>
        <p className="mt-1 text-foreground/70">옷장 속 코디로 주제를 완성하라!</p>
      </div>

      <section className="pt-card relative mt-6 overflow-hidden px-3 pb-5 pt-8">
        <span className="absolute left-1/2 top-0 -translate-x-1/2 rounded-b-xl bg-lav-200 px-4 py-1 text-sm text-lav-600">
          오늘의 심사위원
        </span>
        <div className="flex justify-center" aria-hidden>
          {JUDGE_IDS.map((judgeId, index) => (
            <div key={judgeId} className="flex w-1/5 flex-col items-center">
              <div className="animate-float" style={{ animationDelay: `${index * 0.25}s` }}>
                <JudgeAvatar judgeId={judgeId} className="h-[4.5rem] w-[4.5rem]" />
              </div>
              <span className="mt-1 rounded-full bg-lav-100 px-1.5 py-0.5 text-[10px] text-lav-600">{JUDGE_LABELS[judgeId]}</span>
            </div>
          ))}
        </div>
        <p className="mt-4 text-center text-sm leading-relaxed text-foreground/80">
          잠든 코디를 꺼내 엉뚱한 주제에 맞게 입혀 보세요.
          <br />
          3라운드 점수를 모아 1등에 도전!
        </p>
      </section>

      <h2 className="pt-divider mt-7 text-base">HOW TO PLAY</h2>
      <ul className="mt-3 grid grid-cols-3 gap-3">
        {STEPS.map(({ icon, title, body }) => (
          <li key={title} className="flex flex-col items-center text-center">
            <div className="pt-tile flex h-[4.5rem] w-[4.5rem] items-center justify-center text-3xl">{icon}</div>
            <div className="mt-2 text-sm">{title}</div>
            <div className="text-[11px] text-foreground/55">{body}</div>
          </li>
        ))}
      </ul>
    </Screen>
  );
}
