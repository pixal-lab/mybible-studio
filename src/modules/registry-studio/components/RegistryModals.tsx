import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  MODULE_TYPE_SPECS,
  parseModuleFileName,
} from '@/domain/mybible/moduleTypes';
import {
  getTodayIsoDate,
  joinDropboxPath,
  normalizeDropboxFolder,
  normalizeRegistryFileName,
} from '@/domain/mybible/registryHelpers';
import type {
  ExtraModuleRegistry,
  RegistryModuleEntry,
} from '@/domain/mybible/registrySchema';
import type { CloudFileEntry } from '@/domain/ports/CloudStoragePort';
import type { RegistrySnapshotRecord } from '@/infrastructure/persistence/indexedDbStore';
import { Button } from '@/ui/primitives/Button';
import { ModalDialog } from '@/ui/primitives/ModalDialog';

const INPUT_CLASS =
  'w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base md:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none';

export function CreateRegistryModal({
  open,
  onOpenChange,
  onSubmit,
  isSubmitting,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (params: { folder: string; fileName: string; description: string }) => Promise<void>;
  isSubmitting: boolean;
}) {
  const { t } = useTranslation();
  const [folder, setFolder] = useState('MyBible');
  const [baseName, setBaseName] = useState('MyModules');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (open) {
      setFolder('MyBible');
      setBaseName('MyModules');
      setDescription('');
    }
  }, [open]);

  const normalizedFolder = normalizeDropboxFolder(folder);
  const resolvedFileName = normalizeRegistryFileName(baseName);
  const previewPath = resolvedFileName
    ? joinDropboxPath(normalizedFolder, resolvedFileName)
    : joinDropboxPath(normalizedFolder, '….registry.json');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!resolvedFileName || !description.trim()) return;
    await onSubmit({
      folder: normalizedFolder,
      fileName: resolvedFileName,
      description: description.trim(),
    });
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('registry.createRegistryTitle')}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="create-registry-folder"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            {t('registry.createPathLabel')}
          </label>
          <div className="flex items-stretch overflow-hidden rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] focus-within:border-[var(--accent-primary)]">
            <span
              aria-hidden="true"
              className="flex items-center border-e border-[var(--border-structural)] bg-[var(--bg-subtle)] px-3 font-mono text-sm text-[var(--text-muted)] select-none"
            >
              /
            </span>
            <input
              id="create-registry-folder"
              type="text"
              value={folder}
              onChange={(e) => setFolder(e.target.value.replace(/^\/+/, ''))}
              placeholder="MyBible"
              className="min-w-0 flex-1 bg-transparent px-3 py-2.5 font-mono text-base md:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="create-registry-filename"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            {t('registry.createFileNameLabel')}
          </label>
          <div className="flex items-stretch overflow-hidden rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] focus-within:border-[var(--accent-primary)]">
            <input
              id="create-registry-filename"
              type="text"
              required
              value={baseName}
              onChange={(e) =>
                setBaseName(e.target.value.replace(/\.registry\.json$/i, ''))
              }
              placeholder="MyModules"
              className="min-w-0 flex-1 bg-transparent px-3.5 py-2.5 font-mono text-base md:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <span
              aria-hidden="true"
              className="flex items-center border-s border-[var(--border-structural)] bg-[var(--bg-subtle)] px-3 font-mono text-xs sm:text-sm text-[var(--text-muted)] select-none"
            >
              .registry.json
            </span>
          </div>
          <p className="truncate font-mono text-xs text-[var(--text-muted)]">
            {previewPath}
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="create-registry-description"
            className="block text-xs font-medium text-[var(--text-secondary)]"
          >
            {t('registry.createDescLabel')}
          </label>
          <input
            id="create-registry-description"
            type="text"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="primary" disabled={isSubmitting || !resolvedFileName}>
            {isSubmitting ? t('registry.saving') : t('common.create')}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

