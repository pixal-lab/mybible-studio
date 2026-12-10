import { StorageError } from '@/domain/ports/CloudStoragePort';
import { getDropboxAppKey, getDropboxRedirectUri } from '@/infrastructure/dropbox/dropboxConfig';

const DROPBOX_AUTH_ENDPOINT = 'https://www.dropbox.com/oauth2/authorize';
const DROPBOX_TOKEN_ENDPOINT = 'https://api.dropboxapi.com/oauth2/token';

const PKCE_SESSION_KEY = 'mybible_studio_pkce_pending';
const PKCE_LOCAL_FALLBACK_KEY = 'mybible_studio_pkce_pending_tmp';
const OAUTH_CALLBACK_SESSION_KEY = 'mybible_studio_oauth_callback';
const OAUTH_CALLBACK_LOCAL_KEY = 'mybible_studio_oauth_callback_tmp';

export interface PendingPkceState {
  codeVerifier: string;
  state: string;
  returnHash: string;
  createdAt: number;
}

export interface DropboxOAuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  accountId?: string;
}

export interface OAuthCallbackPayload {
  type: 'mybible-studio:dropbox-oauth';
  code: string | null;
  state: string | null;
  error: string | null;
  errorDescription: string | null;
  receivedAt: number;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function generateCodeVerifier(): string {
  const bytes = new Uint8Array(64);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export async function generateCodeChallenge(verifier: string): Promise<string> {
  const encoded = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return toBase64Url(new Uint8Array(digest));
}

function savePendingPkce(pending: PendingPkceState): void {
  const serialized = JSON.stringify(pending);
  try {
    sessionStorage.setItem(PKCE_SESSION_KEY, serialized);
  } catch {
    // Ignore storage errors
  }
  try {
    localStorage.setItem(PKCE_LOCAL_FALLBACK_KEY, serialized);
  } catch {
    // Ignore storage errors
  }
}

const PKCE_TTL_MS = 15 * 60 * 1000;

export function loadPendingPkce(): PendingPkceState | null {
  for (const storage of [sessionStorage, localStorage]) {
    const key = storage === sessionStorage ? PKCE_SESSION_KEY : PKCE_LOCAL_FALLBACK_KEY;
    try {
      const raw = storage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as PendingPkceState;
        if (parsed.codeVerifier && parsed.state) {
          if (
            typeof parsed.createdAt === 'number' &&
            Number.isFinite(parsed.createdAt) &&
            Date.now() - parsed.createdAt <= PKCE_TTL_MS
          ) {
            return parsed;
          }
          clearPendingPkce();
          return null;
        }
      }
    } catch {
      // Ignore corrupt storage
    }
  }
  return null;
}

export function clearPendingPkce(): void {
  try {
    sessionStorage.removeItem(PKCE_SESSION_KEY);
    sessionStorage.removeItem(OAUTH_CALLBACK_SESSION_KEY);
  } catch {
    // Ignore
  }
  try {
    localStorage.removeItem(PKCE_LOCAL_FALLBACK_KEY);
    localStorage.removeItem(OAUTH_CALLBACK_LOCAL_KEY);
  } catch {
    // Ignore
  }
}

export function consumeStoredOAuthCallback(): OAuthCallbackPayload | null {
  for (const [storage, key] of [
    [sessionStorage, OAUTH_CALLBACK_SESSION_KEY],
    [localStorage, OAUTH_CALLBACK_LOCAL_KEY],
  ] as const) {
    try {
      const raw = storage.getItem(key);
      if (raw) {
        storage.removeItem(key);
        return JSON.parse(raw) as OAuthCallbackPayload;
      }
    } catch {
      // Ignore
    }
  }
  return null;
}

export function isPreferRedirectBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const narrowScreen = window.innerWidth < 768;
  return coarsePointer && narrowScreen;
}

export async function createDropboxAuthorizeRequest(): Promise<{
  authUrl: string;
  pending: PendingPkceState;
}> {
  const appKey = getDropboxAppKey();
  if (!appKey) {
    throw new StorageError('MISSING_APP_KEY', 'VITE_DROPBOX_APP_KEY is not configured.');
  }

  const codeVerifier = generateCodeVerifier();
  const codeChallenge = await generateCodeChallenge(codeVerifier);
  const state = crypto.randomUUID();
  const pending: PendingPkceState = {
    codeVerifier,
    state,
    returnHash: window.location.hash || '#/',
    createdAt: Date.now(),
  };

  savePendingPkce(pending);

  const params = new URLSearchParams({
    client_id: appKey,
    response_type: 'code',
    redirect_uri: getDropboxRedirectUri(),
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
    token_access_type: 'offline',
    state,
  });

  return {
    authUrl: `${DROPBOX_AUTH_ENDPOINT}?${params.toString()}`,
    pending,
  };
}

