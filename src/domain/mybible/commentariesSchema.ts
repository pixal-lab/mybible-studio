import { getBookName, isValidBookNumber } from '@/domain/mybible/bibleCatalog';
import {
  getBookChapterCount,
  getChapterVerseCount,
  type VersificationProfile,
} from '@/domain/mybible/versification';
import { validateMyBibleHtmlFragment } from '@/infrastructure/html/mybibleHtmlRenderer';

export type CommentaryScope = 'verse' | 'chapter' | 'book';

export interface CommentaryEntry {
  id: string;
  book_number: number;
  chapter_number_from: number;
  verse_number_from: number | null;
  chapter_number_to: number | null;
  verse_number_to: number | null;
  is_preceding: 0 | 1 | null;
  marker: string;
  text: string;
}

export interface CommentaryBookAbbreviation {
  book_number: number;
  short_name: string;
}

export interface CommentaryContentFragment {
  id: string;
  fragment: string;
}

export interface CommentariesInfo {
  description?: string;
  detailed_info?: string;
  language?: string;
  origin?: string;
  history_of_changes?: string;
  html_style?: string;
  hyperlink_languages?: string;
  is_footnotes?: string;
  russian_numbering?: string;
  [extraKey: string]: string | undefined;
}

export interface CommentariesDocument {
  abbreviation: string;
  info: CommentariesInfo;
  entries: CommentaryEntry[];
  books?: CommentaryBookAbbreviation[];
  contentFragments?: CommentaryContentFragment[];
}

export interface CommentariesValidationIssue {
  code: string;
  entryId?: string;
  refLabel?: string;
  params?: Record<string, string | number>;
}

export interface CommentariesValidationResult {
  valid: boolean;
  issues: CommentariesValidationIssue[];
  errorCount: number;
  warningCount: number;
}

let entryCounter = 0;

export function createCommentaryEntryId(): string {
  entryCounter += 1;
  return `comm-${Date.now().toString(36)}-${entryCounter.toString(36)}`;
}

export function isValidCommentariesAbbreviation(abbr: string): boolean {
  const trimmed = abbr.trim();
  if (!trimmed || trimmed.length > 48) return false;
  return (
    /^[A-Za-z0-9][A-Za-z0-9._+-]*$/.test(trimmed) &&
    !/\.(commentaries|zip|sqlite3)$/i.test(trimmed)
  );
}

export function isFootnotesMode(info: CommentariesInfo): boolean {
  return info.is_footnotes?.trim().toLowerCase() === 'true';
}

export function createEmptyCommentariesDocument(): CommentariesDocument {
  return {
    abbreviation: 'notas-estudio',
    info: {
      description: 'Notas y comentarios de estudio',
      language: 'es',
      origin: 'MyBible Studio',
      history_of_changes: '',
      detailed_info: '',
      html_style: '',
      is_footnotes: 'false',
      russian_numbering: 'false',
    },
    entries: [
      {
        id: createCommentaryEntryId(),
        book_number: 10,
        chapter_number_from: 1,
        verse_number_from: 1,
        chapter_number_to: null,
        verse_number_to: null,
        is_preceding: null,
        marker: '',
        text: '<p>Nota de estudio sobre <a href="B:10 1:1">Génesis 1:1</a>.</p>',
      },
    ],
  };
}

export function inferCommentaryScope(
  entry: CommentaryEntry,
  footnotes = false,
): CommentaryScope {
  if (footnotes) return 'verse';
  if (entry.chapter_number_from === 0) return 'book';
  if (
    entry.chapter_number_from >= 1 &&
    (entry.verse_number_from === null ||
      entry.verse_number_from === 0 ||
      (entry.verse_number_from === 1 &&
        entry.chapter_number_to === entry.chapter_number_from &&
        entry.verse_number_to === null))
  ) {
    return 'chapter';
  }
  return 'verse';
}

export function applyCommentaryScope(
  entry: CommentaryEntry,
  scope: CommentaryScope,
): CommentaryEntry {
  if (scope === 'book') {
    return {
      ...entry,
      chapter_number_from: 0,
      verse_number_from: null,
      chapter_number_to: null,
      verse_number_to: null,
      is_preceding: null,
      marker: '',
    };
  }
  const safeChapter = Math.max(1, entry.chapter_number_from || 1);
  if (scope === 'chapter') {
    return {
      ...entry,
      chapter_number_from: safeChapter,
      verse_number_from: 1,
      chapter_number_to: safeChapter,
      verse_number_to: null,
      marker: '',
    };
  }
  return {
    ...entry,
    chapter_number_from: safeChapter,
    verse_number_from: Math.max(1, entry.verse_number_from || 1),
    chapter_number_to: null,
    verse_number_to: null,
  };
}

