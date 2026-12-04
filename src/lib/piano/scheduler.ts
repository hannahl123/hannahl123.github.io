// Look-ahead note scheduler: every TICK_MS it hands the notes due in the next LOOKAHEAD
// seconds to onNote with their exact delay, so audio timing stays tight even though JS
// timers are jittery. Clock and timers are injected so it can be tested without a browser.
import type { NoteEvent, Piece } from "./songs";

export type Clock = {
  /** Seconds. */
  now(): number;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(h: unknown): void;
};

export const LOOKAHEAD = 0.25;
export const TICK_MS = 60;
/** Notes more than this late (e.g. after a throttled background tab) are skipped, not burst out. */
export const STALE = 0.3;

export function createPlayer(clock: Clock, onNote: (e: NoteEvent, delaySec: number) => void) {
  let playing: Piece | null = null;
  let token = 0;
  let timer: unknown = null;
  let startedAt = 0;

  function stop() {
    token++;
    playing = null;
    if (timer !== null) clock.clearTimer(timer);
    timer = null;
  }

  /** Seconds into the playing piece (clamped to its length); null when nothing is playing. */
  function position(): number | null {
    if (!playing) return null;
    return Math.min(clock.now() - startedAt, (playing.lengthBeats * 60) / playing.bpm);
  }

  /** Seconds into the current piece, stopping it; null when nothing is playing. */
  function pause(): number | null {
    if (!playing) return null;
    const elapsed = clock.now() - startedAt;
    stop();
    return elapsed;
  }

  function play(piece: Piece, onEnd?: () => void, fromSec = 0) {
    stop();
    const my = token;
    const spb = 60 / piece.bpm;
    const start = clock.now() - fromSec;
    startedAt = start;
    let i = 0;
    while (i < piece.events.length && piece.events[i].beat * spb < fromSec) i++; // resume: skip what already played
    playing = piece;

    const tick = () => {
      if (my !== token) return;
      const elapsed = clock.now() - start;
      while (i < piece.events.length && piece.events[i].beat * spb < elapsed + LOOKAHEAD) {
        const e = piece.events[i++];
        const at = e.beat * spb;
        if (elapsed - at > STALE) continue;
        onNote(e, Math.max(0, at - elapsed));
      }
      if (i >= piece.events.length && elapsed > piece.lengthBeats * spb) {
        playing = null;
        timer = null;
        onEnd?.();
        return;
      }
      timer = clock.setTimer(tick, TICK_MS);
    };
    tick();
  }

  return {
    play,
    pause,
    position,
    stop,
    get playing() {
      return playing;
    },
  };
}
