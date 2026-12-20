export type SortableFolderVideo = {
  id: string;
  title: string;
  created_at: string | null;
};

function extractPartNumber(title: string): number | null {
  const explicitMatch = title.match(/\b(?:bagian|part|episode|eps|ep|bab|sesi|chapter|ch)\s*[-:.#]?\s*(\d+)\b/i);
  if (explicitMatch) return Number(explicitMatch[1]);
  const hashMatch = title.match(/(?:^|\s)#(\d+)\b/);
  if (hashMatch) return Number(hashMatch[1]);
  const leadingMatch = title.match(/^\s*(\d{1,3})\s*[.):\-–—]\s+/);
  if (leadingMatch) return Number(leadingMatch[1]);
  return null;
}

export function sortFolderVideos<T extends SortableFolderVideo>(videos: T[]): T[] {
  return [...videos].sort((a, b) => {
    const partA = extractPartNumber(a.title);
    const partB = extractPartNumber(b.title);
    if (partA !== null && partB !== null && partA !== partB) {
      return partA - partB;
    }
    if (partA !== null && partB === null) return -1;
    if (partA === null && partB !== null) return 1;
    const timeA = a.created_at ? Date.parse(a.created_at) : 0;
    const timeB = b.created_at ? Date.parse(b.created_at) : 0;
    if (timeA !== timeB) return timeA - timeB;
    return a.id.localeCompare(b.id);
  });
}
