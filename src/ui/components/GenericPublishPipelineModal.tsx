import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { AlertCircle, CheckCircle2, CloudUpload, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  PublishPipelineStepId,
  PublishPipelineStepStatus,
} from '@/application/services/modulePackageService';
import { useToastStore } from '@/application/stores/useToastStore';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import type { ExtraModuleRegistry } from '@/domain/mybible/registrySchema';
import { useStorageErrorMessage } from '@/modules/registry-studio/hooks/useRegistryWorkspace';
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';
import { ModalDialog } from '@/ui/primitives/ModalDialog';

gsap.registerPlugin(useGSAP);

export interface GenericPublishPipelineModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  successTitle: string;
  steps?: readonly PublishPipelineStepId[];
  onPublish: (input: {
    updateInfo: string;
    activeRegistry: {
      path: string;
      rev: string;
      data: ExtraModuleRegistry;
    };
    onStepChange: (step: PublishPipelineStepId, status: PublishPipelineStepStatus) => void;
  }) => Promise<{
    zipFileName: string;
    updatedRegistryData: ExtraModuleRegistry;
    newRev: string;
  }>;
}

const DEFAULT_STEPS: readonly PublishPipelineStepId[] = [
  'validate',
  'sqlite',
  'zip',
  'upload',
  'registry',
];

const INITIAL_STEP_STATES: Record<PublishPipelineStepId, PublishPipelineStepStatus> = {
  validate: 'pending',
  sqlite: 'pending',
  zip: 'pending',
  upload: 'pending',
  registry: 'pending',
};

export function GenericPublishPipelineModal({
  open,
  onOpenChange,
  title,
  description,
  successTitle,
  steps = DEFAULT_STEPS,
  onPublish,
}: GenericPublishPipelineModalProps) {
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
  const [stepStates, setStepStates] =
    useState<Record<PublishPipelineStepId, PublishPipelineStepStatus>>(INITIAL_STEP_STATES);

  useEffect(() => {
    if (open) {
      setCompleted(false);
      setErrorMessage(null);
      setStepStates(INITIAL_STEP_STATES);
    }
  }, [open]);

  useGSAP(
    () => {
      if (!open || !pipelineRef.current) return;
      const mm = gsap.matchMedia();
      mm.add({ reduceMotion: '(prefers-reduced-motion: reduce)' }, (context) => {
        const reduce = context.conditions?.reduceMotion ?? false;
        const rows = gsap.utils.toArray<HTMLElement>('.generic-pipeline-step-row');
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
      const result = await onPublish({
        updateInfo,
        activeRegistry,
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
        title: successTitle,
        description: result.zipFileName,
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
      title={title}
      description={description}
      maxWidthClass="max-w-lg"
    >
      <div ref={pipelineRef} className="space-y-4">
        <div>
          <label
            htmlFor="generic-publish-update-info"
            className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('plans.publish.updateInfoLabel')}
          </label>
          <input
            id="generic-publish-update-info"
            type="text"
            value={updateInfo}
            onChange={(e) => setUpdateInfo(e.target.value)}
            placeholder={t('plans.publish.updateInfoPlaceholder')}
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
          />
        </div>

        <ol className="space-y-2">
          {steps.map((stepId, index) => {
            const st = stepStates[stepId];
            return (
              <li
                key={stepId}
                className="generic-pipeline-step-row flex items-center justify-between rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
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
