import {
  AlertCircle,
  AlertTriangle,
  Archive,
  CheckCircle2,
  CloudUpload,
  Download,
  FileUp,
  Info,
  Loader2,
  Search,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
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
import { createUtf8Zip } from '@/infrastructure/archive/zipService';
import {
  useRegistryActions,
  useStorageErrorMessage,
} from '@/modules/registry-studio/hooks/useRegistryWorkspace';
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';

type InspectorTab = 'validation' | 'info' | 'schema';

function IssueIcon({ severity }: { severity: ValidationIssue['severity'] }) {
  if (severity === 'error') {
    return <AlertCircle className="mt-0.5 size-4 shrink-0 text-[var(--status-danger)]" strokeWidth={2} aria-hidden="true" />;
  }
  if (severity === 'warning') {
    return <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[var(--status-warning)]" strokeWidth={2} aria-hidden="true" />;
  }
  return <Info className="mt-0.5 size-4 shrink-0 text-[var(--status-info)]" strokeWidth={2} aria-hidden="true" />;
}

export function InspectorPage() {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isConnected = useSessionStore((s) => Boolean(s.tokens?.accessToken));
  const activeRegistry = useWorkspaceStore((s) => s.activeRegistry);
  const pendingInspector = useWorkspaceStore((s) => s.pendingInspector);
  const setPendingInspector = useWorkspaceStore((s) => s.setPendingInspector);
  const upsertModuleInActiveRegistry = useWorkspaceStore((s) => s.upsertModuleInActiveRegistry);
  const pushToast = useToastStore((s) => s.push);
  const formatError = useStorageErrorMessage();
  const { saveRegistryToDropbox } = useRegistryActions();

  const [sourceFile, setSourceFile] = useState<{
    fileName: string;
    bytes: Uint8Array;
    dropboxPath?: string;
  } | null>(null);
  const [summary, setSummary] = useState<ModuleInspectionSummary | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<InspectorTab>('validation');
  const [infoSearch, setInfoSearch] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const runInspection = async (payload: {
    fileName: string;
    bytes: Uint8Array;
    dropboxPath?: string;
  }) => {
    setSourceFile(payload);
    setIsInspecting(true);
    setInspectError(null);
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

  const handleUploadAndRegister = async () => {
    if (!activeRegistry || !summary) return;
    const pkg = buildZipArchive();
    if (!pkg) return;

    setIsUploading(true);
    try {
      const folder = getRegistryParentFolder(activeRegistry.path);
      const targetPath = joinDropboxPath(folder, pkg.zipName);
      await dropboxClient.uploadBinaryFile(targetPath, pkg.zipBytes, { mode: 'overwrite' });
      const directUrl = await dropboxClient.getOrCreateDirectLink(targetPath);

      const spec = MODULE_TYPE_SPECS[summary.moduleType];
      const langCode = spec.isLanguageNeutralInRegistry
        ? ''
        : (summary.info.language ?? '').trim();

      upsertModuleInActiveRegistry({
        file_name: pkg.zipName,
        download_url: directUrl,
        language_code: langCode,
        description: (summary.info.description ?? pkg.zipName).trim(),
        update_date: getTodayIsoDate(),
        update_info: `(${getTodayIsoDate()}) Published via MyBible Studio`,
      });

      await saveRegistryToDropbox();
      pushToast({
        tone: 'success',
        title: t('inspector.actions.uploadedAndRegistered'),
      });
    } catch (error) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(error),
      });
    } finally {
      setIsUploading(false);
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
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          {t('inspector.title')}
        </h1>
        <p className="max-w-[70ch] text-sm sm:text-base text-[var(--text-secondary)]">
          {t('inspector.subtitle')}
        </p>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => void handleDrop(e)}
        className={[
          'flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center transition-[border-color,background-color] duration-[var(--duration-quick)]',
          isDragging
            ? 'border-[var(--accent-primary)] bg-[var(--accent-subtle)]'
            : 'border-[var(--border-structural)] bg-[var(--bg-surface)]',
        ].join(' ')}
      >
        <div className="inline-flex size-11 items-center justify-center rounded-xl bg-[var(--bg-subtle)] text-[var(--accent-primary)]">
          <FileUp className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            {t('inspector.dropTitle')}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">{t('inspector.dropHint')}</p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".sqlite3,.SQLite3,.zip"
          onChange={(e) => void handleFileInput(e)}
          className="sr-only"
        />
        <Button
          variant="secondary"
          iconPosition="leading"
          onClick={() => fileInputRef.current?.click()}
        >
          <FileUp className="size-4" strokeWidth={1.75} aria-hidden="true" />
          <span>{t('inspector.chooseFile')}</span>
        </Button>
      </div>

      {isInspecting && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-5 text-sm text-[var(--text-secondary)]">
          <Loader2 className="size-4 animate-spin text-[var(--accent-primary)]" strokeWidth={2} aria-hidden="true" />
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
          {/* Header summary & actions */}
          <section className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-5 space-y-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="break-all font-mono text-sm font-semibold text-[var(--text-primary)]">
                    {summary.fileName}
                  </span>
                  <Badge tone="accent">{t(`moduleTypes.${summary.moduleType}`)}</Badge>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)] tabular-nums">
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
                  <span>
                    {t('inspector.metrics.errors')}:{' '}
                    <strong
                      className={
                        errorCount > 0 ? 'text-[var(--status-danger)]' : 'text-[var(--status-success)]'
                      }
                    >
                      {errorCount}
                    </strong>
                  </span>
                  <span>
                    {t('inspector.metrics.warnings')}:{' '}
                    <strong
                      className={
                        warningCount > 0
                          ? 'text-[var(--status-warning)]'
                          : 'text-[var(--text-primary)]'
                      }
                    >
                      {warningCount}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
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

                {isConnected && activeRegistry && (
                  <Button
                    variant="primary"
                    iconPosition="leading"
                    disabled={isUploading || errorCount > 0}
                    onClick={() => void handleUploadAndRegister()}
                  >
                    {isUploading ? (
                      <Loader2 className="size-4 animate-spin" strokeWidth={2} aria-hidden="true" />
                    ) : (
                      <CloudUpload className="size-4" strokeWidth={2} aria-hidden="true" />
                    )}
                    <span>
                      {t('inspector.actions.registerInActive', {
                        name: activeRegistry.data.file_name,
                      })}
                    </span>
                  </Button>
                )}
              </div>
            </div>

            {isConnected && !activeRegistry && (
              <p className="text-xs text-[var(--text-muted)]">
                {t('inspector.actions.noActiveRegistry')}
              </p>
            )}
          </section>

          {/* Tabs */}
          <div className="inline-flex max-w-full overflow-x-auto rounded-xl bg-[var(--bg-subtle)] p-1">
            {(
              [
                ['validation', t('inspector.tabs.validation')],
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
                <ul className="divide-y divide-[var(--border-structural)] rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)]">
                  {summary.issues.map((issue, idx) => (
                    <li key={`${issue.code}-${idx}`} className="flex items-start gap-3 p-4 text-sm">
                      <IssueIcon severity={issue.severity} />
                      <div className="min-w-0 space-y-1">
                        <p className="text-[var(--text-primary)]">
                          {t(issue.messageKey, issue.params)}
                        </p>
                        <p className="font-mono text-xs text-[var(--text-muted)]">{issue.code}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {/* Content samples for quick verification */}
              {summary.deepMetrics?.planSampleRows &&
                summary.deepMetrics.planSampleRows.length > 0 && (
                  <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-3">
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      {t('inspector.samplePreview')} (reading_plan)
                    </h2>
                    <div className="overflow-x-auto">
                      <table className="w-full text-start font-mono text-xs tabular-nums">
                        <thead>
                          <tr className="border-b border-[var(--border-structural)] text-[var(--text-muted)]">
                            <th className="py-2 pe-3 text-start">day</th>
                            <th className="py-2 pe-3 text-start">evening</th>
                            <th className="py-2 pe-3 text-start">item</th>
                            <th className="py-2 pe-3 text-start">book</th>
                            <th className="py-2 text-start">range</th>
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
                      {t('inspector.samplePreview')} (devotions)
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
                          <Archive className="size-3.5 shrink-0 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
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
            </div>
          )}

          {activeTab === 'schema' && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-3">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">SQLite Tables</h2>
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
                    SQLite Indexes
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
                      ZIP Entries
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
          )}
        </div>
      )}
    </div>
  );
}
