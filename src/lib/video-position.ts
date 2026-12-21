type StoredVideoPosition = {
  videoId: string;
  seconds: number;
  updatedAt: number;
};

function storageKey(videoId: string) {
  return `videoku_position_v1_${videoId}`;
}

export function readVideoPosition(videoId: string): number {
  try {
    const raw = window.localStorage.getItem(storageKey(videoId));
    if (!raw) return 0;
    const value = JSON.parse(raw) as StoredVideoPosition;
    return Number.isFinite(value.seconds) && value.seconds >= 5 ? value.seconds : 0;
  } catch {
    return 0;
  }
}

export function saveVideoPosition(videoId: string, seconds: number, duration: number): void {
  if (!Number.isFinite(seconds) || !Number.isFinite(duration)) return;
  if (seconds < 5 || seconds >= duration * 0.95) {
    removeVideoPosition(videoId);
    return;
  }
  try {
    const value: StoredVideoPosition = {
      videoId,
      seconds,
      updatedAt: Date.now(),
    };
    window.localStorage.setItem(storageKey(videoId), JSON.stringify(value));
  } catch {}
}

export function removeVideoPosition(videoId: string): void {
  try {
    window.localStorage.removeItem(storageKey(videoId));
  } catch {}
}
