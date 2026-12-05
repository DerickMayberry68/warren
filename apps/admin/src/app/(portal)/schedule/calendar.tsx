import Link from "next/link";
import { bookingDays, bookingLabel, centralToday, shiftDay, type Booking, type CrewMember } from "@/lib/scheduling";

export type CalendarBooking = Booking & { jobs: { title: string; job_number: number; priority: string; customer_name: string } | null };
export type CalendarProps = { bookings: CalendarBooking[]; crewFor: (bookingId: string) => CrewMember[]; isAdmin: boolean; href: (view: string, day: string) => string };

const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });
const short = fmt({ weekday: "short", month: "short", day: "numeric" });
const long = fmt({ weekday: "long", month: "long", day: "numeric", year: "numeric" });
const noon = (day: string) => new Date(`${day}T12:00:00Z`);
export const shortDay = (day: string) => short.format(noon(day));
export const longDay = (day: string) => long.format(noon(day));
export const monthTitle = (day: string) => fmt({ month: "long", year: "numeric" }).format(noon(day));

export function onDay(bookings: CalendarBooking[], day: string) {
  return bookings.filter(booking => { const [first, last] = bookingDays(booking); return first <= day && last >= day; })
    .sort((a, b) => (a.kind === "shop" ? "" : a.start_at ?? "").localeCompare(b.kind === "shop" ? "" : b.start_at ?? ""));
}

function BookingCard({ booking, crew, isAdmin, compact = false }: { booking: CalendarBooking; crew: CrewMember[]; isAdmin: boolean; compact?: boolean }) {
  return <Link href={`/schedule/jobs/${booking.job_id}`} className={`block rounded-md border-l-4 bg-sand p-3 text-sm focus-visible:outline-2 ${booking.jobs?.priority === "urgent" ? "border-urgent" : "border-booking"}`}>
    <span className="text-xs text-muted">#{booking.jobs?.job_number} · {booking.status === "completed" ? "Visit done" : booking.kind === "shop" ? "Shop" : "Field"}</span>
    <strong className="mt-1 block break-words">{booking.jobs?.title ?? "Job"}{booking.jobs?.customer_name && <span className="font-normal"> · {booking.jobs.customer_name}</span>}</strong>
    <span className="mt-2 block text-xs leading-5">{bookingLabel(booking)}</span>
    {isAdmin && !compact && <span className="mt-2 block text-xs font-medium">{crew.map(person => person.name).join(", ") || "Assigned crew"}</span>}
    {booking.location && <span className="mt-2 block break-words text-xs">{booking.location}</span>}
  </Link>;
}

/** One day, with a column per employee so each person's load against the daily limit is visible. */
export function DayView({ day, people, limit, ...props }: CalendarProps & { day: string; people: CrewMember[]; limit: number }) {
  const items = onDay(props.bookings, day);
  if (!props.isAdmin) return <div className="mt-4 grid max-w-xl gap-3">{items.map(b => <BookingCard key={b.id} booking={b} crew={[]} isAdmin={false} />)}{!items.length && <p className="text-sm text-muted">No work scheduled.</p>}</div>;
  return <div className="mt-4 overflow-x-auto pb-3"><div className="grid auto-cols-[minmax(240px,1fr)] grid-flow-col gap-3">
    {people.map(person => {
      const mine = items.filter(b => props.crewFor(b.id).some(p => p.id === person.id));
      const jobs = new Set(mine.filter(b => b.status === "scheduled").map(b => b.job_id)).size;
      return <section key={person.id} aria-label={person.name} className="min-h-48 rounded-lg border border-line/15 bg-paper p-3">
        <h3 className="flex items-baseline justify-between gap-2 border-b border-line/15 pb-3 text-sm font-semibold">{person.name}
          <span className={`text-xs ${jobs >= limit ? "font-semibold text-danger" : "font-normal text-muted"}`}>{jobs} / {limit} jobs{jobs >= limit ? " · Full" : ""}</span></h3>
        <div className="mt-3 grid gap-3">{mine.map(b => <BookingCard key={b.id} booking={b} crew={props.crewFor(b.id)} isAdmin compact />)}{!mine.length && <p className="py-4 text-sm text-muted">Nothing scheduled</p>}</div>
      </section>;
    })}
  </div></div>;
}

export function WeekView({ monday, ...props }: CalendarProps & { monday: string }) {
  const today = centralToday();
  return <div className="mt-4 overflow-x-auto pb-3"><div className="grid min-w-[1050px] grid-cols-7 gap-3">{Array.from({ length: 7 }, (_, i) => shiftDay(monday, i)).map(day => {
    const items = onDay(props.bookings, day);
    return <section key={day} className={`min-h-48 rounded-lg border bg-paper p-3 ${day === today ? "border-accent" : "border-line/15"}`} aria-label={day}>
      <h3 className="border-b border-line/15 pb-3 text-sm font-semibold"><Link href={props.href("day", day)} className="hover:underline">{shortDay(day)}{day === today ? " · Today" : ""}</Link></h3>
      <div className="mt-3 grid gap-3">{items.map(b => <BookingCard key={b.id} booking={b} crew={props.crewFor(b.id)} isAdmin={props.isAdmin} />)}{!items.length && <p className="py-4 text-sm text-muted">Nothing scheduled</p>}</div>
    </section>;
  })}</div></div>;
}

/** Month grid: a few jobs per day with a count of the rest; each day links to its Day view. */
export function MonthView({ month, gridStart, weeks, ...props }: CalendarProps & { month: string; gridStart: string; weeks: number }) {
  const today = centralToday();
  return <div className="mt-4 overflow-x-auto pb-3"><div className="grid min-w-[840px] grid-cols-7 gap-2">
    {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(name => <div key={name} className="px-2 text-xs font-semibold uppercase tracking-wide text-muted">{name}</div>)}
    {Array.from({ length: weeks * 7 }, (_, i) => shiftDay(gridStart, i)).map(day => {
      const items = onDay(props.bookings, day);
      const inMonth = day.slice(0, 7) === month;
      return <Link key={day} href={props.href("day", day)} aria-label={`${longDay(day)}: ${items.length} booking${items.length === 1 ? "" : "s"}`}
        className={`block min-h-28 rounded-md border p-2 text-xs focus-visible:outline-2 ${day === today ? "border-accent" : "border-line/15"} ${inMonth ? "bg-paper" : "bg-line/5 text-muted"}`}>
        <span className="font-semibold">{Number(day.slice(8))}</span>
        <span className="mt-1 grid gap-1">{items.slice(0, 3).map(b => <span key={b.id} className={`truncate rounded border-l-2 bg-sand px-1.5 py-0.5 ${b.jobs?.priority === "urgent" ? "border-urgent" : "border-booking"}`}>#{b.jobs?.job_number} {b.jobs?.title}{b.jobs?.customer_name ? ` · ${b.jobs.customer_name}` : ""}</span>)}
          {items.length > 3 && <span className="text-muted">+{items.length - 3} more</span>}</span>
      </Link>;
    })}
  </div></div>;
}
