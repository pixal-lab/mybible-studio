import { useTranslation } from 'react-i18next';

interface MilestonePlaceholderPageProps {
  titleKey: string;
  descriptionKey: string;
}

export function MilestonePlaceholderPage({
  titleKey,
  descriptionKey,
}: MilestonePlaceholderPageProps) {
  const { t } = useTranslation();

  return (
    <section className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-6 space-y-2">
      <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
        {t(titleKey)}
      </h1>
      <p className="max-w-[65ch] text-base leading-relaxed text-[var(--text-secondary)]">
        {t(descriptionKey)}
      </p>
    </section>
  );
}
