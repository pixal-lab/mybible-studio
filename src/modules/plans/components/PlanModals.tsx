import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  CloudUpload,
  FileJson2,
  FileText,
  Loader2,
  Wand2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { compilePlanPackage } from '@/application/services/planPackageService';
import { dropboxClient } from '@/application/stores/useSessionStore';
import { useToastStore } from '@/application/stores/useToastStore';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import { PROTOCANONICAL_BOOKS } from '@/domain/mybible/bibleCatalog';
import {
  formatLocalDateYmd,
  generateBalancedPlan,
} from '@/domain/mybible/planCalculators';
import {
  parsePlanFromJson,
  parsePlanFromText,
  type PlanImportResult,
} from '@/domain/mybible/planImporter';
import {
  validatePlanDocument,
  type PlanDocument,
  type PlanReadingItem,
} from '@/domain/mybible/planSchema';
import {
  getRegistryParentFolder,
  getTodayIsoDate,
  joinDropboxPath,
} from '@/domain/mybible/registryHelpers';
import { ExtraModuleRegistrySchema } from '@/domain/mybible/registrySchema';
import type { VersificationProfile } from '@/domain/mybible/versification';
import type { CloudFileEntry } from '@/domain/ports/CloudStoragePort';
import { saveRegistrySnapshot } from '@/infrastructure/persistence/registrySnapshots';
import { useStorageErrorMessage } from '@/modules/registry-studio/hooks/useRegistryWorkspace';
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';
import { ModalDialog } from '@/ui/primitives/ModalDialog';

gsap.registerPlugin(useGSAP);

interface AutoBalanceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  versification: VersificationProfile;
  onApply: (items: PlanReadingItem[]) => void;
}

