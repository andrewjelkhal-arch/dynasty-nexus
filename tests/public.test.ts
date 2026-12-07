import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { publicSnapshot, publicHtml } from "../shared/public.ts";
import { DEFAULT_RULES } from "../shared/probability.ts";
import type { Snapshot } from "../shared/types.ts";
const file = path.resolve("data/snapshot.json");
const snapshot: Snapshot = JSON.parse(fs.readFileSync(file, "utf8"));

test("public reference excludes owner identities, unknown source fields and administrator notes", () => {
  const season = structuredClone(snapshot.seasons[0]);
  (season.weeks[1][0] as any).private_metadata = "private-metadata-canary";
  const safe = publicSnapshot(snapshot, season, {
    ...DEFAULT_RULES,
    note: "private-notes-canary",
  });
  const encoded = JSON.stringify(safe);
  for (const forbidden of [
    "private-metadata-canary",
    "private-notes-canary",
    "owner_id",
    "user_id",
    "password_hash",
    "transaction_id",
    ...season.users.map((u) => u.user_id),
  ])
    assert.ok(
      !encoded.includes(forbidden),
      `Private field leaked: ${forbidden}`,
    );
  assert.equal(safe.standings.length, 12);
  assert.equal(safe.teams.length, 12);
  assert.deepEqual(safe.league.scoring, season.league.scoring_settings);
  assert.equal(safe.weeks[1][0].points, season.weeks[1][0].points);
  safe.rules.note = '<script>alert("xss")</script>';
  assert.ok(!publicHtml(safe).includes("<script>"));
});

test("ordinary unauthenticated fetch reads only opted-in JSON/HTML views; revocation closes every view", async () => {
  const temporary = fs.mkdtempSync(
    path.join(os.tmpdir(), "nexus-public-test-"),
  );
  process.env.NODE_ENV = "test";
  process.env.NEXUS_DATA_DIR = temporary;
  process.env.NEXUS_SNAPSHOT_FILE = file;
  const { default: app } = await import("../server/index.ts");
  const { setSetting } = await import("../server/app-store.ts");
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const season = snapshot.seasons[0].league.season;
  const endpoints = [
    `league?season=${season}`,
    `report?season=${season}`,
    `standings?season=${season}`,
    `team?season=${season}&rosterId=1`,
    `week?season=${season}&week=1`,
  ];
  try {
    await setSetting("dashboardPublic", false);
    for (const endpoint of endpoints)
      assert.equal((await fetch(`${origin}/public/${endpoint}`)).status, 404);
    await setSetting("dashboardPublic", true);
    assert.equal((await fetch(`${origin}/api/snapshot`)).status, 200);
    for (const endpoint of ["scenarios", "admin/members", "admin/audit"])
      assert.equal((await fetch(`${origin}/api/${endpoint}`)).status, 401);
    for (const endpoint of [
      "scenarios",
      "admin/invite",
      "admin/rules",
      "admin/sync",
      "admin/public",
      "admin/mcp-token",
    ])
      assert.equal(
        (
          await fetch(`${origin}/api/${endpoint}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "{}",
          })
        ).status,
        401,
      );
    const prompt = await fetch(`${origin}/api/prompt`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ season }),
    });
    assert.equal(prompt.status, 200);
    assert.ok(
      (await prompt.json()).prompt.includes(
        "raw.githubusercontent.com/andrewjelkhal-arch/dynasty-nexus",
      ),
    );
    await setSetting(`rules:${season}`, {
      ...DEFAULT_RULES,
      note: "private-rule-canary",
    });
    assert.ok(
      !(
        await (await fetch(`${origin}/api/model?season=${season}`)).text()
      ).includes("private-rule-canary"),
    );
    assert.ok(
      !(
        await (await fetch(`${origin}/api/settings?season=${season}`)).text()
      ).includes("private-rule-canary"),
    );
    await setSetting("dashboardPublic", false);
    assert.equal((await fetch(`${origin}/api/snapshot`)).status, 401);
    await setSetting("publicEnabled", true); // isolated temporary test DB only; never changes the delivered app.
    for (const endpoint of endpoints) {
      const response = await fetch(`${origin}/public/${endpoint}`);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("cache-control"), "no-store");
      const body = await response.text();
      assert.ok(body.includes(snapshot.updatedAt));
      assert.ok(!body.includes("owner_id"));
      if (endpoint.startsWith("report"))
        assert.ok(body.includes("<!doctype html>"));
      else assert.equal(JSON.parse(body).league.season, season);
    }
    assert.equal(
      (await fetch(`${origin}/public/team?rosterId=999`)).status,
      400,
    );
    assert.equal((await fetch(`${origin}/api/snapshot`)).status, 401);
    await setSetting("publicEnabled", false);
    for (const endpoint of endpoints)
      assert.equal((await fetch(`${origin}/public/${endpoint}`)).status, 404);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    (await import("../server/store.ts")).db.close();
    assert.equal(
      path.dirname(path.resolve(temporary)),
      path.resolve(os.tmpdir()),
    );
    assert.ok(path.basename(temporary).startsWith("nexus-public-test-"));
    fs.rmSync(temporary, { recursive: true });
  }
});
