import initSqlJs from 'sql.js';
import { describe, expect, it } from 'vitest';
import {
  compileBundlePackage,
  loadBundleFromBytes,
} from '@/application/services/bundlePackageService';
import { getModuleAdapter } from '@/domain/adapters/adapterRegistry';
import {
  createEmptyBundleDocument,
  suggestBundlePathForFile,
  validateBundleDocument,
} from '@/domain/mybible/bundleSchema';
import {
  applyCommentaryScope,
  createCommentaryEntryId,
  createEmptyCommentariesDocument,
  formatCommentaryReference,
  inferCommentaryScope,
  validateCommentariesDocument,
} from '@/domain/mybible/commentariesSchema';
import { validateModuleSummaryByType } from '@/domain/mybible/moduleValidators';
import {
  buildRegistryShareMessage,
  evaluateRegistryShareReadiness,
} from '@/domain/mybible/registryShareHelpers';
import {
  computeFormatInfoBits,
  computeVersionInfoBits,
  encodeQrMatrix,
  generateQrCodeSvg,
} from '@/infrastructure/qr/qrCodeSvg';
import {
  compileCommentariesSqliteWithInstance,
  readCommentariesSqliteWithInstance,
} from '@/infrastructure/sqlite/commentariesSqliteCore';
import { inspectSqliteWithInstance } from '@/infrastructure/sqlite/sqliteInspectorCore';

