"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  DEFAULT_MASCOT_PREFS,
  type MascotPrefs,
} from "@/lib/core/mascot";
import { NOTE_SHAPES, paperVar, type NoteShape, type PaperColor } from "@/lib/core/types";

/** Face paint size inside a fixed square slot — pill stays short, never wider. */
function faceBox(shape: NoteShape, slot: number) {
  if (shape === "pill") {
    // Tall enough for eyes + smile inside the clip (0.62 clipped the mouth).
    return { width: slot, height: Math.round(slot * 0.78) };
  }
  return { width: slot, height: slot };
}

/** Bright sticky papers — sand/grey wash out; neon stays neon (rim handles light mode). */
export const WATCHER_COLORS = [
  "yellow",
  "lime",
  "mint",
  "teal",
  "sky",
  "lavender",
  "lilac",
  "pink",
  "coral",
  "peach",
] as const satisfies readonly PaperColor[];

type Size = "sm" | "md";

const SLOT_PX: Record<Size, number> = { sm: 24, md: 36 };
/* Keep pupils inside the sclera — sm was overshooting the narrower right eye. */
/* Cap to the smallest md eye (pill 6×6 / pupil 2.75 → ~1.6px room). */
const GAZE_MAX: Record<Size, number> = { sm: 1.15, md: 1.45 };
/* Heart clip eats lateral tip — keep feature slide tiny everywhere. */
const GAZE_TIP: Record<Size, number> = { sm: 0.25, md: 0.35 };

const UNSET = Symbol("mascot-preview-unset");
const PreviewPrefsCtx = createContext<MascotPrefs | typeof UNSET>(UNSET);
/** Layout prefs — prop-driven so SSR and hydrate match (not module mutable state). */
const CommittedPrefsCtx = createContext<MascotPrefs>(DEFAULT_MASCOT_PREFS);

let committedPrefs: MascotPrefs = DEFAULT_MASCOT_PREFS;
const committedListeners = new Set<() => void>();

function subscribeCommitted(fn: () => void) {
  committedListeners.add(fn);
  return () => {
    committedListeners.delete(fn);
  };
}

function getCommitted() {
  return committedPrefs;
}

/** Call after a successful mascot save so the nav updates immediately. */
export function setMascotPrefs(prefs: MascotPrefs) {
  committedPrefs = prefs;
  for (const listener of committedListeners) listener();
}

/** One-shot Done bounce (add notes / finish a task). Safe to call many times — restarts. */
let celebrateTick = 0;
const celebrateListeners = new Set<(tick: number) => void>();

export function celebrateMascot() {
  celebrateTick += 1;
  for (const listener of celebrateListeners) listener(celebrateTick);
}

function subscribeCelebrate(fn: (tick: number) => void) {
  celebrateListeners.add(fn);
  return () => {
    celebrateListeners.delete(fn);
  };
}

/** Soft rock while AI is busy (dump / summary). Cleared when the wait ends. */
let thinkingOn = false;
const thinkingListeners = new Set<() => void>();

export function setMascotThinking(on: boolean) {
  if (thinkingOn === on) return;
  thinkingOn = on;
  for (const listener of thinkingListeners) listener();
}

function subscribeThinking(fn: () => void) {
  thinkingListeners.add(fn);
  return () => {
    thinkingListeners.delete(fn);
  };
}

function useMascotThinking() {
  return useSyncExternalStore(
    subscribeThinking,
    () => thinkingOn,
    () => false,
  );
}

/** Steady nod while a focus timer is running. Cleared when every timer pauses. */
let workingOn = false;
const workingListeners = new Set<() => void>();

export function setMascotWorking(on: boolean) {
  if (workingOn === on) return;
  workingOn = on;
  for (const listener of workingListeners) listener();
}

function subscribeWorking(fn: () => void) {
  workingListeners.add(fn);
  return () => {
    workingListeners.delete(fn);
  };
}

function useMascotWorking() {
  return useSyncExternalStore(
    subscribeWorking,
    () => workingOn,
    () => false,
  );
}

/** Seeds committed prefs from the server layout. */
export function MascotShapeProvider({
  prefs,
  children,
}: {
  prefs: MascotPrefs;
  children: ReactNode;
}) {
  // Props on first paint = SSR HTML. Module store only for post-save live updates.
  const [live, setLive] = useState(prefs);

  useEffect(() => {
    setLive(prefs);
    committedPrefs = prefs;
  }, [prefs]);

  useEffect(() => {
    return subscribeCommitted(() => setLive(getCommitted()));
  }, []);

  return <CommittedPrefsCtx.Provider value={live}>{children}</CommittedPrefsCtx.Provider>;
}

/** Settings live preview — does not touch the nav until Save. */
export function MascotShapePreview({
  prefs,
  children,
}: {
  prefs: MascotPrefs;
  children: ReactNode;
}) {
  return <PreviewPrefsCtx.Provider value={prefs}>{children}</PreviewPrefsCtx.Provider>;
}

