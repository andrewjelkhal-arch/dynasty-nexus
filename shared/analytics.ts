import type { Matchup, Player, Season, Standing, Snapshot } from "./types.ts";
export const round = (x: number) =>
  Math.round((x + Number.EPSILON) * 100) / 100;
export const mean = (a: number[]) =>
  a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
export const slots = (s: Season) =>
  s.league.roster_positions.filter((p) => p !== "BN");
export function teamName(s: Season, id: number) {
  const r = s.rosters.find((x) => x.roster_id === id);
  const u = s.users.find((x) => x.user_id === r?.owner_id);
  return u?.metadata?.team_name || u?.display_name || `Roster ${id}`;
}
export function score(m: Matchup): number | null {
  return Number.isFinite(m.custom_points)
    ? m.custom_points
    : Number.isFinite(m.points)
      ? m.points
      : null;
}
export function playerScore(m: Matchup, id: string): number | null {
  if (id === "0") return 0;
  const v = m.players_points?.[id];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
export function eligible(slot: string, p: Player | undefined) {
  const ps = p?.fantasy_positions || [];
  const allowed: Record<string, string[]> = {
    FLEX: ["RB", "WR", "TE"],
    SUPER_FLEX: ["QB", "RB", "WR", "TE"],
    REC_FLEX: ["WR", "TE"],
    WRRB_FLEX: ["WR", "RB"],
    IDP_FLEX: ["DL", "LB", "DB"],
    DL: ["DL", "DE", "DT"],
    DB: ["DB", "CB", "S"],
  };
  return (allowed[slot] || [slot]).some((x) => ps.includes(x));
}
// Assignment DP: each player can fill at most one slot. No greedy flex mistakes.
export function optimize(
  ids: string[],
  positions: string[],
  points: Record<string, number | null | undefined>,
  players: Record<string, Player>,
  excluded: string[] = [],
) {
  if (positions.length > 16) throw Error("At most 16 starting slots supported");
  type Cell = { total: number; lineup: (string | null)[] };
  let dp = new Map<number, Cell>([
    [0, { total: 0, lineup: Array(positions.length).fill(null) }],
  ]);
  const missing: string[] = [];
  for (const id of new Set(ids)) {
    if (id === "0" || excluded.includes(id)) continue;
    const value = points[id];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      missing.push(id);
      continue;
    }
    const next = new Map(dp);
    for (const [mask, c] of dp)
      for (let j = 0; j < positions.length; j++)
        if (!(mask & (1 << j)) && eligible(positions[j], players[id])) {
          const m = mask | (1 << j),
            v = c.total + value;
          if (!next.has(m) || next.get(m)!.total < v) {
            const lineup = [...c.lineup];
            lineup[j] = id;
            next.set(m, { total: v, lineup });
          }
        }
    dp = next;
  }
  const full = dp.get((1 << positions.length) - 1);
  let best = full;
  if (!best)
    best = [...dp.entries()].sort(
      (a, b) => bitCount(b[0]) - bitCount(a[0]) || b[1].total - a[1].total,
    )[0][1];
  return {
    points: full ? round(full.total) : null,
    knownLowerBound: round(best!.total),
    lineup: best!.lineup,
    missing,
    complete: !!full && missing.length === 0,
    label: "Best legal hindsight; unknown scores are excluded, never zero",
  };
}
function bitCount(n: number) {
  let c = 0;
  while (n) {
    c += n & 1;
    n >>>= 1;
  }
  return c;
}
export function scoreAudit(m: Matchup) {
  const components = m.starters.map((id, i) => ({
    id,
    points: playerScore(m, id),
    reportedStarterPoints: m.starters_points?.[i] ?? null,
  }));
  const complete = components.every((x) => x.points !== null);
  const sum = complete
    ? round(components.reduce((a, p) => a + p.points!, 0))
    : null;
  return {
    official: score(m),
    rawPoints: m.points,
    override: m.custom_points ?? null,
    starterSum: sum,
    difference:
      sum === null || m.points === null ? null : round(m.points - sum),
    components,
    formula:
      "Official = custom_points if present, otherwise points. Reconciliation = points − sum(ordered starter player fantasy points). NFL box-score formula validation is unavailable without raw stats.",
  };
}
export function statScore(
  stats: Record<string, number | undefined>,
  scoring: Record<string, number>,
  completeStats = false,
) {
  const missing = Object.keys(scoring).filter(
    (k) => scoring[k] !== 0 && stats[k] === undefined,
  );
  if (missing.length && !completeStats) return { points: null, missing };
  return {
    points: round(
      Object.entries(scoring).reduce(
        (sum, [k, w]) => sum + (stats[k] ?? 0) * w,
        0,
      ),
    ),
    missing: [],
  };
}
export function completedWeek(s: Season) {
  return Math.min(
    s.league.settings.last_scored_leg || 0,
    s.league.status === "complete"
      ? 18
      : Math.max(0, (s.league.settings.leg || 1) - 1),
  );
}
export function pairs(rows: Matchup[]) {
  const grouped = new Map<number, Matchup[]>();
  for (const m of rows) {
    if (m.matchup_id == null) continue;
    grouped.set(m.matchup_id, [...(grouped.get(m.matchup_id) || []), m]);
  }
  return [...grouped.values()].filter((x) => x.length === 2);
}
export function rankStandings(rows: Standing[], tieRandom?: () => number) {
  const coins = new Map(rows.map((r) => [r.id, tieRandom?.() ?? -r.id]));
  return [...rows].sort(
    (a, b) =>
      (b.wins + b.ties / 2) / (b.games || 1) -
        (a.wins + a.ties / 2) / (a.games || 1) ||
      b.pf - a.pf ||
      b.pa - a.pa ||
      coins.get(b.id)! - coins.get(a.id)!,
  );
}
export function standings(
  s: Season,
  through = Math.min(
    completedWeek(s),
    s.league.settings.playoff_week_start - 1,
  ),
  official = true,
): Standing[] {
  const rows = s.rosters.map((r) => ({
    id: r.roster_id,
    name: teamName(s, r.roster_id),
    wins: 0,
    losses: 0,
    ties: 0,
    pf: 0,
    pa: 0,
    maxPf:
      r.settings.ppts == null
        ? null
        : r.settings.ppts + (r.settings.ppts_decimal || 0) / 100,
    allPlayWins: 0,
    allPlayLosses: 0,
    allPlayTies: 0,
    games: 0,
    recent: [] as number[],
    luck: 0,
  }));
  const map = new Map(rows.map((r) => [r.id, r]));
  for (let w = 1; w <= through; w++) {
    const ms = s.weeks[w] || [];
    for (const m of ms) {
      const r = map.get(m.roster_id),
        p = score(m);
      if (!r || p === null) continue;
      r.recent.push(p);
      for (const other of ms) {
        if (other.roster_id === m.roster_id || score(other) === null) continue;
        const d = p - score(other)!;
        if (d > 0) r.allPlayWins++;
        else if (d < 0) r.allPlayLosses++;
        else r.allPlayTies++;
      }
    }
    for (const [a, b] of pairs(ms)) {
      const x = score(a),
        y = score(b);
      if (x === null || y === null) continue;
      const ra = map.get(a.roster_id)!,
        rb = map.get(b.roster_id)!;
      ra.pf += x;
      ra.pa += y;
      rb.pf += y;
      rb.pa += x;
      ra.games++;
      rb.games++;
      if (x > y) {
        ra.wins++;
        rb.losses++;
      } else if (y > x) {
        rb.wins++;
        ra.losses++;
      } else {
        ra.ties++;
        rb.ties++;
      }
    }
  }
  if (
    official &&
    through ===
      Math.min(completedWeek(s), s.league.settings.playoff_week_start - 1)
  ) {
    for (const row of rows) {
      const st = s.rosters.find((r) => r.roster_id === row.id)!.settings;
      row.wins = st.wins || 0;
      row.losses = st.losses || 0;
      row.ties = st.ties || 0;
      row.games = row.wins + row.losses + row.ties;
      row.pf = (st.fpts || 0) + (st.fpts_decimal || 0) / 100;
      row.pa = (st.fpts_against || 0) + (st.fpts_against_decimal || 0) / 100;
    }
  }
  for (const r of rows) {
    r.pf = round(r.pf);
    r.pa = round(r.pa);
    const n = r.allPlayWins + r.allPlayLosses + r.allPlayTies;
    r.luck = round(
      r.wins +
        r.ties / 2 -
        (n ? ((r.allPlayWins + r.allPlayTies / 2) / n) * r.games : 0),
    );
  }
  return rankStandings(rows);
}
export function weekPool(s: Season, w: number) {
  const p: Record<string, number | null> = {};
  const conflicts: string[] = [];
  for (const m of s.weeks[w] || [])
    for (const [id, v] of Object.entries(m.players_points || {})) {
      if (p[id] !== undefined && p[id] !== v) conflicts.push(id);
      p[id] = v;
    }
  for (const id of conflicts) p[id] = null;
  return { points: p, conflicts };
}
export function lineupReport(
  s: Season,
  w: number,
  id: number,
  players: Record<string, Player>,
) {
  const m = s.weeks[w]?.find((m) => m.roster_id === id);
  if (!m) return null;
  const optimal = optimize(m.players, slots(s), weekPool(s, w).points, players);
  return {
    week: w,
    rosterId: id,
    actual: score(m),
    optimal,
    regret:
      optimal.complete && score(m) !== null
        ? round(optimal.points! - score(m)!)
        : null,
    audit: scoreAudit(m),
    caveat:
      "Historical taxi/IR membership is unknown. Optimal uses all players listed in that weekly matchup; it is an observed-pool ceiling, not certified Sleeper Max PF.",
  };
}
export function identityMap(s: Snapshot) {
  const result = new Map<
    string,
    {
      userId: string;
      seasons: { season: string; rosterId: number; name: string }[];
      needsConfirmation: boolean;
    }
  >();
  for (const season of s.seasons)
    for (const r of season.rosters) {
      if (!r.owner_id) continue;
      const entry = result.get(r.owner_id) || {
        userId: r.owner_id,
        seasons: [],
        needsConfirmation: false,
      };
      entry.seasons.push({
        season: season.league.season,
        rosterId: r.roster_id,
        name: teamName(season, r.roster_id),
      });
      entry.needsConfirmation =
        entry.seasons.filter((x) => x.season === season.league.season).length >
        1;
      result.set(r.owner_id, entry);
    }
  return [...result.values()];
}
export function winSwings(
  before: { week: number; team: number; opponent: number }[],
  after: { week: number; team: number; opponent: number }[],
) {
  let gained = 0,
    lost = 0,
    tieDelta = 0,
    points = 0;
  const weeks = before.flatMap((a) => {
    const b = after.find((b) => b.week === a.week);
    if (!b) return [];
    const old = Math.sign(a.team - a.opponent),
      next = Math.sign(b.team - b.opponent);
    if (old <= 0 && next > 0) gained++;
    if (old > 0 && next <= 0) lost++;
    tieDelta += Number(next === 0) - Number(old === 0);
    points += b.team - a.team;
    return [
      {
        week: a.week,
        oldResult: old,
        newResult: next,
        pointDelta: round(b.team - a.team),
      },
    ];
  });
  return {
    gained,
    lost,
    net: gained - lost,
    tieDelta,
    points: round(points),
    weeks,
    label: "Modeled hypothetical; not recorded W/L",
  };
}
export function rivalry(s: Season, a: number, b: number) {
  return Object.entries(s.weeks).flatMap(([w, ms]) =>
    pairs(ms)
      .filter(
        (pair) =>
          pair.some((m) => m.roster_id === a) &&
          pair.some((m) => m.roster_id === b),
      )
      .map((pair) => ({
        week: +w,
        a: score(pair.find((m) => m.roster_id === a)!),
        b: score(pair.find((m) => m.roster_id === b)!),
        final: +w <= completedWeek(s),
      })),
  );
}
