import type {
  ModuleInspectionSummary,
  ValidationIssue,
} from '@/domain/adapters/ModuleAdapter';
import type { MyBibleModuleType } from '@/domain/mybible/moduleTypes';

const HTML_TAG_REGEX = /<\/?[a-z][\s\S]*>/i;

function validateCommonInfo(summary: ModuleInspectionSummary, issues: ValidationIssue[]): void {
  if (!summary.tables.includes('info')) {
    issues.push({
      code: 'MISSING_INFO_TABLE',
      severity: 'error',
      messageKey: 'inspector.issues.missingInfoTable',
    });
    return;
  }

  if ('name' in summary.info) {
    issues.push({
      code: 'INVALID_INFO_KEY_NAME',
      severity: 'warning',
      messageKey: 'inspector.issues.invalidInfoKeyName',
    });
  }

  if ('author' in summary.info) {
    issues.push({
      code: 'INVALID_INFO_KEY_AUTHOR',
      severity: 'warning',
      messageKey: 'inspector.issues.invalidInfoKeyAuthor',
    });
  }

  const desc = summary.info.description ?? '';
  if (!desc.trim()) {
    issues.push({
      code: 'MISSING_DESCRIPTION',
      severity: 'warning',
      messageKey: 'inspector.issues.missingDescription',
    });
  } else if (HTML_TAG_REGEX.test(desc)) {
    issues.push({
      code: 'HTML_IN_DESCRIPTION',
      severity: 'warning',
      messageKey: 'inspector.issues.htmlInDescription',
    });
  }
}

export function detectModuleTypeFromTables(tables: readonly string[]): MyBibleModuleType | null {
  const set = new Set(tables);
  if (set.has('reading_plan')) return 'plan';
  if (set.has('devotions')) return 'devotions';
  if (set.has('verses') && (set.has('books') || set.has('books_all'))) return 'bible';
  if (set.has('dictionary') || set.has('words')) return 'dictionary';
  if (set.has('commentaries')) return 'commentaries';
  if (set.has('cross_references')) return 'crossreferences';
  if (set.has('subheadings')) return 'subheadings';
  return null;
}

