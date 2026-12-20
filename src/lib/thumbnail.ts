export const MAX_THUMBNAIL_SIZE = 5 * 1024 * 1024;
export const THUMBNAIL_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const THUMBNAIL_EXTENSION_PATTERN = /\.(jpe?g|png|webp)$/i;
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ThumbnailImageType = (typeof THUMBNAIL_IMAGE_TYPES)[number];

export function isAllowedThumbnailType(value: string): value is ThumbnailImageType {
  return (THUMBNAIL_IMAGE_TYPES as readonly string[]).includes(value);
}

export function getThumbnailExtension(contentType: ThumbnailImageType): string {
  switch (contentType) {
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/jpeg":
    default:
      return "jpg";
  }
}

export function matchesThumbnailExtension(fileName: string, contentType: ThumbnailImageType): boolean {
  if (contentType === "image/jpeg") return /\.jpe?g$/i.test(fileName);
  if (contentType === "image/png") return /\.png$/i.test(fileName);
  if (contentType === "image/webp") return /\.webp$/i.test(fileName);
  return false;
}

export function validateThumbnailFile(file: File): string | null {
  if (!isAllowedThumbnailType(file.type)) {
    return "Thumbnail harus berformat JPG, PNG, atau WebP.";
  }
  if (!THUMBNAIL_EXTENSION_PATTERN.test(file.name)) {
    return "Ekstensi file thumbnail harus .jpg, .jpeg, .png, atau .webp.";
  }
  if (!matchesThumbnailExtension(file.name, file.type)) {
    return "Ekstensi file thumbnail tidak cocok dengan tipe gambar yang dipilih.";
  }
  if (file.size < 1 || file.size > MAX_THUMBNAIL_SIZE) {
    return "Ukuran thumbnail maksimal 5 MB.";
  }
  return null;
}

export function detectImageMimeFromBytes(bytes: Uint8Array): ThumbnailImageType | null {
  // JPEG: FF D8 FF
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export function resolveVideoThumbnailUrl(
  videoId: string,
  thumbnailPath: string | null,
  getSupabasePublicUrl?: (path: string) => string | undefined,
): string | undefined {
  if (!thumbnailPath) return undefined;
  if (thumbnailPath.startsWith("r2:")) {
    const key = thumbnailPath.slice(3);
    const version = key.split("/").pop() ?? "1";
    return `/api/videos/thumbnail?videoId=${encodeURIComponent(videoId)}&v=${encodeURIComponent(version)}`;
  }
  if (/^https?:\/\//i.test(thumbnailPath)) {
    return thumbnailPath;
  }
  return getSupabasePublicUrl?.(thumbnailPath);
}
