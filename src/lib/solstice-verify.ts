import { createMission } from "./solstice-mission";
import { frameBytes } from "./solstice-replay";

// Server only. The mission stops at the first frame after the boss goes down.
export function verifyRun(ticket: string, data: DataView, mobile: boolean) {
  const noop = () => {};
  const mission = createMission(null, null, noop, noop, noop, noop, mobile, noop, noop);
  mission.start();
  mission.setTicket(ticket);
  for (let i = 0; i < data.byteLength; i += frameBytes) {
    const stats = mission.replayStep(data, i);
    if (stats) return i + frameBytes === data.byteLength ? stats : null;
  }
  return null;
}
