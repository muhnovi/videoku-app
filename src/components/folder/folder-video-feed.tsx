"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Globe,
  Info,
  Lock,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { createBrowserClient } from "@/lib/supabase/client";
import { resolveVideoThumbnailUrl } from "@/lib/thumbnail";
import { formatExactViewCount, formatViewCount } from "@/lib/view-count";
import { readVideoPosition, removeVideoPosition, saveVideoPosition } from "@/lib/video-position";
import "./folder-video-feed.css";

export type FolderVideo = {
  id: string;
  title: string;
  description: string | null;
  thumbnail_path: string | null;
  duration: number | null;
  category: string | null;
  visibility?: string | null;
  view_count?: number | null;
};

function VideoVisibilityBadge({ visibility }: { visibility?: string | null }) {
  const isPublic = visibility === "public";
  return (
    <span
      className={`story-visibility-badge${isPublic ? " is-public" : " is-private"}`}
      title={isPublic ? "Terlihat oleh semua pengguna" : "Hanya terlihat oleh admin"}
    >
      {isPublic ? <Globe size={10} aria-hidden="true" /> : <Lock size={10} aria-hidden="true" />}
      <span>{isPublic ? "Publik" : "Privat"}</span>
    </span>
  );
}

const DEFAULT_VERTICAL_RATIO = "9 / 16";

function toAspectRatioString(width: number, height: number): string | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }
  const ratio = width / height;
  if (ratio < 0.3 || ratio > 3.5) return null;
  return `${width} / ${height}`;
}

