import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudUpload,
  Copy,
  Download,
  FilePlus2,
  FileUp,
  FolderOpen,
  MessageSquareText,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  compileCommentariesPackage,
  compileCommentariesSqliteBytes,
  loadCommentariesFromBytes,
} from '@/application/services/commentariesPackageService';
import { publishModuleToRegistry } from '@/application/services/modulePackageService';
import { dropboxClient, useSessionStore } from '@/application/stores/useSessionStore';
import { useToastStore } from '@/application/stores/useToastStore';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import {
  PROTOCANONICAL_BOOKS,
  getBookName,
} from '@/domain/mybible/bibleCatalog';
import {
  applyCommentaryScope,
  compareCommentaryEntries,
  createCommentaryEntryId,
  createEmptyCommentariesDocument,
  formatCommentaryReference,
  inferCommentaryScope,
  isFootnotesMode,
  validateCommentariesDocument,
  type CommentariesDocument,
  type CommentaryEntry,
  type CommentaryScope,
} from '@/domain/mybible/commentariesSchema';
import {
  getBookChapterCount,
  getChapterVerseCount,
  type VersificationProfile,
} from '@/domain/mybible/versification';
import type { CloudFileEntry } from '@/domain/ports/CloudStoragePort';
import {
  loadModuleDraft,
  saveModuleDraft,
} from '@/infrastructure/persistence/moduleDrafts';
import { CommentariesMetadataPanel } from '@/modules/commentaries/components/CommentariesMetadataPanel';
import { BibleLinkModal } from '@/modules/devotions/components/DevotionsModals';
import { DevotionsVisualEditor } from '@/modules/devotions/components/DevotionsVisualEditor';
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

type CommentariesTab = 'editor' | 'metadata';
const PAGE_SIZE = 40;

