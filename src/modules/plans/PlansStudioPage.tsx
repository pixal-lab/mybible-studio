import {
  AlertCircle,
  Archive,
  CalendarDays,
  CheckCircle2,
  Cloud,
  CloudUpload,
  Download,
  FileJson2,
  FilePlus2,
  FolderOpen,
  ListChecks,
  SlidersHorizontal,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
  compilePlanPackage,
  loadPlanFromBytes,
} from '@/application/services/planPackageService';
import { dropboxClient, useSessionStore } from '@/application/stores/useSessionStore';
import { useToastStore } from '@/application/stores/useToastStore';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import {
  applySmartPlanItemPatch,
  calculateNextReading,
  countPlanTotalVerses,
  insertPlanItemRelative,
  type InsertPlanItemMode,
} from '@/domain/mybible/planCalculators';
import {
  exportPlanToJson,
  parsePlanFromJson,
  type PlanImportResult,
} from '@/domain/mybible/planImporter';
import {
  createEmptyPlanDocument,
  createPlanItemId,
  getVersificationProfileFromInfo,
  normalizePlanItemsOrder,
  validatePlanDocument,
  type PlanDocument,
  type PlanReadingItem,
} from '@/domain/mybible/planSchema';
import type { VersificationProfile } from '@/domain/mybible/versification';
import type { CloudFileEntry } from '@/domain/ports/CloudStoragePort';
import {
  loadModuleDraft,
  saveModuleDraft,
} from '@/infrastructure/persistence/moduleDrafts';
import { PlanCalendarPreview } from '@/modules/plans/components/PlanCalendarPreview';
import { MagicImageImportModal } from '@/modules/plans/components/MagicImageImportModal';
import { PlanItemsEditor } from '@/modules/plans/components/PlanItemsEditor';
import { PlanMetadataPanel } from '@/modules/plans/components/PlanMetadataPanel';
import {
  AutoBalanceModal,
  DropboxPlanPickerModal,
  ImportPlanModal,
  PublishPlanPipelineModal,
} from '@/modules/plans/components/PlanModals';
import {
  useDropboxFilesQuery,
  useStorageErrorMessage,
} from '@/modules/registry-studio/hooks/useRegistryWorkspace';
import { ActionMenu, type ActionMenuItem } from '@/ui/primitives/ActionMenu';
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';

type PlansTab = 'items' | 'meta' | 'calendar';

