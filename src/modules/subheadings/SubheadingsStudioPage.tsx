import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowDownUp,
  Cloud,
  CloudUpload,
  Download,
  FileJson2,
  FilePlus2,
  FileUp,
  Link2,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { publishModuleToRegistry } from '@/application/services/modulePackageService';
import {
  compileSubheadingsPackage,
  loadSubheadingsFromBytes,
} from '@/application/services/subheadingsPackageService';
import { dropboxClient, useSessionStore } from '@/application/stores/useSessionStore';
import { useToastStore } from '@/application/stores/useToastStore';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import { getBookByNumber } from '@/domain/mybible/bibleCatalog';
import {
  buildSubheadingCrossRefTag,
  createEmptySubheadingsDocument,
  parseSubheadingsFromJson,
  sortSubheadingEntries,
  validateSubheadingsDocument,
  type SubheadingEntry,
  type SubheadingsDocument,
} from '@/domain/mybible/subheadingsSchema';
import type { CloudFileEntry } from '@/domain/ports/CloudStoragePort';
import {
  loadModuleDraft,
  saveModuleDraft,
} from '@/infrastructure/persistence/moduleDrafts';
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

type SubheadingsTab = 'editor' | 'metadata';

export function SubheadingsStudioPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const lang = i18n.language.startsWith('en') ? 'en' : 'es';
  const isConnected = useSessionStore((s) => Boolean(s.tokens?.accessToken));
  const activeRegistry = useWorkspaceStore((s) => s.activeRegistry);
  const pendingSubheadings = useWorkspaceStore((s) => s.pendingSubheadings);
  const setPendingSubheadings = useWorkspaceStore((s) => s.setPendingSubheadings);
  const enqueueBundleEntry = useWorkspaceStore((s) => s.enqueueBundleEntry);
  const pushToast = useToastStore((s) => s.push);
  const formatError = useStorageErrorMessage();
  const dropboxFilesQuery = useDropboxFilesQuery();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [doc, setDoc] = useState<SubheadingsDocument>(() => createEmptySubheadingsDocument());
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<SubheadingsTab>('editor');
  const [searchQuery, setSearchQuery] = useState('');

  const [pickerOpen, setPickerOpen] = useState(false);
  const [loadingFilePath, setLoadingFilePath] = useState<string | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [rawJsonImport, setRawJsonImport] = useState('');

  // Cross-ref <x>book ch:v</x> modal target row index
  const [xRefRowIndex, setXRefRowIndex] = useState<number | null>(null);
  const [xRefBook, setXRefBook] = useState(10);
  const [xRefChapter, setXRefChapter] = useState(1);
  const [xRefVerse, setXRefVerse] = useState(1);

  useEffect(() => {
    let cancelled = false;
    if (pendingSubheadings) {
      const payload = pendingSubheadings;
      setPendingSubheadings(null);
      void loadSubheadingsFromBytes(payload.fileName, payload.bytes)
        .then((loaded) => {
          if (!cancelled) {
            setDoc(loaded);
            pushToast({
              tone: 'success',
              title: t('subheadings.loadedSuccess'),
              description: payload.fileName,
            });
          }
        })
        .catch((err) => {
          if (!cancelled) {
            pushToast({
              tone: 'error',
              title: t('subheadings.loadError'),
              description: formatError(err),
            });
          }
        })
        .finally(() => {
          if (!cancelled) setDraftHydrated(true);
        });
      return () => {
        cancelled = true;
      };
    }

    void loadModuleDraft<SubheadingsDocument>('subheadings', 'current')
      .then((draft) => {
        if (cancelled || !draft?.payload) return;
        setDoc(draft.payload);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setDraftHydrated(true);
      });

    return () => {
      cancelled = true;
    };
  }, [pendingSubheadings, setPendingSubheadings, pushToast, t, formatError]);

  useEffect(() => {
    if (!draftHydrated) return;
    const timer = window.setTimeout(() => {
      void saveModuleDraft(
        'subheadings',
        'current',
        doc.info.description || doc.abbreviation,
        doc,
      ).catch(() => {});
    }, 600);
    return () => window.clearTimeout(timer);
  }, [doc, draftHydrated]);

  const validation = useMemo(() => validateSubheadingsDocument(doc), [doc]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return doc.entries
      .map((entry, idx) => ({ entry, idx }))
      .filter(({ entry }) => {
        if (!q) return true;
        const book = getBookByNumber(entry.book_number);
        const bookLabel = book ? (lang === 'en' ? book.longNameEn : book.longNameEs).toLowerCase() : '';
        return (
          entry.subheading.toLowerCase().includes(q) ||
          bookLabel.includes(q) ||
          `${entry.chapter}:${entry.verse}`.includes(q)
        );
      });
  }, [doc.entries, searchQuery, lang]);

  const updateEntry = (idx: number, patch: Partial<SubheadingEntry>) => {
    setDoc((prev) => ({
      ...prev,
      entries: prev.entries.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }));
  };

  const addEntry = () => {
    const last = doc.entries[doc.entries.length - 1];
    const nextEntry: SubheadingEntry = last
      ? {
          book_number: last.book_number,
          chapter: last.chapter,
          verse: last.verse + 1,
          order_if_several: 1,
          subheading: '',
        }
      : {
          book_number: 10,
          chapter: 1,
          verse: 1,
          order_if_several: 1,
          subheading: '',
        };
    setDoc((prev) => ({ ...prev, entries: [...prev.entries, nextEntry] }));
  };

  const removeEntry = (idx: number) => {
    setDoc((prev) => ({
      ...prev,
      entries: prev.entries.filter((_, i) => i !== idx),
    }));
  };

  const handleSortEntries = () => {
    setDoc((prev) => ({ ...prev, entries: sortSubheadingEntries(prev.entries) }));
  };

  const handleLocalFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const loaded = await loadSubheadingsFromBytes(file.name, bytes);
      setDoc(loaded);
      pushToast({
        tone: 'success',
        title: t('subheadings.loadedSuccess'),
        description: file.name,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('subheadings.loadError'),
        description: formatError(err),
      });
    }
  };

  const handlePickFromDropbox = async (file: CloudFileEntry) => {
    setLoadingFilePath(file.pathLower);
    try {
      const downloaded = await dropboxClient.downloadBinaryFile(file.pathLower);
      setPickerOpen(false);
      const loaded = await loadSubheadingsFromBytes(file.name, downloaded.bytes);
      setDoc(loaded);
      pushToast({
        tone: 'success',
        title: t('subheadings.loadedSuccess'),
        description: file.name,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('subheadings.loadError'),
        description: formatError(err),
      });
    } finally {
      setLoadingFilePath(null);
    }
  };

  const handleDownloadZip = async () => {
    if (!validation.valid) {
      pushToast({ tone: 'error', title: t('subheadings.publish.validationFailed') });
      return;
    }
    try {
      const compiled = await compileSubheadingsPackage(doc);
      const blob = new Blob([new Uint8Array(compiled.zipBytes)], { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = compiled.zipFileName;
      a.click();
      URL.revokeObjectURL(url);
      pushToast({
        tone: 'success',
        title: t('subheadings.downloadSuccess'),
        description: compiled.zipFileName,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('subheadings.loadError'),
        description: formatError(err),
      });
    }
  };

  const handleAddToBundle = async () => {
    if (!validation.valid) {
      pushToast({ tone: 'error', title: t('subheadings.publish.validationFailed') });
      return;
    }
    try {
      const compiled = await compileSubheadingsPackage(doc);
      enqueueBundleEntry({
        fileName: compiled.sqliteFileName,
        bytes: compiled.sqliteBytes,
      });
      navigate('/bundles');
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('subheadings.loadError'),
        description: formatError(err),
      });
    }
  };

  const handleInsertXRef = () => {
    if (xRefRowIndex === null) return;
    const tag = buildSubheadingCrossRefTag(xRefBook, xRefChapter, xRefVerse);
    const current = doc.entries[xRefRowIndex]?.subheading ?? '';
    updateEntry(xRefRowIndex, { subheading: current ? `${current} ${tag}` : tag });
    setXRefRowIndex(null);
  };

  const handleApplyJsonImport = () => {
    try {
      const imported = parseSubheadingsFromJson(rawJsonImport);
      if (imported.length === 0) return;
      setDoc((prev) => ({ ...prev, entries: imported }));
      setRawJsonImport('');
      setImportOpen(false);
      pushToast({
        tone: 'success',
        title: t('subheadings.importSuccess', { count: imported.length }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('subheadings.loadError'),
        description: formatError(err),
      });
    }
  };

  const actionMenuItems: ActionMenuItem[] = [
    {
      id: 'new',
      label: t('subheadings.actions.new'),
      icon: <FilePlus2 className="size-4" aria-hidden="true" />,
      onSelect: () => setDoc(createEmptySubheadingsDocument()),
    },
    {
      id: 'open-local',
      label: t('subheadings.actions.openLocal'),
      icon: <FileUp className="size-4" aria-hidden="true" />,
      onSelect: () => fileInputRef.current?.click(),
    },
    {
      id: 'open-dropbox',
      label: t('subheadings.actions.openDropbox'),
      icon: <Cloud className="size-4" aria-hidden="true" />,
      disabled: !isConnected,
      onSelect: () => setPickerOpen(true),
    },
    {
      id: 'import-json',
      label: t('subheadings.actions.importJson'),
      icon: <FileJson2 className="size-4" aria-hidden="true" />,
      onSelect: () => setImportOpen(true),
    },
    {
      id: 'sort',
      label: t('subheadings.actions.sort'),
      icon: <ArrowDownUp className="size-4" aria-hidden="true" />,
      onSelect: handleSortEntries,
    },
    {
      id: 'download-zip',
      label: t('subheadings.actions.downloadZip'),
      icon: <Download className="size-4" aria-hidden="true" />,
      disabled: !validation.valid,
      onSelect: () => void handleDownloadZip(),
    },
    {
      id: 'add-to-bundle',
      label: t('bundles.actions.addFromEditor'),
      icon: <Archive className="size-4" aria-hidden="true" />,
      disabled: !validation.valid,
      onSelect: () => void handleAddToBundle(),
    },
  ];

  return (
    <div className="space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        accept=".sqlite3,.SQLite3,.zip"
        onChange={(e) => void handleLocalFileChange(e)}
        className="hidden"
      />

      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              {t('app.nav.subheadings')}
            </h1>
            <Badge tone="info" className="font-mono">
              {doc.abbreviation || 'subheadings'}.subheadings.zip
            </Badge>
            <Badge tone={validation.valid ? 'success' : 'danger'}>
              {validation.valid
                ? t('subheadings.statusValid')
                : t('subheadings.statusErrors', { count: validation.errorCount })}
            </Badge>
          </div>
          <p className="text-xs text-[var(--text-secondary)] tabular-nums">
            {t('subheadings.summaryCount', { count: doc.entries.length })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button variant="secondary" iconPosition="leading" onClick={addEntry}>
            <Plus className="size-4" aria-hidden="true" />
            <span>{t('subheadings.actions.addEntry')}</span>
          </Button>
          <ActionMenu label={t('common.actions.more')} items={actionMenuItems} />
          <Button
            variant="primary"
            iconPosition="leading"
            disabled={!isConnected || !activeRegistry || !validation.valid}
            onClick={() => setPublishOpen(true)}
          >
            <CloudUpload className="size-4" aria-hidden="true" />
            <span>{t('subheadings.actions.publish')}</span>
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
          {t('subheadings.tabs.editor')}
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
          <span>{t('subheadings.tabs.metadata')}</span>
        </button>
      </div>

      {/* Validation summary */}
      {validation.issues.length > 0 && (
        <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-3.5">
          <ul className="space-y-1 text-xs">
            {validation.issues.slice(0, 5).map((issue, idx) => (
              <li key={`${issue.code}-${idx}`} className="flex items-center gap-2">
                {issue.code.startsWith('MISSING_DESCRIPTION') ||
                issue.code.startsWith('INVALID_FONT_COLOR') ||
                issue.code === 'EMPTY_SUBHEADING' ||
                issue.code === 'X_TAG_WITH_B_PREFIX' ? (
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
                  {t(`subheadings.issues.${issue.code}`, {
                    row: (issue.rowIndex ?? 0) + 1,
                  })}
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
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('subheadings.searchPlaceholder')}
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] py-2 pl-9 pr-3 text-base sm:text-sm"
            />
          </div>

          <div className="hidden md:grid md:grid-cols-12 md:gap-3 md:px-3 md:text-[11px] md:font-semibold md:uppercase md:tracking-wide md:text-[var(--text-muted)]">
            <span className="md:col-span-3">{t('plans.fields.book')}</span>
            <div className="grid grid-cols-3 gap-2 md:col-span-3">
              <span>{t('subheadings.fields.chapter')}</span>
              <span>{t('subheadings.fields.verse')}</span>
              <span>{t('subheadings.fields.order')}</span>
            </div>
            <span className="md:col-span-4">{t('subheadings.fields.subheading')}</span>
            <span className="md:col-span-2 text-right">{t('common.actions.more')}</span>
          </div>

          <div className="space-y-3">
            {filteredEntries.map(({ entry, idx }) => (
              <div
                key={`sub-${idx}`}
                className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] p-3 md:grid-cols-12 md:items-center"
              >
                <div className="md:col-span-3">
                  <BookCombobox
                    value={entry.book_number}
                    lang={lang}
                    ariaLabel={t('app.nav.subheadings')}
                    onChange={(bookNumber) => updateEntry(idx, { book_number: bookNumber })}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 md:col-span-3">
                  <div>
                    <label className="mb-0.5 block text-[11px] font-medium text-[var(--text-muted)] md:hidden">
                      {t('subheadings.fields.chapter')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      aria-label={t('subheadings.fields.chapter')}
                      value={entry.chapter}
                      onChange={(e) =>
                        updateEntry(idx, { chapter: Math.max(1, Number(e.target.value) || 1) })
                      }
                      className="w-full rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-2 text-base sm:text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[11px] font-medium text-[var(--text-muted)] md:hidden">
                      {t('subheadings.fields.verse')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      aria-label={t('subheadings.fields.verse')}
                      value={entry.verse}
                      onChange={(e) =>
                        updateEntry(idx, { verse: Math.max(1, Number(e.target.value) || 1) })
                      }
                      className="w-full rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-2 text-base sm:text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-0.5 block text-[11px] font-medium text-[var(--text-muted)] md:hidden">
                      {t('subheadings.fields.order')}
                    </label>
                    <input
                      type="number"
                      min={0}
                      aria-label={t('subheadings.fields.order')}
                      value={entry.order_if_several}
                      onChange={(e) =>
                        updateEntry(idx, {
                          order_if_several: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-2 text-base sm:text-sm tabular-nums"
                    />
                  </div>
                </div>

                <div className="md:col-span-4">
                  <input
                    type="text"
                    aria-label={t('subheadings.fields.subheading')}
                    value={entry.subheading}
                    placeholder={t('subheadings.fields.subheadingPlaceholder')}
                    onChange={(e) => updateEntry(idx, { subheading: e.target.value })}
                    className="w-full rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 text-base sm:text-sm"
                  />
                </div>

                <div className="flex items-center justify-end gap-1 md:col-span-2">
                  <Button
                    variant="secondary"
                    title={t('subheadings.actions.insertXRef')}
                    onClick={() => {
                      setXRefBook(entry.book_number);
                      setXRefChapter(entry.chapter);
                      setXRefVerse(entry.verse);
                      setXRefRowIndex(idx);
                    }}
                  >
                    <Link2 className="size-4" aria-hidden="true" />
                    <span className="text-xs">&lt;x&gt;</span>
                  </Button>
                  <Button
                    variant="ghost"
                    aria-label={t('common.actions.delete')}
                    onClick={() => removeEntry(idx)}
                    className="text-[var(--status-danger)]"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <Button variant="secondary" iconPosition="leading" onClick={addEntry}>
            <Plus className="size-4" aria-hidden="true" />
            <span>{t('subheadings.actions.addEntry')}</span>
          </Button>
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-4 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 sm:grid-cols-2 sm:p-5">
          <div className="space-y-1.5">
            <label
              htmlFor="sub-abbr"
              className="block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('subheadings.meta.abbreviation')}
            </label>
            <input
              id="sub-abbr"
              type="text"
              value={doc.abbreviation}
              onChange={(e) => setDoc((prev) => ({ ...prev, abbreviation: e.target.value }))}
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base sm:text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="sub-lang"
              className="block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('subheadings.meta.language')}
            </label>
            <input
              id="sub-lang"
              type="text"
              value={doc.info.language ?? ''}
              onChange={(e) =>
                setDoc((prev) => ({ ...prev, info: { ...prev.info, language: e.target.value } }))
              }
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
            />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor="sub-desc"
              className="block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('subheadings.meta.description')}
            </label>
            <input
              id="sub-desc"
              type="text"
              value={doc.info.description ?? ''}
              onChange={(e) =>
                setDoc((prev) => ({
                  ...prev,
                  info: { ...prev.info, description: e.target.value },
                }))
              }
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="sub-color-day"
              className="block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('subheadings.meta.fontColorDay')}
            </label>
            <input
              id="sub-color-day"
              type="text"
              placeholder="#1A365D"
              value={doc.info.font_color_day ?? ''}
              onChange={(e) =>
                setDoc((prev) => ({
                  ...prev,
                  info: { ...prev.info, font_color_day: e.target.value },
                }))
              }
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base sm:text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="sub-color-night"
              className="block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('subheadings.meta.fontColorNight')}
            </label>
            <input
              id="sub-color-night"
              type="text"
              placeholder="#90CDF4"
              value={doc.info.font_color_night ?? ''}
              onChange={(e) =>
                setDoc((prev) => ({
                  ...prev,
                  info: { ...prev.info, font_color_night: e.target.value },
                }))
              }
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base sm:text-sm"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="sub-font-size"
              className="block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('subheadings.meta.fontSize')}
            </label>
            <input
              id="sub-font-size"
              type="text"
              placeholder="+1 / 16"
              value={doc.info.font_size ?? ''}
              onChange={(e) =>
                setDoc((prev) => ({ ...prev, info: { ...prev.info, font_size: e.target.value } }))
              }
              className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm"
            />
          </div>
          <div className="flex flex-wrap items-center gap-4 pt-5">
            <label className="inline-flex items-center gap-2 text-sm text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={doc.info.font_bold === 'true'}
                onChange={(e) =>
                  setDoc((prev) => ({
                    ...prev,
                    info: { ...prev.info, font_bold: e.target.checked ? 'true' : 'false' },
                  }))
                }
              />
              <span>{t('subheadings.meta.fontBold')}</span>
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={doc.info.font_italic === 'true'}
                onChange={(e) =>
                  setDoc((prev) => ({
                    ...prev,
                    info: { ...prev.info, font_italic: e.target.checked ? 'true' : 'false' },
                  }))
                }
              />
              <span>{t('subheadings.meta.fontItalic')}</span>
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={doc.info.right_to_left === 'true'}
                onChange={(e) =>
                  setDoc((prev) => ({
                    ...prev,
                    info: { ...prev.info, right_to_left: e.target.checked ? 'true' : 'false' },
                  }))
                }
              />
              <span>{t('subheadings.meta.rtl')}</span>
            </label>
          </div>
        </section>
      )}

      {/* Insert <x>book chapter:verse</x> modal */}
      <ModalDialog
        open={xRefRowIndex !== null}
        onOpenChange={(open) => {
          if (!open) setXRefRowIndex(null);
        }}
        title={t('subheadings.xRefModal.title')}
        description={t('subheadings.xRefModal.description')}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <BookCombobox
            value={xRefBook}
            lang={lang}
            ariaLabel={t('subheadings.xRefModal.title')}
            onChange={setXRefBook}
          />
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                {t('subheadings.fields.chapter')}
              </label>
              <input
                type="number"
                min={1}
                value={xRefChapter}
                onChange={(e) => setXRefChapter(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                {t('subheadings.fields.verse')}
              </label>
              <input
                type="number"
                min={1}
                value={xRefVerse}
                onChange={(e) => setXRefVerse(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 text-base sm:text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setXRefRowIndex(null)}>
              {t('common.actions.cancel')}
            </Button>
            <Button variant="primary" onClick={handleInsertXRef}>
              {t('subheadings.xRefModal.insert')}
            </Button>
          </div>
        </div>
      </ModalDialog>

      {/* JSON import modal */}
      <ModalDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title={t('subheadings.importModal.title')}
        description={t('subheadings.importModal.description')}
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          <textarea
            rows={7}
            value={rawJsonImport}
            onChange={(e) => setRawJsonImport(e.target.value)}
            placeholder='[{"book_number":10,"chapter":1,"verse":1,"order_if_several":1,"subheading":"La creación"}]'
            className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-base sm:text-xs"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setImportOpen(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              variant="primary"
              disabled={!rawJsonImport.trim()}
              onClick={handleApplyJsonImport}
            >
              {t('subheadings.importModal.apply')}
            </Button>
          </div>
        </div>
      </ModalDialog>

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
        title={t('subheadings.publish.title')}
        description={t('subheadings.publish.description', {
          registry: activeRegistry?.data.file_name ?? '',
        })}
        successTitle={t('subheadings.publish.successTitle')}
        onPublish={async ({ updateInfo, activeRegistry: reg, onStepChange }) => {
          const result = await publishModuleToRegistry({
            moduleType: 'subheadings',
            abbreviation: doc.abbreviation,
            description: doc.info.description?.trim() || `${doc.abbreviation}.subheadings.zip`,
            languageCode: doc.info.language ?? 'es',
            updateInfo,
            activeRegistry: reg,
            storage: dropboxClient,
            validate: () => {
              if (!validateSubheadingsDocument(doc).valid) {
                throw new Error(t('subheadings.publish.validationFailed'));
              }
            },
            compileSqlite: async () => (await compileSubheadingsPackage(doc)).sqliteBytes,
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
