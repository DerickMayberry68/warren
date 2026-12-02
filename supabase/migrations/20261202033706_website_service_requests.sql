-- Service / repair orders submitted from the public website become New jobs.
-- Visitors never get table access: they call submit_service_request, which validates
-- the request, applies simple flood limits, and inserts the job.

alter table public.jobs
  add column source text not null default 'staff' check (source in ('staff', 'website'));

create index jobs_website_recent_idx on public.jobs (created_at) where source = 'website';

create or replace function public.submit_service_request(
  p_name text,
  p_email text,
  p_phone text,
  p_service text,
  p_equipment text,
  p_address text,
  p_where text,
  p_details text
) returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_email text := lower(trim(coalesce(p_email, '')));
  v_phone text := trim(coalesce(p_phone, ''));
  v_service text := trim(coalesce(p_service, ''));
  v_equipment text := trim(coalesce(p_equipment, ''));
  v_address text := trim(coalesce(p_address, ''));
  v_details text := trim(coalesce(p_details, ''));
  v_where text;
  v_number bigint;
begin
  if char_length(v_name) not between 1 and 160 then raise exception 'Please enter your name.'; end if;
  if char_length(v_email) > 254 or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Please enter a valid email address.'; end if;
  if v_phone !~ '^\(\d{3}\) \d{3}-\d{4}$' then raise exception 'Please enter a 10-digit phone number.'; end if;
  if char_length(v_service) not between 1 and 80 then raise exception 'Please choose a service.'; end if;
  if char_length(v_equipment) not between 1 and 500 then raise exception 'Please describe the equipment.'; end if;
  if char_length(v_address) not between 1 and 500 then raise exception 'Please enter your address.'; end if;
  if char_length(v_details) not between 1 and 4000 then raise exception 'Please describe what needs to be done.'; end if;
  v_where := case p_where when 'shop' then 'Customer will bring it to the shop.'
                          when 'field' then 'Customer asked for service at their location.'
                          else null end;
  if v_where is null then raise exception 'Please choose where the work should happen.'; end if;

  -- Flood limits: 3 requests per email per hour, 30 website requests per hour overall.
  if (select count(*) from public.jobs
      where source = 'website' and created_at > now() - interval '1 hour' and customer_email = v_email) >= 3
     or (select count(*) from public.jobs
      where source = 'website' and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Too many requests right now. Please call the shop at (870) 423-2037.';
  end if;

  insert into public.jobs (title, customer_name, customer_email, customer_phone, equipment, location, instructions, status, priority, source)
  values (left(v_service || ': ' || v_equipment, 160), v_name, v_email, v_phone, v_equipment, v_address,
          v_details || E'\n\n' || v_where, 'new', 'normal', 'website')
  returning job_number into v_number;
  return v_number;
end;
$$;

revoke all on function public.submit_service_request(text, text, text, text, text, text, text, text) from public;
grant execute on function public.submit_service_request(text, text, text, text, text, text, text, text) to anon, authenticated;
