export type FolderCompletionStatus = "ongoing" | "complete";

export function normalizeCompletionStatus(value: unknown): FolderCompletionStatus {
  return value === "complete" ? "complete" : "ongoing";
}

export function getCompletionStatusLabel(status: FolderCompletionStatus): string {
  return status === "complete" ? "Complete" : "Ongoing";
}

export function isMissingCompletionStatusColumn(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  if (error.code === "42703") return true;
  return Boolean(error.message && /completion_status/i.test(error.message));
}
