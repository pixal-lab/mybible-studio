import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ArrowRight, CalendarRange, FolderSync, SearchCheck } from 'lucide-react';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { useSessionStore } from '@/application/stores/useSessionStore';
import { DropboxConnectBanner } from '@/ui/primitives/DropboxConnectBanner';

gsap.registerPlugin(useGSAP);

export function HomePage() {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const isConnected = useSessionStore((s) => Boolean(s.tokens?.accessToken));

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(
        {
          reduceMotion: '(prefers-reduced-motion: reduce)',
          allowMotion: '(prefers-reduced-motion: no-preference)',
        },
        (context) => {
          if (context.conditions?.reduceMotion) {
            return;
          }
          gsap.from('.home-reveal', {
            y: 10,
            autoAlpha: 0,
            duration: 0.3,
            stagger: 0.05,
            ease: 'power2.out',
            clearProps: 'transform,opacity,visibility',
          });
        },
      );
      return () => mm.revert();
    },
    { scope: containerRef },
  );

  return (
    <div ref={containerRef} className="space-y-8">
      <section className="home-reveal space-y-2.5">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          {t('home.title')}
        </h1>
        <p className="max-w-[65ch] text-base leading-relaxed text-[var(--text-secondary)]">
          {t('home.subtitle')}
        </p>
      </section>

      {!isConnected && (
        <div className="home-reveal">
          <DropboxConnectBanner />
        </div>
      )}

      <section className="home-reveal grid grid-cols-1 gap-4 md:grid-cols-3">
        <Link
          to="/registry"
          className="group flex flex-col justify-between gap-4 rounded-2xl bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-border)] transition-[box-shadow,background-color] duration-[var(--duration-quick)] hover:shadow-[var(--shadow-border-hover)]"
        >
          <div className="space-y-2.5">
            <div className="inline-flex size-10 items-center justify-center rounded-xl bg-[var(--accent-subtle)] text-[var(--accent-primary)]">
              <FolderSync className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {t('home.cards.registryTitle')}
            </h2>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              {t('home.cards.registryDesc')}
            </p>
          </div>

          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent-primary)]">
            <span>{t('home.openAction')}</span>
            <ArrowRight
              className="size-4 transition-transform duration-[var(--duration-quick)] group-hover:translate-x-0.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </span>
        </Link>

        <Link
          to="/inspector"
          className="group flex flex-col justify-between gap-4 rounded-2xl bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-border)] transition-[box-shadow,background-color] duration-[var(--duration-quick)] hover:shadow-[var(--shadow-border-hover)]"
        >
          <div className="space-y-2.5">
            <div className="inline-flex size-10 items-center justify-center rounded-xl bg-[var(--accent-subtle)] text-[var(--accent-primary)]">
              <SearchCheck className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {t('home.cards.inspectorTitle')}
            </h2>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              {t('home.cards.inspectorDesc')}
            </p>
          </div>

          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent-primary)]">
            <span>{t('home.openAction')}</span>
            <ArrowRight
              className="size-4 transition-transform duration-[var(--duration-quick)] group-hover:translate-x-0.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </span>
        </Link>

        <Link
          to="/plans"
          className="group flex flex-col justify-between gap-4 rounded-2xl bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-border)] transition-[box-shadow,background-color] duration-[var(--duration-quick)] hover:shadow-[var(--shadow-border-hover)]"
        >
          <div className="space-y-2.5">
            <div className="inline-flex size-10 items-center justify-center rounded-xl bg-[var(--accent-subtle)] text-[var(--accent-primary)]">
              <CalendarRange className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {t('home.cards.plansTitle')}
            </h2>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
              {t('home.cards.plansDesc')}
            </p>
          </div>

          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent-primary)]">
            <span>{t('home.openAction')}</span>
            <ArrowRight
              className="size-4 transition-transform duration-[var(--duration-quick)] group-hover:translate-x-0.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </span>
        </Link>
      </section>
    </div>
  );
}
