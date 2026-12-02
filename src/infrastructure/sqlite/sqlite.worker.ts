import * as Comlink from 'comlink';
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import sqlWasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';

export interface SqliteInspectionRaw {
  sqliteVersion: string;
  tables: string[];
  indexes: string[];
  info: Record<string, string>;
  rowCounts: Record<string, number>;
}

let sqlPromise: Promise<SqlJsStatic> | null = null;
let customBaseUrl: string | null = null;

function getSqlInstance(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    sqlPromise = initSqlJs({
      locateFile: (file) => {
        if (file.endsWith('.wasm')) {
          return sqlWasmUrl;
        }
        if (customBaseUrl) {
          const normalized = customBaseUrl.endsWith('/') ? customBaseUrl : `${customBaseUrl}/`;
          return `${normalized}${file}`;
        }
        return file;
      },
    });
  }
  return sqlPromise;
}

async function withDatabase<T>(
  bytes: Uint8Array | null,
  fn: (db: Database) => T | Promise<T>,
): Promise<T> {
  const SQL = await getSqlInstance();
  const db = bytes ? new SQL.Database(bytes) : new SQL.Database();
  try {
    return await fn(db);
  } finally {
    db.close();
  }
}

const sqliteWorkerApi = {
  setBaseUrl(baseUrl: string): void {
    customBaseUrl = baseUrl;
  },

  async runDiagnostic(): Promise<{ sqliteVersion: string; rowCount: number }> {
    return withDatabase(null, (db) => {
      db.run('CREATE TABLE info (name TEXT, value TEXT);');
      db.run("INSERT INTO info (name, value) VALUES ('origin', 'MyBible Studio');");
      const versionRes = db.exec('SELECT sqlite_version();');
      const countRes = db.exec('SELECT COUNT(*) FROM info;');
      const sqliteVersion = String(versionRes[0]?.values[0]?.[0] ?? 'unknown');
      const rowCount = Number(countRes[0]?.values[0]?.[0] ?? 0);
      return { sqliteVersion, rowCount };
    });
  },

  async inspectDatabase(bytes: Uint8Array): Promise<SqliteInspectionRaw> {
    return withDatabase(bytes, (db) => {
      const versionRes = db.exec('SELECT sqlite_version();');
      const sqliteVersion = String(versionRes[0]?.values[0]?.[0] ?? 'unknown');

      const schemaRes = db.exec(
        "SELECT type, name FROM sqlite_master WHERE type IN ('table', 'index') AND name NOT LIKE 'sqlite_%' ORDER BY name;",
      );
      const tables: string[] = [];
      const indexes: string[] = [];

      for (const row of schemaRes[0]?.values ?? []) {
        const objType = String(row[0]);
        const objName = String(row[1]);
        if (objType === 'table') {
          tables.push(objName);
        } else if (objType === 'index') {
          indexes.push(objName);
        }
      }

      const info: Record<string, string> = {};
      if (tables.includes('info')) {
        const infoRes = db.exec('SELECT name, value FROM info;');
        for (const row of infoRes[0]?.values ?? []) {
          const key = String(row[0] ?? '');
          if (key) {
            info[key] = row[1] == null ? '' : String(row[1]);
          }
        }
      }

      const rowCounts: Record<string, number> = {};
      for (const table of tables) {
        const escaped = table.replaceAll('"', '""');
        const cntRes = db.exec(`SELECT COUNT(*) FROM "${escaped}";`);
        rowCounts[table] = Number(cntRes[0]?.values[0]?.[0] ?? 0);
      }

      return {
        sqliteVersion,
        tables,
        indexes,
        info,
        rowCounts,
      };
    });
  },
};

export type SqliteWorkerApi = typeof sqliteWorkerApi;

Comlink.expose(sqliteWorkerApi);
