"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formatPoints, scoreParts, type Leader, type Victory } from "@/lib/solstice-score";

import { siteUrl } from "@/lib/seo";

type Proof = { points: number; receipt: string; challenge: string };
const endpoint = "/api/yulelog/scores";

function send(body: object) {
  return fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
}

export async function startRun(): Promise<string | null> {
  try {
    const response = await send({ action: "start" });
    return response.ok ? (await response.json()).ticket : null;
  } catch {
    return null;
  }
}

export function YulelogScores({
  victory,
  ticket,
  target,
  hidden,
}: {
  victory: Victory;
  ticket: string | null;
  target: number | null;
  hidden: boolean;
}) {
  const { result, photo, replay, resume } = victory;
  const print = useRef<HTMLCanvasElement>(null);
  const [proof, setProof] = useState<Proof | null>(null);
  const [failure, setFailure] = useState("");
  const [shared, setShared] = useState("");
  const [manual, setManual] = useState(false);
  const link = proof ? `${siteUrl}/yulelog?beat=${proof.challenge}` : `${siteUrl}/yulelog`;
  const dialog = useRef<HTMLDialogElement>(null);
  const [leaders, setLeaders] = useState<Leader[] | null>(null);
  const [offline, setOffline] = useState(false);
  const [initials, setInitials] = useState("");
  const [pending, setPending] = useState(false);
  const [rank, setRank] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const parts = scoreParts(result);

  async function refresh() {
    setOffline(false);
    try {
      const res = await fetch(endpoint, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error();
      setLeaders(await res.json());
    } catch {
      setOffline(true);
    }
  }

  const verify = useCallback(async () => {
    if (!ticket || !replay) return;
    setFailure("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream", "X-Run-Ticket": ticket },
        body: replay,
        signal: AbortSignal.timeout(20000),
      });
      if (response.status === 400) return setFailure("This run couldn’t be verified.");
      if (!response.ok) throw new Error();
      const checked: Proof = await response.json();
      if (checked.points !== result.points) return setFailure("This run couldn’t be verified.");
      setProof(checked);
    } catch {
      setFailure("Couldn’t reach the scoring server.");
    }
  }, [ticket, replay, result.points]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      print.current?.getContext("2d")?.drawImage(photo, 0, 0);
      dialog.current?.showModal();
      void refresh();
      void verify();
    });
    return () => cancelAnimationFrame(id);
  }, [photo, verify]);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      setShared("Link copied!");
    } catch {
      setManual(true);
    }
  }

  async function share() {
    if (!navigator.share) return copyLink();
    try {
      await navigator.share({
        url: link,
        title: proof
          ? `I scored ${formatPoints(proof.points)} saving Christmas. Can you beat me?`
          : "Help save Christmas!",
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setManual(true);
    }
  }

  async function post() {
    if (!ticket || !proof || pending || rank || initials.length !== 3) return;
    setPending(true);
    setMessage("");
    try {
      const res = await send({ action: "post", ticket, initials, receipt: proof.receipt });
      if (res.status === 409) setMessage("This run is already on the board.");
      else if (res.status === 400)
        setMessage("This run is no longer eligible. Play again to post a score.");
      else if (res.ok) {
        setRank((await res.json()).rank);
        await refresh();
      } else throw new Error();
    } catch {
      setMessage("Couldn’t confirm your score. Try again with the same initials.");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button
        hidden={hidden}
        type="button"
        onClick={() => {
          dialog.current?.showModal();
          void refresh();
        }}
        className="absolute top-[max(16px,env(safe-area-inset-top))] right-4 z-20 rounded-2xl border border-amber-200/50 bg-[#102d27]/95 px-4 py-2 text-right text-amber-50 shadow-lg hover:bg-[#164437] sm:top-6 sm:right-6"
      >
        <span className="block text-lg font-bold tabular-nums">★ {formatPoints(result.points)} pts</span>
        <span className="text-sm text-amber-200">Leaderboard · Challenge friends →</span>
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="scores-title"
        onClose={resume}
        onPointerDown={(event) => event.stopPropagation()}
        onPointerMove={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
        className="fixed inset-0 m-auto max-h-[94dvh] w-[min(94vw,810px)] touch-pan-y overflow-y-auto overscroll-contain rounded-2xl border border-[#b89756] bg-[#fff4d7] text-[#38241b] shadow-2xl backdrop:bg-[#110b09]/75 backdrop:backdrop-blur-sm"
      >
        <div className="relative bg-[#12382e] px-5 py-4 text-center text-amber-50">
          <button
            type="button"
            aria-label="Close results"
            onClick={() => dialog.current?.close()}
            className="absolute top-2 right-2 size-10 rounded-full text-2xl text-amber-100 hover:bg-white/10"
          >
            ×
          </button>
          <p className="text-[10px] font-bold tracking-[0.24em] text-amber-200 uppercase">
            ★ North Pole ★
          </p>
          <h2 id="scores-title" className="mt-1 font-serif text-3xl sm:text-4xl">
            Christmas saved!
          </h2>
          {target && (
            <p className="mt-1 text-sm text-amber-200">
              {result.points > target
                ? "You beat"
                : result.points === target
                  ? "You tied"
                  : "Score to beat"}{" "}
              {formatPoints(target)} pts{result.points >= target ? "!" : ""}
            </p>
          )}
        </div>
        <div className="grid gap-5 px-5 py-4 sm:grid-cols-2 sm:gap-8 sm:p-6">
          <div className="text-center">
            <canvas
              width={640}
              height={640}
              ref={print}
              role="img"
              aria-label="Rudolph and Santa at the medal ceremony"
              className="mx-auto mb-4 aspect-square w-[min(54vw,30dvh)] -rotate-2 bg-[#fff5dc] shadow-lg sm:w-[min(100%,42dvh)]"
            />
            <div className="mb-3 flex justify-evenly gap-2">
              {(
                [
                  ["Your score", result.points],
                  ["Personal best", result.best],
                ] as const
              ).map(([name, value]) => (
                <div key={name}>
                  <p className="text-[11px] font-bold tracking-widest text-[#803224] uppercase">
                    {name}
                  </p>
                  <p className="text-2xl font-bold text-[#12382e] tabular-nums">{formatPoints(value)}</p>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void share()}
                disabled={!proof && !!ticket && !!replay && !failure}
                className="grow rounded-full bg-[#972d20] px-3 py-3 text-sm font-semibold text-white disabled:opacity-65"
              >
                {proof
                  ? "Challenge friends"
                  : !ticket || !replay || failure
                    ? "Share game"
                    : "Checking score…"}
              </button>
              {proof && (
                <button
                  type="button"
                  onClick={() => void copyLink()}
                  className="rounded-full border border-[#977b50] px-4 py-2 text-sm font-semibold"
                >
                  Copy link
                </button>
              )}
            </div>
            {manual && (
              <input
                aria-label="Game link"
                readOnly
                value={link}
                onFocus={(event) => event.target.select()}
                className="mt-2 w-full rounded bg-white p-2 text-sm select-text"
              />
            )}
            <p role="status" className="mt-2 text-xs text-[#653227]">
              {shared || (proof ? "Share a link with this score. Your photo stays here." : "")}
            </p>
          </div>
          <div>
            <h3 className="mb-2 text-center font-serif text-2xl font-semibold text-[#12382e]">
              Global leaderboard
            </h3>
            <details className="mb-3 text-sm">
              <summary className="cursor-pointer font-semibold text-[#7f321e]">How you scored</summary>
              <dl className="mt-2 grid grid-cols-[1fr_auto] gap-1 tabular-nums">
                <dt>Christmas saved · 50 gifts</dt>
                <dd>{formatPoints(parts.mission)}</dd>
                <dt>{result.guards} guards × 100</dt>
                <dd>{formatPoints(parts.ground)}</dd>
                <dt>{result.raiders} raiders × 250</dt>
                <dd>{formatPoints(parts.air)}</dd>
                <dt>Defense · {result.hits} hits taken</dt>
                <dd>{formatPoints(parts.defense)}</dd>
                <dt>Boss · {(result.bossTenths / 10).toFixed(1)}s</dt>
                <dd>{formatPoints(parts.speed)}</dd>
              </dl>
              <p className="mt-2 text-xs">
                Keep up to 3,000 points by avoiding hits. Each hit costs 100 bonus points. Beat the boss
                in under 45 seconds for 100 points per second left.
              </p>
            </details>
            {rank ? (
              <p
                role="status"
                className="rounded-lg bg-[#dfebcd] p-3 text-center font-bold text-[#12382e]"
              >
                {initials} · Ranked #{rank} worldwide at posting
              </p>
            ) : ticket && proof ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void post();
                }}
              >
                <label htmlFor="pilot" className="block text-sm font-medium">
                  Post your initials and score publicly
                </label>
                <div className="mt-2 flex gap-2">
                  <input
                    id="pilot"
                    required
                    autoComplete="off"
                    autoCapitalize="characters"
                    maxLength={3}
                    placeholder="ABC"
                    value={initials}
                    disabled={pending}
                    onChange={(event) =>
                      setInitials(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))
                    }
                    className="w-24 rounded-lg border border-[#b99a68] bg-white/60 py-2 text-center font-mono text-xl font-bold tracking-widest"
                  />
                  <button
                    type="submit"
                    disabled={pending || initials.length !== 3}
                    className="grow rounded-lg bg-[#12382e] px-3 py-2 font-semibold text-white disabled:opacity-55"
                  >
                    {pending ? "Posting…" : "Post score"}
                  </button>
                </div>
                <p role="status" className="mt-1 text-xs text-[#813426]">
                  {message || "Use three letters or numbers."}
                </p>
              </form>
            ) : (
              <div className="text-sm" role="status">
                {!ticket || !replay
                  ? "This score is saved on this device only."
                  : failure || "Verifying your run…"}
                {failure && (
                  <button type="button" onClick={() => void verify()} className="ml-2 underline">
                    Retry
                  </button>
                )}
              </div>
            )}
            <div className="mt-3 flex justify-between border-y border-[#c2a269] py-2 text-xs font-bold tracking-widest text-[#803224] uppercase">
              <span>World top 10</span>
              <span>Points</span>
            </div>
            {offline ? (
              <button type="button" onClick={() => void refresh()} className="py-4 text-sm underline">
                Board unavailable. Try again
              </button>
            ) : !leaders ? (
              <p className="py-4 text-sm">Loading scores…</p>
            ) : !leaders.length ? (
              <p className="py-4 text-center font-serif italic">Be the first to post a score.</p>
            ) : (
              <ol className="divide-y divide-[#ccb181]/50 sm:max-h-[min(31dvh,300px)] sm:overflow-y-auto">
                {leaders.map((row, i) => (
                  <li key={i} className="flex items-center gap-3 py-2 font-mono font-bold tabular-nums">
                    <span className="w-6 text-right text-sm text-[#983a25]">{i + 1}</span>
                    <span className="grow tracking-widest">{row.initials}</span>
                    <span>{formatPoints(row.points)}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
        <div className="sticky bottom-0 border-t border-[#dbbf8a] bg-[#fff4d7] px-5 py-3 text-center">
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="w-full rounded-full bg-[#12382e] px-8 py-3 text-sm font-semibold text-amber-50 sm:w-auto"
          >
            {hidden ? "Continue home" : "Back to the fire"} →
          </button>
        </div>
      </dialog>
    </>
  );
}
