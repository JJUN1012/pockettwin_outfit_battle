import type { Participant } from "../../../lib/game/types";

const SIZES = {
  xs: "h-3 w-3 text-[0.45rem]",
  sm: "h-8 w-8 text-base",
  md: "h-11 w-11 text-xl",
  lg: "h-16 w-16 text-3xl",
} as const;

/** 참가자 아바타: 테두리 없는 둥근 사각형 색 타일(대각선 밝은 면) + 이모지. */
export function ParticipantAvatar({
  participant,
  size = "md",
  className = "",
}: {
  participant: Pick<Participant, "avatar" | "name">;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const color = participant.avatar.color;
  return (
    <span
      className={`ui-tile inline-flex shrink-0 items-center justify-center ${SIZES[size]} ${className}`}
      style={{
        background: `linear-gradient(180deg, ${color}66, ${color}99)`,
        boxShadow: `0 6px 14px -8px ${color}`,
      }}
      aria-hidden
    >
      {participant.avatar.emoji}
    </span>
  );
}

export function ParticipantName({ participant, className = "" }: { participant: Participant; className?: string }) {
  return (
    <span className={`${participant.isPlayer ? "text-rose" : ""} ${className}`}>
      {participant.name}
    </span>
  );
}
