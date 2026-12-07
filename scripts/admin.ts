import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { addUser } from "../server/auth.ts";
import { db, dataDir } from "../server/store.ts";
if (db.prepare("SELECT id FROM users WHERE role=?").get("admin")) {
  console.log(
    "Administrator already exists. Use the private local bootstrap file or your existing credentials.",
  );
} else {
  const password = randomBytes(24).toString("base64url");
  await addUser("admin", password, "admin");
  const file = path.join(dataDir, "bootstrap-admin.txt");
  fs.writeFileSync(
    file,
    `Dynasty Nexus local administrator\nUsername: admin\nPassword: ${password}\nSign in at http://127.0.0.1:4173. Keep this file private. Never commit it.\n`,
    { mode: 0o600 },
  );
  console.log("Administrator created. Credentials saved privately to " + file);
}
