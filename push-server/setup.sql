-- Run only in the chosen Supabase project. No existing app tables are changed.
begin;
create table if not exists public.lifeis_push_jobs (
  id text primary key,
  subscription jsonb not null,
  due_at timestamptz,
  delay_seconds integer not null check (delay_seconds in (0,60)),
  updated_at timestamptz not null default now()
);
alter table public.lifeis_push_jobs enable row level security;
revoke all on public.lifeis_push_jobs from public, anon, authenticated;
grant select,insert,update,delete on public.lifeis_push_jobs to service_role;

create or replace function public.lifeis_push_enqueue(p_id text,p_sub jsonb,p_delay integer)
returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
  if p_delay not in (0,60) or length(p_id)<>64 or octet_length(p_sub::text)>4096 then return false; end if;
  -- Serialize writes so the global queue cap cannot be bypassed by concurrency.
  perform pg_advisory_xact_lock(82944321);
  delete from public.lifeis_push_jobs where updated_at < now()-interval '1 day';
  if (select count(*) from public.lifeis_push_jobs)>=100 and not exists(select 1 from public.lifeis_push_jobs where id=p_id) then return false; end if;
  insert into public.lifeis_push_jobs(id,subscription,due_at,delay_seconds,updated_at)
  values(p_id,p_sub,now()+make_interval(secs=>p_delay),p_delay,now())
  on conflict(id) do update set subscription=excluded.subscription,due_at=excluded.due_at,delay_seconds=excluded.delay_seconds,updated_at=excluded.updated_at
  where public.lifeis_push_jobs.updated_at < now()-interval '3 seconds';
  get diagnostics n=row_count;
  return n=1;
end; $$;
create or replace function public.lifeis_push_cancel(p_id text)
returns boolean language sql security invoker set search_path='' as $$
  update public.lifeis_push_jobs set due_at=null where id=p_id returning true;
$$;
-- Atomic claim, at-most-once delivery for this experiment. Expired jobs are dropped.
create or replace function public.lifeis_push_claim()
returns table(subscription jsonb,delay_seconds integer)
language sql security invoker set search_path='' as $$
  with picked as (
    select j.id,j.due_at from public.lifeis_push_jobs j
    where j.due_at<=now() order by j.due_at limit 10 for update skip locked
  ), claimed as (
    update public.lifeis_push_jobs j set due_at=null from picked p
    where j.id=p.id returning j.subscription,j.delay_seconds,p.due_at
  )
  select c.subscription,c.delay_seconds from claimed c where c.due_at>=now()-interval '5 minutes';
$$;
revoke execute on function public.lifeis_push_enqueue(text,jsonb,integer) from public,anon,authenticated;
revoke execute on function public.lifeis_push_cancel(text) from public,anon,authenticated;
revoke execute on function public.lifeis_push_claim() from public,anon,authenticated;
grant execute on function public.lifeis_push_enqueue(text,jsonb,integer) to service_role;
grant execute on function public.lifeis_push_cancel(text) to service_role;
grant execute on function public.lifeis_push_claim() to service_role;
commit;