export async function exchangeCodeForTokens(
  code: string,
  returnedState: string | null,
): Promise<{ tokens: DropboxOAuthTokens; returnHash: string }> {
  const appKey = getDropboxAppKey();
  if (!appKey) {
    throw new StorageError('MISSING_APP_KEY', 'VITE_DROPBOX_APP_KEY is not configured.');
  }

  const pending = loadPendingPkce();
  if (!pending || !returnedState || pending.state !== returnedState) {
    clearPendingPkce();
    throw new StorageError('OAUTH_STATE_MISMATCH', 'OAuth state validation failed.');
  }

  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    client_id: appKey,
    redirect_uri: getDropboxRedirectUri(),
    code_verifier: pending.codeVerifier,
  });

  const response = await fetch(DROPBOX_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    clearPendingPkce();
    throw new StorageError('UNAUTHORIZED', `Dropbox token exchange failed (${response.status}): ${errText}`, {
      status: response.status,
    });
  }

  const data = (await response.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    account_id?: string;
  };

  clearPendingPkce();

  const expiresInSec = data.expires_in ?? 14400;
  return {
    tokens: {
      accessToken: data.access_token,
      refreshToken: data.refresh_token ?? '',
      expiresAt: Date.now() + expiresInSec * 1000,
      accountId: data.account_id,
    },
    returnHash: pending.returnHash || '#/',
  };
}

export async function refreshDropboxTokens(refreshToken: string): Promise<DropboxOAuthTokens> {
  const appKey = getDropboxAppKey();
  if (!appKey) {
    throw new StorageError('MISSING_APP_KEY', 'VITE_DROPBOX_APP_KEY is not configured.');
  }
  if (!refreshToken) {
    throw new StorageError('EXPIRED_REFRESH', 'No refresh token available.');
  }

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: appKey,
  });

  let response: Response;
  try {
    response = await fetch(DROPBOX_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
  } catch (error) {
    throw new StorageError('NETWORK_OFFLINE', 'Network error refreshing Dropbox session', {
      cause: error,
    });
  }

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    if (response.status === 400 || response.status === 401) {
      throw new StorageError('EXPIRED_REFRESH', `Refresh token rejected: ${text}`, {
        status: response.status,
      });
    }
    throw new StorageError('UNKNOWN', `Refresh failed (${response.status}): ${text}`, {
      status: response.status,
    });
  }

  const data = (await response.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
    account_id?: string;
  };

  const expiresInSec = data.expires_in ?? 14400;
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? refreshToken,
    expiresAt: Date.now() + expiresInSec * 1000,
    accountId: data.account_id,
  };
}

export async function authorizeWithDropbox(): Promise<
  | { mode: 'redirect' }
  | { mode: 'popup'; tokens: DropboxOAuthTokens }
> {
  const { authUrl } = await createDropboxAuthorizeRequest();

  if (isPreferRedirectBrowser()) {
    window.location.assign(authUrl);
    return { mode: 'redirect' };
  }

  const width = 520;
  const height = 680;
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));

  const popup = window.open(
    authUrl,
    'mybible_studio_dropbox_oauth',
    `width=${width},height=${height},left=${left},top=${top},popup=yes`,
  );

  if (!popup || popup.closed) {
    // Popup blocked -> seamless same-tab redirect fallback
    window.location.assign(authUrl);
    return { mode: 'redirect' };
  }

  const payload = await new Promise<OAuthCallbackPayload>((resolve, reject) => {
    let settled = false;
    let channel: BroadcastChannel | null = null;

    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('storage', onStorage);
      channel?.close();
      window.clearInterval(closeMonitor);
    };

    const settlePayload = (data: Partial<OAuthCallbackPayload> | null) => {
      if (!data || data.type !== 'mybible-studio:dropbox-oauth' || settled) return;
      settled = true;
      cleanup();
      try {
        localStorage.removeItem('mybible_studio_oauth_callback_tmp');
      } catch {
        // Ignore
      }
      resolve(data as OAuthCallbackPayload);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.source && event.source !== popup) return;
      settlePayload(event.data as Partial<OAuthCallbackPayload> | null);
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key !== 'mybible_studio_oauth_callback_tmp' || !event.newValue) return;
      try {
        settlePayload(JSON.parse(event.newValue) as Partial<OAuthCallbackPayload>);
      } catch {
        // Ignore malformed payload
      }
    };

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel('mybible-studio:dropbox-oauth');
        channel.onmessage = (event) => {
          settlePayload(event.data as Partial<OAuthCallbackPayload> | null);
        };
      } catch {
        channel = null;
      }
    }

    const closeMonitor = window.setInterval(() => {
      if (popup.closed && !settled) {
        // Give postMessage/storage/BroadcastChannel a tiny tick before treating as cancelled
        window.setTimeout(() => {
          if (!settled) {
            settled = true;
            cleanup();
            clearPendingPkce();
            reject(new StorageError('OAUTH_CANCELLED', 'Dropbox sign-in window was closed.'));
          }
        }, 250);
      }
    }, 350);

    window.addEventListener('message', onMessage);
    window.addEventListener('storage', onStorage);
  });

  if (payload.error || !payload.code) {
    clearPendingPkce();
    throw new StorageError(
      payload.error === 'access_denied' ? 'OAUTH_CANCELLED' : 'UNAUTHORIZED',
      payload.errorDescription ?? payload.error ?? 'Dropbox authorization failed.',
    );
  }

  const { tokens } = await exchangeCodeForTokens(payload.code, payload.state);
  return { mode: 'popup', tokens };
}
