"use client";

import { useState } from "react";
import type { Manifest } from "@/lib/types";
import { thumbUrl } from "@/lib/urls";

interface PickerProps {
  manifest: Manifest;
  /** Currently selected image ids (a Set for fast lookup). */
  selected: Set<string>;
  /** Toggle one image id on/off. */
  onToggle: (id: string) => void;
  /** Start the tournament (enabled when >= 2 selected). */
  onStart: () => void;
}

/**
 * Phase 1: browse images folder-by-folder and pick favorites.
 * Only thumbnails are shown (lazy-loaded) to keep memory light.
 */
export default function Picker({ manifest, selected, onToggle, onStart }: PickerProps) {
  const folders = manifest.folders;
  const [folderIndex, setFolderIndex] = useState(0);

  // Defensive: if the manifest has no folders, show a friendly message.
  if (folders.length === 0) {
    return (
      <div className="center-screen">
        画像がまだありません。<br />
        ダウンロードと <code>npm run assets</code> の完了をお待ちください。
      </div>
    );
  }

  const folder = folders[Math.min(folderIndex, folders.length - 1)];

  /** How many images are selected within a given folder. */
  const countInFolder = (idx: number) =>
    folders[idx].images.reduce((n, img) => n + (selected.has(img.id) ? 1 : 0), 0);

  const canStart = selected.size >= 2;

  return (
    <div>
      <div className="picker-bar">
        <div className="folder-nav">
          <button
            className="btn btn-sm"
            onClick={() => setFolderIndex((i) => Math.max(0, i - 1))}
            disabled={folderIndex === 0}
          >
            ← 前
          </button>
          <span className="folder-title">{folder.name}</span>
          <button
            className="btn btn-sm"
            onClick={() => setFolderIndex((i) => Math.min(folders.length - 1, i + 1))}
            disabled={folderIndex >= folders.length - 1}
          >
            次 →
          </button>
        </div>
      </div>

      {/* Quick jump between folders. */}
      <div className="folder-chips">
        {folders.map((f, i) => {
          const c = countInFolder(i);
          return (
            <button
              key={f.name}
              className={`chip ${i === folderIndex ? "active" : ""}`}
              onClick={() => setFolderIndex(i)}
            >
              {f.name}
              {c > 0 && <span className="chip-count">({c})</span>}
            </button>
          );
        })}
      </div>

      <div className="thumb-grid">
        {folder.images.map((img) => {
          const isSelected = selected.has(img.id);
          return (
            <div
              key={img.id}
              className={`thumb ${isSelected ? "selected" : ""}`}
              onClick={() => onToggle(img.id)}
              role="button"
              aria-pressed={isSelected}
              title={img.name}
            >
              <img src={thumbUrl(img.thumb)} alt={img.name} loading="lazy" />
              <div className="check" aria-hidden="true">
                ✓
              </div>
            </div>
          );
        })}
      </div>

      {/* Persistent summary: stays in view while scrolling large folders so the
          running count and the Start button are always reachable. */}
      <div className="picker-summary">
        <div className="count">
          選択中 <span className="counter">{selected.size}</span> 枚
        </div>
        {!canStart && (
          <span className="helper">2枚以上選ぶと開始できます</span>
        )}
        <div className="spacer" />
        <button className="btn btn-primary" onClick={onStart} disabled={!canStart}>
          トーナメント開始
        </button>
      </div>
    </div>
  );
}
