-- Apply at cutover, after the server has its verification key.
-- Only the owner (via the gated wrapper) may call the original scorer.
revoke execute on function public.yulelog_post(uuid,text,integer,integer,integer,integer)
  from public, anon, authenticated;
