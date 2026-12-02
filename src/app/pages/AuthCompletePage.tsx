import { Loader2 } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useSessionStore } from '@/application/stores/useSessionStore';
import { useToastStore } from '@/application/stores/useToastStore';

export function AuthCompletePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const completeRedirectCallback = useSessionStore((s) => s.completeRedirectCallback);
  const pushToast = useToastStore((s) => s.push);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      const returnHash = await completeRedirectCallback();
      if (!mounted) return;
      const err = useSessionStore.getState().authError;
      if (err) {
        pushToast({
          tone: 'error',
          title: t('dropbox.errors.authFailed'),
          description: err,
        });
      } else if (useSessionStore.getState().tokens) {
        pushToast({
          tone: 'success',
          title: t('dropbox.connectedToast'),
        });
      }
      const targetRoute =
        returnHash && returnHash.startsWith('#/') && !returnHash.startsWith('#/auth/complete')
          ? returnHash.slice(1)
          : '/registry';
      navigate(targetRoute, { replace: true });
    })();
    return () => {
      mounted = false;
    };
  }, [completeRedirectCallback, navigate, pushToast, t]);

  return (
    <section className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-8 text-center">
      <Loader2
        className="size-6 animate-spin text-[var(--accent-primary)]"
        strokeWidth={2}
        aria-hidden="true"
      />
      <h1 className="text-lg font-semibold text-[var(--text-primary)]">
        {t('placeholders.authComplete.title')}
      </h1>
      <p className="text-sm text-[var(--text-secondary)]">
        {t('placeholders.authComplete.description')}
      </p>
    </section>
  );
}
