import type { SqlJsStatic } from 'sql.js';
import type {
  CrossReferenceEntry,
  CrossReferencesInfo,
} from '@/domain/mybible/crossReferencesSchema';

export interface RawCrossReferencesSqliteData {
  info: CrossReferencesInfo;
  entries: CrossReferenceEntry[];
}

export interface CompileCrossReferencesSqliteInput {
  info: CrossReferencesInfo;
  entries: CrossReferenceEntry[];
}

export function readCrossReferencesSqliteWithInstance(
  SQL: SqlJsStatic,
  bytes: Uint8Array,
): RawCrossReferencesSqliteData {
  const db = new SQL.Database(bytes);
  try {
    const tablesRes = db.exec(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';",
    );
    const tableSet = new Set<string>(
      (tablesRes[0]?.values ?? []).map((row) => String(row[0])),
    );

    const info: CrossReferencesInfo = {};
    if (tableSet.has('info')) {
      const infoRes = db.exec('SELECT name, value FROM info;');
      for (const row of infoRes[0]?.values ?? []) {
        info[String(row[0])] = row[1] == null ? '' : String(row[1]);
      }
    }

    const entries: CrossReferenceEntry[] = [];
    if (tableSet.has('cross_references')) {
      const res = db.exec(
        'SELECT book, chapter, verse, verse_end, book_to, chapter_to, verse_to_start, verse_to_end, votes FROM cross_references ORDER BY book ASC, chapter ASC, verse ASC, votes DESC;',
      );
      for (const row of res[0]?.values ?? []) {
        entries.push({
          book: Number(row[0]),
          chapter: Number(row[1]),
          verse: Number(row[2]),
          verse_end: row[3] == null ? null : Number(row[3]),
          book_to: Number(row[4]),
          chapter_to: Number(row[5]),
          verse_to_start: Number(row[6]),
          verse_to_end: row[7] == null ? null : Number(row[7]),
          votes: row[8] == null ? 0 : Number(row[8]),
        });
      }
    }

    return { info, entries };
  } finally {
    db.close();
  }
}

export function compileCrossReferencesSqliteWithInstance(
  SQL: SqlJsStatic,
  input: CompileCrossReferencesSqliteInput,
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
        'CREATE TABLE cross_references (book NUMERIC, chapter NUMERIC, verse NUMERIC, verse_end NUMERIC, book_to NUMERIC, chapter_to NUMERIC, verse_to_start NUMERIC, verse_to_end NUMERIC, votes NUMERIC);',
      );
      db.run('CREATE INDEX book_and_chapter ON cross_references(book, chapter);');

      if (input.info.requires_reverse_processing === 'true') {
        db.run('CREATE INDEX book_and_chapter_to ON cross_references(book_to, chapter_to);');
      }

      const sortedEntries = [...input.entries].sort(
        (a, b) =>
          a.book - b.book ||
          a.chapter - b.chapter ||
          a.verse - b.verse ||
          b.votes - a.votes ||
          a.book_to - b.book_to ||
          a.chapter_to - b.chapter_to ||
          a.verse_to_start - b.verse_to_start,
      );

      const stmt = db.prepare(
        'INSERT INTO cross_references (book, chapter, verse, verse_end, book_to, chapter_to, verse_to_start, verse_to_end, votes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);',
      );
      try {
        for (const entry of sortedEntries) {
          stmt.run([
            entry.book,
            entry.chapter,
            entry.verse,
            entry.verse_end,
            entry.book_to,
            entry.chapter_to,
            entry.verse_to_start,
            entry.verse_to_end,
            entry.votes,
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
