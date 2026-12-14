import initSqlJs from 'sql.js';
import { describe, expect, it } from 'vitest';
import {
  compileBundlePackage,
  loadBundleFromBytes,
} from '@/application/services/bundlePackageService';
import {
  createEmptyBundleDocument,
  suggestBundlePathForFile,
  validateBundleDocument,
} from '@/domain/mybible/bundleSchema';
import {
  createEmptyCrossReferencesDocument,
  parseCrossReferencesFromJson,
  validateCrossReferencesDocument,
} from '@/domain/mybible/crossReferencesSchema';
import { validateModuleSummaryByType } from '@/domain/mybible/moduleValidators';
import {
  buildSubheadingCrossRefTag,
  createEmptySubheadingsDocument,
  parseSubheadingsFromJson,
  validateSubheadingsDocument,
} from '@/domain/mybible/subheadingsSchema';
import {
  compileCrossReferencesSqliteWithInstance,
  readCrossReferencesSqliteWithInstance,
} from '@/infrastructure/sqlite/crossReferencesSqliteCore';
import { inspectSqliteWithInstance } from '@/infrastructure/sqlite/sqliteInspectorCore';
import {
  compileSubheadingsSqliteWithInstance,
  readSubheadingsSqliteWithInstance,
} from '@/infrastructure/sqlite/subheadingsSqliteCore';

describe('Hito 4A domain & SQLite round-trips', () => {
  it('validates and round-trips a .bundle.zip package', async () => {
    expect(suggestBundlePathForFile('MyFont.ttf')).toBe('user/fonts/MyFont.ttf');
    expect(suggestBundlePathForFile('Dark.theme.json')).toBe('user/themes/Dark.theme.json');
    expect(suggestBundlePathForFile('Notes.mbb.json')).toBe('user/bookmarks/Notes.mbb.json');
    expect(suggestBundlePathForFile('MyPlan.plan.SQLite3')).toBe('MyPlan.plan.SQLite3');

    const doc = createEmptyBundleDocument();
    expect(validateBundleDocument(doc).valid).toBe(false); // empty

    doc.entries.push({
      id: '1',
      path: 'user/fonts/Custom.ttf',
      category: 'font',
      bytes: new Uint8Array([1, 2, 3, 4]),
      sizeBytes: 4,
    });
    const res = validateBundleDocument(doc);
    expect(res.valid).toBe(true);
    expect(res.issues.some((i) => i.code === 'NO_SQLITE_ENTRIES')).toBe(true);

    const compiled = compileBundlePackage(doc);
    expect(compiled.zipFileName).toBe('mi-bundle.bundle.zip');

    const reloaded = await loadBundleFromBytes(compiled.zipFileName, compiled.zipBytes);
    expect(reloaded.abbreviation).toBe('mi-bundle');
    expect(reloaded.entries).toHaveLength(1);
    expect(reloaded.entries[0]?.path).toBe('user/fonts/Custom.ttf');
  });

  it('compiles, reads, and validates .subheadings.SQLite3 preserving extra info keys', async () => {
    const SQL = await initSqlJs();
    const doc = createEmptySubheadingsDocument();
    doc.info.custom_key = 'preserved-sub';
    doc.entries.push({
      book_number: 10,
      chapter: 1,
      verse: 2,
      order_if_several: 1,
      subheading: `Ver ${buildSubheadingCrossRefTag(500, 1, 1)}`,
    });

    expect(validateSubheadingsDocument(doc).valid).toBe(true);

    // Detect <x>B:...</x> warning
    const badDoc = {
      ...doc,
      entries: [
        {
          book_number: 10,
          chapter: 1,
          verse: 3,
          order_if_several: 1,
          subheading: '<x>B:500 1:1</x>',
        },
      ],
    };
    const badValidation = validateSubheadingsDocument(badDoc);
    expect(badValidation.issues.some((i) => i.code === 'X_TAG_WITH_B_PREFIX')).toBe(true);

    const bytes = compileSubheadingsSqliteWithInstance(SQL, {
      info: doc.info,
      entries: doc.entries,
    });
    const raw = readSubheadingsSqliteWithInstance(SQL, bytes);
    expect(raw.info.custom_key).toBe('preserved-sub');
    expect(raw.entries).toHaveLength(2);

    const inspected = inspectSqliteWithInstance(SQL, bytes);
    const issues = validateModuleSummaryByType({
      fileName: 'nuevos-subtitulos.subheadings.SQLite3',
      moduleType: 'subheadings',
      detectedBy: 'schema',
      tables: inspected.tables,
      indexes: inspected.indexes,
      info: inspected.info,
      rowCounts: inspected.rowCounts,
      deepMetrics: inspected.deepMetrics,
      issues: [],
    });
    expect(issues.filter((i) => i.severity === 'error')).toHaveLength(0);

    const imported = parseSubheadingsFromJson(
      JSON.stringify([{ book_number: 10, chapter: 2, verse: 1, subheading: 'Descanso' }]),
    );
    expect(imported).toHaveLength(1);
  });

  it('compiles, reads, and validates .crossreferences.SQLite3 with reverse index', async () => {
    const SQL = await initSqlJs();
    const doc = createEmptyCrossReferencesDocument();
    doc.info.requires_reverse_processing = 'true';
    doc.info.custom_xref = 'keep-me';

    expect(validateCrossReferencesDocument(doc).valid).toBe(true);

    const bytes = compileCrossReferencesSqliteWithInstance(SQL, {
      info: doc.info,
      entries: doc.entries,
    });
    const raw = readCrossReferencesSqliteWithInstance(SQL, bytes);
    expect(raw.info.custom_xref).toBe('keep-me');
    expect(raw.entries).toHaveLength(1);

    const inspected = inspectSqliteWithInstance(SQL, bytes);
    expect(inspected.indexes).toContain('book_and_chapter');
    expect(inspected.indexes).toContain('book_and_chapter_to');

    const issues = validateModuleSummaryByType({
      fileName: 'nuevas-referencias.crossreferences.SQLite3',
      moduleType: 'crossreferences',
      detectedBy: 'schema',
      tables: inspected.tables,
      indexes: inspected.indexes,
      info: inspected.info,
      rowCounts: inspected.rowCounts,
      deepMetrics: inspected.deepMetrics,
      issues: [],
    });
    expect(issues).toHaveLength(0);

    const imported = parseCrossReferencesFromJson(
      JSON.stringify([
        {
          book: 10,
          chapter: 1,
          verse: 1,
          book_to: 500,
          chapter_to: 1,
          verse_to_start: 1,
          votes: 50,
        },
      ]),
    );
    expect(imported).toHaveLength(1);
  });
});
