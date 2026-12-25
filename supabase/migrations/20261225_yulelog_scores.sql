-- A private run ID is issued at the lodge door. Only published initials and
-- points are readable. Unfinished runs expire after a day.
create table public.yulelog_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null default now(),
  posted_at timestamptz,
  initials text check (initials ~ '^[A-Z0-9]{3}$'),
  points integer check (points between 10000 and 39500)
);
alter table public.yulelog_runs enable row level security;
revoke all on public.yulelog_runs from public, anon, authenticated;
create index yulelog_top_scores on public.yulelog_runs (points desc, posted_at, id)
  where posted_at is not null;
create index yulelog_pending on public.yulelog_runs (started_at) where posted_at is null;

create function public.yulelog_start() returns uuid
language plpgsql security definer set search_path = '' as $$
declare ticket uuid;
begin
  delete from public.yulelog_runs where posted_at is null and started_at < now() - interval '1 day';
  insert into public.yulelog_runs default values returning id into ticket;
  return ticket;
end;
$$;

create function public.yulelog_top() returns table (initials text, points integer)
language sql stable security definer set search_path = '' as $$
  select r.initials, r.points from public.yulelog_runs r where r.posted_at is not null
    order by r.points desc, r.posted_at, r.id limit 10;
$$;

create function public.yulelog_post(ticket uuid, tag text, guards integer, raiders integer,
  hits integer, boss_tenths integer) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  run public.yulelog_runs;
  total integer;
begin
  if (tag ~ '^[A-Z0-9]{3}$' and guards between 0 and 60 and raiders between 0 and 64
      and hits >= 0 and boss_tenths >= 140) is not true then
    raise exception 'Invalid result' using errcode = '22023';
  end if;
  select * into run from public.yulelog_runs where id = ticket for update;
  if not found or run.started_at > now() - interval '60 seconds'
      or run.started_at < now() - interval '1 day'
      or boss_tenths > extract(epoch from now() - run.started_at) * 10 then
    raise exception 'Invalid or expired run' using errcode = '22023';
  end if;
  -- Mirror solstice-score.ts. Never accept a client-provided point total.
  total := 10000 + 100 * guards + 250 * raiders
    + 100 * greatest(0, 30 - hits) + 10 * greatest(0, 450 - boss_tenths);
  if run.posted_at is null then
    update public.yulelog_runs set initials = tag, points = total, posted_at = now()
      where id = ticket returning * into run;
  elsif run.initials <> tag or run.points <> total then
    raise exception 'Score already posted' using errcode = '23505';
  end if;
  return 1 + (select count(*) from public.yulelog_runs r
    where r.posted_at is not null and (r.points > total
      or (r.points = total and (r.posted_at, r.id) < (run.posted_at, run.id))));
end;
$$;

revoke all on function public.yulelog_start(), public.yulelog_top(),
  public.yulelog_post(uuid, text, integer, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.yulelog_start(), public.yulelog_top(),
  public.yulelog_post(uuid, text, integer, integer, integer, integer) to anon;
