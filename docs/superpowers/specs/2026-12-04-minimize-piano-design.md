# Minimize → dreamy piano scene

## Intent
Minimizing the window currently leaves a blank background and a single `✿ hannah.sh` dock pill.
Hannah wants that moment to show personality (she plays piano), so the empty space becomes a small
interactive music scene: a piano in the middle that plays calm, CMJ-style pieces on its own.

## What the visitor sees (minimized state only)
- A keyboard (F2–C6) centred on screen, with an LCD line above it ("click a floating emoji ✦" /
  "♪ now playing: …").
- Five emoji buttons floating (gently bobbing) around the piano: 🌌 starry night, 🌧️ rainy window,
  🌙 Gymnopédie No. 1 (Satie), 🍵 peppermint tea, 🌸 long walk. Hover/focus shows the name.
- Clicking an emoji makes the piano play that piece by itself: melody keys light pink, left-hand
  keys light periwinkle, notes float up from pressed melody keys. The emoji glows while playing.
  Clicking it again stops; clicking another switches.
- Keys can also be played by hand.
- Faint music notes (♪♫♩♬✦) drift up the background constantly; more while something is playing.
- Faint twinkling stars behind everything.
- The existing `✿ hannah.sh` dock pill stays at the bottom and still restores the window.

## Phone layout (narrow screens)
Keyboard spans the full screen width, pinned to the bottom (above the dock pill); the emojis sit
above it. The keyboard uses a narrower range so keys stay tappable. Exact range/breakpoint is the
builder's call.

## Sound
Web Audio, no audio files. Soft "felt piano" voice as in mockup v4: triangle + sine partials,
low-pass envelope, generated convolution reverb, compressor; low notes ring longer. Notes are
scheduled with a short look-ahead so timing is smooth. Sound only starts from a click (browser
autoplay rules are therefore satisfied).

## Music
- Four original pieces generated from chord progressions with a seeded RNG (same notes every time),
  pentatonic melody over a rolling left-hand arpeggio — ported from mockup v4.
- Gymnopédie No. 1 opening (public domain), hand-transcribed.
- No copyrighted melodies (CMJ's actual songs are off-limits).

## Behaviour rules
- Music stops whenever the window leaves the minimized state (restore, close, Esc).
- Nothing in the scene runs (no timers, no drifting notes) unless minimized.
- `prefers-reduced-motion`: no bobbing, drifting notes or twinkling; piano still plays and keys
  still light up.
- Light theme uses the existing light palette tokens.
- Emoji buttons are real `<button>`s with accessible labels; the scene is inert/hidden when not
  minimized; focus goes to the dock pill on minimize as today.

## Approaches considered
1. Yarn ball, cozy ASCII room, self-crocheting granny square — not chosen; Hannah picked the piano.
2. Auto-play on minimize vs. music-stand buttons — Hannah picked visitor-triggered playback.
3. Nursery-rhyme songs with a music-box voice — rejected ("stupid kid songs") in favour of dreamy
   original piano pieces.
4. Button row vs. floating emojis — floating emojis chosen.

## Builder's calls
- Code structure: pure, testable music/composer + scheduler logic in `src/lib/piano/`, a
  `PianoScene.astro` component rendered from `WindowChrome.astro`.
- Mobile breakpoint, key range on phones, emoji positions.
- Reference mockup: `.superpowers/brainstorm/*/content/piano-v5.html` (gitignored, local only).
