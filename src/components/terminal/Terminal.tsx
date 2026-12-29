import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { runCommand, type Block, type Tone } from "../../lib/terminal/commands";
import { complete } from "../../lib/terminal/complete";
import { askChat, type ChatMessage } from "../../lib/terminal/chat";
import { emphasis } from "../../lib/format";
import { trackResume } from "../../lib/analytics";
import type { SiteData } from "../../lib/types";

interface Props {
  data: SiteData;
  onTrack?: (e: "resume") => void;
}

interface Entry {
  id: number;
  input?: string;
  path?: string;
  blocks: Block[];
}

const CHIPS = ["about", "experience", "projects", "resume", "contact", "help"] as const;
const DIRS = new Set(["about", "experience", "projects", "resume", "contact"]);

const TONE: Record<Tone, string> = {
  default: "text-text",
  muted: "text-muted",
  pink: "text-pink",
  mint: "text-mint",
  butter: "text-butter",
  error: "text-error",
};

const CAT = {
  happy: "  /\\_/\\\n ( •ᴗ• )\n / >✿",
  love: "  /\\_/\\\n ( ♥ᴗ♥ )\n / >✿",
  confused: "  /\\_/\\\n ( •_• )?\n / >✿",
} as const;

function PromptLine({ path = "~", children }: { path?: string; children?: ReactNode }) {
  return (
    <span className="whitespace-pre-wrap break-words">
      <span className="text-pink">hannahl123</span>
      <span className="text-muted">@</span>
      <span className="text-mint">waterloo</span> <span className="text-muted">{path} $</span> {children}
    </span>
  );
}

function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case "text":
      return (
        <p className={`whitespace-pre-wrap ${TONE[block.tone ?? "default"]}`}>
          {emphasis(block.text).map((s, i) => (s.em ? <strong key={i} className="font-bold">{s.text}</strong> : s.text))}
        </p>
      );
    case "list":
      return (
        <ul className={`flex flex-wrap gap-x-5 gap-y-1 ${TONE[block.tone ?? "default"]}`}>
          {block.items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
      );
    case "links":
      return (
        <ul className="space-y-0.5">
          {block.items.map((l) => (
            <li key={l.href}>
              <span className="text-muted">→ </span>
              <a
                href={l.href}
                target={l.href.startsWith("mailto:") ? undefined : "_blank"}
                rel="noopener noreferrer"
                className="text-peri underline-offset-4 hover:underline"
              >
                {l.label}
              </a>
            </li>
          ))}
        </ul>
      );
    case "job": {
      const { job } = block;
      return (
        <div className="py-1">
          <p className="flex flex-wrap items-center gap-2">
            {job.logo && (
              <span className="inline-flex size-5 items-center justify-center rounded bg-[#fdfbff] p-0.5 ring-1 ring-card-border">
                <img src={job.logo.src} alt={job.company} className="size-full object-contain" />
              </span>
            )}
            <span className="text-butter">▸ {job.company}</span>
            <span>· {job.role}</span>
            <span className="text-muted">
              {job.team && <span className="text-mint">{job.team} team · </span>}
              {job.dateLabel} · {job.location}
            </span>
          </p>
          {job.points.map((p) => (
            <p key={p} className="pl-4 text-muted">
              - {p}
            </p>
          ))}
        </div>
      );
    }
    case "cat":
      return (
        <pre aria-hidden="true" className="ascii-cat text-pink leading-tight" data-mood={block.mood}>
          {CAT[block.mood]}
        </pre>
      );
  }
}

