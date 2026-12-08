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

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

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
          role="menu"
          className={`absolute z-30 mt-1.5 min-w-56 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-1.5 shadow-[var(--shadow-elevated)] ${
            align === 'right' ? 'right-0' : 'left-0'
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
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] transition-colors duration-[var(--duration-quick)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-45"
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
