export type BundleEntryCategory = 'sqlite' | 'font' | 'theme' | 'bookmark' | 'note' | 'other';

export interface BundleEntryItem {
  id: string;
  /** Path inside the `.bundle.zip`, e.g. `MyPlan.plan.SQLite3` or `user/fonts/MyFont.ttf` */
  path: string;
  category: BundleEntryCategory;
  bytes: Uint8Array;
  sizeBytes: number;
  /** Validation summary for `.SQLite3` entries */
  sqliteValid?: boolean;
  sqliteErrorCount?: number;
  sqliteWarningCount?: number;
  detectedModuleType?: string;
}

export interface BundleDocument {
  abbreviation: string;
  description: string;
  languageCode: string;
  entries: BundleEntryItem[];
}

export interface BundleValidationIssue {
  code: string;
  path?: string;
  params?: Record<string, string | number>;
}

export interface BundleValidationResult {
  valid: boolean;
  issues: BundleValidationIssue[];
  errorCount: number;
  warningCount: number;
}

export function isValidBundleAbbreviation(abbr: string): boolean {
  const trimmed = abbr.trim();
  if (!trimmed || trimmed.length > 48) return false;
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(trimmed) && !/\.(bundle|zip|sqlite3)$/i.test(trimmed);
}

export function createEmptyBundleDocument(): BundleDocument {
  return {
    abbreviation: 'mi-bundle',
    description: 'Paquete combinado de módulos MyBible',
    languageCode: 'es',
    entries: [],
  };
}

export function normalizeBundleEntryPath(rawPath: string): string {
  return rawPath
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .replace(/\/{2,}/g, '/')
    .trim();
}

export function inferBundleEntryCategory(path: string): BundleEntryCategory {
  const lower = normalizeBundleEntryPath(path).toLowerCase();
  if (lower.endsWith('.sqlite3')) return 'sqlite';
  if (lower.endsWith('.ttf') || lower.endsWith('.otf')) return 'font';
  if (lower.endsWith('.theme.json')) return 'theme';
  if (lower.endsWith('.mbb.json')) return 'bookmark';
  if (lower.startsWith('user/notes/')) return 'note';
  return 'other';
}

/**
 * Suggests a canonical MyBible bundle path based on the uploaded file extension.
 */
export function suggestBundlePathForFile(fileName: string): string {
  const baseName = normalizeBundleEntryPath(fileName).split('/').pop() || fileName;
  const lower = baseName.toLowerCase();
  if (lower.endsWith('.sqlite3')) return baseName;
  if (lower.endsWith('.ttf') || lower.endsWith('.otf')) return `user/fonts/${baseName}`;
  if (lower.endsWith('.theme.json')) return `user/themes/${baseName}`;
  if (lower.endsWith('.mbb.json')) return `user/bookmarks/${baseName}`;
  return `user/notes/${baseName}`;
}

export function validateBundleDocument(doc: BundleDocument): BundleValidationResult {
  const issues: BundleValidationIssue[] = [];
  let errorCount = 0;
  let warningCount = 0;

  const pushError = (issue: BundleValidationIssue) => {
    issues.push(issue);
    errorCount += 1;
  };
  const pushWarning = (issue: BundleValidationIssue) => {
    issues.push(issue);
    warningCount += 1;
  };

  if (!isValidBundleAbbreviation(doc.abbreviation)) {
    pushError({ code: 'INVALID_ABBREVIATION' });
  }
  if (doc.entries.length === 0) {
    pushError({ code: 'EMPTY_BUNDLE' });
  }

  const seenPaths = new Set<string>();
  let sqliteCount = 0;

  for (const entry of doc.entries) {
    const norm = normalizeBundleEntryPath(entry.path);
    if (!norm) {
      pushError({ code: 'EMPTY_ENTRY_PATH', path: entry.path });
      continue;
    }
    const lower = norm.toLowerCase();
    if (seenPaths.has(lower)) {
      pushError({ code: 'DUPLICATE_ENTRY_PATH', path: norm });
    } else {
      seenPaths.add(lower);
    }

    if (entry.category === 'sqlite') {
      sqliteCount += 1;
      if ((entry.sqliteErrorCount ?? 0) > 0) {
        pushError({
          code: 'SQLITE_ENTRY_INVALID',
          path: norm,
          params: { count: entry.sqliteErrorCount ?? 0 },
        });
      }
    } else if (entry.category === 'font' && !lower.startsWith('user/fonts/')) {
      pushWarning({ code: 'NON_CANONICAL_FONT_PATH', path: norm });
    } else if (entry.category === 'theme' && !lower.startsWith('user/themes/')) {
      pushWarning({ code: 'NON_CANONICAL_THEME_PATH', path: norm });
    } else if (entry.category === 'bookmark' && !lower.startsWith('user/bookmarks/')) {
      pushWarning({ code: 'NON_CANONICAL_BOOKMARK_PATH', path: norm });
    }
  }

  if (doc.entries.length > 0 && sqliteCount === 0) {
    pushWarning({ code: 'NO_SQLITE_ENTRIES' });
  }

  return {
    valid: errorCount === 0,
    issues,
    errorCount,
    warningCount,
  };
}
