import * as Dialog from '@radix-ui/react-dialog';
import {
  Archive,
  BookHeart,
  BookOpen,
  CalendarRange,
  Check,
  ChevronsUpDown,
  Cloud,
  CloudOff,
  Copy,
  FileJson2,
  FolderSync,
  LayoutDashboard,
  Link2,
  Loader2,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  QrCode,
  SearchCheck,
  Settings2,
  Sun,
  Terminal,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink } from 'react-router-dom';
import { ActiveRegistryController } from '@/app/components/ActiveRegistryController';
import { useAppStore } from '@/application/stores/useAppStore';
import { useSessionStore } from '@/application/stores/useSessionStore';
import { useToastStore } from '@/application/stores/useToastStore';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import {
  useRegistryActions,
  useStorageErrorMessage,
} from '@/modules/registry-studio/hooks/useRegistryWorkspace';
import { ToastStack } from '@/ui/primitives/ToastStack';

interface NavItemConfig {
  to: string;
  labelKey: string;
  icon: typeof LayoutDashboard;
}

const DISTRIBUTION_NAV_ITEMS: readonly NavItemConfig[] = [
  { to: '/registry', labelKey: 'app.nav.registry', icon: FolderSync },
  { to: '/bundles', labelKey: 'app.nav.bundles', icon: Archive },
];

const EDITORS_NAV_ITEMS: readonly NavItemConfig[] = [
  { to: '/plans', labelKey: 'app.nav.readingPlans', icon: CalendarRange },
  { to: '/devotions', labelKey: 'app.nav.devotions', icon: BookHeart },
  { to: '/commentaries', labelKey: 'app.nav.commentaries', icon: MessageSquareText },
];

const GENERAL_NAV_ITEMS: readonly NavItemConfig[] = [
  { to: '/', labelKey: 'app.nav.dashboard', icon: LayoutDashboard },
  { to: '/inspector', labelKey: 'app.nav.inspector', icon: SearchCheck },
];

