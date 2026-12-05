import { describe, expect, it } from "vitest";
import { shouldStartOpen } from "./folds";

describe("shouldStartOpen", () => {
  it("desktop: every section open", () => expect(shouldStartOpen("about", { phone: false, hash: "" })).toBe(true));
  it("phone: work open", () => expect(shouldStartOpen("work", { phone: true, hash: "" })).toBe(true));
  it("phone: others closed", () => expect(shouldStartOpen("about", { phone: true, hash: "" })).toBe(false));
  it("phone: the #hash section opens", () => expect(shouldStartOpen("about", { phone: true, hash: "#about" })).toBe(true));
  it("phone: a hash for another section doesn't", () => expect(shouldStartOpen("contact", { phone: true, hash: "#about" })).toBe(false));
});
