import { createClient } from "@supabase/supabase-js";

function leaderboard() {
  const url = process.env.YULELOG_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.YULELOG_SUPABASE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

const unavailable = () => Response.json({ error: "Leaderboard offline" }, { status: 503 });

export async function GET() {
  const db = leaderboard();
  if (!db) return unavailable();
  const { data, error } = await db.rpc("yulelog_top");
  if (error) return unavailable();
  return Response.json(data, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const invalid = () => Response.json({ error: "Invalid or expired run" }, { status: 400 });
  if (!request.headers.get("content-type")?.startsWith("application/json")) return invalid();
  const body = await request.json().catch(() => null);
  if (!body) return invalid();
  const db = leaderboard();
  if (!db) return unavailable();
  if (body.action === "start") {
    const { data, error } = await db.rpc("yulelog_start");
    return error ? unavailable() : Response.json({ ticket: data });
  }
  const { ticket, initials, guards, raiders, hits, bossTenths } = body;
  if (
    body.action !== "post" ||
    typeof ticket !== "string" ||
    !/^[a-f0-9-]{36}$/i.test(ticket) ||
    typeof initials !== "string" ||
    !/^[A-Z0-9]{3}$/.test(initials) ||
    ![guards, raiders, hits, bossTenths].every(Number.isSafeInteger)
  )
    return invalid();

  const { data, error } = await db.rpc("yulelog_post", {
    ticket,
    tag: initials,
    guards,
    raiders,
    hits,
    boss_tenths: bossTenths,
  });
  if (error?.code === "23505") return Response.json({ error: "Already posted" }, { status: 409 });
  if (error?.code.startsWith("22")) return invalid();
  return error ? unavailable() : Response.json({ rank: data });
}
