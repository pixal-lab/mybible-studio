import path from 'node:path';
import initSqlJs from 'sql.js';
import { describe, expect, it } from 'vitest';
import {
  applySmartPlanItemPatch,
  calculateNextReading,
  generateBalancedPlan,
  insertPlanItemRelative,
  parseLocalDateYmd,
  suggestAbbreviationFromTitle,
} from '@/domain/mybible/planCalculators';
import {
  exportPlanToJson,
  parsePlanFromJson,
  parsePlanFromOcrText,
  parsePlanFromText,
} from '@/domain/mybible/planImporter';
import {
  createPlanItemId,
  normalizePlanItemsOrder,
  validatePlanDocument,
  validatePlanItem,
  type PlanDocument,
} from '@/domain/mybible/planSchema';
import {
  compilePlanSqliteWithInstance,
  readPlanSqliteWithInstance,
} from '@/infrastructure/sqlite/planSqliteCore';

describe('plan domain, calculators, importer, and sqlite roundtrip', () => {
  it('validates start_verse against start_chapter and end_verse against end_chapter independently', () => {
    // Genesis 1 has 31 verses, Genesis 2 has 25 verses
    const validCrossChapter = {
      id: createPlanItemId(),
      day: 1,
      evening: 0 as const,
      item: 1,
      book_number: 10,
      start_chapter: 1,
      start_verse: 28,
      end_chapter: 2,
      end_verse: 25,
    };
    expect(validatePlanItem(validCrossChapter, 'RVR60').filter((i) => i.severity === 'error')).toHaveLength(0);

    const invalidEndVerse = {
      ...validCrossChapter,
      end_verse: 26, // Genesis 2 only has 25 verses!
    };
    const errors = validatePlanItem(invalidEndVerse, 'RVR60').filter((i) => i.severity === 'error');
    expect(errors.some((e) => e.code === 'PLAN_END_VERSE_OUT_OF_RANGE')).toBe(true);
  });

  it('calculates sequential next reading without overflowing Revelation', () => {
    const afterGen1 = calculateNextReading(
      {
        book_number: 10,
        start_chapter: 1,
        start_verse: null,
        end_chapter: 3,
        end_verse: null,
      },
      'RVR60',
    );
    expect(afterGen1).toEqual({
      book_number: 10,
      start_chapter: 4,
      start_verse: null,
      end_chapter: 6,
      end_verse: null,
    });

    // End of Jude (720) -> Revelation (730)
    const afterJude = calculateNextReading(
      {
        book_number: 720,
        start_chapter: 1,
        start_verse: null,
        end_chapter: 1,
        end_verse: null,
      },
      'RVR60',
    );
    expect(afterJude?.book_number).toBe(730);
    expect(afterJude?.start_chapter).toBe(1);

    // End of Revelation -> null
    const afterRev = calculateNextReading(
      {
        book_number: 730,
        start_chapter: 22,
        start_verse: null,
        end_chapter: 22,
        end_verse: null,
      },
      'RVR60',
    );
    expect(afterRev).toBeNull();
  });

  it('generates balanced plan with Day 1 populated and optional Sunday rest', () => {
    const items = generateBalancedPlan({
      startBookNumber: 470, // Matthew (28 ch)
      endBookNumber: 470,
      totalDays: 14,
      startDate: '2026-12-06', // Sunday
      restWeekdays: [0],
      eveningMode: 'morning_only',
      profile: 'RVR60',
    });
    expect(items.length).toBeGreaterThan(0);
    expect(items.some((i) => i.day === 1)).toBe(true);
    expect(items[0]?.book_number).toBe(470);
    expect(items[0]?.start_chapter).toBe(1);
    expect(items[items.length - 1]?.end_chapter).toBe(28);
  });

  it('parses local YYYY-MM-DD dates without UTC day-shift', () => {
    const d = parseLocalDateYmd('2026-01-01');
    expect(d?.getFullYear()).toBe(2026);
    expect(d?.getMonth()).toBe(0);
    expect(d?.getDate()).toBe(1);
  });

  it('imports from structured text and JSON roundtrip', () => {
    const textResult = parsePlanFromText(
      'Día 1: Gn 1-3, Mt 1 || Sal 1\nDía 2: Sal 23:1-6',
    );
    expect(textResult.warnings).toHaveLength(0);
    expect(textResult.items).toHaveLength(4);
    expect(textResult.items[0]).toMatchObject({
      day: 1,
      evening: 0,
      item: 1,
      book_number: 10,
      start_chapter: 1,
      end_chapter: 3,
    });
    expect(textResult.items[1]).toMatchObject({
      day: 1,
      evening: 0,
      item: 2,
      book_number: 470,
      start_chapter: 1,
      end_chapter: 1,
    });
    expect(textResult.items[2]).toMatchObject({
      day: 1,
      evening: 1,
      item: 1,
      book_number: 230,
      start_chapter: 1,
      end_chapter: 1,
    });
    expect(textResult.items[3]).toMatchObject({
      day: 2,
      item: 1,
      book_number: 230,
      start_chapter: 23,
      start_verse: 1,
      end_chapter: 23,
      end_verse: 6,
    });

    const doc: PlanDocument = {
      abbreviation: 'test-plan',
      info: { description: 'Test Plan' },
      items: textResult.items,
    };
    const json = exportPlanToJson(doc);
    const jsonResult = parsePlanFromJson(json);
    expect(jsonResult.abbreviation).toBe('test-plan');
    expect(jsonResult.items).toHaveLength(4);
  });

  it('parses OCR text from monthly devotional images (weekdays, spaces after colon, single verse, title)', () => {
    const sampleOcr = `
      Devocionales para junio
      IGLESIA BIBLICA BAUTISTA DE LA REINA
      Lunes 1 - Números 8: 5-19
      Martes 2 - Números 8: 20-26
      Sábado 6 - Números 10:11-24
      Lunes 8 - Números 10:29-35
      Jueves 25 - Josué 4:1-1
      Sábado 26 - 2 Pedro 3:18
      "...y tu palabra me fue por gozo..." (Jer. 15:16)
    `;
    const result = parsePlanFromOcrText(sampleOcr);
    expect(result.abbreviation).toBe('06-junio');
    expect(result.infoPatch?.description).toBe('Devocionales para junio');
    expect(result.items).toHaveLength(6);
    expect(result.items[0]).toMatchObject({
      day: 1,
      book_number: 40,
      start_chapter: 8,
      start_verse: 5,
      end_chapter: 8,
      end_verse: 19,
    });
    // Single verse: 2 Pedro 3:18
    expect(result.items[5]).toMatchObject({
      day: 26,
      book_number: 680,
      start_chapter: 3,
      start_verse: 18,
      end_chapter: 3,
      end_verse: 18,
    });
  });

  it('compiles and reads .plan.SQLite3 preserving custom info keys and reading_plan_index', async () => {
    const wasmPath = path.resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm');
    const SQL = await initSqlJs({ locateFile: () => wasmPath });

    const doc: PlanDocument = {
      abbreviation: 'ibblr-test',
      info: {
        description: 'Plan de prueba',
        description_es: 'Plan de prueba ES',
        custom_legacy_key: 'keep-me-intact',
      },
      items: [
        {
          id: createPlanItemId(),
          day: 1,
          evening: 0,
          item: 1,
          book_number: 10,
          start_chapter: 1,
          start_verse: null,
          end_chapter: 3,
          end_verse: null,
        },
        {
          id: createPlanItemId(),
          day: 1,
          evening: 1,
          item: 1,
          book_number: 470,
          start_chapter: 1,
          start_verse: 1,
          end_chapter: 1,
          end_verse: 17,
        },
      ],
    };

    expect(validatePlanDocument(doc, 'RVR60').valid).toBe(true);

    const bytes = compilePlanSqliteWithInstance(SQL, {
      info: doc.info,
      items: doc.items.map((row) => ({
        day: row.day,
        evening: row.evening,
        item: row.item,
        book_number: row.book_number,
        start_chapter: row.start_chapter,
        start_verse: row.start_verse,
        end_chapter: row.end_chapter,
        end_verse: row.end_verse,
      })),
    });

    const roundtrip = readPlanSqliteWithInstance(SQL, bytes);
    expect(roundtrip.info.custom_legacy_key).toBe('keep-me-intact');
    expect(roundtrip.info.description_es).toBe('Plan de prueba ES');
    expect(roundtrip.items).toHaveLength(2);
    expect(roundtrip.items[1]?.evening).toBe(1);
    expect(roundtrip.items[1]?.end_verse).toBe(17);

    // Verify reading_plan_index exists
    const db = new SQL.Database(bytes);
    try {
      const idxRes = db.exec(
        "SELECT name FROM sqlite_master WHERE type='index' AND name='reading_plan_index';",
      );
      expect(idxRes[0]?.values[0]?.[0]).toBe('reading_plan_index');
    } finally {
      db.close();
    }
  });

  it('applies smart chapter/verse synchronization and book clamping without blocking edits', () => {
    const base = {
      id: createPlanItemId(),
      day: 1,
      evening: 0 as const,
      item: 1,
      book_number: 230, // Psalms (150 ch)
      start_chapter: 119,
      start_verse: 100,
      end_chapter: 119,
      end_verse: 176,
    };

    // Moving start_chapter on a single-chapter range advances end_chapter
    const movedStart = applySmartPlanItemPatch(base, { start_chapter: 120 }, 'RVR60');
    expect(movedStart.start_chapter).toBe(120);
    expect(movedStart.end_chapter).toBe(120);
    expect(movedStart.start_verse).toBe(7); // Psalm 120 has 7 verses in RVR60
    expect(movedStart.end_verse).toBe(7);

    // Switching to a shorter book (Jude = 1 ch, 25 v) clamps chapters and verses safely
    const switchedBook = applySmartPlanItemPatch(base, { book_number: 720 }, 'RVR60');
    expect(switchedBook.start_chapter).toBe(1);
    expect(switchedBook.end_chapter).toBe(1);
    expect(switchedBook.start_verse).toBe(25);
    expect(switchedBook.end_verse).toBe(25);

    // Direct verse edits above chapter max are clamped to the chapter's max verses
    const gen1 = {
      ...base,
      book_number: 10,
      start_chapter: 1,
      start_verse: null,
      end_chapter: 1,
      end_verse: null,
    };
    const cappedStart = applySmartPlanItemPatch(gen1, { start_verse: 99 }, 'RVR60');
    expect(cappedStart.start_verse).toBe(31);
    const cappedEnd = applySmartPlanItemPatch(gen1, { end_verse: 99 }, 'RVR60');
    expect(cappedEnd.end_verse).toBe(31);
  });

  it('suggests clean module abbreviations from titles', () => {
    expect(suggestAbbreviationFromTitle('Plan de Lectura: Génesis & Éxodo 2026!')).toBe(
      'plan-de-lectura-genesis-exodo-2026',
    );
  });

  it('inserts readings before/after with day shifting or on the same day without shifting', () => {
    const initial = [
      {
        id: 'a',
        day: 1,
        evening: 0 as const,
        item: 1,
        book_number: 10,
        start_chapter: 1,
        start_verse: null,
        end_chapter: 1,
        end_verse: null,
      },
      {
        id: 'b',
        day: 2,
        evening: 0 as const,
        item: 1,
        book_number: 10,
        start_chapter: 2,
        start_verse: null,
        end_chapter: 2,
        end_verse: null,
      },
    ];

    // Insert before Day 1 -> shifts Day 1..2 to Day 2..3
    const beforeDay1 = insertPlanItemRelative(initial, 'a', 'before_shift', normalizePlanItemsOrder);
    expect(beforeDay1.map((r) => r.day)).toEqual([1, 2, 3]);
    expect(beforeDay1[1]?.id).toBe('a');
    expect(beforeDay1[2]?.id).toBe('b');

    // Insert after Day 1 -> new Day 2, shifts old Day 2 to Day 3
    const afterDay1 = insertPlanItemRelative(initial, 'a', 'after_shift', normalizePlanItemsOrder);
    expect(afterDay1.map((r) => r.day)).toEqual([1, 2, 3]);
    expect(afterDay1[0]?.id).toBe('a');
    expect(afterDay1[2]?.id).toBe('b');

    // Insert same day on Day 1 -> keeps Day 2 intact and sets item=1,2 on Day 1
    const sameDay1 = insertPlanItemRelative(initial, 'a', 'same_day', normalizePlanItemsOrder);
    expect(sameDay1.map((r) => r.day)).toEqual([1, 1, 2]);
    expect(sameDay1.map((r) => r.item)).toEqual([1, 2, 1]);
  });
});
