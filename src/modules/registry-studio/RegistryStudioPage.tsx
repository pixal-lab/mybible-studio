import {
  AlertTriangle,
  Archive,
  Check,
  Download,
  Edit3,
  Folder,
  FolderPlus,
  Layers,
  Loader2,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  SearchCheck,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { NoActiveRegistryCard } from '@/app/components/NoActiveRegistryCard';
import { dropboxClient, useSessionStore } from '@/application/stores/useSessionStore';
import { useToastStore } from '@/application/stores/useToastStore';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import { getModuleAdapter } from '@/domain/adapters/adapterRegistry';
import { parseModuleFileName, type MyBibleModuleType } from '@/domain/mybible/moduleTypes';
import {
  auditRegistryDocument,
  getRegistryParentFolder,
  getTodayIsoDate,
} from '@/domain/mybible/registryHelpers';
import {
  type ExtraModuleRegistry,
  type RegistryModuleEntry,
} from '@/domain/mybible/registrySchema';
import type { CloudFileEntry } from '@/domain/ports/CloudStoragePort';
import { ImportFromRegistryModal } from '@/modules/registry-studio/components/ImportFromRegistryModal';
import {
  ConflictResolutionModal,
  DeleteFileModal,
  RegistryEntryModal,
} from '@/modules/registry-studio/components/RegistryModals';
import {
  useDropboxFilesQuery,
  useRegistryActions,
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
  const upsertModuleInActiveRegistry = useWorkspaceStore((s) => s.upsertModuleInActiveRegistry);
  const setPendingInspector = useWorkspaceStore((s) => s.setPendingInspector);
  const setPendingPlan = useWorkspaceStore((s) => s.setPendingPlan);
  const setPendingDevotions = useWorkspaceStore((s) => s.setPendingDevotions);
  const setPendingBundle = useWorkspaceStore((s) => s.setPendingBundle);
  const setPendingCommentaries = useWorkspaceStore((s) => s.setPendingCommentaries);
  const setCreateRegistryOpen = useWorkspaceStore((s) => s.setCreateRegistryOpen);
  const setShareRegistryOpen = useWorkspaceStore((s) => s.setShareRegistryOpen);

  const filesQuery = useDropboxFilesQuery();
  const {
    formatError,
    saveRegistryToDropbox,
    normalizeRegistryFields,
    deleteCloudFile,
  } = useRegistryActions();

  const [activeTab, setActiveTab] = useState<'modules' | 'files'>('modules');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<string>('__ALL__');
  const [isSaving, setIsSaving] = useState(false);
  const [autoSaveStatus, setAutoSaveStatus] = useState<
    'synced' | 'pending' | 'saving' | 'invalid' | 'error'
  >('synced');
  const [autoSaveErrorMsg, setAutoSaveErrorMsg] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [busyFileActionPath, setBusyFileActionPath] = useState<string | null>(null);

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [showTechIssues, setShowTechIssues] = useState(false);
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

  const otherRegistries = useMemo(
    () =>
      activeRegistry
        ? registryFiles.filter((f) => f.pathDisplay !== activeRegistry.path)
        : registryFiles,
    [activeRegistry, registryFiles],
  );

  const activeRegistryPath = activeRegistry?.path ?? null;

  // Keep default folder browser aligned when switching active registry
  useEffect(() => {
    if (!activeRegistryPath) return;
    const parent = getRegistryParentFolder(activeRegistryPath);
    setSelectedFolder(parent || '__ALL__');
  }, [activeRegistryPath]);

  const availableFolders = useMemo(() => {
    const folders = new Set<string>();
    for (const entry of filesQuery.data ?? []) {
      if (entry.tag === 'folder') {
        folders.add(entry.pathDisplay);
      } else {
        const parent = getRegistryParentFolder(entry.pathDisplay);
        if (parent) folders.add(parent);
      }
    }
    return Array.from(folders).sort((a, b) => a.localeCompare(b));
  }, [filesQuery.data]);

  const folderModuleFiles = useMemo(() => {
    if (!filesQuery.data) return [];
    return filesQuery.data
      .filter((f) => {
        if (f.tag !== 'file') return false;
        const lowerName = f.name.toLowerCase();
        if (!lowerName.endsWith('.zip') && !lowerName.endsWith('.sqlite3')) return false;
        if (selectedFolder === '__ALL__') return true;
        return f.pathLower.startsWith(`${selectedFolder.toLowerCase()}/`);
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [filesQuery.data, selectedFolder]);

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

  const handleSave = useCallback(
    async (options?: { overrideRev?: string; silent?: boolean }) => {
      setIsSaving(true);
      setAutoSaveStatus('saving');
      setAutoSaveErrorMsg(null);
      try {
        const outcome = await saveRegistryToDropbox(options);
        if (outcome.status === 'conflict') {
          setConflictState({
            remoteRev: outcome.remoteRev,
            remoteData: outcome.remoteData,
          });
          setAutoSaveStatus('error');
          return outcome;
        }
        if (outcome.status === 'invalid') {
          setAutoSaveStatus('invalid');
          return outcome;
        }
        const stillDirty = useWorkspaceStore.getState().activeRegistry?.isDirty ?? false;
        setAutoSaveStatus(stillDirty ? 'pending' : 'synced');
        return outcome;
      } catch (err) {
        const msg = formatError(err);
        setAutoSaveStatus('error');
        setAutoSaveErrorMsg(msg);
        if (!options?.silent) {
          pushToast({
            tone: 'error',
            title: t('common.status.error'),
            description: msg,
          });
        }
        return undefined;
      } finally {
        setIsSaving(false);
      }
    },
    [formatError, pushToast, saveRegistryToDropbox, t],
  );

  const activeEditVersion = activeRegistry?.editVersion ?? 0;
  const activeIsDirty = activeRegistry?.isDirty ?? false;

  // Debounced auto-save whenever the active registry has local changes
  useEffect(() => {
    if (!isConnected || !activeRegistryPath || !activeIsDirty || conflictState) {
      if (!activeIsDirty && !isSaving) {
        setAutoSaveStatus('synced');
      }
      return;
    }

    setAutoSaveStatus((prev) => (prev === 'saving' ? prev : 'pending'));
    const timer = window.setTimeout(() => {
      void handleSave({ silent: true });
    }, 900);

    return () => window.clearTimeout(timer);
  }, [
    activeEditVersion,
    activeIsDirty,
    activeRegistryPath,
    conflictState,
    handleSave,
    isConnected,
    isSaving,
  ]);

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

  const handleOpenFileInEditor = async (file: CloudFileEntry, moduleType: MyBibleModuleType) => {
    const adapter = getModuleAdapter(moduleType);
    if (!adapter.capabilities.edit || !adapter.routePath) return;

    setBusyFileActionPath(file.pathDisplay);
    try {
      const downloaded = await dropboxClient.downloadBinaryFile(file.pathDisplay);
      const payload = {
        fileName: downloaded.name,
        bytes: downloaded.bytes,
        dropboxPath: downloaded.pathDisplay,
      };
      if (moduleType === 'plan') setPendingPlan(payload);
      else if (moduleType === 'devotions') setPendingDevotions(payload);
      else if (moduleType === 'bundle') setPendingBundle(payload);
      else if (moduleType === 'commentaries') setPendingCommentaries(payload);
      navigate(adapter.routePath);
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

  const handleOpenRegisteredEntryInEditor = async (
    entry: RegistryModuleEntry,
    moduleType: MyBibleModuleType,
  ) => {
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
    await handleOpenFileInEditor(match, moduleType);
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
          update_info: t('registry.defaultUpdateInfo', { date: getTodayIsoDate() }),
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

  const handleRemoveModuleEntry = (removedEntry: RegistryModuleEntry, removedIdx: number) => {
    updateActiveRegistryData((prev) => ({
      ...prev,
      modules: prev.modules.filter((_, i) => i !== removedIdx),
    }));
    pushToast({
      tone: 'info',
      title: t('registry.removedEntryToast', {
        name: removedEntry.description || removedEntry.file_name,
      }),
      description: t('registry.removedEntryHint'),
      action: {
        label: t('registry.undo'),
        onClick: () => {
          updateActiveRegistryData((prev) => {
            const copy = [...prev.modules];
            const insertAt = Math.min(removedIdx, copy.length);
            copy.splice(insertAt, 0, removedEntry);
            return { ...prev, modules: copy };
          });
        },
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              {t('app.nav.registry')}
            </h1>
            {activeRegistry && (
              autoSaveStatus === 'saving' || isSaving ? (
                <Badge tone="info">
                  <Loader2 className="size-3 animate-spin" strokeWidth={2} aria-hidden="true" />
                  <span>{t('registry.saving')}</span>
                </Badge>
              ) : autoSaveStatus === 'error' ? (
                <div className="inline-flex items-center gap-1.5">
                  <Badge tone="danger" title={autoSaveErrorMsg ?? undefined}>
                    {t('registry.autoSaveError')}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => void handleSave()}
                    className="text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    {t('common.retry')}
                  </button>
                </div>
              ) : autoSaveStatus === 'invalid' ? (
                <Badge tone="warning">{t('registry.autoSaveInvalid')}</Badge>
              ) : activeRegistry.isDirty || autoSaveStatus === 'pending' ? (
                <div className="inline-flex items-center gap-2">
                  <Badge tone="warning">{t('registry.autoSavePending')}</Badge>
                  <button
                    type="button"
                    onClick={() => void handleSave()}
                    className="text-xs font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    {t('registry.saveRegistry')}
                  </button>
                </div>
              ) : (
                <Badge tone="success">
                  <Check className="size-3" strokeWidth={2.25} aria-hidden="true" />
                  <span>{t('registry.autoSaveSynced')}</span>
                </Badge>
              )
            )}
          </div>
          {activeRegistry && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)] tabular-nums">
              <span>
                <strong className="text-[var(--text-primary)]">
                  {activeRegistry.data.description || activeRegistry.data.file_name}
                </strong>
              </span>
              <span>·</span>
              <span className="font-mono">{activeRegistry.data.file_name}</span>
              <span>·</span>
              <span>
                {t('app.workspace.activeSummaryModules', {
                  count: activeRegistry.data.modules.length,
                })}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void filesQuery.refetch()}
            disabled={filesQuery.isFetching}
            aria-label={t('common.refresh')}
            title={t('common.refresh')}
            className="inline-flex size-11 md:size-10 items-center justify-center rounded-xl bg-[var(--bg-surface)] text-[var(--text-secondary)] shadow-[var(--shadow-border)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`size-4 ${filesQuery.isFetching ? 'animate-spin' : ''}`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>

          {activeRegistry && (
            <Button
              variant="secondary"
              iconPosition="leading"
              onClick={() => setShareRegistryOpen(true)}
            >
              <QrCode className="size-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('shareList.openButton')}</span>
            </Button>
          )}

          {activeRegistry && otherRegistries.length > 0 && (
            <Button
              variant="secondary"
              iconPosition="leading"
              onClick={() => setImportModalOpen(true)}
            >
              <Download className="size-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('registry.importFromList.button')}</span>
            </Button>
          )}

          {activeRegistry && (
            <Button
              variant="primary"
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

      {!filesQuery.isLoading && registryFiles.length > 0 && !activeRegistry && (
        <NoActiveRegistryCard />
      )}

      {(filesQuery.isLoading || registryFiles.length === 0) && !activeRegistry && (
        <section className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 sm:p-6">
          {filesQuery.isLoading ? (
            <div className="space-y-3">
              <div className="h-7 w-56 animate-pulse rounded-xl bg-[var(--bg-subtle)]" />
              <div className="h-11 w-full animate-pulse rounded-xl bg-[var(--bg-subtle)]" />
            </div>
          ) : (
            <div className="flex flex-col items-start gap-3 py-2 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-[var(--text-secondary)]">
                {t('registry.noRegistriesFound')}
              </p>
              <Button
                variant="primary"
                iconPosition="leading"
                onClick={() => setCreateRegistryOpen(true)}
              >
                <FolderPlus className="size-4" strokeWidth={2} aria-hidden="true" />
                <span>{t('registry.createRegistry')}</span>
              </Button>
            </div>
          )}
        </section>
      )}

      {/* Friendly Audit Notice */}
      {activeRegistry && totalAuditIssues > 0 && (
        <div className="rounded-2xl bg-[var(--status-warning-bg)] p-4 text-sm text-[var(--status-warning)] space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 size-4.5 shrink-0" strokeWidth={2} aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-medium">
                  {t('registry.friendlyIssuesSummary', { count: totalAuditIssues })}
                </p>
                <button
                  type="button"
                  onClick={() => setShowTechIssues((v) => !v)}
                  className="text-xs font-semibold underline underline-offset-2 cursor-pointer"
                >
                  {showTechIssues
                    ? t('registry.hideTechnicalDetails')
                    : t('registry.showTechnicalDetails')}
                </button>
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

          {showTechIssues && (
            <ul className="space-y-1 border-t border-black/10 dark:border-white/10 pt-2.5 text-xs">
              {auditReport?.issues.map((issue) => (
                <li key={issue.code}>• {t(issue.messageKey, issue.params)}</li>
              ))}
              {auditReport?.entryDiagnostics
                .flatMap((d) => d.issues)
                .slice(0, 6)
                .map((issue, i) => (
                  <li key={`${issue.code}-${i}`}>• {t(issue.messageKey, issue.params)}</li>
                ))}
            </ul>
          )}
        </div>
      )}

      {/* Modules & Folder tabs */}
      {activeRegistry && (
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="tablist"
              className="inline-flex max-w-full overflow-x-auto rounded-xl bg-[var(--bg-subtle)] p-1 self-start"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'modules'}
                onClick={() => setActiveTab('modules')}
                className={[
                  'inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium cursor-pointer tabular-nums',
                  'transition-[background-color,color,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-smooth-out)]',
                  activeTab === 'modules'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-border)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                ].join(' ')}
              >
                <Layers className="size-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{t('registry.modulesTab', { count: activeRegistry.data.modules.length })}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'files'}
                onClick={() => setActiveTab('files')}
                className={[
                  'inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium cursor-pointer tabular-nums',
                  'transition-[background-color,color,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-smooth-out)]',
                  activeTab === 'files'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-border)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                ].join(' ')}
              >
                <Folder className="size-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{t('registry.cloudFilesTab', { count: folderModuleFiles.length })}</span>
              </button>
            </div>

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
          </div>

          {activeTab === 'modules' ? (
            filteredModules.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]">
                {t('registry.emptyModules')}
              </div>
            ) : (
              <>
                {/* Desktop table: human description first, clean action hierarchy */}
                <div className="hidden md:block overflow-x-auto rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)]">
                  <table className="w-full border-collapse text-start text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border-structural)] text-xs font-semibold text-[var(--text-secondary)]">
                        <th className="px-4 py-3 text-start">{t('registry.columns.description')}</th>
                        <th className="px-4 py-3 text-start">{t('registry.columns.fileName')}</th>
                        <th className="px-4 py-3 text-start">{t('registry.columns.updated')}</th>
                        <th className="px-4 py-3 text-end">{t('registry.columns.actions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-structural)]">
                      {filteredModules.map(({ entry, idx }) => {
                        const parsed = parseModuleFileName(entry.file_name);
                        const diag = auditReport?.entryDiagnostics[idx];
                        const hasIssues = (diag?.issues.length ?? 0) > 0;
                        return (
                          <tr
                            key={`${entry.file_name}-${idx}`}
                            className="hover:bg-[var(--bg-subtle)] transition-[background-color] duration-[var(--duration-quick)]"
                          >
                            <td className="px-4 py-3.5 max-w-sm">
                              <p className="font-medium text-[var(--text-primary)]">
                                {entry.description}
                              </p>
                              {entry.update_info && (
                                <p className="truncate text-xs text-[var(--text-muted)]">
                                  {entry.update_info}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {parsed && (
                                  <Badge tone={parsed.moduleType === 'bundle' ? 'info' : 'accent'}>
                                    {parsed.moduleType === 'bundle' && (
                                      <Archive className="size-3" strokeWidth={1.75} aria-hidden="true" />
                                    )}
                                    {t(`moduleTypes.${parsed.moduleType}`)}
                                  </Badge>
                                )}
                                <span className="font-mono text-xs text-[var(--text-secondary)]">
                                  {entry.file_name}
                                </span>
                                {hasIssues && (
                                  <Badge tone="warning">{diag?.issues.length}</Badge>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                              {entry.update_date}
                            </td>
                            <td className="px-4 py-3.5">
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  variant="secondary"
                                  iconPosition="leading"
                                  onClick={() =>
                                    setEntryModalState({ open: true, index: idx, initial: entry })
                                  }
                                  className="min-h-9 px-3 py-1.5 text-xs"
                                >
                                  <Edit3 className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                                  <span>{t('common.edit')}</span>
                                </Button>

                                {parsed && getModuleAdapter(parsed.moduleType).capabilities.edit && (
                                  <button
                                    type="button"
                                    title={t('registry.actions.openInEditor')}
                                    aria-label={t('registry.actions.openInEditor')}
                                    onClick={() =>
                                      void handleOpenRegisteredEntryInEditor(entry, parsed.moduleType)
                                    }
                                    className="inline-flex size-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)] hover:text-[var(--accent-primary)] cursor-pointer"
                                  >
                                    <Pencil className="size-4" strokeWidth={1.75} aria-hidden="true" />
                                  </button>
                                )}

                                <button
                                  type="button"
                                  title={t('registry.actions.inspect')}
                                  aria-label={t('registry.actions.inspect')}
                                  onClick={() => void handleInspectRegisteredEntry(entry)}
                                  className="inline-flex size-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)] hover:text-[var(--accent-primary)] cursor-pointer"
                                >
                                  <SearchCheck className="size-4" strokeWidth={1.75} aria-hidden="true" />
                                </button>

                                <button
                                  type="button"
                                  title={t('registry.actions.removeFromRegistry')}
                                  aria-label={t('registry.actions.removeFromRegistry')}
                                  onClick={() => handleRemoveModuleEntry(entry, idx)}
                                  className="inline-flex size-9 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)] cursor-pointer"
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

                {/* Mobile card list: description primary */}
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
                            <p className="text-sm font-semibold text-[var(--text-primary)]">
                              {entry.description}
                            </p>
                            <p className="break-all font-mono text-xs text-[var(--text-muted)]">
                              {entry.file_name}
                            </p>
                          </div>
                          <span className="shrink-0 font-mono text-xs text-[var(--text-muted)] tabular-nums">
                            {entry.update_date}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {parsed && (
                            <Badge tone={parsed.moduleType === 'bundle' ? 'info' : 'accent'}>
                              {parsed.moduleType === 'bundle' && (
                                <Archive className="size-3" strokeWidth={1.75} aria-hidden="true" />
                              )}
                              {t(`moduleTypes.${parsed.moduleType}`)}
                            </Badge>
                          )}
                          {entry.language_code && (
                            <Badge>{entry.language_code}</Badge>
                          )}
                          {(diag?.issues.length ?? 0) > 0 && (
                            <Badge tone="warning">{diag?.issues.length}</Badge>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-2 pt-1">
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
                          {parsed && getModuleAdapter(parsed.moduleType).capabilities.edit && (
                            <Button
                              variant="ghost"
                              iconPosition="leading"
                              onClick={() =>
                                void handleOpenRegisteredEntryInEditor(entry, parsed.moduleType)
                              }
                              className="flex-1"
                            >
                              <Pencil className="size-4" strokeWidth={1.75} aria-hidden="true" />
                              <span>{t('registry.actions.openInEditor')}</span>
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            iconPosition="leading"
                            onClick={() => void handleInspectRegisteredEntry(entry)}
                            className="flex-1"
                          >
                            <SearchCheck className="size-4" strokeWidth={1.75} aria-hidden="true" />
                            <span>{t('registry.actions.inspect')}</span>
                          </Button>
                          <button
                            type="button"
                            title={t('registry.actions.removeFromRegistry')}
                            aria-label={t('registry.actions.removeFromRegistry')}
                            onClick={() => handleRemoveModuleEntry(entry, idx)}
                            className="inline-flex size-11 items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--status-danger-bg)] hover:text-[var(--status-danger)]"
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
            <div className="space-y-3">
              {/* Compact folder filter select */}
              <div className="flex flex-col gap-2 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-3 sm:flex-row sm:items-center sm:justify-between">
                <label
                  htmlFor="cloud-folder-filter"
                  className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]"
                >
                  <Folder className="size-4 text-[var(--accent-primary)]" strokeWidth={1.75} aria-hidden="true" />
                  <span>{t('registry.folderFilterLabel')}</span>
                </label>
                <select
                  id="cloud-folder-filter"
                  value={selectedFolder}
                  onChange={(e) => setSelectedFolder(e.target.value)}
                  className="w-full sm:w-72 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base md:text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none cursor-pointer"
                >
                  <option value="__ALL__">{t('registry.allFolders')}</option>
                  {availableFolders.map((folder) => (
                    <option key={folder} value={folder}>
                      {folder}
                    </option>
                  ))}
                </select>
              </div>

              {filteredCloudFiles.length === 0 ? (
                <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]">
                  {t('registry.emptyFolderFiles')}
                </div>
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
                              <Badge tone={parsed.moduleType === 'bundle' ? 'info' : 'accent'}>
                                {parsed.moduleType === 'bundle' && (
                                  <Archive className="size-3" strokeWidth={1.75} aria-hidden="true" />
                                )}
                                {t(`moduleTypes.${parsed.moduleType}`)}
                              </Badge>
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
                          {parsed && getModuleAdapter(parsed.moduleType).capabilities.edit && (
                            <Button
                              variant="secondary"
                              iconPosition="leading"
                              disabled={isBusy}
                              onClick={() => void handleOpenFileInEditor(file, parsed.moduleType)}
                            >
                              <Pencil className="size-4" strokeWidth={1.75} aria-hidden="true" />
                              <span>{t('registry.actions.openInEditor')}</span>
                            </Button>
                          )}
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
            </div>
          )}
        </section>
      )}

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
          await handleSave({ overrideRev: remoteRev });
        }}
      />

      {activeRegistry && (
        <ImportFromRegistryModal
          open={importModalOpen}
          onOpenChange={setImportModalOpen}
          activeRegistryName={
            activeRegistry.data.description || activeRegistry.data.file_name
          }
          activeRegistryFileName={activeRegistry.data.file_name}
          otherRegistries={otherRegistries}
          existingFileNames={registeredNamesSet}
          onImport={(entries) => {
            for (const entry of entries) {
              upsertModuleInActiveRegistry(entry);
            }
            pushToast({
              tone: 'success',
              title: t('registry.importFromList.importedToast', {
                count: entries.length,
                name: activeRegistry.data.description || activeRegistry.data.file_name,
              }),
            });
          }}
        />
      )}
    </div>
  );
}
