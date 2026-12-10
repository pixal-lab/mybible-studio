import { findBookByText } from '@/domain/mybible/bibleCatalog';
import {
  createPlanItemId,
  normalizePlanItemsOrder,
  type PlanDocument,
  type PlanReadingItem,
} from '@/domain/mybible/planSchema';

export interface PlanImportResult {
  items: PlanReadingItem[];
  infoPatch?: Record<string, string>;
  abbreviation?: string;
  warnings: string[];
}

const REFERENCE_REGEX =
  /^(.+?)\s+(\d+)\s*[:.]\s*(\d+)(?:\s*[-–—]\s*(?:(\d+)\s*[:.]\s*(\d+)|(\d+)))?$|^(.+?)\s+(\d+)(?:\s*[-–—]\s*(\d+))?$/;

function parseReferenceSegment(segment: string): {
  book_number: number;
  start_chapter: number;
  start_verse: number | null;
  end_chapter: number;
  end_verse: number | null;
} | null {
  const cleaned = segment.trim().replace(/[.,;]+$/, '');
  if (!cleaned) return null;

  const match = REFERENCE_REGEX.exec(cleaned);
  if (!match) return null;

  // Branch A: has chapter:verse (e.g. "1 Pedro 2:18-25", "Números 8: 5-19", "2 Pedro 3:18")
  if (match[1] && match[2] && match[3]) {
    const book = findBookByText(match[1].trim());
    if (!book) return null;
    const startChapter = Number(match[2]);
    const startVerse = Number(match[3]);
    let endChapter = startChapter;
    let endVerse = startVerse;

    if (match[4] && match[5]) {
      endChapter = Number(match[4]);
      endVerse = Number(match[5]);
    } else if (match[6]) {
      endVerse = Number(match[6]);
    }

    return {
      book_number: book.bookNumber,
      start_chapter: startChapter,
      start_verse: startVerse,
      end_chapter: endChapter,
      end_verse: endVerse,
    };
  }

  // Branch B: chapter-only (e.g. "Gn 1-3", "Mt 1")
  if (match[7] && match[8]) {
    const book = findBookByText(match[7].trim());
    if (!book) return null;
    const startChapter = Number(match[8]);
    const endChapter = match[9] ? Number(match[9]) : startChapter;
    return {
      book_number: book.bookNumber,
      start_chapter: startChapter,
      start_verse: null,
      end_chapter: endChapter,
      end_verse: null,
    };
  }

  return null;
}

/**
 * Parses structured text plans such as:
 * "Día 1: Gn 1-3; Mt 1"
 * "Day 2: Genesis 4:1-5:32, Matthew 2"
 * "3 | Sal 1-5"
 */
export function parsePlanFromText(rawText: string): PlanImportResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#') && !l.startsWith('//'));

  const items: PlanReadingItem[] = [];
  const warnings: string[] = [];
  let autoDay = 0;

  for (const line of lines) {
    let dayNum: number | null = null;
    let body = line;

    const dayPrefixMatch = /^(?:d[ií]a|day)?\s*(\d+)\s*[:|\-.)]\s*(.+)$/i.exec(line);
    if (dayPrefixMatch && dayPrefixMatch[1] && dayPrefixMatch[2]) {
      dayNum = Number(dayPrefixMatch[1]);
      body = dayPrefixMatch[2].trim();
      autoDay = dayNum;
    } else {
      autoDay += 1;
      dayNum = autoDay;
    }

    if (!Number.isInteger(dayNum) || dayNum < 1) {
      warnings.push(line);
      continue;
    }

    // Optional morning/evening split via "||" or "[tarde]" / "[pm]"
    const slotChunks = body.split('||');
    let currentEvening: 0 | 1 = 0;
    let itemCounter0 = 0;
    let itemCounter1 = 0;

    for (let chunkIdx = 0; chunkIdx < slotChunks.length; chunkIdx++) {
      if (chunkIdx > 0) {
        currentEvening = 1;
      }
      const chunk = (slotChunks[chunkIdx] ?? '').trim();
      if (!chunk) continue;

      const segments = chunk.split(/[;,|]+/).map((s) => s.trim()).filter(Boolean);

      for (let seg of segments) {
        if (/^(?:\[(?:tarde|pm|evening)\]|(?:tarde|pm|evening):)/i.test(seg)) {
          currentEvening = 1;
          seg = seg.replace(/^(?:\[(?:tarde|pm|evening)\]|(?:tarde|pm|evening):)\s*/i, '');
        }
        if (!seg) continue;

        const parsed = parseReferenceSegment(seg);
        if (!parsed) {
          warnings.push(seg);
          continue;
        }

        const itemNum = currentEvening === 0 ? ++itemCounter0 : ++itemCounter1;
        items.push({
          id: createPlanItemId(),
          day: dayNum,
          evening: currentEvening,
          item: itemNum,
          ...parsed,
        });
      }
    }
  }

  return {
    items: normalizePlanItemsOrder(items),
    warnings,
  };
}

