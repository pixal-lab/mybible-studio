import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowDownUp,
  ArrowRight,
  Cloud,
  CloudUpload,
  Download,
  FileJson2,
  FilePlus2,
  FileUp,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  compileCrossReferencesPackage,
  compileCrossReferencesSqliteBytes,
  loadCrossReferencesFromBytes,
} from '@/application/services/crossReferencesPackageService';
import { publishModuleToRegistry } from '@/application/services/modulePackageService';
import { dropboxClient, useSessionStore } from '@/application/stores/useSessionStore';
import { useToastStore } from '@/application/stores/useToastStore';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import { getBookByNumber } from '@/domain/mybible/bibleCatalog';
import {
  createEmptyCrossReferencesDocument,
  parseCrossReferencesFromJson,
  sortCrossReferenceEntries,
  validateCrossReferencesDocument,
  type CrossReferenceEntry,
  type CrossReferencesDocument,
} from '@/domain/mybible/crossReferencesSchema';
import type { CloudFileEntry } from '@/domain/ports/CloudStoragePort';
import {
  loadModuleDraft,
  saveModuleDraft,
} from '@/infrastructure/persistence/moduleDrafts';
import { CrossReferencesMetadataPanel } from '@/modules/crossreferences/components/CrossReferencesMetadataPanel';
import { DropboxModulePickerModal } from '@/modules/inspector/components/InspectorModals';
import { BookCombobox } from '@/modules/plans/components/BookCombobox';
import {
  useDropboxFilesQuery,
  useStorageErrorMessage,
} from '@/modules/registry-studio/hooks/useRegistryWorkspace';
import { GenericPublishPipelineModal } from '@/ui/components/GenericPublishPipelineModal';
import { ActionMenu, type ActionMenuItem } from '@/ui/primitives/ActionMenu';
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';
import { ModalDialog } from '@/ui/primitives/ModalDialog';

type CrossRefTab = 'editor' | 'metadata';

const PAGE_SIZE = 50;

