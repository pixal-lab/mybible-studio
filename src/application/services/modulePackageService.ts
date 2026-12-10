import { getModuleAdapter } from '@/domain/adapters/adapterRegistry';
import type { MyBibleModuleType } from '@/domain/mybible/moduleTypes';
import { getTodayIsoDate, joinDropboxPath } from '@/domain/mybible/registryHelpers';
import {
  ExtraModuleRegistrySchema,
  type ExtraModuleRegistry,
} from '@/domain/mybible/registrySchema';
import type { CloudStoragePort } from '@/domain/ports/CloudStoragePort';
import { createUtf8Zip } from '@/infrastructure/archive/zipService';
import { saveRegistrySnapshot } from '@/infrastructure/persistence/registrySnapshots';

export type PublishPipelineStepId = 'validate' | 'sqlite' | 'zip' | 'upload' | 'registry';
export type PublishPipelineStepStatus = 'pending' | 'active' | 'done' | 'error';

export interface CompiledModulePackage {
  sqliteFileName: string;
  sqliteBytes: Uint8Array;
  zipFileName: string;
  zipBytes: Uint8Array;
}

/**
 * Packages raw SQLite bytes into a UTF-8 `.zip` following MyBible naming conventions:
 * `<abbreviation><suffix>.SQLite3` inside `<abbreviation><suffix>.zip`.
 */
export function packageSqliteModule(
  abbreviation: string,
  suffix: string,
  sqliteBytes: Uint8Array,
): CompiledModulePackage {
  const trimmedAbbr = abbreviation.trim();
  const sqliteFileName = `${trimmedAbbr}${suffix}.SQLite3`;
  const zipFileName = `${trimmedAbbr}${suffix}.zip`;
  const zipBytes = createUtf8Zip([{ name: sqliteFileName, data: sqliteBytes }]);

  return {
    sqliteFileName,
    sqliteBytes,
    zipFileName,
    zipBytes,
  };
}

export interface PublishModuleToRegistryInput {
  moduleType: MyBibleModuleType;
  abbreviation: string;
  description: string;
  languageCode?: string;
  updateInfo?: string;
  activeRegistry: {
    path: string;
    rev: string;
    data: ExtraModuleRegistry;
  };
  storage: CloudStoragePort;
  validate: () => void | Promise<void>;
  compileSqlite: () => Promise<Uint8Array>;
  onStepChange?: (step: PublishPipelineStepId, status: PublishPipelineStepStatus) => void;
}

export interface PublishModuleToRegistryResult {
  compiled: CompiledModulePackage;
  targetPath: string;
  downloadUrl: string;
  updatedRegistryData: ExtraModuleRegistry;
  newRev: string;
}

function getRegistryParentFolder(registryPath: string): string {
  const idx = registryPath.lastIndexOf('/');
  return idx <= 0 ? '' : registryPath.slice(0, idx);
}

/**
 * Generic 5-step publishing pipeline shared across all MyBible Studio editors:
 * 1) Validate -> 2) Compile SQLite -> 3) Package UTF-8 ZIP -> 4) Upload to Dropbox -> 5) Update registry with optimistic rev.
 */
export async function publishModuleToRegistry(
  input: PublishModuleToRegistryInput,
): Promise<PublishModuleToRegistryResult> {
  const adapter = getModuleAdapter(input.moduleType);
  const setStep = input.onStepChange ?? (() => {});
  let currentStep: PublishPipelineStepId = 'validate';

  try {
    // 1. Validate
    currentStep = 'validate';
    setStep('validate', 'active');
    await input.validate();
    setStep('validate', 'done');

    // 2. Compile SQLite
    currentStep = 'sqlite';
    setStep('sqlite', 'active');
    const sqliteBytes = await input.compileSqlite();
    setStep('sqlite', 'done');

    // 3. Package UTF-8 ZIP
    currentStep = 'zip';
    setStep('zip', 'active');
    const compiled = packageSqliteModule(input.abbreviation, adapter.suffix, sqliteBytes);
    setStep('zip', 'done');

    // 4. Upload to Dropbox & generate direct download link
    currentStep = 'upload';
    setStep('upload', 'active');
    const parentFolder = getRegistryParentFolder(input.activeRegistry.path);
    const targetPath = joinDropboxPath(parentFolder, compiled.zipFileName);
    await input.storage.uploadBinaryFile(targetPath, compiled.zipBytes, { mode: 'overwrite' });
    const downloadUrl = await input.storage.getOrCreateDirectLink(targetPath);
    setStep('upload', 'done');

    // 5. Update active registry with optimistic rev
    currentStep = 'registry';
    setStep('registry', 'active');

    const effectiveLanguageCode = adapter.supportsLanguageCodeInRegistry
      ? (input.languageCode ?? '').trim()
      : '';

    const newEntry = {
      download_url: downloadUrl,
      file_name: compiled.zipFileName,
      language_code: effectiveLanguageCode,
      description: input.description.trim() || compiled.zipFileName,
      update_date: getTodayIsoDate(),
      update_info: (input.updateInfo ?? '').trim(),
    };

    const existingIdx = input.activeRegistry.data.modules.findIndex(
      (m) => m.file_name.toLowerCase() === compiled.zipFileName.toLowerCase(),
    );
    const nextModules = [...input.activeRegistry.data.modules];
    if (existingIdx >= 0) {
      nextModules[existingIdx] = newEntry;
    } else {
      nextModules.push(newEntry);
    }

    const updatedRegistryData = ExtraModuleRegistrySchema.parse({
      ...input.activeRegistry.data,
      modules: nextModules,
    });

    const serializedRegistry = JSON.stringify(updatedRegistryData, null, 2);
    await saveRegistrySnapshot(
      input.activeRegistry.path,
      input.activeRegistry.rev,
      serializedRegistry,
    );
    const saved = await input.storage.uploadTextFile(
      input.activeRegistry.path,
      serializedRegistry,
      {
        mode: 'update',
        rev: input.activeRegistry.rev,
      },
    );

    setStep('registry', 'done');

    return {
      compiled,
      targetPath,
      downloadUrl,
      updatedRegistryData,
      newRev: saved.rev,
    };
  } catch (err) {
    setStep(currentStep, 'error');
    throw err;
  }
}
