import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSessionStore } from '@/application/stores/useSessionStore';
import { useToastStore } from '@/application/stores/useToastStore';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import { ListSettingsModal } from '@/modules/registry-studio/components/ListSettingsModal';
import {
  CreateRegistryModal,
  RegistrySwitcherModal,
  UnsavedSwitchModal,
} from '@/modules/registry-studio/components/RegistryModals';
import { ShareRegistryModal } from '@/modules/registry-studio/components/ShareRegistryModal';
import {
  useDropboxFilesQuery,
  useRegistryActions,
} from '@/modules/registry-studio/hooks/useRegistryWorkspace';

/**
 * Mounts global modals for switching, creating, or closing the active registry
 * from anywhere in the StudioShell (Top Bar, Sidemenu, HomePage, or RegistryStudioPage).
 */
export function ActiveRegistryController() {
  const { t } = useTranslation();
  const isConnected = useSessionStore((s) => Boolean(s.tokens?.accessToken));
  const pushToast = useToastStore((s) => s.push);

  const activeRegistry = useWorkspaceStore((s) => s.activeRegistry);
  const closeActiveRegistry = useWorkspaceStore((s) => s.closeActiveRegistry);
  const registrySwitcherOpen = useWorkspaceStore((s) => s.registrySwitcherOpen);
  const setRegistrySwitcherOpen = useWorkspaceStore((s) => s.setRegistrySwitcherOpen);
  const createRegistryOpen = useWorkspaceStore((s) => s.createRegistryOpen);
  const setCreateRegistryOpen = useWorkspaceStore((s) => s.setCreateRegistryOpen);
  const listSettingsOpen = useWorkspaceStore((s) => s.listSettingsOpen);
  const setListSettingsOpen = useWorkspaceStore((s) => s.setListSettingsOpen);
  const shareRegistryOpen = useWorkspaceStore((s) => s.shareRegistryOpen);
  const setShareRegistryOpen = useWorkspaceStore((s) => s.setShareRegistryOpen);

  const filesQuery = useDropboxFilesQuery();
  const {
    formatError,
    loadRegistryFromDropbox,
    saveRegistryToDropbox,
    createRegistryInDropbox,
  } = useRegistryActions();

  const [isCreating, setIsCreating] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    { type: 'switch'; path: string } | { type: 'close' } | null
  >(null);

  const registryFiles = useMemo(
    () =>
      (filesQuery.data ?? [])
        .filter((f) => f.tag === 'file' && f.name.toLowerCase().endsWith('.registry.json'))
        .sort((a, b) => a.pathDisplay.localeCompare(b.pathDisplay)),
    [filesQuery.data],
  );

  if (!isConnected) {
    return null;
  }

  const performSelectRegistry = async (path: string) => {
    try {
      await loadRegistryFromDropbox(path);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(err),
      });
    }
  };

  const requestSelectRegistry = async (path: string) => {
    if (activeRegistry && path === activeRegistry.path) return;
    if (activeRegistry?.isDirty) {
      try {
        const outcome = await saveRegistryToDropbox({ silent: true });
        if (outcome.status !== 'saved') {
          setPendingAction({ type: 'switch', path });
          return;
        }
      } catch {
        setPendingAction({ type: 'switch', path });
        return;
      }
    }
    void performSelectRegistry(path);
  };

  const requestCloseRegistry = async () => {
    if (!activeRegistry) return;
    if (activeRegistry.isDirty) {
      try {
        const outcome = await saveRegistryToDropbox({ silent: true });
        if (outcome.status !== 'saved') {
          setPendingAction({ type: 'close' });
          return;
        }
      } catch {
        setPendingAction({ type: 'close' });
        return;
      }
    }
    closeActiveRegistry();
    pushToast({ tone: 'info', title: t('app.workspace.closedListToast') });
  };

  const handleCreateRegistry = async (params: {
    folder: string;
    fileName: string;
    description: string;
  }) => {
    setIsCreating(true);
    try {
      await createRegistryInDropbox(params);
      setCreateRegistryOpen(false);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(err),
      });
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <>
      <RegistrySwitcherModal
        open={registrySwitcherOpen}
        onOpenChange={setRegistrySwitcherOpen}
        registries={registryFiles}
        activePath={activeRegistry?.path ?? null}
        onSelect={(path) => void requestSelectRegistry(path)}
        onCreateNew={() => setCreateRegistryOpen(true)}
        onCloseActive={() => void requestCloseRegistry()}
      />

      <CreateRegistryModal
        open={createRegistryOpen}
        onOpenChange={setCreateRegistryOpen}
        isSubmitting={isCreating}
        onSubmit={handleCreateRegistry}
      />

      <ListSettingsModal
        open={listSettingsOpen}
        onOpenChange={setListSettingsOpen}
      />

      <ShareRegistryModal
        open={shareRegistryOpen}
        onOpenChange={setShareRegistryOpen}
      />

      <UnsavedSwitchModal
        open={Boolean(pendingAction)}
        registryName={
          activeRegistry?.data.description || activeRegistry?.data.file_name || ''
        }
        onCancel={() => setPendingAction(null)}
        onDiscardAndSwitch={() => {
          const action = pendingAction;
          setPendingAction(null);
          if (!action) return;
          if (action.type === 'close') {
            closeActiveRegistry();
            pushToast({ tone: 'info', title: t('app.workspace.closedListToast') });
          } else {
            void performSelectRegistry(action.path);
          }
        }}
      />
    </>
  );
}
