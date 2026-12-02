import { describe, expect, it } from 'vitest';
import {
  auditRegistryDocument,
  joinDropboxPath,
  normalizeDropboxFolder,
  normalizeRegistryEntry,
  normalizeRegistryFileName,
} from '@/domain/mybible/registryHelpers';
import type { ExtraModuleRegistry } from '@/domain/mybible/registrySchema';
import { toDirectDownloadUrl } from '@/infrastructure/dropbox/dropboxUrlUtils';

describe('registryHelpers', () => {
  it('flags legacy IBBLRdev.registry.json spec mismatches and normalizes them', () => {
    const legacyRegistry: ExtraModuleRegistry = {
      url: 'https://dl.dropbox.com/scl/fi/qd1/IBBLRdev.registry.json?rlkey=abc&st=1&dl=0',
      file_name: 'IBBLRdev.registry.json',
      description: 'Lectura devocional IBBLR',
      modules: [
        {
          download_url:
            'https://dl.dropbox.com/scl/fi/si2/25-1-IBBLR.plan.zip?rlkey=xyz&e=1&st=2&dl=0',
          file_name: '25-1-IBBLR.plan.SQLite3',
          language_code: 'es',
          description: 'Lectura devocional IBBLR para enero 2025',
          update_date: '2025-01-07',
          update_info: '(2025-01-07) Creación',
        },
      ],
    };

    const report = auditRegistryDocument(legacyRegistry);
    expect(report.issues.map((i) => i.code)).toContain('REGISTRY_SELF_DL_PARAM_PRESENT');
    const entryCodes = report.entryDiagnostics[0]!.issues.map((i) => i.code);
    expect(entryCodes).toContain('LANGUAGE_CODE_ON_NEUTRAL_MODULE');
    expect(entryCodes).toContain('SQLITE_NAME_WITH_ZIP_URL');
    expect(entryCodes).toContain('ENTRY_DL_PARAM_PRESENT');

    const normalized = normalizeRegistryEntry(legacyRegistry.modules[0]!, toDirectDownloadUrl);
    expect(normalized.file_name).toBe('25-1-IBBLR.plan.zip');
    expect(normalized.language_code).toBe('');
    expect(normalized.download_url).toBe(
      'https://dl.dropbox.com/scl/fi/si2/25-1-IBBLR.plan.zip?rlkey=xyz&st=2',
    );
  });

  it('always builds leading-slash Dropbox paths and appends .registry.json cleanly', () => {
    expect(normalizeDropboxFolder('test')).toBe('test');
    expect(normalizeDropboxFolder('/test/sub/')).toBe('test/sub');
    expect(joinDropboxPath('test', 'abc.registry.json')).toBe('/test/abc.registry.json');
    expect(joinDropboxPath('', 'abc.registry.json')).toBe('/abc.registry.json');
    expect(joinDropboxPath('/MyBible/', '/MyModules.registry.json')).toBe(
      '/MyBible/MyModules.registry.json',
    );
    expect(normalizeRegistryFileName('abc')).toBe('abc.registry.json');
    expect(normalizeRegistryFileName('abc.registry.json')).toBe('abc.registry.json');
  });
});
