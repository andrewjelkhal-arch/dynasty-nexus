import { onShutdown, type Config } from "@netlify/server";
import { fileURLToPath } from "node:url";
process.env.NETLIFY = "true";
process.env.NODE_ENV = "production";
process.env.NEXUS_SNAPSHOT_FILE = fileURLToPath(
  new URL("../../data/snapshot.json", import.meta.url),
);
process.env.NEXUS_RAW_DIR = fileURLToPath(
  new URL("../../data/raw", import.meta.url),
);
const { db, closeStore } = await import("../../server/app-store.ts");
onShutdown(async ({ drained }) => {
  await drained;
  await closeStore();
});
// A deployment secret holds a pre-generated scrypt hash, never a plaintext password.
const bootstrap = process.env.NEXUS_BOOTSTRAP_HASH;
if (bootstrap && /^[a-f0-9]{32}:[a-f0-9]{128}$/.test(bootstrap))
  await db
    .prepare(
      "INSERT INTO users(id,username,password_hash,role,roster_id,revoked) VALUES(?,?,?,'admin',NULL,0) ON CONFLICT(username) DO NOTHING",
    )
    .run("initial-admin", "admin", bootstrap);
const { default: app } = await import("../../server/index.ts");
export default app;
export const config: Config = {
  path: ["/api/*", "/public/league", "/mcp"],
  includedFiles: ["../../data/snapshot.json", "../../data/raw/*.json"],
  size: "small",
  scale: { min: 0, max: 1 },
};
