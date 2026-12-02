import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  staticMotion?: boolean;
  iconPosition?: 'none' | 'leading' | 'trailing';
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--accent-primary)] text-[var(--accent-foreground)] hover:bg-[var(--accent-primary-hover)] shadow-[var(--shadow-border)]',
  secondary:
    'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-border)] hover:shadow-[var(--shadow-border-hover)] hover:bg-[var(--bg-subtle)]',
  ghost:
    'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]',
};

export function Button({
  variant = 'secondary',
  staticMotion = false,
  iconPosition = 'none',
  className = '',
  type = 'button',
  children,
  ...props
}: ButtonProps) {
  const paddingClass =
    iconPosition === 'trailing'
      ? 'ps-4 pe-3.5'
      : iconPosition === 'leading'
        ? 'ps-3.5 pe-4'
        : 'px-4';

  const pressScaleClass = staticMotion ? '' : 'active:not-disabled:scale-[0.96]';

  return (
    <button
      type={type}
      className={[
        'inline-flex min-h-11 md:min-h-10 items-center justify-center gap-2 rounded-xl py-2',
        'text-sm font-medium whitespace-nowrap select-none cursor-pointer',
        'transition-[transform,background-color,box-shadow,color] duration-[var(--duration-quick)] ease-[var(--ease-out)]',
        'disabled:opacity-45 disabled:cursor-not-allowed',
        paddingClass,
        pressScaleClass,
        VARIANT_CLASSES[variant],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...props}
    >
      {children}
    </button>
  );
}