function useMascotPrefs(): MascotPrefs {
  const preview = useContext(PreviewPrefsCtx);
  const committed = useContext(CommittedPrefsCtx);
  return preview === UNSET ? committed : preview;
}

function pickRandomShape(exclude?: NoteShape): NoteShape {
  const pool = exclude ? NOTE_SHAPES.filter((s) => s !== exclude) : [...NOTE_SHAPES];
  return pool[Math.floor(Math.random() * pool.length)] ?? "square";
}

/**
 * One random shape per full page load, shared by every StickyWatcher.
 * Rolled in useEffect (after paint) so SSR/hydration never touch Math.random().
 */
let sessionRefreshShape: NoteShape = "square";
let sessionRefreshReady = false;
const refreshListeners = new Set<() => void>();

function subscribeSessionRefresh(fn: () => void) {
  refreshListeners.add(fn);
  return () => {
    refreshListeners.delete(fn);
  };
}

function getSessionRefresh() {
  return sessionRefreshShape;
}

function getSessionRefreshServer() {
  return "square" as NoteShape;
}

function ensureSessionRefreshShape() {
  if (sessionRefreshReady) return;
  sessionRefreshShape = pickRandomShape();
  sessionRefreshReady = true;
  for (const listener of refreshListeners) listener();
}

function useSessionRefreshShape(): NoteShape {
  const shape = useSyncExternalStore(
    subscribeSessionRefresh,
    getSessionRefresh,
    getSessionRefreshServer,
  );
  useEffect(() => {
    ensureSessionRefreshShape();
  }, []);
  return shape;
}

/**
 * Shared pointer → one rAF flush for every watcher (no per-move layout thrash).
 * @see https://web.dev/articles/animations-and-performance
 */
type GazeTarget = {
  shell: HTMLElement;
  pupils: (HTMLSpanElement | null)[];
  features: HTMLElement | null;
  max: number;
  tip: number;
};

const gazeTargets = new Set<GazeTarget>();
let pointerX = 0;
let pointerY = 0;
let gazeRaf = 0;
let gazeListening = false;
let glanceTimer = 0;

/** No pointer movement for this long → the sticky starts glancing around on its own. */
const IDLE_GLANCE_MS = 2500;

/** nx/ny in -1..1. Pupils + features move; the face tilts and its sheen slides via CSS vars. */
function applyGaze(t: GazeTarget, nx: number, ny: number) {
  const pupil = `translate(calc(-50% + ${nx * t.max}px), calc(-50% + ${ny * t.max}px))`;
  for (const p of t.pupils) {
    if (p) p.style.transform = pupil;
  }
  if (t.features) {
    t.features.style.transform = `translate(${nx * t.tip}px, ${ny * t.tip}px)`;
  }
  t.shell.style.setProperty("--gaze-x", nx.toFixed(3));
  t.shell.style.setProperty("--gaze-y", ny.toFixed(3));
}

function flushGaze() {
  gazeRaf = 0;
  if (typeof document !== "undefined" && document.visibilityState === "hidden") return;

  for (const t of gazeTargets) {
    const r = t.shell.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const nx = Math.max(-1, Math.min(1, (pointerX - cx) / 150));
    const ny = Math.max(-1, Math.min(1, (pointerY - cy) / 150));
    applyGaze(t, nx, ny);
  }
}

function scheduleGlance(delay: number) {
  window.clearTimeout(glanceTimer);
  glanceTimer = window.setTimeout(glance, delay);
}

function glance() {
  if (gazeTargets.size === 0) return;
  if (document.visibilityState !== "hidden") {
    // Sometimes look back at the middle so it doesn't feel like a random walk.
    const centre = Math.random() < 0.3;
    const nx = centre ? 0 : (Math.random() * 2 - 1) * 0.8;
    const ny = centre ? 0 : (Math.random() * 2 - 1) * 0.6;
    for (const t of gazeTargets) applyGaze(t, nx, ny);
  }
  scheduleGlance(1800 + Math.random() * 2600);
}

function onPointerMove(e: PointerEvent) {
  pointerX = e.clientX;
  pointerY = e.clientY;
  if (!gazeRaf) gazeRaf = window.requestAnimationFrame(flushGaze);
  scheduleGlance(IDLE_GLANCE_MS);
}

function subscribeGazeTarget(target: GazeTarget) {
  gazeTargets.add(target);
  if (!gazeListening && typeof window !== "undefined") {
    gazeListening = true;
    window.addEventListener("pointermove", onPointerMove, { passive: true });
  }
  // Touch screens never send pointermove — glancing still starts.
  if (gazeTargets.size === 1) scheduleGlance(IDLE_GLANCE_MS);
  return () => {
    gazeTargets.delete(target);
    if (gazeTargets.size === 0) window.clearTimeout(glanceTimer);
  };
}

/**
 * Mini sticky face — googly gaze with a 3D tilt and sheen, breathing and blinking,
 * celebrate on board wins, think-loop while AI waits, work-nod while a focus timer runs.
 * Shape from mascot prefs: refresh (random per load) or fixed.
 */
