import * as Dialog from '@radix-ui/react-dialog';
import {
  BookOpen,
  CalendarRange,
  CloudOff,
  Database,
  FolderSync,
  LayoutDashboard,
  Menu,
  Moon,
  SearchCheck,
  Sun,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import { useAppStore } from '@/application/stores/useAppStore';

interface NavItemConfig {
  to: string;
  labelKey: string;
  icon: typeof LayoutDashboard;
  disabled?: boolean;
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

      <div className="border-t border-[var(--border-structural)] pt-3 px-2">
        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] font-mono">
          <Database className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="truncate">mybible-studio.pahumada.cl</span>
        </div>
      </div>
    </nav>
  );
}

export function StudioShell({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation();
  const { theme, toggleTheme } = useAppStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentLang = i18n.resolvedLanguage?.startsWith('en') ? 'en' : 'es';

  const handleLanguageSwitch = (lang: 'es' | 'en') => {
    void i18n.changeLanguage(lang);
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header
        className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[var(--border-structural)] bg-[var(--bg-surface)] px-3 md:px-5"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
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

          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-subtle)] text-[var(--accent-primary)]">
              <BookOpen className="size-4" strokeWidth={2} aria-hidden="true" />
            </span>
            <span className="truncate text-base font-semibold tracking-tight">
              {t('app.name')}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div
            className="hidden sm:inline-flex min-h-9 items-center gap-2 rounded-full bg-[var(--bg-subtle)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]"
            title={t('topbar.dropbox.disconnected')}
          >
            <CloudOff className="size-3.5 text-[var(--text-muted)]" strokeWidth={1.75} aria-hidden="true" />
            <span>{t('topbar.dropbox.disconnected')}</span>
          </div>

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
    </div>
  );
}
