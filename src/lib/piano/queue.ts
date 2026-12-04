// Play order for the piano scene: next/previous, shuffle and repeat, kept pure for testing.
export type Repeat = "off" | "all" | "one";

export function createQueue(size: number, random: () => number = Math.random) {
  const natural = Array.from({ length: size }, (_, i) => i);
  let order = natural;
  let pos: number | null = null;
  let shuffle = false;
  let repeat: Repeat = "off";

  const current = () => (pos === null ? null : order[pos]);

  /** Fisher–Yates; when `first` is given it leads the new order. */
  function shuffled(first: number | null): number[] {
    const rest = natural.filter((i) => i !== first);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    return first === null ? rest : [first, ...rest];
  }

  return {
    get current() {
      return current();
    },
    get shuffle() {
      return shuffle;
    },
    get repeat() {
      return repeat;
    },
    jump(i: number): number {
      pos = order.indexOf(i);
      return i;
    },
    /** auto = a piece just ended (respects repeat); manual next always moves, wrapping. */
    next(auto: boolean): number | null {
      if (pos === null) {
        pos = 0;
        return current();
      }
      if (auto && repeat === "one") return current();
      if (pos < size - 1) {
        pos++;
        return current();
      }
      if (auto && repeat === "off") return null;
      if (shuffle) {
        // new cycle, but don't play the same piece twice in a row
        const last = current();
        order = shuffled(null);
        if (size > 1 && order[0] === last) [order[0], order[1]] = [order[1], order[0]];
      }
      pos = 0;
      return current();
    },
    prev(): number {
      pos = pos === null ? 0 : (pos - 1 + size) % size;
      return current()!;
    },
    setShuffle(on: boolean) {
      const c = current();
      shuffle = on;
      order = on ? shuffled(c) : natural;
      pos = c === null ? null : order.indexOf(c);
    },
    cycleRepeat(): Repeat {
      repeat = repeat === "off" ? "all" : repeat === "all" ? "one" : "off";
      return repeat;
    },
  };
}
