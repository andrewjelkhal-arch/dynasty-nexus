import {
  completedWeek,
  mean,
  pairs,
  rankStandings,
  score,
  standings,
  round,
} from "./analytics.ts";
import {
  MODEL_VERSION,
  type Season,
  type Rules,
  type Standing,
} from "./types.ts";
export const DEFAULT_RULES: Rules = {
  validated: false,
  tiebreaker: "wins-pf",
  divisions: false,
  reseed: false,
  note: "Assumed Sleeper default: record, PF, higher PA, then random tied ordering; standard fixed bracket. Commissioner custom seeding and reseeding are unverified.",
};
export function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function distribution(s: Season, through: number) {
  const all = standings(s, through, false),
    league = all.flatMap((r) => r.recent),
    mu = mean(league);
  const pooled = all.flatMap((r) => r.recent.map((v) => v - mean(r.recent)));
  return {
    all,
    pool: pooled,
    teams: new Map(
      all.map((r) => [
        r.id,
        {
          n: r.recent.length,
          mean:
            (r.recent.reduce((a, b) => a + b, 0) + 4 * mu) /
            (r.recent.length + 4),
          residuals: r.recent.map((v) => v - mean(r.recent)),
        },
      ]),
    ),
  };
}
function draw(
  d: ReturnType<typeof distribution>,
  id: number,
  rng: () => number,
) {
  const t = d.teams.get(id)!;
  const own = rng() < t.n / (t.n + 8);
  const pool = own && t.residuals.length ? t.residuals : d.pool;
  return round(t.mean + pool[Math.floor(rng() * pool.length)]);
}
export function calibration(s: Season) {
  const forecasts: {
    week: number;
    a: number;
    b: number;
    p: number;
    outcome: number;
  }[] = [];
  for (
    let w = 7;
    w <= Math.min(completedWeek(s), s.league.settings.playoff_week_start - 1);
    w++
  ) {
    const d = distribution(s, w - 1),
      rng = random(2026000 + w);
    for (const [a, b] of pairs(s.weeks[w] || [])) {
      if (score(a) === null || score(b) === null) continue;
      let wins = 0;
      for (let i = 0; i < 2000; i++) {
        const x = draw(d, a.roster_id, rng),
          y = draw(d, b.roster_id, rng);
        wins += x > y ? 1 : x === y ? 0.5 : 0;
      }
      forecasts.push({
        week: w,
        a: a.roster_id,
        b: b.roster_id,
        p: wins / 2000,
        outcome: score(a)! > score(b)! ? 1 : score(a) === score(b) ? 0.5 : 0,
      });
    }
  }
  return {
    n: forecasts.length,
    brier: forecasts.length
      ? mean(forecasts.map((f) => (f.p - f.outcome) ** 2))
      : null,
    baselineBrier: forecasts.length
      ? mean(forecasts.map((f) => (0.5 - f.outcome) ** 2))
      : null,
    bins: Array.from({ length: 5 }, (_, i) => {
      const rows = forecasts.filter(
        (f) => f.p >= i / 5 && (f.p < (i + 1) / 5 || (i === 4 && f.p === 1)),
      );
      return {
        low: i / 5,
        high: (i + 1) / 5,
        n: rows.length,
        predicted: rows.length ? mean(rows.map((f) => f.p)) : null,
        observed: rows.length ? mean(rows.map((f) => f.outcome)) : null,
      };
    }),
    forecasts,
    method:
      "Rolling-origin pre-week forecasts; each forecast trains only on prior completed weeks of the same season. 2,000 draws/matchup; 50/50 baseline. Small sample, not externally validated.",
  };
}
export type Scenario = {
  week: number;
  matchupId: number;
  winner?: number;
  delta?: Record<string, number>;
};
export function rankBounds(
  rows: Standing[],
  schedule: { a: number; b: number }[],
) {
  const remaining = (id: number) =>
    schedule.filter((m) => m.a === id || m.b === id).length;
  return rows.map((r) => {
    const min = r.wins + r.ties / 2,
      max = min + remaining(r.id);
    const better = rows.filter(
      (o) => o.id !== r.id && o.wins + o.ties / 2 > max,
    ).length;
    const couldBeBetter = rows.filter(
      (o) => o.id !== r.id && o.wins + o.ties / 2 + remaining(o.id) >= min,
    ).length;
    return { id: r.id, best: 1 + better, worst: 1 + couldBeBetter };
  });
}
export function simulateSeason(
  s: Season,
  rules: Rules = DEFAULT_RULES,
  n = 10000,
  seed = 2026,
  scenarios: Scenario[] = [],
) {
  if (!Number.isInteger(n) || n < 100 || n > 50000)
    throw Error("Use 100–50,000 simulations");
  if (
    s.league.status === "complete" ||
    completedWeek(s) >= s.league.settings.playoff_week_start
  )
    return {
      status: "unavailable" as const,
      reason:
        "Postseason has started or finished. This pre-week regular-season model does not condition on played playoff games. View the recorded bracket in League history.",
      model: MODEL_VERSION,
    };
  const through = Math.min(
      completedWeek(s),
      s.league.settings.playoff_week_start - 1,
    ),
    end = s.league.settings.playoff_week_start - 1,
    base = standings(s, through),
    d = distribution(s, through);
  const unsupported =
    rules.divisions ||
    s.league.settings.divisions ||
    s.league.settings.league_average_match ||
    s.league.settings.best_ball ||
    s.league.settings.playoff_round_type;
  if (unsupported)
    return {
      status: "unavailable" as const,
      reason:
        "Divisions, median games, best ball or multi-week playoff rounds are not supported by this model. No substituted odds.",
      model: MODEL_VERSION,
    };
  if (d.all.some((t) => t.recent.length < 6))
    return {
      status: "unavailable" as const,
      reason: "At least six completed team scores per team are required.",
      model: MODEL_VERSION,
    };
  const schedule: { week: number; matchupId: number; a: number; b: number }[] =
    [];
  for (let w = through + 1; w <= end; w++) {
    const games = pairs(s.weeks[w] || []);
    if (games.length !== s.rosters.length / 2)
      return {
        status: "unavailable" as const,
        reason: `Official schedule incomplete for week ${w}.`,
        model: MODEL_VERSION,
      };
    for (const [a, b] of games)
      schedule.push({
        week: w,
        matchupId: a.matchup_id!,
        a: a.roster_id,
        b: b.roster_id,
      });
  }
  for (const c of scenarios) {
    const m = schedule.find(
      (m) => m.week === c.week && m.matchupId === c.matchupId,
    );
    if (!m || (c.winner !== undefined && c.winner !== m.a && c.winner !== m.b))
      throw Error("Scenario must match an actual remaining scheduled game");
    if (
      c.delta &&
      Object.entries(c.delta).some(
        ([id, v]) =>
          ![m.a, m.b].includes(+id) || !Number.isFinite(v) || Math.abs(v) > 150,
      )
    )
      throw Error(
        "Score swing must be finite, within ±150, and belong to this matchup",
      );
  }
  const count = s.league.settings.playoff_teams;
  if (count < 2 || count > 8)
    return {
      status: "unavailable" as const,
      reason: "Supported brackets have 2–8 playoff teams.",
      model: MODEL_VERSION,
    };
  const bracketSize = 2 ** Math.ceil(Math.log2(count)),
    byes = bracketSize - count;
  const counts = new Map(
    base.map((r) => [
      r.id,
      {
        id: r.id,
        name: r.name,
        seeds: Array(base.length).fill(0) as number[],
        playoff: 0,
        bye: 0,
        title: 0,
      },
    ]),
  );
  const rng = random(seed);
  const games = schedule.map((m) => ({ ...m, aWins: 0, ties: 0 }));
  for (let run = 0; run < n; run++) {
    const rows = base.map((r) => ({ ...r })),
      map = new Map(rows.map((r) => [r.id, r]));
    for (const m of games) {
      let x = draw(d, m.a, rng),
        y = draw(d, m.b, rng);
      const c = scenarios.find(
        (c) => c.week === m.week && c.matchupId === m.matchupId,
      );
      if (c) {
        x += c.delta?.[m.a] || 0;
        y += c.delta?.[m.b] || 0;
        if (c.winner !== undefined) {
          if (c.winner === m.a && x <= y) {
            [x, y] = [Math.max(x, y) + 0.01, Math.min(x, y)];
          }
          if (c.winner === m.b && y <= x) {
            [x, y] = [Math.min(x, y), Math.max(x, y) + 0.01];
          }
        }
      }
      const a = map.get(m.a)!,
        b = map.get(m.b)!;
      a.games++;
      b.games++;
      a.pf += x;
      a.pa += y;
      b.pf += y;
      b.pa += x;
      if (x > y) {
        a.wins++;
        b.losses++;
        m.aWins++;
      } else if (y > x) {
        b.wins++;
        a.losses++;
      } else {
        a.ties++;
        b.ties++;
        m.ties++;
      }
    }
    const ranked = rankStandings(rows, rng);
    ranked.forEach((r, i) => {
      const c = counts.get(r.id)!;
      c.seeds[i]++;
      if (i < count) c.playoff++;
      if (i < byes) c.bye++;
    });
    // Standard seed order: 1v8,4v5,2v7,3v6. Missing seeds create actual byes.
    const orders: Record<number, number[]> = {
      2: [1, 2],
      4: [1, 4, 2, 3],
      8: [1, 8, 4, 5, 2, 7, 3, 6],
    };
    let bracket: (number | null)[] = orders[bracketSize].map((i) =>
      i <= count ? ranked[i - 1].id : null,
    );
    const seeds = new Map(ranked.map((r, i) => [r.id, i]));
    while (bracket.length > 1) {
      const winners: number[] = [];
      for (let i = 0; i < bracket.length; i += 2) {
        const a = bracket[i],
          b = bracket[i + 1];
        if (a === null) {
          if (b !== null) winners.push(b);
          continue;
        }
        if (b === null) {
          winners.push(a);
          continue;
        }
        const x = draw(d, a, rng),
          y = draw(d, b, rng);
        winners.push(
          x > y ? a : y > x ? b : seeds.get(a)! < seeds.get(b)! ? a : b,
        );
      }
      if (rules.reseed && winners.length > 2) {
        winners.sort((a, b) => seeds.get(a)! - seeds.get(b)!);
        bracket = [];
        while (winners.length) {
          bracket.push(winners.shift()!);
          if (winners.length) bracket.push(winners.pop()!);
        }
      } else bracket = winners;
    }
    if (bracket[0] != null) counts.get(bracket[0])!.title++;
  }
  const bounds = rankBounds(base, schedule);
  const rows = [...counts.values()].map((r) => {
    const bound = bounds.find((b) => b.id === r.id)!;
    return {
      ...r,
      seeds: r.seeds.map((v) => v / n),
      playoff: r.playoff / n,
      bye: r.bye / n,
      title: r.title / n,
      bounds: bound,
      clinched: rules.validated && bound.worst <= count,
      eliminated: rules.validated && bound.best > count,
      clinchedFirst: rules.validated && bound.worst === 1,
    };
  });
  return {
    status: "available" as const,
    kind: "projection" as const,
    model: MODEL_VERSION,
    n,
    seed,
    throughWeek: through,
    calculatedAt: new Date().toISOString(),
    rules,
    rows,
    games: games.map((g) => ({ ...g, pA: (g.aWins + g.ties / 2) / n })),
    calibration: calibration(s),
    samples: d.all.map((r) => ({
      id: r.id,
      n: r.recent.length,
      mean: d.teams.get(r.id)!.mean,
    })),
    monteCarloMax95Error: 1.96 * Math.sqrt(0.25 / n),
    limitations: [
      "PRE-WEEK baseline, not live odds. In-progress points are excluded because player finalization is unavailable.",
      "Empirical team residual bootstrap; means shrink toward league mean by four pseudo-weeks. Team residual pool weight n/(n+8); otherwise pooled residuals. These are declared heuristic choices, not fitted parameters.",
      "No player-level injury, bye, game-lock or cross-team correlation model. Historical team totals preserve only within-team variation. Not suitable for player injury/trade probability deltas.",
      "Future lineup decisions are approximated by each team’s historical submitted-lineup results; no hindsight optimization.",
      "A simulated 0% or 100% is not a clinch. Certification uses conservative record bounds and validated rules only.",
      "Fixed-winner scenarios swap sampled scores if needed; this is a hypothetical intervention, not conditional inference.",
      "Postseason title forecasts do not incorporate already-played playoff games; use recorded bracket for completed seasons.",
    ],
  };
}
export function lottery(
  weights: Record<string, number>,
  n = 10000,
  seed = 2026,
) {
  const entries = Object.entries(weights);
  if (
    entries.length < 2 ||
    entries.some(([, v]) => !Number.isFinite(v) || v <= 0)
  )
    throw Error("Provide positive confirmed weights for at least two teams");
  const rng = random(seed),
    rows = entries.map(([id]) => ({
      id,
      positions: Array(entries.length).fill(0) as number[],
    }));
  for (let run = 0; run < n; run++) {
    const remaining = [...entries];
    for (let pos = 0; remaining.length; pos++) {
      let t = rng() * remaining.reduce((s, [, v]) => s + v, 0),
        i = 0;
      while (i < remaining.length - 1 && t >= remaining[i][1])
        t -= remaining[i++][1];
      rows.find((r) => r.id === remaining[i][0])!.positions[pos]++;
      remaining.splice(i, 1);
    }
  }
  return {
    kind: "hypothetical",
    method:
      "Weighted sampling without replacement; administrator-supplied weights",
    n,
    seed,
    rows: rows.map((r) => ({ ...r, positions: r.positions.map((v) => v / n) })),
  };
}
