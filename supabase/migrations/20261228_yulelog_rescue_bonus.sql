-- Only verified replays earn the ground combat bonus. Keep the previous RPC
-- available to the previous deployment during rollout. Existing scores stay put.
create function public.yulelog_post_rescue(ticket uuid, tag text, guards integer, raiders integer,
  hits integer, boss_tenths integer, rescue_tenths integer, verifier text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  run public.yulelog_runs;
  total integer;
begin
  if not exists (select 1 from public.yulelog_verifiers
      where digest = sha256(convert_to(verifier, 'UTF8'))) then
    raise insufficient_privilege;
  end if;
  if (tag ~ '^[A-Z0-9]{3}$' and guards between 0 and 60 and raiders between 0 and 64
      and hits >= 0 and boss_tenths >= 140 and rescue_tenths >= 0) is not true then
    raise exception 'Invalid result' using errcode = '22023';
  end if;
  select * into run from public.yulelog_runs where id = ticket for update;
  if not found or run.replay_digest is null or run.started_at > now() - interval '60 seconds'
      or run.started_at < now() - interval '1 day'
      or boss_tenths > extract(epoch from now() - run.started_at) * 10 then
    raise exception 'Invalid or expired run' using errcode = '22023';
  end if;
  -- Mirror solstice-score.ts. Never accept a client-provided point total.
  total := 10000 + 100 * guards + 250 * raiders
    + 100 * greatest(0, 30 - hits) + 10 * greatest(0, 450 - boss_tenths)
    + greatest(0, 900 - rescue_tenths);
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

revoke all on function public.yulelog_post_rescue(uuid,text,integer,integer,integer,integer,integer,text)
  from public, anon, authenticated;
grant execute on function public.yulelog_post_rescue(uuid,text,integer,integer,integer,integer,integer,text)
  to anon;
