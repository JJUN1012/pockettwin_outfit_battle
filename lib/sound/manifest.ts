export type MusicId = "lobby" | "dressing" | "backstage" | "show" | "standings" | "podium";

export type SfxId = "curtainClose" | "curtainTheme" | "curtainReveal" | "themeReveal" | "roundStart" | "slide"
  | "cameraPan" | "signLift" | "score" | "scoreHigh" | "scoreLow" | "counter" | "finalTally"
  | "gameStart" | "seatTap" | "equip" | "unavailable" | "shuffle" | "judgeConfirm" | "matchReady"
  | "countdown" | "home" | "rankRow" | "winner" | "podiumPlace" | "confetti" | "cancel" | "limit"
  | "emote1" | "emote2" | "emote3" | "emote4" | "combo";

export type SoundId = MusicId | SfxId;
export type SoundDef = {
  src: string;
  kind: "music" | "sfx";
  loop: boolean;
  gain: number;
  durationSec: number;
  fadeInMs?: number;
  fadeOutMs?: number;
};

function music(file: string, durationSec: number, loop = true, fades?: Pick<SoundDef, "fadeInMs" | "fadeOutMs">): SoundDef {
  return { src: `/sounds/01_BGM/${file}.mp3`, kind: "music", loop, gain: 1, durationSec, ...fades };
}

function sfx(file: string, durationSec: number, gain = 1): SoundDef {
  return { src: `/sounds/${file}.mp3`, kind: "sfx", loop: false, gain, durationSec };
}

export function dbToGain(db: number): number {
  return 10 ** (db / 20);
}

const PICK_SFX_DB = -10;
const PICK_SFX_GAIN = dbToGain(PICK_SFX_DB);

export const SOUNDS: Record<SoundId, SoundDef> = {
  lobby: music("01_lobby", 68.571438),
  dressing: music("03_dressing_room", 100, true, { fadeOutMs: 1000 }),
  backstage: music("04_backstage", 43.636354, true, { fadeInMs: 2000, fadeOutMs: 1800 }),
  show: music("05_catwalk", 104, true, { fadeInMs: 1000 }),
  standings: music("07_standings", 12, false),
  podium: music("08_podium", 49.655167),
  curtainClose: sfx("02_Stage/01_curtain_close", 1),
  curtainTheme: sfx("02_Stage/02_curtain_theme", 1.15),
  curtainReveal: sfx("02_Stage/03_curtain_judging", 1.4),
  themeReveal: sfx("02_Stage/04_theme_reveal", 1.5),
  roundStart: sfx("02_Stage/05_round_start", 0.8),
  slide: sfx("02_Stage/06_dressing_slide", 0.38),
  cameraPan: sfx("02_Stage/10_camera_pan", 0.64),
  signLift: sfx("03_Scores/01_sign_lift", 0.3, 3),
  score: sfx("03_Scores/02_score", 0.4, 2.2),
  scoreHigh: sfx("03_Scores/03_high_score", 0.8, 2.2),
  scoreLow: sfx("03_Scores/04_low_score", 0.6, 2.2),
  counter: sfx("03_Scores/05_counter", 0.6, 1.2),
  finalTally: sfx("03_Scores/06_final_tally", 1, 1.5),
  gameStart: sfx("04_UI/01_game_start", 0.6),
  seatTap: sfx("04_UI/02_seat_tap", 0.15, PICK_SFX_GAIN),
  equip: sfx("04_UI/03_equip", 0.35, PICK_SFX_GAIN),
  unavailable: sfx("04_UI/04_unavailable", 0.2, 0.8 * PICK_SFX_GAIN),
  shuffle: sfx("04_UI/05_shuffle", 1, PICK_SFX_GAIN),
  judgeConfirm: sfx("04_UI/06_judge_confirm", 0.7),
  matchReady: sfx("04_UI/08_match_ready", 1.2),
  countdown: sfx("04_UI/09_countdown", 0.1, 0.8),
  home: sfx("04_UI/10_home", 0.3),
  rankRow: sfx("05_Awards/01_rank_row", 0.3, 0.6),
  winner: sfx("05_Awards/02_winner", 3, 1.2),
  podiumPlace: sfx("05_Awards/03_podium_place", 1.5, 1.2),
  confetti: sfx("05_Awards/05_confetti", 1),
  cancel: sfx("06_Reactions/01_cancel", 1),
  limit: sfx("06_Reactions/02_limit", 0.8),
  emote1: sfx("06_Reactions/03_emoji_1", 0.1),
  emote2: sfx("06_Reactions/04_emoji_2", 0.1),
  emote3: sfx("06_Reactions/05_emoji_3", 0.1),
  emote4: sfx("06_Reactions/06_emoji_4", 0.1),
  combo: sfx("06_Reactions/07_combo", 0.6),
};

/** BGM 버스 음량. 0.35에서 1.5배로 올렸다(2026-12-07, 약 +3.5dB). */
export const MUSIC_BUS_GAIN = 0.35 * 1.5;
export const SFX_BUS_GAIN = 1;
export const SFX_LATE_LIMIT_MS = 400;
export const HIGH_SCORE_MIN = 85;
export const LOW_SCORE_MAX = 40;
export const SCORE_DING_OFFSET_MS = 120;
export const MUSIC_FADE_MS = 600;
export const PODIUM_MUSIC_DELAY_MS = 4100;
export const SOUND_PREF_KEY = "pockettwin-sound";
export const SOUND_VOLUME_KEY = "pockettwin-sound-volume";

export function scoreSoundId(score: number): "scoreHigh" | "score" | "scoreLow" {
  if (score >= HIGH_SCORE_MIN) return "scoreHigh";
  if (score <= LOW_SCORE_MAX) return "scoreLow";
  return "score";
}

export function parseSoundPref(value: string | null): boolean {
  return value === "off";
}

export function parseVolumePref(value: string | null): number {
  const decimal = value?.trim();
  if (!decimal || !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(decimal)) return 1;
  const volume = Number(decimal);
  return Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 1;
}

export function clampVolume(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;
}
