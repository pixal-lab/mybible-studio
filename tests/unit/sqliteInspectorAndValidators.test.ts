import path from 'node:path';
import initSqlJs, { type SqlJsStatic } from 'sql.js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { ModuleInspectionSummary } from '@/domain/adapters/ModuleAdapter';
import { getModuleAdapter } from '@/domain/adapters/adapterRegistry';
import { detectModuleTypeFromTables } from '@/domain/mybible/moduleValidators';
import { inspectSqliteWithInstance } from '@/infrastructure/sqlite/sqliteInspectorCore';

let SQL: SqlJsStatic;

beforeAll(async () => {
  const wasmPath = path.resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm');
  SQL = await initSqlJs({ locateFile: () => wasmPath });
});

function buildSqliteBytes(setup: (db: InstanceType<SqlJsStatic['Database']>) => void): Uint8Array {
  const db = new SQL.Database();
  try {
    setup(db);
    return db.export();
  } finally {
    db.close();
  }
}

function runFullValidation(
  fileName: string,
  bytes: Uint8Array,
): ModuleInspectionSummary {
  const raw = inspectSqliteWithInstance(SQL, bytes);
  const moduleType = detectModuleTypeFromTables(raw.tables) ?? 'bible';
  const summary: ModuleInspectionSummary = {
    fileName,
    moduleType,
    detectedBy: 'schema',
    sqliteVersion: raw.sqliteVersion,
    tables: raw.tables,
    indexes: raw.indexes,
    info: raw.info,
    rowCounts: raw.rowCounts,
    deepMetrics: raw.deepMetrics,
    issues: [],
  };
  summary.issues = getModuleAdapter(moduleType).validateSummary(summary);
  return summary;
}