export default function Terminal({ data, onTrack = trackResume }: Props) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [value, setValue] = useState("");
  const [cwd, setCwd] = useState("~");
  const [hint, setHint] = useState<string[]>([]);
  const history = useRef<string[]>([]);
  const cursor = useRef(0);
  const nextId = useRef(0);
  const chatHistory = useRef<ChatMessage[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Keep the newest output in view inside the terminal window (not the page).
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [entries, hint]);

  // Focus the prompt when terminal mode is shown, except on touch devices (no surprise keyboard).
  useEffect(() => {
    const focusIfShown = () => {
      const coarse = window.matchMedia?.("(pointer: coarse)").matches;
      if (!coarse && document.documentElement.dataset.mode === "terminal") {
        inputRef.current?.focus({ preventScroll: true });
      }
    };
    focusIfShown();
    window.addEventListener("modechange", focusIfShown);
    return () => window.removeEventListener("modechange", focusIfShown);
  }, []);

  // Cmd+K clears the terminal, like a real shell.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!(e.metaKey && e.key.toLowerCase() === "k")) return;
      if (document.documentElement.dataset.mode !== "terminal") return;
      e.preventDefault();
      setEntries([]);
      setHint([]);
      chatHistory.current = [];
      inputRef.current?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const run = async (input: string) => {
    const trimmed = input.trim();
    if (trimmed) history.current.push(trimmed);
    cursor.current = history.current.length;
    setHint([]);

    const askMatch = /^ask(?:\s+([\s\S]*))?$/i.exec(trimmed);
    if (askMatch) {
      const question = (askMatch[1] ?? "").trim();
      if (!question) {
        setEntries((prev) => [
          ...prev,
          { id: nextId.current++, input, path: cwd, blocks: [{ type: "text", text: "usage: ask <question>", tone: "muted" }] },
        ]);
        return;
      }
      const id = nextId.current++;
      setEntries((prev) => [
        ...prev,
        { id, input, path: cwd, blocks: [{ type: "text", text: "thinking…", tone: "muted" }] },
      ]);
      try {
        const answer = await askChat(question, data, chatHistory.current);
        chatHistory.current = [...chatHistory.current, { role: "user", content: question }, { role: "assistant", content: answer }];
        setEntries((prev) =>
          prev.map((e) => (e.id === id ? { ...e, blocks: [{ type: "text", text: answer }] } : e)),
        );
      } catch {
        setEntries((prev) =>
          prev.map((e) =>
            e.id === id
              ? {
                  ...e,
                  blocks: [
                    { type: "text", text: "chat is unavailable right now — try 'contact' to reach me ✿", tone: "error" },
                  ],
                }
              : e,
          ),
        );
      }
      return;
    }

    const result = runCommand(input, data, cwd);
    if (result.cwd) setCwd(result.cwd);
    if (result.effect?.kind === "clear") {
      setEntries([]);
      chatHistory.current = [];
    } else {
      setEntries((prev) => [...prev, { id: nextId.current++, input, path: cwd, blocks: result.blocks }]);
    }
    if (result.effect?.kind === "open") window.open(result.effect.href, "_blank", "noopener");
    if (result.track) onTrack?.(result.track);
  };

  // Click empty terminal space to type, like a real terminal, but never steal a text
  // selection, hijack a link/button, or pop the keyboard on touch devices.
  const onSurfaceClick = (e: MouseEvent<HTMLElement>) => {
    if (window.getSelection()?.toString()) return;
    if ((e.target as Element).closest?.("a, button, input")) return;
    if (window.matchMedia?.("(pointer: coarse)").matches) return;
    inputRef.current?.focus({ preventScroll: true });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      run(value);
      setValue("");
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      const h = history.current;
      if (!h.length) return;
      cursor.current = Math.max(0, Math.min(h.length, cursor.current + (e.key === "ArrowUp" ? -1 : 1)));
      setValue(h[cursor.current] ?? "");
    } else if (e.key === "Tab") {
      if (!value.trim()) return; // let Tab move focus when the line is empty
      e.preventDefault();
      const r = complete(value, data, cwd);
      setValue(r.value);
      setHint(r.options.length > 1 ? r.options : []);
    }
  };

  return (
    <section aria-label="Interactive terminal" className="py-6" onClick={onSurfaceClick}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-display text-3xl font-bold text-title sm:text-4xl">
            {data.profile.name} <span className="text-pink">✿</span>
          </p>
          <p className="mt-2 text-muted">welcome! type a command, or click one below ↓</p>
          <p className="mt-1 text-sm text-muted">
            try <span className="text-mint">ask</span> anything about me — e.g.{" "}
            <span className="text-mint">ask what has hannah built?</span>
          </p>
        </div>
        <pre aria-hidden="true" className="hidden text-pink leading-tight sm:block">
          {CAT.happy}
        </pre>
      </div>

      <div role="group" aria-label="Commands" className="mt-4 flex flex-wrap gap-2">
        {CHIPS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              run(DIRS.has(c) ? `cd ${c}` : c);
            }}
            className="rounded-full border border-card-border px-3 py-1 text-sm text-text transition hover:border-pink hover:text-pink focus-visible:outline-2 focus-visible:outline-pink"
          >
            {c}
          </button>
        ))}
      </div>

      <div className="mt-6 flex h-[min(60vh,32rem)] min-h-72 flex-col rounded-xl border border-card-border bg-card text-sm leading-relaxed">
        <div ref={scrollRef} data-testid="terminal-scroll" className="terminal-scroll relative min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
          <div data-testid="terminal-output" aria-live="polite" className="space-y-3">
            {entries.map((entry) => (
              <div key={entry.id} className="space-y-1">
                <PromptLine path={entry.path}>{entry.input}</PromptLine>
                {entry.blocks.map((b, i) => (
                  <BlockView key={i} block={b} />
                ))}
              </div>
            ))}
          </div>
          {hint.length > 0 && <p className="mt-3 text-mint">{hint.join("  ")}</p>}
        {/* No horizontal gap: PromptLine already ends with a space, like the echoed lines. The
            top margin only applies once something is above the prompt; otherwise the first
            command would jump up by that margin when Enter moves it into the output. */}
        <label className={`flex items-center ${entries.length || hint.length ? "mt-3" : ""}`}>
          <span className="sr-only">Terminal command</span>
          <PromptLine path={cwd} />
          <span className="relative min-w-0 flex-1">
            <input
              ref={inputRef}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={onKeyDown}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="go"
              className={`w-full bg-transparent text-text outline-none ${value ? "caret-pink" : "caret-transparent"}`}
            />
            {!value && (
              <span
                data-testid="cursor"
                aria-hidden="true"
                className="cursor-blink pointer-events-none absolute top-1/2 left-0 h-[1.1em] w-[0.6em] -translate-y-1/2 bg-pink"
              />
            )}
          </span>
        </label>
        </div>
      </div>
    </section>
  );
}
