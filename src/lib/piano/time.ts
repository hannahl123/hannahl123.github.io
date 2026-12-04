import type { Piece } from "./songs";

/** "m:ss", floored; negative or NaN input shows as 0:00. */
export function formatTime(sec: number): string {
  const s = Number.isFinite(sec) && sec > 0 ? Math.floor(sec) : 0;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Full length of a piece in seconds, including the final ring-out. */
export function pieceDuration(p: Piece): number {
  return (p.lengthBeats * 60) / p.bpm;
}
