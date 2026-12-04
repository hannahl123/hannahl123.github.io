import { describe, expect, it } from "vitest";
import { createQueue } from "./queue";
import { rng } from "./songs";

const q5 = () => createQueue(5, rng(1));

describe("createQueue", () => {
  it("starts idle", () => {
    const q = q5();
    expect(q.current).toBeNull();
    expect(q.next(false)).toBe(0);
  });

  it("repeat off stops after last", () => {
    const q = q5();
    q.jump(4);
    expect(q.next(true)).toBeNull();
    q.jump(4);
    expect(q.next(false)).toBe(0);
  });

  it("repeat all wraps", () => {
    const q = q5();
    q.cycleRepeat();
    q.jump(4);
    expect(q.next(true)).toBe(0);
  });

  it("repeat one replays on auto, moves on manual", () => {
    const q = q5();
    q.cycleRepeat();
    q.cycleRepeat();
    q.jump(2);
    expect(q.next(true)).toBe(2);
    expect(q.next(false)).toBe(3);
  });

  it("prev wraps", () => {
    const q = q5();
    q.jump(0);
    expect(q.prev()).toBe(4);
  });

  it("shuffle visits every piece once per cycle and keeps current", () => {
    const q = q5();
    q.jump(2);
    q.setShuffle(true);
    expect(q.current).toBe(2);
    const seen = [2, q.next(false), q.next(false), q.next(false), q.next(false)];
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4]);
  });

  it("shuffle with repeat off stops after a full cycle", () => {
    const q = q5();
    q.jump(2);
    q.setShuffle(true);
    for (let i = 0; i < 4; i++) q.next(true);
    expect(q.next(true)).toBeNull();
  });

  it("shuffle off restores natural order", () => {
    const q = q5();
    q.jump(1);
    q.setShuffle(true);
    q.next(false);
    const c = q.current!;
    q.setShuffle(false);
    expect(q.current).toBe(c);
    expect(q.next(false)).toBe((c + 1) % 5);
  });

  it("cycleRepeat cycles", () => {
    const q = q5();
    expect([q.cycleRepeat(), q.cycleRepeat(), q.cycleRepeat()]).toEqual(["all", "one", "off"]);
    expect(q.repeat).toBe("off");
  });
});