export function validateModuleSummaryByType(summary: ModuleInspectionSummary): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (summary.moduleType === 'bundle') {
    const entries = summary.bundleEntries ?? [];
    if (entries.length === 0) {
      issues.push({
        code: 'EMPTY_BUNDLE',
        severity: 'error',
        messageKey: 'inspector.issues.emptyBundle',
      });
    }
    const sqliteCount = entries.filter((e) => e.kind === 'sqlite').length;
    if (sqliteCount === 0) {
      issues.push({
        code: 'BUNDLE_NO_SQLITE',
        severity: 'warning',
        messageKey: 'inspector.issues.bundleNoSqlite',
      });
    }
    for (const entry of entries) {
      if (entry.sqliteValidation) {
        const subErrors = entry.sqliteValidation.issues.filter((i) => i.severity === 'error').length;
        if (subErrors > 0) {
          issues.push({
            code: 'BUNDLE_INNER_MODULE_ERROR',
            severity: 'error',
            messageKey: 'inspector.issues.bundleInnerError',
            params: { path: entry.path, count: subErrors },
          });
        }
      }
    }
    return issues;
  }

  validateCommonInfo(summary, issues);

  const tables = new Set(summary.tables);
  const indexes = new Set(summary.indexes);
  const metrics = summary.deepMetrics;

  switch (summary.moduleType) {
    case 'plan': {
      if (!tables.has('reading_plan')) {
        issues.push({
          code: 'MISSING_READING_PLAN_TABLE',
          severity: 'error',
          messageKey: 'inspector.issues.missingTable',
          params: { table: 'reading_plan' },
        });
      }
      if (!indexes.has('reading_plan_index')) {
        issues.push({
          code: 'MISSING_READING_PLAN_INDEX',
          severity: 'warning',
          messageKey: 'inspector.issues.missingIndex',
          params: { index: 'reading_plan_index' },
        });
      }
      if (summary.info.language && !Object.keys(summary.info).some((k) => k.startsWith('description_'))) {
        issues.push({
          code: 'PLAN_LANGUAGE_WITHOUT_DESCRIPTION_LL',
          severity: 'info',
          messageKey: 'inspector.issues.planLanguageHint',
        });
      }
      if ((metrics?.planNullEndChapterCount ?? 0) > 0) {
        issues.push({
          code: 'PLAN_NULL_END_CHAPTER',
          severity: 'error',
          messageKey: 'inspector.issues.planNullEndChapter',
          params: { count: metrics?.planNullEndChapterCount ?? 0 },
        });
      }
      if ((metrics?.planInvalidDayCount ?? 0) > 0) {
        issues.push({
          code: 'PLAN_INVALID_DAY',
          severity: 'error',
          messageKey: 'inspector.issues.planInvalidDay',
          params: { count: metrics?.planInvalidDayCount ?? 0 },
        });
      }
      if ((metrics?.planInvalidEveningCount ?? 0) > 0) {
        issues.push({
          code: 'PLAN_INVALID_EVENING',
          severity: 'error',
          messageKey: 'inspector.issues.planInvalidEvening',
          params: { count: metrics?.planInvalidEveningCount ?? 0 },
        });
      }
      if ((metrics?.planInvalidItemCount ?? 0) > 0) {
        issues.push({
          code: 'PLAN_INVALID_ITEM',
          severity: 'error',
          messageKey: 'inspector.issues.planInvalidItem',
          params: { count: metrics?.planInvalidItemCount ?? 0 },
        });
      }
      if ((metrics?.planDuplicateSlotCount ?? 0) > 0) {
        issues.push({
          code: 'PLAN_DUPLICATE_SLOT',
          severity: 'warning',
          messageKey: 'inspector.issues.planDuplicateSlot',
          params: { count: metrics?.planDuplicateSlotCount ?? 0 },
        });
      }
      if ((metrics?.planChapterOrderErrorCount ?? 0) > 0) {
        issues.push({
          code: 'PLAN_CHAPTER_ORDER_ERROR',
          severity: 'error',
          messageKey: 'inspector.issues.planChapterOrder',
          params: { count: metrics?.planChapterOrderErrorCount ?? 0 },
        });
      }
      break;
    }

    case 'devotions': {
      if (!tables.has('devotions')) {
        issues.push({
          code: 'MISSING_DEVOTIONS_TABLE',
          severity: 'error',
          messageKey: 'inspector.issues.missingTable',
          params: { table: 'devotions' },
        });
      }
      if (!indexes.has('devotions_index')) {
        issues.push({
          code: 'MISSING_DEVOTIONS_INDEX',
          severity: 'warning',
          messageKey: 'inspector.issues.missingIndex',
          params: { index: 'devotions_index' },
        });
      }
      if ((metrics?.devotionsInvalidDayCount ?? 0) > 0) {
        issues.push({
          code: 'DEVOTIONS_INVALID_DAY',
          severity: 'error',
          messageKey: 'inspector.issues.devotionsInvalidDay',
          params: { count: metrics?.devotionsInvalidDayCount ?? 0 },
        });
      }
      if ((metrics?.devotionsDuplicateDayCount ?? 0) > 0) {
        issues.push({
          code: 'DEVOTIONS_DUPLICATE_DAY',
          severity: 'error',
          messageKey: 'inspector.issues.devotionsDuplicateDay',
          params: { count: metrics?.devotionsDuplicateDayCount ?? 0 },
        });
      }
      if ((metrics?.devotionsForbiddenHtmlCount ?? 0) > 0) {
        issues.push({
          code: 'DEVOTIONS_FORBIDDEN_HTML',
          severity: 'warning',
          messageKey: 'inspector.issues.devotionsForbiddenHtml',
          params: { count: metrics?.devotionsForbiddenHtmlCount ?? 0 },
        });
      }
      if ((metrics?.devotionsScriptTagCount ?? 0) > 0) {
        issues.push({
          code: 'DEVOTIONS_SCRIPT_TAG',
          severity: 'error',
          messageKey: 'inspector.issues.devotionsScriptTag',
          params: { count: metrics?.devotionsScriptTagCount ?? 0 },
        });
      }
      break;
    }

    case 'bible': {
      if (!tables.has('books') && !tables.has('books_all')) {
        issues.push({
          code: 'MISSING_BOOKS_TABLE',
          severity: 'error',
          messageKey: 'inspector.issues.missingTable',
          params: { table: 'books / books_all' },
        });
      }
      if (!tables.has('verses')) {
        issues.push({
          code: 'MISSING_VERSES_TABLE',
          severity: 'error',
          messageKey: 'inspector.issues.missingTable',
          params: { table: 'verses' },
        });
      }
      if (!indexes.has('verses_index')) {
        issues.push({
          code: 'MISSING_VERSES_INDEX',
          severity: 'warning',
          messageKey: 'inspector.issues.missingIndex',
          params: { index: 'verses_index' },
        });
      }
      if ((metrics?.bibleOrphanVerseBookCount ?? 0) > 0) {
        issues.push({
          code: 'BIBLE_ORPHAN_VERSE_BOOKS',
          severity: 'error',
          messageKey: 'inspector.issues.bibleOrphanBooks',
          params: { count: metrics?.bibleOrphanVerseBookCount ?? 0 },
        });
      }
      if ((metrics?.bibleInvalidStrongTagCount ?? 0) > 0) {
        issues.push({
          code: 'BIBLE_INVALID_STRONG_TAGS',
          severity: 'warning',
          messageKey: 'inspector.issues.bibleInvalidStrongs',
          params: { count: metrics?.bibleInvalidStrongTagCount ?? 0 },
        });
      }
      if ((metrics?.bibleChapterGapCount ?? 0) > 0 || (metrics?.bibleVerseGapCount ?? 0) > 0) {
        issues.push({
          code: 'BIBLE_VERSES_GAPS',
          severity: 'warning',
          messageKey: 'inspector.issues.bibleVersesGaps',
          params: {
            chapterGaps: metrics?.bibleChapterGapCount ?? 0,
            verseGaps: metrics?.bibleVerseGapCount ?? 0,
          },
        });
      }
      if (metrics?.bibleHasPbTag) {
        issues.push({
          code: 'BIBLE_USES_PB_TAG',
          severity: 'info',
          messageKey: 'inspector.issues.bibleUsesPb',
        });
      }
      break;
    }

    case 'dictionary': {
      if (!tables.has('dictionary') && !tables.has('words')) {
        issues.push({
          code: 'MISSING_DICTIONARY_TABLE',
          severity: 'error',
          messageKey: 'inspector.issues.missingTable',
          params: { table: 'dictionary / words' },
        });
      }
      if (!summary.info.type && !summary.info.is_strong) {
        issues.push({
          code: 'DICTIONARY_IS_STRONG_TRAP',
          severity: 'warning',
          messageKey: 'inspector.issues.dictionaryIsStrongTrap',
        });
      }
      if (!summary.info.informative_references_to_verses) {
        issues.push({
          code: 'DICTIONARY_INFORMATIVE_REFS_OMITTED',
          severity: 'info',
          messageKey: 'inspector.issues.dictionaryInformativeRefs',
        });
      }
      break;
    }

    case 'commentaries': {
      if (!tables.has('commentaries')) {
        issues.push({
          code: 'MISSING_COMMENTARIES_TABLE',
          severity: 'error',
          messageKey: 'inspector.issues.missingTable',
          params: { table: 'commentaries' },
        });
      }
      if (!indexes.has('commentaries_index')) {
        issues.push({
          code: 'MISSING_COMMENTARIES_INDEX',
          severity: 'warning',
          messageKey: 'inspector.issues.missingIndex',
          params: { index: 'commentaries_index' },
        });
      }
      if (
        summary.info.is_footnotes === 'true' &&
        (metrics?.commentariesFootnoteWithChapterToCount ?? 0) > 0
      ) {
        issues.push({
          code: 'COMMENTARIES_FOOTNOTE_CHAPTER_TO',
          severity: 'error',
          messageKey: 'inspector.issues.commentariesFootnoteChapterTo',
          params: { count: metrics?.commentariesFootnoteWithChapterToCount ?? 0 },
        });
      }
      if (
        summary.info.is_footnotes === 'true' &&
        (metrics?.commentariesMissingMarkerCount ?? 0) > 0
      ) {
        issues.push({
          code: 'COMMENTARIES_FOOTNOTE_MISSING_MARKER',
          severity: 'warning',
          messageKey: 'inspector.issues.commentariesMissingMarker',
          params: { count: metrics?.commentariesMissingMarkerCount ?? 0 },
        });
      }
      if ((metrics?.commentariesInvalidCoordsCount ?? 0) > 0) {
        issues.push({
          code: 'COMMENTARIES_INVALID_COORDS',
          severity: 'error',
          messageKey: 'inspector.issues.commentariesInvalidCoords',
          params: { count: metrics?.commentariesInvalidCoordsCount ?? 0 },
        });
      }
      if ((metrics?.commentariesForbiddenHtmlCount ?? 0) > 0) {
        issues.push({
          code: 'COMMENTARIES_FORBIDDEN_HTML',
          severity: 'warning',
          messageKey: 'inspector.issues.commentariesForbiddenHtml',
          params: { count: metrics?.commentariesForbiddenHtmlCount ?? 0 },
        });
      }
      if ((metrics?.commentariesScriptTagCount ?? 0) > 0) {
        issues.push({
          code: 'COMMENTARIES_SCRIPT_TAG',
          severity: 'error',
          messageKey: 'inspector.issues.commentariesScriptTag',
          params: { count: metrics?.commentariesScriptTagCount ?? 0 },
        });
      }
      break;
    }

    case 'crossreferences': {
      if (!tables.has('cross_references')) {
        issues.push({
          code: 'MISSING_CROSS_REFERENCES_TABLE',
          severity: 'error',
          messageKey: 'inspector.issues.missingTable',
          params: { table: 'cross_references' },
        });
      }
      if (!indexes.has('book_and_chapter')) {
        issues.push({
          code: 'MISSING_BOOK_AND_CHAPTER_INDEX',
          severity: 'warning',
          messageKey: 'inspector.issues.missingIndex',
          params: { index: 'book_and_chapter' },
        });
      }
      if (
        summary.info.requires_reverse_processing === 'true' &&
        !indexes.has('book_and_chapter_to')
      ) {
        issues.push({
          code: 'MISSING_BOOK_AND_CHAPTER_TO_INDEX',
          severity: 'warning',
          messageKey: 'inspector.issues.missingIndex',
          params: { index: 'book_and_chapter_to' },
        });
      }
      if ((metrics?.crossRefsInvalidCoordCount ?? 0) > 0) {
        issues.push({
          code: 'CROSSREFS_INVALID_COORDS',
          severity: 'error',
          messageKey: 'inspector.issues.crossRefsInvalidCoords',
          params: { count: metrics?.crossRefsInvalidCoordCount ?? 0 },
        });
      }
      if ((metrics?.crossRefsInvalidRangeCount ?? 0) > 0) {
        issues.push({
          code: 'CROSSREFS_INVALID_RANGE',
          severity: 'error',
          messageKey: 'inspector.issues.crossRefsInvalidRange',
          params: { count: metrics?.crossRefsInvalidRangeCount ?? 0 },
        });
      }
      break;
    }

    case 'subheadings': {
      if (!tables.has('subheadings')) {
        issues.push({
          code: 'MISSING_SUBHEADINGS_TABLE',
          severity: 'error',
          messageKey: 'inspector.issues.missingTable',
          params: { table: 'subheadings' },
        });
      }
      if ((metrics?.subheadingsWithBPrefixCount ?? 0) > 0) {
        issues.push({
          code: 'SUBHEADINGS_X_TAG_WITH_B_PREFIX',
          severity: 'warning',
          messageKey: 'inspector.issues.subheadingsWithBPrefix',
          params: { count: metrics?.subheadingsWithBPrefixCount ?? 0 },
        });
      }
      if ((metrics?.subheadingsInvalidPositionCount ?? 0) > 0) {
        issues.push({
          code: 'SUBHEADINGS_INVALID_POSITION',
          severity: 'error',
          messageKey: 'inspector.issues.subheadingsInvalidPosition',
          params: { count: metrics?.subheadingsInvalidPositionCount ?? 0 },
        });
      }
      if (!indexes.has('subheadings_index')) {
        issues.push({
          code: 'MISSING_SUBHEADINGS_INDEX',
          severity: 'warning',
          messageKey: 'inspector.issues.missingIndex',
          params: { index: 'subheadings_index' },
        });
      }
      break;
    }
  }

  return issues;
}
