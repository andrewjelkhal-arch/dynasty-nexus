import fs from "node:fs";
import path from "node:path";
export const dataDir = path.resolve(process.env.NEXUS_DATA_DIR || "data");
const cloud = !!process.env.NETLIFY_DB_URL;
// Both adapters persist the same account schema; analytics remain entirely in shared/.
let sqlite: typeof import("./store.ts") | undefined;
let postgres:
  ReturnType<(typeof import("@netlify/database"))["getDatabase"]> | undefined;
if (cloud) {
  const { getDatabase } = await import("@netlify/database");
  postgres = getDatabase();
  const poolMax = Number(process.env.NEXUS_DB_POOL_MAX || 10);
  if (!Number.isInteger(poolMax) || poolMax < 1 || poolMax > 20)
    throw Error("NEXUS_DB_POOL_MAX must be an integer from 1 to 20");
  postgres.pool.options.max = poolMax;
  postgres.pool.options.idleTimeoutMillis = 30000;
  postgres.pool.on("error", () =>
    console.error(
      "Database idle connection closed; pool will reconnect on next request.",
    ),
  );
} else {
  if (process.env.NETLIFY === "true")
    throw Error(
      "Persistent NETLIFY_DB_URL is required; refusing ephemeral member storage",
    );
  sqlite = await import("./store.ts");
}
async function query(sql: string, args: unknown[] = []) {
  if (postgres) {
    let i = 0;
    return await postgres.sql.unsafe(
      sql.replace(/\?/g, () => "$" + ++i),
      args,
    );
  }
  const stmt = sqlite!.db.prepare(sql);
  return /^\s*(SELECT|WITH)/i.test(sql)
    ? stmt.all(...(args as any[]))
    : (stmt.run(...(args as any[])), []);
}
export const db = {
  prepare: (sql: string) => ({
    get: async (...args: unknown[]) => (await query(sql, args))[0],
    all: async (...args: unknown[]) => await query(sql, args),
    run: async (...args: unknown[]) => {
      await query(sql, args);
    },
  }),
};
export async function setting<T>(key: string, fallback: T): Promise<T> {
  const row = (await db
    .prepare("SELECT value FROM settings WHERE key=?")
    .get(key)) as { value: string } | undefined;
  return row ? JSON.parse(row.value) : fallback;
}
export async function setSetting(key: string, value: unknown) {
  await db
    .prepare(
      "INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    )
    .run(key, JSON.stringify(value));
}
export async function audit(user: string, action: string, body: unknown) {
  await db
    .prepare(
      "INSERT INTO audit(user_id,action,body,created_at) VALUES(?,?,?,?)",
    )
    .run(user, action, JSON.stringify(body), new Date().toISOString());
}
export async function closeStore() {
  if (postgres) await postgres.pool.end();
}
export async function redeemInvite(
  hash: string,
  create: (
    role: any,
    rosterId: number | null,
    run: (sql: string, args: unknown[]) => Promise<void>,
  ) => Promise<void>,
) {
  if (postgres) {
    const client = await postgres.pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        "SELECT * FROM invites WHERE hash=$1 AND expires>$2 AND used=0 FOR UPDATE",
        [hash, Date.now()],
      );
      if (!rows[0]) throw Error("Invite invalid, expired or used");
      await create(rows[0].role, rows[0].roster_id, async (sql, args) => {
        let i = 0;
        await client.query(
          sql.replace(/\?/g, () => "$" + ++i),
          args,
        );
      });
      await client.query("UPDATE invites SET used=1 WHERE hash=$1", [hash]);
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK");
      throw e;
    } finally {
      client.release();
    }
  } else {
    // Build the insert before opening a wholly synchronous SQLite transaction.
    const row = sqlite!.db
      .prepare("SELECT * FROM invites WHERE hash=? AND expires>? AND used=0")
      .get(hash, Date.now()) as any;
    if (!row) throw Error("Invite invalid, expired or used");
    const queued: { sql: string; args: unknown[] }[] = [];
    await create(row.role, row.roster_id, async (sql, args) => {
      queued.push({ sql, args });
    });
    sqlite!.db.exec("BEGIN IMMEDIATE");
    try {
      const claimed = sqlite!.db
        .prepare(
          "UPDATE invites SET used=1 WHERE hash=? AND used=0 AND expires>?",
        )
        .run(hash, Date.now());
      if (claimed.changes !== 1) throw Error("Invite invalid, expired or used");
      for (const q of queued)
        sqlite!.db.prepare(q.sql).run(...(q.args as any[]));
      sqlite!.db.exec("COMMIT");
    } catch (e) {
      sqlite!.db.exec("ROLLBACK");
      throw e;
    }
  }
}
