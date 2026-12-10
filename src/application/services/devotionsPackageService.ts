import {
  packageSqliteModule,
  type CompiledModulePackage,
} from '@/application/services/modulePackageService';
import {
  isValidDevotionsAbbreviation,
  type DevotionsDocument,
} from '@/domain/mybible/devotionsSchema';
import { parseModuleFileName } from '@/domain/mybible/moduleTypes';
import { extractZipEntries } from '@/infrastructure/archive/zipService';
import { ensureSqliteWorkerReady } from '@/infrastructure/sqlite/sqliteWorkerClient';

export type CompiledDevotionsPackage = CompiledModulePackage;

export async function loadDevotionsFromBytes(
  fileName: string,
  bytes: Uint8Array,
): Promise<DevotionsDocument> {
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
  const abbreviation = parsedName?.abbreviation || 'devotions';

  const worker = await ensureSqliteWorkerReady();
  const raw = await worker.readDevotionsDatabase(sqliteBytes);

  return {
    abbreviation,
    info: raw.info,
    entries: raw.entries,
    fragments: raw.fragments,
  };
}

export async function compileDevotionsSqliteBytes(doc: DevotionsDocument): Promise<Uint8Array> {
  const trimmedAbbr = doc.abbreviation.trim();
  if (!isValidDevotionsAbbreviation(trimmedAbbr)) {
    throw new Error('INVALID_DEVOTIONS_ABBREVIATION');
  }

  const worker = await ensureSqliteWorkerReady();
  return worker.compileDevotionsDatabase({
    info: doc.info,
    entries: doc.entries,
    fragments: doc.fragments,
  });
}

export async function compileDevotionsPackage(
  doc: DevotionsDocument,
): Promise<CompiledDevotionsPackage> {
  const trimmedAbbr = doc.abbreviation.trim();
  const sqliteBytes = await compileDevotionsSqliteBytes(doc);
  return packageSqliteModule(trimmedAbbr, '.devotions', sqliteBytes);
}
