import type { SqlJsStatic } from 'sql.js';
import {
  compareCommentaryEntries,
  createCommentaryEntryId,
  isFootnotesMode,
  type CommentariesInfo,
  type CommentaryBookAbbreviation,
  type CommentaryContentFragment,
  type CommentaryEntry,
} from '@/domain/mybible/commentariesSchema';

export interface RawCommentariesSqliteData {
  info: CommentariesInfo;
  entries: CommentaryEntry[];
  books?: CommentaryBookAbbreviation[];
  contentFragments?: CommentaryContentFragment[];
}

export interface CompileCommentariesSqliteInput {
  info: CommentariesInfo;
  entries: CommentaryEntry[];
  books?: CommentaryBookAbbreviation[];
  contentFragments?: CommentaryContentFragment[];
}

function parseNullableInt(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? Math.trunc(num) : null;
}

export function readCommentariesSqliteWithInstance(
  SQL: SqlJsStatic,
  bytes: Uint8Array,
): RawCommentariesSqliteData {
  const db = new SQL.Database(bytes);
  try {
    const tablesRes = db.exec(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';",
    );
    const tableSet = new Set<string>(
      (tablesRes[0]?.values ?? []).map((row) => String(row[0])),
    );

    const info: CommentariesInfo = {};
    if (tableSet.has('info')) {
      const infoRes = db.exec('SELECT name, value FROM info;');
      for (const row of infoRes[0]?.values ?? []) {
        info[String(row[0])] = row[1] == null ? '' : String(row[1]);
      }
    }

    const entries: CommentaryEntry[] = [];
    if (tableSet.has('commentaries')) {
      const colsRes = db.exec('PRAGMA table_info(commentaries);');
      const colNames = new Set<string>(
        (colsRes[0]?.values ?? []).map((row) => String(row[1])),
      );

      const hasIsPreceding = colNames.has('is_preceding');
      const hasMarker = colNames.has('marker');

      const selectSql = `
        SELECT
          book_number,
          chapter_number_from,
          verse_number_from,
          chapter_number_to,
          verse_number_to,
          ${hasIsPreceding ? 'is_preceding' : 'NULL AS is_preceding'},
          ${hasMarker ? 'marker' : "'' AS marker"},
          text
        FROM commentaries
        ORDER BY book_number ASC, chapter_number_from ASC, verse_number_from ASC;
      `;

      const commRes = db.exec(selectSql);
      for (const row of commRes[0]?.values ?? []) {
        const rawPreceding = parseNullableInt(row[5]);
        entries.push({
          id: createCommentaryEntryId(),
          book_number: Number(row[0] ?? 10),
          chapter_number_from: Number(row[1] ?? 0),
          verse_number_from: parseNullableInt(row[2]),
          chapter_number_to: parseNullableInt(row[3]),
          verse_number_to: parseNullableInt(row[4]),
          is_preceding: rawPreceding === 1 ? 1 : rawPreceding === 0 ? 0 : null,
          marker: row[6] == null ? '' : String(row[6]),
          text: row[7] == null ? '' : String(row[7]),
        });
      }
    }

    let books: CommentaryBookAbbreviation[] | undefined;
    if (tableSet.has('books')) {
      const booksRes = db.exec(
        'SELECT book_number, short_name FROM books ORDER BY book_number ASC;',
      );
      books = (booksRes[0]?.values ?? []).map((row) => ({
        book_number: Number(row[0]),
        short_name: row[1] == null ? '' : String(row[1]),
      }));
    }

    let contentFragments: CommentaryContentFragment[] | undefined;
    if (tableSet.has('content_fragments')) {
      const fragRes = db.exec(
        'SELECT id, fragment FROM content_fragments ORDER BY id ASC;',
      );
      contentFragments = (fragRes[0]?.values ?? []).map((row) => ({
        id: String(row[0] ?? ''),
        fragment: row[1] == null ? '' : String(row[1]),
      }));
    }

    return { info, entries, books, contentFragments };
  } finally {
    db.close();
  }
}

export function compileCommentariesSqliteWithInstance(
  SQL: SqlJsStatic,
  input: CompileCommentariesSqliteInput,
): Uint8Array {
  const db = new SQL.Database();
  const footnotes = isFootnotesMode(input.info);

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

      db.run(`
        CREATE TABLE commentaries (
          book_number NUMERIC,
          chapter_number_from NUMERIC,
          verse_number_from NUMERIC,
          chapter_number_to NUMERIC,
          verse_number_to NUMERIC,
          is_preceding NUMERIC,
          marker TEXT,
          text TEXT
        );
      `);
      db.run(
        'CREATE INDEX commentaries_index ON commentaries (book_number, chapter_number_from, verse_number_from);',
      );

      const sortedEntries = [...input.entries].sort(compareCommentaryEntries);
      const commStmt = db.prepare(`
        INSERT INTO commentaries (
          book_number,
          chapter_number_from,
          verse_number_from,
          chapter_number_to,
          verse_number_to,
          is_preceding,
          marker,
          text
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);
      `);
      try {
        for (const entry of sortedEntries) {
          const isBookLevel = !footnotes && entry.chapter_number_from === 0;
          const chapterFrom = isBookLevel ? 0 : entry.chapter_number_from;
          const verseFrom = isBookLevel ? null : entry.verse_number_from;
          const chapterTo =
            footnotes || isBookLevel
              ? null
              : entry.chapter_number_to ??
                (entry.verse_number_to !== null ? chapterFrom : null);
          const verseTo = footnotes || isBookLevel ? null : entry.verse_number_to;
          const isPreceding =
            footnotes || isBookLevel ? null : entry.is_preceding;
          const markerVal = footnotes
            ? entry.marker.trim() || null
            : entry.marker.trim() || null;

          commStmt.run([
            entry.book_number,
            chapterFrom,
            verseFrom,
            chapterTo,
            verseTo,
            isPreceding,
            markerVal,
            entry.text,
          ]);
        }
      } finally {
        commStmt.free();
      }

      if (input.books && input.books.length > 0) {
        db.run('CREATE TABLE books (book_number NUMERIC, short_name TEXT);');
        const bookStmt = db.prepare(
          'INSERT INTO books (book_number, short_name) VALUES (?, ?);',
        );
        try {
          for (const b of input.books) {
            bookStmt.run([b.book_number, b.short_name]);
          }
        } finally {
          bookStmt.free();
        }
      }

      if (input.contentFragments && input.contentFragments.length > 0) {
        db.run('CREATE TABLE content_fragments (id TEXT, fragment TEXT);');
        db.run(
          'CREATE UNIQUE INDEX content_fragments_index ON content_fragments (id);',
        );
        const fragStmt = db.prepare(
          'INSERT INTO content_fragments (id, fragment) VALUES (?, ?);',
        );
        try {
          for (const f of input.contentFragments) {
            fragStmt.run([f.id, f.fragment]);
          }
        } finally {
          fragStmt.free();
        }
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
