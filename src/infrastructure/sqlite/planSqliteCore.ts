import type { SqlJsStatic } from 'sql.js';
import {
  createPlanItemId,
  normalizePlanItemsOrder,
  type PlanReadingItem,
} from '@/domain/mybible/planSchema';

export interface RawPlanSqliteData {
  info: Record<string, string>;
  items: PlanReadingItem[];
}

export interface CompilePlanSqliteInput {
  info: Record<string, string>;
  items: ReadonlyArray<Omit<PlanReadingItem, 'id'>>;
}

export function readPlanSqliteWithInstance(
  SQL: SqlJsStatic,
  bytes: Uint8Array,
): RawPlanSqliteData {
  const db = new SQL.Database(bytes);
  try {
    const tablesRes = db.exec(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('info', 'reading_plan');",
    );
    const tableSet = new Set(
      (tablesRes[0]?.values ?? []).map((row) => String(row[0])),
    );

    const info: Record<string, string> = {};
    if (tableSet.has('info')) {
      const infoRes = db.exec('SELECT name, value FROM info;');
      for (const row of infoRes[0]?.values ?? []) {
        const key = String(row[0] ?? '');
        if (key) {
          info[key] = row[1] == null ? '' : String(row[1]);
        }
      }
    }

    const items: PlanReadingItem[] = [];
    if (tableSet.has('reading_plan')) {
      const planRes = db.exec(
        'SELECT day, evening, item, book_number, start_chapter, start_verse, end_chapter, end_verse FROM reading_plan ORDER BY day ASC, evening ASC, item ASC;',
      );
      for (const row of planRes[0]?.values ?? []) {
        const startChapter = Number(row[4] ?? 1);
        const endChapterRaw = row[6];
        items.push({
          id: createPlanItemId(),
          day: Math.max(1, Math.trunc(Number(row[0] ?? 1))),
          evening: Number(row[1] ?? 0) === 1 ? 1 : 0,
          item: Math.max(1, Math.trunc(Number(row[2] ?? 1))),
          book_number: Math.trunc(Number(row[3] ?? 10)),
          start_chapter: Math.max(1, Math.trunc(startChapter)),
          start_verse: row[5] == null ? null : Math.trunc(Number(row[5])),
          end_chapter:
            endChapterRaw == null
              ? Math.max(1, Math.trunc(startChapter))
              : Math.max(1, Math.trunc(Number(endChapterRaw))),
          end_verse: row[7] == null ? null : Math.trunc(Number(row[7])),
        });
      }
    }

    return {
      info,
      items: normalizePlanItemsOrder(items),
    };
  } finally {
    db.close();
  }
}

export function compilePlanSqliteWithInstance(
  SQL: SqlJsStatic,
  input: CompilePlanSqliteInput,
): Uint8Array {
  const db = new SQL.Database();
  try {
    db.run('CREATE TABLE info (name TEXT, value TEXT);');
    db.run(
      'CREATE TABLE reading_plan (day NUMERIC, evening NUMERIC, item NUMERIC, book_number NUMERIC, start_chapter NUMERIC, start_verse NUMERIC, end_chapter NUMERIC, end_verse NUMERIC);',
    );
    db.run(
      'CREATE INDEX reading_plan_index ON reading_plan (day, evening, item);',
    );

    db.run('BEGIN TRANSACTION;');
    const infoStmt = db.prepare('INSERT INTO info (name, value) VALUES (?, ?);');
    try {
      for (const [key, value] of Object.entries(input.info)) {
        if (!key.trim()) continue;
        infoStmt.run([key, value ?? '']);
      }
    } finally {
      infoStmt.free();
    }

    const planStmt = db.prepare(
      'INSERT INTO reading_plan (day, evening, item, book_number, start_chapter, start_verse, end_chapter, end_verse) VALUES (?, ?, ?, ?, ?, ?, ?, ?);',
    );
    try {
      for (const row of input.items) {
        planStmt.run([
          row.day,
          row.evening,
          row.item,
          row.book_number,
          row.start_chapter,
          row.start_verse,
          row.end_chapter,
          row.end_verse,
        ]);
      }
    } finally {
      planStmt.free();
    }
    db.run('COMMIT;');

    return db.export();
  } finally {
    db.close();
  }
}
