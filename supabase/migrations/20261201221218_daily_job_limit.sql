-- Jemos demo feedback phase 2: a shop-wide limit on jobs per employee per day,
-- and scheduling a job onto a day + employee with the option to bump other jobs.

create table public.scheduling_settings (
  id boolean primary key default true check (id),
  daily_job_limit integer not null default 4 check (daily_job_limit between 1 and 50),
  updated_at timestamptz not null default now()
);
insert into public.scheduling_settings default values;
alter table public.scheduling_settings enable row level security;

create policy staff_read_settings on public.scheduling_settings for select to authenticated
  using ((select auth.jwt())->'app_metadata'->>'role' in ('admin', 'staff'));
create policy admins_update_settings on public.scheduling_settings for update to authenticated
  using ((select auth.jwt())->'app_metadata'->>'role' = 'admin')
  with check ((select auth.jwt())->'app_metadata'->>'role' = 'admin');

-- Scheduled bookings that put work on an employee's Central Time day.
create function public.staff_day_jobs(p_staff uuid, p_day date)
returns table (booking_id uuid, job_id uuid, job_number integer, title text, customer_name text, kind text, start_at timestamptz, end_at timestamptz)
language sql stable set search_path = ''
as $$
  select b.id, j.id, j.job_number, j.title, j.customer_name, b.kind, b.start_at, b.end_at
  from public.bookings b
  join public.booking_assignments a on a.booking_id = b.id and a.staff_id = p_staff
  join public.jobs j on j.id = b.job_id
  where b.status = 'scheduled'
    and case when b.kind = 'field'
      then (b.start_at at time zone 'America/Chicago')::date <= p_day and ((b.end_at - interval '1 second') at time zone 'America/Chicago')::date >= p_day
      else b.start_day <= p_day and b.end_day >= p_day end
  order by b.start_at nulls first, j.job_number;
$$;

-- Schedules one job for one employee on one day. Bookings in p_replace (that employee's work on
-- that day) are cancelled first; their jobs go back to New when no scheduled visits remain.
-- Raises 'Day full: ...' when the employee already has the daily limit of other jobs that day.
create function public.schedule_job(
  p_job uuid, p_kind text, p_start timestamptz, p_end timestamptz, p_day date, p_staff uuid,
  p_location text, p_instructions text, p_override boolean default false, p_replace uuid[] default '{}'
) returns uuid
language plpgsql set search_path = ''
as $$
declare v_day date; v_limit integer; v_count integer; v_replaced uuid[]; v_id uuid;
begin
  if coalesce((select auth.jwt())->'app_metadata'->>'role', '') <> 'admin' then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if not exists (select 1 from public.jobs where id = p_job and status <> 'completed') then
    raise exception 'This job is completed or no longer exists. Reload and try again.';
  end if;
  v_day := case when p_kind = 'field' then (p_start at time zone 'America/Chicago')::date else p_day end;
  if v_day is null then raise exception 'Enter a valid booking date range'; end if;
  -- Same lock as save_booking, so capacity checks and saves don't interleave.
  perform pg_advisory_xact_lock(78349312);

  if cardinality(p_replace) > 0 then
    with valid as (
      select d.booking_id, d.job_id from public.staff_day_jobs(p_staff, v_day) d
      where d.booking_id = any(p_replace) and d.job_id <> p_job
    ), cancelled as (
      update public.bookings b set status = 'cancelled', updated_at = now()
      from valid where b.id = valid.booking_id returning valid.job_id
    )
    select array_agg(distinct job_id), count(*) into v_replaced, v_count from cancelled;
    if v_count <> (select count(distinct x) from unnest(p_replace) x) then
      raise exception 'The day changed while you were choosing. Reload and try again.';
    end if;
    update public.jobs j set status = 'new', updated_at = now()
    where j.id = any(v_replaced) and j.status = 'scheduled'
      and not exists (select 1 from public.bookings b where b.job_id = j.id and b.status = 'scheduled');
  end if;

  select daily_job_limit into v_limit from public.scheduling_settings;
  select count(distinct d.job_id) into v_count from public.staff_day_jobs(p_staff, v_day) d where d.job_id <> p_job;
  if v_count >= coalesce(v_limit, 4) then
    raise exception 'Day full: % of % jobs already scheduled', v_count, coalesce(v_limit, 4);
  end if;

  v_id := public.save_booking(null, p_job, p_kind, p_start, p_end, p_day, p_day, array[p_staff], p_staff, p_location, p_instructions, p_override);
  return v_id;
end $$;

revoke execute on function public.staff_day_jobs(uuid, date) from public, anon;
revoke execute on function public.schedule_job(uuid, text, timestamptz, timestamptz, date, uuid, text, text, boolean, uuid[]) from public, anon;
grant execute on function public.staff_day_jobs(uuid, date) to authenticated;
grant execute on function public.schedule_job(uuid, text, timestamptz, timestamptz, date, uuid, text, text, boolean, uuid[]) to authenticated;

alter publication supabase_realtime add table public.scheduling_settings;
