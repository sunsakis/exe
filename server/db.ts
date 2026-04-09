import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, "..", "data", "exe.db");

const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS automations (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    prompt TEXT NOT NULL,
    frequency TEXT NOT NULL DEFAULT '24h',
    cron TEXT NOT NULL DEFAULT '0 */24 * * *',
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS executions (
    id TEXT PRIMARY KEY,
    automation_id TEXT NOT NULL REFERENCES automations(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'running',
    result TEXT,
    error TEXT,
    tokens_used INTEGER DEFAULT 0,
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    completed_at TEXT
  );

  CREATE TABLE IF NOT EXISTS healing_logs (
    id TEXT PRIMARY KEY,
    automation_id TEXT NOT NULL REFERENCES automations(id) ON DELETE CASCADE,
    execution_id TEXT REFERENCES executions(id),
    issue TEXT NOT NULL,
    resolution TEXT NOT NULL,
    succeeded INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_executions_automation ON executions(automation_id, started_at DESC);
  CREATE INDEX IF NOT EXISTS idx_healing_automation ON healing_logs(automation_id, created_at DESC);
`);

// --- Automation queries ---

export interface Automation {
  id: string;
  title: string;
  prompt: string;
  frequency: string;
  cron: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface Execution {
  id: string;
  automation_id: string;
  status: string;
  result: string | null;
  error: string | null;
  tokens_used: number;
  started_at: string;
  completed_at: string | null;
}

export interface HealingLog {
  id: string;
  automation_id: string;
  execution_id: string | null;
  issue: string;
  resolution: string;
  succeeded: number;
  created_at: string;
}

export const automations = {
  list: () =>
    db.prepare("SELECT * FROM automations ORDER BY created_at DESC").all() as Automation[],

  get: (id: string) =>
    db.prepare("SELECT * FROM automations WHERE id = ?").get(id) as Automation | undefined,

  create: (a: Pick<Automation, "id" | "title" | "prompt" | "frequency" | "cron">) =>
    db.prepare("INSERT INTO automations (id, title, prompt, frequency, cron) VALUES (?, ?, ?, ?, ?)").run(
      a.id, a.title, a.prompt, a.frequency, a.cron
    ),

  update: (id: string, fields: Partial<Pick<Automation, "title" | "prompt" | "frequency" | "cron" | "status">>) => {
    const sets: string[] = [];
    const vals: unknown[] = [];
    for (const [key, val] of Object.entries(fields)) {
      if (val !== undefined) {
        sets.push(`${key} = ?`);
        vals.push(val);
      }
    }
    sets.push("updated_at = datetime('now')");
    vals.push(id);
    db.prepare(`UPDATE automations SET ${sets.join(", ")} WHERE id = ?`).run(...vals);
  },

  delete: (id: string) =>
    db.prepare("DELETE FROM automations WHERE id = ?").run(id),
};

export const executions = {
  list: (automationId: string, limit = 20) =>
    db.prepare("SELECT * FROM executions WHERE automation_id = ? ORDER BY started_at DESC LIMIT ?")
      .all(automationId, limit) as Execution[],

  get: (id: string) =>
    db.prepare("SELECT * FROM executions WHERE id = ?").get(id) as Execution | undefined,

  create: (e: Pick<Execution, "id" | "automation_id">) =>
    db.prepare("INSERT INTO executions (id, automation_id) VALUES (?, ?)").run(e.id, e.automation_id),

  complete: (id: string, result: string, tokensUsed: number) =>
    db.prepare("UPDATE executions SET status = 'completed', result = ?, tokens_used = ?, completed_at = datetime('now') WHERE id = ?")
      .run(result, tokensUsed, id),

  fail: (id: string, error: string) =>
    db.prepare("UPDATE executions SET status = 'failed', error = ?, completed_at = datetime('now') WHERE id = ?")
      .run(error, id),

  latest: (automationId: string) =>
    db.prepare("SELECT * FROM executions WHERE automation_id = ? ORDER BY started_at DESC LIMIT 1")
      .get(automationId) as Execution | undefined,
};

export const healingLogs = {
  list: (automationId: string, limit = 10) =>
    db.prepare("SELECT * FROM healing_logs WHERE automation_id = ? ORDER BY created_at DESC LIMIT ?")
      .all(automationId, limit) as HealingLog[],

  create: (h: Pick<HealingLog, "id" | "automation_id" | "execution_id" | "issue" | "resolution" | "succeeded">) =>
    db.prepare("INSERT INTO healing_logs (id, automation_id, execution_id, issue, resolution, succeeded) VALUES (?, ?, ?, ?, ?, ?)")
      .run(h.id, h.automation_id, h.execution_id, h.issue, h.resolution, h.succeeded),
};

export default db;
