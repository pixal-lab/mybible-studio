import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useToastStore, type ToastTone } from '@/application/stores/useToastStore';

const TONE_ICON: Record<ToastTone, typeof Info> = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: XCircle,
};

const TONE_CLASSES: Record<ToastTone, string> = {
  info: 'bg-[var(--bg-surface)] text-[var(--text-primary)]',
  success: 'bg-[var(--bg-surface)] text-[var(--status-success)]',
  warning: 'bg-[var(--bg-surface)] text-[var(--status-warning)]',
  error: 'bg-[var(--bg-surface)] text-[var(--status-danger)]',
};

export function ToastStack() {
  const { t } = useTranslation();
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 bottom-4 z-50 flex flex-col items-end gap-2 sm:inset-x-auto sm:end-5 sm:bottom-5 sm:w-96"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {toasts.map((toast) => {
        const Icon = TONE_ICON[toast.tone];
        const hasSecondaryContent = Boolean(toast.description || toast.action);
        return (
          <div
            key={toast.id}
            role={toast.tone === 'error' ? 'alert' : 'status'}
            className={[
              'pointer-events-auto flex w-full gap-3 rounded-2xl p-3.5 shadow-[var(--shadow-elevated)]',
              hasSecondaryContent ? 'items-start' : 'items-center',
              'transition-[opacity,transform,filter] duration-[var(--duration-medium)] ease-[var(--ease-smooth-out)]',
              toast.isClosing
                ? 'opacity-0 translate-y-2 blur-[var(--blur-small)]'
                : 'opacity-100 translate-y-0 blur-0',
              TONE_CLASSES[toast.tone],
            ].join(' ')}
          >
            <Icon
              className={hasSecondaryContent ? 'mt-0.5 size-4.5 shrink-0' : 'size-4.5 shrink-0'}
              strokeWidth={2}
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-sm font-semibold text-[var(--text-primary)]">{toast.title}</p>
              {toast.description && (
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {toast.description}
                </p>
              )}
              {toast.action && (
                <button
                  type="button"
                  onClick={() => {
                    toast.action?.onClick();
                    dismiss(toast.id);
                  }}
                  className="inline-flex min-h-8 items-center rounded-lg px-2 py-1 text-xs font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-subtle)] cursor-pointer transition-[background-color] duration-[var(--duration-quick)]"
                >
                  {toast.action.label}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label={t('common.close')}
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer transition-[background-color,color] duration-[var(--duration-quick)]"
            >
              <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
