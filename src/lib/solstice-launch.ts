import * as T from "three";
import { box, figure } from "./solstice-models";

const { smoothstep, lerp } = T.MathUtils;
export const launchDuration = 6.2;
export const cruiseSpeed = 32;

// The sleigh stays near the origin. Integrate a smooth ramp to cruise speed
// so the doors, launch rails and village pass underneath at the same speed.
export function runwayDistance(t: number) {
  const ramp = 2.5;
  const run = Math.max(0, t - 0.65);
  const u = Math.min(1, run / ramp);
  return cruiseSpeed * (ramp * u ** 3 * (1 - u / 2) + Math.max(0, run - ramp));
}

export function launchBay(team: T.Group, hero: T.Object3D) {
  const runway = new T.Group();
  const hangar = figure((g) => {
    box(g, 0x263244, 0, -0.14, -26, 18, 0.28, 80);
    box(g, 0x141f31, 0, 8.3, -1, 18, 0.54, 30);
    box(g, 0x26334c, 0, 4, 12, 18, 8, 0.45);
    for (const side of [-1, 1]) {
      box(g, 0x283449, side * 8.68, 4, -1, 0.48, 8, 30);
      box(g, 0x141e2d, side * 1.25, 0.012, -26, 0.56, 0.024, 80);
      box(g, 0xffb343, side * 1.59, 0.024, -26, 0.07, 0.04, 80);
      for (let i = 0; i < 8; i++) {
        const z = 12 - i * 4;
        box(g, 0x435471, side * 8.25, 4, z, 0.78, 8, 0.53);
        box(g, 0x364968, side * 6.86, 6.5, z, 0.47, 4.32, 0.48, side * 0.82);
        box(g, 0x263043, side * 3.3, 7.7, z, 6.6, 0.55, 0.58);
        for (const y of [1, 1.36, 4.9])
          box(g, 0x7d8796, side * 7.98, y, z, 0.26, 0.18, 4);
      }
      for (let i = 0; i < 19; i++) {
        const z = 9 - i * 4;
        box(g, 0x465369, side * 6.94, 0.27, z, 0.47, 0.56, 0.81);
        box(g, 0xd18030, side * 5.99, 0.035, z, 0.4, 0.05, 1.85);
      }
      for (let i = 0; i < 5; i++) {
        const z = -19 - i * 10;
        box(g, 0x333e56, side * 8.4, 2.25, z, 0.58, 4.5, 0.8);
        box(g, 0xc52a20, side * 8.4, 3.25, z, 0.62, 1.35, 0.85);
        box(g, 0x556477, side * 7.73, 4.74, z, 2.18, 0.47, 0.99);
      }
    }
  });
  const lights = figure((g) => {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const z = 12 - i * 4;
        box(g, 0xd8faff, side * 3.2, 7.39, z, 3.91, 0.07, 0.18);
        box(g, 0xff3321, side * 7.78, 3.42, z, 0.095, 2.18, 0.18);
      }
      for (let i = 0; i < 19; i++) {
        const z = 9 - i * 4;
        box(g, 0x57fcff, side * 6.94, 0.61, z, 0.46, 0.13, 0.74);
        box(g, 0x56efff, side * 1.26, 0.033, z, 0.093, 0.018, 2.9);
      }
      for (let i = 0; i < 5; i++)
        box(g, 0xffdf9b, side * 7.65, 4.76, -18.48 - i * 10, 1.76, 0.25, 0.08);
    }
  });
  lights.material.emissive.setHex(0x281d10);
  lights.material.toneMapped = false;
  const gates = [-1, 1].map((side) => {
    const gate = figure((g) => {
      box(g, 0x465670, 0, 4, 0, 9, 8, 0.42);
      for (let i = 0; i < 12; i++) {
        box(g, 0x1a2536, 0, 0.36 + i * 0.65, 0.24, 8.96, 0.053, 0.08);
        box(
          g,
          0xf59c24,
          -side * 4.12,
          0.36 + i * 0.64,
          0.33,
          0.62,
          0.28,
          0.12,
          side * 0.46,
        );
      }
    });
    runway.add(gate);
    return { gate, side };
  });
  runway.add(hangar, lights);
  const glow = new T.PointLight(0xff3021, 0, 9);
  const nose = new T.Mesh(
    new T.SphereGeometry(0.122, 16, 12),
    new T.MeshStandardMaterial({
      color: 0xe61019,
      emissive: 0xff0710,
      roughness: 0.23,
    }),
  );
  const glint = new T.Mesh(
    new T.SphereGeometry(0.028, 10, 8),
    new T.MeshBasicMaterial({ color: 0xffe2c2 }),
  );
  glint.position.set(0.05, 0.058, 0.085);
  nose.add(glint);
  nose.position.set(0, 1.57, 1.015);
  glow.position.z = 0.16;
  nose.add(glow);
  hero.add(nose);
  const jets = new T.Group();
  const exhaust = figure((g) => {
    for (const s of [-1, 1]) {
      box(g, 0x4fdfff, s * 0.615, 0.29, 0.55, 0.109, 0.109, 1.1);
      box(g, 0xd4ffff, s * 0.615, 0.29, 0.32, 0.18, 0.17, 0.64);
    }
  });
  exhaust.material.emissive.setHex(0x36dfff);
  exhaust.material.transparent = true;
  exhaust.material.depthWrite = false;
  exhaust.material.blending = T.AdditiveBlending;
  jets.add(exhaust);
  jets.position.z = 1.56;
  team.add(jets);
  const key = new T.PointLight(0xffcf98, 24, 12);
  key.position.set(1.5, 4.28, -5.4);
  const ignition = new T.PointLight(0x53dfff, 0, 8);
  ignition.position.set(0, 0.7, 2);
  const rig = new T.Group();
  rig.add(runway, key, ignition);
  return {
    rig,
    animate(t: number, camera: T.PerspectiveCamera, altitude: number) {
      const power = smoothstep(t, 0.23, 1.43);
      const pullUp = smoothstep(t, 2.89, 5.23);
      const bank = Math.sin(Math.PI * smoothstep(t, 3.28, 5.66));
      const settle = smoothstep(t, 4.13, launchDuration);
      const climb = Math.sin(Math.PI * pullUp);
      const distance = runwayDistance(t);
      runway.position.z = distance;
      for (const { side, gate } of gates)
        gate.position.set(side * (4.5 + 9 * smoothstep(t, 1.32, 2.41)), 0, -16);
      key.intensity = 28 * (1 - pullUp);
      glow.intensity = 1 + power * 4.6 + Math.sin(t * 19) * 0.28;
      nose.material.emissiveIntensity = 0.12 + power * 1.6;
      nose.scale.setScalar(0.86 + power * 0.39);
      ignition.intensity = 36 * power * (1 - settle);
      jets.visible = t > 0.48 && t < 4.94;
      exhaust.scale.z = (0.23 + power * 3.66) * (1 + 0.087 * Math.sin(t * 52));
      exhaust.material.opacity = power * (1 - settle);
      team.position.set(
        -bank * 2.35,
        altitude * pullUp + 0.08 * power * (1 - pullUp),
        0,
      );
      team.rotation.set(climb * 0.43, 0.093 * bank, 0.34 * bank);
      hero.position.y =
        (0.035 + 0.075 * power) * Math.abs(Math.sin(t * 12)) * (1 - pullUp);
      // Start face to face. Cut on ignition to a low tracking shot, then
      // climb past the runners into the exact view used for combat.
      if (t < 1.45) {
        const dolly = smoothstep(t, 0, 1.45);
        camera.position.set(
          1.93 - 1.66 * dolly,
          1.04 + 0.48 * dolly,
          -7.41 + 1.84 * dolly,
        );
        camera.lookAt(0, 1.39 + 0.19 * dolly, -3.95);
      } else {
        const pan = smoothstep(t, 1.45, 4.17);
        const rise = smoothstep(t, 2.02, 4.57);
        camera.position.set(
          team.position.x + (3.38 + 1.15 * pan) * (1 - settle),
          team.position.y + lerp(0.82 + 3.88 * rise, 3.18, settle),
          lerp(3.91 + 4.44 * pan, -0.13, settle),
        );
        camera.lookAt(
          team.position.x,
          team.position.y + lerp(1.37 + climb * 1.56, 2.7, settle),
          -5.01,
        );
        camera.rotateZ(bank * 0.165);
      }
      camera.zoom =
        1 +
        0.19 * Math.sin(Math.PI * Math.min(1, t / 1.45)) -
        0.17 * Math.sin(Math.PI * smoothstep(t, 1.45, 5.84));
      camera.updateProjectionMatrix();
    },
    reset() {
      jets.visible = false;
      glow.intensity = 0;
      nose.scale.setScalar(1);
    },
  };
}
