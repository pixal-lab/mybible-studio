import { z } from 'zod';

export const RegistryModuleEntrySchema = z.object({
  download_url: z.string().url(),
  file_name: z.string().min(1),
  language_code: z.string().optional().default(''),
  description: z.string().min(1),
  update_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD date format'),
  update_info: z.string().optional().default(''),
});

export const ExtraModuleRegistrySchema = z.object({
  url: z.union([z.string().url(), z.literal('')]),
  file_name: z.string().regex(/\.registry\.json$/i, 'Must end with .registry.json'),
  description: z.string().min(1),
  modules: z.array(RegistryModuleEntrySchema),
});

export type RegistryModuleEntry = z.infer<typeof RegistryModuleEntrySchema>;
export type ExtraModuleRegistry = z.infer<typeof ExtraModuleRegistrySchema>;
