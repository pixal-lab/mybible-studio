import {
  packageSqliteModule,
  type CompiledModulePackage,
} from '@/application/services/modulePackageService';
import {
  isValidCrossReferencesAbbreviation,
  type CrossReferencesDocument,
} from '@/domain/mybible/crossReferencesSchema';
import { parseModuleFileName } from '@/domain/mybible/moduleTypes';
import { extractZipEntries } from '@/infrastructure/archive/zipService';
import { ensureSqliteWorkerReady } from '@/infrastructure/sqlite/sqliteWorkerClient';

export type CompiledCrossReferencesPackage = CompiledModulePackage;

export async function loadCrossReferencesFromBytes(
  fileName: string,
  bytes: Uint8Array,
): Promise<CrossReferencesDocument> {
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
  const abbreviation = parsedName?.abbreviation || 'crossreferences';

  const worker = await ensureSqliteWorkerReady();
  const raw = await worker.readCrossReferencesDatabase(sqliteBytes);

  return {
    abbreviation,
    info: raw.info,
    entries: raw.entries,
  };
}

export async function compileCrossReferencesSqliteBytes(
  doc: CrossReferencesDocument,
): Promise<Uint8Array> {
  const trimmedAbbr = doc.abbreviation.trim();
  if (!isValidCrossReferencesAbbreviation(trimmedAbbr)) {
    throw new Error('INVALID_CROSS_REFERENCES_ABBREVIATION');
  }

  const worker = await ensureSqliteWorkerReady();
  return worker.compileCrossReferencesDatabase({
    info: doc.info,
    entries: doc.entries,
  });
}

export async function compileCrossReferencesPackage(
  doc: CrossReferencesDocument,
): Promise<CompiledCrossReferencesPackage> {
  const trimmedAbbr = doc.abbreviation.trim();
  const sqliteBytes = await compileCrossReferencesSqliteBytes(doc);
  return packageSqliteModule(trimmedAbbr, '.crossreferences', sqliteBytes);
}
