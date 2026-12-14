import {
  AlertCircle,
  AlertTriangle,
  Archive,
  CheckCircle2,
  Cloud,
  CloudUpload,
  Download,
  FilePlus2,
  FileUp,
  FolderTree,
  Plus,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  compileBundlePackage,
  createBundleEntryFromFile,
  loadBundleFromBytes,
  publishBundleToRegistry,
} from '@/application/services/bundlePackageService';
import { dropboxClient, useSessionStore } from '@/application/stores/useSessionStore';
import { useToastStore } from '@/application/stores/useToastStore';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import {
  createEmptyBundleDocument,
  inferBundleEntryCategory,
  normalizeBundleEntryPath,
  validateBundleDocument,
  type BundleDocument,
  type BundleEntryCategory,
  type BundleEntryItem,
} from '@/domain/mybible/bundleSchema';
import type { CloudFileEntry } from '@/domain/ports/CloudStoragePort';
import { DropboxModulePickerModal } from '@/modules/inspector/components/InspectorModals';
import {
  useDropboxFilesQuery,
  useStorageErrorMessage,
} from '@/modules/registry-studio/hooks/useRegistryWorkspace';
import { GenericPublishPipelineModal } from '@/ui/components/GenericPublishPipelineModal';
import { ActionMenu, type ActionMenuItem } from '@/ui/primitives/ActionMenu';
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';

