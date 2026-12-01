-- Jemos demo feedback (2026-12-01): drop the "Ready to schedule" and "Waiting" stages,
-- keep job status in step with bookings, and store phone numbers in one format.

update public.jobs set status = 'new' where status = 'ready';
update public.jobs set status = 'in_progress' where status = 'waiting';

-- "Scheduled" now means the job has at least one scheduled shop day or field visit.
update public.jobs j set status = 'new'
where j.status = 'scheduled'
  and not exists (select 1 from public.bookings b where b.job_id = j.id and b.status = 'scheduled');

alter table public.jobs drop constraint jobs_status_check;
alter table public.jobs add constraint jobs_status_check
  check (status in ('new', 'scheduled', 'in_progress', 'ready_pickup', 'completed'));

-- US numbers as (870) 423-2037. Anything that isn't 10 digits (or 1 + 10) is left as typed.
update public.jobs
set customer_phone = regexp_replace(right(regexp_replace(customer_phone, '\D', '', 'g'), 10), '^(\d{3})(\d{3})(\d{4})$', '(\1) \2-\3')
where regexp_replace(customer_phone, '\D', '', 'g') ~ '^1?\d{10}$';

-- The blocker and due_date columns are no longer shown or edited. They are kept for now
-- so no data is lost; drop them once the client confirms they are not needed.
