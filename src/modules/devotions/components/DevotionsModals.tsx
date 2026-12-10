import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  CloudUpload,
  FileJson2,
  FileText,
  Loader2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { compileDevotionsPackage } from '@/application/services/devotionsPackageService';
import {
  publishModuleToRegistry,
  type PublishPipelineStepId,
  type PublishPipelineStepStatus,
} from '@/application/services/modulePackageService';
import { dropboxClient } from '@/application/stores/useSessionStore';
import { useToastStore } from '@/application/stores/useToastStore';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import { PROTOCANONICAL_BOOKS } from '@/domain/mybible/bibleCatalog';
import {
  buildBibleHref,
  buildCommentaryHref,
  buildDictionaryHref,
  parseDevotionsFromJson,
  parseDevotionsFromStructuredText,
  validateDevotionsDocument,
  type DevotionsDocument,
  type DevotionsImportResult,
} from '@/domain/mybible/devotionsSchema';
import { BookCombobox } from '@/modules/plans/components/BookCombobox';
import { useStorageErrorMessage } from '@/modules/registry-studio/hooks/useRegistryWorkspace';
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';
import { ModalDialog } from '@/ui/primitives/ModalDialog';

interface BibleLinkModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInsert: (anchorHtml: string) => void;
}

type MyBibleLinkKind = 'bible' | 'dictionary' | 'commentary';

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
    const text = label.trim() || defaultLabel;
    onInsert(`<a href="${href}">${text}</a>`);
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
            {t('common.actions.cancel')}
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
            {t('common.actions.cancel')}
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

interface PublishDevotionsPipelineModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doc: DevotionsDocument;
}

const PIPELINE_STEPS: readonly PublishPipelineStepId[] = [
  'validate',
  'sqlite',
  'zip',
  'upload',
  'registry',
];

export function PublishDevotionsPipelineModal({
  open,
  onOpenChange,
  doc,
}: PublishDevotionsPipelineModalProps) {
  const { t } = useTranslation();
  const activeRegistry = useWorkspaceStore((s) => s.activeRegistry);
  const setActiveRegistry = useWorkspaceStore((s) => s.setActiveRegistry);
  const pushToast = useToastStore((s) => s.push);
  const formatError = useStorageErrorMessage();

  const pipelineRef = useRef<HTMLDivElement>(null);
  const [updateInfo, setUpdateInfo] = useState('');
  const [running, setRunning] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [stepStates, setStepStates] = useState<
    Record<PublishPipelineStepId, PublishPipelineStepStatus>
  >({
    validate: 'pending',
    sqlite: 'pending',
    zip: 'pending',
    upload: 'pending',
    registry: 'pending',
  });

  useEffect(() => {
    if (open) {
      setCompleted(false);
      setErrorMessage(null);
      setStepStates({
        validate: 'pending',
        sqlite: 'pending',
        zip: 'pending',
        upload: 'pending',
        registry: 'pending',
      });
    }
  }, [open]);

  useGSAP(
    () => {
      if (!open || !pipelineRef.current) return;
      const mm = gsap.matchMedia();
      mm.add({ reduceMotion: '(prefers-reduced-motion: reduce)' }, (context) => {
        const reduce = context.conditions?.reduceMotion ?? false;
        const rows = gsap.utils.toArray<HTMLElement>('.dev-pipeline-step-row');
        if (rows.length === 0) return;

        const tl = gsap.timeline();
        tl.fromTo(
          rows,
          { autoAlpha: reduce ? 1 : 0, x: reduce ? 0 : -10 },
          {
            autoAlpha: 1,
            x: 0,
            duration: reduce ? 0.01 : 0.25,
            stagger: reduce ? 0 : 0.05,
            ease: 'power2.out',
            clearProps: 'transform',
          },
        );
      });
      return () => mm.revert();
    },
    { scope: pipelineRef, dependencies: [open] },
  );

  const handlePublish = async () => {
    if (!activeRegistry) return;
    setRunning(true);
    setCompleted(false);
    setErrorMessage(null);

    try {
      const description =
        doc.info.description?.trim() || `${doc.abbreviation}.devotions.zip`;

      const result = await publishModuleToRegistry({
        moduleType: 'devotions',
        abbreviation: doc.abbreviation,
        description,
        languageCode: doc.info.language ?? 'es',
        updateInfo,
        activeRegistry,
        storage: dropboxClient,
        validate: () => {
          const validation = validateDevotionsDocument(doc);
          if (!validation.valid) {
            throw new Error(t('devotions.publish.validationFailed'));
          }
        },
        compileSqlite: async () => (await compileDevotionsPackage(doc)).sqliteBytes,
        onStepChange: (id, status) => {
          setStepStates((prev) => ({ ...prev, [id]: status }));
        },
      });

      setActiveRegistry({
        path: activeRegistry.path,
        rev: result.newRev,
        data: result.updatedRegistryData,
        isDirty: false,
      });
      setCompleted(true);
      pushToast({
        tone: 'success',
        title: t('devotions.publish.successTitle'),
        description: result.compiled.zipFileName,
      });
    } catch (err) {
      setErrorMessage(formatError(err));
    } finally {
      setRunning(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('devotions.publish.title')}
      description={t('devotions.publish.description', {
        registry: activeRegistry?.data.file_name ?? '',
      })}
      maxWidthClass="max-w-lg"
    >
      <div ref={pipelineRef} className="space-y-4">
        <div>
          <label
            htmlFor="devotions-publish-update-info"
            className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('plans.publish.updateInfoLabel')}
          </label>
          <input
            id="devotions-publish-update-info"
            type="text"
            value={updateInfo}
            onChange={(e) => setUpdateInfo(e.target.value)}
            placeholder={t('plans.publish.updateInfoPlaceholder')}
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
          />
        </div>

        <ol className="space-y-2">
          {PIPELINE_STEPS.map((stepId, index) => {
            const st = stepStates[stepId];
            return (
              <li
                key={stepId}
                className="dev-pipeline-step-row flex items-center justify-between rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              >
                <span className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                  <span className="inline-flex size-5 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[11px] font-bold tabular-nums">
                    {index + 1}
                  </span>
                  {t(`devotions.publish.steps.${stepId}`)}
                </span>
                {st === 'active' && (
                  <Loader2 className="size-4 animate-spin text-[var(--accent-primary)]" />
                )}
                {st === 'done' && (
                  <CheckCircle2 className="size-4 text-[var(--status-success)]" />
                )}
                {st === 'error' && (
                  <AlertCircle className="size-4 text-[var(--status-danger)]" />
                )}
                {st === 'pending' && <Badge tone="neutral">{t('plans.publish.pending')}</Badge>}
              </li>
            );
          })}
        </ol>

        {errorMessage && (
          <div className="rounded-xl border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 p-3 text-xs text-[var(--status-danger)]">
            {errorMessage}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" disabled={running} onClick={() => onOpenChange(false)}>
            {completed ? t('common.actions.close') : t('common.actions.cancel')}
          </Button>
          {!completed && (
            <Button
              variant="primary"
              disabled={running || !activeRegistry}
              iconPosition="leading"
              onClick={() => void handlePublish()}
            >
              {running ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <CloudUpload className="size-4" aria-hidden="true" />
              )}
              <span>{t('plans.publish.start')}</span>
            </Button>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
