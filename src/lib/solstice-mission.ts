import {
  launchBay,
  launchDuration,
  runwayDistance,
  cruiseSpeed,
} from "./solstice-launch";
import {
  deliveryRun,
  flightSeconds,
  stops,
  wrappedPresent,
} from "./solstice-deliveries";
import { cannon } from "./solstice-armory";
import { finishRun, formatPoints, type RunResult, type Victory } from "./solstice-score";
import { Recording, buttons } from "./solstice-replay";
import { rescueParty, tracer } from "./solstice-rescue";
import { dreadnought } from "./solstice-boss";
import {
  bunker,
  hallDoor,
  powerCut,
  sectors,
  sectorDepth,
  flank,
  coverNames,
} from "./solstice-bunker";
import { combatEffects } from "./solstice-effects";
import * as T from "three";
import {
  box,
  figure,
  lodge,
  pilot,
  stride,
  raider,
  santa,
  sleigh,
  workshopElf,
} from "./solstice-models";
import { doorstep, northPole } from "./solstice-sky";

type Phase =
  | "entry"
  | "ambush"
  | "yard"
  | "santa"
  | "rescue"
  | "brief"
  | "stable"
  | "boss"
  | "launch"
  | "flight"
  | "drop"
  | "return"
  | "medal"
  | "home"
  | "entering";
export type MissionMode = Phase | "paused";
type Enemy = {
  model: T.Mesh;
  health: number;
  age: number;
  seed: number;
  heavy: boolean;
  nextShot: number;
};
type Controls = { forward: number; strafe: number; sprint: boolean };
const { clamp, damp } = T.MathUtils;

const waves = [8, 10, 12, 14, 16];
const flightHeight = 13;

const distressAt = powerCut + 0.46;
const revealAt = 5.45;
const pickupAt = 7.28;

// One recording, cut at the breaths between Santa's lines (seconds).
const dialogue = {
  help: [50.56, 53.96, "Help! Rudolph, help!"],
  entry: [0, 3.85, "They’ve got me. Rudolph, can you hear me?"],
  brief: [
    4.1,
    10.93,
    "They’ve locked up the reindeer. Will you fight with me to the sleigh? We can still save Christmas.",
  ],
  santa: [
    11.35,
    18.95,
    "Rudolph, will you cover my sleigh tonight? I’ll deliver the presents. You’ll keep those raiders off my back!",
  ],
  Dasher: [19.32, 22.65, "Dasher’s hit! He’s going down!"],
  Comet: [23.03, 26.43, "Comet! Pull up! Pull up!"],
  Cupid: [26.88, 30.36, "Cupid’s down! Stay with me!"],
  Vixen: [30.83, 34.88, "We’ve lost Vixen. It’s just us now."],
  boss: [
    35.32,
    40.42,
    "One last house! Take out those engines, then hit the core!",
  ],
  medal: [
    40.96,
    50.56,
    "Christmas is saved because of you! Please take this medal, and I hope you have a MERRRRY Christmas!",
  ],
} as const;
type Cue = keyof typeof dialogue;
const hitTimes = { Dasher: 3.5, Comet: 7.4, Cupid: 11.35, Vixen: 15.45 };

const vector = () => new T.Vector3();
const cyan = 0x75faff;

function audioEffects(mobile: boolean) {
  let context: AudioContext | undefined;
  let buffer: AudioBuffer | undefined;
  let recordings: Promise<AudioBuffer | null> | undefined;
  let effects: GainNode;
  let speech: AudioBufferSourceNode | undefined;
  let request = 0;
  // Limit overlapping synthesizers on phones, prioritizing dialogue over rapid-fire effects.
  const voices: number[] = [];
  function canPlay(audio: AudioContext, length: number, volume: number) {
    if (!mobile) return true;
    const now = audio.currentTime;
    for (let i = voices.length - 1; i >= 0; i--)
      if (voices[i] <= now) voices.splice(i, 1);
    if ((speech && volume < 0.09) || voices.length >= (speech ? 4 : 12))
      return false;
    voices.push(now + length);
    return true;
  }
  function stopVoice() {
    request++;
    speech?.stop();
    speech = undefined;
    if (context) effects.gain.setTargetAtTime(1, context.currentTime, 0.1);
  }
  return {
    unlock() {
      if (typeof window === "undefined" || !window.AudioContext) return;
      if (!context) {
        const audio = new AudioContext({
          latencyHint: mobile ? "playback" : "interactive",
        });
        context = audio;
        effects = audio.createGain();
        effects.connect(audio.destination);
        recordings = fetch("/yulelog/santa-radio.wav")
          .then((r) => r.arrayBuffer())
          .then((data) => audio.decodeAudioData(data))
          .catch(() => null); // Keep captions and play working offline.
      }
      if (context.state !== "running") void context.resume();
    },
    stopVoice,
    async speak(cue: Cue) {
      stopVoice();
      const id = request;
      const audio = context;
      if (!audio) return;
      const start = audio.currentTime;
      const clip = await recordings;
      if (!clip || id !== request) return;
      const [from, to] = dialogue[cue];
      const now = audio.currentTime;
      // Preserve the first word even if decoding finishes a few frames late.
      if (now - start > 1.25) return;
      const source = audio.createBufferSource();
      speech = source;
      source.buffer = clip;
      source.connect(audio.destination);
      effects.gain.setTargetAtTime(0.22, now, 0.03);
      source.onended = () => {
        if (speech === source) {
          speech = undefined;
          effects.gain.setTargetAtTime(1, audio.currentTime, 0.12);
        }
      };
      source.start(now + (mobile ? 0.045 : 0), from, to - from);
    },
    get speaking() {
      return !!speech;
    },
    pause(paused: boolean) {
      if (paused) void context?.suspend();
      else void context?.resume();
    },
    play(from: number, to: number, seconds: number, volume = 0.058) {
      if (!context || context.state !== "running") return;
      if (!canPlay(context, seconds, volume)) return;
      const time = context.currentTime;
      const tone = context.createOscillator();
      const gain = context.createGain();
      tone.type = "triangle";
      tone.frequency.setValueAtTime(from, time);
      tone.frequency.exponentialRampToValueAtTime(to, time + seconds);
      gain.gain.setValueAtTime(volume, time);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + seconds);
      tone.connect(gain).connect(effects);
      tone.start();
      tone.stop(time + seconds);
    },
    impact(volume: number, length: number, freq: number) {
      if (!context || context.state !== "running") return;
      if (!canPlay(context, length, volume)) return;
      if (!buffer) {
        buffer = context.createBuffer(
          1,
          context.sampleRate * 2,
          context.sampleRate,
        );
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      const now = context.currentTime;
      const noise = context.createBufferSource();
      noise.buffer = buffer;
      const filter = context.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(freq, now);
      filter.frequency.exponentialRampToValueAtTime(78, now + length * 0.64);
      const gain = context.createGain();
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
      noise.connect(filter).connect(gain).connect(effects);
      noise.start(now, Math.random() * 0.41, length);
    },
    dispose() {
      stopVoice();
      void context?.close();
    },
  };
}

