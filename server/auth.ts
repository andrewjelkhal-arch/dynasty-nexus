import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { db, audit } from "./app-store.ts";
import type { Request, Response, NextFunction } from "express";
export type Account = {
  id: string;
  username: string;
  role: "admin" | "manager" | "viewer";
  roster_id: number | null;
  revoked: number;
};
declare global {
  namespace Express {
    interface Request {
      account?: Account;
    }
  }
}
export const digest = (v: string) =>
  createHash("sha256").update(v).digest("hex");
export function passwordHash(password: string) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + scryptSync(password, salt, 64).toString("hex");
}
export function verifyPassword(password: string, hash: string) {
  const [salt, key] = hash.split(":");
  if (!salt || !key) return false;
  const b = Buffer.from(key, "hex"),
    a = scryptSync(password, salt, 64);
  return a.length === b.length && timingSafeEqual(a, b);
}
export async function addUser(
  username: string,
  password: string,
  role: Account["role"] = "viewer",
  rosterId: number | null = null,
  run?: (sql: string, args: unknown[]) => Promise<void>,
) {
  if (password.length < 14 || password.length > 256)
    throw Error("Use 14–256 characters for passwords");
  if (!/^[a-zA-Z0-9_.-]{3,40}$/.test(username))
    throw Error(
      "Username needs 3–40 letters, numbers, dots, underscores or hyphens",
    );
  const id = randomBytes(12).toString("hex");
  const sql =
    "INSERT INTO users(id,username,password_hash,role,roster_id) VALUES(?,?,?,?,?)";
  const args = [id, username, passwordHash(password), role, rosterId];
  if (run) await run(sql, args);
  else await db.prepare(sql).run(...args);
  return id;
}
export async function session(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  const cookie = req.headers.cookie
    ?.split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith("nexus_session="))
    ?.slice(14);
  if (cookie && /^[a-f0-9]{64}$/.test(cookie)) {
    const user = (await db
      .prepare(
        "SELECT u.id,u.username,u.role,u.roster_id,u.revoked FROM sessions s JOIN users u ON s.user_id=u.id WHERE s.hash=? AND s.expires>? AND u.revoked=0",
      )
      .get(digest(cookie), Date.now())) as Account | undefined;
    if (user) req.account = user;
  }
  next();
}
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.account) {
    res.status(401).json({ error: "Invitation and sign-in required" });
    return;
  }
  next();
}
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (req.account?.role !== "admin") {
    res.status(403).json({ error: "Administrator role required" });
    return;
  }
  next();
}
export function requireManager(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (!req.account || req.account.role === "viewer") {
    res.status(403).json({ error: "Manager or administrator role required" });
    return;
  }
  next();
}
export async function login(req: Request, res: Response) {
  const { username, password } = req.body || {};
  if (
    typeof username !== "string" ||
    typeof password !== "string" ||
    password.length > 256
  ) {
    res.status(400).json({ error: "Invalid credentials" });
    return;
  }
  const user = (await db
    .prepare("SELECT * FROM users WHERE username=? AND revoked=0")
    .get(username)) as
    | (Account & {
        password_hash: string;
      })
    | undefined;
  const hash = user?.password_hash || passwordHash("timing-equalization-only");
  if (!verifyPassword(password, hash) || !user) {
    res.status(401).json({ error: "Invalid credentials" });
    return;
  }
  const token = randomBytes(32).toString("hex");
  await db
    .prepare("INSERT INTO sessions VALUES(?,?,?)")
    .run(digest(token), user.id, Date.now() + 7 * 86400000);
  res.cookie("nexus_session", token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    maxAge: 7 * 86400000,
    path: "/",
  });
  await audit(user.id, "login", {});
  res.json({
    id: user.id,
    username: user.username,
    role: user.role,
    roster_id: user.roster_id,
  });
}
