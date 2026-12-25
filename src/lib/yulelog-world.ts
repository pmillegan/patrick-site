import { doorstep } from "./solstice-sky";
import { hallDoor } from "./solstice-bunker";
import { createMission, type MissionMode } from "./solstice-mission";
import type { Victory } from "./solstice-score";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

export type YulelogWorld = {
  setTicket: (ticket: string) => void;
  interact: () => boolean;
  aim: (dx: number, dy: number) => void;
  sight: (x: number,y: number) => void;
  fire: (on: boolean) => void;
  pause: (value?: boolean) => void;
  setLook: (yaw: number, pitch: number) => void;
  setFov: (fov: number) => void;
  setMove: (forward: number, strafe: number, sprint?: boolean) => void;
  jump: (held?:boolean) => void;
  resetPose: () => void;
  resize: () => void;
  dispose: () => void;
};

const START_YAW = 0;
const START_PITCH = -0.04;
const START_FOV = 68;
const EYE_HEIGHT = 1.42;
const PORTRAIT_EYE_HEIGHT = 1.52;
const START_X = 0.08;
const START_Z = 0.82;
const PORTRAIT_START_Z = 3.55;
const WALK_SPEED = 2.35;
const SPRINT_SPEED = 7.6;
const JUMP_SPEED = 5.1;
const GRAVITY = 12;
const PLAYER_RADIUS = 0.28;
const ROOM_MIN_X = -4.28;
const ROOM_MAX_X = 4.28;
const ROOM_MIN_Z = -3.35;
const ROOM_MAX_Z = 3.98;

const FIRE_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FIRE_VIDEO_FRAGMENT = `
uniform sampler2D uMap;
varying vec2 vUv;

void main() {
  vec3 color = texture2D(uMap, vUv).rgb;
  color = (color - 0.5) * 1.06 + 0.47;
  float luma = dot(color, vec3(0.299, 0.587, 0.114));
  color = mix(vec3(luma), color, 1.08);
  gl_FragColor = vec4(color, 1.0);
}
`;

const CANDLE_FRAGMENT = `
uniform float uTime;
uniform float uSeed;
varying vec2 vUv;

void main() {
  vec2 uv = vUv * 2.0 - 1.0;
  float flicker = 0.86 + 0.14 * sin(uTime * 13.0 + uSeed) * sin(uTime * 7.3 + uSeed * 1.7);
  uv.x *= 1.7;
  uv.y = uv.y * 1.15 + 0.15;
  float d = length(uv);
  float flame = smoothstep(0.72 * flicker, 0.08, d) * smoothstep(-0.85, 0.2, uv.y);
  vec3 color = mix(vec3(1.0, 0.45, 0.08), vec3(1.0, 0.95, 0.7), flame);
  gl_FragColor = vec4(color, flame);
}
`;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

const WALK_OBSTACLES = [
  { x: 2.72, z: -3.35, radius: 0.53 },
  { x: 3.79, z: -3.35, radius: 0.53 },
  { x: -2.42, z: -1.42, radius: 1.7 },
  { x: 2.35, z: 0.85, radius: 0.72 },
  { x: 3.35, z: 1.55, radius: 0.32 },
  { x: 0.1, z: 3.72, radius: 0.95 },
  { x: -3.85, z: 1.55, radius: 0.28 },
  { x: 3.85, z: 3.35, radius: 0.28 },
  { x: -3.7, z: -2.55, radius: 0.42 },
] as const;

function resolveWalkPosition(x: number, z: number) {
  let nextX = clamp(x, ROOM_MIN_X, ROOM_MAX_X);
  let nextZ = clamp(z, ROOM_MIN_Z, ROOM_MAX_Z);

  if (nextX > -1.85 && nextX < 1.85 && nextZ < -1.45) {
    nextZ = -1.45;
  }

  for (const obstacle of WALK_OBSTACLES) {
    const dx = nextX - obstacle.x;
    const dz = nextZ - obstacle.z;
    const minDistance = obstacle.radius + PLAYER_RADIUS;
    const distance = Math.hypot(dx, dz);
    if (distance > 0 && distance < minDistance) {
      const push = minDistance / distance;
      nextX = obstacle.x + dx * push;
      nextZ = obstacle.z + dz * push;
    } else if (distance === 0) {
      nextX = obstacle.x + minDistance;
    }
  }

  return {
    x: clamp(nextX, ROOM_MIN_X, ROOM_MAX_X),
    z: clamp(nextZ, ROOM_MIN_Z, ROOM_MAX_Z),
  };
}

function canvasTexture(
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void,
  width = 1024,
  height = 1024,
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not create a canvas texture.");
  }
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function woodTexture() {
  return canvasTexture((ctx, width, height) => {
    ctx.fillStyle = "#4a2b16";
    ctx.fillRect(0, 0, width, height);
    for (let y = 0; y < height; y += 46) {
      const tone = 70 + ((y * 13) % 28);
      ctx.fillStyle = `rgb(${tone + 38}, ${tone + 8}, ${tone - 10})`;
      ctx.fillRect(0, y, width, 44);
      ctx.strokeStyle = "rgba(22, 10, 6, 0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, y + 45);
      ctx.lineTo(width, y + 45);
      ctx.stroke();
      for (let x = 0; x < width; x += 7) {
        ctx.strokeStyle = `rgba(255, 214, 160, ${0.03 + ((x * y) % 11) * 0.006})`;
        ctx.beginPath();
        ctx.moveTo(x, y + 4);
        ctx.bezierCurveTo(x + 8, y + 16, x - 4, y + 28, x + 10, y + 40);
        ctx.stroke();
      }
    }
  });
}

function brickTexture() {
  return canvasTexture((ctx, width, height) => {
    ctx.fillStyle = "#4d453e";
    ctx.fillRect(0, 0, width, height);
    const brickW = 78;
    const brickH = 34;
    for (let row = 0; row < height / brickH + 1; row += 1) {
      const offset = row % 2 === 0 ? 0 : brickW / 2;
      for (let col = -1; col < width / brickW + 1; col += 1) {
        const shade = 96 + ((row * 17 + col * 11) % 36);
        ctx.fillStyle = `rgb(${shade + 42}, ${shade - 8}, ${shade - 26})`;
        ctx.fillRect(col * brickW + offset + 3, row * brickH + 3, brickW - 6, brickH - 6);
        ctx.fillStyle = "rgba(255, 220, 190, 0.08)";
        ctx.fillRect(col * brickW + offset + 6, row * brickH + 6, brickW - 16, 6);
      }
    }
  });
}

function barkTexture() {
  return canvasTexture((ctx, width, height) => {
    ctx.fillStyle = "#3a2416";
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 80; i += 1) {
      ctx.strokeStyle = `rgba(${40 + (i % 30)}, ${22 + (i % 16)}, 10, 0.55)`;
      ctx.lineWidth = 2 + (i % 3);
      ctx.beginPath();
      ctx.moveTo((i * 37) % width, 0);
      ctx.bezierCurveTo(
        (i * 53) % width,
        height * 0.3,
        (i * 19) % width,
        height * 0.7,
        (i * 71) % width,
        height,
      );
      ctx.stroke();
    }
  }, 512, 512);
}

function rugTexture() {
  return canvasTexture((ctx, width, height) => {
    ctx.fillStyle = "#6d1c22";
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "#c9a227";
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, width * 0.46, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, width * 0.4, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 18; i += 1) {
      const angle = (i / 18) * Math.PI * 2;
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.rotate(angle);
      ctx.fillStyle = i % 2 === 0 ? "#8a242c" : "#5c171c";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, width * 0.38, -0.08, 0.08);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = "#d4b15a";
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 28, 0, Math.PI * 2);
    ctx.fill();
  }, 1024, 1024);
}

function wallTexture() {
  return canvasTexture((ctx, width, height) => {
    ctx.fillStyle = "#eadfce";
    ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < 2800; i += 1) {
      ctx.fillStyle = `rgba(120, 96, 72, ${Math.random() * 0.04})`;
      ctx.fillRect(Math.random() * width, Math.random() * height, 2, 2);
    }
  }, 512, 512);
}

function skyTexture() {
  const texture = canvasTexture((ctx, width, height) => {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#020814");
    sky.addColorStop(0.42, "#0a1c3a");
    sky.addColorStop(0.74, "#1b3f6d");
    sky.addColorStop(1, "#8eafd0");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    for (let i = 0; i < 220; i += 1) {
      const size = Math.random() > 0.9 ? 2.2 : 1.2;
      ctx.fillStyle = `rgba(255,255,255,${0.28 + Math.random() * 0.7})`;
      ctx.fillRect(
        Math.random() * width,
        Math.random() * height * 0.7,
        size,
        size,
      );
    }
  }, 1024, 1024);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

function snowflakeTexture() {
  const texture = canvasTexture((ctx, width, height) => {
    ctx.clearRect(0, 0, width, height);
    const flake = ctx.createRadialGradient(
      width / 2,
      height / 2,
      1,
      width / 2,
      height / 2,
      width / 2,
    );
    flake.addColorStop(0, "rgba(255,255,255,1)");
    flake.addColorStop(0.42, "rgba(232,241,252,0.9)");
    flake.addColorStop(1, "rgba(232,241,252,0)");
    ctx.fillStyle = flake;
    ctx.fillRect(0, 0, width, height);
  }, 64, 64);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

function addPineTree(
  parent: THREE.Object3D,
  position: [number, number, number],
  scale = 1,
) {
  const tree = new THREE.Group();
  tree.position.set(...position);
  tree.scale.setScalar(scale);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.13, 0.72, 7),
    new THREE.MeshStandardMaterial({ color: "#4a2d1c", roughness: 0.92 }),
  );
  trunk.position.y = 0.36;
  trunk.castShadow = true;
  tree.add(trunk);

  const needleMat = new THREE.MeshStandardMaterial({
    color: "#1d4a32",
    roughness: 0.84,
  });
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: "#e7eef7",
    roughness: 0.72,
  });
  const layers = [
    { y: 0.88, radius: 0.74, height: 0.88 },
    { y: 1.4, radius: 0.56, height: 0.76 },
    { y: 1.86, radius: 0.38, height: 0.64 },
  ];
  for (const layer of layers) {
    const needles = new THREE.Mesh(
      new THREE.ConeGeometry(layer.radius, layer.height, 8),
      needleMat,
    );
    needles.position.y = layer.y;
    needles.castShadow = true;
    tree.add(needles);
    const snowCap = new THREE.Mesh(
      new THREE.ConeGeometry(layer.radius * 0.7, layer.height * 0.26, 8),
      snowCapMat,
    );
    snowCap.position.y = layer.y + layer.height * 0.3;
    tree.add(snowCap);
  }

  parent.add(tree);
}