function triggerDownload(bytes: Uint8Array | string, fileName: string, mime: string) {
  const blobPart =
    typeof bytes === 'string'
      ? bytes
      : new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength).slice();
  const blob = new Blob([blobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function PlansStudioPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isConnected = useSessionStore((s) => Boolean(s.tokens?.accessToken));
  const activeRegistry = useWorkspaceStore((s) => s.activeRegistry);
  const pendingPlan = useWorkspaceStore((s) => s.pendingPlan);
  const setPendingPlan = useWorkspaceStore((s) => s.setPendingPlan);
  const enqueueBundleEntry = useWorkspaceStore((s) => s.enqueueBundleEntry);
  const pushToast = useToastStore((s) => s.push);
  const formatError = useStorageErrorMessage();
  const dropboxFilesQuery = useDropboxFilesQuery();

  const [doc, setDoc] = useState<PlanDocument>(() => createEmptyPlanDocument());
  const [versification, setVersification] = useState<VersificationProfile>('RVR60');
  const [activeTab, setActiveTab] = useState<PlansTab>('items');
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [draftHydrated, setDraftHydrated] = useState(false);

  const [autoBalanceOpen, setAutoBalanceOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [magicImageOpen, setMagicImageOpen] = useState(false);
  const [dropboxPickerOpen, setDropboxPickerOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);

  const loadBytesIntoEditor = useCallback(
    async (fileName: string, bytes: Uint8Array) => {
      setLoadingPlan(true);
      try {
        if (fileName.toLowerCase().endsWith('.json')) {
          const text = new TextDecoder().decode(bytes);
          const imported = parsePlanFromJson(text);
          const nextDoc: PlanDocument = {
            abbreviation: imported.abbreviation || fileName.replace(/\.json$/i, ''),
            info: imported.infoPatch ?? {},
            items: imported.items,
          };
          setDoc(nextDoc);
          setVersification(getVersificationProfileFromInfo(nextDoc.info));
        } else {
          const loaded = await loadPlanFromBytes(fileName, bytes);
          setDoc(loaded);
          setVersification(getVersificationProfileFromInfo(loaded.info));
        }
        pushToast({
          tone: 'success',
          title: t('plans.loadedToast'),
          description: fileName,
        });
      } catch (err) {
        pushToast({
          tone: 'error',
          title: t('common.status.error'),
          description: formatError(err),
        });
      } finally {
        setLoadingPlan(false);
      }
    },
    [formatError, pushToast, t],
  );

  const isUnmountedRef = useRef(false);
  const pendingConsumedRef = useRef(false);

  useEffect(() => {
    isUnmountedRef.current = false;
    return () => {
      isUnmountedRef.current = true;
    };
  }, []);

  useEffect(() => {
    if (pendingPlan) {
      pendingConsumedRef.current = true;
      const payload = pendingPlan;
      setPendingPlan(null);
      void loadBytesIntoEditor(payload.fileName, payload.bytes).finally(() => {
        if (!isUnmountedRef.current) setDraftHydrated(true);
      });
      return;
    }

    if (pendingConsumedRef.current || draftHydrated) return;

    void loadModuleDraft<PlanDocument>('plan', 'current')
      .then((draft) => {
        if (isUnmountedRef.current || pendingConsumedRef.current || !draft?.payload) return;
        setDoc(draft.payload);
        setVersification(getVersificationProfileFromInfo(draft.payload.info));
      })
      .catch(() => {})
      .finally(() => {
        if (!isUnmountedRef.current) setDraftHydrated(true);
      });
  }, [draftHydrated, pendingPlan, setPendingPlan, loadBytesIntoEditor]);

  // Debounced autosave draft to IndexedDB
  useEffect(() => {
    if (!draftHydrated) return;
    const timer = window.setTimeout(() => {
      void saveModuleDraft(
        'plan',
        'current',
        doc.info.description || doc.abbreviation,
        doc,
      ).catch(() => {});
    }, 600);
    return () => window.clearTimeout(timer);
  }, [doc, draftHydrated]);

  const handleLocalFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const buffer = await file.arrayBuffer();
    await loadBytesIntoEditor(file.name, new Uint8Array(buffer));
  };

  const handleSelectDropboxPlan = async (entry: CloudFileEntry) => {
    setLoadingPlan(true);
    try {
      const downloaded = await dropboxClient.downloadBinaryFile(entry.pathLower);
      await loadBytesIntoEditor(entry.name, downloaded.bytes);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(err),
      });
      setLoadingPlan(false);
    }
  };

  const validation = useMemo(
    () => validatePlanDocument(doc, versification),
    [doc, versification],
  );

  const errorCount = useMemo(
    () => validation.issues.filter((i) => i.severity === 'error').length,
    [validation.issues],
  );

  const stats = useMemo(() => {
    const uniqueDays = new Set(doc.items.map((i) => i.day)).size;
    const totalVerses = countPlanTotalVerses(doc.items, versification);
    return {
      days: uniqueDays,
      readings: doc.items.length,
      verses: totalVerses,
    };
  }, [doc.items, versification]);

  const handleUpdateItem = (id: string, patch: Partial<PlanReadingItem>) => {
    setDoc((prev) => {
      const updated = prev.items.map((item) =>
        item.id === id ? applySmartPlanItemPatch(item, patch, versification) : item,
      );
      const shouldNormalize = patch.day !== undefined;
      return {
        ...prev,
        items: shouldNormalize ? normalizePlanItemsOrder(updated) : updated,
      };
    });
  };

  const handleAddItemForDay = (day: number) => {
    setDoc((prev) => {
      const dayItems = prev.items.filter((i) => i.day === day);
      const refItem = dayItems[dayItems.length - 1] ?? prev.items[prev.items.length - 1];
      const newItem: PlanReadingItem = {
        id: createPlanItemId(),
        day: Math.max(1, day),
        evening: 0,
        item: 1,
        book_number: refItem ? refItem.book_number : 10,
        start_chapter: 1,
        start_verse: null,
        end_chapter: 1,
        end_verse: null,
      };
      return {
        ...prev,
        items: normalizePlanItemsOrder([...prev.items, newItem]),
      };
    });
  };

  const handleAddItem = () => {
    setDoc((prev) => {
      const last = prev.items[prev.items.length - 1];
      const nextDay = last ? last.day + 1 : 1;
      const newItem: PlanReadingItem = {
        id: createPlanItemId(),
        day: nextDay,
        evening: 0,
        item: 1,
        book_number: last ? last.book_number : 10,
        start_chapter: 1,
        start_verse: null,
        end_chapter: 1,
        end_verse: null,
      };
      return {
        ...prev,
        items: normalizePlanItemsOrder([...prev.items, newItem]),
      };
    });
  };

  const handleAddNextReading = () => {
    setDoc((prev) => {
      const last = prev.items[prev.items.length - 1];
      if (!last) {
        const first: PlanReadingItem = {
          id: createPlanItemId(),
          day: 1,
          evening: 0,
          item: 1,
          book_number: 10,
          start_chapter: 1,
          start_verse: null,
          end_chapter: 1,
          end_verse: null,
        };
        return { ...prev, items: [first] };
      }

      const next = calculateNextReading(last, versification);
      if (!next) {
        pushToast({
          tone: 'info',
          title: t('plans.editor.endOfBibleReached'),
        });
        return prev;
      }

      const newItem: PlanReadingItem = {
        id: createPlanItemId(),
        day: last.day + 1,
        evening: 0,
        item: 1,
        ...next,
      };
      return {
        ...prev,
        items: normalizePlanItemsOrder([...prev.items, newItem]),
      };
    });
  };

  const handleMoveItem = (id: string, direction: 'up' | 'down') => {
    setDoc((prev) => {
      const target = prev.items.find((i) => i.id === id);
      if (!target) return prev;

      const siblingIndices: number[] = [];
      prev.items.forEach((item, index) => {
        if (item.day === target.day && item.evening === target.evening) {
          siblingIndices.push(index);
        }
      });

      const currentPos = siblingIndices.findIndex((idx) => prev.items[idx]?.id === id);
      const swapPos = direction === 'up' ? currentPos - 1 : currentPos + 1;
      if (currentPos < 0 || swapPos < 0 || swapPos >= siblingIndices.length) return prev;

      const idxA = siblingIndices[currentPos]!;
      const idxB = siblingIndices[swapPos]!;
      const nextItems = [...prev.items];
      const itemA = nextItems[idxA];
      const itemB = nextItems[idxB];
      if (!itemA || !itemB) return prev;
      nextItems[idxA] = itemB;
      nextItems[idxB] = itemA;

      return {
        ...prev,
        items: normalizePlanItemsOrder(nextItems),
      };
    });
  };

  const handleDeleteItem = (id: string) => {
    setDoc((prev) => ({
      ...prev,
      items: normalizePlanItemsOrder(prev.items.filter((i) => i.id !== id)),
    }));
  };

  const handleInsertRelative = (anchorId: string, mode: InsertPlanItemMode) => {
    setDoc((prev) => ({
      ...prev,
      items: insertPlanItemRelative(
        prev.items,
        anchorId,
        mode,
        normalizePlanItemsOrder,
      ),
    }));
  };

  const handleApplyImport = (result: PlanImportResult, mode: 'replace' | 'append') => {
    setDoc((prev) => ({
      abbreviation: result.abbreviation || prev.abbreviation,
      info: result.infoPatch ? { ...prev.info, ...result.infoPatch } : prev.info,
      items:
        mode === 'replace'
          ? result.items
          : normalizePlanItemsOrder([...prev.items, ...result.items]),
    }));
    pushToast({
      tone: 'success',
      title: t('plans.import.appliedToast', { count: result.items.length }),
    });
  };

  const handleDownloadZip = async () => {
    if (!validation.valid) {
      pushToast({
        tone: 'error',
        title: t('plans.publish.validationFailed'),
      });
      return;
    }
    try {
      const compiled = await compilePlanPackage(doc);
      triggerDownload(compiled.zipBytes, compiled.zipFileName, 'application/zip');
      pushToast({
        tone: 'success',
        title: t('plans.actions.downloadedZip'),
        description: compiled.zipFileName,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(err),
      });
    }
  };

  const handleAddToBundle = async () => {
    if (!validation.valid) {
      pushToast({
        tone: 'error',
        title: t('plans.publish.validationFailed'),
      });
      return;
    }
    try {
      const compiled = await compilePlanPackage(doc);
      enqueueBundleEntry({
        fileName: compiled.sqliteFileName,
        bytes: compiled.sqliteBytes,
      });
      navigate('/bundles');
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(err),
      });
    }
  };

  const handleExportJson = () => {
    const json = exportPlanToJson(doc);
    triggerDownload(
      json,
      `${doc.abbreviation.trim() || 'plan'}.plan.json`,
      'application/json;charset=utf-8',
    );
  };

  const fileMenuItems: ActionMenuItem[] = [
    {
      id: 'new',
      label: t('plans.actions.newPlan'),
      icon: <FilePlus2 className="size-4" />,
      onSelect: () => {
        setDoc(createEmptyPlanDocument());
        setVersification('RVR60');
      },
    },
    ...(isConnected
      ? [
          {
            id: 'open-dropbox',
            label: t('plans.actions.openDropbox'),
            icon: <Cloud className="size-4" />,
            onSelect: () => setDropboxPickerOpen(true),
          },
        ]
      : []),
    {
      id: 'open-local',
      label: t('plans.actions.openLocal'),
      icon: <FolderOpen className="size-4" />,
      onSelect: () => fileInputRef.current?.click(),
    },
    {
      id: 'download-zip',
      label: t('plans.actions.downloadZip'),
      icon: <Download className="size-4" />,
      dividerBefore: true,
      onSelect: () => {
        void handleDownloadZip();
      },
    },
    {
      id: 'add-to-bundle',
      label: t('bundles.actions.addFromEditor'),
      icon: <Archive className="size-4" />,
      disabled: !validation.valid,
      onSelect: () => {
        void handleAddToBundle();
      },
    },
    {
      id: 'export-json',
      label: t('plans.actions.exportJson'),
      icon: <FileJson2 className="size-4" />,
      onSelect: handleExportJson,
    },
  ];

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept=".zip,.sqlite3,.SQLite3,.json"
        onChange={handleLocalFileChange}
        className="hidden"
      />

      {/* Header */}
      <div className="no-print flex flex-col gap-4 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
              {t('plans.title')}
            </h1>
            <Badge tone={errorCount === 0 ? 'success' : 'danger'}>
              {errorCount === 0 ? (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="size-3" aria-hidden="true" />
                  {t('plans.validation.validBadge')}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1">
                  <AlertCircle className="size-3" aria-hidden="true" />
                  {t('plans.validation.errorCountBadge', { count: errorCount })}
                </span>
              )}
            </Badge>
            {loadingPlan ? (
              <Badge tone="info">{t('common.loading')}</Badge>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-secondary)] tabular-nums">
            <span>
              <strong className="text-[var(--text-primary)]">{doc.abbreviation || '—'}</strong>.plan.zip
            </span>
            <span>·</span>
            <span>
              {stats.days} {t('plans.stats.days')}
            </span>
            <span>·</span>
            <span>
              {stats.readings} {t('plans.stats.readings')}
            </span>
            <span>·</span>
            <span>
              {stats.verses.toLocaleString()} {t('plans.stats.verses')}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <ActionMenu
            label={t('plans.actions.fileMenu')}
            icon={<FolderOpen className="size-4" aria-hidden="true" />}
            variant="secondary"
            items={fileMenuItems}
          />
          {isConnected && activeRegistry ? (
            <Button
              variant="primary"
              onClick={() => setPublishOpen(true)}
            >
              <CloudUpload className="size-4" aria-hidden="true" />
              {t('plans.actions.publishOneClick')}
            </Button>
          ) : (
            <Button
              variant="primary"
              onClick={handleDownloadZip}
            >
              <Download className="size-4" aria-hidden="true" />
              {t('plans.actions.downloadZip')}
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label={t('plans.tabs.ariaLabel')}
        className="no-print inline-flex max-w-full overflow-x-auto rounded-xl bg-[var(--bg-subtle)] p-1"
      >
        {(
          [
            { id: 'items', labelKey: 'plans.tabs.items', icon: ListChecks },
            { id: 'meta', labelKey: 'plans.tabs.meta', icon: SlidersHorizontal },
            { id: 'calendar', labelKey: 'plans.tabs.calendar', icon: CalendarDays },
          ] as const
        ).map(({ id, labelKey, icon: Icon }) => {
          const selected = activeTab === id;
          return (
            <button
              key={id}
              role="tab"
              type="button"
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
              {t(labelKey)}
            </button>
          );
        })}
      </div>

      {/* Tab Panels */}
      {activeTab === 'items' ? (
        <PlanItemsEditor
          items={doc.items}
          versification={versification}
          onUpdateItem={handleUpdateItem}
          onAddItem={handleAddItem}
          onAddItemForDay={handleAddItemForDay}
          onInsertRelative={handleInsertRelative}
          onAddNextReading={handleAddNextReading}
          onMoveItem={handleMoveItem}
          onDeleteItem={handleDeleteItem}
          onOpenAutoBalance={() => setAutoBalanceOpen(true)}
          onOpenImport={() => setImportOpen(true)}
          onOpenMagicImage={() => setMagicImageOpen(true)}
        />
      ) : activeTab === 'meta' ? (
        <PlanMetadataPanel
          doc={doc}
          versification={versification}
          onChangeAbbreviation={(abbr) =>
            setDoc((prev) => ({ ...prev, abbreviation: abbr }))
          }
          onChangeInfoKey={(key, value) =>
            setDoc((prev) => ({
              ...prev,
              info: { ...prev.info, [key]: value },
            }))
          }
          onChangeVersification={setVersification}
        />
      ) : (
        <PlanCalendarPreview doc={doc} />
      )}

      {/* Modals */}
      <AutoBalanceModal
        open={autoBalanceOpen}
        onOpenChange={setAutoBalanceOpen}
        versification={versification}
        onApply={(items) => {
          setDoc((prev) => ({ ...prev, items }));
          pushToast({
            tone: 'success',
            title: t('plans.autoBalance.appliedToast', { count: items.length }),
          });
        }}
      />

      <ImportPlanModal
        open={importOpen}
        onOpenChange={setImportOpen}
        onApply={handleApplyImport}
      />

      <MagicImageImportModal
        open={magicImageOpen}
        onOpenChange={setMagicImageOpen}
        versification={versification}
        onApply={(result, mode, applyMeta) => {
          handleApplyImport(
            applyMeta
              ? result
              : { items: result.items, warnings: result.warnings },
            mode,
          );
        }}
      />

      <DropboxPlanPickerModal
        open={dropboxPickerOpen}
        onOpenChange={setDropboxPickerOpen}
        files={dropboxFilesQuery.data ?? []}
        loading={dropboxFilesQuery.isLoading}
        onSelect={handleSelectDropboxPlan}
      />

      <PublishPlanPipelineModal
        open={publishOpen}
        onOpenChange={setPublishOpen}
        doc={doc}
        versification={versification}
      />
    </div>
  );
}
