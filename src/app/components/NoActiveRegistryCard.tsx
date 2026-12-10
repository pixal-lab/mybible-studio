import { FolderOpen, FolderPlus, History, Loader2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useToastStore } from '@/application/stores/useToastStore';
import {
  getLastRegistryPath,
  useWorkspaceStore,
} from '@/application/stores/useWorkspaceStore';
import { getRegistryParentFolder } from '@/domain/mybible/registryHelpers';
import {
  useDropboxFilesQuery,
  useRegistryActions,
} from '@/modules/registry-studio/hooks/useRegistryWorkspace';
import { Button } from '@/ui/primitives/Button';

/**
 * Compact explicit selection card shown when Dropbox is connected
 * and no active registry (`activeRegistry === null`) is selected.
 */
export function NoActiveRegistryCard() {
  const { t } = useTranslation();
  const pushToast = useToastStore((s) => s.push);
  const setRegistrySwitcherOpen = useWorkspaceStore((s) => s.setRegistrySwitcherOpen);
  const setCreateRegistryOpen = useWorkspaceStore((s) => s.setCreateRegistryOpen);

  const filesQuery = useDropboxFilesQuery();
  const { formatError, loadRegistryFromDropbox } = useRegistryActions();
  const [loadingPath, setLoadingPath] = useState<string | null>(null);

  const registryFiles = useMemo(
    () =>
      (filesQuery.data ?? [])
        .filter((f) => f.tag === 'file' && f.name.toLowerCase().endsWith('.registry.json'))
        .sort((a, b) => a.pathDisplay.localeCompare(b.pathDisplay)),
    [filesQuery.data],
  );

  const lastPath = getLastRegistryPath();
  const lastRegistryEntry = useMemo(
    () => (lastPath ? registryFiles.find((r) => r.pathDisplay === lastPath) ?? null : null),
    [lastPath, registryFiles],
  );

  const handleOpenRegistry = async (path: string) => {
    setLoadingPath(path);
    try {
      await loadRegistryFromDropbox(path);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(err),
      });
    } finally {
      setLoadingPath(null);
    }
  };

  if (filesQuery.isLoading) {
    return (
      <section className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-5 space-y-3">
        <div className="h-6 w-48 animate-pulse rounded-xl bg-[var(--bg-subtle)]" />
        <div className="h-14 w-full animate-pulse rounded-xl bg-[var(--bg-subtle)]" />
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
          {t('app.workspace.noListCardTitle')}
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          {lastRegistryEntry && (
            <Button
              variant="primary"
              iconPosition="leading"
              disabled={Boolean(loadingPath)}
              onClick={() => void handleOpenRegistry(lastRegistryEntry.pathDisplay)}
            >
              {loadingPath === lastRegistryEntry.pathDisplay ? (
                <Loader2 className="size-4 animate-spin" strokeWidth={2} aria-hidden="true" />
              ) : (
                <History className="size-4" strokeWidth={2} aria-hidden="true" />
              )}
              <span>{t('app.workspace.reopenLast', { name: lastRegistryEntry.name })}</span>
            </Button>
          )}

          {registryFiles.length > 6 && (
            <Button
              variant="secondary"
              iconPosition="leading"
              disabled={Boolean(loadingPath)}
              onClick={() => setRegistrySwitcherOpen(true)}
            >
              <FolderOpen className="size-4" strokeWidth={1.75} aria-hidden="true" />
              <span className="tabular-nums">
                {t('app.workspace.seeAllLists', { count: registryFiles.length })}
              </span>
            </Button>
          )}

          <Button
            variant={registryFiles.length === 0 ? 'primary' : 'ghost'}
            iconPosition="leading"
            disabled={Boolean(loadingPath)}
            onClick={() => setCreateRegistryOpen(true)}
          >
            <FolderPlus className="size-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{t('registry.createRegistry')}</span>
          </Button>
        </div>
      </div>

      {registryFiles.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">
          {t('registry.noRegistriesFound')}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {registryFiles.slice(0, 6).map((file) => {
            const folder = getRegistryParentFolder(file.pathDisplay);
            const isLoadingThis = loadingPath === file.pathDisplay;
            return (
              <button
                key={file.pathLower}
                type="button"
                disabled={Boolean(loadingPath)}
                onClick={() => void handleOpenRegistry(file.pathDisplay)}
                className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-start cursor-pointer transition-[background-color,border-color] duration-[var(--duration-quick)] hover:border-[var(--accent-primary)] hover:bg-[var(--accent-subtle)] disabled:opacity-60"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                    {file.name.replace(/\.registry\.json$/i, '')}
                  </p>
                  <p className="truncate font-mono text-xs text-[var(--text-muted)]">
                    {folder || t('registry.rootFolder')}
                  </p>
                </div>
                {isLoadingThis && (
                  <Loader2
                    className="size-4 shrink-0 animate-spin text-[var(--accent-primary)]"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
