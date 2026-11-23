import type { Priority } from "./types";

/** Explicit urgency, a clock time, or a clear handoff/errand cue. */
const HIGH =
  /\b(?:urgent|asap|deadline|must)\b|\b(?:by|at|before)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?\b|\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b|\bo'?clock\b|\bbefore\s+(?:noon|tonight|midnight)\b|\b(?:pick\s*up|drop\s*off|drop|collect|deliver|handoff)\b|\b(?:get|grab)\s+(?:the\s+)?key\b|\b(?:text|message|email|call|tell)\s+\w+.*\b(?:instructions?|update|asap)\b|\b(?:bug|broken|output\s+issue|fix)\b/i;

/** Browse / entertainment / clearly deferrable. */
const LOW =
  /\b(?:sometime|whenever|nice\s+to\s+have|if\s+i\s+can|maybe\s+later|no\s+rush)\b|\b(?:check\s+out|watch|feed|browse)\b/i;

/**
 * Cheap priority from the person's own words (add-one / local split).
 * High only on clear cues — the AI path uses a richer prompt.
 */
export function priorityFromText(text: string): Priority {
  if (HIGH.test(text)) return "high";
  if (LOW.test(text)) return "low";
  return "medium";
}