function addCottage(
  parent: THREE.Object3D,
  position: [number, number, number],
  rotationY = 0,
  scale = 1,
) {
  const house = new THREE.Group();
  house.position.set(...position);
  house.rotation.y = rotationY;
  house.scale.setScalar(scale);

  const wallMat = new THREE.MeshStandardMaterial({
    color: "#8a5b42",
    roughness: 0.82,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: "#dce6f1",
    roughness: 0.68,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: "#ffd7a0",
    emissive: "#ffb45c",
    emissiveIntensity: 2.1,
    roughness: 0.35,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.08, 1.28), wallMat);
  body.position.y = 0.54;
  body.castShadow = true;
  house.add(body);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.32, 0.78, 4), roofMat);
  roof.position.y = 1.34;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  house.add(roof);

  const chimney = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.42, 0.18),
    wallMat,
  );
  chimney.position.set(0.42, 1.42, -0.18);
  house.add(chimney);

  for (const x of [-0.4, 0.4]) {
    const windowLight = new THREE.Mesh(
      new THREE.PlaneGeometry(0.3, 0.34),
      glowMat,
    );
    windowLight.position.set(x, 0.58, 0.65);
    house.add(windowLight);
  }

  parent.add(house);
}

function addOutdoorWorld(scene: THREE.Scene, sky: THREE.Texture) {
  const outdoors = new THREE.Group();

  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(36, 36, 20),
    new THREE.MeshBasicMaterial({
      map: sky,
      side: THREE.BackSide,
      fog: false,
    }),
  );
  skyDome.position.set(10, 3.2, -0.4);
  outdoors.add(skyDome);

  const skyWall = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 16),
    new THREE.MeshBasicMaterial({ map: sky, fog: false }),
  );
  skyWall.rotation.y = -Math.PI / 2;
  skyWall.position.set(33.5, 6.4, -0.4);
  outdoors.add(skyWall);

  const moon = new THREE.Mesh(
    new THREE.CircleGeometry(1.35, 32),
    new THREE.MeshBasicMaterial({ color: "#f6f1d8", fog: false }),
  );
  moon.position.set(26.5, 7.8, -2.6);
  moon.lookAt(4.4, 1.8, -0.55);
  outdoors.add(moon);

  const moonGlow = new THREE.Mesh(
    new THREE.CircleGeometry(2.3, 32),
    new THREE.MeshBasicMaterial({
      color: "#fff4cc",
      transparent: true,
      opacity: 0.16,
      fog: false,
      depthWrite: false,
    }),
  );
  moonGlow.position.copy(moon.position);
  moonGlow.position.x -= 0.05;
  moonGlow.lookAt(4.4, 1.8, -0.55);
  outdoors.add(moonGlow);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(52, 44),
    new THREE.MeshStandardMaterial({
      color: "#e7eef7",
      roughness: 0.96,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(20, -0.03, -0.3);
  ground.receiveShadow = true;
  outdoors.add(ground);

  const path = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 1.15),
    new THREE.MeshStandardMaterial({
      color: "#c5d2e2",
      roughness: 0.9,
    }),
  );
  path.rotation.x = -Math.PI / 2;
  path.position.set(13.2, -0.015, -0.55);
  path.receiveShadow = true;
  outdoors.add(path);

  const hillMat = new THREE.MeshStandardMaterial({
    color: "#c3d2e4",
    roughness: 0.94,
  });
  const hills: Array<[number, number, number, number, number]> = [
    [29, -0.85, -9.2, 7.2, 2.4],
    [30.5, -0.9, 8.4, 7.6, 2.6],
    [34.5, -1.2, -4.8, 8.4, 2.9],
    [35, -1.15, 4.6, 8.8, 3.0],
  ];
  for (const [x, y, z, radius, height] of hills) {
    const hill = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 18, 12),
      hillMat,
    );
    hill.scale.y = height / radius;
    hill.position.set(x, y, z);
    hill.receiveShadow = true;
    outdoors.add(hill);
  }

  const fenceMat = new THREE.MeshStandardMaterial({
    color: "#6d4a30",
    roughness: 0.78,
  });
  for (let i = 0; i < 11; i += 1) {
    const post = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.72, 0.08),
      fenceMat,
    );
    post.position.set(7.1, 0.36, -2.7 + i * 0.48);
    post.castShadow = true;
    outdoors.add(post);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 5.0), fenceMat);
  rail.position.set(7.1, 0.52, -0.3);
  outdoors.add(rail);

  addPineTree(outdoors, [13.4, 0, -2.35], 1.18);
  addPineTree(outdoors, [13.8, 0, 1.55], 1.08);
  addPineTree(outdoors, [12.6, 0, -3.55], 1.32);
  addPineTree(outdoors, [13.1, 0, 2.85], 1.2);
  addPineTree(outdoors, [15.4, 0, -4.15], 1.42);
  addPineTree(outdoors, [16.2, 0, 3.55], 1.18);
  addPineTree(outdoors, [18.8, 0, -3.35], 1.05);
  addPineTree(outdoors, [19.5, 0, 2.95], 0.94);
  addPineTree(outdoors, [22.2, 0, -4.6], 1.28);
  addPineTree(outdoors, [22.8, 0, 4.5], 1.12);
  addPineTree(outdoors, [25.4, 0, -2.4], 0.84);
  addPineTree(outdoors, [26.1, 0, 1.85], 0.76);

  addCottage(outdoors, [12.4, 0, -0.72], -Math.PI / 2 + 0.12, 1.55);
  addCottage(outdoors, [16.8, 0, 1.05], -Math.PI / 2 - 0.18, 1.22);
  addCottage(outdoors, [21.6, 0, -1.35], -Math.PI / 2 + 0.08, 1.05);

  const cottageGlow = new THREE.PointLight("#ffc27a", 2.4, 10);
  cottageGlow.position.set(11.4, 0.9, -0.72);
  outdoors.add(cottageGlow);

  scene.add(outdoors);
  return outdoors;
}

function addBox(
  parent: THREE.Object3D,
  size: [number, number, number],
  position: [number, number, number],
  material: THREE.Material,
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addRoundedBox(
  parent: THREE.Object3D,
  size: [number, number, number],
  position: [number, number, number],
  material: THREE.Material,
  radius = 0.04,
) {
  const mesh = new THREE.Mesh(
    new RoundedBoxGeometry(size[0], size[1], size[2], 3, radius),
    material,
  );
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function createCandleFlame(seed: number) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: seed },
    },
    vertexShader: FIRE_VERTEX,
    fragmentShader: CANDLE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function needleCardTexture() {
  const texture = canvasTexture((ctx, width, height) => {
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = "#3d2414";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(width * 0.08, height * 0.72);
    ctx.quadraticCurveTo(width * 0.46, height * 0.58, width * 0.94, height * 0.4);
    ctx.stroke();

    for (let i = 0; i < 70; i += 1) {
      const t = i / 70;
      const x = width * (0.12 + t * 0.78);
      const y = height * (0.7 - t * 0.28);
      const length = 28 + (i % 5) * 8;
      ctx.strokeStyle = `rgba(${36 + (i % 20)}, ${122 + (i % 40)}, ${54 + (i % 16)}, 0.96)`;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 8, y - length);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 10, y + length * 0.55);
      ctx.stroke();
    }
  }, 256, 512);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

function crossedCardGeometry(width: number, height: number) {
  const front = new THREE.PlaneGeometry(width, height);
  const side = new THREE.PlaneGeometry(width, height);
  side.rotateY(Math.PI / 2);
  const merged = mergeGeometries([front, side], false);
  front.dispose();
  side.dispose();
  if (!merged) {
    throw new Error("Could not build tree foliage cards.");
  }
  return merged;
}

function starGeometry(outer = 0.13, inner = 0.055) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i += 1) {
    const radius = i % 2 === 0 ? outer : inner;
    const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) {
      shape.moveTo(x, y);
    } else {
      shape.lineTo(x, y);
    }
  }
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  geometry.center();
  return geometry;
}

function treeRadiusAt(y: number) {
  const t = THREE.MathUtils.clamp((y - 0.42) / 2.12, 0, 1);
  return 1.18 * (1 - t * 0.9);
}

