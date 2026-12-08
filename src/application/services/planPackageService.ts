import { parseModuleFileName } from '@/domain/mybible/moduleTypes';
import {
  isValidPlanAbbreviation,
  normalizePlanItemsOrder,
  type PlanDocument,
} from '@/domain/mybible/planSchema';
import { createUtf8Zip, extractZipEntries } from '@/infrastructure/archive/zipService';
import { ensureSqliteWorkerReady } from '@/infrastructure/sqlite/sqliteWorkerClient';

export interface CompiledPlanPackage {
  sqliteFileName: string;
  sqliteBytes: Uint8Array;
  zipFileName: string;
  zipBytes: Uint8Array;
}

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

export async function compilePlanPackage(
  doc: PlanDocument,
): Promise<CompiledPlanPackage> {
  const trimmedAbbr = doc.abbreviation.trim();
  if (!isValidPlanAbbreviation(trimmedAbbr)) {
    throw new Error('INVALID_PLAN_ABBREVIATION');
  }

  const normalizedItems = normalizePlanItemsOrder(doc.items);
  const worker = await ensureSqliteWorkerReady();

  const sqliteBytes = await worker.compilePlanDatabase({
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

  const sqliteFileName = `${trimmedAbbr}.plan.SQLite3`;
  const zipFileName = `${trimmedAbbr}.plan.zip`;
  const zipBytes = createUtf8Zip([{ name: sqliteFileName, data: sqliteBytes }]);

  return {
    sqliteFileName,
    sqliteBytes,
    zipFileName,
    zipBytes,
  };
}
