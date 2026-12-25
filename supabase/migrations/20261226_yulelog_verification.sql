-- Register SHA-256 of a random, server-only YULELOG_SCORE_KEY as a 32-byte
-- digest in this table before activating the new API. Never use the anon key.
create table public.yulelog_verifiers (
  digest bytea primary key check (octet_length(digest) = 32)
);
alter table public.yulelog_verifiers enable row level security;
revoke all on public.yulelog_verifiers from public, anon, authenticated;

alter table public.yulelog_runs add column checks smallint not null default 0;
alter table public.yulelog_runs add column replay_digest text;
create unique index yulelog_unique_replay on public.yulelog_runs (replay_digest)
  where replay_digest is not null;

-- Reserve bounded server replay work only for a real, sufficiently old ticket.
create function public.yulelog_check(ticket uuid, seconds integer, fingerprint text, verifier text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.yulelog_verifiers
      where digest = sha256(convert_to(verifier, 'UTF8'))) then
    raise insufficient_privilege;
  end if;
  update public.yulelog_runs r set checks = checks + 1, replay_digest = fingerprint
    where r.id = ticket and r.posted_at is null and r.checks < 5
      and seconds between 60 and 86400 and fingerprint ~ '^[0-9a-f]{64}$'
      and (r.replay_digest is null or r.replay_digest = fingerprint)
      and r.started_at between now() - interval '1 day'
        and now() - make_interval(secs => greatest(60, seconds - 2));
  return found;
end;
$$;

create function public.yulelog_post_verified(ticket uuid, tag text, guards integer, raiders integer,
  hits integer, boss_tenths integer, verifier text) returns bigint
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.yulelog_verifiers
      where digest = sha256(convert_to(verifier, 'UTF8'))) then
    raise insufficient_privilege;
  end if;
  if not exists (select 1 from public.yulelog_runs where id = ticket and replay_digest is not null) then
    raise exception 'Unverified run' using errcode = '22023';
  end if;
  return public.yulelog_post(ticket, tag, guards, raiders, hits, boss_tenths);
end;
$$;

revoke all on function public.yulelog_check(uuid,integer,text,text),
  public.yulelog_post_verified(uuid,text,integer,integer,integer,integer,text) from public, anon, authenticated;
grant execute on function public.yulelog_check(uuid,integer,text,text),
  public.yulelog_post_verified(uuid,text,integer,integer,integer,integer,text) to anon;
