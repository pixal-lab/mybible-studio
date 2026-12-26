import { inspectDropboxUrl, toDirectDownloadUrl } from '@/domain/mybible/dropboxUrlUtils';
import type { ExtraModuleRegistry } from '@/domain/mybible/registrySchema';

export interface RegistryShareReadiness {
  readonly hasUrl: boolean;
  readonly isDirectUrl: boolean;
  readonly normalizedUrl: string;
  readonly isReadyToShare: boolean;
}

export function evaluateRegistryShareReadiness(
  registry: ExtraModuleRegistry,
  isDirty = false,
): RegistryShareReadiness {
  const rawUrl = (registry.url ?? '').trim();
  if (!rawUrl) {
    return {
      hasUrl: false,
      isDirectUrl: false,
      normalizedUrl: '',
      isReadyToShare: false,
    };
  }
  const urlIssues = inspectDropboxUrl(rawUrl);
  if (urlIssues.includes('INVALID_URL')) {
    return {
      hasUrl: false,
      isDirectUrl: false,
      normalizedUrl: '',
      isReadyToShare: false,
    };
  }
  const normalizedUrl = toDirectDownloadUrl(rawUrl);
  const isDirectUrl = urlIssues.length === 0;
  return {
    hasUrl: true,
    isDirectUrl,
    normalizedUrl,
    isReadyToShare: isDirectUrl && !isDirty,
  };
}

export function buildRegistryShareMessage(
  registry: ExtraModuleRegistry,
  lang: 'es' | 'en',
): string {
  const title = (registry.description || registry.file_name).trim();
  const readiness = evaluateRegistryShareReadiness(registry);
  const url = readiness.normalizedUrl || registry.url;
  const maxListed = 5;
  const listedModules = registry.modules
    .slice(0, maxListed)
    .map((m) => `• ${(m.description || m.file_name).trim()}`);
  const remaining = registry.modules.length - listedModules.length;

  if (lang === 'en') {
    const lines: string[] = [`📖 *${title}* — MyBible Module List`];
    if (listedModules.length > 0) {
      lines.push('', 'Included resources:', ...listedModules);
      if (remaining > 0) {
        lines.push(`• +${remaining} more module(s)`);
      }
    }
    lines.push(
      '',
      '🔗 *Direct MyBible Repository URL:*',
      url,
      '',
      '*How to install in MyBible (Android / iOS):*',
      '1. Open MyBible and go to *Modules*.',
      '2. Tap the menu *(⋮)* → *Extra module repositories* → *Add*.',
      '3. Paste the URL above (or scan the QR code), refresh modules, and download.',
    );
    return lines.join('\n');
  }

  const lines: string[] = [`📖 *${title}* — Lista de módulos para MyBible`];
  if (listedModules.length > 0) {
    lines.push('', 'Recursos incluidos:', ...listedModules);
    if (remaining > 0) {
      lines.push(`• +${remaining} módulo(s) más`);
    }
  }
  lines.push(
    '',
    '🔗 *Enlace directo del repositorio para MyBible:*',
    url,
    '',
    '*Cómo instalarlo en MyBible (Android / iOS):*',
    '1. Abre MyBible y entra en *Módulos*.',
    '2. Toca el menú *(⋮)* → *Repositorios de módulos extra* → *Agregar*.',
    '3. Pega el enlace de arriba (o escanea el código QR), actualiza y descarga los módulos.',
  );
  return lines.join('\n');
}
