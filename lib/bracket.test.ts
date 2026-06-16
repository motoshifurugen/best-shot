import { describe, it, expect } from "vitest";
import {
  createBracket,
  currentMatch,
  recordWinner,
  undo,
  isComplete,
  champion,
  totalMatches,
  bestEight,
  matchLabel,
  roundLabel,
} from "./bracket";
import type { BracketState } from "./types";

/** Make N players "p0".."p(N-1)". */
function players(n: number): string[] {
  return Array.from({ length: n }, (_, i) => `p${i}`);
}

/**
 * Play the whole tournament, always choosing competitor `a` (the lower index
 * by construction in early rounds). Returns the finished state.
 */
function playLowestWins(state: BracketState): BracketState {
  let s = state;
  let guard = 0;
  while (!isComplete(s)) {
    const m = currentMatch(s)!;
    s = recordWinner(s, m.a);
    if (++guard > 10000) throw new Error("loop guard tripped");
  }
  return s;
}

describe("createBracket — first match is always no.1 vs no.2", () => {
  for (const n of [2, 3, 5, 8, 13]) {
    it(`N=${n}: match 1 is players[0] vs players[1]`, () => {
      const s = createBracket(players(n));
      const first = s.matches[0];
      expect(first.a).toBe("p0");
      expect(first.b).toBe("p1");
      expect(first.round).toBe(1);
    });
  }
});

describe("total matches = N - 1", () => {
  for (const n of [2, 3, 4, 5, 8, 13, 16]) {
    it(`N=${n}`, () => {
      const s = playLowestWins(createBracket(players(n)));
      expect(s.matches.length).toBe(n - 1);
      expect(totalMatches(s)).toBe(n - 1);
      expect(isComplete(s)).toBe(true);
    });
  }
});

describe("byes go to the tail (highest indices)", () => {
  it("N=5: P=8, byes=3 -> only p0 vs p1 plays in round 1 (2N-P=2)", () => {
    const s = createBracket(players(5));
    const round1 = s.matches.filter((m) => m.round === 1);
    expect(round1.length).toBe(1);
    expect(round1[0].a).toBe("p0");
    expect(round1[0].b).toBe("p1");
    // p2, p3, p4 are byed (tail).
  });

  it("N=13: P=16, byes=3 -> 5 round-1 matches, last 3 players byed", () => {
    const s = createBracket(players(13));
    const round1 = s.matches.filter((m) => m.round === 1);
    expect(round1.length).toBe(5); // (2*13-16)/2 = 5
    // round-1 players are p0..p9; p10,p11,p12 are byes.
    expect(round1[0].a).toBe("p0");
    expect(round1[4].a).toBe("p8");
    expect(round1[4].b).toBe("p9");
  });
});

describe("round 2 entrants = winners then byed players", () => {
  it("N=5: after round1, round2 entrants are [winner, p2, p3, p4]", () => {
    let s = createBracket(players(5));
    // win the only round-1 match for p0.
    s = recordWinner(s, "p0");
    const round2 = s.matches.filter((m) => m.round === 2);
    expect(round2.length).toBe(2);
    // entrants order: [p0(winner), p2, p3, p4] -> (p0 vs p2), (p3 vs p4)
    expect(round2[0].a).toBe("p0");
    expect(round2[0].b).toBe("p2");
    expect(round2[1].a).toBe("p3");
    expect(round2[1].b).toBe("p4");
  });
});

describe("N=2", () => {
  it("single match, winner is champion", () => {
    let s = createBracket(players(2));
    expect(s.matches.length).toBe(1);
    s = recordWinner(s, "p1");
    expect(isComplete(s)).toBe(true);
    expect(champion(s)).toBe("p1");
  });
});

describe("N=8 power of two — no byes, clean bracket", () => {
  it("round 1 has 4 matches, all 8 players play", () => {
    const s = createBracket(players(8));
    const round1 = s.matches.filter((m) => m.round === 1);
    expect(round1.length).toBe(4);
    expect(round1.every((m) => m.b !== null)).toBe(true);
  });

  it("plays to completion with correct rounds", () => {
    const s = playLowestWins(createBracket(players(8)));
    expect(s.matches.filter((m) => m.round === 1).length).toBe(4);
    expect(s.matches.filter((m) => m.round === 2).length).toBe(2);
    expect(s.matches.filter((m) => m.round === 3).length).toBe(1);
    expect(champion(s)).toBe("p0");
  });
});

