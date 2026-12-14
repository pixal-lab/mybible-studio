import { CalendarPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  isValidCrossReferencesAbbreviation,
  type CrossReferencesInfo,
} from '@/domain/mybible/crossReferencesSchema';
import { getTodayIsoDate } from '@/domain/mybible/registryHelpers';
import { Button } from '@/ui/primitives/Button';

interface CrossReferencesMetadataPanelProps {
  abbreviation: string;
  info: CrossReferencesInfo;
  onAbbreviationChange: (abbreviation: string) => void;
  onInfoChange: (patch: Partial<CrossReferencesInfo>) => void;
}

export function CrossReferencesMetadataPanel({
  abbreviation,
  info,
  onAbbreviationChange,
  onInfoChange,
}: CrossReferencesMetadataPanelProps) {
  const { t } = useTranslation();
  const abbrValid = isValidCrossReferencesAbbreviation(abbreviation);

  const handleAppendTodayHistory = () => {
    const prefix = `(${getTodayIsoDate()}) `;
    const current = info.history_of_changes ?? '';
    const next = current.trim() ? `${prefix}\n${current}` : prefix;
    onInfoChange({ history_of_changes: next });
  };

  return (
    <section className="grid grid-cols-1 gap-4 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 sm:grid-cols-2 sm:p-5">
      <div className="space-y-1.5">
        <label
          htmlFor="xref-abbr"
          className="block text-xs font-semibold text-[var(--text-secondary)]"
        >
          {t('crossrefs.meta.abbreviation')}
        </label>
        <input
          id="xref-abbr"
          type="text"
          value={abbreviation}
          onChange={(e) => onAbbreviationChange(e.target.value)}
          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base sm:text-sm"
        />
        <p
          className={`text-xs ${abbrValid ? 'text-[var(--text-muted)]' : 'text-[var(--status-danger)]'}`}
        >
          {abbreviation || 'crossrefs'}.crossreferences.zip
        </p>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="xref-desc"
          className="block text-xs font-semibold text-[var(--text-secondary)]"
        >
          {t('crossrefs.meta.description')}
        </label>
        <input
          id="xref-desc"
          type="text"
          value={info.description ?? ''}
          onChange={(e) => onInfoChange({ description: e.target.value })}
          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="xref-desc-es"
          className="block text-xs font-semibold text-[var(--text-secondary)]"
        >
          {t('crossrefs.meta.descriptionEs')}
        </label>
        <input
          id="xref-desc-es"
          type="text"
          value={info.description_es ?? ''}
          onChange={(e) => onInfoChange({ description_es: e.target.value })}
          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="xref-desc-en"
          className="block text-xs font-semibold text-[var(--text-secondary)]"
        >
          {t('crossrefs.meta.descriptionEn')}
        </label>
        <input
          id="xref-desc-en"
          type="text"
          value={info.description_en ?? ''}
          onChange={(e) => onInfoChange({ description_en: e.target.value })}
          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
        />
      </div>

      <div className="space-y-1.5 sm:col-span-2">
        <label
          htmlFor="xref-origin"
          className="block text-xs font-semibold text-[var(--text-secondary)]"
        >
          {t('common.meta.origin')}
        </label>
        <input
          id="xref-origin"
          type="text"
          value={info.origin ?? ''}
          onChange={(e) => onInfoChange({ origin: e.target.value })}
          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
        />
      </div>

      <div className="flex flex-wrap items-center gap-4 pt-1 sm:col-span-2">
        <label className="inline-flex items-center gap-2 text-sm text-[var(--text-primary)]">
          <input
            type="checkbox"
            checked={info.requires_reverse_processing === 'true'}
            onChange={(e) =>
              onInfoChange({
                requires_reverse_processing: e.target.checked ? 'true' : 'false',
              })
            }
          />
          <span>{t('crossrefs.meta.reverseProcessing')}</span>
        </label>

        <label className="inline-flex items-center gap-2 text-sm text-[var(--text-primary)]">
          <input
            type="checkbox"
            checked={info.russian_numbering === 'true'}
            onChange={(e) =>
              onInfoChange({
                russian_numbering: e.target.checked ? 'true' : 'false',
              })
            }
          />
          <span>{t('crossrefs.meta.russianNumbering')}</span>
        </label>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="xref-detailed-info"
          className="block text-xs font-semibold text-[var(--text-secondary)]"
        >
          {t('common.meta.detailedInfo')}
        </label>
        <textarea
          id="xref-detailed-info"
          rows={3}
          value={info.detailed_info ?? ''}
          onChange={(e) => onInfoChange({ detailed_info: e.target.value })}
          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="xref-history"
            className="block text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('common.meta.historyOfChanges')}
          </label>
          <Button
            variant="ghost"
            iconPosition="leading"
            onClick={handleAppendTodayHistory}
          >
            <CalendarPlus className="size-3.5" aria-hidden="true" />
            <span>{t('common.meta.addToday')}</span>
          </Button>
        </div>
        <textarea
          id="xref-history"
          rows={3}
          value={info.history_of_changes ?? ''}
          onChange={(e) => onInfoChange({ history_of_changes: e.target.value })}
          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base sm:text-xs"
        />
      </div>
    </section>
  );
}
