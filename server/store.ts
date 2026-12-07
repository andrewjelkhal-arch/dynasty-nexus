import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
export const dataDir = path.resolve(process.env.NEXUS_DATA_DIR || "data");
fs.mkdirSync(dataDir, { recursive: true });
export const db = new DatabaseSync(path.join(dataDir, "nexus.sqlite"));
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS migrations(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sources(sha256 TEXT NOT NULL,url TEXT NOT NULL,fetched_at TEXT NOT NULL,body TEXT NOT NULL,PRIMARY KEY(sha256,url));
CREATE TABLE IF NOT EXISTS seasons(league_id TEXT PRIMARY KEY,season TEXT NOT NULL,body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS matchups(league_id TEXT,week INTEGER,roster_id INTEGER,body TEXT NOT NULL,PRIMARY KEY(league_id,week,roster_id));
CREATE TABLE IF NOT EXISTS transactions(league_id TEXT,transaction_id TEXT,body TEXT NOT NULL,PRIMARY KEY(league_id,transaction_id));
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,username TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,role TEXT NOT NULL,roster_id INTEGER,revoked INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,user_id TEXT NOT NULL,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS invites(hash TEXT PRIMARY KEY,role TEXT NOT NULL,roster_id INTEGER,expires INTEGER NOT NULL,used INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS scenarios(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,name TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,user_id TEXT,action TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL);
INSERT OR IGNORE INTO migrations VALUES(1,datetime('now'));`);
export function setting<T>(key: string, fallback: T): T {
  const row = db.prepare("SELECT value FROM settings WHERE key=?").get(key) as
    { value: string } | undefined;
  return row ? JSON.parse(row.value) : fallback;
}
export function setSetting(key: string, value: unknown) {
  db.prepare("INSERT OR REPLACE INTO settings VALUES(?,?)").run(
    key,
    JSON.stringify(value),
  );
}
export function audit(user: string, action: string, body: unknown) {
  db.prepare(
    "INSERT INTO audit(user_id,action,body,created_at) VALUES(?,?,?,?)",
  ).run(user, action, JSON.stringify(body), new Date().toISOString());
}
