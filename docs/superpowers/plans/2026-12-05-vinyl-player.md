# Vinyl Mini Player + Cross-Page Music Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A small spinning vinyl record (bottom-left, every page) opens a player card driving the same music engine as the minimized piano scene, and the music keeps playing across minimize/restore and page navigation.

**Architecture:**
- The playback state machine moves out of `PianoScene.astro` into a pure, tested `createMusic()` module, with one browser singleton (`engine.ts`).
- Progress and controls markup becomes a shared `PlayerControls.astro`, wired by `bindControls()`. The piano scene and the vinyl card are both just views of the one engine.
- Astro's `<ClientRouter />` swaps pages without a reload. The player DOM is kept with `transition:persist`.
- Per-page scripts re-bind on `astro:page-load`. `<html>` state (theme, mode, js class, window state) is reapplied on `astro:after-swap`. The bubble transition moves from `pagereveal` to `astro:before-swap`.

**Tech Stack:** Astro 7 (`astro:transitions`), TypeScript, Tailwind v4 theme tokens, Web Audio (existing `synth.ts`), Vitest, playwright-core scratch checks against `astro preview` on port 4329.

**Spec:** `docs/superpowers/specs/2026-12-05-vinyl-player-design.md`

## Global Constraints

- No new dependencies beyond Astro's built-in `astro:transitions`.
- Theme tokens only (`var(--color-*)`); light theme (`html[data-theme="light"]`) must look right.
- Reduced motion: no spin, no bubbles.
- Existing tests keep passing; new pure logic gets unit tests. `npm test`, `npx astro check` (0 errors) and `npm run build` must pass at the end of every task.
- Work on branch `minimize-piano`. Never stage `.github/workflows/deploys.yml` or `.gitignore`; `git add` only the files named in each task.
- Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Record: 64px desktop, 48px at `max-width: 640px`; `<button aria-label="Music player" aria-expanded>`.
- A hard reload starts fresh (no music). Close (red button) stops the music. Restore from minimized keeps it playing.
- Browser checks: `npm run build && npx astro preview --port 4329` in the background. Scripts live in the session scratchpad (`$S` below = `/Users/hannahl/.claude-tmp/claude-501/-Users-hannahl-Downloads-hannahl123-github-io/4eabdcc0-6cee-4763-9023-ad436463cc0d/scratchpad`), launch chromium with `--autoplay-policy=no-user-gesture-required`, and click floating emojis with `{ force: true }`.

## Review Focus

1. **Duplicate listeners after several navigations:** after navigating `/ → /projects → / → /projects`, one click on any control does exactly one thing (play toggles once; minimize minimizes; theme flips once). Test: Task 3 `nav-check.cjs` "no double binding".
2. **Browser back/forward:** `page.goBack()` mid-piece keeps the music playing and keeps theme/mode. Test: Task 3 `nav-check.cjs` "back button".
3. **Clicking a page link while the card is open:** the card closes (outside click), the page changes, and the music continues. Test: Task 4 `vinyl-check.cjs` "link with card open".
4. **Reduced motion:** navigation still works with no `.bubble-layer` ever added, and the disc has no running animation. Test: Task 3 "reduced motion nav" and Task 4 "reduced motion: no spin".
5. **Phones (360×740):** the card fits inside the viewport with no horizontal scroll, and the record stays clear of the dock pill. Test: Task 4 `vinyl-check.cjs` "phone layout".

---

### Task 1: Shared music engine

**Files:**
- Create: `src/lib/piano/music.ts`, `src/lib/piano/music.test.ts`, `src/lib/piano/engine.ts`
- Modify: `src/components/PianoScene.astro` (script only)

**Interfaces:**
- Consumes:
  - `createPlayer(clock: Clock, onNote)` and `type Clock` from `scheduler.ts`
  - `createQueue(size, random)` and `type Repeat` from `queue.ts`
  - `pieceDuration(p)` from `time.ts`
  - `type NoteEvent`, `type Piece` and `PIECES` from `songs.ts`
  - `createSynth()` from `synth.ts`
- Produces:

