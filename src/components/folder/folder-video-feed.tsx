"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, ChevronUp, Play, Volume2, VolumeX } from "lucide-react";
import { createBrowserClient } from "@/lib/supabase/client";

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
};

function VideoCard({ video, index, total, active, poster, onPrevious, onNext, hasPrevious, hasNext }: VideoCardProps) {
  const supabase = useMemo(() => createBrowserClient(), []);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState("");
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!active || src || !supabase) return;

    async function loadSource() {
      if (!supabase) return;
      const { data, error: signedUrlError } = await supabase.storage
        .from("videos")
        .createSignedUrl(video.storage_path, 3600);
      if (cancelled) return;
      if (signedUrlError || !data?.signedUrl) {
        setError(signedUrlError?.message ?? "The video could not be loaded.");
      } else {
        setSrc(data.signedUrl);
      }
    }

    void loadSource();
    return () => { cancelled = true; };
  }, [active, src, supabase, video.storage_path]);

  useEffect(() => {
    const element = videoRef.current;
    if (!element) return;
    if (!active || !src) {
      element.pause();
      setPlaying(false);
      return;
    }
    void element.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  }, [active, src]);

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

  return (
    <article className={`story-card${active ? " active" : ""}`} data-story-index={index}>
      {active && src && (
        <video
          ref={videoRef}
          className="story-video"
          src={src}
          poster={poster}
          muted={muted}
          playsInline
          controls
          preload="none"
          loop
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => setError("Video playback failed. Check the Storage bucket and video file.") }
        />
      )}
      {(!active || !src) && poster && <img className="story-poster" src={poster} alt="" />}
      <div className="story-shade" />

      <div className="story-topbar">
        <Link href="/" className="story-back"><ArrowLeft size={18} /><span>Folders</span></Link>
        <span className="story-count">{index + 1} / {total}</span>
      </div>

      <div className="story-side-controls">
        <button type="button" onClick={onPrevious} disabled={!hasPrevious} aria-label="Previous video"><ChevronUp size={21} /></button>
        <button type="button" onClick={onNext} disabled={!hasNext} aria-label="Next video"><ChevronDown size={21} /></button>
        <button type="button" onClick={() => setMuted((value) => !value)} aria-label={muted ? "Unmute video" : "Mute video"}>
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
      </div>

      {active && !playing && !error && (
        <button type="button" className="story-play" onClick={() => void togglePlayback()} aria-label="Play video">
          <Play size={24} fill="currentColor" />
        </button>
      )}
      {active && !src && !error && <div className="story-loading"><span className="loading-dot" />Loading video…</div>}
      {error && <div className="story-error" role="alert">{error}</div>}

      <div className="story-caption">
        <p className="eyebrow">{video.category ?? "Video"}{video.duration ? ` · ${Math.floor(video.duration / 60)}:${String(video.duration % 60).padStart(2, "0")}` : ""}</p>
        <h2>{video.title}</h2>
        {video.description && <p>{video.description}</p>}
      </div>
    </article>
  );
}

export function FolderVideoFeed({ folderName, folderDescription, videos }: { folderName: string; folderDescription: string | null; videos: FolderVideo[] }) {
  const supabase = useMemo(() => createBrowserClient(), []);
  const scrollRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const root = scrollRef.current;
    if (!root) return;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) setActiveIndex(Number((visible.target as HTMLElement).dataset.storyIndex));
    }, { root, threshold: [0.55, 0.75] });
    const cards = root.querySelectorAll<HTMLElement>(".story-slot");
    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [videos.length]);

  function navigateTo(index: number) {
    cardRefs.current[index]?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <section className="video-feed-page">
      <aside className="feed-info-panel">
        <Link href="/" className="feed-back-link"><ArrowLeft size={17} /> All folders</Link>
        <p className="eyebrow">Now watching</p>
        <h1>{folderName}</h1>
        <p className="page-lead">{folderDescription || "A vertical collection, one video at a time. Scroll or swipe to continue."}</p>
        <div className="feed-progress"><span>{String(activeIndex + 1).padStart(2, "0")}</span><i /><span>{String(videos.length).padStart(2, "0")}</span></div>
      </aside>
      <div className="story-scroll" ref={scrollRef} aria-label={`${folderName} videos`}>
        {videos.map((video, index) => {
          const poster = video.thumbnail_path
            ? /^https?:\/\//i.test(video.thumbnail_path)
              ? video.thumbnail_path
              : supabase?.storage.from("thumbnails").getPublicUrl(video.thumbnail_path).data.publicUrl
            : undefined;
          return (
            <div
              className="story-slot"
              key={video.id}
              ref={(element) => { cardRefs.current[index] = element; }}
              data-story-index={index}
            >
              <VideoCard
                video={video}
                index={index}
                total={videos.length}
                active={activeIndex === index}
                poster={poster}
                hasPrevious={index > 0}
                hasNext={index < videos.length - 1}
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
