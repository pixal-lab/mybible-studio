import {
  packageSqliteModule,
  type CompiledModulePackage,
} from '@/application/services/modulePackageService';
import { parseModuleFileName } from '@/domain/mybible/moduleTypes';
import {
  isValidPlanAbbreviation,
  normalizePlanItemsOrder,
  type PlanDocument,
} from '@/domain/mybible/planSchema';
import { extractZipEntries } from '@/infrastructure/archive/zipService';
import { ensureSqliteWorkerReady } from '@/infrastructure/sqlite/sqliteWorkerClient';

export type CompiledPlanPackage = CompiledModulePackage;

export async function loadPlanFromBytes(
  fileName: string,
  bytes: Uint8Array,
): Promise<PlanDocument> {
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
  const abbreviation = parsedName?.abbreviation || 'plan';

  const worker = await ensureSqliteWorkerReady();
  const raw = await worker.readPlanDatabase(sqliteBytes);

  return {
    abbreviation,
    info: raw.info,
    items: raw.items,
  };
}

export async function compilePlanSqliteBytes(doc: PlanDocument): Promise<Uint8Array> {
  const trimmedAbbr = doc.abbreviation.trim();
  if (!isValidPlanAbbreviation(trimmedAbbr)) {
    throw new Error('INVALID_PLAN_ABBREVIATION');
  }

  const normalizedItems = normalizePlanItemsOrder(doc.items);
  const worker = await ensureSqliteWorkerReady();

  return worker.compilePlanDatabase({
    info: doc.info,
    items: normalizedItems.map((row) => ({
      day: row.day,
      evening: row.evening,
      item: row.item,
      book_number: row.book_number,
      start_chapter: row.start_chapter,
      start_verse: row.start_verse,
      end_chapter: row.end_chapter,
      end_verse: row.end_verse,
    })),
  });
}

export async function compilePlanPackage(
  doc: PlanDocument,
): Promise<CompiledPlanPackage> {
  const trimmedAbbr = doc.abbreviation.trim();
  const sqliteBytes = await compilePlanSqliteBytes(doc);
  return packageSqliteModule(trimmedAbbr, '.plan', sqliteBytes);
}
