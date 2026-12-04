-- Warren no longer uses "Ready for pickup". No jobs held that status when this was written;
-- any that do would move to Completed.
update public.jobs set status = 'completed' where status = 'ready_pickup';

alter table public.jobs drop constraint jobs_status_check;
alter table public.jobs add constraint jobs_status_check
  check (status in ('new', 'scheduled', 'in_progress', 'completed'));

-- When a job was completed, so the shop board can show today's finished work.
alter table public.jobs add column completed_at timestamptz;
update public.jobs set completed_at = updated_at where status = 'completed';
create index jobs_completed_at_idx on public.jobs (completed_at) where status = 'completed';

create function public.set_job_completed_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'completed' then
    if tg_op = 'INSERT' or old.status is distinct from 'completed' or new.completed_at is null then
      new.completed_at := now();
    end if;
  else
    new.completed_at := null;
  end if;
  return new;
end $$;
revoke execute on function public.set_job_completed_at() from public, anon, authenticated;

create trigger jobs_set_completed_at before insert or update of status on public.jobs
for each row execute function public.set_job_completed_at();
