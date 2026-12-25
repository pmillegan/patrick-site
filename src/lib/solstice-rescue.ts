import * as T from "three";
import {
  box,
  captiveSanta,
  figure,
  pilot,
  santa,
  sleigh,
} from "./solstice-models";

export function tracer(color: number) {
  const beam = new T.Mesh(
    new T.BoxGeometry(1, 1, 1),
    new T.MeshBasicMaterial({ color, toneMapped: false }),
  );
  beam.visible = false;
  return {
    beam,
    fire(from: T.Vector3, to: T.Vector3, width = 0.045) {
      beam.position.lerpVectors(from, to, 0.5);
      beam.lookAt(to);
      beam.scale.set(width, width, from.distanceTo(to));
      beam.visible = true;
    },
  };
}

export function rescueParty() {
  const group = new T.Group();
  const captain = santa();
  const weapon = figure((g) => {
    box(g, 0x182633, 0, 0, 0, 0.27, 0.3, 1.28);
    box(g, 0xc48835, 0, 0.14, 0.15, 0.22, 0.075, 0.76);
    box(g, 0x15181d, 0, -0.12, 0.53, 0.35, 0.3, 0.4);
    box(g, 0x202329, 0, 0, 0.88, 0.18, 0.19, 0.48);
    for (let i = 0; i < 4; i++)
      box(g, 0xffba49, 0, 0.06, 0.69 + i * 0.089, 0.2, 0.094, 0.042);
  });
  weapon.position.set(-0.66, 1.02, 0.32);
  captain.add(weapon);
  const wall = figure((g) => {
    box(g, 0x263442, 0, 1.36, 0, 2.28, 2.72, 0.37);
    for (const side of [-1, 1]) {
      box(g, 0x495469, side * 1.06, 1.36, 0.21, 0.16, 2.75, 0.16);
      box(g, 0x121e2b, 0, 1.36 + side * 1.29, 0.23, 2.34, 0.14, 0.15);
    }
    for (let i = -3; i <= 3; i++)
      box(g, 0xfab642, i * 0.26, 2.37, 0.21, 0.12, 0.26, 0.04, -0.48);
    for (let i = 0; i < 3; i++)
      box(g, 0x121d2c, 0, 0.48 + i * 0.14, 0.22, 1.49, 0.07, 0.08);
  });
  group.add(wall);
  const transport = sleigh();
  transport.position.set(1.93, 0, -1.42);
  transport.rotation.y = 0.94;
  const barSpacing = 0.435;
  const bars = figure((g) => {
    for (const side of [-1, 1]) {
      box(g, 0x111b28, side * 1.64, 1.64, 0, 0.24, 3.34, 0.5);
      for (let i = 0; i < 7; i++)
        box(
          g,
          0xe18e26,
          side * 1.64,
          0.31 + i * 0.431,
          0.21,
          0.23,
          0.18,
          0.092,
          side * 0.42,
        );
      box(g, 0x323c47, 0, 1.63 + side * 1.56, 0, 3.44, 0.2, 0.43);
    }
    for (let i = -3; i <= 3; i++)
      if (i) box(g, 0x606b76, i * barSpacing, 1.6, 0, 0.076, 3, 0.09);
  });
  const field = figure((g) => {
    for (let i = 0; i < 5; i++)
      box(g, 0xff3214, 0, 0.44 + i * 0.58, 0.074, 3.15, 0.021, 0.024);
  });
  field.material.emissive.setHex(0xff1a00);
  bars.add(field);
  bars.position.z = 1.22;
  // Leave Santa's face visible between his hands. Restore the center
  // rail in the wider stall so the spacing stays even.
  const centerBar = figure((g) => box(g, 0x606b76, 0, 1.6, 0, 0.076, 3, 0.09));
  bars.add(centerBar);
  const captive = captiveSanta(barSpacing, bars.position.z);
  group.add(captive.group);
  const locks = [-1, 1].map((side) => {
    const mesh = new T.Mesh(
      new T.OctahedronGeometry(0.305),
      new T.MeshBasicMaterial({ color: 0xffc128, toneMapped: false }),
    );
    const ring = new T.Mesh(
      new T.TorusGeometry(0.342, 0.044, 8, 24),
      new T.MeshBasicMaterial({ color: 0xff5315 }),
    );
    mesh.add(ring);
    group.add(mesh);
    return { mesh, side, hp: 5, at: new T.Vector3() };
  });
  const key = new T.PointLight(0xffd7ae, 14, 7);
  key.position.set(0.36, 3.24, 2.27);
  group.add(captain, transport, bars, key);
  const deer = pilot();
  const wings = (["Comet", "Cupid", "Dasher", "Vixen"] as const).map(
    (name, i) => {
      const model = deer.clone();
      const neck = model.getObjectByName("neck")!;
      const hoof = model.getObjectByName("front")!.children[i % 2];
      const beam = tracer(0x4effb9);
      const jet = figure((g) => {
        for (const s of [-1, 1]) {
          box(g, 0x233349, 0.33 * s, 0.92, 0, 0.18, 0.21, 0.92);
          box(g, 0x6bffea, 0.33 * s, 0.92, -0.53, 0.106, 0.1, 0.23);
        }
      });
      const exhaust = figure((g) => {
        for (const s of [-1, 1])
          box(g, 0x52f4ff, 0.33 * s, 0, -0.5, 0.049, 0.04, 1);
      });
      exhaust.position.set(0, 0.92, -0.6);
      exhaust.material.emissive.setHex(0x00ceff);
      exhaust.material.transparent = true;
      exhaust.material.opacity = 0.61;
      model.add(jet, exhaust);
      return {
        name,
        model,
        fidget(time: number, captive: boolean) {
          if (!captive) {
            neck.rotation.set(0, 0, 0);
            hoof.rotation.x = 0;
            return;
          }
          // Stagger short double pawing motions and glances down the lane.
          const t = time * (1.6 + i * 0.19) + i * 2.4;
          const beat = t % (2 * Math.PI);
          const paw = beat < Math.PI ? Math.sin(beat * 2) ** 2 : 0;
          hoof.rotation.x = -0.77 * paw;
          neck.rotation.set(
            0.16 * Math.sin(t * 1.9) - 0.21 * paw,
            0.45 * Math.sin(t + 0.8 * Math.cos(t * 1.4)),
            0.09 * Math.sin(t * 2.2),
          );
        },
        beam,
        exhaust,
        side: i % 2 ? 1 : -1,
        down: 0,
        volley: 0,
        flashUntil: 0,
        shot: 0,
      };
    },
  );
  return {
    group,
    captain,
    captive,
    weapon,
    wall,
    transport,
    bars,
    centerBar,
    locks,
    wings,
    key,
  };
}
