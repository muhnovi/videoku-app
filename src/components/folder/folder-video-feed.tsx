"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeft, ChevronDown, ChevronUp, Info, Maximize2, Minimize2, Pause, Play, Volume2, VolumeX, X } from "lucide-react";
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

type VideoCardProps = {
  video: FolderVideo;
  index: number;
  total: number;
  active: boolean;
  poster?: string;
  onPrevious: () => void;
  onNext: () => void;
  hasPrevious: boolean;
  hasNext: boolean;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
};

function VideoCard({ video, index, total, active, poster, onPrevious, onNext, hasPrevious, hasNext, expanded, onExpandedChange }: VideoCardProps) {
  const supabase = useMemo(() => createBrowserClient(), []);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState("");
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const pointerStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const usesR2 = video.storage_path.startsWith("r2:");
    if (!active || src || (!usesR2 && !supabase)) return;

    async function loadSource() {
      try {
        if (usesR2) {
          const response = await fetch("/api/videos/playback-url", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ storagePath: video.storage_path }),
          });
          const result = await response.json() as { url?: string; error?: string };
          if (!response.ok || !result.url) {
            throw new Error(result.error ?? "Could not create a Cloudflare R2 playback URL.");
          }
          if (!cancelled) setSrc(result.url);
          return;
        }

        if (!supabase) return;
        const { data, error: signedUrlError } = await supabase.storage
          .from("videos")
          .createSignedUrl(video.storage_path, 3600);
        if (cancelled) return;
        if (signedUrlError || !data?.signedUrl) {
          throw new Error(signedUrlError?.message ?? "The video could not be loaded.");
        }
        setSrc(data.signedUrl);
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "The video could not be loaded.");
        }
      }
    }

    void loadSource();
    return () => { cancelled = true; };
  }, [active, src, supabase, video.storage_path]);

  useEffect(() => {
    const element = videoRef.current;
    if (!element || !active || !src) return;
    void element.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    return () => {
      element.pause();
      element.currentTime = 0;
    };
  }, [active, src]);

  useEffect(() => {
    if (!expanded || !active) return;
    document.body.classList.add("video-expanded");
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onExpandedChange(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.classList.remove("video-expanded");
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [active, expanded, onExpandedChange]);

  async function togglePlayback() {
    const element = videoRef.current;
    if (!element) return;
    if (element.paused) {
      try {
        await element.play();
        setPlaying(true);
      } catch {
        setError("Playback could not start. Use the video controls to try again.");
      }
    } else {
      element.pause();
      setPlaying(false);
    }
  }

  function onPointerDown(event: React.PointerEvent<HTMLElement>) {
    if ((event.target as HTMLElement).closest("button, a, input, .story-details")) return;
    pointerStart.current = { x: event.clientX, y: event.clientY };
  }

  function onPointerEnd(event: React.PointerEvent<HTMLElement>) {
    const start = pointerStart.current;
    pointerStart.current = null;
    if (!start) return;
    const horizontalDistance = event.clientX - start.x;
    if (Math.abs(horizontalDistance) >= 60) setDetailsOpen(horizontalDistance > 0);
  }

  function onCardClick(event: React.MouseEvent<HTMLElement>) {
    const target = event.target as HTMLElement;
    if (target.closest("button, a, input, .story-details")) return;
    if (target.closest("video, .story-poster, .story-shade")) onExpandedChange(true);
  }

  const totalTime = duration || video.duration || 0;
  const progress = totalTime ? Math.min(100, (currentTime / totalTime) * 100) : 0;

  return (
    <article
      className={`story-card${active ? " active" : ""}${expanded && active ? " is-expanded" : ""}`}
      data-story-index={index}
      onClick={onCardClick}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
    >
      {active && src && (
        <video
          ref={videoRef}
          className="story-video"
          src={src}
          poster={poster}
          muted={muted}
          playsInline
          preload="none"
          loop
          onLoadedMetadata={() => {
            const element = videoRef.current;
            const mediaDuration = element?.duration ?? 0;
            setDuration(mediaDuration);
            if (!poster && element?.paused && mediaDuration > 0) {
              element.currentTime = Math.max(0, Math.min(1, mediaDuration - 0.1));
            }
          }}
          onTimeUpdate={() => setCurrentTime(videoRef.current?.currentTime ?? 0)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => setError("Video playback failed. Check the Storage bucket and video file.") }
        />
      )}
      {(!active || !src) && poster && <img className="story-poster" src={poster} alt="" />}
      <div className="story-shade" />

      <div className="story-topbar">
        <Link href="/" className="story-back" aria-label="Back to folders"><ArrowLeft size={17} /></Link>
        <span className="story-count">Video ke-{index + 1} / {total}</span>
      </div>


      {active && !playing && !error && (
        <button type="button" className="story-play" onClick={() => { onExpandedChange(true); void togglePlayback(); }} aria-label="Play video with sound and expand">
          <Play size={24} fill="currentColor" />
          <span>Play with sound</span>
        </button>
      )}
      {active && !src && !error && <div className="story-loading"><span className="loading-dot" />Loading video…</div>}
      {error && <div className="story-error" role="alert">{error}</div>}

      <div id={`video-details-${video.id}`} className={`story-details${detailsOpen ? " is-open" : ""}`} aria-hidden={!detailsOpen}>
        <p className="eyebrow">{video.category ?? "Video"}{video.duration ? ` · ${formatTime(video.duration)}` : ""}</p>
        <h2 title={video.title}>{video.title}</h2>
        {video.description && <p>{video.description}</p>}
      </div>

      <div className="story-player-controls">
        <div className="story-timeline">
          <span className="story-time">{formatTime(currentTime)}</span>
          <input
            type="range"
            min={0}
            max={totalTime || 1}
            step={0.1}
            value={Math.min(currentTime, totalTime || 1)}
            style={{ "--progress": `${progress}%` } as React.CSSProperties}
            aria-label="Video progress"
            onChange={(event) => {
              const time = Number(event.target.value);
              setCurrentTime(time);
              if (videoRef.current) videoRef.current.currentTime = time;
            }}
          />
          <span className="story-time">{formatTime(totalTime)}</span>
        </div>
        <div className="story-actions">
          <button type="button" className="story-pill-main" onClick={() => void togglePlayback()} aria-label={playing ? "Pause video" : "Play video"}>
            {playing ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
            <span>{playing ? "Pause" : "Play"}</span>
          </button>
          <div className="story-side-controls">
            <button type="button" onClick={onPrevious} disabled={!hasPrevious} aria-label="Previous video"><ChevronUp size={21} /></button>
            <button type="button" onClick={onNext} disabled={!hasNext} aria-label="Next video"><ChevronDown size={21} /></button>
            <button type="button" onClick={() => setMuted((value) => !value)} aria-label={muted ? "Unmute video" : "Mute video"}>
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <button type="button" onClick={() => onExpandedChange(!expanded)} aria-expanded={expanded} aria-label={expanded ? "Minimize video" : "Expand video"}>
              {expanded ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            </button>
            <button type="button" onClick={() => setDetailsOpen((value) => !value)} aria-expanded={detailsOpen} aria-controls={`video-details-${video.id}`} aria-label={detailsOpen ? "Hide video details" : "Show video details"}>
              {detailsOpen ? <X size={18} /> : <Info size={18} />}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

function formatTime(value: number) {
  if (!Number.isFinite(value) || value < 0) return "0:00";
  const seconds = Math.floor(value);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export function FolderVideoFeed({ folderId, folderName, folderDescription, videos }: { folderId: string; folderName: string; folderDescription: string | null; videos: FolderVideo[] }) {
  const supabase = useMemo(() => createBrowserClient(), []);
  const pathname = usePathname();
  const scrollRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const feedIsCurrent = pathname === `/folder/${folderId}`;

  useEffect(() => {
    const scrollRoot = scrollRef.current;
    if (!scrollRoot) return;
    const cards = scrollRoot.querySelectorAll<HTMLElement>(".story-slot");
    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) setActiveIndex(Number((visible.target as HTMLElement).dataset.storyIndex));
    }, { threshold: [0.35, 0.55, 0.75] });
    cards.forEach((card) => observer.observe(card));
    return () => {
      observer.disconnect();
    };
  }, [pathname, videos.length]);

  function navigateTo(index: number) {
    setActiveIndex(index);
    cardRefs.current[index]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <section className="video-feed-page">
      <aside className="feed-info-panel">
        <Link href="/" className="feed-back-link"><ArrowLeft size={17} /> All folders</Link>
        <p className="eyebrow">Now watching</p>
        <h1>{folderName}</h1>
        <p className="page-lead">{folderDescription || "A collection of videos. Scroll down to watch the next one."}</p>
        <div className="feed-progress"><span>{String(activeIndex + 1).padStart(2, "0")}</span><i /><span>{String(videos.length).padStart(2, "0")}</span></div>
      </aside>
      <div className="story-scroll" ref={scrollRef} aria-label={`${folderName} videos`}>
        {videos.map((video, index) => {
          const poster = video.thumbnail_path
            ? /^https?:\/\//i.test(video.thumbnail_path)
              ? video.thumbnail_path
              : supabase?.storage.from("thumbnails").getPublicUrl(video.thumbnail_path).data.publicUrl
            : undefined;
          const active = feedIsCurrent && activeIndex === index;
          return (
            <div
              className={`story-slot${active ? " active" : ""}`}
              key={video.id}
              ref={(element) => { cardRefs.current[index] = element; }}
              data-story-index={index}
            >
              <VideoCard
                key={`${video.id}-${feedIsCurrent}`}
                video={video}
                index={index}
                total={videos.length}
                active={active}
                poster={poster}
                hasPrevious={index > 0}
                hasNext={index < videos.length - 1}
                expanded={expanded && active}
                onExpandedChange={setExpanded}
                onPrevious={() => navigateTo(index - 1)}
                onNext={() => navigateTo(index + 1)}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}