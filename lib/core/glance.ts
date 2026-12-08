import type { Note } from "@/lib/core/types";

/** Minutes that feed the letter glance — done timer first, else spent focus time. */
export function glanceMinutes(note: Note): number | null {
  if (note.actualMinutes != null && note.actualMinutes > 0) return note.actualMinutes;
  if (note.spentMs > 0) return Math.max(1, Math.round(note.spentMs / 60_000));
  return null;
}

type GlanceBucket =
  | "untimed"
  | "blink"
  | "underHour"
  | "aboutHour"
  | "fewHours"
  | "halfDay"
  | "livedHere"
  | "overDay";

function glanceBucket(minutes: number | null): GlanceBucket {
  if (minutes == null || minutes <= 0) return "untimed";
  if (minutes < 30) return "blink";
  if (minutes < 60) return "underHour";
  if (minutes < 120) return "aboutHour";
  if (minutes < 240) return "fewHours";
  if (minutes < 480) return "halfDay";
  if (minutes < 720) return "livedHere";
  return "overDay";
}

/** Short estimate chips — readable at a glance in a third column. */
const CHIP: Record<Exclude<GlanceBucket, "overDay">, string> = {
  untimed: "untimed",
  blink: "a blink",
  underHour: "< 1 hr",
  aboutHour: "~1 hr",
  fewHours: "a few hrs",
  halfDay: "½ day",
  livedHere: "all day",
};

const OVER_DAY_JOKES = [
  "forgot the timer?",
  "12h+ · oops",
  "timer went feral",
] as const;

/**
 * Rough time chip for the letter glance. No exact minutes.
 * `seed` (e.g. note id) rotates the 12h+ lines stably.
 */
export function glanceLabel(minutes: number | null, seed = ""): string {
  const bucket = glanceBucket(minutes);
  if (bucket === "overDay") {
    return OVER_DAY_JOKES[hashSeed(seed) % OVER_DAY_JOKES.length]!;
  }
  return CHIP[bucket];
}

/** Glance mark for a letter row — time chip, plus still-on-it when relevant. */
export function glanceMark(note: Note, opts?: { stillGoing?: boolean }): string {
  const mins = glanceMinutes(note);
  const time = glanceLabel(mins, note.id);
  if (opts?.stillGoing) {
    return mins == null || mins <= 0 ? "still on it" : `${time} · still`;
  }
  return time;
}

/**
 * Recap section title from how the day’s times actually looked.
 * Joke lives here — chips stay short estimates.
 */
export function glanceSectionHeading(notes: Note[]): string {
  if (notes.length === 0) return "Psst — your minutes spilled everywhere";

  const counts: Partial<Record<GlanceBucket, number>> = {};
  for (const n of notes) {
    const b = glanceBucket(glanceMinutes(n));
    counts[b] = (counts[b] ?? 0) + 1;
  }

  const blinks = counts.blink ?? 0;
  const untimed = counts.untimed ?? 0;
  const longOnes =
    (counts.fewHours ?? 0) +
    (counts.halfDay ?? 0) +
    (counts.livedHere ?? 0) +
    (counts.overDay ?? 0);
  const aboutHour = (counts.aboutHour ?? 0) + (counts.underHour ?? 0);

  if (blinks >= 3 || (blinks > 0 && blinks >= Math.ceil(notes.length / 2))) {
    return "Looks like the Flash has some new competition";
  }
  if (untimed >= 3 || (untimed > 0 && untimed >= Math.ceil(notes.length / 2))) {
    return "Stealth mode: half these stickies left no footprints";
  }
  if (longOnes >= 2 || (longOnes > 0 && longOnes >= Math.ceil(notes.length / 2))) {
    return "Someone watched the minute hand do a few full laps";
  }
  if (aboutHour >= 2 || (aboutHour > 0 && aboutHour >= Math.ceil(notes.length / 2))) {
    return "Okay but how long did each sticky actually take…";
  }

  return "Wanna see how slow you took on each one?";
}

function hashSeed(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h;
}
