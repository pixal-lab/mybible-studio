import { Code2, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  isValidFragmentId,
  type DevotionFragment,
} from '@/domain/mybible/devotionsSchema';
import { Button } from '@/ui/primitives/Button';

interface DevotionsFragmentsPanelProps {
  fragments: DevotionFragment[];
  onChange: (next: DevotionFragment[]) => void;
  onInsertIntoActiveDay: (fragmentId: string) => void;
}

export function DevotionsFragmentsPanel({
  fragments,
  onChange,
  onInsertIntoActiveDay,
}: DevotionsFragmentsPanelProps) {
  const { t } = useTranslation();

  const handleAdd = () => {
    const idx = fragments.length + 1;
    onChange([...fragments, { id: `fragment_${idx}`, fragment: '<p></p>' }]);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4">
        <div className="space-y-0.5">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            {t('devotions.fragments.title')}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {t('devotions.fragments.subtitle')}
          </p>
        </div>
        <Button variant="primary" iconPosition="leading" onClick={handleAdd}>
          <Plus className="size-4" aria-hidden="true" />
          <span>{t('devotions.fragments.add')}</span>
        </Button>
      </div>

      {fragments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-structural)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-muted)]">
          {t('devotions.fragments.empty')}
        </div>
      ) : (
        <div className="space-y-3">
          {fragments.map((frag, idx) => {
            const validId = isValidFragmentId(frag.id);
            return (
              <div
                key={idx}
                className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex-1 min-w-[200px] space-y-1">
                    <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                      {t('devotions.fragments.idLabel')}
                    </label>
                    <input
                      type="text"
                      value={frag.id}
                      onChange={(e) => {
                        const val = e.target.value;
                        onChange(
                          fragments.map((item, i) => (i === idx ? { ...item, id: val } : item)),
                        );
                      }}
                      placeholder="header_logo"
                      className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base md:text-xs text-[var(--text-primary)]"
                    />
                    {!validId && (
                      <p className="text-xs text-[var(--status-danger)]">
                        {t('devotions.fragments.invalidId')}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      iconPosition="leading"
                      disabled={!validId}
                      onClick={() => onInsertIntoActiveDay(frag.id.trim())}
                    >
                      <Code2 className="size-3.5" aria-hidden="true" />
                      <span>{t('devotions.fragments.insertInclude')}</span>
                    </Button>
                    <button
                      type="button"
                      onClick={() => onChange(fragments.filter((_, i) => i !== idx))}
                      aria-label={t('common.actions.delete')}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--status-danger)] cursor-pointer"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                    {t('devotions.fragments.htmlLabel')}
                  </label>
                  <textarea
                    rows={3}
                    value={frag.fragment}
                    onChange={(e) => {
                      const val = e.target.value;
                      onChange(
                        fragments.map((item, i) =>
                          i === idx ? { ...item, fragment: val } : item,
                        ),
                      );
                    }}
                    className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base md:text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
