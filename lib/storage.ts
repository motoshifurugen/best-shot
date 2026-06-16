// localStorage persistence for the app's progress.
// All functions guard against SSR (window undefined) and JSON errors.

import type { PersistedState } from "./types";

const STORAGE_KEY = "best-shot-state-v1";

/** Load persisted state, or null if none / unavailable / corrupt. */
export function loadState(): PersistedState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedState;
    // Minimal shape check so a corrupt value can't crash the app.
    if (!parsed || typeof parsed.phase !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Save the full state. No-op on the server. */
export function saveState(state: PersistedState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Quota errors etc. are non-fatal — just skip persistence.
  }
}

/** Clear persisted state (used by "最初からやり直す"). */
export function clearState(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
