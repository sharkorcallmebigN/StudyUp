import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import path from "node:path";
import { createClient } from "@libsql/client/web";
import { SCHEMA_SQL } from "../server/schema";

/**
 * Copies all StudyUp data from the local SQLite file (data/lockd.db) to a
 * hosted Turso database. Safe to run again: existing rows are updated, not
 * duplicated.
 *
 * Usage:
 *   bun run db:migrate
 *
 * Requires TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in .env or the shell.
 */

const url = (process.env.TURSO_DATABASE_URL || "").trim();
const authToken = (process.env.TURSO_AUTH_TOKEN || "").trim();

if (!url || !authToken) {
  console.error("Missing TURSO_DATABASE_URL or TURSO_AUTH_TOKEN. Add both to .env first.");
  process.exit(1);
}

const sourcePath = path.resolve(process.argv[2] || process.env.SOURCE_DB || path.join(import.meta.dir, "..", "data", "lockd.db"));
if (!existsSync(sourcePath)) {
  console.error(`Local database not found at ${sourcePath}`);
  process.exit(1);
}

const TABLES: { name: string; key: string; orderBy: string }[] = [
  { name: "users", key: "id", orderBy: "created_at" },
  { name: "auth_sessions", key: "token_hash", orderBy: "created_at" },
  { name: "subjects", key: "id", orderBy: "created_at" },
  { name: "calendar_events", key: "id", orderBy: "created_at" },
  { name: "tasks", key: "id", orderBy: "created_at" },
  { name: "study_sessions", key: "id", orderBy: "created_at" },
  { name: "assistant_messages", key: "id", orderBy: "created_at" },
  { name: "study_sets", key: "id", orderBy: "created_at" },
  { name: "study_cards", key: "id", orderBy: "created_at" },
  { name: "study_attempts", key: "id", orderBy: "created_at" },
];

const local = new Database(sourcePath);
const remote = createClient({ url, authToken });

console.log(`Source: ${sourcePath}`);
console.log(`Target: ${url}`);

await remote.executeMultiple(SCHEMA_SQL);

const localColumns = (table: string) => (local.query(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
const remoteColumns = async (table: string) => {
  const result = await remote.execute(`PRAGMA table_info(${table})`);
  return result.rows.map((row) => String(row[1]));
};

// Make sure older local databases also have the monthly goal column.
if (!localColumns("users").includes("monthly_goal_minutes")) {
  local.exec("ALTER TABLE users ADD COLUMN monthly_goal_minutes INTEGER NOT NULL DEFAULT 3600");
}

const totals: Record<string, number> = {};

for (const table of TABLES) {
  const remoteCols = await remoteColumns(table.name);
  const localCols = new Set(localColumns(table.name));
  const columns = remoteCols.filter((col) => localCols.has(col));
  if (columns.length === 0) {
    totals[table.name] = 0;
    continue;
  }
  const rows = local.query(`SELECT ${columns.map((c) => `"${c}"`).join(", ")} FROM ${table.name} ORDER BY ${table.orderBy}`).all() as Record<string, unknown>[];
  const updates = columns.filter((c) => c !== table.key).map((c) => `"${c}" = excluded."${c}"`).join(", ");
  const sql = `INSERT INTO ${table.name} (${columns.map((c) => `"${c}"`).join(", ")}) VALUES (${columns.map(() => "?").join(", ")}) ON CONFLICT("${table.key}") DO ${updates ? `UPDATE SET ${updates}` : "NOTHING"}`;

  const statements = rows.map((row) => ({
    sql,
    args: columns.map((col) => (row[col] === undefined ? null : row[col])) as never[],
  }));

  for (let i = 0; i < statements.length; i += 100) {
    await remote.batch(statements.slice(i, i + 100), "write");
  }
  totals[table.name] = rows.length;
}

console.log("Migration complete:");
for (const table of TABLES) {
  console.log(`  ${table.name}: ${totals[table.name] ?? 0} rows`);
}
console.log("Next: keep TURSO_DATABASE_URL and TURSO_AUTH_TOKEN in Render's environment variables.");
