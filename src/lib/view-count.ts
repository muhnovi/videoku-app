export function formatViewCount(count: number | null | undefined): string {
  const safe = typeof count === "number" && Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0;
  if (safe >= 1_000_000) {
    const val = (safe / 1_000_000).toFixed(safe >= 10_000_000 ? 0 : 1).replace(/\.0$/, "");
    return `${val}M`;
  }
  if (safe >= 1_000) {
    const val = (safe / 1_000).toFixed(safe >= 10_000 ? 0 : 1).replace(/\.0$/, "");
    return `${val}K`;
  }
  return String(safe);
}

export function formatExactViewCount(count: number | null | undefined): string {
  const safe = typeof count === "number" && Number.isFinite(count) && count >= 0 ? Math.floor(count) : 0;
  return `${safe.toLocaleString("id-ID")} tayangan`;
}

export function isMissingViewCountColumn(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  if (error.code === "42703") return true;
  return Boolean(error.message && /view_count/i.test(error.message));
}

export function isMissingIncrementViewRpc(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  if (error.code === "42883" || error.code === "PGRST202") return true;
  return Boolean(error.message && /increment_video_view/i.test(error.message));
}

export function isMissingRecordViewRpc(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  if (error.code === "42883" || error.code === "PGRST202") return true;
  return Boolean(error.message && /record_video_view/i.test(error.message));
}
