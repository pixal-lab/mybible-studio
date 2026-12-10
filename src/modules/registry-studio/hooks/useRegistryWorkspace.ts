import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { dropboxClient, useSessionStore } from '@/application/stores/useSessionStore';
import { useToastStore } from '@/application/stores/useToastStore';
import {
  getLastRegistryPath,
  useWorkspaceStore,
} from '@/application/stores/useWorkspaceStore';
import {
  joinDropboxPath,
  normalizeRegistryEntry,
  normalizeRegistryFileName,
} from '@/domain/mybible/registryHelpers';
import {
  ExtraModuleRegistrySchema,
  type ExtraModuleRegistry,
} from '@/domain/mybible/registrySchema';
import { StorageError, type CloudFileEntry } from '@/domain/ports/CloudStoragePort';
import { toDirectDownloadUrl } from '@/infrastructure/dropbox/dropboxUrlUtils';
import {
  listRegistrySnapshots,
  saveRegistrySnapshot,
} from '@/infrastructure/persistence/registrySnapshots';

export function useStorageErrorMessage() {
  const { t } = useTranslation();
  return useCallback(
    (error: unknown): string => {
      if (error instanceof StorageError) {
        return t(`dropbox.errors.${error.code}`, { defaultValue: error.message });
      }
      return error instanceof Error ? error.message : String(error);
    },
    [t],
  );
}

export function useDropboxFilesQuery() {
  const isConnected = useSessionStore((s) => Boolean(s.tokens?.accessToken));

  return useQuery({
    queryKey: ['dropbox', 'files', 'all'],
    enabled: isConnected,
    queryFn: () => dropboxClient.listFolderAll('', true),
    staleTime: 30_000,
  });
}

export function useRegistrySnapshotsQuery(registryPath: string | null) {
  return useQuery({
    queryKey: ['registry', 'snapshots', registryPath],
    enabled: Boolean(registryPath),
    queryFn: () => listRegistrySnapshots(registryPath!),
  });
}

export type SaveRegistryOutcome =
  | { status: 'saved'; rev: string }
  | { status: 'conflict'; remoteRev: string; remoteData: ExtraModuleRegistry }
  | { status: 'invalid' };

let activeSavePromise: Promise<SaveRegistryOutcome> | null = null;

