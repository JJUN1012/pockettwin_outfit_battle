import { existsSync } from "node:fs";
import { basename, join } from "node:path";
import { describe, expect, it } from "vitest";
import { clampVolume, dbToGain, parseSoundPref, parseVolumePref, scoreSoundId, SOUNDS, type MusicId } from "./manifest";
import { musicLoopEnd, selectMusic } from "./music";

describe("sound manifest", () => {
  it("references all 39 playable MP3s under public/sounds", () => {
    const files = Object.values(SOUNDS).map(({ src }) => src);
    expect(new Set(files).size).toBe(39);
    for (const src of files) {
      expect(src).toMatch(/^\/sounds\/.+\.mp3$/);
      expect(existsSync(join(process.cwd(), "public", src.slice(1))), src).toBe(true);
    }
  });

  it("excludes duplicate and silent tracks", () => {
    const omitted = ["02_matching", "06_judges", "07_heels", "08_camera_flash", "09_pose_audience", "07_player_join", "04_applause"];
    const listed = Object.values(SOUNDS).map(({ src }) => basename(src, ".mp3"));
    for (const file of omitted) expect(listed).not.toContain(file);
  });

  it("marks the six music tracks and loops all except standings", () => {
    const musicIds: MusicId[] = ["lobby", "dressing", "backstage", "show", "standings", "podium"];
    const music = Object.entries(SOUNDS).filter(([, sound]) => sound.kind === "music");
    expect(music.map(([id]) => id).sort()).toEqual(musicIds.sort());
    for (const [id, sound] of Object.entries(SOUNDS)) {
      expect(sound.loop, id).toBe(sound.kind === "music" && id !== "standings");
      expect(sound.gain, id).toBeGreaterThan(0);
      expect(sound.durationSec, id).toBeGreaterThan(0);
    }
  });

  it("converts -10 dB to approximately 0.316 gain", () => {
    expect(dbToGain(-10)).toBeCloseTo(0.316, 3);
  });

  it.each([
    ["seatTap", 1],
    ["equip", 1],
    ["unavailable", 0.8],
    ["shuffle", 1],
  ] as const)("reduces %s gain by 10 dB", (id, originalGain) => {
    expect(SOUNDS[id].gain).toBe(originalGain * dbToGain(-10));
  });

  it.each([
    [0, "scoreLow"], [40, "scoreLow"], [41, "score"],
    [84, "score"], [85, "scoreHigh"], [100, "scoreHigh"],
  ])("selects the cue for a score of %i", (score, cue) => {
    expect(scoreSoundId(score)).toBe(cue);
  });

  it.each([[null, false], ["on", false], ["unexpected", false], ["off", true]])(
    "reads %s as muted=%s",
    (pref, muted) => expect(parseSoundPref(pref)).toBe(muted),
  );
});

describe("volume preferences", () => {
  it.each([
    [null, 1], ["", 1], ["  ", 1], ["NaN", 1], ["Infinity", 1], ["0x1", 1],
    ["0.7oops", 1], ["0", 0], ["1", 1], ["0.376", 0.376], ["-0.2", 0], ["1.2", 1],
  ] as const)("reads %s as volume %s", (pref, volume) => {
    expect(parseVolumePref(pref)).toBe(volume);
  });

  it.each([
    [NaN, 0], [-Infinity, 0], [Infinity, 1], [-0.1, 0], [1.1, 1],
    [0, 0], [1, 1], [0.004, 0], [0.005, 0.01], [0.374, 0.37], [0.376, 0.38],
  ])("clamps and rounds %s to %s", (value, volume) => {
    expect(clampVolume(value)).toBe(volume);
  });
});

describe("music playback decisions", () => {
  it("keeps the same request when the selected track has not changed", () => {
    const lobby = selectMusic(null, "lobby");
    expect(selectMusic(lobby, "lobby")).toBe(lobby);
  });

  it("invalidates in-flight requests when the track changes or is cleared", () => {
    const lobby = selectMusic(null, "lobby");
    const dressing = selectMusic(lobby, "dressing");
    const returningToLobby = selectMusic(dressing, "lobby");
    expect(dressing).not.toBe(lobby);
    expect(returningToLobby).toEqual(lobby);
    expect(returningToLobby).not.toBe(lobby);
    expect(selectMusic(returningToLobby, null)).toBeNull();
  });

  it("trims the loop only when the decoded buffer has over 5 ms of padding", () => {
    expect(musicLoopEnd(9.999, 10)).toBeUndefined();
    expect(musicLoopEnd(10.005, 10)).toBeUndefined();
    expect(musicLoopEnd(10.006, 10)).toBe(10);
  });
});
