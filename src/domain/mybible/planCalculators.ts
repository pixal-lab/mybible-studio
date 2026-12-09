import { getBookName, PROTOCANONICAL_BOOKS } from '@/domain/mybible/bibleCatalog';
import {
  createPlanItemId,
  type PlanReadingItem,
} from '@/domain/mybible/planSchema';
import {
  countVersesInRange,
  getBookChapterCount,
  getChapterVerseCount,
  type VersificationProfile,
} from '@/domain/mybible/versification';

export interface NextReadingSuggestion {
  book_number: number;
  start_chapter: number;
  start_verse: number | null;
  end_chapter: number;
  end_verse: number | null;
}

/**
 * Calculates the next sequential reading after `previous` without overflowing
 * past the end of a book or the end of the Bible (Revelation).
 * Returns `null` when `previous` already reaches the end of Revelation.
 */
export function calculateNextReading(
  previous: Pick<
    PlanReadingItem,
    'book_number' | 'start_chapter' | 'start_verse' | 'end_chapter' | 'end_verse'
  >,
  profile: VersificationProfile = 'RVR60',
): NextReadingSuggestion | null {
  const spanChapters = Math.max(1, previous.end_chapter - previous.start_chapter + 1);
  const currentBookMaxChapters = getBookChapterCount(previous.book_number, profile);
  const endChapterMaxVerses = getChapterVerseCount(
    previous.book_number,
    previous.end_chapter,
    profile,
  );

  // 1. If previous ended mid-chapter, finish that chapter
  if (
    previous.end_verse !== null &&
    endChapterMaxVerses !== null &&
    previous.end_verse < endChapterMaxVerses
  ) {
    return {
      book_number: previous.book_number,
      start_chapter: previous.end_chapter,
      start_verse: previous.end_verse + 1,
      end_chapter: previous.end_chapter,
      end_verse: endChapterMaxVerses,
    };
  }

  // 2. If there are remaining chapters in the same book
  if (currentBookMaxChapters !== null && previous.end_chapter < currentBookMaxChapters) {
    const nextStart = previous.end_chapter + 1;
    const nextEnd = Math.min(currentBookMaxChapters, nextStart + spanChapters - 1);
    return {
      book_number: previous.book_number,
      start_chapter: nextStart,
      start_verse: null,
      end_chapter: nextEnd,
      end_verse: null,
    };
  }

  // 3. Advance to the next protocanonical book
  const currentIdx = PROTOCANONICAL_BOOKS.findIndex(
    (b) => b.bookNumber === previous.book_number,
  );
  if (currentIdx < 0) {
    return null;
  }
  const nextBook = PROTOCANONICAL_BOOKS[currentIdx + 1];
  if (!nextBook) {
    return null; // Already at Revelation end
  }

  const nextBookMaxChapters = getBookChapterCount(nextBook.bookNumber, profile) ?? 1;
  return {
    book_number: nextBook.bookNumber,
    start_chapter: 1,
    start_verse: null,
    end_chapter: Math.min(nextBookMaxChapters, spanChapters),
    end_verse: null,
  };
}

export interface BalancedPlanOptions {
  startBookNumber: number;
  endBookNumber: number;
  totalDays: number;
  startDate?: string;
  restWeekdays?: number[]; // 0=Sun .. 6=Sat
  eveningMode?: 'morning_only' | 'morning_and_evening';
  profile?: VersificationProfile;
}

/**
 * Parses a YYYY-MM-DD string into a local Date at midnight without UTC shift.
 */
export function parseLocalDateYmd(ymd: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export function addDaysToLocalDate(baseDate: Date, offsetDays: number): Date {
  return new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate() + offsetDays,
  );
}

export function formatLocalDateYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface ChapterUnit {
  bookNumber: number;
  chapter: number;
  verses: number;
}

/**
 * Generates an auto-balanced reading plan by real verse counts across the selected
 * book range and active days (skipping rest weekdays if configured, while always
 * populating Day 1 when possible).
 */
