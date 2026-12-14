import { getBookByNumber } from '@/domain/mybible/bibleCatalog';

export interface CrossReferenceEntry {
  book: number;
  chapter: number;
  verse: number;
  verse_end: number | null;
  book_to: number;
  chapter_to: number;
  verse_to_start: number;
  verse_to_end: number | null;
  votes: number;
}

export interface CrossReferencesInfo {
  description?: string;
  description_es?: string;
  description_en?: string;
  detailed_info?: string;
  origin?: string;
  history_of_changes?: string;
  russian_numbering?: string;
  requires_reverse_processing?: string;
  [extraKey: string]: string | undefined;
}

export interface CrossReferencesDocument {
  abbreviation: string;
  info: CrossReferencesInfo;
  entries: CrossReferenceEntry[];
}

export interface CrossReferencesValidationIssue {
  code: string;
  rowIndex?: number;
  params?: Record<string, string | number>;
}

export interface CrossReferencesValidationResult {
  valid: boolean;
  issues: CrossReferencesValidationIssue[];
  errorCount: number;
  warningCount: number;
}

export function isValidCrossReferencesAbbreviation(abbr: string): boolean {
  const trimmed = abbr.trim();
  if (!trimmed || trimmed.length > 48) return false;
  return (
    /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(trimmed) &&
    !/\.(crossreferences|zip|sqlite3)$/i.test(trimmed)
  );
}

export function createEmptyCrossReferencesDocument(): CrossReferencesDocument {
  return {
    abbreviation: 'nuevas-referencias',
    info: {
      description: 'Referencias cruzadas',
      description_es: 'Referencias cruzadas',
      description_en: 'Cross references',
      origin: 'MyBible Studio',
      history_of_changes: '',
      detailed_info: '',
      russian_numbering: 'false',
      requires_reverse_processing: 'true',
    },
    entries: [
      {
        book: 10,
        chapter: 1,
        verse: 1,
        verse_end: null,
        book_to: 500,
        chapter_to: 1,
        verse_to_start: 1,
        verse_to_end: 3,
        votes: 100,
      },
    ],
  };
}

export function sortCrossReferenceEntries(
  entries: CrossReferenceEntry[],
): CrossReferenceEntry[] {
  return [...entries].sort(
    (a, b) =>
      a.book - b.book ||
      a.chapter - b.chapter ||
      a.verse - b.verse ||
      b.votes - a.votes ||
      a.book_to - b.book_to ||
      a.chapter_to - b.chapter_to ||
      a.verse_to_start - b.verse_to_start,
  );
}

export function validateCrossReferencesDocument(
  doc: CrossReferencesDocument,
): CrossReferencesValidationResult {
  const issues: CrossReferencesValidationIssue[] = [];
  let errorCount = 0;
  let warningCount = 0;

  const pushError = (issue: CrossReferencesValidationIssue) => {
    issues.push(issue);
    errorCount += 1;
  };
  const pushWarning = (issue: CrossReferencesValidationIssue) => {
    issues.push(issue);
    warningCount += 1;
  };

  if (!isValidCrossReferencesAbbreviation(doc.abbreviation)) {
    pushError({ code: 'INVALID_ABBREVIATION' });
  }
  if (!doc.info.description?.trim()) {
    pushWarning({ code: 'MISSING_DESCRIPTION' });
  }
  if (doc.entries.length === 0) {
    pushError({ code: 'NO_ENTRIES' });
  }

  const seenPairs = new Set<string>();

  doc.entries.forEach((entry, idx) => {
    if (!getBookByNumber(entry.book)) {
      pushError({ code: 'INVALID_SOURCE_BOOK', rowIndex: idx });
    }
    if (!getBookByNumber(entry.book_to)) {
      pushError({ code: 'INVALID_TARGET_BOOK', rowIndex: idx });
    }
    if (!Number.isInteger(entry.chapter) || entry.chapter < 1) {
      pushError({ code: 'INVALID_SOURCE_CHAPTER', rowIndex: idx });
    }
    if (!Number.isInteger(entry.verse) || entry.verse < 1) {
      pushError({ code: 'INVALID_SOURCE_VERSE', rowIndex: idx });
    }
    if (entry.verse_end != null && entry.verse_end < entry.verse) {
      pushError({ code: 'INVALID_SOURCE_VERSE_RANGE', rowIndex: idx });
    }
    if (!Number.isInteger(entry.chapter_to) || entry.chapter_to < 1) {
      pushError({ code: 'INVALID_TARGET_CHAPTER', rowIndex: idx });
    }
    if (!Number.isInteger(entry.verse_to_start) || entry.verse_to_start < 1) {
      pushError({ code: 'INVALID_TARGET_VERSE', rowIndex: idx });
    }
    if (entry.verse_to_end != null && entry.verse_to_end < entry.verse_to_start) {
      pushError({ code: 'INVALID_TARGET_VERSE_RANGE', rowIndex: idx });
    }

    const pairKey = [
      entry.book,
      entry.chapter,
      entry.verse,
      entry.verse_end ?? '',
      entry.book_to,
      entry.chapter_to,
      entry.verse_to_start,
      entry.verse_to_end ?? '',
    ].join(':');

    if (seenPairs.has(pairKey)) {
      pushWarning({ code: 'DUPLICATE_CROSS_REFERENCE', rowIndex: idx });
    } else {
      seenPairs.add(pairKey);
    }
  });

  return {
    valid: errorCount === 0,
    issues,
    errorCount,
    warningCount,
  };
}

export function parseCrossReferencesFromJson(rawJson: string): CrossReferenceEntry[] {
  const parsed = JSON.parse(rawJson) as unknown;
  const rows = Array.isArray(parsed)
    ? parsed
    : typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as Record<string, unknown>).entries)
      ? ((parsed as Record<string, unknown>).entries as unknown[])
      : [];

  const entries: CrossReferenceEntry[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const book = Number(r.book ?? 10);
    const chapter = Number(r.chapter ?? 1);
    const verse = Number(r.verse ?? 1);
    const verse_end = r.verse_end != null && r.verse_end !== '' ? Number(r.verse_end) : null;
    const book_to = Number(r.book_to ?? 10);
    const chapter_to = Number(r.chapter_to ?? 1);
    const verse_to_start = Number(r.verse_to_start ?? 1);
    const verse_to_end =
      r.verse_to_end != null && r.verse_to_end !== '' ? Number(r.verse_to_end) : null;
    const votes = Number(r.votes ?? 0);
    if (
      Number.isInteger(book) &&
      Number.isInteger(chapter) &&
      Number.isInteger(verse) &&
      Number.isInteger(book_to) &&
      Number.isInteger(chapter_to) &&
      Number.isInteger(verse_to_start)
    ) {
      entries.push({
        book,
        chapter,
        verse,
        verse_end,
        book_to,
        chapter_to,
        verse_to_start,
        verse_to_end,
        votes: Number.isFinite(votes) ? votes : 0,
      });
    }
  }
  return sortCrossReferenceEntries(entries);
}
