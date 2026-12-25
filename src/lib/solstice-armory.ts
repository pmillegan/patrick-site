import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export function cannon() {
  const base = new T.Group();
  const rotor = new T.Group();
  const metal = (color: number, roughness = 0.35) =>
    new T.MeshStandardMaterial({ color, metalness: 0.58, roughness });
  const steel = metal(0x808891, 0.28),
    black = metal(0x202632),
    blue = metal(0x475164),
    brass = metal(0xbe7c35),
    red = metal(0x9c2927);
  const arc = new T.MeshBasicMaterial({ color: 0x60faff, toneMapped: false });
  const coal = new T.MeshBasicMaterial({ color: 0x06090c });
  const parts = new Map<T.Material, T.BufferGeometry[]>();
  function add(
    geo: T.BufferGeometry,
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    roll = 0,
  ) {
    geo.rotateZ(roll).translate(x, y, z);
    if (!parts.has(mat)) parts.set(mat, []);
    parts.get(mat)!.push(geo.index ? geo.toNonIndexed() : geo);
  }
  function plate(
    m: T.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0.006,
    roll = 0,
  ) {
    add(new RoundedBoxGeometry(w, h, d, 1, r), m, x, y, z, roll);
  }
  function drum(
    m: T.Material,
    x: number,
    y: number,
    z: number,
    r: number,
    length: number,
  ) {
    add(
      new T.CylinderGeometry(r, r, length, 24).rotateX(Math.PI / 2),
      m,
      x,
      y,
      z,
    );
  }
  function bake(group: T.Group) {
    for (const [mat, geos] of parts) {
      group.add(new T.Mesh(mergeGeometries(geos), mat));
      geos.forEach((g) => g.dispose());
    }
    parts.clear();
  }
  // Forward assembly rotates independently of the receiver and sight.
  drum(black, 0, 0, -0.36, 0.054, 0.72);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const x = 0.093 * Math.sin(a),
      y = 0.093 * Math.cos(a);
    drum(steel, x, y, -0.395, 0.034, 0.79);
    drum(black, x, y, -0.472, 0.035, 0.22);
    for (let k = 0; k < 6; k++)
      drum(blue, x, y, -0.15 - k * 0.026, 0.038, 0.012);
    drum(black, x, y, -0.78, 0.043, 0.079);
    drum(arc, x, y, -0.757, 0.044, 0.012);
    drum(coal, x, y, -0.821, 0.032, 0.005);
  }
  for (const z of [-0.089, -0.334, -0.686]) {
    drum(black, 0, 0, z, 0.147, 0.065);
    for (const s of [-1, 1]) drum(steel, 0, 0, z + s * 0.031, 0.149, 0.008);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      plate(
        blue,
        0.148 * Math.sin(a),
        0.148 * Math.cos(a),
        z,
        0.029,
        0.012,
        0.039,
        0.002,
        -a,
      );
    }
  }
  bake(rotor);
  base.add(rotor);
  drum(black, 0, 0, 0.202, 0.18, 0.44);
  for (const z of [0.008, 0.05, 0.263, 0.352, 0.397])
    drum(blue, 0, 0, z, 0.191, 0.022);
  drum(arc, 0, 0, 0.028, 0.184, 0.008);
  plate(black, 0, 0.048, 0.333, 0.364, 0.278, 0.38, 0.039);
  plate(blue, 0, 0.137, 0.294, 0.354, 0.109, 0.29, 0.022);
  plate(black, 0, 0.201, 0.321, 0.159, 0.036, 0.336);
  for (let i = 0; i < 11; i++)
    plate(steel, 0, 0.221, 0.174 + i * 0.026, 0.154, 0.013, 0.014, 0.002);
  for (const s of [-1, 1]) {
    plate(
      steel,
      s * 0.157,
      0.168,
      0.291,
      0.044,
      0.061,
      0.277,
      0.007,
      -s * 0.63,
    );
    plate(red, s * 0.125, 0.191, 0.323, 0.017, 0.012, 0.169);
    for (let i = 0; i < 8; i++) {
      plate(
        coal,
        s * 0.096,
        0.193,
        0.185 + i * 0.026,
        0.024,
        0.011,
        0.013,
        0.002,
      );
    }
    for (const z of [0.178, 0.397])
      add(
        new T.CylinderGeometry(0.009, 0.009, 0.008, 6),
        black,
        s * 0.147,
        0.198,
        z,
      );
    plate(black, s * 0.064, 0.247, 0.085, 0.022, 0.101, 0.081, 0.009);
    plate(arc, s * 0.062, 0.284, 0.13, 0.012, 0.019, 0.004, 0.001);
  }
  plate(blue, 0, 0.295, 0.085, 0.147, 0.017, 0.083, 0.004);
  plate(coal, 0, 0.202, 0.087, 0.145, 0.029, 0.086);
  plate(arc, 0, 0.224, 0.087, 0.008, 0.026, 0.009);
  plate(black, -0.211, -0.03, 0.221, 0.143, 0.135, 0.173, 0.014);
  for (let i = 0; i < 12; i++) {
    const a = i * 0.167;
    const x = -0.239 - 0.179 * Math.sin(a),
      y = -0.226 + 0.189 * Math.cos(a);
    drum(brass, x, y, 0.232, 0.014, 0.128);
    drum(black, x, y, 0.24, 0.015, 0.046);
    drum(steel, x, y, 0.29, 0.016, 0.009);
    drum(red, x, y, 0.151, 0.011, 0.038);
  }
  for (let i = 0; i < 4; i++)
    plate(arc, -0.183, 0.069, 0.183 + 0.029 * i, 0.008, 0.055, 0.013, 0.002);
  bake(base);
  const lamp = new T.PointLight(0x66cfff, 1.42, 1.7, 1.66);
  lamp.position.set(-0.115, 0.317, -0.43);
  base.add(lamp);
  const muzzle = new T.Object3D();
  muzzle.position.set(0, 0.093, -0.827);
  rotor.add(muzzle);
  // Split hoof and a red leather cuff gripping the underside of the receiver.
  const grip = new T.Group();
  const leather = metal(0x472720, 0.78);
  plate(leather, -0.035, -0.37, 0.067, 0.226, 0.31, 0.235, 0.064, -0.23);
  plate(red, -0.02, -0.304, 0.067, 0.268, 0.085, 0.274, 0.025, -0.23);
  plate(brass, -0.024, -0.34, 0.067, 0.269, 0.018, 0.273, 0.008, -0.23);
  for (const z of [0.014, 0.113])
    plate(black, -0.153, -0.158, z, 0.159, 0.168, 0.096, 0.038, 0.38);
  plate(black, -0.059, -0.211, 0.067, 0.256, 0.104, 0.203, 0.037);
  bake(grip);
  base.add(grip);
  return { base, rotor, muzzle, lamp, grip };
}
