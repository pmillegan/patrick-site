// Record only game controls. Both sides use the same precision, including
// variable frame times, so high-refresh screens and slow phones play alike.
const currentRules = 2;
export const frameBytes = 20;
export const maxBytes = 100_000 * frameBytes;
export const buttons = { fire: 1, cover: 2, dodge: 4, interact: 8, mobile: 16 };

export class Recording {
  private data = new DataView(new ArrayBuffer(frameBytes * 8192));
  private size = 0;

  record(
    dt: number,
    aspect: number,
    x: number,
    y: number,
    forward: number,
    strafe: number,
    flags: number,
  ) {
    if (this.size >= maxBytes) return;
    if (this.size === this.data.byteLength) {
      const next = new Uint8Array(Math.min(maxBytes, this.size * 2));
      next.set(new Uint8Array(this.data.buffer));
      this.data = new DataView(next.buffer);
    }
    const i = this.size;
    this.data.setFloat32(i, dt);
    this.data.setFloat32(i + 4, aspect);
    this.data.setFloat32(i + 8, x);
    this.data.setFloat32(i + 12, y);
    this.data.setInt8(i + 16, forward * 127);
    this.data.setInt8(i + 17, strafe * 127);
    this.data.setUint8(i + 18, flags);
    this.data.setUint8(i + 19, currentRules);
    this.size += frameBytes;
  }

  finish() {
    return this.size < maxBytes ? (this.data.buffer.slice(0, this.size) as ArrayBuffer) : null;
  }
}

export function inspectReplay(data: DataView) {
  if (!data.byteLength || data.byteLength > maxBytes || data.byteLength % frameBytes) return null;
  const rules = data.getUint8(19);
  if (rules !== 1 && rules !== currentRules) return null;
  let seconds = 0;
  const mobile = Boolean(data.getUint8(18) & buttons.mobile);
  for (let i = 0; i < data.byteLength; i += frameBytes) {
    const dt = data.getFloat32(i);
    const aspect = data.getFloat32(i + 4);
    const flags = data.getUint8(i + 18);
    if (
      !(dt >= 0 && dt <= 0.12 && aspect >= 0.1 && aspect <= 12) ||
      !(Math.abs(data.getFloat32(i + 8)) <= 1.261 && Math.abs(data.getFloat32(i + 12)) <= 0.961) ||
      data.getInt8(i + 16) === -128 ||
      data.getInt8(i + 17) === -128 ||
      flags > 31 ||
      Boolean(flags & buttons.mobile) !== mobile ||
      data.getUint8(i + 19) !== rules
    )
      return null;
    seconds += dt;
  }
  return seconds >= 60 && seconds <= 86400 ? { mobile, seconds, rules } : null;
}
