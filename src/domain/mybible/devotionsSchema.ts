import { validateMyBibleHtmlFragment } from '@/infrastructure/html/mybibleHtmlRenderer';

export interface DevotionDayEntry {
  day: number;
  devotion: string;
}

export interface DevotionsInfo {
  description?: string;
  detailed_info?: string;
  language?: string;
  origin?: string;
  history_of_changes?: string;
  html_style?: string;
  hyperlink_languages?: string;
  russian_numbering?: string;
  [extraKey: string]: string | undefined;
}

export interface DevotionsDocument {
  abbreviation: string;
  info: DevotionsInfo;
  entries: DevotionDayEntry[];
}

export interface DevotionsValidationIssue {
  code: string;
  day?: number;
  params?: Record<string, string | number>;
}

export interface DevotionsValidationResult {
  valid: boolean;
  issues: DevotionsValidationIssue[];
  errorCount: number;
  warningCount: number;
}

export function isValidDevotionsAbbreviation(abbr: string): boolean {
  const trimmed = abbr.trim();
  if (!trimmed || trimmed.length > 48) return false;
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(trimmed) && !/\.(devotions|zip|sqlite3)$/i.test(trimmed);
}

export function createEmptyDevotionsDocument(): DevotionsDocument {
  return {
    abbreviation: 'nuevo-devocional',
    info: {
      description: 'Nuevo devocional diario',
      language: 'es',
      origin: 'MyBible Studio',
      history_of_changes: '',
      detailed_info: '',
      html_style: '',
      russian_numbering: 'false',
    },
    entries: [
      {
        day: 1,
        devotion: '<p>Reflexión del día 1. Lee <a href="B:10 1:1">Génesis 1:1</a>.</p>',
      },
    ],
  };
}

export function buildBibleHref(
  bookNumber: number,
  chapter: number,
  startVerse?: number | null,
  endVerse?: number | null,
): string {
  if (startVerse != null && startVerse > 0) {
    if (endVerse != null && endVerse > startVerse) {
      return `B:${bookNumber} ${chapter}:${startVerse}-${endVerse}`;
    }
    return `B:${bookNumber} ${chapter}:${startVerse}`;
  }
  return `B:${bookNumber} ${chapter}`;
}

export function buildDictionaryHref(topic: string): string {
  return `S:${topic.trim()}`;
}

export function buildCommentaryHref(
  bookNumber: number,
  chapter: number,
  verse?: number | null,
): string {
  const v = verse != null && verse > 0 ? verse : 1;
  return `C:@${bookNumber} ${chapter}:${v}`;
}

/**
 * Shifts a devotion entry by `delta` (`-1` or `+1` day), swapping with any existing
 * entry at the target day and keeping day >= 1.
 */
export function shiftDevotionDay(
  entries: DevotionDayEntry[],
  day: number,
  delta: -1 | 1,
): { entries: DevotionDayEntry[]; nextDay: number } {
  const targetDay = day + delta;
  if (targetDay < 1 || !entries.some((e) => e.day === day)) {
    return { entries, nextDay: day };
  }
  const hasCollision = entries.some((e) => e.day === targetDay);
  const nextEntries = entries.map((entry) => {
    if (entry.day === day) return { ...entry, day: targetDay };
    if (hasCollision && entry.day === targetDay) return { ...entry, day };
    return entry;
  });
  return { entries: nextEntries, nextDay: targetDay };
}

export function validateDevotionsDocument(doc: DevotionsDocument): DevotionsValidationResult {
  const issues: DevotionsValidationIssue[] = [];
  let errorCount = 0;
  let warningCount = 0;

  const pushError = (issue: DevotionsValidationIssue) => {
    issues.push(issue);
    errorCount += 1;
  };
  const pushWarning = (issue: DevotionsValidationIssue) => {
    issues.push(issue);
    warningCount += 1;
  };

  if (!isValidDevotionsAbbreviation(doc.abbreviation)) {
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

  const seenDays = new Set<number>();

  for (const entry of doc.entries) {
    if (!Number.isInteger(entry.day) || entry.day < 1) {
      pushError({ code: 'INVALID_DAY', day: entry.day });
    } else if (seenDays.has(entry.day)) {
      pushError({ code: 'DUPLICATE_DAY', day: entry.day });
    } else {
      seenDays.add(entry.day);
    }

    if (!entry.devotion.trim()) {
      pushWarning({ code: 'EMPTY_DEVOTION', day: entry.day });
      continue;
    }

    const htmlCheck = validateMyBibleHtmlFragment(entry.devotion);
    if (htmlCheck.hasForbiddenWrapperTags) {
      pushError({ code: 'FORBIDDEN_HTML_WRAPPER', day: entry.day });
    }
    if (htmlCheck.hasScriptTag) {
      pushError({ code: 'FORBIDDEN_SCRIPT_TAG', day: entry.day });
    }
  }

  return {
    valid: errorCount === 0,
    issues,
    errorCount,
    warningCount,
  };
}

export interface DevotionsImportResult {
  entries: DevotionDayEntry[];
  info?: DevotionsInfo;
  abbreviation?: string;
}

export function parseDevotionsFromJson(rawJson: string): DevotionsImportResult {
  const parsed = JSON.parse(rawJson) as Record<string, unknown>;
  const rawEntries = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed.entries)
      ? parsed.entries
      : Array.isArray(parsed.devotions)
        ? parsed.devotions
        : [];

  const entries: DevotionDayEntry[] = [];
  for (let i = 0; i < rawEntries.length; i += 1) {
    const item = rawEntries[i] as Record<string, unknown> | undefined;
    if (!item || typeof item !== 'object') continue;
    const day = Number(item.day ?? i + 1);
    const devotion = String(item.devotion ?? item.text ?? item.html ?? '');
    if (Number.isInteger(day) && day >= 1) {
      entries.push({ day, devotion });
    }
  }

  return {
    entries: entries.sort((a, b) => a.day - b.day),
    info:
      !Array.isArray(parsed) && parsed.info && typeof parsed.info === 'object'
        ? (parsed.info as DevotionsInfo)
        : undefined,
    abbreviation:
      !Array.isArray(parsed) && typeof parsed.abbreviation === 'string'
        ? parsed.abbreviation
        : undefined,
  };
}

const DAY_HEADER_RE = /^(?:#{1,3}\s*)?(?:d[ií]a|day)\s+(\d+)\s*(?:[:.\-|]\s*(.*))?$/i;

/**
 * Parses structured plain text / Markdown into day-by-day HTML `<p>` entries.
 * Supports headers like `Día 1: Título`, `Day 2`, or `## Día 3`.
 */
export function parseDevotionsFromStructuredText(rawText: string): DevotionDayEntry[] {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const entries: DevotionDayEntry[] = [];
  let currentDay: number | null = null;
  let buffer: string[] = [];

  const flush = () => {
    if (currentDay === null) return;
    const html = buffer
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .map((l) => (l.startsWith('<') ? l : `<p>${l}</p>`))
      .join('\n');
    entries.push({ day: currentDay, devotion: html });
    buffer = [];
  };

  for (const line of lines) {
    const match = DAY_HEADER_RE.exec(line.trim());
    if (match) {
      flush();
      currentDay = Number(match[1]);
      const inlineText = match[2]?.trim();
      if (inlineText) {
        buffer.push(inlineText.startsWith('<') ? inlineText : `<h3>${inlineText}</h3>`);
      }
    } else if (currentDay !== null) {
      buffer.push(line);
    }
  }
  flush();

  return entries.sort((a, b) => a.day - b.day);
}
