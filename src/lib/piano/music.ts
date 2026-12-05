// The one music player shared by the piano scene and the vinyl card: play order, play /
// pause / seek, and the short gap between pieces. Views subscribe to state changes and to
// notes; clock, sound and timers are injected so it can be tested without a browser.
import { createPlayer, type Clock } from "./scheduler";
import { createQueue, type Repeat } from "./queue";
import { pieceDuration } from "./time";
import type { NoteEvent, Piece } from "./songs";

export type PlayMode = "idle" | "playing" | "paused";
export interface MusicState {
  mode: PlayMode;
  current: number | null;
  shuffle: boolean;
  repeat: Repeat;
}
export interface Sound {
  tone(midi: number, vel: number, delaySec: number): void;
  silence(): void;
  resume(): Promise<void> | void;
}
export interface Music {
  readonly state: MusicState;
  position(): { pos: number; dur: number } | null;
  midPiece(): boolean;
  pick(i: number): void;
  toggle(): void;
  next(): void;
  prev(): void;
  seek(sec: number): void;
  setShuffle(on: boolean): void;
  cycleRepeat(): void;
  stop(): void;
  subscribe(fn: (s: MusicState) => void): () => void;
  onNote(fn: (e: NoteEvent, delaySec: number) => void): () => void;
}

export function createMusic(deps: {
  clock: Clock;
  sound: Sound;
  pieces: readonly Piece[];
  random?: () => number;
  gapMs?: number;
}): Music {
  const { clock, sound, pieces, gapMs = 1500 } = deps;
  const queue = createQueue(pieces.length, deps.random);
  const subs = new Set<(s: MusicState) => void>();
  const noteSubs = new Set<(e: NoteEvent, delaySec: number) => void>();
  let mode: PlayMode = "idle";
  let pausedAt: number | null = null; // seconds into the current piece; null = at its end
  let advanceTimer: unknown = null;

  const player = createPlayer(clock, (e, delay) => {
    sound.tone(e.midi, e.vel, delay);
    noteSubs.forEach((fn) => fn(e, delay));
  });

  const snapshot = (): MusicState => ({ mode, current: queue.current, shuffle: queue.shuffle, repeat: queue.repeat });
  const emit = () => {
    const s = snapshot();
    subs.forEach((fn) => fn(s));
  };

  /** Silence everything in flight (notes, the gap before the next piece). */
  function clearPlayback() {
    player.stop();
    sound.silence();
    if (advanceTimer !== null) clock.clearTimer(advanceTimer);
    advanceTimer = null;
  }

  function playIndex(i: number, fromSec = 0) {
    clearPlayback();
    queue.jump(i);
    pausedAt = null;
    mode = "playing";
    void sound.resume();
    player.play(pieces[i], onPieceEnd, fromSec);
    emit();
  }

  function onPieceEnd() {
    advanceTimer = clock.setTimer(() => {
      advanceTimer = null;
      const n = queue.next(true);
      if (n === null) {
        mode = "idle";
        emit();
      } else playIndex(n);
    }, gapMs);
    emit(); // midPiece() changed
  }

  function pause() {
    if (mode !== "playing") return;
    pausedAt = player.pause(); // null when paused in the gap between pieces
    clearPlayback();
    mode = "paused";
    emit();
  }

  function resume() {
    const cur = queue.current;
    if (cur === null) return;
    // paused in the gap after a piece: Play is an explicit request, so always play something
    // (after the last piece with repeat off, that's the start of the order again)
    if (pausedAt === null) playIndex(queue.next(true) ?? queue.next(false)!);
    else playIndex(cur, pausedAt);
  }

  return {
    get state() {
      return snapshot();
    },
    position() {
      const cur = queue.current;
      if (mode === "idle" || cur === null) return null;
      const dur = pieceDuration(pieces[cur]);
      const pos = mode === "paused" ? (pausedAt ?? dur) : (player.position() ?? dur);
      return { pos, dur };
    },
    midPiece: () => player.playing !== null,
    pick(i) {
      // In the gap after a piece ends (or paused there) there's nothing to pause/resume:
      // picking it again means "play it again".
      const cur = queue.current;
      if (cur === i && mode === "playing" && player.playing !== null) pause();
      else if (cur === i && mode === "paused" && pausedAt !== null) resume();
      else playIndex(i);
    },
    toggle() {
      if (mode === "playing") pause();
      else if (mode === "paused") resume();
      else playIndex(queue.next(false)!);
    },
    next: () => playIndex(queue.next(false)!),
    prev: () => playIndex(queue.prev()),
    seek(sec) {
      const cur = queue.current;
      if (cur === null || mode === "idle") return;
      if (mode === "paused") {
        pausedAt = sec;
        emit();
      } else playIndex(cur, sec);
    },
    setShuffle(on) {
      queue.setShuffle(on);
      emit();
    },
    cycleRepeat() {
      queue.cycleRepeat();
      emit();
    },
    stop() {
      clearPlayback();
      mode = "idle";
      pausedAt = null;
      emit();
    },
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    onNote(fn) {
      noteSubs.add(fn);
      return () => noteSubs.delete(fn);
    },
  };
}
