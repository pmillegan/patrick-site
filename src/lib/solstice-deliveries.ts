import * as T from "three";
import { box, figure } from "./solstice-models";

export const flightSeconds = 20;
export const stops = 50;
const travel = 1.04;
// Leave the last second for the warning and the last house for the boss.
const interval = (flightSeconds - 1 - travel) / (stops - 2);

export function wrappedPresent(color: number) {
  return figure((g) => {
    box(g, color, 0, 0, 0, 0.87, 0.82, 0.81);
    box(g, color, 0, 0.32, 0, 0.925, 0.2, 0.86);
    box(g, 0xffdc42, 0, 0, 0, 0.18, 0.86, 0.88);
    box(g, 0xffdc42, 0, 0, 0, 0.94, 0.87, 0.16);
    for (const s of [-1, 1])
      box(g, 0xffdd70, s * 0.124, 0.483, 0, 0.25, 0.095, 0.13, s * 0.42);
  });
}

export function deliveryRun(scene: T.Scene, chimneys: T.Object3D[]) {
  const spark = new T.OctahedronGeometry(1);
  const gold = new T.MeshBasicMaterial({ color: 0xffdc65, toneMapped: false });
  const tip = new T.Vector3();
  const particle = new T.Object3D();
  // Reuse four parcels and their trails for the entire run.
  const parcels = [0xff132a, 0x0cd479, 0x288aff, 0xf12462].map((color) => {
    const box = wrappedPresent(color);
    box.material.emissive.setHex(color);
    box.material.emissiveIntensity = 0.4;
    const trail = new T.InstancedMesh(spark, gold, 14);
    trail.frustumCulled = false;
    trail.visible = box.visible = false;
    scene.add(box, trail);
    return {
      box,
      trail,
      from: new T.Vector3(),
      target: chimneys[0],
      index: -1,
    };
  });
  let launched = 0;
  function reset() {
    launched = 0;
    for (const p of parcels) {
      p.index = -1;
      p.trail.visible = p.box.visible = false;
    }
  }

  function update(
    t: number,
    origin: T.Vector3,
    aspect: number,
    land: (at: T.Vector3) => void,
  ) {
    // Choose a real chimney on the passing street, alternating sides.
    if (launched < stops - 1 && t >= launched * interval) {
      const p = parcels[launched % parcels.length];
      const side = launched % 2 ? 1 : -1;
      p.index = launched++;
      p.from.set(
        origin.x + side * Math.min(2.4, aspect * 1.8),
        origin.y + 1.46,
        -3.8,
      );
      const aimX = origin.x + side * (aspect < 0.9 ? 10 : 16);
      let best = Infinity;
      for (const target of chimneys) {
        if (
          parcels.some(
            (other) =>
              other.index >= 0 && other !== p && other.target === target,
          )
        )
          continue;
        target.getWorldPosition(tip);
        const score = (tip.x - aimX) ** 2 + (tip.z + 62) ** 2;
        if (score < best) {
          best = score;
          p.target = target;
        }
      }
    }
    for (const p of parcels) {
      if (p.index < 0) continue;
      const age = t - p.index * interval;
      const u = Math.min(1, age / travel);
      const { box, trail } = p;
      p.target.getWorldPosition(tip);
      if (u === 1 && box.visible) land(tip);
      box.visible = u < 1;
      trail.visible = age < travel + 0.31;
      if (!trail.visible) {
        p.index = -1;
        continue;
      }
      const side = p.index % 2 ? 1 : -1;
      const arc = (v: T.Vector3, a: number) => {
        v.lerpVectors(p.from, tip, a);
        v.y += Math.sin(Math.PI * a) * Math.min(3.4, (p.from.y - tip.y) * 0.3);
        v.x += side * Math.sin(Math.PI * a) * 1.95;
      };
      arc(box.position, u);
      box.rotation.set(u * 5, side * u * 6.28, side * u * 3.14);
      box.scale.setScalar(0.75 + u * 1.35);
      for (let i = 0; i < trail.count; i++) {
        const ratio = i / trail.count;
        const v = particle.position;
        if (u < 1) {
          arc(v, Math.max(0, u - 0.22 * ratio));
          v.y += 0.12 * Math.sin(i * 3 + t * 15);
        } else {
          const angle = i * 2.4;
          const r = (age - travel) * 10;
          v.set(
            tip.x + Math.sin(angle) * r,
            tip.y + r * (0.5 + ratio),
            tip.z + Math.cos(angle) * r,
          );
        }
        particle.scale.setScalar(
          u < 1 ? 0.15 * (1 - ratio) : 0.23 * (1 - (age - travel) / 0.31),
        );
        particle.updateMatrix();
        trail.setMatrixAt(i, particle.matrix);
      }
      trail.instanceMatrix.needsUpdate = true;
    }
  }
  return { reset, update };
}