export function CrossReferencesStudioPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const lang = i18n.language.startsWith('en') ? 'en' : 'es';
  const isConnected = useSessionStore((s) => Boolean(s.tokens?.accessToken));
  const activeRegistry = useWorkspaceStore((s) => s.activeRegistry);
  const pendingCrossReferences = useWorkspaceStore((s) => s.pendingCrossReferences);
  const setPendingCrossReferences = useWorkspaceStore((s) => s.setPendingCrossReferences);
  const enqueueBundleEntry = useWorkspaceStore((s) => s.enqueueBundleEntry);
  const pushToast = useToastStore((s) => s.push);
  const formatError = useStorageErrorMessage();
  const dropboxFilesQuery = useDropboxFilesQuery();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [doc, setDoc] = useState<CrossReferencesDocument>(() =>
    createEmptyCrossReferencesDocument(),
  );
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<CrossRefTab>('editor');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [loadingFilePath, setLoadingFilePath] = useState<string | null>(null);
  const [isCompiling, setIsCompiling] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [rawJsonImport, setRawJsonImport] = useState('');

  // Stable React keys per entry object without polluting domain types
  const entryKeysRef = useRef(new WeakMap<CrossReferenceEntry, string>());
  const nextEntryKeyRef = useRef(1);
  const getEntryKey = (entry: CrossReferenceEntry): string => {
    let key = entryKeysRef.current.get(entry);
    if (!key) {
      key = `xref-${nextEntryKeyRef.current++}`;
      entryKeysRef.current.set(entry, key);
    }
    return key;
  };

  const isUnmountedRef = useRef(false);
  const pendingConsumedRef = useRef(false);

  useEffect(() => {
    isUnmountedRef.current = false;
    return () => {
      isUnmountedRef.current = true;
    };
  }, []);

  useEffect(() => {
    if (pendingCrossReferences) {
      pendingConsumedRef.current = true;
      const payload = pendingCrossReferences;
      setPendingCrossReferences(null);
      void loadCrossReferencesFromBytes(payload.fileName, payload.bytes)
        .then((loaded) => {
          if (!isUnmountedRef.current) {
            setDoc(loaded);
            pushToast({
              tone: 'success',
              title: t('crossrefs.loadedSuccess'),
              description: payload.fileName,
            });
          }
        })
        .catch((err) => {
          if (!isUnmountedRef.current) {
            pushToast({
              tone: 'error',
              title: t('crossrefs.loadError'),
              description: formatError(err),
            });
          }
        })
        .finally(() => {
          if (!isUnmountedRef.current) setDraftHydrated(true);
        });
      return;
    }

    if (pendingConsumedRef.current || draftHydrated) return;

    void loadModuleDraft<CrossReferencesDocument>('crossreferences', 'current')
      .then((draft) => {
        if (isUnmountedRef.current || pendingConsumedRef.current || !draft?.payload) return;
        setDoc(draft.payload);
      })
      .catch(() => {})
      .finally(() => {
        if (!isUnmountedRef.current) setDraftHydrated(true);
      });
  }, [draftHydrated, pendingCrossReferences, setPendingCrossReferences, pushToast, t, formatError]);

  useEffect(() => {
    if (!draftHydrated) return;
    const timer = window.setTimeout(() => {
      void saveModuleDraft(
        'crossreferences',
        'current',
        doc.info.description || doc.abbreviation,
        doc,
      ).catch(() => {});
    }, 600);
    return () => window.clearTimeout(timer);
  }, [doc, draftHydrated]);

  const cloudCrossRefsFiles = useMemo(
    () =>
      (dropboxFilesQuery.data ?? [])
        .filter((f) => {
          if (f.tag !== 'file') return false;
          const lower = f.name.toLowerCase();
          return (
            lower.endsWith('.crossreferences.zip') ||
            lower.endsWith('.crossreferences.sqlite3') ||
            lower.endsWith('.zip') ||
            lower.endsWith('.sqlite3')
          );
        })
        .sort((a, b) => a.pathDisplay.localeCompare(b.pathDisplay)),
    [dropboxFilesQuery.data],
  );

  const validation = useMemo(() => validateCrossReferencesDocument(doc), [doc]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return doc.entries
      .map((entry, idx) => ({ entry, idx }))
      .filter(({ entry }) => {
        if (!q) return true;
        const srcBook = getBookByNumber(entry.book);
        const dstBook = getBookByNumber(entry.book_to);
        const srcLabel = srcBook ? (lang === 'en' ? srcBook.longNameEn : srcBook.longNameEs).toLowerCase() : '';
        const dstLabel = dstBook ? (lang === 'en' ? dstBook.longNameEn : dstBook.longNameEs).toLowerCase() : '';
        return (
          srcLabel.includes(q) ||
          dstLabel.includes(q) ||
          `${entry.chapter}:${entry.verse}`.includes(q) ||
          `${entry.chapter_to}:${entry.verse_to_start}`.includes(q)
        );
      });
  }, [doc.entries, searchQuery, lang]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedEntries = useMemo(
    () =>
      filteredEntries.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [filteredEntries, currentPage],
  );

  const updateEntry = (idx: number, patch: Partial<CrossReferenceEntry>) => {
    setDoc((prev) => ({
      ...prev,
      entries: prev.entries.map((item, i) => {
        if (i !== idx) return item;
        const next = { ...item, ...patch };
        const existingKey = entryKeysRef.current.get(item);
        if (existingKey) {
          entryKeysRef.current.set(next, existingKey);
        }
        return next;
      }),
    }));
  };

  const addEntry = () => {
    const last = doc.entries[doc.entries.length - 1];
    const nextEntry: CrossReferenceEntry = last
      ? { ...last, verse: last.verse + 1, votes: 100 }
      : {
          book: 10,
          chapter: 1,
          verse: 1,
          verse_end: null,
          book_to: 500,
          chapter_to: 1,
          verse_to_start: 1,
          verse_to_end: null,
          votes: 100,
        };
    setDoc((prev) => ({ ...prev, entries: [...prev.entries, nextEntry] }));
    setPage(Math.ceil((doc.entries.length + 1) / PAGE_SIZE));
  };

  const removeEntry = (idx: number) => {
    setDoc((prev) => ({
      ...prev,
      entries: prev.entries.filter((_, i) => i !== idx),
    }));
  };

  const handleSortEntries = () => {
    setDoc((prev) => ({ ...prev, entries: sortCrossReferenceEntries(prev.entries) }));
  };

  const handleLocalFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const loaded = await loadCrossReferencesFromBytes(file.name, bytes);
      setDoc(loaded);
      pushToast({
        tone: 'success',
        title: t('crossrefs.loadedSuccess'),
        description: file.name,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('crossrefs.loadError'),
        description: formatError(err),
      });
    }
  };

  const handlePickFromDropbox = async (file: CloudFileEntry) => {
    setLoadingFilePath(file.pathLower);
    try {
      const downloaded = await dropboxClient.downloadBinaryFile(file.pathLower);
      setPickerOpen(false);
      const loaded = await loadCrossReferencesFromBytes(file.name, downloaded.bytes);
      setDoc(loaded);
      pushToast({
        tone: 'success',
        title: t('crossrefs.loadedSuccess'),
        description: file.name,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('crossrefs.loadError'),
        description: formatError(err),
      });
    } finally {
      setLoadingFilePath(null);
    }
  };

  const handleDownloadZip = async () => {
    if (!validation.valid) {
      pushToast({ tone: 'error', title: t('crossrefs.publish.validationFailed') });
      return;
    }
    setIsCompiling(true);
    try {
      const compiled = await compileCrossReferencesPackage(doc);
      const blob = new Blob([new Uint8Array(compiled.zipBytes)], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = compiled.zipFileName;
      a.click();
      URL.revokeObjectURL(url);
      pushToast({
        tone: 'success',
        title: t('crossrefs.downloadSuccess'),
        description: compiled.zipFileName,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('crossrefs.loadError'),
        description: formatError(err),
      });
    } finally {
      setIsCompiling(false);
    }
  };

  const handleAddToBundle = async () => {
    if (!validation.valid) {
      pushToast({ tone: 'error', title: t('crossrefs.publish.validationFailed') });
      return;
    }
    setIsCompiling(true);
    try {
      const compiled = await compileCrossReferencesPackage(doc);
      enqueueBundleEntry({
        fileName: compiled.sqliteFileName,
        bytes: compiled.sqliteBytes,
      });
      navigate('/bundles');
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('crossrefs.loadError'),
        description: formatError(err),
      });
    } finally {
      setIsCompiling(false);
    }
  };

  const handleApplyJsonImport = () => {
    try {
      const imported = parseCrossReferencesFromJson(rawJsonImport);
      if (imported.length === 0) {
        pushToast({
          tone: 'warning',
          title: t('crossrefs.importEmpty'),
        });
        return;
      }
      setDoc((prev) => ({ ...prev, entries: imported }));
      setRawJsonImport('');
      setImportOpen(false);
      pushToast({
        tone: 'success',
        title: t('crossrefs.importSuccess', { count: imported.length }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('crossrefs.loadError'),
        description: formatError(err),
      });
    }
  };

  const actionMenuItems: ActionMenuItem[] = [
    {
      id: 'new',
      label: t('crossrefs.actions.new'),
      icon: <FilePlus2 className="size-4" aria-hidden="true" />,
      onSelect: () => setDoc(createEmptyCrossReferencesDocument()),
    },
    {
      id: 'open-local',
      label: t('crossrefs.actions.openLocal'),
      icon: <FileUp className="size-4" aria-hidden="true" />,
      onSelect: () => fileInputRef.current?.click(),
    },
    {
      id: 'open-dropbox',
      label: t('crossrefs.actions.openDropbox'),
      icon: <Cloud className="size-4" aria-hidden="true" />,
      disabled: !isConnected,
      onSelect: () => setPickerOpen(true),
    },
    {
      id: 'import-json',
      label: t('crossrefs.actions.importJson'),
      icon: <FileJson2 className="size-4" aria-hidden="true" />,
      onSelect: () => setImportOpen(true),
    },
    {
      id: 'sort',
      label: t('crossrefs.actions.sort'),
      icon: <ArrowDownUp className="size-4" aria-hidden="true" />,
      onSelect: handleSortEntries,
    },
    {
      id: 'download-zip',
      label: t('crossrefs.actions.downloadZip'),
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
    <div className="space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        accept=".sqlite3,.SQLite3,.zip"
        aria-label={t('crossrefs.actions.openLocal')}
        onChange={(e) => void handleLocalFileChange(e)}
        className="sr-only"
      />

      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              {t('app.nav.crossreferences')}
            </h1>
            <Badge tone="info" className="font-mono">
              {doc.abbreviation || 'crossrefs'}.crossreferences.zip
            </Badge>
            <Badge tone={validation.valid ? 'success' : 'danger'}>
              {validation.valid
                ? t('crossrefs.statusValid')
                : t('crossrefs.statusErrors', { count: validation.errorCount })}
            </Badge>
          </div>
          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
            {t('crossrefs.summaryCount', { count: doc.entries.length })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button variant="secondary" iconPosition="leading" onClick={addEntry}>
            <Plus className="size-4" aria-hidden="true" />
            <span>{t('crossrefs.actions.addEntry')}</span>
          </Button>
          <ActionMenu label={t('common.more')} items={actionMenuItems} />
          <Button
            variant="primary"
            iconPosition="leading"
            disabled={!isConnected || !activeRegistry || !validation.valid}
            onClick={() => setPublishOpen(true)}
          >
            <CloudUpload className="size-4" aria-hidden="true" />
            <span>{t('crossrefs.actions.publish')}</span>
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div role="tablist" className="inline-flex rounded-xl bg-[var(--bg-subtle)] p-1">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'editor'}
          onClick={() => setActiveTab('editor')}
          className={[
            'min-h-10 rounded-lg px-3.5 py-1.5 text-sm font-medium cursor-pointer',
            activeTab === 'editor'
              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-border)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
          ].join(' ')}
        >
          {t('crossrefs.tabs.editor')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'metadata'}
          onClick={() => setActiveTab('metadata')}
          className={[
            'inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium cursor-pointer',
            activeTab === 'metadata'
              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-border)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
          ].join(' ')}
        >
          <SlidersHorizontal className="size-3.5" aria-hidden="true" />
          <span>{t('crossrefs.tabs.metadata')}</span>
        </button>
      </div>

      {/* Validation issues */}
      {validation.issues.length > 0 && (
        <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-3.5">
          <ul className="space-y-1 text-xs">
            {validation.issues.slice(0, 5).map((issue, idx) => (
              <li key={`${issue.code}-${idx}`} className="flex items-center gap-2">
                {issue.code === 'MISSING_DESCRIPTION' ||
                issue.code === 'DUPLICATE_CROSS_REFERENCE' ? (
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
                  {t(`crossrefs.issues.${issue.code}`, { row: (issue.rowIndex ?? 0) + 1 })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {activeTab === 'editor' ? (
        <section className="space-y-4 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 sm:p-5">
          <div className="relative max-w-sm">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder={t('crossrefs.searchPlaceholder')}
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] py-2 pl-9 pr-3 text-base sm:text-sm"
            />
          </div>

          <div className="space-y-3">
            {paginatedEntries.map(({ entry, idx }) => (
              <div
                key={getEntryKey(entry)}
                className="space-y-3 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] p-3"
              >
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-center">
                  {/* Source */}
                  <div className="space-y-2 lg:col-span-5">
                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      {t('crossrefs.fields.source')}
                    </span>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <span className="mb-0.5 block text-[11px] font-medium text-[var(--text-muted)]">
                          {t('plans.columns.book')}
                        </span>
                        <BookCombobox
                          value={entry.book}
                          lang={lang}
                          ariaLabel={t('crossrefs.fields.source')}
                          onChange={(book) => updateEntry(idx, { book })}
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <div>
                          <label className="mb-0.5 block text-[11px] font-medium text-[var(--text-muted)]">
                            {t('crossrefs.fields.chapter')}
                          </label>
                          <input
                            type="number"
                            min={1}
                            aria-label={t('crossrefs.fields.chapter')}
                            value={entry.chapter}
                            onChange={(e) =>
                              updateEntry(idx, { chapter: Math.max(1, Number(e.target.value) || 1) })
                            }
                            className="w-full rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-1.5 text-base sm:text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[11px] font-medium text-[var(--text-muted)]">
                            {t('crossrefs.fields.verseStart')}
                          </label>
                          <input
                            type="number"
                            min={1}
                            aria-label={t('crossrefs.fields.verseStart')}
                            value={entry.verse}
                            onChange={(e) =>
                              updateEntry(idx, { verse: Math.max(1, Number(e.target.value) || 1) })
                            }
                            className="w-full rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-1.5 text-base sm:text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[11px] font-medium text-[var(--text-muted)]">
                            {t('crossrefs.fields.verseEnd')}
                          </label>
                          <input
                            type="number"
                            min={1}
                            placeholder="-"
                            aria-label={t('crossrefs.fields.verseEnd')}
                            value={entry.verse_end ?? ''}
                            onChange={(e) =>
                              updateEntry(idx, {
                                verse_end: e.target.value ? Number(e.target.value) : null,
                              })
                            }
                            className="w-full rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-1.5 text-base sm:text-sm tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="hidden justify-center lg:col-span-1 lg:flex">
                    <ArrowRight className="size-4 text-[var(--text-muted)]" aria-hidden="true" />
                  </div>

                  {/* Target */}
                  <div className="space-y-2 lg:col-span-5">
                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      {t('crossrefs.fields.target')}
                    </span>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div>
                        <span className="mb-0.5 block text-[11px] font-medium text-[var(--text-muted)]">
                          {t('plans.columns.book')}
                        </span>
                        <BookCombobox
                          value={entry.book_to}
                          lang={lang}
                          ariaLabel={t('crossrefs.fields.target')}
                          onChange={(book_to) => updateEntry(idx, { book_to })}
                        />
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <div>
                          <label className="mb-0.5 block text-[11px] font-medium text-[var(--text-muted)]">
                            {t('crossrefs.fields.targetChapter')}
                          </label>
                          <input
                            type="number"
                            min={1}
                            aria-label={t('crossrefs.fields.targetChapter')}
                            value={entry.chapter_to}
                            onChange={(e) =>
                              updateEntry(idx, {
                                chapter_to: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="w-full rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-1.5 text-base sm:text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[11px] font-medium text-[var(--text-muted)]">
                            {t('crossrefs.fields.targetVerseStart')}
                          </label>
                          <input
                            type="number"
                            min={1}
                            aria-label={t('crossrefs.fields.targetVerseStart')}
                            value={entry.verse_to_start}
                            onChange={(e) =>
                              updateEntry(idx, {
                                verse_to_start: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="w-full rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-1.5 text-base sm:text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="mb-0.5 block text-[11px] font-medium text-[var(--text-muted)]">
                            {t('crossrefs.fields.targetVerseEnd')}
                          </label>
                          <input
                            type="number"
                            min={1}
                            placeholder="-"
                            aria-label={t('crossrefs.fields.targetVerseEnd')}
                            value={entry.verse_to_end ?? ''}
                            onChange={(e) =>
                              updateEntry(idx, {
                                verse_to_end: e.target.value ? Number(e.target.value) : null,
                              })
                            }
                            className="w-full rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-1.5 text-base sm:text-sm tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Votes + Delete */}
                  <div className="flex items-end justify-between gap-2 lg:col-span-1 lg:flex-col lg:items-end">
                    <div className="w-24 lg:w-full">
                      <label className="mb-0.5 block text-[11px] font-semibold text-[var(--text-muted)]">
                        {t('crossrefs.fields.votes')}
                      </label>
                      <input
                        type="number"
                        aria-label={t('crossrefs.fields.votes')}
                        value={entry.votes}
                        onChange={(e) => updateEntry(idx, { votes: Number(e.target.value) || 0 })}
                        className="w-full rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2 py-1.5 text-base sm:text-sm tabular-nums"
                      />
                    </div>
                    <Button
                      variant="ghost"
                      aria-label={t('common.delete')}
                      onClick={() => removeEntry(idx)}
                      className="text-[var(--status-danger)]"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[var(--text-secondary)]">
              <span className="tabular-nums">
                {t('common.pagination.pageOf', {
                  page: currentPage,
                  total: totalPages,
                  count: filteredEntries.length,
                })}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  {t('common.pagination.prev')}
                </Button>
                <Button
                  variant="secondary"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  {t('common.pagination.next')}
                </Button>
              </div>
            </div>
          )}

          <Button variant="secondary" iconPosition="leading" onClick={addEntry}>
            <Plus className="size-4" aria-hidden="true" />
            <span>{t('crossrefs.actions.addEntry')}</span>
          </Button>
        </section>
      ) : (
        <CrossReferencesMetadataPanel
          abbreviation={doc.abbreviation}
          info={doc.info}
          onAbbreviationChange={(abbreviation) => setDoc((prev) => ({ ...prev, abbreviation }))}
          onInfoChange={(patch) =>
            setDoc((prev) => ({ ...prev, info: { ...prev.info, ...patch } }))
          }
        />
      )}

      {/* JSON import modal */}
      <ModalDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title={t('crossrefs.importModal.title')}
        description={t('crossrefs.importModal.description')}
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          <textarea
            rows={7}
            value={rawJsonImport}
            onChange={(e) => setRawJsonImport(e.target.value)}
            placeholder='[{"book":10,"chapter":1,"verse":1,"book_to":500,"chapter_to":1,"verse_to_start":1,"verse_to_end":3,"votes":100}]'
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base sm:text-xs"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setImportOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              disabled={!rawJsonImport.trim()}
              onClick={handleApplyJsonImport}
            >
              {t('crossrefs.importModal.apply')}
            </Button>
          </div>
        </div>
      </ModalDialog>

      <DropboxModulePickerModal
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        files={cloudCrossRefsFiles}
        loadingFilePath={loadingFilePath}
        onPick={handlePickFromDropbox}
      />

      <GenericPublishPipelineModal
        open={publishOpen}
        onOpenChange={setPublishOpen}
        title={t('crossrefs.publish.title')}
        description={t('crossrefs.publish.description', {
          registry: activeRegistry?.data.file_name ?? '',
        })}
        successTitle={t('crossrefs.publish.successTitle')}
        onPublish={async ({ updateInfo, activeRegistry: reg, onStepChange }) => {
          const result = await publishModuleToRegistry({
            moduleType: 'crossreferences',
            abbreviation: doc.abbreviation,
            description:
              doc.info.description?.trim() || `${doc.abbreviation}.crossreferences.zip`,
            languageCode: '',
            updateInfo,
            activeRegistry: reg,
            storage: dropboxClient,
            validate: () => {
              if (!validateCrossReferencesDocument(doc).valid) {
                throw new Error(t('crossrefs.publish.validationFailed'));
              }
            },
            compileSqlite: () => compileCrossReferencesSqliteBytes(doc),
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
