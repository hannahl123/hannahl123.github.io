import { describe, expect, it } from "vitest";
import { createMusic, type MusicState } from "./music";
import type { Clock } from "./scheduler";
import type { Piece } from "./songs";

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
  return { clock, advance };
}

// bpm 60 → beat == seconds; 4 notes, 4s long
const piece = (id: string, midi: number): Piece => ({
  id,
  emoji: id,
  title: id,
  bpm: 60,
  events: [0, 1, 2, 3].map((beat) => ({ beat, midi, vel: 0.5, lh: false })),
  lengthBeats: 4,
});

function setup() {
  const c = fakeClock();
  const calls = { tone: [] as number[], silence: 0, resume: 0 };
  const sound = {
    tone: (midi: number) => void calls.tone.push(midi),
    silence: () => void calls.silence++,
    resume: () => void calls.resume++,
  };
  const music = createMusic({ clock: c.clock, sound, pieces: [piece("a", 60), piece("b", 62)] });
  const seen: MusicState[] = [];
  music.subscribe((s) => seen.push(s));
  return { ...c, calls, music, seen };
}

describe("createMusic", () => {
  it("pick from idle plays that piece", () => {
    const s = setup();
    s.music.pick(1);
    expect(s.music.state).toMatchObject({ mode: "playing", current: 1 });
    expect(s.calls.resume).toBe(1);
    expect(s.seen.at(-1)?.mode).toBe("playing");
  });

  it("pick the playing piece pauses, again resumes from the same point", () => {
    const s = setup();
    s.music.pick(1);
    s.advance(2);
    s.music.pick(1);
    expect(s.music.state.mode).toBe("paused");
    expect(s.music.position()?.pos).toBeCloseTo(2, 1);
    s.advance(5);
    expect(s.music.position()?.pos).toBeCloseTo(2, 1);
    s.music.pick(1);
    expect(s.music.state.mode).toBe("playing");
    expect(s.music.position()?.pos).toBeCloseTo(2, 1);
  });

  it("toggle from idle plays the first piece in order", () => {
    const s = setup();
    s.music.toggle();
    expect(s.music.state).toMatchObject({ mode: "playing", current: 0 });
  });

  it("seek while paused moves the resume point only", () => {
    const s = setup();
    s.music.pick(0);
    s.advance(1.5);
    s.music.toggle();
    s.music.seek(3);
    const before = s.calls.tone.length;
    s.advance(1);
    expect(s.music.state.mode).toBe("paused");
    expect(s.music.position()?.pos).toBe(3);
    expect(s.calls.tone.length).toBe(before);
  });

  it("seek while playing jumps", () => {
    const s = setup();
    s.music.pick(0);
    s.music.seek(3);
    expect(s.music.state.mode).toBe("playing");
    expect(s.music.position()?.pos).toBeCloseTo(3, 1);
  });

  it("auto-advances after the gap", () => {
    const s = setup();
    s.music.pick(0);
    s.advance(4.1); // piece ended (~4.02s)
    s.advance(1.3);
    expect(s.music.state.current).toBe(0);
    expect(s.music.midPiece()).toBe(false);
    s.advance(0.3);
    expect(s.music.state).toMatchObject({ mode: "playing", current: 1 });
    expect(s.music.midPiece()).toBe(true);
  });

  it("repeat off: last piece ends → idle", () => {
    const s = setup();
    s.music.pick(1);
    s.advance(6);
    expect(s.music.state.mode).toBe("idle");
    expect(s.music.position()).toBeNull();
  });

  it("stop silences and goes idle", () => {
    const s = setup();
    s.music.pick(0);
    s.music.stop();
    expect(s.calls.silence).toBeGreaterThan(0);
    expect(s.music.state.mode).toBe("idle");
  });

  it("onNote listeners get notes; unsubscribe stops them", () => {
    const s = setup();
    const got: number[] = [];
    const off = s.music.onNote((e) => got.push(e.beat));
    s.music.pick(0);
    s.advance(1);
    expect(got).toEqual([0, 1]);
    off();
    s.advance(2);
    expect(got).toEqual([0, 1]);
  });

  it("restart after stop doesn't double-schedule", () => {
    const s = setup();
    s.music.pick(0);
    s.music.stop();
    s.calls.tone.length = 0;
    s.music.pick(0);
    s.advance(1);
    expect(s.calls.tone).toEqual([60, 60]); // beats 0 and 1, once each
  });
});
