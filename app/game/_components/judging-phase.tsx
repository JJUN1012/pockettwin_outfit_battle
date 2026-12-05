import { Screen } from "./screen";

/**
 * 심사 대기: 별도 연출 없이 로딩 표시만 둔다. 실제 이미지 심사는 수십 초가 걸릴 수 있어 화면을 건너뛰지 않는다.
 * 동작 줄이기를 켜면 돌지 않는 고리만 보인다.
 */
export function JudgingPhase() {
  return (
    <Screen center tone="dark">
      <section className="flex flex-col items-center text-center" aria-busy>
        <span
          aria-hidden
          className="h-12 w-12 rounded-full border-[3px] border-white/15 border-t-gold motion-safe:animate-spin"
        />
        <p role="status" className="mt-6 font-display text-xl font-bold">
          심사 중…
        </p>
        <p className="mt-1.5 text-sm text-cream/60">잠시만 기다려 주세요</p>
      </section>
    </Screen>
  );
}
