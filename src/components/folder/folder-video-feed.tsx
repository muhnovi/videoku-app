"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Info,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { createBrowserClient } from "@/lib/supabase/client";
import "./folder-video-feed.css";

export type FolderVideo = {
  id: string;
  title: string;
  description: string | null;
  storage_path: string;
  thumbnail_path: string | null;
  duration: number | null;
  category: string | null;
};

const FLOWER8_CLIP =
  "M 0.9930 0.5000 C 0.9930 0.5289, 0.9575 0.5615, 0.9364 0.5868 C 0.9154 0.6121, 0.8779 0.6252, 0.8668 0.6519 C 0.8557 0.6787, 0.8730 0.7144, 0.8700 0.7472 C 0.8670 0.7800, 0.8691 0.8281, 0.8486 0.8486 C 0.8281 0.8691, 0.7800 0.8670, 0.7472 0.8700 C 0.7144 0.8730, 0.6787 0.8557, 0.6519 0.8668 C 0.6252 0.8779, 0.6121 0.9154, 0.5868 0.9364 C 0.5615 0.9575, 0.5289 0.9930, 0.5000 0.9930 C 0.4711 0.9930, 0.4385 0.9575, 0.4132 0.9364 C 0.3879 0.9154, 0.3748 0.8779, 0.3481 0.8668 C 0.3213 0.8557, 0.2856 0.8730, 0.2528 0.8700 C 0.2200 0.8670, 0.1719 0.8691, 0.1514 0.8486 C 0.1309 0.8281, 0.1330 0.7800, 0.1300 0.7472 C 0.1270 0.7144, 0.1443 0.6787, 0.1332 0.6519 C 0.1221 0.6252, 0.0846 0.6121, 0.0636 0.5868 C 0.0425 0.5615, 0.0070 0.5289, 0.0070 0.5000 C 0.0070 0.4711, 0.0425 0.4385, 0.0636 0.4132 C 0.0846 0.3879, 0.1221 0.3748, 0.1332 0.3481 C 0.1443 0.3213, 0.1270 0.2856, 0.1300 0.2528 C 0.1330 0.2200, 0.1309 0.1719, 0.1514 0.1514 C 0.1719 0.1309, 0.2200 0.1330, 0.2528 0.1300 C 0.2856 0.1270, 0.3213 0.1443, 0.3481 0.1332 C 0.3748 0.1221, 0.3879 0.0846, 0.4132 0.0636 C 0.4385 0.0425, 0.4711 0.0070, 0.5000 0.0070 C 0.5289 0.0070, 0.5615 0.0425, 0.5868 0.0636 C 0.6121 0.0846, 0.6252 0.1221, 0.6519 0.1332 C 0.6787 0.1443, 0.7144 0.1270, 0.7472 0.1300 C 0.7800 0.1330, 0.8281 0.1309, 0.8486 0.1514 C 0.8691 0.1719, 0.8670 0.2200, 0.8700 0.2528 C 0.8730 0.2856, 0.8557 0.3213, 0.8668 0.3481 C 0.8779 0.3748, 0.9154 0.3879, 0.9364 0.4132 C 0.9575 0.4385, 0.9930 0.4711, 0.9930 0.5000 Z";

const CLOVER4_CLIP =
  "M 0.8430 0.5000 C 0.8430 0.5237, 0.8504 0.5446, 0.8571 0.5710 C 0.8638 0.5975, 0.8784 0.6275, 0.8834 0.6588 C 0.8885 0.6901, 0.8939 0.7279, 0.8874 0.7588 C 0.8809 0.7898, 0.8658 0.8229, 0.8444 0.8444 C 0.8229 0.8658, 0.7898 0.8809, 0.7588 0.8874 C 0.7279 0.8939, 0.6901 0.8885, 0.6588 0.8834 C 0.6275 0.8784, 0.5975 0.8638, 0.5710 0.8571 C 0.5446 0.8504, 0.5237 0.8430, 0.5000 0.8430 C 0.4763 0.8430, 0.4554 0.8504, 0.4290 0.8571 C 0.4025 0.8638, 0.3725 0.8784, 0.3412 0.8834 C 0.3099 0.8885, 0.2721 0.8939, 0.2412 0.8874 C 0.2102 0.8809, 0.1771 0.8658, 0.1556 0.8444 C 0.1342 0.8229, 0.1191 0.7898, 0.1126 0.7588 C 0.1061 0.7279, 0.1115 0.6901, 0.1166 0.6588 C 0.1216 0.6275, 0.1362 0.5975, 0.1429 0.5710 C 0.1496 0.5446, 0.1570 0.5237, 0.1570 0.5000 C 0.1570 0.4763, 0.1496 0.4554, 0.1429 0.4290 C 0.1362 0.4025, 0.1216 0.3725, 0.1166 0.3412 C 0.1115 0.3099, 0.1061 0.2721, 0.1126 0.2412 C 0.1191 0.2102, 0.1342 0.1771, 0.1556 0.1556 C 0.1771 0.1342, 0.2102 0.1191, 0.2412 0.1126 C 0.2721 0.1061, 0.3099 0.1115, 0.3412 0.1166 C 0.3725 0.1216, 0.4025 0.1362, 0.4290 0.1429 C 0.4554 0.1496, 0.4763 0.1570, 0.5000 0.1570 C 0.5237 0.1570, 0.5446 0.1496, 0.5710 0.1429 C 0.5975 0.1362, 0.6275 0.1216, 0.6588 0.1166 C 0.6901 0.1115, 0.7279 0.1061, 0.7588 0.1126 C 0.7898 0.1191, 0.8229 0.1342, 0.8444 0.1556 C 0.8658 0.1771, 0.8809 0.2102, 0.8874 0.2412 C 0.8939 0.2721, 0.8885 0.3099, 0.8834 0.3412 C 0.8784 0.3725, 0.8638 0.4025, 0.8571 0.4290 C 0.8504 0.4554, 0.8430 0.4763, 0.8430 0.5000 Z";