export function CommentariesStudioPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const locale: 'es' | 'en' = i18n.resolvedLanguage?.startsWith('en') ? 'en' : 'es';

  const isConnected = useSessionStore((s) => Boolean(s.tokens?.accessToken));
  const activeRegistry = useWorkspaceStore((s) => s.activeRegistry);
  const pendingCommentaries = useWorkspaceStore((s) => s.pendingCommentaries);
  const setPendingCommentaries = useWorkspaceStore((s) => s.setPendingCommentaries);
  const enqueueBundleEntry = useWorkspaceStore((s) => s.enqueueBundleEntry);
  const pushToast = useToastStore((s) => s.push);
  const formatError = useStorageErrorMessage();
  const dropboxFilesQuery = useDropboxFilesQuery();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [doc, setDoc] = useState<CommentariesDocument>(() =>
    createEmptyCommentariesDocument(),
  );
  const [profile, setProfile] =
    useState<Extract<VersificationProfile, 'RVR60' | 'KJV'>>('RVR60');
  const [selectedId, setSelectedId] = useState<string>(
    () => doc.entries[0]?.id ?? '',
  );
  const [bookFilter, setBookFilter] = useState<number | '__ALL__'>('__ALL__');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [activeTab, setActiveTab] = useState<CommentariesTab>('editor');

  const [bibleModalOpen, setBibleModalOpen] = useState(false);
  const [pendingInsert, setPendingInsert] = useState<{
    id: number;
    html: string;
  } | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [dropboxPickerOpen, setDropboxPickerOpen] = useState(false);
  const [loadingCloudFilePath, setLoadingCloudFilePath] = useState<
    string | null
  >(null);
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

  // Hydrate from Inspector/Registry payload or IndexedDB draft
  useEffect(() => {
    if (pendingCommentaries) {
      pendingConsumedRef.current = true;
      const payload = pendingCommentaries;
      setPendingCommentaries(null);
      void loadCommentariesFromBytes(payload.fileName, payload.bytes)
        .then((loaded) => {
          if (isUnmountedRef.current) return;
          setDoc(loaded);
          setSelectedId(loaded.entries[0]?.id ?? '');
          setBookFilter('__ALL__');
          setPage(1);
          pushToast({
            tone: 'success',
            title: t('commentaries.toasts.loaded', { name: payload.fileName }),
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

    void loadModuleDraft<CommentariesDocument>('commentaries', 'current')
      .then((draft) => {
        if (
          isUnmountedRef.current ||
          pendingConsumedRef.current ||
          !draft?.payload
        ) {
          return;
        }
        const hydratedEntries = draft.payload.entries.map((entry) => ({
          ...entry,
          id: entry.id || createCommentaryEntryId(),
        }));
        const hydratedDoc: CommentariesDocument = {
          ...draft.payload,
          entries: hydratedEntries,
        };
        setDoc(hydratedDoc);
        setSelectedId(hydratedEntries[0]?.id ?? '');
      })
      .catch(() => {})
      .finally(() => {
        if (!isUnmountedRef.current) setDraftHydrated(true);
      });
  }, [
    draftHydrated,
    formatError,
    pendingCommentaries,
    pushToast,
    setPendingCommentaries,
    t,
  ]);

  // Debounced autosave draft to IndexedDB
  useEffect(() => {
    if (!draftHydrated) return;
    const timer = window.setTimeout(() => {
      void saveModuleDraft(
        'commentaries',
        'current',
        doc.info.description || doc.abbreviation,
        doc,
      ).catch(() => {});
    }, 600);
    return () => window.clearTimeout(timer);
  }, [doc, draftHydrated]);

  const footnotes = isFootnotesMode(doc.info);

  const validation = useMemo(
    () => validateCommentariesDocument(doc, profile, locale),
    [doc, locale, profile],
  );

  const issuesByEntryId = useMemo(() => {
    const map = new Map<string, number>();
    for (const issue of validation.issues) {
      if (issue.entryId) {
        map.set(issue.entryId, (map.get(issue.entryId) ?? 0) + 1);
      }
    }
    return map;
  }, [validation.issues]);

  const cloudCommentariesFiles = useMemo(
    () =>
      (dropboxFilesQuery.data ?? [])
        .filter((f) => {
          if (f.tag !== 'file') return false;
          const lower = f.name.toLowerCase();
          return (
            lower.endsWith('.commentaries.zip') ||
            lower.endsWith('.commentaries.sqlite3') ||
            lower.endsWith('.zip') ||
            lower.endsWith('.sqlite3')
          );
        })
        .sort((a, b) => a.pathDisplay.localeCompare(b.pathDisplay)),
    [dropboxFilesQuery.data],
  );

  const booksWithCounts = useMemo(() => {
    const counts = new Map<number, number>();
    for (const e of doc.entries) {
      counts.set(e.book_number, (counts.get(e.book_number) ?? 0) + 1);
    }
    return counts;
  }, [doc.entries]);

  const filteredEntries = useMemo(() => {
    const term = searchQuery.trim().toLowerCase();
    return doc.entries.filter((entry) => {
      if (bookFilter !== '__ALL__' && entry.book_number !== bookFilter) {
        return false;
      }
      if (!term) return true;
      const ref = formatCommentaryReference(entry, locale, footnotes).toLowerCase();
      return (
        ref.includes(term) ||
        entry.marker.toLowerCase().includes(term) ||
        entry.text.toLowerCase().includes(term)
      );
    });
  }, [bookFilter, doc.entries, footnotes, locale, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedEntries = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredEntries.slice(start, start + PAGE_SIZE);
  }, [filteredEntries, safePage]);

  const activeEntry = useMemo(
    () =>
      doc.entries.find((e) => e.id === selectedId) ??
      filteredEntries[0] ??
      doc.entries[0] ??
      null,
    [doc.entries, filteredEntries, selectedId],
  );

  const activeScope: CommentaryScope = useMemo(
    () => (activeEntry ? inferCommentaryScope(activeEntry, footnotes) : 'verse'),
    [activeEntry, footnotes],
  );

  const activeBookMaxChapters = useMemo(
    () =>
      activeEntry
        ? (getBookChapterCount(activeEntry.book_number, profile) ?? 150)
        : 150,
    [activeEntry, profile],
  );

  const activeChapterFromMaxVerses = useMemo(
    () =>
      activeEntry && activeEntry.chapter_number_from >= 1
        ? (getChapterVerseCount(
            activeEntry.book_number,
            activeEntry.chapter_number_from,
            profile,
          ) ?? 176)
        : 176,
    [activeEntry, profile],
  );

  const activeChapterToMaxVerses = useMemo(() => {
    if (!activeEntry) return 176;
    const targetCh =
      activeEntry.chapter_number_to ?? activeEntry.chapter_number_from;
    if (targetCh < 1) return 176;
    return getChapterVerseCount(activeEntry.book_number, targetCh, profile) ?? 176;
  }, [activeEntry, profile]);

  const updateActiveEntry = (
    updater: (prev: CommentaryEntry) => CommentaryEntry,
  ) => {
    if (!activeEntry) return;
    setDoc((prev) => ({
      ...prev,
      entries: prev.entries.map((item) =>
        item.id === activeEntry.id ? updater(item) : item,
      ),
    }));
  };

  const handleChangeBook = (nextBook: number) => {
    const maxCh = getBookChapterCount(nextBook, profile) ?? 1;
    updateActiveEntry((prev) => {
      if (prev.chapter_number_from === 0 && !footnotes) {
        return { ...prev, book_number: nextBook };
      }
      const nextChFrom = Math.min(Math.max(1, prev.chapter_number_from || 1), maxCh);
      const maxVFrom = getChapterVerseCount(nextBook, nextChFrom, profile) ?? 1;
      const nextVFrom =
        prev.verse_number_from !== null
          ? Math.min(Math.max(1, prev.verse_number_from), maxVFrom)
          : footnotes
            ? 1
            : null;
      return {
        ...prev,
        book_number: nextBook,
        chapter_number_from: nextChFrom,
        verse_number_from: nextVFrom,
        chapter_number_to: null,
        verse_number_to: null,
      };
    });
  };

  const handleAddEntry = () => {
    const base = activeEntry ?? doc.entries[doc.entries.length - 1];
    const bookNum =
      bookFilter !== '__ALL__' ? bookFilter : (base?.book_number ?? 10);
    const maxCh = getBookChapterCount(bookNum, profile) ?? 1;
    let nextCh = base && base.book_number === bookNum ? Math.max(1, base.chapter_number_from || 1) : 1;
    nextCh = Math.min(nextCh, maxCh);
    const maxV = getChapterVerseCount(bookNum, nextCh, profile) ?? 1;
    let nextV =
      base && base.book_number === bookNum && base.chapter_number_from >= 1
        ? (base.verse_number_from ?? 0) + 1
        : 1;
    if (nextV > maxV) {
      if (nextCh < maxCh) {
        nextCh += 1;
        nextV = 1;
      } else {
        nextV = maxV;
      }
    }

    const sameVerseCount = footnotes
      ? doc.entries.filter(
          (e) =>
            e.book_number === bookNum &&
            e.chapter_number_from === nextCh &&
            e.verse_number_from === nextV,
        ).length
      : 0;

    const newEntry: CommentaryEntry = {
      id: createCommentaryEntryId(),
      book_number: bookNum,
      chapter_number_from: nextCh,
      verse_number_from: nextV,
      chapter_number_to: null,
      verse_number_to: null,
      is_preceding: null,
      marker: footnotes ? `[${sameVerseCount + 1}]` : '',
      text: '<p></p>',
    };

    setDoc((prev) => {
      const nextEntries = [...prev.entries, newEntry];
      return { ...prev, entries: nextEntries };
    });
    setSelectedId(newEntry.id);
    const nextFilteredLen = filteredEntries.length + 1;
    setPage(Math.max(1, Math.ceil(nextFilteredLen / PAGE_SIZE)));
  };

  const handleDuplicateActive = () => {
    if (!activeEntry) return;
    const copy: CommentaryEntry = {
      ...activeEntry,
      id: createCommentaryEntryId(),
      marker: footnotes && activeEntry.marker ? `${activeEntry.marker}*` : activeEntry.marker,
    };
    setDoc((prev) => ({
      ...prev,
      entries: [...prev.entries, copy],
    }));
    setSelectedId(copy.id);
  };

  const handleDeleteEntry = (id: string) => {
    if (doc.entries.length <= 1) return;
    const remaining = doc.entries.filter((e) => e.id !== id);
    setDoc((prev) => ({ ...prev, entries: remaining }));
    if (selectedId === id && remaining[0]) {
      setSelectedId(remaining[0].id);
    }
  };

  const handleSortEntries = () => {
    setDoc((prev) => ({
      ...prev,
      entries: [...prev.entries].sort(compareCommentaryEntries),
    }));
    pushToast({
      tone: 'info',
      title: t('commentaries.toasts.sorted'),
    });
  };

  const handleFileInput = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const loaded = await loadCommentariesFromBytes(file.name, bytes);
      setDoc(loaded);
      setSelectedId(loaded.entries[0]?.id ?? '');
      setBookFilter('__ALL__');
      setPage(1);
      pushToast({
        tone: 'success',
        title: t('commentaries.toasts.loaded', { name: file.name }),
      });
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
      const loaded = await loadCommentariesFromBytes(
        downloaded.name,
        downloaded.bytes,
      );
      setDoc(loaded);
      setSelectedId(loaded.entries[0]?.id ?? '');
      setBookFilter('__ALL__');
      setPage(1);
      setDropboxPickerOpen(false);
      pushToast({
        tone: 'success',
        title: t('commentaries.toasts.loaded', { name: downloaded.name }),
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

  const handleDownloadZip = async () => {
    if (!validation.valid) {
      pushToast({
        tone: 'error',
        title: t('commentaries.publish.validationFailed'),
      });
      return;
    }
    setIsCompiling(true);
    try {
      const pkg = await compileCommentariesPackage(doc);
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
        title: t('commentaries.toasts.downloaded', { name: pkg.zipFileName }),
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
      pushToast({
        tone: 'error',
        title: t('commentaries.publish.validationFailed'),
      });
      return;
    }
    setIsCompiling(true);
    try {
      const pkg = await compileCommentariesPackage(doc);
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
      label: t('commentaries.actions.new'),
      icon: <FilePlus2 className="size-4" strokeWidth={1.75} aria-hidden="true" />,
      onSelect: () => {
        const fresh = createEmptyCommentariesDocument();
        setDoc(fresh);
        setSelectedId(fresh.entries[0]?.id ?? '');
        setBookFilter('__ALL__');
        setPage(1);
      },
    },
    {
      id: 'open-local',
      label: t('commentaries.actions.openFile'),
      icon: <FileUp className="size-4" strokeWidth={1.75} aria-hidden="true" />,
      onSelect: () => fileInputRef.current?.click(),
    },
    ...(isConnected
      ? [
          {
            id: 'open-dropbox',
            label: t('commentaries.actions.openDropbox'),
            icon: <Cloud className="size-4" strokeWidth={1.75} aria-hidden="true" />,
            onSelect: () => setDropboxPickerOpen(true),
          },
        ]
      : []),
    {
      id: 'download-zip',
      label: t('commentaries.actions.downloadZip'),
      icon: <Download className="size-4" strokeWidth={1.75} aria-hidden="true" />,
      disabled: isCompiling || !validation.valid,
      onSelect: () => void handleDownloadZip(),
    },
    {
      id: 'add-to-bundle',
      label: t('bundles.actions.addFromEditor'),
      icon: <Archive className="size-4" strokeWidth={1.75} aria-hidden="true" />,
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
              {t('commentaries.title')}
            </h1>
            <Badge tone={validation.errorCount === 0 ? 'success' : 'danger'}>
              {validation.errorCount === 0 ? (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="size-3" strokeWidth={2} aria-hidden="true" />
                  {t('common.validation.validBadge')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <AlertCircle className="size-3" strokeWidth={2} aria-hidden="true" />
                  {t('common.validation.errorCountBadge', {
                    count: validation.errorCount,
                  })}
                </span>
              )}
            </Badge>
            {footnotes && (
              <Badge tone="info">{t('commentaries.meta.modeFootnotesShort')}</Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)] tabular-nums">
            <span>
              <strong className="text-[var(--text-primary)]">
                {doc.abbreviation || '—'}
              </strong>
              .commentaries.zip
            </span>
            <span>·</span>
            <span>{t('commentaries.stats.notes', { count: doc.entries.length })}</span>
            <span>·</span>
            <span className="font-mono uppercase">{doc.info.language || '—'}</span>
            <span>·</span>
            <span className="font-mono">{profile}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <ActionMenu
            label={t('common.actions.fileMenu')}
            icon={<FolderOpen className="size-4" strokeWidth={1.75} aria-hidden="true" />}
            variant="secondary"
            items={fileMenuItems}
          />
          {isConnected && activeRegistry ? (
            <Button
              variant="primary"
              disabled={!validation.valid}
              onClick={() => setPublishOpen(true)}
            >
              <CloudUpload className="size-4" strokeWidth={2} aria-hidden="true" />
              <span>{t('commentaries.actions.publishOneClick')}</span>
            </Button>
          ) : (
            <Button
              variant="primary"
              disabled={isCompiling || !validation.valid}
              onClick={() => void handleDownloadZip()}
            >
              <Download className="size-4" strokeWidth={2} aria-hidden="true" />
              <span>{t('commentaries.actions.downloadZip')}</span>
            </Button>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".sqlite3,.SQLite3,.zip"
        aria-label={t('commentaries.actions.openFile')}
        onChange={(e) => void handleFileInput(e)}
        className="sr-only"
      />

      {/* Pill Tabs */}
      <div
        role="tablist"
        aria-label={t('commentaries.title')}
        className="inline-flex max-w-full overflow-x-auto rounded-xl bg-[var(--bg-subtle)] p-1"
      >
        {(
          [
            {
              id: 'editor',
              labelKey: 'commentaries.tabs.editor',
              icon: MessageSquareText,
            },
            {
              id: 'metadata',
              labelKey: 'commentaries.tabs.metadata',
              icon: SlidersHorizontal,
            },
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
            {validation.issues.slice(0, 5).map((issue, idx) => {
              const isWarning =
                issue.code === 'MISSING_DESCRIPTION' ||
                issue.code === 'EMPTY_COMMENTARY_TEXT' ||
                issue.code === 'FOOTNOTE_MISSING_MARKER';
              return (
                <li
                  key={`${issue.code}-${idx}`}
                  className="flex items-center gap-2"
                >
                  {isWarning ? (
                    <AlertTriangle
                      className="size-4 shrink-0 text-[var(--status-warning)]"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  ) : (
                    <AlertCircle
                      className="size-4 shrink-0 text-[var(--status-danger)]"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  )}
                  <span>
                    {t(`commentaries.issues.${issue.code}`, {
                      ref: issue.refLabel ?? '',
                    })}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Tab: Editor */}
      {activeTab === 'editor' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Sidebar list of entries */}
          <aside
            aria-label={t('commentaries.entriesList.title')}
            className="lg:col-span-4 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                {t('commentaries.entriesList.title')}
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSortEntries}
                  title={t('commentaries.actions.sort')}
                  aria-label={t('commentaries.actions.sort')}
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer transition-[background-color,color] duration-[var(--duration-quick)]"
                >
                  <ArrowUpDown className="size-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
                <Button
                  variant="primary"
                  iconPosition="leading"
                  onClick={handleAddEntry}
                >
                  <Plus className="size-4" strokeWidth={2} aria-hidden="true" />
                  <span>{t('commentaries.entriesList.addNote')}</span>
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2">
              <select
                value={bookFilter === '__ALL__' ? '__ALL__' : String(bookFilter)}
                aria-label={t('commentaries.entriesList.bookFilterLabel')}
                onChange={(e) => {
                  const val = e.target.value;
                  setBookFilter(val === '__ALL__' ? '__ALL__' : Number(val));
                  setPage(1);
                }}
                className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base md:text-xs text-[var(--text-primary)] cursor-pointer"
              >
                <option value="__ALL__">
                  {t('commentaries.entriesList.allBooks', {
                    count: doc.entries.length,
                  })}
                </option>
                {PROTOCANONICAL_BOOKS.map((b) => {
                  const count = booksWithCounts.get(b.bookNumber) ?? 0;
                  const bookLabel = getBookName(b.bookNumber, locale, false);
                  return (
                    <option key={b.bookNumber} value={b.bookNumber}>
                      {count > 0 ? `${bookLabel} (${count})` : bookLabel}
                    </option>
                  );
                })}
              </select>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[var(--text-muted)]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder={t('commentaries.entriesList.searchPlaceholder')}
                  className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] ps-9 pe-3 py-2 text-base md:text-sm text-[var(--text-primary)]"
                />
              </div>
            </div>

            {pagedEntries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-structural)] p-5 text-center text-xs text-[var(--text-muted)]">
                {t('commentaries.entriesList.emptyFilter')}
              </div>
            ) : (
              <ul className="max-h-[440px] overflow-y-auto divide-y divide-[var(--border-structural)] rounded-xl border border-[var(--border-structural)]">
                {pagedEntries.map((entry) => {
                  const isSelected = activeEntry?.id === entry.id;
                  const issueCount = issuesByEntryId.get(entry.id) ?? 0;
                  const plainSnippet = entry.text
                    .replace(/<[^>]+>/g, ' ')
                    .replace(/\s+/g, ' ')
                    .trim();
                  const refLabel = formatCommentaryReference(
                    entry,
                    locale,
                    footnotes,
                  );

                  return (
                    <li key={entry.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(entry.id)}
                        className={[
                          'w-full flex items-center justify-between gap-2 px-3 py-2.5 text-start transition-colors cursor-pointer min-h-[44px]',
                          isSelected
                            ? 'bg-[var(--accent-subtle)] text-[var(--accent-primary)]'
                            : 'hover:bg-[var(--bg-subtle)] text-[var(--text-primary)]',
                        ].join(' ')}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold tabular-nums truncate">
                              {refLabel}
                            </span>
                            {issueCount > 0 && (
                              <AlertTriangle
                                className="size-3.5 shrink-0 text-[var(--status-warning)]"
                                strokeWidth={2}
                                aria-hidden="true"
                              />
                            )}
                          </div>
                          <p className="truncate text-xs text-[var(--text-muted)]">
                            {plainSnippet ||
                              t('commentaries.entriesList.emptySnippet')}
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {totalPages > 1 && (
              <div className="flex items-center justify-between gap-2 pt-1 text-xs text-[var(--text-secondary)] tabular-nums">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label={t('common.pagination.prev')}
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-[var(--border-structural)] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
                <span>
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label={t('common.pagination.next')}
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-[var(--border-structural)] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            )}
          </aside>

          {/* Main editor pane */}
          <section className="lg:col-span-8">
            {activeEntry && (
              <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)] tabular-nums">
                      {formatCommentaryReference(activeEntry, locale, footnotes)}
                    </span>
                    {(issuesByEntryId.get(activeEntry.id) ?? 0) > 0 && (
                      <Badge tone="warning">
                        {t('devotions.editor.hasIssues')}
                      </Badge>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      iconPosition="leading"
                      onClick={handleDuplicateActive}
                    >
                      <Copy className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>{t('commentaries.actions.duplicateNote')}</span>
                    </Button>
                    <button
                      type="button"
                      disabled={doc.entries.length <= 1}
                      onClick={() => handleDeleteEntry(activeEntry.id)}
                      aria-label={t('common.delete')}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--status-danger)] disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Passage & Scope selector */}
                <div className="rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] p-3.5 space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                        {t('plans.columns.book')}
                      </span>
                      <BookCombobox
                        value={activeEntry.book_number}
                        lang={locale}
                        onChange={handleChangeBook}
                        ariaLabel={t('plans.columns.book')}
                      />
                    </div>

                    {!footnotes ? (
                      <div className="space-y-1">
                        <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                          {t('commentaries.fields.scopeLabel')}
                        </span>
                        <div
                          role="radiogroup"
                          aria-label={t('commentaries.fields.scopeLabel')}
                          className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--bg-subtle)] p-1"
                        >
                          {(
                            [
                              {
                                id: 'verse',
                                labelKey: 'commentaries.fields.scopeVerse',
                              },
                              {
                                id: 'chapter',
                                labelKey: 'commentaries.fields.scopeChapter',
                              },
                              {
                                id: 'book',
                                labelKey: 'commentaries.fields.scopeBook',
                              },
                            ] as const
                          ).map((opt) => {
                            const selected = activeScope === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                role="radio"
                                aria-checked={selected}
                                onClick={() =>
                                  updateActiveEntry((prev) =>
                                    applyCommentaryScope(prev, opt.id),
                                  )
                                }
                                className={[
                                  'min-h-9 rounded-lg px-2 py-1 text-xs font-medium cursor-pointer transition-[background-color,color,box-shadow] duration-[var(--duration-quick)]',
                                  selected
                                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-border)]'
                                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                                ].join(' ')}
                              >
                                {t(opt.labelKey)}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <label
                          htmlFor="commentary-footnote-marker"
                          className="block text-xs font-semibold text-[var(--text-secondary)]"
                        >
                          {t('commentaries.fields.marker')}
                        </label>
                        <input
                          id="commentary-footnote-marker"
                          type="text"
                          value={activeEntry.marker}
                          onChange={(e) =>
                            updateActiveEntry((prev) => ({
                              ...prev,
                              marker: e.target.value,
                              chapter_number_to: null,
                              verse_number_to: null,
                            }))
                          }
                          placeholder="[1]"
                          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-base md:text-sm text-[var(--text-primary)]"
                        />
                      </div>
                    )}
                  </div>

                  {/* Coordinates depending on scope / footnotes */}
                  {!footnotes && activeScope === 'book' ? (
                    <p className="text-xs text-[var(--text-secondary)]">
                      {t('commentaries.fields.bookScopeHint')}
                    </p>
                  ) : !footnotes && activeScope === 'chapter' ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label
                          htmlFor="commentary-chapter-only"
                          className="block text-xs font-semibold text-[var(--text-secondary)]"
                        >
                          {t('commentaries.fields.chapterFrom')} (1–
                          {activeBookMaxChapters})
                        </label>
                        <input
                          id="commentary-chapter-only"
                          type="number"
                          min={1}
                          max={activeBookMaxChapters}
                          value={activeEntry.chapter_number_from}
                          onChange={(e) => {
                            const ch = Math.max(
                              1,
                              Math.min(
                                activeBookMaxChapters,
                                Number(e.target.value) || 1,
                              ),
                            );
                            updateActiveEntry((prev) => ({
                              ...prev,
                              chapter_number_from: ch,
                              verse_number_from: 1,
                              chapter_number_to: ch,
                              verse_number_to: null,
                            }));
                          }}
                          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-base md:text-sm tabular-nums"
                        />
                      </div>
                    </div>
                  ) : footnotes ? (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="commentary-fn-chapter"
                          className="block text-xs font-semibold text-[var(--text-secondary)]"
                        >
                          {t('commentaries.fields.chapterFrom')} (1–
                          {activeBookMaxChapters})
                        </label>
                        <input
                          id="commentary-fn-chapter"
                          type="number"
                          min={1}
                          max={activeBookMaxChapters}
                          value={Math.max(1, activeEntry.chapter_number_from)}
                          onChange={(e) => {
                            const ch = Math.max(
                              1,
                              Math.min(
                                activeBookMaxChapters,
                                Number(e.target.value) || 1,
                              ),
                            );
                            const maxV =
                              getChapterVerseCount(
                                activeEntry.book_number,
                                ch,
                                profile,
                              ) ?? 1;
                            updateActiveEntry((prev) => ({
                              ...prev,
                              chapter_number_from: ch,
                              verse_number_from: Math.min(
                                Math.max(1, prev.verse_number_from ?? 1),
                                maxV,
                              ),
                              chapter_number_to: null,
                              verse_number_to: null,
                            }));
                          }}
                          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-base md:text-sm tabular-nums"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="commentary-fn-verse"
                          className="block text-xs font-semibold text-[var(--text-secondary)]"
                        >
                          {t('commentaries.fields.verseFrom')} (1–
                          {activeChapterFromMaxVerses})
                        </label>
                        <input
                          id="commentary-fn-verse"
                          type="number"
                          min={1}
                          max={activeChapterFromMaxVerses}
                          value={activeEntry.verse_number_from ?? 1}
                          onChange={(e) => {
                            const v = Math.max(
                              1,
                              Math.min(
                                activeChapterFromMaxVerses,
                                Number(e.target.value) || 1,
                              ),
                            );
                            updateActiveEntry((prev) => ({
                              ...prev,
                              verse_number_from: v,
                              chapter_number_to: null,
                              verse_number_to: null,
                            }));
                          }}
                          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-base md:text-sm tabular-nums"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div className="space-y-1">
                          <label
                            htmlFor="commentary-ch-from"
                            className="block text-xs font-semibold text-[var(--text-secondary)]"
                          >
                            {t('commentaries.fields.chapterFrom')}
                          </label>
                          <input
                            id="commentary-ch-from"
                            type="number"
                            min={1}
                            max={activeBookMaxChapters}
                            value={Math.max(1, activeEntry.chapter_number_from)}
                            onChange={(e) => {
                              const ch = Math.max(
                                1,
                                Math.min(
                                  activeBookMaxChapters,
                                  Number(e.target.value) || 1,
                                ),
                              );
                              const maxV =
                                getChapterVerseCount(
                                  activeEntry.book_number,
                                  ch,
                                  profile,
                                ) ?? 1;
                              updateActiveEntry((prev) => ({
                                ...prev,
                                chapter_number_from: ch,
                                verse_number_from:
                                  prev.verse_number_from !== null
                                    ? Math.min(prev.verse_number_from, maxV)
                                    : 1,
                                chapter_number_to:
                                  prev.chapter_number_to !== null &&
                                  prev.chapter_number_to < ch
                                    ? ch
                                    : prev.chapter_number_to,
                              }));
                            }}
                            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-base md:text-sm tabular-nums"
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="commentary-v-from"
                            className="block text-xs font-semibold text-[var(--text-secondary)]"
                          >
                            {t('commentaries.fields.verseFrom')}
                          </label>
                          <input
                            id="commentary-v-from"
                            type="number"
                            min={1}
                            max={activeChapterFromMaxVerses}
                            value={activeEntry.verse_number_from ?? 1}
                            onChange={(e) => {
                              const v = Math.max(
                                1,
                                Math.min(
                                  activeChapterFromMaxVerses,
                                  Number(e.target.value) || 1,
                                ),
                              );
                              updateActiveEntry((prev) => ({
                                ...prev,
                                verse_number_from: v,
                              }));
                            }}
                            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-base md:text-sm tabular-nums"
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="commentary-ch-to"
                            className="block text-xs font-semibold text-[var(--text-secondary)]"
                          >
                            {t('commentaries.fields.chapterTo')}
                          </label>
                          <input
                            id="commentary-ch-to"
                            type="number"
                            min={Math.max(1, activeEntry.chapter_number_from)}
                            max={activeBookMaxChapters}
                            value={activeEntry.chapter_number_to ?? ''}
                            placeholder="—"
                            onChange={(e) => {
                              const raw = e.target.value.trim();
                              updateActiveEntry((prev) => ({
                                ...prev,
                                chapter_number_to: raw
                                  ? Math.min(
                                      activeBookMaxChapters,
                                      Math.max(1, Number(raw) || 1),
                                    )
                                  : null,
                                verse_number_to: raw ? prev.verse_number_to : null,
                              }));
                            }}
                            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-base md:text-sm tabular-nums"
                          />
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="commentary-v-to"
                            className="block text-xs font-semibold text-[var(--text-secondary)]"
                          >
                            {t('commentaries.fields.verseTo')}
                          </label>
                          <input
                            id="commentary-v-to"
                            type="number"
                            min={1}
                            max={activeChapterToMaxVerses}
                            value={activeEntry.verse_number_to ?? ''}
                            placeholder="—"
                            onChange={(e) => {
                              const raw = e.target.value.trim();
                              updateActiveEntry((prev) => {
                                if (!raw) {
                                  return {
                                    ...prev,
                                    verse_number_to: null,
                                    chapter_number_to:
                                      prev.chapter_number_to ===
                                      prev.chapter_number_from
                                        ? null
                                        : prev.chapter_number_to,
                                  };
                                }
                                const num = Math.min(
                                  activeChapterToMaxVerses,
                                  Math.max(1, Number(raw) || 1),
                                );
                                return {
                                  ...prev,
                                  chapter_number_to:
                                    prev.chapter_number_to ??
                                    prev.chapter_number_from,
                                  verse_number_to: num,
                                };
                              });
                            }}
                            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-base md:text-sm tabular-nums"
                          />
                        </div>
                      </div>

                      {(activeEntry.chapter_number_to !== null ||
                        activeEntry.verse_number_to !== null) && (
                        <label className="inline-flex min-h-9 items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={activeEntry.is_preceding === 1}
                            onChange={(e) =>
                              updateActiveEntry((prev) => ({
                                ...prev,
                                is_preceding: e.target.checked ? 1 : null,
                              }))
                            }
                            className="size-4 rounded border-[var(--border-structural)]"
                          />
                          <span>{t('commentaries.fields.isPreceding')}</span>
                        </label>
                      )}
                    </div>
                  )}
                </div>

                <DevotionsVisualEditor
                  value={activeEntry.text}
                  onChange={(nextHtml) =>
                    updateActiveEntry((prev) => ({ ...prev, text: nextHtml }))
                  }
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
        <CommentariesMetadataPanel
          abbreviation={doc.abbreviation}
          info={doc.info}
          profile={profile}
          onProfileChange={setProfile}
          onAbbreviationChange={(abbreviation) =>
            setDoc((prev) => ({ ...prev, abbreviation }))
          }
          onInfoChange={(patch) =>
            setDoc((prev) => ({ ...prev, info: { ...prev.info, ...patch } }))
          }
        />
      )}

      <BibleLinkModal
        open={bibleModalOpen}
        onOpenChange={setBibleModalOpen}
        onInsert={(anchor) =>
          setPendingInsert((prev) => ({
            id: (prev?.id ?? 0) + 1,
            html: `${anchor} `,
          }))
        }
      />

      <GenericPublishPipelineModal
        open={publishOpen}
        onOpenChange={setPublishOpen}
        title={t('commentaries.publish.title')}
        description={t('commentaries.publish.description', {
          registry: activeRegistry?.data.file_name ?? '',
        })}
        successTitle={t('commentaries.publish.successTitle')}
        onPublish={async ({ updateInfo, activeRegistry: reg, onStepChange }) => {
          const description =
            doc.info.description?.trim() ||
            `${doc.abbreviation}.commentaries.zip`;
          const result = await publishModuleToRegistry({
            moduleType: 'commentaries',
            abbreviation: doc.abbreviation,
            description,
            languageCode: doc.info.language ?? 'es',
            updateInfo,
            activeRegistry: reg,
            storage: dropboxClient,
            validate: () => {
              if (!validateCommentariesDocument(doc, profile, locale).valid) {
                throw new Error(t('commentaries.publish.validationFailed'));
              }
            },
            compileSqlite: () => compileCommentariesSqliteBytes(doc),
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
        files={cloudCommentariesFiles}
        loadingFilePath={loadingCloudFilePath}
        onPick={handlePickFromDropbox}
      />
    </div>
  );
}
