import * as Comlink from 'comlink';
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import sqlWasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import {
  compileCommentariesSqliteWithInstance,
  readCommentariesSqliteWithInstance,
  type CompileCommentariesSqliteInput,
  type RawCommentariesSqliteData,
} from '@/infrastructure/sqlite/commentariesSqliteCore';
import {
  compileDevotionsSqliteWithInstance,
  readDevotionsSqliteWithInstance,
  type CompileDevotionsSqliteInput,
  type RawDevotionsSqliteData,
} from '@/infrastructure/sqlite/devotionsSqliteCore';
import {
  compilePlanSqliteWithInstance,
  readPlanSqliteWithInstance,
  type CompilePlanSqliteInput,
  type RawPlanSqliteData,
} from '@/infrastructure/sqlite/planSqliteCore';
import {
  inspectSqliteWithInstance,
  updateSqliteInfoTableWithInstance,
  type SqliteInspectionRaw,
} from '@/infrastructure/sqlite/sqliteInspectorCore';

export type { SqliteInspectionRaw };

let sqlPromise: Promise<SqlJsStatic> | null = null;

function getSqlInstance(): Promise<SqlJsStatic> {
  if (!sqlPromise) {
    sqlPromise = initSqlJs({
      locateFile: (file) => (file.endsWith('.wasm') ? sqlWasmUrl : file),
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
    const SQL = await getSqlInstance();
    return inspectSqliteWithInstance(SQL, bytes);
  },

  async readPlanDatabase(bytes: Uint8Array): Promise<RawPlanSqliteData> {
    const SQL = await getSqlInstance();
    return readPlanSqliteWithInstance(SQL, bytes);
  },

  async compilePlanDatabase(input: CompilePlanSqliteInput): Promise<Uint8Array> {
    const SQL = await getSqlInstance();
    return compilePlanSqliteWithInstance(SQL, input);
  },

  async readDevotionsDatabase(bytes: Uint8Array): Promise<RawDevotionsSqliteData> {
    const SQL = await getSqlInstance();
    return readDevotionsSqliteWithInstance(SQL, bytes);
  },

  async compileDevotionsDatabase(input: CompileDevotionsSqliteInput): Promise<Uint8Array> {
    const SQL = await getSqlInstance();
    return compileDevotionsSqliteWithInstance(SQL, input);
  },

  async readCommentariesDatabase(
    bytes: Uint8Array,
  ): Promise<RawCommentariesSqliteData> {
    const SQL = await getSqlInstance();
    return readCommentariesSqliteWithInstance(SQL, bytes);
  },

  async compileCommentariesDatabase(
    input: CompileCommentariesSqliteInput,
  ): Promise<Uint8Array> {
    const SQL = await getSqlInstance();
    return compileCommentariesSqliteWithInstance(SQL, input);
  },

  async updateInfoTable(
    bytes: Uint8Array,
    nextInfo: Record<string, string>,
  ): Promise<Uint8Array> {
    const SQL = await getSqlInstance();
    return updateSqliteInfoTableWithInstance(SQL, bytes, nextInfo);
  },
};

export type SqliteWorkerApi = typeof sqliteWorkerApi;

Comlink.expose(sqliteWorkerApi);
