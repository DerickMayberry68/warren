"use client";

import { useActionState, useState } from "react";
import { Alert, Button, Field, Input, Select, Textarea, displayPhone, formatPhoneInput } from "@warren/ui";
import { saveJob, saveBooking, finishBooking, saveDailyLimit, type ScheduleState } from "./actions";
import { statuses, centralInput, centralToday, type Job, type Booking, type CrewMember } from "@/lib/scheduling";

function Result({state}:{state:ScheduleState}) { return <div aria-live="polite" className="mt-3 grid gap-2">{state.error && <Alert tone="error">{state.error}</Alert>}{state.message && <Alert tone="success">{state.message}</Alert>}</div>; }
function TextField({label,name,value,required=false,type="text",max=500}:{label:string;name:string;value?:string|null;required?:boolean;type?:string;max?:number}) { return <Field label={label}><Input name={name} type={type} defaultValue={value??""} required={required} maxLength={max}/></Field>; }

function PhoneField({label,name,value}:{label:string;name:string;value?:string|null}) {
  const [phone,setPhone]=useState(()=>value?displayPhone(value):"");
  return <Field label={label}><Input name={name} type="tel" inputMode="tel" autoComplete="tel" placeholder="(870) 423-2037" value={phone} onChange={event=>setPhone(formatPhoneInput(event.target.value))} required maxLength={14} pattern="\(\d{3}\) \d{3}-\d{4}" title="10-digit phone number, like (870) 423-2037"/></Field>;
}

export function DailyLimitForm({limit}:{limit:number}) {
  const [state,action,pending]=useActionState(saveDailyLimit,{});
  return <form action={action} className="flex flex-wrap items-end gap-2 text-sm"><Field label="Daily jobs per employee"><span className="w-24"><Input name="daily_job_limit" type="number" min={1} max={50} defaultValue={limit} required className="h-9"/></span></Field><Button type="submit" size="sm" variant="secondary" disabled={pending}>{pending?"Saving…":"Save"}</Button><div aria-live="polite" className="w-full empty:hidden">{state.error&&<Alert tone="error">{state.error}</Alert>}{state.message&&<Alert tone="success">{state.message}</Alert>}</div></form>;
}

export function CreateJobPanel() {
  const [open,setOpen]=useState(false);
  return <details open={open} onToggle={event=>setOpen(event.currentTarget.open)} className="mt-7 rounded-lg border border-line/20 bg-paper p-5"><summary className="cursor-pointer font-semibold">Create a job</summary>{open&&<JobForm onCancel={()=>setOpen(false)}/>}</details>;
}

export function JobForm({job,onCancel}:{job?:Job;onCancel?:()=>void}) {
  const [state,action,pending]=useActionState(saveJob,{});
  return <form action={action} onReset={event=>event.preventDefault()} className="mt-5">
    <input type="hidden" name="id" value={job?.id??""}/>
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField label="Job title" name="title" value={job?.title} required max={160}/><TextField label="Customer name" name="customer_name" value={job?.customer_name} required max={160}/>
      <TextField label="Customer email" name="customer_email" type="email" value={job?.customer_email} required max={254}/><PhoneField label="Customer phone" name="customer_phone" value={job?.customer_phone}/>
      <TextField label="Equipment / model / serial" name="equipment" value={job?.equipment} required/><TextField label="Address / shop location" name="location" value={job?.location} required/>
      {job && <Field label="Job progress"><Select name="status" defaultValue={job.status}>{Object.entries(statuses).map(([value,label])=><option key={value} value={value}>{label}</option>)}</Select></Field>}
      <Field label="Where's the work?"><Select name="work_site" defaultValue={job?.work_site??"field"}><option value="field">At the customer&apos;s location</option><option value="shop">In the shop (customer drops it off)</option></Select></Field>
      <Field label="Priority"><Select name="priority" defaultValue={job?.priority??"normal"}><option value="normal">Normal</option><option value="urgent">Urgent</option></Select></Field>
    </div>
    <Field label="Job instructions / problem" className="mt-4"><Textarea name="instructions" defaultValue={job?.instructions??""} required maxLength={5000} rows={3} /></Field>
    {!job && <p className="mt-3 text-sm text-muted">New jobs start as New. After saving, add a shop day or field visit so the job shows on the calendar.</p>}
    <div className="mt-5 flex items-center gap-3"><Button type="submit" disabled={pending}>{pending?"Saving…":job?"Save job":"Create job"}</Button>{onCancel&&<Button variant="secondary" disabled={pending} onClick={onCancel}>Cancel</Button>}</div><Result state={state}/>
  </form>;
}

