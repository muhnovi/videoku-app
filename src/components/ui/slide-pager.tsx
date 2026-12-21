"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

type SlidePagerProps = {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  itemLabel: string;
  onPageChange: (page: number, direction: "next" | "prev") => void;
};

export function SlidePager({
  currentPage,
  totalItems,
  pageSize,
  itemLabel,
  onPageChange,
}: SlidePagerProps) {
  const totalPages = Math.ceil(totalItems / pageSize);
  if (totalPages <= 1) return null;

  const safePage = Math.min(Math.max(currentPage, 1), totalPages);
  const startItem = (safePage - 1) * pageSize + 1;
  const endItem = Math.min(safePage * pageSize, totalItems);
  const hasPrev = safePage > 1;
  const hasNext = safePage < totalPages;

  function goTo(target: number) {
    const clamped = Math.min(Math.max(target, 1), totalPages);
    if (clamped === safePage) return;
    onPageChange(clamped, clamped > safePage ? "next" : "prev");
  }

  return (
    <nav className="slide-pager" aria-label={`Navigasi slide ${itemLabel}`}>
      <p className="slide-pager-meta">
        Menampilkan <strong>{startItem}–{endItem}</strong> dari <strong>{totalItems}</strong> {itemLabel}
      </p>

      <div className="slide-pager-controls">
        <button
          type="button"
          className="slide-pager-btn"
          onClick={() => goTo(safePage - 1)}
          disabled={!hasPrev}
          aria-label={`Slide ${itemLabel} sebelumnya`}
        >
          <ChevronLeft size={16} aria-hidden="true" />
          <span>Prev</span>
        </button>

        {totalPages <= 7 ? (
          <div className="slide-pager-dots" role="tablist" aria-label={`Pilih slide ${itemLabel}`}>
            {Array.from({ length: totalPages }, (_, index) => {
              const page = index + 1;
              const isActive = page === safePage;
              return (
                <button
                  key={page}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  aria-label={`Slide ${page} dari ${totalPages}`}
                  className={`slide-pager-dot${isActive ? " is-active" : ""}`}
                  onClick={() => goTo(page)}
                >
                  {page}
                </button>
              );
            })}
          </div>
        ) : (
          <span className="slide-pager-count" aria-live="polite">
            Slide {safePage} / {totalPages}
          </span>
        )}

        <button
          type="button"
          className="slide-pager-btn"
          onClick={() => goTo(safePage + 1)}
          disabled={!hasNext}
          aria-label={`Slide ${itemLabel} berikutnya`}
        >
          <span>Berikutnya</span>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