function createTree(parent: THREE.Object3D) {
  const tree = new THREE.Group();
  tree.position.set(-2.42, 0, -1.42);

  const bark = barkTexture();
  bark.repeat.set(1, 2);
  const needlesMap = needleCardTexture();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.15, 0.52, 16),
    new THREE.MeshStandardMaterial({ map: bark, roughness: 0.92 }),
  );
  trunk.position.y = 0.26;
  trunk.castShadow = true;
  tree.add(trunk);

  const stand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.26, 0.08, 16),
    new THREE.MeshStandardMaterial({ color: "#3a2416", roughness: 0.7 }),
  );
  stand.position.y = 0.04;
  tree.add(stand);

  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.92, 1.02, 0.05, 36),
    new THREE.MeshStandardMaterial({ color: "#8d1f28", roughness: 0.82 }),
  );
  skirt.position.y = 0.03;
  skirt.receiveShadow = true;
  tree.add(skirt);
  const skirtTrim = new THREE.Mesh(
    new THREE.TorusGeometry(0.96, 0.018, 8, 36),
    new THREE.MeshStandardMaterial({
      color: "#d4b15a",
      metalness: 0.45,
      roughness: 0.32,
    }),
  );
  skirtTrim.rotation.x = Math.PI / 2;
  skirtTrim.position.y = 0.055;
  tree.add(skirtTrim);

  const layers = [
    { y: 0.62, radius: 1.12, height: 0.78 },
    { y: 1.08, radius: 0.94, height: 0.72 },
    { y: 1.5, radius: 0.76, height: 0.66 },
    { y: 1.86, radius: 0.58, height: 0.58 },
    { y: 2.16, radius: 0.4, height: 0.5 },
    { y: 2.42, radius: 0.22, height: 0.4 },
  ];

  layers.forEach((layer, index) => {
    const bough = new THREE.Mesh(
      new THREE.ConeGeometry(layer.radius * 0.92, layer.height, 20),
      new THREE.MeshStandardMaterial({
        color: index % 2 === 0 ? "#1c6336" : "#227240",
        roughness: 0.88,
      }),
    );
    bough.position.y = layer.y;
    bough.castShadow = true;
    bough.receiveShadow = true;
    tree.add(bough);
  });

  const cardCount = 2600;
  const cards = new THREE.InstancedMesh(
    crossedCardGeometry(0.4, 0.3),
    new THREE.MeshStandardMaterial({
      map: needlesMap,
      transparent: true,
      alphaTest: 0.22,
      side: THREE.DoubleSide,
      roughness: 0.8,
      color: "#e7f6d4",
    }),
    cardCount,
  );
  cards.castShadow = true;
  const dummy = new THREE.Object3D();
  const cardColor = new THREE.Color();
  for (let i = 0; i < cardCount; i += 1) {
    const t = i / cardCount;
    const y = 0.58 + t * 1.98;
    const radius = treeRadiusAt(y) * (0.74 + Math.random() * 0.26);
    const angle = i * 2.399 + Math.random() * 0.4;
    dummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    dummy.rotation.set(
      -0.12 - Math.random() * 0.12,
      angle + Math.random() * 0.5,
      (Math.random() - 0.5) * 0.25,
    );
    dummy.scale.setScalar(0.86 + Math.random() * 0.4);
    dummy.updateMatrix();
    cards.setMatrixAt(i, dummy.matrix);
    cardColor.setHSL(0.32 + Math.random() * 0.04, 0.46, 0.46 + Math.random() * 0.1);
    cards.setColorAt(i, cardColor);
  }
  cards.instanceMatrix.needsUpdate = true;
  if (cards.instanceColor) {
    cards.instanceColor.needsUpdate = true;
  }
  tree.add(cards);

  const ornamentColors = ["#c9a227", "#b42318", "#efe6d2", "#1d4e89", "#f2efe6", "#7a1f6a"];
  for (let i = 0; i < 58; i += 1) {
    const ornament = new THREE.Mesh(
      new THREE.SphereGeometry(i % 6 === 0 ? 0.034 : 0.044, 16, 16),
      new THREE.MeshPhysicalMaterial({
        color: ornamentColors[i % ornamentColors.length],
        metalness: 0.78,
        roughness: 0.16,
        clearcoat: 0.7,
      }),
    );
    if (i % 6 === 0) {
      ornament.scale.set(1, 1.35, 1);
    }
    const t = (i + 0.4) / 58;
    const y = 0.62 + t * 1.78;
    const radius = treeRadiusAt(y) * 1.04;
    const angle = i * 2.15;
    ornament.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    tree.add(ornament);
  }

  const lights: THREE.Mesh[] = [];
  const lightColors = ["#ffd27a", "#ff6b6b", "#7dffb3", "#8ec5ff", "#ffe9a8"];
  for (let i = 0; i < 84; i += 1) {
    const t = i / 83;
    const y = 0.6 + t * 1.82;
    const radius = treeRadiusAt(y) * 1.08;
    const angle = t * Math.PI * 7.6;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.024, 10, 10),
      new THREE.MeshStandardMaterial({
        color: lightColors[i % lightColors.length],
        emissive: lightColors[i % lightColors.length],
        emissiveIntensity: 1.25,
      }),
    );
    bulb.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    lights.push(bulb);
    tree.add(bulb);
  }

  for (let i = 0; i < 8; i += 1) {
    const bow = new THREE.Group();
    const t = (i + 0.5) / 8;
    const y = 0.78 + t * 1.5;
    const radius = treeRadiusAt(y) * 1.0;
    const angle = i * 1.7;
    bow.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    addBow(bow, [0, 0, 0], i % 2 === 0 ? "#9d1c24" : "#d4b15a");
    tree.add(bow);
  }

  const star = new THREE.Mesh(
    starGeometry(),
    new THREE.MeshStandardMaterial({
      color: "#ffe08a",
      emissive: "#ffcc55",
      emissiveIntensity: 1.35,
      metalness: 0.55,
      roughness: 0.16,
    }),
  );
  star.position.y = 2.74;
  tree.add(star);

  const glow = new THREE.PointLight("#ffd9a0", 1.7, 5.6);
  glow.position.set(0, 1.55, 0);
  tree.add(glow);

  parent.add(tree);
  return { lights, glow, star, bark, needlesMap };
}

function createGift(
  parent: THREE.Object3D,
  position: [number, number, number],
  size: [number, number, number],
  color: string,
  ribbon: string,
) {
  const gift = new THREE.Group();
  gift.position.set(...position);
  gift.rotation.y = (position[0] + position[2]) * 0.15;
  addRoundedBox(
    gift,
    size,
    [0, size[1] / 2, 0],
    new THREE.MeshStandardMaterial({ color, roughness: 0.48 }),
    0.025,
  );
  addBox(
    gift,
    [size[0] * 1.02, 0.028, 0.055],
    [0, size[1] + 0.01, 0],
    new THREE.MeshStandardMaterial({ color: ribbon, roughness: 0.32, metalness: 0.2 }),
  );
  addBox(
    gift,
    [0.055, 0.028, size[2] * 1.02],
    [0, size[1] + 0.01, 0],
    new THREE.MeshStandardMaterial({ color: ribbon, roughness: 0.32, metalness: 0.2 }),
  );
  parent.add(gift);
}

function pictureTexture(kind: "cabin" | "village" | "holly" | "cardinal" | "sleigh") {
  return canvasTexture((ctx, width, height) => {
    if (kind === "cabin") {
      const sky = ctx.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, "#0d1c38");
      sky.addColorStop(1, "#d7e4f2");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#eef3f8";
      ctx.fillRect(0, height * 0.68, width, height * 0.32);
      ctx.fillStyle = "#6b3a22";
      ctx.fillRect(width * 0.28, height * 0.42, width * 0.44, height * 0.3);
      ctx.fillStyle = "#8d1f28";
      ctx.beginPath();
      ctx.moveTo(width * 0.22, height * 0.44);
      ctx.lineTo(width * 0.5, height * 0.22);
      ctx.lineTo(width * 0.78, height * 0.44);
      ctx.fill();
      ctx.fillStyle = "#f2c56b";
      ctx.fillRect(width * 0.44, height * 0.52, width * 0.12, height * 0.12);
      return;
    }
    if (kind === "village") {
      ctx.fillStyle = "#16345c";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#f4f1d8";
      ctx.beginPath();
      ctx.arc(width * 0.78, height * 0.2, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#e8eef6";
      ctx.fillRect(0, height * 0.7, width, height * 0.3);
      ["#8d1f28", "#1f4d38", "#6b3a22", "#9d1c24"].forEach((color, index) => {
        const x = 40 + index * 90;
        ctx.fillStyle = color;
        ctx.fillRect(x, height * 0.48, 70, height * 0.24);
        ctx.fillStyle = "#f2efe6";
        ctx.fillRect(x + 18, height * 0.56, 14, 16);
      });
      return;
    }
    if (kind === "holly") {
      ctx.fillStyle = "#f3eadc";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#1f6a38";
      for (let i = 0; i < 8; i += 1) {
        ctx.beginPath();
        ctx.ellipse(
          width * 0.5 + Math.cos(i) * 70,
          height * 0.5 + Math.sin(i * 1.3) * 60,
          46,
          22,
          i,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      ctx.fillStyle = "#b42318";
      [[0, 0], [18, 10], [-16, 12]].forEach(([dx, dy]) => {
        ctx.beginPath();
        ctx.arc(width * 0.5 + dx, height * 0.5 + dy, 12, 0, Math.PI * 2);
        ctx.fill();
      });
      return;
    }
    if (kind === "cardinal") {
      ctx.fillStyle = "#d9e6f2";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#cfd8c8";
      ctx.fillRect(0, height * 0.72, width, height * 0.28);
      ctx.strokeStyle = "#5a3a22";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(width * 0.18, height * 0.62);
      ctx.quadraticCurveTo(width * 0.5, height * 0.5, width * 0.84, height * 0.58);
      ctx.stroke();
      ctx.fillStyle = "#c4232c";
      ctx.beginPath();
      ctx.ellipse(width * 0.52, height * 0.46, 38, 26, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1a120e";
      ctx.beginPath();
      ctx.arc(width * 0.62, height * 0.42, 4, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.fillStyle = "#10243f";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#e8eef6";
    ctx.fillRect(0, height * 0.74, width, height * 0.26);
    ctx.fillStyle = "#8d1f28";
    ctx.fillRect(width * 0.28, height * 0.5, width * 0.4, height * 0.16);
    ctx.fillStyle = "#d4b15a";
    ctx.fillRect(width * 0.22, height * 0.64, width * 0.52, 8);
  }, 512, 640);
}

function addFramedPicture(
  parent: THREE.Object3D,
  texture: THREE.Texture,
  position: [number, number, number],
  rotationY: number,
  size: [number, number] = [0.52, 0.66],
) {
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  const frame = new THREE.Group();
  frame.position.set(...position);
  frame.rotation.y = rotationY;
  const wood = new THREE.MeshStandardMaterial({ color: "#5a341c", roughness: 0.55 });
  const gold = new THREE.MeshStandardMaterial({
    color: "#c9a227",
    metalness: 0.4,
    roughness: 0.35,
  });
  addBox(frame, [size[0] + 0.08, size[1] + 0.08, 0.04], [0, 0, 0], wood);
  addBox(frame, [size[0] + 0.03, size[1] + 0.03, 0.02], [0, 0, 0.02], gold);
  const picture = new THREE.Mesh(
    new THREE.PlaneGeometry(size[0], size[1]),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 0.7 }),
  );
  picture.position.z = 0.035;
  frame.add(picture);
  parent.add(frame);
  return frame;
}

function addBow(parent: THREE.Object3D, position: [number, number, number], color = "#9d1c24") {
  const bow = new THREE.Group();
  bow.position.set(...position);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.42 });
  const left = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 12), mat);
  left.scale.set(1.3, 0.7, 0.45);
  left.position.x = -0.05;
  const right = left.clone();
  right.position.x = 0.05;
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), mat);
  bow.add(left, right, knot);
  parent.add(bow);
  return bow;
}

