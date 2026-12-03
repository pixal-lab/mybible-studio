import { CheckCircle2, Cpu, Database, FileCode2, Layers, Wrench } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MODULE_TYPE_SPECS, MYBIBLE_MODULE_TYPES } from '@/domain/mybible/moduleTypes';
import { createUtf8Zip, extractZipEntries } from '@/infrastructure/archive/zipService';
import { pingStudioDb } from '@/infrastructure/persistence/indexedDbStore';
import { ensureSqliteWorkerReady } from '@/infrastructure/sqlite/sqliteWorkerClient';
import { Badge } from '@/ui/primitives/Badge';
import { Button } from '@/ui/primitives/Button';

interface DiagnosticState {
  status: 'idle' | 'running' | 'success' | 'error';
  version?: string;
  zipBytes?: number;
  errorMessage?: string;
}

export function TechSpecsPage() {
  const { t } = useTranslation();
  const [diag, setDiag] = useState<DiagnosticState>({ status: 'idle' });

  const runDiagnostics = async () => {
    setDiag({ status: 'running' });
    try {
      const worker = await ensureSqliteWorkerReady();
      const sqlResult = await worker.runDiagnostic();
      const zipData = createUtf8Zip([
        { name: 'Génesis.plan.txt', data: 'MyBible Studio UTF-8 test' },
      ]);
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
    <div className="space-y-8">
      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            {t('tech.title')}
          </h1>
          <Badge tone="info">Dev & Specs</Badge>
        </div>
        <p className="max-w-[70ch] text-sm sm:text-base leading-relaxed text-[var(--text-secondary)]">
          {t('tech.subtitle')}
        </p>
      </section>

      {/* Runtime diagnostics */}
      <section className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Wrench className="size-4.5 text-[var(--text-secondary)]" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              {t('tech.diagTitle')}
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

      {/* Architecture cards */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          {t('tech.archTitle')}
        </h2>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Cpu className="size-4 text-[var(--accent-primary)]" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('tech.arch.sqliteTitle')}</span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              {t('tech.arch.sqliteDesc')}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Layers className="size-4 text-[var(--accent-primary)]" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('tech.arch.dropboxTitle')}</span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              {t('tech.arch.dropboxDesc')}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
              <Database className="size-4 text-[var(--accent-primary)]" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('tech.arch.storageTitle')}</span>
            </div>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              {t('tech.arch.storageDesc')}
            </p>
          </div>
        </div>
      </section>

      {/* Official 8 module specs table */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <FileCode2 className="size-4.5 text-[var(--accent-primary)]" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {t('tech.modulesSpecTitle')}
          </h2>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)]">
          <table className="w-full border-collapse text-start text-xs">
            <thead>
              <tr className="border-b border-[var(--border-structural)] text-[var(--text-secondary)]">
                <th className="px-4 py-3 text-start">{t('tech.colType')}</th>
                <th className="px-4 py-3 text-start">{t('tech.colExtension')}</th>
                <th className="px-4 py-3 text-start">{t('tech.colNeutral')}</th>
                <th className="px-4 py-3 text-start">{t('tech.colRules')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-structural)]">
              {MYBIBLE_MODULE_TYPES.map((type) => {
                const spec = MODULE_TYPE_SPECS[type];
                const extLabel = spec.alwaysZipPackage
                  ? `${spec.suffix}.zip`
                  : `${spec.suffix || t('tech.noSuffix')}.SQLite3 / .zip`;
                return (
                  <tr key={type}>
                    <td className="px-4 py-3 font-mono font-semibold text-[var(--text-primary)]">
                      {type}
                    </td>
                    <td className="px-4 py-3 font-mono text-[var(--text-secondary)]">
                      {extLabel}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={spec.isLanguageNeutralInRegistry ? 'info' : 'neutral'}>
                        {spec.isLanguageNeutralInRegistry ? t('tech.yes') : t('tech.no')}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-[var(--text-secondary)]">
                      {t(`tech.rules.${type}`)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Milestone roadmap */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-[var(--text-primary)]">
          {t('tech.roadmapTitle')}
        </h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[var(--text-primary)]">
                {t('tech.roadmap.m01Title')}
              </span>
              <Badge tone="success">{t('tech.completed')}</Badge>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              {t('tech.roadmap.m01Desc')}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border-structural)] bg-[var(--bg-surface)] p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-[var(--text-primary)]">
                {t('tech.roadmap.m23Title')}
              </span>
              <Badge tone="accent">{t('tech.next')}</Badge>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              {t('tech.roadmap.m23Desc')}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
