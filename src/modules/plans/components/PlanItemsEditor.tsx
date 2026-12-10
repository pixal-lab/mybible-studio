import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  FileSpreadsheet,
  ImagePlus,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getBookName,
} from '@/domain/mybible/bibleCatalog';
import {
  formatReadingReference,
  type InsertPlanItemMode,
} from '@/domain/mybible/planCalculators';
import {
  validatePlanItem,
  type PlanReadingItem,
} from '@/domain/mybible/planSchema';
import {
  countVersesInRange,
  getBookChapterCount,
  getChapterVerseCount,
  type VersificationProfile,
} from '@/domain/mybible/versification';
import { BookCombobox } from '@/modules/plans/components/BookCombobox';
import { RowInsertMenu } from '@/modules/plans/components/RowInsertMenu';
import { ActionMenu } from '@/ui/primitives/ActionMenu';
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';

interface PlanItemsEditorProps {
  items: PlanReadingItem[];
  versification: VersificationProfile;
  onUpdateItem: (id: string, patch: Partial<PlanReadingItem>) => void;
  onAddItem: () => void;
  onAddItemForDay: (day: number) => void;
  onInsertRelative: (anchorId: string, mode: InsertPlanItemMode) => void;
  onAddNextReading: () => void;
  onMoveItem: (id: string, direction: 'up' | 'down') => void;
  onDeleteItem: (id: string) => void;
  onOpenAutoBalance: () => void;
  onOpenImport: () => void;
  onOpenMagicImage: () => void;
}

const DAYS_PER_PAGE = 35;

interface NumericIntInputProps {
  value: number;
  min?: number;
  max?: number;
  ariaLabel: string;
  className: string;
  onCommit: (nextValue: number) => void;
}

function NumericIntInput({
  value,
  min = 1,
  max,
  ariaLabel,
  className,
  onCommit,
}: NumericIntInputProps) {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <input
      type="number"
      min={min}
      max={max}
      value={draft ?? String(value)}
      aria-label={ariaLabel}
      onFocus={() => setDraft(String(value))}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        if (raw.trim() === '') return;
        const parsed = Math.trunc(Number(raw));
        if (Number.isFinite(parsed) && parsed >= min) {
          onCommit(parsed);
        }
      }}
      onBlur={() => {
        if (draft !== null) {
          const parsed = Math.trunc(Number(draft));
          if (!Number.isFinite(parsed) || parsed < min) {
            onCommit(min);
          }
          setDraft(null);
        }
      }}
      className={className}
    />
  );
}

