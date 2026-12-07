import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createHash } from "node:crypto";
import {
  completedWeek,
  eligible,
  identityMap,
  lineupReport,
  optimize,
  pairs,
  playerScore,
  rankStandings,
  round,
  score,
  scoreAudit,
  slots,
  standings,
  statScore,
  winSwings,
} from "../shared/analytics.ts";
import {
  calibration,
  DEFAULT_RULES,
  lottery,
  random,
  rankBounds,
  simulateSeason,
} from "../shared/probability.ts";
import {
  draftWhatIf,
  pickInventory,
  pickProvenance,
  replay,
  simulateTrade,
  valueFor,
} from "../shared/trades.ts";
import { memberPrompt } from "../shared/prompt.ts";
import type {
  Matchup,
  Player,
  Season,
  Snapshot,
  Standing,
} from "../shared/types.ts";
const snapshot: Snapshot = JSON.parse(
  fs.readFileSync("data/snapshot.json", "utf8"),
);
test("source archives retain exact response bytes and safe original large IDs", () => {
  for (const source of snapshot.sources) {
    assert.equal(source.encoding, "original-response-utf8");
    assert.equal(createHash("sha256").update(fs.readFileSync(source.path)).digest("hex"), source.sha256);
  }
  for (const season of snapshot.seasons) {
    for (const draft of season.drafts) {
      for (const pick of draft.tradedPicks as any[]) {
        if (pick.draft_id) assert.equal(String(pick.draft_id), draft.draft_id);
      }
    }
  }
});
const current = snapshot.seasons.find((s) => s.league.season === "2026")!,
  previous = snapshot.seasons.find((s) => s.league.season === "2025")!;
