import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const red = 0xc52237,
  cream = 0xfff2d4,
  gold = 0xffb93e,
  ink = 0x142334;
const brass = 0xb66b28,
  pine = 0x125059,
  ice = 0x92dcff;
const paintHolder = new T.MeshBasicMaterial();
const cube = new T.BoxGeometry();
const sphere = new T.SphereGeometry(1, 14, 10);
const cone = new T.ConeGeometry(1, 1, 12);
const cylinder = new T.CylinderGeometry(1, 1, 1, 12);

// Bake the little painted wooden figures into a single draw call per moving part.
export function figure(draw: (root: T.Group) => void) {
  // The server replays transforms and hit tests without baking render geometry.
  if (typeof document === "undefined")
    return new T.Mesh(cube, new T.MeshStandardMaterial());
  const root = new T.Group();
  draw(root);
  root.updateMatrixWorld();
  const pieces: T.BufferGeometry[] = [];
  for (const child of root.children) {
    if (!(child instanceof T.Mesh)) continue;
    const geo = child.geometry.clone().applyMatrix4(child.matrixWorld);
    const count = geo.getAttribute("position").count;
    const colors = new Float32Array(count * 3);
    const paint = new T.Color(child.userData.paint);
    for (let i = 0; i < count; i++) paint.toArray(colors, i * 3);
    geo.setAttribute("color", new T.BufferAttribute(colors, 3));
    pieces.push(geo);
  }
  const geometry = mergeGeometries(pieces);
  pieces.forEach((piece) => piece.dispose());
  return new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
  );
}

function part(
  root: T.Group,
  geo: T.BufferGeometry,
  paint: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const mesh = new T.Mesh(geo, paintHolder);
  mesh.userData.paint = paint;
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  root.add(mesh);
  return mesh;
}

export function box(
  root: T.Group,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  roll = 0,
) {
  const mesh = part(root, cube, color, x, y, z, w, h, d);
  mesh.rotation.z = roll;
  return mesh;
}

function oval(
  root: T.Group,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h = w,
  d = w,
) {
  return part(root, sphere, color, x, y, z, w, h, d);
}

function rod(
  root: T.Group,
  color: number,
  x: number,
  y: number,
  z: number,
  radius: number,
  length: number,
) {
  return part(root, cylinder, color, x, y, z, radius, length, radius);
}

// Horizontal elliptical sections, from bottom to top. Offsetting successive
// rings gives the coat, muscles and beard a continuous sculpted silhouette.
type Section = [y: number, x: number, z: number, width: number, depth: number];

