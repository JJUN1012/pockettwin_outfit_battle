import {
  clampVolume,
  MUSIC_BUS_GAIN,
  parseSoundPref,
  parseVolumePref,
  SFX_BUS_GAIN,
  SFX_LATE_LIMIT_MS,
  SOUND_PREF_KEY,
  SOUND_VOLUME_KEY,
  SOUNDS,
  type MusicId,
  type SfxId,
  type SoundId,
} from "./manifest";
import { equalPowerFadePoints, musicFadeInSec, musicFadeOutSec, musicLoopEnd, selectMusic, type MusicRequest } from "./music";
import { isSfxOnTime } from "./sfx";

type AudioGraph = { context: AudioContext; master: GainNode; music: GainNode; sfx: GainNode };
type Track = { source: AudioBufferSourceNode; gain: GainNode };

const MUSIC_FADE_STEPS = 16;
const MUTE_FADE_SEC = 0.05;
const loadingBuffers = new Map<SoundId, Promise<AudioBuffer | null>>();
const readyBuffers = new Map<SoundId, AudioBuffer>();
const awaitingPreload = new Set<SoundId>();
const muteListeners = new Set<() => void>();
const volumeListeners = new Set<() => void>();

let graph: AudioGraph | undefined;
let requestedMusic: MusicRequest | null = null;
let playingMusic: (Track & { id: MusicId }) | undefined;
let muteOverride: boolean | undefined;
let volumeOverride: number | undefined;
let observingStorage = false;

function warn(message: string, error: unknown) {
  if (process.env.NODE_ENV === "development") console.warn(`[sound] ${message}`, error);
}

async function fetchBuffer(context: AudioContext, id: SoundId): Promise<AudioBuffer | null> {
  try {
    const response = await fetch(SOUNDS[id].src);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const buffer = await context.decodeAudioData(await response.arrayBuffer());
    readyBuffers.set(id, buffer);
    return buffer;
  } catch (error) {
    warn(`Could not load ${id}`, error);
    return null;
  }
}

function loadBuffer(context: AudioContext, id: SoundId) {
  let pending = loadingBuffers.get(id);
  if (!pending) {
    pending = fetchBuffer(context, id);
    loadingBuffers.set(id, pending);
  }
  return pending;
}

function rampGain(gain: AudioParam, value: number, now: number, duration: number) {
  if (typeof gain.cancelAndHoldAtTime === "function") {
    gain.cancelAndHoldAtTime(now);
  } else {
    const current = gain.value;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(current, now);
  }
  gain.linearRampToValueAtTime(value, now + duration);
}

function fadeMusicGain(gain: AudioParam, to: number, now: number, duration: number) {
  const from = gain.value;
  if (typeof gain.cancelAndHoldAtTime === "function") {
    gain.cancelAndHoldAtTime(now);
  } else {
    gain.cancelScheduledValues(now);
  }
  // Anchor the first ramp at now even if the previous fade already finished.
  gain.setValueAtTime(from, now);
  const points = equalPowerFadePoints(from, to, MUSIC_FADE_STEPS);
  points.forEach((point, index) => {
    gain.linearRampToValueAtTime(point, now + duration * ((index + 1) / MUSIC_FADE_STEPS));
  });
}

function createTrack(context: AudioContext, bus: GainNode, buffer: AudioBuffer, initialGain: number): Track {
  const source = context.createBufferSource();
  const gain = context.createGain();
  source.buffer = buffer;
  gain.gain.value = initialGain;
  source.connect(gain);
  gain.connect(bus);
  return { source, gain };
}

function disconnect({ source, gain }: Track) {
  source.disconnect();
  gain.disconnect();
}

