import {
  AlertTriangle,
  BookOpen,
  Cloud,
  CloudUpload,
  Copy,
  Download,
  FilePlus2,
  FileUp,
  Moon,
  Plus,
  Search,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  compileDevotionsPackage,
  loadDevotionsFromBytes,
} from '@/application/services/devotionsPackageService';
import { dropboxClient, useSessionStore } from '@/application/stores/useSessionStore';
import { useToastStore } from '@/application/stores/useToastStore';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import {
  buildFragmentMap,
  createEmptyDevotionsDocument,
  validateDevotionsDocument,
  type DevotionDayEntry,
  type DevotionsDocument,
  type DevotionsImportResult,
} from '@/domain/mybible/devotionsSchema';
import type { CloudFileEntry } from '@/domain/ports/CloudStoragePort';
import {
  MYBIBLE_THEME_PALETTES,
  renderMyBibleHtml,
  type MyBiblePreviewTheme,
} from '@/infrastructure/html/mybibleHtmlRenderer';
import {
  loadModuleDraft,
  saveModuleDraft,
} from '@/infrastructure/persistence/moduleDrafts';
import { DevotionsFragmentsPanel } from '@/modules/devotions/components/DevotionsFragmentsPanel';
import { DevotionsMetadataPanel } from '@/modules/devotions/components/DevotionsMetadataPanel';
import {
  BibleLinkModal,
  DevotionsImportModal,
  PublishDevotionsPipelineModal,
} from '@/modules/devotions/components/DevotionsModals';
import { DropboxModulePickerModal } from '@/modules/inspector/components/InspectorModals';
import {
  useDropboxFilesQuery,
  useStorageErrorMessage,
} from '@/modules/registry-studio/hooks/useRegistryWorkspace';
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';

type DevotionsTab = 'editor' | 'fragments' | 'metadata';

