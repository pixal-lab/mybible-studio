import { Check, CloudUpload, Folder, Info, Loader2, Search } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getRegistryParentFolder,
  getTodayIsoDate,
} from '@/domain/mybible/registryHelpers';
import type { CloudFileEntry } from '@/domain/ports/CloudStoragePort';
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';
import { ModalDialog } from '@/ui/primitives/ModalDialog';

const INPUT_CLASS =
  'w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base md:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none';

export function PublishToRegistryModal({
  open,
  onOpenChange,
  registries,
  defaultRegistryPath,
  activeRegistryName,
  defaultDescription,
  isPublishing,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  registries: CloudFileEntry[];
  defaultRegistryPath: string | null;
  activeRegistryName?: string | null;
  defaultDescription: string;
  isPublishing: boolean;
  onConfirm: (params: {
    registryPath: string;
    description: string;
    updateInfo: string;
  }) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [selectedPath, setSelectedPath] = useState('');
  const [description, setDescription] = useState('');
  const [updateInfo, setUpdateInfo] = useState('');

  useEffect(() => {
    if (!open) return;
    const preferred =
      registries.find((r) => r.pathDisplay === defaultRegistryPath)?.pathDisplay ??
      registries[0]?.pathDisplay ??
      '';
    setSelectedPath(preferred);
    setDescription(defaultDescription);
    setUpdateInfo(`(${getTodayIsoDate()}) Published via MyBible Studio`);
  }, [defaultDescription, defaultRegistryPath, open, registries]);

  const targetFolder = selectedPath
    ? getRegistryParentFolder(selectedPath) || t('registry.rootFolder')
    : '';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedPath || !description.trim()) return;
    await onConfirm({
      registryPath: selectedPath,
      description: description.trim(),
      updateInfo: updateInfo.trim(),
    });
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('inspector.publishModal.title')}
      description={t('inspector.publishModal.description')}
      maxWidthClass="max-w-xl"
    >
      {registries.length === 0 ? (
        <div className="space-y-4">
          <p className="rounded-xl bg-[var(--bg-subtle)] p-4 text-sm text-[var(--text-secondary)]">
            {t('inspector.actions.noActiveRegistry')}
          </p>
          <div className="flex justify-end">
            <Button variant="secondary" onClick={() => onOpenChange(false)}>
              {t('common.close')}
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="space-y-1.5">
            <span
              id="publish-target-label"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              {t('inspector.publishModal.targetRegistry')}
            </span>
            <ul
              role="radiogroup"
              aria-labelledby="publish-target-label"
              className="max-h-48 divide-y divide-[var(--border-structural)] overflow-y-auto rounded-xl border border-[var(--border-structural)]"
            >
              {registries.map((reg) => {
                const isSelected = reg.pathDisplay === selectedPath;
                const isWorkspaceActive = reg.pathDisplay === defaultRegistryPath;
                const folder = getRegistryParentFolder(reg.pathDisplay);
                return (
                  <li key={reg.pathLower}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setSelectedPath(reg.pathDisplay)}
                      className={[
                        'flex min-h-12 w-full items-center justify-between gap-3 px-3.5 py-2.5 text-start cursor-pointer',
                        'transition-[background-color] duration-[var(--duration-quick)]',
                        isSelected
                          ? 'bg-[var(--accent-subtle)]'
                          : 'hover:bg-[var(--bg-subtle)]',
                      ].join(' ')}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="truncate font-mono text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
                          {reg.name}
                        </p>
                        <p className="flex items-center gap-1.5 truncate font-mono text-xs text-[var(--text-secondary)]">
                          <Folder className="size-3 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span>{folder || t('registry.rootFolder')}</span>
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {isWorkspaceActive && (
                          <Badge tone="accent">
                            <span>{t('registry.activeLabel')}</span>
                          </Badge>
                        )}
                        {isSelected && (
                          <Check
                            className="size-4 text-[var(--accent-primary)]"
                            strokeWidth={2.25}
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
            {selectedPath && (
              <p className="font-mono text-xs text-[var(--text-muted)]">
                {t('inspector.publishModal.targetFolder', { folder: targetFolder })}
              </p>
            )}
            {defaultRegistryPath && selectedPath && selectedPath !== defaultRegistryPath && (
              <div
                role="status"
                className="flex items-start gap-2 rounded-xl border border-[var(--status-info)]/30 bg-[var(--status-info-bg)] px-3 py-2 text-xs text-[var(--status-info)]"
              >
                <Info className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                <span>
                  {t('inspector.publishModal.otherRegistryNotice', {
                    activeName:
                      activeRegistryName ||
                      registries.find((r) => r.pathDisplay === defaultRegistryPath)?.name ||
                      defaultRegistryPath,
                    targetName:
                      registries.find((r) => r.pathDisplay === selectedPath)?.name ||
                      selectedPath,
                  })}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="publish-entry-desc"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              {t('inspector.publishModal.entryDescription')}
            </label>
            <input
              id="publish-entry-desc"
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="publish-entry-notes"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              {t('inspector.publishModal.updateNotes')}
            </label>
            <input
              id="publish-entry-notes"
              type="text"
              value={updateInfo}
              onChange={(e) => setUpdateInfo(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              variant="primary"
              iconPosition="leading"
              disabled={isPublishing || !selectedPath}
            >
              {isPublishing ? (
                <Loader2 className="size-4 animate-spin" strokeWidth={2} aria-hidden="true" />
              ) : (
                <CloudUpload className="size-4" strokeWidth={2} aria-hidden="true" />
              )}
              <span>
                {isPublishing
                  ? t('inspector.publishModal.publishing')
                  : t('inspector.publishModal.confirm')}
              </span>
            </Button>
          </div>
        </form>
      )}
    </ModalDialog>
  );
}

export function DropboxModulePickerModal({
  open,
  onOpenChange,
  files,
  loadingFilePath,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  files: CloudFileEntry[];
  loadingFilePath: string | null;
  onPick: (file: CloudFileEntry) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return files;
    return files.filter((f) => f.pathDisplay.toLowerCase().includes(q));
  }, [files, query]);

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('inspector.dropboxPickerTitle')}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[var(--text-muted)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('registry.filterPlaceholder')}
            className={`${INPUT_CLASS} ps-9`}
          />
        </div>

        {filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--text-secondary)]">
            {t('inspector.dropboxPickerEmpty')}
          </p>
        ) : (
          <ul className="max-h-72 divide-y divide-[var(--border-structural)] overflow-y-auto rounded-xl border border-[var(--border-structural)]">
            {filtered.map((file) => {
              const busy = loadingFilePath === file.pathDisplay;
              return (
                <li key={file.pathLower}>
                  <button
                    type="button"
                    disabled={Boolean(loadingFilePath)}
                    onClick={() => void onPick(file)}
                    className="flex min-h-13 w-full items-center justify-between gap-3 px-4 py-2.5 text-start hover:bg-[var(--bg-subtle)] cursor-pointer disabled:opacity-60"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate font-mono text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
                        {file.name}
                      </p>
                      <p className="truncate font-mono text-xs text-[var(--text-muted)]">
                        {file.pathDisplay}
                      </p>
                    </div>
                    {busy && (
                      <Loader2
                        className="size-4 shrink-0 animate-spin text-[var(--accent-primary)]"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </ModalDialog>
  );
}
