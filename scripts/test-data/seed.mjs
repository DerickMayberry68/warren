// Seeds a month of realistic TEST jobs into the linked Supabase project so the schedule, shop board,
// route planner and Auto-assign can be tried with real volume.
//
// Everything created is tagged with the email domain TEST_DOMAIN (customers and employees), which can
// never belong to a real person, and `node scripts/test-data/clean.mjs --yes` removes exactly that.
//
// Usage (from the repo root): node scripts/test-data/seed.mjs
// Reads apps/admin/.env.local. Addresses are real places around Huntsville, Berryville, Eureka Springs
// and Harrison, found by reverse geocoding random points (about $0.005 each) and cached outside the repo
// in /tmp so a re-seed doesn't pay again. Map points are stored on the jobs so the app doesn't re-geocode.
import fs from "node:fs";
import { createRequire } from "node:module";

const TEST_DOMAIN = "warren-test.invalid";
const root = new URL("../../", import.meta.url);
const require = createRequire(new URL("apps/admin/package.json", root));
const { createClient } = require("@supabase/supabase-js");

const env = Object.fromEntries(fs.readFileSync(new URL("apps/admin/.env.local", root), "utf8").split("\n")
  .filter(line => /^[A-Z_]+=/.test(line))
  .map(line => { const i = line.indexOf("="); let v = line.slice(i + 1).trim(); if (/^(['"]).*\1$/.test(v)) v = v.slice(1, -1); return [line.slice(0, i), v]; }));
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

// Deterministic randomness so a re-seed produces the same month.
let seed = 20261205;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = list => list[Math.floor(rand() * list.length)];
const int = (min, max) => min + Math.floor(rand() * (max - min + 1));

const COUNTS = { completed: 40, inProgress: 20, scheduledField: 150, scheduledShop: 30, newField: 45, newShop: 15 };
const TOWNS = [
  ["Huntsville", 36.0862, -93.7413], ["Berryville", 36.3648, -93.568], ["Eureka Springs", 36.4012, -93.7379],
  ["Harrison", 36.2298, -93.1077], ["Kingston", 36.049, -93.516], ["Green Forest", 36.3353, -93.4357],
  ["Alpena", 36.2953, -93.2924], ["Hindsville", 36.1462, -93.8627],
];
const FIRST = ["James", "Mary", "Robert", "Linda", "Michael", "Barbara", "David", "Susan", "William", "Karen", "Richard", "Nancy", "Thomas", "Lisa", "Charles", "Betty", "Daniel", "Sandra", "Matthew", "Donna", "Gary", "Carol", "Larry", "Ruth", "Wayne", "Sharon", "Dale", "Brenda", "Randy", "Tammy"];
const LAST = ["Johnson", "Williams", "Brown", "Davis", "Miller", "Wilson", "Moore", "Taylor", "Anderson", "Thomas", "Jackson", "White", "Harris", "Martin", "Thompson", "Garcia", "Clark", "Lewis", "Walker", "Hall", "Allen", "Young", "King", "Wright", "Scott", "Green", "Baker", "Adams", "Nelson", "Carter"];
const WORK = [
  ["Generator service", "Generac 22kW home standby", "Annual service and battery check."],
  ["Generator repair", "Generac 14kW standby", "Unit won't start during weekly exercise."],
  ["Generator install check", "Generac 24kW standby", "Inspect transfer switch after storm outage."],
  ["Welding repair", "Livestock trailer hitch", "Cracked weld at the tongue."],
  ["Welding repair", "Steel cattle gate", "Hinge broke off; needs rewelding."],
  ["Fabrication", "Driveway gate frame", "Build and hang a 16 ft gate."],
  ["Equipment repair", "Hay spear on tractor loader", "Bent mount plate."],
  ["Equipment repair", "Hydraulic cylinder on log splitter", "Leaking seal and bent rod."],
  ["Fabrication", "Truck flatbed headache rack", "Custom rack with light mounts."],
  ["Welding repair", "Bush hog deck", "Cracks along the deck; patch and reinforce."],
];

const ct = (day, hhmm) => { // Central wall time to ISO (December/January: UTC-6).
  const [h, m] = hhmm.split(":").map(Number);
  const [y, mo, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, mo - 1, d, h + 6, m)).toISOString();
};
const addDays = (day, n) => { const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const weekday = day => ![0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay());
function weekdays(from, count, step = 1) { const out = []; for (let d = from; out.length < count; d = addDays(d, step)) if (weekday(d)) out.push(d); return out; }
const today = new Date(Date.now() - 6 * 3600 * 1000).toISOString().slice(0, 10); // Central date
const upcoming = weekdays(addDays(today, 1), 23); // the next 23 weekdays
const past = weekdays(addDays(today, -1), 22, -1); // the last 22 weekdays

async function addresses(needed) {
  const cacheFile = "/tmp/warren-test-addresses.json";
  const cache = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile, "utf8")) : [];
  const seen = new Set(cache.map(a => a.address));
  let lookups = 0;
  while (cache.length < needed && lookups < needed * 4) {
    const batch = await Promise.all(Array.from({ length: 8 }, async () => {
      const [town, lat, lng] = pick(TOWNS);
      const r = 0.06 * Math.sqrt(rand()), t = rand() * 2 * Math.PI; // within ~4 miles of town
      const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
      url.search = new URLSearchParams({ latlng: `${lat + r * Math.sin(t)},${lng + r * Math.cos(t) * 1.25}`, result_type: "street_address|premise", key: env.GOOGLE_MAPS_SERVER_KEY }).toString();
      lookups++;
      const data = await (await fetch(url)).json();
      const hit = data.results?.[0];
      if (!hit || !["ROOFTOP", "RANGE_INTERPOLATED"].includes(hit.geometry.location_type)) return null;
      const address = hit.formatted_address.replace(/, USA$/, "");
      if (!/, AR \d{5}$/.test(address)) return null;
      return { town, address, lat: hit.geometry.location.lat, lng: hit.geometry.location.lng };
    }));
    for (const a of batch) if (a && !seen.has(a.address)) { seen.add(a.address); cache.push(a); }
    fs.writeFileSync(cacheFile, JSON.stringify(cache));
    process.stdout.write(`\raddresses: ${cache.length}/${needed} (${lookups} lookups)`);
  }
  console.log();
  if (cache.length < needed) throw new Error(`Only found ${cache.length} addresses`);
  return cache;
}

async function main() {
  const { count: existing } = await db.from("jobs").select("id", { count: "exact", head: true }).ilike("customer_email", `%@${TEST_DOMAIN}`);
  if (existing) throw new Error(`${existing} test jobs already exist. Run clean.mjs --yes first.`);

  // Crew: the real admin(s) plus three test employees.
  const { data: list, error: listError } = await db.auth.admin.listUsers({ perPage: 200 });
  if (listError) throw listError;
  const admins = list.users.filter(u => u.app_metadata.role === "admin").map(u => u.id);
  const testStaff = [];
  for (const [i, [first, last]] of [["Alex", "Reed (test)"], ["Jordan", "Price (test)"], ["Casey", "Lane (test)"]].entries()) {
    const email = `test-crew-${i + 1}@${TEST_DOMAIN}`;
    const found = list.users.find(u => u.email === email);
    if (found) { testStaff.push(found.id); continue; }
    const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true, app_metadata: { role: "staff" }, user_metadata: { first_name: first, last_name: last, phone: `(870) 555-01${20 + i}`, job_title: "Test technician" } });
    if (error) throw error;
    testStaff.push(data.user.id);
  }
  // Test work goes only to the test employees, never onto real people's schedules.
  const crew = testStaff;
  console.log(`crew: ${testStaff.length} test staff (${admins.length} real admins left untouched)`);

  const fieldTotal = COUNTS.completed + COUNTS.inProgress + COUNTS.scheduledField + COUNTS.newField;
  const pool = await addresses(fieldTotal + 10);
  const byTown = Object.fromEntries(TOWNS.map(([t]) => [t, pool.filter(a => a.town === t)]));
  const used = new Set();
  const take = town => {
    const options = (byTown[town] ?? []).filter(a => !used.has(a.address));
    // Unused addresses first; once they run out (shop drop-offs), reuse any.
    const a = options.length ? pick(options) : (pool.find(x => !used.has(x.address)) ?? pick(pool));
    used.add(a.address); return a;
  };

  let n = 0;
  const job = (status, extra = {}) => {
    n++;
    const first = pick(FIRST), last = pick(LAST), [service, equipment, details] = pick(WORK);
    const website = rand() < 0.25;
    return {
      title: website ? `${service}: ${equipment}`.slice(0, 160) : service,
      customer_name: `${first} ${last}`,
      customer_email: `${first}.${last}.${n}@${TEST_DOMAIN}`.toLowerCase(),
      customer_phone: `(479) 555-01${String(n % 100).padStart(2, "0")}`,
      equipment, instructions: `TEST DATA (safe to delete). ${details}`,
      status, priority: rand() < 0.08 ? "urgent" : "normal", source: website ? "website" : "staff", work_site: "field",
      ...extra,
    };
  };
  const mapped = a => ({ location: a.address, geo_lat: a.lat, geo_lng: a.lng, geo_location: a.address });

  // Up to 4 jobs per test employee per day (the app's daily limit is 5), leaving room for Auto-assign.
  const load = new Map(); const slots = new Map(); const dayTown = new Map();
  const key = (s, d) => `${s}|${d}`;
  const SLOT_TIMES = ["08:00", "10:30", "13:00", "15:30"];
  const freeSlot = (s, d) => SLOT_TIMES.find(t => !(slots.get(key(s, d)) ?? []).includes(t));

  const jobs = [], plan = []; // plan[i] = bookings for jobs[i]
  const field = (status, days, bookingStatus) => {
    for (let tries = 0; tries < 500; tries++) {
      const s = pick(crew), d = pick(days), k = key(s, d);
      if ((load.get(k) ?? 0) >= 4) continue;
      const t = freeSlot(s, d); if (!t) continue;
      if (!dayTown.has(k)) dayTown.set(k, pick(TOWNS)[0]);
      const a = take(dayTown.get(k));
      load.set(k, (load.get(k) ?? 0) + 1); slots.set(k, [...(slots.get(k) ?? []), t]);
      const [h, m] = t.split(":").map(Number); const end = `${String(h + 2).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      jobs.push(job(status, mapped(a)));
      plan.push([{ kind: "field", start_at: ct(d, t), end_at: ct(d, end), location: a.address, lead_id: s, status: bookingStatus, staff: [s] }]);
      return;
    }
    throw new Error("Ran out of schedule capacity");
  };
  const shop = (status, firstDay, length, bookingStatus) => {
    const s = pick(crew), a = take(pick(TOWNS)[0]);
    let last = firstDay; for (let i = 1; i < length; i++) do last = addDays(last, 1); while (!weekday(last));
    for (let d = firstDay; d <= last; d = addDays(d, 1)) if (weekday(d)) load.set(key(s, d), (load.get(key(s, d)) ?? 0) + 1);
    jobs.push(job(status, { work_site: "shop", location: a.address }));
    plan.push([{ kind: "shop", start_day: firstDay, end_day: last, location: "Shop", lead_id: s, status: bookingStatus, staff: [s] }]);
  };

  for (let i = 0; i < COUNTS.completed; i++) field("completed", past, "completed");
  for (let i = 0; i < COUNTS.inProgress; i++) i < 12 ? shop("in_progress", past[int(0, 3)], int(3, 6), "scheduled") : field("in_progress", upcoming.slice(0, 3), "scheduled");
  for (let i = 0; i < COUNTS.scheduledField; i++) field("scheduled", upcoming, "scheduled");
  for (let i = 0; i < COUNTS.scheduledShop; i++) shop("scheduled", pick(upcoming.slice(0, 20)), int(1, 3), "scheduled");
  for (let i = 0; i < COUNTS.newField; i++) { jobs.push(job("new", mapped(take(pick(TOWNS)[0])))); plan.push([]); }
  for (let i = 0; i < COUNTS.newShop; i++) { jobs.push(job("new", { work_site: "shop", location: take(pick(TOWNS)[0]).address })); plan.push([]); }
  // Stagger creation dates so "oldest first" means something.
  jobs.forEach((j, i) => { j.created_at = new Date(Date.now() - int(1, 40) * 86400000 - i * 60000).toISOString(); });

  // Match rows back by unique keys rather than trusting the order the API returns them in.
  const { data: inserted, error } = await db.from("jobs").insert(jobs).select("id,customer_email");
  if (error) throw error;
  const jobId = new Map(inserted.map(row => [row.customer_email, row.id]));
  const bookings = plan.flatMap((list, i) => list.map(({ staff, ...b }) => ({ ...b, job_id: jobId.get(jobs[i].customer_email), _staff: staff })));
  const { data: savedBookings, error: bookingError } = await db.from("bookings").insert(bookings.map(({ _staff, ...b }) => b)).select("id,job_id");
  if (bookingError) throw bookingError;
  const staffFor = new Map(bookings.map(b => [b.job_id, b._staff])); // one booking per test job
  const { error: assignError } = await db.from("booking_assignments").insert(savedBookings.flatMap(b => staffFor.get(b.job_id).map(staff_id => ({ booking_id: b.id, staff_id }))));
  if (assignError) throw assignError;
  // Completed jobs: completed when their visit ended (the trigger stamped "now" on insert).
  for (const [i, list] of plan.entries()) if (jobs[i].status === "completed") {
    const { error: e } = await db.from("jobs").update({ completed_at: list[0].end_at }).eq("id", jobId.get(jobs[i].customer_email));
    if (e) throw e;
  }
  const summary = jobs.reduce((acc, j) => ({ ...acc, [j.status]: (acc[j.status] ?? 0) + 1 }), {});
  console.log(`inserted ${jobs.length} jobs`, summary, `${bookings.length} visits/shop bookings`);
}

main().catch(error => { console.error("SEED FAILED:", error.message ?? error); process.exit(1); });
