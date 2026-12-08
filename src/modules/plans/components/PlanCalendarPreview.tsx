import { Calendar, Printer } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  addDaysToLocalDate,
  formatLocalDateYmd,
  formatReadingReference,
  parseLocalDateYmd,
} from '@/domain/mybible/planCalculators';
import type { PlanDocument } from '@/domain/mybible/planSchema';
import { Button } from '@/ui/primitives/Button';

interface PlanCalendarPreviewProps {
  doc: PlanDocument;
}

export function PlanCalendarPreview({ doc }: PlanCalendarPreviewProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith('en') ? 'en' : 'es';
  const localeStr = lang === 'en' ? 'en-US' : 'es-CL';

  const [startDateStr, setStartDateStr] = useState(() => formatLocalDateYmd(new Date()));

  const baseDate = useMemo(
    () => parseLocalDateYmd(startDateStr) ?? new Date(),
    [startDateStr],
  );

  const dayEntries = useMemo(() => {
    const byDay = new Map<number, PlanDocument['items']>();
    let maxDay = 0;
    for (const item of doc.items) {
      if (item.day > maxDay) maxDay = item.day;
      const list = byDay.get(item.day);
      if (list) list.push(item);
      else byDay.set(item.day, [item]);
    }

    const result: Array<{
      day: number;
      date: Date;
      dateLabel: string;
      morning: string[];
      evening: string[];
    }> = [];

    for (let d = 1; d <= maxDay; d++) {
      const date = addDaysToLocalDate(baseDate, d - 1);
      const dateLabel = new Intl.DateTimeFormat(localeStr, {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
      }).format(date);
      const dayItems = (byDay.get(d) ?? []).sort((a, b) => a.item - b.item);
      result.push({
        day: d,
        date,
        dateLabel,
        morning: dayItems
          .filter((i) => i.evening === 0)
          .map((i) => formatReadingReference(i, lang, true)),
        evening: dayItems
          .filter((i) => i.evening === 1)
          .map((i) => formatReadingReference(i, lang, true)),
      });
    }
    return result;
  }, [doc.items, baseDate, lang, localeStr]);

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Calendar className="size-4 text-[var(--accent-primary)]" aria-hidden="true" />
          <label
            htmlFor="plan-calendar-start"
            className="text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('plans.calendar.startDate')}
          </label>
          <input
            id="plan-calendar-start"
            type="date"
            value={startDateStr}
            onChange={(e) => setStartDateStr(e.target.value)}
            className="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-1.5 text-base sm:text-sm text-[var(--text-primary)]"
          />
        </div>

        <Button
          variant="secondary"
          onClick={() => window.print()}
          disabled={dayEntries.length === 0}
        >
          <Printer className="size-3.5" aria-hidden="true" />
          {t('plans.calendar.print')}
        </Button>
      </div>

      {/* Printable Header */}
      <div className="hidden print:block mb-4 border-b border-gray-300 pb-2">
        <h2 className="text-lg font-bold">
          {doc.info.description || doc.abbreviation}
        </h2>
        <p className="text-xs text-gray-600">
          {doc.abbreviation}.plan — {dayEntries.length} {t('plans.stats.days')}
        </p>
      </div>

      {dayEntries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-structural)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
          {t('plans.editor.emptyState')}
        </div>
      ) : (
        <div className="plan-print-grid grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {dayEntries.map((entry) => {
            const isRestDay = entry.morning.length === 0 && entry.evening.length === 0;
            return (
              <div
                key={entry.day}
                className={`plan-print-card rounded-xl border p-3 ${
                  isRestDay
                    ? 'border-dashed border-[var(--border-structural)] bg-[var(--bg-subtle)]/40'
                    : 'border-[var(--border-structural)] bg-[var(--bg-surface)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[var(--text-primary)] tabular-nums">
                    {t('plans.calendar.dayLabel', { day: entry.day })}
                  </span>
                  <span className="text-[var(--text-muted)] capitalize">
                    {entry.dateLabel}
                  </span>
                </div>

                {isRestDay ? (
                  <p className="mt-2 text-xs italic text-[var(--text-muted)]">
                    {t('plans.calendar.restDay')}
                  </p>
                ) : (
                  <div className="mt-2 space-y-1 text-xs">
                    {entry.morning.length > 0 ? (
                      <p className="font-medium text-[var(--text-primary)]">
                        {entry.evening.length > 0 ? `${t('plans.evening.morningShort')}: ` : ''}
                        {entry.morning.join(', ')}
                      </p>
                    ) : null}
                    {entry.evening.length > 0 ? (
                      <p className="text-[var(--text-secondary)]">
                        {t('plans.evening.eveningShort')}: {entry.evening.join(', ')}
                      </p>
                    ) : null}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
