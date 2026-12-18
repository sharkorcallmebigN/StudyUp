import path from "node:path";
import { mkdirSync } from "node:fs";

export type Row = Record<string, any>;

export interface DbQuery {
  get(...params: unknown[]): Promise<Row | null>;
  all(...params: unknown[]): Promise<Row[]>;
  run(...params: unknown[]): Promise<{ changes: number }>;
}

export interface Db {
  kind: "turso" | "sqlite";
  query(sql: string): DbQuery;
  exec(sql: string): Promise<void>;
}

function cleanParams(params: unknown[]) {
  return params.map((value) => (value === undefined ? null : value));
}

function rowToObject(columns: string[], row: ArrayLike<unknown>): Row {
  const out: Row = {};
  for (let i = 0; i < columns.length; i += 1) {
    out[columns[i]] = row[i];
  }
  return out;
}

/**
 * In production (Render), StudyUp uses a hosted Turso database when
 * TURSO_DATABASE_URL is set. Otherwise it keeps the local SQLite file at
 * data/lockd.db so local development and the old data stay unchanged.
 */
export async function createDb(dataDir: string): Promise<Db> {
  const url = (process.env.TURSO_DATABASE_URL || "").trim();
  const authToken = (process.env.TURSO_AUTH_TOKEN || "").trim();

  if (url) {
    const { createClient } = await import("@libsql/client/web");
    const client = createClient({ url, authToken: authToken || undefined });

    return {
      kind: "turso",
      query(sql: string) {
        return {
          async get(...params: unknown[]) {
            const result = await client.execute({ sql, args: cleanParams(params) as never[] });
            return result.rows.length > 0 ? rowToObject(result.columns, result.rows[0]) : null;
          },
          async all(...params: unknown[]) {
            const result = await client.execute({ sql, args: cleanParams(params) as never[] });
            return result.rows.map((row) => rowToObject(result.columns, row));
          },
          async run(...params: unknown[]) {
            const result = await client.execute({ sql, args: cleanParams(params) as never[] });
            return { changes: Number(result.rowsAffected ?? 0) };
          },
        };
      },
      async exec(sql: string) {
        await client.executeMultiple(sql);
      },
    };
  }

  const { Database } = await import("bun:sqlite");
  mkdirSync(dataDir, { recursive: true });
  const sqlite = new Database(path.join(dataDir, "lockd.db"));
  sqlite.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");

  return {
    kind: "sqlite",
    query(sql: string) {
      const statement = sqlite.query(sql);
      return {
        async get(...params: unknown[]) {
          const row = statement.get(...(cleanParams(params) as never[])) as Row | null | undefined;
          return row ?? null;
        },
        async all(...params: unknown[]) {
          return statement.all(...(cleanParams(params) as never[])) as Row[];
        },
        async run(...params: unknown[]) {
          const result = statement.run(...(cleanParams(params) as never[]));
          return { changes: Number(result.changes ?? 0) };
        },
      };
    },
    async exec(sql: string) {
      sqlite.exec(sql);
    },
  };
}
