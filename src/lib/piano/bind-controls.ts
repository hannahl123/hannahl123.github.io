// Wires one copy of <PlayerControls /> (plus any [data-piece] buttons and [data-now] line
// inside the same root) to the shared music engine. Call once per root; the roots are
// persisted across page navigation, so they are never re-bound. Returns a refresh function
// to call when a hidden copy is shown (its times only tick while on screen).
import type { Music } from "./music";
import { PIECES } from "./songs";
import { formatTime } from "./time";

export function bindControls(root: HTMLElement, music: Music, opts: { idleText: string }): () => void {
  const $ = <T extends Element>(sel: string) => root.querySelector<T>(sel)!;
  const ctl = (name: string) => $<HTMLButtonElement>(`[data-ctl="${name}"]`);
  const progress = $<HTMLElement>(".ps-progress");
  const seek = $<HTMLInputElement>("[data-seek]");
  const elapsedEl = $<HTMLElement>("[data-elapsed]");
  const remainingEl = $<HTMLElement>("[data-remaining]");
  const now = root.querySelector<HTMLElement>("[data-now]");
  const pieces = [...root.querySelectorAll<HTMLButtonElement>("[data-piece]")];
  let dragging = false; // while the seek bar is being dragged, don't fight the user

  function render() {
    const { mode, current: cur, shuffle, repeat } = music.state;
    const piece = cur === null ? null : PIECES[cur];
    pieces.forEach((b) => b.setAttribute("aria-pressed", String(mode !== "idle" && piece?.id === b.dataset.piece)));
    if (now) {
      now.textContent =
        mode === "playing" && piece ? `♪ now playing: ${piece.title}` : mode === "paused" && piece ? `paused: ${piece.title}` : opts.idleText;
      now.classList.toggle("idle", mode === "idle");
    }
    const play = ctl("play");
    play.classList.toggle("is-playing", mode === "playing");
    play.setAttribute("aria-label", mode === "playing" ? "Pause" : "Play");
    ctl("shuffle").setAttribute("aria-pressed", String(shuffle));
    const rep = ctl("repeat");
    rep.dataset.repeat = repeat;
    rep.setAttribute("aria-pressed", String(repeat !== "off"));
    rep.setAttribute("aria-label", `Repeat: ${repeat}`);
    updateProgress();
  }

  function showTimes(pos: number, dur: number) {
    elapsedEl.textContent = formatTime(pos);
    remainingEl.textContent = `-${formatTime(dur - pos)}`;
    const f = dur ? Math.min(1, Math.max(0, pos / dur)) : 0;
    progress.style.setProperty("--p", `${f * 100}%`);
    progress.style.setProperty("--f", String(f));
    seek.setAttribute("aria-valuetext", `${formatTime(pos)} of ${formatTime(dur)}`);
  }

  function updateProgress() {
    if (dragging) return;
    const p = music.position();
    progress.classList.toggle("idle", !p);
    progress.classList.toggle("playing", music.state.mode === "playing" && music.midPiece());
    seek.disabled = !p;
    if (!p) {
      seek.max = "1";
      seek.value = "0";
      elapsedEl.textContent = remainingEl.textContent = "0:00";
      progress.style.setProperty("--p", "0%");
      progress.style.setProperty("--f", "0");
      seek.removeAttribute("aria-valuetext");
      return;
    }
    seek.max = String(p.dur);
    seek.value = String(p.pos);
    showTimes(p.pos, p.dur);
  }

  // Emoji: jump to that piece; clicking the one that's playing pauses it, again resumes it.
  pieces.forEach((b) => {
    const i = PIECES.findIndex((p) => p.id === b.dataset.piece);
    b.addEventListener("click", () => music.pick(i));
  });
  ctl("play").addEventListener("click", () => music.toggle());
  ctl("next").addEventListener("click", () => music.next());
  ctl("prev").addEventListener("click", () => music.prev());
  ctl("shuffle").addEventListener("click", () => music.setShuffle(!music.state.shuffle));
  ctl("repeat").addEventListener("click", () => music.cycleRepeat());
  // Seek bar: dragging previews the time; letting go (or a click / arrow key) jumps there.
  seek.addEventListener("input", () => {
    const p = music.position();
    if (!p) return;
    dragging = true;
    showTimes(Number(seek.value), p.dur);
  });
  seek.addEventListener("change", () => {
    dragging = false;
    music.seek(Number(seek.value));
    updateProgress();
  });
  for (const ev of ["pointerup", "pointercancel", "blur"]) seek.addEventListener(ev, () => (dragging = false));

  music.subscribe(render);
  // Time ticks aren't state changes; skip the work while this copy isn't on screen.
  window.setInterval(() => {
    if (root.getClientRects().length) updateProgress();
  }, 250);
  render();
  return render;
}
