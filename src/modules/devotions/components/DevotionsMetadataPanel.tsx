import { CalendarPlus, Wand2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  isValidDevotionsAbbreviation,
  type DevotionsInfo,
} from '@/domain/mybible/devotionsSchema';
import { getTodayIsoDate } from '@/domain/mybible/registryHelpers';
import { Button } from '@/ui/primitives/Button';

interface DevotionsMetadataPanelProps {
  abbreviation: string;
  info: DevotionsInfo;
  onAbbreviationChange: (abbr: string) => void;
  onInfoChange: (patch: Partial<DevotionsInfo>) => void;
}

function suggestAbbreviationFromTitle(title: string): string {
  const normalized = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return normalized || 'devocional';
}

export function DevotionsMetadataPanel({
  abbreviation,
  info,
  onAbbreviationChange,
  onInfoChange,
}: DevotionsMetadataPanelProps) {
  const { t } = useTranslation();
  const abbrValid = isValidDevotionsAbbreviation(abbreviation);

  const handleAppendTodayHistory = () => {
    const prefix = `(${getTodayIsoDate()}) `;
    const current = info.history_of_changes ?? '';
    const next = current.trim() ? `${prefix}\n${current}` : prefix;
    onInfoChange({ history_of_changes: next });
  };

  return (
    <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-5 space-y-5">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="devotions-meta-abbr"
              className="text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('devotions.meta.abbreviation')}
            </label>
            <button
              type="button"
              onClick={() =>
                onAbbreviationChange(suggestAbbreviationFromTitle(info.description ?? ''))
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
            >
              <Wand2 className="size-3.5" aria-hidden="true" />
              <span>{t('devotions.meta.suggestAbbr')}</span>
            </button>
          </div>
          <input
            id="devotions-meta-abbr"
            type="text"
            value={abbreviation}
            onChange={(e) => onAbbreviationChange(e.target.value)}
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base md:text-sm text-[var(--text-primary)]"
          />
          <p
            className={`text-xs ${abbrValid ? 'text-[var(--text-muted)]' : 'text-[var(--status-danger)]'}`}
          >
            {t('devotions.meta.abbreviationHint', {
              fileName: `${abbreviation || 'dev'}.devotions.zip`,
            })}
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="devotions-meta-language"
            className="text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('devotions.meta.language')}
          </label>
          <input
            id="devotions-meta-language"
            type="text"
            value={info.language ?? ''}
            onChange={(e) => onInfoChange({ language: e.target.value })}
            placeholder="es"
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base md:text-sm text-[var(--text-primary)]"
          />
          <p className="text-xs text-[var(--text-muted)]">{t('devotions.meta.languageHint')}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="devotions-meta-description"
            className="text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('devotions.meta.description')}
          </label>
          <input
            id="devotions-meta-description"
            type="text"
            value={info.description ?? ''}
            onChange={(e) => onInfoChange({ description: e.target.value })}
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base md:text-sm text-[var(--text-primary)]"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="devotions-meta-origin"
            className="text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('devotions.meta.origin')}
          </label>
          <input
            id="devotions-meta-origin"
            type="text"
            value={info.origin ?? ''}
            onChange={(e) => onInfoChange({ origin: e.target.value })}
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base md:text-sm text-[var(--text-primary)]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="devotions-meta-detailed"
            className="text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('devotions.meta.detailedInfo')}
          </label>
          <textarea
            id="devotions-meta-detailed"
            rows={3}
            value={info.detailed_info ?? ''}
            onChange={(e) => onInfoChange({ detailed_info: e.target.value })}
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base md:text-sm text-[var(--text-primary)]"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="devotions-meta-history"
              className="text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('devotions.meta.historyOfChanges')}
            </label>
            <Button
              variant="ghost"
              iconPosition="leading"
              onClick={handleAppendTodayHistory}
            >
              <CalendarPlus className="size-3.5" aria-hidden="true" />
              <span>{t('devotions.meta.appendToday')}</span>
            </Button>
          </div>
          <textarea
            id="devotions-meta-history"
            rows={3}
            value={info.history_of_changes ?? ''}
            onChange={(e) => onInfoChange({ history_of_changes: e.target.value })}
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base md:text-xs text-[var(--text-primary)]"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="devotions-meta-html-style"
            className="text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('devotions.meta.htmlStyle')}
          </label>
          <textarea
            id="devotions-meta-html-style"
            rows={3}
            value={info.html_style ?? ''}
            onChange={(e) => onInfoChange({ html_style: e.target.value })}
            placeholder="h3 { color: %COLOR_BLUE%; }"
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base md:text-xs text-[var(--text-primary)]"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="devotions-meta-hyperlinks"
            className="text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('devotions.meta.hyperlinkLanguages')}
          </label>
          <input
            id="devotions-meta-hyperlinks"
            type="text"
            value={info.hyperlink_languages ?? ''}
            onChange={(e) => onInfoChange({ hyperlink_languages: e.target.value })}
            placeholder="es, en"
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base md:text-sm text-[var(--text-primary)]"
          />
        </div>
      </div>
    </div>
  );
}
