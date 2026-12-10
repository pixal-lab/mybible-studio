import path from 'node:path';
import initSqlJs, { type SqlJsStatic } from 'sql.js';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  buildBibleHref,
  buildCommentaryHref,
  buildDictionaryHref,
  createEmptyDevotionsDocument,
  parseDevotionsFromJson,
  parseDevotionsFromStructuredText,
  shiftDevotionDay,
  validateDevotionsDocument,
} from '@/domain/mybible/devotionsSchema';
import { validateModuleSummaryByType } from '@/domain/mybible/moduleValidators';
import {
  compileDevotionsSqliteWithInstance,
  readDevotionsSqliteWithInstance,
} from '@/infrastructure/sqlite/devotionsSqliteCore';
import { inspectSqliteWithInstance } from '@/infrastructure/sqlite/sqliteInspectorCore';

let SQL: SqlJsStatic;

beforeAll(async () => {
  const wasmPath = path.resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm');
  SQL = await initSqlJs({ locateFile: () => wasmPath });
});

describe('devotions domain & SQLite round-trip', () => {
  it('validates devotions rules: language, duplicate days, and forbidden html tags', () => {
    const doc = createEmptyDevotionsDocument();
    expect(validateDevotionsDocument(doc).valid).toBe(true);

    const invalid = {
      ...doc,
      info: { ...doc.info, language: '' },
      entries: [
        { day: 1, devotion: '<html><body><script>bad()</script></body></html>' },
        { day: 1, devotion: '<p>Duplicate</p>' },
      ],
    };

    const res = validateDevotionsDocument(invalid);
    expect(res.valid).toBe(false);
    const codes = res.issues.map((i) => i.code);
    expect(codes).toContain('MISSING_LANGUAGE');
    expect(codes).toContain('DUPLICATE_DAY');
    expect(codes).toContain('FORBIDDEN_HTML_WRAPPER');
    expect(codes).toContain('FORBIDDEN_SCRIPT_TAG');
  });

  it('builds valid B:, S:, and C:@ links and parses structured text and JSON imports', () => {
    expect(buildBibleHref(10, 1, 1)).toBe('B:10 1:1');
    expect(buildBibleHref(230, 23, 1, 6)).toBe('B:230 23:1-6');
    expect(buildBibleHref(470, 5)).toBe('B:470 5');
    expect(buildDictionaryHref(' H1254 ')).toBe('S:H1254');
    expect(buildCommentaryHref(10, 1, 5)).toBe('C:@10 1:5');

    const shifted = shiftDevotionDay(
      [
        { day: 1, devotion: '<p>One</p>' },
        { day: 2, devotion: '<p>Two</p>' },
      ],
      1,
      1,
    );
    expect(shifted.nextDay).toBe(2);
    expect(shifted.entries).toEqual([
      { day: 2, devotion: '<p>One</p>' },
      { day: 1, devotion: '<p>Two</p>' },
    ]);

    const textEntries = parseDevotionsFromStructuredText(
      'Día 1: Inicio\nPrimer párrafo\n\nDía 2: Seguimos\nSegundo párrafo',
    );
    expect(textEntries).toHaveLength(2);
    expect(textEntries[0]?.devotion).toContain('<h3>Inicio</h3>');
    expect(textEntries[1]?.day).toBe(2);

    const jsonImport = parseDevotionsFromJson(
      JSON.stringify({
        abbreviation: 'Pan',
        entries: [{ day: 1, devotion: '<p>Hola</p>' }],
      }),
    );
    expect(jsonImport.abbreviation).toBe('Pan');
    expect(jsonImport.entries).toHaveLength(1);
  });

  it('compiles and reads back .devotions.SQLite3 and passes inspector', () => {
    const doc = createEmptyDevotionsDocument();
    doc.info.custom_preserved = 'keep-me';
    doc.entries.push({
      day: 2,
      devotion: '<p>Día 2</p>',
    });

    const bytes = compileDevotionsSqliteWithInstance(SQL, {
      info: doc.info,
      entries: doc.entries,
    });

    const raw = readDevotionsSqliteWithInstance(SQL, bytes);
    expect(raw.info.custom_preserved).toBe('keep-me');
    expect(raw.entries).toHaveLength(2);

    const inspected = inspectSqliteWithInstance(SQL, bytes);
    const issues = validateModuleSummaryByType({
      fileName: 'nuevo-devocional.devotions.SQLite3',
      moduleType: 'devotions',
      detectedBy: 'schema',
      sqliteVersion: inspected.sqliteVersion,
      tables: inspected.tables,
      indexes: inspected.indexes,
      info: inspected.info,
      rowCounts: inspected.rowCounts,
      deepMetrics: inspected.deepMetrics,
      issues: [],
    });

    expect(issues.filter((i) => i.severity === 'error')).toEqual([]);
  });
});
