// Shared types for the "best-shot" photo tournament app.

/** A single image. id = "<folder>/<filename>", e.g. "ゆいな/abc.jpg". */
export interface ImageItem {
  /** Unique id and relative path: "<folder>/<filename>". */
  id: string;
  /** File name only, e.g. "abc.jpg". */
  name: string;
  /** Public URL of the webp thumbnail (raw path; encode segments before use). */
  thumb: string;
}

/** A folder of images (one person). */
export interface Folder {
  name: string;
  count: number;
  images: ImageItem[];
}

/** The manifest.json produced by scripts/build-assets.mjs. */
export interface Manifest {
  generatedAt: string;
  totalImages: number;
  folders: Folder[];
}

/** The three phases of the app flow. */
export type Phase = "picker" | "tournament" | "result";

/**
 * A single tournament match.
 * `a` / `b` are image ids. `b` may be null for a bye (auto-advance).
 * `winner` is the chosen id, or null while undecided.
 */
export interface Match {
  /** 1-based round number (round 1 = "1回戦"). */
  round: number;
  /** First competitor's image id. */
  a: string;
  /** Second competitor's image id, or null for a bye. */
  b: string | null;
  /** Chosen winner id, or null if not yet decided. */
  winner: string | null;
}

/**
 * Serializable bracket state. Stored as plain JSON in localStorage.
 * `players` is the ordered list of image ids (no.1..no.N = index 0..N-1).
 * `matches` is the flat ordered list of matches across all rounds.
 * Matches for later rounds are appended as earlier rounds complete.
 */
export interface BracketState {
  players: string[];
  matches: Match[];
}

/** Rank tier label used on the result screen. */
export type Tier = "優勝(最高の一枚)" | "準優勝" | "ベスト4" | "ベスト8";

/** A ranked player on the result screen. */
export interface RankedPlayer {
  id: string;
  /** Round the player lost in; the champion uses Infinity. */
  eliminatedRound: number;
  /** Original index in the players array (no.X - 1). */
  index: number;
  tier: Tier;
}

/** Full persisted app state. */
export interface PersistedState {
  phase: Phase;
  selectedIds: string[];
  bracket: BracketState | null;
}
