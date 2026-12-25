import * as T from "three";
import { fir, lodge, figure, box } from "./solstice-models";

export const doorstep = -12.84;

export function northPole() {
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0x384882, 0.0128);
  const clock = { value: 0 };
  const siege = { value: 0 };
  const sky = new T.Mesh(
    new T.SphereGeometry(165, 48, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { clock, siege },
      vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec3 ray;
      uniform float clock;
      uniform float siege;
      void main() {
        vec3 d=normalize(ray);
        float h=max(0.,d.y);
        vec3 col=mix(vec3(.067,.109,.279),vec3(.003,.009,.055),smoothstep(-.12,.39,h));
        float a=atan(d.x,-d.z);
        float arc=.22+.085*sin(4.*a+clock*.18)+.066*cos(7.*a-clock*.1);
        float wave=h-arc;
        float veil=.39+.22*sin(a*47.+sin(a*19.)*4.+clock*.59)+.13*sin(a*126.+clock);
        col+=mix(vec3(.01,.69,.46),vec3(.362,.073,.69),smoothstep(-.06,.2,wave))
          *veil*exp(-abs(wave)*8.)*smoothstep(-.08,.01,wave);
        float moon=distance(d,normalize(vec3(-.57,.281,-1.)));
        col+=vec3(.57,.784,1.)*(.023/(moon+.027)+2.*(1.-smoothstep(.061,.063,moon)));
        float smoke=.45+.21*sin(12.*a+7.*d.y+clock*.42)+.13*sin(31.*a+10.*d.y-clock*.7);
        float glow=exp(-abs(d.y+.075)*8.);
        col=mix(col,col*vec3(.52,.39,.56)+vec3(.48,.048,.009)*glow*smoke,siege);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  scene.add(sky);
  const stars = new T.BufferGeometry();
  const points = [];
  for (let i = 0; i < 2400; i++) {
    const p = new T.Vector3().randomDirection().multiplyScalar(126);
    points.push(p.x, Math.abs(p.y), p.z);
  }
  stars.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  sky.add(
    new T.Points(
      stars,
      new T.PointsMaterial({ color: 0xffffff, size: 0.214, fog: false }),
    ),
  );
  const snow = new T.BufferGeometry();
  const flakes = new Float32Array(3900);
  for (let i = 0; i < flakes.length; i += 3) {
    flakes[i] = Math.random() * 66 - 33;
    flakes[i + 1] = Math.random() * 36;
    flakes[i + 2] = Math.random() * 76 - 52;
  }
  snow.setAttribute("position", new T.BufferAttribute(flakes, 3));
  const flurry = new T.Points(
    snow,
    new T.PointsMaterial({
      color: 0xffffff,
      size: 0.052,
      opacity: 0.82,
      transparent: true,
    }),
  );
  flurry.frustumCulled = false;
  scene.add(flurry);
  const fill = new T.HemisphereLight(0xc8e4ff, 0x958bc3, 2.05);
  scene.add(fill);
  const sun = new T.DirectionalLight(0xffddae, 2.23);
  sun.position.set(-9, 17, 9);
  scene.add(sun);
  const back = new T.DirectionalLight(0x69f9ff, 2.45);
  back.position.set(8, 5, -12);
  scene.add(back);
  const floor = new T.Mesh(
    new T.PlaneGeometry(320, 320),
    new T.MeshStandardMaterial({ color: 0x6180b6 }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const square = new T.Group();
  scene.add(square);
  const chalet = lodge(0x873f34);
  chalet.position.set(0, 0, -16);
  chalet.scale.setScalar(1.4);
  square.add(chalet);
  // The cabin renders first during the walk inside. Reserve the opening in
  // the depth buffer so the square draws around that live view.
  const opening = new T.Mesh(
    new T.PlaneGeometry(1.5, 2.43),
    new T.MeshBasicMaterial({ colorWrite: false }),
  );
  opening.position.set(0, 1.215, doorstep);
  opening.renderOrder = -10;
  opening.visible = false;
  scene.add(opening);
  const casing = figure((g) => {
    for (const side of [-1, 1]) {
      box(g, 0x502229, side * 0.92, 1.26, 0, 0.35, 2.52, 0.14);
      box(g, 0xffdfac, side * 0.795, 1.26, 0.08, 0.09, 2.52, 0.09);
    }
    box(g, 0x502229, 0, 2.98, 0, 2.19, 1.1, 0.14);
    box(g, 0xffdfac, 0, 2.48, 0.08, 1.68, 0.1, 0.09);
    box(g, 0xf1ae49, 0, 2.98, 0.08, 1.57, 0.62, 0.04);
    for (let i = -1; i <= 1; i++)
      box(g, 0x502229, i * 0.39, 2.98, 0.12, 0.042, 0.64, 0.05);
    box(g, 0xf5ffff, 0, 3.57, 0.07, 2.39, 0.17, 0.47);
  });
  casing.position.z = doorstep;
  const door = figure((g) => {
    box(g, 0x9f1422, 0.75, 1.215, 0, 1.5, 2.43, 0.08);
    for (const x of [0.41, 1.09]) {
      for (const [y, h] of [
        [0.53, 0.76],
        [1.71, 1.12],
      ]) {
        box(g, 0xd73428, x, y, 0.05, 0.54, h, 0.04);
        box(g, 0x861623, x, y, 0.08, 0.46, h - 0.09, 0.03);
      }
    }
    box(g, 0xf9b44e, 1.33, 1.07, 0.08, 0.12, 0.32, 0.08);
    box(g, 0xffcd62, 1.26, 1.12, 0.18, 0.24, 0.075, 0.13);
  });
  door.position.set(-0.75, 0, doorstep + 0.075);
  square.add(casing, door);
  const tree = fir();
  const homes = [lodge(0x823344), lodge(0x26546a), lodge(0x60437d)];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const house = homes[i % 3].clone();
      house.position.set(s * 14, 0, 10 - i * 5.9);
      house.rotation.y = (-s * Math.PI) / 2;
      square.add(house);
    }
    for (let i = 0; i < 7; i++) {
      const t = tree.clone();
      t.position.set(s * (5 + i * 2.6), 0, -15 - Math.random() * 3);
      t.scale.setScalar(1 + Math.random() * 0.97);
      square.add(t);
    }
  }
  const path = figure((g) => {
    box(g, 0x8e1e3a, 0, 0.014, -1, 3.9, 0.027, 23);
    for (const s of [-1, 1]) {
      box(g, 0xe9b553, 1.83 * s, 0.034, -1, 0.052, 0.015, 23);
      for (let i = 0; i < 10; i++) {
        const z = 9 - i * 2.35;
        box(g, 0x32425d, 2.27 * s, 0.29, z, 0.096, 0.596, 0.096);
        box(g, 0xf4ad3b, 2.27 * s, 0.594, z, 0.246, 0.282, 0.246);
        box(g, 0x26354e, 2.27 * s, 0.773, z, 0.318, 0.08, 0.318);
      }
    }
  });
  square.add(path);
  const lights = [];
  for (const s of [-1, 1]) {
    for (let i = 0; i < 10; i++) lights.push(2.27 * s, 0.604, 9 - i * 2.35);
    for (let i = 0; i < 22; i++)
      lights.push(s * (0.16 + i * 0.179), 6.64 - i * 0.12, -12.58);
    for (let i = 0; i < 86; i++)
      lights.push(s * 10, 4.35 + 0.48 * Math.cos(i * 0.293), 11 - i * 0.31);
  }
  const garland = new T.BufferGeometry();
  garland.setAttribute("position", new T.Float32BufferAttribute(lights, 3));
  square.add(
    new T.Points(
      garland,
      new T.PointsMaterial({ size: 0.18, color: 0xffdc79, toneMapped: false }),
    ),
  );
  for (const z of [-10, 2, 9]) {
    const light = new T.PointLight(0xffb457, 34, 11, 2);
    light.position.set(0, 3.2, z);
    square.add(light);
  }

  // The inner streets always have houses within reach of the sleigh.
  const village = new T.Group();
  scene.add(village);
  const rows: T.Group[] = [];
  const chimneys: T.Object3D[] = [];
  for (let i = 0; i < 12; i++) {
    const row = new T.Group();
    row.position.z = 12 - i * 10;
    village.add(row);
    rows.push(row);
    for (let j = -5; j <= 5; j++) {
      if (j === 0) continue;
      const x = j * 9 + Math.random() * 3;
      const isHouse = Math.abs(j) <= 2 || Math.random() < 0.47;
      const obj = isHouse ? homes[(i + Math.abs(j)) % 3].clone() : tree.clone();
      obj.position.set(x, 0, Math.random() * 4);
      obj.rotation.y = Math.random() - 0.5;
      obj.scale.setScalar(0.78 + Math.random() * 0.71);
      if (isHouse) {
        const tip = new T.Object3D();
        tip.position.set(1.53, 5.1, -0.76);
        obj.add(tip);
        chimneys.push(tip);
      }
      row.add(obj);
    }
  }
  const peaks = new T.InstancedMesh(
    new T.ConeGeometry(1, 1, 7),
    new T.MeshStandardMaterial({ color: 0xa2bcdb, flatShading: true }),
    48,
  );
  const peak = new T.Object3D();
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24;
    peak.position.set(Math.sin(a) * 81, -4, Math.cos(a) * 81);
    peak.scale.set(14, 27 + Math.random() * 45, 14);
    peak.updateMatrix();
    peaks.setMatrixAt(i, peak.matrix);
  }
  scene.add(peaks);
  return {
    scene,
    square,
    door,
    opening,
    village,
    chimneys,
    darken(attack: boolean, indoors: boolean) {
      sky.visible = flurry.visible = peaks.visible = floor.visible = !indoors;
      fill.intensity = indoors ? 0.28 : attack ? 0.86 : 1.98;
      back.intensity = indoors ? 0.28 : attack ? 1.53 : 2.45;
      sun.intensity = indoors ? 0.21 : attack ? 1.07 : 2.23;
      scene.fog!.color.setHex(
        indoors ? 0x04060b : attack ? 0x15223e : 0x384882,
      );
      if (village.visible) scene.fog!.color.setHex(0x352037);
      if (scene.fog instanceof T.FogExp2)
        scene.fog.density = indoors ? 0.032 : 0.0128;
    },
    update(
      dt: number,
      time: number,
      camera: T.Camera,
      speed: number,
      runwayEnd = Infinity,
      snowSpeed = speed,
    ) {
      clock.value = time;
      siege.value = T.MathUtils.damp(siege.value, speed > 5 ? 1 : 0, 2, dt);
      floor.material.color.setHex(village.visible ? 0x344e89 : 0x7398c4);

      sky.position.copy(camera.position);
      for (const row of rows) {
        row.position.z += dt * speed;
        if (row.position.z > 21) row.position.z -= 120;
        row.visible = row.position.z < runwayEnd - 8;
      }
      for (let i = 0; i < flakes.length; i += 3) {
        flakes[i + 1] -= dt * (1 + (i % 7) * 0.143);
        flakes[i + 2] += dt * snowSpeed;
        if (flakes[i + 1] < 0) flakes[i + 1] += 36;
        if (flakes[i + 2] > 24) flakes[i + 2] -= 76;
      }
      snow.attributes.position.needsUpdate = true;
      flurry.position.x = Math.sin(time * 0.47) * 1.74;
    },
  };
}
