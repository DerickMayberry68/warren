import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { schedulingCrew } from "@/lib/schedule-data";
import { centralToday, shiftDay } from "@/lib/scheduling";
import { AutoAssign } from "./auto-assign";

// The drive-time solver can take up to ~20 seconds for a month of weekdays.
export const maxDuration = 60;

export default async function AutoAssignPage() {
  await requireAdmin();
  const crew = await schedulingCrew();
  // Start on the next weekday after today.
  let start = shiftDay(centralToday(), 1);
  while ([0, 6].includes(new Date(`${start}T12:00:00Z`).getUTCDay())) start = shiftDay(start, 1);
  return <section className="min-w-0"><div className="mx-auto max-w-[1300px]">
    <Link href="/schedule" className="text-sm underline underline-offset-4">Back to schedule</Link>
    <h1 className="mt-6 text-3xl font-semibold">Auto-assign New jobs</h1>
    <p className="mt-3 max-w-3xl text-sm text-muted">Proposes a day, employee and time for every New job. Urgent jobs go first, then the oldest. Field jobs are planned with real drive times: each employee&apos;s day starts and ends at the shop (8:00 AM–6:00 PM), new visits are routed around the ones already booked, and a second employee is used only when the work doesn&apos;t fit or it saves enough driving. Shop drop-offs fill open capacity as all-day shop work. Nothing is booked until you review the list and click Apply, and everything stays editable afterward.</p>
    <AutoAssign crew={crew} defaultStart={start} />
  </div></section>;
}
