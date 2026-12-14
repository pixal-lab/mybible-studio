import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  BookHeart,
  CalendarRange,
  CheckCircle2,
  Cloud,
  CloudUpload,
  Download,
  FileUp,
  Info,
  Loader2,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { inspectModuleBytes } from '@/application/services/moduleInspectorService';
import { dropboxClient, useSessionStore } from '@/application/stores/useSessionStore';
import { useToastStore } from '@/application/stores/useToastStore';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import type { ModuleInspectionSummary, ValidationIssue } from '@/domain/adapters/ModuleAdapter';
import { MODULE_TYPE_SPECS } from '@/domain/mybible/moduleTypes';
import {
  getRegistryParentFolder,
  getTodayIsoDate,
  joinDropboxPath,
} from '@/domain/mybible/registryHelpers';
import { ExtraModuleRegistrySchema } from '@/domain/mybible/registrySchema';
import type { CloudFileEntry } from '@/domain/ports/CloudStoragePort';
import { createUtf8Zip, extractZipEntries } from '@/infrastructure/archive/zipService';
import { saveRegistrySnapshot } from '@/infrastructure/persistence/registrySnapshots';
import { ensureSqliteWorkerReady } from '@/infrastructure/sqlite/sqliteWorkerClient';
import {
  DropboxModulePickerModal,
  PublishToRegistryModal,
} from '@/modules/inspector/components/InspectorModals';
import {
  useDropboxFilesQuery,
  useStorageErrorMessage,
} from '@/modules/registry-studio/hooks/useRegistryWorkspace';
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';

type InspectorTab = 'validation' | 'info' | 'schema';

function IssueIcon({ severity }: { severity: ValidationIssue['severity'] }) {
  if (severity === 'error') {
    return (
      <AlertCircle
        className="mt-0.5 size-4 shrink-0 text-[var(--status-danger)]"
        strokeWidth={2}
        aria-hidden="true"
      />
    );
  }
  if (severity === 'warning') {
    return (
      <AlertTriangle
        className="mt-0.5 size-4 shrink-0 text-[var(--status-warning)]"
        strokeWidth={2}
        aria-hidden="true"
      />
    );
  }
  return (
    <Info
      className="mt-0.5 size-4 shrink-0 text-[var(--status-info)]"
      strokeWidth={2}
      aria-hidden="true"
    />
  );
}