export function generateBalancedPlan(options: BalancedPlanOptions): PlanReadingItem[] {
  const profile = options.profile ?? 'RVR60';
  const totalDays = Math.max(1, Math.floor(options.totalDays));
  const restSet = new Set(options.restWeekdays ?? []);
  const startDate = options.startDate ? parseLocalDateYmd(options.startDate) : null;

  const startIdx = PROTOCANONICAL_BOOKS.findIndex(
    (b) => b.bookNumber === options.startBookNumber,
  );
  const endIdx = PROTOCANONICAL_BOOKS.findIndex(
    (b) => b.bookNumber === options.endBookNumber,
  );
  if (startIdx < 0 || endIdx < 0 || endIdx < startIdx) {
    return [];
  }

  const chapters: ChapterUnit[] = [];
  for (let i = startIdx; i <= endIdx; i++) {
    const book = PROTOCANONICAL_BOOKS[i];
    if (!book) continue;
    const chCount = getBookChapterCount(book.bookNumber, profile) ?? 0;
    for (let ch = 1; ch <= chCount; ch++) {
      const verses = getChapterVerseCount(book.bookNumber, ch, profile) ?? 0;
      if (verses > 0) {
        chapters.push({ bookNumber: book.bookNumber, chapter: ch, verses });
      }
    }
  }

  if (chapters.length === 0) return [];

  // Determine active reading days (1-based)
  const activeDays: number[] = [];
  for (let day = 1; day <= totalDays; day++) {
    if (startDate && restSet.size > 0) {
      const date = addDaysToLocalDate(startDate, day - 1);
      if (restSet.has(date.getDay()) && !(day === 1 && restSet.size < 7)) {
        continue;
      }
    }
    activeDays.push(day);
  }
  if (activeDays.length === 0) {
    activeDays.push(1);
  }

  const totalVerses = chapters.reduce((sum, c) => sum + c.verses, 0);
  const items: PlanReadingItem[] = [];

  let chapterCursor = 0;
  let accumulatedVerses = 0;

  for (let dIdx = 0; dIdx < activeDays.length && chapterCursor < chapters.length; dIdx++) {
    const day = activeDays[dIdx] ?? 1;
    const targetCumulative =
      dIdx === activeDays.length - 1
        ? totalVerses
        : Math.round(((dIdx + 1) * totalVerses) / activeDays.length);

    const dayChapters: ChapterUnit[] = [];
    // Always take at least 1 chapter for the day if chapters remain and we haven't
    // already overshot heavily, or if it's the last active day take all remaining.
    if (dIdx === activeDays.length - 1) {
      while (chapterCursor < chapters.length) {
        const ch = chapters[chapterCursor++];
        if (!ch) break;
        dayChapters.push(ch);
        accumulatedVerses += ch.verses;
      }
    } else {
      while (chapterCursor < chapters.length) {
        const nextCh = chapters[chapterCursor];
        if (!nextCh) break;
        const diffBefore = Math.abs(targetCumulative - accumulatedVerses);
        const diffAfter = Math.abs(targetCumulative - (accumulatedVerses + nextCh.verses));

        // Ensure Day 1 (and every active day up to remaining chapters) gets at least one chapter
        if (dayChapters.length === 0) {
          dayChapters.push(nextCh);
          accumulatedVerses += nextCh.verses;
          chapterCursor += 1;
          if (accumulatedVerses >= targetCumulative) break;
        } else if (diffAfter <= diffBefore) {
          dayChapters.push(nextCh);
          accumulatedVerses += nextCh.verses;
          chapterCursor += 1;
        } else {
          break;
        }
      }
    }

    // Group contiguous chapters of the same book into single PlanReadingItem ranges
    const grouped: Array<{
      bookNumber: number;
      startChapter: number;
      endChapter: number;
    }> = [];
    for (const ch of dayChapters) {
      const last = grouped[grouped.length - 1];
      if (last && last.bookNumber === ch.bookNumber && last.endChapter === ch.chapter - 1) {
        last.endChapter = ch.chapter;
      } else {
        grouped.push({
          bookNumber: ch.bookNumber,
          startChapter: ch.chapter,
          endChapter: ch.chapter,
        });
      }
    }

    const useEvening = options.eveningMode === 'morning_and_evening' && grouped.length > 1;
    const splitPoint = useEvening ? Math.ceil(grouped.length / 2) : grouped.length;

    let morningItem = 0;
    let eveningItem = 0;
    grouped.forEach((g, idx) => {
      const evening: 0 | 1 = useEvening && idx >= splitPoint ? 1 : 0;
      const itemOrder = evening === 0 ? ++morningItem : ++eveningItem;
      items.push({
        id: createPlanItemId(),
        day,
        evening,
        item: itemOrder,
        book_number: g.bookNumber,
        start_chapter: g.startChapter,
        start_verse: null,
        end_chapter: g.endChapter,
        end_verse: null,
      });
    });
  }

  return items;
}

export function formatReadingReference(
  item: Pick<
    PlanReadingItem,
    'book_number' | 'start_chapter' | 'start_verse' | 'end_chapter' | 'end_verse'
  >,
  lang: 'es' | 'en',
  short = true,
): string {
  const bookLabel = getBookName(item.book_number, lang, short);
  const hasStartV = item.start_verse !== null;
  const hasEndV = item.end_verse !== null;

  if (item.start_chapter === item.end_chapter) {
    if (!hasStartV && !hasEndV) {
      return `${bookLabel} ${item.start_chapter}`;
    }
    const sv = item.start_verse ?? 1;
    if (hasEndV && item.end_verse === sv) {
      return `${bookLabel} ${item.start_chapter}:${sv}`;
    }
    return `${bookLabel} ${item.start_chapter}:${sv}-${item.end_verse ?? 'fin'}`;
  }

  if (!hasStartV && !hasEndV) {
    return `${bookLabel} ${item.start_chapter}-${item.end_chapter}`;
  }

  const startPart = hasStartV ? `${item.start_chapter}:${item.start_verse}` : `${item.start_chapter}`;
  const endPart = hasEndV ? `${item.end_chapter}:${item.end_verse}` : `${item.end_chapter}`;
  return `${bookLabel} ${startPart}-${endPart}`;
}

