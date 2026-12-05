"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { CalendarPlus } from "lucide-react";
import { Alert, Button, Field, Input, Select } from "@warren/ui";
import { scheduleJob, suggestVisitTime, type ScheduleJobResult } from "./actions";
import type { CrewMember } from "@/lib/scheduling";

type DialogJob = { id: string; job_number: number; title: string; work_site?: string };
const dayFormat = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });
const dayLabel = (day: string) => dayFormat.format(new Date(`${day}T12:00:00Z`));

/** "Schedule" button that puts a job on an employee's day, with a swap step when that day is full. */
export function ScheduleJobButton({ job, crew, defaultDay, defaultStaff, size = "sm" }: { job: DialogJob; crew: CrewMember[]; defaultDay: string; defaultStaff?: string; size?: "sm" | "md" }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState({ staffId: defaultStaff ?? crew[0]?.id ?? "", day: defaultDay, kind: job.work_site === "shop" ? "shop" : "field", start: "09:00", end: "10:00", override: false });
  const [full, setFull] = useState<NonNullable<ScheduleJobResult["full"]> | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [result, setResult] = useState<ScheduleJobResult>({});
  const [pending, startTransition] = useTransition();
  // The suggested time fills Start/End; "finding" while it loads, a note if the day has no room.
  const [suggestion, setSuggestion] = useState<{ state: "finding" | "found" | "none"; note?: string } | null>(null);
  const lookup = useRef(0);
  const staffName = crew.find(person => person.id === form.staffId)?.name ?? "This employee";
  // Replacing enough jobs to get back under the limit leaves room for this one.
  const needed = full ? Math.max(1, full.jobs.length - full.limit + 1) : 0;

  const [mounted, setMounted] = useState(false);
  useEffect(() => { if (mounted && dialog.current && !dialog.current.open) dialog.current.showModal(); }, [mounted]);
  /** Apply a change, and when it's a field visit fill in the employee's first open time that day. */
  function change(next: Partial<typeof form>) {
    const updated = { ...form, ...next };
    setForm(updated);
    if (updated.kind !== "field" || !updated.staffId || !updated.day) { setSuggestion(null); return; }
    const ticket = ++lookup.current;
    setSuggestion({ state: "finding" });
    suggestVisitTime(updated.staffId, updated.day).then(found => {
      if (ticket !== lookup.current) return; // a newer change won
      if (found.start && found.end) { setForm(current => ({ ...current, start: found.start!, end: found.end! })); setSuggestion({ state: "found" }); }
      else setSuggestion({ state: "none", note: found.note });
    }).catch(() => { if (ticket === lookup.current) setSuggestion(null); });
  }
  function open() { setFull(null); setChosen([]); setResult({}); change({}); if (mounted) dialog.current?.showModal(); else setMounted(true); }
  function submit(replace: string[]) {
    setResult({});
    startTransition(async () => {
      const response = await scheduleJob({ jobId: job.id, ...form, replace });
      if (response.full) { setFull(response.full); setChosen([]); return; }
      setResult(response);
      if (response.message) { setFull(null); setTimeout(() => dialog.current?.close(), 1200); }
    });
  }

  return <>
    <Button type="button" size={size} variant="secondary" onClick={open} disabled={!crew.length}><CalendarPlus size={15} aria-hidden="true" />Schedule</Button>
    {/* Portaled to <body> so it isn't inside a draggable board card; React events are stopped for the same reason. */}
    {mounted && createPortal(<dialog ref={dialog} onDragStart={e => e.stopPropagation()} onClick={e => e.stopPropagation()} aria-labelledby={`schedule-${job.id}`} className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-lg border border-line/20 bg-paper p-0 text-ink shadow-xl backdrop:bg-ink/40">
      <div className="p-5">
        <h2 id={`schedule-${job.id}`} className="text-lg font-semibold">Schedule #{job.job_number} {job.title}</h2>
        {!full ? <form className="mt-4 grid gap-4" onSubmit={event => { event.preventDefault(); submit([]); }}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Employee"><Select value={form.staffId} onChange={e => change({ staffId: e.target.value })} required>{crew.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</Select></Field>
            <Field label="Day"><Input type="date" value={form.day} onChange={e => change({ day: e.target.value })} required /></Field>
            <Field label="Type"><Select value={form.kind} onChange={e => change({ kind: e.target.value })}><option value="field">Field visit · timed</option><option value="shop">Shop work · all day</option></Select></Field>
            {form.kind === "field" && <div className="grid grid-cols-2 gap-3">
              <Field label="Start"><Input type="time" value={form.start} onChange={e => { setForm({ ...form, start: e.target.value }); setSuggestion(null); }} required /></Field>
              <Field label="End"><Input type="time" value={form.end} onChange={e => { setForm({ ...form, end: e.target.value }); setSuggestion(null); }} required /></Field>
            </div>}
          </div>
          {form.kind === "field" && <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-1 size-4" checked={form.override} onChange={e => setForm({ ...form, override: e.target.checked })} />Allow overlapping times</label>}
          {form.kind === "field" && suggestion?.state === "finding" && <p className="text-sm text-muted" role="status">Finding {staffName}&apos;s first open time…</p>}
          {form.kind === "field" && suggestion?.state === "found" && <p className="text-sm text-muted" role="status">First open 2-hour block on {staffName}&apos;s day. Change it if needed.</p>}
          {form.kind === "field" && suggestion?.state === "none" && <Alert tone="notice">{suggestion.note}</Alert>}
          <p className="text-xs text-muted">Central Time. The job&apos;s address is used for the visit.</p>
          <div className="flex flex-wrap gap-3"><Button type="submit" disabled={pending}>{pending ? "Scheduling…" : "Schedule job"}</Button><Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>Cancel</Button></div>
        </form> : <div className="mt-4 grid gap-4">
          <Alert tone="notice">{staffName} already has {full.jobs.length} of {full.limit} jobs on {dayLabel(form.day)}. Choose {needed === 1 ? "a job" : `${needed} jobs`} to take off that day. {needed === 1 ? "It goes" : "They go"} back to New unless {needed === 1 ? "it has" : "they have"} visits on other days.</Alert>
          <fieldset className="grid gap-2"><legend className="sr-only">Jobs on {dayLabel(form.day)}</legend>
            {full.jobs.map(item => <label key={item.jobId} className="flex items-start gap-3 rounded-md border border-line/15 p-3 text-sm">
              <input type="checkbox" className="mt-1 size-4" checked={chosen.includes(item.jobId)} onChange={e => setChosen(e.target.checked ? [...chosen, item.jobId] : chosen.filter(id => id !== item.jobId))} />
              <span><strong>#{item.number} {item.title}</strong><span className="block text-muted">{item.customer} · {item.label}</span></span>
            </label>)}
          </fieldset>
          <div className="flex flex-wrap gap-3">
            <Button type="button" disabled={pending || chosen.length < needed} onClick={() => submit(full.jobs.filter(item => chosen.includes(item.jobId)).flatMap(item => item.bookingIds))}>{pending ? "Replacing…" : chosen.length ? `Replace ${chosen.length} and schedule` : "Replace and schedule"}</Button>
            <Button type="button" variant="secondary" disabled={pending} onClick={() => setFull(null)}>Pick another day</Button>
          </div>
        </div>}
        <div aria-live="polite" className="mt-4 grid gap-2">{result.error && <Alert tone="error">{result.error}</Alert>}{result.message && <Alert tone="success">{result.message}</Alert>}</div>
      </div>
    </dialog>, document.body)}
  </>;
}
