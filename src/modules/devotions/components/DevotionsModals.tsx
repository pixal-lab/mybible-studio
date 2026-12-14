import { BookOpen, FileJson2, FileText } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PROTOCANONICAL_BOOKS } from '@/domain/mybible/bibleCatalog';
import {
  buildBibleHref,
  buildCommentaryHref,
  buildDictionaryHref,
  parseDevotionsFromJson,
  parseDevotionsFromStructuredText,
  type DevotionsImportResult,
} from '@/domain/mybible/devotionsSchema';
import { BookCombobox } from '@/modules/plans/components/BookCombobox';
import { Button } from '@/ui/primitives/Button';
import { ModalDialog } from '@/ui/primitives/ModalDialog';

interface BibleLinkModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInsert: (anchorHtml: string) => void;
}

type MyBibleLinkKind = 'bible' | 'dictionary' | 'commentary';

function escapeHtmlText(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function BibleLinkModal({ open, onOpenChange, onInsert }: BibleLinkModalProps) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language.startsWith('en') ? 'en' : 'es';
  const [linkKind, setLinkKind] = useState<MyBibleLinkKind>('bible');
  const [bookNumber, setBookNumber] = useState(10);
  const [chapter, setChapter] = useState(1);
  const [startVerse, setStartVerse] = useState<string>('1');
  const [endVerse, setEndVerse] = useState<string>('');
  const [topic, setTopic] = useState('');
  const [label, setLabel] = useState('');

  useEffect(() => {
    if (open) {
      setLabel('');
      setTopic('');
    }
  }, [open]);

  const book = useMemo(
    () => PROTOCANONICAL_BOOKS.find((b) => b.bookNumber === bookNumber),
    [bookNumber],
  );

  const defaultLabel = useMemo(() => {
    if (linkKind === 'dictionary') {
      return topic.trim() || 'H1254';
    }
    const bookName = book
      ? locale === 'en'
        ? book.shortNameEn
        : book.shortNameEs
      : String(bookNumber);
    const sv = Number(startVerse);
    const ev = Number(endVerse);
    if (linkKind === 'commentary') {
      return `${bookName} ${chapter}:${sv > 0 ? sv : 1}`;
    }
    if (sv > 0) {
      return ev > sv ? `${bookName} ${chapter}:${sv}-${ev}` : `${bookName} ${chapter}:${sv}`;
    }
    return `${bookName} ${chapter}`;
  }, [book, bookNumber, chapter, endVerse, linkKind, locale, startVerse, topic]);

  const handleConfirm = () => {
    let href: string;
    if (linkKind === 'dictionary') {
      const cleanTopic = topic.trim() || 'H1254';
      href = buildDictionaryHref(cleanTopic);
    } else if (linkKind === 'commentary') {
      const sv = startVerse.trim() ? Number(startVerse) : 1;
      href = buildCommentaryHref(bookNumber, Math.max(1, chapter), sv);
    } else {
      const sv = startVerse.trim() ? Number(startVerse) : null;
      const ev = endVerse.trim() ? Number(endVerse) : null;
      href = buildBibleHref(bookNumber, Math.max(1, chapter), sv, ev);
    }
    const text = escapeHtmlText(label.trim() || defaultLabel);
    onInsert(`<a href="${escapeHtmlText(href)}">${text}</a>`);
    onOpenChange(false);
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('devotions.bibleLinkModal.title')}
      description={t('devotions.bibleLinkModal.description')}
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div
          role="radiogroup"
          aria-label={t('devotions.bibleLinkModal.linkTypeLabel')}
          className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-subtle)] p-1"
        >
          {(
            [
              { id: 'bible', labelKey: 'devotions.bibleLinkModal.typeBible' },
              { id: 'dictionary', labelKey: 'devotions.bibleLinkModal.typeDictionary' },
              { id: 'commentary', labelKey: 'devotions.bibleLinkModal.typeCommentary' },
            ] as const
          ).map(({ id, labelKey }) => {
            const active = linkKind === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setLinkKind(id)}
                className={[
                  'min-h-9 rounded-lg px-2 py-1.5 text-xs font-medium cursor-pointer transition-colors',
                  active
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-border)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                ].join(' ')}
              >
                {t(labelKey)}
              </button>
            );
          })}
        </div>

        {linkKind === 'dictionary' ? (
          <div className="space-y-1.5">
            <label
              htmlFor="devotions-link-topic"
              className="block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('devotions.bibleLinkModal.topicLabel')}
            </label>
            <input
              id="devotions-link-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="H1254"
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base md:text-sm"
            />
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                {t('plans.columns.book')}
              </label>
              <BookCombobox
                value={bookNumber}
                lang={locale}
                usePortal={false}
                onChange={(nextBook) => setBookNumber(nextBook)}
                ariaLabel={t('plans.columns.book')}
              />
            </div>

            <div className={linkKind === 'bible' ? 'grid grid-cols-3 gap-3' : 'grid grid-cols-2 gap-3'}>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  {t('devotions.bibleLinkModal.chapter')}
                </label>
                <input
                  type="number"
                  min={1}
                  value={chapter}
                  onChange={(e) => setChapter(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base md:text-sm tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                  {t('devotions.bibleLinkModal.verseStart')}
                </label>
                <input
                  type="number"
                  min={1}
                  value={startVerse}
                  onChange={(e) => setStartVerse(e.target.value)}
                  placeholder="1"
                  className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base md:text-sm tabular-nums"
                />
              </div>
              {linkKind === 'bible' && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                    {t('devotions.bibleLinkModal.verseEnd')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={endVerse}
                    onChange={(e) => setEndVerse(e.target.value)}
                    placeholder=""
                    className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base md:text-sm tabular-nums"
                  />
                </div>
              )}
            </div>
          </>
        )}

        <div className="space-y-1">
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            {t('devotions.bibleLinkModal.linkText')}
          </label>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={defaultLabel}
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base md:text-sm"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" iconPosition="leading" onClick={handleConfirm}>
            <BookOpen className="size-4" aria-hidden="true" />
            <span>{t('devotions.bibleLinkModal.insert')}</span>
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}

interface DevotionsImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: (result: DevotionsImportResult) => void;
}

