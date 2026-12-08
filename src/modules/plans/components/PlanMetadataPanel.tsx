import { CalendarPlus, Info, ShieldAlert, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  formatLocalDateYmd,
  suggestAbbreviationFromTitle,
} from '@/domain/mybible/planCalculators';
import {
  isValidPlanAbbreviation,
  type PlanDocument,
} from '@/domain/mybible/planSchema';
import type { VersificationProfile } from '@/domain/mybible/versification';
import { Badge } from '@/ui/primitives/Badge';

interface PlanMetadataPanelProps {
  doc: PlanDocument;
  versification: VersificationProfile;
  onChangeAbbreviation: (abbr: string) => void;
  onChangeInfoKey: (key: string, value: string) => void;
  onChangeVersification: (profile: VersificationProfile) => void;
}

const KNOWN_INFO_KEYS = new Set([
  'description',
  'description_es',
  'description_en',
  'detailed_info',
  'origin',
  'history_of_changes',
  'russian_numbering',
]);

export function PlanMetadataPanel({
  doc,
  versification,
  onChangeAbbreviation,
  onChangeInfoKey,
  onChangeVersification,
}: PlanMetadataPanelProps) {
  const { t } = useTranslation();
  const abbrValid = isValidPlanAbbreviation(doc.abbreviation);
  const extraKeys = Object.entries(doc.info).filter(([key]) => !KNOWN_INFO_KEYS.has(key));

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="plan-abbr"
                className="text-xs font-semibold text-[var(--text-secondary)]"
              >
                {t('plans.meta.abbreviation')}
              </label>
              {(doc.info.description ?? '').trim() ? (
                <button
                  type="button"
                  onClick={() => {
                    const suggested = suggestAbbreviationFromTitle(doc.info.description ?? '');
                    if (suggested) onChangeAbbreviation(suggested);
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-subtle)] transition-colors duration-[var(--duration-quick)]"
                >
                  <Sparkles className="size-3" aria-hidden="true" />
                  {t('plans.meta.suggestAbbr')}
                </button>
              ) : null}
            </div>
            <input
              id="plan-abbr"
              type="text"
              value={doc.abbreviation}
              onChange={(e) => onChangeAbbreviation(e.target.value)}
              placeholder={t('plans.meta.abbreviationPlaceholder')}
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm text-[var(--text-primary)]"
            />
            <div className="mt-1.5 flex items-center gap-2 text-xs">
              {abbrValid ? (
                <span className="text-[var(--text-muted)]">
                  {t('plans.meta.packagePreview')}:{' '}
                  <code className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[var(--text-primary)]">
                    {doc.abbreviation.trim()}.plan.zip
                  </code>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[var(--status-danger)]">
                  <ShieldAlert className="size-3.5" aria-hidden="true" />
                  {t('plans.validation.invalidAbbreviation')}
                </span>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="plan-versification"
              className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('plans.meta.versification')}
            </label>
            <select
              id="plan-versification"
              value={versification}
              onChange={(e) => {
                const next = e.target.value as VersificationProfile;
                onChangeVersification(next);
                onChangeInfoKey('russian_numbering', next === 'RUSSIAN' ? 'true' : 'false');
              }}
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm text-[var(--text-primary)]"
            >
              <option value="RVR60">RVR60 (Español / Estándar)</option>
              <option value="KJV">KJV (English Standard)</option>
              <option value="RUSSIAN">Russian (Synodal / russian_numbering)</option>
            </select>
            <p className="mt-1.5 text-xs text-[var(--text-muted)]">
              {t('plans.meta.versificationHint')}
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label
              htmlFor="plan-desc"
              className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('plans.meta.description')}
            </label>
            <input
              id="plan-desc"
              type="text"
              value={doc.info.description ?? ''}
              onChange={(e) => onChangeInfoKey('description', e.target.value)}
              placeholder={t('plans.meta.descriptionPlaceholder')}
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="plan-desc-es"
              className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('plans.meta.descriptionEs')}
            </label>
            <input
              id="plan-desc-es"
              type="text"
              value={doc.info.description_es ?? ''}
              onChange={(e) => onChangeInfoKey('description_es', e.target.value)}
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="plan-desc-en"
              className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('plans.meta.descriptionEn')}
            </label>
            <input
              id="plan-desc-en"
              type="text"
              value={doc.info.description_en ?? ''}
              onChange={(e) => onChangeInfoKey('description_en', e.target.value)}
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm text-[var(--text-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="plan-origin"
              className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('plans.meta.origin')}
            </label>
            <input
              id="plan-origin"
              type="text"
              value={doc.info.origin ?? ''}
              onChange={(e) => onChangeInfoKey('origin', e.target.value)}
              placeholder="MyBible Studio"
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm text-[var(--text-primary)]"
            />
          </div>

          <div className="flex items-center gap-3 pt-5">
            <input
              id="plan-russian-numbering"
              type="checkbox"
              checked={doc.info.russian_numbering === 'true'}
              onChange={(e) => {
                const checked = e.target.checked;
                onChangeInfoKey('russian_numbering', checked ? 'true' : 'false');
                onChangeVersification(checked ? 'RUSSIAN' : 'RVR60');
              }}
              className="size-4 rounded border-[var(--border-structural)]"
            />
            <label
              htmlFor="plan-russian-numbering"
              className="text-sm font-medium text-[var(--text-primary)]"
            >
              {t('plans.meta.russianNumbering')}
            </label>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="plan-detailed-info"
              className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('plans.meta.detailedInfo')}
            </label>
            <textarea
              id="plan-detailed-info"
              rows={3}
              value={doc.info.detailed_info ?? ''}
              onChange={(e) => onChangeInfoKey('detailed_info', e.target.value)}
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm text-[var(--text-primary)]"
            />
          </div>

          <div className="sm:col-span-2">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="plan-history"
                className="text-xs font-semibold text-[var(--text-secondary)]"
              >
                {t('plans.meta.historyOfChanges')}
              </label>
              <button
                type="button"
                onClick={() => {
                  const prefix = `(${formatLocalDateYmd(new Date())}) `;
                  const current = doc.info.history_of_changes ?? '';
                  const next = current.trim() ? `${prefix}\n${current}` : prefix;
                  onChangeInfoKey('history_of_changes', next);
                }}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-subtle)] transition-colors duration-[var(--duration-quick)]"
              >
                <CalendarPlus className="size-3" aria-hidden="true" />
                {t('plans.meta.addTodayEntry')}
              </button>
            </div>
            <textarea
              id="plan-history"
              rows={2}
              value={doc.info.history_of_changes ?? ''}
              onChange={(e) => onChangeInfoKey('history_of_changes', e.target.value)}
              placeholder="(2026-12-06) ..."
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm text-[var(--text-primary)]"
            />
          </div>
        </div>
      </div>

      {extraKeys.length > 0 ? (
        <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-secondary)]">
            <Info className="size-4 text-[var(--status-info)]" aria-hidden="true" />
            <span>{t('plans.meta.preservedKeysTitle', { count: extraKeys.length })}</span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {extraKeys.map(([key, value]) => (
              <Badge key={key} tone="neutral">
                <span className="font-mono">{key}</span>: {value.slice(0, 32)}
                {value.length > 32 ? '…' : ''}
              </Badge>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