function touchDistance(touches: React.TouchList) {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

function resolvePosterUrl(
  thumbnailPath: string | null,
  supabase: ReturnType<typeof createBrowserClient>,
) {
  if (!thumbnailPath) return undefined;
  if (/^https?:\/\//i.test(thumbnailPath)) return thumbnailPath;
  return supabase?.storage.from("thumbnails").getPublicUrl(thumbnailPath).data.publicUrl;
}

function formatTime(value: number) {
  if (!Number.isFinite(value) || value < 0) return "00:00";
  const totalSeconds = Math.floor(value);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

async function fetchPlaybackUrl(
  storagePath: string,
  supabase: ReturnType<typeof createBrowserClient>,
) {
  if (storagePath.startsWith("r2:")) {
    const response = await fetch("/api/videos/playback-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ storagePath }),
    });
    const result = await response.json() as { url?: string; error?: string };
    if (!response.ok || !result.url) {
      throw new Error(result.error ?? "Could not create a Cloudflare R2 playback URL.");
    }
    return result.url;
  }

  if (!supabase) {
    throw new Error("Supabase is not configured.");
  }
  const { data, error } = await supabase.storage
    .from("videos")
    .createSignedUrl(storagePath, 3600);
  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? "The video could not be loaded.");
  }
  return data.signedUrl;
}

type WaveformControlsProps = {
  video: FolderVideo;
  currentTime: number;
  totalTime: number;
  playing: boolean;
  muted: boolean;
  detailsOpen: boolean;
  fullscreen: boolean;
  hasPrevious: boolean;
  hasNext: boolean;
  onSeek: (time: number) => void;
  onScrubStart?: () => void;
  onScrubEnd?: () => void;
  onTogglePlayback: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onToggleMute: () => void;
  onExpand?: () => void;
  onToggleDetails: () => void;
  onInteraction?: () => void;
};

