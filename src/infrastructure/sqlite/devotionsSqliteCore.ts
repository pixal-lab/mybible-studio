import type { SqlJsStatic } from 'sql.js';
import type {
  DevotionDayEntry,
  DevotionsInfo,
} from '@/domain/mybible/devotionsSchema';

export interface RawDevotionsSqliteData {
  info: DevotionsInfo;
  entries: DevotionDayEntry[];
}

export interface CompileDevotionsSqliteInput {
  info: DevotionsInfo;
  entries: DevotionDayEntry[];
}

export function readDevotionsSqliteWithInstance(
  SQL: SqlJsStatic,
  bytes: Uint8Array,
): RawDevotionsSqliteData {
  const db = new SQL.Database(bytes);
  try {
    const tablesRes = db.exec(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';",
    );
    const tableSet = new Set<string>(
      (tablesRes[0]?.values ?? []).map((row) => String(row[0])),
    );

    const info: DevotionsInfo = {};
    if (tableSet.has('info')) {
      const infoRes = db.exec('SELECT name, value FROM info;');
      for (const row of infoRes[0]?.values ?? []) {
        info[String(row[0])] = row[1] == null ? '' : String(row[1]);
      }
    }

    const entries: DevotionDayEntry[] = [];
    if (tableSet.has('devotions')) {
      const devRes = db.exec('SELECT day, devotion FROM devotions ORDER BY day ASC;');
      for (const row of devRes[0]?.values ?? []) {
        entries.push({
          day: Number(row[0]),
          devotion: row[1] == null ? '' : String(row[1]),
        });
      }
    }

    return { info, entries };
  } finally {
    db.close();
  }
}

export function compileDevotionsSqliteWithInstance(
  SQL: SqlJsStatic,
  input: CompileDevotionsSqliteInput,
): Uint8Array {
  const db = new SQL.Database();
  try {
    db.run('BEGIN TRANSACTION;');
    try {
      db.run('CREATE TABLE info (name TEXT, value TEXT);');
      const infoStmt = db.prepare('INSERT INTO info (name, value) VALUES (?, ?);');
      try {
        for (const [key, val] of Object.entries(input.info)) {
          if (val === undefined) continue;
          infoStmt.run([key, String(val)]);
        }
      } finally {
        infoStmt.free();
      }

      db.run('CREATE TABLE devotions (day NUMERIC, devotion TEXT);');
      db.run('CREATE UNIQUE INDEX devotions_index ON devotions (day ASC);');

      const sortedEntries = [...input.entries].sort((a, b) => a.day - b.day);
      const devStmt = db.prepare('INSERT INTO devotions (day, devotion) VALUES (?, ?);');
      try {
        for (const entry of sortedEntries) {
          devStmt.run([entry.day, entry.devotion]);
        }
      } finally {
        devStmt.free();
      }

      db.run('COMMIT;');
    } catch (err) {
      db.run('ROLLBACK;');
      throw err;
    }

    return db.export();
  } finally {
    db.close();
  }
}
