import type { Database, SqlJsStatic } from 'sql.js';
import type { SqliteDeepInspectionMetrics } from '@/domain/adapters/ModuleAdapter';

export interface SqliteInspectionRaw {
  sqliteVersion: string;
  tables: string[];
  indexes: string[];
  info: Record<string, string>;
  rowCounts: Record<string, number>;
  deepMetrics: SqliteDeepInspectionMetrics;
}

function queryScalarNumber(db: Database, sql: string): number {
  const res = db.exec(sql);
  return Number(res[0]?.values[0]?.[0] ?? 0);
}

export function inspectSqliteWithInstance(
  SQL: SqlJsStatic,
  bytes: Uint8Array,
): SqliteInspectionRaw {
  const db = new SQL.Database(bytes);
  try {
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
      rowCounts[table] = queryScalarNumber(db, `SELECT COUNT(*) FROM "${escaped}";`);
    }

    const tableSet = new Set(tables);
    const deepMetrics: SqliteDeepInspectionMetrics = {};

    if (tableSet.has('reading_plan')) {
      deepMetrics.planNullEndChapterCount = queryScalarNumber(
        db,
        "SELECT COUNT(*) FROM reading_plan WHERE end_chapter IS NULL OR TRIM(CAST(end_chapter AS TEXT)) = '';",
      );
      deepMetrics.planInvalidDayCount = queryScalarNumber(
        db,
        'SELECT COUNT(*) FROM reading_plan WHERE day IS NULL OR day < 1;',
      );
      deepMetrics.planInvalidEveningCount = queryScalarNumber(
        db,
        'SELECT COUNT(*) FROM reading_plan WHERE evening NOT IN (0, 1);',
      );
      deepMetrics.planInvalidItemCount = queryScalarNumber(
        db,
        'SELECT COUNT(*) FROM reading_plan WHERE item IS NULL OR item < 1;',
      );
      deepMetrics.planDuplicateSlotCount = queryScalarNumber(
        db,
        'SELECT COUNT(*) FROM (SELECT day, evening, item FROM reading_plan GROUP BY day, evening, item HAVING COUNT(*) > 1);',
      );
      deepMetrics.planChapterOrderErrorCount = queryScalarNumber(
        db,
        'SELECT COUNT(*) FROM reading_plan WHERE end_chapter IS NOT NULL AND start_chapter > end_chapter;',
      );

      const sampleRes = db.exec(
        'SELECT day, evening, item, book_number, start_chapter, start_verse, end_chapter, end_verse FROM reading_plan ORDER BY day ASC, evening ASC, item ASC LIMIT 15;',
      );
      deepMetrics.planSampleRows = (sampleRes[0]?.values ?? []).map((r) => ({
        day: Number(r[0] ?? 0),
        evening: Number(r[1] ?? 0),
        item: Number(r[2] ?? 0),
        book_number: Number(r[3] ?? 0),
        start_chapter: Number(r[4] ?? 0),
        start_verse: r[5] == null || r[5] === '' ? null : Number(r[5]),
        end_chapter: Number(r[6] ?? 0),
        end_verse: r[7] == null || r[7] === '' ? null : Number(r[7]),
      }));
    }

    if (tableSet.has('devotions')) {
      deepMetrics.devotionsInvalidDayCount = queryScalarNumber(
        db,
        'SELECT COUNT(*) FROM devotions WHERE day IS NULL OR day < 1;',
      );
      deepMetrics.devotionsDuplicateDayCount = queryScalarNumber(
        db,
        'SELECT COUNT(*) FROM (SELECT day FROM devotions GROUP BY day HAVING COUNT(*) > 1);',
      );
      deepMetrics.devotionsForbiddenHtmlCount = queryScalarNumber(
        db,
        "SELECT COUNT(*) FROM devotions WHERE LOWER(devotion) LIKE '%<html%' OR LOWER(devotion) LIKE '%<body%';",
      );
      deepMetrics.devotionsScriptTagCount = queryScalarNumber(
        db,
        "SELECT COUNT(*) FROM devotions WHERE LOWER(devotion) LIKE '%<script%';",
      );
      const devSampleRes = db.exec(
        'SELECT day, SUBSTR(devotion, 1, 140) FROM devotions ORDER BY day ASC LIMIT 10;',
      );
      deepMetrics.devotionsSampleDays = (devSampleRes[0]?.values ?? []).map((r) => ({
        day: Number(r[0] ?? 0),
        preview: String(r[1] ?? ''),
      }));
    }

    if (tableSet.has('verses')) {
      if (tableSet.has('books_all')) {
        deepMetrics.bibleOrphanVerseBookCount = queryScalarNumber(
          db,
          'SELECT COUNT(DISTINCT book_number) FROM verses WHERE book_number NOT IN (SELECT book_number FROM books_all);',
        );
      } else if (tableSet.has('books')) {
        deepMetrics.bibleOrphanVerseBookCount = queryScalarNumber(
          db,
          'SELECT COUNT(DISTINCT book_number) FROM verses WHERE book_number NOT IN (SELECT book_number FROM books);',
        );
      }

      deepMetrics.bibleHasPbTag =
        queryScalarNumber(db, "SELECT COUNT(*) FROM verses WHERE text LIKE '%<pb/>%' LIMIT 1;") > 0;

      // Sample check for Strong's tags containing H/G prefixes (spec requires 1-4 digits only)
      const strongSample = db.exec(
        "SELECT text FROM verses WHERE text LIKE '%<S>%' LIMIT 250;",
      );
      let invalidStrongs = 0;
      const strongRe = /<S>([^<]+)<\/S>/g;
      for (const row of strongSample[0]?.values ?? []) {
        const text = String(row[0] ?? '');
        let m: RegExpExecArray | null;
        while ((m = strongRe.exec(text)) !== null) {
          if (!/^\d{1,4}$/.test((m[1] ?? '').trim())) {
            invalidStrongs++;
          }
        }
      }
      deepMetrics.bibleInvalidStrongTagCount = invalidStrongs;

      deepMetrics.bibleChapterGapCount = queryScalarNumber(
        db,
        'SELECT COUNT(*) FROM (SELECT book_number FROM verses WHERE chapter > 0 GROUP BY book_number HAVING MIN(chapter) != 1 OR COUNT(DISTINCT chapter) != MAX(chapter));',
      );
      deepMetrics.bibleVerseGapCount = queryScalarNumber(
        db,
        'SELECT COUNT(*) FROM (SELECT book_number, chapter FROM verses WHERE chapter > 0 AND verse > 0 GROUP BY book_number, chapter HAVING MIN(verse) != 1 OR COUNT(DISTINCT verse) != MAX(verse));',
      );
    }

    if (tableSet.has('commentaries')) {
      deepMetrics.commentariesInvalidCoordsCount = queryScalarNumber(
        db,
        'SELECT COUNT(*) FROM commentaries WHERE book_number IS NULL OR book_number < 1 OR chapter_number_from IS NULL OR chapter_number_from < 0;',
      );
      deepMetrics.commentariesForbiddenHtmlCount = queryScalarNumber(
        db,
        "SELECT COUNT(*) FROM commentaries WHERE LOWER(text) LIKE '%<html%' OR LOWER(text) LIKE '%<body%';",
      );
      deepMetrics.commentariesScriptTagCount = queryScalarNumber(
        db,
        "SELECT COUNT(*) FROM commentaries WHERE LOWER(text) LIKE '%<script%';",
      );

      if (info.is_footnotes === 'true') {
        deepMetrics.commentariesFootnoteWithChapterToCount = queryScalarNumber(
          db,
          "SELECT COUNT(*) FROM commentaries WHERE chapter_number_to IS NOT NULL AND TRIM(CAST(chapter_number_to AS TEXT)) != '';",
        );
        const colsRes = db.exec('PRAGMA table_info(commentaries);');
        const hasMarkerCol = (colsRes[0]?.values ?? []).some(
          (row) => String(row[1]) === 'marker',
        );
        deepMetrics.commentariesMissingMarkerCount = hasMarkerCol
          ? queryScalarNumber(
              db,
              "SELECT COUNT(*) FROM commentaries WHERE marker IS NULL OR TRIM(CAST(marker AS TEXT)) = '';",
            )
          : (rowCounts.commentaries ?? 0);
      }
    }

    if (tableSet.has('subheadings')) {
      deepMetrics.subheadingsWithBPrefixCount = queryScalarNumber(
        db,
        "SELECT COUNT(*) FROM subheadings WHERE subheading LIKE '%<x>B:%' OR subheading LIKE '%<x> B:%';",
      );
      deepMetrics.subheadingsInvalidPositionCount = queryScalarNumber(
        db,
        'SELECT COUNT(*) FROM subheadings WHERE book_number IS NULL OR book_number < 1 OR chapter IS NULL OR chapter < 1 OR verse IS NULL OR verse < 1 OR order_if_several IS NULL OR order_if_several < 0;',
      );
    }

    if (tableSet.has('cross_references')) {
      deepMetrics.crossRefsInvalidCoordCount = queryScalarNumber(
        db,
        'SELECT COUNT(*) FROM cross_references WHERE book IS NULL OR book < 1 OR chapter IS NULL OR chapter < 1 OR verse IS NULL OR verse < 1 OR book_to IS NULL OR book_to < 1 OR chapter_to IS NULL OR chapter_to < 1 OR verse_to_start IS NULL OR verse_to_start < 1;',
      );
      deepMetrics.crossRefsInvalidRangeCount = queryScalarNumber(
        db,
        'SELECT COUNT(*) FROM cross_references WHERE (verse_end IS NOT NULL AND verse_end < verse) OR (verse_to_end IS NOT NULL AND verse_to_end < verse_to_start);',
      );
    }

    return {
      sqliteVersion,
      tables,
      indexes,
      info,
      rowCounts,
      deepMetrics,
    };
  } finally {
    db.close();
  }
}

/**
 * Updates the `info` table inside an existing MyBible `.SQLite3` binary while
 * preserving every other table, index, and row intact.
 */
export function updateSqliteInfoTableWithInstance(
  SQL: SqlJsStatic,
  bytes: Uint8Array,
  nextInfo: Record<string, string>,
): Uint8Array {
  const db = new SQL.Database(bytes);
  try {
    db.run('BEGIN TRANSACTION;');
    try {
      db.run('CREATE TABLE IF NOT EXISTS info (name TEXT, value TEXT);');
      db.run('DELETE FROM info;');
      const stmt = db.prepare('INSERT INTO info (name, value) VALUES (?, ?);');
      try {
        for (const [key, value] of Object.entries(nextInfo)) {
          const trimmedKey = key.trim();
          if (!trimmedKey) continue;
          stmt.run([trimmedKey, value]);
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
