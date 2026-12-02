import { Cloud, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useSessionStore } from '@/application/stores/useSessionStore';
import { Button } from '@/ui/primitives/Button';

export function DropboxConnectBanner() {
  const { t } = useTranslation();
  const connect = useSessionStore((s) => s.connect);
  const isConnecting = useSessionStore((s) => s.isConnecting);

  return (
    <section className="flex flex-col items-start gap-4 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-6 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3.5">
        <div className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-subtle)] text-[var(--accent-primary)]">
          <Cloud className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {t('dropbox.connectPromptTitle')}
          </h2>
          <p className="max-w-[65ch] text-sm leading-relaxed text-[var(--text-secondary)]">
            {t('dropbox.connectPromptDesc')}
          </p>
        </div>
      </div>

      <Button
        variant="primary"
        iconPosition="leading"
        disabled={isConnecting}
        onClick={() => void connect()}
        className="w-full sm:w-auto"
      >
        {isConnecting ? (
          <Loader2 className="size-4 animate-spin" strokeWidth={2} aria-hidden="true" />
        ) : (
          <Cloud className="size-4" strokeWidth={2} aria-hidden="true" />
        )}
        <span>
          {isConnecting ? t('topbar.dropbox.connecting') : t('topbar.dropbox.connect')}
        </span>
      </Button>
    </section>
  );
}
