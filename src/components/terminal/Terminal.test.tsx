import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Terminal from "./Terminal";
import { fixture } from "../../test/fixture";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const setup = (onTrack = vi.fn()) => {
  const user = userEvent.setup();
  render(<Terminal data={fixture} onTrack={onTrack} />);
  const input = screen.getByRole("textbox", { name: /command/i });
  const output = screen.getByTestId("terminal-output");
  return { user, input, output, onTrack };
};

describe("Terminal", () => {
  it("renders welcome and six chips", () => {
    setup();
    expect(screen.getByText(/welcome/i)).toBeTruthy();
    const chips = within(screen.getByRole("group", { name: /commands/i })).getAllByRole("button");
    expect(chips.map((c) => c.textContent)).toEqual(["about", "experience", "projects", "resume", "contact", "help"]);
  });

  it("clicking a directory chip cd's into it", async () => {
    const { user, input, output } = setup();
    await user.click(screen.getByRole("button", { name: "projects" }));
    expect(output.textContent).toContain("cd projects");
    expect(output.textContent).toContain("reflect");
    expect(input.closest("label")?.textContent).toContain("projects $");
  });

  it("clicking the about chip shows the about content", async () => {
    const { user, output } = setup();
    await user.click(screen.getByRole("button", { name: "about" }));
    expect(output.textContent).toContain("Hello!");
  });

  it("clicking the help chip runs help", async () => {
    const { user, output } = setup();
    await user.click(screen.getByRole("button", { name: "help" }));
    expect(output.textContent).toContain("available commands");
  });

  it("typing a command and Enter runs it", async () => {
    const { user, input, output } = setup();
    await user.type(input, "help{Enter}");
    expect(output.textContent).toContain("available commands");
    expect((input as HTMLInputElement).value).toBe("");
  });

  it("ArrowUp recalls the previous command", async () => {
    const { user, input } = setup();
    await user.type(input, "whoami{Enter}");
    await user.type(input, "ls{Enter}");
    await user.type(input, "{ArrowUp}");
    expect((input as HTMLInputElement).value).toBe("ls");
    await user.type(input, "{ArrowUp}");
    expect((input as HTMLInputElement).value).toBe("whoami");
  });

  it("Tab completes", async () => {
    const { user, input } = setup();
    await user.type(input, "exp");
    await user.keyboard("{Tab}");
    expect((input as HTMLInputElement).value).toBe("experience");
  });

  it("Cmd+K clears the output in terminal mode", async () => {
    document.documentElement.dataset.mode = "terminal";
    const { user, input, output } = setup();
    await user.type(input, "help{Enter}");
    await user.type(input, "ls{Enter}");
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(output.textContent).toBe("");
    delete document.documentElement.dataset.mode;
  });

  it("Cmd+K does nothing outside terminal mode", async () => {
    const { user, input, output } = setup();
    await user.type(input, "help{Enter}");
    fireEvent.keyDown(window, { key: "k", metaKey: true });
    expect(output.textContent).toContain("available commands");
  });

  it("clear empties the output", async () => {
    const { user, input, output } = setup();
    await user.type(input, "help{Enter}");
    await user.type(input, "clear{Enter}");
    expect(output.textContent).not.toContain("available commands");
  });

  it("resume opens the pdf and tracks", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    const { user, input, onTrack } = setup();
    await user.type(input, "resume{Enter}");
    expect(open).toHaveBeenCalledWith("/Resume_Hannah_Liu.pdf", "_blank", "noopener");
    expect(onTrack).toHaveBeenCalledWith("resume");
    open.mockRestore();
  });

  it("output is a polite live region", () => {
    const { output } = setup();
    expect(output.getAttribute("aria-live")).toBe("polite");
  });

  it("clicking output with text selected does not steal focus", async () => {
    const { user, input, output } = setup();
    await user.type(input, "about{Enter}");
    (input as HTMLInputElement).blur();
    const para = within(output).getByText("Hello!");
    const range = document.createRange();
    range.selectNodeContents(para);
    const sel = window.getSelection()!;
    sel.removeAllRanges();
    sel.addRange(range);
    para.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(document.activeElement).not.toBe(input);
    sel.removeAllRanges();
  });

  it("tapping output on a touch device does not focus the input", async () => {
    window.matchMedia = ((q: string) => ({ matches: q.includes("coarse"), media: q })) as never;
    const { output, input } = setup();
    output.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(document.activeElement).not.toBe(input);
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  it("clicking empty terminal space on desktop focuses the input", () => {
    const { output, input } = setup();
    output.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(document.activeElement).toBe(input);
  });

  it("shows a blinking block cursor", () => {
    setup();
    const cursor = screen.getByTestId("cursor");
    expect(cursor.getAttribute("aria-hidden")).toBe("true");
    expect(cursor.className).toContain("cursor-blink");
  });

  it("cd updates the prompt directory", async () => {
    const { user, input } = setup();
    await user.type(input, "cd projects{Enter}");
    expect(input.closest("label")?.textContent).toContain("projects $");
  });

  it("tab completes directories after cd", async () => {
    const { user, input } = setup();
    await user.type(input, "cd pro");
    await user.keyboard("{Tab}");
    expect((input as HTMLInputElement).value).toBe("cd projects");
    await user.type(input, "{Enter}cd re");
    await user.keyboard("{Tab}");
    expect((input as HTMLInputElement).value).toBe("cd re");
  });

  it("projects inside projects/ can be opened but not cd'd into", async () => {
    const { user, input, output } = setup();
    await user.type(input, "cd projects{Enter}");
    await user.type(input, "cd reflect{Enter}");
    expect(output.textContent).toContain("open reflect");
    await user.type(input, "open reflect{Enter}");
    expect(output.textContent).toContain("Reflect.");
    expect(within(output).getByRole("link", { name: /GitHub/i }).getAttribute("href")).toBe(
      "https://github.com/hannahl123/Reflect",
    );
  });

  it("cd error leaves the directory unchanged", async () => {
    const { user, input, output } = setup();
    await user.type(input, "cd nope{Enter}");
    expect(output.textContent).toContain("cd: no such directory: nope");
    expect(output.textContent).toContain("~ $");
  });

  it("ask sends a question and displays the answer", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ answer: "Hannah builds things people enjoy using." }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { user, input, output } = setup();
    await user.type(input, "ask what does hannah build?{Enter}");
    await waitFor(() => expect(output.textContent).toContain("Hannah builds things people enjoy using."));
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.question).toBe("what does hannah build?");
    expect(body.context).toContain("Wealthsimple");
  });

  it("ask with no question shows usage", async () => {
    const { user, input, output } = setup();
    await user.type(input, "ask{Enter}");
    expect(output.textContent).toContain("usage: ask <question>");
  });

  it("ask failure shows a friendly error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const { user, input, output } = setup();
    await user.type(input, "ask hi{Enter}");
    await waitFor(() => expect(output.textContent).toContain("chat is unavailable right now"));
  });

  it("experience shows the team", async () => {
    const { user, input, output } = setup();
    await user.type(input, "experience{Enter}");
    expect(output.textContent).toContain("Payment Cards team");
  });
});
