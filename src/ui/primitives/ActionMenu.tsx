import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button, type ButtonVariant } from '@/ui/primitives/Button';

export interface ActionMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  dividerBefore?: boolean;
  onSelect: () => void;
}

interface ActionMenuProps {
  label: string;
  icon?: ReactNode;
  variant?: ButtonVariant;
  align?: 'left' | 'right';
  items: ActionMenuItem[];
}

export function ActionMenu({
  label,
  icon,
  variant = 'secondary',
  align = 'right',
  items,
}: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const getMenuItems = () =>
    Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [],
    );

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      getMenuItems()[0]?.focus();
    });
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        const trigger = containerRef.current?.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]');
        trigger?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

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

  return (
    <div ref={containerRef} className="relative inline-block">
      <Button
        variant={variant}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        {icon}
        <span>{label}</span>
        <ChevronDown
          className={`size-3.5 transition-transform duration-[var(--duration-quick)] ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </Button>

      {open ? (
        <div
          ref={menuRef}
          role="menu"
          onKeyDown={handleMenuKeyDown}
          className={`absolute z-30 mt-1.5 min-w-56 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-1.5 shadow-[var(--shadow-elevated)] ${
            align === 'right' ? 'end-0' : 'start-0'
          }`}
        >
          {items.map((item) => (
            <div key={item.id}>
              {item.dividerBefore ? (
                <div className="my-1 border-t border-[var(--border-structural)]" />
              ) : null}
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-start text-xs font-medium text-[var(--text-primary)] transition-colors duration-[var(--duration-quick)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {item.icon ? (
                  <span className="shrink-0 text-[var(--text-secondary)]" aria-hidden="true">
                    {item.icon}
                  </span>
                ) : null}
                <span>{item.label}</span>
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
