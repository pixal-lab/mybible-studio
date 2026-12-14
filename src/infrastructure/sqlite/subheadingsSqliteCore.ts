import type { SqlJsStatic } from 'sql.js';
import type {
  SubheadingEntry,
  SubheadingsInfo,
} from '@/domain/mybible/subheadingsSchema';

export interface RawSubheadingsSqliteData {
  info: SubheadingsInfo;
  entries: SubheadingEntry[];
}

export interface CompileSubheadingsSqliteInput {
  info: SubheadingsInfo;
  entries: SubheadingEntry[];
}

export function readSubheadingsSqliteWithInstance(
  SQL: SqlJsStatic,
  bytes: Uint8Array,
): RawSubheadingsSqliteData {
  const db = new SQL.Database(bytes);
  try {
    const tablesRes = db.exec(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';",
    );
    const tableSet = new Set<string>(
      (tablesRes[0]?.values ?? []).map((row) => String(row[0])),
    );

    const info: SubheadingsInfo = {};
    if (tableSet.has('info')) {
      const infoRes = db.exec('SELECT name, value FROM info;');
      for (const row of infoRes[0]?.values ?? []) {
        info[String(row[0])] = row[1] == null ? '' : String(row[1]);
      }
    }

    const entries: SubheadingEntry[] = [];
    if (tableSet.has('subheadings')) {
      const res = db.exec(
        'SELECT book_number, chapter, verse, order_if_several, subheading FROM subheadings ORDER BY book_number ASC, chapter ASC, verse ASC, order_if_several ASC;',
      );
      for (const row of res[0]?.values ?? []) {
        entries.push({
          book_number: Number(row[0]),
          chapter: Number(row[1]),
          verse: Number(row[2]),
          order_if_several: row[3] == null ? 1 : Number(row[3]),
          subheading: row[4] == null ? '' : String(row[4]),
        });
      }
    }

    return { info, entries };
  } finally {
    db.close();
  }
}

export function compileSubheadingsSqliteWithInstance(
  SQL: SqlJsStatic,
  input: CompileSubheadingsSqliteInput,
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

      db.run(
        'CREATE TABLE subheadings (book_number NUMERIC, chapter NUMERIC, verse NUMERIC, order_if_several NUMERIC, subheading TEXT);',
      );
      db.run(
        'CREATE UNIQUE INDEX subheadings_index ON subheadings(book_number, chapter, verse, order_if_several);',
      );

      const sortedEntries = [...input.entries].sort(
        (a, b) =>
          a.book_number - b.book_number ||
          a.chapter - b.chapter ||
          a.verse - b.verse ||
          a.order_if_several - b.order_if_several,
      );

      const stmt = db.prepare(
        'INSERT INTO subheadings (book_number, chapter, verse, order_if_several, subheading) VALUES (?, ?, ?, ?, ?);',
      );
      try {
        for (const entry of sortedEntries) {
          stmt.run([
            entry.book_number,
            entry.chapter,
            entry.verse,
            entry.order_if_several,
            entry.subheading,
          ]);
        }
      } finally {
        stmt.free();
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
