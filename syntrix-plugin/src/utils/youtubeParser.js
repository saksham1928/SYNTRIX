/**
 * Extracts an 11-character YouTube video ID from a URL or raw ID string.
 * Supports:
 *   - Raw ID: "dQw4w9WgXcQ"
 *   - Standard URL: "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
 *   - Short URL: "https://youtu.be/dQw4w9WgXcQ"
 *   - Embed URL: "https://www.youtube.com/embed/dQw4w9WgXcQ"
 */
export function extractYouTubeId(urlOrId) {
  if (!urlOrId || typeof urlOrId !== 'string') return '';
  const trimmed = urlOrId.trim();

  // If already an 11-character ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  // Regex matching standard YouTube patterns
  const match = trimmed.match(
    /(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/
  );

  return match ? match[1] : trimmed;
}

