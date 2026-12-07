import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { NetlifyDB } from "@netlify/database-dev";
test("cloud Postgres migration, auth, settings and atomic invitation redemption", async () => {
  const instance = process.env.TEST_POSTGRES_URL ? undefined : new NetlifyDB();
  let close: (() => Promise<void>) | undefined;
  try {
    process.env.NETLIFY_DB_URL =
      process.env.TEST_POSTGRES_URL || (await instance!.start());
    // PGlite is a single-session emulator; real PostgreSQL CI tests use the default concurrent pool.
    if (instance) process.env.NEXUS_DB_POOL_MAX = "1";
    const store = await import("../server/app-store.ts");
    close = store.closeStore;
    const migration = fs.readFileSync(
      "netlify/database/migrations/20261207060000_member_workspace.sql",
      "utf8",
    );
    for (const statement of migration.split(";").filter((s) => s.trim()))
      await store.db.prepare(statement).run();
    const { addUser, verifyPassword } = await import("../server/auth.ts");
    await store.setSetting("test", { ok: true });
    assert.deepEqual(await store.setting("test", null), { ok: true });
    await addUser("db_admin", "database-test-password", "admin");
    const row = (await store.db
      .prepare("SELECT * FROM users WHERE username=?")
      .get("db_admin")) as any;
    assert.ok(verifyPassword("database-test-password", row.password_hash));
    await store.db
      .prepare("INSERT INTO invites VALUES(?,?,?,?,0)")
      .run("once", "viewer", null, Date.now() + 10000);
    const redeem = () =>
      store.redeemInvite("once", async (role, rosterId, run) => {
        await addUser("db_member", "member-test-password", role, rosterId, run);
      });
    const outcomes = await Promise.allSettled([redeem(), redeem()]);
    assert.equal(outcomes.filter((x) => x.status === "fulfilled").length, 1);
    assert.equal(outcomes.filter((x) => x.status === "rejected").length, 1);
    assert.equal(
      (await store.db.prepare("SELECT * FROM users").all()).length,
      2,
    );
  } finally {
    await close?.();
    await instance?.stop();
    delete process.env.NETLIFY_DB_URL;
    delete process.env.NEXUS_DB_POOL_MAX;
  }
});
