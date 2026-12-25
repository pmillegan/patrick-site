import * as T from "three";
import { box, figure } from "./solstice-models";
import { tracer } from "./solstice-rescue";

export function dreadnought() {
  const hull = figure((g) => {
    const armor = 0x324057,
      dark = 0x101628,
      gold = 0xdb7930;
    box(g, dark, 0, 0, 0, 6, 4.4, 5);
    for (const s of [-1, 1]) {
      box(g, armor, 2.73 * s, 0.3, 0, 2.6, 5.3, 5.4, -s * 0.41);
      box(g, armor, 6.8 * s, 0, -0.6, 9, 1.68, 3.3, s * 0.24);
      box(g, dark, 9.46 * s, 1.1, -1, 2.2, 2.3, 5);
      box(g, armor, 11 * s, 2.3, -2, 1.37, 5.8, 2.2, -s * 0.52);
      box(g, gold, 11.66 * s, 3.5, -0.86, 1.37, 0.4, 0.24, -s * 0.52);
      box(g, armor, 5.9 * s, -0.2, 0.54, 3.7, 3.72, 4.3, s * 0.785);
      box(g, dark, 5.9 * s, -0.2, 1, 3.22, 3.2, 4.34, s * 0.785);
      box(g, 0x8d2632, 2.37 * s, -2.66, 1, 1.24, 2.06, 4, -s * 0.53);
      box(g, armor, 1.4 * s, 2.46, 2.3, 3.7, 1.15, 1.8, s * 0.47);
      for (let i = 0; i < 6; i++) {
        box(
          g,
          gold,
          s * (3.11 + i * 0.322),
          1.73,
          -0.4,
          0.125,
          1.18,
          1,
          -s * 0.32,
        );
        box(g, 0x768ba1, s * 9.42, -0.32 + i * 0.42, 1.65, 1.28, 0.11, 0.31);
      }
    }
  });
  hull.material.emissive.setHex(0x121325);
  const lights = figure((g) => {
    for (const s of [-1, 1]) {
      box(g, 0xff351a, 1.56 * s, 1.97, 3.25, 2.4, 0.23, 0.18, s * 0.47);
      for (let i = 0; i < 3; i++)
        box(g, 0xf72c21, s * 9.43, 0.36 + i * 0.47, 1.92, 1, 0.119, 0.13);
    }
  });
  lights.material.emissive.setHex(0xff2605);
  hull.add(lights);
  const nodes = [-1, 1, 0].map((side) => {
    const max = side === 0 ? 132 : 48;
    const mesh = new T.Mesh(
      new T.IcosahedronGeometry(side === 0 ? 1.46 : 1.14, 1),
      new T.MeshBasicMaterial({ color: 0xff672a }),
    );
    mesh.position.set(side * 5.9, -0.2, 3.29);
    const rim = new T.Mesh(
      new T.TorusGeometry(side === 0 ? 1.65 : 1.31, 0.118, 8, 24),
      new T.MeshBasicMaterial({ color: 0xffca52 }),
    );
    mesh.add(rim);
    hull.add(mesh);
    return { mesh, rim, side, max, hp: max, at: new T.Vector3() };
  });
  const beam = tracer(0xff2441);
  const anchor = new T.Vector3();
  let salvo = 0,
    sweep = 0,
    charging = false,
    death = 0;
  function exposed() {
    return !nodes[0].hp && !nodes[1].hp;
  }
  return {
    hull,
    nodes,
    beam,
    anchor,
    exposed,
    get charging() {
      return charging;
    },
    get dying() {
      return death > 0;
    },
    reset() {
      for (const node of nodes) node.hp = node.max;
      salvo = 1.9;
      sweep = 5;
      death = 0;
      charging = false;
      beam.beam.visible = false;
    },
    update(
      dt: number,
      t: number,
      p: T.Vector3,
      fire: (at: T.Vector3, heavy: boolean) => void,
      explosion: (at: T.Vector3, size: number) => void,
      warn: () => void,
    ) {
      beam.beam.visible = false;
      const core = nodes[2];
      if (!core.hp) {
        charging = false;
        if (Math.floor((death + dt) * 4) > Math.floor(death * 4)) {
          const at = hull.position.clone();
          at.x += Math.sin(death * 14) * 7;
          explosion(at, death > 1.65 ? 7 : 3.2);
        }
        death += dt;
        hull.rotation.z += dt * 0.58;
        hull.position.y -= dt * death * 5;
        return death > 2.62;
      }
      const rage = core.hp < core.max / 2;
      hull.position.set(
        Math.sin(t * 0.73) * (rage ? 7 : 4),
        18.4 + (p.y - 15) * 0.55 + Math.sin(t * 1.42) * 2.3,
        -26 - Math.cos(t * 0.78) * 4 - Math.max(0, 1.5 - t) * 18,
      );
      hull.rotation.z = Math.sin(t * 1.23) * 0.18;
      hull.updateMatrixWorld();
      for (const node of nodes) {
        node.mesh.getWorldPosition(node.at);
        node.mesh.visible = node.hp > 0;
        const locked = !node.side && !exposed();
        node.mesh.material.color.setHex(
          locked ? 0x203049 : node.side ? 0xff551e : 0xff2059,
        );
        node.rim.material.color.setHex(locked ? 0x6283ae : 0xffe278);
        node.mesh.scale.setScalar(1 + 0.07 * Math.sin(t * 7));
      }
      salvo -= dt;
      if (salvo <= 0) {
        for (const n of nodes) if (n.side && n.hp) fire(n.at, false);
        if (exposed()) fire(core.at, true);
        salvo = rage ? 1.04 : exposed() ? 1.46 : 1.72;
      }
      sweep -= dt;
      if (sweep <= 1.36 && !charging) {
        charging = true;
        anchor.copy(p).add(new T.Vector3(0, 1.58, -3.36));
        warn();
      }
      if (charging) {
        beam.fire(core.at, anchor, sweep > 0 ? 0.055 : 0.72);
        if (sweep < -0.24) {
          sweep = rage ? 3.1 : 4.6;
          charging = false;
        }
      }
      return false;
    },
    get striking() {
      return charging && sweep <= 0;
    },
  };
}
