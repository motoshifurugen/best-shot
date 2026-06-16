// Helpers for building image URLs from an image id ("<folder>/<file>").
// Each path segment is encoded so Japanese names and special chars work.

/** Encode each "/"-separated segment of a raw path. */
function encodePath(raw: string): string {
  return raw.split("/").map(encodeURIComponent).join("/");
}

/** Thumbnail URL from a raw "/thumbs/..." path stored in the manifest. */
export function thumbUrl(rawThumbPath: string): string {
  // rawThumbPath looks like "/thumbs/<folder>/<file>.webp".
  return "/" + encodePath(rawThumbPath.replace(/^\//, ""));
}

/** Original-quality URL from an image id ("<folder>/<file>"). */
export function originalUrl(id: string): string {
  return "/api/original/" + encodePath(id);
}