export function InspectorPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isConnected = useSessionStore((s) => Boolean(s.tokens?.accessToken));
  const activeRegistry = useWorkspaceStore((s) => s.activeRegistry);
  const setActiveRegistry = useWorkspaceStore((s) => s.setActiveRegistry);
  const pendingInspector = useWorkspaceStore((s) => s.pendingInspector);
  const setPendingInspector = useWorkspaceStore((s) => s.setPendingInspector);
  const setPendingPlan = useWorkspaceStore((s) => s.setPendingPlan);
  const setPendingDevotions = useWorkspaceStore((s) => s.setPendingDevotions);
  const setPendingBundle = useWorkspaceStore((s) => s.setPendingBundle);
  const setPendingSubheadings = useWorkspaceStore((s) => s.setPendingSubheadings);
  const setPendingCrossReferences = useWorkspaceStore((s) => s.setPendingCrossReferences);
  const pushToast = useToastStore((s) => s.push);
  const formatError = useStorageErrorMessage();
  const dropboxFilesQuery = useDropboxFilesQuery();

  const [sourceFile, setSourceFile] = useState<{
    fileName: string;
    bytes: Uint8Array;
    dropboxPath?: string;
  } | null>(null);
  const [summary, setSummary] = useState<ModuleInspectionSummary | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<InspectorTab>('validation');
  const [infoSearch, setInfoSearch] = useState('');
  const [isEditingInfo, setIsEditingInfo] = useState(false);
  const [isSavingInfo, setIsSavingInfo] = useState(false);
  const [draftInfoEntries, setDraftInfoEntries] = useState<Array<{ key: string; value: string }>>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [showTechCodes, setShowTechCodes] = useState(false);

  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [dropboxPickerOpen, setDropboxPickerOpen] = useState(false);
  const [loadingCloudFilePath, setLoadingCloudFilePath] = useState<string | null>(null);

  const registryFiles = useMemo(
    () =>
      (dropboxFilesQuery.data ?? [])
        .filter((f) => f.tag === 'file' && f.name.toLowerCase().endsWith('.registry.json'))
        .sort((a, b) => a.pathDisplay.localeCompare(b.pathDisplay)),
    [dropboxFilesQuery.data],
  );

  const cloudModuleFiles = useMemo(
    () =>
      (dropboxFilesQuery.data ?? [])
        .filter((f) => {
          if (f.tag !== 'file') return false;
          const lower = f.name.toLowerCase();
          return lower.endsWith('.zip') || lower.endsWith('.sqlite3');
        })
        .sort((a, b) => a.pathDisplay.localeCompare(b.pathDisplay)),
    [dropboxFilesQuery.data],
  );

  const runInspection = async (payload: {
    fileName: string;
    bytes: Uint8Array;
    dropboxPath?: string;
  }) => {
    setSourceFile(payload);
    setIsInspecting(true);
    setInspectError(null);
    setIsEditingInfo(false);
    setActiveTab('validation');
    try {
      const result = await inspectModuleBytes(payload.fileName, payload.bytes);
      setSummary(result);
    } catch (error) {
      setSummary(null);
      setInspectError(error instanceof Error ? error.message : String(error));
    } finally {
      setIsInspecting(false);
    }
  };

  useEffect(() => {
    if (pendingInspector) {
      const payload = pendingInspector;
      setPendingInspector(null);
      void runInspection(payload);
    }
  }, [pendingInspector, setPendingInspector]);

  const handleFileInput = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    await runInspection({ fileName: file.name, bytes: new Uint8Array(buffer) });
    e.target.value = '';
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    await runInspection({ fileName: file.name, bytes: new Uint8Array(buffer) });
  };

  const handlePickFromDropbox = async (file: CloudFileEntry) => {
    setLoadingCloudFilePath(file.pathDisplay);
    try {
      const downloaded = await dropboxClient.downloadBinaryFile(file.pathDisplay);
      setDropboxPickerOpen(false);
      await runInspection({
        fileName: downloaded.name,
        bytes: downloaded.bytes,
        dropboxPath: downloaded.pathDisplay,
      });
    } catch (error) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(error),
      });
    } finally {
      setLoadingCloudFilePath(null);
    }
  };

  const buildZipArchive = (): { zipName: string; zipBytes: Uint8Array } | null => {
    if (!sourceFile || !summary) return null;
    if (sourceFile.fileName.toLowerCase().endsWith('.zip')) {
      return { zipName: sourceFile.fileName, zipBytes: sourceFile.bytes };
    }
    const zipName = sourceFile.fileName.replace(/\.sqlite3$/i, '') + '.zip';
    const zipBytes = createUtf8Zip([{ name: sourceFile.fileName, data: sourceFile.bytes }]);
    return { zipName, zipBytes };
  };

  const handleDownloadZip = () => {
    const pkg = buildZipArchive();
    if (!pkg) return;
    const copy = new Uint8Array(pkg.zipBytes.byteLength);
    copy.set(pkg.zipBytes);
    const blob = new Blob([copy], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = pkg.zipName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePublishToChosenRegistry = async (params: {
    registryPath: string;
    description: string;
    updateInfo: string;
  }) => {
    if (!summary) return;
    const pkg = buildZipArchive();
    if (!pkg) return;

    setIsPublishing(true);
    try {
      const folder = getRegistryParentFolder(params.registryPath);
      const targetModulePath = joinDropboxPath(folder, pkg.zipName);

      await dropboxClient.uploadBinaryFile(targetModulePath, pkg.zipBytes, {
        mode: 'overwrite',
      });
      const directUrl = await dropboxClient.getOrCreateDirectLink(targetModulePath);

      const remoteReg = await dropboxClient.downloadTextFile(params.registryPath);
      const parsedReg = ExtraModuleRegistrySchema.parse(JSON.parse(remoteReg.content));

      try {
        await saveRegistrySnapshot(params.registryPath, remoteReg.rev, remoteReg.content);
      } catch {
        // Local snapshot persistence is best-effort; never block Dropbox publishing
      }

      const spec = MODULE_TYPE_SPECS[summary.moduleType];
      const langCode = spec.isLanguageNeutralInRegistry
        ? ''
        : (summary.info.language ?? '').trim();

      const nextEntry = {
        file_name: pkg.zipName,
        download_url: directUrl,
        language_code: langCode,
        description: params.description,
        update_date: getTodayIsoDate(),
        update_info: params.updateInfo,
      };

      const existingIdx = parsedReg.modules.findIndex(
        (m) => m.file_name.toLowerCase() === pkg.zipName.toLowerCase(),
      );
      const nextModules = [...parsedReg.modules];
      if (existingIdx >= 0) {
        nextModules[existingIdx] = nextEntry;
      } else {
        nextModules.push(nextEntry);
      }

      const updatedDoc = { ...parsedReg, modules: nextModules };
      const serialized = JSON.stringify(updatedDoc, null, 2);

      const uploadedReg = await dropboxClient.uploadTextFile(params.registryPath, serialized, {
        mode: 'update',
        rev: remoteReg.rev,
      });

      // Keep active workspace synced if this registry is loaded (or select it)
      if (!activeRegistry || activeRegistry.path === params.registryPath) {
        setActiveRegistry({
          path: params.registryPath,
          rev: uploadedReg.rev,
          data: updatedDoc,
          isDirty: false,
        });
      }

      await queryClient.invalidateQueries({ queryKey: ['dropbox', 'files', 'all'] });
      await queryClient.invalidateQueries({
        queryKey: ['registry', 'snapshots', params.registryPath],
      });

      setPublishModalOpen(false);
      pushToast({
        tone: 'success',
        title: t('inspector.actions.uploadedAndRegistered', { name: parsedReg.file_name }),
      });
    } catch (error) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(error),
      });
    } finally {
      setIsPublishing(false);
    }
  };

  const handleStartEditInfo = () => {
    if (!summary) return;
    setDraftInfoEntries(
      Object.entries(summary.info).map(([key, value]) => ({ key, value })),
    );
    setIsEditingInfo(true);
  };

  const handleSaveInfoTable = async () => {
    if (!sourceFile || !summary) return;
    setIsSavingInfo(true);
    try {
      const nextInfo: Record<string, string> = {};
      for (const entry of draftInfoEntries) {
        const trimmedKey = entry.key.trim();
        if (trimmedKey) {
          nextInfo[trimmedKey] = entry.value;
        }
      }

      const worker = await ensureSqliteWorkerReady();
      let updatedBytes: Uint8Array;

      if (sourceFile.fileName.toLowerCase().endsWith('.zip')) {
        const entries = extractZipEntries(sourceFile.bytes);
        const sqliteEntryName = Object.keys(entries).find((name) =>
          name.toLowerCase().endsWith('.sqlite3'),
        );
        const rawSqlite = sqliteEntryName ? entries[sqliteEntryName] : undefined;
        if (!sqliteEntryName || !rawSqlite) {
          throw new Error('NO_SQLITE_IN_ZIP');
        }
        const updatedSqlite = await worker.updateInfoTable(rawSqlite, nextInfo);
        const zipInputs = Object.entries(entries).map(([name, data]) => ({
          name,
          data: name === sqliteEntryName ? updatedSqlite : data,
        }));
        updatedBytes = createUtf8Zip(zipInputs);
      } else {
        updatedBytes = await worker.updateInfoTable(sourceFile.bytes, nextInfo);
      }

      const nextSource = { ...sourceFile, bytes: updatedBytes };
      setSourceFile(nextSource);
      const nextSummary = await inspectModuleBytes(nextSource.fileName, nextSource.bytes);
      setSummary(nextSummary);
      setIsEditingInfo(false);
      pushToast({
        tone: 'success',
        title: t('inspector.infoEditor.savedToast'),
      });
    } catch (error) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(error),
      });
    } finally {
      setIsSavingInfo(false);
    }
  };

  const errorCount = useMemo(
    () => summary?.issues.filter((i) => i.severity === 'error').length ?? 0,
    [summary],
  );
  const warningCount = useMemo(
    () => summary?.issues.filter((i) => i.severity === 'warning').length ?? 0,
    [summary],
  );

  const infoEntries = useMemo(() => {
    if (!summary) return [];
    const term = infoSearch.trim().toLowerCase();
    return Object.entries(summary.info).filter(([k, v]) => {
      if (!term) return true;
      return k.toLowerCase().includes(term) || v.toLowerCase().includes(term);
    });
  }, [infoSearch, summary]);

  return (
    <div
      className="space-y-6"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => void handleDrop(e)}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {t('inspector.title')}
          </h1>
          <p className="max-w-[65ch] text-sm sm:text-base text-[var(--text-secondary)]">
            {t('inspector.subtitle')}
          </p>
        </div>

        {/* Compact file switcher once a module is already loaded */}
        {summary && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              iconPosition="leading"
              onClick={() => fileInputRef.current?.click()}
            >
              <FileUp className="size-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('inspector.inspectAnother')}</span>
            </Button>
            {isConnected && (
              <Button
                variant="secondary"
                iconPosition="leading"
                onClick={() => setDropboxPickerOpen(true)}
              >
                <Cloud className="size-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{t('inspector.chooseFromDropbox')}</span>
              </Button>
            )}
          </div>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".sqlite3,.SQLite3,.zip"
        aria-label={t('inspector.dropTitle')}
        onChange={(e) => void handleFileInput(e)}
        className="sr-only"
      />

      {/* Full Dropzone shown only when no module is loaded yet */}
      {!summary && !isInspecting && (
        <div
          className={[
            'flex flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed p-8 text-center transition-[border-color,background-color] duration-[var(--duration-quick)]',
            isDragging
              ? 'border-[var(--accent-primary)] bg-[var(--accent-subtle)]'
              : 'border-[var(--border-structural)] bg-[var(--bg-surface)]',
          ].join(' ')}
        >
          <div className="inline-flex size-12 items-center justify-center rounded-2xl bg-[var(--accent-subtle)] text-[var(--accent-primary)]">
            <FileUp className="size-6" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-base font-semibold text-[var(--text-primary)]">
              {t('inspector.dropTitle')}
            </p>
            <p className="max-w-[55ch] text-sm text-[var(--text-secondary)]">
              {t('inspector.dropHint')}
            </p>
          </div>

          <div className="flex flex-col gap-2 w-full sm:w-auto sm:flex-row">
            <Button
              variant="primary"
              iconPosition="leading"
              onClick={() => fileInputRef.current?.click()}
            >
              <FileUp className="size-4" strokeWidth={2} aria-hidden="true" />
              <span>{t('inspector.chooseFile')}</span>
            </Button>
            {isConnected && (
              <Button
                variant="secondary"
                iconPosition="leading"
                onClick={() => setDropboxPickerOpen(true)}
              >
                <Cloud className="size-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{t('inspector.chooseFromDropbox')}</span>
              </Button>
            )}
          </div>
        </div>
      )}

      {isInspecting && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-5 text-sm text-[var(--text-secondary)]">
          <Loader2
            className="size-4 animate-spin text-[var(--accent-primary)]"
            strokeWidth={2}
            aria-hidden="true"
          />
          <span>{t('common.loading')}</span>
        </div>
      )}

      {inspectError && (
        <div
          role="alert"
          className="rounded-2xl bg-[var(--status-danger-bg)] p-4 text-sm text-[var(--status-danger)]"
        >
          {inspectError}
        </div>
      )}

      {summary && !isInspecting && (
        <div className="space-y-5">
          {/* Level 1: Human-first Module Card & Clear Actions */}
          <section className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 sm:p-6 space-y-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
                    {summary.info.description || summary.fileName}
                  </h2>

                  <Badge tone="accent">{t(`moduleTypes.${summary.moduleType}`)}</Badge>

                  {errorCount > 0 ? (
                    <Badge tone="danger" className="tabular-nums">
                      {t('inspector.status.errors', { count: errorCount })}
                    </Badge>
                  ) : warningCount > 0 ? (
                    <Badge tone="warning" className="tabular-nums">
                      {t('inspector.status.warnings', { count: warningCount })}
                    </Badge>
                  ) : (
                    <Badge tone="success">
                      <CheckCircle2 className="size-3.5" strokeWidth={2} aria-hidden="true" />
                      <span>{t('inspector.status.valid')}</span>
                    </Badge>
                  )}
                </div>

                <p className="break-all font-mono text-xs text-[var(--text-muted)]">
                  {summary.fileName}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {summary.moduleType === 'plan' && sourceFile && (
                  <Button
                    variant="secondary"
                    iconPosition="leading"
                    onClick={() => {
                      setPendingPlan({
                        fileName: sourceFile.fileName,
                        bytes: sourceFile.bytes,
                        dropboxPath: sourceFile.dropboxPath,
                      });
                      navigate('/plans');
                    }}
                  >
                    <CalendarRange className="size-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t('inspector.actions.openInPlanEditor')}</span>
                  </Button>
                )}

                {summary.moduleType === 'devotions' && sourceFile && (
                  <Button
                    variant="secondary"
                    iconPosition="leading"
                    onClick={() => {
                      setPendingDevotions({
                        fileName: sourceFile.fileName,
                        bytes: sourceFile.bytes,
                        dropboxPath: sourceFile.dropboxPath,
                      });
                      navigate('/devotions');
                    }}
                  >
                    <BookHeart className="size-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t('inspector.actions.openInDevotionsEditor')}</span>
                  </Button>
                )}

                {summary.moduleType === 'bundle' && sourceFile && (
                  <Button
                    variant="secondary"
                    iconPosition="leading"
                    onClick={() => {
                      setPendingBundle({
                        fileName: sourceFile.fileName,
                        bytes: sourceFile.bytes,
                        dropboxPath: sourceFile.dropboxPath,
                      });
                      navigate('/bundles');
                    }}
                  >
                    <Archive className="size-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t('inspector.actions.openInBundlesEditor')}</span>
                  </Button>
                )}

                {summary.moduleType === 'subheadings' && sourceFile && (
                  <Button
                    variant="secondary"
                    iconPosition="leading"
                    onClick={() => {
                      setPendingSubheadings({
                        fileName: sourceFile.fileName,
                        bytes: sourceFile.bytes,
                        dropboxPath: sourceFile.dropboxPath,
                      });
                      navigate('/subheadings');
                    }}
                  >
                    <Pencil className="size-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t('inspector.actions.openInSubheadingsEditor')}</span>
                  </Button>
                )}

                {summary.moduleType === 'crossreferences' && sourceFile && (
                  <Button
                    variant="secondary"
                    iconPosition="leading"
                    onClick={() => {
                      setPendingCrossReferences({
                        fileName: sourceFile.fileName,
                        bytes: sourceFile.bytes,
                        dropboxPath: sourceFile.dropboxPath,
                      });
                      navigate('/crossreferences');
                    }}
                  >
                    <Pencil className="size-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t('inspector.actions.openInCrossRefsEditor')}</span>
                  </Button>
                )}

                {summary.moduleType !== 'bundle' && (
                  <Button
                    variant="secondary"
                    iconPosition="leading"
                    onClick={handleDownloadZip}
                  >
                    <Download className="size-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>{t('inspector.actions.packageZip')}</span>
                  </Button>
                )}

                {isConnected && (
                  <Button
                    variant="primary"
                    iconPosition="leading"
                    disabled={errorCount > 0}
                    onClick={() => setPublishModalOpen(true)}
                  >
                    <CloudUpload className="size-4" strokeWidth={2} aria-hidden="true" />
                    <span>{t('inspector.actions.publishToRegistry')}</span>
                  </Button>
                )}
              </div>
            </div>

            {isConnected && errorCount > 0 && (
              <p className="text-xs text-[var(--status-danger)]">
                {t('inspector.actions.publishBlockedHint')}
              </p>
            )}
            {!isConnected && (
              <p className="text-xs text-[var(--text-muted)]">
                {t('inspector.actions.connectToPublishHint')}
              </p>
            )}
          </section>

          {/* Level 2: Clean Tabs */}
          <div
            role="tablist"
            className="inline-flex max-w-full overflow-x-auto rounded-xl bg-[var(--bg-subtle)] p-1"
          >
            {(
              [
                ['validation', t('inspector.tabs.validation', { count: summary.issues.length })],
                [
                  'info',
                  t('inspector.tabs.info', { count: Object.keys(summary.info).length }),
                ],
                [
                  'schema',
                  t('inspector.tabs.schema', {
                    count:
                      summary.moduleType === 'bundle'
                        ? (summary.bundleEntries?.length ?? 0)
                        : summary.tables.length,
                  }),
                ],
              ] as const
            ).map(([tabId, label]) => {
              const active = activeTab === tabId;
              return (
                <button
                  key={tabId}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tabId)}
                  className={[
                    'min-h-10 shrink-0 rounded-lg px-3.5 py-1.5 text-sm font-medium cursor-pointer tabular-nums',
                    'transition-[background-color,color,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-smooth-out)]',
                    active
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-border)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  ].join(' ')}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {activeTab === 'validation' && (
            <div className="space-y-4">
              {summary.issues.length === 0 ? (
                <div className="flex items-center gap-2.5 rounded-2xl bg-[var(--status-success-bg)] p-4 text-sm text-[var(--status-success)]">
                  <CheckCircle2 className="size-4.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                  <span>{t('inspector.allClear')}</span>
                </div>
              ) : (
                <div className="space-y-2">
                  <ul className="divide-y divide-[var(--border-structural)] rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)]">
                    {summary.issues.map((issue, idx) => (
                      <li key={`${issue.code}-${idx}`} className="flex items-start gap-3 p-4 text-sm">
                        <IssueIcon severity={issue.severity} />
                        <div className="min-w-0 space-y-1">
                          <p className="text-[var(--text-primary)]">
                            {t(issue.messageKey, issue.params)}
                          </p>
                          {showTechCodes && (
                            <p className="font-mono text-xs text-[var(--text-muted)]">
                              {issue.code}
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setShowTechCodes((v) => !v)}
                      className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {t('inspector.technicalDetails')}
                    </button>
                  </div>
                </div>
              )}

              {summary.deepMetrics?.planSampleRows &&
                summary.deepMetrics.planSampleRows.length > 0 && (
                  <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-3">
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      {t('inspector.samplePreview')}
                    </h2>
                    <div className="overflow-x-auto">
                      <table className="w-full text-start font-mono text-xs tabular-nums">
                        <thead>
                          <tr className="border-b border-[var(--border-structural)] text-[var(--text-muted)]">
                            <th className="py-2 pe-3 text-start">{t('inspector.previewCols.day')}</th>
                            <th className="py-2 pe-3 text-start">{t('inspector.previewCols.evening')}</th>
                            <th className="py-2 pe-3 text-start">{t('inspector.previewCols.item')}</th>
                            <th className="py-2 pe-3 text-start">{t('inspector.previewCols.book')}</th>
                            <th className="py-2 text-start">{t('inspector.previewCols.range')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-structural)]">
                          {summary.deepMetrics.planSampleRows.map((row, idx) => (
                            <tr key={idx}>
                              <td className="py-2 pe-3">{row.day}</td>
                              <td className="py-2 pe-3">{row.evening}</td>
                              <td className="py-2 pe-3">{row.item}</td>
                              <td className="py-2 pe-3">{row.book_number}</td>
                              <td className="py-2">
                                {row.start_chapter}
                                {row.start_verse != null ? `:${row.start_verse}` : ''}–
                                {row.end_chapter}
                                {row.end_verse != null ? `:${row.end_verse}` : ''}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

              {summary.deepMetrics?.devotionsSampleDays &&
                summary.deepMetrics.devotionsSampleDays.length > 0 && (
                  <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-3">
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      {t('inspector.samplePreview')}
                    </h2>
                    <ul className="divide-y divide-[var(--border-structural)] text-xs">
                      {summary.deepMetrics.devotionsSampleDays.map((d) => (
                        <li key={d.day} className="flex gap-3 py-2">
                          <span className="font-mono font-semibold tabular-nums">#{d.day}</span>
                          <span className="truncate text-[var(--text-secondary)]">{d.preview}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

              {summary.bundleEntries && summary.bundleEntries.length > 0 && (
                <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-3">
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    {t('inspector.bundleEntriesTitle')}
                  </h2>
                  <ul className="divide-y divide-[var(--border-structural)] text-xs">
                    {summary.bundleEntries.map((entry) => (
                      <li
                        key={entry.path}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Archive
                            className="size-3.5 shrink-0 text-[var(--text-muted)]"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span className="break-all font-mono text-[var(--text-primary)]">
                            {entry.path}
                          </span>
                          <Badge>{entry.kind}</Badge>
                        </div>
                        {entry.sqliteValidation && (
                          <Badge
                            tone={
                              entry.sqliteValidation.issues.some((i) => i.severity === 'error')
                                ? 'danger'
                                : 'success'
                            }
                          >
                            {t(`moduleTypes.${entry.sqliteValidation.moduleType}`)}
                          </Badge>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {activeTab === 'info' && (
            <div className="space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                {!isEditingInfo ? (
                  <div className="relative sm:w-72">
                    <Search
                      className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[var(--text-muted)]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={infoSearch}
                      onChange={(e) => setInfoSearch(e.target.value)}
                      placeholder={t('common.search')}
                      className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] ps-9 pe-3 py-2 text-base md:text-sm text-[var(--text-primary)]"
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      iconPosition="leading"
                      onClick={() =>
                        setDraftInfoEntries((prev) => [...prev, { key: '', value: '' }])
                      }
                    >
                      <Plus className="size-4" strokeWidth={1.75} aria-hidden="true" />
                      <span>{t('inspector.infoEditor.addKey')}</span>
                    </Button>
                  </div>
                )}

                {summary.moduleType !== 'bundle' && (
                  <div className="flex flex-wrap items-center gap-2">
                    {!isEditingInfo ? (
                      <Button
                        variant="secondary"
                        iconPosition="leading"
                        onClick={handleStartEditInfo}
                      >
                        <Pencil className="size-4" strokeWidth={1.75} aria-hidden="true" />
                        <span>{t('inspector.infoEditor.edit')}</span>
                      </Button>
                    ) : (
                      <>
                        <Button
                          variant="secondary"
                          iconPosition="leading"
                          disabled={isSavingInfo}
                          onClick={() => setIsEditingInfo(false)}
                        >
                          <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
                          <span>{t('inspector.infoEditor.cancel')}</span>
                        </Button>
                        <Button
                          variant="primary"
                          iconPosition="leading"
                          disabled={isSavingInfo}
                          onClick={() => void handleSaveInfoTable()}
                        >
                          {isSavingInfo ? (
                            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Save className="size-4" strokeWidth={1.75} aria-hidden="true" />
                          )}
                          <span>{t('inspector.infoEditor.save')}</span>
                        </Button>
                      </>
                    )}
                  </div>
                )}
              </div>

              {!isEditingInfo ? (
                <div className="overflow-hidden rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)]">
                  <dl className="divide-y divide-[var(--border-structural)]">
                    {infoEntries.map(([key, val]) => (
                      <div
                        key={key}
                        className="grid grid-cols-1 gap-1 px-4 py-3 text-sm sm:grid-cols-12 sm:gap-4"
                      >
                        <dt className="font-mono text-xs font-semibold text-[var(--text-secondary)] sm:col-span-4 break-all">
                          {key}
                        </dt>
                        <dd className="text-[var(--text-primary)] sm:col-span-8 break-words whitespace-pre-wrap">
                          {val || '—'}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] divide-y divide-[var(--border-structural)]">
                  {draftInfoEntries.map((entry, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 gap-2 px-4 py-3 sm:grid-cols-12 sm:items-start sm:gap-3"
                    >
                      <input
                        type="text"
                        value={entry.key}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftInfoEntries((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, key: val } : item)),
                          );
                        }}
                        placeholder={t('inspector.infoEditor.keyPlaceholder')}
                        aria-label={t('inspector.infoEditor.keyPlaceholder')}
                        className="sm:col-span-4 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base md:text-xs text-[var(--text-primary)]"
                      />
                      <textarea
                        rows={2}
                        value={entry.value}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftInfoEntries((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, value: val } : item)),
                          );
                        }}
                        placeholder={t('inspector.infoEditor.valuePlaceholder')}
                        aria-label={entry.key || t('inspector.infoEditor.valuePlaceholder')}
                        className="sm:col-span-7 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base md:text-sm text-[var(--text-primary)]"
                      />
                      <div className="flex justify-end sm:col-span-1">
                        <button
                          type="button"
                          onClick={() =>
                            setDraftInfoEntries((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label={t('inspector.infoEditor.remove')}
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--status-danger)] cursor-pointer"
                        >
                          <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'schema' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-x-6 gap-y-2 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] px-4 py-3 text-xs text-[var(--text-secondary)] tabular-nums">
                <span>
                  {t('inspector.metrics.detectedBy')}:{' '}
                  <strong className="font-mono text-[var(--text-primary)]">
                    {summary.detectedBy}
                  </strong>
                </span>
                {summary.sqliteVersion && (
                  <span>
                    {t('inspector.metrics.sqliteVersion')}:{' '}
                    <strong className="font-mono text-[var(--text-primary)]">
                      {summary.sqliteVersion}
                    </strong>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-3">
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    {t('inspector.schemaLabels.tables')}
                  </h2>
                  <ul className="divide-y divide-[var(--border-structural)] text-sm">
                    {summary.tables.map((table) => (
                      <li key={table} className="flex items-center justify-between py-2">
                        <span className="font-mono text-xs text-[var(--text-primary)]">{table}</span>
                        <span className="font-mono text-xs text-[var(--text-secondary)] tabular-nums">
                          {summary.rowCounts[table] ?? 0}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-4">
                  <div className="space-y-2">
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      {t('inspector.schemaLabels.indexes')}
                    </h2>
                    {summary.indexes.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">—</p>
                    ) : (
                      <ul className="space-y-1 font-mono text-xs text-[var(--text-secondary)]">
                        {summary.indexes.map((idx) => (
                          <li key={idx}>{idx}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {summary.zipEntries && summary.zipEntries.length > 0 && (
                    <div className="space-y-2 border-t border-[var(--border-structural)] pt-3">
                      <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                        {t('inspector.schemaLabels.zipEntries')}
                      </h2>
                      <ul className="space-y-1 font-mono text-xs text-[var(--text-secondary)]">
                        {summary.zipEntries.map((entry) => (
                          <li key={entry} className="break-all">
                            {entry}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      <PublishToRegistryModal
        open={publishModalOpen}
        onOpenChange={setPublishModalOpen}
        registries={registryFiles}
        defaultRegistryPath={activeRegistry?.path ?? null}
        activeRegistryName={
          activeRegistry
            ? activeRegistry.data.description || activeRegistry.data.file_name
            : null
        }
        defaultDescription={summary?.info.description || summary?.fileName || ''}
        isPublishing={isPublishing}
        onConfirm={handlePublishToChosenRegistry}
      />

      <DropboxModulePickerModal
        open={dropboxPickerOpen}
        onOpenChange={setDropboxPickerOpen}
        files={cloudModuleFiles}
        loadingFilePath={loadingCloudFilePath}
        onPick={handlePickFromDropbox}
      />
    </div>
  );
}
