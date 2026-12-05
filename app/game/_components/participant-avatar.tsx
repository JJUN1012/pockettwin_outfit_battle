import type { Participant } from "../../../lib/game/types";

const SIZES = {
  sm: "h-8 w-8 text-base",
  md: "h-11 w-11 text-xl",
  lg: "h-16 w-16 text-3xl",
} as const;

/** 참가자 아바타: 은은한 색 원 + 가는 테두리 + 이모지. */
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
      className={`inline-flex shrink-0 items-center justify-center rounded-full ${SIZES[size]} ${className}`}
      style={{
        background: `radial-gradient(circle at 32% 28%, #ffffff 0 8%, ${color}2e 9%, ${color}55 100%)`,
        boxShadow: `inset 0 0 0 1.5px ${color}66, 0 6px 14px -8px ${color}`,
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
