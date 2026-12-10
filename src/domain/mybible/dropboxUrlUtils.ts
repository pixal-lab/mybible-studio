export type UrlAuditIssueCode =
  | 'INVALID_URL'
  | 'NON_DIRECT_HOST'
  | 'DL_PARAM_PRESENT'
  | 'MISSING_RLKEY_ON_SCL';

/**
 * Normalizes a Dropbox shared URL into a MyBible-compatible direct download URL (`dl.dropbox.com`)
 * while preserving required `/scl/fi/` access parameters (`rlkey`, `st`).
 */
export function toDirectDownloadUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('Empty URL cannot be normalized');
  }

  const parsed = new URL(trimmed);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Unsupported URL protocol');
  }
  if (parsed.hostname === 'www.dropbox.com' || parsed.hostname === 'dropbox.com') {
    parsed.hostname = 'dl.dropbox.com';
  }

  if (parsed.hostname === 'dropbox.com' || parsed.hostname.endsWith('.dropbox.com')) {
    parsed.searchParams.delete('dl');
    parsed.searchParams.delete('e');
  }

  return parsed.toString();
}

export function inspectDropboxUrl(rawUrl: string): UrlAuditIssueCode[] {
  const issues: UrlAuditIssueCode[] = [];
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return ['INVALID_URL'];
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return ['INVALID_URL'];
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    issues.push('INVALID_URL');
  }

  if (parsed.hostname === 'www.dropbox.com' || parsed.hostname === 'dropbox.com') {
    issues.push('NON_DIRECT_HOST');
  }

  if (parsed.hostname === 'dropbox.com' || parsed.hostname.endsWith('.dropbox.com')) {
    if (parsed.searchParams.has('dl')) {
      issues.push('DL_PARAM_PRESENT');
    }
    if (parsed.pathname.startsWith('/scl/fi/') && !parsed.searchParams.has('rlkey')) {
      issues.push('MISSING_RLKEY_ON_SCL');
    }
  }

  return issues;
}
