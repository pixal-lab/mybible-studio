import { describe, expect, it, vi } from 'vitest';
import { StorageError } from '@/domain/ports/CloudStoragePort';
import { DropboxClient, encodeDropboxApiArg } from '@/infrastructure/dropbox/dropboxClient';
import type { DropboxOAuthTokens } from '@/infrastructure/dropbox/dropboxPkceAuth';

function createClient(initialTokens: DropboxOAuthTokens | null, refreshMock?: ReturnType<typeof vi.fn>) {
  let tokens = initialTokens;
  const refreshFn =
    refreshMock ??
    vi.fn(async (rt: string) => ({
      accessToken: 'refreshed-access',
      refreshToken: rt,
      expiresAt: Date.now() + 3600_000,
    }));

  const client = new DropboxClient({
    getTokens: () => tokens,
    setTokens: (next) => {
      tokens = next;
    },
    clearSession: () => {
      tokens = null;
    },
    refreshTokens: refreshFn,
  });

  return { client, getTokens: () => tokens, refreshFn };
}

describe('DropboxClient', () => {
  it('escapes non-ASCII characters in Dropbox-API-Arg header', () => {
    const encoded = encodeDropboxApiArg({ path: '/Planes/Génesis-España.plan.zip' });
    expect(encoded).toContain('\\u00e9');
    expect(encoded).toContain('\\u00f1');
    expect(/^[\x20-\x7e]+$/.test(encoded)).toBe(true);
  });

  it('paginates listFolderAll across has_more pages', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            entries: [{ '.tag': 'file', id: '1', name: 'a.registry.json', path_lower: '/a.registry.json', path_display: '/a.registry.json' }],
            cursor: 'cur-1',
            has_more: true,
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            entries: [{ '.tag': 'file', id: '2', name: 'b.plan.zip', path_lower: '/b.plan.zip', path_display: '/b.plan.zip' }],
            cursor: 'cur-2',
            has_more: false,
          }),
          { status: 200 },
        ),
      );

    const { client } = createClient({
      accessToken: 'tok-1',
      refreshToken: 'ref-1',
      expiresAt: Date.now() + 3600_000,
    });

    const entries = await client.listFolderAll('', true);
    expect(entries).toHaveLength(2);
    expect(entries.map((e) => e.name)).toEqual(['a.registry.json', 'b.plan.zip']);
    fetchSpy.mockRestore();
  });

  it('throws StorageError instead of returning empty array on HTTP failure', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('Internal Error', { status: 500 }));

    const { client } = createClient({
      accessToken: 'tok-1',
      refreshToken: 'ref-1',
      expiresAt: Date.now() + 3600_000,
    });

    await expect(client.listFolderAll('')).rejects.toBeInstanceOf(StorageError);
    fetchSpy.mockRestore();
  });

  it('shares a single refresh_token flight across concurrent 401 requests', async () => {
    const refreshMock = vi.fn(async (rt: string) => ({
      accessToken: 'fresh-tok',
      refreshToken: rt,
      expiresAt: Date.now() + 3600_000,
    }));

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const auth = (init?.headers as Record<string, string>)?.Authorization;
      if (auth === 'Bearer stale-tok') {
        return new Response('expired', { status: 401 });
      }
      return new Response(
        JSON.stringify({ entries: [], cursor: 'c', has_more: false }),
        { status: 200 },
      );
    });

    const { client } = createClient(
      {
        accessToken: 'stale-tok',
        refreshToken: 'ref-1',
        expiresAt: Date.now() + 3600_000,
      },
      refreshMock,
    );

    const [r1, r2] = await Promise.all([client.listFolderAll(''), client.listFolderAll('')]);
    expect(r1).toEqual([]);
    expect(r2).toEqual([]);
    expect(refreshMock).toHaveBeenCalledTimes(1);
    fetchSpy.mockRestore();
  });

  it('throws CONFLICT_REV when uploadTextFile gets HTTP 409 conflict', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error_summary: 'path/conflict/file/...' }), {
        status: 409,
      }),
    );

    const { client } = createClient({
      accessToken: 'tok-1',
      refreshToken: 'ref-1',
      expiresAt: Date.now() + 3600_000,
    });

    await expect(
      client.uploadTextFile('/test.registry.json', '{}', { mode: 'update', rev: 'old-rev' }),
    ).rejects.toMatchObject({ code: 'CONFLICT_REV' });

    fetchSpy.mockRestore();
  });

  it('recovers existing shared link when create_shared_link reports shared_link_already_exists', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ links: [] }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error_summary: 'shared_link_already_exists/..' }),
          { status: 409 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            links: [
              {
                url: 'https://www.dropbox.com/scl/fi/id1/test.plan.zip?rlkey=k1&dl=0',
              },
            ],
          }),
          { status: 200 },
        ),
      );

    const { client } = createClient({
      accessToken: 'tok-1',
      refreshToken: 'ref-1',
      expiresAt: Date.now() + 3600_000,
    });

    const url = await client.getOrCreateDirectLink('/test.plan.zip');
    expect(url).toBe('https://dl.dropbox.com/scl/fi/id1/test.plan.zip?rlkey=k1');
    fetchSpy.mockRestore();
  });
});
