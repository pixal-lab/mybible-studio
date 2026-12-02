export function getDropboxAppKey(): string {
  return (import.meta.env.VITE_DROPBOX_APP_KEY ?? '').trim();
}

export function getDropboxRedirectUri(): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${window.location.origin}${normalizedBase}auth-callback.html`;
}
