import {
  packageSqliteModule,
  type CompiledModulePackage,
} from '@/application/services/modulePackageService';
import {
  isValidCommentariesAbbreviation,
  type CommentariesDocument,
} from '@/domain/mybible/commentariesSchema';
import { parseModuleFileName } from '@/domain/mybible/moduleTypes';
import { extractZipEntries } from '@/infrastructure/archive/zipService';
import { ensureSqliteWorkerReady } from '@/infrastructure/sqlite/sqliteWorkerClient';

export type CompiledCommentariesPackage = CompiledModulePackage;

export async function loadCommentariesFromBytes(
  fileName: string,
  bytes: Uint8Array,
): Promise<CommentariesDocument> {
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

  const parsedName =
    parseModuleFileName(effectiveName) ?? parseModuleFileName(fileName);
  const abbreviation = parsedName?.abbreviation || 'comentarios';

  const worker = await ensureSqliteWorkerReady();
  const raw = await worker.readCommentariesDatabase(sqliteBytes);

  return {
    abbreviation,
    info: raw.info,
    entries: raw.entries,
    books: raw.books,
    contentFragments: raw.contentFragments,
  };
}

export async function compileCommentariesSqliteBytes(
  doc: CommentariesDocument,
): Promise<Uint8Array> {
  const trimmedAbbr = doc.abbreviation.trim();
  if (!isValidCommentariesAbbreviation(trimmedAbbr)) {
    throw new Error('INVALID_COMMENTARIES_ABBREVIATION');
  }

  const worker = await ensureSqliteWorkerReady();
  return worker.compileCommentariesDatabase({
    info: doc.info,
    entries: doc.entries,
    books: doc.books,
    contentFragments: doc.contentFragments,
  });
}

export async function compileCommentariesPackage(
  doc: CommentariesDocument,
): Promise<CompiledCommentariesPackage> {
  const trimmedAbbr = doc.abbreviation.trim();
  const sqliteBytes = await compileCommentariesSqliteBytes(doc);
  return packageSqliteModule(trimmedAbbr, '.commentaries', sqliteBytes);
}
