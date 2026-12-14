import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  Cloud,
  CloudUpload,
  Copy,
  Download,
  FilePlus2,
  FileUp,
  FolderOpen,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  compileDevotionsPackage,
  compileDevotionsSqliteBytes,
  loadDevotionsFromBytes,
} from '@/application/services/devotionsPackageService';
import { publishModuleToRegistry } from '@/application/services/modulePackageService';
import { dropboxClient, useSessionStore } from '@/application/stores/useSessionStore';
import { useToastStore } from '@/application/stores/useToastStore';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import {
  createEmptyDevotionsDocument,
  shiftDevotionDay,
  validateDevotionsDocument,
  type DevotionDayEntry,
  type DevotionsDocument,
  type DevotionsImportResult,
} from '@/domain/mybible/devotionsSchema';
import type { CloudFileEntry } from '@/domain/ports/CloudStoragePort';
import {
  loadModuleDraft,
  saveModuleDraft,
} from '@/infrastructure/persistence/moduleDrafts';
import { DevotionsMetadataPanel } from '@/modules/devotions/components/DevotionsMetadataPanel';
import {
  BibleLinkModal,
  DevotionsImportModal,
} from '@/modules/devotions/components/DevotionsModals';
import { DevotionsVisualEditor } from '@/modules/devotions/components/DevotionsVisualEditor';
import { DropboxModulePickerModal } from '@/modules/inspector/components/InspectorModals';
import {
  useDropboxFilesQuery,
  useStorageErrorMessage,
} from '@/modules/registry-studio/hooks/useRegistryWorkspace';
import { GenericPublishPipelineModal } from '@/ui/components/GenericPublishPipelineModal';
import { ActionMenu, type ActionMenuItem } from '@/ui/primitives/ActionMenu';
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';

type DevotionsTab = 'editor' | 'metadata';

