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

  function stop() {
    token++;
    playing = null;
    if (timer !== null) clock.clearTimer(timer);
    timer = null;
  }

  function play(piece: Piece, onEnd?: () => void) {
    stop();
    const my = token;
    const spb = 60 / piece.bpm;
    const start = clock.now();
    let i = 0;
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
    stop,
    get playing() {
      return playing;
    },
  };
}
