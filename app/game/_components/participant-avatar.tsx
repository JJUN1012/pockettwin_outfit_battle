import type { Participant } from "../../../lib/game/types";

const SIZES = {
  sm: "h-8 w-8 text-base",
  md: "h-12 w-12 text-2xl",
  lg: "h-20 w-20 text-4xl",
} as const;

/** 참가자 아바타: 흰 테두리 원 안에 파스텔 배경과 이모지. */
export function ParticipantAvatar({
  participant,
  size = "md",
  className = "",
}: {
  participant: Pick<Participant, "avatar" | "name">;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border-[3px] border-white shadow-[0_3px_8px_rgba(128,98,214,0.25)] ${SIZES[size]} ${className}`}
      style={{
        background: `radial-gradient(circle at 35% 30%, #ffffffaa 0 18%, transparent 19%), ${participant.avatar.color}`,
      }}
      aria-hidden
    >
      {participant.avatar.emoji}
    </span>
  );
}

export function ParticipantName({ participant, className = "" }: { participant: Participant; className?: string }) {
  return (
    <span className={`${participant.isPlayer ? "text-blush-deep" : "text-ink"} ${className}`}>
      {participant.name}
    </span>
  );
}