export function StickyWatcher({
  size = "sm",
  className = "",
  cycleMs = 4500,
}: {
  size?: Size;
  className?: string;
  /** Paper colour cycle interval (not shape). */
  cycleMs?: number;
}) {
  const prefs = useMascotPrefs();
  const shellRef = useRef<HTMLSpanElement>(null);
  const bobRef = useRef<HTMLSpanElement>(null);
  const featuresRef = useRef<HTMLSpanElement>(null);
  const pupilRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const [colorIndex, setColorIndex] = useState(0);
  const [motionOk, setMotionOk] = useState(false);
  const [celebrate, setCelebrate] = useState(0);
  const [celebrating, setCelebrating] = useState(false);
  const [inView, setInView] = useState(true);
  const thinking = useMascotThinking();
  const working = useMascotWorking();
  const refreshShape = useSessionRefreshShape();

  const shape: NoteShape =
    prefs.mode === "fixed" ? (prefs.shape ?? "square") : refreshShape;
  const showThinking = thinking && motionOk;
  const showWorking = working && motionOk && !showThinking;
  // Keep classes in React className — colour-cycle re-renders were wiping classList toggles.
  const bobClass = [
    "letter-sticky-bob",
    showThinking ? "is-thinking" : "",
    showWorking ? "is-working" : "",
    celebrating ? "is-celebrating" : "",
  ]
    .filter(Boolean)
    .join(" ");

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setMotionOk(!mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => subscribeCelebrate(setCelebrate), []);

  // Pause colour + gaze work when off-screen.
  useEffect(() => {
    const el = shellRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([entry]) => setInView(!!entry?.isIntersecting),
      { rootMargin: "40px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // will-change only while a bob animation is active.
  useEffect(() => {
    const el = bobRef.current;
    if (!el) return;
    el.style.willChange =
      showThinking || showWorking || celebrating ? "transform" : "auto";
  }, [showThinking, showWorking, celebrating]);

  // One-shot celebrate on the bobber (transform only — filter stays on the face).
  useEffect(() => {
    if (!celebrate || !motionOk) return;
    const el = bobRef.current;
    // Drop + re-add so a second celebrate mid-hop restarts cleanly.
    setCelebrating(false);
    const start = window.requestAnimationFrame(() => setCelebrating(true));
    const clear = (e: AnimationEvent) => {
      if (e.target !== el || e.animationName !== "letter-sticky-celebrate") return;
      setCelebrating(false);
    };
    el?.addEventListener("animationend", clear);
    return () => {
      window.cancelAnimationFrame(start);
      el?.removeEventListener("animationend", clear);
      setCelebrating(false);
    };
  }, [celebrate, motionOk]);

  // Shared rAF gaze: pupils track hard; features (eyes+smile) tip lightly.
  useEffect(() => {
    if (!motionOk || !inView) return;
    const shell = shellRef.current;
    if (!shell) return;
    const target: GazeTarget = {
      shell,
      pupils: pupilRefs.current,
      features: featuresRef.current,
      max: GAZE_MAX[size],
      tip: GAZE_TIP[size],
    };
    return subscribeGazeTarget(target);
  }, [motionOk, inView, size]);

  useEffect(() => {
    if (!motionOk || !inView) return;
    const id = window.setInterval(() => {
      setColorIndex((i) => (i + 1) % WATCHER_COLORS.length);
    }, cycleMs);
    return () => window.clearInterval(id);
  }, [motionOk, inView, cycleMs]);

  const paper = paperVar(WATCHER_COLORS[colorIndex]!);
  const slot = SLOT_PX[size];
  const box = faceBox(shape, slot);

  return (
    <span
      className={`letter-sticky-slot ${className}`}
      style={{ width: slot, height: slot }}
      data-paused={inView ? undefined : ""}
      aria-hidden
    >
      {/* Bob wraps the whole sticky so paper + face hop together (eyes never leave the paper). */}
      <span ref={bobRef} className={bobClass}>
        <span
          ref={shellRef}
          data-shape={shape}
          data-size={size}
          // Refresh mode: server paints square; client may swap after mount.
          suppressHydrationWarning
          className="letter-sticky-face shape-clip relative inline-flex items-center justify-center"
          style={{
            width: box.width,
            height: box.height,
            ["--paper" as string]: paper,
            ["--shape-clip" as string]:
              shape === "heart" ? "var(--clip-heart-mascot)" : `var(--clip-${shape})`,
          }}
        >
          <span ref={featuresRef} className="letter-sticky-features">
            <span className="letter-sticky-gaze">
              <span className="letter-sticky-eye">
                <span
                  ref={(n) => {
                    pupilRefs.current[0] = n;
                  }}
                  className="letter-sticky-pupil"
                />
              </span>
              <span className="letter-sticky-eye">
                <span
                  ref={(n) => {
                    pupilRefs.current[1] = n;
                  }}
                  className="letter-sticky-pupil"
                />
              </span>
            </span>
            <span className="letter-sticky-smile" />
          </span>
        </span>
      </span>
    </span>
  );
}
