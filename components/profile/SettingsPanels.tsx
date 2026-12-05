"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatSummaryTime } from "@/lib/core/date";
import {
  MASCOT_MODES,
  type MascotMode,
  type MascotPrefs,
} from "@/lib/core/mascot";
import { NOTE_SHAPES, type NoteShape } from "@/lib/core/types";
import { ShapePicker, type ShapeChoice } from "@/components/board/ShapePicker";
import { AppearanceChoices } from "@/components/theme/AppearanceChoices";
import { EditableCard } from "@/components/profile/EditableCard";
import {
  MascotShapePreview,
  StickyWatcher,
  setMascotPrefs,
} from "@/components/StickyWatcher";

type Props = {
  userId: string;
  summaryTime: string;
  defaultShape: ShapeChoice;
  mascot: MascotPrefs;
};

const MODE_COPY: Record<MascotMode, { title: string; blurb: string }> = {
  refresh: {
    title: "On refresh",
    blurb: "Picks one random shape each time the app loads.",
  },
  fixed: {
    title: "Fixed",
    blurb: "Always the shape you pick below.",
  },
};

/** Fixed formatting — avoid toLocaleTimeString (server/client ICU can disagree). */
function timeLabel(hhmm: string) {
  const [hs, ms] = hhmm.split(":");
  const h = Number(hs);
  const m = Number(ms);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
}

function prefsEqual(a: MascotPrefs, b: MascotPrefs) {
  return a.mode === b.mode && a.shape === b.shape;
}

