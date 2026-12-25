export type RunStats = {
  guards: number;
  raiders: number;
  hits: number;
  bossTenths: number;
  rescueTenths: number;
};

export type RunResult = RunStats & { points: number; best: number };
export type Leader = { initials: string; points: number };

export const formatPoints = (points: number) => points.toLocaleString("en-US");

// Also calculated by yulelog_post_rescue in the database. Only player kills count.
export function scoreParts({ guards, raiders, hits, bossTenths, rescueTenths }: RunStats) {
  return {
    mission: 10000,
    ground: guards * 100,
    air: raiders * 250,
    defense: Math.max(0, 30 - hits) * 100,
    rescue: Math.max(0, 900 - rescueTenths),
    speed: Math.max(0, 450 - bossTenths) * 10,
  };
}

const bestKey = "yulelog-best-v1";
export function finishRun(stats: RunStats): RunResult {
  const points = Object.values(scoreParts(stats)).reduce((sum, part) => sum + part, 0);
  let best = points;
  try {
    const saved = Number(localStorage.getItem(bestKey));
    if (Number.isSafeInteger(saved) && saved > best && saved <= 39500) best = saved;
    else localStorage.setItem(bestKey, String(points));
  } catch {
    // Private browsing can disable storage. The score still goes on the print.
  }
  return { ...stats, points, best };
}

export type Victory = {
  result: RunResult;
  photo: HTMLCanvasElement;
  replay: ArrayBuffer | null;
  resume: () => void;
};
