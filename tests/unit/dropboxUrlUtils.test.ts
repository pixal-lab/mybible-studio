import { describe, expect, it } from 'vitest';
import {
  inspectDropboxUrl,
  toDirectDownloadUrl,
} from '@/infrastructure/dropbox/dropboxUrlUtils';

describe('dropboxUrlUtils', () => {
  it('converts legacy /s/ link to dl.dropbox.com without ?dl=0', () => {
    expect(toDirectDownloadUrl('https://www.dropbox.com/s/rrqw5lr0wl91dfw/SMPL.zip?dl=0')).toBe(
      'https://dl.dropbox.com/s/rrqw5lr0wl91dfw/SMPL.zip',
    );
  });

  it('converts modern /scl/fi/ link preserving rlkey and st while removing dl and e', () => {
    const raw =
      'https://www.dropbox.com/scl/fi/si233xdw6tkf53zcbvion/25-1-IBBLR.plan.zip?rlkey=n67rhwc4f2j3vykflt03ir8dm&e=1&st=48em002k&dl=0';
    expect(toDirectDownloadUrl(raw)).toBe(
      'https://dl.dropbox.com/scl/fi/si233xdw6tkf53zcbvion/25-1-IBBLR.plan.zip?rlkey=n67rhwc4f2j3vykflt03ir8dm&st=48em002k',
    );
  });

  it('audits URL issues accurately', () => {
    expect(
      inspectDropboxUrl(
        'https://www.dropbox.com/scl/fi/abc/test.plan.zip?st=1&dl=0',
      ),
    ).toEqual(['NON_DIRECT_HOST', 'DL_PARAM_PRESENT', 'MISSING_RLKEY_ON_SCL']);

    expect(
      inspectDropboxUrl(
        'https://dl.dropbox.com/scl/fi/abc/test.plan.zip?rlkey=xyz&st=1',
      ),
    ).toEqual([]);
  });
});
