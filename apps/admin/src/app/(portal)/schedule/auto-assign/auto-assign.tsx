"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { Alert, Button, Field, Input, Select } from "@warren/ui";
import { applyAssignments, proposeAssignments, type ApplyResult, type ProposeResult } from "./actions";
import type { Proposal } from "@/lib/auto-assign";
import type { CrewMember } from "@/lib/scheduling";

type Row = Proposal & { include: boolean };
const dayFormat = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const dayLabel = (day: string) => dayFormat.format(new Date(`${day}T12:00:00Z`));
const addHours = (time: string, hours: number) => { const [h, m] = time.split(":").map(Number); const total = Math.min(23 * 60 + 59, h * 60 + m + hours * 60); return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`; };

export function AutoAssign({ crew, defaultStart }: { crew: CrewMember[]; defaultStart: string }) {
  const [options, setOptions] = useState({ start: defaultStart, days: 14, staffId: "" });
  const [proposal, setProposal] = useState<ProposeResult | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [results, setResults] = useState<ApplyResult["results"]>({});
  const [pending, startTransition] = useTransition();
  const [action, setAction] = useState<"propose" | "apply" | null>(null);
  const update = (jobId: string, change: Partial<Row>) => setRows(rows.map(row => row.jobId === jobId ? { ...row, ...change } : row));
  const pendingRows = rows.filter(row => row.include && !results[row.jobId]?.ok);

  function propose() {
    setAction("propose");
    startTransition(async () => {
      const result = await proposeAssignments(options);
      setProposal(result); setResults({});
      setRows((result.proposals ?? []).map(row => ({ ...row, include: true })));
    });
  }
  function apply() {
    setAction("apply");
    startTransition(async () => {
      const response = await applyAssignments(pendingRows.map(({ jobId, staffId, day, site, start, end }) => ({ jobId, staffId, day, site, start, end })));
      setResults(current => ({ ...current, ...response.results }));
    });
  }

  const scheduled = Object.values(results).filter(result => result.ok).length;
  const failed = Object.values(results).filter(result => !result.ok).length;

  return <>
    <form className="mt-6 flex flex-wrap items-end gap-4 rounded-lg border border-line/15 bg-paper p-5" onSubmit={event => { event.preventDefault(); propose(); }}>
      <Field label="Start day"><Input type="date" value={options.start} onChange={e => setOptions({ ...options, start: e.target.value })} required className="h-10" /></Field>
      <Field label="Look ahead"><Select value={options.days} onChange={e => setOptions({ ...options, days: Number(e.target.value) })} className="h-10">{[7, 14, 21, 30].map(days => <option key={days} value={days}>{days} days</option>)}</Select></Field>
      <Field label="Assign to"><Select value={options.staffId} onChange={e => setOptions({ ...options, staffId: e.target.value })} className="h-10"><option value="">Everyone</option>{crew.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</Select></Field>
      <Button type="submit" disabled={pending}><Sparkles size={16} aria-hidden="true" />{pending && action === "propose" ? "Working…" : proposal ? "Rebuild proposal" : "Build proposal"}</Button>
      <p className="w-full text-xs text-muted">Weekdays only. Field visits are 2 hours, planned by drive time from the shop; the daily jobs-per-employee limit is respected.</p>
    </form>

    <div aria-live="polite" className="mt-5 grid gap-2">
      {proposal?.error && <Alert tone="error">{proposal.error}</Alert>}
      {proposal?.notes?.map(note => <Alert key={note} tone="notice">{note}</Alert>)}
      {scheduled > 0 && <Alert tone="success">{scheduled} job{scheduled === 1 ? "" : "s"} scheduled. <Link href="/schedule?view=week" className="underline underline-offset-4">View the schedule</Link></Alert>}
      {failed > 0 && <Alert tone="error">{failed} job{failed === 1 ? "" : "s"} couldn&apos;t be scheduled. See the rows marked below.</Alert>}
    </div>

    {rows.length > 0 && <section className="mt-6" aria-labelledby="proposal-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 id="proposal-title" className="text-lg font-semibold">Proposed schedule ({rows.length})</h2><p className="mt-1 text-sm text-muted">Change any employee, day, type or time, or untick a job to leave it New.</p></div>
        <Button type="button" onClick={apply} disabled={pending || !pendingRows.length}>{pending && action === "apply" ? "Scheduling…" : `Apply ${pendingRows.length} job${pendingRows.length === 1 ? "" : "s"}`}</Button>
      </div>
      <ul className="mt-4 grid gap-3">{rows.map(row => {
        const result = results[row.jobId]; const done = result?.ok;
        return <li key={row.jobId} className={`rounded-lg border bg-paper p-4 ${result ? result.ok ? "border-green-800/40" : "border-accent/50" : "border-line/15"} ${row.include ? "" : "opacity-55"}`}>
          <div className="flex flex-wrap items-start gap-3">
            <input type="checkbox" className="mt-1 size-4" checked={row.include} disabled={done} onChange={e => update(row.jobId, { include: e.target.checked })} aria-label={`Include job #${row.number}`} />
            <div className="min-w-0 flex-1">
              <Link href={`/schedule/jobs/${row.jobId}`} className="font-semibold hover:underline">#{row.number} {row.title}</Link>{row.urgent && <span className="ml-2 text-xs font-semibold text-urgent">URGENT</span>}
              <span className="mt-1 block text-sm text-muted">{row.customer} · {row.location}</span>
            </div>
            <span className="rounded bg-sand px-2 py-1 text-xs text-muted">{row.reason}</span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1fr_1fr_1.4fr] lg:pl-7">
            <Field label="Employee"><Select value={row.staffId} disabled={done} onChange={e => update(row.jobId, { staffId: e.target.value })} className="h-10">{crew.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</Select></Field>
            <Field label={`Day${row.day ? ` · ${dayLabel(row.day)}` : ""}`}><Input type="date" value={row.day} disabled={done} onChange={e => update(row.jobId, { day: e.target.value })} className="h-10" /></Field>
            <Field label="Type"><Select value={row.site} disabled={done} onChange={e => update(row.jobId, { site: e.target.value as Row["site"], start: row.start || "08:00", end: row.end || "10:00" })} className="h-10"><option value="field">Field visit</option><option value="shop">Shop · all day</option></Select></Field>
            {row.site === "field"
              ? <div className="grid grid-cols-2 gap-2"><Field label="Start"><Input type="time" value={row.start} disabled={done} onChange={e => update(row.jobId, { start: e.target.value, end: addHours(e.target.value, 2) })} className="h-10" /></Field><Field label="End"><Input type="time" value={row.end} disabled={done} onChange={e => update(row.jobId, { end: e.target.value })} className="h-10" /></Field></div>
              : <p className="self-end pb-2 text-sm text-muted">All day in the shop</p>}
          </div>
          {result && <p className={`mt-3 text-sm font-semibold lg:pl-7 ${result.ok ? "text-green-800" : "text-danger"}`}>{result.message}</p>}
        </li>;
      })}</ul>
    </section>}

    {proposal?.unplaced && proposal.unplaced.length > 0 && <section className="mt-6 rounded-lg border border-accent/30 bg-paper p-5">
      <h2 className="font-semibold">Couldn&apos;t place ({proposal.unplaced.length})</h2>
      <ul className="mt-2 grid gap-1 text-sm">{proposal.unplaced.map(job => <li key={job.jobId}><Link href={`/schedule/jobs/${job.jobId}`} className="underline underline-offset-4">#{job.number} {job.title}</Link> <span className="text-muted">· {job.reason}</span></li>)}</ul>
      <p className="mt-2 text-xs text-muted">Look further ahead, raise the daily limit, or schedule these by hand.</p>
    </section>}

    {proposal && !proposal.error && !rows.length && !proposal.unplaced?.length && !proposal.notes?.length && <p className="mt-6 text-sm text-muted">Nothing to propose.</p>}
  </>;
}
