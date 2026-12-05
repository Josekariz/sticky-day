import { NoteShapeSchema, type NoteShape } from "@/lib/core/types";

export const MASCOT_MODES = ["refresh", "fixed"] as const;
export type MascotMode = (typeof MASCOT_MODES)[number];

export type MascotPrefs = {
  mode: MascotMode;
  /** Used when mode is fixed; ignored for refresh (may still be stored). */
  shape: NoteShape | null;
};

export const DEFAULT_MASCOT_PREFS: MascotPrefs = {
  mode: "refresh",
  shape: null,
};

export function parseMascotMode(value: unknown): MascotMode {
  // Legacy "cycle" rows map to refresh.
  if (value === "fixed") return "fixed";
  return "refresh";
}

export function parseMascotPrefs(mode: unknown, shape: unknown): MascotPrefs {
  const parsedMode = parseMascotMode(mode);
  const parsedShape = NoteShapeSchema.safeParse(shape);
  return {
    mode: parsedMode,
    shape: parsedShape.success ? parsedShape.data : parsedMode === "fixed" ? "square" : null,
  };
}
