import type { Page } from '@playwright/test';

export const MOCK_REGISTRY_PATH = '/MyBible/IBBLRdev.registry.json';

export const MOCK_REGISTRY_DATA = {
  description: 'IBBLR Dev Modules',
  file_name: 'IBBLRdev.registry.json',
  url: 'https://dl.dropbox.com/s/mock/IBBLRdev.registry.json?dl=1',
  modules: [
    {
      name: 'plan_anual',
      description: 'Plan de lectura anual',
      download_url: 'https://dl.dropbox.com/s/mock/plan_anual.plan.zip?dl=1',
      file_name: 'plan_anual.plan.zip',
      update_date: '2026-01-15',
      update_info: 'Initial release',
    },
  ],
};

export async function seedDropboxSession(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'mybible_studio_dropbox_session_v1',
      JSON.stringify({
        tokens: {
          accessToken: 'mock-access-token',
          refreshToken: 'mock-refresh-token',
          expiresAt: Date.now() + 3600_000,
        },
        account: {
          accountId: 'dbid:mock-123',
          name: 'Tester Studio',
          email: 'tester@example.com',
        },
      }),
    );
  });
}

export async function mockDropboxApi(page: Page): Promise<void> {
  await page.route('https://api.dropboxapi.com/2/**', async (route) => {
    const url = route.request().url();
    if (url.endsWith('/users/get_current_account')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          account_id: 'dbid:mock-123',
          email: 'tester@example.com',
          name: { display_name: 'Tester Studio' },
        }),
      });
      return;
    }

    if (url.endsWith('/files/list_folder')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          entries: [
            {
              '.tag': 'file',
              id: 'id:reg-1',
              name: 'IBBLRdev.registry.json',
              path_lower: '/mybible/ibblrdev.registry.json',
              path_display: MOCK_REGISTRY_PATH,
              rev: 'rev-1',
              size: 512,
              server_modified: '2026-01-15T12:00:00Z',
            },
            {
              '.tag': 'file',
              id: 'id:plan-1',
              name: 'plan_anual.plan.zip',
              path_lower: '/mybible/plan_anual.plan.zip',
              path_display: '/MyBible/plan_anual.plan.zip',
              rev: 'rev-p1',
              size: 2048,
              server_modified: '2026-01-15T12:00:00Z',
            },
          ],
          cursor: 'mock-cursor',
          has_more: false,
        }),
      });
      return;
    }

    if (url.endsWith('/sharing/list_shared_links')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ links: [] }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({}),
    });
  });

  await page.route('https://content.dropboxapi.com/2/**', async (route) => {
    const url = route.request().url();
    if (url.endsWith('/files/download')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/octet-stream',
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Expose-Headers': 'Dropbox-API-Result',
          'Dropbox-API-Result': JSON.stringify({
            name: 'IBBLRdev.registry.json',
            path_lower: '/mybible/ibblrdev.registry.json',
            path_display: MOCK_REGISTRY_PATH,
            rev: 'rev-1',
            size: 512,
          }),
        },
        body: JSON.stringify(MOCK_REGISTRY_DATA),
      });
      return;
    }

    if (url.endsWith('/files/upload')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'id:reg-1',
          name: 'IBBLRdev.registry.json',
          path_lower: '/mybible/ibblrdev.registry.json',
          path_display: MOCK_REGISTRY_PATH,
          rev: 'rev-2',
          size: 520,
          server_modified: '2026-01-16T12:00:00Z',
        }),
      });
      return;
    }

    await route.fulfill({ status: 404, body: 'Not mocked' });
  });
}
