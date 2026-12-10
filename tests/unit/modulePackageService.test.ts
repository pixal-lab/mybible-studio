import { describe, expect, it, vi } from 'vitest';
import {
  packageSqliteModule,
  publishModuleToRegistry,
} from '@/application/services/modulePackageService';
import type { CloudStoragePort } from '@/domain/ports/CloudStoragePort';
import { extractZipEntries } from '@/infrastructure/archive/zipService';

vi.mock('@/infrastructure/persistence/registrySnapshots', () => ({
  saveRegistrySnapshot: vi.fn().mockResolvedValue(undefined),
}));

function createMockStorage(): CloudStoragePort {
  return {
    getCurrentAccount: vi.fn(),
    listFolderAll: vi.fn(),
    downloadTextFile: vi.fn(),
    downloadBinaryFile: vi.fn(),
    uploadTextFile: vi.fn().mockResolvedValue({ rev: 'rev-2' }),
    uploadBinaryFile: vi.fn().mockResolvedValue({ rev: 'rev-bin' }),
    getOrCreateDirectLink: vi
      .fn()
      .mockResolvedValue('https://dl.dropbox.com/scl/fi/abc/test.zip?rlkey=xyz&dl=1'),
    deleteFile: vi.fn(),
  };
}

describe('modulePackageService', () => {
  it('packages sqlite bytes into a UTF-8 zip with official MyBible naming', () => {
    const payload = new Uint8Array([1, 2, 3, 4]);
    const pkg = packageSqliteModule('MiDev', '.devotions', payload);

    expect(pkg.sqliteFileName).toBe('MiDev.devotions.SQLite3');
    expect(pkg.zipFileName).toBe('MiDev.devotions.zip');

    const entries = extractZipEntries(pkg.zipBytes);
    expect(entries['MiDev.devotions.SQLite3']).toEqual(payload);
  });

  it('enforces language_code rules per ModuleAdapter during registry publishing', async () => {
    const storage = createMockStorage();
    const baseRegistry = {
      path: '/MyBible/custom.registry.json',
      rev: 'rev-1',
      data: {
        url: 'https://dl.dropbox.com/s/1/custom.registry.json?dl=1',
        file_name: 'custom.registry.json',
        description: 'Test Registry',
        modules: [],
      },
    };

    const devotionsResult = await publishModuleToRegistry({
      moduleType: 'devotions',
      abbreviation: 'PanDiario',
      description: 'Devocional Diario',
      languageCode: 'es',
      updateInfo: 'Release 1',
      activeRegistry: baseRegistry,
      storage,
      validate: () => {},
      compileSqlite: async () => new Uint8Array([9, 8, 7]),
    });

    expect(devotionsResult.newRev).toBe('rev-2');
    expect(devotionsResult.updatedRegistryData.modules[0]?.language_code).toBe('es');

    const planResult = await publishModuleToRegistry({
      moduleType: 'plan',
      abbreviation: 'Anual',
      description: 'Plan Anual',
      languageCode: 'es',
      activeRegistry: baseRegistry,
      storage,
      validate: () => {},
      compileSqlite: async () => new Uint8Array([9, 8, 7]),
    });

    expect(planResult.updatedRegistryData.modules[0]?.language_code).toBe('');
  });
});
