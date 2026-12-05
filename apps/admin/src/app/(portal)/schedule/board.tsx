"use client";

import Link from "next/link";
import { Check, MoreHorizontal, Play } from "lucide-react";
import { Button } from "@warren/ui";
import { useOptimistic, useState, useTransition } from "react";
import { moveJob } from "./actions";
import { centralInput, statuses, type CrewMember } from "@/lib/scheduling";
import { ScheduleJobButton } from "./schedule-dialog";

type BoardJob = { id: string; job_number: number; title: string; customer_name: string; status: string; priority: string; source?: string; work_site?: string; completed_at?: string | null };
type Status = keyof typeof statuses;

// The obvious next step for each column, and the rarer moves kept in the card's "⋯" menu.
// New jobs move forward only by being scheduled (a visit or shop days on the calendar).
const nextStep: Partial<Record<Status, { to: Status; label: string }>> = {
  scheduled: { to: "in_progress", label: "Start work" },
  in_progress: { to: "completed", label: "Mark completed" },
};
const otherMoves: Partial<Record<Status, { to: Status; label: string }[]>> = {
  scheduled: [{ to: "completed", label: "Mark completed" }],
  in_progress: [{ to: "scheduled", label: "Back to Scheduled" }],
  completed: [{ to: "in_progress", label: "Reopen" }],
};

export function ShopBoard({ jobs, canEdit, crew, today }: { jobs: BoardJob[]; canEdit: boolean; crew: CrewMember[]; today: string }) {
  const [board, applyMove] = useOptimistic(jobs, (current, move: { id: string; to: string }) => current.map(job => job.id === move.id
    ? { ...job, status: move.to, completed_at: move.to === "completed" ? new Date().toISOString() : null } : job));
  const [, startTransition] = useTransition();
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [result, setResult] = useState<{ error?: string; message?: string }>({});

  function move(id: string, to: string) {
    const job = board.find(item => item.id === id);
    if (!job || job.status === to) return;
    if (to === "completed" && !window.confirm(`Mark job #${job.job_number} completed? Any visits or shop days it still has on the calendar will be marked completed too.`)) return;
    setResult({});
    startTransition(async () => {
      applyMove({ id, to });
      setResult(await moveJob(id, job.status, to));
    });
  }

  return <section className="mt-8" aria-label="Shop board">
    <div aria-live="polite" className="text-sm">
      {result.error && <p role="alert" className="mb-4 rounded-md border border-accent/25 bg-accent/5 p-3 text-danger">{result.error}</p>}
      {result.message && <p className="mb-4 rounded-md bg-green-800/10 p-3">{result.message}</p>}
    </div>
    {canEdit && <p className="mb-4 text-sm text-muted">Use the button on each card for its next step (Schedule, Start work, Mark completed), or drag a card to another column. Other moves are in the card&apos;s ⋯ menu.</p>}
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {(Object.entries(statuses) as [Status, string][]).map(([value, status]) => {
        // The Completed lane shows only today's finished work, so the office can follow the crew's day.
        const label = value === "completed" ? "Completed today" : status;
        const items = board.filter(job => job.status === value &&
          (value !== "completed" || (job.completed_at != null && centralInput(job.completed_at).startsWith(today))));
        const target = canEdit && dragging !== null && over === value;
        return <section key={value} aria-label={label}
          onDragOver={canEdit ? event => { if (!dragging) return; event.preventDefault(); event.dataTransfer.dropEffect = "move"; setOver(value); } : undefined}
          onDragLeave={canEdit ? event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(current => current === value ? null : current); } : undefined}
          onDrop={canEdit ? event => { event.preventDefault(); const id = event.dataTransfer.getData("text/plain"); setDragging(null); setOver(null); if (id) move(id, value); } : undefined}
          className={`min-h-40 rounded-lg border bg-paper p-4 transition-colors ${target ? "border-accent bg-drop-target" : "border-line/15"}`}>
          <h2 className="font-semibold">{label} <span className="text-muted">({items.length})</span></h2>
          <div className="mt-4 grid gap-3">
            {items.map(job => <BoardCard key={job.id} job={job} canEdit={canEdit} dragging={dragging === job.id} crew={crew} today={today}
              onDragStart={id => setDragging(id)} onDragEnd={() => { setDragging(null); setOver(null); }} onMove={to => move(job.id, to)} />)}
            {!items.length && <p className={`rounded-md border border-dashed p-4 text-center text-sm text-muted ${target ? "border-accent" : "border-line/20"}`}>{canEdit && dragging ? "Drop here" : "No jobs"}</p>}
          </div>
        </section>;
      })}
    </div>
  </section>;
}