async function startMusic(audio: AudioGraph, request: MusicRequest) {
  const { context, music } = audio;
  const { id } = request;
  const buffer = await loadBuffer(context, id);
  if (!buffer || requestedMusic !== request) return;

  try {
    const track = { ...createTrack(context, music, buffer, 0), id };
    const definition = SOUNDS[id];
    track.source.loop = definition.loop;
    if (definition.loop) {
      const loopEnd = musicLoopEnd(buffer.duration, definition.durationSec);
      if (loopEnd !== undefined) {
        track.source.loopStart = 0;
        track.source.loopEnd = loopEnd;
      }
    }
    track.source.onended = () => {
      disconnect(track);
      if (playingMusic !== track) return;
      playingMusic = undefined;
      requestedMusic = null;
    };
    const now = context.currentTime;
    fadeMusicGain(track.gain.gain, definition.gain, now, musicFadeInSec(definition));
    track.source.start(now);
    playingMusic = track;
  } catch (error) {
    warn(`Could not play ${id}`, error);
  }
}

function fadeOutMusic(context: AudioContext) {
  const track = playingMusic;
  if (!track) return;
  playingMusic = undefined;
  const now = context.currentTime;
  const fadeOutSec = musicFadeOutSec(SOUNDS[track.id]);
  try {
    // Schedule the stop on the audio clock so it also pauses with the context.
    track.source.stop(now + fadeOutSec);
    fadeMusicGain(track.gain.gain, 0, now, fadeOutSec);
  } catch (error) {
    warn("Could not fade out music", error);
  }
}

function syncVisibility() {
  if (!graph) return;
  const { context } = graph;
  try {
    const transition = document.hidden ? context.suspend() : context.resume();
    void transition.catch((error: unknown) => warn("Could not change audio playback state", error));
  } catch (error) {
    warn("Could not change audio playback state", error);
  }
}

export function unlockAudio(): void {
  if (typeof window === "undefined") return;
  if (graph) {
    syncVisibility();
    return;
  }

  try {
    const context = new window.AudioContext({ latencyHint: "interactive" });
    const master = context.createGain();
    const music = context.createGain();
    const sfx = context.createGain();
    master.gain.value = getMasterGain();
    music.gain.value = MUSIC_BUS_GAIN;
    sfx.gain.value = SFX_BUS_GAIN;
    music.connect(master);
    sfx.connect(master);
    master.connect(context.destination);
    graph = { context, master, music, sfx };

    document.addEventListener("visibilitychange", syncVisibility);
    observeStorage();
    syncVisibility();
    if (requestedMusic) void startMusic(graph, requestedMusic);

    const effects = (Object.keys(SOUNDS) as SoundId[]).filter((id) => SOUNDS[id].kind === "sfx");
    preload([...effects, ...awaitingPreload]);
    awaitingPreload.clear();
  } catch (error) {
    warn("Could not unlock audio", error);
  }
}

export function preload(ids: readonly SoundId[]): void {
  if (typeof window === "undefined") return;
  for (const id of ids) {
    if (graph) void loadBuffer(graph.context, id);
    else awaitingPreload.add(id);
  }
}

export function setMusic(id: MusicId | null): void {
  if (typeof window === "undefined") return;
  const request = selectMusic(requestedMusic, id);
  if (request === requestedMusic) return;
  requestedMusic = request;
  if (!graph) return;

  fadeOutMusic(graph.context);
  if (request) void startMusic(graph, request);
}

function playReadySfx(audio: AudioGraph, id: SfxId, buffer: AudioBuffer, requestedAt: number) {
  const { context, sfx } = audio;

  function start() {
    if (graph !== audio || getMuted() || document.hidden || !isSfxOnTime(requestedAt, performance.now())) return;

    try {
      const track = createTrack(context, sfx, buffer, SOUNDS[id].gain);
      track.source.onended = () => disconnect(track);
      track.source.start();
    } catch (error) {
      warn(`Could not play ${id}`, error);
    }
  }

  if (context.state === "running") {
    start();
    return;
  }

  const remainingMs = requestedAt + SFX_LATE_LIMIT_MS - performance.now();
  if (remainingMs < 0 || context.state === "closed") return;

  // Keep the listener through the deadline itself. Playback checks the clock again.
  const timeout = window.setTimeout(cleanup, Math.floor(remainingMs) + 1);
  context.addEventListener("statechange", onStateChange);

  function cleanup() {
    window.clearTimeout(timeout);
    context.removeEventListener("statechange", onStateChange);
  }

  function onStateChange() {
    if (context.state === "running") {
      cleanup();
      start();
    } else if (context.state === "closed") {
      cleanup();
    }
  }
}