function WaveformControls({
  video,
  currentTime,
  totalTime,
  playing,
  muted,
  detailsOpen,
  fullscreen,
  hasPrevious,
  hasNext,
  onSeek,
  onScrubStart,
  onScrubEnd,
  onTogglePlayback,
  onPrevious,
  onNext,
  onToggleMute,
  onExpand,
  onToggleDetails,
  onInteraction,
}: WaveformControlsProps) {
  const progress = totalTime ? Math.min(100, (currentTime / totalTime) * 100) : 0;

  return (
    <div
      className="story-player-controls"
      onPointerDownCapture={onInteraction}
      onFocusCapture={onInteraction}
    >
      <div className="story-time-row">
        <span className="story-time-current">{formatTime(currentTime)}</span>
        <span className="story-time-total">{formatTime(totalTime)}</span>
      </div>
      <div className="story-waveform-track" style={{ "--progress": `${progress}%` } as React.CSSProperties}>
        <svg
          className="story-waveform-svg"
          viewBox="0 0 360 22"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            d="M0 11 C 22 2, 44 2, 66 11 S 110 20, 132 11 S 176 2, 198 11 S 242 20, 264 11 S 308 2, 330 11 S 350 18, 360 11"
            fill="none"
            className="story-wave-primary"
            strokeWidth="1.25"
          />
          <path
            d="M0 11 C 28 20, 56 20, 84 11 S 140 2, 168 11 S 224 20, 252 11 S 308 2, 336 11 S 352 16, 360 11"
            fill="none"
            className="story-wave-secondary"
            strokeWidth="1"
          />
        </svg>
        <span className="story-track-fill" aria-hidden="true" />
        <span className="story-track-thumb" aria-hidden="true" />
        <input
          type="range"
          min={0}
          max={totalTime || 1}
          step={0.1}
          value={Math.min(currentTime, totalTime || 1)}
          aria-label="Video progress"
          onPointerDown={onScrubStart}
          onPointerUp={onScrubEnd}
          onPointerCancel={onScrubEnd}
          onBlur={onScrubEnd}
          onChange={(event) => {
            onInteraction?.();
            onSeek(Number(event.target.value));
          }}
        />
      </div>
      <div className="story-actions">
        <button
          type="button"
          className="story-pill-main"
          onClick={onTogglePlayback}
          aria-label={playing ? "Pause video" : "Play video"}
        >
          {playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
          <span>{playing ? "Pause" : "Play"}</span>
        </button>
        <div className="story-side-controls">
          <button type="button" onClick={onPrevious} disabled={!hasPrevious} aria-label="Previous video">
            <ChevronUp size={18} />
          </button>
          <button type="button" onClick={onNext} disabled={!hasNext} aria-label="Next video">
            <ChevronDown size={18} />
          </button>
          {fullscreen ? (
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? "Unmute video" : "Mute video"}
            >
              {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
            </button>
          ) : (
            <button
              type="button"
              onClick={onExpand}
              aria-label="Expand video fullscreen"
            >
              <Maximize2 size={16} />
            </button>
          )}
          <button
            type="button"
            className="story-info-button"
            onClick={onToggleDetails}
            aria-expanded={detailsOpen}
            aria-controls={`video-details-${fullscreen ? "full-" : ""}${video.id}`}
            aria-label={detailsOpen ? "Hide video details" : "Show video details"}
          >
            {detailsOpen ? <X size={17} /> : <Info size={17} />}
          </button>
        </div>
      </div>
    </div>
  );
}

type DeckCardProps = {
  video: FolderVideo;
  index: number;
  total: number;
  stackOffset: number;
  active: boolean;
  poster?: string;
  initialSrc?: string;
  onCacheUrl: (storagePath: string, url: string) => void;
  onBringToFront: () => void;
  onExpand: (resumeTime: number) => void;
  onPrevious: () => void;
  onNext: () => void;
  hasPrevious: boolean;
  hasNext: boolean;
};

function DeckVideoCard({
  video,
  index,
  total,
  stackOffset,
  active,
  poster,
  initialSrc,
  onCacheUrl,
  onBringToFront,
  onExpand,
  onPrevious,
  onNext,
  hasPrevious,
  hasNext,
}: DeckCardProps) {
  const supabase = useMemo(() => createBrowserClient(), []);
  const videoRef = useRef<HTMLVideoElement>(null);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const pinchStart = useRef<number | null>(null);
  const pinchTriggered = useRef(false);
  const [src, setSrc] = useState(initialSrc ?? "");
  const [error, setError] = useState("");
  const [loadingSource, setLoadingSource] = useState(false);
  const [requestedPlay, setRequestedPlay] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const isFront = stackOffset === 0;
  const isPeeking = stackOffset >= 1 && stackOffset <= 3;
  const shouldLoadSource =
    (active && requestedPlay) ||
    (!poster && (isFront || stackOffset === 1));

  useEffect(() => {
    let cancelled = false;
    const usesR2 = video.storage_path.startsWith("r2:");
    if (!shouldLoadSource || src || (!usesR2 && !supabase)) return;

    async function load() {
      setLoadingSource(true);
      try {
        const url = await fetchPlaybackUrl(video.storage_path, supabase);
        if (!cancelled) {
          onCacheUrl(video.storage_path, url);
          setSrc(url);
        }
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "The video could not be loaded.");
        }
      } finally {
        if (!cancelled) setLoadingSource(false);
      }
    }

    void load();
    return () => { cancelled = true; };
  }, [onCacheUrl, shouldLoadSource, src, supabase, video.storage_path]);

  useEffect(() => {
    const element = videoRef.current;
    if (!element || !src) return;

    if (active && requestedPlay) {
      if (element.currentTime < 0.8 && element.paused) element.currentTime = 0;
      void element.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      return () => {
        element.pause();
        setPlaying(false);
      };
    }

    element.pause();
    return undefined;
  }, [active, requestedPlay, src]);

  async function togglePlayback() {
    setError("");
    const element = videoRef.current;
    if (!src || !element) {
      setRequestedPlay(true);
      return;
    }
    if (element.paused) {
      try {
        if (element.currentTime <= 0.65 && currentTime <= 0.65) {
          element.currentTime = 0;
        }
        setRequestedPlay(true);
        element.muted = false;
        await element.play();
        setPlaying(true);
      } catch {
        setError("Playback could not start. Tap play again to retry.");
      }
    } else {
      setRequestedPlay(false);
      element.pause();
      setPlaying(false);
    }
  }

  function handleExpand() {
    const resumeTime = currentTime > 0.8 ? currentTime : 0;
    setRequestedPlay(false);
    setDetailsOpen(false);
    videoRef.current?.pause();
    onExpand(resumeTime);
  }

  function handleStep(direction: "prev" | "next") {
    setDetailsOpen(false);
    setRequestedPlay(false);
    videoRef.current?.pause();
    if (direction === "prev") onPrevious();
    else onNext();
  }

  function onPointerDown(event: React.PointerEvent<HTMLElement>) {
    if (!isFront || (event.target as HTMLElement).closest("button, a, input, .story-details")) return;
    pointerStart.current = { x: event.clientX, y: event.clientY };
  }

  function onPointerEnd(event: React.PointerEvent<HTMLElement>) {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (!start || !isFront || pinchTriggered.current) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dy) >= 52 && Math.abs(dy) > Math.abs(dx) * 1.15) {
      if (dy < 0 && hasNext) handleStep("next");
      else if (dy > 0 && hasPrevious) handleStep("prev");
    } else if (Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      if (dx < 0 && hasNext) handleStep("next");
      else if (dx > 0 && hasPrevious) handleStep("prev");
    }
  }

  function onTouchStart(event: React.TouchEvent<HTMLElement>) {
    if (!isFront || event.touches.length !== 2) return;
    pinchStart.current = touchDistance(event.touches);
    pinchTriggered.current = false;
    pointerStart.current = null;
  }

  function onTouchMove(event: React.TouchEvent<HTMLElement>) {
    if (!isFront || event.touches.length !== 2 || pinchStart.current === null || pinchTriggered.current) return;
    if (touchDistance(event.touches) - pinchStart.current >= 32) {
      pinchTriggered.current = true;
      handleExpand();
    }
  }

  function onTouchEnd(event: React.TouchEvent<HTMLElement>) {
    if (event.touches.length < 2) {
      pinchStart.current = null;
      if (event.touches.length === 0) pinchTriggered.current = false;
    }
  }

  const stackDepthAttr =
    stackOffset < 0
      ? "past"
      : stackOffset <= 3
        ? String(stackOffset)
        : "far";
  const zIndex =
    stackOffset < 0
      ? 50
      : stackOffset === 0
        ? 40
        : Math.max(1, 40 - stackOffset * 10);

  const totalTime = duration || video.duration || 0;
  const subtitle = video.category ?? "Video";
  const monogram = (video.category || video.title || "V").trim().charAt(0).toUpperCase();
  const formattedIndex = `${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;

  return (
    <article
      className={`story-card${active ? " active" : ""}${isFront ? " is-front" : ""}${isPeeking ? " is-peeking" : ""}`}
      data-story-index={index}
      data-depth={stackDepthAttr}
      data-shape={index % 3}
      style={{ zIndex }}
      aria-hidden={!isFront && !isPeeking}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      {isPeeking && (
        <button
          type="button"
          className="story-peek-hit"
          onClick={onBringToFront}
          aria-label={`Show video ${index + 1}: ${video.title}`}
        />
      )}

      <div className="story-topbar">
        <div className="story-identity">
          <span className="story-avatar" aria-hidden="true">
            {poster ? <img src={poster} alt="" /> : monogram}
          </span>
          <div className="story-meta">
            <strong className="story-card-title" title={video.title}>{video.title}</strong>
            <span className="story-card-subtitle">
              {subtitle}
              {video.duration ? ` · ${formatTime(video.duration)}` : ""}
            </span>
          </div>
        </div>
        {isFront && (
          <span className="story-count" aria-label={`Video ${index + 1} of ${total}`}>{formattedIndex}</span>
        )}
      </div>

      {isFront && (
        <>
          <div className="story-media-stage" data-tone={index % 4}>
            {src && (
              <video
                ref={videoRef}
                className="story-video"
                src={src}
                poster={poster}
                muted={!requestedPlay}
                playsInline
                preload={requestedPlay ? "auto" : "metadata"}
                loop
                onLoadedMetadata={() => {
                  const element = videoRef.current;
                  const mediaDuration = element?.duration ?? 0;
                  setDuration(mediaDuration);
                  if (!poster && !requestedPlay && element?.paused && mediaDuration > 0) {
                    element.currentTime = Math.min(0.6, mediaDuration * 0.1);
                  }
                }}
                onTimeUpdate={() => setCurrentTime(videoRef.current?.currentTime ?? 0)}
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onError={() => {
                  if (requestedPlay) {
                    setError("Video playback failed. Check the Storage bucket and video file.");
                  }
                }}
              />
            )}
            {(!src || !playing) && poster && <img className="story-poster" src={poster} alt="" />}
            {!src && !poster && !loadingSource && (
              <span className="story-media-fallback" aria-hidden="true">{monogram}</span>
            )}
            <button
              type="button"
              className="story-expand-hit"
              onClick={handleExpand}
              aria-label={`Expand ${video.title} fullscreen`}
            >
              <span className="story-hover-play" aria-hidden="true">
                <Maximize2 size={18} />
              </span>
            </button>
          </div>

          {loadingSource && (
            <div className="story-loading">
              <span className="loading-dot" />
              <span>Loading…</span>
            </div>
          )}
          {error && <div className="story-error" role="alert">{error}</div>}

          <div
            id={`video-details-${video.id}`}
            className={`story-details${detailsOpen ? " is-open" : ""}`}
            aria-hidden={!detailsOpen}
          >
            <p className="eyebrow">{subtitle}{totalTime ? ` · ${formatTime(totalTime)}` : ""}</p>
            <h2 title={video.title}>{video.title}</h2>
            {video.description ? <p>{video.description}</p> : <p>No description provided for this video.</p>}
          </div>

          <WaveformControls
            video={video}
            currentTime={currentTime}
            totalTime={totalTime}
            playing={playing}
            muted={false}
            detailsOpen={detailsOpen}
            fullscreen={false}
            hasPrevious={hasPrevious}
            hasNext={hasNext}
            onSeek={(time) => {
              setCurrentTime(time);
              if (videoRef.current) videoRef.current.currentTime = time;
            }}
            onTogglePlayback={() => void togglePlayback()}
            onPrevious={() => handleStep("prev")}
            onNext={() => handleStep("next")}
            onToggleMute={() => {}}
            onExpand={handleExpand}
            onToggleDetails={() => setDetailsOpen((value) => !value)}
          />
        </>
      )}
    </article>
  );
}

type FullscreenSlideProps = {
  video: FolderVideo;
  index: number;
  active: boolean;
  poster?: string;
  initialSrc?: string;
  initialTime?: number;
  hasPrevious: boolean;
  hasNext: boolean;
  onCacheUrl: (storagePath: string, url: string) => void;
  onCollapse: () => void;
  onPrevious: () => void;
  onNext: () => void;
};

function FullscreenVideoSlide({
  video,
  index,
  active,
  poster,
  initialSrc,
  initialTime = 0,
  hasPrevious,
  hasNext,
  onCacheUrl,
  onCollapse,
  onPrevious,
  onNext,
}: FullscreenSlideProps) {
  const supabase = useMemo(() => createBrowserClient(), []);
  const videoRef = useRef<HTMLVideoElement>(null);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const pinchStart = useRef<number | null>(null);
  const pinchTriggered = useRef(false);
  const appliedInitialTime = useRef(false);
  const lastPointerTypeRef = useRef<string>("touch");
  const lastWakeMoveRef = useRef(0);
  const suppressNextClickRef = useRef(false);
  const [src, setSrc] = useState(initialSrc ?? "");
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(initialTime);
  const [duration, setDuration] = useState(0);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [interactionTick, setInteractionTick] = useState(0);

  const autoHideEligible = active && playing && !detailsOpen && !isScrubbing && Boolean(src) && !error;
  const chromeHidden = autoHideEligible && !controlsVisible;

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    setInteractionTick((tick) => tick + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const usesR2 = video.storage_path.startsWith("r2:");
    if (!active || src || (!usesR2 && !supabase)) return;

    async function load() {
      try {
        const url = await fetchPlaybackUrl(video.storage_path, supabase);
        if (!cancelled) {
          onCacheUrl(video.storage_path, url);
          setSrc(url);
        }
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "The video could not be loaded.");
        }
      }
    }

    void load();
    return () => { cancelled = true; };
  }, [active, onCacheUrl, src, supabase, video.storage_path]);

  useEffect(() => {
    const element = videoRef.current;
    if (!element || !src) return;
    if (active) {
      void element.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      return () => {
        element.pause();
        setPlaying(false);
        setDetailsOpen(false);
        setIsScrubbing(false);
        setControlsVisible(true);
      };
    }
    element.pause();
    return undefined;
  }, [active, src]);

  useEffect(() => {
    if (!autoHideEligible || !controlsVisible) return undefined;
    const timer = window.setTimeout(() => {
      setControlsVisible(false);
    }, 2800);
    return () => window.clearTimeout(timer);
  }, [autoHideEligible, controlsVisible, interactionTick]);

  async function togglePlayback() {
    setError("");
    revealControls();
    const element = videoRef.current;
    if (!element) return;
    if (element.paused) {
      try {
        await element.play();
        setPlaying(true);
      } catch {
        setError("Playback could not start. Tap play again to retry.");
      }
    } else {
      element.pause();
      setPlaying(false);
    }
  }

  function onSurfaceClick(event: React.MouseEvent<HTMLElement>) {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    const target = event.target as HTMLElement;
    if (target.closest("button, a, input, .story-details, .story-player-controls, .story-topbar")) return;
    if (!target.closest("video, .story-poster, .story-shade")) return;

    if (chromeHidden) {
      revealControls();
      return;
    }

    if (lastPointerTypeRef.current === "touch" && playing) {
      setControlsVisible(false);
      return;
    }

    void togglePlayback();
  }

  function onPointerMove(event: React.PointerEvent<HTMLElement>) {
    if (!active || event.pointerType !== "mouse") return;
    if (event.movementX === 0 && event.movementY === 0) return;
    const now = Date.now();
    if (now - lastWakeMoveRef.current < 260) return;
    lastWakeMoveRef.current = now;
    revealControls();
  }

  function onPointerDown(event: React.PointerEvent<HTMLElement>) {
    lastPointerTypeRef.current = event.pointerType;
    if ((event.target as HTMLElement).closest("button, a, input, .story-details")) return;
    pointerStart.current = { x: event.clientX, y: event.clientY };
  }

  function onPointerEnd(event: React.PointerEvent<HTMLElement>) {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (!start || pinchTriggered.current) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      suppressNextClickRef.current = true;
      setDetailsOpen(dx > 0);
      revealControls();
    }
  }

  function onTouchStart(event: React.TouchEvent<HTMLElement>) {
    lastPointerTypeRef.current = "touch";
    if (event.touches.length !== 2) return;
    pinchStart.current = touchDistance(event.touches);
    pinchTriggered.current = false;
    pointerStart.current = null;
  }

  function onTouchMove(event: React.TouchEvent<HTMLElement>) {
    if (event.touches.length !== 2 || pinchStart.current === null || pinchTriggered.current) return;
    if (touchDistance(event.touches) - pinchStart.current <= -32) {
      pinchTriggered.current = true;
      onCollapse();
    }
  }

  function onTouchEnd(event: React.TouchEvent<HTMLElement>) {
    if (event.touches.length < 2) {
      pinchStart.current = null;
      if (event.touches.length === 0) pinchTriggered.current = false;
    }
  }

  const totalTime = duration || video.duration || 0;
  const ambientProgress = totalTime ? Math.min(100, (currentTime / totalTime) * 100) : 0;
  const subtitle = video.category ?? "Video";
  const monogram = (video.category || video.title || "V").trim().charAt(0).toUpperCase();

  return (
    <article
      className="story-fullscreen-slide"
      data-story-index={index}
      data-tone={index % 4}
      data-chrome-hidden={chromeHidden ? "true" : "false"}
      onClick={onSurfaceClick}
      onPointerMove={onPointerMove}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      {src && (
        <video
          ref={videoRef}
          className="story-video"
          src={src}
          poster={poster}
          muted={muted}
          playsInline
          preload={active ? "auto" : "metadata"}
          loop
          onLoadedMetadata={() => {
            const element = videoRef.current;
            const mediaDuration = element?.duration ?? 0;
            setDuration(mediaDuration);
            if (element && !appliedInitialTime.current && initialTime > 0 && initialTime < mediaDuration) {
              appliedInitialTime.current = true;
              element.currentTime = initialTime;
            }
          }}
          onTimeUpdate={() => setCurrentTime(videoRef.current?.currentTime ?? 0)}
          onPlay={() => {
            setPlaying(true);
            revealControls();
          }}
          onPause={() => {
            setPlaying(false);
            setControlsVisible(true);
          }}
          onError={() => {
            if (active) setError("Video playback failed. Check the Storage bucket and video file.");
          }}
        />
      )}
      {(!src || (!playing && currentTime <= 0.1)) && poster && (
        <img className="story-poster" src={poster} alt="" />
      )}
      <div className="story-shade" aria-hidden="true" />

      <div className="story-topbar">
        <div className="story-identity">
          <span className="story-avatar" aria-hidden="true">
            {poster ? <img src={poster} alt="" /> : monogram}
          </span>
          <div className="story-meta">
            <strong className="story-card-title" title={video.title}>{video.title}</strong>
            <span className="story-card-subtitle">
              {subtitle}
              {video.duration ? ` · ${formatTime(video.duration)}` : ""}
            </span>
          </div>
        </div>
        <button
          type="button"
          className="story-collapse"
          onClick={onCollapse}
          aria-label="Collapse video"
        >
          <ChevronDown size={22} />
        </button>
      </div>

      {active && !playing && !error && src && (
        <button
          type="button"
          className="story-play"
          onClick={() => void togglePlayback()}
          aria-label="Play video"
        >
          <Play size={22} fill="currentColor" />
          <span>Play video</span>
        </button>
      )}
      {active && !src && !error && (
        <div className="story-loading is-fullscreen">
          <span className="loading-dot" />
          <span>Loading…</span>
        </div>
      )}
      {active && error && (
        <div className="story-error is-fullscreen" role="alert">{error}</div>
      )}

      <div
        id={`video-details-full-${video.id}`}
        className={`story-details${detailsOpen ? " is-open" : ""}`}
        aria-hidden={!detailsOpen}
      >
        <p className="eyebrow">{subtitle}{totalTime ? ` · ${formatTime(totalTime)}` : ""}</p>
        <h2 title={video.title}>{video.title}</h2>
        {video.description ? <p>{video.description}</p> : <p>No description provided for this video.</p>}
      </div>

      <WaveformControls
        video={video}
        currentTime={currentTime}
        totalTime={totalTime}
        playing={playing}
        muted={muted}
        detailsOpen={detailsOpen}
        fullscreen
        hasPrevious={hasPrevious}
        hasNext={hasNext}
        onSeek={(time) => {
          setCurrentTime(time);
          if (videoRef.current) videoRef.current.currentTime = time;
        }}
        onScrubStart={() => {
          setIsScrubbing(true);
          revealControls();
        }}
        onScrubEnd={() => {
          setIsScrubbing(false);
          revealControls();
        }}
        onTogglePlayback={() => void togglePlayback()}
        onPrevious={onPrevious}
        onNext={onNext}
        onToggleMute={() => {
          revealControls();
          setMuted((value) => !value);
        }}
        onToggleDetails={() => {
          revealControls();
          setDetailsOpen((value) => !value);
        }}
        onInteraction={revealControls}
      />

      <div className="story-ambient-progress" aria-hidden="true">
        <span style={{ transform: `scaleX(${ambientProgress / 100})` }} />
      </div>
    </article>
  );
}

type FullscreenFeedProps = {
  folderName: string;
  videos: FolderVideo[];
  initialIndex: number;
  initialTime: number;
  activeIndex: number;
  getCachedUrl: (storagePath: string) => string | undefined;
  onCacheUrl: (storagePath: string, url: string) => void;
  onActiveIndexChange: (index: number) => void;
  onCollapse: () => void;
};

function FullscreenVideoFeed({
  folderName,
  videos,
  initialIndex,
  initialTime,
  activeIndex,
  getCachedUrl,
  onCacheUrl,
  onActiveIndexChange,
  onCollapse,
}: FullscreenFeedProps) {
  const supabase = useMemo(() => createBrowserClient(), []);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<Array<HTMLDivElement | null>>([]);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const target = slideRefs.current[initialIndex];
    if (!scroller || !target) return;
    scroller.scrollTop = target.offsetTop;
  }, [initialIndex]);

  useEffect(() => {
    document.body.classList.add("video-expanded");
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onCollapse();
      } else if ((event.target as HTMLElement)?.closest("input, textarea, select")) {
        return;
      } else if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        event.preventDefault();
        const nextIndex = Math.min(activeIndex + 1, videos.length - 1);
        slideRefs.current[nextIndex]?.scrollIntoView({ behavior: "smooth", block: "start" });
      } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        event.preventDefault();
        const prevIndex = Math.max(activeIndex - 1, 0);
        slideRefs.current[prevIndex]?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.classList.remove("video-expanded");
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeIndex, onCollapse, videos.length]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const slides = slideRefs.current.filter((item): item is HTMLDivElement => Boolean(item));
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) {
          onActiveIndexChange(Number((visible.target as HTMLElement).dataset.storyIndex));
        }
      },
      { root: scroller, threshold: [0.55, 0.75] },
    );
    slides.forEach((slide) => observer.observe(slide));
    return () => observer.disconnect();
  }, [onActiveIndexChange, videos.length]);

  function scrollToSlide(index: number) {
    if (index < 0 || index >= videos.length) return;
    onActiveIndexChange(index);
    slideRefs.current[index]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div
      className="story-fullscreen-overlay"
      ref={scrollerRef}
      role="dialog"
      aria-modal="true"
      aria-label={`${folderName} fullscreen videos`}
    >
      {videos.map((video, index) => {
        const poster = resolvePosterUrl(video.thumbnail_path, supabase);
        return (
          <div
            className="story-fullscreen-slot"
            key={video.id}
            ref={(element) => { slideRefs.current[index] = element; }}
            data-story-index={index}
          >
            <FullscreenVideoSlide
              video={video}
              index={index}
              active={activeIndex === index}
              poster={poster}
              initialSrc={getCachedUrl(video.storage_path)}
              initialTime={index === initialIndex ? initialTime : 0}
              hasPrevious={index > 0}
              hasNext={index < videos.length - 1}
              onCacheUrl={onCacheUrl}
              onCollapse={onCollapse}
              onPrevious={() => scrollToSlide(index - 1)}
              onNext={() => scrollToSlide(index + 1)}
            />
          </div>
        );
      })}
    </div>
  );
}

export function FolderVideoFeed({
  folderId,
  folderName,
  folderDescription,
  videos,
}: {
  folderId: string;
  folderName: string;
  folderDescription: string | null;
  videos: FolderVideo[];
}) {
  const supabase = useMemo(() => createBrowserClient(), []);
  const pathname = usePathname();
  const [urlCache, setUrlCache] = useState<Record<string, string>>({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [expandInitial, setExpandInitial] = useState<{ index: number; time: number }>({ index: 0, time: 0 });
  const feedIsCurrent = pathname === `/folder/${folderId}`;
  const clampedActiveIndex = Math.min(Math.max(activeIndex, 0), Math.max(videos.length - 1, 0));
  const peekCount = Math.min(3, Math.max(0, videos.length - 1 - clampedActiveIndex));

  const getCachedUrl = useCallback((storagePath: string) => urlCache[storagePath], [urlCache]);
  const cacheUrl = useCallback((storagePath: string, url: string) => {
    setUrlCache((current) => (current[storagePath] === url ? current : { ...current, [storagePath]: url }));
  }, []);

  const navigateTo = useCallback((index: number) => {
    setActiveIndex(Math.min(Math.max(index, 0), Math.max(videos.length - 1, 0)));
  }, [videos.length]);

  const collapseCard = useCallback(() => {
    setExpanded(false);
  }, []);

  useEffect(() => {
    if (!feedIsCurrent || expanded || videos.length <= 1) return;
    function onKeyDown(event: KeyboardEvent) {
      if ((event.target as HTMLElement)?.closest("input, textarea, select")) return;
      if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        setActiveIndex((current) => Math.min(current + 1, videos.length - 1));
      } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        setActiveIndex((current) => Math.max(current - 1, 0));
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [expanded, feedIsCurrent, videos.length]);

  return (
    <section className="video-feed-page">
      <svg width="0" height="0" className="story-clip-defs" aria-hidden="true">
        <defs>
          <clipPath id="videoku-clip-flower" clipPathUnits="objectBoundingBox">
            <path d={FLOWER8_CLIP} />
          </clipPath>
          <clipPath id="videoku-clip-clover" clipPathUnits="objectBoundingBox">
            <path d={CLOVER4_CLIP} />
          </clipPath>
        </defs>
      </svg>

      <aside className="feed-info-panel">
        <Link href="/" className="feed-back-link"><ArrowLeft size={16} /> All folders</Link>
        <div className="feed-header-row">
          <div className="feed-total-badge" aria-label={`${videos.length} videos in this folder`}>
            <strong>{videos.length}</strong>
            <span>{videos.length === 1 ? "Saved\nVideo" : "Saved\nVideos"}</span>
          </div>
          <div className="feed-header-copy">
            <p className="eyebrow">Now watching</p>
            <h1>{folderName}</h1>
            {folderDescription && <p className="page-lead">{folderDescription}</p>}
          </div>
        </div>
      </aside>

      <div
        className="story-deck-stage"
        data-peek-count={peekCount}
        aria-label={`${folderName} stacked video deck`}
      >
        {peekCount === 0 && clampedActiveIndex > 0 && !expanded && (
          <button
            type="button"
            className="story-restart-chip"
            onClick={() => navigateTo(0)}
          >
            <RotateCcw size={13} />
            <span>Back to first video</span>
          </button>
        )}

        <div className="story-deck-stack">
          {videos.map((video, index) => {
            const poster = resolvePosterUrl(video.thumbnail_path, supabase);
            const stackOffset = index - clampedActiveIndex;
            const active = feedIsCurrent && !expanded && stackOffset === 0;
            return (
              <DeckVideoCard
                key={`${video.id}-${feedIsCurrent}`}
                video={video}
                index={index}
                total={videos.length}
                stackOffset={stackOffset}
                active={active}
                poster={poster}
                initialSrc={getCachedUrl(video.storage_path)}
                onCacheUrl={cacheUrl}
                hasPrevious={index > 0}
                hasNext={index < videos.length - 1}
                onBringToFront={() => navigateTo(index)}
                onExpand={(resumeTime) => {
                  setActiveIndex(index);
                  setExpandInitial({ index, time: resumeTime });
                  setExpanded(true);
                }}
                onPrevious={() => navigateTo(index - 1)}
                onNext={() => navigateTo(index + 1)}
              />
            );
          })}
        </div>
      </div>

      {expanded && feedIsCurrent && (
        <FullscreenVideoFeed
          folderName={folderName}
          videos={videos}
          initialIndex={expandInitial.index}
          initialTime={expandInitial.time}
          activeIndex={clampedActiveIndex}
          getCachedUrl={getCachedUrl}
          onCacheUrl={cacheUrl}
          onActiveIndexChange={setActiveIndex}
          onCollapse={collapseCard}
        />
      )}
    </section>
  );
}
