export type Key = { midi: number; black: boolean; whiteIndex: number };

const BLACK = new Set([1, 3, 6, 8, 10]);

/** Keys from lo to hi inclusive. Black keys share the whiteIndex of the white key to their left. */
export function keyLayout(lo: number, hi: number): Key[] {
  const keys: Key[] = [];
  let white = -1;
  for (let midi = lo; midi <= hi; midi++) {
    const black = BLACK.has(midi % 12);
    if (!black) white++;
    keys.push({ midi, black, whiteIndex: Math.max(0, white) });
  }
  return keys;
}

/** Shift a note by octaves until it lands on the visible keyboard (for highlighting only). */
export function foldIntoRange(midi: number, lo: number, hi: number): number {
  let m = midi;
  while (m < lo) m += 12;
  while (m > hi) m -= 12;
  return m;
}
