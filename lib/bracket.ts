// Pure bracket logic. No React, no DOM — fully unit-testable.
//
// Single-elimination, "sequential" (NOT seeded): adjacent players meet in
// round 1, so "第1試合 = no.1 vs no.2" always holds.

import type { BracketState, Match, RankedPlayer, Tier } from "./types";

/** Smallest power of two >= n. */
function nextPowerOfTwo(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

/**
 * Build the initial bracket from an ordered list of player ids (length N >= 2).
 *
 * - P = next power of two >= N. byes = P - N.
 * - Byes go to the LAST `byes` players (highest indices).
 * - Round 1: the first (2N - P) players play sequential pairs
 *   (p0 vs p1), (p2 vs p3), ... The byed players sit out round 1.
 * - Later rounds are generated on the fly as earlier ones complete.
 */
export function createBracket(players: string[]): BracketState {
  if (players.length < 2) {
    throw new Error("createBracket requires at least 2 players");
  }
  const n = players.length;
  const p = nextPowerOfTwo(n);
  const byes = p - n;
  // Number of players who actually play in round 1 (always even, >= 0).
  const playingCount = 2 * n - p;

  const matches: Match[] = [];
  for (let i = 0; i < playingCount; i += 2) {
    matches.push({ round: 1, a: players[i], b: players[i + 1], winner: null });
  }
  // If N is already a power of two, byes = 0 and everyone plays round 1.
  // The byed players (the last `byes`) auto-advance — handled in round 2 setup.

  const state: BracketState = { players, matches };

  // If round 1 has no real matches (only possible when N would be tiny, but
  // N>=2 always yields >=1 match), nothing more to do here. Otherwise we may
  // already need to seed the next round if every round-1 match is decided —
  // but at creation none are decided, so we stop here.
  maybeBuildNextRound(state);
  return state;
}

/**
 * The byed players for round 2: the last `byes` players in original order.
 * Returns [] when there are no byes (N is a power of two).
 */
function byePlayers(state: BracketState): string[] {
  const n = state.players.length;
  const p = nextPowerOfTwo(n);
  const byes = p - n;
  return byes > 0 ? state.players.slice(n - byes) : [];
}

/**
 * After a round fully resolves, append the next round's matches (if any).
 * Idempotent: if the next round already exists or the bracket is complete or
 * the current round is unfinished, it does nothing.
 */
function maybeBuildNextRound(state: BracketState): void {
  if (state.matches.length === 0) return;

  const lastRound = state.matches[state.matches.length - 1].round;
  const current = state.matches.filter((m) => m.round === lastRound);

  // Don't build until every match in the latest round has a winner.
  if (current.some((m) => m.winner === null)) return;

  // Collect entrants for the next round.
  let entrants: string[];
  if (lastRound === 1) {
    // round-2 entrants = round-1 winners (in match order) then byed players.
    entrants = [...current.map((m) => m.winner as string), ...byePlayers(state)];
  } else {
    entrants = current.map((m) => m.winner as string);
  }

  // 1 entrant => champion decided, tournament complete.
  if (entrants.length <= 1) return;

  const nextRound = lastRound + 1;
  // Avoid double-building if next round already exists.
  if (state.matches.some((m) => m.round === nextRound)) return;

  for (let i = 0; i < entrants.length; i += 2) {
    state.matches.push({
      round: nextRound,
      a: entrants[i],
      b: entrants[i + 1] ?? null,
      winner: null,
    });
  }
}

/** The next undecided match in order, or null if the bracket is complete. */
export function currentMatch(state: BracketState): Match | null {
  return state.matches.find((m) => m.winner === null) ?? null;
}

/** Index of the next undecided match, or -1 if complete. */
export function currentMatchIndex(state: BracketState): number {
  return state.matches.findIndex((m) => m.winner === null);
}

/** True when every match has a winner. */
export function isComplete(state: BracketState): boolean {
  return state.matches.length > 0 && state.matches.every((m) => m.winner !== null);
}

/** The champion's id, or null if the tournament is not finished. */
export function champion(state: BracketState): string | null {
  if (!isComplete(state)) return null;
  // The last match's winner is the champion.
  return state.matches[state.matches.length - 1].winner;
}

/**
 * Record `winnerId` for the current match and advance.
 * Returns a NEW state object (does not mutate the input).
 */
export function recordWinner(state: BracketState, winnerId: string): BracketState {
  const next: BracketState = {
    players: state.players,
    matches: state.matches.map((m) => ({ ...m })),
  };
  const idx = currentMatchIndex(next);
  if (idx === -1) return next; // already complete

  const match = next.matches[idx];
  if (winnerId !== match.a && winnerId !== match.b) {
    throw new Error(`winnerId ${winnerId} is not a competitor in the current match`);
  }
  match.winner = winnerId;

  // A bye should never be the "current" undecided match because we never want
  // the user to click one; we resolve byes by auto-advancing the byed players
  // into round 2 (they never appear as a match). So no special handling here.

  maybeBuildNextRound(next);
  return next;
}

/**
 * Undo the most recent decision.
 * Finds the last match with a winner, clears it, and drops any later-round
 * matches that were generated because of it. Returns a NEW state.
 */
export function undo(state: BracketState): BracketState {
  const next: BracketState = {
    players: state.players,
    matches: state.matches.map((m) => ({ ...m })),
  };

  // Find the last decided match.
  let lastDecided = -1;
  for (let i = next.matches.length - 1; i >= 0; i--) {
    if (next.matches[i].winner !== null) {
      lastDecided = i;
      break;
    }
  }
  if (lastDecided === -1) return next; // nothing to undo

  const undoneRound = next.matches[lastDecided].round;

  // Clear the decision.
  next.matches[lastDecided].winner = null;

  // Any matches in a LATER round than the one we just reopened were only
  // created because that round had completed — remove them so the bracket
  // rebuilds cleanly from the current decisions.
  next.matches = next.matches.filter((m) => m.round <= undoneRound);

  return next;
}

/** Total number of matches that will be played (always N - 1). */
export function totalMatches(state: BracketState): number {
  return state.players.length - 1;
}

/** How many matches have been decided so far. */
export function decidedCount(state: BracketState): number {
  return state.matches.filter((m) => m.winner !== null).length;
}

/**
 * Compute a ranking once the tournament is complete.
 * Each player gets an `eliminatedRound` (the round they lost in); the champion
 * uses Infinity. Sort by eliminatedRound DESC, tie-break by original index ASC.
 */
export function ranking(state: BracketState): RankedPlayer[] {
  const indexOf = new Map<string, number>();
  state.players.forEach((id, i) => indexOf.set(id, i));

  // Default: never appeared in a played match (only possible if eliminated
  // without playing — not in this format). Treat as round 0.
  const eliminatedRound = new Map<string, number>();
  state.players.forEach((id) => eliminatedRound.set(id, 0));

  for (const m of state.matches) {
    if (m.winner === null) continue;
    const loser = m.winner === m.a ? m.b : m.a;
    if (loser !== null) {
      eliminatedRound.set(loser, m.round);
    }
  }

  const champ = champion(state);
  if (champ !== null) eliminatedRound.set(champ, Infinity);

  return state.players
    .map((id) => ({
      id,
      eliminatedRound: eliminatedRound.get(id) ?? 0,
      index: indexOf.get(id) ?? 0,
      tier: "ベスト8" as Tier, // placeholder; set by bestEight
    }))
    .sort((x, y) => {
      if (y.eliminatedRound !== x.eliminatedRound) {
        return y.eliminatedRound - x.eliminatedRound;
      }
      return x.index - y.index;
    });
}

/** Tier label for a given rank position (0-based). */
function tierForRank(rank: number): Tier {
  if (rank === 0) return "優勝(最高の一枚)";
  if (rank === 1) return "準優勝";
  if (rank <= 3) return "ベスト4";
  return "ベスト8";
}

/**
 * Up to 8 ranked players, each tagged with a tier label.
 * If fewer than 8 players exist, returns all of them.
 */
export function bestEight(state: BracketState): RankedPlayer[] {
  return ranking(state)
    .slice(0, 8)
    .map((p, rank) => ({ ...p, tier: tierForRank(rank) }));
}

/**
 * Human-friendly round label.
 *
 * Round 1 is ALWAYS "1回戦" — this matches the user's mental model
 * ("1回戦 第1試合 = no.1 vs no.2") and avoids a subtle bug: round 1 may have
 * byes, so its match count does NOT equal its entrant count, and naming it by
 * `matches * 2` would mislabel non-power-of-two brackets (e.g. 6 players would
 * wrongly read "準決勝").
 *
 * From round 2 on there are never any byes, so `matches * 2` is the exact
 * entrant count and we can name the closing rounds: 2 => 決勝, 4 => 準決勝,
 * 8 => 準々決勝; otherwise "N回戦".
 */
export function roundLabel(state: BracketState, round: number): string {
  if (round === 1) return "1回戦";
  const entrants = state.matches.filter((m) => m.round === round).length * 2;
  if (entrants === 2) return "決勝";
  if (entrants === 4) return "準決勝";
  if (entrants === 8) return "準々決勝";
  return `${round}回戦`;
}

/** Label like "準決勝 第1試合" for a given match. */
export function matchLabel(state: BracketState, match: Match): string {
  const roundMatches = state.matches.filter((m) => m.round === match.round);
  const noInRound = roundMatches.indexOf(match) + 1;
  return `${roundLabel(state, match.round)} 第${noInRound}試合`;
}
