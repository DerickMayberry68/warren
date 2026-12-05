import Link from "next/link";
import { Sparkles } from "lucide-react";
import { buttonStyles } from "@warren/ui";
import { requireStaff } from "@/lib/auth";
import { centralToday, shiftDay, weekStart, parseCentral, statuses, validDay } from "@/lib/scheduling";
import { CreateJobPanel, DailyLimitForm } from "./forms";
import { ShopBoard } from "./board";
import { ScheduleJobButton } from "./schedule-dialog";
import { DayView, WeekView, MonthView, longDay, shortDay, monthTitle, type CalendarBooking } from "./calendar";
import { schedulingCrew } from "@/lib/schedule-data";

const views = ["day", "week", "month", "board", "jobs"] as const;
type View = typeof views[number];

export default async function SchedulePage({searchParams}:{searchParams:Promise<{week?:string;date?:string;view?:string;staff?:string}>}) {
  const {supabase,user}=await requireStaff();
  const params=await searchParams; const isAdmin=user.app_metadata.role==="admin"; const today=centralToday();
  const view:View=(views as readonly string[]).includes(params.view??"")?params.view as View:"week";
  const anchor=[params.date,params.week].find(day=>day&&validDay(day))??today;
  const staff=isAdmin&&/^[0-9a-f-]{36}$/i.test(params.staff??"")?params.staff!:"";

  // Date range the current view covers. Month views show whole Monday–Sunday weeks.
  const month=anchor.slice(0,7); const monthStart=`${month}-01`;
  const monthEnd=shiftDay(`${shiftDay(monthStart,31).slice(0,7)}-01`,-1);
  const gridStart=weekStart(monthStart); const weeks=Math.round((Date.parse(weekStart(monthEnd))-Date.parse(gridStart))/(7*86400000))+1;
  const [from,to]=view==="day"?[anchor,anchor]:view==="month"?[gridStart,shiftDay(gridStart,weeks*7-1)]:[weekStart(anchor),shiftDay(weekStart(anchor),6)];

  const [jobResult,bookingResult,openResult,settingsResult]=await Promise.all([
    // Every open job (so a New website request never falls off the board), plus jobs completed today for
    // the board's "Completed today" lane. Completed work otherwise belongs in reports, not the job list.
    Promise.all([
      supabase.from("jobs").select("*").neq("status","completed").order("updated_at",{ascending:false}).limit(1000),
      supabase.from("jobs").select("*").eq("status","completed").gte("completed_at",parseCentral(today+"T00:00")).order("completed_at",{ascending:false}).limit(200),
    ]).then(([open,done])=>({error:open.error??done.error,data:[...(open.data??[]),...(done.data??[])]})),
    supabase.from("bookings").select("*, jobs(title,job_number,priority,customer_name)").neq("status","cancelled")
      .or(`and(kind.eq.field,start_at.lt.${parseCentral(shiftDay(to,1)+"T00:00")},end_at.gt.${parseCentral(from+"T00:00")}),and(kind.eq.shop,start_day.lte.${to},end_day.gte.${from})`)
      .order("created_at").limit(2000),
    supabase.from("bookings").select("job_id").eq("status","scheduled").limit(5000),
    supabase.from("scheduling_settings").select("daily_job_limit").maybeSingle(),
  ]);
  if(jobResult.error || bookingResult.error || openResult.error) throw new Error("Unable to load the schedule. Please try again.");
  const jobs=jobResult.data; const limit=settingsResult.data?.daily_job_limit??4;
  const [crew, assignments]=await Promise.all([
    isAdmin?schedulingCrew():Promise.resolve([]),
    isAdmin&&bookingResult.data.length?supabase.from("booking_assignments").select("booking_id,staff_id").in("booking_id",bookingResult.data.map(b=>b.id)):Promise.resolve({data:[],error:null}),
  ]);
  if(assignments.error) throw new Error("Unable to load crew assignments.");
  const crewFor=(bookingId:string)=>crew.filter(person=>(assignments.data??[]).some(a=>a.booking_id===bookingId&&a.staff_id===person.id));
  const bookings=(bookingResult.data as CalendarBooking[]).filter(b=>!staff||crewFor(b.id).some(p=>p.id===staff));
  // Jobs with no scheduled shop day or field visit can't appear on the calendar, so list them separately.
  const onCalendar=new Set(openResult.data.map(booking=>booking.job_id));
  const openJobs=jobs.filter(job=>job.status!=="completed");
  const unscheduled=openJobs.filter(job=>!onCalendar.has(job.id));
  const scheduleDay=anchor<today?today:anchor;

  const href=(nextView:string,day=anchor,who=staff)=>{const q=new URLSearchParams({view:nextView,date:day});if(who)q.set("staff",who);return `/schedule?${q}`;};
  const step=view==="day"?1:view==="week"?7:0;
  const prev=step?shiftDay(anchor,-step):shiftDay(monthStart,-1).slice(0,7)+"-01";
  const next=step?shiftDay(anchor,step):shiftDay(monthEnd,1);
  const title=view==="day"?longDay(anchor):view==="week"?`${shortDay(from)} – ${shortDay(to)}`:monthTitle(anchor);
  const calendar=view==="day"||view==="week"||view==="month";
  const tab=(active:boolean)=>`rounded-md border px-4 py-2 ${active?"bg-ink text-white":"border-line/25"}`;

  return <section className="min-w-0">
    <div className="mx-auto max-w-[1500px]">
      <header className="flex flex-wrap items-end justify-between gap-5"><div><h1 className="text-3xl font-semibold">{view==="jobs"?"Jobs":view==="board"?"Shop board":isAdmin?"Shop & crew schedule":"My assigned work"}</h1><p className="mt-3 text-sm text-muted">All times are Central Time. Shop days are flexible; field visits have appointment times.</p></div>
        <nav className="flex flex-wrap gap-3 text-sm" aria-label="Schedule views">
          {(["day","week","month"] as const).map(v=><Link key={v} href={href(v)} className={tab(view===v)} aria-current={view===v?"page":undefined}>{v[0].toUpperCase()+v.slice(1)}</Link>)}
          <Link href={href("board")} className={tab(view==="board")} aria-current={view==="board"?"page":undefined}>Shop board</Link>
        </nav></header>
      {isAdmin && <CreateJobPanel key={`${view}:${anchor}`}/>}

      {calendar && unscheduled.length>0 && <section className="mt-8 rounded-lg border border-accent/30 bg-paper p-5" aria-labelledby="unscheduled-title">
        <div className="flex flex-wrap items-start justify-between gap-3"><div>
          <h2 id="unscheduled-title" className="text-lg font-semibold">Not on the calendar yet <span className="text-muted">({unscheduled.length})</span></h2>
          <p className="mt-1 text-sm text-muted">{isAdmin?"Use Schedule to put a job on an employee's day, or Auto-assign to propose days for all of them.":"These jobs have no scheduled shop day or field visit."}</p></div>
          {isAdmin&&unscheduled.some(job=>job.status==="new")&&<Link href="/schedule/auto-assign" className={buttonStyles({size:"sm"})}><Sparkles size={15} aria-hidden="true"/>Auto-assign New jobs</Link>}</div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{unscheduled.map(job=><div key={job.id} className="rounded-md border border-line/15 bg-paper"><JobCard job={job} bare/>{isAdmin&&<div className="border-t border-line/10 px-4 py-2"><ScheduleJobButton job={job} crew={crew} defaultDay={scheduleDay} defaultStaff={staff||undefined}/></div>}</div>)}</div>
      </section>}

      {calendar && <section className="mt-8" aria-labelledby="calendar-title">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div><h2 id="calendar-title" className="text-lg font-semibold">{title}</h2>
            <nav aria-label="Calendar dates" className="mt-2 flex gap-5 text-sm underline underline-offset-4"><Link href={href(view,prev)}>Previous</Link><Link href={href(view,today)}>Today</Link><Link href={href(view,next)}>Next</Link></nav></div>
          {isAdmin && <div className="flex flex-wrap items-end gap-4">
            <form className="flex items-end gap-2 text-sm" action="/schedule"><input type="hidden" name="view" value={view}/><input type="hidden" name="date" value={anchor}/>
              <label className="grid gap-2 font-medium">Employee<select name="staff" defaultValue={staff} className="h-9 rounded-md border border-line/25 bg-white px-2"><option value="">Everyone</option>{crew.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
              <button className="h-9 rounded-md border border-line/25 bg-white px-3 font-semibold">Show</button></form>
            <DailyLimitForm limit={limit}/>
          </div>}
        </div>
        {view==="day" && <DayView day={anchor} people={staff?crew.filter(p=>p.id===staff):crew} limit={limit} bookings={bookings} crewFor={crewFor} isAdmin={isAdmin} href={href}/>}
        {view==="week" && <WeekView monday={from} bookings={bookings} crewFor={crewFor} isAdmin={isAdmin} href={href}/>}
        {view==="month" && <MonthView month={month} gridStart={gridStart} weeks={weeks} bookings={bookings} crewFor={crewFor} isAdmin={isAdmin} href={href}/>}
        {bookingResult.data.length===2000&&<p role="alert">Only the first 2,000 bookings are shown.</p>}
      </section>}

      {view==="board" && <ShopBoard jobs={jobs} canEdit={isAdmin} crew={crew} today={today}/>}
      {view!=="board" && <section className="mt-8" aria-labelledby="jobs-heading"><h2 id="jobs-heading" className="text-xl font-semibold">{isAdmin?"Job list":"Assigned jobs"}</h2><p className="mt-2 text-sm text-muted">Open jobs only. Completed jobs are left out.</p><div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{openJobs.map(job=><JobCard key={job.id} job={job}/>)}</div>{!openJobs.length&&<p className="mt-4 rounded-lg border border-dashed border-line/30 p-8 text-muted">{isAdmin?"No open jobs. Create a job above, then schedule it.":"No open jobs are assigned to you."}</p>}</section>}
    </div>
  </section>;
}

function JobCard({job,bare=false}:{job:{id:string;job_number:number;title:string;customer_name:string;status:string;priority:string;source?:string};bare?:boolean}) {
  return <Link href={`/schedule/jobs/${job.id}`} className={`block p-4 focus-visible:outline-2 focus-visible:outline-offset-2 ${bare?"":"rounded-md border border-line/15 bg-paper"}`}><span className="text-xs text-muted">#{job.job_number} · {statuses[job.status as keyof typeof statuses]}{job.priority==="urgent"?" · URGENT":""}{job.source==="website"?" · Website":""}</span><strong className="mt-2 block">{job.title}</strong><span className="mt-1 block text-sm">{job.customer_name}</span></Link>;
}
