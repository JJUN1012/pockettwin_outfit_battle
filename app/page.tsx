import { JUDGE_IDS } from "../lib/judge/judges";
import { JudgeAvatar } from "./game/_components/judge-avatar";
import { Screen } from "./game/_components/screen";
import { LobbyMusic } from "./game/_components/sound";
import { StartButton } from "./start-button";

const STEPS = [
  { title: "랜덤 주제", body: "라운드마다 서로 다른 주제가 공개돼요." },
  { title: "코디 고르기", body: "옷장 속 코디로 8명 몫을 직접 골라요." },
  { title: "런웨이 심사", body: "워킹이 끝나면 심사위원 5명이 팻말을 들어요." },
];

export default function Home() {
  return (
    <Screen
      top={
        <div className="flex min-h-9 items-center justify-between gap-1.5">
          <span className="ui-label text-ink">Pocket Twin</span>
          <span className="ui-chip text-xs text-ink-soft">
            <span className="ui-numeral text-sm text-ink">8</span> players
            <span className="text-line">|</span>
            <span className="ui-numeral text-sm text-ink">3</span> rounds
          </span>
        </div>
      }
      bottom={<StartButton />}
    >
      <LobbyMusic />
      {/* 무대 미리보기: 커튼, 조명, 심사석 */}
      <section className="ui-card-dark relative mt-1 overflow-hidden px-4 pb-6 pt-14">
        <div className="velvet-valance" aria-hidden />
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-full bg-[radial-gradient(50%_70%_at_50%_0%,rgba(255,236,205,0.22),transparent_70%)]"
          aria-hidden
        />
        <p className="ui-label relative text-center text-gold">Petit Runway Battle</p>
        <h1 className="relative mt-1.5 text-center font-display text-[2.7rem] leading-tight">
          AI 코디 배틀
        </h1>
        <p className="relative mt-2 text-center text-sm text-cream/70">옷장 속 코디로 오늘의 주제를 완성하세요</p>

        <div className="relative mt-7" aria-hidden>
          <div className="flex items-end justify-center gap-1 px-1">
            {JUDGE_IDS.map((judgeId, index) => (
              <div key={judgeId} className="flex w-1/5 justify-center">
                <div className="animate-float" style={{ animationDelay: `${index * 0.3}s` }}>
                  <JudgeAvatar judgeId={judgeId} className="h-[4.2rem] w-[4.2rem]" />
                </div>
              </div>
            ))}
          </div>
          {/* 심사석: 이름 칸 없는 단순한 책상 */}
          <div className="-mt-3 h-2 rounded-t-sm bg-gold-soft" />
          <div className="h-8 rounded-b-xl bg-gradient-to-b from-[#7a1a31] to-[#5a1123]" />
        </div>
      </section>

      <h2 className="ui-label mt-8 text-ink-soft">How to play</h2>
      <ol className="mt-3 flex flex-col gap-2">
        {STEPS.map(({ title, body }, index) => (
          <li key={title} className="ui-card flex items-center gap-3.5 px-4 py-3.5">
            <span className="ui-tile ui-numeral flex h-11 w-11 shrink-0 items-center justify-center bg-rose-soft text-lg text-rose-deep">
              {index + 1}
            </span>
            <div>
              <div className="font-display text-lg">{title}</div>
              <div className="mt-0.5 text-sm text-ink-soft">{body}</div>
            </div>
          </li>
        ))}
      </ol>
    </Screen>
  );
}
