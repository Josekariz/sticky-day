import type { Note } from "@/lib/core/types";

/** Minutes that feed the letter glance — done timer first, else spent focus time. */
export function glanceMinutes(note: Note): number | null {
  if (note.actualMinutes != null && note.actualMinutes > 0) return note.actualMinutes;
  if (note.spentMs > 0) return Math.max(1, Math.round(note.spentMs / 60_000));
  return null;
}

const OVER_DAY_JOKES = [
  "either sleeping or forgot the timer 😴",
  "this note clocked a full shift — or you left it running",
  "timer went feral",
  "12+ hours… you must have forgotten to take it off",
] as const;

/**
 * Rough time chip for the letter glance. No exact minutes.
 * `seed` (e.g. note id) rotates the 12h+ jokes stably.
 */
export function glanceLabel(minutes: number | null, seed = ""): string {
  if (minutes == null || minutes <= 0) return "untimed";
  if (minutes < 30) return "a blink";
  if (minutes < 60) return "under an hour";
  if (minutes < 120) return "about an hour";
  if (minutes < 240) return "a few hours";
  if (minutes < 480) return "half a day energy";
  if (minutes < 720) return "basically lived here";
  return OVER_DAY_JOKES[hashSeed(seed) % OVER_DAY_JOKES.length]!;
}

/** Glance mark for a letter row — time chip, plus still-on-it when relevant. */
export function glanceMark(note: Note, opts?: { stillGoing?: boolean }): string {
  const time = glanceLabel(glanceMinutes(note), note.id);
  if (opts?.stillGoing) {
    return time === "untimed" ? "still on it" : `${time} · still on it`;
  }
  return time;
}

function hashSeed(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h;
}
