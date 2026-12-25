"use client";

import Link from "next/link";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { MissionMode } from "@/lib/solstice-mission";
import type { YulelogWorld } from "@/lib/yulelog-world";
import { formatPoints, type Victory } from "@/lib/solstice-score";
import { startRun, YulelogScores } from "./yulelog-scores";

const FIRE_SRC = "/yulelog/hearth.mp4";
const STORAGE_KEY = "yulelog-watch-ms";
const LAST_TRACK_KEY = "yulelog-last-track";
const UI_IDLE_MS = 3800;
const MIN_FOV = 42;
const MAX_FOV = 80;
const DEFAULT_FOV = 68;
const openingFov = () =>
  window.innerWidth < 720 || window.innerHeight > window.innerWidth ? 78 : DEFAULT_FOV;
const MAX_PITCH = 1.32;
const LOOK_SENSITIVITY_X = 0.0024;
const LOOK_SENSITIVITY_Y = 0.0021;
const DRAG_SENSITIVITY_X = 0.005;
const DRAG_SENSITIVITY_Y = 0.004;

const MUSIC_TRACKS = [
  {
    src: "/yulelog/silent-night.mp3",
    title: "Silent Night",
  },
  {
    src: "/yulelog/merry-christmas.mp3",
    title: "We Wish You a Merry Christmas",
  },
  {
    src: "/yulelog/deck-the-halls.mp3",
    title: "Deck the Halls",
  },
  {
    src: "/yulelog/angels-we-have-heard.mp3",
    title: "Angels We Have Heard on High",
  },
  {
    src: "/yulelog/oh-holy-night.mp3",
    title: "O Holy Night",
  },
  {
    src: "/yulelog/jingle-bells.mp3",
    title: "Jingle Bells",
  },
  {
    src: "/yulelog/o-little-town.mp3",
    title: "O Little Town of Bethlehem",
  },
] as const;

