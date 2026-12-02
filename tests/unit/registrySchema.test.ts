import { describe, expect, it } from 'vitest';
import { ExtraModuleRegistrySchema } from '@/domain/mybible/registrySchema';

describe('ExtraModuleRegistrySchema', () => {
  it('validates a compliant MyBible registry JSON', () => {
    const sample = {
      url: 'https://dl.dropbox.com/scl/fi/abc/IBBLRdev.registry.json?rlkey=xyz',
      file_name: 'IBBLRdev.registry.json',
      description: 'Lectura devocional IBBLR',
      modules: [
        {
          download_url: 'https://dl.dropbox.com/scl/fi/def/26-12-IBBLR.plan.zip?rlkey=xyz',
          file_name: '26-12-IBBLR.plan.zip',
          language_code: '',
          description: 'Lectura devocional diciembre 2026',
          update_date: '2026-12-01',
          update_info: '(2026-12-01) Creación',
        },
      ],
    };

    const parsed = ExtraModuleRegistrySchema.safeParse(sample);
    expect(parsed.success).toBe(true);
  });

  it('rejects invalid registry filename and invalid update_date', () => {
    const invalid = {
      url: 'https://dl.dropbox.com/s/123/test.json',
      file_name: 'wrong.json',
      description: 'Test',
      modules: [
        {
          download_url: 'https://dl.dropbox.com/s/123/mod.plan.zip',
          file_name: 'mod.plan.zip',
          description: 'Plan',
          update_date: '01-12-2026',
        },
      ],
    };

    const parsed = ExtraModuleRegistrySchema.safeParse(invalid);
    expect(parsed.success).toBe(false);
  });
});