export function DevotionsStudioPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isConnected = useSessionStore((s) => Boolean(s.tokens?.accessToken));
  const activeRegistry = useWorkspaceStore((s) => s.activeRegistry);
  const pendingDevotions = useWorkspaceStore((s) => s.pendingDevotions);
  const setPendingDevotions = useWorkspaceStore((s) => s.setPendingDevotions);
  const enqueueBundleEntry = useWorkspaceStore((s) => s.enqueueBundleEntry);
  const pushToast = useToastStore((s) => s.push);
  const formatError = useStorageErrorMessage();
  const dropboxFilesQuery = useDropboxFilesQuery();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [doc, setDoc] = useState<DevotionsDocument>(() => createEmptyDevotionsDocument());
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [daySearch, setDaySearch] = useState('');
  const [activeTab, setActiveTab] = useState<DevotionsTab>('editor');

  const [bibleModalOpen, setBibleModalOpen] = useState(false);
  const [pendingInsert, setPendingInsert] = useState<{ id: number; html: string } | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [dropboxPickerOpen, setDropboxPickerOpen] = useState(false);
  const [loadingCloudFilePath, setLoadingCloudFilePath] = useState<string | null>(null);
  const [isCompiling, setIsCompiling] = useState(false);
  const [draftHydrated, setDraftHydrated] = useState(false);

  const isUnmountedRef = useRef(false);
  const pendingConsumedRef = useRef(false);

  useEffect(() => {
    isUnmountedRef.current = false;
    return () => {
      isUnmountedRef.current = true;
    };
  }, []);

  // Hydrate from Inspector/Registry payload or saved IndexedDB draft
  useEffect(() => {
    if (pendingDevotions) {
      pendingConsumedRef.current = true;
      const payload = pendingDevotions;
      setPendingDevotions(null);
      void loadDevotionsFromBytes(payload.fileName, payload.bytes)
        .then((loaded) => {
          if (isUnmountedRef.current) return;
          setDoc(loaded);
          setSelectedDay(loaded.entries[0]?.day ?? 1);
          pushToast({
            tone: 'success',
            title: t('devotions.toasts.loaded', { name: payload.fileName }),
          });
        })
        .catch((err) => {
          if (isUnmountedRef.current) return;
          pushToast({
            tone: 'error',
            title: t('common.status.error'),
            description: formatError(err),
          });
        })
        .finally(() => {
          if (!isUnmountedRef.current) setDraftHydrated(true);
        });
      return;
    }

    if (pendingConsumedRef.current || draftHydrated) return;

    void loadModuleDraft<DevotionsDocument>('devotions', 'current')
      .then((draft) => {
        if (isUnmountedRef.current || pendingConsumedRef.current || !draft?.payload) return;
        setDoc(draft.payload);
        setSelectedDay(draft.payload.entries[0]?.day ?? 1);
      })
      .catch(() => {})
      .finally(() => {
        if (!isUnmountedRef.current) setDraftHydrated(true);
      });
  }, [draftHydrated, formatError, pendingDevotions, pushToast, setPendingDevotions, t]);

  // Debounced autosave draft to IndexedDB
  useEffect(() => {
    if (!draftHydrated) return;
    const timer = window.setTimeout(() => {
      void saveModuleDraft(
        'devotions',
        'current',
        doc.info.description || doc.abbreviation,
        doc,
      ).catch(() => {});
    }, 600);
    return () => window.clearTimeout(timer);
  }, [doc, draftHydrated]);

  const cloudDevotionsFiles = useMemo(
    () =>
      (dropboxFilesQuery.data ?? [])
        .filter((f) => {
          if (f.tag !== 'file') return false;
          const lower = f.name.toLowerCase();
          return (
            lower.endsWith('.devotions.zip') ||
            lower.endsWith('.devotions.sqlite3') ||
            lower.endsWith('.zip') ||
            lower.endsWith('.sqlite3')
          );
        })
        .sort((a, b) => a.pathDisplay.localeCompare(b.pathDisplay)),
    [dropboxFilesQuery.data],
  );

  const validation = useMemo(() => validateDevotionsDocument(doc), [doc]);

  const sortedEntries = useMemo(
    () => [...doc.entries].sort((a, b) => a.day - b.day),
    [doc.entries],
  );

  const filteredEntries = useMemo(() => {
    const term = daySearch.trim().toLowerCase();
    if (!term) return sortedEntries;
    return sortedEntries.filter(
      (e) =>
        String(e.day).includes(term) || e.devotion.toLowerCase().includes(term),
    );
  }, [daySearch, sortedEntries]);

  const activeEntry = useMemo(
    () => sortedEntries.find((e) => e.day === selectedDay) ?? sortedEntries[0] ?? null,
    [selectedDay, sortedEntries],
  );

  const issuesByDay = useMemo(() => {
    const map = new Map<number, number>();
    for (const issue of validation.issues) {
      if (issue.day != null) {
        map.set(issue.day, (map.get(issue.day) ?? 0) + 1);
      }
    }
    return map;
  }, [validation.issues]);

  const updateActiveEntryHtml = (nextHtml: string) => {
    if (!activeEntry) return;
    setDoc((prev) => ({
      ...prev,
      entries: prev.entries.map((item) =>
        item.day === activeEntry.day ? { ...item, devotion: nextHtml } : item,
      ),
    }));
  };

  const handleAddNextDay = () => {
    const maxDay = sortedEntries.reduce((acc, item) => Math.max(acc, item.day), 0);
    const nextDay = maxDay + 1;
    const newEntry: DevotionDayEntry = { day: nextDay, devotion: '<p></p>' };
    setDoc((prev) => ({ ...prev, entries: [...prev.entries, newEntry] }));
    setSelectedDay(nextDay);
  };

  const handleDuplicateActiveDay = () => {
    if (!activeEntry) return;
    const maxDay = sortedEntries.reduce((acc, item) => Math.max(acc, item.day), 0);
    const nextDay = maxDay + 1;
    setDoc((prev) => ({
      ...prev,
      entries: [...prev.entries, { day: nextDay, devotion: activeEntry.devotion }],
    }));
    setSelectedDay(nextDay);
  };

  const handleDeleteDay = (day: number) => {
    if (doc.entries.length <= 1) return;
    const remaining = sortedEntries.filter((e) => e.day !== day);
    setDoc((prev) => ({ ...prev, entries: remaining }));
    if (selectedDay === day && remaining[0]) {
      setSelectedDay(remaining[0].day);
    }
  };

  const handleShiftDay = (delta: -1 | 1) => {
    if (!activeEntry) return;
    const { entries, nextDay } = shiftDevotionDay(doc.entries, activeEntry.day, delta);
    setDoc((prev) => ({ ...prev, entries }));
    setSelectedDay(nextDay);
  };

  const handleFileInput = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const loaded = await loadDevotionsFromBytes(file.name, bytes);
      setDoc(loaded);
      setSelectedDay(loaded.entries[0]?.day ?? 1);
      pushToast({ tone: 'success', title: t('devotions.toasts.loaded', { name: file.name }) });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(err),
      });
    }
  };

  const handlePickFromDropbox = async (file: CloudFileEntry) => {
    setLoadingCloudFilePath(file.pathLower);
    try {
      const downloaded = await dropboxClient.downloadBinaryFile(file.pathLower);
      const loaded = await loadDevotionsFromBytes(downloaded.name, downloaded.bytes);
      setDoc(loaded);
      setSelectedDay(loaded.entries[0]?.day ?? 1);
      setDropboxPickerOpen(false);
      pushToast({
        tone: 'success',
        title: t('devotions.toasts.loaded', { name: downloaded.name }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(err),
      });
    } finally {
      setLoadingCloudFilePath(null);
    }
  };

  const handleApplyImport = (result: DevotionsImportResult) => {
    setDoc((prev) => ({
      ...prev,
      abbreviation: result.abbreviation ?? prev.abbreviation,
      info: result.info ? { ...prev.info, ...result.info } : prev.info,
      entries: result.entries,
    }));
    setSelectedDay(result.entries[0]?.day ?? 1);
    pushToast({
      tone: 'success',
      title: t('devotions.toasts.imported', { count: result.entries.length }),
    });
  };

  const handleDownloadZip = async () => {
    if (!validation.valid) {
      pushToast({ tone: 'error', title: t('devotions.publish.validationFailed') });
      return;
    }
    setIsCompiling(true);
    try {
      const pkg = await compileDevotionsPackage(doc);
      const copy = new Uint8Array(pkg.zipBytes.byteLength);
      copy.set(pkg.zipBytes);
      const blob = new Blob([copy], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = pkg.zipFileName;
      a.click();
      URL.revokeObjectURL(url);
      pushToast({
        tone: 'success',
        title: t('devotions.toasts.downloaded', { name: pkg.zipFileName }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(err),
      });
    } finally {
      setIsCompiling(false);
    }
  };

  const handleAddToBundle = async () => {
    if (!validation.valid) {
      pushToast({ tone: 'error', title: t('devotions.publish.validationFailed') });
      return;
    }
    setIsCompiling(true);
    try {
      const pkg = await compileDevotionsPackage(doc);
      enqueueBundleEntry({
        fileName: pkg.sqliteFileName,
        bytes: pkg.sqliteBytes,
      });
      navigate('/bundles');
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(err),
      });
    } finally {
      setIsCompiling(false);
    }
  };

  const fileMenuItems: ActionMenuItem[] = [
    {
      id: 'new',
      label: t('devotions.actions.new'),
      icon: <FilePlus2 className="size-4" aria-hidden="true" />,
      onSelect: () => {
        setDoc(createEmptyDevotionsDocument());
        setSelectedDay(1);
      },
    },
    {
      id: 'open-local',
      label: t('devotions.actions.openFile'),
      icon: <FileUp className="size-4" aria-hidden="true" />,
      onSelect: () => fileInputRef.current?.click(),
    },
    ...(isConnected
      ? [
          {
            id: 'open-dropbox',
            label: t('devotions.actions.openDropbox'),
            icon: <Cloud className="size-4" aria-hidden="true" />,
            onSelect: () => setDropboxPickerOpen(true),
          },
        ]
      : []),
    {
      id: 'import',
      label: t('devotions.actions.import'),
      icon: <Upload className="size-4" aria-hidden="true" />,
      onSelect: () => setImportModalOpen(true),
    },
    {
      id: 'download-zip',
      label: t('devotions.actions.downloadZip'),
      icon: <Download className="size-4" aria-hidden="true" />,
      disabled: isCompiling || !validation.valid,
      onSelect: () => void handleDownloadZip(),
    },
    {
      id: 'add-to-bundle',
      label: t('bundles.actions.addFromEditor'),
      icon: <Archive className="size-4" aria-hidden="true" />,
      disabled: isCompiling || !validation.valid,
      onSelect: () => void handleAddToBundle(),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              {t('devotions.title')}
            </h1>
            <Badge tone={validation.errorCount === 0 ? 'success' : 'danger'}>
              {validation.errorCount === 0 ? (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="size-3" aria-hidden="true" />
                  {t('common.validation.validBadge')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <AlertCircle className="size-3" aria-hidden="true" />
                  {t('common.validation.errorCountBadge', { count: validation.errorCount })}
                </span>
              )}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)] tabular-nums">
            <span>
              <strong className="text-[var(--text-primary)]">{doc.abbreviation || '—'}</strong>
              .devotions.zip
            </span>
            <span>·</span>
            <span>{t('devotions.stats.days', { count: doc.entries.length })}</span>
            <span>·</span>
            <span className="font-mono uppercase">{doc.info.language || '—'}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <ActionMenu
            label={t('common.actions.fileMenu')}
            icon={<FolderOpen className="size-4" aria-hidden="true" />}
            variant="secondary"
            items={fileMenuItems}
          />
          {isConnected && activeRegistry ? (
            <Button
              variant="primary"
              disabled={!validation.valid}
              onClick={() => setPublishOpen(true)}
            >
              <CloudUpload className="size-4" aria-hidden="true" />
              <span>{t('devotions.actions.publishOneClick')}</span>
            </Button>
          ) : (
            <Button
              variant="primary"
              disabled={isCompiling || !validation.valid}
              onClick={() => void handleDownloadZip()}
            >
              <Download className="size-4" aria-hidden="true" />
              <span>{t('devotions.actions.downloadZip')}</span>
            </Button>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".sqlite3,.SQLite3,.zip"
        aria-label={t('devotions.actions.openFile')}
        onChange={(e) => void handleFileInput(e)}
        className="sr-only"
      />

      {/* Pill Tabs — aligned with PlansStudioPage */}
      <div
        role="tablist"
        aria-label={t('devotions.title')}
        className="inline-flex max-w-full overflow-x-auto rounded-xl bg-[var(--bg-subtle)] p-1"
      >
        {(
          [
            { id: 'editor', labelKey: 'devotions.tabs.editor', icon: BookOpen },
            { id: 'metadata', labelKey: 'devotions.tabs.metadata', icon: SlidersHorizontal },
          ] as const
        ).map(({ id, labelKey, icon: Icon }) => {
          const selected = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(id)}
              className={[
                'inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium cursor-pointer',
                'transition-[background-color,color,box-shadow] duration-[var(--duration-fast)] ease-[var(--ease-smooth-out)]',
                selected
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-border)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              ].join(' ')}
            >
              <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t(labelKey)}</span>
            </button>
          );
        })}
      </div>

      {/* Validation summary */}
      {validation.issues.length > 0 && (
        <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-3.5">
          <ul className="space-y-1 text-xs">
            {validation.issues.slice(0, 5).map((issue, idx) => (
              <li key={`${issue.code}-${idx}`} className="flex items-center gap-2">
                {issue.code === 'MISSING_DESCRIPTION' || issue.code === 'EMPTY_DEVOTION' ? (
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
                <span>
                  {t(`devotions.issues.${issue.code}`, {
                    day: issue.day ?? '',
                  })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Tab: Editor */}
      {activeTab === 'editor' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <aside
            aria-label={t('devotions.daysList.title')}
            className="lg:col-span-4 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {t('devotions.daysList.title')}
              </h2>
              <Button variant="primary" iconPosition="leading" onClick={handleAddNextDay}>
                <Plus className="size-4" aria-hidden="true" />
                <span>{t('devotions.daysList.addDay')}</span>
              </Button>
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={daySearch}
                onChange={(e) => setDaySearch(e.target.value)}
                placeholder={t('devotions.daysList.searchPlaceholder')}
                className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] ps-9 pe-3 py-2 text-base md:text-sm text-[var(--text-primary)]"
              />
            </div>

            <ul className="max-h-[420px] overflow-y-auto divide-y divide-[var(--border-structural)] rounded-xl border border-[var(--border-structural)]">
              {filteredEntries.map((entry) => {
                const isSelected = activeEntry?.day === entry.day;
                const issueCount = issuesByDay.get(entry.day) ?? 0;
                const plainSnippet = entry.devotion.replace(/<[^>]+>/g, ' ').trim();
                return (
                  <li key={entry.day}>
                    <button
                      type="button"
                      onClick={() => setSelectedDay(entry.day)}
                      className={[
                        'w-full flex items-center justify-between gap-2 px-3 py-2.5 text-start transition-colors cursor-pointer min-h-[44px]',
                        isSelected
                          ? 'bg-[var(--accent-subtle)] text-[var(--accent-primary)]'
                          : 'hover:bg-[var(--bg-subtle)] text-[var(--text-primary)]',
                      ].join(' ')}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold tabular-nums">
                            {t('devotions.daysList.dayLabel', { day: entry.day })}
                          </span>
                          {issueCount > 0 && (
                            <AlertTriangle
                              className="size-3.5 text-[var(--status-warning)]"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        <p className="truncate text-xs text-[var(--text-muted)]">
                          {plainSnippet || t('devotions.daysList.emptySnippet')}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </aside>

          <section className="lg:col-span-8">
            {activeEntry && (
              <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                      {t('devotions.daysList.dayLabel', { day: activeEntry.day })}
                    </span>
                    {(issuesByDay.get(activeEntry.day) ?? 0) > 0 && (
                      <Badge tone="warning">{t('devotions.editor.hasIssues')}</Badge>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={activeEntry.day <= 1}
                      onClick={() => handleShiftDay(-1)}
                      title={t('devotions.actions.shiftDayDown')}
                      aria-label={t('devotions.actions.shiftDayDown')}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="size-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShiftDay(1)}
                      title={t('devotions.actions.shiftDayUp')}
                      aria-label={t('devotions.actions.shiftDayUp')}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <ArrowDown className="size-4" aria-hidden="true" />
                    </button>
                    <Button
                      variant="ghost"
                      iconPosition="leading"
                      onClick={handleDuplicateActiveDay}
                    >
                      <Copy className="size-3.5" aria-hidden="true" />
                      <span>{t('devotions.actions.duplicateDay')}</span>
                    </Button>
                    <button
                      type="button"
                      disabled={doc.entries.length <= 1}
                      onClick={() => handleDeleteDay(activeEntry.day)}
                      aria-label={t('common.delete')}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--status-danger)] disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <DevotionsVisualEditor
                  value={activeEntry.devotion}
                  onChange={updateActiveEntryHtml}
                  htmlStyle={doc.info.html_style}
                  onOpenBibleModal={() => setBibleModalOpen(true)}
                  pendingInsert={pendingInsert}
                  onPendingInsertConsumed={() => setPendingInsert(null)}
                />
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'metadata' && (
        <DevotionsMetadataPanel
          abbreviation={doc.abbreviation}
          info={doc.info}
          onAbbreviationChange={(abbreviation) => setDoc((prev) => ({ ...prev, abbreviation }))}
          onInfoChange={(patch) =>
            setDoc((prev) => ({ ...prev, info: { ...prev.info, ...patch } }))
          }
        />
      )}

      <BibleLinkModal
        open={bibleModalOpen}
        onOpenChange={setBibleModalOpen}
        onInsert={(anchor) =>
          setPendingInsert((prev) => ({ id: (prev?.id ?? 0) + 1, html: `${anchor} ` }))
        }
      />

      <DevotionsImportModal
        open={importModalOpen}
        onOpenChange={setImportModalOpen}
        onApply={handleApplyImport}
      />

      <GenericPublishPipelineModal
        open={publishOpen}
        onOpenChange={setPublishOpen}
        title={t('devotions.publish.title')}
        description={t('devotions.publish.description', {
          registry: activeRegistry?.data.file_name ?? '',
        })}
        successTitle={t('devotions.publish.successTitle')}
        onPublish={async ({ updateInfo, activeRegistry: reg, onStepChange }) => {
          const description =
            doc.info.description?.trim() || `${doc.abbreviation}.devotions.zip`;
          const result = await publishModuleToRegistry({
            moduleType: 'devotions',
            abbreviation: doc.abbreviation,
            description,
            languageCode: doc.info.language ?? 'es',
            updateInfo,
            activeRegistry: reg,
            storage: dropboxClient,
            validate: () => {
              if (!validateDevotionsDocument(doc).valid) {
                throw new Error(t('devotions.publish.validationFailed'));
              }
            },
            compileSqlite: () => compileDevotionsSqliteBytes(doc),
            onStepChange,
          });
          return {
            zipFileName: result.compiled.zipFileName,
            updatedRegistryData: result.updatedRegistryData,
            newRev: result.newRev,
          };
        }}
      />

      <DropboxModulePickerModal
        open={dropboxPickerOpen}
        onOpenChange={setDropboxPickerOpen}
        files={cloudDevotionsFiles}
        loadingFilePath={loadingCloudFilePath}
        onPick={handlePickFromDropbox}
      />
    </div>
  );
}