export function createMission(
  renderer: T.WebGLRenderer | null,
  hud: HTMLCanvasElement | null,
  returnHome: (
    photo: HTMLCanvasElement,
    view: T.PerspectiveCamera,
    secondsInside: number,
  ) => void,
  score: (track: "ground" | "flight" | "return") => void,
  crossThreshold: (view: T.PerspectiveCamera, seconds: number) => void,
  mix: (room: number, score: number) => void,
  mobile: boolean,
  onMode: (mode: MissionMode) => void,
  onResult: (victory: Victory) => void,
) {
  const world = northPole();
  const { scene } = world;
  const camera = new T.PerspectiveCamera(64, 1, 0.04, 200);
  camera.rotation.order = "YXZ";
  scene.add(camera);
  const bunkerScene = renderer ? bunker() : {
    root: new T.Group(), passage: new T.Group(), update() {}, lightHall() {},
  };
  scene.add(bunkerScene.root);
  const effects = renderer ? combatEffects(scene) : null;
  const party = rescueParty();
  const santaBeam = tracer(0xffbe32);
  const ambush = tracer(0xff4221);
  scene.add(ambush.beam);
  const boss = dreadnought();
  scene.add(party.group, santaBeam.beam, boss.hull, boss.beam.beam);
  for (const wing of party.wings) scene.add(wing.model, wing.beam.beam);
  let helpUntil = 0;
  let santaShot = 0,
    radio = 0,
    loss: keyof typeof hitTimes = "Dasher",
    blastIndex = 0,
    flak = 0;
  const ctx = (hud && hud.getContext("2d"))!;
  const sound = audioEffects(mobile);
  let musicGain = 1,
    roomLevel = 1,
    combatLevel = 0;
  function mixEntry(room: number, score: number) {
    roomLevel = room;
    combatLevel = score;
    mix(room * musicGain, score * musicGain);
  }
  const noseGlow = new T.PointLight(0xff1622, 2.6, 3.5, 1.6);
  noseGlow.position.set(0, -0.36, -0.67);
  camera.add(noseGlow);
  const gun = cannon();
  camera.add(gun.base);
  const host = santa();
  const hero = pilot();
  const sled = sleigh();
  const shadows = [host, hero, sled, ...party.wings.map((w) => w.model)].map(
    (model) => {
      const disc = new T.Mesh(
        new T.CircleGeometry(1, 24),
        new T.MeshBasicMaterial({
          color: 0x161128,
          transparent: true,
          opacity: 0.31,
          depthWrite: false,
        }),
      );
      disc.rotation.x = -Math.PI / 2;
      disc.scale.set(
        model === sled ? 1.1 : 0.55,
        model === sled ? 1.74 : 0.54,
        1,
      );
      scene.add(disc);
      return { model, disc };
    },
  );
  const team = new T.Group();
  team.add(sled, hero, host);
  scene.add(team);
  const launch = launchBay(team, hero);
  scene.add(launch.rig);
  const run = deliveryRun(scene, world.chimneys);
  const medal = new T.Mesh(
    new T.CylinderGeometry(0.147, 0.147, 0.052, 32),
    new T.MeshStandardMaterial({
      color: 0xffcc46,
      metalness: 0.37,
      roughness: 0.23,
      emissive: 0x9c4708,
    }),
  );
  medal.rotation.x = Math.PI / 2;
  hero.add(medal);
  const ribbon = figure((g) => {
    for (const s of [-1, 1])
      box(g, 0xe93b3e, 0.115 * s, 1.14, 0.774, 0.069, 0.39, 0.036).rotation.z =
        -s * 0.55;
  });
  hero.add(ribbon);
  const harness = figure((g) => {
    for (const s of [-1, 1])
      box(g, 0xffc85c, 0.35 * s, 0.94, -1.7, 0.037, 0.037, 2.52);
  });
  team.add(harness);
  const star = new T.Mesh(
    new T.OctahedronGeometry(0.093),
    new T.MeshBasicMaterial({ color: 0xfff4bb }),
  );
  star.position.z = 0.039;
  star.scale.set(0.79, 0.2, 1.35);
  medal.add(star);
  const lamp = new T.PointLight(0xffb25a, 2.7, 6);
  lamp.position.set(0, 1.94, 0.99);
  hero.add(lamp);

  const house = lodge(0xb23836);
  const gift = wrappedPresent(0xf52637);
  scene.add(house, gift);
  const podium = figure((g) => {
    for (let i = 0; i < 3; i++) {
      const width = 5.44 - i * 0.56;
      const depth = 3.31 - i * 0.49;
      box(g, 0x86172d, 0, 0.12 + i * 0.17, -4, width, 0.17, depth);
      box(
        g,
        0xffbc41,
        0,
        0.19 + i * 0.17,
        -4,
        width + 0.035,
        0.044,
        depth + 0.035,
      );
    }
    box(g, 0xaf1235, 0, 0.562, -4, 4.16, 0.04, 2.18);
    for (const side of [-1, 1]) {
      box(g, 0xe8b754, side * 2.38, 2.28, -5.1, 0.073, 4.5, 0.073);
      box(g, 0x9d142d, side * 2.38, 3.02, -5.07, 0.85, 2.78, 0.1);
      for (const angle of [0, Math.PI / 3, -Math.PI / 3])
        box(g, 0xffda70, side * 2.38, 3.47, -5, 0.062, 0.68, 0.06, angle);
    }
  });
  scene.add(podium);
  const crowd = new T.Group();
  scene.add(crowd);
  const elf = workshopElf();
  for (let i = 0; i < 20; i++) {
    const person = elf.clone();
    person.scale.setScalar(0.63 + (i % 3) * 0.056);
    person.position.set(
      (i % 2 ? 1 : -1) * 3.3,
      0,
      6 - Math.floor(i / 2) * 1.39,
    );
    person.rotation.y = person.position.x > 0 ? -1.4 : 1.4;
    crowd.add(person);
  }
  const foes = [
    raider(false, false),
    raider(true, false),
    raider(false, true),
    raider(true, true),
  ];
  for (const model of foes) {
    model.material.emissive.setHex(0x152308);
    const eyes = figure((g) => {
      for (const side of [-1, 1]) {
        box(
          g,
          0xffbc3b,
          0.214 * side,
          0.147,
          0.509,
          0.232,
          0.046,
          0.018,
          0.23 * side,
        );
        box(g, 0xff4626, 0.288 * side, -0.39, 0.812, 0.103, 0.071, 0.025);
      }
    });
    eyes.material.emissive.setHex(0xff5707);
    model.add(eyes);
  }
  const rounds = Array.from({ length: 24 }, () => {
    const bolt = new T.Mesh(
      new T.SphereGeometry(0.125, 8, 6),
      new T.MeshBasicMaterial({ color: 0xff7219, toneMapped: false }),
    );
    const aura = new T.Mesh(
      new T.SphereGeometry(0.258, 8, 6),
      new T.MeshBasicMaterial({
        color: 0xff2714,
        opacity: 0.42,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    );
    bolt.add(aura);
    bolt.visible = false;
    scene.add(bolt);
    return { bolt, from: vector(), to: vector(), progress: 0, heavy: false };
  });
  const enemies: Enemy[] = [];
  const laser = new T.Mesh(
    new T.CylinderGeometry(0.029, 0.014, 1, 7),
    new T.MeshBasicMaterial({ color: cyan, toneMapped: false }),
  );
  const trail = new T.Mesh(
    new T.CylinderGeometry(0.083, 0.069, 1, 7),
    new T.MeshBasicMaterial({
      color: 0x14cfff,
      transparent: true,
      opacity: 0.27,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  scene.add(laser, trail);
  const sparks = new T.InstancedMesh(
    new T.OctahedronGeometry(0.083),
    new T.MeshBasicMaterial({ toneMapped: false }),
    240,
  );
  sparks.frustumCulled = false;
  scene.add(sparks);
  const particle = new T.Object3D();
  const bits: { p: T.Vector3; v: T.Vector3; life: number; color: T.Color }[] =
    [];
  function burst(origin: T.Vector3, paint: number, count = 16) {
    if (!renderer) return;
    for (let i = 0; i < count; i++)
      bits.push({
        p: origin.clone(),
        v: vector()
          .randomDirection()
          .multiplyScalar(1 + Math.random() * 5),
        color: new T.Color(paint),
        life: 0.48 + Math.random() * 0.42,
      });
  }

  let duck = false,
    crouch = 0,
    advance = 0,
    spin = 0;
  let drift = 0,
    lift = 0,
    dodge = 0,
    roll = 0;
  function detonate(pos: T.Vector3, scale: number) {
    effects?.explode(pos, scale);
    burst(pos, 0xff9a21, 34);
    burst(pos, 0xffda8f, 18);
    sound.impact(0.72, 1.26, 4500);
    sound.play(109, 27, 1, 0.32);
  }
  function clearShots() {
    for (const { bolt } of rounds) bolt.visible = false;
  }
  let phase: Phase = "yard",
    time = 0,
    elapsed = 0,
    paused = false;
  let x = 0,
    z = 8,
    y = 0,
    yaw = 0,
    pitch = 0,
    velocity = 0;
  let aimX = 0,
    aimY = 0,
    firing = false,
    cooldown = 0,
    flash = 0,
    hit = 0,
    hurt = 0;
  let wave = 0,
    spawned = 0,
    cleared = 0,
    spawnIn = 1.3,
    shield = 100,
    protectedUntil = 0;
  let delivered = 0;
  let guards = 0, raiders = 0, hits = 0, bossTenths = 0;
  let rescueSeconds = 0;
  const runStats = () => ({ guards, raiders, hits, bossTenths, rescueTenths: Math.round(rescueSeconds * 10) });
  let result: RunResult | undefined;
  const returnFrom = vector();
  const walkStart = -5.85;
  const approachTime = 1.65;
  const photo = renderer ? document.createElement("canvas") : null;
  let viewing = false;
  let resultsShown = false;
  let recording: Recording | null = null;
  let replay: ArrayBuffer | null = null;
  let pendingButtons = 0;
  let variation = 0;
  let photographed = false,
    width = 0,
    height = 0;
  let hoverText = "",
    direction = 0;
  const input: Controls = { forward: 0, strafe: 0, sprint: false };
  const toTarget = vector();
  const point = vector();
  const origin = vector();
  const axis = new T.Vector3(0, 1, 0);
  const projected = vector();
  const view = vector();
  const ease = (v: number) => T.MathUtils.smoothstep(v, 0, 1);

  function transition(next: Phase) {
    phase = next;
    if (mobile) {
      onMode(next);
      if (next !== "yard" && next !== "ambush" && next !== "boss") {
        duck = false;
        firing = false;
        input.strafe = input.forward = 0;
      }
    }
    clearShots();
    drift = lift = dodge = roll = 0;
    elapsed = 0;
    flash = 0;
    // Keep a held touch on the same target through the boss entrance.
    if (!(mobile && next === "boss" && firing)) aimX = aimY = 0;
    if (next === "flight") {
      launch.reset();
      run.reset();
      spawned = cleared = 0;
      spawnIn = 0.14;
      shield = Math.min(100, shield + 26);
    }
    if (next === "drop") {
      replay = recording?.finish() ?? null;
      recording = null;
    }
    if (next === "home") {
      yaw = 0;
      pitch = -0.04;
      x = 0;
      z = walkStart;
      y = velocity = 0;
    }
    if (next === "rescue" || next === "stable") {
      for (const lock of party.locks) lock.hp = 5;
      x = yaw = pitch = crouch = 0;
      duck = false;
    }
    if (next === "boss") {
      shield = 100;
      for (const enemy of [...enemies]) removeFoe(enemy);
      boss.reset();
      sound.play(180, 32, 2.4, 0.28);
    }
    if (next === "brief" || next === "santa" || next === "medal")
      void sound.speak(next);
    if (next === "launch") blastIndex = 0;
    if (next === "return") {
      returnFrom.copy(team.position);
      score("return");
    }
    if (next === "medal") {
      result = finishRun(runStats());
      team.position.set(0, 0.58, -4);
      team.rotation.set(0, 0, 0);
      hero.position.set(0.69, 0, 0);
      host.position.set(-0.68, 0, 0);
      hero.rotation.y = -0.17;
      host.rotation.y = 0.13;
      sled.position.set(-4, -0.58, -3);
      sound.play(480, 1200, 1.25, 0.13);
    }
  }
  function airborne() {
    return phase === "flight" || phase === "drop" || phase === "boss";
  }
  function breakingOut() {
    return phase === "rescue" || phase === "stable";
  }
  function locksReady() {
    return breakingOut() && elapsed > 0.74;
  }
  function interact() {
    if (viewing || paused || elapsed < 0.38) return;
    if (phase === "brief" || phase === "santa") pendingButtons |= buttons.interact;

    if (phase === "brief") {
      advance = 0.001;
      transition("yard");
      sound.play(440, 880, 0.29);
    } else if (phase === "santa") {
      for (const wing of party.wings) wing.fidget(time, false);
      transition("launch");
      score("flight");
      hero.rotation.y = host.rotation.y = Math.PI;
      host.position.set(0, 0.48, -0.39);
      hero.position.set(0, 0, -3.36);
      sled.position.set(0, 0, 0);
      sound.play(132, 1120, 1.9, 0.16);
    }
  }

  // Both prisons occupy the far end of a live combat lane.
  function santaPeek() {
    const cycle = elapsed % 2.4;
    return ease((cycle - 0.55) / 0.44) * ease((2.21 - cycle) / 0.44);
  }
  function stageRescue() {
    const { group, captain, weapon, transport, bars, locks, wings, key } =
      party;
    const base = 8 - wave * sectorDepth;
    const stable = wave === 4;
    const talk = phase === "brief" || phase === "santa";
    const prison = wave === 2 || stable;
    const fighting = phase === "yard";
    group.visible = wave >= 2 && !advance;
    group.position.set(0, 0, base - 13.4);
    bars.visible = prison && !talk;
    party.centerBar.visible = stable;
    party.captive.group.visible = bars.visible && !stable;
    if (party.captive.group.visible)
      party.captive.animate(time, time < helpUntil);
    bars.scale.x = stable ? 1.82 : 1;
    bars.position.x = stable ? -0.95 : 0;
    transport.visible = stable;
    transport.position.x = 2.83;
    key.position.set(talk ? -0.71 : 0.36, 3.24, 2.27);
    key.intensity = talk ? 24 : 12;
    for (const lock of locks) {
      lock.mesh.visible = locksReady() && lock.hp > 0;
      lock.mesh.position.set(
        bars.position.x + 1.48 * bars.scale.x * lock.side,
        1.57,
        1.57,
      );
      lock.mesh.rotation.z = time * 1.6;
      lock.mesh.getWorldPosition(lock.at);
    }
    if (stable) {
      wings.forEach(({ model, fidget }, i) => {
        fidget(time, bars.visible);
        model.visible = group.visible;
        model.position.set(
          -2.95 + 1.34 * i,
          0.04,
          group.position.z - 0.21 - Math.abs(i - 1.5) * 0.29,
        );
        model.rotation.set(0, (1.5 - i) * 0.18, 0);
      });
    }
    const escort = fighting && wave >= 3;
    weapon.visible = escort || talk;
    captain.visible = talk || escort;
    party.wall.visible = escort;
    captain.rotation.z = 0;
    weapon.position.x = -0.66;
    if (escort) {
      const side = wave === 3 ? -1 : 1;
      const peek = santaPeek();
      party.wall.position.set(side * 3.38, 0, 8.78);
      const allyX = side * (3.35 - 1.48 * peek);
      captain.position.set(
        allyX,
        -0.39 * (1 - peek) + 0.026 * Math.sin(time * 6),
        10.18,
      );
      captain.rotation.z = -side * peek * 0.14;
      weapon.position.x = side * 0.66;
      const target = enemies[enemies.length - 1]?.model.position;
      captain.rotation.y =
        Math.PI +
        (target
          ? Math.atan2(allyX - target.x, base - 3.22 - target.z)
          : allyX * 0.074);
    } else {
      captain.position.set(talk ? -0.61 : 0, 0.04, talk ? 2.13 : 0);
      captain.rotation.y = talk ? 0.21 : 0;
    }
    if (!talk && !fighting) {
      // Keep the approach to both cells inside a useful aiming cone.
      yaw = clamp(yaw, -0.78, 0.88);
      pitch = clamp(pitch, -0.42, 0.42);
    }
    if (!fighting) {
      bunkerScene.update(time, wave, base, 0, false);
      const t = ease(elapsed / 1.04);
      if (talk) {
        camera.position.set(0.36, 1.68, group.position.z + 5.59 - 0.59 * t);
        camera.lookAt(0, 1.39, group.position.z + 2.18);
      } else {
        camera.position.set(0, 1.77, base - t * (stable ? 5.62 : 7.14));
        camera.rotation.set(pitch, yaw, 0, "YXZ");
      }
    }
  }
  function onRay(at: T.Vector3, radius: number) {
    toTarget.subVectors(at, camera.position);
    const along = toTarget.dot(view);
    return along > 0 && toTarget.lengthSq() - along * along < radius * radius;
  }
  function breakLock() {
    for (const lock of party.locks) {
      if (!lock.hp || !onRay(lock.at, mobile ? 0.66 : 0.475)) continue;
      point.copy(lock.at);
      hit = 0.13;
      burst(point, 0xffb229, 5);
      if (--lock.hp === 0) {
        lock.mesh.visible = false;
        detonate(point, 1.05);
        if (party.locks.every((l) => l.hp === 0)) {
          transition(phase === "rescue" ? "brief" : "santa");
          sound.play(410, 1320, 0.72);
        }
      }
      return;
    }
  }

  function damage(enemy: Enemy, amount: number, color: number) {
    enemy.health -= amount;
    if (enemy.health <= 0) {
      detonate(
        enemy.model.position,
        enemy.model.scale.x * (airborne() ? 2.12 : 1.27),
      );
      removeFoe(enemy);
      cleared++;
      sound.play(740, 115, 0.22, 0.1);
    } else burst(enemy.model.position, color, 3);
  }
  function support(dt: number) {
    ambush.beam.visible = false;
    const runway =
      phase === "return"
        ? ease((elapsed - 1.84) / 0.45)
        : phase === "launch"
          ? 1 - ease((elapsed - 2.64) / 0.62)
          : 0;
    const step =
      phase === "launch"
        ? time * 8 + Math.min(0, elapsed - 3.26) * 4
        : time * 8;
    stride(
      hero,
      step,
      airborne() ||
        phase === "launch" ||
        (phase === "return" && elapsed < 3.85),
      runway,
    );
    santaShot -= dt;
    const escort = phase === "yard" && wave >= 3 && !advance;
    santaBeam.beam.visible = escort && santaShot > 0.12;
    if (escort && enemies.length) {
      const enemy = enemies[enemies.length - 1];
      const cycle = elapsed % 2.4;
      if (cycle <= dt || (cycle >= 0.39 && cycle - dt < 0.39)) {
        // Incoming fire sparks against his barricade during the reload.
        party.wall.localToWorld(point.set(0, 1.76, 0.24));
        ambush.fire(enemy.model.position, point, 0.055);
        burst(point, 0xff8036, 13);
        sound.impact(0.18, 0.19, 3700);
      } else if (cycle < 0.1 || (cycle > 0.39 && cycle < 0.5))
        ambush.beam.visible = true;
      if (santaPeek() > 0.95 && santaShot <= 0) {
        party.weapon.localToWorld(origin.set(0, 0, 1.12));
        santaBeam.fire(origin, enemy.model.position, 0.071);
        burst(origin, 0xffd682, 5);
        damage(enemy, 2, 0xffc242);
        sound.play(584, 76, 0.21);
        santaShot = 0.26;
      }
    }
    for (const [i, wing] of party.wings.entries()) {
      const { model, side, beam } = wing;
      beam.beam.visible = false;
      const flying = airborne() || phase === "launch";
      stride(model, step + i, flying, runway);
      wing.exhaust.visible = flying && !wing.down;
      wing.exhaust.scale.z = 0.72 + 0.21 * Math.sin(time * 13 + i);
      if (!airborne() && phase !== "launch") {
        if (wave !== 4 || !party.group.visible) model.visible = false;
        continue;
      }
      const p = team.position;
      const spread = Math.min(1, camera.aspect / 1.36);
      const untilHit = hitTimes[wing.name] - elapsed;
      const intercept = phase === "flight" && untilHit <= 1.6;
      if (intercept && !wing.down && untilHit <= 0) {
        wing.down = 0.001;
        loss = wing.name;
        radio = dialogue[loss][1] - dialogue[loss][0];
        void sound.speak(loss);
        detonate(point.copy(model.position).add(origin.set(0, 1, 0)), 1.35);
        sound.play(960, 56, 2.6, 0.18);
      }
      if (wing.down) {
        wing.down += dt;
        const fall = wing.down;
        model.visible = fall < 3;
        if (!model.visible) continue;
        // Stagger, then spiral through the foreground before dropping out of formation.
        model.position.set(
          p.x +
            side * spread * (2.48 + 0.68 * Math.sin(fall * 3.1) + 1.41 * fall),
          p.y + 2.35 + Math.sin(fall * 2.3) * 0.76 - 0.74 * fall * fall,
          p.z - 6.4 - 2.05 * fall,
        );
        model.rotation.set(
          -fall * 0.41,
          Math.PI + side * fall * 0.49,
          side * fall * 3.7,
        );
        model.localToWorld(point.set(0, 0.9, -0.24));
        if (
          fall < 2.5 &&
          Math.floor(fall * 32) !== Math.floor((fall - dt) * 32)
        )
          burst(point, Math.random() < 0.55 ? 0xff7c11 : 0x483c45, 4);
        if (fall >= 2.47 && fall - dt < 2.47) detonate(point, 2.54);
        continue;
      }
      model.visible = true;
      const outer = i >= 2;
      const attack =
        phase === "flight"
          ? Math.pow(0.5 + 0.5 * Math.sin(time * 1.68 + i * 1.67), 3)
          : 0;
      const pullIn = intercept ? ease((1.6 - untilHit) / 1.23) : 0;
      model.position.set(
        p.x +
          side *
            spread *
            T.MathUtils.lerp(
              (outer ? 6.28 : 3.26) +
                attack * 0.74 +
                0.36 * Math.sin(time * 2 + i),
              2.48,
              pullIn,
            ),
        p.y +
          T.MathUtils.lerp(
            (outer ? 2.86 : 0.44) +
              attack * 1.35 +
              Math.sin(time * 3 + i) * 0.32,
            2.35,
            pullIn,
          ),
        p.z -
          T.MathUtils.lerp(
            (outer ? 8.46 : 5.17) +
              attack * 4.1 -
              0.44 * Math.cos(time * 2 + i),
            6.4,
            pullIn,
          ),
      );
      model.rotation.set(
        -0.14 * attack,
        Math.PI + side * (0.16 + attack * 0.29),
        -team.rotation.z + side * attack * 0.62 + 0.18 * Math.cos(time * 2 + i),
      );
      wing.exhaust.scale.z += attack * 1.55;
      if (phase === "launch") {
        const fan = ease((elapsed - 1.54) / 2.38);
        model.position.x = T.MathUtils.lerp(
          side * (outer ? 4.13 : 2.11),
          model.position.x,
          fan,
        );
        model.position.y = T.MathUtils.lerp(
          0.05 + 0.09 * Math.abs(Math.sin(elapsed * 12 + i)),
          model.position.y,
          fan,
        );
        model.position.z = T.MathUtils.lerp(
          outer ? -1.12 : -3.16,
          model.position.z,
          fan,
        );
        model.rotation.x = -team.rotation.x;
        model.rotation.z += side * 0.57 * Math.sin(Math.PI * fan);
        wing.exhaust.scale.z *=
          ease((elapsed - 0.6) / 0.94) * (1 + 2 * Math.sin(Math.PI * fan));
      }
      if (phase !== "flight") continue;
      if (intercept && untilHit < 0.42) {
        ambush.fire(
          origin.set(p.x - side * 16, p.y + 7, -32),
          point.copy(model.position).add(toTarget.set(0, 1, 0)),
          0.12,
        );
        continue;
      }
      wing.shot -= dt;
      if (wing.shot <= 0 && enemies.length) {
        const enemy = enemies[(i + 1) % enemies.length];
        const barrel = wing.volley % 2 ? -0.39 : 0.39;
        model.localToWorld(origin.set(barrel, 0.98, 0.65));
        beam.fire(origin, enemy.model.position, 0.066);
        burst(origin, 0x5bffed, 3);
        sound.play(865 + i * 120, 212, 0.12, 0.035);
        // Two light hits and a stronger final pulse share one point of damage.
        wing.volley = (wing.volley + 1) % 3;
        damage(enemy, wing.volley ? 0.25 : 0.5, 0x4effb9);
        wing.shot = wing.volley ? 0.16 : 0.87 + i * 0.05;
        wing.flashUntil = time + 0.095;
      } else beam.beam.visible = time < wing.flashUntil;
    }
  }
  function hitBoss() {
    if (boss.dying) return;
    for (const n of boss.nodes) {
      if (
        !n.hp ||
        (!n.side && !boss.exposed()) ||
        !onRay(n.at, (n.side ? 1.98 : 2.39) * (mobile ? 1.36 : 1))
      )
        continue;
      hit = 0.13;
      point.copy(n.at);
      burst(point, cyan, 4);
      if (--n.hp === 0) {
        detonate(point, 4.1);
        shield = Math.min(100, shield + 18);
        if (!n.side) {
          bossTenths = Math.round(elapsed * 10);
          clearShots();
        }
      }
      return;
    }
  }
  function fightBoss(dt: number) {
    if (
      boss.update(dt, elapsed, team.position, fireAtPlayer, detonate, () =>
        sound.play(223, 1120, 1.28, 0.112),
      )
    ) {
      transition("drop");
      return;
    }
    if (
      boss.striking &&
      !dodge &&
      Math.hypot(
        team.position.x - boss.anchor.x,
        team.position.y + 1.58 - boss.anchor.y,
      ) < 2.9
    )
      takeDamage(36);
    updateShots(dt, true);
  }

  function resize() {
    if (!renderer || !hud) return;
    width = renderer.domElement.clientWidth || innerWidth;
    height = renderer.domElement.clientHeight || innerHeight;
    const ratio = Math.min(devicePixelRatio, 2);
    hud.width = width * ratio;
    hud.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    setAspect(Math.fround(width / height));
  }
  function setAspect(aspect: number) {
    camera.aspect = aspect;
    camera.fov =
      mobile && camera.aspect < 0.9
        ? clamp(
            T.MathUtils.radToDeg(2 * Math.atan(0.59 / camera.aspect)),
            78,
            104,
          )
        : camera.aspect < 0.9
          ? 78
          : 64;
    camera.updateProjectionMatrix();
  }
  resize();

  function takePhoto() {
    if (!renderer || !photo) return;
    photo.width = photo.height = 640;
    const print = photo.getContext("2d")!;
    const source = renderer.domElement;
    const edge = Math.min(source.width, source.height);
    const cropHeight = edge * (530 / 602);
    print.fillStyle = "#fff5dc";
    print.fillRect(0, 0, 640, 640);
    print.drawImage(
      source,
      (source.width - edge) / 2,
      (source.height - cropHeight) / 2,
      edge,
      cropHeight,
      19,
      19,
      602,
      530,
    );
    print.fillStyle = "#653227";
    print.font = "italic 31px Georgia";
    print.textAlign = "center";
    print.fillText("Rudolph & Santa", 320, 580);
    if (result) {
      print.fillStyle = "#12382e";
      print.fillRect(0, 589, 640, 51);
      print.fillStyle = "#ffdf93";
      print.font = "bold 39px Georgia";
      print.fillText(
        "Score " + formatPoints(result.points) + "  ★  Best " + formatPoints(result.best),
        320, 626, 598,
      );
    }
    photographed = true;
  }

  function spawn(heavy: boolean) {
    const model = foes[(airborne() ? 2 : 0) + (heavy ? 1 : 0)].clone();
    // Bind later patrols to the ticket without waiting for a network call at the door.
    const seed = spawned * 2.42 + wave * 3 + delivered + (wave >= 2 ? variation : 0);
    const size = heavy ? 1.28 : 1;
    model.scale.setScalar(size);
    if (airborne()) {
      model.position.set(
        team.position.x + (spawned % 2 ? -1 : 1) * 16,
        team.position.y + Math.cos(seed) * 5 + 4,
        -37,
      );
    } else {
      const ambush = wave === 1 || wave === 3;
      const side = spawned % 2 ? -1 : 1;
      model.position.set(
        ambush ? side * 4.05 : Math.sin(seed) * 3.94,
        1.42 * size,
        z -
          (ambush
            ? 8 + (spawned % 4)
            : wave === 2 || wave === 4
              ? 11.35
              : 15.6),
      );
    }
    scene.add(model);
    enemies.push({
      model,
      age: 0,
      seed,
      health: heavy ? 12 : 5,
      nextShot:
        (airborne() ? 1.18 : 1.74 - wave * 0.132) + 0.19 * (spawned % 3),
      heavy,
    });
    spawned++;
  }
  function removeFoe(enemy: Enemy) {
    scene.remove(enemy.model);
    enemies.splice(enemies.indexOf(enemy), 1);
  }
  function fireAtPlayer(at: T.Vector3, heavy: boolean) {
    const shot = rounds.find((r) => !r.bolt.visible);
    if (!shot) return;
    shot.progress = 0;
    shot.heavy = heavy;
    shot.from.copy(at);
    if (airborne()) shot.to.copy(team.position).add(point.set(0, 1.58, -3.36));
    else shot.to.set(x, 1.52, z);
    shot.bolt.position.copy(shot.from);
    shot.bolt.visible = true;
    shot.bolt.lookAt(shot.to);
    shot.bolt.scale.set(1, 1, 3.5);
    sound.play(356, 102, 0.23, 0.07);
  }
  function updateShots(dt: number, flying: boolean) {
    for (const shot of rounds) {
      if (!shot.bolt.visible) continue;
      shot.progress += dt / (flying ? 1.04 : 0.79);
      shot.bolt.position.lerpVectors(
        shot.from,
        shot.to,
        Math.min(1, shot.progress),
      );
      if (shot.progress < 1) continue;
      shot.bolt.visible = false;
      const missed = flying
        ? dodge > 0 ||
          Math.hypot(
            shot.to.x - team.position.x,
            shot.to.y - team.position.y - 1.58,
          ) > 1.84
        : crouch > 0.55 || Math.abs(shot.to.x - x) > 0.9;
      if (missed || hurt > 0.56 || time < protectedUntil) {
        if (!flying && crouch > 0.55) {
          const side = flank[wave];
          const block = point.set(
            side ? side * 1.43 : x,
            side ? 1.6 : 1.02,
            z - 1.07,
          );
          burst(block, 0xffa833, 15);
          sound.impact(0.24, 0.23, 3700);
        } else burst(shot.to, 0xff7333, 9);
        continue;
      }
      takeDamage(shot.heavy ? 24 : 14);
    }
  }
  function takeDamage(amount: number) {
    if (hurt > 0.56 || time < protectedUntil) return;
    hurt = 1;
    hits++;
    shield = Math.max(0, shield - amount);
    sound.impact(0.38, 0.5, 1738);
    sound.play(106, 32, 0.43, 0.192);
    if (shield === 0) {
      // Recharge in place while the fight continues.
      shield = 100;
      protectedUntil = time + 2.6;
    }
  }

  function updateFoes(dt: number) {
    const flying = airborne();
    if (advance > 0) {
      advance += dt / (wave === 2 ? 1.22 : 1.88);
      if (advance >= 1) {
        advance = 0;
        wave++;
        if (wave === 2) {
          helpUntil = time + dialogue.help[1] - dialogue.help[0];
          void sound.speak("help");
        }
        shield = Math.min(100, shield + 36);
        cleared = spawned = 0;
        spawnIn = 0;
        elapsed = 0;
      }
      return;
    }
    const count = waves[wave];
    spawnIn -= dt;
    if (
      (flying || spawned < count) &&
      (spawnIn <= 0 || !enemies.length) &&
      enemies.length < (wave === 0 ? 3 : 4)
    ) {
      spawn(
        (!flying && spawned === count - 1) ||
          (flying
            ? elapsed >= 5 && spawned % 5 === 3
            : wave >= 2 && spawned % 5 === 2),
      );
      spawnIn = flying
        ? spawned % 3 === 1
          ? 0.44
          : 1.13
        : spawned % 3 === 1
          ? 0.28
          : 1.13;
    }
    for (const enemy of enemies) {
      const p = enemy.model.position;
      enemy.age += dt;
      const a = enemy.age + enemy.seed;
      if (flying) {
        const run = enemy.age % 6;
        const dive = elapsed >= 6 && elapsed < 12;
        const pincer = elapsed >= 12;
        p.z =
          -36 +
          Math.min(1, run / (dive ? 2.64 : 3.75)) * 26 -
          Math.max(0, run - 4) * 13;
        p.x = damp(
          p.x,
          team.position.x +
            (pincer
              ? Math.cos(enemy.seed) * Math.cos(run * 1.81)
              : Math.sin(a * (enemy.heavy ? 0.76 : 1.32))) *
              (run > 2.6 && run < 5 ? 6.8 : 11),
          2.67,
          dt,
        );
        p.y = damp(
          p.y,
          team.position.y +
            4.1 +
            (dive ? Math.cos(run * 1.58) * 5.7 : Math.cos(a * 1.61) * 3.4),
          2.24,
          dt,
        );
        if (mobile && camera.aspect < 0.9) {
          const edge = -p.z * 0.44;
          p.x = clamp(p.x, team.position.x - edge, team.position.x + edge);
        }
      } else {
        const flankAttack = !!flank[wave];
        const rushing = wave === 2 && !enemy.heavy;
        p.z = Math.min(
          z - 4.65,
          p.z + dt * (rushing ? 3.53 : flankAttack ? 0.68 : 1.46 + wave * 0.24),
        );
        const lane = flankAttack
          ? Math.sin(a * 1.68) * 3.67
          : rushing
            ? x
            : Math.sin(a * 1.27) * 3.91;
        p.x = damp(p.x, lane, flankAttack ? 1.21 : 0.52, dt);
        // Keep guards out of the space occupied by Santa's firing position.
        if (wave === 3) p.x = Math.max(p.x, -1.94);
        if (wave === 4) p.x = Math.min(p.x, 1.94);
        p.y = enemy.model.scale.x * 1.44 + 0.068 * Math.sin(enemy.age * 9);
        if (wave === 3 || (wave === 4 && !enemy.heavy))
          p.y += Math.max(0, 2.17 - enemy.age * 0.82);
      }
      if (wave === 0 && elapsed < 0.55) {
        const turn = ease(elapsed / 0.55);
        enemy.model.rotation.y = T.MathUtils.lerp(
          Math.PI,
          Math.atan2(camera.position.x - p.x, camera.position.z - p.z),
          turn,
        );
      } else enemy.model.lookAt(camera.position);
      enemy.model.rotateZ(Math.sin(a * 2.14) * (flying ? 0.76 : 0.065));
      enemy.nextShot -= dt;
      if (enemy.nextShot <= 0) {
        fireAtPlayer(p, enemy.heavy);
        enemy.nextShot = enemy.heavy ? 1.45 : 2.35;
      }
    }
    updateShots(dt, flying);
    if (flying || cleared !== count) return;
    clearShots();
    if (wave === 2 || wave === 4) {
      transition(wave === 2 ? "rescue" : "stable");
      return;
    }
    advance = 0.001;
    detonate(point.set(0, 1.51, z - 17.8), 3.74);
  }
  function shoot() {
    const flying = airborne();
    if (flying) hero.localToWorld(origin.set(0, 1.94, 0.93));
    else gun.muzzle.getWorldPosition(origin);
    view
      .set(aimX, aimY, 0.5)
      .unproject(camera)
      .sub(camera.position)
      .normalize();
    point.copy(camera.position).addScaledVector(view, 65);
    let victim: Enemy | undefined;
    let closest = Infinity;
    for (const enemy of enemies) {
      const position = enemy.model.position;
      toTarget.subVectors(position, camera.position);
      const along = toTarget.dot(view);
      if (along <= 0 || along > closest) continue;
      const radius =
        enemy.model.scale.x * 0.84 +
        along * ((flying ? 0.043 : 0.018) + (mobile ? 0.047 : 0));
      if (toTarget.lengthSq() - along * along < radius * radius) {
        closest = along;
        victim = enemy;
      }
    }
    if (breakingOut()) breakLock();
    else if (phase === "boss") hitBoss();
    else if (victim) {
      point.copy(victim.model.position);
      hit = 0.13;
      damage(victim, 1, cyan);
      if (victim.health <= 0) {
        if (flying) raiders++;
        else guards++;
      }
    }
    toTarget.subVectors(point, origin);
    laser.position.lerpVectors(origin, point, 0.5);
    laser.scale.y = toTarget.length();
    laser.quaternion.setFromUnitVectors(axis, toTarget.normalize());
    trail.position.copy(laser.position);
    trail.quaternion.copy(laser.quaternion);
    trail.scale.y = laser.scale.y;
    sound.play(931 + Math.random() * 168, 96, 0.103, 0.067);
    sound.impact(0.17, 0.139, 3170);
    cooldown = 0.063;
    flash = 0.047;
  }

  // Camera, patrol and pickup use the same clock. Pausing freezes the whole reveal.
  const rackRotation = new T.Quaternion().setFromEuler(
    new T.Euler(0, 1.47, 0.08),
  );
  const inverseView = new T.Quaternion();
  let alarmAt = -1,
    mixing = false;
  function patrol() {
    enemies.forEach(({ model }, i) => {
      // Sentries face the gate until the first shot or a wide strafe.
      const step = time * 1.22 + i * 2.45;
      const p = model.position;
      p.set(
        [-1.92, 0.18, 2.15][i] + 0.64 * Math.sin(step),
        1.45 + 0.027 * Math.sin(time * 6 + i),
        [0.97, -2.34, 0.03][i] + 0.42 * Math.cos(step),
      );
      model.rotation.set(
        0,
        Math.PI + 0.46 * Math.cos(step) + [0.39, 0, -0.38][i],
        0.017 * Math.sin(step * 4),
      );
    });
  }
  function sneak(dt: number) {
    const t = elapsed;
    const crossing = (at: number) => t >= at && t - dt < at;
    // A routine walk to the launch pad is interrupted by the hall losing power.
    const walk = T.MathUtils.smoothstep(t, 1.84, powerCut + 0.21);
    // Stop short at the blackout, then follow Santa's call around the corner.
    const resume = T.MathUtils.smoothstep(t, distressAt, 5.77);
    const turn = ease((t - 4.12) / 1.65);
    const approach = ease((t - 4.95) / 2.43);
    const grab = ease((t - pickupAt) / 0.98);
    const glance = ease((t - pickupAt + 0.91) / 0.85) * (1 - grab);
    const bob =
      Math.sin(Math.PI * walk) +
      Math.sin(Math.PI * resume) +
      Math.sin(Math.PI * approach);
    const flinch =
      ease((t - powerCut) / 0.14) * (1 - ease((t - powerCut - 0.14) / 0.54));
    if (crossing(0.78)) {
      sound.impact(0.14, 0.13, 4800);
      sound.play(352, 136, 0.082, 0.068);
    }
    if (crossing(hallDoor.opens)) {
      sound.play(71, 34, 1.35, 0.074);
      sound.impact(0.13, 1.22, 679);
    }
    if (crossing(powerCut)) {
      sound.impact(0.44, 1.14, 390);
      sound.play(85, 29, 0.94, 0.16);
    }
    if (crossing(powerCut + 0.12) || crossing(powerCut + 0.34)) {
      burst(point.set(0.38, 2.04, 12.4), 0xffc74e, 16);
      sound.impact(0.14, 0.13, 5400);
    }
    if (crossing(distressAt)) void sound.speak("entry");
    if (crossing(revealAt)) {
      effects?.explode(point.set(-3.44, 2.45, -4.2), 3.12);
      sound.impact(0.57, 1.42, 1300);
      sound.play(74, 26, 1.4, 0.22);
      score("ground");
    }
    for (const at of [2.34, 2.86, 3.34, 4.21, 4.75, 5.27, 5.94, 6.51]) {
      if (crossing(at)) sound.impact(0.105, 0.29, 610);
    }
    if (crossing(pickupAt + 0.02) || crossing(pickupAt + 0.54)) {
      sound.impact(0.28, 0.16, 3810);
      sound.play(190, 56, 0.14, 0.125);
    }
    if (crossing(pickupAt + 0.41)) sound.play(88, 716, 0.71, 0.092);
    mixEntry(
      1 - T.MathUtils.smoothstep(t, hallDoor.opens, powerCut),
      0.44 * ease((t - revealAt) / 2.76),
    );
    camera.position.set(
      T.MathUtils.lerp(hallDoor.x - 1.27, -2.92, walk) * (1 - resume),
      1.435 +
        0.026 * bob * Math.sin(t * 11.8) -
        0.116 * approach * (1 - grab) -
        0.06 * flinch +
        0.335 * grab,
      T.MathUtils.lerp(hallDoor.z, 8, approach) +
        0.034 * bob * Math.sin(t * 5.9),
    );
    camera.rotation.set(
      -0.04 * (1 - grab) - 0.147 * glance + 0.046 * flinch,
      (-Math.PI / 2) * (1 - turn) - 0.082 * glance,
      0.013 * bob * Math.cos(t * 5.9) +
        0.035 * flinch -
        0.047 * Math.sin(Math.PI * turn),
      "YXZ",
    );
    camera.updateMatrixWorld();
    noseGlow.intensity = ease((t - 1.14) / 1.25) * (1.7 + grab * 1.6);
    bunkerScene.lightHall(t);
    bunkerScene.update(time, 0, 8, 0);
    patrol();

    // Keep the cannon fixed on the rail in world space until it is picked up.
    camera.worldToLocal(gun.base.position.set(0.27, 1.257, 6.58));
    gun.base.quaternion
      .copy(inverseView.copy(camera.quaternion).invert())
      .multiply(rackRotation);
    gun.base.position.lerp(
      point.set(0.318 * Math.min(1, camera.aspect), -0.374, -0.76),
      grab,
    );
    gun.base.position.y += 0.113 * Math.sin(grab * Math.PI);
    gun.base.quaternion.slerp(inverseView.setFromEuler(readyPose), grab);
    gun.base.rotateZ(-0.296 * Math.sin(grab * Math.PI));
    gun.base.scale.setScalar(0.73);
    gun.lamp.intensity = 0.52 + 1.48 * Math.sin(grab * Math.PI);
    gun.rotor.rotation.z += dt * grab * 6;
    gun.grip.visible = t > pickupAt - 0.28;
    gun.grip.position.y = -0.49 * (1 - ease((t - pickupAt + 0.28) / 0.37));
    if (grab === 1) {
      transition("ambush");
      gun.grip.position.y = 0;
    }
  }
  const readyPose = new T.Euler(0.109, 0.154, -0.11);
  function alertPatrol() {
    alarmAt = time;
    mixing = true;
    transition("yard");
    sound.play(257, 691, 0.41, 0.129);
    sound.impact(0.37, 0.87, 1430);
    // The return fire is staggered, giving the player the first shot.
    enemies.forEach((enemy, i) => {
      enemy.nextShot = 1.09 + i * 0.37;
    });
    detonate(point.set(4.17, 1.95, -4.8), 2.07);
  }

  function assault(dt: number) {
    const wall = flank[wave];
    crouch = damp(
      crouch,
      duck && !advance && (phase === "yard" || phase === "ambush") ? 1 : 0,
      17,
      dt,
    );
    if (advance) {
      yaw = damp(yaw, 0, 6, dt);
      pitch = damp(pitch, 0, 6, dt);
      x = damp(x, 0, 5, dt);
    } else {
      if (phase === "yard" || phase === "ambush")
        x = clamp(
          x + input.strafe * dt * 5.5,
          wall === -1 ? 0.38 : -3.88,
          wall === 1 ? -0.38 : 3.88,
        );
    }
    z = 8 - sectorDepth * (wave + ease(advance));
    if (wave === 2 && advance) z -= 8.4 * (1 - ease(advance));
    const run = advance > 0 ? 0.076 : 0.005;
    camera.position.set(
      wall ? T.MathUtils.lerp(x, wall * 1.96, crouch) : x,
      1.77 - (wall ? 0.14 : 0.998) * crouch + run * Math.sin(18 * time),
      z,
    );
    camera.rotation.set(
      pitch,
      yaw,
      Math.sin(14 * time) * run * 0.227 + wall * crouch * 0.16,
      "YXZ",
    );
    const kick = Math.max(0, flash) / 0.047;
    spin = damp(spin, firing && crouch < 0.2 ? 31 : 0, 9, dt);
    gun.base.position.set(
      0.318 * Math.min(1, camera.aspect) + 0.014 * Math.sin(time * 4),
      -0.374 - 0.147 * crouch + 0.014 * Math.sin(time * 3),
      -0.76 + 0.032 * kick,
    );
    gun.base.scale.setScalar(0.73);
    gun.base.rotation.set(0.109 + kick * 0.028, 0.154, -0.11 - 0.49 * crouch);
    gun.rotor.rotation.z += dt * spin;
    gun.lamp.intensity = 0.52 + kick * 2.8;
    if (phase === "yard" || phase === "ambush")
      bunkerScene.update(time, wave, z, advance);
  }
  function walk(dt: number) {
    const speed =
      ((input.sprint ? 7 : 3.7) * dt) /
      Math.max(1, Math.hypot(input.forward, input.strafe));
    x = clamp(
      x +
        (-Math.sin(yaw) * input.forward + Math.cos(yaw) * input.strafe) * speed,
      -9,
      9,
    );
    z = clamp(
      z -
        (Math.cos(yaw) * input.forward + Math.sin(yaw) * input.strafe) * speed,
      doorstep + 2.15,
      10,
    );
    velocity -= dt * 12;
    y = Math.max(0, y + velocity * dt);
    if (!y) velocity = 0;
    camera.position.set(x, 1.62 + y, z);
    camera.rotation.set(pitch, yaw, 0, "YXZ");
    if (Math.abs(x) < 1.35 && z < doorstep + 2.54) {
      yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      transition("entering");
    }
  }

  function approachLodge() {
    const align = ease(elapsed / 0.84);
    const t = Math.min(1, elapsed / approachTime);
    camera.position.set(
      x * (1 - align),
      1.62 + y * (1 - align) + 0.024 * Math.sin(t * Math.PI * 6),
      T.MathUtils.lerp(z, doorstep, t * (0.65 + 0.35 * t)),
    );
    camera.rotation.set(pitch * (1 - align), yaw * (1 - align), 0, "YXZ");
    world.door.rotation.y = -1.64 * ease((elapsed - 0.09) / 0.83);
    mixEntry(ease((elapsed - 0.32) / 2.35), 1 - ease(elapsed / 2.55));
  }

  function landPresent(at: T.Vector3) {
    delivered++;
    burst(at, 0xffcf3b, 6);
    if (delivered % 10 === 0) {
      shield = Math.min(100, shield + 8);
      sound.play(997, 1480, 0.31, 0.074);
    }
  }

  function fly(dt: number) {
    const p = team.position;
    if (phase === "flight" || phase === "boss") {
      dodge = Math.max(0, dodge - dt);
      roll = Math.max(0, roll - dt);
      const boost = dodge > 0 ? 1.72 : 1;
      drift = damp(drift, input.strafe * 8.9 * boost, 7.3, dt);
      lift = damp(lift, input.forward * 7.4 * boost, 7.3, dt);
      p.x = clamp(p.x + dt * drift, -10, 10);
      p.y = clamp(p.y + dt * lift, 9, 21);
      team.rotation.z = damp(team.rotation.z, -drift * 0.052, 6, dt);
      team.rotation.x = damp(team.rotation.x, lift * 0.026, 6, dt);
      team.rotation.y = damp(team.rotation.y, -drift * 0.019, 6, dt);
      flak -= dt;
      if (flak <= 0 && !boss.dying) {
        const side = Math.random() > 0.5 ? 1 : -1;
        effects?.explode(
          point.set(
            p.x + side * (10 + Math.random() * 10),
            p.y + Math.random() * 11 - 3,
            -17 - Math.random() * 16,
          ),
          2.1 + Math.random() * 2,
        );
        flak = 0.81 + Math.random() * 0.96;
      }
      if (phase === "flight" && elapsed >= flightSeconds) transition("boss");
    } else {
      team.rotation.y = damp(team.rotation.y, 0, 5, dt);
      team.rotation.z = damp(team.rotation.z, 0, 5, dt);
      team.rotation.x = damp(team.rotation.x, 0, 5, dt);
      const arc = Math.min(1, elapsed / 2.5);
      house.position.set(p.x + 3.6, 0, -16 + 9 * arc);
      gift.position.lerpVectors(
        point.set(p.x, p.y + 1.73, 0),
        toTarget.set(house.position.x + 1.53, 5.1, house.position.z - 0.76),
        arc,
      );
      gift.position.y += Math.sin(Math.PI * arc) * 2;
      gift.rotation.set(arc * 6.28, arc * 6.28, 0);
      if (elapsed >= 2.5 && elapsed - dt < 2.5) {
        delivered++;
        burst(gift.position, 0xffcf3b, 60);
        sound.play(997, 1480, 0.52, 0.113);
      }
      if (elapsed >= 3.05) {
        transition("return");
        cinematic(0);
        return;
      }
    }
    hero.position.y = Math.sin(time * 4) * 0.085;
    const dropView =
      phase === "drop"
        ? ease(elapsed / 0.76) * ease((3.05 - elapsed) / 0.64)
        : 0;
    // Chase the lead pilot during combat. Pull back alongside Santa for the drop.
    camera.position.set(
      p.x + 3.85 * dropView - drift * 0.066,
      p.y + 3.18 + 2.64 * dropView,
      -0.13 + 8.58 * dropView,
    );
    camera.rotation.set(
      -0.098 - dropView * 0.37 + lift * 0.008,
      -0.04 * dropView - drift * 0.008,
      team.rotation.z * 0.46,
      "YXZ",
    );
  }

  function cinematic(dt: number) {
    if (phase === "return" && elapsed >= 4.38) transition("medal");
    if (phase === "launch") {
      const t = elapsed;
      launch.animate(t, camera, flightHeight);
      if (t >= 1.45 && t - dt < 1.45) {
        sound.impact(0.56, 1.2, 3700);
        sound.play(158, 34, 1.12, 0.31);
        for (const side of [-1, 1])
          burst(point.set(side * 0.62, 0.22, 1.62), cyan, 30);
      }
      if (t >= 2.91 && t - dt < 2.91) {
        sound.impact(0.37, 1.5, 1700);
        sound.play(88, 520, 1.08, 0.14);
      }
      // Flak brackets the runway, then chases the team into the sky.
      if (blastIndex < 7 && t >= 2.03 + blastIndex * 0.49) {
        const side = blastIndex % 2 ? 1 : -1;
        detonate(
          point.set(
            side * (6.7 + blastIndex * 0.48),
            team.position.y + 1.38,
            -16 - blastIndex * 1.5,
          ),
          2.87 + blastIndex * 0.28,
        );
        blastIndex++;
      }
      if (t >= launchDuration) transition("flight");
    } else if (phase === "return") {
      // Flare just above the carpet, kick up snow on contact and brake
      // along the runners before cutting to the presentation.
      const touchdown = 2.15;
      const slide = Math.max(0, elapsed - touchdown);
      const brake = Math.min(1, slide / 1.7);
      const approach = Math.max(0, 1 - elapsed / touchdown);
      const bounce = Math.abs(Math.sin(slide * 14)) * Math.exp(-7 * slide);
      team.position.set(
        returnFrom.x * approach ** 2,
        returnFrom.y * (0.7 * approach ** 2 + 0.3 * approach) + 0.18 * bounce,
        9.75 + 15 * touchdown * approach - 12.75 * brake * (2 - brake),
      );
      team.rotation.set(
        -0.35 * approach + 0.065 * Math.sin(Math.PI * brake),
        0,
        0,
      );
      hero.position.y = 0.072 * Math.sin(time * 10) * (1 - brake);
      if (elapsed >= touchdown && elapsed - dt < touchdown) {
        sound.impact(0.54, 1.25, 1200);
        sound.play(139, 39, 0.42, 0.26);
      }
      if (slide > 0 && brake < 1) {
        for (const side of [-1, 1])
          burst(
            point.set(side * 0.67, 0.13, team.position.z + 1.26),
            0xdaefff,
            Math.ceil(5 * (1 - brake)),
          );
      }
      const track = ease(elapsed / 3.85);
      camera.position.set(
        5.1 + 1.68 * track,
        3.85 - 1.48 * track,
        5.68 - 13.2 * track,
      );
      camera.lookAt(
        team.position.x,
        team.position.y + 1.03,
        team.position.z - 1.06,
      );
    } else {
      const t = ease(elapsed / 8);
      camera.position.set(
        Math.sin(t * Math.PI) * 3,
        2.98 - t * 0.95,
        5 - 6.23 * t,
      );
      camera.lookAt(0, 1.85, -3.62);
      const award = ease((elapsed - 4) / 2.42);
      medal.position.set(-0.77 * (1 - award), 1.82 - 0.845 * award, 0.843);
      medal.rotation.y = (1 - award) * Math.PI * 4;
      if (elapsed > 6.4 && elapsed < 12 && bits.length < 160) {
        burst(
          point.set((Math.random() - 0.5) * 6, 3.85, -4),
          Math.random() > 0.5 ? 0xffd735 : 0x56eadd,
          5,
        );
      }
      // After the shutter, crane past Rudolph's shoulder and settle at
      // eye level on the carpet. Start walking from this exact pose.
      if (elapsed > 10.8) {
        const glide = ease((elapsed - 10.8) / 4.2);
        const arc = Math.sin(Math.PI * glide);
        camera.position.set(
          1.82 * arc,
          2.03 - 0.41 * glide + 1.33 * arc,
          T.MathUtils.lerp(-1.23, walkStart, glide),
        );
        camera.lookAt(
          0,
          T.MathUtils.lerp(
            1.85,
            1.62 + Math.tan(-0.04) * (walkStart - doorstep),
            glide,
          ),
          T.MathUtils.lerp(-3.62, doorstep, glide),
        );
      }
      if (elapsed >= 15 && photographed) transition("home");
    }
  }

  function drawHud() {
    ctx.clearRect(0, 0, width, height);
    const middle = width / 2;
    const compact = width < 650 || mobile;
    const size = compact ? 13 : 16;
    function label(
      text: string,
      px: number,
      py: number,
      color = "#fff9df",
      fontSize = size,
      align: CanvasTextAlign = "center",
    ) {
      ctx.fillStyle = color;
      ctx.font = "600 " + fontSize + "px system-ui";
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      ctx.shadowColor = "#081328";
      ctx.shadowBlur = 5;
      ctx.fillText(text, px, py, mobile && py < 55 ? width - 114 : width - 38);
      ctx.shadowBlur = 0;
    }
    function panel(text: string, py: number) {
      ctx.font = "600 " + size + "px system-ui";
      const w = Math.min(width - 22, ctx.measureText(text).width + 40);
      ctx.fillStyle = "rgba(6, 17, 39, .86)";
      ctx.beginPath();
      ctx.roundRect(middle - w / 2, py - 21, w, 42, 18);
      ctx.fill();
      label(text, middle, py);
    }

    if (phase === "yard" || phase === "ambush") {
      const glow = ctx.createRadialGradient(
        middle,
        height * 1.06,
        0,
        middle,
        height * 1.06,
        height * 0.43,
      );
      glow.addColorStop(0, "#ff1d2570");
      glow.addColorStop(0.34, "#ff191b29");
      glow.addColorStop(1, "transparent");
      ctx.fillStyle = glow;
      ctx.fillRect(0, height * 0.6, width, height * 0.4);
    }
    if (phase === "entry" && !paused) {
      const call = elapsed - distressAt;
      if (call > 0 && call < dialogue.entry[1]) {
        ctx.globalAlpha =
          ease(call / 0.2) * ease((dialogue.entry[1] - call) / 0.26);
        label(
          "SANTA    /    DISTRESS CALL",
          middle,
          height - 93,
          "#ffbc7a",
          compact ? 11 : 13,
        );
        label(
          dialogue.entry[2],
          middle,
          height - 62,
          "#fff7e0",
          compact ? 15 : 20,
        );
        ctx.globalAlpha = 1;
      }
      return;
    }
    if (phase === "ambush" && !paused) {
      ctx.globalAlpha = ease(elapsed / 0.33);
      ctx.fillStyle = "#d9ffff";
      ctx.fillRect(middle - 2, height / 2 - 2, 4, 4);
      panel(
        mobile
          ? "Drag to aim and fire · Hold Cover to hide"
          : "They haven’t seen you   ·   Hold click to ambush",
        mobile ? height - 156 : height - 67,
      );
      ctx.globalAlpha = 1;
      return;
    }
    if (hurt > 0.65) {
      const glow = ctx.createRadialGradient(
        middle,
        height / 2,
        height * 0.23,
        middle,
        height / 2,
        width * 0.65,
      );
      glow.addColorStop(0, "transparent");
      glow.addColorStop(1, "#ee274480");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
    }
    let title = "",
      objective = "";
    const fight =
      phase === "yard" ||
      phase === "flight" ||
      phase === "boss" ||
      breakingOut();
    const tally = delivered + " / " + stops + " PRESENTS DELIVERED";
    if (fight) {
      const flying = airborne();
      const required = waves[wave];
      title = flying
        ? tally
        : "NORTH POLE    /    SECTOR 0" +
          (wave + 1) +
          "    /    " +
          sectors[wave].toUpperCase();
      objective = flying
        ? "Protect Santa   /   Shoot the raiders"
        : advance
          ? "Gate breached   /   Moving up"
          : crouch > 0.58
            ? "In cover    /    Release Space to fire"
            : "";
      if (phase === "flight" && delivered === stops - 1)
        objective = "Last house ahead   /   Intercept incoming";
      if (phase === "boss") {
        const hp = boss.nodes.reduce((total, n) => total + n.hp, 0);
        const max = boss.nodes.reduce((total, n) => total + n.max, 0);
        title = compact ? tally : "BLACK FROST    •    " + tally;
        if (!hp) objective = "Sky clear. Santa’s making the last drop!";
        else if (boss.exposed())
          objective = mobile ? "Hold on the core to fire" : "Destroy the exposed core";
        else
          objective = mobile ? "Drag over both engines to fire" : "Shoot both glowing engines";
        const span = Math.min(420, width * 0.65);
        ctx.fillStyle = "#330c23";
        ctx.fillRect(middle - span / 2, 87, span, 6);
        ctx.fillStyle = "#ff435e";
        ctx.fillRect(middle - span / 2, 87, (span * hp) / max, 6);
        for (const node of boss.nodes) {
          if (!node.hp || (!node.side && !boss.exposed())) continue;
          projected.copy(node.at).project(camera);
          const px = (1 + projected.x) * middle,
            py = ((1 - projected.y) * height) / 2;
          ctx.strokeStyle = "#fff095";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(
            px,
            py,
            clamp(
              (height * (node.side ? 1.42 : 1.8)) /
                camera.position.distanceTo(node.at),
              16,
              72,
            ),
            -Math.PI / 2,
            (Math.PI * 2 * node.hp) / node.max - Math.PI / 2,
          );
          ctx.stroke();
        }
        if (boss.charging && !boss.dying) {
          const safe =
            dodge > 0 ||
            Math.hypot(
              team.position.x - boss.anchor.x,
              team.position.y + 1.58 - boss.anchor.y,
            ) >= 2.9;
          label(
            safe
              ? "CLEAR OF BEAM"
              : mobile
                ? "BEAM LOCK   /   STEER AWAY"
                : "BEAM LOCK   /   BANK OR EVADE",
            middle,
            height * 0.61,
            safe ? "#79ffed" : "#ff755a",
            18,
          );
        }
      } else if (breakingOut()) {
        title =
          phase === "rescue"
            ? "DETENTION    /    SANTA LOCATED"
            : "LAUNCH BAY    /    TEAM CAPTURED";
        if (locksReady()) {
          const left = party.locks.filter((l) => l.hp).length;
          objective =
            phase === "rescue"
              ? "Shoot the locks to free Santa"
              : "Shoot the locks to release the reindeer";
          panel(
            left +
              " lock" +
              (left === 1 ? "" : "s") +
              (mobile
                ? " left    ·    Drag to aim and fire"
                : " left    ·    Aim at the gold diamonds and hold fire"),
            height - 99,
          );
          for (const lock of party.locks) {
            if (!lock.hp) continue;
            projected.copy(lock.at).project(camera);
            const px = (1 + projected.x) * middle,
              py = (1 - projected.y) * height * 0.5;
            label(
              "▼",
              clamp(px, 17, width - 17),
              clamp(py - height * 0.09, 104, height - 134),
              "#ffd246",
              22,
            );
          }
        }
      } else if (phase === "yard") {
        if (!advance) {
          title += "    /    " + cleared + " OF " + required;
          objective =
            crouch > 0.55
              ? mobile
                ? "In cover   /   Release to fire"
                : "In cover   /   Release Space to fire"
              : [
                  "Break the siege",
                  "Watch the sides",
                  "Clear Santa’s guards",
                  "Take out the airborne guards",
                  "Secure the sleigh",
                ][wave];
          if (!mobile)
            label(
              "SPACE   /   " + coverNames[wave],
              middle,
              height - 47,
              "#ffdd98",
              compact ? 11 : 14,
            );
        } else
          objective =
            wave === 2
              ? "Santa is with you   /   Reach the launch bay"
              : "Gate breached   /   Moving up";
        if (time - alarmAt < 2.35)
          label(
            mobile ? "RESCUE SANTA" : "NORTH POLE OVERRUN   /   RESCUE SANTA",
            middle,
            mobile ? Math.max(105, height * 0.24) : height * 0.24,
            "#ff6843",
            compact ? 20 : 28,
          );
        if (wave === 2 && time < helpUntil)
          panel("SANTA    /    " + dialogue.help[2], mobile ? 106 : 115);
        if (!mobile && wave >= 3 && !advance)
          label(
            "SANTA    /    COVERING FIRE",
            22,
            height - 84,
            "#ffcd7d",
            12,
            "left",
          );
      } else {
        if (!mobile)
          label(
            "ESCORT   " + party.wings.filter((w) => !w.down).length + " / 4",
            22,
            height - 84,
            "#73fede",
            12,
            "left",
          );
        if (radio > 0)
          panel(
            "SANTA    /    " + dialogue[loss][2],
            mobile ? Math.max(127, height * 0.25) : height * 0.25,
          );
      }
      if (flying) {
        const speed = dodge > 0 ? 1 : 0.34;
        ctx.strokeStyle = "rgba(175,219,255," + speed * 0.58 + ")";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (let i = 0; i < 78; i++) {
          const angle = i * 2.4;
          const radius =
            0.29 + 0.54 * ((time * (1 + (i % 5) * 0.22) + i * 0.618) % 1);
          const dx = Math.cos(angle) * width,
            dy = Math.sin(angle) * height;
          ctx.moveTo(middle + dx * radius, height * 0.5 + dy * radius);
          ctx.lineTo(
            middle + dx * (radius + 0.089 * speed),
            height * 0.5 + dy * (radius + 0.089 * speed),
          );
        }
        ctx.stroke();
        if (!mobile)
          label(
            roll > 0 ? "EVADE   " + roll.toFixed(1) : "SPACE   /   EVADE",
            width - 24,
            height - 73,
            roll > 0 ? "#8c96ab" : "#6af4ff",
            12,
            "right",
          );
      }
      const incoming = rounds.some(
        (shot) =>
          shot.bolt.visible &&
          (flying
            ? Math.hypot(
                shot.to.x - team.position.x,
                shot.to.y - team.position.y - 1.58,
              ) < 1.84
            : Math.abs(shot.to.x - x) < 0.9),
      );
      if (
        incoming &&
        crouch < 0.48 &&
        dodge <= 0 &&
        !(phase === "boss" && boss.charging)
      ) {
        label(
          flying ? "MISSILE   /   BREAK AWAY" : "INCOMING   /   TAKE COVER",
          middle,
          height * 0.64,
          "#ff6d45",
          17,
        );
      }
      const ax = (1 + aimX) * middle,
        ay = ((1 - aimY) * height) / 2;
      // Keep the tips of the sight visible around the player's fingertip.
      const touchAim = mobile && flying && firing;
      const inner = touchAim ? 23 : 6;
      const outer = touchAim ? 35 : 14;
      ctx.strokeStyle = hit > 0 ? "#ffd24b" : "#ccffff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + (hit > 0 ? 0.785 : 0);
        ctx.moveTo(ax + Math.cos(a) * inner, ay + Math.sin(a) * inner);
        ctx.lineTo(ax + Math.cos(a) * outer, ay + Math.sin(a) * outer);
      }
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(ax - 1, ay - 1, 3, 3);
      for (const enemy of enemies) {
        projected.copy(enemy.model.position).project(camera);
        if (projected.z < 1 && (flying || enemy.nextShot < 0.55)) {
          const px = (1 + projected.x) * middle,
            py = (1 - projected.y) * height * 0.5;
          const radius = clamp(
            1100 / camera.position.distanceTo(enemy.model.position),
            15,
            58,
          );
          ctx.strokeStyle = enemy.nextShot < 0.55 ? "#ff3a25" : "#ffb274";
          ctx.lineWidth = 1.5;
          for (const sx of [-1, 1])
            for (const sy of [-1, 1]) {
              ctx.beginPath();
              ctx.moveTo(px + sx * radius * 0.57, py + sy * radius);
              ctx.lineTo(px + sx * radius, py + sy * radius);
              ctx.lineTo(px + sx * radius, py + sy * radius * 0.57);
              ctx.stroke();
            }
        }
        if (
          projected.z < 1 &&
          Math.abs(projected.x) < 0.96 &&
          Math.abs(projected.y) < 0.96
        )
          continue;
        const side = point
          .copy(enemy.model.position)
          .applyMatrix4(camera.matrixWorldInverse).x;
        label(
          side < 0 ? "❮" : "❯",
          side < 0 ? 23 : width - 23,
          height / 2,
          "#ffac40",
          30,
        );
      }

      if (phase === "flight") {
        const span = Math.min(310, width * 0.57);
        const y = mobile ? 104 : 89;
        ctx.fillStyle = "#0d1935";
        ctx.fillRect(middle - span / 2, y, span, 4);
        ctx.fillStyle = "#ffcf64";
        ctx.fillRect(middle - span / 2, y, (span * delivered) / stops, 4);
      }
      if (mobile) {
        if (phase === "flight")
          label(
            "Escort   " + party.wings.filter((w) => !w.down).length + " / 4",
            middle,
            88,
            "#9df8e1",
            12,
          );
        if (
          phase === "yard" &&
          elapsed < 4 &&
          wave === 0 &&
          !advance &&
          crouch < 0.26
        )
          label("Drag to aim and fire", middle, height - 44, "#f9d599", 12);
        if (phase === "flight" && elapsed < 3.3)
          panel(
            "Touch raiders to fire   ·   Stick to steer",
            height > 510 ? height - 157 : height - 105,
          );
      } else {
        const barWidth = compact ? 96 : 157;
        ctx.fillStyle = "#0b1930cf";
        ctx.fillRect(22, height - 45, barWidth, 7);
        ctx.fillStyle = shield < 35 ? "#ff6873" : "#83fff2";
        ctx.fillRect(22, height - 45, (barWidth * shield) / 100, 7);
        label("SHIELD  " + shield, 22, height - 61, "#ccfffb", 12, "left");
        label("∞   LASER", width - 24, height - 48, "#ccfffb", 15, "right");
        if (
          (time - alarmAt < 5 && phase === "yard") ||
          (phase === "flight" && elapsed < 3.3)
        )
          panel(
            flying
              ? "Hold click to shoot   ·   WASD to dodge   ·   Space to evade"
              : "A / D strafe   ·   Hold Space for cover   ·   Hold click to fire",
            height - 109,
          );
      }
    } else if (phase === "entry" || phase === "ambush") {
      title = "CHRISTMAS EVE";
    } else if (phase === "brief" || phase === "santa") {
      const launch = phase === "santa";
      title = launch
        ? "NORTH POLE   /   LAUNCH BAY"
        : "NORTH POLE   /   DETENTION";
      objective = launch
        ? "Reindeer free   ·   Sleigh ready"
        : "Santa freed   ·   Two sectors to the sleigh";
      if (mobile && height < 500) {
        title = launch ? "SANTA   /   LAUNCH BAY" : "SANTA   /   DETENTION";
        objective = "";
      }
      const wide = Math.min(644, width - 26);
      const top = height - 178;
      ctx.fillStyle = "#070f1aeb";
      ctx.fillRect(middle - wide / 2, top, wide, 162);
      ctx.fillStyle = "#f13d27";
      ctx.fillRect(middle - wide / 2, top, 4, 162);
      label("S A N T A", middle, top + 19, "#ffa56a", 13);
      const lines = dialogue[phase][2].split(/(?<=[.!?]) /);
      lines.forEach((line, i) =>
        label(line, middle, top + 46 + i * 24, "#fff8e8", compact ? 15 : 19),
      );
      if (!mobile)
        label(
          launch
            ? "[ E ]   YES, SANTA   /   LAUNCH NOW"
            : "[ E ]   FIGHT ALONGSIDE SANTA",
          middle,
          top + 133,
          "#ffda62",
          compact ? 15 : 18,
        );
    } else if (phase === "entering") {
      if (!paused) return;
    } else if (phase === "home") {
      title = "CHRISTMAS MORNING";
      objective = "Walk through the lodge door";
      ctx.globalAlpha = ease(elapsed / 0.55);
      direction = Math.atan2(x, z - doorstep) - yaw;
      hoverText =
        Math.abs(Math.sin(direction)) < 0.18 && Math.cos(direction) > 0
          ? "↑"
          : Math.sin(direction) > 0
            ? "←"
            : "→";
      panel(
        hoverText + "   " + Math.ceil(Math.hypot(x, z - doorstep)) + " m",
        height - 79,
      );
    } else if (phase === "launch") {
      const fade = 1 - ease((elapsed - 4.74) / 1.32);
      const bar = height * 0.078 * fade;
      ctx.fillStyle = "#03060b";
      ctx.fillRect(0, 0, width, bar);
      ctx.fillRect(0, height - bar, width, bar);
      if (elapsed > 3.85) {
        title = "NORTH POLE   /   11:59 PM";
        objective = "Santa delivers   /   You shoot the raiders";
      } else if (!paused) return;
    } else if (phase === "drop") {
      title = tally;
      objective = elapsed > 2.5 ? "Down the chimney!" : "Special delivery";
    } else if (phase === "return") {
      title = tally;
      objective = "Returning to the North Pole";
    } else {
      title = "THE ORDER OF THE NORTHERN LIGHTS";
      objective =
        elapsed < 3.15
          ? "“Christmas is saved because of you!"
          : elapsed < 5.03
            ? "Please take this medal,"
            : "and I hope you have a MERRRRY Christmas!”";
    }
    if (phase === "boss" && elapsed < 5)
      panel(
        "SANTA    /    " + dialogue.boss[2],
        height > 500 ? 126 : height - 55,
      );
    const shade = ctx.createLinearGradient(0, 0, 0, 142);
    shade.addColorStop(0, "#050b22ec");
    shade.addColorStop(1, "#050b2200");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, width, 142);
    if (mobile && fight) {
      const bar = Math.min(126, width * 0.32);
      ctx.fillStyle = "#0b1930cf";
      ctx.fillRect(middle - bar / 2, 12, bar, 5);
      ctx.fillStyle = shield < 35 ? "#ff6573" : "#7bffed";
      ctx.fillRect(middle - bar / 2, 12, (bar * shield) / 100, 5);
    }
    if (phase === "medal") ctx.globalAlpha = 1 - ease((elapsed - 10) / 1.1);
    label(title, middle, 33, "#ffdb84", compact ? 12 : 15);
    label(objective, middle, 65, "#fffcf5", compact ? 18 : 23);
    ctx.globalAlpha = 1;
    if (phase === "medal" && result && elapsed > 4 && elapsed < 14) {
      ctx.globalAlpha = ease((elapsed - 4) / 0.5) * ease((14 - elapsed) / 0.6);
      panel(
        "SCORE  " + formatPoints(result.points) + "     ★     HIGH SCORE  " + formatPoints(result.best),
        height - 52,
      );
      ctx.globalAlpha = 1;
    }
    if (!compact && phase !== "entering")
      label("P   Pause     M   Music", width - 22, 32, "#b6cadc", 12, "right");
    if (phase === "medal" && elapsed > 10 && elapsed < 10.4) {
      ctx.fillStyle = "rgba(255,255,255," + (1 - (elapsed - 10) / 0.4) + ")";
      ctx.fillRect(0, 0, width, height);
    }
    if (paused) {
      ctx.fillStyle = "#051328b8";
      ctx.fillRect(0, 0, width, height);
      label("Mission paused", middle, height / 2 - 21, "#fff1c8", 29);
      if (!mobile) label("Press P or click to resume", middle, height / 2 + 24);
    }
  }

  function frame(dt: number) {
    if (viewing) return;
    if (paused) {
      drawHud();
      return;
    }
    if (recording) {
      dt = Math.fround(dt);
      const flying = airborne();
      const aiming = phase === "ambush" || phase === "yard" || breakingOut();
      if (flying) {
        aimX = Math.fround(aimX);
        aimY = Math.fround(aimY);
      } else if (aiming) {
        yaw = Math.fround(clamp(yaw, -1.26, 1.26));
        pitch = Math.fround(clamp(pitch, -0.72, 0.68));
      }
      input.forward = Math.round(clamp(input.forward, -1, 1) * 127) / 127;
      input.strafe = Math.round(clamp(input.strafe, -1, 1) * 127) / 127;
      recording.record(dt, camera.aspect, flying ? aimX : aiming ? yaw : 0,
        flying ? aimY : aiming ? pitch : 0, input.forward, input.strafe,
        pendingButtons | (firing ? buttons.fire : 0) | (duck ? buttons.cover : 0) | (mobile ? buttons.mobile : 0));
      pendingButtons = 0;
    }
    // Only time playable ground combat. Players can linger during dialogue,
    // pause, or wait for the camera to move without spending their bonus.
    if ((phase === "yard" && !advance && enemies.length) || locksReady()) rescueSeconds += dt;
    if (phase === "boss" && elapsed === 0 && dt > 0) void sound.speak("boss");
    elapsed += dt;
    time += dt;
    hurt -= dt;
    hit -= dt;
    flash -= dt;
    cooldown -= dt;
    radio -= dt;
    const volume = sound.speaking ? 0.24 : 1;
    if (musicGain !== volume) {
      musicGain = T.MathUtils.lerp(
        musicGain,
        volume,
        Math.min(1, dt * (volume === 1 ? 4 : 18)),
      );
      if (Math.abs(musicGain - volume) < 0.005) musicGain = volume;
      mixEntry(roomLevel, combatLevel);
    }
    if (phase === "ambush" && ((firing && crouch < 0.26) || Math.abs(x) > 1.35))
      alertPatrol();
    if (mixing) {
      const level = ease((time - alarmAt) / 0.78);
      mixEntry(0, 0.44 + 0.56 * level);
      if (level === 1) mixing = false;
    }
    const inside =
      phase === "entry" ||
      phase === "ambush" ||
      phase === "yard" ||
      breakingOut() ||
      phase === "brief" ||
      phase === "santa";
    if (inside) {
      if (phase === "yard" || phase === "ambush" || breakingOut()) assault(dt);
      if (phase === "ambush") patrol();
      if (wave >= 2) stageRescue();
    } else if (phase === "home") walk(dt);
    else if (phase === "entering") approachLodge();
    else if (airborne()) fly(dt);
    else cinematic(dt);
    party.group.visible = inside && wave >= 2 && !advance;
    boss.hull.visible = phase === "boss";
    if (!boss.hull.visible) boss.beam.beam.visible = false;
    const entering = phase === "entering";
    world.opening.visible = entering;
    if (entering) {
      drawHud();
      if (photo) returnHome(photo, camera, elapsed - approachTime);
      if (camera.position.z - doorstep < camera.near) return;
    }
    const flying = airborne();
    const inSquare = !flying && phase !== "launch" && phase !== "return";
    const landed = phase === "return" && team.position.y < 0.75;
    const launching = phase === "launch";
    launch.rig.visible = launching;
    world.square.visible = !launching && !flying && !inside;
    world.village.visible = flying || launching;
    noseGlow.visible = inside;
    noseGlow.intensity = 3.3 + 0.36 * Math.sin(time * 2);
    noseGlow.distance = 6;
    bunkerScene.root.visible = inside;
    bunkerScene.passage.visible = phase === "entry";
    world.darken(phase !== "medal" && phase !== "home" && !entering, inside);
    if (renderer) renderer.toneMappingExposure = inside ? 0.84 : flying ? 0.83 : 0.96;
    gun.base.visible =
      phase === "entry" ||
      phase === "ambush" ||
      phase === "yard" ||
      breakingOut();
    if (phase === "entry") sneak(dt);
    crowd.visible =
      phase === "medal" || phase === "return" || phase === "home" || entering;
    for (const [i, elf] of crowd.children.entries()) {
      elf.visible = phase !== "return" || elf.position.x < 0;
      elf.position.y = Math.abs(Math.sin(4 * time + i)) * 0.22;
    }
    podium.visible = phase === "medal";
    team.visible = !inside && phase !== "home" && !entering;
    // Keep Santa out of the chase camera until it clears the back of the sleigh.
    host.visible =
      (!flying && phase !== "launch") ||
      (launching &&
        (elapsed < 1.45 || camera.position.z - team.position.z > 1.4)) ||
      camera.position.z > 2.9 ||
      camera.position.x - team.position.x > 2.6;
    hero.visible = !inSquare || phase === "medal";
    medal.visible = phase === "medal" && elapsed > 4;
    ribbon.visible = phase === "medal" && elapsed > 6;
    harness.visible = !inSquare;
    house.visible = phase === "drop";
    gift.visible = house.visible && elapsed < 2.5;
    camera.updateMatrixWorld();
    team.updateMatrixWorld();
    support(dt);
    for (const { model, disc } of shadows) {
      disc.visible =
        (inSquare || landed || (launching && elapsed < 3.8)) &&
        team.visible &&
        model.visible;
      if (!disc.visible) continue;
      disc.material.opacity = landed
        ? 0.31 * (1 - ease(team.position.y / 0.75))
        : launching
          ? 0.48 * (1 - ease((elapsed - 2.7) / 1.1))
          : 0.31;
      model.getWorldPosition(disc.position);
      disc.position.y = podium.visible && model !== sled ? 0.59 : 0.043;
    }
    if (
      phase === "yard" ||
      phase === "flight" ||
      phase === "boss" ||
      breakingOut()
    ) {
      const priorPhase = phase;
      if (phase === "boss") fightBoss(dt);
      else if (!breakingOut()) updateFoes(dt);
      if (
        phase === priorPhase &&
        firing &&
        (!breakingOut() || locksReady()) &&
        (phase !== "boss" || !boss.dying) &&
        cooldown <= 0 &&
        (!advance || flying) &&
        (flying || crouch < 0.26)
      )
        shoot();
    }
    if (!renderer) {
      if (phase === "flight") run.update(elapsed, team.position, camera.aspect, landPresent);
      return;
    }
    laser.visible = trail.visible = flash > 0;
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.life -= dt;
      if (b.life <= 0) {
        bits.splice(i, 1);
        continue;
      }
      b.v.y -= dt * 7;
      b.p.addScaledVector(b.v, dt);
      if (i >= 240) continue;
      particle.position.copy(b.p);
      particle.scale.setScalar(b.life * 1.38);
      particle.updateMatrix();
      sparks.setMatrixAt(i, particle.matrix);
      sparks.setColorAt(i, b.color);
    }
    sparks.count = Math.min(240, bits.length);
    sparks.instanceMatrix.needsUpdate = true;
    if (sparks.instanceColor) sparks.instanceColor.needsUpdate = true;
    const distance = launching ? runwayDistance(elapsed) : 0;
    const scroll = launching ? distance - runwayDistance(elapsed - dt) : 0;
    const speed = launching
      ? scroll / Math.max(dt, 0.001)
      : phase === "drop"
        ? 3
        : flying
          ? cruiseSpeed
          : 0;
    world.update(
      dt,
      time,
      camera,
      speed,
      launching ? distance - 66 : Infinity,
      dodge > 0 ? 74 : speed,
    );
    if (phase === "flight") {
      run.update(elapsed, team.position, camera.aspect, landPresent);
    }
    effects?.update(dt, camera, scroll);
    if (entering) {
      renderer.autoClear = false;
      renderer.clearDepth();
    }
    renderer.render(scene, camera);
    if (entering) renderer.autoClear = true;
    if (phase === "entry" && camera.position.x < hallDoor.x + 1.62)
      crossThreshold(camera, elapsed);
    if (phase === "medal" && elapsed >= 10 && !photographed) takePhoto();
    drawHud();
    if (phase === "medal" && photographed && elapsed >= 10.4 && !resultsShown && result && photo) {
      resultsShown = viewing = true;
      onResult({ result, photo, replay, resume: () => { viewing = false; } });
      replay = null;
    }
  }

  return {
    frame,
    setTicket(ticket: string) {
      variation = parseInt(ticket.slice(0, 8), 16) / 2 ** 32 * Math.PI * 2;
    },
    // Only supply controls. Every transition, damage event and point still
    // comes from the same simulation, including both rescues and the boss.
    replayStep(data: DataView, i: number) {
      const flags = data.getUint8(i + 18);
      if (flags & buttons.interact) interact();
      if (flags & buttons.dodge) this.jump(true);
      duck = Boolean(flags & buttons.cover);
      firing = Boolean(flags & buttons.fire);
      input.forward = data.getInt8(i + 16) / 127;
      input.strafe = data.getInt8(i + 17) / 127;
      const aspect = data.getFloat32(i + 4);
      if (aspect !== camera.aspect) setAspect(aspect);
      const horizontal = data.getFloat32(i + 8);
      const vertical = data.getFloat32(i + 12);
      if (airborne()) {
        aimX = Math.fround(clamp(horizontal, -0.98, 0.98));
        aimY = Math.fround(clamp(vertical, -0.96, 0.96));
      } else if (phase === "yard" || phase === "ambush" || breakingOut()) {
        yaw = Math.fround(clamp(horizontal, -1.26, 1.26));
        pitch = Math.fround(clamp(vertical, -0.72, 0.68));
      }
      frame(data.getFloat32(i));
      return phase === "drop" ? runStats() : null;
    },
    resize,
    interact,
    start() {
      viewing = resultsShown = false;
      pendingButtons = variation = cooldown = 0;
      replay = null;
      recording = renderer ? new Recording() : null;
      sound.unlock();
      sound.stopVoice();
      musicGain = 1;
      alarmAt = -1;
      mixing = false;
      wave = spawned = cleared = delivered = time = 0;
      guards = raiders = hits = bossTenths = rescueSeconds = 0;
      result = undefined;
      x = y = yaw = pitch = velocity = protectedUntil = hurt = 0;
      host.rotation.y = 0;
      sled.position.set(0, 0, 0);
      team.rotation.set(0, 0, 0);
      z = 8;
      shield = 100;
      spawnIn = 0.35;
      helpUntil = santaShot = flak = radio = 0;
      for (const [i, wing] of party.wings.entries()) {
        wing.down = wing.volley = wing.flashUntil = 0;
        wing.shot = 0.39 + i * 0.32;
      }
      boss.reset();
      for (const lock of party.locks) lock.hp = 5;
      advance = crouch = 0;
      duck = false;
      for (const enemy of [...enemies]) removeFoe(enemy);
      for (let i = 0; i < 3; i++) spawn(false);
      patrol();
      paused = firing = false;
      photographed = false;
      world.door.rotation.y = 0;
      transition("entry");
    },
    move(forward: number, strafe: number, sprint: boolean) {
      Object.assign(input, { forward, strafe, sprint });
    },
    look(dx: number, dy: number) {
      if (paused || phase === "entry" || phase === "entering") return;
      if (phase === "flight" || phase === "boss") {
        aimX = clamp(aimX - dx * 1.33, -0.97, 0.97);
        aimY = clamp(aimY + dy * 1.8, -0.93, 0.93);
      } else if (phase === "yard" || phase === "ambush" || breakingOut()) {
        yaw = clamp(yaw + dx, -1.26, 1.26);
        pitch = clamp(pitch + dy, -0.72, 0.68);
      } else {
        yaw += dx;
        pitch = clamp(pitch + dy, -1.36, 1.36);
      }
    },
    sight(px: number, py: number) {
      if (!hud || paused || (phase !== "flight" && phase !== "boss")) return;
      const bounds = hud.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      aimX = clamp((2 * (px - bounds.left)) / bounds.width - 1, -0.98, 0.98);
      aimY = clamp(1 - (2 * (py - bounds.top)) / bounds.height, -0.96, 0.96);
      // A drag can start during the launch cinematic, before firing is enabled.
      firing = true;
    },
    fire(on: boolean) {
      if (on && !(mobile && paused)) sound.unlock();
      if (on && paused) {
        if (mobile) return;
        paused = false;
        return;
      }
      firing = on;
    },
    jump(held: boolean) {
      duck = held;
      if (paused || !held) return;
      if ((phase === "flight" || phase === "boss") && roll <= 0) {
        pendingButtons |= buttons.dodge;
        dodge = 0.73;
        roll = 2.65;
        sound.impact(0.23, 0.88, 2933);
      } else if (phase === "home" && y === 0) velocity = 5.4;
    },
    pause(value = !paused) {
      if (viewing) return;
      paused = value;
      sound.pause(paused);
      if (mobile) {
        onMode(paused ? "paused" : phase);
        input.forward = input.strafe = 0;
        duck = false;
      }
      firing = false;
    },
    dispose() {
      sound.dispose();
      effects?.dispose();
      scene.add(...foes);
      scene.traverse((o) => {
        if (
          o instanceof T.Mesh ||
          o instanceof T.Points ||
          o instanceof T.Sprite
        ) {
          o.geometry.dispose();
          if (o.material.map && o instanceof T.Mesh) o.material.map.dispose();
          o.material.dispose();
          if (o instanceof T.InstancedMesh) o.dispose();
        }
      });
    },
  };
}
