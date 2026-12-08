# Warren

Turborepo workspace with two Next.js apps and shared Supabase/database packages.

## Apps

- `apps/marketing` - public marketing site
- `apps/admin` - authenticated/admin surface

## Packages

- `packages/ui` - shared React UI primitives
- `packages/supabase` - Supabase browser, server, and proxy helpers
- `packages/db` - optional server-only Drizzle layer for complex SQL

## Getting Started

```bash
npm install
npm run dev
```

Run a single app:

```bash
npm run dev:marketing
npm run dev:admin
```

Copy the public Supabase settings from `.env.example` into `apps/marketing/.env.local`
and `apps/admin/.env.local`. Next.js loads environment files from each app's root.
`DATABASE_URL` is optional and is not needed for the contact flow.

## Contact Storage

The marketing contact modal writes to `public.contacts` through Supabase.
The remote-linked project is **WarrenWelding** (`kjzrpqpktsyghgabgjvj`) in
**studio-X-consulting**. The applied Supabase migration is:

```txt
supabase/migrations/20261102185211_contacts_foundation.sql
```

For a new checkout:

1. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
2. Link with `supabase link --project-ref kjzrpqpktsyghgabgjvj`. Check
   `supabase migration list --linked` before applying any new migrations.
3. Give admin users `app_metadata.role = "admin"` or `"staff"` so the admin app
   can read and update contact requests under RLS.

Public visitors can only insert contact requests. Reading and updating contacts
is limited to authenticated admin/staff users by policy.

The original Drizzle SQL in `packages/db/drizzle` is retained as historical
scaffolding; do not apply it separately to the configured project.

Verify access against the linked remote database without retaining test data:

```bash
supabase db query --linked --file supabase/tests/contacts_access.sql
supabase db advisors --linked --type security
```

On November 2, 2026, the migration was applied, remote access tests passed,
anonymous REST insertion succeeded, anonymous REST reading was denied, and
the database security advisor reported no warnings. Both local apps have
ignored environment files configured. The `warren-marketing` Vercel project has
both public Supabase variables configured for Production. Deployment
`3irSScMGGcqbS6Lmf7igWy7eYfNv` reached Ready, and a submission through
`https://warren-marketing.vercel.app/` displayed success and was verified in
the remote database. The temporary test contact was removed afterward.
Preview/Development Vercel variables and the admin deployment connection
remain unconfigured. Admin authentication is implemented locally; it has not
yet been published to Vercel.

## Scheduling foundation (November 3, 2026)

Open **Schedule & jobs** in the admin sidebar or `/schedule`.
Admins can create/edit customer and equipment jobs, move job progress by
dragging cards on the shop board (or the job editor). Job progress is New,
Scheduled, In progress, or Completed (the board's Completed lane shows only
jobs finished today, by `jobs.completed_at`); a job becomes Scheduled
when its first shop day/field visit is added and returns to New when its last
one is cancelled, and jobs with no scheduled visit are listed under "Not on the
calendar yet". The schedule has Day (one column per employee with their
job count against the limit), Week and Month views plus an employee filter.
"Schedule" on a New job (unscheduled list or shop board) books it onto one
employee's day; a shop-wide daily limit of jobs per employee (default 4,
editable on the schedule) applies, and when that day is full the admin picks
which jobs to take off it; those go back to New unless they have other visits
(`schedule_job` / `staff_day_jobs` in Postgres). The limit is only checked by
"Schedule", not the job page's full booking form. Admins can also add timed field visits or flexible shop-day
ranges, assign multiple staff and a lead, reschedule, cancel, and complete
individual bookings. The weekly calendar shows bookings and assigned crew.
Staff can read only their assigned jobs/bookings; only admins manage scheduling.

Times use `America/Chicago`. Nonexistent spring-forward times are rejected;
the repeated fall hour resolves to its earlier occurrence. Overlapping staff
assignments require explicit acknowledgement, including flexible shop-day
reservations. Adjacent timed visits do not overlap. Booking/crew changes are
transactional. A completed visit does not complete the overall job; remaining
scheduled bookings must be completed/cancelled before closing the job.

The scheduling migrations are applied to the linked remote project. The app
changes are local and not yet committed or deployed. Verification includes:

```bash
npm test -- --project admin
supabase db query --linked --file supabase/tests/scheduling_access.sql
```

Remote RLS/transaction tests, Central Time/DST tests, type checks, lint, builds,
and production-browser create/edit/reschedule/overlap/complete/cancel checks
passed. Disposable browser fixtures were removed. Performance advisors reported
no issues. The project-wide Auth advisor separately reports that
[leaked-password protection is disabled](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

Remaining scheduler work: dedicated day/My day views, reusable named crews,
drag-and-drop scheduling, staff field-status/notes updates, activity history,
notifications and verified delivery, phone-calendar subscriptions, time off,
and resource/bay capacity. Current job list is capped at 200 most recently
updated jobs; booking views have explicit initial limits. These limits and
the remaining features should be addressed before a full scheduling release.

### Auto-assign New jobs

**Auto-assign New jobs** (on the schedule's "Not on the calendar yet" list, or
`/schedule/auto-assign`) proposes a day, employee and time for every New job
over a chosen look-ahead (weekdays only), optionally for one employee. It is a
built-in algorithm in `apps/admin/src/lib/auto-assign.ts`, not a language model:

- Urgent jobs first, then oldest. Field jobs within 15 miles of each other form
  an area group that is kept on one employee's day where possible, including
  next to field work already booked that day.
- A job waits for a later day only if that saves more than ~12 miles of driving
  per day of delay. The daily jobs-per-employee limit is respected.
- Field visits get the first free 2-hour slot from 8:00 AM (back to back, no
  route order; use the Route planner for that). Jobs set to "In the shop" become
  all-day shop work.
- Addresses are geocoded with the route planner's Google key (approximate
  matches are fine for grouping) and cached on the job (`geo_lat`, `geo_lng`,
  `geo_location`); an edited address is looked up again.

Nothing is booked until the admin reviews the list, edits any employee, day,
type or time, unticks jobs to leave them New, and clicks Apply. Applying goes
through `schedule_job`, so the limit and overlap checks still run. Afterwards
everything is editable with the Schedule pop-up, the day-full swap, or the job
page. Jobs now have a **Where's the work?** field (`work_site`: customer
location or shop); website orders set it from the customer's choice.

### Website service and repair orders

The marketing site's request pop-up has two tabs. **Service or repair order**
asks for name, email, phone, service, equipment, address, shop drop-off vs.
on-site, and what needs doing, and creates a **New** job (marked "Website"
in the admin portal) that appears live on the shop board and the "Not on the
calendar yet" list. **Question or quote** still saves to inquiries
(`public.contacts`). Visitors have no table access; the site calls
`submit_service_request` (security definer), which validates every field and
limits requests to 3 per email and 30 overall per hour. The Supabase advisor
flags that function as callable without sign-in; that is intentional.
No confirmation email is sent yet (phase 4).

### To review with Jemos Warren

- **Visit outcome choices.** A field visit's "Visit outcome" menu on the job page
  currently offers only *Visit completed* and *Cancel visit* (after a required
  "-- Select outcome --"). Confirm with Jemos whether the crew needs more
  outcomes, e.g. *Needs return trip*, *Customer not home*, *Waiting on parts*,
  or *Rescheduled*, and whether finishing the last visit should move the job
  to *Completed* automatically. Code: `BookingStatusForm` in
  `apps/admin/src/app/(portal)/schedule/forms.tsx` and `finishBooking` in
  `schedule/actions.ts`.

## Admin authentication

The admin app uses email/password sign-in, server-verified Supabase users,
session refresh in `src/proxy.ts`, and staff checks before reading contacts.
Only `app_metadata.role` values `admin` and `staff` grant portal access.
User-editable metadata cannot grant access. Public registration is disabled
in the linked project. Do not re-enable it for staff onboarding.

`derick@bodarksystems.com` is the initial admin account. No invitation email
has been sent. The private initial setup link is stored in an ignored local
file, `apps/admin/.env.admin-setup.local`. Treat setup links like passwords.
They expire and are single-use. Never commit them.

Run the built portal on its expected port:

```bash
npm run build --workspace=@warren/admin
npm run start --workspace=@warren/admin -- --port 3001
```

