"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { paperVar, type PaperColor } from "@/lib/core/types";
import { useModalHistory } from "@/components/useModalHistory";
import { setTourNavOpen } from "@/components/nav/tourNav";

type Placement = "below" | "above" | "left" | "right";

type Step = {
  id: string;
  /** CSS selector, or null for a centred welcome / wrap card. */
  target: string | null;
  color: PaperColor;
  title: string;
  body: string;
  prefer?: Placement;
  spotPad?: number;
  anchor?: number;
  cta?: string;
  /** Open the mobile hamburger so this target is on screen. */
  openNav?: boolean;
};

export const TUTORIAL_STEPS: Step[] = [
  {
    id: "welcome",
    target: null,
    color: "yellow",
    title: "👋 Hi — welcome to Sticky Day",
    body: "A board for the messy day in your head.",
    cta: "Let’s go",
  },
  {
    id: "dump",
    target: "[data-tour='dump']",
    color: "lime",
    title: "Write here",
    body: "Type your thoughts in this box. Messy is fine.",
    prefer: "below",
    spotPad: 6,
    anchor: 0.5,
  },
  {
    id: "break",
    target: "[data-tour='dump-break']",
    color: "mint",
    title: "Break it down",
    body: "Hit this to split your dump into sticky notes.",
    prefer: "below",
    spotPad: 10,
    anchor: 0.7,
  },
  {
    id: "plus",
    target: "[data-tour='dump-plus']",
    color: "sky",
    title: "Or just +",
    body: "One thing only? Hit + — one sticky, no AI.",
    prefer: "left",
    spotPad: 12,
    anchor: 0.4,
  },
  {
    id: "wrap",
    target: null,
    color: "peach",
    title: "The rest is yours",
    body: "Board, clipboard, done tray, and more — discover it as you go. Have fun.",
    cta: "Start my day",
  },
];


type Rect = { top: number; left: number; width: number; height: number; bottom: number; right: number };

function readRect(selector: string): Rect | null {
  // Prefer a visible match — desktop nav + hamburger both share data-tour ids.
  for (const node of document.querySelectorAll(selector)) {
    if (!(node instanceof HTMLElement)) continue;
    const r = node.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    return { top: r.top, left: r.left, width: r.width, height: r.height, bottom: r.bottom, right: r.right };
  }
  return null;
}

function clamp(n: number, min: number, max: number) {
  return Math.min(Math.max(n, min), max);
}

function pickPlacement(prefer: Placement, target: Rect, cardW: number, cardH: number): Placement {
  const pad = 20;
  const space = {
    below: window.innerHeight - target.bottom - pad,
    above: target.top - pad,
    left: target.left - pad,
    right: window.innerWidth - target.right - pad,
  };
  const need = { below: cardH + 24, above: cardH + 24, left: cardW + 24, right: cardW + 24 };
  if (space[prefer] >= need[prefer]) return prefer;
  const order: Placement[] = [prefer, "below", "above", "right", "left"];
  for (const p of order) {
    if (space[p] >= need[p] * 0.65) return p;
  }
  return space.below >= space.above ? "below" : "above";
}

type Layout = {
  placement: Placement;
  top: number;
  left: number;
  arrow: number;
  showArrow: boolean;
};

function layoutCard(
  placement: Placement,
  target: Rect,
  cardW: number,
  cardH: number,
  anchor = 0.5,
  /** Keep the sticky fully on-screen below this Y (e.g. open hamburger sheet). */
  minTop = 12,
): Layout {
  const gap = 16;
  const margin = 12;
  const cx = target.left + target.width / 2;
  const cy = target.top + target.height / 2;
  let top = 0;
  let left = 0;
  let place = placement;

  if (placement === "below") {
    top = target.bottom + gap;
    left = cx - cardW * anchor;
  } else if (placement === "above") {
    top = target.top - gap - cardH;
    left = cx - cardW * anchor;
  } else if (placement === "left") {
    top = cy - cardH * anchor;
    left = target.left - gap - cardW;
  } else {
    top = cy - cardH * anchor;
    left = target.right + gap;
  }

  // Mobile nav sheet: never park the card under the header/menu — flip below if needed.
  if (top < minTop) {
    place = "below";
    top = Math.max(minTop, target.bottom + gap);
    left = cx - cardW * anchor;
  }

  left = clamp(left, margin, window.innerWidth - cardW - margin);
  const maxTop = Math.max(minTop, window.innerHeight - cardH - margin);
  top = clamp(top, minTop, maxTop);

  let arrow = 0.5;
  if (place === "below" || place === "above") {
    arrow = clamp((cx - left) / cardW, 0.1, 0.9);
  } else {
    arrow = clamp((cy - top) / cardH, 0.1, 0.9);
  }

  return { placement: place, top, left, arrow, showArrow: true };
}

