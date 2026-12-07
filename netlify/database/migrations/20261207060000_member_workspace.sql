CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE users(id TEXT PRIMARY KEY,username TEXT UNIQUE NOT NULL,password_hash TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('admin','manager','viewer')),roster_id INTEGER,revoked INTEGER NOT NULL DEFAULT 0);
CREATE TABLE sessions(hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),expires BIGINT NOT NULL);
CREATE TABLE invites(hash TEXT PRIMARY KEY,role TEXT NOT NULL,roster_id INTEGER,expires BIGINT NOT NULL,used INTEGER NOT NULL DEFAULT 0);
CREATE TABLE scenarios(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id),name TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE TABLE audit(id BIGSERIAL PRIMARY KEY,user_id TEXT,action TEXT NOT NULL,body TEXT NOT NULL,created_at TEXT NOT NULL);
CREATE INDEX sessions_expiry ON sessions(expires);
CREATE INDEX scenarios_owner ON scenarios(user_id);
