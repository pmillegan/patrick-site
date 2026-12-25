import * as T from "three";
import { box, figure } from "./solstice-models";

export const sectors = [
  "Freight intake",
  "Foundry",
  "Detention",
  "Power core",
  "Launch bay",
];
export const flank = [0, -1, 0, 1, 0];
export const coverNames = [
  "Duck behind the barricade",
  "Slip behind the left wall",
  "Drop behind the wreckage",
  "Slide behind the right pillar",
  "Duck behind the engine",
];
export const sectorDepth = 22;
export const hallDoor = { x: -5.6, z: 11.85, opens: 0.86, clear: 2.1 };
export const powerCut = 3.49;

function stencil(text: string) {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 192;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#121a20";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.font = "900 81px system-ui";
  ctx.textAlign = "center";
  ctx.fillStyle = "#d9e6de";
  ctx.fillText(text.toUpperCase(), 512, 128, 950);
  ctx.fillStyle = "#ed3925";
  ctx.fillRect(0, 177, 1024, 15);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return new T.Mesh(
    new T.PlaneGeometry(4.7, 0.88),
    new T.MeshBasicMaterial({ map }),
  );
}

export function bunker() {
  const root = new T.Group();
  // A blind left turn keeps the loading bay out of sight from the open door.
  const passage = new T.Group();
  const hall = figure((g) => {
    box(g, 0x252c37, -3.42, -0.08, 11.85, 9.3, 0.16, 2.6);
    box(g, 0x131823, -3.42, 2.7, 11.85, 9.3, 0.2, 2.6);
    box(g, 0x273447, -3.42, 1.3, 13.06, 9.3, 2.6, 0.18);
    box(g, 0x253042, -4.55, 1.3, 10.63, 7, 2.6, 0.18);
    box(g, 0x253042, 1.13, 1.3, 11.85, 0.18, 2.6, 2.6);
    for (let i = 0; i < 6; i++) {
      const x = -6.4 + i * 1.3;
      box(g, 0x465361, x, 2.53, 11.85, 0.12, 0.15, 2.42);
      box(g, 0x394354, x, 0.006, 11.85, 0.03, 0.012, 2.24);
      for (const side of [-1, 1]) {
        if (side < 0 && x > -1) continue;
        box(g, 0x495868, x, 1.27, 11.85 + side * 1.08, 0.14, 2.54, 0.14);
        box(g, 0x8b4326, x, 0.23, 11.85 + side * 0.99, 0.17, 0.46, 0.08);
      }
    }
    for (const y of [0.61, 0.74, 2.28]) {
      box(g, 0x596571, -4.55, y, 10.84, 7, 0.068, 0.078);
      box(g, 0x596571, -3.42, y, 12.86, 9.3, 0.068, 0.078);
    }
    for (const side of [-1, 1]) {
      box(g, 0x936221, -3.86, 0.02, 11.85 + side * 0.79, 6, 0.014, 0.044);
      box(
        g,
        0x936221,
        side * 0.84,
        0.023,
        11.64 + side * 0.39,
        0.044,
        0.014,
        1.24 + side * 0.78,
      );
      box(g, 0x171d27, side * 1.07, 1.3, 10.7, 0.24, 2.6, 0.32);
      for (let i = 0; i < 9; i++)
        box(
          g,
          0xe19227,
          side * 0.941,
          0.27 + i * 0.25,
          10.71,
          0.028,
          0.099,
          0.286,
        ).rotation.x = 0.45;
    }
    // A parcel knocked sideways against the wall below the damaged sign.
    box(g, 0xb12627, 0.54, 0.24, 12.42, 0.45, 0.48, 0.55);
    box(g, 0xffcf69, 0.54, 0.24, 12.42, 0.46, 0.49, 0.075);
    box(g, 0xffcf69, 0.54, 0.24, 12.42, 0.46, 0.084, 0.56);
    box(g, 0x146157, 0.42, 0.15, 11.9, 0.46, 0.3, 0.41).rotation.y = -0.36;
    box(g, 0x1d2230, 0.55, 2.36, 12.4, 0.09, 0.78, 0.07, -0.48);
  });
  const sign = stencil("←   LAUNCH PAD");
  sign.scale.setScalar(0.4);
  sign.position.set(1.01, 1.65, 11.85);
  sign.rotation.y = -Math.PI / 2;
  const warning = stencil("LOCKDOWN");
  warning.material.color.setHex(0xff432b);
  warning.scale.copy(sign.scale);
  warning.position.copy(sign.position);
  warning.rotation.copy(sign.rotation);
  passage.add(warning);
  const markers = figure((g) => {
    for (let i = 0; i < 5; i++) {
      const x = -6.4 + i * 1.3;
      for (const side of [-1, 1])
        box(g, 0xff1b09, x, 0.45, 11.85 + side * 0.945, 0.105, 0.046, 0.056);
    }
  });
  markers.material.emissive.setHex(0xff2106);
  const strips = figure((g) => {
    for (const x of [-4.36, -1.76, 0.42])
      box(g, 0xb1deff, x, 2.57, 11.85, 0.16, 0.08, 1.38);
  });
  const emergency = new T.PointLight(0x96dfff, 0, 5);
  passage.add(hall, markers, strips, sign, emergency);
  root.add(passage);

  const deck = figure((g) => {
    box(g, 0x242c36, 0, -0.1, 0, 15, 0.18, 22);
    box(g, 0x111827, 0, 6, 0, 15, 0.25, 22);
    for (let i = 0; i < 11; i++) {
      const z = i * 2 - 10;
      box(g, 0x454e59, 0, 0, z, 6, 0.03, 1.96);
      for (const s of [-1, 1]) {
        box(g, 0x23313f, s * 7.25, 3, z, 0.27, 6, 2);
        box(g, 0x16191c, s * 3.24, 0, z, 0.43, 0.05, 2);
        for (let j = 0; j < 8; j++)
          box(
            g,
            0x52565c,
            s * 3.24,
            0.026,
            z - 0.92 + j * 0.25,
            0.41,
            0.011,
            0.064,
          );
        box(g, 0xbe831f, s * 2.92, 0.018, z, 0.043, 0.007, 1.88);
        box(g, 0x36404d, s * 6.89, 2.76, z, 0.32, 4.83, 1.76);
        for (const y of [1, 1.35, 4.28])
          box(g, 0x6b757e, s * 6.54, y, z, 0.26, 0.156, 2);
      }
    }
    for (let i = 0; i < 5; i++) {
      const z = 9 - i * 4.4;
      box(g, 0x323f4c, 0, 5.6, z, 14, 0.37, 0.42);
      for (const s of [-1, 1]) {
        box(g, 0x384657, s * 6.19, 2.51, z, 0.47, 5.02, 0.48);
        box(g, 0x58616e, s * 5.11, 4.56, z, 0.39, 3.34, 0.42, 0.81 * s);
        box(g, 0x782728, s * 5.76, 2.2, z, 0.206, 0.64, 0.47);
        box(g, 0x424d5a, s * 2.49, 5.41, z, 0.51, 0.216, 4.4);
      }
    }
  });
  const rails = figure((g) => {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 11; i++) {
        box(g, 0xc32616, s * 3.53, 0.037, i * 2 - 10, 0.041, 0.024, 1.72);
      }
      for (let i = 0; i < 5; i++) {
        const z = 9 - i * 4.4;
        box(g, 0xff3125, s * 5.61, 2.2, z, 0.098, 0.42, 0.277);
        box(g, 0x9ae7ff, s * 2.49, 5.28, z, 0.114, 0.04, 2.22);
      }
    }
  });
  const strip = new T.Mesh(
    rails.geometry,
    new T.MeshBasicMaterial({ vertexColors: true }),
  );
  const gate = figure((g) => {
    for (let i = 0; i < 10; i++)
      box(g, 0x394450, 0, 0.29 + i * 0.58, 0, 14.5, 0.563, 0.26);
    for (const s of [-1, 1]) {
      box(g, 0x171e25, s * 3, 2.88, 0.126, 0.41, 5.76, 0.126);
      for (let j = 0; j < 9; j++)
        box(
          g,
          0xdd7b15,
          s * 3,
          0.33 + j * 0.63,
          0.21,
          0.38,
          0.21,
          0.04,
          -s * 0.53,
        );
    }
  });
  const crate = figure((g) => {
    box(g, 0x26373b, 0, 0.67, 0, 1.72, 1.34, 1.41);
    for (const s of [-1, 1]) {
      box(g, 0x687477, s * 0.67, 0.67, 0, 0.105, 1.39, 1.48);
      box(g, 0x171d22, 0, 0.67 + s * 0.51, 0.724, 1.8, 0.138, 0.06);
    }
    for (let i = 0; i < 5; i++)
      box(
        g,
        0xc08a3f,
        (i - 2) * 0.175,
        0.66,
        0.719,
        0.066,
        0.345,
        0.036,
        -0.36,
      );
  });
  const barriers: T.Group[] = [];
  for (const [i, name] of sectors.entries()) {
    const bay = new T.Group();
    bay.position.z = -i * sectorDepth;
    bay.add(deck.clone(), strip.clone());
    const door = new T.Group();
    door.add(gate.clone());
    const sign = stencil("NP   /   0" + (i + 1) + "   " + name);
    sign.position.set(0, 4.45, 0.19);
    door.add(sign);
    door.position.z = -10.86;
    bay.add(door);
    barriers.push(door);
    for (const s of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const cargo = crate.clone();
        cargo.position.set(
          s * (j === 1 && i === 0 ? 3.3 : 5.64),
          0,
          4 - j * 5.6,
        );
        cargo.rotation.y = s * 0.18;
        bay.add(cargo);
      }
    }
    const cargo = figure((g) => {
      for (const side of [-1, 1]) {
        for (let j = 0; j < 6; j++) {
          const x = side * (4.78 + Math.sin(j + i) * 0.63);
          const z = 1.75 - j * 1.82;
          const height = 0.47 + ((i + j) % 3) * 0.21;
          box(
            g,
            j % 2 ? 0xb52129 : 0x16755a,
            x,
            height / 2,
            z,
            0.62,
            height,
            0.628,
          );
          box(g, 0xf2bd61, x, height / 2, z, 0.089, height + 0.01, 0.642);
          box(g, 0xf2bd61, x, height / 2, z, 0.64, height + 0.01, 0.075);
        }
        for (let j = 0; j < i; j++) {
          const x = side * 5.43,
            z = -8 + j * 3.43;
          box(g, 0x263441, x, 1.97, z, 0.747, 3.94, 0.827);
          for (let k = 0; k < 6; k++)
            box(g, 0x92472c, x, 1.41 + k * 0.32, z, 0.792, 0.081, 0.876);
        }
      }
    });
    bay.add(cargo);
    // Severed overhead cables and abandoned parcels along the loading lanes.
    for (let j = 0; j < 3; j++) {
      const z = 1 - j * 4.4;
      const curve = new T.CatmullRomCurve3([
        new T.Vector3(-6, 5.35, z),
        new T.Vector3(-3.38, 4.1 - j * 0.343, z + 0.38),
        new T.Vector3(1.14 + i * 0.57, 5.34, z),
      ]);
      bay.add(
        new T.Mesh(
          new T.TubeGeometry(curve, 18, 0.048, 6),
          new T.MeshStandardMaterial({ color: 0x0b0b11 }),
        ),
      );
    }
    if (i === 1 || i === 3) {
      const machinery = figure((g) => {
        for (const side of [-1, 1]) {
          for (let j = 0; j < 4; j++) {
            const x = side * 5.48,
              z = 4 - j * 4;
            box(g, 0x263647, x, 2.71, z, 1.57, 5.45, 1.65);
            for (let k = 0; k < 10; k++)
              box(g, 0x677789, x, 1.06 + k * 0.41, z, 1.71, 0.155, 1.84);
          }
        }
      });
      const glow = figure((g) => {
        for (const side of [-1, 1]) {
          for (let j = 0; j < 4; j++) {
            box(g, 0xeeeeee, side * 4.61, 2.85, 4 - j * 4, 0.05, 3.87, 0.18);
            box(g, 0xeeeeee, side * 5.48, 2.85, 4.94 - j * 4, 0.5, 3.87, 0.05);
          }
        }
      });
      glow.material.emissive.setHex(i === 1 ? 0xff5b02 : 0x009bff);
      bay.add(machinery, glow);
    }
    if (i === 2) {
      bay.add(
        figure((g) => {
          for (let j = 0; j < 12; j++) {
            const x = (j % 2 ? 1 : -1) * (4.82 + (j % 3) * 0.4);
            box(g, 0x556171, x, 0.18, 6 - j * 1.31, 1.57, 1.32, 1.83, j * 0.37);
          }
          box(g, 0x755442, -3.7, 3.97, -1, 5, 0.41, 0.68, -0.49);
          box(g, 0x394453, 3.7, 3.34, -4, 0.48, 5.26, 0.55, 0.48);
        }),
      );
    }
    root.add(bay);
  }
  const cover = figure((g) => {
    box(g, 0x202931, 0, 0.53, 0, 10.4, 1.06, 0.41);
    box(g, 0x657386, 0, 1.074, 0, 10.44, 0.067, 0.482);
    for (let i = -13; i <= 13; i++)
      box(g, 0xaa6430, i * 0.38, 0.847, 0.21, 0.177, 0.283, 0.018, -0.47);
  });
  const wall = figure((g) => {
    box(g, 0x273344, 0, 2.79, 0, 4.6, 5.6, 0.94);
    for (const side of [-1, 1]) {
      box(g, 0x687580, side * 2.17, 2.79, 0.46, 0.25, 5.6, 0.21);
      for (let i = 0; i < 14; i++)
        box(
          g,
          0xe5851d,
          side * 2.17,
          i * 0.34,
          0.58,
          0.227,
          0.14,
          0.05,
          -side * 0.49,
        );
    }
  });
  const wreck = figure((g) => {
    for (let i = -6; i <= 6; i++) {
      box(g, 0x4b4e55, i * 0.77, 0.25, 0, 1.17, 1.15, 0.72, Math.sin(i) * 0.64);
    }
    box(g, 0x985334, 0, 0.988, 0, 9.9, 0.21, 0.29, 0.041);
    box(g, 0x2a313a, -0.91, 0.74, 0.21, 5, 0.31, 0.18, -0.15);
  });
  const engine = figure((g) => {
    box(g, 0x432127, 0, 0.49, 0, 10, 0.98, 0.66);
    for (let i = -11; i <= 11; i++) {
      box(g, 0x1b2129, i * 0.414, 0.63, 0, 0.27, 0.94, 0.78);
      box(g, 0xb88a46, i * 0.414, 0.97, 0.4, 0.19, 0.09, 0.04);
    }
  });
  root.add(cover, wall, wreck, engine);
  const alarm = new T.PointLight(0xff1909, 80, 12);
  const rim = new T.PointLight(0x66caff, 95, 14);
  root.add(alarm, rim);
  return {
    root,
    passage,
    lightHall(t: number) {
      const since = t - powerCut;
      const mains = since < 0 || (since > 0.08 && since < 0.16);
      const alarmOn = since > 0.28;
      const pulse = 0.5 + 0.5 * Math.cos(since * 7);
      strips.material.emissive.setHex(mains ? 0x87cfff : 0x190909);
      emergency.position.set(mains ? -2.7 : 0, 2.22, 11.85);
      emergency.color.setHex(mains ? 0x99d6ff : 0xff2408);
      emergency.intensity = mains ? 5.8 : alarmOn ? 2.6 + 9 * pulse : 0;
      // The impact knocks the wall display off level.
      const tilt = Math.max(0, since);
      sign.rotation.x = warning.rotation.x =
        -0.085 * (1 - Math.exp(-4 * tilt) * Math.cos(14 * tilt));
      sign.visible = mains;
      warning.visible = alarmOn;
      markers.material.emissiveIntensity = alarmOn ? 0.45 + 1.4 * pulse : 0.28;
    },
    update(
      time: number,
      sector: number,
      z: number,
      advance: number,
      inCombat = true,
    ) {
      cover.position.z = 8 - sector * sectorDepth - 1.42;
      const active = inCombat && !advance;
      wall.position.set(flank[sector] * 3.12, 0, cover.position.z);
      wreck.position.z = engine.position.z = cover.position.z;
      wall.visible = active && !!flank[sector];
      cover.visible = active && sector === 0;
      wreck.visible = active && sector === 2;
      engine.visible = active && sector === 4;
      for (const [i, gate] of barriers.entries())
        gate.position.y = i < sector ? 6.5 : i === sector ? advance * 18 : 0;
      alarm.position.set(4.86, 2.6, z - 10);
      alarm.intensity = 21 + 80 * Math.pow(0.5 + 0.5 * Math.sin(time * 5), 3);
      rim.color.setHex(
        [0x66caff, 0xffbb66, 0x36ffe0, 0x7095ff, 0xff9d62][sector],
      );
      rim.position.set(-3.1, 4.4, z - 8.6);
    },
  };
}
