import { inspectModuleBytes } from '@/application/services/moduleInspectorService';
import type { PublishPipelineStepId, PublishPipelineStepStatus } from '@/application/services/modulePackageService';
import {
  inferBundleEntryCategory,
  isValidBundleAbbreviation,
  normalizeBundleEntryPath,
  suggestBundlePathForFile,
  type BundleDocument,
  type BundleEntryItem,
} from '@/domain/mybible/bundleSchema';
import { parseModuleFileName } from '@/domain/mybible/moduleTypes';
import {
  getRegistryParentFolder,
  getTodayIsoDate,
  joinDropboxPath,
} from '@/domain/mybible/registryHelpers';
import {
  ExtraModuleRegistrySchema,
  type ExtraModuleRegistry,
  type RegistryModuleEntry,
} from '@/domain/mybible/registrySchema';
import type { CloudStoragePort } from '@/domain/ports/CloudStoragePort';
import { createUtf8Zip, extractZipEntries } from '@/infrastructure/archive/zipService';
import { saveRegistrySnapshot } from '@/infrastructure/persistence/registrySnapshots';

export interface CompiledBundlePackage {
  zipFileName: string;
  zipBytes: Uint8Array;
}

function createEntryId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Builds a `BundleEntryItem` from a file name/path and raw bytes.
 * If a `.zip` module (e.g. `.plan.zip`) is supplied, extracts its inner `.SQLite3` automatically.
 */
export async function createBundleEntryFromFile(
  fileName: string,
  bytes: Uint8Array,
  explicitPath?: string,
): Promise<BundleEntryItem[]> {
  const lower = fileName.toLowerCase();

  if (lower.endsWith('.zip') && !lower.endsWith('.bundle.zip')) {
    const inner = extractZipEntries(bytes);
    const items: BundleEntryItem[] = [];
    for (const [innerName, innerBytes] of Object.entries(inner)) {
      if (!innerBytes || innerName.endsWith('/')) continue;
      const targetPath = suggestBundlePathForFile(innerName);
      items.push(await inspectSingleBundleEntry(targetPath, innerBytes));
    }
    return items;
  }

  const targetPath = explicitPath
    ? normalizeBundleEntryPath(explicitPath)
    : suggestBundlePathForFile(fileName);
  return [await inspectSingleBundleEntry(targetPath, bytes)];
}

export async function inspectSingleBundleEntry(
  rawPath: string,
  bytes: Uint8Array,
): Promise<BundleEntryItem> {
  const path = normalizeBundleEntryPath(rawPath);
  const category = inferBundleEntryCategory(path);

  if (category === 'sqlite') {
    try {
      const summary = await inspectModuleBytes(path.split('/').pop() || path, bytes);
      const errorCount = summary.issues.filter((i) => i.severity === 'error').length;
      const warningCount = summary.issues.filter((i) => i.severity === 'warning').length;
      return {
        id: createEntryId(),
        path,
        category,
        bytes,
        sizeBytes: bytes.byteLength,
        sqliteValid: errorCount === 0,
        sqliteErrorCount: errorCount,
        sqliteWarningCount: warningCount,
        detectedModuleType: summary.moduleType,
      };
    } catch {
      return {
        id: createEntryId(),
        path,
        category,
        bytes,
        sizeBytes: bytes.byteLength,
        sqliteValid: false,
        sqliteErrorCount: 1,
        sqliteWarningCount: 0,
      };
    }
  }

  return {
    id: createEntryId(),
    path,
    category,
    bytes,
    sizeBytes: bytes.byteLength,
  };
}

export async function loadBundleFromBytes(
  fileName: string,
  bytes: Uint8Array,
  registryModules?: readonly RegistryModuleEntry[],
): Promise<BundleDocument> {
  const extracted = extractZipEntries(bytes);
  const entries: BundleEntryItem[] = [];

  for (const [entryPath, entryBytes] of Object.entries(extracted)) {
    if (!entryBytes || entryPath.endsWith('/')) continue;
    entries.push(await inspectSingleBundleEntry(entryPath, entryBytes));
  }

  const parsed = parseModuleFileName(fileName);
  const abbreviation = parsed?.abbreviation || 'mi-bundle';
  const expectedZipName = `${abbreviation}.bundle.zip`.toLowerCase();
  const normalizedFileName = fileName.trim().toLowerCase();
  const matchedEntry = registryModules?.find(
    (m) =>
      m.file_name.toLowerCase() === normalizedFileName ||
      m.file_name.toLowerCase() === expectedZipName,
  );

  return {
    abbreviation,
    description: matchedEntry?.description?.trim() || abbreviation,
    languageCode: matchedEntry?.language_code?.trim() ?? '',
    entries,
  };
}

export function compileBundlePackage(doc: BundleDocument): CompiledBundlePackage {
  const trimmedAbbr = doc.abbreviation.trim();
  if (!isValidBundleAbbreviation(trimmedAbbr)) {
    throw new Error('INVALID_BUNDLE_ABBREVIATION');
  }

  const zipFileName = `${trimmedAbbr}.bundle.zip`;
  const zipBytes = createUtf8Zip(
    doc.entries.map((entry) => ({
      name: normalizeBundleEntryPath(entry.path),
      data: entry.bytes,
    })),
  );

  return {
    zipFileName,
    zipBytes,
  };
}

export interface PublishBundleToRegistryInput {
  doc: BundleDocument;
  updateInfo?: string;
  activeRegistry: {
    path: string;
    rev: string;
    data: ExtraModuleRegistry;
  };
  storage: CloudStoragePort;
  validate: () => void | Promise<void>;
  onStepChange?: (step: PublishPipelineStepId, status: PublishPipelineStepStatus) => void;
}

export async function publishBundleToRegistry(input: PublishBundleToRegistryInput): Promise<{
  compiled: CompiledBundlePackage;
  targetPath: string;
  downloadUrl: string;
  updatedRegistryData: ExtraModuleRegistry;
  newRev: string;
}> {
  const setStep = input.onStepChange ?? (() => {});
  let currentStep: PublishPipelineStepId = 'validate';

  try {
    currentStep = 'validate';
    setStep('validate', 'active');
    await input.validate();
    setStep('validate', 'done');

    currentStep = 'zip';
    setStep('zip', 'active');
    const compiled = compileBundlePackage(input.doc);
    setStep('zip', 'done');

    currentStep = 'upload';
    setStep('upload', 'active');
    const parentFolder = getRegistryParentFolder(input.activeRegistry.path);
    const targetPath = joinDropboxPath(parentFolder, compiled.zipFileName);
    await input.storage.uploadBinaryFile(targetPath, compiled.zipBytes, { mode: 'overwrite' });
    const downloadUrl = await input.storage.getOrCreateDirectLink(targetPath);
    setStep('upload', 'done');

    currentStep = 'registry';
    setStep('registry', 'active');
    const newEntry = {
      download_url: downloadUrl,
      file_name: compiled.zipFileName,
      language_code: input.doc.languageCode.trim(),
      description: input.doc.description.trim() || compiled.zipFileName,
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