For this Windows machine's certificate chain, set `NODE_USE_SYSTEM_CA=1`
in the terminal before building/running or provisioning accounts. Keep TLS
verification enabled.

### Add staff or issue a replacement password-setup link

Admins can use **Staff & access** in the dashboard sidebar (`/staff`). Enter
first name, last name, and email, optionally add phone and job title, choose
Staff or Admin, and click **Add staff**. Copy the private
setup link and share it directly with that person. Existing accounts have
**Save role** and **New setup link** controls. Your own role cannot be changed
from this screen. Staff users cannot view this page or execute its actions.
**Edit staff details** updates first/last name, phone, and job title for
existing accounts, including your own. Sign-in email remains read-only in
the profile editor. Profile details live in user metadata; access roles remain
separate in app metadata. Phone validation, persisted profile edits, clearing
optional phone, and unchanged role permissions were verified with a disposable
account on November 2, 2026.

This screen requires `SUPABASE_SECRET_KEY` in **the admin app only**. It is
configured in the ignored local admin environment file. Add it separately to
the admin Vercel project before deploying. Never prefix it with `NEXT_PUBLIC_`
or put it in the marketing project's settings. The privileged client is
server-only and is called only after verifying the current user's Admin role.
No email is automatically sent. New accounts receive a one-time recovery
link for setting their initial password; duplicate creation does not replace
an existing account or its role.

The command-line alternative remains available:

From a trusted operator terminal with `SUPABASE_ACCESS_TOKEN` available:

```bash
node scripts/provision-staff.mjs person@example.com staff http://localhost:3001
```

After the admin site is deployed, replace localhost with its exact HTTPS
origin. Share the printed one-time link privately with the named recipient.
The script sends no email and retrieves its credential through the operator's
Management API access rather than reading the app's secret.
It defaults to the `staff` role. Use `admin` explicitly for administrators.
It refuses to change the role of an existing account. For an existing account
with the matching role, it generates a replacement recovery link.

Remove staff access through Supabase Authentication's **app metadata** role,
then revoke that user's sessions. Existing database JWT claims may retain the
old role until token expiry; the portal itself checks the current user on each
request. Do not use user metadata for permissions.

### Verification on November 2, 2026

Type checks, lint, and production builds passed. Browser checks against the
production admin build and remote Supabase verified anonymous redirects,
invalid-password errors, denial of nonstaff users (including forged admin user
metadata), staff/admin login, session persistence, sign-out, password setup,
password confirmation validation, single-use links, and current-role revocation.
Temporary test accounts were removed afterward. These are local production
build checks, not a claim that the admin app is deployed.

Staff-management verification also passed: browser-created Staff account,
duplicate rejection, Admin/Staff role changes, setup-link copying and replacement,
remote role persistence, staff/anonymous management-page denial, and hidden
management navigation for staff. The disposable test account was removed.

The private portal uses a shared grouped sidebar and account header across the dashboard, schedule, jobs, inquiries, staff, and password settings. This layout retains Warren branding and does not change the marketing site.

## Automated tests

Use Node 24.15+ (24.x) or Node 26+; `.nvmrc` and CI use 24.15.0. Install dependencies with `npm ci`.

- `npm test`: run all Vitest unit/component tests once.
- `npm run test:watch`: rerun affected tests while editing.
- `npm run test:coverage`: produce console, HTML (`coverage/index.html`) and LCOV reports.
- `npm test -- --project admin`: run one workspace; other project names are `marketing`, `ui`, `db`, and `supabase`.

Tests live beside source files as `*.test.ts` or `*.test.tsx`. Pure logic uses Node; component tests opt into jsdom with `// @vitest-environment jsdom`. React Testing Library handles rendering, user interactions and cleanup. Workspace TypeScript aliases are resolved by each project's configuration.

The previous scheduling-time and fleet-assignment scripts are now Vitest tests with their original assertions preserved. Additional tests cover assignment capacity/priority/conflicts, phone normalization and form validation, and the marketing return-to-top interaction. Tests do not require credentials or live services.

GitHub Actions runs coverage on pull requests and pushes to `main` and uploads the report. Coverage includes untested source files; no arbitrary threshold is enforced yet. Real sign-in, async Server Components and live database permissions still need separate integration/end-to-end checks; these unit tests do not replace them.
