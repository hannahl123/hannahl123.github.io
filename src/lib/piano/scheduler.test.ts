import { describe, expect, it } from "vitest";
import { createPlayer, type Clock } from "./scheduler";
import type { NoteEvent, Piece } from "./songs";

/** Fake clock: time only moves when the test says so; timers fire in order as it advances. */
function fakeClock() {
  let t = 0;
  let id = 0;
  let timers: { id: number; at: number; fn: () => void }[] = [];
  const clock: Clock = {
    now: () => t,
    setTimer: (fn, ms) => {
      timers.push({ id: ++id, at: t + ms / 1000, fn });
      return id;
    },
    clearTimer: (h) => {
      timers = timers.filter((x) => x.id !== h);
    },
  };
  /** Advance, firing due timers one by one (each may schedule more). */
  const advance = (sec: number) => {
    const target = t + sec;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const next = timers[0];
      if (!next || next.at > target) break;
      timers.shift();
      t = next.at;
      next.fn();
    }
    t = target;
  };
  /** Jump the clock without firing timers (a throttled background tab), then fire one tick. */
  const stall = (sec: number) => {
    t += sec;
    timers.sort((a, b) => a.at - b.at);
    const next = timers.shift();
    next?.fn();
  };
  return { clock, advance, stall };
}

// bpm 60 → one beat per second, so beat == seconds
const piece = (id: string, beats: number[]): Piece => ({
  id,
  emoji: "x",
  title: id,
  bpm: 60,
  events: beats.map((beat) => ({ beat, midi: 60, vel: 0.5, lh: false })),
  lengthBeats: Math.max(...beats) + 1,
});

function setup() {
  const c = fakeClock();
  const sent: { piece: string; e: NoteEvent; delay: number }[] = [];
  let current = "";
  const player = createPlayer(c.clock, (e, delay) => sent.push({ piece: current, e, delay }));
  const play = (p: Piece, onEnd?: () => void, fromSec?: number) => {
    current = p.id;
    player.play(p, onEnd, fromSec);
  };
  return { ...c, sent, player, play };
}

describe("createPlayer", () => {
  it("sends early events within lookahead", () => {
    const s = setup();
    s.play(piece("a", [0, 0.2, 0.5, 1]));
    expect(s.sent.map((x) => x.e.beat)).toEqual([0, 0.2]);
    expect(s.sent[1].delay).toBeCloseTo(0.2);
  });

  it("plays the whole piece then ends", () => {
    const s = setup();
    let ended = 0;
    const p = piece("a", [0, 0.5, 1, 2, 3]);
    s.play(p, () => ended++);
    s.advance(10);
    expect(s.sent.map((x) => x.e.beat)).toEqual([0, 0.5, 1, 2, 3]);
    expect(ended).toBe(1);
    expect(s.player.playing).toBeNull();
  });

  it("stop cancels queued notes", () => {
    const s = setup();
    const a = piece("a", [0, 1, 2, 3]);
    const b = piece("b", [0, 1]);
    s.play(a);
    s.advance(0.5);
    s.play(b);
    s.advance(0.5);
    s.advance(5);
    expect(s.sent.filter((x) => x.piece === "a").map((x) => x.e.beat)).toEqual([0]);
    expect(s.sent.filter((x) => x.piece === "b").map((x) => x.e.beat)).toEqual([0, 1]);
    expect(s.player.playing).toBeNull();
  });

  it("switching keeps the new piece as playing", () => {
    const s = setup();
    const a = piece("a", [0, 1, 2, 3]);
    const b = piece("b", [0, 1, 2]);
    s.play(a);
    s.advance(0.5);
    s.play(b);
    expect(s.player.playing).toBe(b);
  });

  it("stop is idempotent and silences", () => {
    const s = setup();
    let ended = 0;
    s.play(piece("a", [0, 1, 2]), () => ended++);
    s.player.stop();
    expect(() => s.player.stop()).not.toThrow();
    const n = s.sent.length;
    s.advance(10);
    expect(s.sent.length).toBe(n);
    expect(ended).toBe(0);
    expect(s.player.playing).toBeNull();
  });

  it("resumes from offset", () => {
    const s = setup();
    s.play(piece("a", [0, 1, 1.5, 2, 3]), undefined, 1.5);
    s.advance(10);
    expect(s.sent.map((x) => x.e.beat)).toEqual([1.5, 2, 3]);
    expect(s.sent[0].delay).toBeCloseTo(0);
  });

  it("pause returns elapsed and silences", () => {
    const s = setup();
    let ended = 0;
    s.play(piece("a", [0, 1, 2, 3]), () => ended++);
    s.advance(1.2);
    expect(s.player.pause()).toBeCloseTo(1.2);
    const n = s.sent.length;
    s.advance(10);
    expect(s.sent.length).toBe(n);
    expect(ended).toBe(0);
    expect(s.player.playing).toBeNull();
  });

  it("pause then resume continues where it left off", () => {
    const s = setup();
    const p = piece("a", [0, 1, 2, 3]);
    s.play(p);
    s.advance(1.2);
    const at = s.player.pause()!;
    s.advance(5);
    s.play(p, undefined, at);
    s.advance(10);
    expect(s.sent.map((x) => x.e.beat)).toEqual([0, 1, 2, 3]);
  });

  it("pause when idle returns null", () => {
    expect(setup().player.pause()).toBeNull();
  });

  it("position is null when idle", () => {
    expect(setup().player.position()).toBeNull();
  });

  it("position tracks elapsed time", () => {
    const s = setup();
    s.play(piece("a", [0, 1, 2, 3]));
    s.advance(1.2);
    expect(s.player.position()).toBeCloseTo(1.2);
  });

  it("position counts from the resume offset", () => {
    const s = setup();
    s.play(piece("a", [0, 1, 2, 3]), undefined, 2);
    s.advance(0.5);
    expect(s.player.position()).toBeCloseTo(2.5);
  });

  it("drops stale events after a stall", () => {
    const s = setup();
    s.play(piece("a", [0, 1, 2, 3, 4, 5, 5.1, 6, 7]));
    s.sent.length = 0;
    s.stall(5); // tab was in the background: clock jumped to t=5
    expect(s.sent.map((x) => x.e.beat)).toEqual([5, 5.1]);
  });
});
