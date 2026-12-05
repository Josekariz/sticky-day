"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { motion } from "framer-motion";
import { paperVar, MAX_FOCUS, type Note } from "@/lib/core/types";
import { weekdayShort } from "@/lib/core/date";
import { centreOf } from "./useDropTargets";

type Props = {
  notes: Note[]; // status === "focus", newest last
  armed: boolean; // a note is being dragged over me
  /** Hide this slip under the pickup scrim (same ghosting fix as the board). */
  openId?: string | null;
  onOpen: (id: string) => void;
  onDone: (id: string) => void;
  onPutBack: (id: string) => void;
  onResume: (id: string) => void;
  onDragStart: () => void;
  onDragMove: (px: number, py: number, pointer?: [number, number]) => void;
  onDragEnd: (id: string) => void;
};

function fmt(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function Clipboard({
  notes,
  armed,
  openId = null,
  onOpen,
  onDone,
  onPutBack,
  onResume,
  onDragStart,
  onDragMove,
  onDragEnd,
}: Props) {
  const [now, setNow] = useState(() => Date.now());
  const running = notes.some((n) => n.startedAt);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);

  return (
    <section
      data-drop="clipboard"
      data-tour="clipboard"
      className={`relative overflow-visible rounded-xl bg-clipboard p-3 pt-7 shadow-lg transition-shadow md:p-4 md:pt-8 ${armed ? "shadow-[0_0_0_4px_var(--paper-yellow)]" : ""}`}
    >
      <span
        className="absolute left-1/2 top-[-12px] h-7 w-28 -translate-x-1/2 rounded-lg bg-clipboard-clip shadow-[inset_0_2px_0_rgba(255,255,255,0.25),0_3px_4px_rgba(0,0,0,0.3)]"
        aria-hidden
      />
      <div className="flex flex-col gap-2.5 overflow-visible rounded bg-clipboard-paper p-3 text-ink md:gap-3 md:p-4">
        <h2 className="flex justify-between text-[11px] font-bold uppercase tracking-widest text-ink-soft">
          Working on <span>{notes.length}/{MAX_FOCUS}</span>
        </h2>

        {notes.length === 0 && (
          <p className={`py-6 text-center font-hand text-xl ${armed ? "text-ink" : "text-ink-soft"}`}>
            {armed ? "Drop it here to start" : "Drag a note here to start on it."}
          </p>
        )}

        {[...notes].reverse().map((n) => (
          <FocusSlip
            key={n.id}
            note={n}
            now={now}
            hidden={n.id === openId}
            onOpen={onOpen}
            onDone={onDone}
            onPutBack={onPutBack}
            onResume={onResume}
            onDragStart={onDragStart}
            onDragMove={onDragMove}
            onDragEnd={onDragEnd}
          />
        ))}
      </div>
    </section>
  );
}

type SlipProps = {
  note: Note;
  now: number;
  hidden?: boolean;
  onOpen: (id: string) => void;
  onDone: (id: string) => void;
  onPutBack: (id: string) => void;
  onResume: (id: string) => void;
  onDragStart: () => void;
  onDragMove: (px: number, py: number, pointer?: [number, number]) => void;
  onDragEnd: (id: string) => void;
};

function stopDrag(e: PointerEvent) {
  e.stopPropagation();
}

function FocusSlip({
  note,
  now,
  hidden = false,
  onOpen,
  onDone,
  onPutBack,
  onResume,
  onDragStart,
  onDragMove,
  onDragEnd,
}: SlipProps) {
  const self = useRef<HTMLDivElement>(null);
  const live = !!note.startedAt;
  const elapsed = note.spentMs + (live ? now - note.startedAt! : 0);
  const carried = !!note.carriedFrom;
  const queued = note.againTomorrow;

  return (
    <motion.div
      ref={self}
      drag={!hidden}
      dragMomentum={false}
      dragSnapToOrigin
      aria-hidden={hidden || undefined}
      onDragStart={onDragStart}
      onDrag={(_e, info) => {
        if (self.current) {
          onDragMove(...centreOf(self.current), [
            info.point.x - window.scrollX,
            info.point.y - window.scrollY,
          ]);
        }
      }}
      onDragEnd={() => onDragEnd(note.id)}
      whileDrag={{ scale: 1.05, zIndex: 50 }}
      className={`sticky-note relative cursor-grab p-3 text-ink active:cursor-grabbing transition-opacity ${live ? "" : "opacity-70"}`}
      style={{
        backgroundColor: paperVar(note.color),
        ["--paper" as string]: paperVar(note.color),
        ["--fold-under" as string]: "var(--clipboard-paper)",
        rotate: live ? "-1.5deg" : "1deg",
        filter: carried ? "saturate(0.55)" : undefined,
        visibility: hidden ? "hidden" : "visible",
        pointerEvents: hidden ? "none" : "auto",
      }}
    >
      {(carried || queued) && (
        <span
          className="pointer-events-none absolute left-2 top-1.5 text-[9px] font-semibold tracking-wide text-ink-soft/80"
          aria-hidden
        >
          {queued ? "for tomorrow" : `from ${weekdayShort(note.carriedFrom!)}`}
        </span>
      )}
      <div className={`relative font-hand text-lg font-semibold leading-tight md:text-xl ${carried || queued ? "mt-3" : ""}`}>
        {note.title}
      </div>
      <div className="relative mt-2 flex items-baseline justify-between">
        {/* A running clock reads a second or two later on the client than on the server. */}
        <span className="text-2xl font-bold tabular-nums leading-none" suppressHydrationWarning>
          {fmt(elapsed)}
        </span>
        <span className="text-[11px] text-ink-soft" suppressHydrationWarning>
          {live ? "spent" : "paused"}
        </span>
      </div>
      <div className="relative mt-2 flex flex-wrap gap-2 md:mr-6 md:gap-3">
        {!live && (
          <button
            type="button"
            onPointerDown={stopDrag}
            onClick={() => onResume(note.id)}
            className="h-11 min-w-[4.5rem] flex-1 rounded-lg border border-ink text-xs font-bold md:h-9"
          >
            Resume
          </button>
        )}
        <button
          type="button"
          onPointerDown={stopDrag}
          onClick={() => onDone(note.id)}
          className="h-11 min-w-[4.5rem] flex-1 rounded-lg bg-ink text-xs font-bold text-on-ink md:h-9"
        >
          Done
        </button>
        <button
          type="button"
          onPointerDown={stopDrag}
          onClick={() => onOpen(note.id)}
          className="h-11 flex-1 rounded-lg border border-clipboard-line px-2.5 text-xs font-bold md:h-9 md:flex-none"
        >
          Edit
        </button>
        <button
          type="button"
          onPointerDown={stopDrag}
          onClick={() => onPutBack(note.id)}
          aria-label="Put back on the board"
          className="h-11 w-11 shrink-0 rounded-lg border border-clipboard-line text-xs font-bold md:h-9 md:w-9"
        >
          ↩
        </button>
      </div>
    </motion.div>
  );
}
