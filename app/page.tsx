"use client";

import { useEffect, useMemo, useState } from "react";
import type { Manifest, Phase, BracketState, ImageItem } from "@/lib/types";
import { createBracket, recordWinner, undo, isComplete, decidedCount } from "@/lib/bracket";
import { loadState, saveState, clearState } from "@/lib/storage";
import Picker from "@/components/Picker";
import Tournament from "@/components/Tournament";
import Result from "@/components/Result";

export default function Home() {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [phase, setPhase] = useState<Phase>("picker");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bracket, setBracket] = useState<BracketState | null>(null);

  // Restore persisted progress once on the client, before loading manifest UI.
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const saved = loadState();
    if (saved) {
      setPhase(saved.phase);
      setSelectedIds(saved.selectedIds ?? []);
      setBracket(saved.bracket ?? null);
    }
    setHydrated(true);
  }, []);

  // Load the manifest produced by the build script.
  useEffect(() => {
    fetch("/manifest.json")
      .then((r) => {
        if (!r.ok) throw new Error(`manifest.json (${r.status})`);
        return r.json();
      })
      .then((m: Manifest) => setManifest(m))
      .catch((e) => setLoadError(String(e)));
  }, []);

  // Persist whenever core state changes (after hydration).
  useEffect(() => {
    if (!hydrated) return;
    saveState({ phase, selectedIds, bracket });
  }, [hydrated, phase, selectedIds, bracket]);

  // Fast lookups derived from the manifest.
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const nameById = useMemo(() => {
    const map = new Map<string, string>();
    manifest?.folders.forEach((f) =>
      f.images.forEach((img: ImageItem) => map.set(img.id, img.name))
    );
    return map;
  }, [manifest]);
  const nameOf = (id: string) => nameById.get(id) ?? id.split("/").pop() ?? id;

  // ---- Actions ----
  function toggle(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function startTournament() {
    if (selectedIds.length < 2) return;
    setBracket(createBracket(selectedIds));
    setPhase("tournament");
  }

  function pick(winnerId: string) {
    // Keep the updater pure (no side effects); the phase switch to "result"
    // happens in the effect below once the bracket is complete.
    setBracket((prev) => (prev ? recordWinner(prev, winnerId) : prev));
  }

  // When the bracket finishes, move to the result screen.
  useEffect(() => {
    if (phase === "tournament" && bracket && isComplete(bracket)) {
      setPhase("result");
    }
  }, [phase, bracket]);

  function undoPick() {
    setBracket((prev) => (prev ? undo(prev) : prev));
  }

  function restart() {
    // Keep the picked set; go back to the picker to re-run.
    setBracket(null);
    setPhase("picker");
  }

  function resetAll() {
    clearState();
    setSelectedIds([]);
    setBracket(null);
    setPhase("picker");
  }

  // ---- Render ----
  return (
    <>
      <header className="app-header">
        <h1>
          <span className="star">★</span> Best Shot
        </h1>
        <div className="spacer" />
        <button className="btn btn-sm btn-ghost" onClick={resetAll}>
          {/* Short label on phones, full label once there's room (CSS toggles). */}
          <span className="label-full">最初からやり直す</span>
          <span className="label-short">やり直す</span>
        </button>
      </header>

      <main className="app">
        {loadError ? (
          <div className="center-screen">
            マニフェストを読み込めませんでした（{loadError}）。<br />
            <code>npm run assets</code> を実行してください。
          </div>
        ) : !manifest || !hydrated ? (
          <div className="center-screen">読み込み中...</div>
        ) : phase === "picker" ? (
          <Picker
            manifest={manifest}
            selected={selectedSet}
            onToggle={toggle}
            onStart={startTournament}
          />
        ) : phase === "tournament" && bracket ? (
          <Tournament
            bracket={bracket}
            nameOf={nameOf}
            onPick={pick}
            onUndo={undoPick}
            canUndo={decidedCount(bracket) > 0}
          />
        ) : phase === "result" && bracket ? (
          <Result bracket={bracket} nameOf={nameOf} onRestart={restart} />
        ) : (
          <div className="center-screen">状態を復元できませんでした。「最初からやり直す」を押してください。</div>
        )}
      </main>
    </>
  );
}
