import * as T from "three";

export function combatEffects(scene: T.Scene) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [r, a] of [
    [0, 1],
    [0.18, 0.97],
    [0.38, 0.76],
    [0.64, 0.37],
    [0.85, 0.09],
    [1, 0],
  ]) {
    grad.addColorStop(r, "rgba(255,255,255," + a + ")");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const pixels = ctx.getImageData(0, 0, 128, 128);
  for (let i = 0; i < 128 * 128; i++) {
    const x = i % 128,
      y = Math.floor(i / 128);
    const wisps =
      Math.sin(0.29 * x + Math.cos(y * 0.16) * 3) *
      Math.cos(y * 0.28 + Math.sin(x * 0.27) * 2);
    pixels.data[i * 4 + 3] *= 0.74 + wisps * 0.39 + Math.random() * 0.14;
  }
  ctx.putImageData(pixels, 0, 0);
  const plume = new T.CanvasTexture(c);
  const flash = new T.PointLight(0xff6825, 0, 19);
  scene.add(flash);
  const pool = Array.from({ length: 7 }, () => {
    const cloud = new T.Group();
    const lobes = Array.from({ length: 22 }, (_, i) => {
      const smoke = i > 14;
      const mat = new T.SpriteMaterial({
        map: plume,
        transparent: true,
        depthWrite: false,
        blending: smoke ? T.NormalBlending : T.AdditiveBlending,
        toneMapped: false,
      });
      const sprite = new T.Sprite(mat);
      cloud.add(sprite);
      const v = new T.Vector3()
        .randomDirection()
        .multiplyScalar(0.6 + Math.random() * 1.5);
      return { sprite, v, smoke };
    });
    const shock = new T.Mesh(
      new T.RingGeometry(0.974, 1, 60),
      new T.MeshBasicMaterial({
        color: 0xffcca3,
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    cloud.add(shock);
    cloud.visible = false;
    scene.add(cloud);
    return { cloud, lobes, shock, age: 2, scale: 1 };
  });
  let next = 0;
  let shake = 0;
  return {
    explode(pos: T.Vector3, size: number) {
      const blast = pool[next++ % pool.length];
      blast.age = 0;
      blast.scale = size;
      blast.cloud.position.copy(pos);
      blast.cloud.visible = true;
      flash.position.copy(pos);
      flash.intensity = 250 * size;
      shake = Math.min(0.082, 0.028 * size);
    },
    update(dt: number, camera: T.Camera, scroll = 0) {
      shake *= Math.exp(-9 * dt);
      camera.position.x += shake * (Math.random() * 2 - 1);
      camera.position.y += shake * (Math.random() * 2 - 1);
      flash.position.z += scroll;
      flash.intensity *= Math.exp(-11 * dt);
      for (const blast of pool) {
        const { cloud, lobes, shock, scale } = blast;
        if (!cloud.visible) continue;
        const t = (blast.age += dt);
        if (t > 1.34) {
          cloud.visible = false;
          continue;
        }
        cloud.position.z += scroll;
        shock.lookAt(camera.position);
        shock.scale.setScalar(scale * (0.27 + 8 * t));
        shock.material.opacity = Math.max(0, 0.82 - 1.9 * t);
        for (const [index, { sprite, v, smoke }] of lobes.entries()) {
          const decay = Math.max(
            0,
            1 - t * (smoke ? 0.75 : 1.63 + index * 0.048),
          );
          sprite.position
            .copy(v)
            .multiplyScalar(scale * (1 - Math.exp(-t * 4.5)));
          sprite.position.y += scale * t * (smoke ? 2 : 1.3);
          sprite.scale.setScalar(
            scale *
              (smoke ? 1 + t * 2 : 1.1 + Math.sin(Math.PI * decay) * 1.32),
          );
          sprite.material.opacity = smoke ? decay * (1 - decay) * 1.43 : decay;
          if (smoke) sprite.material.color.setHex(0x151a21);
          else
            sprite.material.color.setRGB(
              1,
              0.04 + decay ** 3,
              0.015 + decay ** 8,
            );
        }
      }
    },
    dispose() {
      plume.dispose();
    },
  };
}