describe('sqliteInspector & moduleValidators (8 official types)', () => {
  it('validates a compliant .plan database with zero issues', () => {
    const bytes = buildSqliteBytes((db) => {
      db.run('CREATE TABLE info (name TEXT, value TEXT);');
      db.run("INSERT INTO info VALUES ('description', 'Plan Mensual'), ('description_es', 'Plan Mensual');");
      db.run(
        'CREATE TABLE reading_plan (day NUMERIC, evening NUMERIC, item NUMERIC, book_number NUMERIC, start_chapter NUMERIC, start_verse NUMERIC, end_chapter NUMERIC, end_verse NUMERIC);',
      );
      db.run('CREATE INDEX reading_plan_index ON reading_plan (day, evening, item);');
      db.run('INSERT INTO reading_plan VALUES (1, 0, 1, 10, 1, 1, 1, 31);');
    });

    const summary = runFullValidation('Demo.plan.SQLite3', bytes);
    expect(summary.moduleType).toBe('plan');
    expect(summary.issues).toEqual([]);
    expect(summary.deepMetrics?.planSampleRows).toHaveLength(1);
  });

  it('detects legacy info keys, missing index, and null end_chapter in .plan', () => {
    const bytes = buildSqliteBytes((db) => {
      db.run('CREATE TABLE info (name TEXT, value TEXT);');
      db.run("INSERT INTO info VALUES ('name', 'Bad'), ('author', 'Me'), ('description', '<b>Bad</b>');");
      db.run(
        'CREATE TABLE reading_plan (day NUMERIC, evening NUMERIC, item NUMERIC, book_number NUMERIC, start_chapter NUMERIC, start_verse NUMERIC, end_chapter NUMERIC, end_verse NUMERIC);',
      );
      db.run('INSERT INTO reading_plan VALUES (0, 2, 1, 10, 3, 1, NULL, 10);');
    });

    const summary = runFullValidation('Broken.plan.SQLite3', bytes);
    const codes = summary.issues.map((i) => i.code);
    expect(codes).toContain('INVALID_INFO_KEY_NAME');
    expect(codes).toContain('INVALID_INFO_KEY_AUTHOR');
    expect(codes).toContain('HTML_IN_DESCRIPTION');
    expect(codes).toContain('MISSING_READING_PLAN_INDEX');
    expect(codes).toContain('PLAN_NULL_END_CHAPTER');
    expect(codes).toContain('PLAN_INVALID_DAY');
    expect(codes).toContain('PLAN_INVALID_EVENING');
  });

  it('detects dictionary is_strong trap and bible Strong tag prefix errors', () => {
    const dictBytes = buildSqliteBytes((db) => {
      db.run('CREATE TABLE info (name TEXT, value TEXT);');
      db.run("INSERT INTO info VALUES ('description', 'Diccionario');");
      db.run('CREATE TABLE dictionary (topic TEXT, definition TEXT NOT NULL);');
      db.run("INSERT INTO dictionary VALUES ('Fe', '<p>Confianza</p>');");
    });

    const dictSummary = runFullValidation('Dict.dictionary.SQLite3', dictBytes);
    expect(dictSummary.issues.map((i) => i.code)).toContain('DICTIONARY_IS_STRONG_TRAP');

    const bibleBytes = buildSqliteBytes((db) => {
      db.run('CREATE TABLE info (name TEXT, value TEXT);');
      db.run("INSERT INTO info VALUES ('description', 'Biblia Demo');");
      db.run('CREATE TABLE books (book_number NUMERIC, book_color TEXT, short_name TEXT, long_name TEXT);');
      db.run("INSERT INTO books VALUES (10, '#ffffff', 'Gen', 'Genesis');");
      db.run('CREATE TABLE verses (book_number NUMERIC, chapter NUMERIC, verse NUMERIC, text TEXT);');
      db.run('CREATE UNIQUE INDEX verses_index ON verses (book_number, chapter, verse);');
      db.run("INSERT INTO verses VALUES (10, 1, 1, 'En el principio<S>H7225</S><pb/>');");
      db.run("INSERT INTO verses VALUES (10, 1, 3, 'Y dijo Dios (hueco en v2)');");
      db.run("INSERT INTO verses VALUES (20, 1, 1, 'Orphan book');");
    });

    const bibleSummary = runFullValidation('Demo.SQLite3', bibleBytes);
    const bibleCodes = bibleSummary.issues.map((i) => i.code);
    expect(bibleCodes).toContain('BIBLE_ORPHAN_VERSE_BOOKS');
    expect(bibleCodes).toContain('BIBLE_INVALID_STRONG_TAGS');
    expect(bibleCodes).toContain('BIBLE_VERSES_GAPS');
    expect(bibleCodes).toContain('BIBLE_USES_PB_TAG');
  });

  it('detects devotions, commentaries footnotes, crossreferences, and subheadings rules', () => {
    const devBytes = buildSqliteBytes((db) => {
      db.run('CREATE TABLE info (name TEXT, value TEXT);');
      db.run("INSERT INTO info VALUES ('description', 'Devocional');");
      db.run('CREATE TABLE devotions (day NUMERIC, devotion TEXT);');
      db.run("INSERT INTO devotions VALUES (1, '<html><body>Hola</body></html>');");
    });
    expect(runFullValidation('D.devotions.SQLite3', devBytes).issues.map((i) => i.code)).toContain(
      'DEVOTIONS_FORBIDDEN_HTML',
    );

    const commBytes = buildSqliteBytes((db) => {
      db.run('CREATE TABLE info (name TEXT, value TEXT);');
      db.run("INSERT INTO info VALUES ('description', 'Notas'), ('is_footnotes', 'true');");
      db.run(
        'CREATE TABLE commentaries (book_number NUMERIC, chapter_number_from NUMERIC, verse_number_from NUMERIC, chapter_number_to NUMERIC, verse_number_to NUMERIC, marker TEXT, text TEXT);',
      );
      db.run("INSERT INTO commentaries VALUES (10, 1, 1, 2, 1, 'a', 'Nota');");
    });
    expect(
      runFullValidation('C.commentaries.SQLite3', commBytes).issues.map((i) => i.code),
    ).toContain('COMMENTARIES_FOOTNOTE_CHAPTER_TO');

    const xrefBytes = buildSqliteBytes((db) => {
      db.run('CREATE TABLE info (name TEXT, value TEXT);');
      db.run("INSERT INTO info VALUES ('description', 'Refs'), ('requires_reverse_processing', 'true');");
      db.run(
        'CREATE TABLE cross_references (book NUMERIC, chapter NUMERIC, verse NUMERIC, verse_end NUMERIC, book_to NUMERIC, chapter_to NUMERIC, verse_to_start NUMERIC, verse_to_end NUMERIC, votes NUMERIC);',
      );
      db.run('CREATE INDEX book_and_chapter ON cross_references (book, chapter);');
    });
    expect(
      runFullValidation('X.crossreferences.SQLite3', xrefBytes).issues.map((i) => i.code),
    ).toContain('MISSING_BOOK_AND_CHAPTER_TO_INDEX');

    const subBytes = buildSqliteBytes((db) => {
      db.run('CREATE TABLE info (name TEXT, value TEXT);');
      db.run("INSERT INTO info VALUES ('description', 'Subheadings');");
      db.run(
        'CREATE TABLE subheadings (book_number NUMERIC, chapter NUMERIC, verse NUMERIC, order_if_several NUMERIC, subheading TEXT);',
      );
      db.run('CREATE UNIQUE INDEX subheadings_index ON subheadings(book_number, chapter, verse, order_if_several);');
      db.run("INSERT INTO subheadings VALUES (10, 1, 1, 1, 'Ver <x>500 1:1</x>');");
    });
    expect(runFullValidation('S.subheadings.SQLite3', subBytes).issues).toEqual([]);

    const badSubBytes = buildSqliteBytes((db) => {
      db.run('CREATE TABLE info (name TEXT, value TEXT);');
      db.run("INSERT INTO info VALUES ('description', 'Subheadings');");
      db.run(
        'CREATE TABLE subheadings (book_number NUMERIC, chapter NUMERIC, verse NUMERIC, order_if_several NUMERIC, subheading TEXT);',
      );
      db.run('CREATE UNIQUE INDEX subheadings_index ON subheadings(book_number, chapter, verse, order_if_several);');
      db.run("INSERT INTO subheadings VALUES (10, 1, 1, 1, 'Ver <x>B:500 1:1</x>');");
    });
    expect(
      runFullValidation('Bad.subheadings.SQLite3', badSubBytes).issues.map((i) => i.code),
    ).toContain('SUBHEADINGS_X_TAG_WITH_B_PREFIX');
  });

  it('detects deep devotions, subheadings, and crossreferences integrity errors', () => {
    const devBytes = buildSqliteBytes((db) => {
      db.run('CREATE TABLE info (name TEXT, value TEXT);');
      db.run("INSERT INTO info VALUES ('description', 'Devocional');");
      db.run('CREATE TABLE devotions (day NUMERIC, devotion TEXT);');
      db.run("INSERT INTO devotions VALUES (1, '<p>Uno</p>');");
      db.run("INSERT INTO devotions VALUES (1, '<script>alert(1)</script>');");
    });
    const devCodes = runFullValidation('Dup.devotions.SQLite3', devBytes).issues.map((i) => i.code);
    expect(devCodes).toContain('DEVOTIONS_DUPLICATE_DAY');
    expect(devCodes).toContain('DEVOTIONS_SCRIPT_TAG');

    const subBytes = buildSqliteBytes((db) => {
      db.run('CREATE TABLE info (name TEXT, value TEXT);');
      db.run("INSERT INTO info VALUES ('description', 'Subheadings');");
      db.run(
        'CREATE TABLE subheadings (book_number NUMERIC, chapter NUMERIC, verse NUMERIC, order_if_several NUMERIC, subheading TEXT);',
      );
      db.run('CREATE UNIQUE INDEX subheadings_index ON subheadings(book_number, chapter, verse, order_if_several);');
      db.run("INSERT INTO subheadings VALUES (10, 0, 1, 1, 'Inválido');");
    });
    expect(
      runFullValidation('BadPos.subheadings.SQLite3', subBytes).issues.map((i) => i.code),
    ).toContain('SUBHEADINGS_INVALID_POSITION');

    const xrefBytes = buildSqliteBytes((db) => {
      db.run('CREATE TABLE info (name TEXT, value TEXT);');
      db.run("INSERT INTO info VALUES ('description', 'Refs');");
      db.run(
        'CREATE TABLE cross_references (book NUMERIC, chapter NUMERIC, verse NUMERIC, verse_end NUMERIC, book_to NUMERIC, chapter_to NUMERIC, verse_to_start NUMERIC, verse_to_end NUMERIC, votes NUMERIC);',
      );
      db.run('CREATE INDEX book_and_chapter ON cross_references (book, chapter);');
      db.run('INSERT INTO cross_references VALUES (0, 1, 5, 2, 500, 1, 3, 1, 10);');
    });
    const xrefCodes = runFullValidation('Bad.crossreferences.SQLite3', xrefBytes).issues.map(
      (i) => i.code,
    );
    expect(xrefCodes).toContain('CROSSREFS_INVALID_COORDS');
    expect(xrefCodes).toContain('CROSSREFS_INVALID_RANGE');
  });
});