function BoardCard({ job, canEdit, dragging, crew, today, onDragStart, onDragEnd, onMove }: { job: BoardJob; canEdit: boolean; dragging: boolean; crew: CrewMember[]; today: string; onDragStart: (id: string) => void; onDragEnd: () => void; onMove: (to: string) => void }) {
  return <div draggable={canEdit}
    onDragStart={canEdit ? event => { event.dataTransfer.setData("text/plain", job.id); event.dataTransfer.effectAllowed = "move"; onDragStart(job.id); } : undefined}
    onDragEnd={canEdit ? onDragEnd : undefined}
    className={`rounded-md border bg-paper shadow-sm ${job.priority === "urgent" ? "border-l-4 border-urgent" : "border-line/15"} ${canEdit ? "cursor-grab active:cursor-grabbing" : ""} ${dragging ? "opacity-40" : ""}`}>
    <Link href={`/schedule/jobs/${job.id}`} draggable={false} className="block p-4 focus-visible:outline-2 focus-visible:outline-offset-2">
      <span className="text-xs text-muted">#{job.job_number}{job.priority === "urgent" ? " · URGENT" : ""}{job.source === "website" ? " · Website" : ""}</span>
      <strong className="mt-2 block">{job.title}</strong>
      <span className="mt-1 block text-sm">{job.customer_name}</span>
    </Link>
    {canEdit && (job.status === "new" || nextStep[job.status as Status] || otherMoves[job.status as Status]) &&
      <div className="flex items-center justify-between gap-2 border-t border-line/10 px-4 py-2">
        {job.status === "new"
          ? <ScheduleJobButton job={job} crew={crew} defaultDay={today} />
          : nextStep[job.status as Status]
            ? <Button size="sm" variant="secondary" onClick={() => onMove(nextStep[job.status as Status]!.to)}>
                {nextStep[job.status as Status]!.to === "completed" ? <Check size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
                {nextStep[job.status as Status]!.label}
              </Button>
            : <span />}
        {otherMoves[job.status as Status] && <MoreMoves number={job.job_number} moves={otherMoves[job.status as Status]!} onMove={onMove} />}
      </div>}
  </div>;
}

/** Small "⋯" menu for the less common moves, kept off the card so the next step stays obvious. */
function MoreMoves({ number, moves, onMove }: { number: number; moves: { to: string; label: string }[]; onMove: (to: string) => void }) {
  return <details className="relative">
    <summary className="list-none cursor-pointer rounded-md p-1.5 text-muted hover:bg-line/10 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden" aria-label={`More actions for job #${number}`}>
      <MoreHorizontal size={18} aria-hidden="true" />
    </summary>
    <div className="absolute right-0 z-10 mt-1 grid min-w-44 rounded-md border border-line/15 bg-paper p-1 shadow-lg">
      {moves.map(move => <button key={move.to} type="button" className="rounded px-3 py-2 text-left text-sm hover:bg-line/10"
        onClick={event => { (event.currentTarget.closest("details") as HTMLDetailsElement).open = false; onMove(move.to); }}>{move.label}</button>)}
    </div>
  </details>;
}
