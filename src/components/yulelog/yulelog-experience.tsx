"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import type { YulelogWorld } from "@/lib/yulelog-world";

const FIRE_SRC = "/yulelog/hearth.mp4";
const STORAGE_KEY = "yulelog-watch-ms";
const LAST_TRACK_KEY = "yulelog-last-track";
const UI_IDLE_MS = 3800;
const MIN_FOV = 42;
const MAX_FOV = 80;
const DEFAULT_FOV = 68;
const PORTRAIT_FOV = 78;
const MAX_YAW = Math.PI;
const MAX_PITCH = 0.55;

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
  const choices = MUSIC_TRACKS.map((_, index) => index).filter(
    (index) => index !== last,
  );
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

export default function YulelogExperience() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fireVideoRef = useRef<HTMLVideoElement>(null);
  const crackleRef = useRef<HTMLVideoElement>(null);
  const musicRef = useRef<HTMLAudioElement>(null);
  const worldRef = useRef<YulelogWorld | null>(null);
  const lookRef = useRef({ yaw: 0, pitch: -0.04, fov: DEFAULT_FOV });
  const dragRef = useRef<{
    pointerId: number;
    lastX: number;
    lastY: number;
  } | null>(null);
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
  const [musicTitle, setMusicTitle] = useState<string>(MUSIC_TRACKS[0].title);

  const applyLook = useCallback(() => {
    worldRef.current?.setLook(lookRef.current.yaw, lookRef.current.pitch);
    worldRef.current?.setFov(lookRef.current.fov);
  }, []);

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
    musicTrackRef.current =
      ((trackIndex % MUSIC_TRACKS.length) + MUSIC_TRACKS.length) %
      MUSIC_TRACKS.length;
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
    crackle.muted = !crackleOn;
    crackle.volume = crackleOn ? 0.8 : 0;
    if (crackleOn) {
      void crackle.play().catch(() => undefined);
    }
  }, [crackleOn]);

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
      if (crackleOnRef.current && crackle) {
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
    if (window.innerWidth < 720 || window.innerHeight > window.innerWidth) {
      lookRef.current.fov = PORTRAIT_FOV;
      applyLookFromEffect();
    }
    bumpUiFromEffect();
  });

  const handleWatchVisibility = useEffectEvent(() => {
    if (document.visibilityState === "hidden") {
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
    if (!canvas || !fireVideo) {
      return;
    }

    let cancelled = false;
    void import("@/lib/yulelog-world")
      .then(({ createYulelogWorld }) => {
        if (cancelled) {
          return;
        }
        worldRef.current = createYulelogWorld(canvas, fireVideo);
        applyLookFromEffect();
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
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        lookRef.current.yaw = clamp(lookRef.current.yaw + 0.08, -MAX_YAW, MAX_YAW);
      } else if (event.key === "ArrowRight") {
        lookRef.current.yaw = clamp(lookRef.current.yaw - 0.08, -MAX_YAW, MAX_YAW);
      } else if (event.key === "ArrowUp") {
        lookRef.current.pitch = clamp(lookRef.current.pitch + 0.05, -MAX_PITCH, MAX_PITCH);
      } else if (event.key === "ArrowDown") {
        lookRef.current.pitch = clamp(lookRef.current.pitch - 0.05, -MAX_PITCH, MAX_PITCH);
      } else if (event.key === "+" || event.key === "=") {
        lookRef.current.fov = clamp(lookRef.current.fov - 3, MIN_FOV, MAX_FOV);
      } else if (event.key === "-" || event.key === "_") {
        lookRef.current.fov = clamp(lookRef.current.fov + 3, MIN_FOV, MAX_FOV);
      } else if (event.key === "0") {
        lookRef.current = { yaw: 0, pitch: -0.04, fov: DEFAULT_FOV };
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
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) {
      return;
    }

    const onWheelNative = (event: WheelEvent) => {
      event.preventDefault();
      const direction = event.deltaY > 0 ? 1 : -1;
      lookRef.current.fov = clamp(lookRef.current.fov + direction * 2.4, MIN_FOV, MAX_FOV);
      applyLookFromEffect();
      setHintVisible(false);
      bumpUiFromEffect();
    };

    const onTouchStartNative = (event: TouchEvent) => {
      if (event.touches.length === 2) {
        const [a, b] = [event.touches[0], event.touches[1]];
        pinchRef.current = {
          distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
          fov: lookRef.current.fov,
        };
        dragRef.current = null;
      }
    };

    const onTouchMoveNative = (event: TouchEvent) => {
      if (event.touches.length === 2 && pinchRef.current) {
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

    stage.addEventListener("wheel", onWheelNative, { passive: false });
    stage.addEventListener("touchstart", onTouchStartNative, { passive: true });
    stage.addEventListener("touchmove", onTouchMoveNative, { passive: false });
    stage.addEventListener("touchend", onTouchEndNative);
    return () => {
      stage.removeEventListener("wheel", onWheelNative);
      stage.removeEventListener("touchstart", onTouchStartNative);
      stage.removeEventListener("touchmove", onTouchMoveNative);
      stage.removeEventListener("touchend", onTouchEndNative);
    };
  }, []);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }
    if ((event.target as HTMLElement).closest("a,button")) {
      return;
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
    bumpUi();
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    const dx = event.clientX - drag.lastX;
    const dy = event.clientY - drag.lastY;
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    lookRef.current.yaw = clamp(lookRef.current.yaw - dx * 0.005, -MAX_YAW, MAX_YAW);
    lookRef.current.pitch = clamp(lookRef.current.pitch - dy * 0.004, -MAX_PITCH, MAX_PITCH);
    applyLook();
  };

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
    }
  };

  return (
    <div
      ref={stageRef}
      className="relative h-[100dvh] w-full touch-none overflow-hidden bg-[#090503] select-none"
      aria-label="Christmas yule log room. Drag to look around."
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={() => {
        lookRef.current = { yaw: 0, pitch: -0.04, fov: DEFAULT_FOV };
        applyLook();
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
        className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ${
          uiVisible ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="pointer-events-auto absolute top-0 right-0 left-0 flex items-start justify-between gap-4 px-4 pt-4 sm:px-6 sm:pt-6">
          <Link
            href="/"
            className="rounded-full border border-amber-100/15 bg-[#140b07]/55 px-3 py-2 text-sm font-semibold tracking-[-0.04em] text-amber-50 backdrop-blur-md transition-colors hover:bg-[#140b07]/80"
          >
            PM<span className="ml-1 inline-block size-1.5 rounded-full bg-amber-300" />
          </Link>

          <div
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

        <div className="pointer-events-auto absolute right-0 bottom-0 left-0 flex flex-col gap-3 px-4 pb-4 sm:flex-row sm:items-end sm:justify-between sm:px-6 sm:pb-6">
          <div className="max-w-md">
            <p className="text-lg font-semibold tracking-tight text-amber-50 sm:text-xl">
              The Yule Log
            </p>
            <p className="mt-1 max-w-[18rem] text-sm leading-6 text-amber-100/75 sm:max-w-md">
              <span className="sm:hidden">Drag to look around. Pinch to lean in.</span>
              <span className="hidden sm:inline">
                Drag to look around the room. Scroll or pinch to lean in. Press M
                to mute, or N for the next song.
              </span>
            </p>
            {musicOn ? (
              <p className="mt-2 text-xs text-amber-100/60">
                {musicTitle} — Kevin MacLeod
                (incompetech.com), CC BY
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2 pb-8 sm:pb-0">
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
                lookRef.current = { yaw: 0, pitch: -0.04, fov: DEFAULT_FOV };
                applyLook();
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
          hintVisible && uiVisible ? "opacity-100" : "opacity-0"
        }`}
      >
        <p className="rounded-full border border-amber-100/15 bg-[#140b07]/55 px-4 py-2 text-xs tracking-[0.18em] text-amber-50/90 uppercase backdrop-blur-md">
          Drag to look around
        </p>
      </div>
    </div>
  );
}
