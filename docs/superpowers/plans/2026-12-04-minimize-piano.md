# Minimize Piano Scene Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When the window is minimized, show a piano scene with five floating emoji buttons; each emoji makes the piano play its calm piece by itself.

**Architecture:** Pure, unit-tested logic lives in `src/lib/piano/` (song data and composer, note scheduler, keyboard layout). A thin browser-only Web Audio voice (`synth.ts`) makes the sound. `src/components/PianoScene.astro` renders the scene and wires everything up. `WindowChrome.astro` renders it and announces window state changes with a `windowstate` event, which the scene uses to start and stop.

**Tech Stack:** Astro 7 components with inline `<script>` (TypeScript), Tailwind v4 theme tokens, Web Audio API, Vitest (node environment for `src/**/*.test.ts`).

**Spec:** `docs/superpowers/specs/2026-12-04-minimize-piano-design.md`. The working reference mockup is `.superpowers/brainstorm/69324-1796399890/content/piano-v5.html` (local only). Port its composer, synth values and visuals; the spec wins where they differ.

## Global Constraints

- Branch `minimize-piano`. Never push or merge to `main`. Do not commit the pre-existing unrelated edits to `.github/workflows/deploys.yml` or `src/components/WindowChrome.astro` lines 87-92 (the reopen change). Stage only your own hunks (`git add -p`).
- No new dependencies. No audio files. Sound starts only from a user click.
- Colours come from theme tokens (`--color-pink`, `--color-peri`, `--color-mint`, `--color-butter`, `--color-card`, `--color-card-border`, `--color-chrome`, `--color-bg`, `--color-muted`), so the light theme works automatically.
- Pieces in this exact order, with these emojis and titles: 🌌 `starry night`, 🌧️ `rainy window`, 🌙 `Gymnopédie No. 1 (Satie)`, 🍵 `peppermint tea`, 🌸 `long walk`.
- No copyrighted melodies.
- `prefers-reduced-motion: reduce` turns off bobbing, drifting notes, twinkling and floating key notes. Playback and key highlighting stay on.
- Nothing in the scene runs (timers, drift loop, audio) unless `data-window="minimized"`.
- `npm test`, `npm run check` and `npm run build` must pass at the end of every task.

## Review Focus

1. **Switching pieces quickly** (click 🌌 then 🍵 within a second): the first piece's queued notes must not sound or light keys. Test in Task 2 (`stop cancels queued notes`).
2. **Restoring mid-song** (dock pill, Esc, or close): sound and highlights stop at once, and nothing keeps running. Test in Task 2 (`stop is idempotent and silences`) plus the manual check in Task 3.
3. **Tab in the background while playing** (timers get throttled): coming back must not fire a burst of stale notes. The scheduler drops events more than 0.3s late. Test in Task 2 (`drops stale events after a stall`).
4. **Minimize, restore, minimize repeatedly:** must not start duplicate drift loops or stack scene listeners. Guarded by idempotent `start()`/`stop()` in Task 3, checked manually.
5. **Phone at 360px wide:** the keyboard fills the width at the bottom with no horizontal scroll, keys are tappable, and the emojis sit above it without covering the keys or the dock pill. Manual check in Task 4.

---

## File Structure

- Create `src/lib/piano/songs.ts`: types, seeded RNG, `compose()`, the Gymnopédie transcription, and the `PIECES` list.
- Create `src/lib/piano/songs.test.ts`.
- Create `src/lib/piano/scheduler.ts`: `createPlayer()` with an injected clock and timers.
- Create `src/lib/piano/scheduler.test.ts`.
- Create `src/lib/piano/keyboard.ts`: `keyLayout()`.
- Create `src/lib/piano/keyboard.test.ts`.
- Create `src/lib/piano/synth.ts`: Web Audio voice (browser-only, not unit-tested).
- Create `src/components/PianoScene.astro`: markup, styles and client script.
- Modify `src/components/WindowChrome.astro`: render `<PianoScene />`, and dispatch `windowstate` from `apply()`.

---

### Task 1: Song data and composer

**Files:** Create `src/lib/piano/songs.ts`, `src/lib/piano/songs.test.ts`

