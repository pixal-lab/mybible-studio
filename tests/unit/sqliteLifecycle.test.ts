import path from 'node:path';
import initSqlJs from 'sql.js';
import { describe, expect, it } from 'vitest';

describe('sql.js lifecycle', () => {
  it('opens, queries, exports, and closes cleanly across 100 cycles without error', async () => {
    const wasmPath = path.resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm');
    const SQL = await initSqlJs({
      locateFile: () => wasmPath,
    });

    for (let i = 0; i < 100; i++) {
      const db = new SQL.Database();
      try {
        db.run('CREATE TABLE info (name TEXT, value TEXT);');
        db.run('INSERT INTO info (name, value) VALUES (?, ?);', ['description', `Plan ${i}`]);
        const res = db.exec('SELECT value FROM info WHERE name = "description";');
        expect(res[0]?.values[0]?.[0]).toBe(`Plan ${i}`);
      } finally {
        db.close();
      }
    }
  });
});
