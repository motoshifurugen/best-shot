"use client";

import { useState } from "react";
import JSZip from "jszip";
import type { BracketState } from "@/lib/types";
import { bestEight, champion } from "@/lib/bracket";
import { originalUrl } from "@/lib/urls";

interface ResultProps {
  bracket: BracketState;
  nameOf: (id: string) => string;
  /** Restart from the picker. */
  onRestart: () => void;
}

/** Trigger a browser download of a Blob with the given filename. */
function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** The filename of an image id ("<folder>/<file>" -> "<file>"). */
function fileNameOf(id: string): string {
  const parts = id.split("/");
  return parts[parts.length - 1];
}

/**
 * Phase 3: show the champion and the best-8 grid, with download actions.
 * Originals are fetched via /api/original.
 */
export default function Result({ bracket, nameOf, onRestart }: ResultProps) {
  const best = bestEight(bracket);
  const champ = champion(bracket);
  const [zipping, setZipping] = useState(false);

  /** Download a single original image. */
  async function downloadOne(id: string) {
    try {
      const res = await fetch(originalUrl(id));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      downloadBlob(blob, fileNameOf(id));
    } catch (e) {
      alert(`画像のダウンロードに失敗しました: ${String(e)}`);
    }
  }

  /** Zip up all best-8 originals and download. */
  async function downloadZip() {
    setZipping(true);
    try {
      const zip = new JSZip();
      // Fetch all originals, then add to the zip. Prefix with rank so the
      // files sort by tournament placement.
      await Promise.all(
        best.map(async (p, rank) => {
          const res = await fetch(originalUrl(p.id));
          if (!res.ok) throw new Error(`${fileNameOf(p.id)}: HTTP ${res.status}`);
          const buf = await res.arrayBuffer();
          const rankNo = String(rank + 1).padStart(2, "0");
          zip.file(`${rankNo}_${fileNameOf(p.id)}`, buf);
        })
      );
      const blob = await zip.generateAsync({ type: "blob" });
      downloadBlob(blob, "best-shot.zip");
    } catch (e) {
      alert(`ZIPの作成に失敗しました: ${String(e)}`);
    } finally {
      setZipping(false);
    }
  }

  return (
    <div>
      {champ && (
        <div className="champion">
          <div className="label">🏆 最高の一枚</div>
          {/* `.reveal` gently fades/scales in on mount (disabled under
              prefers-reduced-motion via globals.css). */}
          <img className="reveal" src={originalUrl(champ)} alt={nameOf(champ)} />
          <div className="name">{nameOf(champ)}</div>
        </div>
      )}

      <div className="actions-row">
        <button className="btn btn-primary" onClick={downloadZip} disabled={zipping}>
          {zipping ? "作成中..." : "ベスト8をZIPでダウンロード"}
        </button>
        <button className="btn" onClick={onRestart}>
          もう一度
        </button>
      </div>

      <div className="section-title">ランキング（ベスト8）</div>
      <div className="best-grid">
        {best.map((p, rank) => {
          // rank is 0-based; medals decorate the top three.
          const medal = rank === 0 ? "🥇" : rank === 1 ? "🥈" : rank === 2 ? "🥉" : null;
          return (
            <div className={`best-card${rank < 3 ? " podium" : ""}`} key={p.id}>
              <span className={`rank-badge${medal ? " medal" : ""}`}>
                {medal ?? rank + 1}
              </span>
              <img src={originalUrl(p.id)} alt={nameOf(p.id)} loading="lazy" />
              <div className="meta">
                <span className="tier">{p.tier}</span>
                <button className="btn btn-sm btn-ghost" onClick={() => downloadOne(p.id)}>
                  保存
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