const MONTH_NAME_MAP: Readonly<Record<string, string>> = {
  enero: '01-enero',
  febrero: '02-febrero',
  marzo: '03-marzo',
  abril: '04-abril',
  mayo: '05-mayo',
  junio: '06-junio',
  julio: '07-julio',
  agosto: '08-agosto',
  septiembre: '09-septiembre',
  setiembre: '09-septiembre',
  octubre: '10-octubre',
  noviembre: '11-noviembre',
  diciembre: '12-diciembre',
  january: '01-january',
  february: '02-february',
  march: '03-march',
  april: '04-april',
  may: '05-may',
  june: '06-june',
  july: '07-july',
  august: '08-august',
  september: '09-september',
  october: '10-october',
  november: '11-november',
  december: '12-december',
};

const OCR_DAY_LINE_REGEX =
  /^(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|monday|tuesday|wednesday|thursday|friday|saturday|sunday|d[ií]a|day)?\s*(\d{1,3})\s*[-–—:|]+\s*(.+)$/i;

const OCR_NOISE_REGEX =
  /iglesia\s+b[ií]blica|de\s+la\s+reina|y\s+tu\s+palabra\s+me\s+fue|jer\.?\s*15:16/i;

function normalizeOcrLine(line: string): string {
  return line
    .replace(/[|•·]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/:\s+/g, ':')
    .replace(/\s*[-–—]\s*/g, '-')
    .trim();
}

/**
 * Parses OCR text extracted from monthly devotional / reading plan images
 * (e.g. "Devocionales para abril", "Martes 1 - 1 Pedro 2:18-25").
 */
export function parsePlanFromOcrText(rawText: string): PlanImportResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const items: PlanReadingItem[] = [];
  const warnings: string[] = [];
  const infoPatch: Record<string, string> = {};
  let abbreviation: string | undefined;

  for (const rawLine of lines) {
    if (OCR_NOISE_REGEX.test(rawLine)) {
      continue;
    }

    // Detect title line such as "Devocionales para abril" or "Plan de lectura..."
    if (
      /^(?:devocionales|plan\s+de\s+lectura|reading\s+plan)/i.test(rawLine) &&
      !OCR_DAY_LINE_REGEX.test(rawLine)
    ) {
      infoPatch.description = rawLine;
      infoPatch.description_es = rawLine;
      const lower = rawLine.toLowerCase();
      for (const [monthWord, abbr] of Object.entries(MONTH_NAME_MAP)) {
        if (lower.includes(monthWord)) {
          abbreviation = abbr;
          break;
        }
      }
      continue;
    }

    const line = normalizeOcrLine(rawLine);
    const dayMatch = OCR_DAY_LINE_REGEX.exec(line);
    if (!dayMatch || !dayMatch[1] || !dayMatch[2]) {
      continue;
    }

    const dayNum = Number(dayMatch[1]);
    if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 366) {
      warnings.push(rawLine);
      continue;
    }

    const body = dayMatch[2].trim();
    const segments = body.split(/[;,]+/).map((s) => s.trim()).filter(Boolean);
    let itemCounter = 0;

    for (const seg of segments) {
      // Fix common OCR glitch where "1 Pedro" is read as "I Pedro" or "l Pedro"
      const fixedSeg = seg.replace(/^[Il]\s+(?=[A-Za-zÁÉÍÓÚáéíóúÑñ])/, '1 ');
      const parsed = parseReferenceSegment(fixedSeg);
      if (!parsed) {
        warnings.push(rawLine);
        continue;
      }
      itemCounter += 1;
      items.push({
        id: createPlanItemId(),
        day: dayNum,
        evening: 0,
        item: itemCounter,
        ...parsed,
      });
    }
  }

  return {
    items: normalizePlanItemsOrder(items),
    infoPatch: Object.keys(infoPatch).length > 0 ? infoPatch : undefined,
    abbreviation,
    warnings,
  };
}