export function DevotionsImportModal({
  open,
  onOpenChange,
  onApply,
}: DevotionsImportModalProps) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'text' | 'json'>('text');
  const [rawInput, setRawInput] = useState('');

  const preview = useMemo<DevotionsImportResult | null>(() => {
    if (!rawInput.trim()) return null;
    try {
      if (mode === 'json') {
        return parseDevotionsFromJson(rawInput);
      }
      return { entries: parseDevotionsFromStructuredText(rawInput) };
    } catch {
      return null;
    }
  }, [mode, rawInput]);

  const handleConfirm = () => {
    if (!preview || preview.entries.length === 0) return;
    onApply(preview);
    setRawInput('');
    onOpenChange(false);
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('devotions.importModal.title')}
      description={t('devotions.importModal.description')}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex gap-2">
          <Button
            variant={mode === 'text' ? 'primary' : 'secondary'}
            iconPosition="leading"
            onClick={() => setMode('text')}
          >
            <FileText className="size-4" aria-hidden="true" />
            <span>{t('devotions.importModal.modeText')}</span>
          </Button>
          <Button
            variant={mode === 'json' ? 'primary' : 'secondary'}
            iconPosition="leading"
            onClick={() => setMode('json')}
          >
            <FileJson2 className="size-4" aria-hidden="true" />
            <span>{t('devotions.importModal.modeJson')}</span>
          </Button>
        </div>

        <textarea
          rows={8}
          value={rawInput}
          onChange={(e) => setRawInput(e.target.value)}
          placeholder={
            mode === 'text'
              ? t('devotions.importModal.textPlaceholder')
              : '{"entries":[{"day":1,"devotion":"<p>...</p>"}]}'
          }
          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base md:text-xs text-[var(--text-primary)]"
        />

        <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <span>
            {preview
              ? t('devotions.importModal.previewCount', { count: preview.entries.length })
              : t('devotions.importModal.emptyPreview')}
          </span>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="primary"
            disabled={!preview || preview.entries.length === 0}
            onClick={handleConfirm}
          >
            {t('devotions.importModal.apply', { count: preview?.entries.length ?? 0 })}
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}
