import { ArrowDownToLine, ArrowUpToLine, ListPlus, Plus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { InsertPlanItemMode } from '@/domain/mybible/planCalculators';

interface RowInsertMenuProps {
  day: number;
  compact?: boolean;
  onInsert: (mode: InsertPlanItemMode) => void;
}

export function RowInsertMenu({
  day,
  compact = false,
  onInsert,
}: RowInsertMenuProps) {
  const { t } = useTranslation();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    openUp: boolean;
  }>({ top: 0, left: 0, openUp: false });

  const updatePosition = useCallback(() => {
    const btn = triggerRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = 256;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 160 && rect.top > 160;
    const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8));
    setCoords({
      top: openUp ? rect.top - 4 : rect.bottom + 4,
      left,
      openUp,
    });
  }, []);

  const getMenuItems = () =>
    Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [],
    );

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const raf = window.requestAnimationFrame(() => {
      getMenuItems()[0]?.focus();
    });
    const handleScrollOrResize = () => updatePosition();
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, updatePosition]);

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const enabled = getMenuItems();
    if (enabled.length === 0) return;
    const currentIdx = enabled.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      enabled[(currentIdx + 1) % enabled.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      enabled[(currentIdx - 1 + enabled.length) % enabled.length]?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      enabled[0]?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      enabled[enabled.length - 1]?.focus();
    }
  };

  const label = t('plans.actions.insertHere');

  const handleSelect = (mode: InsertPlanItemMode) => {
    setOpen(false);
    onInsert(mode);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        title={label}
        aria-label={label}
        onClick={() => setOpen((prev) => !prev)}
        className={`rounded-lg text-[var(--text-muted)] transition-colors duration-[var(--duration-quick)] hover:bg-[var(--accent-subtle)] hover:text-[var(--accent-primary)] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] ${
          compact ? 'p-1.5' : 'p-2'
        }`}
      >
        <ListPlus className={compact ? 'size-3.5' : 'size-4'} strokeWidth={1.75} aria-hidden="true" />
      </button>

      {open && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              aria-label={label}
              onKeyDown={handleMenuKeyDown}
              style={{
                position: 'fixed',
                top: coords.top,
                left: coords.left,
                width: 256,
                transform: coords.openUp ? 'translateY(-100%)' : undefined,
                zIndex: 80,
              }}
              className="rounded-xl bg-[var(--bg-surface)] p-1.5 shadow-[var(--shadow-elevated)]"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => handleSelect('before_shift')}
                className="flex min-h-10 md:min-h-8 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-start text-xs font-medium text-[var(--text-primary)] transition-colors duration-[var(--duration-micro)] hover:bg-[var(--bg-subtle)]"
              >
                <ArrowUpToLine
                  className="size-3.5 shrink-0 text-[var(--accent-primary)]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{t('plans.actions.insertBeforeShift', { day })}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => handleSelect('after_shift')}
                className="flex min-h-10 md:min-h-8 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-start text-xs font-medium text-[var(--text-primary)] transition-colors duration-[var(--duration-micro)] hover:bg-[var(--bg-subtle)]"
              >
                <ArrowDownToLine
                  className="size-3.5 shrink-0 text-[var(--accent-primary)]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{t('plans.actions.insertAfterShift', { nextDay: day + 1 })}</span>
              </button>
              <div className="my-1 border-t border-[var(--border-structural)]" />
              <button
                type="button"
                role="menuitem"
                onClick={() => handleSelect('same_day')}
                className="flex min-h-10 md:min-h-8 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-start text-xs font-medium text-[var(--text-primary)] transition-colors duration-[var(--duration-micro)] hover:bg-[var(--bg-subtle)]"
              >
                <Plus
                  className="size-3.5 shrink-0 text-[var(--text-secondary)]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{t('plans.actions.insertSameDay', { day })}</span>
              </button>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