export function BookingForm({job,crew,booking,assigned=[]}:{job:Job;crew:CrewMember[];booking?:Booking;assigned?:string[]}) {
  const [kind,setKind]=useState(booking?.kind??"field");
  const [state,action,pending]=useActionState(saveBooking,{});
  return <form action={action} onReset={event=>event.preventDefault()} className="mt-5">
    <input type="hidden" name="id" value={booking?.id??""}/><input type="hidden" name="job_id" value={job.id}/>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Booking type"><Select name="kind" value={kind} onChange={e=>setKind(e.target.value)}><option value="field">Field visit · timed</option><option value="shop">Shop work · flexible days</option></Select></Field>
      <TextField label="Booking location" name="location" value={state.values?.location??booking?.location??job.location}/>
      {kind==="field" ? <><TextField label="Start · Central Time" name="start_at" type="datetime-local" value={state.values?.start_at??(booking?.start_at?centralInput(booking.start_at):"")} required/><TextField label="End · Central Time" name="end_at" type="datetime-local" value={state.values?.end_at??(booking?.end_at?centralInput(booking.end_at):"")} required/></> : <><TextField label="First shop day" name="start_day" type="date" value={state.values?.start_day??booking?.start_day??centralToday()} required/><TextField label="Last shop day (inclusive)" name="end_day" type="date" value={state.values?.end_day??booking?.end_day??centralToday()} required/></>}
    </div>
    <fieldset className="mt-5 rounded-md border border-line/20 p-4"><legend className="px-2 text-sm font-semibold">Assigned crew</legend><div className="grid gap-3 sm:grid-cols-2">{crew.map(person=><label key={person.id} className="flex items-center gap-3 text-sm"><input type="checkbox" name="staff" value={person.id} defaultChecked={(state.staff??assigned).includes(person.id)} className="size-4"/>{person.name}</label>)}</div></fieldset>
    <Field label="Lead person" className="mt-4"><Select name="lead" defaultValue={state.values?.lead??booking?.lead_id??""} required><option value="">Choose someone in the assigned crew</option>{crew.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}</Select></Field>
    <Field label="Visit instructions" className="mt-4"><Textarea name="instructions" maxLength={2000} defaultValue={state.values?.instructions??booking?.instructions??""} rows={2}/></Field>
    <label className="mt-4 flex items-start gap-3 text-sm"><input className="mt-1 size-4 shrink-0" name="override" type="checkbox" defaultChecked={state.values?.override==="on"}/>Allow overlapping crew assignments. Flexible shop days reserve the whole day for this warning.</label>
    <Button type="submit" disabled={pending} className="mt-5">{pending?"Saving…":booking?"Save booking":"Add booking"}</Button><Result state={state}/>
  </form>;
}

// TODO(Jemos review): outcome choices are a placeholder set. See README "To review with Jemos Warren".
export function BookingStatusForm({booking}:{booking:Booking}) {
  const [state,action,pending]=useActionState(finishBooking,{});
  return <form action={action} className="mt-4"><input type="hidden" name="id" value={booking.id}/><input type="hidden" name="job_id" value={booking.job_id}/><div className="flex flex-wrap items-end gap-3"><Field label="Visit outcome"><Select name="status" defaultValue="" required><option value="" disabled>-- Select outcome --</option><option value="completed">Visit completed</option><option value="cancelled">Cancel visit</option></Select></Field><Button type="submit" disabled={pending}>{pending?"Saving…":"Save outcome"}</Button></div><Result state={state}/></form>;
}
