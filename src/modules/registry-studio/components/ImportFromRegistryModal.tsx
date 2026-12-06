import { Check, Download, FileJson2, Folder, Info, Loader2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { dropboxClient } from '@/application/stores/useSessionStore';
import { getRegistryParentFolder } from '@/domain/mybible/registryHelpers';
import {
  ExtraModuleRegistrySchema,
  type RegistryModuleEntry,
} from '@/domain/mybible/registrySchema';
import type { CloudFileEntry } from '@/domain/ports/CloudStoragePort';
import { useStorageErrorMessage } from '@/modules/registry-studio/hooks/useRegistryWorkspace';
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';
import { ModalDialog } from '@/ui/primitives/ModalDialog';

export function ImportFromRegistryModal({
  open,
  onOpenChange,
  activeRegistryName,
  activeRegistryFileName,
  otherRegistries,
  existingFileNames,
  onImport,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeRegistryName: string;
  activeRegistryFileName: string;
  otherRegistries: CloudFileEntry[];
  existingFileNames: Set<string>;
  onImport: (entries: RegistryModuleEntry[]) => void;
}) {
  const { t } = useTranslation();
  const formatError = useStorageErrorMessage();

  const [selectedSourcePath, setSelectedSourcePath] = useState('');
  const [sourceModules, setSourceModules] = useState<RegistryModuleEntry[]>([]);
  const [selectedFileNames, setSelectedFileNames] = useState<Set<string>>(new Set());
  const [isLoadingSource, setIsLoadingSource] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setSelectedSourcePath('');
      setSourceModules([]);
      setSelectedFileNames(new Set());
      setLoadError(null);
      return;
    }
    if (otherRegistries.length > 0 && !selectedSourcePath) {
      setSelectedSourcePath(otherRegistries[0]!.pathDisplay);
    }
  }, [open, otherRegistries, selectedSourcePath]);

  useEffect(() => {
    if (!open || !selectedSourcePath) return;
    let cancelled = false;
    setIsLoadingSource(true);
    setLoadError(null);
    setSelectedFileNames(new Set());

    void dropboxClient
      .downloadTextFile(selectedSourcePath)
      .then((file) => {
        if (cancelled) return;
        const parsed = ExtraModuleRegistrySchema.parse(JSON.parse(file.content));
        setSourceModules(parsed.modules);
      })
      .catch((err) => {
        if (cancelled) return;
        setSourceModules([]);
        setLoadError(formatError(err));
      })
      .finally(() => {
        if (!cancelled) setIsLoadingSource(false);
      });

    return () => {
      cancelled = true;
    };
  }, [formatError, open, selectedSourcePath]);

  const toggleSelection = (fileName: string) => {
    setSelectedFileNames((prev) => {
      const next = new Set(prev);
      if (next.has(fileName)) {
        next.delete(fileName);
      } else {
        next.add(fileName);
      }
      return next;
    });
  };

  const selectedEntries = useMemo(
    () => sourceModules.filter((m) => selectedFileNames.has(m.file_name)),
    [selectedFileNames, sourceModules],
  );

  const handleConfirm = () => {
    if (selectedEntries.length === 0) return;
    onImport(selectedEntries);
    onOpenChange(false);
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('registry.importFromList.title')}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-[var(--accent-primary)]/30 bg-[var(--accent-subtle)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]"
        >
          <Info
            className="mt-0.5 size-4 shrink-0 text-[var(--accent-primary)]"
            strokeWidth={2}
            aria-hidden="true"
          />
          <p className="leading-relaxed">
            {t('registry.importFromList.targetBanner', {
              name: activeRegistryName,
              fileName: activeRegistryFileName,
            })}
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="import-source-registry"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            {t('registry.importFromList.sourceLabel')}
          </label>
          <select
            id="import-source-registry"
            value={selectedSourcePath}
            onChange={(e) => setSelectedSourcePath(e.target.value)}
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base md:text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            {otherRegistries.map((reg) => {
              const folder = getRegistryParentFolder(reg.pathDisplay) || t('registry.rootFolder');
              return (
                <option key={reg.pathLower} value={reg.pathDisplay}>
                  {reg.name} ({folder})
                </option>
              );
            })}
          </select>
        </div>

        {isLoadingSource ? (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-[var(--border-structural)] py-8 text-sm text-[var(--text-secondary)]">
            <Loader2 className="size-4 animate-spin" strokeWidth={2} aria-hidden="true" />
            <span>{t('registry.importFromList.loadingSource')}</span>
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="rounded-xl border border-[var(--status-danger)] bg-[var(--status-danger-bg)] p-3.5 text-xs text-[var(--status-danger)]"
          >
            {loadError}
          </div>
        ) : sourceModules.length === 0 ? (
          <p className="rounded-xl border border-[var(--border-structural)] py-8 text-center text-sm text-[var(--text-secondary)]">
            {t('registry.importFromList.emptySource')}
          </p>
        ) : (
          <ul className="max-h-72 divide-y divide-[var(--border-structural)] overflow-y-auto rounded-xl border border-[var(--border-structural)]">
            {sourceModules.map((entry) => {
              const isChecked = selectedFileNames.has(entry.file_name);
              const alreadyExists = existingFileNames.has(entry.file_name.toLowerCase());
              return (
                <li key={entry.file_name}>
                  <label className="flex min-h-14 w-full items-center justify-between gap-3 px-4 py-2.5 cursor-pointer hover:bg-[var(--bg-subtle)]">
                    <div className="flex min-w-0 items-center gap-3">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => toggleSelection(entry.file_name)}
                        className="size-4 rounded border-[var(--border-structural)] accent-[var(--accent-primary)]"
                      />
                      <div className="min-w-0 space-y-0.5">
                        <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {entry.description || entry.file_name}
                        </p>
                        <p className="flex items-center gap-1.5 truncate font-mono text-xs text-[var(--text-muted)]">
                          <FileJson2 className="size-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span>{entry.file_name}</span>
                        </p>
                      </div>
                    </div>

                    {alreadyExists && (
                      <Badge tone="neutral">
                        <Check className="size-3" strokeWidth={2} aria-hidden="true" />
                        <span>{t('registry.importFromList.alreadyInActive')}</span>
                      </Badge>
                    )}
                  </label>
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <Folder className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="truncate font-mono">{activeRegistryFileName}</span>
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              iconPosition="leading"
              disabled={selectedEntries.length === 0}
              onClick={handleConfirm}
            >
              <Download className="size-4" strokeWidth={2} aria-hidden="true" />
              <span className="tabular-nums">
                {t('registry.importFromList.confirmImport', {
                  count: selectedEntries.length,
                })}
              </span>
            </Button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
