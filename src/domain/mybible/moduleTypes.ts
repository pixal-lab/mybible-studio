export const MYBIBLE_MODULE_TYPES = [
  'bible',
  'dictionary',
  'subheadings',
  'crossreferences',
  'commentaries',
  'plan',
  'devotions',
  'bundle',
] as const;

export type MyBibleModuleType = (typeof MYBIBLE_MODULE_TYPES)[number];

export interface ModuleTypeSpec {
  readonly type: MyBibleModuleType;
  readonly suffix: string;
  readonly isLanguageNeutralInRegistry: boolean;
  readonly alwaysZipPackage: boolean;
}

export const MODULE_TYPE_SPECS: Record<MyBibleModuleType, ModuleTypeSpec> = {
  bible: {
    type: 'bible',
    suffix: '',
    isLanguageNeutralInRegistry: false,
    alwaysZipPackage: false,
  },
  dictionary: {
    type: 'dictionary',
    suffix: '.dictionary',
    isLanguageNeutralInRegistry: false,
    alwaysZipPackage: false,
  },
  subheadings: {
    type: 'subheadings',
    suffix: '.subheadings',
    isLanguageNeutralInRegistry: false,
    alwaysZipPackage: false,
  },
  crossreferences: {
    type: 'crossreferences',
    suffix: '.crossreferences',
    isLanguageNeutralInRegistry: true,
    alwaysZipPackage: false,
  },
  commentaries: {
    type: 'commentaries',
    suffix: '.commentaries',
    isLanguageNeutralInRegistry: false,
    alwaysZipPackage: false,
  },
  plan: {
    type: 'plan',
    suffix: '.plan',
    isLanguageNeutralInRegistry: true,
    alwaysZipPackage: false,
  },
  devotions: {
    type: 'devotions',
    suffix: '.devotions',
    isLanguageNeutralInRegistry: false,
    alwaysZipPackage: false,
  },
  bundle: {
    type: 'bundle',
    suffix: '.bundle',
    isLanguageNeutralInRegistry: false,
    alwaysZipPackage: true,
  },
};

export interface ParsedModuleFileName {
  abbreviation: string;
  moduleType: MyBibleModuleType;
  suffix: string;
  extension: '.SQLite3' | '.zip' | '';
}

const SUFFIX_MATCH_ORDER: readonly MyBibleModuleType[] = [
  'crossreferences',
  'commentaries',
  'subheadings',
  'dictionary',
  'devotions',
  'bundle',
  'plan',
];

const INVALID_FILENAME_CHARS = /[\\/:*?"<>|]/;

/**
 * Parses a MyBible module filename (`<abbr><.suffix>.SQLite3` or `<abbr><.suffix>.zip`).
 * Returns `null` if the filename has an empty abbreviation or invalid filesystem characters.
 */
export function parseModuleFileName(fileName: string): ParsedModuleFileName | null {
  const trimmed = fileName.trim();
  if (!trimmed || INVALID_FILENAME_CHARS.test(trimmed)) {
    return null;
  }

  let extension: ParsedModuleFileName['extension'] = '';
  let base = trimmed;

  if (/\.sqlite3$/i.test(base)) {
    extension = '.SQLite3';
    base = base.slice(0, -'.SQLite3'.length);
  } else if (/\.zip$/i.test(base)) {
    extension = '.zip';
    base = base.slice(0, -'.zip'.length);
  }

  for (const type of SUFFIX_MATCH_ORDER) {
    const suffix = MODULE_TYPE_SPECS[type].suffix;
    if (base.toLowerCase().endsWith(suffix.toLowerCase())) {
      const abbreviation = base.slice(0, base.length - suffix.length).trim();
      if (!abbreviation) {
        return null;
      }
      return {
        abbreviation,
        moduleType: type,
        suffix,
        extension,
      };
    }
  }

  if (!base.trim()) {
    return null;
  }

  return {
    abbreviation: base.trim(),
    moduleType: 'bible',
    suffix: '',
    extension,
  };
}

export function buildModuleFileName(
  abbreviation: string,
  moduleType: MyBibleModuleType,
  extension: '.SQLite3' | '.zip',
): string {
  const cleanAbbr = abbreviation.trim();
  if (!cleanAbbr || INVALID_FILENAME_CHARS.test(cleanAbbr)) {
    throw new Error(`Invalid module abbreviation: "${abbreviation}"`);
  }
  const spec = MODULE_TYPE_SPECS[moduleType];
  if (spec.alwaysZipPackage && extension !== '.zip') {
    throw new Error('Bundle modules must use the .zip extension');
  }
  return `${cleanAbbr}${spec.suffix}${extension}`;
}
