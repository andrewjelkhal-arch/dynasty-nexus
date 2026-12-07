import type { Snapshot, Season, Rules } from "./types.ts";
import { completedWeek, standings } from "./analytics.ts";

// Explicit field allowlist: never spread source objects or administrator free text here.
export function publicSnapshot(
  snapshot: Snapshot,
  season: Season,
  rules: Rules,
) {
  const weeks = Object.fromEntries(
    Object.entries(season.weeks).map(([week, rows]) => [
      week,
      rows.map((m) => ({
        roster_id: m.roster_id,
        matchup_id: m.matchup_id,
        points: m.points,
        custom_points: m.custom_points,
        starters: m.starters,
        players: m.players,
        players_points: m.players_points,
      })),
    ]),
  );
  const ids = new Set([
    ...season.rosters.flatMap((r) => r.players),
    ...Object.values(season.weeks).flatMap((rows) =>
      rows.flatMap((m) => m.players),
    ),
  ]);
  return {
    schemaVersion: 1,
    updatedAt: snapshot.updatedAt,
    source: "Sleeper documented API",
    finalizedThroughWeek: completedWeek(season),
    league: {
      id: season.league.league_id,
      season: season.league.season,
      scoring: season.league.scoring_settings,
      slots: season.league.roster_positions,
      playoffTeams: season.league.settings.playoff_teams,
      playoffStart: season.league.settings.playoff_week_start,
    },
    rules: {
      validated: rules.validated,
      tiebreaker: rules.tiebreaker,
      divisions: rules.divisions,
      reseed: rules.reseed,
      note: rules.validated
        ? "Administrator-confirmed rule flags. Free-text notes are private."
        : "Custom seeding and reseeding unverified. No definitive clinch claims.",
    },
    standings: standings(season).map((r) => ({
      id: r.id,
      name: `Roster ${r.id}`,
      wins: r.wins,
      losses: r.losses,
      ties: r.ties,
      pf: r.pf,
      pa: r.pa,
      maxPf: r.maxPf,
      allPlayWins: r.allPlayWins,
      allPlayLosses: r.allPlayLosses,
      allPlayTies: r.allPlayTies,
    })),
    teams: season.rosters.map((r) => ({
      rosterId: r.roster_id,
      players: r.players,
      starters: r.starters,
    })),
    weeks,
    players: Object.fromEntries(
      [...ids].map((id) => [
        id,
        {
          name: snapshot.players[id]?.full_name || id,
          positions: snapshot.players[id]?.fantasy_positions || [],
        },
      ]),
    ),
  };
}
export function publicView(
  data: ReturnType<typeof publicSnapshot>,
  view: string,
  params: { rosterId?: number; week?: number },
) {
  const context = {
    updatedAt: data.updatedAt,
    source: data.source,
    league: data.league,
    finalizedThroughWeek: data.finalizedThroughWeek,
  };
  if (view === "standings")
    return { ...context, rules: data.rules, standings: data.standings };
  if (view === "team") {
    const team = data.teams.find((t) => t.rosterId === params.rosterId);
    if (!team) throw Error("Unknown roster ID");
    return {
      ...context,
      team,
      players: Object.fromEntries(
        team.players.map((id) => [id, data.players[id]]),
      ),
    };
  }
  if (view === "week") {
    if (!params.week || !data.weeks[params.week]) throw Error("Unknown week");
    const rows = data.weeks[params.week];
    return {
      ...context,
      week: params.week,
      finalized: params.week <= data.finalizedThroughWeek,
      matchups: rows,
      players: Object.fromEntries(
        [...new Set(rows.flatMap((m) => m.players))].map((id) => [
          id,
          data.players[id],
        ]),
      ),
    };
  }
  if (view !== "league") throw Error("Unknown public view");
  return data;
}
export function publicHtml(data: ReturnType<typeof publicSnapshot>) {
  const escape = (value: unknown) =>
    String(value).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c]!,
    );
  const season = encodeURIComponent(data.league.season);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Dynasty Nexus · Verified league reference</title><style>body{font:16px/1.6 system-ui;background:#0c1220;color:#e6edf7;max-width:960px;margin:40px auto;padding:0 20px}a{color:#61e5c6}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:10px;border-bottom:1px solid #263448}.scroll{overflow:auto}small{color:#a3b0c5}h1{line-height:1.2}</style></head><body><h1>Dynasty Nexus · ${escape(data.league.season)}</h1><p>Read-only league facts. Source: ${escape(data.source)}. Updated <time>${escape(data.updatedAt)}</time>. Finalized through week ${data.finalizedThroughWeek}.</p><p>Teams use roster numbers. This reference contains no account credentials, owner names, administrator notes or private scenarios. A copied prompt does not grant additional tools or access.</p><p><a href="/public/league?season=${season}">Full JSON</a> · <a href="/public/standings?season=${season}">Standings JSON</a></p><h2>Standings</h2><div class="scroll"><table><thead><tr><th>Roster</th><th>W–L–T</th><th>PF</th><th>PA</th><th>Max PF</th></tr></thead><tbody>${data.standings.map((r) => `<tr><td><a href="/public/team?season=${season}&amp;rosterId=${r.id}">${r.name}</a></td><td>${r.wins}–${r.losses}–${r.ties}</td><td>${r.pf.toFixed(2)}</td><td>${r.pa.toFixed(2)}</td><td>${r.maxPf?.toFixed(2) ?? "Unavailable"}</td></tr>`).join("")}</tbody></table></div><h2>Verified scoring</h2><p>${data.league.slots.map(escape).join(" · ")}</p><div class="scroll"><table><thead><tr><th>Scoring key</th><th>Points</th></tr></thead><tbody>${Object.entries(
    data.league.scoring,
  )
    .map(
      ([key, value]) =>
        `<tr><td>${escape(key)}</td><td>${escape(value)}</td></tr>`,
    )
    .join(
      "",
    )}</tbody></table></div><p>${escape(data.rules.note)}</p><h2>Weekly records</h2><p>${Object.keys(
    data.weeks,
  )
    .map(
      (week) =>
        `<a href="/public/week?season=${season}&amp;week=${encodeURIComponent(week)}">Week ${escape(week)}</a>`,
    )
    .join(
      " · ",
    )}</p><p><small>Later weeks may contain unfinalized or empty records. Missing points are unknown, not zero. These are observations, not predictions or guarantees.</small></p></body></html>`;
}
