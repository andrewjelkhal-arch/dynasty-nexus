import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { z } from "zod";
import {
  db,
  dataDir,
  setting,
  setSetting,
  audit,
  redeemInvite,
} from "./app-store.ts";
import {
  session,
  requireAuth,
  requireAdmin,
  requireManager,
  login,
  addUser,
  digest,
  type Account,
} from "./auth.ts";
import type { Snapshot, Season, Rules } from "../shared/types.ts";
import {
  identityMap,
  lineupReport,
  standings,
  teamName,
} from "../shared/analytics.ts";
import {
  DEFAULT_RULES,
  simulateSeason,
  lottery,
} from "../shared/probability.ts";
import {
  simulateTrade,
  replay,
  pickProvenance,
  draftWhatIf,
} from "../shared/trades.ts";
import { memberPrompt, PUBLIC_REPOSITORY_REFERENCE } from "../shared/prompt.ts";
import { publicSnapshot, publicView, publicHtml } from "../shared/public.ts";
const app = express();
app.disable("x-powered-by");
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "https://sleepercdn.com"],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  }),
);
app.use(express.json({ limit: "200kb" }));
app.use(session);
app.use(async (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && req.headers.origin) {
    const allowed =
      process.env.APP_ORIGIN || `http://127.0.0.1:${process.env.PORT || 4173}`;
    if (req.headers.origin !== allowed) {
      res.status(403).json({ error: "Origin rejected" });
      return;
    }
  }
  next();
});
app.use(
  "/api",
  rateLimit({
    windowMs: 60000,
    limit: 150,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  }),
);
const authLimiter = rateLimit({
  windowMs: 15 * 60000,
  limit: 20,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
let cached: Snapshot;
let cachedTime = 0;
function snapshot(): Snapshot {
  const file =
    process.env.NEXUS_SNAPSHOT_FILE || path.join(dataDir, "snapshot.json");
  if (!fs.existsSync(file)) throw Error("No snapshot; run npm run sync");
  const mtime = fs.statSync(file).mtimeMs;
  if (!cached || mtime !== cachedTime) {
    cached = JSON.parse(fs.readFileSync(file, "utf8"));
    cachedTime = mtime;
  }
  return cached;
}
function season(value: unknown): Season {
  const s = snapshot().seasons.find(
    (s) => s.league.season === String(value || snapshot().state.season),
  );
  if (!s) throw Error("Season not found");
  return s;
}
async function rules(s: Season) {
  return await setting("rules:" + s.league.season, DEFAULT_RULES);
}
async function visibleRules(s: Season, authenticated: boolean) {
  const value = await rules(s);
  return authenticated
    ? value
    : {
        ...value,
        note: "Administrator free-text notes are private. Confirm custom seeding before definitive clinch claims.",
      };
}
const id = z.coerce.number().int().min(1).max(100);
const week = z.coerce.number().int().min(1).max(18);
const tradeSchema = z.object({
  season: z.string().optional(),
  assets: z
    .array(
      z.object({
        kind: z.enum(["player", "pick", "faab"]),
        id: z.string().max(80),
        from: id,
        to: id,
        amount: z.number().int().positive().optional(),
      }),
    )
    .min(1)
    .max(50),
  weights: z
    .object({
      market: z.number().min(0).max(1),
      lineup: z.number().min(0).max(1),
    })
    .optional(),
  drops: z.record(z.string(), z.array(z.string()).max(25)).optional(),
});
const scenarioSchema = z.object({
  season: z.string().optional(),
  n: z.number().int().min(100).max(50000).default(10000),
  seed: z.number().int().default(2026),
  scenarios: z
    .array(
      z.object({
        week,
        matchupId: z.number().int(),
        winner: id.optional(),
        delta: z.record(z.string(), z.number().min(-150).max(150)).optional(),
      }),
    )
    .max(30)
    .default([]),
});
app.get("/api/health", async (_req, res) =>
  res.json({
    status: "ok",
    snapshotAvailable: fs.existsSync(
      process.env.NEXUS_SNAPSHOT_FILE || path.join(dataDir, "snapshot.json"),
    ),
    llmCalls: 0,
  }),
);
app.post("/api/auth/login", authLimiter, login);
app.post("/api/auth/join", authLimiter, async (req, res) => {
  const b = z
    .object({
      token: z.string().regex(/^[a-f0-9]{48}$/),
      username: z.string(),
      password: z.string().min(14).max(256),
    })
    .parse(req.body);
  try {
    await redeemInvite(digest(b.token), async (role, rosterId, run) => {
      await addUser(b.username, b.password, role, rosterId, run);
    });
    res.json({ ok: true });
  } catch (e) {
    res
      .status(403)
      .json({ error: e instanceof Error ? e.message : "Invite invalid" });
  }
});
app.get("/api/auth/me", async (req, res) =>
  res.json(
    req.account
      ? {
          id: req.account.id,
          username: req.account.username,
          role: req.account.role,
          roster_id: req.account.roster_id,
        }
      : null,
  ),
);
app.get("/api/access", async (_req, res) =>
  res.json({
    dashboardPublic: await setting("dashboardPublic", true),
  }),
);
app.post("/api/auth/logout", async (req, res) => {
  if (req.account)
    await db
      .prepare("DELETE FROM sessions WHERE user_id=?")
      .run(req.account.id);
  res.clearCookie("nexus_session", { path: "/" });
  res.json({ ok: true });
});
app.get(
  [
    "/public/league",
    "/public/report",
    "/public/standings",
    "/public/team",
    "/public/week",
  ],
  rateLimit({ windowMs: 60000, limit: 30 }),
  async (req, res) => {
    if (!(await setting("publicEnabled", false))) {
      res.status(404).json({
        error:
          "Public league sharing is disabled. A copied prompt cannot grant private data access.",
      });
      return;
    }
    const selected = season(req.query.season);
    const data = publicSnapshot(snapshot(), selected, await rules(selected));
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    const view = req.path.split("/").at(-1)!;
    if (view === "report") {
      res.type("html").send(publicHtml(data));
      return;
    }
    res.json(
      publicView(data, view, {
        rosterId:
          req.query.rosterId === undefined
            ? undefined
            : id.parse(req.query.rosterId),
        week:
          req.query.week === undefined ? undefined : week.parse(req.query.week),
      }),
    );
  },
);
// Only league facts and stateless calculations are public. Accounts, writes,
// private scenarios and administrative settings still require real sessions.
const publicReads = new Set([
  "/snapshot",
  "/standings",
  "/provenance",
  "/model",
  "/lineup",
  "/replay",
  "/source",
  "/export",
  "/settings",
]);
const publicCalculations = new Set([
  "/simulate",
  "/lottery",
  "/trade",
  "/draft",
  "/prompt",
]);
app.use("/api", async (req, res, next) => {
  if (
    req.account ||
    ((await setting("dashboardPublic", true)) &&
      ((req.method === "GET" && publicReads.has(req.path)) ||
        (req.method === "POST" && publicCalculations.has(req.path))))
  ) {
    next();
    return;
  }
  requireAuth(req, res, next);
});
app.get("/api/snapshot", async (_req, res) => res.json(snapshot()));
app.get("/api/standings", async (req, res) =>
  res.json(standings(season(req.query.season))),
);
app.get("/api/provenance", async (_req, res) =>
  res.json({
    picks: pickProvenance(snapshot()),
    owners: identityMap(snapshot()),
    sources: snapshot().sources,
  }),
);
const models = new Map<string, unknown>();
app.get("/api/model", async (req, res) => {
  const s = season(req.query.season),
    r = await visibleRules(s, !!req.account),
    key = snapshot().contentHash + s.league.season + JSON.stringify(r);
  if (!models.has(key)) {
    if (models.size > 10) models.clear();
    models.set(key, simulateSeason(s, r));
  }
  res.json(models.get(key));
});
app.post("/api/simulate", async (req, res) => {
  const b = scenarioSchema.parse(req.body);
  res.json(
    simulateSeason(
      season(b.season),
      await visibleRules(season(b.season), !!req.account),
      b.n,
      b.seed,
      b.scenarios,
    ),
  );
});
app.post("/api/lottery", async (req, res) => {
  const weights = z
    .record(z.string(), z.number().positive())
    .parse(req.body.weights);
  res.json(lottery(weights));
});
app.get("/api/lineup", async (req, res) =>
  res.json(
    lineupReport(
      season(req.query.season),
      week.parse(req.query.week),
      id.parse(req.query.roster),
      snapshot().players,
    ),
  ),
);
app.post("/api/trade", async (req, res) => {
  const b = tradeSchema.parse(req.body);
  res.json(
    simulateTrade(snapshot(), season(b.season), b.assets, b.weights, b.drops),
  );
});
app.get("/api/replay", async (req, res) =>
  res.json(
    replay(
      snapshot(),
      season(req.query.season),
      z.string().regex(/^\d+$/).parse(req.query.transaction),
    ),
  ),
);
app.post("/api/draft", async (req, res) => {
  const b = z
    .object({
      season: z.string(),
      draftId: z.string().regex(/^\d+$/),
      pickNo: z.number().int().positive(),
      playerId: z.string(),
    })
    .parse(req.body);
  res.json(
    draftWhatIf(snapshot(), season(b.season), b.draftId, b.pickNo, b.playerId),
  );
});
app.post("/api/prompt", async (req, res) => {
  const ss = season(req.body?.season);
  const publicUrl = await setting<string | null>("verifiedPublicUrl", null);
  const reference =
    ((await setting("publicEnabled", false)) && publicUrl) ||
    PUBLIC_REPOSITORY_REFERENCE;
  res.json({
    prompt: memberPrompt(snapshot(), ss, req.body?.context || {}, reference),
    publicEnabled: await setting("publicEnabled", false),
    verifiedPublicUrl: publicUrl,
    referenceUrl: reference,
  });
});
app.get("/api/source", async (req, res) => {
  const sha = z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .parse(req.query.sha);
  const found = snapshot().sources.find((s) => s.sha256 === sha);
  if (!found) {
    res.status(404).json({ error: "Unknown source" });
    return;
  }
  const rawPath = path.join(
    process.env.NEXUS_RAW_DIR || path.join(dataDir, "raw"),
    sha + ".json",
  );
  const row = fs.existsSync(rawPath)
    ? { body: fs.readFileSync(rawPath, "utf8") }
    : undefined;
  if (!row) {
    res
      .status(404)
      .json({ error: "Raw source archive not present on this host" });
    return;
  }
  res.type("json").send(row.body);
});
app.get("/api/export", async (req, res) => {
  const s = season(req.query.season);
  if (req.query.format === "csv") {
    const escape = (x: unknown) =>
      '"' +
      String(x)
        .replace(/^[=+@-]/, "'")
        .replaceAll('"', '""') +
      '"';
    const rows = standings(s);
    res
      .attachment("nexus-standings-" + s.league.season + ".csv")
      .send(
        [
          "roster,team,wins,losses,ties,pf,pa",
          ...rows.map((r) =>
            [r.id, r.name, r.wins, r.losses, r.ties, r.pf, r.pa]
              .map(escape)
              .join(","),
          ),
        ].join("\n"),
      );
  } else
    res.attachment("nexus-context-" + s.league.season + ".json").json({
      updatedAt: snapshot().updatedAt,
      league: s.league,
      standings: standings(s),
      rosters: s.rosters.map((r) => ({
        roster_id: r.roster_id,
        players: r.players,
        starters: r.starters,
        reserve: r.reserve,
        taxi: r.taxi,
      })),
      players: snapshot().players,
      coverage: snapshot().coverage,
    });
});
app.get("/api/scenarios", async (req, res) =>
  res.json(
    (
      await db
        .prepare(
          "SELECT id,name,body,created_at FROM scenarios WHERE user_id=?",
        )
        .all(req.account!.id)
    ).map((r: any) => ({ ...r, body: JSON.parse(r.body) })),
  ),
);
app.post("/api/scenarios", requireManager, async (req, res) => {
  const b = z
      .object({ name: z.string().min(1).max(100), body: z.unknown() })
      .parse(req.body),
    sid = randomBytes(12).toString("hex");
  await db
    .prepare("INSERT INTO scenarios VALUES(?,?,?,?,?)")
    .run(
      sid,
      req.account!.id,
      b.name,
      JSON.stringify(b.body),
      new Date().toISOString(),
    );
  res.json({ id: sid });
});
app.delete("/api/scenarios/:id", requireManager, async (req, res) => {
  await db
    .prepare("DELETE FROM scenarios WHERE id=? AND user_id=?")
    .run(String(req.params.id), req.account!.id);
  res.json({ ok: true });
});
app.get("/api/settings", async (req, res) =>
  res.json({
    publicEnabled: await setting("publicEnabled", false),
    verifiedPublicUrl: await setting("verifiedPublicUrl", null),
    referenceUrl: PUBLIC_REPOSITORY_REFERENCE,
    dashboardPublic: await setting("dashboardPublic", true),
    rules: req.account
      ? await rules(season(req.query.season))
      : {
          ...(await rules(season(req.query.season))),
          note: "Administrator free-text notes are private. Confirm custom seeding before definitive clinch claims.",
        },
    sync:
      req.account && fs.existsSync(path.join(dataDir, "sync-status.json"))
        ? JSON.parse(
            fs.readFileSync(path.join(dataDir, "sync-status.json"), "utf8"),
          )
        : null,
  }),
);
app.use("/api/admin", requireAdmin);
app.get("/api/admin/members", async (_req, res) =>
  res.json(
    await db
      .prepare("SELECT id,username,role,roster_id,revoked FROM users")
      .all(),
  ),
);
app.post("/api/admin/invite", async (req, res) => {
  const b = z
    .object({
      role: z.enum(["manager", "viewer"]),
      rosterId: id.nullable().optional(),
    })
    .parse(req.body);
  const token = randomBytes(24).toString("hex");
  await db
    .prepare("INSERT INTO invites VALUES(?,?,?,?,0)")
    .run(digest(token), b.role, b.rosterId ?? null, Date.now() + 7 * 86400000);
  await audit(req.account!.id, "invite", { role: b.role, roster: b.rosterId });
  res.json({
    token,
    expiresInDays: 7,
    note: "Share privately with the intended member. This is never included in ChatGPT prompts.",
  });
});
app.post("/api/admin/revoke", async (req, res) => {
  const userId = z.string().parse(req.body.id);
  if (userId === req.account!.id)
    throw Error("Cannot revoke your own administrator session");
  await db.prepare("UPDATE users SET revoked=1 WHERE id=?").run(userId);
  await db.prepare("DELETE FROM sessions WHERE user_id=?").run(userId);
  await audit(req.account!.id, "revoke", { userId });
  res.json({ ok: true });
});
app.post("/api/admin/rules", async (req, res) => {
  const b = z
    .object({
      season: z.string(),
      rules: z.object({
        validated: z.boolean(),
        tiebreaker: z.literal("wins-pf"),
        divisions: z.boolean(),
        reseed: z.boolean(),
        note: z.string().min(10).max(3000),
        lotteryWeights: z.record(z.string(), z.number().positive()).optional(),
      }),
    })
    .parse(req.body);
  season(b.season);
  await setSetting("rules:" + b.season, b.rules);
  await audit(req.account!.id, "rules", b);
  res.json({ ok: true });
});
app.post("/api/admin/identity", async (req, res) => {
  const b = z
    .object({ userId: z.string(), note: z.string().min(10).max(1000) })
    .parse(req.body);
  if (!identityMap(snapshot()).some((x) => x.userId === b.userId))
    throw Error("Unknown Sleeper user");
  await setSetting("identity:" + b.userId, b.note);
  await audit(req.account!.id, "identity-confirmation", b);
  res.json({ ok: true });
});
app.post("/api/admin/public", async (req, res) => {
  const b = z
    .object({ enabled: z.boolean(), consent: z.string().optional() })
    .parse(req.body);
  if (b.enabled) {
    if (b.consent !== "PUBLISH ANONYMIZED READ-ONLY LEAGUE FACTS")
      throw Error("Explicit publication consent required");
    if (!process.env.APP_ORIGIN?.startsWith("https://"))
      throw Error(
        "An approved deployed HTTPS origin is required before public sharing",
      );
    await setSetting("publicEnabled", true);
    try {
      const url = process.env.APP_ORIGIN + "/public/league";
      const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
      const body = await response.json();
      if (
        !response.ok ||
        body.league?.id !== snapshot().seasons[0].league.league_id
      )
        throw Error("Public endpoint verification failed");
      await setSetting("verifiedPublicUrl", url);
    } catch (e) {
      await setSetting("publicEnabled", false);
      await setSetting("verifiedPublicUrl", null);
      throw e;
    }
  } else {
    await setSetting("publicEnabled", false);
    await setSetting("verifiedPublicUrl", null);
  }
  await audit(req.account!.id, "public-sharing", { enabled: b.enabled });
  res.json({ ok: true });
});
let syncing = false;
app.post("/api/admin/sync", async (_req, res) => {
  if (process.env.NETLIFY === "true") {
    if (!process.env.NEXUS_GITHUB_REFRESH_TOKEN) {
      res.status(503).json({
        error:
          "Cloud refresh dispatch is not authorized. Use the private GitHub Actions manual refresh; scheduled refresh remains independent.",
      });
      return;
    }
    const upstream = await fetch(
      "https://api.github.com/repos/andrewjelkhal-arch/dynasty-nexus/actions/workflows/sync.yml/dispatches",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + process.env.NEXUS_GITHUB_REFRESH_TOKEN,
          Accept: "application/vnd.github+json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ref: "main" }),
      },
    );
    if (!upstream.ok) throw Error("GitHub refresh dispatch rejected");
    res.status(202).json({
      status: "started",
      note: "GitHub refresh requested; follow the private workflow for completion.",
    });
    return;
  }
  if (syncing) {
    res.status(409).json({ error: "Sync already running" });
    return;
  }
  syncing = true;
  const child = spawn(
    process.execPath,
    ["--import", "tsx", "scripts/sync.ts"],
    {
      cwd: process.cwd(),
      stdio: ["ignore", "ignore", "ignore"],
      windowsHide: true,
    },
  );
  child.on("error", () => {
    syncing = false;
  });
  child.on("exit", () => {
    syncing = false;
  });
  res.status(202).json({
    status: "started",
    note: "Poll settings for completion. Last good snapshot remains available.",
  });
});
app.get("/api/admin/audit", async (_req, res) =>
  res.json(
    await db.prepare("SELECT * FROM audit ORDER BY id DESC LIMIT 100").all(),
  ),
);
// Optional read-only MCP HTTP endpoint. Manual token clients only; no implied ChatGPT plan support or OAuth approval.
app.post("/api/admin/mcp-token", async (req, res) => {
  const token = randomBytes(32).toString("hex");
  await setSetting("mcpTokenHash", digest(token));
  await audit(req.account!.id, "mcp-token-rotated", {});
  res.json({
    token,
    note: "Store privately in a compatible client. Never paste into the analyst prompt.",
  });
});
const mcpTools = [
  ["get_league_context", "Get verified settings and coverage"],
  ["get_standings", "Get official standings"],
  ["get_team_roster", "Get roster by rosterId"],
  ["get_matchup", "Get ordered weekly lineup by week and rosterId"],
  ["get_player_week_stats", "Get returned fantasy points by playerId and week"],
  ["get_trade_valuation", "Value a proposed asset exchange"],
  ["simulate_trade", "Analyze a hypothetical asset exchange"],
  [
    "simulate_remaining_season",
    "Run deterministic seeded pre-week probability model",
  ],
  ["get_draft_history", "Get actual drafts and picks"],
].map(([name, description]) => ({
  name,
  description,
  inputSchema: {
    type: "object",
    properties: {
      season: { type: "string" },
      rosterId: { type: "integer" },
      week: { type: "integer" },
      playerId: { type: "string" },
      assets: { type: "array", items: { type: "object" } },
    },
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true, destructiveHint: false },
}));
app.post(
  "/mcp",
  rateLimit({ windowMs: 60000, limit: 30 }),
  async (req, res) => {
    const token = req.headers.authorization?.replace(/^Bearer /, "");
    if (
      !token ||
      digest(token) !== (await setting("mcpTokenHash", "disabled"))
    ) {
      res.status(401).json({ error: "Read-only MCP token required" });
      return;
    }
    const { id: rid, method, params } = req.body;
    const reply = (result: unknown) =>
      res.json({ jsonrpc: "2.0", id: rid, result });
    if (method === "initialize") {
      reply({
        protocolVersion: "2025-03-26",
        capabilities: { tools: {} },
        serverInfo: { name: "dynasty-nexus", version: "4.0.0" },
      });
      return;
    }
    if (method === "notifications/initialized") {
      res.sendStatus(202);
      return;
    }
    if (method === "tools/list") {
      reply({ tools: mcpTools });
      return;
    }
    if (method !== "tools/call") {
      res.status(400).json({
        jsonrpc: "2.0",
        id: rid,
        error: { code: -32601, message: "Method not allowed" },
      });
      return;
    }
    try {
      const args = params?.arguments || {},
        ss = season(args.season);
      let result: unknown;
      switch (params?.name) {
        case "get_league_context":
          result = {
            league: ss.league,
            updatedAt: snapshot().updatedAt,
            coverage: snapshot().coverage,
          };
          break;
        case "get_standings":
          result = standings(ss);
          break;
        case "get_team_roster":
          result = ss.rosters.find(
            (r) => r.roster_id === id.parse(args.rosterId),
          );
          break;
        case "get_matchup":
          result = ss.weeks[week.parse(args.week)]?.find(
            (r) => r.roster_id === id.parse(args.rosterId),
          );
          break;
        case "get_player_week_stats":
          result = ss.weeks[week.parse(args.week)]?.map((m) => ({
            rosterId: m.roster_id,
            points: m.players_points?.[z.string().parse(args.playerId)] ?? null,
          }));
          break;
        case "get_trade_valuation":
        case "simulate_trade": {
          const b = tradeSchema.parse(args);
          result = simulateTrade(snapshot(), ss, b.assets);
          break;
        }
        case "simulate_remaining_season":
          result = simulateSeason(ss, await rules(ss));
          break;
        case "get_draft_history":
          result = ss.drafts;
          break;
        default:
          throw Error("Tool not allowlisted");
      }
      reply({
        content: [
          {
            type: "text",
            text: JSON.stringify({ updatedAt: snapshot().updatedAt, result }),
          },
        ],
      });
    } catch (e) {
      reply({
        isError: true,
        content: [
          {
            type: "text",
            text: e instanceof Error ? e.message : "Invalid request",
          },
        ],
      });
    }
  },
);
app.use("/api", async (_req, res) =>
  res.status(404).json({ error: "Unknown API route" }),
);
if (process.env.NETLIFY === "true" || process.env.NODE_ENV === "test") {
  app.use(async (_req, res) =>
    res.status(404).json({ error: "Route not found" }),
  );
} else if (fs.existsSync("dist/index.html")) {
  app.use(express.static(path.resolve("dist"), { index: false }));
  app.get("/{*path}", async (_req, res) =>
    res.sendFile(path.resolve("dist/index.html")),
  );
} else {
  const { createServer } = await import("vite");
  const vite = await createServer({
    server: { middlewareMode: true },
    appType: "spa",
  });
  app.use(vite.middlewares);
}
app.use(
  async (
    error: any,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    const client = error instanceof z.ZodError;
    res.status(client ? 400 : 400).json({
      error: client
        ? "Invalid request parameters"
        : error.code
          ? "Request could not be completed"
          : error instanceof Error
            ? error.message
            : "Request failed",
    });
  },
);
const host = process.env.HOST || "127.0.0.1",
  port = Number(process.env.PORT || 4173);
if (process.env.NETLIFY !== "true" && process.env.NODE_ENV !== "test")
  app.listen(port, host, () =>
    console.log(
      `Dynasty Nexus ready at http://${host}:${port} (member actions require authentication)`,
    ),
  );
export default app;