export function PlanItemsEditor({
  items,
  versification,
  onUpdateItem,
  onAddItem,
  onAddItemForDay,
  onInsertRelative,
  onAddNextReading,
  onMoveItem,
  onDeleteItem,
  onOpenAutoBalance,
  onOpenImport,
  onOpenMagicImage,
}: PlanItemsEditorProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith('en') ? 'en' : 'es';

  const [filterText, setFilterText] = useState('');
  const [visibleDaysLimit, setVisibleDaysLimit] = useState(DAYS_PER_PAGE);

  const filteredItems = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => {
      const dayMatch = String(item.day) === q || `dia ${item.day}` === q || `day ${item.day}` === q;
      const bookLong = getBookName(item.book_number, lang, false).toLowerCase();
      const bookShort = getBookName(item.book_number, lang, true).toLowerCase();
      return dayMatch || bookLong.includes(q) || bookShort.includes(q);
    });
  }, [items, filterText, lang]);

  // Group by day for mobile cards and day pagination
  const groupedDays = useMemo(() => {
    const map = new Map<number, PlanReadingItem[]>();
    for (const item of filteredItems) {
      const existing = map.get(item.day);
      if (existing) {
        existing.push(item);
      } else {
        map.set(item.day, [item]);
      }
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [filteredItems]);

  const visibleGroups = useMemo(
    () => groupedDays.slice(0, visibleDaysLimit),
    [groupedDays, visibleDaysLimit],
  );

  const visibleItems = useMemo(
    () => visibleGroups.flatMap(([, dayItems]) => dayItems),
    [visibleGroups],
  );

  const hasMoreDays = groupedDays.length > visibleDaysLimit;

  const dayPositionMap = useMemo(() => {
    const bySlotGroup = new Map<string, PlanReadingItem[]>();
    for (const item of items) {
      const slotGroupKey = `${item.day}:${item.evening}`;
      const list = bySlotGroup.get(slotGroupKey);
      if (list) list.push(item);
      else bySlotGroup.set(slotGroupKey, [item]);
    }
    const map = new Map<string, { index: number; total: number }>();
    for (const groupItems of bySlotGroup.values()) {
      groupItems.forEach((item, index) => {
        map.set(item.id, { index, total: groupItems.length });
      });
    }
    return map;
  }, [items]);

  const parseOptionalInt = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const num = Number(trimmed);
    return Number.isFinite(num) && num >= 1 ? Math.trunc(num) : null;
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-3 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={filterText}
            onChange={(e) => {
              setFilterText(e.target.value);
              setVisibleDaysLimit(DAYS_PER_PAGE);
            }}
            placeholder={t('plans.editor.filterPlaceholder')}
            aria-label={t('plans.editor.filterPlaceholder')}
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] py-2 ps-9 pe-3 text-base sm:text-sm text-[var(--text-primary)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ActionMenu
            label={t('plans.actions.assistantMenu')}
            icon={<Wand2 className="size-4" aria-hidden="true" />}
            variant="secondary"
            items={[
              {
                id: 'next-reading',
                label: t('plans.actions.nextReading'),
                icon: <Sparkles className="size-4" />,
                onSelect: onAddNextReading,
              },
              {
                id: 'auto-balance',
                label: t('plans.actions.autoBalance'),
                icon: <Wand2 className="size-4" />,
                onSelect: onOpenAutoBalance,
              },
              {
                id: 'magic-image',
                label: t('plans.actions.magicImage'),
                icon: <ImagePlus className="size-4" />,
                dividerBefore: true,
                onSelect: onOpenMagicImage,
              },
              {
                id: 'import',
                label: t('plans.actions.importTextOrJson'),
                icon: <FileSpreadsheet className="size-4" />,
                onSelect: onOpenImport,
              },
            ]}
          />
        </div>
      </div>

      {visibleItems.length === 0 ? (
        items.length > 0 && filterText.trim() ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-structural)] bg-[var(--bg-surface)] p-8 text-center">
            <p className="text-sm font-medium text-[var(--text-secondary)]">
              {t('plans.editor.noFilterMatches')}
            </p>
            <div className="mt-4 flex justify-center">
              <Button
                variant="secondary"
                onClick={() => {
                  setFilterText('');
                  setVisibleDaysLimit(DAYS_PER_PAGE);
                }}
              >
                {t('plans.editor.clearFilter')}
              </Button>
            </div>
          </div>
        ) : (
        <div className="rounded-2xl border border-dashed border-[var(--border-structural)] bg-[var(--bg-surface)] p-8 text-center">
          <p className="text-sm font-medium text-[var(--text-secondary)]">
            {t('plans.editor.emptyState')}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button variant="primary" onClick={onAddItem}>
              <Plus className="size-3.5" aria-hidden="true" />
              {t('plans.actions.addReading')}
            </Button>
            <Button variant="secondary" onClick={onOpenAutoBalance}>
              <Wand2 className="size-3.5" aria-hidden="true" />
              {t('plans.actions.autoBalance')}
            </Button>
          </div>
        </div>
        )
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-structural)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                  <th className="px-3 py-2.5 font-semibold">{t('plans.columns.day')}</th>
                  <th className="px-3 py-2.5 font-semibold">{t('plans.columns.book')}</th>
                  <th className="px-2 py-2.5 font-semibold">{t('plans.columns.startChapter')}</th>
                  <th className="px-2 py-2.5 font-semibold">{t('plans.columns.startVerse')}</th>
                  <th className="px-2 py-2.5 font-semibold">{t('plans.columns.endChapter')}</th>
                  <th className="px-2 py-2.5 font-semibold">{t('plans.columns.endVerse')}</th>
                  <th className="w-32 min-w-32 max-w-32 px-3 py-2.5 font-semibold">{t('plans.columns.verses')}</th>
                  <th className="px-3 py-2.5 font-semibold text-right">
                    {t('plans.columns.actions')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-structural)]">
                {visibleItems.map((row) => {
                  const rowIssues = validatePlanItem(row, versification);
                  const rowErrors = rowIssues.filter((i) => i.severity === 'error');
                  const maxBookChapters = getBookChapterCount(row.book_number, versification) ?? undefined;
                  const maxStartVerses = getChapterVerseCount(row.book_number, row.start_chapter, versification) ?? undefined;
                  const maxEndVerses = getChapterVerseCount(row.book_number, row.end_chapter, versification) ?? undefined;
                  const verseCount = countVersesInRange(
                    row.book_number,
                    row.start_chapter,
                    row.start_verse,
                    row.end_chapter,
                    row.end_verse,
                    versification,
                  );

                  return (
                    <tr
                      key={row.id}
                      className={
                        rowErrors.length > 0
                          ? 'bg-[var(--status-danger-bg)]/50 transition-colors duration-[var(--duration-quick)]'
                          : 'hover:bg-[var(--bg-subtle)]/60 transition-colors duration-[var(--duration-quick)]'
                      }
                    >
                      <td className="px-3 py-2">
                        <NumericIntInput
                          value={row.day}
                          ariaLabel={`${t('plans.columns.day')} ${row.day}`}
                          onCommit={(day) => onUpdateItem(row.id, { day })}
                          className="w-16 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-2 py-1 text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <div className="w-44">
                          <BookCombobox
                            value={row.book_number}
                            lang={lang}
                            ariaLabel={t('plans.columns.book')}
                            onChange={(bookNumber) =>
                              onUpdateItem(row.id, { book_number: bookNumber })
                            }
                          />
                        </div>
                      </td>
                      <td className="px-2 py-2">
                        <NumericIntInput
                          max={maxBookChapters}
                          value={row.start_chapter}
                          ariaLabel={t('plans.columns.startChapter')}
                          onCommit={(start_chapter) =>
                            onUpdateItem(row.id, { start_chapter })
                          }
                          className="w-16 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-2 py-1 text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          min={1}
                          max={maxStartVerses}
                          value={row.start_verse ?? ''}
                          placeholder="—"
                          aria-label={t('plans.columns.startVerse')}
                          onChange={(e) =>
                            onUpdateItem(row.id, {
                              start_verse: parseOptionalInt(e.target.value),
                            })
                          }
                          className="w-14 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-2 py-1 text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <NumericIntInput
                          max={maxBookChapters}
                          value={row.end_chapter}
                          ariaLabel={t('plans.columns.endChapter')}
                          onCommit={(end_chapter) => onUpdateItem(row.id, { end_chapter })}
                          className="w-16 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-2 py-1 text-xs tabular-nums"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="number"
                          min={1}
                          max={maxEndVerses}
                          value={row.end_verse ?? ''}
                          placeholder="—"
                          aria-label={t('plans.columns.endVerse')}
                          onChange={(e) =>
                            onUpdateItem(row.id, {
                              end_verse: parseOptionalInt(e.target.value),
                            })
                          }
                          className="w-14 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-2 py-1 text-xs tabular-nums"
                        />
                      </td>
                      <td className="w-32 min-w-32 max-w-32 px-3 py-2 tabular-nums">
                        {rowErrors[0] ? (
                          <span
                            className="flex w-full items-center gap-1 text-[var(--status-danger)]"
                            title={t(rowErrors[0].messageKey, rowErrors[0].params)}
                          >
                            <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">
                              {t(rowErrors[0].messageKey, rowErrors[0].params)}
                            </span>
                          </span>
                        ) : (
                          <span className="flex w-full items-center gap-1 text-[var(--text-secondary)]">
                            <CheckCircle2
                              className="size-3.5 shrink-0 text-[var(--status-success)]"
                              aria-hidden="true"
                            />
                            <span className="truncate">
                              {verseCount > 0
                                ? t('plans.editor.verseCountShort', { count: verseCount })
                                : t('plans.editor.rowOk')}
                            </span>
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex items-center justify-end gap-0.5">
                          <RowInsertMenu
                            day={row.day}
                            compact
                            onInsert={(mode) => onInsertRelative(row.id, mode)}
                          />
                          {(dayPositionMap.get(row.id)?.total ?? 1) > 1 ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onMoveItem(row.id, 'up')}
                                disabled={(dayPositionMap.get(row.id)?.index ?? 0) === 0}
                                title={t('plans.actions.moveUp')}
                                aria-label={t('plans.actions.moveUp')}
                                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-30 disabled:pointer-events-none"
                              >
                                <ArrowUp className="size-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onMoveItem(row.id, 'down')}
                                disabled={
                                  (dayPositionMap.get(row.id)?.index ?? 0) >=
                                  (dayPositionMap.get(row.id)?.total ?? 1) - 1
                                }
                                title={t('plans.actions.moveDown')}
                                aria-label={t('plans.actions.moveDown')}
                                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-30 disabled:pointer-events-none"
                              >
                                <ArrowDown className="size-3.5" aria-hidden="true" />
                              </button>
                            </>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => onDeleteItem(row.id)}
                            aria-label={t('common.delete')}
                            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-[var(--status-danger)]"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Daily Cards (< 768px) */}
          <div className="space-y-3 md:hidden">
            {visibleGroups.map(([dayNum, dayItems]) => (
              <div
                key={dayNum}
                className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-structural)] pb-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-sm font-bold text-[var(--text-primary)] tabular-nums">
                      {t('plans.calendar.dayLabel', { day: dayNum })}
                    </span>
                    <Badge tone="neutral">
                      {dayItems.map((i) => formatReadingReference(i, lang, true)).join(' · ')}
                    </Badge>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAddItemForDay(dayNum)}
                    aria-label={`${t('plans.actions.addSameDay')} (${t('plans.calendar.dayLabel', { day: dayNum })})`}
                    className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                    <span>{t('plans.actions.addSameDay')}</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {dayItems.map((row) => {
                    const rowErrors = validatePlanItem(row, versification).filter(
                      (i) => i.severity === 'error',
                    );
                    const rowPos = dayPositionMap.get(row.id);
                    const maxBookChapters = getBookChapterCount(row.book_number, versification) ?? undefined;
                    const maxStartVerses = getChapterVerseCount(row.book_number, row.start_chapter, versification) ?? undefined;
                    const maxEndVerses = getChapterVerseCount(row.book_number, row.end_chapter, versification) ?? undefined;
                    return (
                      <div
                        key={row.id}
                        className="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] p-3 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <BookCombobox
                              value={row.book_number}
                              lang={lang}
                              ariaLabel={t('plans.columns.book')}
                              onChange={(bookNumber) =>
                                onUpdateItem(row.id, { book_number: bookNumber })
                              }
                            />
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            <RowInsertMenu
                              day={row.day}
                              onInsert={(mode) => onInsertRelative(row.id, mode)}
                            />
                            {(rowPos?.total ?? 1) > 1 ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onMoveItem(row.id, 'up')}
                                  disabled={(rowPos?.index ?? 0) === 0}
                                  aria-label={t('plans.actions.moveUp')}
                                  className="inline-flex size-10 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 disabled:pointer-events-none"
                                >
                                  <ArrowUp className="size-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onMoveItem(row.id, 'down')}
                                  disabled={(rowPos?.index ?? 0) >= (rowPos?.total ?? 1) - 1}
                                  aria-label={t('plans.actions.moveDown')}
                                  className="inline-flex size-10 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 disabled:pointer-events-none"
                                >
                                  <ArrowDown className="size-4" aria-hidden="true" />
                                </button>
                              </>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => onDeleteItem(row.id)}
                              aria-label={t('common.delete')}
                              className="inline-flex size-10 items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--status-danger)]"
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="mb-0.5 block text-[11px] text-[var(--text-muted)]">
                            {t('plans.columns.day')}
                          </label>
                          <NumericIntInput
                            value={row.day}
                            ariaLabel={t('plans.columns.day')}
                            onCommit={(day) => onUpdateItem(row.id, { day })}
                            className="w-24 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-base tabular-nums"
                          />
                        </div>

                        <div className="grid grid-cols-4 gap-2">
                          <div>
                            <label className="mb-0.5 block text-[11px] text-[var(--text-muted)]">
                              {t('plans.columns.startChapterShort')}
                            </label>
                            <NumericIntInput
                              max={maxBookChapters}
                              value={row.start_chapter}
                              ariaLabel={t('plans.columns.startChapter')}
                              onCommit={(start_chapter) =>
                                onUpdateItem(row.id, { start_chapter })
                              }
                              className="w-full rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-1.5 text-base tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="mb-0.5 block text-[11px] text-[var(--text-muted)]">
                              {t('plans.columns.startVerseShort')}
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={maxStartVerses}
                              value={row.start_verse ?? ''}
                              placeholder="—"
                              aria-label={t('plans.columns.startVerse')}
                              onChange={(e) =>
                                onUpdateItem(row.id, {
                                  start_verse: parseOptionalInt(e.target.value),
                                })
                              }
                              className="w-full rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-1.5 text-base tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="mb-0.5 block text-[11px] text-[var(--text-muted)]">
                              {t('plans.columns.endChapterShort')}
                            </label>
                            <NumericIntInput
                              max={maxBookChapters}
                              value={row.end_chapter}
                              ariaLabel={t('plans.columns.endChapter')}
                              onCommit={(end_chapter) => onUpdateItem(row.id, { end_chapter })}
                              className="w-full rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-1.5 text-base tabular-nums"
                            />
                          </div>
                          <div>
                            <label className="mb-0.5 block text-[11px] text-[var(--text-muted)]">
                              {t('plans.columns.endVerseShort')}
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={maxEndVerses}
                              value={row.end_verse ?? ''}
                              placeholder="—"
                              aria-label={t('plans.columns.endVerse')}
                              onChange={(e) =>
                                onUpdateItem(row.id, {
                                  end_verse: parseOptionalInt(e.target.value),
                                })
                              }
                              className="w-full rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-1.5 text-base tabular-nums"
                            />
                          </div>
                        </div>

                        {rowErrors[0] ? (
                          <p className="flex items-center gap-1.5 text-xs text-[var(--status-danger)]">
                            <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                            {t(rowErrors[0].messageKey, rowErrors[0].params)}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          {hasMoreDays ? (
            <div className="flex justify-center pt-2">
              <Button
                variant="secondary"
                onClick={() => setVisibleDaysLimit((prev) => prev + DAYS_PER_PAGE)}
              >
                {t('plans.editor.loadMoreDays', {
                  shown: visibleGroups.length,
                  total: groupedDays.length,
                })}
              </Button>
            </div>
          ) : null}

          {/* Bottom-of-list quick add actions */}
          <div className="flex flex-wrap items-center justify-end gap-2 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-3 sm:p-4">
            <Button variant="secondary" onClick={onAddNextReading}>
              <Sparkles className="size-4" aria-hidden="true" />
              {t('plans.actions.nextReading')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => onAddItemForDay(items[items.length - 1]?.day ?? 1)}
            >
              <Plus className="size-4" aria-hidden="true" />
              {t('plans.actions.addSameDay')}
            </Button>
            <Button variant="primary" onClick={onAddItem}>
              <Plus className="size-4" aria-hidden="true" />
              {t('plans.actions.addReading')}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