function touchDistance(touches: React.TouchList) {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

function resolvePosterUrl(
  videoId: string,
  thumbnailPath: string | null,
  supabase: ReturnType<typeof createBrowserClient>,
) {
  return resolveVideoThumbnailUrl(
    videoId,
    thumbnailPath,
    (path) => supabase?.storage.from("thumbnails").getPublicUrl(path).data.publicUrl,
  );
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

async function fetchPlaybackUrl(videoId: string): Promise<string> {
  const response = await fetch("/api/videos/playback-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ videoId }),
  });
  const result = await response.json() as { url?: string; error?: string };
  if (!response.ok || !result.url) {
    throw new Error(result.error ?? "Could not create a video playback URL.");
  }
  return result.url;
}

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

async function getStableViewerKey(): Promise<string> {
  let viewerId = "";
  try {
    viewerId = window.localStorage.getItem("viewer_id") ?? "";
    if (!viewerId) {
      viewerId = crypto.randomUUID();
      window.localStorage.setItem("viewer_id", viewerId);
    }
  } catch {
    viewerId = crypto.randomUUID();
  }

  const screenWidth = window.screen?.width ?? 0;
  const screenHeight = window.screen?.height ?? 0;
  const fingerprint = [
    navigator.userAgent,
    navigator.language,
    Intl.DateTimeFormat().resolvedOptions().timeZone,
    `${screenWidth}x${screenHeight}`,
    navigator.platform,
  ].join("|");

  return sha256(`${fingerprint}|${viewerId}`);
}

type WaveformControlsProps = {
  video: FolderVideo;
  currentTime: number;
  totalTime: number;
  playing: boolean;
  loading: boolean;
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
  loading,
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
          aria-label="Kemajuan video"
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
          aria-label={loading ? "Memuat video" : playing ? "Jeda video" : "Putar video"}
        >
          {loading ? <span className="loading-dot" /> : playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
          <span>{loading ? "Memuat…" : playing ? "Jeda" : "Putar"}</span>
        </button>
        <div className="story-side-controls">
          <button type="button" onClick={onPrevious} disabled={!hasPrevious} aria-label="Video sebelumnya">
            <ChevronUp size={18} />
          </button>
          <button type="button" onClick={onNext} disabled={!hasNext} aria-label="Video berikutnya">
            <ChevronDown size={18} />
          </button>
          {fullscreen ? (
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? "Nyalakan suara video" : "Bisukan video"}
            >
              {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
            </button>
          ) : (
            <button
              type="button"
              onClick={onExpand}
              aria-label="Perluas video ke layar penuh"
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
            aria-label={detailsOpen ? "Sembunyikan detail video" : "Tampilkan detail video"}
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
  folderName: string;
  index: number;
  total: number;
  stackOffset: number;
  active: boolean;
  poster?: string;
  initialSrc?: string;
  displayViewCount?: number;
  showVisibilityBadges?: boolean;
  onCacheUrl: (videoId: string, url: string) => void;
  onQualifiedPlay: (videoId: string) => void;
  onBringToFront: () => void;
  onExpand: (resumeTime: number) => void;
  onPrevious: () => void;
  onNext: () => void;
  hasPrevious: boolean;
  hasNext: boolean;
};

function DeckVideoCard({
  video,
  folderName,
  index,
  total,
  stackOffset,
  active,
  poster,
  initialSrc,
  displayViewCount,
  showVisibilityBadges = false,
  onCacheUrl,
  onQualifiedPlay,
  onBringToFront,
  onExpand,
  onPrevious,
  onNext,
  hasPrevious,
  hasNext,
}: DeckCardProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const pinchStart = useRef<number | null>(null);
  const pinchTriggered = useRef(false);
  const playTimerRef = useRef<number | null>(null);
  const playQualifiedRef = useRef(false);
  const [src, setSrc] = useState(initialSrc ?? "");
  const [error, setError] = useState("");
  const [loadingSource, setLoadingSource] = useState(false);
  const [requestedPlay, setRequestedPlay] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [mediaRatio, setMediaRatio] = useState<string>(DEFAULT_VERTICAL_RATIO);

  const isFront = stackOffset === 0;
  const isPeeking = stackOffset >= 1 && stackOffset <= 3;
  const shouldLoadSource =
    (active && requestedPlay) ||
    (!poster && (isFront || stackOffset === 1));

  useEffect(() => {
    let cancelled = false;
    if (!shouldLoadSource || src) return;

    async function load() {
      setLoadingSource(true);
      try {
        const url = await fetchPlaybackUrl(video.id);
        if (!cancelled) {
          onCacheUrl(video.id, url);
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
  }, [onCacheUrl, shouldLoadSource, src, video.id]);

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

  useEffect(() => {
    if (!active) return;
    const saveBeforeLeaving = () => {
      const element = videoRef.current;
      if (element) {
        saveVideoPosition(video.id, element.currentTime, element.duration || video.duration || 0);
      }
    };
    window.addEventListener("pagehide", saveBeforeLeaving);
    window.addEventListener("beforeunload", saveBeforeLeaving);
    const saveWhenHidden = () => {
      if (document.visibilityState === "hidden") saveBeforeLeaving();
    };
    document.addEventListener("visibilitychange", saveWhenHidden);
    return () => {
      window.removeEventListener("pagehide", saveBeforeLeaving);
      window.removeEventListener("beforeunload", saveBeforeLeaving);
      document.removeEventListener("visibilitychange", saveWhenHidden);
    };
  }, [active, video.id, video.duration]);

  useEffect(() => {
    if (active) return;
    if (playTimerRef.current !== null) window.clearTimeout(playTimerRef.current);
    playTimerRef.current = null;
  }, [active]);

  function startQualifiedPlayTimer() {
    if (playQualifiedRef.current) return;
    if (playTimerRef.current !== null) window.clearTimeout(playTimerRef.current);
    playTimerRef.current = window.setTimeout(() => {
      playTimerRef.current = null;
      playQualifiedRef.current = true;
      onQualifiedPlay(video.id);
    }, 3000);
  }

  function stopQualifiedPlayTimer() {
    if (playTimerRef.current !== null) window.clearTimeout(playTimerRef.current);
    playTimerRef.current = null;
  }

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
  const subtitle = [folderName, video.category ?? "Video"].filter(Boolean).join(" · ");
  const monogram = (video.category || video.title || "V").trim().charAt(0).toUpperCase();
  const formattedIndex = `${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;

  return (
    <article
      className={`story-card${active ? " active" : ""}${isFront ? " is-front" : ""}${isPeeking ? " is-peeking" : ""}`}
      data-story-index={index}
      data-depth={stackDepthAttr}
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
          aria-label={`Tampilkan video ${index + 1}: ${video.title}`}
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
              {typeof displayViewCount === "number" && (
                <span
                  className="story-view-inline"
                  title={formatExactViewCount(displayViewCount)}
                  aria-label={formatExactViewCount(displayViewCount)}
                >
                  {" · "}
                  <Eye size={11} aria-hidden="true" /> {formatViewCount(displayViewCount)}
                </span>
              )}
            </span>
          </div>
        </div>
        {isFront && (
          <div className="story-topbar-right">
            {showVisibilityBadges && <VideoVisibilityBadge visibility={video.visibility} />}
            <span className="story-count" aria-label={`Video ${index + 1} dari ${total}`}>{formattedIndex}</span>
          </div>
        )}
      </div>

      {isFront && (
        <>
          <div
            className="story-media-stage"
            style={{ "--media-ratio": mediaRatio } as React.CSSProperties}
          >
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
                  if (element) {
                    const detected = toAspectRatioString(element.videoWidth, element.videoHeight);
                    if (detected) setMediaRatio(detected);
                    const savedPosition = readVideoPosition(video.id);
                    if (active && savedPosition > 0 && savedPosition < mediaDuration * 0.95) {
                      element.currentTime = savedPosition;
                      setCurrentTime(savedPosition);
                    }
                    if (!poster && !requestedPlay && savedPosition === 0 && element.paused && mediaDuration > 0) {
                      element.currentTime = Math.min(0.6, mediaDuration * 0.1);
                    }
                  }
                }}
                onTimeUpdate={() => {
                  const element = videoRef.current;
                  const seconds = element?.currentTime ?? 0;
                  setCurrentTime(seconds);
                  if (active && element) saveVideoPosition(video.id, seconds, element.duration || video.duration || 0);
                }}
                onEnded={() => removeVideoPosition(video.id)}
                onPlay={() => {
                  setPlaying(true);
                  startQualifiedPlayTimer();
                }}
                onPause={() => {
                  setPlaying(false);
                  stopQualifiedPlayTimer();
                  const element = videoRef.current;
                  if (active && element) {
                    saveVideoPosition(video.id, element.currentTime, element.duration || video.duration || 0);
                  }
                }}
                onError={() => {
                  if (requestedPlay) {
                    setError("Video playback failed. Check the Storage bucket and video file.");
                  }
                }}
              />
            )}
            {(!src || !playing) && poster && (
              <img
                className="story-poster"
                src={poster}
                alt=""
                onLoad={(event) => {
                  const detected = toAspectRatioString(
                    event.currentTarget.naturalWidth,
                    event.currentTarget.naturalHeight,
                  );
                  if (detected) setMediaRatio(detected);
                }}
              />
            )}
            {!src && !poster && !loadingSource && (
              <span className="story-media-fallback" aria-hidden="true">{monogram}</span>
            )}
            <button
              type="button"
              className="story-expand-hit"
              onClick={handleExpand}
              aria-label={`Perbesar ${video.title} ke layar penuh`}
            >
              <span className="story-hover-play" aria-hidden="true">
                <Maximize2 size={18} />
              </span>
            </button>
          </div>

          {loadingSource && (
            <div className="story-loading">
              <span className="loading-dot" />
              <span>Memuat…</span>
            </div>
          )}
          {error && <div className="story-error" role="alert">{error}</div>}

          <div
            id={`video-details-${video.id}`}
            className={`story-details${detailsOpen ? " is-open" : ""}`}
            aria-hidden={!detailsOpen}
          >
            <p className="eyebrow">
              {subtitle}{totalTime ? ` · ${formatTime(totalTime)}` : ""}
              {typeof displayViewCount === "number" && (
                <span className="story-view-inline" title={formatExactViewCount(displayViewCount)}>
                  {" · "}
                  <Eye size={11} aria-hidden="true" /> {formatExactViewCount(displayViewCount)}
                </span>
              )}
              {showVisibilityBadges && (
                <>
                  {" "}
                  <VideoVisibilityBadge visibility={video.visibility} />
                </>
              )}
            </p>
            <h2 title={video.title}>{video.title}</h2>
            {video.description ? <p>{video.description}</p> : <p>Video ini belum memiliki deskripsi.</p>}
          </div>

          <WaveformControls
            video={video}
            currentTime={currentTime}
            totalTime={totalTime}
            playing={playing}
            loading={loadingSource}
            muted={false}
            detailsOpen={detailsOpen}
            fullscreen={false}
            hasPrevious={hasPrevious}
            hasNext={hasNext}
            onSeek={(time) => {
              setCurrentTime(time);
              if (videoRef.current) {
                videoRef.current.currentTime = time;
                saveVideoPosition(video.id, time, videoRef.current.duration || video.duration || 0);
              }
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
  folderName: string;
  index: number;
  active: boolean;
  poster?: string;
  initialSrc?: string;
  initialTime?: number;
  showVisibilityBadges?: boolean;
  hasPrevious: boolean;
  hasNext: boolean;
  onCacheUrl: (videoId: string, url: string) => void;
  onQualifiedPlay: (videoId: string) => void;
  onCollapse: () => void;
  onPrevious: () => void;
  onNext: () => void;
};

function FullscreenVideoSlide({
  video,
  folderName,
  index,
  active,
  poster,
  initialSrc,
  initialTime = 0,
  showVisibilityBadges = false,
  hasPrevious,
  hasNext,
  onCacheUrl,
  onQualifiedPlay,
  onCollapse,
  onPrevious,
  onNext,
}: FullscreenSlideProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);
  const pinchStart = useRef<number | null>(null);
  const pinchTriggered = useRef(false);
  const appliedInitialTime = useRef(false);
  const lastPointerTypeRef = useRef<string>("touch");
  const lastWakeMoveRef = useRef(0);
  const suppressNextClickRef = useRef(false);
  const playTimerRef = useRef<number | null>(null);
  const playQualifiedRef = useRef(false);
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
  const [mediaRatio, setMediaRatio] = useState<string>(DEFAULT_VERTICAL_RATIO);

  const autoHideEligible = active && playing && !detailsOpen && !isScrubbing && Boolean(src) && !error;
  const chromeHidden = autoHideEligible && !controlsVisible;

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    setInteractionTick((tick) => tick + 1);
  }, []);

  function startQualifiedPlayTimer() {
    if (playQualifiedRef.current) return;
    if (playTimerRef.current !== null) window.clearTimeout(playTimerRef.current);
    playTimerRef.current = window.setTimeout(() => {
      playTimerRef.current = null;
      playQualifiedRef.current = true;
      onQualifiedPlay(video.id);
    }, 3000);
  }

  function stopQualifiedPlayTimer() {
    if (playTimerRef.current !== null) window.clearTimeout(playTimerRef.current);
    playTimerRef.current = null;
  }

  useEffect(() => {
    let cancelled = false;
    if (!active || src) return;

    async function load() {
      try {
        const url = await fetchPlaybackUrl(video.id);
        if (!cancelled) {
          onCacheUrl(video.id, url);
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
  }, [active, onCacheUrl, src, video.id]);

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
    if (!active) return;
    const saveBeforeLeaving = () => {
      const element = videoRef.current;
      if (element) {
        saveVideoPosition(video.id, element.currentTime, element.duration || video.duration || 0);
      }
    };
    window.addEventListener("pagehide", saveBeforeLeaving);
    window.addEventListener("beforeunload", saveBeforeLeaving);
    const saveWhenHidden = () => {
      if (document.visibilityState === "hidden") saveBeforeLeaving();
    };
    document.addEventListener("visibilitychange", saveWhenHidden);
    return () => {
      window.removeEventListener("pagehide", saveBeforeLeaving);
      window.removeEventListener("beforeunload", saveBeforeLeaving);
      document.removeEventListener("visibilitychange", saveWhenHidden);
    };
  }, [active, video.id, video.duration]);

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
    if (!target.closest("video, .story-poster, .story-shade, .story-fullscreen-media")) return;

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
  const subtitle = [folderName, video.category ?? "Video"].filter(Boolean).join(" · ");
  const monogram = (video.category || video.title || "V").trim().charAt(0).toUpperCase();

  return (
    <article
      className="story-fullscreen-slide"
      data-story-index={index}
      data-chrome-hidden={chromeHidden ? "true" : "false"}
      style={{ "--media-ratio": mediaRatio } as React.CSSProperties}
      onClick={onSurfaceClick}
      onPointerMove={onPointerMove}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      <div className="story-fullscreen-media">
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
              if (element) {
                const detected = toAspectRatioString(element.videoWidth, element.videoHeight);
                if (detected) setMediaRatio(detected);
                if (!appliedInitialTime.current && initialTime > 0 && initialTime < mediaDuration) {
                  appliedInitialTime.current = true;
                  element.currentTime = initialTime;
                } else if (!appliedInitialTime.current && initialTime === 0) {
                  appliedInitialTime.current = true;
                  const savedPosition = readVideoPosition(video.id);
                  if (savedPosition > 0 && savedPosition < mediaDuration * 0.95) {
                    element.currentTime = savedPosition;
                    setCurrentTime(savedPosition);
                  }
                }
              }
            }}
            onTimeUpdate={() => {
              const element = videoRef.current;
              const seconds = element?.currentTime ?? 0;
              setCurrentTime(seconds);
              if (active && element) saveVideoPosition(video.id, seconds, element.duration || video.duration || 0);
            }}
            onEnded={() => removeVideoPosition(video.id)}
            onPlay={() => {
              setPlaying(true);
              revealControls();
              startQualifiedPlayTimer();
            }}
            onPause={() => {
              setPlaying(false);
              setControlsVisible(true);
              stopQualifiedPlayTimer();
              const element = videoRef.current;
              if (active && element) {
                saveVideoPosition(video.id, element.currentTime, element.duration || video.duration || 0);
              }
            }}
            onError={() => {
              if (active) setError("Video playback failed. Check the Storage bucket and video file.");
            }}
          />
        )}
        {(!src || (!playing && currentTime <= 0.1)) && poster && (
          <img
            className="story-poster"
            src={poster}
            alt=""
            onLoad={(event) => {
              const detected = toAspectRatioString(
                event.currentTarget.naturalWidth,
                event.currentTarget.naturalHeight,
              );
              if (detected) setMediaRatio(detected);
            }}
          />
        )}
      </div>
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
              {showVisibilityBadges && video.visibility !== "public" ? " · Privat" : ""}
            </span>
          </div>
        </div>
        <button
          type="button"
          className="story-collapse"
          onClick={onCollapse}
          aria-label="Kecilkan video"
        >
          <ChevronDown size={22} />
        </button>
      </div>

      {active && !playing && !error && src && (
        <button
          type="button"
          className="story-play"
          onClick={() => void togglePlayback()}
          aria-label="Putar video"
        >
          <Play size={22} fill="currentColor" />
          <span>Putar video</span>
        </button>
      )}
      {active && !src && !error && (
        <div className="story-loading is-fullscreen">
          <span className="loading-dot" />
          <span>Memuat…</span>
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
        <p className="eyebrow">
          {subtitle}{totalTime ? ` · ${formatTime(totalTime)}` : ""}
          {showVisibilityBadges && (
            <>
              {" "}
              <VideoVisibilityBadge visibility={video.visibility} />
            </>
          )}
        </p>
        <h2 title={video.title}>{video.title}</h2>
        {video.description ? <p>{video.description}</p> : <p>Video ini belum memiliki deskripsi.</p>}
      </div>

      <WaveformControls
        video={video}
        currentTime={currentTime}
        totalTime={totalTime}
        playing={playing}
        loading={false}
        muted={muted}
        detailsOpen={detailsOpen}
        fullscreen
        hasPrevious={hasPrevious}
        hasNext={hasNext}
        onSeek={(time) => {
          setCurrentTime(time);
          if (videoRef.current) {
            videoRef.current.currentTime = time;
            saveVideoPosition(video.id, time, videoRef.current.duration || video.duration || 0);
          }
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
  showVisibilityBadges?: boolean;
  getCachedUrl: (videoId: string) => string | undefined;
  onCacheUrl: (videoId: string, url: string) => void;
  onQualifiedPlay: (videoId: string) => void;
  onActiveIndexChange: (index: number) => void;
  onCollapse: () => void;
};

function FullscreenVideoFeed({
  folderName,
  videos,
  initialIndex,
  initialTime,
  activeIndex,
  showVisibilityBadges = false,
  getCachedUrl,
  onCacheUrl,
  onQualifiedPlay,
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
      aria-label={`Video layar penuh ${folderName}`}
    >
      {videos.map((video, index) => {
        const poster = resolvePosterUrl(video.id, video.thumbnail_path, supabase);
        return (
          <div
            className="story-fullscreen-slot"
            key={video.id}
            ref={(element) => { slideRefs.current[index] = element; }}
            data-story-index={index}
          >
            <FullscreenVideoSlide
              video={video}
              folderName={folderName}
              index={index}
              active={activeIndex === index}
              poster={poster}
              initialSrc={getCachedUrl(video.id)}
              initialTime={index === initialIndex ? initialTime : 0}
              showVisibilityBadges={showVisibilityBadges}
              hasPrevious={index > 0}
              hasNext={index < videos.length - 1}
              onCacheUrl={onCacheUrl}
              onQualifiedPlay={onQualifiedPlay}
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
  backHref = "/",
  backLabel = "Semua folder",
  routePath,
  folderIsPublished,
  showVisibilityBadges = false,
  initialVideoId = null,
}: {
  folderId: string;
  folderName: string;
  folderDescription: string | null;
  videos: FolderVideo[];
  backHref?: string;
  backLabel?: string;
  routePath?: string;
  folderIsPublished?: boolean;
  showVisibilityBadges?: boolean;
  initialVideoId?: string | null;
}) {
  const supabase = useMemo(() => createBrowserClient(), []);
  const pathname = usePathname();
  const resolvedInitialIndex = useMemo(() => {
    if (!initialVideoId) return 0;
    const foundIndex = videos.findIndex((video) => video.id === initialVideoId);
    return foundIndex >= 0 ? foundIndex : 0;
  }, [initialVideoId, videos]);
  const [urlCache, setUrlCache] = useState<Record<string, string>>({});
  const [viewCounts, setViewCounts] = useState<Record<string, number>>({});
  const trackedRef = useRef<Set<string>>(new Set());
  const [activeIndex, setActiveIndex] = useState(resolvedInitialIndex);
  const [prevInitialVideoId, setPrevInitialVideoId] = useState<string | null>(initialVideoId);
  if (initialVideoId !== prevInitialVideoId) {
    setPrevInitialVideoId(initialVideoId);
    setActiveIndex(resolvedInitialIndex);
  }
  const [expanded, setExpanded] = useState(false);
  const [expandInitial, setExpandInitial] = useState<{ index: number; time: number }>({ index: 0, time: 0 });
  const feedIsCurrent = pathname === (routePath ?? `/folder/${folderId}`);
  const privateCount = showVisibilityBadges
    ? videos.filter((video) => video.visibility !== "public").length
    : 0;
  const clampedActiveIndex = Math.min(Math.max(activeIndex, 0), Math.max(videos.length - 1, 0));
  const peekCount = Math.min(3, Math.max(0, videos.length - 1 - clampedActiveIndex));
  const totalFolderViews = videos.reduce((sum, video) => {
    const count = viewCounts[video.id] ?? Number(video.view_count ?? 0);
    return sum + count;
  }, 0);

  const recordQualifiedView = useCallback((videoId: string) => {
    if (!feedIsCurrent || showVisibilityBadges) return;
    if (trackedRef.current.has(videoId)) return;
    trackedRef.current.add(videoId);

    void (async () => {
      try {
        const localKey = `videoku_viewed_v1_${videoId}`;
        if (window.localStorage.getItem(localKey) === "1") return;
        const viewerKey = await getStableViewerKey();
        const response = await fetch("/api/videos/view", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ videoId, viewerKey }),
        });
        const payload = response.ok
          ? await response.json() as { tracked?: boolean; viewCount?: number }
          : null;
        if (payload?.tracked && typeof payload.viewCount === "number") {
          setViewCounts((current) => ({ ...current, [videoId]: payload.viewCount! }));
          try {
            window.localStorage.setItem(localKey, "1");
          } catch {
            // The database unique index remains authoritative.
          }
        }
      } catch {
        // View tracking is non-critical and must never disrupt playback.
      }
    })();
  }, [feedIsCurrent, showVisibilityBadges]);

  const getCachedUrl = useCallback((videoId: string) => urlCache[videoId], [urlCache]);
  const cacheUrl = useCallback((videoId: string, url: string) => {
    setUrlCache((current) => (current[videoId] === url ? current : { ...current, [videoId]: url }));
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
      <aside className="feed-info-panel">
        <Link href={backHref} className="feed-back-link"><ArrowLeft size={16} /> {backLabel}</Link>
        <div className="feed-header-row">
          <div className="feed-total-badge" aria-label={`${videos.length} video dalam folder ini`}>
            <strong>{videos.length}</strong>
            <span>{videos.length === 1 ? "Video\nTersimpan" : "Video\nTersimpan"}</span>
          </div>
          <div className="feed-header-copy">
            <p className="eyebrow">
              {showVisibilityBadges ? "Mode Admin · Sedang ditonton" : "Sedang ditonton"}
              {folderIsPublished === false && (
                <span className="story-folder-draft-pill">
                  <EyeOff size={10} aria-hidden="true" />
                  Draf
                </span>
              )}
            </p>
            <h1>{folderName}</h1>
            {folderDescription && <p className="page-lead">{folderDescription}</p>}
            <p className="feed-views-summary" title={formatExactViewCount(totalFolderViews)}>
              <Eye size={13} aria-hidden="true" />
              {formatExactViewCount(totalFolderViews)}
            </p>
            {privateCount > 0 && (
              <p className="feed-private-note">
                <Lock size={11} aria-hidden="true" />
                {privateCount} privat {"·"} hanya terlihat admin
              </p>
            )}
          </div>
        </div>
        {/* <div className="feed-header-meta">
          <p className="feed-views-summary" title={formatExactViewCount(totalFolderViews)}>
            <Eye size={13} aria-hidden="true" />
            {formatExactViewCount(totalFolderViews)}
          </p>
          {privateCount > 0 && (
            <p className="feed-private-note">
              <Lock size={11} aria-hidden="true" />
              {privateCount} privat Â· hanya terlihat admin
            </p>
          )}
        </div> */}
      </aside>

      <div
        className="story-deck-stage"
        data-peek-count={peekCount}
        aria-label={`Tumpukan video folder ${folderName}`}
      >
        {peekCount === 0 && clampedActiveIndex > 0 && !expanded && (
          <button
            type="button"
            className="story-restart-chip"
            onClick={() => navigateTo(0)}
          >
            <RotateCcw size={13} />
            <span>Kembali ke video pertama</span>
          </button>
        )}

        <div className="story-deck-stack">
          {videos.map((video, index) => {
            const poster = resolvePosterUrl(video.id, video.thumbnail_path, supabase);
            const stackOffset = index - clampedActiveIndex;
            const active = feedIsCurrent && !expanded && stackOffset === 0;
            return (
              <DeckVideoCard
                key={`${video.id}-${feedIsCurrent}`}
                video={video}
                folderName={folderName}
                index={index}
                total={videos.length}
                stackOffset={stackOffset}
                active={active}
                poster={poster}
                initialSrc={getCachedUrl(video.id)}
                displayViewCount={viewCounts[video.id] ?? Number(video.view_count ?? 0)}
                showVisibilityBadges={showVisibilityBadges}
                onCacheUrl={cacheUrl}
                onQualifiedPlay={recordQualifiedView}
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
          showVisibilityBadges={showVisibilityBadges}
          getCachedUrl={getCachedUrl}
          onCacheUrl={cacheUrl}
          onQualifiedPlay={recordQualifiedView}
          onActiveIndexChange={setActiveIndex}
          onCollapse={collapseCard}
        />
      )}
    </section>
  );
}
