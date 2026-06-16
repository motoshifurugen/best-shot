"use client";

import { useEffect, useMemo, useState } from "react";
import type { BracketState } from "@/lib/types";
import {
  currentMatch,
  matchLabel,
  decidedCount,
  totalMatches,
} from "@/lib/bracket";
import { originalUrl } from "@/lib/urls";
import ProgressBar from "./ProgressBar";

interface TournamentProps {
  bracket: BracketState;
  /** Look up a display name for an image id. */
  nameOf: (id: string) => string;
  /** Record the winner of the current match. */
  onPick: (winnerId: string) => void;
  /** Undo the last decision. */
  onUndo: () => void;
  /** True if there's at least one decision to undo. */
  canUndo: boolean;
}

/**
 * Phase 2: single-elimination. Click (or use arrow keys) to pick a winner.
 * Uses original-quality images (the selected set is small).
 */
export default function Tournament({
  bracket,
  nameOf,
  onPick,
  onUndo,
  canUndo,
}: TournamentProps) {
  const match = currentMatch(bracket);
  const done = decidedCount(bracket);
  const total = totalMatches(bracket);

  // Seed number ("no.X") for an image id = its index in bracket.players + 1.
  // The bracket is built in player order, so this stays stable all tournament.
  const seedOf = useMemo(() => {
    const map = new Map<string, number>();
    bracket.players.forEach((id, i) => map.set(id, i + 1));
    return (id: string) => map.get(id) ?? 0;
  }, [bracket.players]);

  // Brief gold flash on the chosen photo before the parent advances. Purely
  // visual feedback; it never blocks input (we still call onPick immediately).
  const [flashId, setFlashId] = useState<string | null>(null);

  // The two competitors of the current match (b may be null on a bye).
  const competitors: string[] = match
    ? [match.a, match.b].filter((x): x is string => x !== null)
    : [];
  const left = competitors[0] ?? null;
  const right = competitors[1] ?? null;

  function choose(winnerId: string) {
    setFlashId(winnerId);
    onPick(winnerId);
  }

  // Clear the flash highlight whenever the match changes (i.e. after advancing).
  useEffect(() => {
    setFlashId(null);
  }, [match?.a, match?.b, done]);

  // Keyboard controls: ←/→ pick, U/Backspace undo. Ignore when a modifier is
  // held or focus sits in a text field, and clean up the listener on unmount.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const el = e.target as HTMLElement | null;
      const tag = el?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || el?.isContentEditable) return;

      if (e.key === "ArrowLeft" && left) {
        e.preventDefault();
        choose(left);
      } else if (e.key === "ArrowRight" && right) {
        e.preventDefault();
        choose(right);
      } else if (
        (e.key === "u" || e.key === "U" || e.key === "Backspace") &&
        canUndo
      ) {
        e.preventDefault();
        onUndo();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // `choose`/`onPick`/`onUndo` are stable enough for this handler; we re-bind
    // when the competitors or undo availability change so the guards stay fresh.
  }, [left, right, canUndo, onUndo]); // eslint-disable-line react-hooks/exhaustive-deps

  // Should not happen (Result handles completion), but guard anyway.
  if (!match || !left) {
    return <div className="center-screen">集計中...</div>;
  }

  const remaining = total - done; // matches still to decide, incl. the current one

  return (
    <div className="match-stage">
      <div className="match-header">
        <div className="round">{matchLabel(bracket, match)}</div>
        <div className="progress-text">
          (<span>{done + 1}</span> / {total}) ・{" "}
          <span className="remaining">残り {remaining} 戦</span>
        </div>
        <ProgressBar value={done} max={total} />
      </div>

      <div className="versus">
        <button
          className={`contender${flashId === left ? " picked" : ""}`}
          onClick={() => choose(left)}
          aria-label={`no.${seedOf(left)} ${nameOf(left)} を選ぶ`}
        >
          <span className="seed-badge">no.{seedOf(left)}</span>
          <img src={originalUrl(left)} alt={nameOf(left)} />
          <span className="pick-overlay">この一枚を選ぶ</span>
        </button>

        <div className="vs-badge" aria-hidden="true">
          VS
        </div>

        {right ? (
          <button
            className={`contender${flashId === right ? " picked" : ""}`}
            onClick={() => choose(right)}
            aria-label={`no.${seedOf(right)} ${nameOf(right)} を選ぶ`}
          >
            <span className="seed-badge">no.{seedOf(right)}</span>
            <img src={originalUrl(right)} alt={nameOf(right)} />
            <span className="pick-overlay">この一枚を選ぶ</span>
          </button>
        ) : (
          <div className="contender bye">（不戦勝）</div>
        )}
      </div>

      {/* Phones get a short tap hint; desktop gets the keyboard shortcuts.
          The keyboard handlers above stay active regardless (CSS only swaps
          which hint line is visible — see .key-hints / .tap-hint). */}
      <div className="tap-hint" aria-hidden="true">
        タップで選ぶ
      </div>
      <div className="key-hints" aria-hidden="true">
        ← 左を選ぶ ・ → 右を選ぶ ・ U 戻す
      </div>

      <div className="actions-row">
        <button
          className="btn btn-ghost btn-undo"
          onClick={onUndo}
          disabled={!canUndo}
        >
          1手戻す
        </button>
      </div>
    </div>
  );
}