function addHolly(
  parent: THREE.Object3D,
  position: [number, number, number],
  rotationY = 0,
) {
  const holly = new THREE.Group();
  holly.position.set(...position);
  holly.rotation.y = rotationY;
  const leafMat = new THREE.MeshStandardMaterial({ color: "#1d6a34", roughness: 0.55 });
  const berryMat = new THREE.MeshStandardMaterial({ color: "#b42318", roughness: 0.35 });
  for (let i = 0; i < 5; i += 1) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), leafMat);
    leaf.scale.set(1.4, 0.35, 0.7);
    leaf.position.set(Math.cos(i * 1.3) * 0.04, Math.sin(i) * 0.02, Math.sin(i * 1.3) * 0.03);
    leaf.rotation.z = i * 0.6;
    holly.add(leaf);
  }
  for (let i = 0; i < 3; i += 1) {
    const berry = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), berryMat);
    berry.position.set((i - 1) * 0.02, -0.01, 0.02);
    holly.add(berry);
  }
  parent.add(holly);
  return holly;
}

function addWreath(
  parent: THREE.Object3D,
  position: [number, number, number],
  rotationY: number,
  radius = 0.3,
) {
  const wreath = new THREE.Group();
  wreath.position.set(...position);
  wreath.rotation.y = rotationY;
  const foliage = new THREE.MeshStandardMaterial({ color: "#1d5a34", roughness: 0.78 });
  const berryMat = new THREE.MeshStandardMaterial({ color: "#b42318", roughness: 0.35 });
  for (let i = 0; i < 26; i += 1) {
    const angle = (i / 26) * Math.PI * 2;
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 1), foliage);
    puff.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
    puff.scale.set(1.15, 0.9, 0.85);
    wreath.add(puff);
    if (i % 3 === 0) {
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), berryMat);
      berry.position.set(
        Math.cos(angle) * (radius + 0.02),
        Math.sin(angle) * (radius + 0.02),
        0.05,
      );
      wreath.add(berry);
    }
  }
  addBow(wreath, [0, -radius - 0.02, 0.04]);
  parent.add(wreath);
  return wreath;
}

function addGarlandRun(
  parent: THREE.Object3D,
  start: [number, number, number],
  end: [number, number, number],
  count: number,
  lights: THREE.Mesh[],
) {
  const garlandMat = new THREE.MeshStandardMaterial({ color: "#2a7a40", roughness: 0.74 });
  const berryMat = new THREE.MeshStandardMaterial({ color: "#b42318", roughness: 0.35 });
  const lightColors = ["#ffd27a", "#ff6b6b", "#7dffb3", "#8ec5ff", "#ffe9a8"];
  const from = new THREE.Vector3(...start);
  const to = new THREE.Vector3(...end);
  const ropePoints: THREE.Vector3[] = [];
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 0 : i / (count - 1);
    const point = from.clone().lerp(to, t);
    point.y -= Math.sin(t * Math.PI) * 0.1;
    ropePoints.push(point.clone());
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 1), garlandMat);
    puff.position.copy(point);
    puff.scale.set(1.35, 0.82, 1.05);
    puff.rotation.y = i * 0.4;
    parent.add(puff);
    if (i % 2 === 0) {
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), berryMat);
      berry.position.copy(point).add(new THREE.Vector3(0, -0.07, 0.03));
      parent.add(berry);
    }
    if (i % 2 === 1) {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.02, 8, 8),
        new THREE.MeshStandardMaterial({
          color: lightColors[i % lightColors.length],
          emissive: lightColors[i % lightColors.length],
          emissiveIntensity: 1.1,
        }),
      );
      bulb.position.copy(point).add(new THREE.Vector3(0, -0.05, 0.04));
      lights.push(bulb);
      parent.add(bulb);
    }
  }
  if (ropePoints.length > 1) {
    const rope = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ropePoints), count * 2, 0.045, 6, false),
      garlandMat,
    );
    parent.add(rope);
  }
}

function addNutcracker(parent: THREE.Object3D, position: [number, number, number]) {
  const toy = new THREE.Group();
  toy.position.set(...position);
  const red = new THREE.MeshStandardMaterial({ color: "#9d1c24", roughness: 0.5 });
  const gold = new THREE.MeshStandardMaterial({
    color: "#d4b15a",
    metalness: 0.35,
    roughness: 0.35,
  });
  const black = new THREE.MeshStandardMaterial({ color: "#1a120e", roughness: 0.55 });
  const skin = new THREE.MeshStandardMaterial({ color: "#e6c2a0", roughness: 0.6 });
  addBox(toy, [0.08, 0.06, 0.12], [-0.05, 0.03, 0.02], black);
  addBox(toy, [0.08, 0.06, 0.12], [0.05, 0.03, 0.02], black);
  addBox(toy, [0.07, 0.28, 0.07], [-0.05, 0.2, 0], red);
  addBox(toy, [0.07, 0.28, 0.07], [0.05, 0.2, 0], red);
  addBox(toy, [0.2, 0.32, 0.12], [0, 0.5, 0], red);
  addBox(toy, [0.22, 0.04, 0.13], [0, 0.58, 0], gold);
  addBox(toy, [0.05, 0.24, 0.05], [-0.14, 0.48, 0], red);
  addBox(toy, [0.05, 0.24, 0.05], [0.14, 0.48, 0], red);
  addBox(toy, [0.14, 0.14, 0.14], [0, 0.74, 0], skin);
  addBox(toy, [0.16, 0.05, 0.16], [0, 0.84, 0], black);
  addBox(toy, [0.12, 0.16, 0.12], [0, 0.94, 0], black);
  parent.add(toy);
}

function addSled(parent: THREE.Object3D, position: [number, number, number], rotationY: number) {
  const sled = new THREE.Group();
  sled.position.set(...position);
  sled.rotation.y = rotationY;
  const wood = new THREE.MeshStandardMaterial({ color: "#8a4a28", roughness: 0.55 });
  const runner = new THREE.MeshStandardMaterial({
    color: "#c9a227",
    metalness: 0.5,
    roughness: 0.3,
  });
  addBox(sled, [0.08, 0.04, 0.7], [-0.16, 0.05, 0], runner);
  addBox(sled, [0.08, 0.04, 0.7], [0.16, 0.05, 0], runner);
  addBox(sled, [0.42, 0.04, 0.62], [0, 0.16, 0], wood);
  addBox(sled, [0.42, 0.12, 0.04], [0, 0.24, -0.28], wood);
  parent.add(sled);
}

function addCurtain(
  parent: THREE.Object3D,
  position: [number, number, number],
) {
  const curtain = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 1.7, 0.42),
    new THREE.MeshStandardMaterial({ color: "#8d1f28", roughness: 0.72 }),
  );
  curtain.position.set(...position);
  curtain.castShadow = true;
  parent.add(curtain);
  addBow(parent, [position[0] - 0.02, position[1] + 0.1, position[2]], "#d4b15a");
}

function writingDesk(room: THREE.Group, wood: THREE.Material, trim: THREE.Material) {
  const desk = new THREE.Group();
  desk.position.set(3.28, 0, -3.35);
  room.add(desk);
  const brass = new THREE.MeshStandardMaterial({ color: "#dca34a", metalness: 0.38, roughness: 0.32 });
  const pine = new THREE.MeshStandardMaterial({ color: "#124135", roughness: 0.67 });
  const paper = new THREE.MeshStandardMaterial({ color: "#f7dfb7" });
  const wine = new THREE.MeshStandardMaterial({ color: "#702023" });
  addRoundedBox(desk, [1.93, 0.09, 0.96], [0, 0.85, 0], wood, 0.023);
  addBox(desk, [1.84, 0.025, 0.9], [0, 0.795, 0], brass);
  addBox(desk, [1.77, 0.18, 0.85], [0, 0.69, 0], trim);
  for (const side of [-1, 1]) {
    for (const z of [-0.34, 0.34]) {
      addBox(desk, [0.1, 0.64, 0.1], [0.8 * side, 0.32, z], wood);
      addBox(desk, [0.113, 0.06, 0.113], [0.8 * side, 0.08, z], brass);
    }
    addRoundedBox(desk, [0.84, 0.148, 0.043], [0.44 * side, 0.69, 0.439], wood, 0.009);
    addRoundedBox(desk, [0.18, 0.032, 0.04], [0.44 * side, 0.69, 0.47], brass, 0.013);
  }
  addBox(desk, [1.04, 0.012, 0.62], [0, 0.901, 0.082], brass);
  addBox(desk, [1.02, 0.013, 0.6], [0, 0.905, 0.082], pine);
  [wine, pine, wood].forEach((cover, i) => {
    const book = new THREE.Group();
    book.position.set(0.665, 0.903 + i * 0.081, -0.064);
    book.rotation.y = 0.11 - 0.18 * i;
    desk.add(book);
    addBox(book, [0.34, 0.075, 0.45], [0, 0.036, 0], cover);
    addBox(book, [0.33, 0.054, 0.43], [0, 0.036, 0.016], paper);
  });

  // Brass banker's lamp with a green glass shade.
  const lamp = new THREE.Group();
  lamp.position.set(-0.646, 0.897, -0.18);
  desk.add(lamp);
  addRoundedBox(lamp, [0.3, 0.055, 0.21], [0, 0.03, 0], brass, 0.022);
  addBox(lamp, [0.028, 0.48, 0.028], [0, 0.28, -0.04], brass);
  addBox(lamp, [0.415, 0.026, 0.03], [0, 0.5, -0.04], brass);
  for (const s of [-1, 1])
    addBox(lamp, [0.024, 0.025, 0.205], [s * 0.202, 0.5, 0.052], brass);
  addRoundedBox(lamp, [0.39, 0.172, 0.226], [0, 0.52, 0.14],
    new THREE.MeshStandardMaterial({ color: "#0b6444", emissive: "#094234", roughness: 0.22 }), 0.071);
  addRoundedBox(lamp, [0.35, 0.038, 0.19], [0, 0.45, 0.14],
    new THREE.MeshBasicMaterial({ color: "#ffe793" }), 0.018);
  const light = new THREE.PointLight("#ffcd81", 0.79, 1.88);
  light.position.set(0.12, 0.385, 0.24);
  lamp.add(light);

  const letter = new THREE.Group();
  desk.add(letter);
  letter.position.set(-0.011, 1.069, 0.109);
  letter.rotation.set(-0.64, -0.16, 0);
  const address = canvasTexture((ctx, w, h) => {
    ctx.fillStyle = "#ffedc2";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#ae643b";
    ctx.lineWidth = 4;
    ctx.strokeRect(15, 15, w - 30, h - 30);
    ctx.textAlign = "center";
    ctx.fillStyle = "#983a2d";
    ctx.font = "bold 33px Georgia";
    ctx.fillText("✦    NORTH POLE POST    ✦", w / 2, 81);
    ctx.fillStyle = "#45231d";
    ctx.font = "italic bold 129px Georgia";
    ctx.fillText("Rudolph", w / 2, 286);
    ctx.beginPath();
    ctx.moveTo(16, h - 16);
    ctx.lineTo(w / 2, 339);
    ctx.lineTo(w - 16, h - 16);
    ctx.stroke();
  }, 896, 512);
  addRoundedBox(letter, [0.64, 0.366, 0.018], [0, 0, 0], paper, 0.008);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.366),
    new THREE.MeshStandardMaterial({ map: address, emissiveMap: address, emissive: "#887153" }));
  face.position.z = 0.011;
  letter.add(face);
  const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.057, 0.055, 0.018, 20),
    new THREE.MeshStandardMaterial({color: "#b61d1d", emissive: "#721004", roughness: 0.38}));
  seal.position.set(0, -0.095, 0.022);
  seal.rotation.x = Math.PI / 2;
  letter.add(seal);
  for (let i = 0; i < 3; i++)
    addBox(letter, [0.067, 0.006, 0.005], [0, -0.095, 0.033], brass).rotation.z = i * Math.PI / 3;
  return { letter, address, seal };
}