```ts
// music.ts
export type PlayMode = "idle" | "playing" | "paused";
export interface MusicState { mode: PlayMode; current: number | null; shuffle: boolean; repeat: Repeat }
export interface Sound { tone(midi: number, vel: number, delaySec: number): void; silence(): void; resume(): Promise<void> | void }
export interface Music {
  readonly state: MusicState;                      // fresh snapshot each read
  position(): { pos: number; dur: number } | null; // live while playing, frozen while paused, full in the gap; null when idle
  midPiece(): boolean;                             // notes are being scheduled (false in the gap and when paused or idle)
  pick(i: number): void;   // emoji: same piece mid-piece → pause; same piece paused mid-piece → resume; else play i from 0
  toggle(): void;          // play button: playing → pause; paused → resume; idle → play queue.next(false)
  next(): void;            // play queue.next(false)
  prev(): void;            // play queue.prev()
  seek(sec: number): void; // paused: move the resume point; playing: restart from sec; idle: no-op
  setShuffle(on: boolean): void;
  cycleRepeat(): void;
  stop(): void;            // silence everything → idle
  subscribe(fn: (s: MusicState) => void): () => void; // on every state change (not time ticks); returns unsubscribe
  onNote(fn: (e: NoteEvent, delaySec: number) => void): () => void;
}
export function createMusic(deps: { clock: Clock; sound: Sound; pieces: readonly Piece[]; random?: () => number; gapMs?: number /* default 1500 */ }): Music;

// engine.ts (browser only; the one instance per tab)
export const synth: ReturnType<typeof createSynth>;
export const music: Music; // clock.now = synth.now(), window timers, pieces = PIECES
```

Port the behaviour exactly as it is in today's PianoScene script:
- `playIndex`, `advance`, `onPieceEnd`, `pause`, `resume` and `clearPlayback` move into the engine. Keep the gap-pause rule: Play while paused in the gap plays `queue.next(true) ?? queue.next(false)`.
- `pick()` holds today's emoji click logic.
- `subscribe` listeners fire after each state change.
- `onNote` listeners get every scheduled note. `sound.tone` is called by the engine itself, before listeners run.

- [ ] **Step 1: Write the failing tests in `music.test.ts`.** Copy the `fakeClock()` helper from `scheduler.test.ts`. Use a fake `Sound` that records calls, and two tiny pieces (e.g. 4 beats at 60 bpm = 4s, one note per beat). Tests:
  - `pick from idle plays that piece`: `state` is `{mode:"playing", current:1}`, `sound.resume` called, the subscriber was called with mode "playing".
  - `pick the playing piece pauses, again resumes from the same point`: advance 2 → `pick(1)` → mode "paused" and `position().pos ≈ 2`. Advance 5 → pos still ≈ 2. Then `pick(1)` → playing and pos ≈ 2.
  - `toggle from idle plays the first piece in order`: current 0.
  - `seek while paused moves the resume point only`: mode stays "paused", pos = 3, and no `tone` calls during advance(1).
  - `seek while playing jumps`: pos ≈ 3, still "playing".
  - `auto-advances after the gap`: piece 0 (4s) ends, then advance(1.4) → current still 0 and `midPiece()` false. Advance(0.2) → current 1.
  - `repeat off: last piece ends → idle`: `position()` null.
  - `stop silences and goes idle`: `sound.silence` called, mode "idle".
  - `onNote listeners get notes; unsubscribe stops them`.
  - `restart after stop doesn't double-schedule`: `pick(0)`, `stop()`, `pick(0)`, advance(1) → exactly the notes of one playthrough (no duplicates).

- [ ] **Step 2: Run** `npx vitest run src/lib/piano/music.test.ts`. Expected: FAIL (`createMusic` is not exported).

- [ ] **Step 3: Implement `createMusic` in `music.ts`, and `engine.ts`** as the singleton wiring (`createSynth()` + `createMusic({ clock: {now: () => synth.now(), setTimer: window.setTimeout, clearTimer: window.clearTimeout}, sound: synth, pieces: PIECES })`).

- [ ] **Step 4: Run** `npx vitest run src/lib/piano/music.test.ts`. Expected: PASS.

- [ ] **Step 5: Refactor the PianoScene script onto `music` and `synth` from `engine.ts`.**
  - The scene keeps only its view parts: `render()` from `music.subscribe`, the 250ms progress interval, the drag flag, key lights via `music.onNote` (only while `running`), drift notes and hand-played keys (`synth.tone`/`synth.resume`).
  - **Behaviour change:** the `windowstate` listener now does:
    - `minimized` → `start()` (visuals).
    - `open` → `stop()` visuals only. Remove `stopPlayback()` from `stop()`.
    - `closed` → `stop()` + `music.stop()`.
  - Key-light timeouts already scheduled are cleared in `stop()`.

