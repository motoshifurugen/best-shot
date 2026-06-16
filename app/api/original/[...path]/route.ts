// Streams an original-quality image from data/originals/<...path>.
//
// Security: guards against path traversal. Any segment containing ".." is
// rejected, and the fully-resolved path must stay inside data/originals.

import { promises as fs } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";

// Read from the file system at request time (no static optimization).
export const dynamic = "force-dynamic";

const ORIGINALS_DIR = path.join(process.cwd(), "data", "originals");

/** Map a file extension to a content type. */
function contentTypeFor(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  if (ext === ".gif") return "image/gif";
  // Default for this app: JPEGs.
  return "image/jpeg";
}

export async function GET(
  _req: NextRequest,
  { params }: { params: { path: string[] } }
) {
  const segments = params.path ?? [];

  // Reject empty or any traversal attempt before touching the filesystem.
  if (segments.length === 0 || segments.some((s) => s.includes("..") || s.includes("\0"))) {
    return new Response("Bad request", { status: 400 });
  }

  // Decode each segment (URLs are encodeURIComponent'd on the client).
  const decoded = segments.map((s) => decodeURIComponent(s));
  if (decoded.some((s) => s.includes("..") || s.includes("/") || s.includes("\\"))) {
    return new Response("Bad request", { status: 400 });
  }

  const targetPath = path.resolve(ORIGINALS_DIR, ...decoded);

  // Final containment check: resolved path must be inside ORIGINALS_DIR.
  const rel = path.relative(ORIGINALS_DIR, targetPath);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    return new Response("Forbidden", { status: 403 });
  }

  try {
    const data = await fs.readFile(targetPath);
    // Wrap the Node Buffer in a fresh Uint8Array for a clean BodyInit.
    const body = new Uint8Array(data);
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": contentTypeFor(targetPath),
        "Content-Length": String(body.byteLength),
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