// Immutable observed season state keeps scenario regression tests valid after the live season advances.
const forecastFixture: Season = JSON.parse(fs.readFileSync('tests/fixtures/2026-through-week12.json','utf8')).season;
const player = (id: string, pos: string): Player => ({
  player_id: id,
  full_name: id,
  position: pos,
  fantasy_positions: [pos],
  team: "TST",
  status: "Active",
  injury_status: null,
  age: 25,
  years_exp: 2,
});
const matchup = (
  points: number | null,
  custom_points: number | null = null,
): Matchup => ({
  roster_id: 1,
  matchup_id: 1,
  points,
  custom_points,
  starters: ["a"],
  players: ["a"],
  players_points: { a: points },
});
test("missing score remains unknown; true zero and negative score remain numbers", () => {
  assert.equal(playerScore(matchup(null), "a"), null);
  assert.equal(playerScore(matchup(0), "a"), 0);
  assert.equal(playerScore(matchup(-3), "a"), -3);
  assert.equal(playerScore(matchup(5), "not-rostered"), null);
  assert.equal(score(matchup(null)), null);
});
test("commissioner override including zero overrides recorded total", () => {
  assert.equal(score(matchup(10, 0)), 0);
  assert.equal(score(matchup(10, -2)), -2);
  const a = scoreAudit(matchup(10, 12));
  assert.equal(a.starterSum, 10);
  assert.equal(a.official, 12);
  assert.equal(a.override, 12);
});
test("stat scoring applies supplied league weights, negatives, K and DEF independently", () => {
  assert.equal(
    statScore(
      { pass_yd: 250, pass_td: 2, pass_int: 1 },
      { pass_yd: 0.04, pass_td: 4, pass_int: -2 },
    ).points,
    16,
  );
  assert.equal(
    statScore(
      { fgm_40_49: 2, xpm: 3, fgmiss: 1 },
      { fgm_40_49: 3.8, xpm: 1, fgmiss: -1 },
    ).points,
    9.6,
  );
  assert.equal(
    statScore(
      { sack: 4, int: 1, pts_allow_35p: 1 },
      { sack: 1, int: 2, pts_allow_35p: -4 },
    ).points,
    2,
  );
  assert.equal(statScore({ rec: 2 }, { rec: 0.5, rec_yd: 0.1 }).points, null);
});
test("assignment optimization solves QB/SF and scarce flex without duplicate players", () => {
  const players = {
    q: player("q", "QB"),
    q2: player("q2", "QB"),
    r: player("r", "RB"),
    r2: player("r2", "RB"),
    w: player("w", "WR"),
    w2: player("w2", "WR"),
    t: player("t", "TE"),
    w3: player("w3", "WR"),
    r3: player("r3", "RB"),
  };
  const points = {
    q: 30,
    q2: 26,
    r: 16,
    r2: 13,
    w: 25,
    w2: 18,
    t: 12,
    w3: 20,
    r3: 5,
  };
  const a = optimize(
    Object.keys(players),
    ["QB", "RB", "RB", "WR", "WR", "TE", "FLEX", "SUPER_FLEX"],
    points,
    players,
  );
  assert.equal(a.points, 160);
  assert.equal(new Set(a.lineup).size, 8);
  assert.equal(a.lineup[7], "q2");
  a.lineup.forEach((id, i) =>
    assert.ok(
      eligible(
        ["QB", "RB", "RB", "WR", "WR", "TE", "FLEX", "SUPER_FLEX"][i],
        players[id as keyof typeof players],
      ),
    ),
  );
});
test("missing, excluded reserve/bye and negative points do not create illegal filler players", () => {
  const ps = {
    a: player("a", "QB"),
    b: player("b", "QB"),
    c: player("c", "RB"),
  };
  assert.equal(optimize(["a", "b"], ["QB"], { a: -2, b: -1 }, ps).points, -1);
  const x = optimize(["a", "b"], ["QB"], { a: 10, b: null }, ps, ["a"]);
  assert.equal(x.points, null);
  assert.equal(x.complete, false);
  assert.deepEqual(x.missing, ["b"]);
});
test("equal optimization before/after is exactly symmetric for unchanged roster", () => {
  const m = current.weeks[1][0];
  const a = optimize(
    m.players,
    slots(current),
    m.players_points!,
    snapshot.players,
  );
  const b = optimize(
    [...m.players].reverse(),
    slots(current),
    m.players_points!,
    snapshot.players,
  );
  assert.equal(a.points, b.points);
});
test("blowout extra points do not become extra wins; opposing flips cancel", () => {
  const x = winSwings(
    [
      { week: 1, team: 150, opponent: 80 },
      { week: 2, team: 90, opponent: 100 },
      { week: 3, team: 105, opponent: 100 },
    ],
    [
      { week: 1, team: 200, opponent: 80 },
      { week: 2, team: 110, opponent: 100 },
      { week: 3, team: 95, opponent: 100 },
    ],
  );
  assert.equal(x.gained, 1);
  assert.equal(x.lost, 1);
  assert.equal(x.net, 0);
  assert.equal(x.points, 60);
  const tie = winSwings(
    [{ week: 1, team: 100, opponent: 100 }],
    [{ week: 1, team: 101, opponent: 100 }],
  );
  assert.equal(tie.gained, 1);
  assert.equal(tie.tieDelta, -1);
});
test("real two-season sources, stable identity coverage, settings changes and slot order", () => {
  assert.equal(current.league.total_rosters, 12);
  assert.equal(previous.league.total_rosters, 12);
  assert.equal(current.league.previous_league_id, previous.league.league_id);
  assert.equal(current.league.scoring_settings.rec, 0.5);
  assert.equal(current.league.settings.playoff_teams, 7);
  assert.equal(current.league.scoring_settings.fgm_40_49, 3.8);
  assert.equal(previous.league.scoring_settings.fgm_40_49, 3.4);
  assert.equal(identityMap(snapshot).length, 12);
  assert.ok(identityMap(snapshot).every((x) => x.seasons.length === 2));
  assert.equal(slots(current).length, 10);
  assert.equal(slots(current)[7], "SUPER_FLEX");
});
test("official completed-week starter totals reconcile for all 2025 and 2026 records or record explicit deviations", () => {
  let checked = 0;
  const differences: any[] = [];
  for (const s of snapshot.seasons)
    for (let w = 1; w <= completedWeek(s); w++)
      for (const m of s.weeks[w]) {
        const audit = scoreAudit(m);
        assert.notEqual(
          audit.starterSum,
          null,
          `${s.league.season} week ${w} roster ${m.roster_id} missing starter points`,
        );
        if (audit.difference !== 0)
          differences.push({
            season: s.league.season,
            week: w,
            roster: m.roster_id,
            difference: audit.difference,
            override: audit.override,
          });
        checked++;
      }
  assert.ok(checked >= 300);
  fs.mkdirSync("reports", { recursive: true });
  fs.writeFileSync(
    "reports/scoring-reconciliation.json",
    JSON.stringify(
      {
        checked,
        differences,
        scope:
          "Sleeper fantasy-point aggregation only. Raw box-score stat formula verification is unavailable.",
      },
      null,
      2,
    ),
  );
  assert.equal(differences.length, 0, JSON.stringify(differences));
});
test("historical roster pools are weekly and not replaced by current rosters", () => {
  const old = previous.weeks[1][0],
    now = current.rosters[0];
  assert.notDeepEqual(old.players, now.players);
  const r = lineupReport(previous, 1, old.roster_id, snapshot.players)!;
  assert.ok(
    r.optimal.lineup.every((id) => id === null || old.players.includes(id)),
  );
});
test("standings reconstruct recorded regular-season PF and W/L; all-play pairs balance", () => {
  for (const s of snapshot.seasons) {
    const computed = standings(s, Math.min(completedWeek(s), 14), false),
      official = standings(s);
    for (const a of computed) {
      const b = official.find((b) => b.id === a.id)!;
      assert.equal(a.wins, b.wins);
      assert.equal(a.losses, b.losses);
      assert.ok(
        Math.abs(a.pf - b.pf) <= 0.010000001,
        `PF discrepancy beyond one-cent source precision: ${a.id}`,
      );
      assert.ok(Math.abs(a.pa - b.pa) <= 0.010000001);
    }
    assert.equal(
      computed.reduce((n, r) => n + r.allPlayWins, 0),
      computed.reduce((n, r) => n + r.allPlayLosses, 0),
    );
  }
});
test("standings tie uses higher PA after equal record and PF", () => {
  const rows = standings(current)
    .slice(0, 2)
    .map((r, i) => ({
      ...r,
      wins: 7,
      losses: 5,
      ties: 0,
      games: 12,
      pf: 1500,
      pa: i ? 1600 : 1500,
    }));
  assert.equal(rankStandings(rows)[0].id, rows[1].id);
});
test("seeded random is reproducible", () => {
  const a = random(9),
    b = random(9);
  assert.deepEqual(
    Array.from({ length: 40 }, a),
    Array.from({ length: 40 }, b),
  );
});
test("real 10000-run seed, playoff, bye and title probabilities conserve mass", () => {
  const a = simulateSeason(forecastFixture, DEFAULT_RULES, 10000, 2026);
  assert.equal(a.status, "available");
  if (a.status !== "available") return;
  assert.equal(a.rows.length, 12);
  for (const r of a.rows) {
    assert.ok(Math.abs(r.seeds.reduce((a, b) => a + b, 0) - 1) < 1e-12);
    assert.equal(r.clinched, false);
    assert.equal(r.eliminated, false);
  }
  assert.ok(Math.abs(a.rows.reduce((a, b) => a + b.playoff, 0) - 7) < 1e-10);
  assert.ok(Math.abs(a.rows.reduce((a, b) => a + b.bye, 0) - 1) < 1e-10);
  assert.ok(Math.abs(a.rows.reduce((a, b) => a + b.title, 0) - 1) < 1e-10);
  const b = simulateSeason(forecastFixture, DEFAULT_RULES, 10000, 2026);
  assert.equal(b.status, "available");
  if (b.status === "available") assert.deepEqual(a.rows, b.rows);

});
test("rolling calibration includes held-out weeks only with actual Brier and baseline", () => {
  const c = calibration(forecastFixture);
  assert.equal(c.n, (completedWeek(forecastFixture) - 6) * 6);
  assert.ok(c.brier !== null && c.brier >= 0 && c.brier <= 1);
  assert.equal(c.baselineBrier, 0.25);
  assert.equal(
    c.bins.reduce((a, b) => a + b.n, 0),
    c.n,
  );
});
test("forced winner scenario and score swing are tied to real games; invalid opponent rejected", () => {
  const a = forecastFixture.weeks[13][0];
  const m = simulateSeason(forecastFixture, DEFAULT_RULES, 500, 9, [
    { week: 13, matchupId: a.matchup_id!, winner: a.roster_id },
  ]);
  assert.equal(m.status, "available");
  if (m.status === "available") {
    const g = m.games.find(
      (g) => g.week === 13 && g.matchupId === a.matchup_id,
    )!;
    assert.equal(g.a === a.roster_id ? g.pA : 1 - g.pA, 1);
  }
  assert.throws(() =>
    simulateSeason(forecastFixture, DEFAULT_RULES, 100, 9, [
      { week: 13, matchupId: a.matchup_id!, winner: 99 },
    ]),
  );
});
test("divisions/custom median scoring and missing future schedule fail closed", () => {
  const s = structuredClone(forecastFixture);
  s.league.settings.divisions = 2;
  assert.equal(simulateSeason(s).status, "unavailable");
  s.league.settings.divisions = 0;
  s.weeks[14] = [];
  assert.equal(simulateSeason(s).status, "unavailable");
});
test("mathematical record bounds certify first seed and elimination without simulated certainty", () => {
  const rows = standings(current).map((r, i) => ({
    ...r,
    wins: i === 0 ? 13 : i === 11 ? 0 : 5,
    ties: 0,
    losses: i === 0 ? 0 : i === 11 ? 13 : 8,
    games: 13,
  }));
  const schedule = Array.from({ length: 6 }, (_, i) => ({
    a: rows[i * 2].id,
    b: rows[i * 2 + 1].id,
  }));
  const b = rankBounds(rows, schedule);
  assert.equal(b.find((x) => x.id === rows[0].id)!.worst, 1);
  assert.equal(b.find((x) => x.id === rows[11].id)!.best, 12);
});
test("controlled final-week clinch yields exact 100/0 under validated rules", () => {
  const s = structuredClone(forecastFixture);
  s.league.settings.last_scored_leg = 13;
  s.league.settings.leg = 14;
  s.rosters.forEach((r, i) => {
    r.settings.wins = i === 0 ? 13 : i === 11 ? 0 : 5;
    r.settings.losses = i === 0 ? 0 : i === 11 ? 13 : 8;
    r.settings.ties = 0;
  });
  const m = simulateSeason(s, { ...DEFAULT_RULES, validated: true }, 1000, 6);
  assert.equal(m.status, "available");
  if (m.status === "available") {
    const lead = m.rows.find((x) => x.id === s.rosters[0].roster_id)!,
      last = m.rows.find((x) => x.id === s.rosters[11].roster_id)!;
    assert.equal(lead.seeds[0], 1);
    assert.equal(lead.clinchedFirst, true);
    assert.equal(last.playoff, 0);
    assert.equal(last.eliminated, true);
  }
});
test("weighted lottery is reproducible and positions conserve mass", () => {
  const a = lottery({ "1": 5, "2": 3, "3": 1 }, 10000, 5),
    b = lottery({ "1": 5, "2": 3, "3": 1 }, 10000, 5);
  assert.deepEqual(a, b);
  a.rows.forEach((r) =>
    assert.ok(Math.abs(r.positions.reduce((a, b) => a + b, 0) - 1) < 1e-10),
  );
  assert.ok(a.rows[0].positions[0] > 0.5);
  assert.throws(() => lottery({ "1": -1, "2": 5 }));
});
test("three-team and four-team trades preserve ownership, reject duplicate and unowned assets", () => {
  const ids = current.rosters
    .slice(0, 4)
    .map((r) => ({
      rid: r.roster_id,
      pid: r.players.find((p) => snapshot.players[p]?.position === "WR")!,
    }));
  for (const count of [3, 4]) {
    const assets = ids
      .slice(0, count)
      .map((x, i) => ({
        kind: "player" as const,
        id: x.pid,
        from: x.rid,
        to: ids[(i + 1) % count].rid,
      }));
    const r = simulateTrade(snapshot, current, assets);
    assert.equal(r.rows.length, count);
    assert.equal(
      r.rows.reduce((a, b) => a + b.beforeCount, 0),
      r.rows.reduce((a, b) => a + b.afterCount, 0),
    );
    assert.throws(() =>
      simulateTrade(snapshot, current, [...assets, assets[0]]),
    );
  }
  assert.throws(() =>
    simulateTrade(snapshot, current, [
      { kind: "player", id: ids[0].pid, from: ids[1].rid, to: ids[2].rid },
    ]),
  );
});
test("pick trades validate current ownership and withhold unpriced grades", () => {
  const pick = pickInventory(current)[0],
    to = current.rosters.find((r) => r.roster_id !== pick.owner)!.roster_id;
  const r = simulateTrade(snapshot, current, [
    { kind: "pick", id: pick.id, from: pick.owner, to },
  ]);
  assert.ok(r.rows.every((r) => r.grade === null));
  assert.throws(() =>
    simulateTrade(snapshot, current, [
      { kind: "pick", id: pick.id, from: to, to: pick.owner },
    ]),
  );
});
test("FAAB overflow and duplicate outgoing FAAB legs are rejected", () => {
  assert.throws(() =>
    simulateTrade(snapshot, current, [
      { kind: "faab", id: "1", from: 1, to: 2, amount: 1001 },
    ]),
  );
  assert.throws(() =>
    simulateTrade(snapshot, current, [
      { kind: "faab", id: "a", from: 1, to: 2, amount: 1 },
      { kind: "faab", id: "b", from: 1, to: 3, amount: 1 },
    ]),
  );
});
test("current player values use unique exact normalized name plus position; unknown absent", () => {
  const gibbs = Object.keys(snapshot.players).find(
    (id) => snapshot.players[id].full_name === "Jahmyr Gibbs",
  )!;
  assert.ok(valueFor(snapshot, gibbs)!.value > 0);
  assert.equal(valueFor(snapshot, "made-up"), null);
});
test("Gibbs raw transaction includes Brown and nine picks; original 2026 first resolves from raw slot map", () => {
  const gibbs = "9221",
    brown = "5859";
  const t = previous.transactions.find(
    (t) => t.type === "trade" && t.adds?.[gibbs],
  )!;
  assert.equal(t.transaction_id, "1296360546240598016");
  assert.equal(t.adds?.[brown], 2);
  assert.equal(t.adds?.[gibbs], 12);
  assert.equal(t.draft_picks.length, 9);
  const chain = pickProvenance(snapshot).find((p) => p.id === "2026:1:12")!;
  assert.equal(chain.selection?.pickNo, 8);
  assert.equal(chain.selection?.playerId, "13298");
  assert.equal(chain.selection?.selectedByRoster, 6);
  const own = pickProvenance(snapshot).find((p) => p.id === "2026:1:2")!;
  assert.equal(own.selection?.pickNo, 10);
  assert.equal(own.selection?.playerId, "13301");
});
test("draft what-if rejects already selected or unverified undrafted players", () => {
  const d = current.drafts[0];
  assert.throws(() =>
    draftWhatIf(snapshot, current, d.draft_id, 10, d.picks[7].player_id),
  );
  assert.throws(() => draftWhatIf(snapshot, current, d.draft_id, 1, "made-up"));
  const x = draftWhatIf(snapshot, current, d.draft_id, 8, d.picks[9].player_id);
  assert.equal(x.alternative.actualSelectedAt, 10);
  assert.equal(x.legalLineupImpact, null);
});
test("trade replay exposes incomplete lineage and does not claim draft player points", () => {
  const r = replay(snapshot, previous, "1296360546240598016");
  assert.equal(r.kind, "hypothetical");
  assert.equal(r.results.length, 2);
  assert.ok(r.limitations.some((x) => x.includes("cross-season")));
  for (const side of r.results)
    for (const w of side.weekly)
      assert.equal(new Set(w.withLineup).size, w.withLineup.length);
});
test("member prompt is standalone, impartial, explicit about source access and contains no placeholder or token", () => {
  const prompt = memberPrompt(snapshot, current, { rosterId: 1 });
  for (const term of [
    "impartial",
    "every trade party",
    "Missing is not zero",
    "No public Dynasty Nexus",
    "https://api.sleeper.app/v1/league/1326664980761686016",
    "No invented probabilities",
    "Never invent",
    "consolidation",
  ])
    assert.ok(prompt.toLowerCase().includes(term.toLowerCase()), term);
  assert.ok(!prompt.includes("{{"));
  assert.ok(!/Bearer |sk-[a-z0-9]/i.test(prompt));
  const withUrl = memberPrompt(
    snapshot,
    current,
    {},
    "https://example.org/public/league",
  );
  assert.ok(withUrl.includes("https://example.org/public/league"));
});
