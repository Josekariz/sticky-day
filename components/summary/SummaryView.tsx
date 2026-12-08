"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  dayHeading,
  formatSummaryTime,
  storyYouHeading,
  writtenTime,
} from "@/lib/core/date";
import { glanceMark, glanceSectionHeading } from "@/lib/core/glance";
import { paperVar, type Note } from "@/lib/core/types";
import { signOffFor } from "@/lib/core/themes";
import type { StoredSummary } from "@/lib/ai/tasks/summarize";
import { StoredSummarySchema } from "@/lib/ai/tasks/summarize";
import { setMascotThinking, StickyWatcher } from "@/components/StickyWatcher";
import { RecapDone } from "@/components/summary/RecapDone";

function calendarDayHref(date: string): string {
  const m = date.slice(0, 7);
  return `/calendar?m=${m}&day=${date}`;
}

export type SummaryBlock = {
  date: string;
  /** Calendar today in the user's timezone — for Today/Yesterday headings. */
  today: string;
  dayId: string;
  firstName: string | null;
  timezone: string;
  /** Time-of-day line fixed at page load (server). */
  greeting: string;
  summary: StoredSummary | null;
  doneNotes: Note[];
  /** On the clipboard right now — still today. */
  focusNotes: Note[];
  /** Left on the board — these carry to tomorrow. */
  unfinishedNotes: Note[];
  summaryTime: string;
  /** True when any note on the day changed after the summary was written. */
  stale: boolean;
};

function toText(data: SummaryBlock): string {
  if (!data.summary) return "";
  const s = data.summary;
  const you = storyYouHeading(data.date, data.today);
  const lines = [
    data.greeting,
    dayHeading(data.date),
    "",
    you,
    ...(data.doneNotes.length
      ? data.doneNotes.map((n) => `• ${n.title} — ${glanceMark(n)}`)
      : []),
    ...(data.focusNotes.length
      ? data.focusNotes.map((n) => `• ${n.title} — ${glanceMark(n, { stillGoing: true })}`)
      : []),
    "",
    "Something to read",
    s.read,
  ];
  if (data.unfinishedNotes.length > 0) {
    lines.push("", "Tomorrow", ...data.unfinishedNotes.map((n) => `• ${n.title}`));
    if (s.tomorrowNudge) lines.push("", s.tomorrowNudge);
  }
  lines.push("", signOffFor(data.date));
  if (s.createdAt) lines.push("", writtenTime(s.createdAt, data.timezone));
  return lines.join("\n");
}

function NoteLine({ note, tick, mark }: { note: Note; tick?: boolean; mark?: string }) {
  return (
    <li className="flex items-start gap-2.5 font-hand text-[20px] leading-snug text-fg">
      <span
        className="mt-2 size-2.5 shrink-0 rounded-[2px]"
        style={{ backgroundColor: paperVar(note.color) }}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="min-w-0">{note.title}</span>
          {tick && <DoneTick />}
        </div>
        {mark && (
          <p className="mt-0.5 text-[12px] font-sans font-medium leading-snug tracking-wide text-fg-soft">
            {mark}
          </p>
        )}
      </div>
    </li>
  );
}

