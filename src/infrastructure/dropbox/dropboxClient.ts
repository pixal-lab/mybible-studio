import {
  StorageError,
  type CloudAccountInfo,
  type CloudFileEntry,
  type CloudStoragePort,
  type DownloadedBinaryFile,
  type DownloadedTextFile,
  type UploadResult,
} from '@/domain/ports/CloudStoragePort';
import type { DropboxOAuthTokens } from '@/infrastructure/dropbox/dropboxPkceAuth';
import { toDirectDownloadUrl } from '@/infrastructure/dropbox/dropboxUrlUtils';

const RPC_BASE = 'https://api.dropboxapi.com/2';
const CONTENT_BASE = 'https://content.dropboxapi.com/2';
const TOKEN_EXPIRY_BUFFER_MS = 120_000;
const MAX_RATE_LIMIT_RETRIES = 3;

export interface DropboxSessionProvider {
  getTokens(): DropboxOAuthTokens | null;
  setTokens(tokens: DropboxOAuthTokens): void;
  clearSession(): void;
  refreshTokens(refreshToken: string): Promise<DropboxOAuthTokens>;
}

/**
 * Dropbox requires non-ASCII characters inside the `Dropbox-API-Arg` HTTP header
 * to be JSON-escaped as `\uXXXX`.
 */
export function encodeDropboxApiArg(arg: Record<string, unknown>): string {
  return JSON.stringify(arg).replace(/[\u007f-\uffff]/g, (ch) => {
    return '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0');
  });
}

interface RawDropboxMetadata {
  '.tag': 'file' | 'folder' | 'deleted';
  id?: string;
  name: string;
  path_lower?: string;
  path_display?: string;
  rev?: string;
  size?: number;
  server_modified?: string;
  content_hash?: string;
}

function normalizeApiPath(path: string, allowEmpty = false): string {
  const trimmed = path.trim().replace(/\\/g, '/');
  if (!trimmed || trimmed === '/') {
    return allowEmpty ? '' : '/';
  }
  if (trimmed.startsWith('/') || trimmed.startsWith('ns:') || trimmed.startsWith('id:')) {
    return trimmed;
  }
  return `/${trimmed}`;
}