function sculpt(g: T.Group, color: number, profile: Section[]) {
  const positions: number[] = [];
  const indices: number[] = [];
  const sides = 24;
  for (const [row, [y, x, z, w, d]] of profile.entries()) {
    for (let j = 0; j < sides; j++) {
      const a = (j * Math.PI * 2) / sides;
      positions.push(x + w * Math.cos(a), y, z + d * Math.sin(a));
      if (!row) continue;
      const i = row * sides + j;
      const next = row * sides + ((j + 1) % sides);
      indices.push(i - sides, i, next, next, next - sides, i - sides);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute(
    "uv",
    new T.Float32BufferAttribute(
      new Float32Array((positions.length / 3) * 2),
      2,
    ),
  );
  geo.computeVertexNormals();
  return part(g, geo, color, 0, 0, 0, 1, 1, 1);
}

const leather = 0x151621;
const snowWhite = 0xfff9ec;
const skin = 0xcf7646;

function santaArm(g: T.Group, s: number) {
  // Deltoid, triceps and biceps meet at a bent elbow. The hands turn inward.
  sculpt(g, skin, [
    [1.03, 0.682 * s, 0.044, 0, 0],
    [1.105, 0.69 * s, 0.026, 0.137, 0.14],
    [1.26, 0.646 * s, 0.013, 0.152, 0.177],
    [1.45, 0.586 * s, 0, 0.168, 0.19],
    [1.55, 0.56 * s, 0, 0.105, 0.125],
  ]);
  oval(g, 0xe08b56, s * 0.57, 1.529, 0.003, 0.202, 0.199, 0.217).rotation.z =
    -s * 0.36;
  oval(g, 0xe28b53, s * 0.638, 1.325, 0.115, 0.14, 0.205, 0.129).rotation.z =
    -s * 0.342;
  oval(g, 0xb6603a, s * 0.7, 1.304, -0.076, 0.098, 0.192, 0.124).rotation.z =
    -s * 0.365;
  sculpt(g, 0xd9804c, [
    [0.828, 0.683 * s, 0.237, 0.086, 0.094],
    [0.967, 0.713 * s, 0.188, 0.126, 0.141],
    [1.091, 0.714 * s, 0.119, 0.156, 0.158],
    [1.183, 0.692 * s, 0.104, 0.138, 0.117],
    [1.267, 0.668 * s, 0.108, 0, 0],
  ]);
  oval(g, 0xed9c63, 0.68 * s, 1.059, 0.232, 0.069, 0.153, 0.054).rotation.z =
    -s * 0.22;
  const cuff = rod(g, leather, s * 0.686, 0.887, 0.242, 0.139, 0.191);
  cuff.rotation.x = -0.41;
  for (const t of [-1, 1]) {
    rod(
      g,
      gold,
      s * 0.686,
      0.887 + t * 0.074,
      0.242 - t * 0.032,
      0.144,
      0.015,
    ).rotation.x = -0.41;
  }
  oval(g, leather, 0.646 * s, 0.731, 0.312, 0.143, 0.153, 0.139);
  oval(g, 0x34262a, 0.548 * s, 0.76, 0.368, 0.065, 0.092, 0.065).rotation.z =
    -s * 0.57;
  for (let k = 0; k < 4; k++) {
    const x = (0.567 + k * 0.052) * s;
    oval(g, 0x292637, x, 0.693 + 0.009 * k, 0.42, 0.032, 0.068, 0.039);
    oval(g, brass, x, 0.732 + 0.009 * k, 0.451, 0.017);
  }
}

function santaHead(g: T.Group) {
  oval(g, 0xd7d5d1, 0, 2.038, -0.044, 0.329, 0.321, 0.298);
  oval(g, 0xe29a67, 0, 2.061, 0.033, 0.284, 0.292, 0.269);
  oval(g, 0xe0e0da, 0, 1.871, 0.14, 0.296, 0.252, 0.201);
  for (const s of [-1, 1]) {
    oval(g, 0xd78255, s * 0.27, 2.043, 0.052, 0.059, 0.084, 0.058);
    oval(
      g,
      snowWhite,
      s * 0.268,
      2.022,
      0.102,
      0.046,
      0.161,
      0.079,
    ).rotation.z = s * 0.225;
    oval(g, 0xe3976c, s * 0.163, 2.024, 0.207, 0.103, 0.076, 0.066);
    // Swept silver locks and a curled handlebar moustache.
    for (let i = 0; i < 3; i++) {
      const x = s * (0.054 + i * 0.082);
      const low = 1.436 + i * 0.097;
      const z = 0.417 - i * 0.045;
      sculpt(g, i === 1 ? 0xe9e6e0 : snowWhite, [
        [low, x * 0.65, z + 0.044, 0, 0],
        [low + 0.098, x * 0.84, z - 0.004, 0.064, 0.056],
        [low + 0.216, x, z - 0.034, 0.095, 0.099],
        [1.931, x, z - 0.089, 0.092, 0.103],
        [2.018, x, z - 0.107, 0.041, 0.037],
      ]);
    }
    oval(g, 0xfffcf6, 0.118 * s, 1.96, 0.347, 0.154, 0.061, 0.071).rotation.z =
      -s * 0.29;
    oval(
      g,
      snowWhite,
      0.254 * s,
      1.938,
      0.316,
      0.085,
      0.027,
      0.048,
    ).rotation.z = s * 0.378;
    // Dark aviators with brass rims, double bridge and reflected sky.
    const lens = (
      paint: number,
      w: number,
      h: number,
      z: number,
      d: number,
    ) => {
      const glass = oval(g, paint, s * 0.133, 2.112, z, w, h, d);
      glass.rotation.set(0, s * 0.31, s * 0.158);
    };
    lens(0xd39943, 0.15, 0.111, 0.266, 0.049);
    lens(0x080f1a, 0.138, 0.1, 0.28, 0.045);
    lens(0x22374a, 0.13, 0.056, 0.287, 0.041);
    oval(
      g,
      0x8ca5b5,
      s * 0.133 - 0.029,
      2.142,
      0.329,
      0.049,
      0.008,
      0.004,
    ).rotation.set(0, s * 0.31, 0.45);
    box(g, leather, 0.273 * s, 2.144, 0.126, 0.025, 0.029, 0.207).rotation.y =
      -s * 0.14;
    oval(
      g,
      snowWhite,
      0.132 * s,
      2.216,
      0.243,
      0.159,
      0.032,
      0.046,
    ).rotation.z = s * 0.203;
  }
  sculpt(g, snowWhite, [
    [1.416, 0, 0.481, 0, 0],
    [1.579, 0, 0.441, 0.064, 0.058],
    [1.77, 0, 0.405, 0.081, 0.069],
    [1.925, 0, 0.371, 0.04, 0.048],
  ]);
  box(g, gold, 0, 2.169, 0.311, 0.112, 0.011, 0.017);
  box(g, gold, 0, 2.122, 0.315, 0.071, 0.018, 0.02);
  oval(g, 0xd7754d, 0, 2.035, 0.327, 0.079, 0.068, 0.081);
  // The crown folds over and hangs beside the head.
  sculpt(g, 0xd11122, [
    [2.269, 0, 0, 0.326, 0.291],
    [2.373, 0.013, 0, 0.305, 0.267],
    [2.465, 0.052, 0, 0.279, 0.221],
    [2.553, 0.139, -0.013, 0.217, 0.163],
    [2.612, 0.194, -0.016, 0.131, 0.093],
    [2.633, 0.215, -0.019, 0, 0],
  ]);
  sculpt(g, red, [
    [2.236, 0.445, -0.024, 0.03, 0.027],
    [2.382, 0.398, -0.029, 0.076, 0.081],
    [2.508, 0.327, -0.021, 0.098, 0.11],
    [2.593, 0.248, -0.018, 0.089, 0.081],
    [2.62, 0.226, -0.014, 0, 0],
  ]);
  oval(g, snowWhite, 0.445, 2.21, -0.026, 0.105);
  oval(g, cream, 0, 2.31, 0, 0.364, 0.082, 0.33);
  for (let j = 0; j < 20; j++) {
    const a = (j * Math.PI) / 10;
    oval(
      g,
      snowWhite,
      0.3 * Math.sin(a),
      2.31,
      0.262 * Math.cos(a),
      0.073,
      0.074,
      0.071,
    );
  }
}

export function santa(pose: "standing" | "captive" = "standing") {
  return figure((g) => {
    // A tapered black compression shirt inside an open, fur-lined flight vest.
    sculpt(g, leather, [
      [0.885, 0, 0, 0.31, 0.215],
      [1.053, 0, 0, 0.314, 0.22],
      [1.32, 0, 0, 0.43, 0.257],
      [1.56, 0, 0, 0.534, 0.282],
      [1.689, 0, 0, 0.434, 0.228],
      [1.817, 0, 0, 0.17, 0.158],
    ]);
    sculpt(g, 0x9f1125, [
      [0.85, 0, -0.09, 0.321, 0.163],
      [1.05, 0, -0.097, 0.306, 0.168],
      [1.56, 0, -0.11, 0.471, 0.204],
      [1.708, 0, -0.077, 0.364, 0.162],
      [1.753, 0, -0.053, 0.189, 0.11],
    ]);
    oval(g, red, 0, 0.823, 0, 0.351, 0.213, 0.221);
    for (const s of [-1, 1]) {
      oval(
        g,
        0x262933,
        0.196 * s,
        1.501,
        0.17,
        0.243,
        0.153,
        0.131,
      ).rotation.z = s * 0.126;
      for (let i = 0; i < 3; i++)
        oval(
          g,
          0x22242e,
          0.094 * s,
          1.111 + i * 0.097,
          0.207 + i * 0.013,
          0.098,
          0.064,
          0.045,
        );
      sculpt(g, red, [
        [0.855, 0.292 * s, 0, 0.095, 0.218],
        [1.03, 0.285 * s, 0, 0.084, 0.246],
        [1.332, 0.327 * s, 0, 0.134, 0.28],
        [1.55, 0.401 * s, 0, 0.132, 0.262],
        [1.702, 0.362 * s, 0, 0.117, 0.208],
        [1.752, 0.301 * s, 0, 0, 0],
      ]);
      oval(g, cream, 0.355 * s, 1.676, 0.094, 0.189, 0.105, 0.172).rotation.z =
        -s * 0.49;
      box(g, gold, 0.234 * s, 1.252, 0.285, 0.019, 0.457, 0.022, s * -0.142);
      for (let i = 0; i < 3; i++)
        oval(g, gold, 0.293 * s, 1.133 + i * 0.107, 0.269, 0.017);
      if (pose === "standing") santaArm(g, s);
      oval(g, 0xa60e21, 0.22 * s, 0.683, 0, 0.179, 0.336, 0.193).rotation.z =
        s * 0.219;
      rod(g, leather, 0.282 * s, 0.303, 0, 0.155, 0.408).rotation.z = s * 0.12;
      oval(g, cream, 0.259 * s, 0.497, 0, 0.178, 0.07, 0.19);
      oval(
        g,
        leather,
        0.293 * s,
        0.115,
        0.077,
        0.169,
        0.126,
        0.259,
      ).rotation.y = s * 0.202;
      box(g, gold, 0.292 * s, 0.279, 0.152, 0.094, 0.052, 0.027);
    }
    oval(g, leather, 0, 0.963, 0, 0.389, 0.1, 0.273);
    box(g, gold, 0, 0.963, 0.279, 0.276, 0.159, 0.045);
    box(g, leather, 0, 0.963, 0.306, 0.222, 0.113, 0.021);
    for (const a of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
      oval(
        g,
        gold,
        0,
        0.963,
        0.324,
        0.013,
        Math.abs(a) === Math.PI / 4 ? 0.045 : 0.061,
        0.012,
      ).rotation.z = a;
    }
    if (pose === "standing") santaHead(g);
  });
}

// Keep the gloves wrapped around the same two bars as Santa leans and pulls.
export function captiveSanta(barSpacing: number, barZ: number) {
  const group = new T.Group();
  const body = santa("captive");
  body.position.set(0, 0.025, 0.45);
  const head = figure(santaHead);
  head.geometry.translate(0, -1.81, 0);
  head.position.y = 1.81;
  body.add(head);
  group.add(body);

  const length = 0.436;
  const arms = [-1, 1].map((side) => {
    const upper = figure((g) => {
      oval(g, 0xe08b56, 0, 0, 0, 0.196, 0.193, 0.202);
      oval(g, skin, 0, length * 0.51, 0, 0.165, 0.284, 0.161);
    });
    const lower = figure((g) => {
      oval(g, 0xd9804c, 0, 0.125, 0, 0.146, 0.255, 0.148);
      rod(g, leather, 0, 0.314, 0, 0.137, 0.178);
      for (const y of [0.242, 0.371]) rod(g, gold, 0, y, 0, 0.14, 0.021);
    });
    const glove = figure((g) => {
      oval(g, leather, side * 0.035, 0, -0.055, 0.147, 0.155, 0.13);
      for (let i = 0; i < 4; i++) {
        const y = 0.093 - i * 0.062;
        oval(g, 0x352f39, 0, y, 0.066, 0.102, 0.037, 0.056);
        oval(g, brass, side * 0.038, y, 0.118, 0.017);
      }
      oval(g, leather, -side * 0.087, 0.06, 0.025, 0.049, 0.091, 0.056);
    });
    glove.position.set(side * barSpacing, 1.86 + side * 0.055, barZ);
    group.add(upper, lower, glove);
    return { upper, lower, glove, side };
  });
  const up = new T.Vector3(0, 1, 0);
  const reach = new T.Vector3();
  const bend = new T.Vector3();
  return {
    group,
    animate(t: number, calling: boolean) {
      const pull = Math.sin(4.2 * t + 0.75 * Math.sin(2.1 * t));
      const effort = calling ? 1 : 0.55;
      body.rotation.set(
        0.045 + effort * 0.058 * pull,
        0,
        0.056 * Math.sin(2.2 * t),
      );
      head.rotation.set(
        -body.rotation.x - 0.1 * effort * Math.cos(6.4 * t),
        0.28 * Math.sin(2.45 * t),
        -body.rotation.z * 0.6,
      );
      body.updateMatrix();
      for (const { side, upper, lower, glove } of arms) {
        const shoulder = upper.position
          .set(side * 0.56, 1.53, 0)
          .applyMatrix4(body.matrix);
        const hand = glove.position;
        // The elbow lies on the circle halfway between shoulder and grip.
        reach.subVectors(hand, shoulder);
        const radius = Math.sqrt(
          Math.max(0, length ** 2 - reach.lengthSq() / 4),
        );
        bend.set(side, -1, 0).projectOnPlane(reach).setLength(radius);
        const elbow = lower.position.lerpVectors(shoulder, hand, 0.5).add(bend);
        upper.quaternion.setFromUnitVectors(
          up,
          reach.subVectors(elbow, shoulder).normalize(),
        );
        lower.quaternion.setFromUnitVectors(
          up,
          reach.subVectors(hand, elbow).normalize(),
        );
      }
    },
  };
}

export function pilot() {
  const fur = 0xa15830;
  const body = figure((g) => {
    oval(g, fur, 0, 0.81, 0, 0.37, 0.4, 0.63);
    oval(g, cream, 0, 0.85, -0.58, 0.15, 0.175, 0.13);
    for (const side of [-1, 1])
      box(g, 0xa32536, side * 0.235, 0.98, 0, 0.08, 0.08, 1.07);
  });
  const head = figure((g) => {
    oval(g, fur, 0, 1.16, 0.43, 0.265, 0.52, 0.27).rotation.x = 0.2;
    oval(g, 0x0aa7a7, 0, 1.24, 0.44, 0.322, 0.115, 0.319);
    oval(g, fur, 0, 1.62, 0.57, 0.355, 0.344, 0.353);
    oval(g, 0xfcd297, 0, 1.5, 0.815, 0.236, 0.182, 0.199);
    oval(g, ink, 0, 1.57, 0.982, 0.107, 0.073, 0.065);
    oval(g, 0x492c28, 0, 1.81, 0.52, 0.39, 0.224, 0.378);
    for (const s of [-1, 1]) {
      oval(g, fur, s * 0.384, 1.797, 0.547, 0.195, 0.081, 0.086).rotation.z =
        s * 0.56;
      oval(g, gold, s * 0.158, 1.719, 0.863, 0.166, 0.141, 0.056);
      oval(g, 0x063655, s * 0.158, 1.719, 0.89, 0.136, 0.11, 0.055);
      oval(g, ice, s * 0.129, 1.752, 0.941, 0.046, 0.018, 0.009).rotation.z =
        0.6;
      rod(g, brass, s * 0.32, 2.135, 0.487, 0.046, 0.635).rotation.z =
        -s * 0.37;
      rod(g, brass, s * 0.495, 2.227, 0.487, 0.04, 0.33).rotation.z = -s * 0.88;
      rod(g, brass, s * 0.277, 2.261, 0.487, 0.037, 0.31).rotation.z =
        s * 0.246;
      rod(g, brass, s * 0.597, 2.39, 0.487, 0.039, 0.193);
    }
    oval(g, gold, 0, 1.944, 0.785, 0.126);
    oval(g, 0xfffac0, 0, 1.944, 0.862, 0.09);
  });
  head.name = "neck";
  head.position.set(0, 1.04, 0.38);
  head.geometry.translate(0, -1.04, -0.38);
  body.add(head);
  for (const z of [-0.37, 0.37]) {
    const legs = new T.Group();
    legs.position.set(0, 0.758, z);
    legs.name = z < 0 ? "hind" : "front";
    const leg = figure((g) => {
      rod(g, fur, 0, -0.35, 0, 0.085, 0.7);
      rod(g, ink, 0, -0.653, 0, 0.108, 0.176);
    });
    const other = leg.clone();
    leg.position.x = -0.19;
    other.position.x = 0.19;
    legs.add(leg, other);
    body.add(legs);
  }
  return body;
}

export function stride(
  model: T.Object3D,
  t: number,
  flying: boolean,
  runway = 0,
) {
  const gallop = 0.69 * Math.sin(t);
  model.getObjectByName("hind")!.rotation.x = flying
    ? T.MathUtils.lerp(0.98 + 0.32 * Math.sin(t), gallop, runway)
    : 0;
  model.getObjectByName("front")!.rotation.x = flying
    ? T.MathUtils.lerp(-0.73 + 0.55 * Math.cos(t), -gallop, runway)
    : 0;
}

export function sleigh() {
  return figure((g) => {
    box(g, red, 0, 0.601, 0, 1.49, 0.535, 2.69);
    box(g, 0x70213a, 0, 0.952, 0.18, 1.44, 0.218, 2);
    box(g, red, 0, 1.238, 1.14, 1.57, 0.96, 0.238).rotation.x = 0.18;
    box(g, gold, 0, 1.698, 1.214, 1.67, 0.092, 0.277);
    for (const s of [-1, 1]) {
      box(g, gold, s * 0.62, 0.105, 0, 0.095, 0.092, 3.28);
      box(g, gold, s * 0.62, 0.275, -1.816, 0.095, 0.09, 0.57).rotation.x =
        0.78;
      for (const z of [-0.87, 0.87])
        rod(g, brass, s * 0.62, 0.324, z, 0.056, 0.45);
      box(g, red, s * 0.729, 0.996, 0, 0.14, 0.52, 2.74);
      box(g, gold, s * 0.729, 1.272, 0, 0.167, 0.07, 2.81);
      oval(g, gold, s * 0.729, 1.328, -1.35, 0.115);
    }
    oval(g, 0x8c2931, 0, 1.386, 0.659, 0.68, 0.61, 0.59);
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.42;
      box(g, [pine, red, ice][i], x, 1.875, 0.757, 0.389, 0.42, 0.38);
      box(g, gold, x, 1.875, 0.757, 0.074, 0.431, 0.395);
    }
  });
}

export function raider(heavy: boolean, flying: boolean) {
  return figure((g) => {
    const skin = heavy ? 0x2ec790 : 0x97de39;
    oval(g, skin, 0, 0.14, 0, 0.61, 0.54, 0.48);
    oval(g, 0x362043, 0, -0.31, 0, 0.48, 0.41, 0.39);
    oval(g, 0x263442, 0, -0.19, 0, 0.55, 0.089, 0.477);
    oval(g, ink, 0, 0.466, 0, 0.615, 0.33, 0.483);
    for (const s of [-1, 1]) {
      part(g, cone, skin, s * 0.69, 0.219, 0, 0.21, 0.632, 0.15).rotation.z =
        -s * 1.13;
      oval(g, 0xffeb43, s * 0.216, 0.165, 0.449, 0.154, 0.122, 0.061);
      oval(g, ink, s * 0.198, 0.16, 0.51, 0.043, 0.077, 0.021);
      box(g, ink, s * 0.214, 0.29, 0.494, 0.37, 0.078, 0.06).rotation.z =
        s * 0.36;
      oval(g, skin, s * 0.486, -0.361, 0.13, 0.123, 0.15, 0.133);
      part(
        g,
        cone,
        cream,
        s * 0.114,
        -0.11,
        0.476,
        0.047,
        0.139,
        0.045,
      ).rotation.z = Math.PI;
      oval(g, 0x1c242e, s * 0.435, -0.253, 0, 0.22, 0.198, 0.255);
      box(g, 0x334654, s * 0.29, -0.433, 0.22, 0.273, 0.276, 0.523);
      rod(g, 0x1b202c, s * 0.29, -0.397, 0.54, 0.098, 0.49).rotation.x =
        Math.PI / 2;
      rod(g, 0xfd361e, s * 0.29, -0.397, 0.789, 0.074, 0.032).rotation.x =
        Math.PI / 2;
      if (flying) {
        box(
          g,
          0x2d444f,
          s * 1.187,
          -0.538,
          -0.191,
          2.233,
          0.125,
          0.691,
        ).rotation.y = s * 0.386;
        box(
          g,
          0x92db3e,
          s * 1.921,
          -0.338,
          -0.548,
          0.085,
          0.466,
          0.547,
        ).rotation.z = -s * 0.36;
        rod(g, 0x141c29, s * 0.781, -0.49, -0.177, 0.226, 1.813).rotation.x =
          Math.PI / 2;
        rod(g, 0xf64d14, s * 0.781, -0.49, 0.74, 0.162, 0.034).rotation.x =
          Math.PI / 2;
      } else {
        rod(g, 0x303a46, s * 0.231, -0.899, 0, 0.175, 0.75);
        box(g, 0x191e28, s * 0.25, -1.307, 0.068, 0.381, 0.269, 0.582);
      }
      if (heavy)
        rod(g, gold, s * 0.356, 0.762, 0, 0.085, 0.415).rotation.z = -s * 0.33;
    }
    if (heavy) oval(g, 0xffac1a, 0, 0.542, 0.445, 0.154);
  });
}

export function fir() {
  return figure((g) => {
    rod(g, brass, 0, 0.58, 0, 0.165, 1.16);
    for (let i = 0; i < 3; i++) {
      const r = 1.32 - i * 0.255;
      part(g, cone, pine, 0, 1.684 + i * 0.826, 0, r, 2.51, r);
      part(
        g,
        cone,
        0xd9edff,
        0,
        1.922 + i * 0.826,
        0,
        r * 0.889,
        2.223,
        r * 0.889,
      );
    }
  });
}

export function lodge(color: number) {
  return figure((g) => {
    box(g, color, 0, 1.5, 0, 5, 3, 4);
    for (const s of [-1, 1]) {
      box(g, 0xe3f3ff, s * 1.36, 3.68, 0, 3.42, 0.345, 4.82).rotation.z =
        -s * 0.599;
      box(g, 0x562b28, s * 1.36, 3.49, 0, 3.42, 0.254, 4.71).rotation.z =
        -s * 0.599;
      box(g, 0xffb348, s * 1.57, 1.639, 2.012, 1.12, 1.166, 0.092);
      box(g, brass, s * 1.57, 1.63, 2.08, 0.078, 1.166, 0.081);
      box(g, brass, s * 1.57, 1.63, 2.08, 1.125, 0.077, 0.081);
    }
    box(g, 0x583339, 0, 1.25, 2.046, 1.366, 2.5, 0.115);
    oval(g, gold, 0.51, 1.25, 2.13, 0.078);
    box(g, 0xac5050, 1.53, 4.2, -0.76, 0.717, 1.7, 0.707);
    box(g, cream, 1.53, 5.028, -0.76, 0.835, 0.221, 0.839);
    part(g, cone, color, 0, 3.156, 0, 3.34, 2.69, 3.34).rotation.y =
      Math.PI / 4;
  });
}

export function workshopElf() {
  return figure((g) => {
    oval(g, 0x0b8f79, 0, 0.83, 0, 0.425, 0.54, 0.36);
    oval(g, red, 0, 1.19, 0, 0.391, 0.119, 0.357);
    oval(g, 0xf7a068, 0, 1.49, 0, 0.415, 0.362, 0.385);
    part(g, cone, 0x118766, 0, 1.995, 0, 0.52, 0.88, 0.482).rotation.z = -0.16;
    oval(g, gold, 0, 1.73, 0, 0.516, 0.07, 0.468);
    oval(g, gold, 0.075, 2.42, 0, 0.094);
    for (const s of [-1, 1]) {
      rod(g, red, s * 0.185, 0.348, 0, 0.108, 0.523);
      oval(g, ink, s * 0.185, 0.105, 0.072, 0.156, 0.119, 0.211);
      oval(g, ink, s * 0.144, 1.478, 0.368, 0.04, 0.056, 0.03);
      part(
        g,
        cone,
        0xf7a068,
        s * 0.426,
        1.51,
        0,
        0.127,
        0.393,
        0.1,
      ).rotation.z = -s * 0.96;
      rod(g, pine, s * 0.483, 1.15, 0, 0.116, 0.7).rotation.z = -s * 0.76;
      oval(g, red, s * 0.704, 1.403, 0, 0.135);
    }
  });
}
