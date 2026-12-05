import { Screen } from "./screen";

/**
 * 심사 대기: 별도 연출 없이 "무대 세팅 중" 로딩 표시만 둔다(이 동안 서버가 심사한다. 화면에서는 아직 심사 전으로 보인다). 실제 이미지 심사는 수십 초가 걸릴 수 있어 화면을 건너뛰지 않는다.
 * 동작 줄이기를 켜면 점이 튀지 않고 멈춰 있다.
 */
export function JudgingPhase() {
  return (
    <Screen center tone="dark">
      <section className="flex flex-col items-center text-center" aria-busy>
        {/* 통통 튀는 금색 점 세 개(선 없는 로딩 표시) */}
        <span aria-hidden className="flex h-6 items-end gap-2">
          {[0, 1, 2].map((dot) => (
            <span
              key={dot}
              className="h-3 w-3 rounded-full bg-gold motion-safe:animate-bounce"
              style={{ animationDelay: `${dot * 0.15}s` }}
            />
          ))}
        </span>
        <p role="status" className="mt-5 font-display text-2xl">
          무대 세팅 중…
        </p>
        <p className="mt-1.5 text-sm text-cream/60">잠시만 기다려 주세요</p>
      </section>
    </Screen>
  );
}
