import { History, Link2, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToastStore } from '@/application/stores/useToastStore';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import type { RegistrySnapshotRecord } from '@/infrastructure/persistence/indexedDbStore';
import { ExtraModuleRegistrySchema } from '@/domain/mybible/registrySchema';
import { SnapshotsModal } from '@/modules/registry-studio/components/RegistryModals';
import {
  useRegistryActions,
  useRegistrySnapshotsQuery,
  useStorageErrorMessage,
} from '@/modules/registry-studio/hooks/useRegistryWorkspace';
import { Button } from '@/ui/primitives/Button';
import { ModalDialog } from '@/ui/primitives/ModalDialog';

export function ListSettingsModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const pushToast = useToastStore((s) => s.push);
  const formatError = useStorageErrorMessage();

  const activeRegistry = useWorkspaceStore((s) => s.activeRegistry);
  const updateActiveRegistryData = useWorkspaceStore((s) => s.updateActiveRegistryData);
  const { generateSelfUrl, saveRegistryToDropbox } = useRegistryActions();
  const snapshotsQuery = useRegistrySnapshotsQuery(activeRegistry?.path ?? null);

  const [isGeneratingSelfUrl, setIsGeneratingSelfUrl] = useState(false);
  const [snapshotsModalOpen, setSnapshotsModalOpen] = useState(false);

  if (!activeRegistry) return null;

  const handleGenerateSelfUrl = async () => {
    setIsGeneratingSelfUrl(true);
    try {
      await generateSelfUrl();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(err),
      });
    } finally {
      setIsGeneratingSelfUrl(false);
    }
  };

  const handleRestoreSnapshot = (snap: RegistrySnapshotRecord) => {
    try {
      const parsed = ExtraModuleRegistrySchema.parse(JSON.parse(snap.content));
      updateActiveRegistryData(() => parsed);
      pushToast({ tone: 'info', title: t('registry.snapshotRestored') });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(err),
      });
    }
  };

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen && activeRegistry.isDirty) {
      void saveRegistryToDropbox({ silent: true }).catch(() => undefined);
    }
    onOpenChange(nextOpen);
  };

  return (
    <>
      <ModalDialog
        open={open}
        onOpenChange={handleClose}
        title={t('registry.advancedSectionTitle')}
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="list-settings-description"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              {t('registry.createDescLabel')}
            </label>
            <input
              id="list-settings-description"
              type="text"
              value={activeRegistry.data.description}
              onChange={(e) =>
                updateActiveRegistryData((prev) => ({
                  ...prev,
                  description: e.target.value,
                }))
              }
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base md:text-sm text-[var(--text-primary)]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="list-settings-url"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              {t('registry.selfUrlLabel')}
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="list-settings-url"
                type="url"
                value={activeRegistry.data.url}
                onChange={(e) =>
                  updateActiveRegistryData((prev) => ({ ...prev, url: e.target.value }))
                }
                placeholder="https://dl.dropbox.com/..."
                className="min-w-0 flex-1 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-mono text-base md:text-sm text-[var(--text-primary)]"
              />
              <Button
                variant="secondary"
                iconPosition="leading"
                disabled={isGeneratingSelfUrl}
                onClick={() => void handleGenerateSelfUrl()}
                className="shrink-0"
              >
                {isGeneratingSelfUrl ? (
                  <Loader2 className="size-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Link2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                )}
                <span>{t('registry.generateSelfUrl')}</span>
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-structural)] pt-3">
            <span className="font-mono text-xs text-[var(--text-muted)]">
              rev: {activeRegistry.rev}
            </span>

            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                iconPosition="leading"
                onClick={() => setSnapshotsModalOpen(true)}
              >
                <History className="size-4" strokeWidth={1.75} aria-hidden="true" />
                <span className="tabular-nums">
                  {t('registry.snapshotsBtn', {
                    count: snapshotsQuery.data?.length ?? 0,
                  })}
                </span>
              </Button>

              <Button variant="primary" onClick={() => handleClose(false)}>
                {t('common.close')}
              </Button>
            </div>
          </div>
        </div>
      </ModalDialog>

      <SnapshotsModal
        open={snapshotsModalOpen}
        onOpenChange={setSnapshotsModalOpen}
        snapshots={snapshotsQuery.data ?? []}
        onRestore={handleRestoreSnapshot}
      />
    </>
  );
}
