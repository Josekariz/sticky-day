"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Note, NoteShape } from "@/lib/core/types";
import type { StoredSummary } from "@/lib/ai/tasks/summarize";
import { EXAMPLE_DAYS, type ExampleDay } from "@/lib/core/examples";
import { toBoardNotes } from "@/lib/core/split";
import { useBoard, type BoardAccount } from "./useBoard";
import { supabaseStore } from "./store";
import { guestStore } from "./guestStore";
import { ExampleDays } from "./ExampleDays";
import { useDropTargets } from "./useDropTargets";
import { BrainDump } from "./BrainDump";
import { Board } from "./Board";
import { Clipboard } from "./Clipboard";
import { DoneTray } from "./DoneTray";
import { Bin } from "./Bin";
import { PickupCard } from "./PickupCard";
import { DoneTomorrowAsk } from "./DoneTomorrowAsk";
import { FirstVisit } from "./FirstVisit";
import { TutorialTour } from "./TutorialTour";

export function DayView({
  account,
  initialNotes,
  initialSummary,
  defaultShape,
  onboarded,
  isNewAccount,
  aside,
  dumpPlaceholder,
}: {
  account: BoardAccount | null; // null: the guest board on the landing page
  initialNotes: Note[];
  initialSummary: StoredSummary | null;
  defaultShape: NoteShape | null;
  onboarded: boolean;
  isNewAccount: boolean;
  aside?: ReactNode; // top of the side column
  /** Picked on the board page load / refresh. */
  dumpPlaceholder?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const wantTour = searchParams.get("tour") === "1";
  const [tourOpen, setTourOpen] = useState(false);
  const [onboardingTourDone, setOnboardingTourDone] = useState(false);
  const userId = account?.userId ?? null;
  const dayId = account?.dayId ?? null;
  const guest = userId === null || dayId === null;
  const store = useMemo(
    () => (userId && dayId ? supabaseStore(userId, dayId) : guestStore()),
    [userId, dayId],
  );
  const b = useBoard(initialNotes, store, guest || onboarded, account);
  const drop = useDropTargets();

  const showReplayTour = !guest && b.onboarded && tourOpen;
  const showOnboardingTour = !guest && !b.onboarded && isNewAccount && !onboardingTourDone;
  const showCoachTour = showReplayTour || showOnboardingTour;
  const showPaper = !b.onboarded && (!isNewAccount || onboardingTourDone);
  // On phones, hide the empty clipboard so the board + sheet stay usable —
  // except during the tour, when the clipboard step needs a target.
  const showClipboard = b.focusNotes.length > 0 || showCoachTour;

  useEffect(() => {
    if (wantTour) setTourOpen(true);
  }, [wantTour]);

  function closeTour() {
    setTourOpen(false);
    if (!wantTour) return;
    const next = new URLSearchParams(searchParams.toString());
    next.delete("tour");
    const q = next.toString();
    router.replace(q ? `/board?${q}` : "/board", { scroll: false });
  }

  function finishCoachTour() {
    if (showOnboardingTour) setOnboardingTourDone(true);
    else closeTour();
  }

  function skipCoachTour() {
    if (showOnboardingTour) void b.skipOnboarding();
    else closeTour();
  }

  function addExample(example: ExampleDay) {
    b.addNotes(toBoardNotes(example.result.notes, b.boardNotes, null, () => crypto.randomUUID()));
  }

  function clearBoard() {
    if (window.confirm("Clear every note on this board?")) b.clear();
  }

  function dropFromBoard(id: string): boolean {
    const t = drop.end();
    if (t === "clipboard") b.workOn(id);
    else if (t === "tray") b.done(id);
    else if (t === "bin") b.trash(id);
    return t === "clipboard" || t === "tray" || t === "bin";
  }

  function dropFromClipboard(id: string) {
    const t = drop.end();
    if (t === "tray") b.done(id);
    else if (t === "bin") b.trash(id);
    else if (t === "board") b.putBack(id);
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <BrainDump
        onSubmit={b.addFromDump}
        onAddOne={(text) => b.addOne(text, defaultShape)}
        quick={guest}
        placeholder={dumpPlaceholder}
      />
      {guest && (
        <ExampleDays
          examples={EXAMPLE_DAYS}
          canClear={b.boardNotes.length + b.focusNotes.length + b.doneNotes.length + b.trashedNotes.length > 0}
          onPick={addExample}
          onClear={clearBoard}
        />
      )}

      <div className="flex flex-1 flex-col gap-4 lg:flex-row">
        <div className={`relative flex flex-1 flex-col ${showClipboard ? "" : "min-h-0"}`}>
          <Board
            notes={b.boardNotes}
            dragging={drop.dragging}
            over={drop.over}
            openId={b.openNote?.id}
            exitKinds={b.exitKinds}
            roomy={!showClipboard}
            onMove={b.move}
            onOpen={b.open}
            onDone={b.done}
            onTrash={b.trash}
            onDragStart={drop.start}
            onDragMove={drop.move}
            onDragEnd={dropFromBoard}
          />
          {showPaper && (
            <div className="absolute inset-0 z-30 flex items-start justify-center overflow-y-auto p-3 md:items-center md:overflow-visible md:p-6">
              <FirstVisit
                isNewAccount={isNewAccount}
                defaultShape={defaultShape}
                onFinish={b.finishOnboarding}
                onSkip={b.skipOnboarding}
              />
            </div>
          )}
        </div>
        <aside className="mx-auto flex w-full max-w-sm flex-col gap-5 lg:mx-0 lg:w-72 lg:max-w-none">
          {aside}
          <div className={showClipboard ? undefined : "hidden lg:block"}>
            <Clipboard
              notes={b.focusNotes}
              armed={drop.over === "clipboard"}
              openId={b.openNote?.id}
              onOpen={b.open}
              onDone={b.done}
              onPutBack={b.putBack}
              onResume={b.resume}
              onDragStart={drop.start}
              onDragMove={drop.move}
              onDragEnd={dropFromClipboard}
            />
          </div>
          <div className="flex items-end gap-3">
            <DoneTray
              notes={b.doneNotes}
              armed={drop.over === "tray"}
              initialSummary={initialSummary}
              onPutBack={b.restore}
            />
            <Bin
              notes={b.trashedNotes}
              armed={drop.over === "bin"}
              onRestore={b.restore}
              onEmpty={b.emptyBin}
            />
          </div>
        </aside>
      </div>

      {showCoachTour && (
        <TutorialTour
          doneLabel={showOnboardingTour ? "Pick your paper" : "Start my day"}
          onDone={finishCoachTour}
          onSkip={skipCoachTour}
        />
      )}

      <PickupCard
        note={b.openNote}
        canQueue={!guest}
        onClose={b.close}
        onWorkOn={b.workOn}
        onDone={b.done}
        onTrash={b.trash}
        onEdit={b.edit}
      />
      <DoneTomorrowAsk
        note={b.doneAsk}
        onKeep={() => b.confirmDone(true)}
        onClear={() => b.confirmDone(false)}
        onLeave={b.cancelDone}
      />
    </div>
  );
}