/** Look / Your day / Notes / Mascot — each its own card. */
export function SettingsPanels({ userId, summaryTime, defaultShape, mascot }: Props) {
  const router = useRouter();
  const savedTime = formatSummaryTime(summaryTime);

  const [timeEditing, setTimeEditing] = useState(false);
  const [time, setTime] = useState(savedTime);
  const [timeBusy, setTimeBusy] = useState(false);
  const [timeMsg, setTimeMsg] = useState<string | null>(null);

  const [shape, setShape] = useState<ShapeChoice>(defaultShape);
  const [shapeBusy, setShapeBusy] = useState(false);
  const [shapeMsg, setShapeMsg] = useState<string | null>(null);
  const shapeDirty = shape !== defaultShape;

  const [mascotDraft, setMascotDraft] = useState<MascotPrefs>(mascot);
  const [mascotBusy, setMascotBusy] = useState(false);
  const [mascotMsg, setMascotMsg] = useState<string | null>(null);
  const mascotDirty = !prefsEqual(mascotDraft, mascot);

  useEffect(() => {
    if (!timeEditing) setTime(savedTime);
  }, [savedTime, timeEditing]);

  useEffect(() => {
    setShape(defaultShape);
  }, [defaultShape]);

  useEffect(() => {
    setMascotDraft(mascot);
  }, [mascot]);

  async function saveTime(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{2}:\d{2}$/.test(time)) {
      setTimeMsg("Pick a summary time.");
      return;
    }
    setTimeBusy(true);
    setTimeMsg(null);
    const { error } = await createClient()
      .from("profiles")
      .update({ summary_time: time })
      .eq("id", userId);
    setTimeBusy(false);
    if (error) {
      setTimeMsg(error.message);
      return;
    }
    setTimeEditing(false);
    setTimeMsg(null);
    router.refresh();
  }

  async function saveShape(e: FormEvent) {
    e.preventDefault();
    setShapeBusy(true);
    setShapeMsg(null);
    const { error } = await createClient()
      .from("profiles")
      .update({
        default_shape: shape,
        ...(shape !== defaultShape && { onboarded_at: new Date().toISOString() }),
      })
      .eq("id", userId);
    setShapeBusy(false);
    if (error) {
      setShapeMsg(error.message);
      return;
    }
    setShapeMsg(null);
    router.refresh();
  }

  async function saveMascot(e: FormEvent) {
    e.preventDefault();
    const next: MascotPrefs = {
      mode: mascotDraft.mode,
      shape:
        mascotDraft.mode === "fixed"
          ? (mascotDraft.shape ?? "square")
          : mascotDraft.shape,
    };
    setMascotBusy(true);
    setMascotMsg(null);
    const { error } = await createClient()
      .from("profiles")
      .update({
        mascot_mode: next.mode,
        mascot_shape: next.shape,
      })
      .eq("id", userId);
    setMascotBusy(false);
    if (error) {
      setMascotMsg(error.message);
      return;
    }
    setMascotDraft(next);
    setMascotMsg(null);
    setMascotPrefs(next);
    router.refresh();
  }

  return (
    <>
      <section className="flex flex-col gap-4 rounded-2xl border border-frame bg-surface p-6">
        <header className="flex flex-col gap-1">
          <h2 className="text-base font-semibold">Look</h2>
          <p className="text-sm text-fg-soft">Theme for this device.</p>
        </header>
        <AppearanceChoices />
      </section>

      <EditableCard
        title="Your day"
        blurb="When today’s letter writes itself."
        summary={timeLabel(savedTime)}
        editing={timeEditing}
        dirty={time !== savedTime}
        saving={timeBusy}
        message={timeMsg}
        onEdit={() => {
          setTime(savedTime);
          setTimeMsg(null);
          setTimeEditing(true);
        }}
        onCancel={() => {
          setTime(savedTime);
          setTimeMsg(null);
          setTimeEditing(false);
        }}
        onSave={saveTime}
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">Daily summary time</span>
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="h-11 w-36 rounded-xl border border-frame bg-bg px-3 outline-none focus:border-fg"
          />
          <span className="text-xs text-fg-soft">
            After this time (in your timezone), today’s summary writes itself.
          </span>
        </label>
      </EditableCard>

      <section className="flex flex-col gap-4 rounded-2xl border border-frame bg-surface p-6">
        <header className="flex flex-col gap-1">
          <h2 className="text-base font-semibold">Notes</h2>
          <p className="text-sm text-fg-soft">Default shape for stickies you create.</p>
        </header>
        <form onSubmit={saveShape} className="flex flex-col gap-4">
          <ShapePicker
            value={shape}
            onChange={setShape}
            tone="page"
            label="Shape for new notes"
          />
          <p className="text-xs text-fg-soft">
            Random mixes shapes on new notes. Notes already on the board keep theirs.
          </p>
          {(shapeDirty || shapeMsg) && (
            <div className="flex flex-wrap items-center gap-3">
              {shapeDirty && (
                <button
                  type="submit"
                  disabled={shapeBusy}
                  className="h-11 rounded-xl bg-fg px-5 text-sm font-bold text-bg disabled:opacity-60"
                >
                  {shapeBusy ? "Saving…" : "Save"}
                </button>
              )}
              {shapeDirty && (
                <button
                  type="button"
                  onClick={() => {
                    setShape(defaultShape);
                    setShapeMsg(null);
                  }}
                  disabled={shapeBusy}
                  className="h-11 rounded-xl border border-frame px-5 text-sm font-semibold disabled:opacity-60"
                >
                  Cancel
                </button>
              )}
              {shapeMsg && <span className="text-sm text-danger">{shapeMsg}</span>}
            </div>
          )}
        </form>
      </section>

      <section className="flex flex-col gap-5 rounded-2xl border border-frame bg-surface p-6">
        <header className="flex flex-col gap-1">
          <h2 className="text-base font-semibold">Mascot</h2>
          <p className="text-sm text-fg-soft">
            The sticky face next to Sticky Day — separate from note shapes.
          </p>
        </header>

        <div className="flex items-center gap-4 rounded-xl border border-frame bg-bg px-4 py-3">
          <MascotShapePreview prefs={mascotDraft}>
            <StickyWatcher size="md" cycleMs={2800} />
          </MascotShapePreview>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-fg">Live preview</p>
            <p className="text-xs leading-relaxed text-fg-soft">
              {MODE_COPY[mascotDraft.mode].blurb}
            </p>
          </div>
        </div>

        <form onSubmit={saveMascot} className="flex flex-col gap-5">
          <div
            role="radiogroup"
            aria-label="Mascot behaviour"
            className="grid gap-2 sm:grid-cols-2"
          >
            {MASCOT_MODES.map((mode) => {
              const selected = mascotDraft.mode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() =>
                    setMascotDraft((p) => ({
                      ...p,
                      mode,
                      shape:
                        mode === "fixed"
                          ? (p.shape ?? NOTE_SHAPES[0]!)
                          : p.shape,
                    }))
                  }
                  className={`flex flex-col gap-1 rounded-xl border px-3 py-3 text-left ${
                    selected
                      ? "border-fg bg-bg ring-2 ring-fg"
                      : "border-frame hover:bg-bg/60"
                  }`}
                >
                  <span className="text-sm font-semibold">{MODE_COPY[mode].title}</span>
                  <span className="text-xs leading-snug text-fg-soft">
                    {MODE_COPY[mode].blurb}
                  </span>
                </button>
              );
            })}
          </div>

          {mascotDraft.mode === "fixed" && (
            <div className="flex flex-col gap-2 border-t border-frame pt-4">
              <span className="text-sm font-semibold">Mascot shape</span>
              <ShapePicker
                value={mascotDraft.shape}
                onChange={(choice) =>
                  setMascotDraft((p) => ({
                    ...p,
                    shape: (choice ?? "square") as NoteShape,
                  }))
                }
                tone="page"
                label="Mascot shape"
                allowRandom={false}
              />
            </div>
          )}

          {(mascotDirty || mascotMsg) && (
            <div className="flex flex-wrap items-center gap-3">
              {mascotDirty && (
                <button
                  type="submit"
                  disabled={mascotBusy}
                  className="h-11 rounded-xl bg-fg px-5 text-sm font-bold text-bg disabled:opacity-60"
                >
                  {mascotBusy ? "Saving…" : "Save"}
                </button>
              )}
              {mascotDirty && (
                <button
                  type="button"
                  onClick={() => {
                    setMascotDraft(mascot);
                    setMascotMsg(null);
                  }}
                  disabled={mascotBusy}
                  className="h-11 rounded-xl border border-frame px-5 text-sm font-semibold disabled:opacity-60"
                >
                  Cancel
                </button>
              )}
              {mascotMsg && (
                <span role="alert" className="text-sm text-danger">
                  {mascotMsg}
                </span>
              )}
            </div>
          )}
        </form>
      </section>

      <p className="px-1 text-sm text-fg-soft">
        <Link href="/about" className="underline underline-offset-2 hover:text-fg">
          Feedback
        </Link>
        {" — bug, idea, or just a wave."}
      </p>
    </>
  );
}
