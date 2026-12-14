import { CalendarPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getTodayIsoDate } from '@/domain/mybible/registryHelpers';
import {
  isValidSubheadingsAbbreviation,
  type SubheadingsInfo,
} from '@/domain/mybible/subheadingsSchema';
import { Button } from '@/ui/primitives/Button';

interface SubheadingsMetadataPanelProps {
  abbreviation: string;
  info: SubheadingsInfo;
  onAbbreviationChange: (abbreviation: string) => void;
  onInfoChange: (patch: Partial<SubheadingsInfo>) => void;
}

export function SubheadingsMetadataPanel({
  abbreviation,
  info,
  onAbbreviationChange,
  onInfoChange,
}: SubheadingsMetadataPanelProps) {
  const { t } = useTranslation();
  const abbrValid = isValidSubheadingsAbbreviation(abbreviation);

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
          htmlFor="sub-abbr"
          className="block text-xs font-semibold text-[var(--text-secondary)]"
        >
          {t('subheadings.meta.abbreviation')}
        </label>
        <input
          id="sub-abbr"
          type="text"
          value={abbreviation}
          onChange={(e) => onAbbreviationChange(e.target.value)}
          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base sm:text-sm"
        />
        <p
          className={`text-xs ${abbrValid ? 'text-[var(--text-muted)]' : 'text-[var(--status-danger)]'}`}
        >
          {abbreviation || 'subheadings'}.subheadings.zip
        </p>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="sub-lang"
          className="block text-xs font-semibold text-[var(--text-secondary)]"
        >
          {t('subheadings.meta.language')}
        </label>
        <input
          id="sub-lang"
          type="text"
          value={info.language ?? ''}
          onChange={(e) => onInfoChange({ language: e.target.value })}
          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base sm:text-sm"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="sub-desc"
          className="block text-xs font-semibold text-[var(--text-secondary)]"
        >
          {t('subheadings.meta.description')}
        </label>
        <input
          id="sub-desc"
          type="text"
          value={info.description ?? ''}
          onChange={(e) => onInfoChange({ description: e.target.value })}
          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="sub-origin"
          className="block text-xs font-semibold text-[var(--text-secondary)]"
        >
          {t('common.meta.origin')}
        </label>
        <input
          id="sub-origin"
          type="text"
          value={info.origin ?? ''}
          onChange={(e) => onInfoChange({ origin: e.target.value })}
          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="sub-color-day"
          className="block text-xs font-semibold text-[var(--text-secondary)]"
        >
          {t('subheadings.meta.fontColorDay')}
        </label>
        <input
          id="sub-color-day"
          type="text"
          placeholder="#1A365D"
          value={info.font_color_day ?? ''}
          onChange={(e) => onInfoChange({ font_color_day: e.target.value })}
          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base sm:text-sm"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="sub-color-night"
          className="block text-xs font-semibold text-[var(--text-secondary)]"
        >
          {t('subheadings.meta.fontColorNight')}
        </label>
        <input
          id="sub-color-night"
          type="text"
          placeholder="#90CDF4"
          value={info.font_color_night ?? ''}
          onChange={(e) => onInfoChange({ font_color_night: e.target.value })}
          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base sm:text-sm"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="sub-font-size"
          className="block text-xs font-semibold text-[var(--text-secondary)]"
        >
          {t('subheadings.meta.fontSize')}
        </label>
        <input
          id="sub-font-size"
          type="text"
          placeholder="+1 / 16"
          value={info.font_size ?? ''}
          onChange={(e) => onInfoChange({ font_size: e.target.value })}
          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
        />
      </div>

      <div className="flex flex-wrap items-center gap-4 pt-5">
        <label className="inline-flex items-center gap-2 text-sm text-[var(--text-primary)]">
          <input
            type="checkbox"
            checked={info.font_bold === 'true'}
            onChange={(e) =>
              onInfoChange({ font_bold: e.target.checked ? 'true' : 'false' })
            }
          />
          <span>{t('subheadings.meta.fontBold')}</span>
        </label>
        <label className="inline-flex items-center gap-2 text-sm text-[var(--text-primary)]">
          <input
            type="checkbox"
            checked={info.font_italic === 'true'}
            onChange={(e) =>
              onInfoChange({ font_italic: e.target.checked ? 'true' : 'false' })
            }
          />
          <span>{t('subheadings.meta.fontItalic')}</span>
        </label>
        <label className="inline-flex items-center gap-2 text-sm text-[var(--text-primary)]">
          <input
            type="checkbox"
            checked={info.right_to_left === 'true'}
            onChange={(e) =>
              onInfoChange({ right_to_left: e.target.checked ? 'true' : 'false' })
            }
          />
          <span>{t('subheadings.meta.rtl')}</span>
        </label>
        <label className="inline-flex items-center gap-2 text-sm text-[var(--text-primary)]">
          <input
            type="checkbox"
            checked={info.russian_numbering === 'true'}
            onChange={(e) =>
              onInfoChange({ russian_numbering: e.target.checked ? 'true' : 'false' })
            }
          />
          <span>{t('subheadings.meta.russianNumbering')}</span>
        </label>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="sub-detailed-info"
          className="block text-xs font-semibold text-[var(--text-secondary)]"
        >
          {t('common.meta.detailedInfo')}
        </label>
        <textarea
          id="sub-detailed-info"
          rows={3}
          value={info.detailed_info ?? ''}
          onChange={(e) => onInfoChange({ detailed_info: e.target.value })}
          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="sub-history"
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
          id="sub-history"
          rows={3}
          value={info.history_of_changes ?? ''}
          onChange={(e) => onInfoChange({ history_of_changes: e.target.value })}
          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base sm:text-xs"
        />
      </div>
    </section>
  );
}
