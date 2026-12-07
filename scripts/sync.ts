import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { z } from "zod";
import { db, dataDir } from "../server/store.ts";
import type {
  Snapshot,
  Source,
  Season,
  Player,
  MarketRow,
  Transaction,
} from "../shared/types.ts";
const rawDir = path.join(dataDir, "raw");
fs.mkdirSync(rawDir, { recursive: true });
const cacheDir = path.join(dataDir, "cache");
fs.mkdirSync(cacheDir, { recursive: true });
const sources: Source[] = [];
let calls = 0;
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const leagueSchema = z
  .object({
    league_id: z.string(),
    season: z.string(),
    roster_positions: z.array(z.string()),
    settings: z.record(z.string(), z.number()),
    scoring_settings: z.record(z.string(), z.number()),
    total_rosters: z.number(),
  })
  .passthrough();
async function get(url: string, ttl = 0): Promise<any> {
  const cache = path.join(cacheDir, hash(url) + ".json");
  if (fs.existsSync(cache) && Date.now() - fs.statSync(cache).mtimeMs < ttl) {
    const c = JSON.parse(fs.readFileSync(cache, "utf8"));
    if (c.source.encoding === "original-response-utf8") {
      sources.push(c.source);
      return c.data;
    }
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      await sleep(400);
      const response = await fetch(url, {
        signal: AbortSignal.timeout(30000),
        headers: {
          "User-Agent": "DynastyNexus/4 private noncommercial league dashboard",
        },
      });
      calls++;
      if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
      const body = await response.text();
      const data = (JSON.parse as any)(
        body,
        (_key: string, value: unknown, context?: { source: string }) =>
          typeof value === "number" &&
          Number.isInteger(value) &&
          !Number.isSafeInteger(value) &&
          context
            ? context.source
            : value,
      );
      const sha = hash(body);
      const fetchedAt = new Date().toISOString();
      const file = path.join(rawDir, sha + ".json");
      if (!fs.existsSync(file)) fs.writeFileSync(file, body, { flag: "wx" });
      db.prepare("INSERT OR IGNORE INTO sources VALUES(?,?,?,?)").run(
        sha,
        url,
        fetchedAt,
        body,
      );
      const source: Source = {
        url,
        sha256: sha,
        fetchedAt,
        path: "data/raw/" + sha + ".json",
        encoding: "original-response-utf8",
      };
      sources.push(source);
      fs.writeFileSync(cache, JSON.stringify({ source, data }));
      return data;
    } catch (e) {
      if (attempt === 3) throw e;
      await sleep(1000 * 2 ** attempt);
    }
  }
  throw Error("Unreachable");
}
const api = (p: string, ttl = 0) => get("https://api.sleeper.app/v1/" + p, ttl);
async function main() {
  const state = await api("state/nfl");
  const seasons: Season[] = [];
  const seen = new Set<string>();
  const queue = ["1326664980761686016", "1258178785254047744"];
  while (queue.length) {
    const id = queue.shift()!;
    if (seen.has(id)) continue;
    seen.add(id);
    const league = await api("league/" + id);
    leagueSchema.parse(league);
    if (league.previous_league_id) queue.push(league.previous_league_id);
    console.log(`Collecting ${league.season}: ${league.name}`);
    const rosters = await api(`league/${id}/rosters`);
    const users = (await api(`league/${id}/users`)).map((u: any) => ({
      user_id: u.user_id,
      display_name: u.display_name,
      avatar: u.avatar,
      metadata: { team_name: u.metadata?.team_name },
    }));
    if (!Array.isArray(rosters) || rosters.length !== league.total_rosters)
      throw Error("Roster coverage mismatch " + id);
    const weeks: Season["weeks"] = {};
    const tx = new Map<string, Transaction>();
    const historic = league.status === "complete";
    for (let w = 0; w <= 18; w++) {
      if (w > 0) {
        const rows = await api(
          `league/${id}/matchups/${w}`,
          historic ? 86400000 : 0,
        );
        if (!Array.isArray(rows)) throw Error("Invalid weekly matchups");
        weeks[w] = rows;
      }
      const transactions = await api(
        `league/${id}/transactions/${w}`,
        historic ? 86400000 : 0,
      );
      if (!Array.isArray(transactions)) throw Error("Invalid transactions");
      for (const t of transactions) tx.set(t.transaction_id, t);
    }
    const drafts = await api(`league/${id}/drafts`);
    for (const d of drafts) {
      Object.assign(
        d,
        await api(`draft/${d.draft_id}`, historic ? 86400000 : 0),
      );
      d.picks = await api(`draft/${d.draft_id}/picks`, historic ? 86400000 : 0);
      d.tradedPicks = await api(`draft/${d.draft_id}/traded_picks`);
    }
    const season = {
      league,
      rosters,
      users,
      weeks,
      transactions: [...tx.values()].sort((a, b) => a.created - b.created),
      drafts,
      tradedPicks: await api(`league/${id}/traded_picks`),
      winnersBracket: await api(`league/${id}/winners_bracket`),
      losersBracket: await api(`league/${id}/losers_bracket`),
    };
    seasons.push(season);
  }
  const allPlayers = await api("players/nfl", 86400000);
  const players: Record<string, Player> = {};
  for (const [id, p] of Object.entries(allPlayers) as [string, any][]) {
    players[id] = {
      player_id: id,
      full_name:
        p.full_name ||
        [p.first_name, p.last_name].filter(Boolean).join(" ") ||
        id,
      position: p.position || "?",
      fantasy_positions: p.fantasy_positions || [p.position].filter(Boolean),
      team: p.team || null,
      status: p.status || "Unknown",
      injury_status: p.injury_status || null,
      age: p.age ?? null,
      years_exp: p.years_exp ?? null,
    };
  }
  const market: Snapshot["market"] = {
    status: "unavailable",
    fetchedAt: null,
    baseline: "12-team Superflex PPR; league is half-PPR",
    attribution: "Values by TheTradeCalc",
    url: "https://thetradecalc.com",
    rows: [],
  };
  try {
    const raw = await get(
      "https://thetradecalc.com/api/v1/values?mode=dynasty",
      600000,
    );
    fs.writeFileSync(
      path.join(dataDir, "market-source.json"),
      JSON.stringify(raw, null, 2),
    );
    market.rawShape = JSON.stringify(raw).slice(0, 300);
    const list = Array.isArray(raw)
      ? raw
      : raw.values || raw.players || raw.data;
    if (!Array.isArray(list))
      throw Error(
        "Unrecognized documented provider schema; inspect market-source.json",
      );
    market.rows = list
      .map((r: any): MarketRow => ({
        id: String(r.sleeper_id ?? r.sleeperId ?? r.player_id ?? r.id ?? ""),
        name: r.name ?? r.player_name ?? r.player ?? "",
        value: Number(r.value ?? r.dynasty_value),
        position: r.position,
        rank: r.rank,
      }))
      .filter((r) => r.name && Number.isFinite(r.value));
    if (!market.rows.length) throw Error("No valid market values");
    market.status = "available";
    market.fetchedAt = sources.at(-1)!.fetchedAt;
  } catch (e) {
    market.error = String(e);
  }
  const coverage = [
    "Official fantasy points are from Sleeper weekly matchups. Raw NFL box-score stats, event finalization, future projections and official injury/bye schedules are not returned by the documented API.",
    "Historical weekly rosters and ordered starters come from matchups, not current rosters. Historical reserve/taxi membership is unavailable.",
    "Transactions are queried for weeks 0–18; off-platform or deleted history cannot be certified.",
    "League tiebreaker, playoff reseeding and lottery interpretation require administrator verification.",
  ];
  const contentHash = hash(
    JSON.stringify({
      state,
      seasons,
      players,
      market: { ...market, fetchedAt: null, rawShape: undefined },
      sources: sources.map((s) => ({ url: s.url, sha256: s.sha256 })),
    }),
  );
  const snapshot: Snapshot = {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    contentHash,
    state,
    seasons,
    players,
    sources,
    market,
    coverage,
  };
  db.exec("BEGIN");
  try {
    for (const s of seasons) {
      db.prepare("INSERT OR REPLACE INTO seasons VALUES(?,?,?)").run(
        s.league.league_id,
        s.league.season,
        JSON.stringify(s),
      );
      for (const [w, rows] of Object.entries(s.weeks))
        for (const row of rows)
          db.prepare("INSERT OR REPLACE INTO matchups VALUES(?,?,?,?)").run(
            s.league.league_id,
            +w,
            row.roster_id,
            JSON.stringify(row),
          );
      for (const t of s.transactions)
        db.prepare("INSERT OR REPLACE INTO transactions VALUES(?,?,?)").run(
          s.league.league_id,
          t.transaction_id,
          JSON.stringify(t),
        );
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  const dest = path.join(dataDir, "snapshot.json");
  const previous = fs.existsSync(dest)
    ? JSON.parse(fs.readFileSync(dest, "utf8"))
    : null;
  if (previous?.contentHash !== contentHash) {
    fs.writeFileSync(dest + ".tmp", JSON.stringify(snapshot));
    fs.renameSync(dest + ".tmp", dest);
    fs.writeFileSync(
      path.join(dataDir, "manifest.json"),
      JSON.stringify(
        {
          schemaVersion: 1,
          updatedAt: snapshot.updatedAt,
          contentHash,
          seasons: seasons.map((s) => ({
            season: s.league.season,
            leagueId: s.league.league_id,
            weeks: Object.values(s.weeks).filter((x) => x.length).length,
            transactions: s.transactions.length,
          })),
          sources,
          coverage,
        },
        null,
        2,
      ),
    );
    console.log("Published last-good snapshot " + contentHash.slice(0, 12));
  } else console.log("No source content changes; snapshot unchanged");
  fs.writeFileSync(
    path.join(dataDir, "sync-status.json"),
    JSON.stringify({
      status: "success",
      checkedAt: new Date().toISOString(),
      calls,
    }),
  );
  console.log(
    JSON.stringify({
      calls,
      seasons: seasons.map((s) => s.league.season),
      players: Object.keys(players).length,
      market: market.status,
    }),
  );
}
main().catch((e) => {
  fs.writeFileSync(
    path.join(dataDir, "sync-status.json"),
    JSON.stringify({
      status: "failed",
      checkedAt: new Date().toISOString(),
      error: String(e),
    }),
  );
  console.error(e);
  process.exitCode = 1;
});
