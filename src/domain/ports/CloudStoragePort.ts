export type StorageErrorCode =
  | 'UNAUTHORIZED'
  | 'EXPIRED_REFRESH'
  | 'CONFLICT_REV'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'NETWORK_OFFLINE'
  | 'QUOTA_EXCEEDED'
  | 'MISSING_APP_KEY'
  | 'OAUTH_CANCELLED'
  | 'OAUTH_STATE_MISMATCH'
  | 'UNKNOWN';

export class StorageError extends Error {
  readonly code: StorageErrorCode;
  readonly status?: number;
  readonly retryAfterSeconds?: number;

  constructor(
    code: StorageErrorCode,
    message: string,
    options?: { status?: number; retryAfterSeconds?: number; cause?: unknown },
  ) {
    super(message, { cause: options?.cause });
    this.name = 'StorageError';
    this.code = code;
    this.status = options?.status;
    this.retryAfterSeconds = options?.retryAfterSeconds;
  }
}

export interface CloudFileEntry {
  tag: 'file' | 'folder';
  id: string;
  name: string;
  pathLower: string;
  pathDisplay: string;
  rev?: string;
  size?: number;
  serverModified?: string;
  contentHash?: string;
}

export interface CloudAccountInfo {
  accountId: string;
  displayName: string;
  email: string;
}

export interface DownloadedTextFile {
  content: string;
  rev: string;
  pathLower: string;
  pathDisplay: string;
  name: string;
  contentHash?: string;
}

export interface DownloadedBinaryFile {
  bytes: Uint8Array;
  rev: string;
  pathLower: string;
  pathDisplay: string;
  name: string;
  size: number;
  contentHash?: string;
}

export interface UploadResult {
  id: string;
  name: string;
  pathLower: string;
  pathDisplay: string;
  rev: string;
  size: number;
  contentHash?: string;
}

export interface CloudStoragePort {
  getCurrentAccount(): Promise<CloudAccountInfo>;
  listFolderAll(path: string, recursive?: boolean): Promise<CloudFileEntry[]>;
  downloadTextFile(path: string): Promise<DownloadedTextFile>;
  downloadBinaryFile(path: string): Promise<DownloadedBinaryFile>;
  uploadTextFile(
    path: string,
    content: string,
    options: { mode: 'add' | 'update'; rev?: string },
  ): Promise<UploadResult>;
  uploadBinaryFile(
    path: string,
    bytes: Uint8Array,
    options: { mode: 'add' | 'overwrite' | 'update'; rev?: string },
  ): Promise<UploadResult>;
  deleteFile(path: string): Promise<void>;
  getOrCreateDirectLink(path: string): Promise<string>;
}
