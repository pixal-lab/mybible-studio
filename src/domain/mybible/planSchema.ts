import { getBookByNumber, isValidBookNumber } from '@/domain/mybible/bibleCatalog';
import {
  getBookChapterCount,
  getChapterVerseCount,
  type VersificationProfile,
} from '@/domain/mybible/versification';

export interface PlanReadingItem {
  id: string;
  day: number;
  evening: 0 | 1;
  item: number;
  book_number: number;
  start_chapter: number;
  start_verse: number | null;
  end_chapter: number;
  end_verse: number | null;
}

export interface PlanDocument {
  abbreviation: string;
  info: Record<string, string>;
  items: PlanReadingItem[];
}

export interface PlanValidationIssue {
  code: string;
  severity: 'error' | 'warning' | 'info';
  messageKey: string;
  itemId?: string;
  params?: Record<string, string | number>;
}

const INVALID_ABBR_CHARS = /[\\/:*?"<>|]/;

let uidCounter = 0;
export function createPlanItemId(): string {
  uidCounter += 1;
  return `plan-item-${Date.now().toString(36)}-${uidCounter}`;
}

export function isValidPlanAbbreviation(abbreviation: string): boolean {
  const trimmed = abbreviation.trim();
  return Boolean(trimmed) && !INVALID_ABBR_CHARS.test(trimmed);
}

export function getVersificationProfileFromInfo(
  info: Record<string, string>,
  fallback: VersificationProfile = 'RVR60',
): VersificationProfile {
  if (info.russian_numbering === 'true') {
    return 'RUSSIAN';
  }
  return fallback;
}

export function validatePlanItem(
  row: PlanReadingItem,
  profile: VersificationProfile = 'RVR60',
): PlanValidationIssue[] {
  const issues: PlanValidationIssue[] = [];

  if (!Number.isInteger(row.day) || row.day < 1) {
    issues.push({
      code: 'PLAN_INVALID_DAY',
      severity: 'error',
      messageKey: 'plans.validation.invalidDay',
      itemId: row.id,
      params: { day: row.day },
    });
  }

  if (row.evening !== 0 && row.evening !== 1) {
    issues.push({
      code: 'PLAN_INVALID_EVENING',
      severity: 'error',
      messageKey: 'plans.validation.invalidEvening',
      itemId: row.id,
    });
  }

  if (!Number.isInteger(row.item) || row.item < 1) {
    issues.push({
      code: 'PLAN_INVALID_ITEM_ORDER',
      severity: 'error',
      messageKey: 'plans.validation.invalidItemOrder',
      itemId: row.id,
    });
  }

  if (!isValidBookNumber(row.book_number)) {
    issues.push({
      code: 'PLAN_INVALID_BOOK',
      severity: 'error',
      messageKey: 'plans.validation.invalidBook',
      itemId: row.id,
      params: { bookNumber: row.book_number },
    });
    return issues;
  }

  const book = getBookByNumber(row.book_number);
  if (book && !book.isProtocanonical) {
    issues.push({
      code: 'PLAN_DEUTEROCANONICAL_BOOK',
      severity: 'info',
      messageKey: 'plans.validation.deuterocanonicalInfo',
      itemId: row.id,
      params: { bookNumber: row.book_number },
    });
  }

  if (!Number.isInteger(row.start_chapter) || row.start_chapter < 1) {
    issues.push({
      code: 'PLAN_INVALID_START_CHAPTER',
      severity: 'error',
      messageKey: 'plans.validation.invalidStartChapter',
      itemId: row.id,
    });
    return issues;
  }

  if (!Number.isInteger(row.end_chapter) || row.end_chapter < row.start_chapter) {
    issues.push({
      code: 'PLAN_INVALID_END_CHAPTER',
      severity: 'error',
      messageKey: 'plans.validation.invalidEndChapter',
      itemId: row.id,
    });
    return issues;
  }

  const maxChapters = getBookChapterCount(row.book_number, profile);
  if (maxChapters !== null) {
    if (row.start_chapter > maxChapters) {
      issues.push({
        code: 'PLAN_START_CHAPTER_OUT_OF_RANGE',
        severity: 'error',
        messageKey: 'plans.validation.startChapterOutOfRange',
        itemId: row.id,
        params: { chapter: row.start_chapter, max: maxChapters },
      });
    }
    if (row.end_chapter > maxChapters) {
      issues.push({
        code: 'PLAN_END_CHAPTER_OUT_OF_RANGE',
        severity: 'error',
        messageKey: 'plans.validation.endChapterOutOfRange',
        itemId: row.id,
        params: { chapter: row.end_chapter, max: maxChapters },
      });
    }
  }

  if (row.start_verse !== null) {
    if (!Number.isInteger(row.start_verse) || row.start_verse < 1) {
      issues.push({
        code: 'PLAN_INVALID_START_VERSE',
        severity: 'error',
        messageKey: 'plans.validation.invalidStartVerse',
        itemId: row.id,
      });
    } else {
      const maxStartVerses = getChapterVerseCount(row.book_number, row.start_chapter, profile);
      if (maxStartVerses !== null && row.start_verse > maxStartVerses) {
        issues.push({
          code: 'PLAN_START_VERSE_OUT_OF_RANGE',
          severity: 'error',
          messageKey: 'plans.validation.startVerseOutOfRange',
          itemId: row.id,
          params: { verse: row.start_verse, chapter: row.start_chapter, max: maxStartVerses },
        });
      }
    }
  }

  if (row.end_verse !== null) {
    if (!Number.isInteger(row.end_verse) || row.end_verse < 1) {
      issues.push({
        code: 'PLAN_INVALID_END_VERSE',
        severity: 'error',
        messageKey: 'plans.validation.invalidEndVerse',
        itemId: row.id,
      });
    } else {
      const maxEndVerses = getChapterVerseCount(row.book_number, row.end_chapter, profile);
      if (maxEndVerses !== null && row.end_verse > maxEndVerses) {
        issues.push({
          code: 'PLAN_END_VERSE_OUT_OF_RANGE',
          severity: 'error',
          messageKey: 'plans.validation.endVerseOutOfRange',
          itemId: row.id,
          params: { verse: row.end_verse, chapter: row.end_chapter, max: maxEndVerses },
        });
      }
    }
  }

  if (
    row.start_chapter === row.end_chapter &&
    row.start_verse !== null &&
    row.end_verse !== null &&
    row.end_verse < row.start_verse
  ) {
    issues.push({
      code: 'PLAN_VERSE_ORDER_ERROR',
      severity: 'error',
      messageKey: 'plans.validation.verseOrderError',
      itemId: row.id,
    });
  }

  return issues;
}

export function validatePlanDocument(
  doc: PlanDocument,
  profile: VersificationProfile = 'RVR60',
): { valid: boolean; issues: PlanValidationIssue[] } {
  const issues: PlanValidationIssue[] = [];

  if (!isValidPlanAbbreviation(doc.abbreviation)) {
    issues.push({
      code: 'PLAN_INVALID_ABBREVIATION',
      severity: 'error',
      messageKey: 'plans.validation.invalidAbbreviation',
    });
  }

  const desc = (doc.info.description ?? '').trim();
  if (!desc) {
    issues.push({
      code: 'PLAN_MISSING_DESCRIPTION',
      severity: 'warning',
      messageKey: 'plans.validation.missingDescription',
    });
  }

  if (doc.items.length === 0) {
    issues.push({
      code: 'PLAN_EMPTY_ITEMS',
      severity: 'error',
      messageKey: 'plans.validation.emptyItems',
    });
  }

  const seenSlots = new Set<string>();
  for (const row of doc.items) {
    const slotKey = `${row.day}:${row.evening}:${row.item}`;
    if (seenSlots.has(slotKey)) {
      issues.push({
        code: 'PLAN_DUPLICATE_SLOT',
        severity: 'error',
        messageKey: 'plans.validation.duplicateSlot',
        itemId: row.id,
        params: { day: row.day, evening: row.evening, item: row.item },
      });
    }
    seenSlots.add(slotKey);
    issues.push(...validatePlanItem(row, profile));
  }

  return {
    valid: !issues.some((i) => i.severity === 'error'),
    issues,
  };
}

export function normalizePlanItemsOrder(items: readonly PlanReadingItem[]): PlanReadingItem[] {
  const sorted = [...items].sort((a, b) => {
    if (a.day !== b.day) return a.day - b.day;
    if (a.evening !== b.evening) return a.evening - b.evening;
    return a.item - b.item;
  });

  const counters = new Map<string, number>();
  return sorted.map((row) => {
    const key = `${row.day}:${row.evening}`;
    const nextItem = (counters.get(key) ?? 0) + 1;
    counters.set(key, nextItem);
    return {
      ...row,
      item: nextItem,
    };
  });
}

export function createEmptyPlanDocument(): PlanDocument {
  return {
    abbreviation: 'nuevo-plan',
    info: {
      description: '',
      description_es: '',
      description_en: '',
      detailed_info: '',
      origin: 'MyBible Studio',
      history_of_changes: '',
      russian_numbering: 'false',
    },
    items: [
      {
        id: createPlanItemId(),
        day: 1,
        evening: 0,
        item: 1,
        book_number: 10,
        start_chapter: 1,
        start_verse: null,
        end_chapter: 3,
        end_verse: null,
      },
    ],
  };
}
