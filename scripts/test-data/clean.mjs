// Removes everything seed.mjs created: jobs whose customer email ends in @TEST_DOMAIN (their visits,
// shop days and crew assignments go with them) and employees whose email ends in @TEST_DOMAIN.
// Real data is never matched: TEST_DOMAIN is a reserved ".invalid" domain no real person can have.
//
// Usage (from the repo root): node scripts/test-data/clean.mjs          (dry run: shows counts)
//                             node scripts/test-data/clean.mjs --yes    (deletes)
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

const isTest = email => typeof email === "string" && email.toLowerCase().endsWith(`@${TEST_DOMAIN}`);

const { data: list, error } = await db.auth.admin.listUsers({ perPage: 200 });
if (error) throw error;
const staff = list.users.filter(user => isTest(user.email));
const { count: jobs } = await db.from("jobs").select("id", { count: "exact", head: true }).ilike("customer_email", `%@${TEST_DOMAIN}`);
// Real jobs that someone assigned to a test employee would block deleting that employee.
const { count: realVisits } = staff.length
  ? await db.from("bookings").select("id, jobs!inner(customer_email)", { count: "exact", head: true }).in("lead_id", staff.map(u => u.id)).not("jobs.customer_email", "ilike", `%@${TEST_DOMAIN}`)
  : { count: 0 };

console.log(`test jobs: ${jobs}, test employees: ${staff.length} (${staff.map(u => u.email).join(", ") || "none"})`);
if (realVisits) console.log(`WARNING: ${realVisits} real visit(s) are led by a test employee. Reassign them first; those employees will be kept.`);
if (!process.argv.includes("--yes")) { console.log("Dry run. Add --yes to delete."); process.exit(0); }

const { error: jobError } = await db.from("jobs").delete().ilike("customer_email", `%@${TEST_DOMAIN}`);
if (jobError) throw jobError;
let removed = 0;
for (const user of staff) {
  const { error: userError } = await db.auth.admin.deleteUser(user.id);
  if (userError) console.log(`kept ${user.email}: ${userError.message}`); else removed++;
}
const { count: left } = await db.from("jobs").select("id", { count: "exact", head: true }).ilike("customer_email", `%@${TEST_DOMAIN}`);
console.log(`deleted ${jobs - (left ?? 0)} test jobs and ${removed} test employees.`);
