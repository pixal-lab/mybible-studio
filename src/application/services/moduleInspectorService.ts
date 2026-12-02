import type {
  BundleEntrySummary,
  ModuleInspectionSummary,
} from '@/domain/adapters/ModuleAdapter';
import { getModuleAdapter } from '@/domain/adapters/adapterRegistry';
import { parseModuleFileName, type MyBibleModuleType } from '@/domain/mybible/moduleTypes';
import { detectModuleTypeFromTables } from '@/domain/mybible/moduleValidators';
import { extractZipEntries } from '@/infrastructure/archive/zipService';
import {
  ensureSqliteWorkerReady,
  type SqliteWorkerApi,
} from '@/infrastructure/sqlite/sqliteWorkerClient';
import type * as Comlink from 'comlink';

function classifyBundlePath(path: string): BundleEntrySummary['kind'] {
  const lower = path.toLowerCase();
  if (lower.endsWith('.sqlite3')) return 'sqlite';
  if (lower.includes('user/fonts/') || lower.endsWith('.ttf') || lower.endsWith('.otf')) {
    return 'font';
  }
  if (lower.includes('user/themes/') || lower.endsWith('.theme.json')) return 'theme';
  if (lower.includes('user/bookmarks/') || lower.endsWith('.mbb.json')) return 'bookmark';
  if (lower.includes('user/notes/')) return 'note';
  return 'other';
}

async function inspectSqliteBytes(
  fileName: string,
  sqliteBytes: Uint8Array,
  worker: Comlink.Remote<SqliteWorkerApi>,
  zipEntries?: string[],
): Promise<ModuleInspectionSummary> {
  const raw = await worker.inspectDatabase(sqliteBytes);
  const parsedName = parseModuleFileName(fileName);
  const tableType = detectModuleTypeFromTables(raw.tables);

  let moduleType: MyBibleModuleType = 'bible';
  let detectedBy: ModuleInspectionSummary['detectedBy'] = 'schema';

  if (tableType) {
    moduleType = tableType;
    detectedBy = 'schema';
  } else if (parsedName) {
    moduleType = parsedName.moduleType;
    detectedBy = 'filename';
  }

  const baseSummary: ModuleInspectionSummary = {
    fileName,
    moduleType,
    detectedBy,
    sqliteVersion: raw.sqliteVersion,
    tables: raw.tables,
    indexes: raw.indexes,
    info: raw.info,
    rowCounts: raw.rowCounts,
    deepMetrics: raw.deepMetrics,
    zipEntries,
    issues: [],
  };

  const adapter = getModuleAdapter(moduleType);
  baseSummary.issues = adapter.validateSummary(baseSummary);

  if (parsedName && parsedName.moduleType !== moduleType) {
    baseSummary.issues.unshift({
      code: 'FILENAME_SCHEMA_MISMATCH',
      severity: 'warning',
      messageKey: 'inspector.issues.filenameSchemaMismatch',
      params: {
        filenameType: parsedName.moduleType,
        schemaType: moduleType,
      },
    });
  }

  return baseSummary;
}

export async function inspectModuleBytes(
  fileName: string,
  bytes: Uint8Array,
): Promise<ModuleInspectionSummary> {
  const worker = await ensureSqliteWorkerReady();
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.zip')) {
    const entries = extractZipEntries(bytes);
    const entryNames = Object.keys(entries).filter((name) => !name.endsWith('/'));

    const isBundle =
      lower.includes('.bundle.') ||
      entryNames.some((n) => n.toLowerCase().startsWith('user/')) ||
      entryNames.filter((n) => n.toLowerCase().endsWith('.sqlite3')).length > 1;

    if (isBundle) {
      const bundleEntries: BundleEntrySummary[] = [];
      for (const entryPath of entryNames) {
        const entryData = entries[entryPath]!;
        const kind = classifyBundlePath(entryPath);
        if (kind === 'sqlite') {
          const baseName = entryPath.split('/').pop() ?? entryPath;
          const sqliteValidation = await inspectSqliteBytes(baseName, entryData, worker);
          bundleEntries.push({
            path: entryPath,
            size: entryData.byteLength,
            kind,
            sqliteValidation,
          });
        } else {
          bundleEntries.push({
            path: entryPath,
            size: entryData.byteLength,
            kind,
          });
        }
      }

      const summary: ModuleInspectionSummary = {
        fileName,
        moduleType: 'bundle',
        detectedBy: 'bundle',
        tables: [],
        indexes: [],
        info: {},
        rowCounts: {},
        zipEntries: entryNames,
        bundleEntries,
        issues: [],
      };
      summary.issues = getModuleAdapter('bundle').validateSummary(summary);
      return summary;
    }

    const sqliteEntryName = entryNames.find((name) => name.toLowerCase().endsWith('.sqlite3'));
    if (!sqliteEntryName) {
      throw new Error(`ZIP archive "${fileName}" does not contain a .SQLite3 file.`);
    }

    // Pre-4.8 ZIPs sometimes stored `.SQLite3` literally inside `<abbr><suffix>.zip`
    const effectiveName =
      sqliteEntryName.toLowerCase() === '.sqlite3' ? fileName : sqliteEntryName;

    return inspectSqliteBytes(effectiveName, entries[sqliteEntryName]!, worker, entryNames);
  }

  return inspectSqliteBytes(fileName, bytes, worker);
}
