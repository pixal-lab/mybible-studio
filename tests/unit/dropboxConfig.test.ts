import { describe, expect, it } from 'vitest';
import { getDropboxRedirectUri } from '@/infrastructure/dropbox/dropboxConfig';

describe('dropboxConfig', () => {
  it('resolves callback URI under BASE_URL cleanly without double slashes', () => {
    const uri = getDropboxRedirectUri();
    expect(uri).toMatch(/^https?:\/\/.+\/auth-callback\.html$/);
    expect(uri).not.toContain('//auth-callback.html');
  });
});