function formatWatchTime(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function watchCaption(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  if (totalSeconds < 60) {
    return "Just settled in";
  }
  if (totalSeconds < 5 * 60) {
    return "The fire is catching";
  }
  if (totalSeconds < 15 * 60) {
    return "Nice and cozy";
  }
  if (totalSeconds < 30 * 60) {
    return "Proper yule log hours";
  }
  if (totalSeconds < 60 * 60) {
    return "The log is keeping you company";
  }
  return "You and the fire go way back";
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function wrapYaw(yaw: number) {
  const tau = Math.PI * 2;
  return ((((yaw + Math.PI) % tau) + tau) % tau) - Math.PI;
}

function readLastTrackIndex() {
  try {
    const raw = localStorage.getItem(LAST_TRACK_KEY);
    const parsed = raw ? Number(raw) : -1;
    return Number.isInteger(parsed) ? parsed : -1;
  } catch {
    return -1;
  }
}

function rememberTrackIndex(index: number) {
  try {
    localStorage.setItem(LAST_TRACK_KEY, String(index));
  } catch {
    // Ignore private-mode storage failures.
  }
}

function chooseStartTrack() {
  const last = readLastTrackIndex();
  const choices = MUSIC_TRACKS.map((_, index) => index).filter((index) => index !== last);
  const pool = choices.length > 0 ? choices : MUSIC_TRACKS.map((_, index) => index);
  return pool[Math.floor(Math.random() * pool.length)] ?? 0;
}

function readStoredWatchMs() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

type PlayMode = "room" | MissionMode;

function Thumbstick({ world, mode }: { world: React.RefObject<YulelogWorld | null>; mode: PlayMode }) {
  const knob = useRef<HTMLSpanElement>(null);
  const pointer = useRef<number | null>(null);
  const strafe = mode === "yard" || mode === "ambush";
  const flying = mode === "flight" || mode === "boss";
  const move = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (pointer.current !== event.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const radius = rect.width * 0.32;
    const x = event.clientX - rect.left - rect.width * 0.5;
    const y = strafe ? 0 : event.clientY - rect.top - rect.height * 0.5;
    const length = Math.max(radius, Math.hypot(x, y));
    const dx = x / length,
      dy = y / length;
    if (knob.current) knob.current.style.transform = "translate(" + dx * radius + "px," + dy * radius + "px)";
    world.current?.setMove(Math.abs(dy) < 0.12 ? 0 : -dy, Math.abs(dx) < 0.12 ? 0 : dx);
  };
  const stop = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    if (knob.current) knob.current.style.transform = "";
    world.current?.setMove(0, 0);
  };
  useEffect(
    () => () => {
      world.current?.setMove(0, 0);
    },
    [world],
  );
  return (
    <button
      type="button"
      aria-label={flying ? "Steer sleigh" : strafe ? "Strafe" : "Walk"}
      className="absolute z-20 grid size-[clamp(92px,23vmin,124px)] touch-none place-items-center rounded-full border border-white/40 bg-black/30 text-white/75 shadow-lg active:bg-black/50"
      style={{
        ...(strafe || flying
          ? { right: "max(22px,env(safe-area-inset-right))" }
          : { left: "max(22px,env(safe-area-inset-left))" }),
        bottom: "max(40px,env(safe-area-inset-bottom))",
      }}
      onPointerDown={(e) => {
        if (pointer.current !== null) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        pointer.current = e.pointerId;
        move(e);
      }}
      onPointerMove={move}
      onLostPointerCapture={stop}
      onPointerCancel={stop}
      onPointerUp={stop}
    >
      <span className="absolute left-2">‹</span>
      <span className="absolute right-2">›</span>
      {!strafe && (
        <>
          <span className="absolute top-1">⌃</span>
          <span className="absolute bottom-1">⌄</span>
        </>
      )}
      <span
        ref={knob}
        className="grid size-[45%] place-items-center rounded-full border border-white/70 bg-white/25 text-[9px] font-bold tracking-wider text-white shadow-lg"
      >
        {flying ? "FLY" : strafe ? "MOVE" : "WALK"}
      </span>
    </button>
  );
}

export default function YulelogExperience({ target = null }: { target?: number | null } = {}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef<"room" | "entry" | "ground" | "flight" | "return">("room");
  const scoreLevel = useRef(0.46);
  const [inMission, setInMission] = useState(false);
  const [result, setResult] = useState<Victory | null>(null);
  const [ticket, setTicket] = useState<string | null>(null);
  const [touch, setTouch] = useState(false);
  const [mode, setMode] = useState<PlayMode>("room");
  const [menuOpen, setMenuOpen] = useState(false);
  const groundFight = mode === "yard" || mode === "ambush";
  const airFight = mode === "flight" || mode === "boss";
  const canMove = groundFight || airFight || mode === "home" || mode === "room";
  const canFire = groundFight || airFight || mode === "rescue" || mode === "stable";
  const [nearDoor, setNearDoor] = useState(false);
  const [note, setNote] = useState<"away" | "near" | "reading">("away");
  const readingRef = useRef(false);
  const fireVideoRef = useRef<HTMLVideoElement>(null);
  const crackleRef = useRef<HTMLVideoElement>(null);
  const musicRef = useRef<HTMLAudioElement>(null);
  const worldRef = useRef<YulelogWorld | null>(null);
  const lookRef = useRef({ yaw: 0, pitch: -0.04, fov: DEFAULT_FOV });
  const pressedKeys = useRef(new Set<string>());
  const sprinting = useRef(false);
  const dragRef = useRef<{
    pointerId: number;
    lastX: number;
    lastY: number;
  } | null>(null);
  const pointerLockedRef = useRef(false);
  const mouseLookRef = useRef(false);
  const lastMouseRef = useRef<{ x: number; y: number } | null>(null);
  const lookAttemptRef = useRef(0);
  const pinchRef = useRef<{ distance: number; fov: number } | null>(null);
  const watchStartedAt = useRef(0);
  const watchAccumulated = useRef(0);
  const watching = useRef(true);
  const crackleOnRef = useRef(true);
  const musicOnRef = useRef(true);
  const musicTrackRef = useRef(0);
  const startTrackChosen = useRef(false);
  const uiTimer = useRef(0);

  const [watchMs, setWatchMs] = useState(0);
  const [crackleOn, setCrackleOn] = useState(true);
  const [musicOn, setMusicOn] = useState(true);
  const [uiVisible, setUiVisible] = useState(true);
  const [hintVisible, setHintVisible] = useState(true);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [looking, setLooking] = useState(false);
  const [musicTitle, setMusicTitle] = useState<string>(MUSIC_TRACKS[0].title);

  const applyLook = useCallback(() => {
    worldRef.current?.setLook(lookRef.current.yaw, lookRef.current.pitch);
    worldRef.current?.setFov(lookRef.current.fov);
  }, []);

  const applyLookDelta = useCallback(
    (dx: number, dy: number, sensitivityX: number, sensitivityY: number) => {
      if (readingRef.current) return;
      if (phaseRef.current !== "room") {
        worldRef.current?.aim(-dx * sensitivityX, -dy * sensitivityY);
        return;
      }
      lookRef.current.yaw = wrapYaw(lookRef.current.yaw - dx * sensitivityX);
      lookRef.current.pitch = clamp(lookRef.current.pitch - dy * sensitivityY, -MAX_PITCH, MAX_PITCH);
      applyLook();
    },
    [applyLook],
  );

  const syncMove = useCallback(() => {
    const keys = pressedKeys.current;
    const forward =
      (keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0) +
      (keys.has("KeyS") || keys.has("ArrowDown") ? -1 : 0);
    const strafe =
      (keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0) +
      (keys.has("KeyA") || keys.has("ArrowLeft") ? -1 : 0);
    worldRef.current?.setMove(forward, strafe, sprinting.current);
  }, []);

  const recenter = useCallback(() => {
    lookRef.current = { yaw: 0, pitch: -0.04, fov: DEFAULT_FOV };
    applyLook();
    worldRef.current?.resetPose();
    syncMove();
  }, [applyLook, syncMove]);

  const bumpUi = useCallback(() => {
    setUiVisible(true);
    window.clearTimeout(uiTimer.current);
    uiTimer.current = window.setTimeout(() => {
      if (!dragRef.current) {
        setUiVisible(false);
      }
    }, UI_IDLE_MS);
  }, []);

  const applyLookFromEffect = useEffectEvent(() => {
    applyLook();
  });

  const applyLookDeltaFromEffect = useEffectEvent(
    (dx: number, dy: number, sensitivityX: number, sensitivityY: number) => {
      applyLookDelta(dx, dy, sensitivityX, sensitivityY);
    },
  );

  const stopMouseLookFromEffect = useEffectEvent(() => {
    lookAttemptRef.current += 1;
    mouseLookRef.current = false;
    lastMouseRef.current = null;
    if (!pointerLockedRef.current) {
      setLooking(false);
    }
  });

  const bumpUiFromEffect = useEffectEvent(() => {
    bumpUi();
  });

  const playMusicFromEffect = useEffectEvent((trackIndex: number) => {
    playMusic(trackIndex);
  });

  const playNextTrackFromEffect = useEffectEvent(() => {
    playMusic(musicTrackRef.current + 1);
    setMusicOn(true);
  });

  const syncMoveFromEffect = useEffectEvent(() => {
    syncMove();
  });

  const jumpFromEffect = useEffectEvent(() => {
    worldRef.current?.jump();
  });

  const recenterFromEffect = useEffectEvent(() => {
    recenter();
  });

  const persistWatch = useCallback(() => {
    const extra = watching.current ? Date.now() - watchStartedAt.current : 0;
    const total = watchAccumulated.current + extra;
    try {
      sessionStorage.setItem(STORAGE_KEY, String(total));
    } catch {
      // Ignore private-mode storage failures.
    }
    return total;
  }, []);

  const playMusic = useCallback((trackIndex: number) => {
    const music = musicRef.current;
    if (!music) {
      return;
    }
    if (phaseRef.current === "entry") {
      void music.play().catch(() => undefined);
      return;
    }
    if (phaseRef.current !== "room") {
      const tracks = {
        ground: "/yulelog/breach.m4a",
        flight: "/yulelog/sleigh-run.m4a",
        return: "/yulelog/midnight-flight.m4a",
      };
      music.src = tracks[phaseRef.current];
      music.loop = true;
      music.volume = scoreLevel.current;
      void music.play().catch(() => undefined);
      return;
    }
    musicTrackRef.current = ((trackIndex % MUSIC_TRACKS.length) + MUSIC_TRACKS.length) % MUSIC_TRACKS.length;
    rememberTrackIndex(musicTrackRef.current);
    setMusicTitle(MUSIC_TRACKS[musicTrackRef.current].title);
    music.src = MUSIC_TRACKS[musicTrackRef.current].src;
    music.loop = false;
    music.volume = 0.42;
    void music.play().catch(() => undefined);
  }, []);

  useEffect(() => {
    crackleOnRef.current = crackleOn;
    const crackle = crackleRef.current;
    if (!crackle) {
      return;
    }
    if (phaseRef.current === "entry") return;
    crackle.muted = inMission || !crackleOn;
    crackle.volume = crackleOn ? 0.8 : 0;
    if (crackleOn) {
      void crackle.play().catch(() => undefined);
    }
  }, [crackleOn, inMission]);

  useEffect(() => {
    musicOnRef.current = musicOn;
    const music = musicRef.current;
    if (!music) {
      return;
    }
    if (musicOn) {
      if (!startTrackChosen.current) {
        startTrackChosen.current = true;
        musicTrackRef.current = chooseStartTrack();
      }
      playMusic(musicTrackRef.current);
    } else {
      music.pause();
    }
  }, [musicOn, playMusic]);

  useEffect(() => {
    const unlockAudio = () => {
      const music = musicRef.current;
      if (musicOnRef.current && music?.paused) {
        if (!music.getAttribute("src") && !music.src) {
          playMusicFromEffect(musicTrackRef.current);
        } else {
          void music.play().catch(() => undefined);
        }
      }

      const crackle = crackleRef.current;
      if (phaseRef.current === "room" && crackleOnRef.current && crackle) {
        crackle.muted = false;
        crackle.volume = 0.8;
        if (crackle.paused) {
          void crackle.play().catch(() => undefined);
        }
      }
    };

    window.addEventListener("pointerdown", unlockAudio);
    window.addEventListener("keydown", unlockAudio);
    window.addEventListener("touchstart", unlockAudio);
    return () => {
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
      window.removeEventListener("touchstart", unlockAudio);
    };
  }, []);

  const startWatchSession = useEffectEvent(() => {
    watchAccumulated.current = readStoredWatchMs();
    watchStartedAt.current = Date.now();
    watching.current = document.visibilityState === "visible";
    setWatchMs(watchAccumulated.current);
    lookRef.current.fov = openingFov();
    applyLookFromEffect();
    bumpUiFromEffect();
  });

  const handleWatchVisibility = useEffectEvent(() => {
    if (document.visibilityState === "hidden") {
      worldRef.current?.pause(true);
      watchAccumulated.current = persistWatch();
      watching.current = false;
      fireVideoRef.current?.pause();
      crackleRef.current?.pause();
      musicRef.current?.pause();
    } else {
      watching.current = true;
      watchStartedAt.current = Date.now();
      void fireVideoRef.current?.play().catch(() => undefined);
      if (crackleOnRef.current) {
        void crackleRef.current?.play().catch(() => undefined);
      }
      if (musicOnRef.current) {
        void musicRef.current?.play().catch(() => undefined);
      }
    }
  });

  const persistWatchEvent = useEffectEvent(() => persistWatch());

  useEffect(() => {
    startWatchSession();

    const onVisibility = () => {
      handleWatchVisibility();
    };
    const onPageHide = () => {
      persistWatchEvent();
    };

    const timer = window.setInterval(() => {
      setWatchMs(persistWatchEvent());
    }, 250);

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);

    return () => {
      persistWatchEvent();
      window.clearInterval(timer);
      window.clearTimeout(uiTimer.current);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const fireVideo = fireVideoRef.current;
    const hud = hudRef.current;
    if (!canvas || !fireVideo || !hud) {
      return;
    }

    let cancelled = false;
    void import("@/lib/yulelog-world")
      .then(({ createYulelogWorld }) => {
        if (cancelled) {
          return;
        }
        const mobile = window.matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;
        setTouch(mobile);
        worldRef.current = createYulelogWorld(
          canvas,
          fireVideo,
          hud,
          setNearDoor,
          (phase) => {
            phaseRef.current = phase;
            setInMission(phase !== "room");
            setUiVisible(false);
            if (phase === "entry") {
              setResult(null);
              setTicket(null);
              void startRun().then((id) => {
                if (id) worldRef.current?.setTicket(id);
                setTicket(id);
              });
              setMenuOpen(false);
              return;
            }
            scoreLevel.current = phase === "ground" ? 0 : 0.46;
            if (phase === "ground" && crackleRef.current) crackleRef.current.muted = true;
            if (phase === "room") {
              if (document.pointerLockElement === stageRef.current) document.exitPointerLock();
              stopMouseLookFromEffect();
              dragRef.current = null;
              setMode("room");
              pressedKeys.current.clear();
              syncMoveFromEffect();
              lookRef.current = { yaw: 0, pitch: -0.04, fov: openingFov() };
              applyLookFromEffect();
            }
            if (musicOnRef.current) playMusicFromEffect(musicTrackRef.current);
          },
          (roomLevel, combatLevel) => {
            const crackle = crackleRef.current;
            if (crackle) {
              if (phaseRef.current === "return" && roomLevel > 0) crackle.muted = !crackleOnRef.current;
              crackle.volume = crackleOnRef.current ? 0.8 * roomLevel : 0;
            }
            scoreLevel.current = 0.46 * combatLevel;
            const music = musicRef.current;
            if (music) music.volume = phaseRef.current === "entry" ? 0.42 * roomLevel : scoreLevel.current;
          },
          (state) => {
            readingRef.current = state === "reading";
            setNote(state);
            if (state !== "away") setMenuOpen(false);
            if (state === "reading") {
              pressedKeys.current.clear();
              syncMoveFromEffect();
            }
          },
          mobile,
          (next) => {
            if (next === "paused") dragRef.current = null;
            setMode(next);
          },
          openingFov,
          (victory) => {
            stopMouseLookFromEffect();
            if (document.pointerLockElement === stageRef.current) document.exitPointerLock();
            dragRef.current = null;
            pressedKeys.current.clear();
            syncMoveFromEffect();
            setResult(victory);
          },
        );
        applyLookFromEffect();
        syncMoveFromEffect();
        worldRef.current.resize();
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
        }
      });

    const onResize = () => worldRef.current?.resize();
    window.addEventListener("resize", onResize);

    return () => {
      cancelled = true;
      window.removeEventListener("resize", onResize);
      worldRef.current?.dispose();
      worldRef.current = null;
    };
  }, []);

  useEffect(() => {
    const walkCodes = new Set([
      "KeyW",
      "KeyA",
      "KeyS",
      "KeyD",
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "ShiftLeft",
      "ShiftRight",
    ]);

    const onKeyDown = (event: KeyboardEvent) => {
      if (stageRef.current?.querySelector("dialog[open]")) return;
      if (readingRef.current && event.code !== "KeyM") {
        if (event.code === "KeyE" || event.code === "Escape") {
          event.preventDefault();
          if (!event.repeat) worldRef.current?.interact();
        }
        return;
      }
      if (event.code === "KeyE" && !event.repeat && worldRef.current?.interact()) {
        event.preventDefault();
        setHintVisible(false);
        return;
      }
      if (phaseRef.current !== "room") {
        if (event.code === "KeyP" && !event.repeat) worldRef.current?.pause();
        if (event.code === "Escape") worldRef.current?.pause(true);
        if (event.code === "KeyR") worldRef.current?.fire(true);
        if (["KeyQ", "KeyE", "KeyN", "Digit0"].includes(event.code)) return;
      }
      sprinting.current = event.shiftKey || event.key === "Shift";
      if (walkCodes.has(event.code) || event.key === "Shift") {
        if (walkCodes.has(event.code) && !event.repeat) {
          pressedKeys.current.add(event.code);
        }
        syncMoveFromEffect();
      } else if (event.code === "Space") {
        if (!event.repeat) {
          jumpFromEffect();
        }
      } else if (event.key === "q" || event.key === "Q") {
        lookRef.current.yaw = wrapYaw(lookRef.current.yaw + 0.08);
      } else if (event.key === "e" || event.key === "E") {
        lookRef.current.yaw = wrapYaw(lookRef.current.yaw - 0.08);
      } else if (event.key === "+" || event.key === "=") {
        lookRef.current.fov = clamp(lookRef.current.fov - 3, MIN_FOV, MAX_FOV);
      } else if (event.key === "-" || event.key === "_") {
        lookRef.current.fov = clamp(lookRef.current.fov + 3, MIN_FOV, MAX_FOV);
      } else if (event.key === "Escape") {
        stopMouseLookFromEffect();
        bumpUiFromEffect();
        return;
      } else if (event.key === "0") {
        recenterFromEffect();
      } else if (event.key === "m" || event.key === "M") {
        setMusicOn((value) => !value);
      } else if (event.key === "n" || event.key === "N") {
        playNextTrackFromEffect();
      } else if (event.key === "c" || event.key === "C") {
        setCrackleOn((value) => !value);
      } else if (event.key === "f" || event.key === "F") {
        if (document.fullscreenElement) {
          void document.exitFullscreen();
        } else {
          void stageRef.current?.requestFullscreen();
        }
      } else {
        return;
      }
      event.preventDefault();
      applyLookFromEffect();
      setHintVisible(false);
      bumpUiFromEffect();
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "Space") worldRef.current?.jump(false);
      if (event.code === "KeyR") worldRef.current?.fire(false);
      sprinting.current = event.key === "Shift" ? false : event.shiftKey;
      if (walkCodes.has(event.code)) {
        pressedKeys.current.delete(event.code);
      }
      if (walkCodes.has(event.code) || event.key === "Shift") {
        syncMoveFromEffect();
      }
    };

    const onBlur = () => {
      worldRef.current?.fire(false);
      worldRef.current?.jump(false);
      worldRef.current?.pause(true);
      pressedKeys.current.clear();
      sprinting.current = false;
      syncMoveFromEffect();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) {
      return;
    }

    const onWheelNative = (event: WheelEvent) => {
      if (readingRef.current || stage.querySelector("dialog[open]")) return;
      event.preventDefault();
      const direction = event.deltaY > 0 ? 1 : -1;
      lookRef.current.fov = clamp(lookRef.current.fov + direction * 2.4, MIN_FOV, MAX_FOV);
      applyLookFromEffect();
      setHintVisible(false);
      bumpUiFromEffect();
    };

    const onTouchStartNative = (event: TouchEvent) => {
      if (phaseRef.current !== "room" || readingRef.current || stage.querySelector("dialog[open]")) return;
      if (
        event.touches.length === 2 &&
        !Array.from(event.touches).some((t) => t.target instanceof Element && t.target.closest("button"))
      ) {
        const [a, b] = [event.touches[0], event.touches[1]];
        pinchRef.current = {
          distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
          fov: lookRef.current.fov,
        };
        dragRef.current = null;
      }
    };

    const onTouchMoveNative = (event: TouchEvent) => {
      if (phaseRef.current === "room" && event.touches.length === 2 && pinchRef.current) {
        event.preventDefault();
        const [a, b] = [event.touches[0], event.touches[1]];
        const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        lookRef.current.fov = clamp(
          pinchRef.current.fov * (pinchRef.current.distance / distance),
          MIN_FOV,
          MAX_FOV,
        );
        applyLookFromEffect();
        setHintVisible(false);
      }
    };

    const onTouchEndNative = (event: TouchEvent) => {
      if (event.touches.length < 2) {
        pinchRef.current = null;
      }
    };

    const onPointerLockChange = () => {
      const locked = document.pointerLockElement === stage;
      pointerLockedRef.current = locked;
      if (locked) {
        mouseLookRef.current = false;
        dragRef.current = null;
        setLooking(true);
        setHintVisible(false);
        setUiVisible(true);
      } else {
        worldRef.current?.pause(true);
        setLooking(mouseLookRef.current);
        bumpUiFromEffect();
      }
    };

    const onMouseMove = (event: MouseEvent) => {
      const locked = pointerLockedRef.current;
      if (!locked && !mouseLookRef.current) {
        return;
      }
      if (!locked && event.target instanceof Element && event.target.closest("a,button")) {
        return;
      }
      let dx = event.movementX;
      let dy = event.movementY;
      if (!locked) {
        const last = lastMouseRef.current;
        if (dx === 0 && dy === 0 && last) {
          dx = event.clientX - last.x;
          dy = event.clientY - last.y;
        }
        lastMouseRef.current = { x: event.clientX, y: event.clientY };
      }
      if (dx === 0 && dy === 0) {
        return;
      }
      applyLookDeltaFromEffect(dx, dy, LOOK_SENSITIVITY_X, LOOK_SENSITIVITY_Y);
      setHintVisible(false);
    };

    stage.addEventListener("wheel", onWheelNative, { passive: false });
    stage.addEventListener("touchstart", onTouchStartNative, { passive: true });
    stage.addEventListener("touchmove", onTouchMoveNative, { passive: false });
    stage.addEventListener("touchend", onTouchEndNative);
    document.addEventListener("pointerlockchange", onPointerLockChange);
    document.addEventListener("mousemove", onMouseMove);
    return () => {
      stage.removeEventListener("wheel", onWheelNative);
      stage.removeEventListener("touchstart", onTouchStartNative);
      stage.removeEventListener("touchmove", onTouchMoveNative);
      stage.removeEventListener("touchend", onTouchEndNative);
      document.removeEventListener("pointerlockchange", onPointerLockChange);
      document.removeEventListener("mousemove", onMouseMove);
      if (document.pointerLockElement === stage) {
        document.exitPointerLock();
      }
    };
  }, []);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (readingRef.current) {
      if (document.pointerLockElement === stageRef.current) worldRef.current?.interact();
      return;
    }
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }
    if ((event.target as HTMLElement).closest("a,button")) {
      return;
    }
    if (event.pointerType === "mouse") {
      worldRef.current?.fire(true);
      const stage = stageRef.current;
      if (stage && document.pointerLockElement !== stage) {
        const lookAttempt = lookAttemptRef.current + 1;
        lookAttemptRef.current = lookAttempt;
        const startMouseLookFallback = () => {
          if (lookAttempt !== lookAttemptRef.current || document.pointerLockElement === stage) {
            return;
          }
          mouseLookRef.current = true;
          setLooking(true);
        };
        try {
          const lockRequest = stage.requestPointerLock();
          void Promise.resolve(lockRequest).catch(startMouseLookFallback);
          window.setTimeout(startMouseLookFallback, 80);
        } catch {
          startMouseLookFallback();
        }
      }
      dragRef.current = null;
      lastMouseRef.current = { x: event.clientX, y: event.clientY };
      setHintVisible(false);
      bumpUi();
      return;
    }
    // A thumb resting just outside the stick must not lock out a new aiming
    // finger. Button touches are handled above and keep their own capture.
    if (mode === "paused" || menuOpen || (dragRef.current && !airFight)) return;
    if (canFire) {
      if (airFight) worldRef.current?.sight(event.clientX, event.clientY);
      worldRef.current?.fire(true);
    }
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Some browsers reject capture for synthetic or already-released pointers.
    }
    dragRef.current = {
      pointerId: event.pointerId,
      lastX: event.clientX,
      lastY: event.clientY,
    };
    setHintVisible(false);
    bumpUi();
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (readingRef.current || menuOpen) return;
    if (event.pointerType === "mouse" && (pointerLockedRef.current || mouseLookRef.current)) {
      return;
    }
    if (!airFight) bumpUi();
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    if (airFight) {
      worldRef.current?.sight(event.clientX, event.clientY);
      return;
    }
    const dx = event.clientX - drag.lastX;
    const dy = event.clientY - drag.lastY;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    applyLookDelta(dx, dy, DRAG_SENSITIVITY_X, DRAG_SENSITIVITY_Y);
  };

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" || dragRef.current?.pointerId === event.pointerId)
      worldRef.current?.fire(false);
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
    }
  };

  return (
    <div
      ref={stageRef}
      className={`relative h-[100dvh] w-full overflow-hidden bg-[#090503] select-none has-[dialog[open]]:touch-pan-y ${note === "reading" || menuOpen ? "touch-pan-y" : "touch-none"}`}
      aria-label={
        touch
          ? "Christmas yule log room. Drag to look around and use the stick to walk."
          : "Christmas yule log room. Click to look around with the mouse, walk with WASD or arrow keys, hold Shift to sprint, and jump with space."
      }
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      onDoubleClick={() => {
        if (touch || inMission || readingRef.current) return;
        recenter();
        bumpUi();
      }}
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <video
        ref={fireVideoRef}
        className="pointer-events-none absolute h-px w-px opacity-0"
        src={FIRE_SRC}
        muted
        autoPlay
        loop
        playsInline
        preload="auto"
        aria-hidden="true"
      />
      <video
        ref={crackleRef}
        className="pointer-events-none absolute h-px w-px opacity-0"
        src={FIRE_SRC}
        loop
        autoPlay
        muted
        playsInline
        preload="auto"
        aria-hidden="true"
      />
      <audio
        ref={musicRef}
        autoPlay
        preload="auto"
        onEnded={() => {
          if (musicOnRef.current) {
            playMusic(musicTrackRef.current + 1);
          }
        }}
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_48%,rgba(9,5,3,0.42)_100%)]"
      />

      <canvas
        ref={hudRef}
        className={inMission ? "pointer-events-none absolute inset-0 h-full w-full" : "hidden"}
      />
      {touch && ready && note !== "reading" && (
        <>
          {canMove && !menuOpen && <Thumbstick world={worldRef} mode={mode} />}
          {(groundFight || airFight) && (
            <button
              type="button"
              aria-label={airFight ? "Evade" : "Take cover"}
              className="absolute z-20 grid size-[76px] touch-none place-content-center rounded-full border-2 border-cyan-100/60 bg-slate-950/60 text-xs font-bold tracking-wider text-cyan-50 shadow-lg active:bg-cyan-700"
              style={{
                left: "max(22px,env(safe-area-inset-left))",
                bottom: "max(38px,env(safe-area-inset-bottom))",
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                worldRef.current?.jump();
              }}
              onPointerUp={() => worldRef.current?.jump(false)}
              onPointerCancel={() => worldRef.current?.jump(false)}
              onLostPointerCapture={() => worldRef.current?.jump(false)}
            >
              {airFight ? "EVADE" : "COVER"}
            </button>
          )}
          {inMission && mode !== "paused" && (
            <button
              type="button"
              aria-label="Pause mission"
              style={{
                right: "max(8px, env(safe-area-inset-right))",
                top: "max(8px, env(safe-area-inset-top))",
              }}
              className="absolute z-20 grid size-11 place-items-center rounded-full border border-white/25 bg-black/45 font-bold text-white"
              onClick={() => worldRef.current?.pause(true)}
            >
              Ⅱ
            </button>
          )}
          {mode === "paused" && (
            <div className="absolute inset-x-0 top-[57%] z-20 flex justify-center gap-3">
              <button
                type="button"
                className="rounded-full bg-amber-100 px-5 py-3 font-semibold text-slate-950"
                onClick={() => worldRef.current?.pause(false)}
              >
                Resume
              </button>
              <button
                type="button"
                className="rounded-full bg-slate-900 px-5 py-3 text-white"
                onClick={() => setMusicOn((v) => !v)}
              >
                {musicOn ? "Mute music" : "Play music"}
              </button>
            </div>
          )}
          {(mode === "brief" || mode === "santa") && (
            <button
              type="button"
              className="absolute bottom-[25px] left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-200/70 bg-amber-100 px-5 py-2.5 text-sm font-bold text-slate-950"
              onClick={() => worldRef.current?.interact()}
            >
              {mode === "brief" ? "Fight alongside Santa" : "Yes, Santa · Launch now"}
            </button>
          )}
          {!inMission && (
            <button
              type="button"
              aria-label="Room controls"
              aria-expanded={menuOpen}
              className="absolute z-30 rounded-full border border-amber-50/25 bg-black/50 px-4 py-3 text-sm font-semibold text-amber-50"
              style={{
                right: "max(22px,env(safe-area-inset-right))",
                bottom: "max(38px,env(safe-area-inset-bottom))",
              }}
              onClick={() => setMenuOpen((v) => !v)}
            >
              {menuOpen ? "Close" : "☰  Room"}
            </button>
          )}
          {!inMission && uiVisible && !nearDoor && note === "away" && !menuOpen && (
            <p className="pointer-events-none absolute inset-x-0 bottom-[max(140px,env(safe-area-inset-bottom))] text-center text-sm font-medium text-amber-50 drop-shadow-lg">
              Drag to look · Walk with the stick
            </p>
          )}
        </>
      )}
      {target && !result && !inMission && !looking && note === "away" && !menuOpen && (
        <p className="pointer-events-none absolute inset-x-0 top-24 mx-auto w-fit rounded-full border border-amber-200/40 bg-[#102d27]/95 px-4 py-2 text-center text-sm text-amber-50 sm:top-6">
          ★ Beat {formatPoints(target)} pts · Find Santa’s letter
        </p>
      )}
      {result && (
        <YulelogScores victory={result} ticket={ticket} target={target}
          hidden={inMission || looking || note === "reading" || menuOpen} />
      )}
      {note === "reading" && (
        <div className="absolute inset-0 z-50 flex touch-pan-y items-center justify-center overflow-auto bg-[#120b07]/60 p-3 backdrop-blur-[4px]">
          <section
            role="dialog"
            aria-modal="true"
            aria-label="A letter from Santa"
            className="my-auto w-full max-w-[540px] [@media(max-height:520px)]:max-w-[710px] border border-[#ebd099] p-2 text-[#402d21] shadow-2xl"
            style={{
              background: "radial-gradient(ellipse at 50% 41%, #fff9e5 18%, #f8eac8 73%, #e9c791)",
              fontFamily: "Georgia, 'Times New Roman', serif",
            }}
          >
            <div className="border-[3px] border-double border-[#b48b51] px-5 py-[clamp(8px,2vh,28px)] sm:px-10">
              <div className="flex items-center justify-between text-[10px] font-semibold tracking-[0.16em] text-[#85352b] uppercase sm:text-xs">
                <span>North Pole Post</span>
                <span className="grid size-10 [@media(max-height:520px)]:size-7 place-items-center rounded-full border-[3px] border-double border-[#d69258] bg-[#962e22] text-xl text-[#f9d791] shadow-md">
                  ❄
                </span>
                <span>December 24</span>
              </div>
              <div className="mt-[2vh] space-y-[1.8vh] text-[clamp(16px,2.7vh,21px)] leading-[1.4] [@media(max-height:520px)]:leading-tight">
                <p className="text-[1.28em] italic">Hey Rudolph,</p>
                <p>The skies are clear, so we won’t need you to lead the sleigh tonight.</p>
                <p>
                  We’re leaving soon, and we’d love for you to come see us off. We’ll be at the
                  launch pad, just down the hall.
                </p>
                <p className="text-right italic">
                  Merry Christmas, <br className="[@media(max-height:520px)]:hidden" />
                  <span className="text-[1.8em] leading-tight text-[#952d24]">Santa</span>
                </p>
              </div>
              <div className="sticky bottom-1 mt-[2vh] text-center">
                <button
                  type="button"
                  className="rounded-full bg-[#284334] px-5 py-2 font-sans text-sm font-semibold text-[#fff6da] shadow-md hover:bg-[#365d48]"
                  onClick={() => worldRef.current?.interact()}
                >
                  {touch ? "Put letter down" : "E   ·   Put letter down"}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
      {(nearDoor || note === "near") && !inMission && (
        <div
          className={`pointer-events-none absolute inset-x-0 z-20 flex justify-center ${touch ? "bottom-[144px]" : "bottom-[19%]"}`}
        >
          <button
            type="button"
            className="pointer-events-auto rounded-full border border-amber-200/50 bg-[#140b07]/90 px-5 py-3 text-sm font-semibold text-amber-50"
            onClick={() => worldRef.current?.interact()}
          >
            {touch ? "" : "E   ·   "}
            {nearDoor ? "Open the red door" : "Pick up Santa’s letter"}
          </button>
        </div>
      )}
      {looking && !inMission && note !== "reading" ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-50/55 shadow-[0_0_10px_rgba(255,236,196,0.55)]"
        />
      ) : null}

      {!ready && !failed ? (
        <div className="absolute inset-0 grid place-items-center bg-[#090503]/35 text-sm tracking-[0.22em] text-amber-100/80 uppercase">
          Lighting the fire
        </div>
      ) : null}

      {failed ? (
        <div className="absolute inset-0 grid place-items-center px-6 text-center">
          <p className="max-w-md text-lg text-amber-50">
            The room did not load. Refresh the page and try again.
          </p>
        </div>
      ) : null}

      <div
        className={`pointer-events-none absolute inset-0 ${menuOpen ? "z-20" : "transition-opacity duration-700"} ${
          inMission || note === "reading"
            ? "hidden"
            : uiVisible || menuOpen
              ? "opacity-100"
              : "invisible opacity-0"
        }`}
      >
        <div className="pointer-events-auto absolute top-0 right-0 left-0 flex items-start justify-between gap-4 px-4 pt-4 sm:px-6 sm:pt-6">
          <Link
            href="/"
            className="rounded-full border border-amber-100/15 bg-[#140b07]/55 px-3 py-2 text-sm font-semibold tracking-[-0.04em] text-amber-50 backdrop-blur-md transition-colors hover:bg-[#140b07]/80"
          >
            PM
            <span className="ml-1 inline-block size-1.5 rounded-full bg-amber-300" />
          </Link>

          <div
            hidden={!!result && !looking}
            className="rounded-2xl border border-amber-100/15 bg-[#140b07]/55 px-4 py-3 text-right backdrop-blur-md"
            aria-live="polite"
          >
            <p className="text-[0.68rem] font-medium tracking-[0.22em] text-amber-100/70 uppercase">
              Watching for
            </p>
            <p className="mt-1 font-mono text-3xl leading-none tracking-tight text-amber-50 tabular-nums sm:text-4xl">
              {formatWatchTime(watchMs)}
            </p>
            <p className="mt-2 text-xs text-amber-100/70">{watchCaption(watchMs)}</p>
          </div>
        </div>

        <div
          className={
            touch
              ? menuOpen
                ? "pointer-events-auto absolute bottom-24 right-5 z-30 max-h-[68dvh] w-[min(90vw,340px)] overflow-y-auto rounded-2xl border border-amber-50/30 bg-[#140b07]/95 p-4"
                : "hidden"
              : nearDoor || note !== "away"
                ? "hidden"
                : "pointer-events-auto absolute right-0 bottom-0 left-0 flex flex-col gap-3 px-4 pb-4 sm:flex-row sm:items-end sm:justify-between sm:px-6 sm:pb-6"
          }
        >
          <div className="max-w-md">
            <p className="text-lg font-semibold tracking-tight text-amber-50 sm:text-xl">The Yule Log</p>
            <p className="mt-1 max-w-[18rem] text-sm leading-6 text-amber-100/75 sm:max-w-md">
              {touch ? (
                "Walk with the left stick. Drag to look around. Pinch to zoom."
              ) : (
                <span>
                  Click to look around with the mouse, walk with WASD or the arrow keys, hold Shift to sprint,
                  and jump with space. Esc frees the mouse. Press M to mute, or N for the next song.
                </span>
              )}
            </p>
            {musicOn ? (
              <p className="mt-2 text-xs text-amber-100/60">
                {musicTitle} — Kevin MacLeod (incompetech.com), CC BY
              </p>
            ) : null}
          </div>
          <div className="mt-2 flex flex-wrap gap-2 pb-2 sm:pb-0">
            <button
              type="button"
              onClick={() => {
                setMusicOn((value) => !value);
                bumpUi();
              }}
              className="rounded-full border border-amber-100/15 bg-[#140b07]/55 px-4 py-2 text-sm text-amber-50 backdrop-blur-md transition-colors hover:bg-[#140b07]/80"
            >
              {musicOn ? "Mute music" : "Play Christmas music"}
            </button>
            <button
              type="button"
              onClick={() => {
                playMusic(musicTrackRef.current + 1);
                setMusicOn(true);
                bumpUi();
              }}
              className="rounded-full border border-amber-100/15 bg-[#140b07]/55 px-4 py-2 text-sm text-amber-50 backdrop-blur-md transition-colors hover:bg-[#140b07]/80"
            >
              Next song
            </button>
            <button
              type="button"
              onClick={() => {
                setCrackleOn((value) => !value);
                bumpUi();
              }}
              className="rounded-full border border-amber-100/15 bg-[#140b07]/55 px-4 py-2 text-sm text-amber-50 backdrop-blur-md transition-colors hover:bg-[#140b07]/80"
            >
              {crackleOn ? "Mute crackle" : "Hear the crackle"}
            </button>
            <button
              type="button"
              onClick={() => {
                recenter();
                bumpUi();
              }}
              className="rounded-full border border-amber-100/15 bg-[#140b07]/55 px-4 py-2 text-sm text-amber-50 backdrop-blur-md transition-colors hover:bg-[#140b07]/80"
            >
              Recenter
            </button>
            <button
              type="button"
              onClick={() => {
                if (document.fullscreenElement) {
                  void document.exitFullscreen();
                } else {
                  void stageRef.current?.requestFullscreen();
                }
                bumpUi();
              }}
              className="rounded-full border border-amber-100/15 bg-[#140b07]/55 px-4 py-2 text-sm text-amber-50 backdrop-blur-md transition-colors hover:bg-[#140b07]/80"
            >
              Fullscreen
            </button>
          </div>
        </div>
      </div>

      <div
        className={`pointer-events-none absolute inset-x-0 bottom-36 hidden justify-center transition-opacity duration-700 sm:bottom-32 sm:flex ${
          !touch && !nearDoor && note === "away" && !inMission && hintVisible && uiVisible
            ? "opacity-100"
            : "opacity-0"
        }`}
      >
        <p className="rounded-full border border-amber-100/15 bg-[#140b07]/55 px-4 py-2 text-xs tracking-[0.18em] text-amber-50/90 uppercase backdrop-blur-md">
          {looking
            ? "Mouse to look · WASD to walk · Shift to sprint · space to jump · Esc frees the mouse"
            : "Click to look around · WASD or arrows to walk · Shift to sprint · space to jump"}
        </p>
      </div>
    </div>
  );
}
