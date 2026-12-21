"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { EyeOff, Lock, Search, X } from "lucide-react";
import type { VideoSearchResultItem } from "@/app/api/videos/search/route";

const DEBOUNCE_MS = 300;
const MIN_QUERY_LENGTH = 2;

function formatDuration(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return null;
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function HeaderSearch({ authRole }: { authRole: "admin" | "user" | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const desktopInputId = useId();
  const mobileInputId = useId();
  const listboxId = useId();

  const containerRef = useRef<HTMLDivElement>(null);
  const desktopInputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<VideoSearchResultItem[]>([]);
  const [total, setTotal] = useState(0);
  const [searchedQuery, setSearchedQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [desktopOpen, setDesktopOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const trimmedQuery = query.trim();

  const closeMobile = useCallback((restoreFocus = true) => {
    setMobileOpen(false);
    setActiveIndex(-1);
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        mobileTriggerRef.current?.focus();
      });
    }
  }, []);

  const clearSearch = useCallback((focusInput = true) => {
    abortRef.current?.abort();
    setQuery("");
    setResults([]);
    setTotal(0);
    setSearchedQuery("");
    setError("");
    setLoading(false);
    setActiveIndex(-1);
    if (focusInput) {
      if (mobileOpen) mobileInputRef.current?.focus();
      else desktopInputRef.current?.focus();
    }
  }, [mobileOpen]);

  useEffect(() => {
    abortRef.current?.abort();
    const frame = window.requestAnimationFrame(() => {
      setQuery("");
      setResults([]);
      setTotal(0);
      setSearchedQuery("");
      setError("");
      setLoading(false);
      setActiveIndex(-1);
      setDesktopOpen(false);
      setMobileOpen(false);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [pathname]);

  // Re-run search automatically if login role changes while a query is active.
  useEffect(() => {
    if (trimmedQuery.length < MIN_QUERY_LENGTH) {
      abortRef.current?.abort();
      return;
    }

    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;

    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");
      try {
        const response = await fetch(`/api/videos/search?q=${encodeURIComponent(trimmedQuery)}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        const payload = (await response.json()) as {
          results?: VideoSearchResultItem[];
          total?: number;
          error?: string;
        };
        if (controller.signal.aborted) return;
        if (!response.ok) {
          setResults([]);
          setTotal(0);
          setSearchedQuery(trimmedQuery);
          setError(payload.error ?? "Gagal memuat hasil pencarian.");
          return;
        }
        setResults(payload.results ?? []);
        setTotal(payload.total ?? 0);
        setSearchedQuery(trimmedQuery);
        setActiveIndex(-1);
      } catch (cause) {
        if (controller.signal.aborted) return;
        setResults([]);
        setTotal(0);
        setSearchedQuery(trimmedQuery);
        setError(cause instanceof Error ? cause.message : "Gagal memuat hasil pencarian.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [authRole, trimmedQuery]);

  // Focus mobile input when overlay opens.
  useEffect(() => {
    if (!mobileOpen) return;
    const frame = window.requestAnimationFrame(() => {
      mobileInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [mobileOpen]);

  // Click outside closes desktop dropdown.
  useEffect(() => {
    if (!desktopOpen) return;
    function onPointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setDesktopOpen(false);
        setActiveIndex(-1);
      }
    }
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [desktopOpen]);

  // Escape closes mobile overlay even if focus moved inside results.
  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMobile(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeMobile, mobileOpen]);

  function handleQueryChange(nextValue: string) {
    setQuery(nextValue);
    setActiveIndex(-1);
    if (nextValue.trim().length < MIN_QUERY_LENGTH) {
      abortRef.current?.abort();
      setResults([]);
      setTotal(0);
      setSearchedQuery("");
      setError("");
      setLoading(false);
    }
    if (!desktopOpen) setDesktopOpen(true);
  }

  function handleInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>, isMobile: boolean) {
    if (event.key === "Escape") {
      event.preventDefault();
      if (isMobile) {
        closeMobile(true);
      } else {
        setDesktopOpen(false);
        setActiveIndex(-1);
        desktopInputRef.current?.blur();
      }
      return;
    }

    if (event.key === "ArrowDown") {
      if (results.length === 0) return;
      event.preventDefault();
      if (!isMobile && !desktopOpen) setDesktopOpen(true);
      setActiveIndex((current) => (current + 1) % results.length);
      return;
    }

    if (event.key === "ArrowUp") {
      if (results.length === 0) return;
      event.preventDefault();
      setActiveIndex((current) => (current <= 0 ? results.length - 1 : current - 1));
      return;
    }

    if (event.key === "Enter" && activeIndex >= 0 && results[activeIndex]) {
      event.preventDefault();
      const target = results[activeIndex];
      clearSearch(false);
      setDesktopOpen(false);
      setMobileOpen(false);
      router.push(target.href);
    }
  }

  function renderPanelBody(isMobile: boolean) {
    if (trimmedQuery.length === 0) {
      return (
        <p className="header-search-status">
          Ketik minimal 2 karakter untuk mencari judul atau deskripsi video.
        </p>
      );
    }

    if (trimmedQuery.length < MIN_QUERY_LENGTH) {
      return (
        <p className="header-search-status">
          Ketik minimal 2 karakter untuk mulai mencari.
        </p>
      );
    }

    if (loading) {
      return (
        <p className="header-search-status" role="status">
          Mencari video…
        </p>
      );
    }

    if (error) {
      return (
        <p className="header-search-status is-error" role="alert">
          {error}
        </p>
      );
    }

    if (searchedQuery !== trimmedQuery) {
      return (
        <p className="header-search-status" role="status">
          Mencari video…
        </p>
      );
    }

    if (results.length === 0) {
      return (
        <div className="header-search-empty" role="status">
          <p>
            Tidak ada video yang cocok dengan <strong>&ldquo;{trimmedQuery}&rdquo;</strong>.
          </p>
          <button
            type="button"
            className="header-search-clear-link"
            onClick={() => clearSearch(true)}
          >
            Bersihkan pencarian
          </button>
        </div>
      );
    }

    return (
      <>
        <div className="header-search-meta" role="status">
          <span>
            {total} {total === 1 ? "video ditemukan" : "video ditemukan"}
          </span>
          {total > results.length && <span>Menampilkan {results.length} teratas</span>}
        </div>
        <ul
          id={isMobile ? `${listboxId}-mobile` : `${listboxId}-desktop`}
          className="header-search-list"
          role="listbox"
          aria-label="Hasil pencarian video"
        >
          {results.map((item, index) => {
            const durationText = formatDuration(item.duration);
            const isHighlighted = index === activeIndex;
            const optionId = `${listboxId}-${isMobile ? "m" : "d"}-option-${index}`;
            return (
              <li
                key={item.id}
                id={optionId}
                role="option"
                aria-selected={isHighlighted}
              >
                <Link
                  href={item.href}
                  className={`header-search-item${isHighlighted ? " is-active" : ""}`}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => {
                    clearSearch(false);
                    setDesktopOpen(false);
                    setMobileOpen(false);
                  }}
                >
                  <div className="header-search-thumb" aria-hidden="true">
                    {item.thumbnailUrl ? (
                      <img
                        src={item.thumbnailUrl}
                        alt=""
                        loading={index < 4 ? "eager" : "lazy"}
                        fetchPriority={index < 4 ? "high" : "auto"}
                      />
                    ) : (
                      <span>{item.title.trim().charAt(0).toUpperCase() || "V"}</span>
                    )}
                  </div>
                  <div className="header-search-copy">
                    <strong>{item.title}</strong>
                    <div className="header-search-sub">
                      <span>{item.folderName}</span>
                      {durationText && <span>· {durationText}</span>}
                      {item.visibility === "private" && (
                        <span className="status-pill private header-search-badge">
                          <Lock size={10} aria-hidden="true" />
                          Privat
                        </span>
                      )}
                      {!item.folderIsPublished && (
                        <span className="status-pill draft header-search-badge">
                          <EyeOff size={10} aria-hidden="true" />
                          Draf
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </>
    );
  }

  const showDesktopDropdown = desktopOpen && trimmedQuery.length > 0;

  return (
    <div className="header-search-root" ref={containerRef}>
      <div className="header-search-desktop">
        <label htmlFor={desktopInputId} className="sr-only">
          Cari video
        </label>
        <div className="header-search-field">
          <Search size={16} className="header-search-icon" aria-hidden="true" />
          <input
            ref={desktopInputRef}
            id={desktopInputId}
            type="search"
            role="combobox"
            className="header-search-input"
            placeholder="Cari video…"
            value={query}
            autoComplete="off"
            aria-label="Cari video"
            aria-autocomplete="list"
            aria-expanded={showDesktopDropdown}
            aria-controls={`${listboxId}-desktop`}
            aria-activedescendant={
              showDesktopDropdown && activeIndex >= 0 ? `${listboxId}-d-option-${activeIndex}` : undefined
            }
            onFocus={() => setDesktopOpen(true)}
            onChange={(event) => handleQueryChange(event.target.value)}
            onKeyDown={(event) => handleInputKeyDown(event, false)}
          />
          {query && (
            <button
              type="button"
              className="header-search-clear-btn"
              onClick={() => clearSearch(true)}
              aria-label="Bersihkan pencarian"
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </div>
        {showDesktopDropdown && (
          <div className="header-search-panel" id="header-search-panel">
            {renderPanelBody(false)}
          </div>
        )}
      </div>

      <button
        ref={mobileTriggerRef}
        type="button"
        className="header-search-trigger"
        aria-label="Cari video"
        aria-expanded={mobileOpen}
        aria-controls="header-search-mobile-panel"
        onClick={() => setMobileOpen(true)}
      >
        <Search size={18} aria-hidden="true" />
      </button>

      {mobileOpen && (
        <div
          className="header-search-mobile-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeMobile(true);
          }}
        >
          <div
            id="header-search-mobile-panel"
            className="header-search-mobile-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Pencarian video"
          >
            <div className="header-search-mobile-bar">
              <label htmlFor={mobileInputId} className="sr-only">
                Cari video
              </label>
              <div className="header-search-field is-mobile">
                <Search size={17} className="header-search-icon" aria-hidden="true" />
                <input
                  ref={mobileInputRef}
                  id={mobileInputId}
                  type="search"
                  role="combobox"
                  className="header-search-input"
                  placeholder="Cari judul atau deskripsi…"
                  value={query}
                  autoComplete="off"
                  aria-label="Cari video"
                  aria-autocomplete="list"
                  aria-expanded={trimmedQuery.length >= MIN_QUERY_LENGTH && results.length > 0}
                  aria-controls={`${listboxId}-mobile`}
                  aria-activedescendant={
                    activeIndex >= 0 ? `${listboxId}-m-option-${activeIndex}` : undefined
                  }
                  onChange={(event) => handleQueryChange(event.target.value)}
                  onKeyDown={(event) => handleInputKeyDown(event, true)}
                />
                {query && (
                  <button
                    type="button"
                    className="header-search-clear-btn"
                    onClick={() => clearSearch(true)}
                    aria-label="Bersihkan pencarian"
                  >
                    <X size={16} aria-hidden="true" />
                  </button>
                )}
              </div>
              <button
                type="button"
                className="header-search-close-btn"
                onClick={() => closeMobile(true)}
                aria-label="Tutup pencarian"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="header-search-mobile-results">{renderPanelBody(true)}</div>
          </div>
        </div>
      )}
    </div>
  );
}
