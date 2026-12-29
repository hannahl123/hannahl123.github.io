import { afterEach, describe, expect, it, vi } from "vitest";
import { askChat, buildContext } from "./chat";
import { fixture } from "../../test/fixture";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("chat", () => {
  it("builds context from site data", () => {
    const ctx = buildContext(fixture);
    expect(ctx).toContain("Hannah Liu");
    expect(ctx).toContain("Hello!");
    expect(ctx).toContain("Wealthsimple");
    expect(ctx).toContain("Reflect.");
    expect(ctx).toContain("a@b.co");
  });

  it("includes AI-only profile fields when present", () => {
    const ctx = buildContext({
      ...fixture,
      profile: {
        ...fixture.profile,
        interests: ["piano", "crocheting"],
        personality: ["curious builder"],
        faq: [{ q: "What are you looking for?", a: "Summer 2027 internships" }],
      },
    });
    expect(ctx).toContain("Interests and hobbies:\n- piano\n- crocheting");
    expect(ctx).toContain("Personality and working style:\n- curious builder");
    expect(ctx).toContain("FAQ:\nQ: What are you looking for?\nA: Summer 2027 internships");
  });

  it("posts question, history, and context and returns the answer", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ answer: "I'm Hannah!" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const answer = await askChat("who are you?", fixture, [{ role: "user", content: "hi" }]);
    expect(answer).toBe("I'm Hannah!");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://hannahl-chat.hannahl123.workers.dev");
    expect(init.method).toBe("POST");
    const body = JSON.parse(init.body);
    expect(body.question).toBe("who are you?");
    expect(body.history).toEqual([{ role: "user", content: "hi" }]);
    expect(body.context).toContain("Wealthsimple");
  });

  it("throws the worker's error message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "too many questions" }), { status: 429 })),
    );
    await expect(askChat("hi", fixture, [])).rejects.toThrow("too many questions");
  });

  it("throws on non-json or empty answers", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>nope</html>", { status: 500 })));
    await expect(askChat("hi", fixture, [])).rejects.toThrow(/500/);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ answer: " " }), { status: 200 })));
    await expect(askChat("hi", fixture, [])).rejects.toThrow(/empty/);
  });
});
