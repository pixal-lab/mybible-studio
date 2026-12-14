import { getBookByNumber } from '@/domain/mybible/bibleCatalog';

export interface SubheadingEntry {
  book_number: number;
  chapter: number;
  verse: number;
  order_if_several: number;
  subheading: string;
}

export interface SubheadingsInfo {
  description?: string;
  detailed_info?: string;
  language?: string;
  origin?: string;
  history_of_changes?: string;
  russian_numbering?: string;
  font_size?: string;
  font_bold?: string;
  font_italic?: string;
  font_color_day?: string;
  font_color_night?: string;
  right_to_left?: string;
  [extraKey: string]: string | undefined;
}

export interface SubheadingsDocument {
  abbreviation: string;
  info: SubheadingsInfo;
  entries: SubheadingEntry[];
}

export interface SubheadingsValidationIssue {
  code: string;
  rowIndex?: number;
  params?: Record<string, string | number>;
}

export interface SubheadingsValidationResult {
  valid: boolean;
  issues: SubheadingsValidationIssue[];
  errorCount: number;
  warningCount: number;
}

const COLOR_HEX_RE = /^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const X_TAG_B_PREFIX_RE = /<x>\s*B:/i;

export function isValidSubheadingsAbbreviation(abbr: string): boolean {
  const trimmed = abbr.trim();
  if (!trimmed || trimmed.length > 48) return false;
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(trimmed) && !/\.(subheadings|zip|sqlite3)$/i.test(trimmed);
}

/**
 * Formats an inline subheading cross-reference tag per MyBible spec:
 * `<x>book chapter:verse</x>` (explicitly WITHOUT `B:` prefix).
 */
export function buildSubheadingCrossRefTag(
  bookNumber: number,
  chapter: number,
  verse: number,
): string {
  return `<x>${bookNumber} ${chapter}:${verse}</x>`;
}

export function createEmptySubheadingsDocument(): SubheadingsDocument {
  return {
    abbreviation: 'nuevos-subtitulos',
    info: {
      description: 'Subtítulos bíblicos',
      language: 'es',
      origin: 'MyBible Studio',
      history_of_changes: '',
      detailed_info: '',
      russian_numbering: 'false',
      font_bold: 'true',
      font_italic: 'false',
      right_to_left: 'false',
    },
    entries: [
      {
        book_number: 10,
        chapter: 1,
        verse: 1,
        order_if_several: 1,
        subheading: 'La creación',
      },
    ],
  };
}

export function sortSubheadingEntries(entries: SubheadingEntry[]): SubheadingEntry[] {
  return [...entries].sort(
    (a, b) =>
      a.book_number - b.book_number ||
      a.chapter - b.chapter ||
      a.verse - b.verse ||
      a.order_if_several - b.order_if_several,
  );
}

export function validateSubheadingsDocument(
  doc: SubheadingsDocument,
): SubheadingsValidationResult {
  const issues: SubheadingsValidationIssue[] = [];
  let errorCount = 0;
  let warningCount = 0;

  const pushError = (issue: SubheadingsValidationIssue) => {
    issues.push(issue);
    errorCount += 1;
  };
  const pushWarning = (issue: SubheadingsValidationIssue) => {
    issues.push(issue);
    warningCount += 1;
  };

  if (!isValidSubheadingsAbbreviation(doc.abbreviation)) {
    pushError({ code: 'INVALID_ABBREVIATION' });
  }
  if (!doc.info.language?.trim()) {
    pushError({ code: 'MISSING_LANGUAGE' });
  }
  if (!doc.info.description?.trim()) {
    pushWarning({ code: 'MISSING_DESCRIPTION' });
  }
  if (doc.info.font_color_day?.trim() && !COLOR_HEX_RE.test(doc.info.font_color_day.trim())) {
    pushWarning({ code: 'INVALID_FONT_COLOR_DAY' });
  }
  if (doc.info.font_color_night?.trim() && !COLOR_HEX_RE.test(doc.info.font_color_night.trim())) {
    pushWarning({ code: 'INVALID_FONT_COLOR_NIGHT' });
  }
  if (doc.entries.length === 0) {
    pushError({ code: 'NO_ENTRIES' });
  }

  const seenKeys = new Set<string>();

  doc.entries.forEach((entry, idx) => {
    if (!getBookByNumber(entry.book_number)) {
      pushError({ code: 'INVALID_BOOK', rowIndex: idx, params: { book: entry.book_number } });
    }
    if (!Number.isInteger(entry.chapter) || entry.chapter < 1) {
      pushError({ code: 'INVALID_CHAPTER', rowIndex: idx });
    }
    if (!Number.isInteger(entry.verse) || entry.verse < 1) {
      pushError({ code: 'INVALID_VERSE', rowIndex: idx });
    }
    if (!Number.isInteger(entry.order_if_several) || entry.order_if_several < 0) {
      pushError({ code: 'INVALID_ORDER', rowIndex: idx });
    }

    const key = `${entry.book_number}:${entry.chapter}:${entry.verse}:${entry.order_if_several}`;
    if (seenKeys.has(key)) {
      pushError({ code: 'DUPLICATE_POSITION', rowIndex: idx });
    } else {
      seenKeys.add(key);
    }

    if (!entry.subheading.trim()) {
      pushWarning({ code: 'EMPTY_SUBHEADING', rowIndex: idx });
    } else if (X_TAG_B_PREFIX_RE.test(entry.subheading)) {
      pushWarning({ code: 'X_TAG_WITH_B_PREFIX', rowIndex: idx });
    }
  });

  return {
    valid: errorCount === 0,
    issues,
    errorCount,
    warningCount,
  };
}

export function parseSubheadingsFromJson(rawJson: string): SubheadingEntry[] {
  const parsed = JSON.parse(rawJson) as unknown;
  const rows = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as Record<string, unknown>).entries)
      ? ((parsed as Record<string, unknown>).entries as unknown[])
      : [];

  const entries: SubheadingEntry[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const book_number = Number(r.book_number ?? r.book ?? 10);
    const chapter = Number(r.chapter ?? 1);
    const verse = Number(r.verse ?? 1);
    const order_if_several = Number(r.order_if_several ?? r.order ?? 1);
    const subheading = String(r.subheading ?? r.text ?? '').trim();
    if (
      Number.isInteger(book_number) &&
      Number.isInteger(chapter) &&
      Number.isInteger(verse) &&
      subheading
    ) {
      entries.push({
        book_number,
        chapter,
        verse,
        order_if_several: Number.isInteger(order_if_several) ? order_if_several : 1,
        subheading,
      });
    }
  }
  return sortSubheadingEntries(entries);
}
