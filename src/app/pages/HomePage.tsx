import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { CalendarRange, CheckCircle2, FolderSync, SearchCheck, Wrench } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { createUtf8Zip, extractZipEntries } from '@/infrastructure/archive/zipService';
import { pingStudioDb } from '@/infrastructure/persistence/indexedDbStore';
import { ensureSqliteWorkerReady } from '@/infrastructure/sqlite/sqliteWorkerClient';
import { Button } from '@/ui/primitives/Button';

gsap.registerPlugin(useGSAP);

interface DiagnosticState {
  status: 'idle' | 'running' | 'success' | 'error';
  version?: string;
  zipBytes?: number;
  errorMessage?: string;
}

export function HomePage() {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const [diag, setDiag] = useState<DiagnosticState>({ status: 'idle' });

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

  const runDiagnostics = async () => {
    setDiag({ status: 'running' });
    try {
      const worker = await ensureSqliteWorkerReady();
      const sqlResult = await worker.runDiagnostic();
      const zipData = createUtf8Zip([{ name: 'Génesis.plan.txt', data: 'MyBible Studio UTF-8 test' }]);
      const unzipped = extractZipEntries(zipData);
      if (!unzipped['Génesis.plan.txt']) {
        throw new Error('UTF-8 ZIP roundtrip failed');
      }
      const idbOk = await pingStudioDb();
      if (!idbOk) {
        throw new Error('IndexedDB ping failed');
      }
      setDiag({
        status: 'success',
        version: sqlResult.sqliteVersion,
        zipBytes: zipData.byteLength,
      });
    } catch (error) {
      setDiag({
        status: 'error',
        errorMessage: error instanceof Error ? error.message : String(error),
      });
    }
  };

  return (
    <div ref={containerRef} className="space-y-8">
      <section className="home-reveal space-y-2.5">
        <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          {t('home.title')}
        </h1>
        <p className="max-w-[70ch] text-base leading-relaxed text-[var(--text-secondary)]">
          {t('home.subtitle')}
        </p>
      </section>

      <section className="home-reveal grid grid-cols-1 gap-4 md:grid-cols-3">
        <Link
          to="/registry"
          className="group flex flex-col justify-between rounded-2xl bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-border)] transition-[box-shadow,background-color] duration-[var(--duration-quick)] hover:shadow-[var(--shadow-border-hover)]"
        >
          <div className="space-y-2">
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
        </Link>

        <Link
          to="/inspector"
          className="group flex flex-col justify-between rounded-2xl bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-border)] transition-[box-shadow,background-color] duration-[var(--duration-quick)] hover:shadow-[var(--shadow-border-hover)]"
        >
          <div className="space-y-2">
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
        </Link>

        <Link
          to="/plans"
          className="group flex flex-col justify-between rounded-2xl bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-border)] transition-[box-shadow,background-color] duration-[var(--duration-quick)] hover:shadow-[var(--shadow-border-hover)]"
        >
          <div className="space-y-2">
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
        </Link>
      </section>

      <section className="home-reveal rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Wrench className="size-4.5 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {t('home.workerCheck.title')}
            </h2>
          </div>

          <Button
            variant="primary"
            iconPosition="leading"
            onClick={runDiagnostics}
            disabled={diag.status === 'running'}
          >
            <Wrench className="size-4" strokeWidth={2} aria-hidden="true" />
            <span>
              {diag.status === 'running'
                ? t('home.workerCheck.running')
                : t('home.workerCheck.runCheck')}
            </span>
          </Button>
        </div>

        {diag.status === 'success' && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl bg-[var(--status-success-bg)] px-3.5 py-2.5 text-sm text-[var(--status-success)] tabular-nums"
          >
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
            <span>
              {t('home.workerCheck.success', {
                version: diag.version,
                zipBytes: diag.zipBytes,
              })}
            </span>
          </div>
        )}

        {diag.status === 'error' && (
          <div
            role="alert"
            className="rounded-xl bg-[var(--status-danger-bg)] px-3.5 py-2.5 text-sm text-[var(--status-danger)]"
          >
            {t('home.workerCheck.error', { message: diag.errorMessage })}
          </div>
        )}
      </section>
    </div>
  );
}
