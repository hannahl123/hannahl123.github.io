import { describe, expect, it } from "vitest";
import { formatTime, pieceDuration } from "./time";

describe("formatTime", () => {
  it("formats m:ss, flooring", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(5.9)).toBe("0:05");
    expect(formatTime(62)).toBe("1:02");
    expect(formatTime(600)).toBe("10:00");
  });
  it("treats negatives and NaN as zero", () => {
    expect(formatTime(-3)).toBe("0:00");
    expect(formatTime(Number.NaN)).toBe("0:00");
  });
});

describe("pieceDuration", () => {
  it("is lengthBeats at the piece tempo", () => {
    expect(pieceDuration({ id: "x", emoji: "", title: "", bpm: 72, events: [], lengthBeats: 68 })).toBeCloseTo(56.667, 2);
  });
});