export function countPlanTotalVerses(
  items: readonly PlanReadingItem[],
  profile: VersificationProfile = 'RVR60',
): number {
  return items.reduce(
    (sum, item) =>
      sum +
      countVersesInRange(
        item.book_number,
        item.start_chapter,
        item.start_verse,
        item.end_chapter,
        item.end_verse,
        profile,
      ),
    0,
  );
}

/**
 * Applies a partial edit to a reading plan item with non-destructive QoL
 * synchronization (book change chapter clamping, single-chapter range tracking,
 * and verse range consistency) without blocking multi-digit numeric typing.
 */
export function applySmartPlanItemPatch(
  current: PlanReadingItem,
  patch: Partial<PlanReadingItem>,
  profile: VersificationProfile = 'RVR60',
): PlanReadingItem {
  const next: PlanReadingItem = { ...current, ...patch };
  const maxBookChapters = getBookChapterCount(next.book_number, profile);

  if (patch.book_number !== undefined && patch.book_number !== current.book_number) {
    if (maxBookChapters !== null) {
      next.start_chapter = Math.min(Math.max(1, next.start_chapter), maxBookChapters);
      next.end_chapter = Math.min(
        Math.max(next.start_chapter, next.end_chapter),
        maxBookChapters,
      );
    }
  }

  if (patch.start_chapter !== undefined) {
    if (maxBookChapters !== null) {
      next.start_chapter = Math.min(Math.max(1, next.start_chapter), maxBookChapters);
    }
    if (patch.end_chapter === undefined) {
      if (current.start_chapter === current.end_chapter) {
        next.end_chapter = next.start_chapter;
      } else if (next.end_chapter < next.start_chapter) {
        next.end_chapter = next.start_chapter;
      }
    }
  }

  if (patch.end_chapter !== undefined && maxBookChapters !== null) {
    next.end_chapter = Math.min(Math.max(1, next.end_chapter), maxBookChapters);
  }

  if (
    patch.book_number !== undefined ||
    patch.start_chapter !== undefined ||
    patch.end_chapter !== undefined ||
    patch.start_verse !== undefined ||
    patch.end_verse !== undefined
  ) {
    if (next.start_verse !== null) {
      const maxStartV = getChapterVerseCount(next.book_number, next.start_chapter, profile);
      if (maxStartV !== null && next.start_verse > maxStartV) {
        next.start_verse = maxStartV;
      }
    }
    if (next.end_verse !== null) {
      const maxEndV = getChapterVerseCount(next.book_number, next.end_chapter, profile);
      if (maxEndV !== null && next.end_verse > maxEndV) {
        next.end_verse = maxEndV;
      }
    }
  }

  if (
    patch.start_verse !== undefined &&
    patch.end_verse === undefined &&
    next.start_chapter === next.end_chapter &&
    next.start_verse !== null &&
    next.end_verse !== null &&
    next.end_verse < next.start_verse
  ) {
    next.end_verse = next.start_verse;
  }

  return next;
}

/**
 * Generates a safe MyBible module abbreviation slug from a human title.
 */
export function suggestAbbreviationFromTitle(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export type InsertPlanItemMode = 'before_shift' | 'after_shift' | 'same_day';

/**
 * Inserts a new reading item relative to `anchorId`:
 * - `before_shift`: inserts at `anchor.day` before `anchor`, shifting `day >= anchor.day` by +1.
 * - `after_shift`: inserts at `anchor.day + 1` after `anchor`, shifting `day > anchor.day` by +1.
 * - `same_day`: inserts at `anchor.day` right after `anchor` without shifting any days.
 */
export function insertPlanItemRelative(
  items: readonly PlanReadingItem[],
  anchorId: string,
  mode: InsertPlanItemMode,
  normalizeOrder: (rows: readonly PlanReadingItem[]) => PlanReadingItem[],
): PlanReadingItem[] {
  const anchorIdx = items.findIndex((i) => i.id === anchorId);
  if (anchorIdx < 0) return [...items];
  const anchor = items[anchorIdx]!;

  const targetDay = mode === 'after_shift' ? anchor.day + 1 : anchor.day;
  const newItem: PlanReadingItem = {
    id: createPlanItemId(),
    day: targetDay,
    evening: 0,
    item: 1,
    book_number: anchor.book_number,
    start_chapter: 1,
    start_verse: null,
    end_chapter: 1,
    end_verse: null,
  };

  const shifted = items.map((row) => {
    if (mode === 'before_shift' && row.day >= anchor.day) {
      return { ...row, day: row.day + 1 };
    }
    if (mode === 'after_shift' && row.day > anchor.day) {
      return { ...row, day: row.day + 1 };
    }
    return row;
  });

  const insertAt = mode === 'before_shift' ? anchorIdx : anchorIdx + 1;
  shifted.splice(insertAt, 0, newItem);
  return normalizeOrder(shifted);
}
