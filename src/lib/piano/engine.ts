// The one synth and music player per browser tab. Every view (piano scene, vinyl card)
// imports these, and client-side navigation keeps this module alive across pages.
import { createSynth } from "./synth";
import { createMusic } from "./music";
import { PIECES } from "./songs";

export const synth = createSynth();
export const music = createMusic({
  clock: {
    now: () => synth.now(), // audio clock, not wall clock: see synth.now()
    setTimer: (fn, ms) => window.setTimeout(fn, ms),
    clearTimer: (h) => window.clearTimeout(h as number),
  },
  sound: synth,
  pieces: PIECES,
});
