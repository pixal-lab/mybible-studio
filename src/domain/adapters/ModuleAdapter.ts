import type { MyBibleModuleType } from '@/domain/mybible/moduleTypes';

export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning' | 'info';
  messageKey: string;
  params?: Record<string, string | number>;
}

export interface SqliteDeepInspectionMetrics {
  /** Plan checks */
  planNullEndChapterCount?: number;
  planInvalidDayCount?: number;
  planInvalidEveningCount?: number;
  planInvalidItemCount?: number;
  planDuplicateSlotCount?: number;
  planChapterOrderErrorCount?: number;
  planSampleRows?: Array<{
    day: number;
    evening: number;
    item: number;
    book_number: number;
    start_chapter: number;
    start_verse: number | null;
    end_chapter: number;
    end_verse: number | null;
  }>;

  /** Devotions checks */
  devotionsInvalidDayCount?: number;
  devotionsDuplicateDayCount?: number;
  devotionsForbiddenHtmlCount?: number;
  devotionsScriptTagCount?: number;
  devotionsSampleDays?: Array<{ day: number; preview: string }>;

  /** Bible checks */
  bibleOrphanVerseBookCount?: number;
  bibleHasPbTag?: boolean;
  bibleInvalidStrongTagCount?: number;
  bibleChapterGapCount?: number;
  bibleVerseGapCount?: number;

  /** Commentaries checks */
  commentariesFootnoteWithChapterToCount?: number;
  commentariesMissingMarkerCount?: number;
  commentariesInvalidCoordsCount?: number;
  commentariesForbiddenHtmlCount?: number;
  commentariesScriptTagCount?: number;

  /** Subheadings checks */
  subheadingsWithBPrefixCount?: number;
  subheadingsInvalidPositionCount?: number;

  /** Cross-references checks */
  crossRefsInvalidCoordCount?: number;
  crossRefsInvalidRangeCount?: number;
}

export interface BundleEntrySummary {
  path: string;
  size: number;
  kind: 'sqlite' | 'font' | 'theme' | 'bookmark' | 'note' | 'other';
  sqliteValidation?: ModuleInspectionSummary;
}

export interface ModuleInspectionSummary {
  fileName: string;
  moduleType: MyBibleModuleType;
  detectedBy: 'filename' | 'schema' | 'bundle';
  sqliteVersion?: string;
  tables: string[];
  indexes: string[];
  info: Record<string, string>;
  rowCounts: Record<string, number>;
  deepMetrics?: SqliteDeepInspectionMetrics;
  zipEntries?: string[];
  bundleEntries?: BundleEntrySummary[];
  issues: ValidationIssue[];
}

export interface ModuleAdapter<TModel = unknown> {
  readonly type: MyBibleModuleType;
  readonly suffix: string;
  readonly routePath?: string;
  readonly supportsLanguageCodeInRegistry: boolean;
  readonly capabilities: {
    readonly inspect: boolean;
    readonly validate: boolean;
    readonly create: boolean;
    readonly edit: boolean;
  };
  validateSummary(summary: ModuleInspectionSummary): ValidationIssue[];
  createEmptyModel?(): TModel;
  compileToSqlite?(model: TModel): Promise<Uint8Array>;
  parseFromSqlite?(fileName: string, bytes: Uint8Array): Promise<TModel>;
}