export function playSfx(id: SfxId): void {
  const audio = graph;
  if (typeof window === "undefined" || !audio) return;

  const requestedAt = performance.now();
  if (getMuted() || document.hidden) return;

  const buffer = readyBuffers.get(id);
  if (buffer) {
    playReadySfx(audio, id, buffer, requestedAt);
    return;
  }

  void loadBuffer(audio.context, id).then((loaded) => {
    if (loaded) playReadySfx(audio, id, loaded, requestedAt);
  });
}

export function getMuted(): boolean {
  if (typeof window === "undefined") return false;
  if (muteOverride !== undefined) return muteOverride;
  try {
    return parseSoundPref(window.localStorage.getItem(SOUND_PREF_KEY));
  } catch (error) {
    warn("Could not read the sound preference", error);
    return false;
  }
}

export function getVolume(): number {
  if (typeof window === "undefined") return 1;
  if (volumeOverride !== undefined) return volumeOverride;
  try {
    return parseVolumePref(window.localStorage.getItem(SOUND_VOLUME_KEY));
  } catch (error) {
    warn("Could not read the volume preference", error);
    return 1;
  }
}

function getMasterGain() {
  return getMuted() ? 0 : getVolume();
}

function applyMasterGain() {
  if (graph) {
    const { context, master } = graph;
    try {
      rampGain(master.gain, getMasterGain(), context.currentTime, MUTE_FADE_SEC);
    } catch (error) {
      warn("Could not change the volume", error);
    }
  }
}

function notify(listeners: Set<() => void>) {
  for (const onChange of listeners) {
    try {
      onChange();
    } catch (error) {
      warn("Could not notify a sound preference listener", error);
    }
  }
}

function handleStorage(event: StorageEvent) {
  const muteChanged = event.key === SOUND_PREF_KEY || event.key === null;
  const volumeChanged = event.key === SOUND_VOLUME_KEY || event.key === null;
  if (!muteChanged && !volumeChanged) return;
  if (event.storageArea && event.storageArea !== window.localStorage) return;

  if (muteChanged) muteOverride = undefined;
  if (volumeChanged) volumeOverride = undefined;
  applyMasterGain();
  if (muteChanged) notify(muteListeners);
  if (volumeChanged) notify(volumeListeners);
}

function observeStorage() {
  if (observingStorage) return;
  window.addEventListener("storage", handleStorage);
  observingStorage = true;
}

export function setMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SOUND_PREF_KEY, muted ? "off" : "on");
    muteOverride = undefined;
  } catch (error) {
    muteOverride = muted;
    warn("Could not save the sound preference", error);
  }
  applyMasterGain();
  notify(muteListeners);
}

export function subscribeMuted(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  observeStorage();
  muteListeners.add(onChange);
  return () => { muteListeners.delete(onChange); };
}

export function setVolume(value: number): void {
  if (typeof window === "undefined") return;
  const volume = clampVolume(value);
  try {
    window.localStorage.setItem(SOUND_VOLUME_KEY, String(volume));
    volumeOverride = undefined;
  } catch (error) {
    volumeOverride = volume;
    warn("Could not save the volume preference", error);
  }
  if (volume > 0 && getMuted()) setMuted(false);
  else applyMasterGain();
  notify(volumeListeners);
}

export function subscribeVolume(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  observeStorage();
  volumeListeners.add(onChange);
  return () => { volumeListeners.delete(onChange); };
}
