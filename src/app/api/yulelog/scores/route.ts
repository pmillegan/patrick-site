import { createHash } from "node:crypto";
import { inspectReplay, maxBytes } from "@/lib/solstice-replay";
import { challengeFor, readReceipt, receiptFor } from "@/lib/solstice-receipts";
import { scoreParts } from "@/lib/solstice-score";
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

const validTicket = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value);

async function readBody(request: Request, limit: number) {
  const reader = request.body?.getReader();
  if (!reader || Number(request.headers.get("content-length")) > limit) return null;
  const chunks = [];
  let size = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function POST(request: Request) {
  const invalid = () => Response.json({ error: "Invalid or expired run" }, { status: 400 });
  const db = leaderboard();
  const verifier = process.env.YULELOG_SCORE_KEY;
  if (!db || !verifier) return unavailable();
  const type = request.headers.get("content-type")?.split(";")[0];
  if (type === "application/octet-stream") {
    const ticket = request.headers.get("x-run-ticket");
    if (!validTicket(ticket)) return invalid();
    const bytes = await readBody(request, maxBytes);
    if (!bytes) return invalid();
    const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const meta = inspectReplay(data);
    if (!meta) return invalid();
    const gate = await db.rpc("yulelog_check", {
      ticket,
      seconds: Math.ceil(meta.seconds),
      verifier,
      fingerprint: createHash("sha256").update(bytes).digest("hex"),
    });
    if (gate.error?.code === "23505") return invalid();
    if (gate.error) return unavailable();
    if (!gate.data) return invalid();
    const { verifyRun } = await import("@/lib/solstice-verify");
    const stats = verifyRun(ticket, data, meta.mobile);
    if (!stats || stats.bossTenths < 140 || stats.guards > 60 || stats.raiders > 64) return invalid();
    // An already-open v1 game displayed no rescue bonus. Preserve that score.
    if (meta.rules === 1) stats.rescueTenths = 900;
    const points = Object.values(scoreParts(stats)).reduce((sum, n) => sum + n, 0);
    return Response.json(
      { points, challenge: challengeFor(points), receipt: receiptFor(ticket, stats) },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  if (type !== "application/json") return invalid();
  const json = await readBody(request, 1024);
  if (!json) return invalid();
  let body;
  try {
    body = JSON.parse(json.toString());
  } catch {
    return invalid();
  }
  if (!body) return invalid();
  if (body.action === "start") {
    const { data, error } = await db.rpc("yulelog_start");
    return error ? unavailable() : Response.json({ ticket: data });
  }
  const { ticket, initials } = body;
  if (
    body.action !== "post" ||
    !validTicket(ticket) ||
    typeof initials !== "string" ||
    !/^[A-Z0-9]{3}$/.test(initials)
  )
    return invalid();
  const stats = readReceipt(ticket, body.receipt);
  if (!stats) return invalid();
  const { data, error } = await db.rpc("yulelog_post_rescue", {
    ticket,
    tag: initials,
    ...stats,
    verifier,
  });
  if (error?.code === "23505") return Response.json({ error: "Already posted" }, { status: 409 });
  if (error?.code?.startsWith("22")) return invalid();
  return error ? unavailable() : Response.json({ rank: data });
}