export function RegistryEntryModal({
  open,
  onOpenChange,
  initialEntry,
  isNew,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialEntry: RegistryModuleEntry | null;
  isNew: boolean;
  onSave: (entry: RegistryModuleEntry) => void;
}) {
  const { t } = useTranslation();
  const [fileName, setFileName] = useState('');
  const [downloadUrl, setDownloadUrl] = useState('');
  const [languageCode, setLanguageCode] = useState('');
  const [description, setDescription] = useState('');
  const [updateDate, setUpdateDate] = useState(getTodayIsoDate());
  const [updateInfo, setUpdateInfo] = useState('');

  useEffect(() => {
    if (open && initialEntry) {
      setFileName(initialEntry.file_name);
      setDownloadUrl(initialEntry.download_url);
      setLanguageCode(initialEntry.language_code ?? '');
      setDescription(initialEntry.description);
      setUpdateDate(initialEntry.update_date || getTodayIsoDate());
      setUpdateInfo(initialEntry.update_info ?? '');
    } else if (open && !initialEntry) {
      setFileName('');
      setDownloadUrl('');
      setLanguageCode('');
      setDescription('');
      setUpdateDate(getTodayIsoDate());
      setUpdateInfo(`(${getTodayIsoDate()}) Published`);
    }
  }, [initialEntry, open]);

  const parsed = parseModuleFileName(fileName);
  const isNeutralType = parsed
    ? MODULE_TYPE_SPECS[parsed.moduleType].isLanguageNeutralInRegistry
    : false;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSave({
      file_name: fileName.trim(),
      download_url: downloadUrl.trim(),
      language_code: isNeutralType ? '' : languageCode.trim(),
      description: description.trim(),
      update_date: updateDate.trim(),
      update_info: updateInfo.trim(),
    });
    onOpenChange(false);
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isNew ? t('registry.editModal.createTitle') : t('registry.editModal.editTitle')}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            {t('registry.editModal.fileName')}
          </label>
          <input
            type="text"
            required
            value={fileName}
            onChange={(e) => setFileName(e.target.value)}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            {t('registry.editModal.downloadUrl')}
          </label>
          <input
            type="url"
            required
            value={downloadUrl}
            onChange={(e) => setDownloadUrl(e.target.value)}
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              {t('registry.editModal.languageCode')}
            </label>
            <input
              type="text"
              value={isNeutralType ? '' : languageCode}
              disabled={isNeutralType}
              onChange={(e) => setLanguageCode(e.target.value)}
              placeholder={isNeutralType ? '—' : 'es / en'}
              className={`${INPUT_CLASS} disabled:opacity-55`}
            />
            {isNeutralType && (
              <p className="text-xs text-[var(--text-muted)]">
                {t('registry.editModal.languageNeutralHint')}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              {t('registry.editModal.updateDate')}
            </label>
            <input
              type="text"
              required
              pattern="\d{4}-\d{2}-\d{2}"
              value={updateDate}
              onChange={(e) => setUpdateDate(e.target.value)}
              className={`${INPUT_CLASS} font-mono tabular-nums`}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            {t('registry.editModal.description')}
          </label>
          <input
            type="text"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[var(--text-secondary)]">
            {t('registry.editModal.updateInfo')}
          </label>
          <textarea
            rows={2}
            value={updateInfo}
            onChange={(e) => setUpdateInfo(e.target.value)}
            className={INPUT_CLASS}
          />
        </div>

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="primary">
            {t('common.save')}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

export function DeleteFileModal({
  file,
  onClose,
  onConfirm,
  isDeleting,
}: {
  file: CloudFileEntry | null;
  onClose: () => void;
  onConfirm: (file: CloudFileEntry, alsoRemoveEntry: boolean) => Promise<void>;
  isDeleting: boolean;
}) {
  const { t } = useTranslation();
  const [alsoRemove, setAlsoRemove] = useState(true);

  if (!file) return null;

  return (
    <ModalDialog
      open={Boolean(file)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t('registry.deleteModal.title')}
      description={t('registry.deleteModal.description', { name: file.name })}
    >
      <div className="space-y-4">
        <label className="flex min-h-11 items-center gap-3 rounded-xl bg-[var(--bg-subtle)] px-3.5 py-2 text-sm text-[var(--text-primary)] cursor-pointer">
          <input
            type="checkbox"
            checked={alsoRemove}
            onChange={(e) => setAlsoRemove(e.target.checked)}
            className="size-4 accent-[var(--accent-primary)]"
          />
          <span>{t('registry.deleteModal.alsoRemoveEntry')}</span>
        </label>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="primary"
            disabled={isDeleting}
            onClick={() => void onConfirm(file, alsoRemove)}
            className="bg-[var(--status-danger)] hover:opacity-90"
          >
            {isDeleting ? t('common.loading') : t('registry.deleteModal.confirm')}
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}

export function ConflictResolutionModal({
  conflict,
  registryPath,
  localCount,
  onClose,
  onReloadRemote,
  onOverwriteWithRemoteRev,
}: {
  conflict: { remoteRev: string; remoteData: ExtraModuleRegistry } | null;
  registryPath: string;
  localCount: number;
  onClose: () => void;
  onReloadRemote: () => void;
  onOverwriteWithRemoteRev: (remoteRev: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  if (!conflict) return null;

  return (
    <ModalDialog
      open={Boolean(conflict)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t('registry.conflictModal.title')}
      description={t('registry.conflictModal.description', { path: registryPath })}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-2 rounded-xl bg-[var(--bg-subtle)] p-3.5 text-sm tabular-nums sm:grid-cols-2">
          <div>{t('registry.conflictModal.localCount', { count: localCount })}</div>
          <div>
            {t('registry.conflictModal.remoteCount', {
              count: conflict.remoteData.modules.length,
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onReloadRemote}>
            {t('registry.conflictModal.reloadRemote')}
          </Button>
          <Button
            variant="primary"
            onClick={() => void onOverwriteWithRemoteRev(conflict.remoteRev)}
          >
            {t('registry.conflictModal.overwriteRemote')}
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}

export function SnapshotsModal({
  open,
  onOpenChange,
  snapshots,
  onRestore,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  snapshots: RegistrySnapshotRecord[];
  onRestore: (snapshot: RegistrySnapshotRecord) => void;
}) {
  const { t, i18n } = useTranslation();
  const formatter = new Intl.DateTimeFormat(i18n.resolvedLanguage || 'es', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('registry.snapshotsTitle')}
    >
      {snapshots.length === 0 ? (
        <p className="py-4 text-sm text-[var(--text-secondary)]">{t('registry.snapshotsEmpty')}</p>
      ) : (
        <ul className="divide-y divide-[var(--border-structural)]">
          {snapshots.map((snap) => (
            <li key={snap.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-medium text-[var(--text-primary)] tabular-nums">
                  {formatter.format(new Date(snap.savedAt))}
                </p>
                <p className="truncate font-mono text-xs text-[var(--text-muted)]">
                  rev: {snap.rev ?? '—'}
                </p>
              </div>
              <Button
                variant="secondary"
                onClick={() => {
                  onRestore(snap);
                  onOpenChange(false);
                }}
              >
                {t('registry.restoreSnapshot')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </ModalDialog>
  );
}
