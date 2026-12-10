import { Check, ChevronDown, Search } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  PROTOCANONICAL_BOOKS,
  type BibleBookSpec,
} from '@/domain/mybible/bibleCatalog';

interface BookComboboxProps {
  value: number;
  lang: 'es' | 'en';
  ariaLabel: string;
  onChange: (bookNumber: number) => void;
  className?: string;
}

const ALL_BOOKS: readonly BibleBookSpec[] = PROTOCANONICAL_BOOKS;

function normalizeSearch(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function BookCombobox({
  value,
  lang,
  ariaLabel,
  onChange,
  className = '',
}: BookComboboxProps) {
  const { t } = useTranslation();
  const listboxId = useId();

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    openUp: boolean;
  }>({ top: 0, left: 0, width: 240, openUp: false });

  const selectedBook = useMemo(
    () => ALL_BOOKS.find((b) => b.bookNumber === value) ?? ALL_BOOKS[0],
    [value],
  );

  const filteredBooks = useMemo(() => {
    const q = normalizeSearch(query);
    if (!q) return ALL_BOOKS;
    return ALL_BOOKS.filter((book) => {
      const fields = [
        book.longNameEs,
        book.longNameEn,
        book.shortNameEs,
        book.shortNameEn,
        String(book.bookNumber),
        ...book.aliases,
      ];
      return fields.some((f) => normalizeSearch(f).includes(q));
    });
  }, [query]);

  const groupedSections = useMemo(() => {
    const ot = filteredBooks.filter((b) => b.testament === 'OT');
    const nt = filteredBooks.filter((b) => b.testament === 'NT');
    return [
      { key: 'ot', label: t('plans.books.ot'), books: ot },
      { key: 'nt', label: t('plans.books.nt'), books: nt },
    ].filter((section) => section.books.length > 0);
  }, [filteredBooks, t]);

  const flatFiltered = useMemo(
    () => groupedSections.flatMap((s) => s.books),
    [groupedSections],
  );

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 260 && rect.top > 260;
    const width = Math.max(rect.width, 232);
    const left = Math.min(rect.left, Math.max(8, window.innerWidth - width - 8));
    setCoords({
      top: openUp ? rect.top - 4 : rect.bottom + 4,
      left,
      width,
      openUp,
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const selectedIdx = flatFiltered.findIndex((b) => b.bookNumber === value);
    setActiveIndex(selectedIdx >= 0 ? selectedIdx : 0);
    const raf = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });

    const handleScrollOrResize = () => updatePosition();
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [open, updatePosition, flatFiltered, value]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  const handleSelect = (bookNumber: number) => {
    onChange(bookNumber);
    setOpen(false);
    setQuery('');
    triggerRef.current?.focus();
  };

  const handleSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      setQuery('');
      triggerRef.current?.focus();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) =>
        flatFiltered.length === 0 ? 0 : (prev + 1) % flatFiltered.length,
      );
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        flatFiltered.length === 0
          ? 0
          : (prev - 1 + flatFiltered.length) % flatFiltered.length,
      );
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const target = flatFiltered[activeIndex] ?? flatFiltered[0];
      if (target) {
        handleSelect(target.bookNumber);
      }
    }
  };

  const activeBook = flatFiltered[activeIndex];
  const activeOptionId =
    open && activeBook ? `${listboxId}-opt-${activeBook.bookNumber}` : undefined;

  useEffect(() => {
    if (!open || !activeOptionId) return;
    const el = document.getElementById(activeOptionId);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [open, activeOptionId]);

  const selectedLabel = selectedBook
    ? lang === 'en'
      ? selectedBook.longNameEn
      : selectedBook.longNameEs
    : '';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-haspopup="listbox"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex min-h-11 md:min-h-8 w-full items-center justify-between gap-2 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-canvas)] ps-2.5 pe-2 py-1 text-start text-base md:text-xs text-[var(--text-primary)] transition-colors duration-[var(--duration-quick)] hover:border-[var(--accent-primary)]/60 focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] ${className}`}
      >
        <span className="truncate">{selectedLabel}</span>
        <ChevronDown
          className={`size-3.5 shrink-0 text-[var(--text-muted)] transition-transform duration-[var(--duration-quick)] ${
            open ? 'rotate-180' : ''
          }`}
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>

      {open && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={popoverRef}
              style={{
                position: 'fixed',
                top: coords.top,
                left: coords.left,
                width: coords.width,
                transform: coords.openUp ? 'translateY(-100%)' : undefined,
                zIndex: 80,
              }}
              className="rounded-xl bg-[var(--bg-surface)] p-1.5 shadow-[var(--shadow-elevated)]"
            >
              <div className="relative mb-1.5">
                <Search
                  className="pointer-events-none absolute start-2.5 top-1/2 size-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActiveIndex(0);
                  }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder={t('plans.books.searchPlaceholder')}
                  aria-label={t('plans.books.searchPlaceholder')}
                  aria-controls={listboxId}
                  aria-activedescendant={activeOptionId}
                  className="w-full rounded-lg border border-[var(--border-structural)] bg-[var(--bg-canvas)] py-1.5 ps-8 pe-2.5 text-base md:text-xs text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]"
                />
              </div>

              <div
                id={listboxId}
                role="listbox"
                aria-label={ariaLabel}
                className="max-h-60 overflow-y-auto space-y-1"
              >
                {groupedSections.length === 0 ? (
                  <p className="px-2.5 py-3 text-center text-xs text-[var(--text-muted)]">
                    {t('plans.books.noResults')}
                  </p>
                ) : (
                  groupedSections.map((section) => (
                    <div key={section.key}>
                      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                        {section.label}
                      </div>
                      {section.books.map((book) => {
                        const isSelected = book.bookNumber === value;
                        const flatIdx = flatFiltered.findIndex(
                          (b) => b.bookNumber === book.bookNumber,
                        );
                        const isActive = flatIdx === activeIndex;
                        const label = lang === 'en' ? book.longNameEn : book.longNameEs;
                        const shortLabel = lang === 'en' ? book.shortNameEn : book.shortNameEs;

                        return (
                          <button
                            key={book.bookNumber}
                            id={`${listboxId}-opt-${book.bookNumber}`}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onMouseEnter={() => {
                              if (flatIdx >= 0) setActiveIndex(flatIdx);
                            }}
                            onClick={() => handleSelect(book.bookNumber)}
                            className={`flex min-h-10 md:min-h-7 w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-start text-sm md:text-xs transition-colors duration-[var(--duration-micro)] ${
                              isSelected
                                ? 'bg-[var(--accent-subtle)] font-semibold text-[var(--accent-primary)]'
                                : isActive
                                  ? 'bg-[var(--bg-subtle)] text-[var(--text-primary)]'
                                  : 'text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                            }`}
                          >
                            <span className="truncate">{label}</span>
                            <span className="flex items-center gap-1.5 shrink-0">
                              <span className="font-mono text-[10px] text-[var(--text-muted)]">
                                {shortLabel}
                              </span>
                              {isSelected ? (
                                <Check
                                  className="size-3.5 text-[var(--accent-primary)]"
                                  strokeWidth={2}
                                  aria-hidden="true"
                                />
                              ) : null}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ))
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