describe('Hito 4 domain, SQLite round-trips, QR & Last-Mile helpers', () => {
  it('enforces definitive ModuleAdapter scope (only plan, devotions, commentaries, bundle editable)', () => {
    expect(getModuleAdapter('plan').capabilities.edit).toBe(true);
    expect(getModuleAdapter('devotions').capabilities.edit).toBe(true);
    expect(getModuleAdapter('commentaries').capabilities.edit).toBe(true);
    expect(getModuleAdapter('bundle').capabilities.edit).toBe(true);

    expect(getModuleAdapter('bible').capabilities.edit).toBe(false);
    expect(getModuleAdapter('dictionary').capabilities.edit).toBe(false);
    expect(getModuleAdapter('subheadings').capabilities.edit).toBe(false);
    expect(getModuleAdapter('crossreferences').capabilities.edit).toBe(false);
    expect(getModuleAdapter('subheadings').routePath).toBeUndefined();
    expect(getModuleAdapter('crossreferences').routePath).toBeUndefined();
  });

  it('validates and round-trips a .bundle.zip package', async () => {
    expect(suggestBundlePathForFile('MyFont.ttf')).toBe('user/fonts/MyFont.ttf');
    expect(suggestBundlePathForFile('Dark.theme.json')).toBe('user/themes/Dark.theme.json');
    expect(suggestBundlePathForFile('Notes.mbb.json')).toBe('user/bookmarks/Notes.mbb.json');
    expect(suggestBundlePathForFile('MyPlan.plan.SQLite3')).toBe('MyPlan.plan.SQLite3');

    const doc = createEmptyBundleDocument();
    expect(validateBundleDocument(doc).valid).toBe(false);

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

  it('compiles, reads, and validates .commentaries.SQLite3 across book/chapter/verse scopes and footnotes', async () => {
    const SQL = await initSqlJs();
    const doc = createEmptyCommentariesDocument();
    doc.info.custom_meta = 'preserved-comm';
    doc.books = [{ book_number: 10, short_name: 'Gén.' }];
    doc.contentFragments = [{ id: 'hdr', fragment: '<b>Estudio</b>' }];

    // Add book-level and chapter-level entries
    const bookEntry = applyCommentaryScope(
      {
        id: createCommentaryEntryId(),
        book_number: 10,
        chapter_number_from: 1,
        verse_number_from: 1,
        chapter_number_to: null,
        verse_number_to: null,
        is_preceding: null,
        marker: '',
        text: '<p>Introducción al libro de Génesis.</p>',
      },
      'book',
    );
    const chapterEntry = applyCommentaryScope(
      {
        id: createCommentaryEntryId(),
        book_number: 10,
        chapter_number_from: 2,
        verse_number_from: 1,
        chapter_number_to: null,
        verse_number_to: null,
        is_preceding: null,
        marker: '',
        text: '<p>Resumen de Génesis 2.</p>',
      },
      'chapter',
    );
    doc.entries.push(bookEntry, chapterEntry);

    expect(inferCommentaryScope(bookEntry)).toBe('book');
    expect(inferCommentaryScope(chapterEntry)).toBe('chapter');
    expect(formatCommentaryReference(bookEntry, 'es')).toBe('Génesis (Libro)');
    expect(formatCommentaryReference(chapterEntry, 'en')).toBe('Genesis 2 (Ch.)');
    expect(validateCommentariesDocument(doc, 'RVR60', 'es').valid).toBe(true);

    const bytes = compileCommentariesSqliteWithInstance(SQL, {
      info: doc.info,
      entries: doc.entries,
      books: doc.books,
      contentFragments: doc.contentFragments,
    });

    const raw = readCommentariesSqliteWithInstance(SQL, bytes);
    expect(raw.info.custom_meta).toBe('preserved-comm');
    expect(raw.entries).toHaveLength(3);
    // Book-level entry (chapter_number_from = 0) sorts first canonically
    expect(raw.entries[0]?.chapter_number_from).toBe(0);
    expect(raw.books).toEqual([{ book_number: 10, short_name: 'Gén.' }]);
    expect(raw.contentFragments).toEqual([{ id: 'hdr', fragment: '<b>Estudio</b>' }]);

    const inspected = inspectSqliteWithInstance(SQL, bytes);
    expect(inspected.indexes).toContain('commentaries_index');
    const issues = validateModuleSummaryByType({
      fileName: 'notas-estudio.commentaries.SQLite3',
      moduleType: 'commentaries',
      detectedBy: 'schema',
      tables: inspected.tables,
      indexes: inspected.indexes,
      info: inspected.info,
      rowCounts: inspected.rowCounts,
      deepMetrics: inspected.deepMetrics,
      issues: [],
    });
    expect(issues.filter((i) => i.severity === 'error')).toHaveLength(0);

    // Footnotes mode validation (duplicate marker on same verse + range forbidden)
    const fnDoc = createEmptyCommentariesDocument();
    fnDoc.info.is_footnotes = 'true';
    fnDoc.entries = [
      {
        id: 'fn-1',
        book_number: 500,
        chapter_number_from: 1,
        verse_number_from: 1,
        chapter_number_to: null,
        verse_number_to: null,
        is_preceding: null,
        marker: '[1]',
        text: '<p>Nota 1</p>',
      },
      {
        id: 'fn-2',
        book_number: 500,
        chapter_number_from: 1,
        verse_number_from: 1,
        chapter_number_to: null,
        verse_number_to: null,
        is_preceding: null,
        marker: '[1]',
        text: '<p>Nota duplicada</p>',
      },
    ];
    const fnVal = validateCommentariesDocument(fnDoc, 'RVR60', 'es');
    expect(fnVal.valid).toBe(false);
    expect(fnVal.issues.some((i) => i.code === 'FOOTNOTE_DUPLICATE_MARKER')).toBe(true);
  });

  it('generates ISO/IEC 18004 compliant QR matrices/SVGs and localized Last-Mile share messages', () => {
    // ISO/IEC 18004 Annex C & Annex D exact bit vectors
    expect(computeFormatInfoBits('M', 0)).toBe(0x5412);
    expect(computeFormatInfoBits('L', 0)).toBe(0x77c4);
    expect(computeVersionInfoBits(7)).toBe(0x07c94);
    expect(computeVersionInfoBits(10)).toBe(0x0a4d3);

    const dropboxRegistryUrl =
      'https://dl.dropbox.com/scl/fi/abc123xyz456/iglesia-2027.registry.json?rlkey=secretkey987654321&st=1234abcd';
    const matrix = encodeQrMatrix(dropboxRegistryUrl, 'M');
    expect(matrix.version).toBeGreaterThanOrEqual(6);
    expect(matrix.size).toBe(matrix.version * 4 + 17);
    // Top-left finder corners are dark
    expect(matrix.modules[0]?.[0]).toBe(true);
    expect(matrix.modules[6]?.[6]).toBe(true);

    const svg = generateQrCodeSvg(dropboxRegistryUrl, { ariaLabel: 'QR Iglesia' });
    expect(svg).toContain('<svg');
    expect(svg).toContain('aria-label="QR Iglesia"');

    const registry = {
      url: 'https://www.dropbox.com/scl/fi/abc123xyz456/iglesia-2027.registry.json?rlkey=secretkey987654321&dl=0',
      file_name: 'iglesia-2027.registry.json',
      description: 'Recursos Iglesia Local 2027',
      modules: [
        {
          file_name: 'plan2027.plan.zip',
          download_url: 'https://dl.dropbox.com/scl/fi/p/plan2027.plan.zip?rlkey=k1',
          language_code: '',
          description: 'Plan Bíblico Anual 2027',
          update_date: '2026-12-26',
          update_info: 'Inicial',
        },
      ],
    };

    const readiness = evaluateRegistryShareReadiness(registry, false);
    expect(readiness.hasUrl).toBe(true);
    expect(readiness.isDirectUrl).toBe(false);
    expect(readiness.normalizedUrl).toBe(
      'https://dl.dropbox.com/scl/fi/abc123xyz456/iglesia-2027.registry.json?rlkey=secretkey987654321',
    );

    const esMsg = buildRegistryShareMessage(registry, 'es');
    expect(esMsg).toContain('Recursos Iglesia Local 2027');
    expect(esMsg).toContain('Plan Bíblico Anual 2027');
    expect(esMsg).toContain('https://dl.dropbox.com/scl/fi/abc123xyz456/iglesia-2027.registry.json?rlkey=secretkey987654321');

    const enMsg = buildRegistryShareMessage(registry, 'en');
    expect(enMsg).toContain('How to install in MyBible');
  });
});
