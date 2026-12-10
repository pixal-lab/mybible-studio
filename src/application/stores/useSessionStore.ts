import { create } from 'zustand';
import type { CloudAccountInfo } from '@/domain/ports/CloudStoragePort';
import { StorageError } from '@/domain/ports/CloudStoragePort';
import i18n from '@/infrastructure/i18n/i18n';
import { DropboxClient } from '@/infrastructure/dropbox/dropboxClient';
import {
  authorizeWithDropbox,
  clearPendingPkce,
  consumeStoredOAuthCallback,
  exchangeCodeForTokens,
  refreshDropboxTokens,
  type DropboxOAuthTokens,
} from '@/infrastructure/dropbox/dropboxPkceAuth';

const SESSION_STORAGE_KEY = 'mybible_studio_dropbox_session_v1';

interface PersistedSession {
  tokens: DropboxOAuthTokens;
  account: CloudAccountInfo | null;
}

function loadPersistedSession(): PersistedSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedSession;
    if (!parsed.tokens?.accessToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

function persistSession(session: PersistedSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } else {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export interface SessionState {
  tokens: DropboxOAuthTokens | null;
  account: CloudAccountInfo | null;
  isConnecting: boolean;
  authError: string | null;
  connect: () => Promise<void>;
  completeRedirectCallback: () => Promise<string | null>;
  loadAccountProfile: () => Promise<void>;
  disconnect: () => void;
  clearError: () => void;
}

const initial = loadPersistedSession();

export const useSessionStore = create<SessionState>((set, get) => ({
  tokens: initial?.tokens ?? null,
  account: initial?.account ?? null,
  isConnecting: false,
  authError: null,

  connect: async () => {
    if (get().isConnecting) return;
    set({ isConnecting: true, authError: null });
    try {
      const result = await authorizeWithDropbox();
      if (result.mode === 'popup') {
        persistSession({ tokens: result.tokens, account: null });
        set({ tokens: result.tokens, isConnecting: false });
        await get().loadAccountProfile();
      }
      // If mode === 'redirect', browser navigates away to Dropbox
    } catch (error) {
      const message =
        error instanceof StorageError && error.code === 'OAUTH_CANCELLED'
          ? null
          : error instanceof Error
            ? error.message
            : i18n.t('dropbox.authFailed');
      set({ isConnecting: false, authError: message });
    }
  },

  completeRedirectCallback: async () => {
    const payload = consumeStoredOAuthCallback();
    if (!payload) {
      return null;
    }
    if (payload.error || !payload.code) {
      clearPendingPkce();
      set({
        isConnecting: false,
        authError:
          payload.errorDescription ?? payload.error ?? i18n.t('dropbox.authDenied'),
      });
      return '#/';
    }

    set({ isConnecting: true, authError: null });
    try {
      const { tokens, returnHash } = await exchangeCodeForTokens(payload.code, payload.state);
      persistSession({ tokens, account: null });
      set({ tokens, isConnecting: false });
      await get().loadAccountProfile();
      return returnHash;
    } catch (error) {
      set({
        isConnecting: false,
        authError:
          error instanceof Error ? error.message : i18n.t('dropbox.tokenExchangeFailed'),
      });
      return '#/';
    }
  },

  loadAccountProfile: async () => {
    if (!get().tokens) return;
    try {
      const account = await dropboxClient.getCurrentAccount();
      const currentTokens = get().tokens;
      if (currentTokens) {
        persistSession({ tokens: currentTokens, account });
      }
      set({ account });
    } catch {
      // Non-fatal: account profile can retry lazily
    }
  },

  disconnect: () => {
    clearPendingPkce();
    persistSession(null);
    set({ tokens: null, account: null, isConnecting: false, authError: null });
  },

  clearError: () => set({ authError: null }),
}));

export const dropboxClient = new DropboxClient({
  getTokens: () => useSessionStore.getState().tokens,
  setTokens: (tokens) => {
    const account = useSessionStore.getState().account;
    persistSession({ tokens, account });
    useSessionStore.setState({ tokens });
  },
  clearSession: () => {
    persistSession(null);
    useSessionStore.setState({ tokens: null, account: null });
  },
  refreshTokens: refreshDropboxTokens,
});
