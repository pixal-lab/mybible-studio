import * as Dialog from '@radix-ui/react-dialog';
import {
  BookOpen,
  CalendarRange,
  Cloud,
  CloudOff,
  FolderSync,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  Moon,
  SearchCheck,
  Sun,
  Terminal,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink } from 'react-router-dom';
import { useAppStore } from '@/application/stores/useAppStore';
import { useSessionStore } from '@/application/stores/useSessionStore';
import { useToastStore } from '@/application/stores/useToastStore';
import { ToastStack } from '@/ui/primitives/ToastStack';

interface NavItemConfig {
  to: string;
  labelKey: string;
  icon: typeof LayoutDashboard;
}

const CORE_NAV_ITEMS: readonly NavItemConfig[] = [
  { to: '/', labelKey: 'app.nav.dashboard', icon: LayoutDashboard },
  { to: '/registry', labelKey: 'app.nav.registry', icon: FolderSync },
  { to: '/inspector', labelKey: 'app.nav.inspector', icon: SearchCheck },
];

const STUDIO_NAV_ITEMS: readonly NavItemConfig[] = [
  { to: '/plans', labelKey: 'app.nav.readingPlans', icon: CalendarRange },
];

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation();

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
        <div>
          <p className="px-3 pb-2 text-xs font-semibold text-[var(--text-muted)]">
            {t('app.nav.coreSection')}
          </p>
          <ul className="space-y-1">
            {CORE_NAV_ITEMS.map(({ to, labelKey, icon: Icon }) => (
              <li key={to}>
                <NavLink to={to} end={to === '/'} onClick={onNavigate} className={linkClasses}>
                  <Icon className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">{t(labelKey)}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="px-3 pb-2 text-xs font-semibold text-[var(--text-muted)]">
            {t('app.nav.studioSection')}
          </p>
          <ul className="space-y-1">
            {STUDIO_NAV_ITEMS.map(({ to, labelKey, icon: Icon }) => (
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
            {t('app.nav.futureSection')}
          </p>
          <div className="flex min-h-11 md:min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-sm text-[var(--text-muted)] opacity-75">
            <BookOpen className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span className="truncate">{t('app.nav.devotionsDeferred')}</span>
          </div>
        </div>
      </div>

      <div className="border-t border-[var(--border-structural)] pt-3">
        <NavLink to="/tech" onClick={onNavigate} className={linkClasses}>
          <Terminal className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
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
        className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 md:px-5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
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
                theme === 'dark' ? 'scale-100 opacity-100 blur-0' : 'scale-[0.25] opacity-0 blur-[4px] absolute',
              ].join(' ')}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <Moon
              className={[
                'size-4.5 transition-[opacity,transform,filter] duration-[var(--duration-fast)] ease-[cubic-bezier(0.2,0,0,1)]',
                theme === 'light' ? 'scale-100 opacity-100 blur-0' : 'scale-[0.25] opacity-0 blur-[4px] absolute',
              ].join(' ')}
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </button>
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        <aside className="hidden md:block w-60 shrink-0 border-e border-[var(--border-structural)] bg-[var(--bg-sidebar)]">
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

      <ToastStack />
    </div>
  );
}
