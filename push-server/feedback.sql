create table public.lifeis_feedback(
  id uuid primary key,
  message text not null check(char_length(message) between 1 and 2000),
  created_at timestamptz not null default now()
);
create table public.lifeis_feedback_rate(
  bucket text primary key,
  hits integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.lifeis_feedback enable row level security;
alter table public.lifeis_feedback_rate enable row level security;
revoke all on public.lifeis_feedback,public.lifeis_feedback_rate from public,anon,authenticated;
grant select,insert on public.lifeis_feedback to service_role;
grant select,insert,update,delete on public.lifeis_feedback_rate to service_role;
create function public.lifeis_submit_feedback(p_id uuid,p_message text,p_bucket text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
  if p_id is null or p_message is null or char_length(btrim(p_message)) not between 1 and 2000 or p_bucket is null or length(p_bucket)<>64 then return false;end if;
  perform pg_advisory_xact_lock(82944323);
  if exists(select 1 from public.lifeis_feedback where id=p_id) then
    return exists(select 1 from public.lifeis_feedback where id=p_id and message=btrim(p_message));
  end if;
  delete from public.lifeis_feedback_rate where created_at<now()-interval '2 days';
  if (select count(*) from public.lifeis_feedback where created_at>now()-interval '1 day')>=500 then return false;end if;
  insert into public.lifeis_feedback_rate(bucket,hits) values(p_bucket,1)
    on conflict(bucket) do update set hits=public.lifeis_feedback_rate.hits+1 where public.lifeis_feedback_rate.hits<30;
  if not found then return false;end if;
  insert into public.lifeis_feedback(id,message) values(p_id,btrim(p_message));
  return true;
end; $$;
revoke execute on function public.lifeis_submit_feedback(uuid,text,text) from public,anon,authenticated;
grant execute on function public.lifeis_submit_feedback(uuid,text,text) to service_role;
