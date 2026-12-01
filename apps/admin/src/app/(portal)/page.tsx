import Link from "next/link";
import { buttonStyles } from "@warren/ui";
import { CalendarDays, ClipboardList, Mail, ArrowUpRight, CalendarPlus } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { ContactRequests } from "@/components/contact-requests";

export default async function DashboardPage() {
  const {supabase,user}=await requireStaff();
  const [contacts,jobs,unscheduled]=await Promise.all([
    supabase.from("contacts").select("id",{count:"exact",head:true}).eq("status","new"),
    supabase.from("jobs").select("id",{count:"exact",head:true}).neq("status","completed"),
    supabase.from("jobs").select("id",{count:"exact",head:true}).eq("status","new"),
  ]);
  const metrics=[
    {label:"New requests",value:contacts.error?"—":contacts.count??0,href:"/leads",action:"View requests",icon:Mail},
    {label:"Active jobs",value:jobs.error?"—":jobs.count??0,href:"/schedule?view=jobs",action:"View jobs",icon:ClipboardList},
    {label:"New jobs to schedule",value:unscheduled.error?"—":unscheduled.count??0,href:"/schedule",action:"Open schedule",icon:CalendarPlus},
  ];
  return <section>
    <div className="portal-page-heading"><div><h1>Workspace overview</h1><p>{user.app_metadata.role==="admin"?"Keep an eye on incoming requests, work in the shop, and the crew schedule.":"Your assigned work and the latest customer requests."}</p></div><Link href="/schedule" className={buttonStyles()}><CalendarDays size={17}/>Open schedule</Link></div>
    <div className="grid gap-5 md:grid-cols-3">{metrics.map(metric=><div key={metric.label} className="portal-panel p-5"><div className="flex items-start justify-between gap-3"><div><p className="text-sm text-muted">{metric.label}</p><p className="mt-3 text-3xl font-semibold">{metric.value}</p></div><span className="rounded-md bg-ember/10 p-3 text-accent"><metric.icon size={20}/></span></div><Link href={metric.href} className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-accent">{metric.action}<ArrowUpRight size={14}/></Link></div>)}</div>
    <div className="mt-9 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Recent contact requests</h2><Link href="/leads" className="text-sm text-accent underline underline-offset-4">View all requests</Link></div>
    <div className="mt-4"><ContactRequests limit={5}/></div>
    {(jobs.error||unscheduled.error||contacts.error)&&<p role="alert" className="mt-4 text-sm text-accent">Some overview counts could not be loaded. Open the relevant section or reload to try again.</p>}
  </section>;
}