**Interfaces — Produces:**
```ts
export type NoteEvent = { beat: number; midi: number; vel: number; lh: boolean };
export type Piece = { id: string; emoji: string; title: string; bpm: number; events: NoteEvent[]; lengthBeats: number };
export function rng(seed: number): () => number;               // mulberry32, as in the mockup
export function compose(opts: { seed: number; key: number; bpm: number; prog: [number, number[]][]; bars?: number; swing?: number }): Omit<Piece, "id" | "emoji" | "title">;
export const PIECES: readonly Piece[];                          // ids: starry, rainy, gymnopedie, tea, walk
```

- [ ] **Step 1: Write failing tests** in `songs.test.ts`:
  - `PIECES has the five pieces in spec order`: `PIECES.map(p => p.emoji + " " + p.title)` equals `["🌌 starry night","🌧️ rainy window","🌙 Gymnopédie No. 1 (Satie)","🍵 peppermint tea","🌸 long walk"]`.
  - `compose is deterministic`: two calls with the same options return deep-equal results, and seed 8 differs from seed 7.
  - `events are sorted and in keyboard range`: for every piece, `events` is non-decreasing by `beat`, every `midi` is within `38..84` (Gymnopédie's low D2 = 38 sits below the keyboard), every `vel` is within `(0, 1]`, and `lengthBeats` is greater than the last event's `beat`.
  - `melody is pentatonic or chord tone`: for `compose({seed:7,key:2,bpm:72,prog:STARRY})`, every non-`lh` event's pitch class is in D-major pentatonic `{2,4,6,9,11}` or a tone of that bar's chord.
  - `has both hands`: every piece has at least one `lh: true` event and at least one `lh: false` event.
- [ ] **Step 2: Run** `npx vitest run src/lib/piano/songs.test.ts`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** by porting `rng`, `compose`, the chord constants and the Gymnopédie IIFE from mockup v5 into typed exports, using objects instead of tuples. Progressions and seeds, verbatim from the mockup: starry `{seed:7,key:2,bpm:72}` D maj7 / B m7 / G maj7 / A sus; rainy `{seed:21,key:0,bpm:66}` A m7 / F maj7 / C maj7 / G add9; tea `{seed:5,key:0,bpm:80,swing:.08}` D m7 / G 7 / C maj7 / A 7; walk `{seed:42,key:5,bpm:88}` F add9 / C add9 / D m7 / B♭ maj7. Gymnopédie: bpm 78, same bars as the mockup.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** with `git commit -m "feat(piano): song data and seeded composer"`.

### Task 2: Note scheduler

**Files:** Create `src/lib/piano/scheduler.ts`, `src/lib/piano/scheduler.test.ts`

**Interfaces — Consumes:** `Piece`, `NoteEvent` from Task 1. **Produces:**
```ts
export type Clock = { now(): number; setTimer(fn: () => void, ms: number): unknown; clearTimer(h: unknown): void }; // now() in seconds
export function createPlayer(clock: Clock, onNote: (e: NoteEvent, delaySec: number) => void): {
  play(piece: Piece, onEnd?: () => void): void;   // stops any current piece first
  stop(): void;                                  // idempotent; cancels queued notes; never calls onEnd
  readonly playing: Piece | null;
};
export const LOOKAHEAD = 0.25; export const TICK_MS = 60; export const STALE = 0.3;
```
Algorithm: on each tick, hand every not-yet-sent event with `beat*60/bpm < elapsed + LOOKAHEAD` to `onNote` with `delaySec = max(0, eventTime - elapsed)`. Skip (do not send) events where `elapsed - eventTime > STALE`. When `elapsed > lengthBeats*60/bpm`, set `playing = null` and call `onEnd`. A play token invalidates ticks from an earlier `play`.

- [ ] **Step 1: Write failing tests** using a fake clock (manual `t` plus a timer queue you advance):
  - `sends early events within lookahead`: after `play`, the first tick sends only events with time `< 0.25s`.
  - `plays the whole piece then ends`: advancing past the length sends every event exactly once, calls `onEnd` once, and leaves `playing === null`.
  - `stop cancels queued notes`: play A, advance 0.5s, `play(B)`. No further A events are sent, and `playing === B`.
  - `stop is idempotent and silences`: calling `stop()` twice throws nothing, sends nothing more, never calls `onEnd`, and leaves `playing === null`.
  - `drops stale events after a stall`: play, jump the clock forward 5s, then tick once. Only events within `STALE` of now are sent, not the backlog.
- [ ] **Step 2: Run** `npx vitest run src/lib/piano/scheduler.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `createPlayer` as specified.
- [ ] **Step 4: Run** it again. Expected: PASS.
- [ ] **Step 5: Commit** with `git commit -m "feat(piano): look-ahead note scheduler"`.

### Task 3: Piano scene (desktop) wired to minimize

**Files:** Create `src/lib/piano/keyboard.ts`, `src/lib/piano/keyboard.test.ts`, `src/lib/piano/synth.ts`, `src/components/PianoScene.astro`. Modify `src/components/WindowChrome.astro`.

**Interfaces — Consumes:** `PIECES` (Task 1), `createPlayer` (Task 2). **Produces:**
```ts
// keyboard.ts
export type Key = { midi: number; black: boolean; whiteIndex: number }; // black keys share the index of the white key to their left
export function keyLayout(lo: number, hi: number): Key[];
// synth.ts
export function createSynth(): { tone(midi: number, vel: number, delaySec: number): void; silence(): void; resume(): Promise<void> };
// WindowChrome apply(): document.dispatchEvent(new CustomEvent("windowstate", { detail: state }))  // "open" | "minimized" | "closed"
```

- [ ] **Step 1: Write failing tests** in `keyboard.test.ts`:
  - `keyLayout(41, 84)` has 44 keys, of which 26 are white. The first key is `{midi:41, black:false, whiteIndex:0}`, and 42 is `{black:true, whiteIndex:0}`.
  - `keyLayout(48, 72)` has 15 white keys.
- [ ] **Step 2: Run** `npx vitest run src/lib/piano/keyboard.test.ts`. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run it again. Expected: PASS.
- [ ] **Step 5: Implement `synth.ts`** by porting the v5 `audio()` and `tone()` (felt-piano partials, low-pass envelope, 3s generated reverb, wet 0.35, master 0.6, compressor threshold −20 and ratio 3). Create the `AudioContext` lazily on the first `tone`/`resume`. `silence()` ramps a per-play bus gain to 0 over 0.08s and then swaps in a fresh bus, so notes already scheduled are cut off without clicks.
- [ ] **Step 6: Implement `PianoScene.astro`**, a `<section id="piano-scene" hidden aria-label="Piano">` containing stars, the LCD (`aria-live="polite"`), a keyboard built from `keyLayout(41, 84)` at build time (white `22px`, black `14px`, as in the mockup), and five `<button class="emo">` with `aria-label="Play <title>"`, a `.tip` showing the title, and `aria-pressed` reflecting playback. Desktop emoji positions (`left%, top%`): 🌌 14,20 · 🌧️ 86,22 · 🌙 50,11 · 🍵 13,78 · 🌸 87,76. Keep the scene below the dock pill's z-index (`z-50`), so the pill stays clickable. Port the CSS from v5 using theme tokens.
  Client script:
  - `start()`: unhide, begin the drift loop (every 1100ms while idle, 350ms while playing), and create stars once.
  - `stop()`: `player.stop()`, `synth.silence()`, clear the drift timer, remove drift nodes, reset emoji/LCD state, and hide.
  - Both are idempotent.
  - Listen for `windowstate`: call `start()` when the state is `minimized`, otherwise `stop()`.
  - On emoji click: if it's the playing piece, stop playback. Otherwise `synth.resume()` and then `player.play(piece, reset)`.
  - `onNote(e, d)`: `synth.tone(e.midi, e.vel, d)`, then after `d` light the key (notes outside the visible keyboard are folded into range by octave, for highlighting only) (class `on`, plus `lh` for the left hand) for 260ms. Melody keys also spawn a floating note.
  - Hand-played keys: `pointerdown` calls `synth.tone(midi, .85, 0)` and lights the key.
- [ ] **Step 7: Modify `WindowChrome.astro`**: import and render `<PianoScene />` before the dock button, and dispatch `windowstate` at the end of `apply()`.
- [ ] **Step 8: Verify** that `npm test && npm run check && npm run build` all pass. Then run `npm run dev` and check in a browser: minimize shows the scene; each emoji plays and glows; clicking the same emoji stops it; switching emojis switches cleanly; restoring via the pill and via Esc mid-song stops sound immediately; minimize/restore five times leaves exactly one drift loop (watch `.drift` node count stay bounded); the open page shows no scene and runs no timers.
- [ ] **Step 9: Commit** with `git add -p` (your hunks only), then `git commit -m "feat(piano): minimize opens a playable piano scene"`.

### Task 4: Phone layout, reduced motion, light theme

**Files:** Modify `src/components/PianoScene.astro`

**Interfaces — Consumes:** Task 3's scene markup and classes.

- [ ] **Step 1: Phone layout** (`max-width: 640px`): render a second keyboard from `keyLayout(48, 72)` (15 white keys) and show only that one on narrow screens. It is pinned to the bottom, spans the full viewport width (white key width `calc((100vw - 2*pad) / 15)`, black keys about 62% of that), and sits just above the dock pill (`bottom` = pill height + 24px). Emojis switch to a flex row or two-row grid above the keyboard (still bobbing), with the LCD above them. In the scene script, the visible keyboard is whichever one is displayed, and the same octave-folding rule from Task 3 applies to its 48–72 range.
- [ ] **Step 2: Reduced motion**: under `@media (prefers-reduced-motion: reduce)`, set `animation: none` for `.emo`, stars and `.drift`. The script skips the drift loop and floating key notes when `matchMedia("(prefers-reduced-motion: reduce)").matches`.
- [ ] **Step 3: Light theme**: confirm that every colour is a token. White keys use `--color-card`, with border `--color-card-border` in light mode so they stay visible on `#f4f1ff`. Black keys use `--color-text`.
- [ ] **Step 4: Verify** that `npm test && npm run check && npm run build` pass. In browser devtools at 360×740 and 390×844: no horizontal scroll, keyboard full width at the bottom, emojis above it, dock pill visible and clickable, tapping keys plays. Toggle the light theme and confirm the keys and emojis are legible. Emulate reduced motion and confirm nothing moves but playback still lights keys.
- [ ] **Step 5: Commit** with `git commit -m "feat(piano): phone layout, reduced motion, light theme"`.

### Task 5: Playback controls (spec addendum)

**Files:** Create `src/lib/piano/queue.ts`, `src/lib/piano/queue.test.ts`. Modify `src/lib/piano/scheduler.ts`, `src/lib/piano/scheduler.test.ts`, `src/components/PianoScene.astro`.

**Interfaces — Produces:**
```ts
// scheduler.ts (extended)
play(piece: Piece, onEnd?: () => void, fromSec?: number): void; // events before fromSec are skipped
pause(): number | null;   // stops like stop(), returns elapsed seconds into the piece (null if idle)
// queue.ts
export type Repeat = "off" | "all" | "one";
export function createQueue(size: number, random?: () => number): {
  readonly current: number | null; readonly shuffle: boolean; readonly repeat: Repeat;
  jump(i: number): number;          // make i current (keeps order)
  next(auto: boolean): number | null; // auto=true at piece end: respects repeat (one → same, off at end → null); manual always moves, wrapping
  prev(): number;                    // manual, wraps
  setShuffle(on: boolean): void;     // on: new random order with current first; off: natural order, current kept
  cycleRepeat(): Repeat;             // off → all → one → off
};
```

- [ ] **Step 1: Failing queue tests** (`queue.test.ts`, inject a seeded `random`):
  - `starts idle`: `current === null`; `next(false)` returns 0.
  - `repeat off stops after last`: jump(4); `next(true)` is `null`. `next(false)` wraps to 0.
  - `repeat all wraps`: cycleRepeat() once, then from 4, `next(true)` is 0.
  - `repeat one replays on auto, moves on manual`: cycleRepeat() twice, jump(2): `next(true)` is 2; `next(false)` is 3.
  - `prev wraps`: jump(0); `prev()` is 4.
  - `shuffle visits every piece once per cycle and keeps current`: jump(2), setShuffle(true), then 4× `next(false)` → the five indices seen (including 2 first) are a permutation of 0..4.
  - `shuffle off restores natural order`: after shuffling, setShuffle(false) with current c → `next(false)` is (c+1)%5.
  - `cycleRepeat cycles`: returns "all", "one", "off".
- [ ] **Step 2: Failing scheduler tests:** `resumes from offset` (play with `fromSec = 1.5` sends only events with time ≥ 1.5, the first with delay ≈ 0); `pause returns elapsed and silences` (advance 1.2s, `pause()` ≈ 1.2, no further events, `playing === null`, onEnd never called); `pause when idle returns null`.
- [ ] **Step 3:** Run `npx vitest run src/lib/piano`. Expected: new tests FAIL.
- [ ] **Step 4: Implement** queue.ts and the scheduler changes. Run the same command. Expected: PASS.
- [ ] **Step 5: UI** in `PianoScene.astro`: a `.ps-controls` row under the keyboard (inside `.ps-center`, `pointer-events:auto`) with buttons `data-ctl="shuffle|prev|play|next|repeat"`, labels "Shuffle", "Previous", "Play"/"Pause", "Next", "Repeat: off/all/one", `aria-pressed` on shuffle/repeat, and a "1" badge for repeat one. The scene keeps `pausedAt: number | null` per current piece. Playing a piece = `stopPlayback()` then `player.play(piece, onPieceEnd, from)`, updating the emoji glow, LCD and play/pause button. `onPieceEnd` waits 1500ms (a cancellable timer, cleared by `stopPlayback`) and then plays `queue.next(true)`, or resets the UI if that's null. Emoji click = `queue.jump(i)` and play. Pause = `player.pause()` + `synth.silence()` and keep the emoji glow; the LCD shows "paused: <title>". Leaving minimized does a full reset (including `pausedAt`); the queue's shuffle/repeat survive within the page view. Phones: the controls sit between the keyboard and the dock pill (raise `--dock` accordingly), and the emoji/LCD offsets follow.
- [ ] **Step 6: Verify:** `npm test && npm run check && npm run build` pass; the headless browser check covers play→pause→resume continuing (keys keep lighting), next/prev changing the LCD title, repeat one replaying the same title after a piece ends (use the shortest piece), repeat off stopping after the last piece, shuffle toggling `aria-pressed`, Esc mid-song stopping everything, and the 360px layout with controls above the dock and no overlap.
- [ ] **Step 7: Commit** with `git commit -m "feat(piano): shuffle, repeat and transport controls"`.

### Task 6: Progress bar with seek (spec addendum 2)

**Files:** Create `src/lib/piano/time.ts`, `src/lib/piano/time.test.ts`. Modify `src/lib/piano/scheduler.ts` (+test), `src/components/PianoScene.astro`.

**Interfaces — Produces:**
```ts
// time.ts
export function formatTime(sec: number): string;   // floor, "m:ss"; negatives/NaN → "0:00"
export function pieceDuration(p: Piece): number;    // lengthBeats * 60 / bpm, seconds
// scheduler.ts
position(): number | null;                           // seconds into the playing piece, clamped to its duration; null when idle
```

- [ ] **Step 1: Failing tests:** `formatTime` (0 → "0:00", 5.9 → "0:05", 62 → "1:02", 600 → "10:00", -3 and NaN → "0:00"); `pieceDuration` (68 beats at 72 bpm → ≈56.67); scheduler `position` (null when idle; ≈1.2 after advancing 1.2s; with fromSec 2 then +0.5s → ≈2.5; clamped to duration after the end but before onEnd).
- [ ] **Step 2:** Run `npx vitest run src/lib/piano`. Expected: FAIL. **Step 3:** Implement. **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5: UI:** a `.ps-progress` row (elapsed span · `<input type="range" aria-label="Seek" step="0.1">` · remaining span) between the keyboard and the controls. A 250ms interval runs only while minimized and updates the value/labels/fill (`--p` percentage) from `player.position()`, `pausedAt` when paused, or the full duration during the gap. It skips updating while the user is dragging (`input` sets `dragging`, `change`/pointerup clears it and seeks). Seek: playing → `playIndex(cur, t)`; paused → `pausedAt = t` and update labels. Disabled and showing 0:00 when idle. Phones: grow `--ctlh` to fit the row.
- [ ] **Step 6: Verify:** suite, check and build pass. The browser check covers labels advancing while playing, frozen when paused, seek while playing (elapsed label jumps and keys keep lighting), seek while paused (resume continues from the new point), idle disabled, and layouts 360x740 / 740x360 / 1280x800 with no overlaps.
- [ ] **Step 7: Commit** with `git commit -m "feat(piano): progress bar with time played/left and seek"`.
