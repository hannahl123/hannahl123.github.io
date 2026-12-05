// Bubble page transition: while the old page fades out, pastel soap bubbles float up and
// pop, then the new page fades in. The layer is removed once the transition finishes.
const COLORS = ["#ff9ecf", "#8be0c3", "#ffd88a", "#a9b8ff"];

export function spawnBubbles(finished: Promise<unknown>): void {
  const layer = document.createElement("div");
  layer.className = "bubble-layer";
  layer.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 18; i++) {
    const b = document.createElement("span");
    const size = 14 + Math.random() * 46;
    b.style.cssText =
      `--size:${size}px;--x:${Math.random() * 100}vw;--y:${40 + Math.random() * 60}vh;` +
      `--rise:${20 + Math.random() * 35}vh;--delay:${Math.random() * 220}ms;--c:${COLORS[i % COLORS.length]}`;
    layer.append(b);
  }
  document.documentElement.append(layer);
  finished.finally(() => layer.remove());
}
