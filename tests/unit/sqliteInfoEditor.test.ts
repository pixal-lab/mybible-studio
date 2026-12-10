import path from 'node:path';
import initSqlJs, { type SqlJsStatic } from 'sql.js';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  inspectSqliteWithInstance,
  updateSqliteInfoTableWithInstance,
} from '@/infrastructure/sqlite/sqliteInspectorCore';

let SQL: SqlJsStatic;

beforeAll(async () => {
  const wasmPath = path.resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm');
  SQL = await initSqlJs({ locateFile: () => wasmPath });
});

describe('updateSqliteInfoTableWithInstance', () => {
  it('updates info entries while preserving all other tables and rows', () => {
    const db = new SQL.Database();
    let initialBytes: Uint8Array;
    try {
      db.run('CREATE TABLE info (name TEXT, value TEXT);');
      db.run("INSERT INTO info (name, value) VALUES ('description', 'Old Desc');");
      db.run("INSERT INTO info (name, value) VALUES ('author', 'Legacy');");
      db.run('CREATE TABLE devotions (day NUMERIC, devotion TEXT);');
      db.run('CREATE UNIQUE INDEX devotions_index ON devotions (day ASC);');
      db.run("INSERT INTO devotions (day, devotion) VALUES (1, '<p>Day 1</p>');");
      initialBytes = db.export();
    } finally {
      db.close();
    }

    const updatedBytes = updateSqliteInfoTableWithInstance(SQL, initialBytes, {
      description: 'New Desc',
      origin: 'MyBible Studio',
      language: 'es',
    });

    const summary = inspectSqliteWithInstance(SQL, updatedBytes);
    expect(summary.info).toEqual({
      description: 'New Desc',
      origin: 'MyBible Studio',
      language: 'es',
    });
    expect(summary.rowCounts.devotions).toBe(1);
    expect(summary.indexes).toContain('devotions_index');
  });
});