export function DevotionsStudioPage() {
  const { t } = useTranslation();
  const isConnected = useSessionStore((s) => Boolean(s.tokens?.accessToken));
  const activeRegistry = useWorkspaceStore((s) => s.activeRegistry);
  const pendingDevotions = useWorkspaceStore((s) => s.pendingDevotions);
  const setPendingDevotions = useWorkspaceStore((s) => s.setPendingDevotions);
  const pushToast = useToastStore((s) => s.push);
  const formatError = useStorageErrorMessage();
  const dropboxFilesQuery = useDropboxFilesQuery();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [doc, setDoc] = useState<DevotionsDocument>(() => createEmptyDevotionsDocument());
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [daySearch, setDaySearch] = useState('');
  const [activeTab, setActiveTab] = useState<DevotionsTab>('editor');
  const [previewTheme, setPreviewTheme] = useState<MyBiblePreviewTheme>('day');

  const [bibleModalOpen, setBibleModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [dropboxPickerOpen, setDropboxPickerOpen] = useState(false);
  const [loadingCloudFilePath, setLoadingCloudFilePath] = useState<string | null>(null);
  const [isCompiling, setIsCompiling] = useState(false);
  const [draftHydrated, setDraftHydrated] = useState(false);

  // Hydrate from Inspector payload or saved IndexedDB draft
  useEffect(() => {
    let cancelled = false;
    if (pendingDevotions) {
      const payload = pendingDevotions;
      setPendingDevotions(null);
      void loadDevotionsFromBytes(payload.fileName, payload.bytes)
        .then((loaded) => {
          if (cancelled) return;
          setDoc(loaded);
          setSelectedDay(loaded.entries[0]?.day ?? 1);
          setDraftHydrated(true);
        })
        .catch((err) => {
          if (cancelled) return;
          pushToast({
            tone: 'error',
            title: t('common.status.error'),
            description: formatError(err),
          });
          setDraftHydrated(true);
        });
      return () => {
        cancelled = true;
      };
    }

    void loadModuleDraft<DevotionsDocument>('devotions', 'current')
      .then((draft) => {
        if (cancelled || !draft?.payload) return;
        setDoc(draft.payload);
        setSelectedDay(draft.payload.entries[0]?.day ?? 1);
      })
      .catch(() => {
        // Ignore IndexedDB unavailability in tests/private mode
      })
      .finally(() => {
        if (!cancelled) setDraftHydrated(true);
      });

    return () => {
      cancelled = true;
    };
  }, [formatError, pendingDevotions, pushToast, setPendingDevotions, t]);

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

  const fragmentMap = useMemo(() => buildFragmentMap(doc.fragments), [doc.fragments]);

  const renderedPreview = useMemo(() => {
    if (!activeEntry) {
      return { sanitizedHtml: '', missingFragmentIds: [], recursiveFragmentIds: [] };
    }
    return renderMyBibleHtml(activeEntry.devotion, {
      theme: previewTheme,
      fragments: fragmentMap,
    });
  }, [activeEntry, fragmentMap, previewTheme]);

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

  const insertSnippetAtCursor = (snippet: string) => {
    if (!activeEntry) return;
    const el = textareaRef.current;
    if (!el) {
      updateActiveEntryHtml(`${activeEntry.devotion}${snippet}`);
      return;
    }
    const start = el.selectionStart ?? activeEntry.devotion.length;
    const end = el.selectionEnd ?? activeEntry.devotion.length;
    const before = activeEntry.devotion.slice(0, start);
    const after = activeEntry.devotion.slice(end);
    updateActiveEntryHtml(`${before}${snippet}${after}`);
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
    setLoadingCloudFilePath(file.pathDisplay);
    try {
      const downloaded = await dropboxClient.downloadBinaryFile(file.pathDisplay);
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
      fragments: result.fragments ?? prev.fragments,
    }));
    setSelectedDay(result.entries[0]?.day ?? 1);
    pushToast({
      tone: 'success',
      title: t('devotions.toasts.imported', { count: result.entries.length }),
    });
  };

  const handleDownloadZip = async () => {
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

  const previewPalette = MYBIBLE_THEME_PALETTES[previewTheme];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              {t('devotions.title')}
            </h1>
            <Badge tone={validation.valid ? 'success' : 'warning'}>
              {t('devotions.summaryBadge', {
                days: doc.entries.length,
                fragments: doc.fragments.length,
              })}
            </Badge>
          </div>
          <p className="max-w-[65ch] text-sm sm:text-base text-[var(--text-secondary)]">
            {t('devotions.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="secondary"
            iconPosition="leading"
            onClick={() => {
              const empty = createEmptyDevotionsDocument();
              setDoc(empty);
              setSelectedDay(1);
            }}
          >
            <FilePlus2 className="size-4" aria-hidden="true" />
            <span>{t('devotions.actions.new')}</span>
          </Button>
          <Button
            variant="secondary"
            iconPosition="leading"
            onClick={() => fileInputRef.current?.click()}
          >
            <FileUp className="size-4" aria-hidden="true" />
            <span>{t('devotions.actions.openFile')}</span>
          </Button>
          {isConnected && (
            <Button
              variant="secondary"
              iconPosition="leading"
              onClick={() => setDropboxPickerOpen(true)}
            >
              <Cloud className="size-4" aria-hidden="true" />
              <span>{t('devotions.actions.openDropbox')}</span>
            </Button>
          )}
          <Button
            variant="secondary"
            iconPosition="leading"
            onClick={() => setImportModalOpen(true)}
          >
            <Upload className="size-4" aria-hidden="true" />
            <span>{t('devotions.actions.import')}</span>
          </Button>
          <Button
            variant="secondary"
            iconPosition="leading"
            disabled={isCompiling}
            onClick={() => void handleDownloadZip()}
          >
            <Download className="size-4" aria-hidden="true" />
            <span>{t('devotions.actions.downloadZip')}</span>
          </Button>
          {isConnected && activeRegistry && (
            <Button
              variant="primary"
              iconPosition="leading"
              onClick={() => setPublishOpen(true)}
            >
              <CloudUpload className="size-4" aria-hidden="true" />
              <span>{t('devotions.actions.publishOneClick')}</span>
            </Button>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".sqlite3,.SQLite3,.zip"
        onChange={(e) => void handleFileInput(e)}
        className="sr-only"
      />

      {/* Tabs */}
      <div
        role="tablist"
        aria-label={t('devotions.title')}
        className="flex flex-wrap gap-1 border-b border-[var(--border-structural)]"
      >
        {(['editor', 'fragments', 'metadata'] as const).map((tab) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab)}
              className={[
                'min-h-[44px] px-4 py-2 text-sm font-medium border-b-2 transition-colors cursor-pointer',
                active
                  ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              ].join(' ')}
            >
              {t(`devotions.tabs.${tab}`)}
            </button>
          );
        })}
      </div>

      {/* Tab: Editor */}
      {activeTab === 'editor' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Day selector sidebar (desktop) / compact selector (mobile) */}
          <aside className="lg:col-span-4 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-3">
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

          {/* Active Day HTML Editor + Live Preview */}
          <section className="lg:col-span-8 space-y-4">
            {activeEntry && (
              <>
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
                        aria-label={t('common.actions.delete')}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--status-danger)] disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Quick HTML & MyBible Toolbar */}
                  <div className="flex flex-wrap items-center gap-1.5 border-y border-[var(--border-structural)] py-2">
                    <Button
                      variant="secondary"
                      onClick={() => insertSnippetAtCursor('<p></p>')}
                    >
                      &lt;p&gt;
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => insertSnippetAtCursor('<h3></h3>')}
                    >
                      &lt;h3&gt;
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => insertSnippetAtCursor('<strong></strong>')}
                    >
                      B
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => insertSnippetAtCursor('<em></em>')}
                    >
                      I
                    </Button>
                    <Button
                      variant="secondary"
                      iconPosition="leading"
                      onClick={() => setBibleModalOpen(true)}
                    >
                      <BookOpen className="size-3.5" aria-hidden="true" />
                      <span>{t('devotions.editor.insertBibleLink')}</span>
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        insertSnippetAtCursor('<font color="%COLOR_RED%"></font>')
                      }
                    >
                      %COLOR_RED%
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        insertSnippetAtCursor('<font color="%COLOR_BLUE%"></font>')
                      }
                    >
                      %COLOR_BLUE%
                    </Button>
                  </div>

                  <textarea
                    ref={textareaRef}
                    rows={8}
                    value={activeEntry.devotion}
                    onChange={(e) => updateActiveEntryHtml(e.target.value)}
                    aria-label={t('devotions.editor.htmlInputLabel')}
                    className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2.5 font-mono text-base md:text-sm text-[var(--text-primary)]"
                  />
                </div>

                {/* Live Sanitized Day/Night Preview */}
                <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      {t('devotions.preview.title')}
                    </h3>
                    <div className="flex items-center gap-1 rounded-xl border border-[var(--border-structural)] p-0.5">
                      <button
                        type="button"
                        onClick={() => setPreviewTheme('day')}
                        className={[
                          'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer',
                          previewTheme === 'day'
                            ? 'bg-[var(--accent-subtle)] text-[var(--accent-primary)]'
                            : 'text-[var(--text-secondary)]',
                        ].join(' ')}
                      >
                        <Sun className="size-3.5" aria-hidden="true" />
                        <span>{t('devotions.preview.dayMode')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewTheme('night')}
                        className={[
                          'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer',
                          previewTheme === 'night'
                            ? 'bg-[var(--accent-subtle)] text-[var(--accent-primary)]'
                            : 'text-[var(--text-secondary)]',
                        ].join(' ')}
                      >
                        <Moon className="size-3.5" aria-hidden="true" />
                        <span>{t('devotions.preview.nightMode')}</span>
                      </button>
                    </div>
                  </div>

                  <div
                    data-testid="devotions-live-preview"
                    style={{
                      backgroundColor: previewPalette.background,
                      color: previewPalette.text,
                    }}
                    className="rounded-xl border border-[var(--border-structural)] p-4 text-sm leading-relaxed space-y-2 [&_a]:underline [&_h3]:text-base [&_h3]:font-semibold"
                    dangerouslySetInnerHTML={{ __html: renderedPreview.sanitizedHtml }}
                  />
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {activeTab === 'fragments' && (
        <DevotionsFragmentsPanel
          fragments={doc.fragments}
          onChange={(fragments) => setDoc((prev) => ({ ...prev, fragments }))}
          onInsertIntoActiveDay={(id) => {
            setActiveTab('editor');
            insertSnippetAtCursor(`<!-- INCLUDE(${id}) -->`);
          }}
        />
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
        onInsert={(anchor) => insertSnippetAtCursor(anchor)}
      />

      <DevotionsImportModal
        open={importModalOpen}
        onOpenChange={setImportModalOpen}
        onApply={handleApplyImport}
      />

      <PublishDevotionsPipelineModal
        open={publishOpen}
        onOpenChange={setPublishOpen}
        doc={doc}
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