export function AutoBalanceModal({
  open,
  onOpenChange,
  versification,
  onApply,
}: AutoBalanceModalProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith('en') ? 'en' : 'es';

  const [startBook, setStartBook] = useState(10);
  const [endBook, setEndBook] = useState(730);
  const [totalDays, setTotalDays] = useState(365);
  const [startDate, setStartDate] = useState(() => formatLocalDateYmd(new Date()));
  const [skipSundays, setSkipSundays] = useState(false);
  const [eveningMode, setEveningMode] = useState<'morning_only' | 'morning_and_evening'>(
    'morning_only',
  );

  const previewItems = useMemo(
    () =>
      generateBalancedPlan({
        startBookNumber: startBook,
        endBookNumber: endBook,
        totalDays,
        startDate,
        restWeekdays: skipSundays ? [0] : [],
        eveningMode,
        profile: versification,
      }),
    [startBook, endBook, totalDays, startDate, skipSundays, eveningMode, versification],
  );

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('plans.autoBalance.title')}
      description={t('plans.autoBalance.description')}
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="ab-start-book"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('plans.autoBalance.startBook')}
            </label>
            <select
              id="ab-start-book"
              value={startBook}
              onChange={(e) => setStartBook(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
            >
              {PROTOCANONICAL_BOOKS.map((b) => (
                <option key={b.bookNumber} value={b.bookNumber}>
                  {lang === 'en' ? b.longNameEn : b.longNameEs}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ab-end-book"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('plans.autoBalance.endBook')}
            </label>
            <select
              id="ab-end-book"
              value={endBook}
              onChange={(e) => setEndBook(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
            >
              {PROTOCANONICAL_BOOKS.map((b) => (
                <option key={b.bookNumber} value={b.bookNumber}>
                  {lang === 'en' ? b.longNameEn : b.longNameEs}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="ab-days"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('plans.autoBalance.totalDays')}
            </label>
            <input
              id="ab-days"
              type="number"
              min={1}
              max={1500}
              value={totalDays}
              onChange={(e) => setTotalDays(Math.max(1, Math.trunc(Number(e.target.value) || 1)))}
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="ab-start-date"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('plans.calendar.startDate')}
            </label>
            <input
              id="ab-start-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-subtle)] p-3">
          <label className="inline-flex items-center gap-2 text-sm text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={skipSundays}
              onChange={(e) => setSkipSundays(e.target.checked)}
              className="size-4 rounded"
            />
            {t('plans.autoBalance.skipSundays')}
          </label>

          <select
            value={eveningMode}
            onChange={(e) =>
              setEveningMode(e.target.value as 'morning_only' | 'morning_and_evening')
            }
            aria-label={t('plans.columns.evening')}
            className="rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs"
          >
            <option value="morning_only">{t('plans.autoBalance.morningOnly')}</option>
            <option value="morning_and_evening">{t('plans.autoBalance.morningAndEvening')}</option>
          </select>
        </div>

        <p className="text-xs text-[var(--text-muted)]">
          {t('plans.autoBalance.previewSummary', { count: previewItems.length })}
        </p>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="primary"
            disabled={previewItems.length === 0}
            onClick={() => {
              onApply(previewItems);
              onOpenChange(false);
            }}
          >
            <Wand2 className="size-4" aria-hidden="true" />
            {t('plans.autoBalance.apply', { count: previewItems.length })}
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}

interface ImportPlanModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: (result: PlanImportResult, mode: 'replace' | 'append') => void;
}

export function ImportPlanModal({ open, onOpenChange, onApply }: ImportPlanModalProps) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<'text' | 'json'>('text');
  const [rawInput, setRawInput] = useState('');
  const [mode, setMode] = useState<'replace' | 'append'>('replace');

  const preview = useMemo<{
    result: PlanImportResult | null;
    error: string | null;
  }>(() => {
    if (!rawInput.trim()) return { result: null, error: null };
    try {
      const result =
        tab === 'text' ? parsePlanFromText(rawInput) : parsePlanFromJson(rawInput);
      return { result, error: null };
    } catch (err) {
      return {
        result: null,
        error: err instanceof Error ? err.message : 'Invalid input',
      };
    }
  }, [rawInput, tab]);

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('plans.import.title')}
      description={t('plans.import.description')}
    >
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('text')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors duration-[var(--duration-quick)] ${
              tab === 'text'
                ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            <FileText className="size-3.5" aria-hidden="true" />
            {t('plans.import.textTab')}
          </button>
          <button
            type="button"
            onClick={() => setTab('json')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors duration-[var(--duration-quick)] ${
              tab === 'json'
                ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            <FileJson2 className="size-3.5" aria-hidden="true" />
            {t('plans.import.jsonTab')}
          </button>
        </div>

        <textarea
          rows={7}
          value={rawInput}
          onChange={(e) => setRawInput(e.target.value)}
          placeholder={
            tab === 'text'
              ? 'Día 1: Gn 1-3; Mt 1\nDía 2: Gn 4-6; Mt 2'
              : '{ "abbreviation": "mi-plan", "items": [...] }'
          }
          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] p-3 font-mono text-xs text-[var(--text-primary)]"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-1.5">
              <input
                type="radio"
                name="import-mode"
                checked={mode === 'replace'}
                onChange={() => setMode('replace')}
              />
              {t('plans.import.modeReplace')}
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="radio"
                name="import-mode"
                checked={mode === 'append'}
                onChange={() => setMode('append')}
              />
              {t('plans.import.modeAppend')}
            </label>
          </div>

          {preview.error ? (
            <span className="text-[var(--status-danger)]">{preview.error}</span>
          ) : preview.result ? (
            <span className="text-[var(--text-secondary)]">
              {t('plans.import.parsedCount', { count: preview.result.items.length })}
              {preview.result.warnings.length > 0
                ? ` · ${preview.result.warnings.length} ${t('plans.import.warnings')}`
                : ''}
            </span>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="primary"
            disabled={!preview.result || preview.result.items.length === 0}
            onClick={() => {
              if (!preview.result) return;
              onApply(preview.result, mode);
              setRawInput('');
              onOpenChange(false);
            }}
          >
            {t('plans.import.apply', { count: preview.result?.items.length ?? 0 })}
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}

interface DropboxPlanPickerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  files: CloudFileEntry[];
  loading: boolean;
  onSelect: (entry: CloudFileEntry) => void;
}

export function DropboxPlanPickerModal({
  open,
  onOpenChange,
  files,
  loading,
  onSelect,
}: DropboxPlanPickerModalProps) {
  const { t } = useTranslation();
  const planFiles = useMemo(
    () =>
      files.filter(
        (f) =>
          f.name.toLowerCase().endsWith('.plan.zip') ||
          f.name.toLowerCase().endsWith('.plan.sqlite3'),
      ),
    [files],
  );

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('plans.dropboxPicker.title')}
      description={t('plans.dropboxPicker.description')}
    >
      {loading ? (
        <div className="flex items-center justify-center py-8 text-sm text-[var(--text-muted)]">
          <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
          {t('common.loading')}
        </div>
      ) : planFiles.length === 0 ? (
        <p className="py-6 text-center text-sm text-[var(--text-muted)]">
          {t('plans.dropboxPicker.empty')}
        </p>
      ) : (
        <ul className="max-h-72 space-y-1.5 overflow-y-auto">
          {planFiles.map((file) => (
            <li key={file.pathLower}>
              <button
                type="button"
                onClick={() => {
                  onSelect(file);
                  onOpenChange(false);
                }}
                className="flex w-full items-center justify-between rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-left text-sm hover:border-[var(--accent-primary)] hover:bg-[var(--bg-subtle)]"
              >
                <span className="flex items-center gap-2 truncate font-medium text-[var(--text-primary)]">
                  <Cloud className="size-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span className="truncate">{file.name}</span>
                </span>
                <span className="shrink-0 text-xs text-[var(--text-muted)] tabular-nums">
                  {((file.size ?? 0) / 1024).toFixed(1)} KB
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex justify-end">
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          {t('common.close')}
        </Button>
      </div>
    </ModalDialog>
  );
}

type PipelineStepId = 'validate' | 'sqlite' | 'zip' | 'upload' | 'registry';
type PipelineStepStatus = 'pending' | 'active' | 'done' | 'error';

interface PublishPlanPipelineModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doc: PlanDocument;
  versification: VersificationProfile;
}

const PIPELINE_STEPS: readonly PipelineStepId[] = [
  'validate',
  'sqlite',
  'zip',
  'upload',
  'registry',
];

export function PublishPlanPipelineModal({
  open,
  onOpenChange,
  doc,
  versification,
}: PublishPlanPipelineModalProps) {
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
  const [stepStates, setStepStates] = useState<Record<PipelineStepId, PipelineStepStatus>>({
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

  // GSAP Timeline with matchMedia for reduced-motion accessibility
  useGSAP(
    () => {
      if (!open || !pipelineRef.current) return;
      const mm = gsap.matchMedia();
      mm.add(
        {
          reduceMotion: '(prefers-reduced-motion: reduce)',
        },
        (context) => {
          const reduce = context.conditions?.reduceMotion ?? false;
          const rows = gsap.utils.toArray<HTMLElement>('.pipeline-step-row');
          if (rows.length === 0) return;

          const tl = gsap.timeline();
          tl.fromTo(
            rows,
            {
              autoAlpha: reduce ? 1 : 0,
              x: reduce ? 0 : -10,
            },
            {
              autoAlpha: 1,
              x: 0,
              duration: reduce ? 0.01 : 0.25,
              stagger: reduce ? 0 : 0.05,
              ease: 'power2.out',
              clearProps: 'transform',
            },
          );
        },
      );
      return () => mm.revert();
    },
    { scope: pipelineRef, dependencies: [open] },
  );

  const setStep = (id: PipelineStepId, status: PipelineStepStatus) => {
    setStepStates((prev) => ({ ...prev, [id]: status }));
  };

  const handlePublish = async () => {
    if (!activeRegistry) return;
    setRunning(true);
    setCompleted(false);
    setErrorMessage(null);

    try {
      // 1. Validate
      setStep('validate', 'active');
      const validation = validatePlanDocument(doc, versification);
      if (!validation.valid) {
        setStep('validate', 'error');
        throw new Error(t('plans.publish.validationFailed'));
      }
      setStep('validate', 'done');

      // 2 & 3. Compile SQLite & ZIP
      setStep('sqlite', 'active');
      const compiled = await compilePlanPackage(doc);
      setStep('sqlite', 'done');
      setStep('zip', 'done');

      // 4. Upload to Dropbox
      setStep('upload', 'active');
      const parentFolder = getRegistryParentFolder(activeRegistry.path);
      const targetPath = joinDropboxPath(parentFolder, compiled.zipFileName);
      await dropboxClient.uploadBinaryFile(targetPath, compiled.zipBytes, { mode: 'overwrite' });
      const downloadUrl = await dropboxClient.getOrCreateDirectLink(targetPath);
      setStep('upload', 'done');

      // 5. Update active registry with optimistic rev
      setStep('registry', 'active');
      const description =
        doc.info.description?.trim() || doc.info.description_es?.trim() || compiled.zipFileName;
      const newEntry = {
        download_url: downloadUrl,
        file_name: compiled.zipFileName,
        language_code: '',
        description,
        update_date: getTodayIsoDate(),
        update_info: updateInfo.trim(),
      };

      const existingIdx = activeRegistry.data.modules.findIndex(
        (m) => m.file_name.toLowerCase() === compiled.zipFileName.toLowerCase(),
      );
      const nextModules = [...activeRegistry.data.modules];
      if (existingIdx >= 0) {
        nextModules[existingIdx] = newEntry;
      } else {
        nextModules.push(newEntry);
      }

      const nextRegistryData = ExtraModuleRegistrySchema.parse({
        ...activeRegistry.data,
        modules: nextModules,
      });

      const serializedRegistry = JSON.stringify(nextRegistryData, null, 2);
      await saveRegistrySnapshot(activeRegistry.path, activeRegistry.rev, serializedRegistry);
      const saved = await dropboxClient.uploadTextFile(activeRegistry.path, serializedRegistry, {
        mode: 'update',
        rev: activeRegistry.rev,
      });

      setActiveRegistry({
        path: activeRegistry.path,
        rev: saved.rev,
        data: nextRegistryData,
        isDirty: false,
      });
      setStep('registry', 'done');
      setCompleted(true);

      pushToast({
        tone: 'success',
        title: t('plans.publish.successTitle'),
        description: compiled.zipFileName,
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
      title={t('plans.publish.title')}
      description={
        activeRegistry
          ? t('plans.publish.descriptionWithRegistry', {
              name: activeRegistry.data.file_name,
            })
          : t('plans.publish.noRegistry')
      }
    >
      <div ref={pipelineRef} className="space-y-4">
        <div>
          <label
            htmlFor="plan-publish-update-info"
            className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('plans.publish.updateInfoLabel')}
          </label>
          <input
            id="plan-publish-update-info"
            type="text"
            value={updateInfo}
            onChange={(e) => setUpdateInfo(e.target.value)}
            placeholder={t('plans.publish.updateInfoPlaceholder')}
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
          />
        </div>

        <ol className="space-y-2">
          {PIPELINE_STEPS.map((stepId, idx) => {
            const status = stepStates[stepId];
            return (
              <li
                key={stepId}
                className="pipeline-step-row flex items-center justify-between rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
              >
                <span className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
                  <span className="inline-flex size-5 items-center justify-center rounded-full bg-[var(--bg-subtle)] text-[11px] font-bold tabular-nums">
                    {idx + 1}
                  </span>
                  {t(`plans.publish.steps.${stepId}`)}
                </span>

                {status === 'active' ? (
                  <Loader2
                    className="size-4 animate-spin text-[var(--accent-primary)]"
                    aria-hidden="true"
                  />
                ) : status === 'done' ? (
                  <CheckCircle2
                    className="size-4 text-[var(--status-success)]"
                    aria-hidden="true"
                  />
                ) : status === 'error' ? (
                  <AlertCircle
                    className="size-4 text-[var(--status-danger)]"
                    aria-hidden="true"
                  />
                ) : (
                  <Badge tone="neutral">{t('common.status.pending')}</Badge>
                )}
              </li>
            );
          })}
        </ol>

        {errorMessage ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-[var(--status-danger)]">
            {errorMessage}
          </div>
        ) : null}

        {completed ? (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-medium text-[var(--status-success)]">
            {t('plans.publish.completedMessage')}
          </div>
        ) : null}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={running}>
            {t('common.close')}
          </Button>
          <Button
            variant="primary"
            onClick={handlePublish}
            disabled={!activeRegistry || running || completed}
          >
            {running ? (
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <CloudUpload className="size-4" aria-hidden="true" />
            )}
            {running ? t('plans.publish.running') : t('plans.publish.start')}
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}
