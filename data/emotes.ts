/*
 * 심사 연출 아래 점수판의 이모티콘 칸에서 버튼으로 보내는 이모티콘 10가지(버튼 표시 순서).
 * mood는 가상 상대가 팻말 점수에 맞춰 고를 때 쓴다: hype(높은 점수), good(괜찮은 점수), meh(아쉬운 점수).
 * 연출 전용이라 점수·저장 상태와 무관하다.
 */
export type EmoteId = "clap" | "smile" | "laugh" | "love" | "wow" | "fire" | "thumbs" | "sad" | "think" | "sweat";
export type EmoteMood = "hype" | "good" | "meh";
export type Emote = { id: EmoteId; char: string; label: string; mood: EmoteMood };

export const EMOTES: readonly Emote[] = [
  { id: "clap", char: "👏", label: "박수", mood: "hype" },
  { id: "smile", char: "😊", label: "웃음", mood: "good" },
  { id: "laugh", char: "🤣", label: "빵 터짐", mood: "good" },
  { id: "love", char: "😍", label: "반했어", mood: "hype" },
  { id: "wow", char: "😮", label: "놀람", mood: "good" },
  { id: "fire", char: "🔥", label: "불타요", mood: "hype" },
  { id: "thumbs", char: "👍", label: "최고", mood: "good" },
  { id: "sad", char: "😢", label: "슬퍼요", mood: "meh" },
  { id: "think", char: "🤔", label: "음…", mood: "meh" },
  { id: "sweat", char: "😅", label: "아이고", mood: "meh" },
];

const BY_ID = new Map(EMOTES.map((emote) => [emote.id, emote]));

export function findEmote(id: string): Emote | undefined {
  return BY_ID.get(id as EmoteId);
}

export function emotesByMood(mood: EmoteMood): Emote[] {
  return EMOTES.filter((emote) => emote.mood === mood);
}