- [ ] **Step 6: Browser check.** Update `$S/progress-check.cjs`: the "after restore: idle again" check becomes "after restore: still playing" (elapsed advances while restored, and minimizing again shows the same piece). Add "close stops music" (minimize, play, Esc to restore, press the red close, reopen, minimize → idle `0:00`). Run `node $S/progress-check.cjs`. Expected: all PASS. Then `node $S/gap-check.cjs`: all PASS.

- [ ] **Step 7:** `npm test && npx astro check && npm run build`, all green. Then commit:

```bash
git add src/lib/piano/music.ts src/lib/piano/music.test.ts src/lib/piano/engine.ts src/components/PianoScene.astro
git commit -m "refactor(piano): shared music engine; restoring keeps the music playing, close stops it"
```

---

### Task 2: Shared player controls markup + binder

**Files:**
- Create: `src/components/player/PlayerControls.astro`, `src/lib/piano/bind-controls.ts`
- Modify: `src/components/PianoScene.astro` (markup + CSS + script)

**Interfaces:**
- Consumes: `music: Music` from `engine.ts` (Task 1).
- Produces:
  - `<PlayerControls />`: the `.ps-progress` row (elapsed `[data-elapsed]`, `.ps-track` with `input[data-seek]` and the walking-kitty `.ps-cat` SVG, remaining `[data-remaining]`) and the `.ps-controls` row (`[data-ctl]` = shuffle/prev/play/next/repeat). Markup is moved verbatim from PianoScene. The `.ps-progress`, `.ps-cat*` and `.ps-controls`/`.ps-ctl` base CSS moves with it (`is:global`). Scene-only overrides (phone/short-screen sizes) stay in PianoScene under `#piano-scene`.
  - `bindControls(root: HTMLElement, music: Music, opts: { idleText: string }): void`, which wires everything inside `root`:
    - the controls
    - the seek drag/preview/change logic (today's `dragging`, `showTimes`, `updateProgress`, `seekTo`)
    - `[data-piece]` buttons → `music.pick(index)`, matched by `PIECES[i].id`, with `aria-pressed` set
    - `[data-now]` text, using the same strings as today's LCD (`♪ now playing: <title>` / `paused: <title>` / `opts.idleText`)
    - the `.playing` class on `.ps-progress`, set while `music.midPiece()` (kitty legs walk)
    - updates from `music.subscribe` plus its own 250ms interval

    Call it once per root. Roots are persisted, so it is never re-called.

- [ ] **Step 1: Move the markup and CSS.** The scene renders `<PlayerControls />` where the rows were. Add `data-now` to the scene LCD.
- [ ] **Step 2: Replace the scene's control, seek and render code** with `bindControls(scene, music, { idleText: "click a floating emoji ✦" })`. Floating emojis keep `data-piece`.
- [ ] **Step 3: Browser check.** Scope `$S/progress-check.cjs` and `$S/gap-check.cjs` selectors to `#piano-scene` (a second copy arrives in Task 4). Run both. Expected: all PASS, including the four layout sizes.
- [ ] **Step 4:** `npm test && npx astro check && npm run build`, all green. Then commit:

```bash
git add src/components/player/PlayerControls.astro src/lib/piano/bind-controls.ts src/components/PianoScene.astro
git commit -m "refactor(piano): reusable player controls bound to the shared engine"
```

---

### Task 3: Client-side navigation with persisted player

**Files:**
- Create: `src/lib/bubbles.ts`
- Modify:
  - `src/layouts/Base.astro`
  - `src/styles/global.css` (remove the `@view-transition { navigation: auto; }` block only)
  - `src/components/WindowChrome.astro`
  - `src/components/ModeToggle.astro`
  - `src/components/ThemeToggle.astro`
  - `src/components/TopBar.astro`
  - `src/components/read/SectionIndex.astro`

**Interfaces:**
- Consumes: `readTheme`/`readMode` (`src/lib/theme.ts`, `src/lib/mode.ts`); `navigate` from `astro:transitions/client`.
- Produces:
  - `spawnBubbles(finished: Promise<unknown>): void` in `bubbles.ts`. This is today's `pagereveal` body: 18 bubbles, the same colours and maths. It appends `.bubble-layer` to `document.documentElement` and removes it when `finished` settles.
  - Persist names (later tasks add `vinyl`): `transition:persist="dock"` on `#dock`, `"piano"` on `#piano-scene`, `"goodbye"` on `#goodbye`.

- [ ] **Step 1: Base.astro.**
  - Add `import { ClientRouter } from "astro:transitions"` and `<ClientRouter fallback="swap" />` in `<head>`.
  - Delete the `pagereveal` block from the inline script.
  - In the module script, add:
    - `astro:before-swap`: if `e.viewTransition` and reduced motion is off, call `spawnBubbles(e.viewTransition.finished)`.
    - `astro:after-swap`: put back the `js` class (replacing `no-js`) and set `data-theme = readTheme(localStorage, prefers-dark)`. Set `data-mode` to `readMode()` when the new page has `[data-mode-btn]`, otherwise `"read"`.
  - The resume-click handler stays as it is (document-level, so it binds once).
- [ ] **Step 2: Re-init per-page scripts.** Wrap each body in `document.addEventListener("astro:page-load", init)`. `page-load` also fires on first load, so there is no separate first call. In each `init`, query fresh elements; listeners on the persisted `document`/`window`/`matchMedia` objects stay outside `init`.
  - ThemeToggle: the system-theme `change` listener stays outside `init`.
  - TopBar: the `fullscreenchange` listeners stay outside and look up the button when they fire.
  - SectionIndex: keep the observer in a module variable and `disconnect()` it at the start of `init`.
  - ModeToggle: unchanged logic inside `init`.
- [ ] **Step 3: WindowChrome.**
  - Add the three persist names above.
  - Keep `state` in a module variable.
  - `win` (`#window`) is re-queried in `apply()`, because it is replaced on every swap.
  - The minimize/close button enabling and binding moves into `astro:page-load`.
  - `astro:after-swap` → `apply(state)` (restores `data-window` and `inert`).
  - Reopen: on `/`, `set("open")`. Elsewhere, set `state = "open"` and call `navigate("/")`; the after-swap `apply` hides the goodbye screen inside the bubble transition.
  - Dock, reopen and Esc stay bound once.
- [ ] **Step 4: Browser check.** Write `$S/nav-check.cjs`. Expected PASS lines:
  - `bubbles on nav`: clicking `~/projects ↗` adds `.bubble-layer` during the transition and removes it after. The URL becomes `/projects` with no full reload (a `window.__marker` set before the click survives).
  - `root animations`: during the nav, `document.getAnimations()` includes `page-out` and `page-in` on the root pseudo-elements. If Astro's default fade replaces them, fix that before passing (e.g. `transition:animate="none"` on `<html>`, or raising the selector specificity), then re-run.
  - `music survives nav`: minimize on `/`, pick `starry`, restore, navigate to `/projects`, wait 2s, minimize → the same piece and elapsed has advanced.
  - `theme + mode survive`: set light theme and terminal mode on `/`, go to `/projects` (`data-theme="light"`, `data-mode="read"`, has class `js`), come back (`data-mode="terminal"`, and the terminal input is focusable and runs `help`).
  - `back button`: `page.goBack()` mid-piece → still playing, theme kept.
  - `no double binding`: after `/ → /projects → / → /projects`, one theme click flips once, and one minimize click → `data-window="minimized"`. Restore via the dock.
  - `reopen elsewhere`: close on `/projects`, reopen → at `/`, window open, goodbye hidden.
  - `section index + fullscreen`: after returning to `/`, scrolling to `#work` sets `aria-current` on its link, and the fullscreen button is enabled.
  - `reduced motion nav`: `reducedMotion: "reduce"` context → navigation works and `.bubble-layer` never appears.
  - `no-VT fallback`: delete `document.startViewTransition` via `addInitScript`; navigation still swaps and music continues.

  Run it. All PASS. Re-run `progress-check.cjs` and `gap-check.cjs`: all PASS.
- [ ] **Step 5:** `npm test && npx astro check && npm run build`, all green. Then commit:

```bash
git add src/lib/bubbles.ts src/layouts/Base.astro src/styles/global.css src/components/WindowChrome.astro src/components/ModeToggle.astro src/components/ThemeToggle.astro src/components/TopBar.astro src/components/read/SectionIndex.astro
git commit -m "feat: client-side navigation keeps the piano music playing across pages"
```

---

### Task 4: Vinyl record + player card

**Files:**
- Create: `src/components/player/Vinyl.astro`
- Modify: `src/components/WindowChrome.astro` (render `<Vinyl />`)

**Interfaces:**
- Consumes: `<PlayerControls />` and `bindControls` (Task 2); `music` (Task 1); `PIECES`; `transition:persist` (Task 3).
- Produces: `<div id="vinyl" data-requires-js transition:persist="vinyl">`, containing:
  - the record `<button data-vinyl-btn aria-label="Music player" aria-expanded="false" aria-controls="vinyl-card">`
  - the card `<div id="vinyl-card" role="region" aria-label="Music player controls" hidden>`

Decisions:
- **Record:** fixed bottom-left (`left: 16px; bottom: 16px`; 12px on phones), `z-index: 40` (below the dock and goodbye screen at z-50). 64px, or 48px at `max-width: 640px`.
  - SVG disc: dark grooves via a `--color-text`-tinted ring gradient on a near-black disc, with a pink (`--color-pink`) label holding `[data-label]`. The label shows the current piece emoji, or `♪` when idle.
  - Tonearm: a small SVG bar top-right that pivots at its base. Lifted is `rotate(-25deg)`; resting is `0`, with a 0.4s transition.
  - `#vinyl[data-state="playing"]` spins the disc (`spin 6s linear infinite`) and rests the arm. Any other state: disc paused, arm lifted.
- **Card:**
  - Contents: a `[data-now]` line, `<PlayerControls />`, and a row of five `[data-piece]` buttons (emoji, `aria-label="Play <title>"`).
  - Desktop: `width: 320px`, placed to the right of the record (`left: calc(16px + 64px + 12px); bottom: 16px`).
  - At `max-width: 640px`: `left: 12px; right: 12px; bottom: calc(12px + 48px + 10px)`.
  - Styled with `bg-card`, `border-card-border` and rounded-2xl.
  - `bindControls(card, music, { idleText: "pick a song ♪" })`.
- **Open/close:**
  - Record click toggles `hidden` and `aria-expanded`.
  - A `pointerdown` outside `#vinyl` closes the card.
  - Esc while open closes it and focuses the record.
  - `data-state` and the label update from `music.subscribe`.
- **Hidden:** while the window is minimized or closed (`html[data-window="minimized"] #vinyl, html[data-window="closed"] #vinyl { display: none }`); when minimizing, also close the card. Hidden without JS (`data-requires-js`).
- **Reduced motion:** the global reduce rule already kills the animation and transition. Check it.

- [ ] **Step 1: Build `Vinyl.astro` and render it in WindowChrome.**
- [ ] **Step 2: Browser check.** Write `$S/vinyl-check.cjs`. Expected PASS lines:
  - `record a11y`: a button with name "Music player" and `aria-expanded` false. Clicking it → true and the card is visible. Esc → card hidden and focus on the record. Clicking outside closes it.
  - `play from card`: pick 🌧️ in the card → `data-state="playing"`, label `🌧️`, disc animation running, elapsed advances.
  - `shared with scene`: minimize → the record is hidden, the scene LCD reads `♪ now playing: <rainy title>`, the scene elapsed is within 1s of the card's, and keys light. Restore → still playing.
  - `pause from record card`: play button → `data-state="paused"`, disc animation paused, label keeps 🌧️.
  - `link with card open`: card open, click `~/projects ↗` → card hidden, URL `/projects`, still playing, and exactly one `#vinyl` in the DOM.
  - `closed hides`: close → `#vinyl` not displayed and music stopped.
  - `light theme`: screenshot `$S/vinyl-light.png` of the card in light theme. Review it by eye: readable text, visible disc and label.
  - `phone layout`: at 360×740 the record is 48px, the open card is fully in the viewport, there is no horizontal scroll, and while minimized the record (hidden) doesn't overlap the dock. Also check at 1280×800. Save screenshots `$S/vinyl-360.png` and `$S/vinyl-1280.png`.
  - `reduced motion: no spin`: the disc has no running animation while playing.
  - `hard reload`: `page.reload()` → idle, label `♪`.

  Run it: all PASS. Re-run `nav-check.cjs`, `progress-check.cjs` and `gap-check.cjs`: all PASS.
- [ ] **Step 3:** `npm test && npx astro check && npm run build`, all green. Then commit:

```bash
git add src/components/player/Vinyl.astro src/components/WindowChrome.astro
git commit -m "feat: vinyl mini player for listening while browsing the site"
```

---

### Task 5: Docs touch-up + final review

**Files:**
- Modify: `docs/superpowers/specs/2026-12-04-minimize-piano-design.md` (one addendum line: restore no longer stops music; see the vinyl spec)

- [ ] **Step 1:** Add the addendum line and commit it (`git add` that one file).
- [ ] **Step 2:** Final whole-branch review per the chosen execution skill. Then report the deferred minors carried from the piano work:
  - AudioContext isn't suspended after a restore
  - phone keys are about 21px
  - key-light timers are untracked
  - shuffle edge cases
  - emoji `aria-label` stays "Play…"
