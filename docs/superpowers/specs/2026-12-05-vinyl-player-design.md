# Vinyl mini player + music that keeps playing across pages

## Intent
Hannah wants the piano music available while browsing the site, not only in the minimized
piano scene, and wants it to keep playing when moving between pages and when minimizing /
restoring the window. She picked a small spinning vinyl record (mockup option C) as the way in.

## What the visitor sees
- **Record** (bottom-left corner, on every page): a small vinyl disc (64px desktop, 48px
  phones) with the current piece's emoji on its pink label and a little tonearm.
  - Playing: the disc spins slowly and the tonearm rests on it.
  - Paused / idle: disc still, tonearm lifted; idle label shows ♪.
  - It's a real `<button>` (`aria-label` "Music player", `aria-expanded`).
- **Player card** (opens when the record is clicked): the same player UI as the piano scene —
  "now playing" line, progress bar with the walking kitty (time played / time left, click/drag
  to seek), 🔀 ⏮ ⏯ ⏭ 🔁 controls, and the five piece emojis to pick a piece.
  - Desktop: card appears to the right of the record. Phones: full width above the record.
  - Closes on clicking outside it, on Esc, or clicking the record again. Focus returns to the
    record when closed with Esc.
- While **minimized**, the record and card are hidden (the piano scene shows the same music).
  While **closed** (goodbye screen) they are hidden too.

## One shared player
There is exactly one music engine per browser tab. The piano scene and the vinyl card are two
views of it: start a piece from the card, minimize, and the piano shows that piece (keys
lighting, same progress); restore and it keeps playing. Shuffle/repeat/pause state is shared.

## Behaviour changes to existing features
- **Restoring from minimized no longer stops the music.** It keeps playing; pause from the
  record. (Previously restore stopped everything.)
- **Closing the window (red button) stops the music.**
- The piano scene still stops its own visuals (drift notes, key lights) when hidden, but not
  the audio.

## Music keeps playing across pages
- Switch the site to Astro's client-side navigation (`<ClientRouter />`). Link clicks swap page
  content without a full reload. The record, the player card, the piano scene, the dock pill and
  the goodbye screen are persisted across swaps (`transition:persist`), so the audio engine and
  its UI are never torn down.
- A hard reload or typing a URL still starts fresh (no music), as today.
- The bubble page transition must look the same as today on navigation between `/` and
  `/projects` (bubbles float up and pop while pages crossfade). Reduced motion: no bubbles.
- Everything that worked per page load must keep working after a client-side navigation:
  theme toggle, read/terminal toggle (home only), terminal (React island), full-screen dot,
  section index links, window buttons (minimize / close / Esc / dock / reopen), analytics
  "Clicked Resume" tracking, the `last updated` footer.
- Theme and read/terminal mode must survive navigation (no flash back to defaults); the
  `js` class stays set.
- Browsers without View Transitions: navigation still works (instant swap), music continues.

## Decisions from the builder check
- **Reopen on a non-home page** keeps going home, but via Astro's `navigate("/")` instead of
  `location.assign("/")`, so the bubble transition still plays. (Builder's call, in line with
  the intent in Hannah's comment.)
- **Google Analytics page views:** no code change. GA4's Enhanced Measurement counts
  history-based page changes by default, so client-side navigations to `/projects` are still
  counted; adding manual `page_view` events would double count. If Hannah has turned that
  setting off, add a `page_view` on `astro:page-load` (skipping the first load).

## Approaches considered
1. **Client-side navigation with persisted player (chosen).** Only way the audio truly never
   stops. Cost: per-page scripts must re-initialise after each swap; bubble transition is ported
   from the browser's cross-document transition to Astro's.
2. Save state and resume on the next page — rejected: browsers block audio on a fresh page until
   another tap, so music would cut out on every navigation.
3. Make projects a section of the home page — rejected: reshapes the site.

## Non-goals
- Persisting music across hard reloads or new tabs.
- Keyboard media keys / Media Session API.
- Changing the piano scene's look.

## Constraints
- No new dependencies beyond Astro's built-in `astro:transitions`.
- Theme tokens only (light theme must work); reduced motion respected (no spin, no bubbles).
- Existing tests keep passing; new pure logic gets unit tests.
- Built on branch `minimize-piano` (stacked; this reuses the piano code, merge both together).
  Hannah's reopen change is committed there (b7f4adf); her uncommitted `deploys.yml` and
  `.gitignore` edits stay uncommitted and untouched.

## Builder's calls
- Extract the playback state machine from `PianoScene.astro` into a shared module (e.g.
  `src/lib/piano/music.ts`) with a subscribe API; both views render from it.
- Reusable player-controls markup (progress + controls) shared by the scene and the card.
- Exact record/tonearm drawing and spin speed; card width; phone breakpoint (reuse 640px).
- How per-page scripts re-initialise (`astro:page-load` pattern) and how theme/mode are
  restored after swap (`astro:after-swap`).
