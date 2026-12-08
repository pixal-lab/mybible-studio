import { describe, expect, it } from 'vitest';
import {
  ALL_BIBLE_BOOKS,
  DEUTEROCANONICAL_BOOKS,
  findBookByText,
  getBookByNumber,
  getBookName,
  PROTOCANONICAL_BOOKS,
} from '@/domain/mybible/bibleCatalog';
import {
  countVersesInRange,
  getBookChapterCount,
  getChapterVerseCount,
} from '@/domain/mybible/versification';

describe('bibleCatalog & versification', () => {
  it('contains 66 protocanonical books and 19 deuterocanonical books (10..780)', () => {
    expect(PROTOCANONICAL_BOOKS).toHaveLength(66);
    expect(DEUTEROCANONICAL_BOOKS).toHaveLength(19);
    expect(ALL_BIBLE_BOOKS).toHaveLength(85);
    expect(getBookByNumber(10)?.shortNameEs).toBe('Gn');
    expect(getBookByNumber(730)?.shortNameEn).toBe('Rev');
    expect(getBookByNumber(780)?.longNameEn).toBe('To the Laodiceans');
  });

  it('resolves localized names and accent-insensitive aliases', () => {
    expect(getBookName(10, 'es', false)).toBe('Génesis');
    expect(getBookName(10, 'en', true)).toBe('Gen');
    expect(findBookByText('Génesis')?.bookNumber).toBe(10);
    expect(findBookByText('gn')?.bookNumber).toBe(10);
    expect(findBookByText('1 Crónicas')?.bookNumber).toBe(130);
    expect(findBookByText('1Chr')?.bookNumber).toBe(130);
    expect(findBookByText('Apocalipsis')?.bookNumber).toBe(730);
  });

  it('has exact RVR60, KJV, and Russian versification counts for Psalms, 1 Chronicles, and 3 John', () => {
    // Psalms (230): 150 chapters
    expect(getBookChapterCount(230, 'RVR60')).toBe(150);
    expect(getChapterVerseCount(230, 23, 'RVR60')).toBe(6);
    expect(getChapterVerseCount(230, 117, 'RVR60')).toBe(2);
    expect(getChapterVerseCount(230, 119, 'RVR60')).toBe(176);

    // 1 Chronicles (130): 29 chapters
    expect(getBookChapterCount(130, 'RVR60')).toBe(29);
    expect(getChapterVerseCount(130, 5, 'RVR60')).toBe(26);
    expect(getChapterVerseCount(130, 6, 'RVR60')).toBe(81);
    expect(getChapterVerseCount(130, 29, 'RVR60')).toBe(30);

    // 3 John (710): RVR60=15 vs KJV=14
    expect(getChapterVerseCount(710, 1, 'RVR60')).toBe(15);
    expect(getChapterVerseCount(710, 1, 'KJV')).toBe(14);

    // Russian Psalms override (Psalm 9 combines 9+10 = 39 verses)
    expect(getChapterVerseCount(230, 9, 'RUSSIAN')).toBe(39);

    // Count verses across Genesis 1-2 (31 + 25 = 56)
    expect(countVersesInRange(10, 1, null, 2, null, 'RVR60')).toBe(56);
    expect(countVersesInRange(10, 1, 1, 1, 5, 'RVR60')).toBe(5);
  });
});
