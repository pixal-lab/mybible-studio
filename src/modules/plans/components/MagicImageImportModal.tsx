import {
  AlertCircle,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Sparkles,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
} from 'react';
import { useTranslation } from 'react-i18next';
import { formatReadingReference } from '@/domain/mybible/planCalculators';
import {
  parsePlanFromOcrText,
  type PlanImportResult,
} from '@/domain/mybible/planImporter';
import { validatePlanItem } from '@/domain/mybible/planSchema';
import type { VersificationProfile } from '@/domain/mybible/versification';
import { extractTextFromPlanImage } from '@/infrastructure/ocr/imagePlanOcrService';
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';
import { ModalDialog } from '@/ui/primitives/ModalDialog';

interface MagicImageImportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  versification: VersificationProfile;
  onApply: (result: PlanImportResult, mode: 'replace' | 'append', applyMeta: boolean) => void;
}

export function MagicImageImportModal({
  open,
  onOpenChange,
  versification,
  onApply,
}: MagicImageImportModalProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith('en') ? 'en' : 'es';
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrText, setOcrText] = useState('');
  const [mode, setMode] = useState<'replace' | 'append'>('replace');
  const [applyMeta, setApplyMeta] = useState(true);

  useEffect(() => {
    return () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
    };
  }, [imageUrl]);

  const processImageFile = useCallback(async (file: Blob) => {
    setImageUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    setOcrRunning(true);
    setOcrProgress(5);
    setOcrError(null);
    try {
      const text = await extractTextFromPlanImage(file, (update) => {
        setOcrProgress(update.progress);
      });
      setOcrText(text);
    } catch (err) {
      setOcrError(err instanceof Error ? err.message : t('plans.magicImage.ocrFailed'));
    } finally {
      setOcrRunning(false);
    }
  }, [t]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) void processImageFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      void processImageFile(file);
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) {
          void processImageFile(blob);
          break;
        }
      }
    }
  };

  const parsed = useMemo(() => {
    if (!ocrText.trim()) return null;
    return parsePlanFromOcrText(ocrText);
  }, [ocrText]);

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t('plans.magicImage.title')}
      description={t('plans.magicImage.description')}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4" onPaste={handlePaste}>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
          className="hidden"
        />

        {/* Dropzone */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[var(--border-structural)] bg-[var(--bg-canvas)] p-5 text-center transition-colors duration-[var(--duration-quick)] hover:border-[var(--accent-primary)]"
        >
          {ocrRunning ? (
            <div className="w-full max-w-xs space-y-2 py-2">
              <div className="flex items-center justify-center gap-2 text-xs font-semibold text-[var(--accent-primary)]">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                <span>{t('plans.magicImage.readingProgress', { progress: ocrProgress })}</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className="h-full bg-[var(--accent-primary)] transition-[width] duration-[var(--duration-quick)]"
                  style={{ width: `${ocrProgress}%` }}
                />
              </div>
            </div>
          ) : (
            <>
              <ImagePlus className="size-7 text-[var(--accent-primary)]" aria-hidden="true" />
              <p className="text-xs text-[var(--text-secondary)]">
                {t('plans.magicImage.dropHint')}
              </p>
              <Button
                variant="secondary"
                onClick={() => fileInputRef.current?.click()}
              >
                <Sparkles className="size-4" aria-hidden="true" />
                {t('plans.magicImage.selectImage')}
              </Button>
            </>
          )}
        </div>

        {ocrError ? (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-[var(--status-danger)]">
            {ocrError}
          </div>
        ) : null}

        {/* Side-by-side Image/Text + Parsed Preview */}
        {(imageUrl || ocrText) ? (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt={t('plans.magicImage.previewAlt')}
                  className="max-h-44 w-full rounded-xl border border-[var(--border-structural)] object-contain bg-white"
                />
              ) : null}
              <label
                htmlFor="ocr-raw-text"
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                {t('plans.magicImage.detectedTextLabel')}
              </label>
              <textarea
                id="ocr-raw-text"
                rows={7}
                value={ocrText}
                onChange={(e) => setOcrText(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] p-2.5 font-mono text-base sm:text-xs text-[var(--text-primary)]"
              />
            </div>

            <div className="flex flex-col space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                <span>{t('plans.magicImage.parsedPreviewTitle')}</span>
                <Badge tone={parsed && parsed.items.length > 0 ? 'success' : 'neutral'}>
                  {parsed?.items.length ?? 0} {t('plans.stats.readings')}
                </Badge>
              </div>

              <div className="max-h-72 flex-1 overflow-y-auto rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] p-2">
                {!parsed || parsed.items.length === 0 ? (
                  <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                    {t('plans.magicImage.noReadingsYet')}
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border-structural)] text-xs">
                    {parsed.items.map((item) => {
                      const errs = validatePlanItem(item, versification).filter(
                        (i) => i.severity === 'error',
                      );
                      return (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-2 px-2 py-1.5"
                        >
                          <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                            {t('plans.calendar.dayLabel', { day: item.day })}
                          </span>
                          <span className="flex-1 truncate text-[var(--text-secondary)]">
                            {formatReadingReference(item, lang, false)}
                          </span>
                          {errs[0] ? (
                            <span
                              className="inline-flex items-center gap-1 text-[var(--status-danger)]"
                              title={t(errs[0].messageKey, errs[0].params)}
                            >
                              <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                            </span>
                          ) : (
                            <CheckCircle2
                              className="size-3.5 shrink-0 text-[var(--status-success)]"
                              aria-hidden="true"
                            />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </div>
        ) : null}

        {/* Options & Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-structural)] pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-1.5">
              <input
                type="radio"
                name="ocr-import-mode"
                checked={mode === 'replace'}
                onChange={() => setMode('replace')}
              />
              {t('plans.import.modeReplace')}
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="radio"
                name="ocr-import-mode"
                checked={mode === 'append'}
                onChange={() => setMode('append')}
              />
              {t('plans.import.modeAppend')}
            </label>
            {parsed?.infoPatch?.description ? (
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={applyMeta}
                  onChange={(e) => setApplyMeta(e.target.checked)}
                />
                {t('plans.magicImage.applyTitle', {
                  title: parsed.infoPatch.description,
                })}
              </label>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              disabled={!parsed || parsed.items.length === 0 || ocrRunning}
              onClick={() => {
                if (!parsed) return;
                onApply(parsed, mode, applyMeta);
                onOpenChange(false);
              }}
            >
              <Sparkles className="size-4" aria-hidden="true" />
              {t('plans.import.apply', { count: parsed?.items.length ?? 0 })}
            </Button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