export function formatCommentaryReference(
  entry: CommentaryEntry,
  lang: 'es' | 'en',
  footnotes = false,
): string {
  const bookName = getBookName(entry.book_number, lang, false);
  const scope = inferCommentaryScope(entry, footnotes);

  if (scope === 'book') {
    return lang === 'en' ? `${bookName} (Book)` : `${bookName} (Libro)`;
  }

  const chFrom = entry.chapter_number_from;
  if (scope === 'chapter') {
    return lang === 'en'
      ? `${bookName} ${chFrom} (Ch.)`
      : `${bookName} ${chFrom} (Cap.)`;
  }

  const vFrom = entry.verse_number_from ?? 1;
  let ref = `${bookName} ${chFrom}:${vFrom}`;

  if (!footnotes) {
    if (
      entry.chapter_number_to !== null &&
      entry.chapter_number_to > chFrom
    ) {
      ref =
        entry.verse_number_to !== null
          ? `${bookName} ${chFrom}:${vFrom}–${entry.chapter_number_to}:${entry.verse_number_to}`
          : `${bookName} ${chFrom}:${vFrom}–${entry.chapter_number_to}`;
    } else if (
      entry.verse_number_to !== null &&
      entry.verse_number_to > vFrom
    ) {
      ref = `${bookName} ${chFrom}:${vFrom}-${entry.verse_number_to}`;
    }
  }

  if (footnotes && entry.marker.trim()) {
    ref = `${ref} ${entry.marker.trim()}`;
  }

  return ref;
}

export function compareCommentaryEntries(
  a: CommentaryEntry,
  b: CommentaryEntry,
): number {
  if (a.book_number !== b.book_number) return a.book_number - b.book_number;
  if (a.chapter_number_from !== b.chapter_number_from) {
    return a.chapter_number_from - b.chapter_number_from;
  }
  const av = a.verse_number_from ?? 0;
  const bv = b.verse_number_from ?? 0;
  if (av !== bv) return av - bv;

  const act = a.chapter_number_to ?? a.chapter_number_from;
  const bct = b.chapter_number_to ?? b.chapter_number_from;
  if (act !== bct) return act - bct;

  const avt = a.verse_number_to ?? 0;
  const bvt = b.verse_number_to ?? 0;
  if (avt !== bvt) return avt - bvt;

  return a.marker.localeCompare(b.marker);
}

