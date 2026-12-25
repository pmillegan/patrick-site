"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

const VIDEO_SRC = "/yulelog/hearth.mp4";
const POSTER_SRC = "/yulelog/hearth.jpg";
const STORAGE_KEY = "yulelog-watch-ms";
const MIN_ZOOM = 1.12;
const MAX_ZOOM = 2.35;
const DEFAULT_ZOOM = 1.28;
const FADE_SECONDS = 0.9;
const UI_IDLE_MS = 3800;

type LookState = {
  x: number;
  y: number;
  zoom: number;
};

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
  const lookRef = useRef<HTMLDivElement>(null);
  const videoARef = useRef<HTMLVideoElement>(null);
  const videoBRef = useRef<HTMLVideoElement>(null);
  const lookState = useRef<LookState>({ x: 0, y: 0, zoom: DEFAULT_ZOOM });
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);
  const pinchRef = useRef<{ distance: number; zoom: number } | null>(null);
  const watchStartedAt = useRef<number>(0);
  const watchAccumulated = useRef(0);
  const watching = useRef(true);
  const soundOnRef = useRef(false);
  const reducedMotionRef = useRef(false);
  const userLookedRef = useRef(false);
  const uiTimer = useRef<number>(0);

  const [watchMs, setWatchMs] = useState(0);
  const [soundOn, setSoundOn] = useState(false);
  const [uiVisible, setUiVisible] = useState(true);
  const [hintVisible, setHintVisible] = useState(true);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const applyLook = useCallback(() => {
    const stage = stageRef.current;
    const look = lookRef.current;
    if (!stage || !look) {
      return;
    }
    const { width, height } = stage.getBoundingClientRect();
    const maxX = ((lookState.current.zoom - 1) * width) / 2;
    const maxY = ((lookState.current.zoom - 1) * height) / 2;
    lookState.current.x = clamp(lookState.current.x, -maxX, maxX);
    lookState.current.y = clamp(lookState.current.y, -maxY, maxY);
    look.style.transform = `translate3d(${lookState.current.x}px, ${lookState.current.y}px, 0) scale(${lookState.current.zoom})`;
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

  useEffect(() => {
    soundOnRef.current = soundOn;
    for (const video of [videoARef.current, videoBRef.current]) {
      if (!video) {
        continue;
      }
      video.muted = !soundOn;
      video.volume = soundOn ? 1 : 0;
    }
  }, [soundOn]);

  useEffect(() => {
    reducedMotionRef.current = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    watchAccumulated.current = readStoredWatchMs();
    watchStartedAt.current = Date.now();
    watching.current = document.visibilityState === "visible";
    setWatchMs(watchAccumulated.current);
    applyLook();
    bumpUi();

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        watchAccumulated.current = persistWatch();
        watching.current = false;
        videoARef.current?.pause();
        videoBRef.current?.pause();
      } else {
        watching.current = true;
        watchStartedAt.current = Date.now();
        const active =
          (videoARef.current?.style.opacity ?? "1") !== "0"
            ? videoARef.current
            : videoBRef.current;
        void active?.play().catch(() => undefined);
      }
    };

    const timer = window.setInterval(() => {
      setWatchMs(persistWatch());
    }, 250);

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", persistWatch);

    return () => {
      persistWatch();
      window.clearInterval(timer);
      window.clearTimeout(uiTimer.current);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", persistWatch);
    };
  }, [applyLook, bumpUi, persistWatch]);

  useEffect(() => {
    const videoA = videoARef.current;
    const videoB = videoBRef.current;
    if (!videoA || !videoB) {
      return;
    }

    let active = videoA;
    let idle = videoB;
    let fading = false;
    let frame = 0;
    let cancelled = false;

    videoA.style.opacity = "1";
    videoB.style.opacity = "0";
    videoA.muted = true;
    videoB.muted = true;

    const playSafe = (video: HTMLVideoElement) => {
      void video.play().catch(() => undefined);
    };

    const start = () => {
      if (cancelled) {
        return;
      }
      setReady(true);
      playSafe(active);
    };

    const onReady = () => {
      if (videoA.readyState >= 2) {
        start();
      }
    };

    const onError = () => setFailed(true);

    videoA.addEventListener("loadeddata", onReady);
    videoA.addEventListener("error", onError);
    videoB.addEventListener("error", onError);
    if (videoA.readyState >= 2) {
      start();
    } else {
      playSafe(videoA);
    }

    const tick = () => {
      if (cancelled) {
        return;
      }
      if (
        !fading &&
        Number.isFinite(active.duration) &&
        active.duration > FADE_SECONDS + 0.4 &&
        active.currentTime >= active.duration - FADE_SECONDS
      ) {
        fading = true;
        idle.currentTime = 0;
        idle.muted = !soundOnRef.current;
        idle.volume = 0;
        playSafe(idle);
        const fadeStarted = performance.now();

        const fade = (now: number) => {
          if (cancelled) {
            return;
          }
          const t = clamp((now - fadeStarted) / (FADE_SECONDS * 1000), 0, 1);
          active.style.opacity = String(1 - t);
          idle.style.opacity = String(t);
          if (soundOnRef.current) {
            active.muted = false;
            idle.muted = false;
            active.volume = 1 - t;
            idle.volume = t;
          }
          if (t < 1) {
            frame = requestAnimationFrame(fade);
            return;
          }
          active.pause();
          active.currentTime = 0;
          active.style.opacity = "0";
          idle.style.opacity = "1";
          idle.volume = soundOnRef.current ? 1 : 0;
          const previous = active;
          active = idle;
          idle = previous;
          fading = false;
          frame = requestAnimationFrame(tick);
        };

        frame = requestAnimationFrame(fade);
        return;
      }
      frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      videoA.removeEventListener("loadeddata", onReady);
      videoA.removeEventListener("error", onError);
      videoB.removeEventListener("error", onError);
    };
  }, []);

  useEffect(() => {
    let frame = 0;
    const drift = (now: number) => {
      if (
        !reducedMotionRef.current &&
        !userLookedRef.current &&
        !dragRef.current &&
        !pinchRef.current
      ) {
        const t = now / 1000;
        const stage = stageRef.current;
        if (stage) {
          const { width, height } = stage.getBoundingClientRect();
          const roomX = ((lookState.current.zoom - 1) * width) / 2;
          const roomY = ((lookState.current.zoom - 1) * height) / 2;
          const targetX = Math.sin(t / 11) * roomX * 0.18;
          const targetY = Math.cos(t / 14) * roomY * 0.12;
          lookState.current.x += (targetX - lookState.current.x) * 0.012;
          lookState.current.y += (targetY - lookState.current.y) * 0.012;
          applyLook();
        }
      }
      frame = requestAnimationFrame(drift);
    };
    frame = requestAnimationFrame(drift);
    return () => cancelAnimationFrame(frame);
  }, [applyLook]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const step = event.shiftKey ? 48 : 24;
      if (event.key === "ArrowLeft") {
        lookState.current.x += step;
      } else if (event.key === "ArrowRight") {
        lookState.current.x -= step;
      } else if (event.key === "ArrowUp") {
        lookState.current.y += step;
      } else if (event.key === "ArrowDown") {
        lookState.current.y -= step;
      } else if (event.key === "+" || event.key === "=") {
        lookState.current.zoom = clamp(
          lookState.current.zoom + 0.08,
          MIN_ZOOM,
          MAX_ZOOM,
        );
      } else if (event.key === "-" || event.key === "_") {
        lookState.current.zoom = clamp(
          lookState.current.zoom - 0.08,
          MIN_ZOOM,
          MAX_ZOOM,
        );
      } else if (event.key === "0") {
        lookState.current = { x: 0, y: 0, zoom: DEFAULT_ZOOM };
      } else if (event.key === "m" || event.key === "M") {
        setSoundOn((value) => !value);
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
      userLookedRef.current = true;
      applyLook();
      setHintVisible(false);
      bumpUi();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [applyLook, bumpUi]);

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }
    if ((event.target as HTMLElement).closest("a,button")) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    userLookedRef.current = true;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: lookState.current.x,
      originY: lookState.current.y,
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
    lookState.current.x = drag.originX + (event.clientX - drag.startX);
    lookState.current.y = drag.originY + (event.clientY - drag.startY);
    applyLook();
  };

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current?.pointerId === event.pointerId) {
      dragRef.current = null;
    }
  };

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) {
      return;
    }

    const onWheelNative = (event: WheelEvent) => {
      event.preventDefault();
      const direction = event.deltaY > 0 ? -1 : 1;
      lookState.current.zoom = clamp(
        lookState.current.zoom + direction * 0.08,
        MIN_ZOOM,
        MAX_ZOOM,
      );
      userLookedRef.current = true;
      applyLook();
      setHintVisible(false);
      bumpUi();
    };

    const onTouchStartNative = (event: TouchEvent) => {
      if (event.touches.length === 2) {
        const [a, b] = [event.touches[0], event.touches[1]];
        pinchRef.current = {
          distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
          zoom: lookState.current.zoom,
        };
        dragRef.current = null;
        userLookedRef.current = true;
      }
    };

    const onTouchMoveNative = (event: TouchEvent) => {
      if (event.touches.length === 2 && pinchRef.current) {
        event.preventDefault();
        const [a, b] = [event.touches[0], event.touches[1]];
        const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        lookState.current.zoom = clamp(
          pinchRef.current.zoom * (distance / pinchRef.current.distance),
          MIN_ZOOM,
          MAX_ZOOM,
        );
        applyLook();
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
  }, [applyLook, bumpUi]);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void stageRef.current?.requestFullscreen();
    }
    bumpUi();
  };

  return (
    <div
      ref={stageRef}
      className="relative h-[100dvh] w-full touch-none overflow-hidden bg-[#090503] select-none"
      aria-label="Yule log fireplace. Drag to look around the hearth."
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={() => {
        lookState.current = { x: 0, y: 0, zoom: DEFAULT_ZOOM };
        userLookedRef.current = true;
        applyLook();
        bumpUi();
      }}
    >
      <div
        ref={lookRef}
        className="absolute inset-0 origin-center will-change-transform"
      >
        <video
          ref={videoARef}
          className="absolute inset-0 h-full w-full object-cover"
          src={VIDEO_SRC}
          poster={POSTER_SRC}
          playsInline
          muted
          preload="auto"
          aria-hidden="true"
        />
        <video
          ref={videoBRef}
          className="absolute inset-0 h-full w-full object-cover opacity-0"
          src={VIDEO_SRC}
          playsInline
          muted
          preload="auto"
          aria-hidden="true"
        />
      </div>

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_42%,rgba(9,5,3,0.55)_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-[#090503]/70 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#090503]/75 to-transparent"
      />

      {!ready && !failed ? (
        <div className="absolute inset-0 grid place-items-center bg-[#090503]/35 text-sm tracking-[0.22em] text-amber-100/80 uppercase">
          Lighting the fire
        </div>
      ) : null}

      {failed ? (
        <div className="absolute inset-0 grid place-items-center px-6 text-center">
          <p className="max-w-md text-lg text-amber-50">
            The fire did not catch. Refresh the page and try again.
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
            <p className="mt-1 max-w-[16rem] text-sm leading-6 text-amber-100/75 sm:max-w-md">
              Drag to look around the hearth. Scroll or pinch to lean in.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setSoundOn((value) => !value);
                bumpUi();
              }}
              className="rounded-full border border-amber-100/15 bg-[#140b07]/55 px-4 py-2 text-sm text-amber-50 backdrop-blur-md transition-colors hover:bg-[#140b07]/80"
            >
              {soundOn ? "Mute crackle" : "Hear the crackle"}
            </button>
            <button
              type="button"
              onClick={() => {
                lookState.current = { x: 0, y: 0, zoom: DEFAULT_ZOOM };
                userLookedRef.current = true;
                applyLook();
                bumpUi();
              }}
              className="rounded-full border border-amber-100/15 bg-[#140b07]/55 px-4 py-2 text-sm text-amber-50 backdrop-blur-md transition-colors hover:bg-[#140b07]/80"
            >
              Recenter
            </button>
            <button
              type="button"
              onClick={toggleFullscreen}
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
        <p className="rounded-full border border-amber-100/15 bg-[#140b07]/5 px-4 py-2 text-xs tracking-[0.18em] text-amber-50/90 uppercase backdrop-blur-md">
          Drag to look around
        </p>
      </div>
    </div>
  );
}