function toNullableInt(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? Math.trunc(num) : null;
}

/**
 * Imports a plan from JSON (supports MyBible Studio PlanDocument JSON and legacy plan JSONs).
 */
export function parsePlanFromJson(rawJson: string): PlanImportResult {
  const parsed: unknown = JSON.parse(rawJson);
  const warnings: string[] = [];

  let rawRows: unknown[] = [];
  const infoPatch: Record<string, string> = {};
  let abbreviation: string | undefined;

  if (Array.isArray(parsed)) {
    rawRows = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.abbreviation === 'string' && obj.abbreviation.trim()) {
      abbreviation = obj.abbreviation.trim();
    }
    if (obj.info && typeof obj.info === 'object' && !Array.isArray(obj.info)) {
      for (const [k, v] of Object.entries(obj.info as Record<string, unknown>)) {
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
          infoPatch[k] = String(v);
        }
      }
    }
    if (typeof obj.description === 'string') {
      infoPatch.description = obj.description;
    }
    if (Array.isArray(obj.items)) {
      rawRows = obj.items;
    } else if (Array.isArray(obj.reading_plan)) {
      rawRows = obj.reading_plan;
    } else if (Array.isArray(obj.readings)) {
      rawRows = obj.readings;
    }
  }

  const items: PlanReadingItem[] = [];
  rawRows.forEach((row, idx) => {
    if (!row || typeof row !== 'object') {
      warnings.push(`Row #${idx + 1}`);
      return;
    }
    const r = row as Record<string, unknown>;
    const day = Number(r.day);
    const evening = Number(r.evening ?? 0) === 1 ? 1 : 0;
    const item = Number(r.item ?? 1);
    const bookNumber = Number(r.book_number ?? r.bookNumber);
    const startChapter = Number(r.start_chapter ?? r.startChapter);
    const startVerse = toNullableInt(r.start_verse ?? r.startVerse);
    const endChapter = Number(r.end_chapter ?? r.endChapter ?? startChapter);
    const endVerse = toNullableInt(r.end_verse ?? r.endVerse);

    if (
      !Number.isFinite(day) ||
      !Number.isFinite(bookNumber) ||
      !Number.isFinite(startChapter) ||
      !Number.isFinite(endChapter)
    ) {
      warnings.push(`Row #${idx + 1}`);
      return;
    }

    items.push({
      id: createPlanItemId(),
      day: Math.trunc(day),
      evening,
      item: Number.isFinite(item) && item >= 1 ? Math.trunc(item) : 1,
      book_number: Math.trunc(bookNumber),
      start_chapter: Math.trunc(startChapter),
      start_verse: startVerse,
      end_chapter: Math.trunc(endChapter),
      end_verse: endVerse,
    });
  });

  return {
    items: normalizePlanItemsOrder(items),
    infoPatch: Object.keys(infoPatch).length > 0 ? infoPatch : undefined,
    abbreviation,
    warnings,
  };
}

export function exportPlanToJson(doc: PlanDocument): string {
  return JSON.stringify(
    {
      abbreviation: doc.abbreviation,
      info: doc.info,
      items: doc.items.map((row) => ({
        day: row.day,
        evening: row.evening,
        item: row.item,
        book_number: row.book_number,
        start_chapter: row.start_chapter,
        start_verse: row.start_verse,
        end_chapter: row.end_chapter,
        end_verse: row.end_verse,
      })),
    },
    null,
    2,
  );
}