const CATEGORY_TONE: Record<BundleEntryCategory, 'info' | 'success' | 'warning' | 'neutral'> = {
  sqlite: 'info',
  font: 'success',
  theme: 'warning',
  bookmark: 'neutral',
  note: 'neutral',
  other: 'neutral',
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function BundlesStudioPage() {
  const { t } = useTranslation();
  const isConnected = useSessionStore((s) => Boolean(s.tokens?.accessToken));
  const activeRegistry = useWorkspaceStore((s) => s.activeRegistry);
  const pendingBundle = useWorkspaceStore((s) => s.pendingBundle);
  const setPendingBundle = useWorkspaceStore((s) => s.setPendingBundle);
  const pendingBundleEntries = useWorkspaceStore((s) => s.pendingBundleEntries);
  const clearPendingBundleEntries = useWorkspaceStore((s) => s.clearPendingBundleEntries);
  const pushToast = useToastStore((s) => s.push);
  const formatError = useStorageErrorMessage();
  const dropboxFilesQuery = useDropboxFilesQuery();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [doc, setDoc] = useState<BundleDocument>(() => createEmptyBundleDocument());
  const [pickerOpen, setPickerOpen] = useState(false);
  const [loadingFilePath, setLoadingFilePath] = useState<string | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!pendingBundle) return;
    const payload = pendingBundle;
    setPendingBundle(null);
    void loadBundleFromBytes(payload.fileName, payload.bytes, activeRegistry?.data.modules)
      .then((loaded) => {
        setDoc(loaded);
        pushToast({
          tone: 'success',
          title: t('bundles.loadedSuccess'),
          description: payload.fileName,
        });
      })
      .catch((err) => {
        pushToast({
          tone: 'error',
          title: t('bundles.loadError'),
          description: formatError(err),
        });
      });
  }, [pendingBundle, setPendingBundle, activeRegistry, pushToast, t, formatError]);

  useEffect(() => {
    if (pendingBundleEntries.length === 0) return;
    const queued = [...pendingBundleEntries];
    clearPendingBundleEntries();
    void Promise.all(queued.map((item) => createBundleEntryFromFile(item.fileName, item.bytes)))
      .then((results) => {
        const added = results.flat();
        if (added.length === 0) return;
        setDoc((prev) => ({
          ...prev,
          entries: [...prev.entries, ...added],
        }));
        pushToast({
          tone: 'success',
          title: t('bundles.entriesAdded', { count: added.length }),
        });
      })
      .catch((err) => {
        pushToast({
          tone: 'error',
          title: t('bundles.loadError'),
          description: formatError(err),
        });
      });
  }, [pendingBundleEntries, clearPendingBundleEntries, pushToast, t, formatError]);

  const validation = useMemo(() => validateBundleDocument(doc), [doc]);
  const totalBytes = useMemo(
    () => doc.entries.reduce((sum, entry) => sum + entry.sizeBytes, 0),
    [doc.entries],
  );

  const overlappingRegistryModules = useMemo(() => {
    if (!activeRegistry) return [];
    const registryStandalone = new Map<string, string>();
    for (const mod of activeRegistry.data.modules) {
      if (/\.bundle(\.zip)?$/i.test(mod.file_name)) continue;
      const stem = mod.file_name.replace(/\.(zip|sqlite3)$/i, '').toLowerCase();
      registryStandalone.set(stem, mod.file_name);
    }

    const overlaps: string[] = [];
    for (const entry of doc.entries) {
      if (entry.category !== 'sqlite') continue;
      const base = normalizeBundleEntryPath(entry.path).split('/').pop() ?? '';
      const stem = base.replace(/\.sqlite3$/i, '').toLowerCase();
      const matched = registryStandalone.get(stem);
      if (matched) {
        overlaps.push(matched);
      }
    }
    return Array.from(new Set(overlaps));
  }, [activeRegistry, doc.entries]);

  const handleLocalFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    try {
      const added: BundleEntryItem[] = [];
      for (const file of files) {
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        if (file.name.toLowerCase().endsWith('.bundle.zip')) {
          const loaded = await loadBundleFromBytes(file.name, bytes, activeRegistry?.data.modules);
          setDoc(loaded);
          pushToast({
            tone: 'success',
            title: t('bundles.loadedSuccess'),
            description: file.name,
          });
          return;
        }
        const items = await createBundleEntryFromFile(file.name, bytes);
        added.push(...items);
      }

      if (added.length > 0) {
        setDoc((prev) => ({
          ...prev,
          entries: [...prev.entries, ...added],
        }));
        pushToast({
          tone: 'success',
          title: t('bundles.entriesAdded', { count: added.length }),
        });
      }
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('bundles.loadError'),
        description: formatError(err),
      });
    } finally {
      setLoadingFilePath(null);
    }
  };

  const handlePickFromDropbox = async (file: CloudFileEntry) => {
    setLoadingFilePath(file.pathLower);
    try {
      const downloaded = await dropboxClient.downloadBinaryFile(file.pathLower);
      setPickerOpen(false);
      if (file.name.toLowerCase().endsWith('.bundle.zip')) {
        const loaded = await loadBundleFromBytes(file.name, downloaded.bytes, activeRegistry?.data.modules);
        setDoc(loaded);
        pushToast({
          tone: 'success',
          title: t('bundles.loadedSuccess'),
          description: file.name,
        });
        return;
      }
      const items = await createBundleEntryFromFile(file.name, downloaded.bytes);
      setDoc((prev) => ({
        ...prev,
        entries: [...prev.entries, ...items],
      }));
      pushToast({
        tone: 'success',
        title: t('bundles.entriesAdded', { count: items.length }),
        description: file.name,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('bundles.loadError'),
        description: formatError(err),
      });
    } finally {
      setLoadingFilePath(null);
    }
  };

  const handleDownloadZip = () => {
    if (!validation.valid) {
      pushToast({
        tone: 'error',
        title: t('bundles.publish.validationFailed'),
      });
      return;
    }
    setDownloading(true);
    try {
      const compiled = compileBundlePackage(doc);
      const blob = new Blob([new Uint8Array(compiled.zipBytes)], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = compiled.zipFileName;
      a.click();
      URL.revokeObjectURL(url);
      pushToast({
        tone: 'success',
        title: t('bundles.downloadSuccess'),
        description: compiled.zipFileName,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('bundles.loadError'),
        description: formatError(err),
      });
    } finally {
      setDownloading(false);
    }
  };

  const updateEntryPath = (id: string, nextPath: string) => {
    setDoc((prev) => ({
      ...prev,
      entries: prev.entries.map((entry) => {
        if (entry.id !== id) return entry;
        const normalized = normalizeBundleEntryPath(nextPath);
        return {
          ...entry,
          path: nextPath,
          category: inferBundleEntryCategory(normalized),
        };
      }),
    }));
  };

  const removeEntry = (id: string) => {
    setDoc((prev) => ({
      ...prev,
      entries: prev.entries.filter((entry) => entry.id !== id),
    }));
  };

  const actionMenuItems: ActionMenuItem[] = [
    {
      id: 'new',
      label: t('bundles.actions.new'),
      icon: <FilePlus2 className="size-4" aria-hidden="true" />,
      onSelect: () => setDoc(createEmptyBundleDocument()),
    },
    {
      id: 'add-local',
      label: t('bundles.actions.addLocal'),
      icon: <FileUp className="size-4" aria-hidden="true" />,
      onSelect: () => fileInputRef.current?.click(),
    },
    {
      id: 'add-dropbox',
      label: t('bundles.actions.addDropbox'),
      icon: <Cloud className="size-4" aria-hidden="true" />,
      disabled: !isConnected,
      onSelect: () => setPickerOpen(true),
    },
    {
      id: 'download',
      label: t('bundles.actions.downloadZip'),
      icon: <Download className="size-4" aria-hidden="true" />,
      disabled: !validation.valid || downloading,
      onSelect: handleDownloadZip,
    },
  ];

  return (
    <div className="space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".sqlite3,.SQLite3,.zip,.ttf,.otf,.json,.txt"
        onChange={(e) => void handleLocalFiles(e)}
        className="hidden"
      />

      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              {t('app.nav.bundles')}
            </h1>
            <Badge tone="info" className="font-mono">
              {doc.abbreviation || 'mi-bundle'}.bundle.zip
            </Badge>
            <Badge tone={validation.valid ? 'success' : 'danger'}>
              {validation.valid
                ? t('bundles.statusValid')
                : t('bundles.statusErrors', { count: validation.errorCount })}
            </Badge>
          </div>
          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
            {t('bundles.summaryStats', {
              count: doc.entries.length,
              size: formatBytes(totalBytes),
            })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            iconPosition="leading"
            onClick={() => fileInputRef.current?.click()}
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>{t('bundles.actions.addLocal')}</span>
          </Button>
          <ActionMenu label={t('common.actions.more')} items={actionMenuItems} />
          <Button
            variant="primary"
            iconPosition="leading"
            disabled={!isConnected || !activeRegistry || !validation.valid}
            onClick={() => setPublishOpen(true)}
          >
            <CloudUpload className="size-4" aria-hidden="true" />
            <span>{t('bundles.actions.publish')}</span>
          </Button>
        </div>
      </div>

      {/* Metadata card */}
      <section className="grid grid-cols-1 gap-4 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 sm:grid-cols-3 sm:p-5">
        <div className="space-y-1.5">
          <label
            htmlFor="bundle-abbr"
            className="block text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('bundles.meta.abbreviation')}
          </label>
          <input
            id="bundle-abbr"
            type="text"
            value={doc.abbreviation}
            onChange={(e) => setDoc((prev) => ({ ...prev, abbreviation: e.target.value }))}
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base sm:text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor="bundle-desc"
            className="block text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('bundles.meta.description')}
          </label>
          <input
            id="bundle-desc"
            type="text"
            value={doc.description}
            onChange={(e) => setDoc((prev) => ({ ...prev, description: e.target.value }))}
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
          />
        </div>
        <div className="space-y-1.5">
          <label
            htmlFor="bundle-lang"
            className="block text-xs font-semibold text-[var(--text-secondary)]"
          >
            {t('bundles.meta.languageCode')}
          </label>
          <input
            id="bundle-lang"
            type="text"
            value={doc.languageCode}
            placeholder="es / en"
            onChange={(e) => setDoc((prev) => ({ ...prev, languageCode: e.target.value }))}
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
          />
        </div>
      </section>

      {/* Validation issues */}
      {validation.issues.length > 0 && (
        <section className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4">
          <ul className="space-y-1.5 text-xs">
            {validation.issues.map((issue, idx) => (
              <li key={`${issue.code}-${idx}`} className="flex items-center gap-2">
                {issue.code === 'NO_SQLITE_ENTRIES' ||
                issue.code.startsWith('NON_CANONICAL_') ? (
                  <AlertTriangle
                    className="size-4 shrink-0 text-[var(--status-warning)]"
                    aria-hidden="true"
                  />
                ) : (
                  <AlertCircle
                    className="size-4 shrink-0 text-[var(--status-danger)]"
                    aria-hidden="true"
                  />
                )}
                <span className="text-[var(--text-primary)]">
                  {t(`bundles.issues.${issue.code}`, {
                    path: issue.path ?? '',
                    count: Number(issue.params?.count ?? 0),
                  })}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Registry overlap warning */}
      {overlappingRegistryModules.length > 0 && (
        <section className="flex items-start gap-2.5 rounded-2xl border border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 p-4 text-xs text-[var(--text-primary)]">
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0 text-[var(--status-warning)]"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="font-semibold">
              {t('bundles.overlapWarningTitle', {
                registry: activeRegistry?.data.file_name ?? '',
              })}
            </p>
            <p className="font-mono text-[11px] text-[var(--text-secondary)]">
              {overlappingRegistryModules.join(', ')}
            </p>
          </div>
        </section>
      )}

      {/* Bundle entries tree */}
      <section className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderTree className="size-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              {t('bundles.entriesTitle')}
            </h2>
          </div>
          {isConnected && (
            <Button variant="secondary" iconPosition="leading" onClick={() => setPickerOpen(true)}>
              <Cloud className="size-4" aria-hidden="true" />
              <span>{t('bundles.actions.addDropbox')}</span>
            </Button>
          )}
        </div>

        {doc.entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-structural)] bg-[var(--bg-canvas)] px-4 py-10 text-center">
            <Archive className="mb-2 size-8 text-[var(--text-muted)]" aria-hidden="true" />
            <p className="text-sm font-medium text-[var(--text-primary)]">
              {t('bundles.emptyTitle')}
            </p>
            <p className="mt-1 max-w-md text-xs text-[var(--text-secondary)]">
              {t('bundles.emptyHint')}
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {doc.entries.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-col gap-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={CATEGORY_TONE[entry.category]}>
                      {t(`bundles.categories.${entry.category}`)}
                    </Badge>
                    {entry.detectedModuleType && (
                      <Badge tone="neutral" className="font-mono">
                        .{entry.detectedModuleType}
                      </Badge>
                    )}
                    <span className="text-xs text-[var(--text-muted)] tabular-nums">
                      {formatBytes(entry.sizeBytes)}
                    </span>
                    {entry.category === 'sqlite' && (
                      <span className="inline-flex items-center gap-1 text-xs">
                        {entry.sqliteValid ? (
                          <>
                            <CheckCircle2
                              className="size-3.5 text-[var(--status-success)]"
                              aria-hidden="true"
                            />
                            <span className="text-[var(--status-success)]">
                              {t('bundles.sqliteValid')}
                            </span>
                          </>
                        ) : (
                          <>
                            <AlertCircle
                              className="size-3.5 text-[var(--status-danger)]"
                              aria-hidden="true"
                            />
                            <span className="text-[var(--status-danger)]">
                              {t('bundles.sqliteErrors', {
                                count: entry.sqliteErrorCount ?? 1,
                              })}
                            </span>
                          </>
                        )}
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    aria-label={t('bundles.entryPathLabel')}
                    value={entry.path}
                    onChange={(e) => updateEntryPath(entry.id, e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-base sm:text-xs"
                  />
                </div>

                <Button
                  variant="ghost"
                  aria-label={t('common.actions.delete')}
                  onClick={() => removeEntry(entry.id)}
                  className="self-end text-[var(--status-danger)] sm:self-center"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <DropboxModulePickerModal
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        files={dropboxFilesQuery.data ?? []}
        loadingFilePath={loadingFilePath}
        onPick={handlePickFromDropbox}
      />

      <GenericPublishPipelineModal
        open={publishOpen}
        onOpenChange={setPublishOpen}
        title={t('bundles.publish.title')}
        description={t('bundles.publish.description', {
          registry: activeRegistry?.data.file_name ?? '',
        })}
        successTitle={t('bundles.publish.successTitle')}
        steps={['validate', 'zip', 'upload', 'registry']}
        onPublish={async ({ updateInfo, activeRegistry: reg, onStepChange }) => {
          const result = await publishBundleToRegistry({
            doc,
            updateInfo,
            activeRegistry: reg,
            storage: dropboxClient,
            validate: () => {
              if (!validateBundleDocument(doc).valid) {
                throw new Error(t('bundles.publish.validationFailed'));
              }
            },
            onStepChange,
          });
          return {
            zipFileName: result.compiled.zipFileName,
            updatedRegistryData: result.updatedRegistryData,
            newRev: result.newRev,
          };
        }}
      />
    </div>
  );
}