function centerLayout(cardW: number, cardH: number): Layout {
  return {
    placement: "below",
    top: Math.max(24, window.innerHeight / 2 - cardH / 2),
    left: Math.max(12, window.innerWidth / 2 - cardW / 2),
    arrow: 0.5,
    showArrow: false,
  };
}

function Arrow({
  placement,
  color,
  along,
}: {
  placement: Placement;
  color: string;
  along: number;
}) {
  const base = "pointer-events-none absolute h-0 w-0";
  const pct = `${along * 100}%`;
  if (placement === "below") {
    return (
      <span
        className={`${base} top-0 -translate-x-1/2 -translate-y-[calc(100%-1px)]`}
        style={{
          left: pct,
          borderLeft: "12px solid transparent",
          borderRight: "12px solid transparent",
          borderBottom: `14px solid ${color}`,
        }}
        aria-hidden
      />
    );
  }
  if (placement === "above") {
    return (
      <span
        className={`${base} bottom-0 -translate-x-1/2 translate-y-[calc(100%-1px)]`}
        style={{
          left: pct,
          borderLeft: "12px solid transparent",
          borderRight: "12px solid transparent",
          borderTop: `14px solid ${color}`,
        }}
        aria-hidden
      />
    );
  }
  if (placement === "left") {
    return (
      <span
        className={`${base} right-0 -translate-y-1/2 translate-x-[calc(100%-1px)]`}
        style={{
          top: pct,
          borderTop: "12px solid transparent",
          borderBottom: "12px solid transparent",
          borderLeft: `14px solid ${color}`,
        }}
        aria-hidden
      />
    );
  }
  return (
    <span
      className={`${base} left-0 -translate-x-[calc(100%-1px)] -translate-y-1/2`}
      style={{
        top: pct,
        borderTop: "12px solid transparent",
        borderBottom: "12px solid transparent",
        borderRight: `14px solid ${color}`,
      }}
      aria-hidden
    />
  );
}

type Props = {
  onDone: () => void;
  onSkip?: () => void;
  doneLabel?: string;
  history?: boolean;
};