function ActiveListSwitcher({ onAction }: { onAction?: () => void }) {
  const { t } = useTranslation();
  const isConnected = useSessionStore((s) => Boolean(s.tokens?.accessToken));
  const activeRegistry = useWorkspaceStore((s) => s.activeRegistry);
  const setRegistrySwitcherOpen = useWorkspaceStore((s) => s.setRegistrySwitcherOpen);
  const setListSettingsOpen = useWorkspaceStore((s) => s.setListSettingsOpen);
  const setShareRegistryOpen = useWorkspaceStore((s) => s.setShareRegistryOpen);
  const pushToast = useToastStore((s) => s.push);
  const formatError = useStorageErrorMessage();
  const { generateSelfUrl, saveRegistryToDropbox } = useRegistryActions();
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [isGeneratingUrl, setIsGeneratingUrl] = useState(false);

  const handleCopyUrl = async () => {
    if (!activeRegistry?.data.url) return;
    await navigator.clipboard.writeText(activeRegistry.data.url);
    setCopiedUrl(true);
    pushToast({
      tone: 'success',
      title: t('registry.copiedUrl'),
      description: t('registry.myBibleLinkHint'),
    });
    window.setTimeout(() => setCopiedUrl(false), 1800);
  };

  const handleGenerateUrl = async () => {
    setIsGeneratingUrl(true);
    try {
      await generateSelfUrl();
      await saveRegistryToDropbox({ silent: true });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: t('common.status.error'),
        description: formatError(err),
      });
    } finally {
      setIsGeneratingUrl(false);
    }
  };

  if (!isConnected) {
    return (
      <div className="rounded-xl border border-dashed border-[var(--border-structural)] px-3 py-2.5 text-xs text-[var(--text-muted)]">
        <p className="font-semibold text-[var(--text-secondary)]">
          {t('app.workspace.noActiveList')}
        </p>
        <p className="mt-0.5 leading-snug">{t('app.workspace.connectDropboxFirst')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      <p className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
        {t('app.workspace.activeListLabel')}
      </p>
      <button
        type="button"
        onClick={() => {
          onAction?.();
          setRegistrySwitcherOpen(true);
        }}
        title={t('app.workspace.changeList')}
        className={[
          'flex min-h-12 w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-start cursor-pointer',
          'transition-[background-color,box-shadow,transform] duration-[var(--duration-quick)] active:scale-[0.98]',
          activeRegistry
            ? 'bg-[var(--bg-surface)] shadow-[var(--shadow-border)] hover:shadow-[var(--shadow-border-hover)]'
            : 'border border-dashed border-[var(--accent-primary)]/50 bg-[var(--accent-subtle)]/60 hover:bg-[var(--accent-subtle)]',
        ].join(' ')}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={[
              'inline-flex size-8 shrink-0 items-center justify-center rounded-lg',
              activeRegistry
                ? 'bg-[var(--accent-subtle)] text-[var(--accent-primary)]'
                : 'bg-[var(--bg-surface)] text-[var(--accent-primary)]',
            ].join(' ')}
          >
            <FileJson2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
              {activeRegistry
                ? activeRegistry.data.description || activeRegistry.data.file_name
                : t('app.workspace.noActiveList')}
            </p>
            <p className="truncate font-mono text-[11px] text-[var(--text-muted)]">
              {activeRegistry
                ? activeRegistry.data.file_name
                : t('app.workspace.selectListPrompt')}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {activeRegistry?.isDirty && (
            <span
              title={t('app.workspace.pendingChangesShort')}
              className="size-2 rounded-full bg-[var(--status-warning)]"
            />
          )}
          <ChevronsUpDown
            className="size-4 text-[var(--text-muted)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </div>
      </button>

      {activeRegistry && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={isGeneratingUrl}
            onClick={() =>
              void (activeRegistry.data.url ? handleCopyUrl() : handleGenerateUrl())
            }
            className="flex min-h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer transition-[background-color,color,transform] duration-[var(--duration-quick)] active:scale-[0.98] disabled:opacity-60"
          >
            {isGeneratingUrl ? (
              <Loader2 className="size-3.5 shrink-0 animate-spin" strokeWidth={2} aria-hidden="true" />
            ) : activeRegistry.data.url ? (
              copiedUrl ? (
                <Check className="size-3.5 shrink-0 text-[var(--status-success)]" strokeWidth={2} aria-hidden="true" />
              ) : (
                <Copy className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              )
            ) : (
              <Link2 className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span className="truncate">
              {activeRegistry.data.url
                ? t('registry.copyForMyBible')
                : t('registry.activateForMyBible')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onAction?.();
              setShareRegistryOpen(true);
            }}
            aria-label={t('shareList.openButton')}
            title={t('shareList.openButton')}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent-primary)] cursor-pointer transition-[background-color,color,transform] duration-[var(--duration-quick)] active:scale-[0.96]"
          >
            <QrCode className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              onAction?.();
              setListSettingsOpen(true);
            }}
            aria-label={t('registry.advancedSectionTitle')}
            title={t('registry.advancedSectionTitle')}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer transition-[background-color,color,transform] duration-[var(--duration-quick)] active:scale-[0.96]"
          >
            <Settings2 className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation();
  const activeRegistry = useWorkspaceStore((s) => s.activeRegistry);

  const linkClasses = ({ isActive }: { isActive: boolean }) =>
    [
      'flex min-h-11 md:min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium',
      'transition-[background-color,color] duration-[var(--duration-quick)] ease-[var(--ease-out)]',
      isActive
        ? 'bg-[var(--accent-subtle)] text-[var(--accent-primary)]'
        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]',
    ].join(' ');

  return (
    <nav aria-label={t('app.name')} className="flex h-full flex-col justify-between gap-6 p-3">
      <div className="space-y-6">
        <ActiveListSwitcher onAction={onNavigate} />

        <div>
          <div className="flex items-center justify-between px-3 pb-2">
            <p className="text-xs font-semibold text-[var(--text-muted)]">
              {t('app.nav.distributionSection')}
            </p>
            {!activeRegistry && (
              <span className="size-1.5 rounded-full bg-[var(--text-muted)]/50" aria-hidden="true" />
            )}
          </div>
          <ul className="space-y-1">
            {DISTRIBUTION_NAV_ITEMS.map(({ to, labelKey, icon: Icon }) => (
              <li key={to}>
                <NavLink to={to} onClick={onNavigate} className={linkClasses}>
                  <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">{t(labelKey)}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="px-3 pb-2 text-xs font-semibold text-[var(--text-muted)]">
            {t('app.nav.editorsSection')}
          </p>
          <ul className="space-y-1">
            {EDITORS_NAV_ITEMS.map(({ to, labelKey, icon: Icon }) => (
              <li key={to}>
                <NavLink to={to} onClick={onNavigate} className={linkClasses}>
                  <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">{t(labelKey)}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="px-3 pb-2 text-xs font-semibold text-[var(--text-muted)]">
            {t('app.nav.generalSection')}
          </p>
          <ul className="space-y-1">
            {GENERAL_NAV_ITEMS.map(({ to, labelKey, icon: Icon }) => (
              <li key={to}>
                <NavLink to={to} end={to === '/'} onClick={onNavigate} className={linkClasses}>
                  <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">{t(labelKey)}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="border-t border-[var(--border-structural)] pt-3">
        <NavLink
          to="/tech"
          onClick={onNavigate}
          className={({ isActive }) =>
            [
              'flex min-h-10 items-center gap-2.5 rounded-xl px-3 py-1.5 text-xs font-medium',
              'transition-[background-color,color] duration-[var(--duration-quick)] ease-[var(--ease-out)]',
              isActive
                ? 'bg-[var(--accent-subtle)] text-[var(--accent-primary)]'
                : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]',
            ].join(' ')
          }
        >
          <Terminal className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="truncate">{t('app.nav.techSpecs')}</span>
        </NavLink>
      </div>
    </nav>
  );
}

export function StudioShell({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const { theme, toggleTheme } = useAppStore();
  const tokens = useSessionStore((s) => s.tokens);
  const account = useSessionStore((s) => s.account);
  const isConnecting = useSessionStore((s) => s.isConnecting);
  const authError = useSessionStore((s) => s.authError);
  const connect = useSessionStore((s) => s.connect);
  const disconnect = useSessionStore((s) => s.disconnect);
  const clearError = useSessionStore((s) => s.clearError);
  const loadAccountProfile = useSessionStore((s) => s.loadAccountProfile);
  const pushToast = useToastStore((s) => s.push);
  const activeRegistry = useWorkspaceStore((s) => s.activeRegistry);
  const setRegistrySwitcherOpen = useWorkspaceStore((s) => s.setRegistrySwitcherOpen);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentLang = i18n.resolvedLanguage?.startsWith('en') ? 'en' : 'es';
  const isConnected = Boolean(tokens?.accessToken);

  useEffect(() => {
    if (tokens && !account) {
      void loadAccountProfile();
    }
  }, [tokens, account, loadAccountProfile]);

  useEffect(() => {
    if (authError) {
      pushToast({
        tone: 'error',
        title: t('dropbox.errors.authFailed'),
        description: authError,
      });
      clearError();
    }
  }, [authError, clearError, pushToast, t]);

  const handleLanguageSwitch = (lang: 'es' | 'en') => {
    void i18n.changeLanguage(lang);
  };

  const handleDisconnect = () => {
    disconnect();
    pushToast({ tone: 'info', title: t('dropbox.disconnectedToast') });
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header
        className="no-print sticky top-0 z-30 flex min-h-14 items-center justify-between gap-2 border-b border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 py-1.5 md:px-5"
        style={{ paddingTop: 'calc(0.375rem + env(safe-area-inset-top))' }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Dialog.Root open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <Dialog.Trigger asChild>
              <button
                type="button"
                aria-label={t('app.nav.openMenu')}
                className="inline-flex size-11 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] md:hidden transition-[background-color,color] duration-[var(--duration-quick)]"
              >
                <Menu className="size-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </Dialog.Trigger>

            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-40 bg-black/45 md:hidden" />
              <Dialog.Content
                aria-describedby={undefined}
                className="fixed inset-y-0 start-0 z-50 flex w-72 max-w-[85vw] flex-col border-e border-[var(--border-structural)] bg-[var(--bg-sidebar)] shadow-[var(--shadow-elevated)] md:hidden"
              >
                <div className="flex h-14 items-center justify-between border-b border-[var(--border-structural)] px-4">
                  <Dialog.Title className="text-sm font-semibold text-[var(--text-primary)]">
                    {t('app.name')}
                  </Dialog.Title>
                  <Dialog.Close asChild>
                    <button
                      type="button"
                      aria-label={t('app.nav.closeMenu')}
                      className="inline-flex size-11 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                    >
                      <X className="size-5" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </Dialog.Close>
                </div>
                <div className="flex-1 overflow-y-auto">
                  <SidebarContent onNavigate={() => setMobileMenuOpen(false)} />
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>

          <Link to="/" className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-none">
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-subtle)] text-[var(--accent-primary)]">
              <BookOpen className="size-4" strokeWidth={2} aria-hidden="true" />
            </span>
            <span className="truncate text-base font-semibold tracking-tight">
              {t('app.name')}
            </span>
          </Link>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {isConnected && (
            <button
              type="button"
              onClick={() => setRegistrySwitcherOpen(true)}
              title={t('app.workspace.changeList')}
              className="inline-flex md:hidden min-h-10 max-w-32 items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--accent-subtle)] hover:text-[var(--accent-primary)] cursor-pointer transition-[background-color,color,transform] duration-[var(--duration-quick)] active:scale-[0.96]"
            >
              <FileJson2
                className="size-3.5 shrink-0 text-[var(--accent-primary)]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="truncate font-mono">
                {activeRegistry
                  ? activeRegistry.data.file_name
                  : t('app.workspace.selectListShort')}
              </span>
              <ChevronsUpDown
                className="size-3 shrink-0 text-[var(--text-muted)]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </button>
          )}

          {isConnected ? (
            <div className="inline-flex items-center gap-1 rounded-full bg-[var(--status-success-bg)] ps-3 pe-1 py-1 text-xs font-medium text-[var(--status-success)]">
              <Cloud className="size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
              <span className="hidden sm:inline max-w-36 truncate">
                {account?.displayName ?? t('topbar.dropbox.connected')}
              </span>
              <button
                type="button"
                onClick={handleDisconnect}
                aria-label={t('topbar.dropbox.disconnect')}
                title={t('topbar.dropbox.disconnect')}
                className="inline-flex size-8 items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              >
                <LogOut className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void connect()}
              disabled={isConnecting}
              className="inline-flex min-h-10 sm:min-h-9 items-center gap-1.5 rounded-full bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--accent-subtle)] hover:text-[var(--accent-primary)] cursor-pointer transition-[background-color,color,transform] duration-[var(--duration-quick)] active:not-disabled:scale-[0.96] disabled:opacity-60"
            >
              {isConnecting ? (
                <Loader2 className="size-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
              ) : (
                <CloudOff className="size-3.5 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span className="sm:hidden">
                {isConnecting ? t('topbar.dropbox.connecting') : t('topbar.dropbox.connectShort')}
              </span>
              <span className="hidden sm:inline">
                {isConnecting ? t('topbar.dropbox.connecting') : t('topbar.dropbox.connect')}
              </span>
            </button>
          )}

          <div
            role="group"
            aria-label={t('topbar.languageLabel')}
            className="inline-flex items-center rounded-xl bg-[var(--bg-subtle)] p-1"
          >
            {(['es', 'en'] as const).map((lng) => {
              const active = currentLang === lng;
              return (
                <button
                  key={lng}
                  type="button"
                  onClick={() => handleLanguageSwitch(lng)}
                  aria-pressed={active}
                  className={[
                    'min-h-9 md:min-h-8 min-w-10 rounded-lg px-2.5 text-xs font-semibold uppercase cursor-pointer',
                    'transition-[background-color,color,box-shadow] duration-[var(--duration-quick)] ease-[var(--ease-smooth-out)]',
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

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? t('topbar.themeToLight') : t('topbar.themeToDark')}
            className="relative inline-flex size-11 md:size-10 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer transition-[background-color,color,transform] duration-[var(--duration-quick)] active:scale-[0.96]"
          >
            <Sun
              className={[
                'size-4.5 transition-[opacity,transform,filter] duration-[var(--duration-fast)] ease-[cubic-bezier(0.2,0,0,1)]',
                theme === 'dark' ? 'scale-100 opacity-100 blur-0' : 'scale-[0.25] opacity-0 blur-[var(--blur-medium)] absolute',
              ].join(' ')}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <Moon
              className={[
                'size-4.5 transition-[opacity,transform,filter] duration-[var(--duration-fast)] ease-[cubic-bezier(0.2,0,0,1)]',
                theme === 'light' ? 'scale-100 opacity-100 blur-0' : 'scale-[0.25] opacity-0 blur-[var(--blur-medium)] absolute',
              ].join(' ')}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        <aside className="no-print hidden md:block w-60 shrink-0 border-e border-[var(--border-structural)] bg-[var(--bg-sidebar)]">
          <div className="sticky top-14 h-[calc(100dvh-3.5rem)] overflow-y-auto">
            <SidebarContent />
          </div>
        </aside>

        <main
          className="flex-1 min-w-0 px-4 py-5 sm:px-6 md:px-8 md:py-7"
          style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
        >
          <div className="mx-auto w-full max-w-6xl min-w-0">{children}</div>
        </main>
      </div>

      <ActiveRegistryController />
      <ToastStack />
    </div>
  );
}
