import { describe, expect, it } from "vitest";
import { compose, PIECES } from "./songs";

const MAJ7 = [0, 4, 7, 11];
const MIN7 = [0, 3, 7, 10];
const SUS = [0, 5, 7, 10];
const STARRY: [number, number[]][] = [
  [50, MAJ7],
  [47, MIN7],
  [43, MAJ7],
  [45, SUS],
];

describe("songs", () => {
  it("PIECES has the five pieces in spec order", () => {
    expect(PIECES.map((p) => `${p.emoji} ${p.title}`)).toEqual([
      "🌌 starry night",
      "🌧️ rainy window",
      "🌙 Gymnopédie No. 1 (Satie)",
      "🍵 peppermint tea",
      "🌸 long walk",
    ]);
  });

  it("compose is deterministic", () => {
    const opts = { seed: 7, key: 2, bpm: 72, prog: STARRY };
    expect(compose(opts)).toEqual(compose(opts));
    expect(compose({ ...opts, seed: 8 })).not.toEqual(compose(opts));
  });

  it("events are sorted and in keyboard range", () => {
    for (const p of PIECES) {
      for (let i = 1; i < p.events.length; i++) {
        expect(p.events[i].beat).toBeGreaterThanOrEqual(p.events[i - 1].beat);
      }
      for (const e of p.events) {
        expect(e.midi).toBeGreaterThanOrEqual(38);
        expect(e.midi).toBeLessThanOrEqual(84);
        expect(e.vel).toBeGreaterThan(0);
        expect(e.vel).toBeLessThanOrEqual(1);
      }
      expect(p.lengthBeats).toBeGreaterThan(p.events[p.events.length - 1].beat);
    }
  });

  it("melody is pentatonic or chord tone", () => {
    const pent = new Set([2, 4, 6, 9, 11]);
    const { events } = compose({ seed: 7, key: 2, bpm: 72, prog: STARRY });
    for (const e of events.filter((e) => !e.lh)) {
      const bar = Math.min(Math.floor(e.beat / 4), 15);
      const [root, iv] = STARRY[bar % STARRY.length];
      const chord = new Set(iv.map((x) => (root + x) % 12));
      const pc = e.midi % 12;
      expect(pent.has(pc) || chord.has(pc)).toBe(true);
    }
  });

  it("has both hands", () => {
    for (const p of PIECES) {
      expect(p.events.some((e) => e.lh)).toBe(true);
      expect(p.events.some((e) => !e.lh)).toBe(true);
    }
  });
});
