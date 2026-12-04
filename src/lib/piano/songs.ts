// Music for the minimized piano scene. Four original pieces are generated from chord
// progressions with a seeded RNG (same notes every visit); Gymnopédie No. 1 (Satie, public
// domain) is transcribed by hand. No copyrighted melodies.

export type NoteEvent = { beat: number; midi: number; vel: number; lh: boolean };
export type Piece = {
  id: string;
  emoji: string;
  title: string;
  bpm: number;
  events: NoteEvent[];
  lengthBeats: number;
};
type Chord = [root: number, intervals: number[]];

/** mulberry32: tiny deterministic PRNG returning [0, 1). */
export function rng(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MAJ7 = [0, 4, 7, 11];
const MIN7 = [0, 3, 7, 10];
const DOM7 = [0, 4, 7, 10];
const SUS = [0, 5, 7, 10];
const ADD9 = [0, 4, 7, 14];
const RHYTHMS = [
  [1, 1, 2],
  [1.5, 0.5, 2],
  [2, 2],
  [0.5, 0.5, 1, 2],
  [3, 1],
  [1, 1, 1, 1],
  [2, 1, 1],
  [1, 2, 1],
];

/** Left-hand root in the low register (41..52) so the arpeggio sits under the melody. */
const lowRoot = (root: number) => {
  let r = root;
  while (r > 52) r -= 12;
  while (r < 41) r += 12;
  return r;
};

export function compose(opts: {
  seed: number;
  key: number;
  bpm: number;
  prog: Chord[];
  bars?: number;
  swing?: number;
}): Omit<Piece, "id" | "emoji" | "title"> {
  const { seed, key, bpm, prog, bars = 16, swing = 0 } = opts;
  const R = rng(seed);
  const events: NoteEvent[] = [];
  const scale = [0, 2, 4, 7, 9].map((x) => (x + key) % 12); // major pentatonic: always pretty
  const phrase: number[][] = [];
  let mel = 74;

  for (let bar = 0; bar < bars; bar++) {
    const [root, iv] = prog[bar % prog.length];
    const r = lowRoot(root);
    const b0 = bar * 4;
    // left hand: rolling arpeggio in eighths
    const arp = [r, r + 7, r + 12, r + 12 + iv[1], r + 12 + iv[3], r + 12 + iv[1], r + 12, r + 7];
    arp.forEach((m, i) => events.push({ beat: b0 + i * 0.5 + (i % 2 ? swing : 0), midi: m, vel: i === 0 ? 0.55 : 0.32, lh: true }));

    // right hand: a 4-bar rhythm phrase, echoed in the second half of every 8 bars
    if (bar < 2 || bar >= bars - 1) continue;
    const slot = bar % 4;
    const echo = bar % 8 >= 4 && phrase[slot];
    const rhythm = echo ? phrase[slot] : RHYTHMS[Math.floor(R() * RHYTHMS.length)];
    if (!echo) phrase[slot] = rhythm;
    const chordTones = iv.map((x) => (root + x) % 12);
    let beat = 0;
    rhythm.forEach((d, j) => {
      if (j > 0 && R() < 0.12) {
        beat += d; // breathe
        return;
      }
      const cand: number[] = [];
      for (let m = 67; m <= 83; m++) {
        const ct = chordTones.includes(m % 12);
        if (j === 0 ? ct : ct || scale.includes(m % 12)) cand.push(m);
      }
      cand.sort((a, b) => Math.abs(a - mel) - Math.abs(b - mel));
      mel = cand[Math.min(cand.length - 1, Math.floor(R() * R() * 4))];
      events.push({ beat: b0 + beat + (beat % 1 ? swing : 0), midi: mel, vel: 0.7 + R() * 0.2, lh: false });
      beat += d;
    });
  }

  // final chord, rolled, with the tonic on top
  const [root, iv] = prog[0];
  const r = lowRoot(root);
  const end = bars * 4;
  [r, r + 7, r + 12 + iv[1], r + 12 + iv[3]].forEach((m, i) => events.push({ beat: end + i * 0.12, midi: m, vel: 0.45, lh: true }));
  events.push({ beat: end + 0.5, midi: (root % 12) + 72, vel: 0.6, lh: false });

  return { bpm, events: events.sort((a, b) => a.beat - b.beat), lengthBeats: end + 4 };
}

/** Satie, Gymnopédie No. 1 (opening): 3/4, bass on beat 1, chord on beat 2. */
function gymnopedie(): Omit<Piece, "id" | "emoji" | "title"> {
  const events: NoteEvent[] = [];
  const left: [number, number[]][] = [
    [43, [59, 62, 66]], // Gmaj7
    [38, [57, 61, 66]], // Dmaj7
  ];
  const phraseA: [number, number][][] = [
    [[78, 1], [81, 1], [79, 1]],
    [[78, 1], [73, 1], [71, 1]],
    [[73, 1], [74, 1], [69, 1]],
    [[69, 3]],
  ];
  const melody: [number, number][][] = [
    [], [], [], [],
    ...phraseA, [[66, 3]], [[66, 3]], [], [],
    ...phraseA, [[78, 3]], [[78, 3]],
  ];
  let b = 0;
  melody.forEach((bar, i) => {
    const [bass, chord] = left[i % 2];
    events.push({ beat: b, midi: bass, vel: 0.55, lh: true });
    chord.forEach((m) => events.push({ beat: b + 1, midi: m, vel: 0.3, lh: true }));
    let x = 0;
    for (const [m, d] of bar) {
      events.push({ beat: b + x, midi: m, vel: 0.75, lh: false });
      x += d;
    }
    b += 3;
  });
  [43, 59, 62, 66, 71].forEach((m, i) => events.push({ beat: b + i * 0.1, midi: m, vel: 0.4, lh: true }));
  return { bpm: 78, events: events.sort((a, b2) => a.beat - b2.beat), lengthBeats: b + 4 };
}

export const PIECES: readonly Piece[] = [
  { id: "starry", emoji: "🌌", title: "starry night", ...compose({ seed: 7, key: 2, bpm: 72, prog: [[50, MAJ7], [47, MIN7], [43, MAJ7], [45, SUS]] }) },
  { id: "rainy", emoji: "🌧️", title: "rainy window", ...compose({ seed: 21, key: 0, bpm: 66, prog: [[45, MIN7], [41, MAJ7], [48, MAJ7], [43, ADD9]] }) },
  { id: "gymnopedie", emoji: "🌙", title: "Gymnopédie No. 1 (Satie)", ...gymnopedie() },
  { id: "tea", emoji: "🍵", title: "peppermint tea", ...compose({ seed: 5, key: 0, bpm: 80, swing: 0.08, prog: [[50, MIN7], [43, DOM7], [48, MAJ7], [45, DOM7]] }) },
  { id: "walk", emoji: "🌸", title: "long walk", ...compose({ seed: 42, key: 5, bpm: 88, prog: [[41, ADD9], [48, ADD9], [50, MIN7], [46, MAJ7]] }) },
];
