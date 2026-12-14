import {
  packageSqliteModule,
  type CompiledModulePackage,
} from '@/application/services/modulePackageService';
import { parseModuleFileName } from '@/domain/mybible/moduleTypes';
import {
  isValidSubheadingsAbbreviation,
  type SubheadingsDocument,
} from '@/domain/mybible/subheadingsSchema';
import { extractZipEntries } from '@/infrastructure/archive/zipService';
import { ensureSqliteWorkerReady } from '@/infrastructure/sqlite/sqliteWorkerClient';

export type CompiledSubheadingsPackage = CompiledModulePackage;

export async function loadSubheadingsFromBytes(
  fileName: string,
  bytes: Uint8Array,
): Promise<SubheadingsDocument> {
  const isZip = fileName.toLowerCase().endsWith('.zip');
  let sqliteBytes = bytes;
  let effectiveName = fileName;

  if (isZip) {
    const entries = extractZipEntries(bytes);
    const sqliteEntryName = Object.keys(entries).find((name) =>
      name.toLowerCase().endsWith('.sqlite3'),
    );
    const extracted = sqliteEntryName ? entries[sqliteEntryName] : undefined;
    if (!sqliteEntryName || !extracted) {
      throw new Error('NO_SQLITE_IN_ZIP');
    }
    sqliteBytes = extracted;
    effectiveName = sqliteEntryName;
  }

  const parsedName = parseModuleFileName(effectiveName) ?? parseModuleFileName(fileName);
  const abbreviation = parsedName?.abbreviation || 'subheadings';

  const worker = await ensureSqliteWorkerReady();
  const raw = await worker.readSubheadingsDatabase(sqliteBytes);

  return {
    abbreviation,
    info: raw.info,
    entries: raw.entries,
  };
}

export async function compileSubheadingsSqliteBytes(
  doc: SubheadingsDocument,
): Promise<Uint8Array> {
  const trimmedAbbr = doc.abbreviation.trim();
  if (!isValidSubheadingsAbbreviation(trimmedAbbr)) {
    throw new Error('INVALID_SUBHEADINGS_ABBREVIATION');
  }

  const worker = await ensureSqliteWorkerReady();
  return worker.compileSubheadingsDatabase({
    info: doc.info,
    entries: doc.entries,
  });
}

export async function compileSubheadingsPackage(
  doc: SubheadingsDocument,
): Promise<CompiledSubheadingsPackage> {
  const trimmedAbbr = doc.abbreviation.trim();
  const sqliteBytes = await compileSubheadingsSqliteBytes(doc);
  return packageSqliteModule(trimmedAbbr, '.subheadings', sqliteBytes);
}
