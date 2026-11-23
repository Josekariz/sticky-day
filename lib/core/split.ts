import { z } from "zod";
import { placeNote, randomColor, randomRotation, shapeForNewNote } from "./placement";
import { priorityFromText } from "./priority";
import type { Note, NoteShape } from "./types";

export const SplitNoteSchema = z.object({
  title: z.string().min(1).max(60).describe("Short, imperative, the way you'd write it on a sticky. No trailing period."),
  detail: z.string().max(240).describe("One or two sentences of context, or empty if the title says it all."),
  priority: z
    .enum(["low", "medium", "high"])
    .describe(
      "high = timed/urgent, pickup/drop-off/handoff errand, instructions for someone, or a concrete bug/output check; low = browse/feed/curiosity/entertainment/sometime; medium = ongoing project or routine chore with no handoff.",
    ),
});

export const SplitResultSchema = z.object({
  notes: z.array(SplitNoteSchema).min(0).max(12),
  warning: z.string().nullable().describe("If something was ambiguous, one sentence. Else null."),
});

export type SplitNote = z.infer<typeof SplitNoteSchema>;
export type SplitResult = z.infer<typeof SplitResultSchema>;

/** One sticky from the dump box as typed — no split, no AI. */
export function asOneNote(text: string): SplitNote | null {
  const raw = text.trim().replace(/\s+/g, " ");
  if (!raw) return null;
  return {
    title: raw.slice(0, 60),
    detail: raw.length > 60 ? raw.slice(60, 300).trim() : "",
    priority: priorityFromText(raw),
  };
}

/** Turns split results into new board notes, each placed clear of the ones before it. */
export function toBoardNotes(
  split: SplitNote[],
  board: { x: number; y: number }[],
  defaultShape: NoteShape | null,
  newId: () => string,
): Note[] {
  const created: Note[] = [];
  let placed = board;
  for (const s of split) {
    const n: Note = {
      id: newId(),
      ...s,
      actualMinutes: null,
      spentMs: 0,
      status: "board",
      color: randomColor(),
      shape: shapeForNewNote(defaultShape, s.priority),
      rotation: randomRotation(),
      startedAt: null,
      carriedFrom: null,
      againTomorrow: false,
      ...placeNote(placed),
    };
    created.push(n);
    placed = [...placed, n];
  }
  return created;
}