export function useRegistryActions() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const formatError = useStorageErrorMessage();

  const setActiveRegistry = useWorkspaceStore((s) => s.setActiveRegistry);
  const markRegistrySaved = useWorkspaceStore((s) => s.markRegistrySaved);
  const updateActiveRegistryData = useWorkspaceStore((s) => s.updateActiveRegistryData);

  const loadRegistryFromDropbox = useCallback(
    async (path: string) => {
      const downloaded = await dropboxClient.downloadTextFile(path);
      const rawJson = JSON.parse(downloaded.content) as unknown;
      const parsed = ExtraModuleRegistrySchema.parse(rawJson);
      setActiveRegistry({
        path: downloaded.pathDisplay,
        rev: downloaded.rev,
        data: parsed,
        isDirty: false,
      });
      await queryClient.invalidateQueries({
        queryKey: ['registry', 'snapshots', downloaded.pathDisplay],
      });
      return parsed;
    },
    [queryClient, setActiveRegistry],
  );

  const saveRegistryToDropbox = useCallback(
    async (options?: {
      overrideRev?: string;
      silent?: boolean;
    }): Promise<SaveRegistryOutcome> => {
      if (activeSavePromise) {
        await activeSavePromise.catch(() => undefined);
      }

      const runSave = async (): Promise<SaveRegistryOutcome> => {
        const current = useWorkspaceStore.getState().activeRegistry;
        if (!current) {
          throw new Error('No active registry');
        }

        const versionAtStart = current.editVersion;
        const parsed = ExtraModuleRegistrySchema.safeParse(current.data);
        if (!parsed.success) {
          if (options?.silent) {
            return { status: 'invalid' };
          }
          throw parsed.error;
        }

        const validated = parsed.data;
        const serialized = JSON.stringify(validated, null, 2);

        try {
          const snap = await saveRegistrySnapshot(
            current.path,
            current.rev,
            serialized,
            options?.silent ? 15_000 : 0,
          );
          if (snap) {
            await queryClient.invalidateQueries({
              queryKey: ['registry', 'snapshots', current.path],
            });
          }
        } catch {
          // Local snapshot persistence is best-effort; never block Dropbox saves
        }

        try {
          const result = await dropboxClient.uploadTextFile(current.path, serialized, {
            mode: 'update',
            rev: options?.overrideRev ?? current.rev,
          });
          markRegistrySaved(result.rev, versionAtStart);
          if (!options?.silent) {
            pushToast({
              tone: 'success',
              title: t('registry.savedToast', { rev: result.rev.slice(0, 8) }),
            });
          }
          return { status: 'saved', rev: result.rev };
        } catch (error) {
          if (error instanceof StorageError && error.code === 'CONFLICT_REV') {
            const remoteFile = await dropboxClient.downloadTextFile(current.path);
            const remoteData = ExtraModuleRegistrySchema.parse(JSON.parse(remoteFile.content));
            return {
              status: 'conflict',
              remoteRev: remoteFile.rev,
              remoteData,
            };
          }
          throw error;
        }
      };

      const promise = runSave().finally(() => {
        if (activeSavePromise === promise) {
          activeSavePromise = null;
        }
      });
      activeSavePromise = promise;
      return promise;
    },
    [markRegistrySaved, pushToast, queryClient, t],
  );

  const createRegistryInDropbox = useCallback(
    async (params: { folder: string; fileName: string; description: string }) => {
      const cleanName = normalizeRegistryFileName(params.fileName);
      if (!cleanName) {
        throw new Error('Registry file name is required');
      }
      const targetPath = joinDropboxPath(params.folder, cleanName);

      const initialDoc: ExtraModuleRegistry = {
        url: '',
        file_name: cleanName,
        description: params.description.trim(),
        modules: [],
      };

      const created = await dropboxClient.uploadTextFile(
        targetPath,
        JSON.stringify(initialDoc, null, 2),
        { mode: 'add' },
      );

      let finalDoc = initialDoc;
      let finalRev = created.rev;
      try {
        const directUrl = await dropboxClient.getOrCreateDirectLink(created.pathDisplay);
        finalDoc = { ...initialDoc, url: directUrl };
        const updated = await dropboxClient.uploadTextFile(
          created.pathDisplay,
          JSON.stringify(finalDoc, null, 2),
          { mode: 'update', rev: created.rev },
        );
        finalRev = updated.rev;
      } catch {
        // Non-fatal: user can generate self URL later
      }

      setActiveRegistry({
        path: created.pathDisplay,
        rev: finalRev,
        data: finalDoc,
        isDirty: false,
      });

      await queryClient.invalidateQueries({ queryKey: ['dropbox', 'files', 'all'] });
      return created.pathDisplay;
    },
    [queryClient, setActiveRegistry],
  );

  const generateSelfUrl = useCallback(async () => {
    const current = useWorkspaceStore.getState().activeRegistry;
    if (!current) return;
    const directUrl = await dropboxClient.getOrCreateDirectLink(current.path);
    updateActiveRegistryData((prev) => ({
      ...prev,
      url: directUrl,
    }));
  }, [updateActiveRegistryData]);

  const normalizeRegistryFields = useCallback(() => {
    updateActiveRegistryData((prev) => ({
      ...prev,
      url: prev.url ? toDirectDownloadUrl(prev.url) : '',
      modules: prev.modules.map((entry) =>
        normalizeRegistryEntry(entry, (url) => {
          try {
            return toDirectDownloadUrl(url);
          } catch {
            return url;
          }
        }),
      ),
    }));
    pushToast({ tone: 'success', title: t('registry.issuesFixedToast') });
  }, [pushToast, t, updateActiveRegistryData]);

  const deleteCloudFile = useCallback(
    async (file: CloudFileEntry, alsoRemoveFromRegistry: boolean) => {
      await dropboxClient.deleteFile(file.pathDisplay);
      if (alsoRemoveFromRegistry) {
        updateActiveRegistryData((prev) => ({
          ...prev,
          modules: prev.modules.filter(
            (m) => m.file_name.toLowerCase() !== file.name.toLowerCase(),
          ),
        }));
      }
      await queryClient.invalidateQueries({ queryKey: ['dropbox', 'files', 'all'] });
      pushToast({ tone: 'success', title: t('registry.deleteModal.deletedToast') });
    },
    [pushToast, queryClient, t, updateActiveRegistryData],
  );

  return {
    formatError,
    getLastRegistryPath,
    loadRegistryFromDropbox,
    saveRegistryToDropbox,
    createRegistryInDropbox,
    generateSelfUrl,
    normalizeRegistryFields,
    deleteCloudFile,
  };
}
