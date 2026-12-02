import {
  AlertTriangle,
  Check,
  CloudUpload,
  Copy,
  Edit3,
  ExternalLink,
  FolderPlus,
  History,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  SearchCheck,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { dropboxClient, useSessionStore } from '@/application/stores/useSessionStore';
import { useToastStore } from '@/application/stores/useToastStore';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import { parseModuleFileName } from '@/domain/mybible/moduleTypes';
import {
  auditRegistryDocument,
  getRegistryParentFolder,
  getTodayIsoDate,
} from '@/domain/mybible/registryHelpers';
import {
  ExtraModuleRegistrySchema,
  type ExtraModuleRegistry,
  type RegistryModuleEntry,
} from '@/domain/mybible/registrySchema';
import type { CloudFileEntry } from '@/domain/ports/CloudStoragePort';
import type { RegistrySnapshotRecord } from '@/infrastructure/persistence/indexedDbStore';
import {
  ConflictResolutionModal,
  CreateRegistryModal,
  DeleteFileModal,
  RegistryEntryModal,
  SnapshotsModal,
} from '@/modules/registry-studio/components/RegistryModals';
import {
  useDropboxFilesQuery,
  useRegistryActions,
  useRegistrySnapshotsQuery,
} from '@/modules/registry-studio/hooks/useRegistryWorkspace';
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';
import { DropboxConnectBanner } from '@/ui/primitives/DropboxConnectBanner';

function formatBytes(bytes?: number): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function RegistryStudioPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isConnected = useSessionStore((s) => Boolean(s.tokens?.accessToken));
  const pushToast = useToastStore((s) => s.push);

  const activeRegistry = useWorkspaceStore((s) => s.activeRegistry);
  const setActiveRegistry = useWorkspaceStore((s) => s.setActiveRegistry);
  const updateActiveRegistryData = useWorkspaceStore((s) => s.updateActiveRegistryData);
  const setPendingInspector = useWorkspaceStore((s) => s.setPendingInspector);

  const filesQuery = useDropboxFilesQuery();
  const snapshotsQuery = useRegistrySnapshotsQuery(activeRegistry?.path ?? null);
  const {
    formatError,
    getLastRegistryPath,
    loadRegistryFromDropbox,
    saveRegistryToDropbox,
    createRegistryInDropbox,
    generateSelfUrl,
    normalizeRegistryFields,
    deleteCloudFile,
  } = useRegistryActions();

  const [activeTab, setActiveTab] = useState<'modules' | 'files'>('modules');
  const [searchTerm, setSearchTerm] = useState('');
  const [loadingRegistryPath, setLoadingRegistryPath] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isGeneratingSelfUrl, setIsGeneratingSelfUrl] = useState(false);
  const [busyFileActionPath, setBusyFileActionPath] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [snapshotsModalOpen, setSnapshotsModalOpen] = useState(false);
  const [entryModalState, setEntryModalState] = useState<{
    open: boolean;
    index: number | null;
    initial: RegistryModuleEntry | null;
  }>({ open: false, index: null, initial: null });
  const [deleteTarget, setDeleteTarget] = useState<CloudFileEntry | null>(null);
  const [conflictState, setConflictState] = useState<{
    remoteRev: string;
    remoteData: ExtraModuleRegistry;
  } | null>(null);

  const registryFiles = useMemo(
    () =>
      (filesQuery.data ?? [])
        .filter((f) => f.tag === 'file' && f.name.toLowerCase().endsWith('.registry.json'))
        .sort((a, b) => a.pathDisplay.localeCompare(b.pathDisplay)),
    [filesQuery.data],
  );

  // Auto-load last active or first discovered registry once listing arrives
  useEffect(() => {
    if (!isConnected || activeRegistry || registryFiles.length === 0 || loadingRegistryPath) {
      return;
    }
    const lastPath = getLastRegistryPath();
    const preferred =
      registryFiles.find((r) => r.pathDisplay === lastPath) ?? registryFiles[0];
    if (!preferred) return;

    setLoadingRegistryPath(preferred.pathDisplay);
    void loadRegistryFromDropbox(preferred.pathDisplay)
      .catch((err) => {
        pushToast({
          tone: 'error',
          title: t('common.status.error'),
          description: formatError(err),
        });
      })
      .finally(() => setLoadingRegistryPath(null));
  }, [
    activeRegistry,
    formatError,
    getLastRegistryPath,
    isConnected,
    loadRegistryFromDropbox,
    loadingRegistryPath,
    pushToast,
    registryFiles,
    t,
  ]);

  const folderModuleFiles = useMemo(() => {
    if (!filesQuery.data || !activeRegistry) return [];
    const parentFolder = getRegistryParentFolder(activeRegistry.path).toLowerCase();
    return filesQuery.data
      .filter((f) => {
        if (f.tag !== 'file') return false;
        const lowerName = f.name.toLowerCase();
        if (!lowerName.endsWith('.zip') && !lowerName.endsWith('.sqlite3')) return false;
        if (!parentFolder) return true;
        return f.pathLower.startsWith(`${parentFolder}/`);
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [activeRegistry, filesQuery.data]);

  const registeredNamesSet = useMemo(() => {
    const set = new Set<string>();
    for (const m of activeRegistry?.data.modules ?? []) {
      set.add(m.file_name.toLowerCase());
      set.add(m.file_name.toLowerCase().replace(/\.sqlite3$/i, '.zip'));
    }
    return set;
  }, [activeRegistry]);

  const auditReport = useMemo(() => {
    if (!activeRegistry) return null;
    return auditRegistryDocument(activeRegistry.data);
  }, [activeRegistry]);

  const filteredModules = useMemo(() => {
    if (!activeRegistry) return [];
    const term = searchTerm.trim().toLowerCase();
    return activeRegistry.data.modules
      .map((entry, idx) => ({ entry, idx }))
      .filter(({ entry }) => {
        if (!term) return true;
        return (
          entry.file_name.toLowerCase().includes(term) ||
          entry.description.toLowerCase().includes(term)
        );
      });
  }, [activeRegistry, searchTerm]);

  const filteredCloudFiles = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return folderModuleFiles;
    return folderModuleFiles.filter((f) => f.name.toLowerCase().includes(term));
  }, [folderModuleFiles, searchTerm]);

  const totalAuditIssues = useMemo(() => {
    if (!auditReport) return 0;
    return (
      auditReport.issues.length +
      auditReport.entryDiagnostics.reduce((sum, item) => sum + item.issues.length, 0)
    );
  }, [auditReport]);

  if (!isConnected) {
    return (
      <div className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {t('registry.title')}
          </h1>
          <p className="max-w-[70ch] text-base text-[var(--text-secondary)]">
            {t('registry.subtitle')}
          </p>
        </div>
        <DropboxConnectBanner />
      </div>
    );
  }

  const handleSelectRegistry = async (path: string) => {
    setLoadingRegistryPath(path);
    try {
      await loadRegistryFromDropbox(path);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(err),
      });
    } finally {
      setLoadingRegistryPath(null);
    }
  };

  const handleSave = async (overrideRev?: string) => {
    setIsSaving(true);
    try {
      const outcome = await saveRegistryToDropbox(overrideRev);
      if (outcome.status === 'conflict') {
        setConflictState({
          remoteRev: outcome.remoteRev,
          remoteData: outcome.remoteData,
        });
      }
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(err),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateRegistry = async (params: {
    folder: string;
    fileName: string;
    description: string;
  }) => {
    setIsCreating(true);
    try {
      await createRegistryInDropbox(params);
      setCreateModalOpen(false);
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

  const handleCopySelfUrl = async () => {
    if (!activeRegistry?.data.url) return;
    await navigator.clipboard.writeText(activeRegistry.data.url);
    setCopiedUrl(true);
    pushToast({ tone: 'success', title: t('registry.copiedUrl') });
    window.setTimeout(() => setCopiedUrl(false), 1800);
  };

  const handleInspectFile = async (file: CloudFileEntry) => {
    setBusyFileActionPath(file.pathDisplay);
    try {
      const downloaded = await dropboxClient.downloadBinaryFile(file.pathDisplay);
      setPendingInspector({
        fileName: downloaded.name,
        bytes: downloaded.bytes,
        dropboxPath: downloaded.pathDisplay,
      });
      navigate('/inspector');
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(err),
      });
    } finally {
      setBusyFileActionPath(null);
    }
  };

  const handleInspectRegisteredEntry = async (entry: RegistryModuleEntry) => {
    const match = folderModuleFiles.find(
      (f) =>
        f.name.toLowerCase() === entry.file_name.toLowerCase() ||
        f.name.toLowerCase() === entry.file_name.toLowerCase().replace(/\.sqlite3$/i, '.zip'),
    );
    if (!match) {
      pushToast({
        tone: 'warning',
        title: t('dropbox.errors.NOT_FOUND'),
        description: entry.file_name,
      });
      return;
    }
    await handleInspectFile(match);
  };

  const handleRegisterCloudFile = async (file: CloudFileEntry) => {
    setBusyFileActionPath(file.pathDisplay);
    try {
      const directUrl = await dropboxClient.getOrCreateDirectLink(file.pathDisplay);
      const parsed = parseModuleFileName(file.name);
      setEntryModalState({
        open: true,
        index: null,
        initial: {
          file_name: file.name,
          download_url: directUrl,
          language_code: '',
          description: parsed?.abbreviation ?? file.name,
          update_date: getTodayIsoDate(),
          update_info: `(${getTodayIsoDate()}) Published`,
        },
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(err),
      });
    } finally {
      setBusyFileActionPath(null);
    }
  };

  const handleRestoreSnapshot = (snapshot: RegistrySnapshotRecord) => {
    if (!activeRegistry) return;
    try {
      const parsed = ExtraModuleRegistrySchema.parse(JSON.parse(snapshot.content));
      setActiveRegistry({
        ...activeRegistry,
        data: parsed,
        isDirty: true,
      });
      pushToast({ tone: 'info', title: t('registry.snapshotRestored') });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(err),
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {t('registry.title')}
          </h1>
          <p className="max-w-[70ch] text-sm sm:text-base text-[var(--text-secondary)]">
            {t('registry.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            iconPosition="leading"
            onClick={() => void filesQuery.refetch()}
            disabled={filesQuery.isFetching}
          >
            <RefreshCw
              className={`size-4 ${filesQuery.isFetching ? 'animate-spin' : ''}`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{t('common.refresh')}</span>
          </Button>
          <Button
            variant="secondary"
            iconPosition="leading"
            onClick={() => setCreateModalOpen(true)}
          >
            <FolderPlus className="size-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{t('registry.createRegistry')}</span>
          </Button>
        </div>
      </div>

      {filesQuery.isError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-[var(--status-danger)] bg-[var(--status-danger-bg)] p-4 text-sm text-[var(--status-danger)] sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{formatError(filesQuery.error)}</span>
          <Button variant="secondary" onClick={() => void filesQuery.refetch()}>
            {t('common.retry')}
          </Button>
        </div>
      )}

      {/* Selector bar */}
      <section className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 flex-1 space-y-1.5">
            <label
              htmlFor="registry-selector"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              {t('registry.selectRegistry')}
            </label>
            {filesQuery.isLoading ? (
              <div className="h-11 w-full animate-pulse rounded-xl bg-[var(--bg-subtle)]" />
            ) : registryFiles.length === 0 ? (
              <p className="py-2 text-sm text-[var(--text-secondary)]">
                {t('registry.noRegistriesFound')}
              </p>
            ) : (
              <select
                id="registry-selector"
                value={activeRegistry?.path ?? ''}
                onChange={(e) => void handleSelectRegistry(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-mono text-base md:text-sm text-[var(--text-primary)]"
              >
                {registryFiles.map((file) => (
                  <option key={file.pathLower} value={file.pathDisplay}>
                    {file.pathDisplay}
                  </option>
                ))}
              </select>
            )}
          </div>

          {activeRegistry && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                iconPosition="leading"
                onClick={() => setSnapshotsModalOpen(true)}
              >
                <History className="size-4" strokeWidth={1.75} aria-hidden="true" />
                <span className="tabular-nums">
                  {t('registry.snapshotsBtn', { count: snapshotsQuery.data?.length ?? 0 })}
                </span>
              </Button>

              <Button
                variant="primary"
                iconPosition="leading"
                disabled={isSaving || !activeRegistry.isDirty}
                onClick={() => void handleSave()}
              >
                {isSaving ? (
                  <Loader2 className="size-4 animate-spin" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <CloudUpload className="size-4" strokeWidth={2} aria-hidden="true" />
                )}
                <span>{isSaving ? t('registry.saving') : t('registry.saveRegistry')}</span>
              </Button>
            </div>
          )}
        </div>

        {loadingRegistryPath && (
          <div className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
            <Loader2 className="size-4 animate-spin" strokeWidth={2} aria-hidden="true" />
            <span>{t('common.loading')}</span>
          </div>
        )}

        {activeRegistry && !loadingRegistryPath && (
          <div className="grid grid-cols-1 gap-4 border-t border-[var(--border-structural)] pt-4 lg:grid-cols-12">
            <div className="space-y-1.5 lg:col-span-5">
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                {t('registry.createDescLabel')}
              </label>
              <input
                type="text"
                value={activeRegistry.data.description}
                onChange={(e) =>
                  updateActiveRegistryData((prev) => ({ ...prev, description: e.target.value }))
                }
                className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-base md:text-sm text-[var(--text-primary)]"
              />
            </div>

            <div className="space-y-1.5 lg:col-span-7">
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                {t('registry.selfUrlLabel')}
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="url"
                  value={activeRegistry.data.url}
                  onChange={(e) =>
                    updateActiveRegistryData((prev) => ({ ...prev, url: e.target.value }))
                  }
                  placeholder="https://dl.dropbox.com/..."
                  className="min-w-0 flex-1 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3.5 py-2.5 font-mono text-base md:text-sm text-[var(--text-primary)]"
                />
                <div className="flex gap-2 shrink-0">
                  <Button
                    variant="secondary"
                    iconPosition="leading"
                    disabled={isGeneratingSelfUrl}
                    onClick={() => void handleGenerateSelfUrl()}
                  >
                    <Link2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t('registry.generateSelfUrl')}</span>
                  </Button>
                  {activeRegistry.data.url && (
                    <Button
                      variant="secondary"
                      iconPosition="leading"
                      onClick={() => void handleCopySelfUrl()}
                    >
                      {copiedUrl ? (
                        <Check className="size-4 text-[var(--status-success)]" strokeWidth={2} aria-hidden="true" />
                      ) : (
                        <Copy className="size-4" strokeWidth={1.75} aria-hidden="true" />
                      )}
                      <span className="sr-only sm:not-sr-only">{t('registry.copyUrl')}</span>
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Audit warnings & quick fix */}
      {activeRegistry && totalAuditIssues > 0 && (
        <div className="flex flex-col gap-3 rounded-2xl bg-[var(--status-warning-bg)] p-4 text-sm text-[var(--status-warning)] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 size-4.5 shrink-0" strokeWidth={2} aria-hidden="true" />
            <div className="space-y-1">
              {auditReport?.issues.map((issue) => (
                <p key={issue.code}>{t(issue.messageKey, issue.params)}</p>
              ))}
              {auditReport?.entryDiagnostics
                .flatMap((d) => d.issues)
                .slice(0, 4)
                .map((issue, i) => (
                  <p key={`${issue.code}-${i}`}>{t(issue.messageKey, issue.params)}</p>
                ))}
            </div>
          </div>
          <Button
            variant="secondary"
            iconPosition="leading"
            onClick={normalizeRegistryFields}
            className="shrink-0"
          >
            <Wand2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{t('registry.fixIssues')}</span>
          </Button>
        </div>
      )}

      {/* Modules & Folder tabs */}
      {activeRegistry && (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex rounded-xl bg-[var(--bg-subtle)] p-1 self-start">
              <button
                type="button"
                onClick={() => setActiveTab('modules')}
                className={[
                  'min-h-10 rounded-lg px-3.5 py-1.5 text-sm font-medium cursor-pointer tabular-nums',
                  'transition-[background-color,color,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-smooth-out)]',
                  activeTab === 'modules'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-border)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                ].join(' ')}
              >
                {t('registry.modulesTab', { count: activeRegistry.data.modules.length })}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('files')}
                className={[
                  'min-h-10 rounded-lg px-3.5 py-1.5 text-sm font-medium cursor-pointer tabular-nums',
                  'transition-[background-color,color,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-smooth-out)]',
                  activeTab === 'files'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-border)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                ].join(' ')}
              >
                {t('registry.cloudFilesTab', { count: folderModuleFiles.length })}
              </button>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative min-w-0 sm:w-64">
                <Search
                  className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[var(--text-muted)]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder={t('registry.filterPlaceholder')}
                  className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] ps-9 pe-3 py-2 text-base md:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                />
              </div>

              {activeTab === 'modules' && (
                <Button
                  variant="secondary"
                  iconPosition="leading"
                  onClick={() =>
                    setEntryModalState({ open: true, index: null, initial: null })
                  }
                >
                  <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
                  <span>{t('registry.addManual')}</span>
                </Button>
              )}
            </div>
          </div>

          {activeTab === 'modules' ? (
            filteredModules.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]">
                {t('registry.emptyModules')}
              </div>
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden md:block overflow-x-auto rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)]">
                  <table className="w-full border-collapse text-start text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border-structural)] text-xs font-semibold text-[var(--text-secondary)]">
                        <th className="px-4 py-3 text-start">{t('registry.columns.fileName')}</th>
                        <th className="px-4 py-3 text-start">{t('registry.columns.description')}</th>
                        <th className="px-4 py-3 text-start">{t('registry.columns.language')}</th>
                        <th className="px-4 py-3 text-start">{t('registry.columns.updated')}</th>
                        <th className="px-4 py-3 text-end">{t('registry.columns.actions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-structural)]">
                      {filteredModules.map(({ entry, idx }) => {
                        const parsed = parseModuleFileName(entry.file_name);
                        const diag = auditReport?.entryDiagnostics[idx];
                        const hasErrors = (diag?.issues.length ?? 0) > 0;
                        return (
                          <tr
                            key={`${entry.file_name}-${idx}`}
                            className="hover:bg-[var(--bg-subtle)] transition-[background-color] duration-[var(--duration-quick)]"
                          >
                            <td className="px-4 py-3">
                              <div className="flex flex-col gap-1">
                                <span className="font-mono text-xs font-medium text-[var(--text-primary)]">
                                  {entry.file_name}
                                </span>
                                <div className="flex flex-wrap gap-1.5">
                                  {parsed && (
                                    <Badge tone="accent">
                                      {t(`moduleTypes.${parsed.moduleType}`)}
                                    </Badge>
                                  )}
                                  {hasErrors && (
                                    <Badge tone="warning">
                                      {diag?.issues.length}
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 max-w-xs">
                              <p className="truncate text-[var(--text-primary)]">
                                {entry.description}
                              </p>
                              {entry.update_info && (
                                <p className="truncate text-xs text-[var(--text-muted)]">
                                  {entry.update_info}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-[var(--text-secondary)]">
                              {entry.language_code || '—'}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                              {entry.update_date}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  title={t('registry.actions.inspect')}
                                  aria-label={t('registry.actions.inspect')}
                                  onClick={() => void handleInspectRegisteredEntry(entry)}
                                  className="inline-flex size-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)] hover:text-[var(--accent-primary)] cursor-pointer"
                                >
                                  <SearchCheck className="size-4" strokeWidth={1.75} aria-hidden="true" />
                                </button>
                                <a
                                  href={entry.download_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  aria-label={entry.download_url}
                                  className="inline-flex size-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)] hover:text-[var(--text-primary)]"
                                >
                                  <ExternalLink className="size-4" strokeWidth={1.75} aria-hidden="true" />
                                </a>
                                <button
                                  type="button"
                                  title={t('registry.actions.edit')}
                                  aria-label={t('registry.actions.edit')}
                                  onClick={() =>
                                    setEntryModalState({ open: true, index: idx, initial: entry })
                                  }
                                  className="inline-flex size-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)] hover:text-[var(--text-primary)] cursor-pointer"
                                >
                                  <Edit3 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  title={t('registry.actions.removeFromRegistry')}
                                  aria-label={t('registry.actions.removeFromRegistry')}
                                  onClick={() =>
                                    updateActiveRegistryData((prev) => ({
                                      ...prev,
                                      modules: prev.modules.filter((_, i) => i !== idx),
                                    }))
                                  }
                                  className="inline-flex size-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)] cursor-pointer"
                                >
                                  <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile card list */}
                <ul className="space-y-3 md:hidden">
                  {filteredModules.map(({ entry, idx }) => {
                    const parsed = parseModuleFileName(entry.file_name);
                    const diag = auditReport?.entryDiagnostics[idx];
                    return (
                      <li
                        key={`${entry.file_name}-${idx}`}
                        className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <p className="break-all font-mono text-xs font-semibold text-[var(--text-primary)]">
                              {entry.file_name}
                            </p>
                            <p className="text-sm text-[var(--text-primary)]">
                              {entry.description}
                            </p>
                          </div>
                          <span className="shrink-0 font-mono text-xs text-[var(--text-muted)] tabular-nums">
                            {entry.update_date}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {parsed && (
                            <Badge tone="accent">{t(`moduleTypes.${parsed.moduleType}`)}</Badge>
                          )}
                          {entry.language_code && <Badge>{entry.language_code}</Badge>}
                          {(diag?.issues.length ?? 0) > 0 && (
                            <Badge tone="warning">{diag?.issues.length}</Badge>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2 pt-1">
                          <Button
                            variant="secondary"
                            iconPosition="leading"
                            onClick={() => void handleInspectRegisteredEntry(entry)}
                            className="flex-1"
                          >
                            <SearchCheck className="size-4" strokeWidth={1.75} aria-hidden="true" />
                            <span>{t('registry.actions.inspect')}</span>
                          </Button>
                          <Button
                            variant="secondary"
                            iconPosition="leading"
                            onClick={() =>
                              setEntryModalState({ open: true, index: idx, initial: entry })
                            }
                            className="flex-1"
                          >
                            <Edit3 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                            <span>{t('common.edit')}</span>
                          </Button>
                          <button
                            type="button"
                            aria-label={t('registry.actions.removeFromRegistry')}
                            onClick={() =>
                              updateActiveRegistryData((prev) => ({
                                ...prev,
                                modules: prev.modules.filter((_, i) => i !== idx),
                              }))
                            }
                            className="inline-flex size-11 items-center justify-center rounded-xl bg-[var(--bg-subtle)] text-[var(--status-danger)]"
                          >
                            <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )
          ) : (
            <ul className="divide-y divide-[var(--border-structural)] rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)]">
              {filteredCloudFiles.map((file) => {
                const isRegistered = registeredNamesSet.has(file.name.toLowerCase());
                const parsed = parseModuleFileName(file.name);
                const isBusy = busyFileActionPath === file.pathDisplay;

                return (
                  <li
                    key={file.pathLower}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="break-all font-mono text-xs font-semibold text-[var(--text-primary)]">
                          {file.name}
                        </span>
                        {parsed && (
                          <Badge tone="accent">{t(`moduleTypes.${parsed.moduleType}`)}</Badge>
                        )}
                        <Badge tone={isRegistered ? 'success' : 'warning'}>
                          {isRegistered ? t('registry.registeredLabel') : t('registry.orphanLabel')}
                        </Badge>
                      </div>
                      <p className="truncate font-mono text-xs text-[var(--text-muted)] tabular-nums">
                        {file.pathDisplay} · {formatBytes(file.size)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="secondary"
                        iconPosition="leading"
                        disabled={isBusy}
                        onClick={() => void handleInspectFile(file)}
                      >
                        {isBusy ? (
                          <Loader2 className="size-4 animate-spin" strokeWidth={2} aria-hidden="true" />
                        ) : (
                          <SearchCheck className="size-4" strokeWidth={1.75} aria-hidden="true" />
                        )}
                        <span>{t('registry.actions.inspect')}</span>
                      </Button>

                      {!isRegistered && (
                        <Button
                          variant="primary"
                          iconPosition="leading"
                          disabled={isBusy}
                          onClick={() => void handleRegisterCloudFile(file)}
                        >
                          <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
                          <span>{t('registry.actions.registerFile')}</span>
                        </Button>
                      )}

                      <button
                        type="button"
                        aria-label={t('registry.actions.deleteFromDropbox')}
                        onClick={() => setDeleteTarget(file)}
                        className="inline-flex size-11 md:size-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)] cursor-pointer"
                      >
                        <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <CreateRegistryModal
        open={createModalOpen}
        onOpenChange={setCreateModalOpen}
        onSubmit={handleCreateRegistry}
        isSubmitting={isCreating}
      />

      <RegistryEntryModal
        open={entryModalState.open}
        onOpenChange={(open) => setEntryModalState((prev) => ({ ...prev, open }))}
        initialEntry={entryModalState.initial}
        isNew={entryModalState.index === null}
        onSave={(savedEntry) => {
          updateActiveRegistryData((prev) => {
            const next = [...prev.modules];
            if (entryModalState.index !== null) {
              next[entryModalState.index] = savedEntry;
            } else {
              next.push(savedEntry);
            }
            return { ...prev, modules: next };
          });
        }}
      />

      <DeleteFileModal
        file={deleteTarget}
        onClose={() => setDeleteTarget(null)}
        isDeleting={isDeleting}
        onConfirm={async (file, alsoRemove) => {
          setIsDeleting(true);
          try {
            await deleteCloudFile(file, alsoRemove);
            setDeleteTarget(null);
          } catch (err) {
            pushToast({
              tone: 'error',
              title: t('common.status.error'),
              description: formatError(err),
            });
          } finally {
            setIsDeleting(false);
          }
        }}
      />

      <ConflictResolutionModal
        conflict={conflictState}
        registryPath={activeRegistry?.path ?? ''}
        localCount={activeRegistry?.data.modules.length ?? 0}
        onClose={() => setConflictState(null)}
        onReloadRemote={() => {
          if (!conflictState || !activeRegistry) return;
          setActiveRegistry({
            ...activeRegistry,
            rev: conflictState.remoteRev,
            data: conflictState.remoteData,
            isDirty: false,
          });
          setConflictState(null);
        }}
        onOverwriteWithRemoteRev={async (remoteRev) => {
          setConflictState(null);
          await handleSave(remoteRev);
        }}
      />

      <SnapshotsModal
        open={snapshotsModalOpen}
        onOpenChange={setSnapshotsModalOpen}
        snapshots={snapshotsQuery.data ?? []}
        onRestore={handleRestoreSnapshot}
      />
    </div>
  );
}