export function createYulelogWorld(
  canvas: HTMLCanvasElement,
  fireVideo: HTMLVideoElement,
  hud: HTMLCanvasElement,
  onDoor: (near: boolean) => void,
  onPhase: (phase: "room" | "entry" | "ground" | "flight" | "return") => void,
  mixEntry: (room: number, score: number) => void,
  onNote: (state: "away" | "near" | "reading") => void,
  mobile: boolean,
  onMode:(mode: MissionMode)=>void,
  openingFov: () => number,
  onResult: (result: Victory) => void,
): YulelogWorld {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile?1.35:2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#0c0908");
  scene.fog = new THREE.Fog("#8eabc8", 22, 40);

  const camera = new THREE.PerspectiveCamera(START_FOV, 1, 0.08, 70);
  camera.position.set(START_X, EYE_HEIGHT, START_Z);
  camera.rotation.order = "YXZ";

  const wood = woodTexture();
  wood.repeat.set(5, 4);
  const brick = brickTexture();
  brick.repeat.set(2.4, 2.6);
  const wall = wallTexture();
  wall.repeat.set(3, 2);
  const rugMap = rugTexture();
  rugMap.wrapS = THREE.ClampToEdgeWrapping;
  rugMap.wrapT = THREE.ClampToEdgeWrapping;
  const night = skyTexture();
  const snowMap = snowflakeTexture();
  const pictures: THREE.Texture[] = [
    pictureTexture("cabin"),
    pictureTexture("village"),
    pictureTexture("holly"),
    pictureTexture("cardinal"),
    pictureTexture("sleigh"),
  ];
  const floorMat = new THREE.MeshStandardMaterial({
    map: wood,
    roughness: 0.55,
    metalness: 0.08,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: wall,
    color: "#f3eadc",
    roughness: 0.9,
  });
  const ceilingMat = new THREE.MeshStandardMaterial({
    color: "#efe4d4",
    roughness: 0.94,
  });
  const brickMat = new THREE.MeshStandardMaterial({
    map: brick,
    roughness: 0.84,
  });
  const woodTrim = new THREE.MeshStandardMaterial({
    map: wood,
    color: "#8a5a32",
    roughness: 0.52,
  });
  const wainscotMat = new THREE.MeshStandardMaterial({
    map: wood,
    color: "#6d4528",
    roughness: 0.66,
  });

  const room = new THREE.Group();
  scene.add(room);

  addBox(room, [9.4, 0.1, 8.6], [0, -0.05, 0.15], floorMat);
  addBox(room, [9.4, 0.1, 8.6], [0, 3.68, 0.15], ceilingMat);
  addBox(room, [9.4, 3.7, 0.12], [0, 1.82, -4.05], wallMat);
  addBox(room, [9.4, 3.7, 0.12], [0, 1.82, 4.35], wallMat);
  const hinge = new THREE.Group();
  hinge.position.set(-4.65, 0, -0.55);
  room.add(hinge);
  // Keep the wallpaper and wood grain continuous around the jamb.
  function leftPanel(
    material: THREE.Material, z0: number, z1: number, bottom: number, top: number,
  ) {
    const wood = material === wainscotMat;
    const x = wood ? -4.56 : -4.65;
    const panel = addBox(room, [wood ? 0.06 : 0.12, top - bottom, z1 - z0],
      [x, (bottom + top) / 2, (z0 + z1) / 2], material);
    const { position, normal, uv } = panel.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      if (normal.getX(i) < 0.99) continue;
      const z = panel.position.z + position.getZ(i);
      const y = panel.position.y + position.getY(i);
      uv.setXY(i, 0.5 - (z - 0.15) / (wood ? 8.2 : 8.6), wood ? y / 0.92 : (y + 0.03) / 3.7);
    }
  }
  leftPanel(wallMat, -4.15, -0.55, -0.03, 3.67);
  leftPanel(wallMat, 0.95, 4.45, -0.03, 3.67);
  leftPanel(wallMat, -0.55, 0.95, 2.43, 3.67);
  addBox(room, [0.12, 3.7, 2.55], [4.65, 1.82, -2.72], wallMat);
  addBox(room, [0.12, 3.7, 4.05], [4.65, 1.82, 2.28], wallMat);
  addBox(room, [0.12, 1.05, 1.7], [4.65, 0.52, -0.55], wallMat);
  addBox(room, [0.12, 1.05, 1.7], [4.65, 3.15, -0.55], wallMat);

  addBox(room, [9.1, 0.92, 0.06], [0, 0.46, -3.96], wainscotMat);
  addBox(room, [9.1, 0.92, 0.06], [0, 0.46, 4.26], wainscotMat);
  leftPanel(wainscotMat, -3.95, -0.55, 0, 0.92);
  leftPanel(wainscotMat, 0.95, 4.25, 0, 0.92);
  addBox(room, [0.06, 0.92, 2.4], [4.56, 0.46, -2.7], wainscotMat);
  addBox(room, [0.06, 0.92, 3.9], [4.56, 0.46, 2.25], wainscotMat);

  for (let i = 0; i < 6; i += 1) {
    addBox(room, [0.16, 0.14, 8.2], [-3.6 + i * 1.44, 3.52, 0.15], woodTrim);
  }

  const rug = new THREE.Mesh(
    new THREE.CircleGeometry(1.62, 48),
    new THREE.MeshStandardMaterial({ map: rugMap, roughness: 0.92 }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0.12, 0.015, -0.55);
  rug.receiveShadow = true;
  room.add(rug);

  addBox(room, [2.7, 2.35, 0.48], [0, 1.18, -3.78], brickMat);
  addBox(room, [0.18, 1.22, 0.5], [-0.86, 0.78, -3.48], brickMat);
  addBox(room, [0.18, 1.22, 0.5], [0.86, 0.78, -3.48], brickMat);
  addBox(room, [1.72, 0.16, 0.5], [0, 1.42, -3.48], brickMat);
  addBox(
    room,
    [1.5, 1.12, 0.22],
    [0, 0.76, -3.58],
    new THREE.MeshStandardMaterial({ color: "#0d0907", roughness: 1 }),
  );
  addBox(room, [3.05, 0.14, 0.68], [0, 2.38, -3.62], woodTrim);
  addBox(room, [2.95, 0.14, 0.92], [0, 0.07, -3.38], brickMat);

  fireVideo.muted = true;
  fireVideo.loop = true;
  fireVideo.playsInline = true;
  void fireVideo.play().catch(() => undefined);

  const fireTexture = new THREE.VideoTexture(fireVideo);
  fireTexture.colorSpace = THREE.SRGBColorSpace;
  fireTexture.minFilter = THREE.LinearFilter;
  fireTexture.magFilter = THREE.LinearFilter;
  fireTexture.wrapS = THREE.ClampToEdgeWrapping;
  fireTexture.wrapT = THREE.ClampToEdgeWrapping;
  fireTexture.offset.set(0.24, 0.06);
  fireTexture.repeat.set(0.52, 0.84);
  const fireMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: fireTexture },
    },
    vertexShader: FIRE_VERTEX,
    fragmentShader: FIRE_VIDEO_FRAGMENT,
  });
  const firePlane = new THREE.Mesh(new THREE.PlaneGeometry(1.46, 1.08), fireMaterial);
  firePlane.position.set(0, 0.74, -3.42);
  room.add(firePlane);

  const emberCount = 90;
  const emberPositions = new Float32Array(emberCount * 3);
  const emberLife = new Float32Array(emberCount);
  for (let i = 0; i < emberCount; i += 1) {
    emberPositions[i * 3] = (Math.random() - 0.5) * 0.7;
    emberPositions[i * 3 + 1] = 0.35 + Math.random() * 0.5;
    emberPositions[i * 3 + 2] = -3.22 + Math.random() * 0.12;
    emberLife[i] = Math.random();
  }
  const emberGeometry = new THREE.BufferGeometry();
  emberGeometry.setAttribute("position", new THREE.BufferAttribute(emberPositions, 3));
  const embers = new THREE.Points(
    emberGeometry,
    new THREE.PointsMaterial({
      color: "#ffb15a",
      size: 0.028,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  room.add(embers);

  const fireLight = new THREE.PointLight("#ff9a4a", 4.6, 11, 1.45);
  fireLight.position.set(0, 0.95, -2.85);
  fireLight.castShadow = true;
  const shadowSize = mobile ? 512 : 1024;
  fireLight.shadow.mapSize.set(shadowSize, shadowSize);
  // The hearth light stays in place. Only moving objects change its shadow.
  fireLight.shadow.autoUpdate = !mobile;
  fireLight.shadow.needsUpdate = true;
  room.add(fireLight);

  const emberLight = new THREE.PointLight("#ff5a1f", 1.7, 5.5);
  emberLight.position.set(0.1, 0.38, -3.05);
  room.add(emberLight);

  const garlandMat = new THREE.MeshStandardMaterial({ color: "#1d5a34", roughness: 0.78 });
  const garland: THREE.Mesh[] = [];
  for (let i = 0; i < 24; i += 1) {
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 1), garlandMat);
    const x = -1.4 + i * 0.12;
    puff.position.set(x, 2.46 + Math.sin(i * 0.7) * 0.04, -3.42);
    puff.scale.set(1.2, 0.75, 0.9);
    garland.push(puff);
    room.add(puff);
  }
  for (let i = 0; i < 12; i += 1) {
    const berry = new THREE.Mesh(
      new THREE.SphereGeometry(0.03, 10, 10),
      new THREE.MeshStandardMaterial({ color: "#b42318", roughness: 0.35 }),
    );
    berry.position.set(-1.2 + i * 0.22, 2.36, -3.34);
    room.add(berry);
  }

  addWreath(room, [0, 2.94, -3.92], 0, 0.3);

  const stockingColors = ["#9d1c24", "#1f4d38", "#9d1c24"];
  stockingColors.forEach((color, index) => {
    const stocking = new THREE.Group();
    stocking.position.set(-0.72 + index * 0.72, 1.88, -3.4);
    addRoundedBox(
      stocking,
      [0.16, 0.4, 0.08],
      [0, 0, 0],
      new THREE.MeshStandardMaterial({ color, roughness: 0.68 }),
      0.03,
    );
    addRoundedBox(
      stocking,
      [0.26, 0.12, 0.1],
      [0.05, -0.22, 0],
      new THREE.MeshStandardMaterial({ color, roughness: 0.68 }),
      0.03,
    );
    addBox(
      stocking,
      [0.18, 0.06, 0.09],
      [0, 0.22, 0],
      new THREE.MeshStandardMaterial({ color: "#efe6da", roughness: 0.8 }),
    );
    room.add(stocking);
  });

  const candleFlames: THREE.ShaderMaterial[] = [];
  const candleLights: THREE.PointLight[] = [];
  const candleMat = new THREE.MeshStandardMaterial({
    color: "#f4ead2",
    roughness: 0.42,
  });
  [-1.05, 1.05].forEach((x, index) => {
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.22, 14), candleMat);
    candle.position.set(x, 2.56, -3.48);
    room.add(candle);
    const flameMat = createCandleFlame(index * 2.4);
    candleFlames.push(flameMat);
    const flame = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.14), flameMat);
    flame.position.set(x, 2.74, -3.46);
    room.add(flame);
    const light = new THREE.PointLight("#ffd39a", 0.45, 1.8);
    light.position.set(x, 2.76, -3.4);
    candleLights.push(light);
    room.add(light);
  });

  const { lights, glow, star, bark: treeBark, needlesMap } = createTree(room);
  createGift(room, [-2.95, 0, -0.62], [0.4, 0.3, 0.34], "#9d1c24", "#e8d48a");
  createGift(room, [-2.42, 0, -0.32], [0.32, 0.24, 0.28], "#1f4d38", "#f0e6c8");
  createGift(room, [-1.82, 0, -0.55], [0.28, 0.36, 0.28], "#c9a227", "#9d1c24");

  addGarlandRun(room, [-4.45, 2.62, -3.7], [-1.7, 2.62, -3.92], 18, lights);
  addGarlandRun(room, [1.7, 2.62, -3.92], [4.45, 2.62, -3.7], 18, lights);
  addGarlandRun(room, [-4.52, 2.58, -3.6], [-4.52, 2.73, -0.75], 13, lights);
  addGarlandRun(room, [-4.52, 2.73, -0.75], [-4.52, 2.73, 1.15], 10, lights);
  addGarlandRun(room, [-4.52, 2.73, 1.15], [-4.52, 2.58, 3.9], 13, lights);
  addGarlandRun(room, [4.52, 2.58, 1.15], [4.52, 2.58, 3.9], 12, lights);
  addGarlandRun(room, [4.52, 2.58, -3.6], [4.52, 2.58, -1.55], 10, lights);
  addGarlandRun(room, [-4.3, 2.42, 4.18], [4.3, 2.42, 4.18], 30, lights);
  addGarlandRun(room, [3.7, 2.62, -1.42], [4.5, 2.62, -1.42], 6, lights);
  addGarlandRun(room, [3.7, 2.62, 0.32], [4.5, 2.62, 0.32], 6, lights);

  // The casing stays on the wall. The painted door and hardware swing into the bay.
  const casing = new THREE.MeshStandardMaterial({ color: "#ffe8b8", roughness: 0.62 });
  const enamel = new THREE.MeshStandardMaterial({ color: "#a62025", roughness: 0.44 });
  const bevel = new THREE.MeshStandardMaterial({ color: "#d04332", roughness: 0.35 });
  const inset = new THREE.MeshStandardMaterial({ color: "#681416", roughness: 0.6 });
  const brass = new THREE.MeshStandardMaterial({
    color: "#ffce69", metalness: 0.48, roughness: 0.28, emissive: "#70380c", emissiveIntensity: 0.42,
  });
  for (const side of [-1, 1]) {
    addBox(room, [0.19, 2.45, 0.15], [-4.57, 1.225, 0.2 + side * 0.825], casing);
    addBox(room, [0.036, 2.45, 0.04], [-4.467, 1.225, 0.2 + side * 0.86], casing);
    addBox(room, [0.21, 0.21, 0.19], [-4.56, 0.105, 0.2 + side * 0.835], casing);
  }
  addBox(room, [0.19, 0.14, 1.81], [-4.57, 2.5, 0.2], casing);
  addBox(room, [0.24, 0.05, 1.91], [-4.55, 2.58, 0.2], casing);
  addBox(room, [0.29, 0.046, 1.5], [-4.55, 0.023, 0.2], woodTrim);
  addBox(hinge, [0.12, 2.43, 1.5], [0, 1.215, 0.75], enamel);
  for (const [y, h] of [[0.55, 0.71], [1.74, 1.09]]) {
    for (const z of [0.43, 1.07]) {
      addRoundedBox(hinge, [0.042, h, 0.5], [0.079, y, z], bevel, 0.018);
      addBox(hinge, [0.012, h - 0.061, 0.44], [0.102, y, z], inset);
      addRoundedBox(hinge, [0.035, h - 0.14, 0.36], [0.123, y, z], enamel, 0.015);
    }
  }
  for (const y of [0.32, 1.06, 2.13]) {
    addBox(hinge, [0.05, 0.16, 0.048], [0.078, y, 0.032], brass);
  }
  addRoundedBox(hinge, [0.04, 0.33, 0.114], [0.086, 1.03, 1.36], brass, 0.018);
  addBox(hinge, [0.12, 0.061, 0.061], [0.15, 1.11, 1.36], brass);
  const handle = brass.clone();
  handle.emissive.set("#ffab33");
  addRoundedBox(hinge, [0.068, 0.061, 0.275], [0.209, 1.11, 1.26], handle, 0.025);
  addWreath(hinge, [0.212, 1.8, 0.75], Math.PI / 2, 0.335);
  const spill = new THREE.PointLight(0x80bcff, 0, 3.5);
  spill.position.set(-4.19, 1.13, 0.64);
  room.add(spill);
  addWreath(room, [0.15, 1.78, 4.22], Math.PI, 0.36);
  addWreath(room, [4.48, 2.28, -0.55], -Math.PI / 2, 0.2);

  addFramedPicture(room, pictures[0], [-2.55, 2.02, -3.92], 0, [0.62, 0.76]);
  const oldPrint = addFramedPicture(room, pictures[1], [2.55, 2.02, -3.92], 0, [0.62, 0.76]);
  const portraitAt: [number, number, number] = [2.16, 1.91, -3.92];
  let portraitTexture: THREE.CanvasTexture | undefined;
  // This visit's medal ceremony is the only source for the victory portrait.
  function hangPhoto(photo: HTMLCanvasElement) {
    if (portraitTexture) {
      portraitTexture.image = photo;
      portraitTexture.needsUpdate = true;
      return;
    }
    portraitTexture = new THREE.CanvasTexture(photo);
    portraitTexture.colorSpace = THREE.SRGBColorSpace;
    pictures.push(portraitTexture);
    oldPrint.visible = false;
    const frame = addFramedPicture(room, portraitTexture, portraitAt, 0, [0.92, 0.92]);
    const print = frame.children.at(-1) as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
    print.material.emissiveMap = portraitTexture;
    print.material.emissive.setScalar(0.6);
  }
  addFramedPicture(room, pictures[2], [-4.52, 2.08, -1.7], Math.PI / 2, [0.46, 0.58]);
  addFramedPicture(room, pictures[3], [-4.52, 2.08, 1.85], Math.PI / 2, [0.46, 0.58]);
  addFramedPicture(room, pictures[4], [4.52, 2.08, 2.35], -Math.PI / 2, [0.46, 0.58]);
  addFramedPicture(room, pictures[0], [-2.1, 1.72, 4.22], Math.PI, [0.58, 0.72]);
  addFramedPicture(room, pictures[1], [2.2, 1.72, 4.22], Math.PI, [0.58, 0.72]);
  addFramedPicture(room, pictures[3], [-3.35, 1.72, 4.22], Math.PI, [0.46, 0.58]);
  addFramedPicture(room, pictures[4], [3.4, 1.72, 4.22], Math.PI, [0.46, 0.58]);

  addHolly(room, [-3.3, 2.42, -3.9]);
  addHolly(room, [3.3, 2.42, -3.9]);
  addHolly(room, [-4.48, 2.42, -0.7], Math.PI / 2);
  addHolly(room, [-4.48, 2.42, 2.6], Math.PI / 2);
  addHolly(room, [4.48, 2.42, 2.9], -Math.PI / 2);
  addHolly(room, [-1.1, 2.24, 4.18], Math.PI);
  addHolly(room, [1.3, 2.24, 4.18], Math.PI);
  addBow(room, [-1.55, 2.5, -3.88]);
  addBow(room, [1.55, 2.5, -3.88]);
  addBow(room, [0.15, 2.28, 4.16]);

  const consoleTable = new THREE.Group();
  consoleTable.position.set(0.1, 0, 3.72);
  addBox(consoleTable, [1.7, 0.08, 0.42], [0, 0.78, 0], woodTrim);
  addBox(consoleTable, [0.08, 0.76, 0.08], [-0.74, 0.38, 0.14], woodTrim);
  addBox(consoleTable, [0.08, 0.76, 0.08], [0.74, 0.38, 0.14], woodTrim);
  addBox(consoleTable, [0.08, 0.76, 0.08], [-0.74, 0.38, -0.14], woodTrim);
  addBox(consoleTable, [0.08, 0.76, 0.08], [0.74, 0.38, -0.14], woodTrim);
  [-0.52, 0.52].forEach((x, index) => {
    const candle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.034, 0.18, 12),
      candleMat,
    );
    candle.position.set(x, 0.91, 0);
    consoleTable.add(candle);
    const flameMat = createCandleFlame(6 + index);
    candleFlames.push(flameMat);
    const flame = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 0.12), flameMat);
    flame.position.set(x, 1.06, 0.01);
    consoleTable.add(flame);
    const light = new THREE.PointLight("#ffd39a", 0.35, 1.6);
    light.position.set(x, 1.08, 0.04);
    candleLights.push(light);
    consoleTable.add(light);
  });
  addBox(
    consoleTable,
    [0.28, 0.18, 0.2],
    [0, 0.91, 0],
    new THREE.MeshStandardMaterial({ color: "#9d1c24", roughness: 0.5 }),
  );
  addBow(consoleTable, [0, 1.04, 0.02], "#d4b15a");
  room.add(consoleTable);
  const desk = writingDesk(room, woodTrim, wainscotMat);
  let nearNote = false;
  let reading = false;

  addCurtain(room, [4.42, 1.82, -1.52]);
  addCurtain(room, [4.42, 1.82, 0.42]);
  addNutcracker(room, [-3.85, 0, 1.55]);
  addNutcracker(room, [3.85, 0, 3.35]);
  addSled(room, [-3.7, 0, -2.55], 0.4);

  const mistletoe = new THREE.Group();
  mistletoe.position.set(0.2, 3.18, 0.4);
  addHolly(mistletoe, [0, 0, 0]);
  addHolly(mistletoe, [0.05, -0.04, 0.03], 0.8);
  const mistletoeStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.008, 0.28, 6),
    new THREE.MeshStandardMaterial({ color: "#1d5a34", roughness: 0.7 }),
  );
  mistletoeStem.position.y = 0.16;
  mistletoe.add(mistletoeStem);
  room.add(mistletoe);

  addBox(room, [0.12, 1.58, 0.1], [4.52, 1.82, -1.38], woodTrim);
  addBox(room, [0.12, 1.58, 0.1], [4.52, 1.82, 0.28], woodTrim);
  addBox(room, [0.12, 0.1, 1.76], [4.52, 2.56, -0.55], woodTrim);
  addBox(room, [0.12, 0.1, 1.76], [4.52, 1.08, -0.55], woodTrim);
  const windowGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(1.52, 1.38),
    new THREE.MeshPhysicalMaterial({
      color: "#d7e6f5",
      transparent: true,
      opacity: 0.07,
      roughness: 0.04,
      metalness: 0.02,
      transmission: 0.86,
      thickness: 0.02,
    }),
  );
  windowGlass.rotation.y = -Math.PI / 2;
  windowGlass.position.set(4.5, 1.82, -0.55);
  room.add(windowGlass);

  addBox(room, [0.05, 1.38, 0.05], [4.48, 1.82, -0.55], woodTrim);
  addBox(room, [0.05, 0.05, 1.52], [4.48, 1.82, -0.55], woodTrim);

  const outdoors = addOutdoorWorld(scene, night);

  const moonLight = new THREE.DirectionalLight("#c9dbff", 0.85);
  moonLight.position.set(12, 8, -1.4);
  scene.add(moonLight);
  const yardLight = new THREE.PointLight("#e4f0ff", 5.4, 28);
  yardLight.position.set(11.2, 4.6, -0.45);
  scene.add(yardLight);

  const snowCount = 420;
  const snowPositions = new Float32Array(snowCount * 3);
  const snowDrift = new Float32Array(snowCount);
  for (let i = 0; i < snowCount; i += 1) {
    snowPositions[i * 3] = 5.15 + Math.random() * 9.5;
    snowPositions[i * 3 + 1] = Math.random() * 4.6;
    snowPositions[i * 3 + 2] = -4.2 + Math.random() * 8.2;
    snowDrift[i] = 0.2 + Math.random() * 0.6;
  }
  const snowGeometry = new THREE.BufferGeometry();
  snowGeometry.setAttribute("position", new THREE.BufferAttribute(snowPositions, 3));
  const snow = new THREE.Points(
    snowGeometry,
    new THREE.PointsMaterial({
      map: snowMap,
      color: "#f4f7fb",
      size: 0.07,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }),
  );
  scene.add(snow);

  const chair = new THREE.Group();
  chair.position.set(2.35, 0, 0.85);
  chair.rotation.y = -0.85;
  const fabric = new THREE.MeshStandardMaterial({ color: "#7a3a32", roughness: 0.78 });
  addRoundedBox(chair, [0.92, 0.18, 0.86], [0, 0.44, 0], fabric, 0.05);
  addRoundedBox(chair, [0.92, 0.74, 0.16], [0, 0.86, -0.35], fabric, 0.05);
  addRoundedBox(chair, [0.14, 0.38, 0.78], [-0.4, 0.62, 0], fabric, 0.04);
  addRoundedBox(chair, [0.14, 0.38, 0.78], [0.4, 0.62, 0], fabric, 0.04);
  addBox(chair, [0.1, 0.42, 0.1], [-0.32, 0.21, 0.3], woodTrim);
  addBox(chair, [0.1, 0.42, 0.1], [0.32, 0.21, 0.3], woodTrim);
  addBox(chair, [0.1, 0.42, 0.1], [-0.32, 0.21, -0.3], woodTrim);
  addBox(chair, [0.1, 0.42, 0.1], [0.32, 0.21, -0.3], woodTrim);
  const throwBlanket = new THREE.Mesh(
    new RoundedBoxGeometry(0.7, 0.05, 0.42, 2, 0.02),
    new THREE.MeshStandardMaterial({ color: "#efe2c8", roughness: 0.9 }),
  );
  throwBlanket.position.set(0.02, 0.56, 0.08);
  throwBlanket.rotation.z = 0.08;
  chair.add(throwBlanket);
  room.add(chair);

  const lamp = new THREE.Group();
  lamp.position.set(3.35, 0, 1.55);
  addBox(lamp, [0.28, 0.06, 0.28], [0, 0.03, 0], woodTrim);
  addBox(lamp, [0.05, 1.15, 0.05], [0, 0.62, 0], woodTrim);
  const shade = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.22, 0.24, 20, 1, true),
    new THREE.MeshStandardMaterial({
      color: "#f0d7a8",
      emissive: "#ffcc88",
      emissiveIntensity: 0.55,
      roughness: 0.7,
      side: THREE.DoubleSide,
    }),
  );
  shade.position.y = 1.28;
  lamp.add(shade);
  const lampLight = new THREE.PointLight("#ffd7a1", 1.2, 4.5);
  lampLight.position.set(0, 1.25, 0);
  lamp.add(lampLight);
  room.add(lamp);

  scene.add(new THREE.HemisphereLight("#f6e2c4", "#2a1a12", 0.62));
  const fill = new THREE.DirectionalLight("#ffe6c4", 0.32);
  fill.position.set(1.8, 4.2, 3.4);
  scene.add(fill);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.14, 0.22, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  let yaw = START_YAW;
  let pitch = START_PITCH;
  let frame = 0;
  let disposed = false;
  let portrait = false;
  let walked = false;
  let moveForward = 0;
  let moveStrafe = 0;
  let sprinting = false;
  let posX = START_X;
  let posZ = START_Z;
  let heightOffset = 0;
  let verticalVelocity = 0;
  let grounded = true;

  const applyCamera = () => {
    camera.rotation.y = yaw;
    camera.rotation.x = pitch;
    camera.position.set(
      posX,
      (portrait ? PORTRAIT_EYE_HEIGHT : EYE_HEIGHT) + heightOffset,
      posZ,
    );
  };
  applyCamera();

  const placeAtStart = () => {
    posX = START_X;
    posZ = portrait ? PORTRAIT_START_Z : START_Z;
    heightOffset = 0;
    verticalVelocity = 0;
    grounded = true;
    walked = false;
    applyCamera();
  };

  let mission: ReturnType<typeof createMission> | undefined;
  let active = false;
  let nearDoor = false;
  const entry = { from: new THREE.Vector3(), turn: 0, pitch: 0, fov: 0 };
  const roomBackground = scene.background;

  // Looking down the hall (+X) corresponds to looking left in the cabin (-X).
  // Draw the room over the live freight bay until the open door is behind us.
  function crossThreshold(view: THREE.PerspectiveCamera, seconds: number) {
    const face = THREE.MathUtils.smoothstep(seconds, 0, 0.93);
    const open = THREE.MathUtils.smoothstep(seconds, hallDoor.opens, hallDoor.clear);
    camera.position.set(hallDoor.x - view.position.x - 4.65, view.position.y, 0.2 + hallDoor.z - view.position.z);
    camera.position.lerp(entry.from, 1 - face);
    camera.rotation.set(
      THREE.MathUtils.lerp(entry.pitch, view.rotation.x, face),
      Math.PI + view.rotation.y + entry.turn * (1 - face),
      view.rotation.z * face, "YXZ",
    );
    camera.fov = THREE.MathUtils.lerp(entry.fov, view.fov, face);
    camera.updateProjectionMatrix();
    hinge.rotation.y = -open * Math.PI * 0.52;
    if (mobile && open > 0 && open < 1) fireLight.shadow.needsUpdate = true;
    spill.intensity = open * (1.28 + 0.61 * Math.cos(seconds * 6));
    handle.emissiveIntensity = 0.15 + (1 - open) * 0.7;
    renderer.toneMappingExposure = 0.96 - open * 0.12;
    if (seconds < hallDoor.opens) {
      bloom.strength = 0.14 * (1 - face);
      composer.render();
      return;
    }
    outdoors.visible = false;
    scene.background = null;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(scene, camera);
    renderer.autoClear = true;
    scene.background = roomBackground;
    outdoors.visible = true;
  }
  let walkingIn = false;
  function returnHome(photo: HTMLCanvasElement, view: THREE.PerspectiveCamera, seconds: number) {
    if (!walkingIn) {
      walkingIn = true;
      hinge.visible = false;
      spill.intensity = 0;
      fireLight.shadow.needsUpdate = true;
      bloom.strength = 0.14;
      hangPhoto(photo);
    }

    // Match the two sides of the doorway, then follow the edge of the rug
    // around the tree. Hold the new portrait in frame before facing the fire.
    const { smoothstep, lerp } = THREE.MathUtils;
    const t = Math.max(0, seconds);
    const step = 1 - (1 - Math.min(1, t / 4.1)) ** 2;
    const turn = smoothstep(t, 0.42, 3.7);
    const settle = smoothstep(t, 4.95, 7.25);
    const focus = smoothstep(t, 2, 4.18) * (1 - settle);
    const eye = portrait ? PORTRAIT_EYE_HEIGHT : EYE_HEIGHT;
    const px = lerp(-4.65, START_X, step) - (view.position.z - doorstep);
    const pz = 0.2 + view.position.x + (START_Z - 0.2) * smoothstep(t, 0, 1.55)
      + (portrait ? (PORTRAIT_START_Z - START_Z) * smoothstep(t, 1.25, 4.1) : 0);
    const py = lerp(view.position.y, eye, smoothstep(t, 0, 1.65))
      + 0.024 * Math.sin(t * 11.42) * (1 - step);
    const [frameX, frameY, frameZ] = portraitAt;
    const distance = Math.hypot(px - frameX, pz - frameZ);
    const photoYaw = Math.atan2(px - frameX, pz - frameZ);
    const photoPitch = Math.atan2(frameY - py, distance);
    camera.position.set(px, py, pz);
    camera.rotation.set(
      lerp(lerp(view.rotation.x, photoPitch, turn), START_PITCH, settle),
      lerp(lerp(view.rotation.y - Math.PI / 2, photoYaw, turn), START_YAW, settle),
      0, "YXZ",
    );
    // Fit the entire frame on narrow phones too.
    const photoFov = THREE.MathUtils.radToDeg(2 * Math.atan(
      0.765 / (distance * Math.min(1, camera.aspect)),
    ));
    camera.fov = lerp(lerp(view.fov, openingFov(), turn), photoFov, focus);
    camera.updateProjectionMatrix();
    if (t > 0.6 && !hinge.visible) {
      hinge.visible = true;
      hinge.rotation.y = 0;
      fireLight.shadow.needsUpdate = true;
    }
    renderer.toneMappingExposure = 0.96;
    renderRoom(timer.getElapsed());
    if (t < 7.25) return;

    active = walkingIn = false;
    yaw = START_YAW;
    pitch = START_PITCH;
    moveForward = moveStrafe = 0;
    sprinting = false;
    placeAtStart();
    onPhase("room");
  }

  const resize = () => {
    mission?.resize();
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    const aspect = width / Math.max(height, 1);
    portrait = aspect < 0.85;
    if (!walked) {
      posX = START_X;
      posZ = portrait ? PORTRAIT_START_Z : START_Z;
    }
    applyCamera();
    renderer.setSize(width, height, false);
    composer.setSize(width, height);
    bloom.setSize(width, height);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  };
  resize();

  const timer = new THREE.Timer();
  timer.connect(document);

  const animate = (timestamp?: number) => {
    if (disposed) {
      return;
    }
    timer.update(timestamp);
    const t = timer.getElapsed();
    const dt = Math.min(timer.getDelta(), 0.05);
    if (active) {
      mission?.frame(Math.min(timer.getDelta(), 0.12));
      frame = requestAnimationFrame(animate);
      return;
    }
    const distance = Math.hypot(posX + 4.56, posZ - 0.2);
    handle.emissiveIntensity = distance < 1.9 ? 1.6 + Math.sin(t * 4) : 0.08;
    if (nearDoor !== (distance < 1.65)) {
      nearDoor = distance < 1.65;
      onDoor(nearDoor);
    }
    const noteDistance = Math.hypot(posX - 3.28, posZ + 3.24);
    if (!reading && nearNote !== (noteDistance < 1.82)) {
      nearNote = noteDistance < 1.82;
      onNote(nearNote ? "near" : "away");
    }
    desk.seal.material.emissiveIntensity = 0.75 + 0.55 * Math.sin(t * 3);
    if (!reading && (moveForward !== 0 || moveStrafe !== 0)) {
      const length = Math.max(1, Math.hypot(moveForward, moveStrafe));
      const forward = moveForward / length;
      const strafe = moveStrafe / length;
      const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;
      const next = resolveWalkPosition(
        posX + (-Math.sin(yaw) * forward + Math.cos(yaw) * strafe) * speed * dt,
        posZ + (-Math.cos(yaw) * forward - Math.sin(yaw) * strafe) * speed * dt,
      );
      posX = next.x;
      posZ = next.z;
      walked = true;
      applyCamera();
    }
    if (!grounded || verticalVelocity !== 0) {
      verticalVelocity -= GRAVITY * dt;
      heightOffset += verticalVelocity * dt;
      if (heightOffset <= 0) {
        heightOffset = 0;
        verticalVelocity = 0;
        grounded = true;
      }
      applyCamera();
    }
    renderRoom(t);
    frame = requestAnimationFrame(animate);
  };

  function renderRoom(t: number) {
    const flicker =
      0.72 +
      Math.sin(t * 11.3) * 0.12 +
      Math.sin(t * 19.7) * 0.08 +
      Math.sin(t * 4.1) * 0.06;
    fireLight.intensity = 2.8 + flicker * 1.1;
    emberLight.intensity = 0.9 + flicker * 0.5;
    glow.intensity = 1.2 + Math.sin(t * 2.2) * 0.2;
    star.rotation.y = t * 0.6;
    star.rotation.z = Math.sin(t * 0.8) * 0.12;

    candleFlames.forEach((material, index) => {
      material.uniforms.uTime.value = t;
      candleLights[index].intensity = 0.32 + Math.sin(t * 12 + index) * 0.12;
    });

    lights.forEach((bulb, index) => {
      const material = bulb.material as THREE.MeshStandardMaterial;
      const chase = 0.5 + 0.5 * Math.sin(t * 2.4 + index * 0.45);
      material.emissiveIntensity = 0.7 + chase * 0.85;
    });

    garland.forEach((puff, index) => {
      puff.position.y = 2.46 + Math.sin(t * 0.8 + index * 0.35) * 0.012;
    });

    const emberPositionsAttr = embers.geometry.getAttribute("position");
    for (let i = 0; i < emberCount; i += 1) {
      emberLife[i] += 0.012 + (i % 5) * 0.0015;
      if (emberLife[i] > 1) {
        emberLife[i] = 0;
        emberPositionsAttr.setXYZ(
          i,
          (Math.random() - 0.5) * 0.65,
          0.32,
          -3.24 + Math.random() * 0.1,
        );
      } else {
        emberPositionsAttr.setY(i, emberPositionsAttr.getY(i) + 0.012);
        emberPositionsAttr.setX(
          i,
          emberPositionsAttr.getX(i) + Math.sin(t * 3 + i) * 0.0015,
        );
      }
    }
    emberPositionsAttr.needsUpdate = true;

    const snowAttr = snow.geometry.getAttribute("position");
    for (let i = 0; i < snowCount; i += 1) {
      let y = snowAttr.getY(i) - 0.01 - (i % 5) * 0.001;
      let x = snowAttr.getX(i) + Math.sin(t * snowDrift[i] + i) * 0.0018;
      if (y < 0.02) {
        y = 3.8 + Math.random() * 0.8;
        x = 5.15 + Math.random() * 9.5;
        snowAttr.setZ(i, -4.2 + Math.random() * 8.2);
      }
      snowAttr.setY(i, y);
      snowAttr.setX(i, x);
    }
    snowAttr.needsUpdate = true;

    composer.render();
  }
  frame = requestAnimationFrame(animate);

  return {
    interact() {
      if (active) {
        mission?.interact();
        return true;
      }
      if (nearNote) {
        reading = !reading;
        desk.letter.visible = !reading;
        fireLight.shadow.needsUpdate = true;
        onNote(reading ? "reading" : "near");
        return true;
      }
      if (!nearDoor) return false;
      entry.from.copy(camera.position);
      const angle = camera.rotation.y - Math.PI / 2;
      entry.turn = Math.atan2(Math.sin(angle), Math.cos(angle));
      entry.pitch = camera.rotation.x;
      entry.fov = camera.fov;
      mission ??= createMission(renderer, hud, returnHome, onPhase, crossThreshold, mixEntry, mobile, onMode, onResult);
      mission.start();
      mission.move(moveForward, moveStrafe, sprinting);
      active = true;
      nearDoor = false;
      onDoor(false);
      onPhase("entry");
      return true;
    },
    setTicket(ticket) { mission?.setTicket(ticket); },
    aim(dx, dy) {
      if (active) mission?.look(dx, dy);
    },
    sight(x,y){ if(active) mission?.sight(x,y); },
    fire(on) {
      if (active) mission?.fire(on);
    },
    pause(value) {
      if (active) mission?.pause(value);
    },
    setLook(nextYaw, nextPitch) {
      if (active) return;
      yaw = nextYaw;
      pitch = nextPitch;
      applyCamera();
    },
    setFov(fov) {
      if (active || reading) return;
      camera.fov = fov;
      camera.updateProjectionMatrix();
    },
    setMove(forward, strafe, sprint = false) {
      if (active) mission?.move(forward, strafe, sprint);
      moveForward = forward;
      moveStrafe = strafe;
      sprinting = sprint;
    },
    jump(held=true) {
      if (active) return mission?.jump(held);
      if(!held) return;
      if (!grounded) {
        return;
      }
      grounded = false;
      verticalVelocity = JUMP_SPEED;
    },
    resetPose() {
      yaw = START_YAW;
      pitch = START_PITCH;
      moveForward = 0;
      moveStrafe = 0;
      sprinting = false;
      placeAtStart();
    },
    resize,
    dispose() {
      disposed = true;
      mission?.dispose();
      cancelAnimationFrame(frame);
      timer.dispose();
      fireTexture.dispose();
      fireMaterial.dispose();
      wood.dispose();
      brick.dispose();
      wall.dispose();
      night.dispose();
      snowMap.dispose();
      rugMap.dispose();
      desk.address.dispose();
      treeBark.dispose();
      needlesMap.dispose();
      pictures.forEach((texture) => texture.dispose());
      candleFlames.forEach((material) => material.dispose());
      composer.dispose();
      renderer.dispose();
      scene.traverse((object) => {
        if (
          object instanceof THREE.Mesh ||
          object instanceof THREE.Points ||
          object instanceof THREE.InstancedMesh
        ) {
          object.geometry.dispose();
          const material = object.material;
          if (Array.isArray(material)) {
            material.forEach((entry) => entry.dispose());
          } else {
            material.dispose();
          }
        }
      });
    },
  };
}
