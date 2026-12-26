import { CalendarPlus, Wand2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  isFootnotesMode,
  isValidCommentariesAbbreviation,
  type CommentariesInfo,
} from '@/domain/mybible/commentariesSchema';
import { getTodayIsoDate } from '@/domain/mybible/registryHelpers';
import type { VersificationProfile } from '@/domain/mybible/versification';
import { Button } from '@/ui/primitives/Button';

interface CommentariesMetadataPanelProps {
  abbreviation: string;
  info: CommentariesInfo;
  profile: Extract<VersificationProfile, 'RVR60' | 'KJV'>;
  onProfileChange: (next: Extract<VersificationProfile, 'RVR60' | 'KJV'>) => void;
  onAbbreviationChange: (abbr: string) => void;
  onInfoChange: (patch: Partial<CommentariesInfo>) => void;
}

function suggestAbbreviationFromTitle(title: string): string {
  const normalized = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return normalized || 'comentarios';
}

export function CommentariesMetadataPanel({
  abbreviation,
  info,
  profile,
  onProfileChange,
  onAbbreviationChange,
  onInfoChange,
}: CommentariesMetadataPanelProps) {
  const { t } = useTranslation();
  const abbrValid = isValidCommentariesAbbreviation(abbreviation);
  const footnotes = isFootnotesMode(info);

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
              htmlFor="commentaries-meta-abbr"
              className="text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('commentaries.meta.abbreviation')}
            </label>
            <button
              type="button"
              onClick={() =>
                onAbbreviationChange(suggestAbbreviationFromTitle(info.description ?? ''))
              }
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-primary)] hover:underline cursor-pointer"
            >
              <Wand2 className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('commentaries.meta.suggestAbbr')}</span>
            </button>
          </div>
          <input
            id="commentaries-meta-abbr"
            type="text"
            value={abbreviation}
            onChange={(e) => onAbbreviationChange(e.target.value)}
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base md:text-sm text-[var(--text-primary)]"
          />
          <p
            className={`text-xs ${abbrValid ? 'text-[var(--text-muted)]' : 'text-[var(--status-danger)]'}`}
          >
            {t('commentaries.meta.abbreviationHint', {
              fileName: `${abbreviation || 'notas'}.commentaries.zip`,
            })}
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="commentaries-meta-language"
            className="text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('commentaries.meta.language')}
          </label>
          <input
            id="commentaries-meta-language"
            type="text"
            value={info.language ?? ''}
            onChange={(e) => onInfoChange({ language: e.target.value })}
            placeholder="es"
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base md:text-sm text-[var(--text-primary)]"
          />
          <p className="text-xs text-[var(--text-muted)]">
            {t('commentaries.meta.languageHint')}
          </p>
        </div>
      </div>

      {/* Mode (Standard Commentaries vs Footnotes) & Versification profile */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-[var(--text-secondary)]">
            {t('commentaries.meta.modeLabel')}
          </span>
          <div
            role="radiogroup"
            aria-label={t('commentaries.meta.modeLabel')}
            className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-subtle)] p-1"
          >
            {(
              [
                { value: false, labelKey: 'commentaries.meta.modeStandard' },
                { value: true, labelKey: 'commentaries.meta.modeFootnotes' },
              ] as const
            ).map((opt) => {
              const active = footnotes === opt.value;
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() =>
                    onInfoChange({ is_footnotes: opt.value ? 'true' : 'false' })
                  }
                  className={[
                    'min-h-10 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer transition-[background-color,color,box-shadow] duration-[var(--duration-quick)]',
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-border)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  ].join(' ')}
                >
                  {t(opt.labelKey)}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            {footnotes
              ? t('commentaries.meta.modeFootnotesHint')
              : t('commentaries.meta.modeStandardHint')}
          </p>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-semibold text-[var(--text-secondary)]">
            {t('commentaries.meta.versificationLabel')}
          </span>
          <div
            role="radiogroup"
            aria-label={t('commentaries.meta.versificationLabel')}
            className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-subtle)] p-1"
          >
            {(['RVR60', 'KJV'] as const).map((prof) => {
              const active = profile === prof;
              return (
                <button
                  key={prof}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onProfileChange(prof)}
                  className={[
                    'min-h-10 rounded-lg px-3 py-1.5 font-mono text-xs font-semibold cursor-pointer transition-[background-color,color,box-shadow] duration-[var(--duration-quick)]',
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-border)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  ].join(' ')}
                >
                  {prof}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            {t('commentaries.meta.versificationHint')}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <label
            htmlFor="commentaries-meta-description"
            className="text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('commentaries.meta.description')}
          </label>
          <input
            id="commentaries-meta-description"
            type="text"
            value={info.description ?? ''}
            onChange={(e) => onInfoChange({ description: e.target.value })}
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base md:text-sm text-[var(--text-primary)]"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="commentaries-meta-origin"
            className="text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('common.meta.origin')}
          </label>
          <input
            id="commentaries-meta-origin"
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
            htmlFor="commentaries-meta-detailed"
            className="text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('common.meta.detailedInfo')}
          </label>
          <textarea
            id="commentaries-meta-detailed"
            rows={3}
            value={info.detailed_info ?? ''}
            onChange={(e) => onInfoChange({ detailed_info: e.target.value })}
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base md:text-sm text-[var(--text-primary)]"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="commentaries-meta-history"
              className="text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('common.meta.historyOfChanges')}
            </label>
            <Button
              variant="ghost"
              iconPosition="leading"
              onClick={handleAppendTodayHistory}
            >
              <CalendarPlus className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('common.meta.addToday')}</span>
            </Button>
          </div>
          <textarea
            id="commentaries-meta-history"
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
            htmlFor="commentaries-meta-html-style"
            className="text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('devotions.meta.htmlStyle')}
          </label>
          <textarea
            id="commentaries-meta-html-style"
            rows={3}
            value={info.html_style ?? ''}
            onChange={(e) => onInfoChange({ html_style: e.target.value })}
            placeholder="h3 { color: %COLOR_BLUE%; }"
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base md:text-xs text-[var(--text-primary)]"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="commentaries-meta-hyperlinks"
            className="text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('devotions.meta.hyperlinkLanguages')}
          </label>
          <input
            id="commentaries-meta-hyperlinks"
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
