import { strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

export interface ZipEntryInput {
  name: string;
  data: Uint8Array | string;
}

/**
 * Packages files into a compressed DEFLATE ZIP archive with UTF-8 filename flags,
 * compatible with MyBible 4.8.0+ national-character module conventions.
 */
export function createUtf8Zip(entries: ZipEntryInput[], level: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 = 6): Uint8Array {
  const zippable: Zippable = {};
  for (const entry of entries) {
    const bytes = typeof entry.data === 'string' ? strToU8(entry.data) : entry.data;
    zippable[entry.name] = [bytes, { level }];
  }
  return zipSync(zippable, { level });
}

export function extractZipEntries(zipBytes: Uint8Array): Record<string, Uint8Array> {
  return unzipSync(zipBytes);
}