function mapDropboxEntry(raw: RawDropboxMetadata): CloudFileEntry | null {
  if (raw['.tag'] === 'deleted') return null;
  return {
    tag: raw['.tag'],
    id: raw.id ?? raw.path_lower ?? raw.name,
    name: raw.name,
    pathLower: raw.path_lower ?? `/${raw.name.toLowerCase()}`,
    pathDisplay: raw.path_display ?? `/${raw.name}`,
    rev: raw.rev,
    size: raw.size,
    serverModified: raw.server_modified,
    contentHash: raw.content_hash,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class DropboxClient implements CloudStoragePort {
  private readonly sessionProvider: DropboxSessionProvider;
  private refreshInFlight: Promise<DropboxOAuthTokens> | null = null;

  constructor(sessionProvider: DropboxSessionProvider) {
    this.sessionProvider = sessionProvider;
  }

  private async ensureAccessToken(forceRefresh = false): Promise<string> {
    const tokens = this.sessionProvider.getTokens();
    if (!tokens) {
      throw new StorageError('UNAUTHORIZED', 'Dropbox session is not connected.');
    }

    const needsRefresh = forceRefresh || Date.now() >= tokens.expiresAt - TOKEN_EXPIRY_BUFFER_MS;
    if (!needsRefresh) {
      return tokens.accessToken;
    }

    if (!tokens.refreshToken) {
      this.sessionProvider.clearSession();
      throw new StorageError('EXPIRED_REFRESH', 'Dropbox session expired and has no refresh token.');
    }

    if (!this.refreshInFlight) {
      this.refreshInFlight = this.sessionProvider
        .refreshTokens(tokens.refreshToken)
        .then((updated) => {
          this.sessionProvider.setTokens(updated);
          return updated;
        })
        .catch((err) => {
          if (err instanceof StorageError && err.code === 'EXPIRED_REFRESH') {
            this.sessionProvider.clearSession();
          }
          throw err;
        })
        .finally(() => {
          this.refreshInFlight = null;
        });
    }

    const refreshed = await this.refreshInFlight;
    return refreshed.accessToken;
  }

  private async executeFetch(
    url: string,
    buildInit: (token: string) => RequestInit,
  ): Promise<Response> {
    let token = await this.ensureAccessToken(false);
    let refreshedAfter401 = false;

    for (let attempt = 0; attempt <= MAX_RATE_LIMIT_RETRIES; attempt++) {
      let response: Response;
      try {
        response = await fetch(url, buildInit(token));
      } catch (error) {
        throw new StorageError('NETWORK_OFFLINE', 'Unable to reach Dropbox API.', {
          cause: error,
        });
      }

      if (response.status === 401 && !refreshedAfter401) {
        refreshedAfter401 = true;
        token = await this.ensureAccessToken(true);
        continue;
      }

      if (response.status === 429 && attempt < MAX_RATE_LIMIT_RETRIES) {
        const retryHeader = response.headers.get('Retry-After');
        const retrySec = retryHeader ? Number.parseFloat(retryHeader) : 1 + attempt;
        const waitMs = Math.max(500, (Number.isFinite(retrySec) ? retrySec : 2) * 1000);
        await sleep(waitMs);
        continue;
      }

      if (!response.ok) {
        throw await this.classifyErrorResponse(response);
      }

      return response;
    }

    throw new StorageError('RATE_LIMITED', 'Dropbox rate limit exceeded after retries.', {
      status: 429,
    });
  }

  private async classifyErrorResponse(response: Response): Promise<StorageError> {
    const rawText = await response.text().catch(() => '');
    let summary = rawText;
    try {
      const parsed = JSON.parse(rawText) as { error_summary?: string };
      if (parsed.error_summary) {
        summary = parsed.error_summary;
      }
    } catch {
      // keep rawText
    }

    if (response.status === 401) {
      return new StorageError('UNAUTHORIZED', summary || 'Dropbox unauthorized', { status: 401 });
    }
    if (response.status === 409) {
      if (summary.includes('path/conflict') || summary.includes('conflict')) {
        return new StorageError('CONFLICT_REV', summary, { status: 409 });
      }
      if (summary.includes('path/not_found')) {
        return new StorageError('NOT_FOUND', summary, { status: 404 });
      }
      if (summary.includes('insufficient_space')) {
        return new StorageError('QUOTA_EXCEEDED', summary, { status: 507 });
      }
    }
    if (response.status === 429) {
      const retryHeader = response.headers.get('Retry-After');
      const retryAfterSeconds = retryHeader ? Number.parseFloat(retryHeader) : undefined;
      return new StorageError('RATE_LIMITED', summary || 'Rate limited', {
        status: 429,
        retryAfterSeconds,
      });
    }
    return new StorageError('UNKNOWN', `Dropbox error (${response.status}): ${summary}`, {
      status: response.status,
    });
  }

  private async rpc<T>(endpoint: string, body?: unknown): Promise<T> {
    const response = await this.executeFetch(`${RPC_BASE}/${endpoint}`, (token) => ({
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    }));

    return (await response.json()) as T;
  }

  async getCurrentAccount(): Promise<CloudAccountInfo> {
    const data = await this.rpc<{
      account_id: string;
      name: { display_name: string };
      email: string;
    }>('users/get_current_account');

    return {
      accountId: data.account_id,
      displayName: data.name.display_name,
      email: data.email,
    };
  }

  async listFolderAll(path: string, recursive = true): Promise<CloudFileEntry[]> {
    const normalizedPath = normalizeApiPath(path, true);
    const collected: CloudFileEntry[] = [];

    let page = await this.rpc<{
      entries: RawDropboxMetadata[];
      cursor: string;
      has_more: boolean;
    }>('files/list_folder', {
      path: normalizedPath,
      recursive,
      include_deleted: false,
      include_non_downloadable_files: false,
    });

    for (const raw of page.entries) {
      const mapped = mapDropboxEntry(raw);
      if (mapped) collected.push(mapped);
    }

    while (page.has_more) {
      page = await this.rpc<{
        entries: RawDropboxMetadata[];
        cursor: string;
        has_more: boolean;
      }>('files/list_folder/continue', { cursor: page.cursor });

      for (const raw of page.entries) {
        const mapped = mapDropboxEntry(raw);
        if (mapped) collected.push(mapped);
      }
    }

    return collected;
  }

  async downloadTextFile(path: string): Promise<DownloadedTextFile> {
    const downloaded = await this.downloadBinaryFile(path);
    const content = new TextDecoder('utf-8').decode(downloaded.bytes);
    return {
      content,
      rev: downloaded.rev,
      pathLower: downloaded.pathLower,
      pathDisplay: downloaded.pathDisplay,
      name: downloaded.name,
      contentHash: downloaded.contentHash,
    };
  }

  async downloadBinaryFile(path: string): Promise<DownloadedBinaryFile> {
    const apiPath = normalizeApiPath(path);
    const response = await this.executeFetch(`${CONTENT_BASE}/files/download`, (token) => ({
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Dropbox-API-Arg': encodeDropboxApiArg({ path: apiPath }),
      },
    }));

    const apiResultHeader = response.headers.get('Dropbox-API-Result');
    if (!apiResultHeader) {
      throw new StorageError('UNKNOWN', 'Missing Dropbox-API-Result header on download.');
    }

    const meta = JSON.parse(apiResultHeader) as {
      name: string;
      path_lower: string;
      path_display: string;
      rev: string;
      size: number;
      content_hash?: string;
    };

    const buffer = await response.arrayBuffer();
    return {
      bytes: new Uint8Array(buffer),
      rev: meta.rev,
      pathLower: meta.path_lower,
      pathDisplay: meta.path_display,
      name: meta.name,
      size: meta.size,
      contentHash: meta.content_hash,
    };
  }

  async uploadTextFile(
    path: string,
    content: string,
    options: { mode: 'add' | 'update'; rev?: string },
  ): Promise<UploadResult> {
    const bytes = new TextEncoder().encode(content);
    return this.uploadBinaryFile(path, bytes, options);
  }

  async uploadBinaryFile(
    path: string,
    bytes: Uint8Array,
    options: { mode: 'add' | 'overwrite' | 'update'; rev?: string },
  ): Promise<UploadResult> {
    let dropboxMode: unknown = 'add';
    if (options.mode === 'overwrite') {
      dropboxMode = 'overwrite';
    } else if (options.mode === 'update') {
      if (!options.rev) {
        throw new StorageError('CONFLICT_REV', 'Update mode requires the current file rev.');
      }
      dropboxMode = { '.tag': 'update', update: options.rev };
    }

    const apiPath = normalizeApiPath(path);
    const apiArg = encodeDropboxApiArg({
      path: apiPath,
      mode: dropboxMode,
      autorename: false,
      mute: false,
      strict_conflict: true,
    });

    const bodyCopy = new Uint8Array(bytes.byteLength);
    bodyCopy.set(bytes);
    const blob = new Blob([bodyCopy], { type: 'application/octet-stream' });

    const response = await this.executeFetch(`${CONTENT_BASE}/files/upload`, (token) => ({
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/octet-stream',
        'Dropbox-API-Arg': apiArg,
      },
      body: blob,
    }));

    const meta = (await response.json()) as {
      id: string;
      name: string;
      path_lower: string;
      path_display: string;
      rev: string;
      size: number;
      content_hash?: string;
    };

    return {
      id: meta.id,
      name: meta.name,
      pathLower: meta.path_lower,
      pathDisplay: meta.path_display,
      rev: meta.rev,
      size: meta.size,
      contentHash: meta.content_hash,
    };
  }

  async deleteFile(path: string): Promise<void> {
    await this.rpc('files/delete_v2', { path: normalizeApiPath(path) });
  }

  async getOrCreateDirectLink(path: string): Promise<string> {
    const apiPath = normalizeApiPath(path);
    const existing = await this.rpc<{ links: Array<{ url: string }> }>('sharing/list_shared_links', {
      path: apiPath,
      direct_only: true,
    });

    const firstExisting = existing.links[0]?.url;
    if (firstExisting) {
      return toDirectDownloadUrl(firstExisting);
    }

    try {
      const created = await this.rpc<{ url: string }>('sharing/create_shared_link_with_settings', {
        path: apiPath,
        settings: {
          requested_visibility: 'public',
          access: 'viewer',
        },
      });
      return toDirectDownloadUrl(created.url);
    } catch (error) {
      if (error instanceof StorageError && error.message.includes('shared_link_already_exists')) {
        const retryLinks = await this.rpc<{ links: Array<{ url: string }> }>(
          'sharing/list_shared_links',
          { path: apiPath },
        );
        const found = retryLinks.links[0]?.url;
        if (found) {
          return toDirectDownloadUrl(found);
        }
      }
      throw error;
    }
  }
}
