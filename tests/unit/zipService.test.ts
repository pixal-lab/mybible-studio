import { strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { createUtf8Zip, extractZipEntries } from '@/infrastructure/archive/zipService';

describe('zipService', () => {
  it('creates and extracts compressed UTF-8 ZIP entries cleanly', () => {
    const zipBytes = createUtf8Zip([
      { name: 'Génesis-España.plan.SQLite3', data: 'sample-content' },
    ]);

    const entries = extractZipEntries(zipBytes);
    expect(Object.keys(entries)).toContain('Génesis-España.plan.SQLite3');
    expect(strFromU8(entries['Génesis-España.plan.SQLite3']!)).toBe('sample-content');
  });
});