describe("ranking / bestEight correctness (N=8, lowest index always wins)", () => {
  it("champion is p0, runner-up tier present, best4/best8 labels", () => {
    const s = playLowestWins(createBracket(players(8)));
    const best = bestEight(s);
    expect(best.length).toBe(8);
    expect(best[0].id).toBe("p0");
    expect(best[0].tier).toBe("優勝(最高の一枚)");
    expect(best[1].tier).toBe("準優勝");
    expect(best[2].tier).toBe("ベスト4");
    expect(best[3].tier).toBe("ベスト4");
    expect(best[4].tier).toBe("ベスト8");
    expect(best[7].tier).toBe("ベスト8");
    // champion eliminatedRound is Infinity.
    expect(best[0].eliminatedRound).toBe(Infinity);
    // the finalist (lost in round 3 = final) ranks 2nd.
    expect(best[1].eliminatedRound).toBe(3);
  });

  it("N=3 returns all 3 ranked players with tiers", () => {
    const s = playLowestWins(createBracket(players(3)));
    const best = bestEight(s);
    expect(best.length).toBe(3);
    expect(best[0].tier).toBe("優勝(最高の一枚)");
    expect(best[1].tier).toBe("準優勝");
    expect(best[2].tier).toBe("ベスト4");
  });
});

describe("undo", () => {
  it("reverts the last decision and reopens that match", () => {
    let s = createBracket(players(4));
    const firstId = currentMatch(s)!.a;
    s = recordWinner(s, firstId);
    const decidedAfter = s.matches.filter((m) => m.winner !== null).length;
    s = undo(s);
    expect(s.matches.filter((m) => m.winner !== null).length).toBe(decidedAfter - 1);
    expect(currentMatch(s)!.a).toBe(firstId);
  });

  it("undo drops later-round matches created by the undone decision", () => {
    // N=4: round 1 = 2 matches. After both decided, round 2 (final) appears.
    let s = createBracket(players(4));
    s = recordWinner(s, currentMatch(s)!.a); // match 1
    s = recordWinner(s, currentMatch(s)!.a); // match 2 -> builds round 2
    expect(s.matches.filter((m) => m.round === 2).length).toBe(1);
    s = undo(s); // undo match 2
    // round 2 should be removed because round 1 is no longer complete.
    expect(s.matches.filter((m) => m.round === 2).length).toBe(0);
    expect(s.matches.filter((m) => m.round === 1).length).toBe(2);
  });

  it("undo then redo reaches the same completed champion", () => {
    let s = createBracket(players(5));
    s = playLowestWins(s);
    const champ1 = champion(s);
    s = undo(s);
    expect(isComplete(s)).toBe(false);
    s = playLowestWins(s);
    expect(champion(s)).toBe(champ1);
  });

  it("undo on a fresh bracket is a no-op", () => {
    const s = createBracket(players(4));
    const after = undo(s);
    expect(after.matches.filter((m) => m.winner !== null).length).toBe(0);
  });
});

describe("labels", () => {
  it("first match label is 1回戦 第1試合 when round 1 isn't a named final", () => {
    // N=16: round 1 has 16 entrants, so it's plain "1回戦" (not a named final).
    const s = createBracket(players(16));
    expect(matchLabel(s, s.matches[0])).toBe("1回戦 第1試合");
  });

  it("N=8: round 1 is 1回戦, then 準決勝, 決勝", () => {
    const s = playLowestWins(createBracket(players(8)));
    expect(roundLabel(s, 1)).toBe("1回戦");
    expect(roundLabel(s, 2)).toBe("準決勝");
    expect(roundLabel(s, 3)).toBe("決勝");
  });

  it("non-power-of-2 round 1 stays 1回戦 (bye count must not mislabel it)", () => {
    // N=6: round 1 has only 2 matches (4 players play, 2 get byes). Naming by
    // matches*2 would wrongly say 準決勝 — it must read 1回戦.
    const s6 = playLowestWins(createBracket(players(6)));
    expect(roundLabel(s6, 1)).toBe("1回戦");
    expect(roundLabel(s6, 2)).toBe("準決勝");
    expect(roundLabel(s6, 3)).toBe("決勝");
    // N=3: round 1 is a single match, round 2 is the final.
    const s3 = playLowestWins(createBracket(players(3)));
    expect(roundLabel(s3, 1)).toBe("1回戦");
    expect(roundLabel(s3, 2)).toBe("決勝");
  });

  it("N=13: round 2 (8 entrants) is 準々決勝", () => {
    const s = playLowestWins(createBracket(players(13)));
    expect(roundLabel(s, 2)).toBe("準々決勝");
    expect(roundLabel(s, 3)).toBe("準決勝");
    expect(roundLabel(s, 4)).toBe("決勝");
  });
});

describe("immutability — recordWinner/undo do not mutate input", () => {
  it("recordWinner returns a new object", () => {
    const s = createBracket(players(4));
    const s2 = recordWinner(s, s.matches[0].a);
    expect(s.matches[0].winner).toBeNull();
    expect(s2.matches[0].winner).not.toBeNull();
  });
});
