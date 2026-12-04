import { describe, expect, it } from "vitest";
import { foldIntoRange, keyLayout } from "./keyboard";

describe("keyLayout", () => {
  it("F2–C6 is 44 keys, 26 white", () => {
    const keys = keyLayout(41, 84);
    expect(keys).toHaveLength(44);
    expect(keys.filter((k) => !k.black)).toHaveLength(26);
    expect(keys[0]).toEqual({ midi: 41, black: false, whiteIndex: 0 });
    expect(keys[1]).toEqual({ midi: 42, black: true, whiteIndex: 0 });
  });
  it("C3–C5 has 15 white keys", () => {
    expect(keyLayout(48, 72).filter((k) => !k.black)).toHaveLength(15);
  });
});

describe("foldIntoRange", () => {
  it("leaves in-range notes alone", () => expect(foldIntoRange(60, 48, 72)).toBe(60));
  it("moves low notes up by octaves", () => expect(foldIntoRange(38, 41, 84)).toBe(50));
  it("moves high notes down by octaves", () => expect(foldIntoRange(81, 48, 72)).toBe(69));
});
