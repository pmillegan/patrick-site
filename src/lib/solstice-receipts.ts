import { createHmac, timingSafeEqual } from "node:crypto";
import type { RunStats } from "./solstice-score";

// The public challenge authenticates a score only. A posting receipt is
// private and bound to a single ticket, even when two people tie.
function sign(value: string) {
  const key = process.env.YULELOG_SCORE_KEY;
  if (!key) throw new Error("Scoring is not configured");
  return createHmac("sha256", key).update(value).digest("base64url");
}

function matches(value: string, signature: string) {
  if (!process.env.YULELOG_SCORE_KEY || !/^[\w-]{43}$/.test(signature)) return false;
  return timingSafeEqual(Buffer.from(sign(value)), Buffer.from(signature));
}

export function challengeFor(points: number) {
  return points + "." + sign("challenge:" + points);
}

export function readChallenge(token: unknown) {
  if (typeof token !== "string" || !/^\d{5}\.[\w-]{43}$/.test(token)) return null;
  const [points, signature] = token.split(".");
  return matches("challenge:" + points, signature) ? Number(points) : null;
}

export function receiptFor(
  ticket: string,
  { guards, raiders, hits, bossTenths, rescueTenths }: RunStats,
) {
  const value = [guards, raiders, hits, bossTenths, rescueTenths].join(".");
  return value + "." + sign("post:" + ticket + ":" + value);
}

export function readReceipt(ticket: string, receipt: unknown) {
  if (typeof receipt !== "string" || !/^(\d{1,7}\.){4,5}[\w-]{43}$/.test(receipt)) return null;
  const value = receipt.slice(0, -44);
  if (!matches("post:" + ticket + ":" + value, receipt.slice(-43))) return null;
  // Receipts issued before the rescue bonus remain redeemable for their original total.
  const [guards, raiders, hits, boss_tenths, rescue_tenths = 900] = value.split(".").map(Number);
  return { guards, raiders, hits, boss_tenths, rescue_tenths };
}
