-- Bind each existing endpoint to its subscription keys and cap sends per UTC day.
alter table public.lifeis_push_plans add column if not exists send_day date, add column if not exists send_count integer not null default 0;
create or replace function public.lifeis_push_replace_plan(p_id text,p_sub jsonb,p_revision bigint,p_jobs jsonb)
returns boolean language plpgsql security invoker set search_path='' as $$
declare old public.lifeis_push_plans%rowtype;
begin
  if length(p_id)<>64 or octet_length(p_sub::text)>4096 or jsonb_typeof(p_jobs)<>'array' or jsonb_array_length(p_jobs)>16 or octet_length(p_jobs::text)>4096 then return false; end if;
  perform pg_advisory_xact_lock(82944322);
  delete from public.lifeis_push_plans where updated_at < now()-interval '7 days';
  select * into old from public.lifeis_push_plans where id=p_id for update;
  if found and old.subscription is distinct from p_sub then return false; end if;
  if found and p_revision<=old.revision then return true; end if;
  if not found and (select count(*) from public.lifeis_push_plans)>=100 then return false; end if;
  if found and old.updated_at>now()-interval '1 second' and jsonb_array_length(p_jobs)>0 then return false; end if;
  insert into public.lifeis_push_plans(id,subscription,revision,jobs)
  values(p_id,p_sub,p_revision,p_jobs)
  on conflict(id) do update set subscription=excluded.subscription,revision=excluded.revision,jobs=excluded.jobs,updated_at=now();
  return true;
end; $$;

create or replace function public.lifeis_push_claim_plans()
returns table(subscription jsonb,kind text,tag text)
language plpgsql security invoker set search_path='' as $$
declare plan public.lifeis_push_plans%rowtype; j jsonb; pending jsonb; history jsonb; now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000); n integer:=0; bucket date:=(now() at time zone 'UTC')::date; sent_today integer;
begin
  for plan in select p.* from public.lifeis_push_plans p
    where exists(select 1 from jsonb_array_elements(p.jobs) e where (e->>'due')::bigint<=now_ms)
    order by p.updated_at limit 5 for update skip locked
  loop
    pending:='[]';history:=plan.sent;sent_today:=case when plan.send_day=bucket then plan.send_count else 0 end;
    for j in select value from jsonb_array_elements(plan.jobs)
    loop
      if history ? (j->>'key') then continue; end if;
      if (j->>'due')::bigint>now_ms or n>=10 then pending:=pending||jsonb_build_array(j);continue;end if;
      history:=history||jsonb_build_array(j->>'key');
      if (j->>'due')::bigint>=now_ms-3600000 and sent_today<20 then
        sent_today:=sent_today+1;
        subscription:=plan.subscription;kind:=j->>'kind';tag:=j->>'key';n:=n+1;return next;
      end if;
    end loop;
    select coalesce(jsonb_agg(x.value order by x.ord),'[]'::jsonb) into history from jsonb_array_elements(history) with ordinality x(value,ord) where x.ord>greatest(0,jsonb_array_length(history)-256);
    update public.lifeis_push_plans p set jobs=pending,sent=history,send_day=bucket,send_count=sent_today where p.id=plan.id;
  end loop;
end; $$;
revoke execute on function public.lifeis_push_replace_plan(text,jsonb,bigint,jsonb) from public,anon,authenticated;
revoke execute on function public.lifeis_push_claim_plans() from public,anon,authenticated;
grant execute on function public.lifeis_push_replace_plan(text,jsonb,bigint,jsonb) to service_role;
grant execute on function public.lifeis_push_claim_plans() to service_role;
