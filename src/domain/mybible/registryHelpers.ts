import {
  MODULE_TYPE_SPECS,
  parseModuleFileName,
  type MyBibleModuleType,
} from '@/domain/mybible/moduleTypes';
import type {
  ExtraModuleRegistry,
  RegistryModuleEntry,
} from '@/domain/mybible/registrySchema';
import type { ValidationIssue } from '@/domain/adapters/ModuleAdapter';
import { inspectDropboxUrl } from '@/infrastructure/dropbox/dropboxUrlUtils';

export interface RegistryEntryDiagnostic {
  index: number;
  fileName: string;
  moduleType: MyBibleModuleType | null;
  issues: ValidationIssue[];
}

export interface RegistryAuditReport {
  issues: ValidationIssue[];
  entryDiagnostics: RegistryEntryDiagnostic[];
}

export function normalizeDropboxFolder(folder: string): string {
  return folder
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '');
}

export function getRegistryParentFolder(registryPath: string): string {
  const normalized = registryPath.trim().replace(/\\/g, '/');
  const lastSlash = normalized.lastIndexOf('/');
  if (lastSlash <= 0) {
    return '';
  }
  return normalized.slice(0, lastSlash);
}

export function joinDropboxPath(folder: string, fileName: string): string {
  const cleanFolder = normalizeDropboxFolder(folder);
  const cleanFile = fileName.trim().replace(/\\/g, '/').replace(/^\/+/, '');
  return cleanFolder ? `/${cleanFolder}/${cleanFile}` : `/${cleanFile}`;
}

export function normalizeRegistryFileName(rawName: string): string {
  const clean = rawName
    .trim()
    .replace(/\.registry\.json$/i, '')
    .replace(/\.json$/i, '')
    .replace(/[\\/:*?"<>|]/g, '')
    .trim();
  return clean ? `${clean}.registry.json` : '';
}

export function auditRegistryDocument(registry: ExtraModuleRegistry): RegistryAuditReport {
  const issues: ValidationIssue[] = [];
  const entryDiagnostics: RegistryEntryDiagnostic[] = [];

  if (!registry.url) {
    issues.push({
      code: 'REGISTRY_MISSING_SELF_URL',
      severity: 'warning',
      messageKey: 'registry.audit.missingSelfUrl',
    });
  } else {
    for (const urlIssue of inspectDropboxUrl(registry.url)) {
      issues.push({
        code: `REGISTRY_SELF_${urlIssue}`,
        severity: 'warning',
        messageKey: `registry.audit.url_${urlIssue}`,
      });
    }
  }

  const seenNames = new Map<string, number>();

  registry.modules.forEach((entry, index) => {
    const entryIssues: ValidationIssue[] = [];
    const parsed = parseModuleFileName(entry.file_name);

    const normalizedName = entry.file_name.trim().toLowerCase();
    if (seenNames.has(normalizedName)) {
      entryIssues.push({
        code: 'DUPLICATE_FILE_NAME',
        severity: 'error',
        messageKey: 'registry.audit.duplicateFileName',
        params: { fileName: entry.file_name },
      });
    } else {
      seenNames.set(normalizedName, index);
    }

    if (!parsed) {
      entryIssues.push({
        code: 'INVALID_MODULE_FILENAME',
        severity: 'error',
        messageKey: 'registry.audit.invalidModuleFileName',
        params: { fileName: entry.file_name },
      });
    } else {
      const spec = MODULE_TYPE_SPECS[parsed.moduleType];
      if (spec.isLanguageNeutralInRegistry && entry.language_code.trim() !== '') {
        entryIssues.push({
          code: 'LANGUAGE_CODE_ON_NEUTRAL_MODULE',
          severity: 'warning',
          messageKey: 'registry.audit.languageCodeOnNeutral',
          params: {
            fileName: entry.file_name,
            languageCode: entry.language_code,
            moduleType: parsed.moduleType,
          },
        });
      }

      if (
        parsed.extension === '.SQLite3' &&
        /\.zip(\?|$)/i.test(entry.download_url)
      ) {
        entryIssues.push({
          code: 'SQLITE_NAME_WITH_ZIP_URL',
          severity: 'warning',
          messageKey: 'registry.audit.sqliteNameWithZipUrl',
          params: { fileName: entry.file_name },
        });
      }
    }

    for (const urlIssue of inspectDropboxUrl(entry.download_url)) {
      entryIssues.push({
        code: `ENTRY_${urlIssue}`,
        severity: urlIssue === 'NON_DIRECT_HOST' || urlIssue === 'DL_PARAM_PRESENT' ? 'warning' : 'error',
        messageKey: `registry.audit.url_${urlIssue}`,
        params: { fileName: entry.file_name },
      });
    }

    entryDiagnostics.push({
      index,
      fileName: entry.file_name,
      moduleType: parsed?.moduleType ?? null,
      issues: entryIssues,
    });
  });

  return {
    issues,
    entryDiagnostics,
  };
}

export function normalizeRegistryEntry(entry: RegistryModuleEntry, normalizeUrl: (url: string) => string): RegistryModuleEntry {
  const parsed = parseModuleFileName(entry.file_name);
  let fileName = entry.file_name.trim();
  if (parsed && parsed.extension === '.SQLite3' && /\.zip(\?|$)/i.test(entry.download_url)) {
    fileName = fileName.replace(/\.sqlite3$/i, '.zip');
  }

  const languageCode =
    parsed && MODULE_TYPE_SPECS[parsed.moduleType].isLanguageNeutralInRegistry
      ? ''
      : entry.language_code.trim();

  return {
    ...entry,
    file_name: fileName,
    language_code: languageCode,
    download_url: normalizeUrl(entry.download_url),
  };
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