function DoneTick() {
  return (
    <svg
      className="relative top-0.5 shrink-0 text-fg-soft"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

/** Three columns: swatch · title · short time estimate. */
function GlanceTable({
  rows,
}: {
  rows: { note: Note; tick?: boolean; mark: string }[];
}) {
  return (
    <table className="w-full table-fixed border-collapse text-left">
      <colgroup>
        <col className="w-4" />
        <col />
        <col className="w-[6.5rem]" />
      </colgroup>
      <tbody>
        {rows.map(({ note, tick, mark }) => (
          <tr key={note.id} className="align-baseline">
            <td className="border-0 py-2.5 pr-2.5 align-top">
              <span
                className="mt-2 inline-block size-2.5 rounded-[2px]"
                style={{ backgroundColor: paperVar(note.color) }}
                aria-hidden
              />
            </td>
            <td className="border-0 py-2.5 pr-3 font-hand text-[20px] leading-snug text-fg">
              <span className="inline-flex max-w-full items-baseline gap-2">
                <span className="min-w-0 break-words">{note.title}</span>
                {tick && <DoneTick />}
              </span>
            </td>
            <td className="border-0 py-2.5 text-right align-baseline text-[12px] font-medium tabular-nums leading-snug tracking-wide text-fg-soft whitespace-nowrap">
              {mark}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function SummaryView({
  data,
  variant = "day",
}: {
  data: SummaryBlock;
  /** Recap shows a calendar disclaimer; no Write it now. */
  variant?: "day" | "recap";
}) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const openNotes = [...data.focusNotes, ...data.unfinishedNotes];
  const isRecap = variant === "recap";

  useEffect(() => {
    setMascotThinking(busy);
    return () => setMascotThinking(false);
  }, [busy]);

  async function copy() {
    if (!data.summary) return;
    await navigator.clipboard.writeText(toText(data));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  async function writeNow(force: boolean) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/ai/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dayId: data.dayId, force }),
      });
      if (!res.ok) {
        const err = ((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Something went wrong";
        throw new Error(err);
      }
      const parsed = StoredSummarySchema.safeParse(await res.json());
      if (!parsed.success) throw new Error("Something went wrong");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  if (!data.summary) {
    return (
      <div className="mx-auto flex w-full max-w-[35rem] flex-col gap-10">
        <header className="flex flex-col gap-1">
          <h1 className="font-hand text-5xl font-bold">{data.greeting}</h1>
          <p className="text-sm text-fg-soft">{dayHeading(data.date)}</p>
        </header>
        {openNotes.length > 0 && (
          <section className="flex flex-col gap-4">
            <h2 className="font-hand text-2xl font-semibold text-fg">Today you have</h2>
            <ul className="flex flex-col gap-2">
              {openNotes.map((n) => (
                <NoteLine
                  key={n.id}
                  note={n}
                  mark={n.status === "focus" ? "still on it" : undefined}
                />
              ))}
            </ul>
          </section>
        )}
        <div className="flex flex-col gap-4 rounded-2xl border border-frame bg-surface p-6">
          <p className="text-base text-fg">
            Writes itself at {formatSummaryTime(data.summaryTime)}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void writeNow(true)}
            className="self-start text-sm text-fg-soft underline underline-offset-2 disabled:opacity-60"
          >
            {busy ? "Writing…" : "Write it now"}
          </button>
          {error && <p className="text-sm text-danger">{error}</p>}
        </div>
      </div>
    );
  }

  const s = data.summary;
  const showTomorrow = data.unfinishedNotes.length > 0;
  const youHeading = storyYouHeading(data.date, data.today);
  const glanceNotes = [...data.doneNotes, ...data.focusNotes];
  const glanceHeading = isRecap ? glanceSectionHeading(glanceNotes) : youHeading;
  const glanceRows = [
    ...data.doneNotes.map((n) => ({
      note: n,
      tick: true as const,
      mark: glanceMark(n),
    })),
    ...data.focusNotes.map((n) => ({
      note: n,
      mark: glanceMark(n, { stillGoing: true }),
    })),
  ];
  const glanceSection = (
    <section className="flex flex-col gap-3">
      <h2 className="font-hand text-2xl font-semibold text-fg">{glanceHeading}</h2>
      {glanceRows.length > 0 ? (
        <GlanceTable rows={glanceRows} />
      ) : (
        <p className="text-base text-fg-soft">Nothing timed or finished — the read still counts.</p>
      )}
    </section>
  );
  const readSection = s.read ? (
    <section className="flex flex-col gap-3">
      <h2 className="flex items-center font-hand text-2xl font-semibold text-fg">
        Something to read
        <StickyWatcher size="md" className="ml-1.5" />
      </h2>
      <p className="text-[17px] leading-[1.6] text-fg">{s.read}</p>
    </section>
  ) : null;

  return (
    <div className="mx-auto flex w-full max-w-[35rem] flex-col gap-10">
      <header className="flex flex-col gap-1">
        <h1 className="font-hand text-5xl font-bold">{data.greeting}</h1>
        <p className="text-sm text-fg-soft">{dayHeading(data.date)}</p>
        {isRecap && (
          <p className="mt-2 text-sm leading-relaxed text-fg-soft">
            You can always find this again on the{" "}
            <Link
              href={calendarDayHref(data.date)}
              className="underline underline-offset-2 hover:text-fg"
            >
              calendar for this day
            </Link>
            .
          </p>
        )}
      </header>

      {isRecap ? (
        <>
          {readSection}
          {glanceSection}
        </>
      ) : (
        <>
          {glanceSection}
          {readSection}
        </>
      )}

      {showTomorrow && (
        <section className="flex flex-col gap-4">
          <h2 className="font-hand text-2xl font-semibold text-fg">Tomorrow</h2>
          {data.unfinishedNotes.length > 0 && (
            <ul className="flex flex-col gap-2">
              {data.unfinishedNotes.map((n) => (
                <NoteLine key={n.id} note={n} />
              ))}
            </ul>
          )}
          {s.tomorrowNudge && (
            <p className="text-base leading-relaxed text-fg">{s.tomorrowNudge}</p>
          )}
        </section>
      )}

      <p className="font-hand text-xl text-fg">{signOffFor(data.date)}</p>

      <div className="flex flex-col gap-2">
        {s.createdAt && (
          <p className="text-xs text-fg-soft">{writtenTime(s.createdAt, data.timezone)}</p>
        )}
        {!isRecap && data.stale && (
          <p className="text-sm text-fg-soft">
            Things changed since this was written ·{" "}
            <button
              type="button"
              disabled={busy}
              onClick={() => void writeNow(true)}
              className="underline underline-offset-2 disabled:opacity-60"
            >
              {busy ? "Writing…" : "Write it again"}
            </button>
          </p>
        )}
        {error && <p className="text-sm text-danger">{error}</p>}
      </div>

      <div className="flex flex-col gap-6">
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex h-11 w-fit items-center justify-center rounded-xl border border-frame px-4 text-sm font-semibold"
        >
          {copied ? "Copied" : "Copy"}
        </button>
        {isRecap && <RecapDone dayId={data.dayId} />}
      </div>
    </div>
  );
}