export function validateCommentariesDocument(
  doc: CommentariesDocument,
  profile: Extract<VersificationProfile, 'RVR60' | 'KJV'> = 'RVR60',
  lang: 'es' | 'en' = 'es',
): CommentariesValidationResult {
  const issues: CommentariesValidationIssue[] = [];
  let errorCount = 0;
  let warningCount = 0;

  const footnotes = isFootnotesMode(doc.info);

  const pushError = (issue: CommentariesValidationIssue) => {
    issues.push(issue);
    errorCount += 1;
  };
  const pushWarning = (issue: CommentariesValidationIssue) => {
    issues.push(issue);
    warningCount += 1;
  };

  if (!isValidCommentariesAbbreviation(doc.abbreviation)) {
    pushError({ code: 'INVALID_ABBREVIATION' });
  }
  if (!doc.info.description?.trim()) {
    pushWarning({ code: 'MISSING_DESCRIPTION' });
  }
  if (!doc.info.language?.trim()) {
    pushError({ code: 'MISSING_LANGUAGE' });
  }
  if (doc.entries.length === 0) {
    pushError({ code: 'NO_ENTRIES' });
  }

  // Track footnote markers per (book, chapter, verse) to detect duplicates when multiple notes share a verse
  const footnoteVerseCounts = new Map<string, number>();
  if (footnotes) {
    for (const entry of doc.entries) {
      const key = `${entry.book_number}:${entry.chapter_number_from}:${entry.verse_number_from ?? 0}`;
      footnoteVerseCounts.set(key, (footnoteVerseCounts.get(key) ?? 0) + 1);
    }
  }
  const seenFootnoteMarkers = new Set<string>();

  for (const entry of doc.entries) {
    const refLabel = formatCommentaryReference(entry, lang, footnotes);

    if (!isValidBookNumber(entry.book_number)) {
      pushError({ code: 'INVALID_BOOK', entryId: entry.id, refLabel });
      continue;
    }

    const maxChapters = getBookChapterCount(entry.book_number, profile);

    if (
      !Number.isInteger(entry.chapter_number_from) ||
      entry.chapter_number_from < (footnotes ? 1 : 0) ||
      (maxChapters !== null && entry.chapter_number_from > maxChapters)
    ) {
      pushError({ code: 'INVALID_CHAPTER_FROM', entryId: entry.id, refLabel });
    } else if (entry.chapter_number_from > 0) {
      const maxVersesFrom = getChapterVerseCount(
        entry.book_number,
        entry.chapter_number_from,
        profile,
      );

      if (footnotes) {
        if (
          entry.verse_number_from === null ||
          !Number.isInteger(entry.verse_number_from) ||
          entry.verse_number_from < 1 ||
          (maxVersesFrom !== null && entry.verse_number_from > maxVersesFrom)
        ) {
          pushError({ code: 'INVALID_VERSE_FROM', entryId: entry.id, refLabel });
        }
      } else if (entry.verse_number_from !== null) {
        if (
          !Number.isInteger(entry.verse_number_from) ||
          entry.verse_number_from < 0 ||
          (maxVersesFrom !== null && entry.verse_number_from > maxVersesFrom)
        ) {
          pushError({ code: 'INVALID_VERSE_FROM', entryId: entry.id, refLabel });
        }
      }

      if (footnotes) {
        if (entry.chapter_number_to !== null || entry.verse_number_to !== null) {
          pushError({
            code: 'FOOTNOTE_WITH_RANGE_TO',
            entryId: entry.id,
            refLabel,
          });
        }
        const verseKey = `${entry.book_number}:${entry.chapter_number_from}:${entry.verse_number_from ?? 0}`;
        const trimmedMarker = entry.marker.trim();
        if (!trimmedMarker) {
          if ((footnoteVerseCounts.get(verseKey) ?? 0) > 1) {
            pushError({
              code: 'FOOTNOTE_DUPLICATE_MARKER',
              entryId: entry.id,
              refLabel,
            });
          } else {
            pushWarning({
              code: 'FOOTNOTE_MISSING_MARKER',
              entryId: entry.id,
              refLabel,
            });
          }
        } else {
          const markerKey = `${verseKey}:${trimmedMarker}`;
          if (seenFootnoteMarkers.has(markerKey)) {
            pushError({
              code: 'FOOTNOTE_DUPLICATE_MARKER',
              entryId: entry.id,
              refLabel,
            });
          } else {
            seenFootnoteMarkers.add(markerKey);
          }
        }
      } else {
        // Non-footnote range validation
        const effectiveChapterTo =
          entry.chapter_number_to ??
          (entry.verse_number_to !== null ? entry.chapter_number_from : null);

        if (effectiveChapterTo !== null) {
          if (
            !Number.isInteger(effectiveChapterTo) ||
            effectiveChapterTo < entry.chapter_number_from ||
            (maxChapters !== null && effectiveChapterTo > maxChapters)
          ) {
            pushError({ code: 'INVALID_RANGE_TO', entryId: entry.id, refLabel });
          } else if (entry.verse_number_to !== null) {
            const maxVersesTo = getChapterVerseCount(
              entry.book_number,
              effectiveChapterTo,
              profile,
            );
            if (
              !Number.isInteger(entry.verse_number_to) ||
              entry.verse_number_to < 1 ||
              (maxVersesTo !== null && entry.verse_number_to > maxVersesTo) ||
              (effectiveChapterTo === entry.chapter_number_from &&
                entry.verse_number_from !== null &&
                entry.verse_number_to < entry.verse_number_from)
            ) {
              pushError({
                code: 'INVALID_RANGE_TO',
                entryId: entry.id,
                refLabel,
              });
            }
          }
        }
      }
    }

    if (!entry.text.trim()) {
      pushWarning({ code: 'EMPTY_COMMENTARY_TEXT', entryId: entry.id, refLabel });
      continue;
    }

    const htmlCheck = validateMyBibleHtmlFragment(entry.text);
    if (htmlCheck.hasForbiddenWrapperTags) {
      pushError({ code: 'FORBIDDEN_HTML_WRAPPER', entryId: entry.id, refLabel });
    }
    if (htmlCheck.hasScriptTag) {
      pushError({ code: 'FORBIDDEN_SCRIPT_TAG', entryId: entry.id, refLabel });
    }
  }

  return {
    valid: errorCount === 0,
    issues,
    errorCount,
    warningCount,
  };
}
