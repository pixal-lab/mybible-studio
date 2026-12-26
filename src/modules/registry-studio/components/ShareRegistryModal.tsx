import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  Link2,
  Loader2,
  MessageCircle,
  Printer,
  QrCode,
  Share2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { useToastStore } from '@/application/stores/useToastStore';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import {
  buildRegistryShareMessage,
  evaluateRegistryShareReadiness,
} from '@/domain/mybible/registryShareHelpers';
import { generateQrCodeSvg } from '@/infrastructure/qr/qrCodeSvg';
import {
  useRegistryActions,
  useStorageErrorMessage,
} from '@/modules/registry-studio/hooks/useRegistryWorkspace';
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';
import { ModalDialog } from '@/ui/primitives/ModalDialog';

interface ShareRegistryModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ShareRegistryModal({
  open,
  onOpenChange,
}: ShareRegistryModalProps) {
  const { t, i18n } = useTranslation();
  const uiLang: 'es' | 'en' = i18n.resolvedLanguage?.startsWith('en') ? 'en' : 'es';

  const activeRegistry = useWorkspaceStore((s) => s.activeRegistry);
  const pushToast = useToastStore((s) => s.push);
  const formatError = useStorageErrorMessage();
  const { generateSelfUrl, saveRegistryToDropbox } = useRegistryActions();

  const [messageLang, setMessageLang] = useState<'es' | 'en'>(uiLang);
  const [isPublishingLink, setIsPublishingLink] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedMessage, setCopiedMessage] = useState(false);

  useEffect(() => {
    if (open) {
      setMessageLang(uiLang);
      setCopiedUrl(false);
      setCopiedMessage(false);
    }
  }, [open, uiLang]);

  const readiness = useMemo(
    () =>
      activeRegistry
        ? evaluateRegistryShareReadiness(activeRegistry.data, activeRegistry.isDirty)
        : null,
    [activeRegistry],
  );

  const shareUrl = readiness?.normalizedUrl ?? '';

  const qrSvg = useMemo(() => {
    if (!shareUrl) return '';
    try {
      return generateQrCodeSvg(shareUrl, {
        ecc: 'M',
        margin: 4,
        ariaLabel: t('shareList.qrAriaLabel', {
          name: activeRegistry?.data.description || activeRegistry?.data.file_name || '',
        }),
      });
    } catch {
      return '';
    }
  }, [activeRegistry?.data.description, activeRegistry?.data.file_name, shareUrl, t]);

  const shareMessage = useMemo(
    () =>
      activeRegistry
        ? buildRegistryShareMessage(activeRegistry.data, messageLang)
        : '',
    [activeRegistry, messageLang],
  );

  if (!activeRegistry) {
    return null;
  }

  const listTitle =
    activeRegistry.data.description || activeRegistry.data.file_name;

  const handleActivateAndSave = async () => {
    setIsPublishingLink(true);
    try {
      if (!readiness?.hasUrl || !readiness.isDirectUrl) {
        await generateSelfUrl();
      }
      await saveRegistryToDropbox({ silent: true });
      pushToast({
        tone: 'success',
        title: t('shareList.linkReadyToast'),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(err),
      });
    } finally {
      setIsPublishingLink(false);
    }
  };

  const handleCopyDirectUrl = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopiedUrl(true);
    pushToast({
      tone: 'success',
      title: t('registry.copiedUrl'),
    });
    window.setTimeout(() => setCopiedUrl(false), 1800);
  };

  const handleCopyWhatsAppMessage = async () => {
    if (!shareMessage) return;
    await navigator.clipboard.writeText(shareMessage);
    setCopiedMessage(true);
    pushToast({
      tone: 'success',
      title: t('shareList.copiedMessageToast'),
    });
    window.setTimeout(() => setCopiedMessage(false), 1800);
  };

  const handleNativeShare = async () => {
    if (!shareMessage || typeof navigator.share !== 'function') return;
    try {
      await navigator.share({
        title: listTitle,
        text: shareMessage,
      });
    } catch {
      // Ignore user cancellation
    }
  };

  const handleDownloadQrSvg = () => {
    if (!qrSvg) return;
    const baseName = activeRegistry.data.file_name.replace(/\.registry\.json$/i, '');
    const blob = new Blob([qrSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseName}-mybible-qr.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintSheet = () => {
    document.body.classList.add('printing-share-sheet');
    const cleanup = () => {
      document.body.classList.remove('printing-share-sheet');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    window.setTimeout(cleanup, 1200);
  };

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <>
      <ModalDialog
        open={open}
        onOpenChange={onOpenChange}
        title={t('shareList.title')}
        description={t('shareList.subtitle', { name: listTitle })}
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-5">
          {/* Readiness warning if URL missing or unsaved changes exist */}
          {(!readiness?.hasUrl || !readiness.isDirectUrl || activeRegistry.isDirty) && (
            <div className="flex flex-col gap-3 rounded-xl bg-[var(--status-warning-bg)] p-3.5 text-xs text-[var(--status-warning)] sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="mt-0.5 size-4 shrink-0"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                <span>
                  {!readiness?.hasUrl
                    ? t('shareList.missingUrlWarning')
                    : activeRegistry.isDirty
                      ? t('shareList.unsavedChangesWarning')
                      : t('shareList.nonDirectUrlWarning')}
                </span>
              </div>
              <Button
                variant="primary"
                iconPosition="leading"
                disabled={isPublishingLink}
                onClick={() => void handleActivateAndSave()}
                className="shrink-0"
              >
                {isPublishingLink ? (
                  <Loader2 className="size-4 animate-spin" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <Link2 className="size-4" strokeWidth={2} aria-hidden="true" />
                )}
                <span>{t('shareList.publishAndActivate')}</span>
              </Button>
            </div>
          )}

          {shareUrl && (
            <>
              {/* Top Section: QR Code + Direct URL + Print */}
              <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] p-4 sm:grid-cols-12 sm:items-center">
                <div className="sm:col-span-4 flex flex-col items-center gap-2">
                  {qrSvg ? (
                    <div
                      data-testid="share-registry-qr"
                      className="size-40 overflow-hidden rounded-xl bg-white p-1.5 shadow-[var(--shadow-border)]"
                      dangerouslySetInnerHTML={{ __html: qrSvg }}
                    />
                  ) : (
                    <div className="flex size-40 items-center justify-center rounded-xl border border-dashed border-[var(--border-structural)] text-[var(--text-muted)]">
                      <QrCode className="size-8" strokeWidth={1.5} aria-hidden="true" />
                    </div>
                  )}
                  {qrSvg && (
                    <button
                      type="button"
                      onClick={handleDownloadQrSvg}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-subtle)] cursor-pointer transition-colors"
                    >
                      <Download className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>{t('shareList.downloadQrSvg')}</span>
                    </button>
                  )}
                </div>

                <div className="sm:col-span-8 space-y-3 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      {listTitle}
                    </h3>
                    <Badge tone="info" className="tabular-nums">
                      {t('app.workspace.activeSummaryModules', {
                        count: activeRegistry.data.modules.length,
                      })}
                    </Badge>
                  </div>

                  <div className="space-y-1">
                    <span className="block text-xs font-medium text-[var(--text-secondary)]">
                      {t('shareList.directUrlLabel')}
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={shareUrl}
                        aria-label={t('shareList.directUrlLabel')}
                        onFocus={(e) => e.currentTarget.select()}
                        className="min-w-0 flex-1 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
                      />
                      <Button
                        variant="secondary"
                        iconPosition="leading"
                        onClick={() => void handleCopyDirectUrl()}
                      >
                        {copiedUrl ? (
                          <Check
                            className="size-4 text-[var(--status-success)]"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                        ) : (
                          <Copy className="size-4" strokeWidth={1.75} aria-hidden="true" />
                        )}
                        <span>{t('shareList.copyUrl')}</span>
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      variant="secondary"
                      iconPosition="leading"
                      onClick={handlePrintSheet}
                    >
                      <Printer className="size-4" strokeWidth={1.75} aria-hidden="true" />
                      <span>{t('shareList.printHandout')}</span>
                    </Button>
                  </div>
                </div>
              </div>

              {/* Bottom Section: Ready-to-send WhatsApp / Telegram Message */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="share-whatsapp-message"
                    className="text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    {t('shareList.messageLabel')}
                  </label>
                  <div
                    role="group"
                    aria-label={t('shareList.messageLanguageAria')}
                    className="inline-flex items-center rounded-xl bg-[var(--bg-subtle)] p-0.5"
                  >
                    {(['es', 'en'] as const).map((lng) => {
                      const active = messageLang === lng;
                      return (
                        <button
                          key={lng}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setMessageLang(lng)}
                          className={[
                            'min-h-8 rounded-lg px-2.5 text-xs font-semibold uppercase cursor-pointer transition-[background-color,color,box-shadow] duration-[var(--duration-quick)]',
                            active
                              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-border)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                          ].join(' ')}
                        >
                          {lng}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <textarea
                  id="share-whatsapp-message"
                  rows={7}
                  readOnly
                  value={shareMessage}
                  className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--text-primary)]"
                />

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  {canNativeShare && (
                    <Button
                      variant="secondary"
                      iconPosition="leading"
                      onClick={() => void handleNativeShare()}
                    >
                      <Share2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                      <span>{t('shareList.nativeShare')}</span>
                    </Button>
                  )}
                  <Button
                    variant="primary"
                    iconPosition="leading"
                    onClick={() => void handleCopyWhatsAppMessage()}
                  >
                    {copiedMessage ? (
                      <Check className="size-4" strokeWidth={2} aria-hidden="true" />
                    ) : (
                      <MessageCircle className="size-4" strokeWidth={2} aria-hidden="true" />
                    )}
                    <span>{t('shareList.copyWhatsApp')}</span>
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>
      </ModalDialog>

      {/* Dedicated 1-page printable handout mounted cleanly in body for @media print */}
      {open &&
        shareUrl &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="share-print-portal hidden" aria-hidden="true">
            <div className="mx-auto max-w-2xl space-y-6 p-8 text-[#111827]">
              <div className="border-b border-[#d1d5db] pb-4">
                <h1 className="text-2xl font-bold">{listTitle}</h1>
                <p className="mt-1 text-sm text-[#4b5563]">
                  {t('shareList.printSubtitle')}
                </p>
              </div>

              <div className="flex items-start gap-6">
                {qrSvg && (
                  <div
                    className="size-44 shrink-0 rounded-xl border border-[#d1d5db] bg-white p-2"
                    dangerouslySetInnerHTML={{ __html: qrSvg }}
                  />
                )}
                <div className="space-y-3 text-sm">
                  <p className="font-semibold">{t('shareList.printStepsTitle')}</p>
                  <ol className="list-decimal space-y-1.5 ps-5">
                    <li>{t('shareList.printStep1')}</li>
                    <li>{t('shareList.printStep2')}</li>
                    <li>{t('shareList.printStep3')}</li>
                  </ol>
                </div>
              </div>

              <div className="rounded-xl border border-[#d1d5db] p-3.5 space-y-1">
                <p className="text-xs font-semibold text-[#4b5563]">
                  {t('shareList.directUrlLabel')}
                </p>
                <p className="break-all font-mono text-xs">{shareUrl}</p>
              </div>

              {activeRegistry.data.modules.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#4b5563]">
                    {t('shareList.printIncludedModules', {
                      count: activeRegistry.data.modules.length,
                    })}
                  </p>
                  <ul className="grid grid-cols-2 gap-2 text-xs">
                    {activeRegistry.data.modules.map((m) => (
                      <li
                        key={m.file_name}
                        className="rounded-lg border border-[#e5e7eb] px-2.5 py-1.5"
                      >
                        <span className="font-medium">
                          {m.description || m.file_name}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