export function TutorialTour({ onDone, onSkip, doneLabel = "Got it", history = true }: Props) {
  const [index, setIndex] = useState(0);
  const [target, setTarget] = useState<Rect | null>(null);
  const [layout, setLayout] = useState<Layout>({
    placement: "below",
    top: 80,
    left: 24,
    arrow: 0.5,
    showArrow: false,
  });
  const cardRef = useRef<HTMLDivElement>(null);
  const step = TUTORIAL_STEPS[index]!;
  const last = index === TUTORIAL_STEPS.length - 1;
  const paper = paperVar(step.color);
  const skip = onSkip ?? onDone;
  const cardW = Math.min(320, typeof window !== "undefined" ? window.innerWidth - 24 : 320);
  const primaryLabel = last ? (step.cta ?? doneLabel) : (step.cta ?? "Next");
  const total = TUTORIAL_STEPS.length;
  // Endowed progress: step 1 already shows a slice so finishing feels closer.
  const pct = Math.round(((index + 1) / total) * 100);
  const almost = pct >= 75 && !last;

  useModalHistory(history, skip);

  useEffect(() => {
    setTourNavOpen(!!step.openNav);
    return () => setTourNavOpen(false);
  }, [step.openNav, step.id]);

  useLayoutEffect(() => {
    // Don't scroll hamburger targets — scrollIntoView yanks them under the notch / clips the sheet.
    if (step.target && !step.openNav) {
      const el = [...document.querySelectorAll(step.target)].find(
        (n) => n instanceof HTMLElement && n.getBoundingClientRect().height >= 2,
      );
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
      }
    }

    function measure() {
      const measuredH = cardRef.current?.offsetHeight ?? 200;
      const measuredW = cardRef.current?.offsetWidth || cardW;

      if (!step.target) {
        setTarget(null);
        setLayout(centerLayout(measuredW, measuredH));
        return;
      }

      const rect = readRect(step.target);
      setTarget(rect);
      if (!rect) {
        setLayout(centerLayout(measuredW, measuredH));
        return;
      }

      // Hamburger steps: park the sticky near the bottom so the open sheet never clips it.
      if (step.openNav) {
        const margin = 12;
        const top = clamp(
          window.innerHeight - measuredH - margin - 8,
          margin,
          window.innerHeight - measuredH - margin,
        );
        const left = clamp(
          rect.left + rect.width / 2 - measuredW * (step.anchor ?? 0.5),
          margin,
          window.innerWidth - measuredW - margin,
        );
        const arrow = clamp((rect.left + rect.width / 2 - left) / measuredW, 0.1, 0.9);
        setLayout({ placement: "below", top, left, arrow, showArrow: true });
        return;
      }

      const place = pickPlacement(step.prefer ?? "below", rect, measuredW, measuredH);
      setLayout(layoutCard(place, rect, measuredW, measuredH, step.anchor ?? 0.5, 12));
    }

    measure();
    // Nav sheet needs a beat to mount before Calendar / Your day exist in the DOM.
    const t1 = window.setTimeout(measure, 50);
    const t2 = window.setTimeout(measure, step.openNav ? 280 : 350);
    const t3 = step.openNav ? window.setTimeout(measure, 500) : 0;
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      if (t3) window.clearTimeout(t3);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [index, step.target, step.prefer, step.anchor, step.openNav, cardW]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      setTourNavOpen(false);
    };
  }, []);

  const pad = step.spotPad ?? 8;

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-labelledby="tutorial-tour-title">
      {target ? (
        <div
          key={`spot-${step.id}`}
          className="pointer-events-none absolute rounded-xl ring-2 ring-fg transition-[top,left,width,height] duration-200"
          style={{
            top: target.top - pad,
            left: target.left - pad,
            width: target.width + pad * 2,
            height: target.height + pad * 2,
            boxShadow: "0 0 0 9999px color-mix(in oklch, var(--bg) 55%, black)",
          }}
          aria-hidden
        />
      ) : (
        <div className="absolute inset-0 bg-bg/70" aria-hidden />
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={step.id}
          ref={cardRef}
          className="sticky-note fixed z-[61] flex w-[min(20rem,calc(100vw-1.5rem))] flex-col gap-3 p-4 text-ink shadow-xl md:p-5"
          style={{
            backgroundColor: paper,
            ["--paper" as string]: paper,
            top: layout.top,
            left: layout.left,
          }}
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.97 }}
          transition={{ type: "spring", stiffness: 380, damping: 28 }}
        >
          {layout.showArrow && (
            <Arrow placement={layout.placement} color={paper} along={layout.arrow} />
          )}
          <div className="relative flex items-center justify-between gap-3">
            <p className="text-[11px] font-bold tabular-nums tracking-wide text-ink-soft">
              {almost ? "Almost there · " : ""}
              {pct}%
            </p>
            <p className="text-[11px] font-semibold text-ink-soft">
              {index + 1}/{total}
            </p>
          </div>
          <div
            className="relative h-1.5 overflow-hidden rounded-full bg-ink/15"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Tutorial progress"
          >
            <div
              className="h-full rounded-full bg-ink transition-[width] duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
          <h2 id="tutorial-tour-title" className="relative font-hand text-3xl font-bold leading-none md:text-4xl">
            {step.title}
          </h2>
          <p className="relative text-[15px] leading-snug">{step.body}</p>

          <div className="relative flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Tutorial steps">
            {TUTORIAL_STEPS.map((s, i) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`Step ${i + 1}`}
                onClick={() => setIndex(i)}
                className={`size-2 rounded-[3px] ${
                  i === index ? "outline outline-2 outline-offset-2 outline-ink" : i < index ? "opacity-80" : "opacity-35"
                }`}
                style={{ backgroundColor: paperVar(s.color) }}
              />
            ))}
          </div>

          <div className="relative flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              className={`text-xs font-semibold text-ink-soft underline underline-offset-2 hover:text-ink ${
                index === 0 ? "invisible pointer-events-none" : ""
              }`}
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => {
                if (last) onDone();
                else setIndex((i) => i + 1);
              }}
              className="h-11 flex-1 rounded-xl bg-ink text-sm font-bold text-on-ink"
            >
              {primaryLabel}
            </button>
            <button
              type="button"
              onClick={skip}
              className="text-xs font-semibold text-ink-soft underline underline-offset-2 hover:text-ink"
            >
              Skip
            </button>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
