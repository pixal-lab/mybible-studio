import type { ModuleAdapter } from '@/domain/adapters/ModuleAdapter';
import {
  MODULE_TYPE_SPECS,
  MYBIBLE_MODULE_TYPES,
  type MyBibleModuleType,
} from '@/domain/mybible/moduleTypes';
import { validateModuleSummaryByType } from '@/domain/mybible/moduleValidators';

function createBaseAdapter(
  type: MyBibleModuleType,
  capabilities: ModuleAdapter['capabilities'],
  routePath?: string,
): ModuleAdapter {
  const spec = MODULE_TYPE_SPECS[type];
  return {
    type,
    suffix: spec.suffix,
    routePath,
    supportsLanguageCodeInRegistry: !spec.isLanguageNeutralInRegistry,
    capabilities,
    validateSummary: validateModuleSummaryByType,
  };
}

export const MODULE_ADAPTERS: Record<MyBibleModuleType, ModuleAdapter> = {
  bible: createBaseAdapter('bible', { inspect: true, validate: true, create: false, edit: false }),
  dictionary: createBaseAdapter(
    'dictionary',
    {
      inspect: true,
      validate: true,
      create: false,
      edit: false,
    },
    '/dictionary',
  ),
  subheadings: createBaseAdapter(
    'subheadings',
    {
      inspect: true,
      validate: true,
      create: false,
      edit: false,
    },
    '/subheadings',
  ),
  crossreferences: createBaseAdapter(
    'crossreferences',
    {
      inspect: true,
      validate: true,
      create: false,
      edit: false,
    },
    '/crossreferences',
  ),
  commentaries: createBaseAdapter(
    'commentaries',
    {
      inspect: true,
      validate: true,
      create: false,
      edit: false,
    },
    '/commentaries',
  ),
  plan: createBaseAdapter(
    'plan',
    { inspect: true, validate: true, create: true, edit: true },
    '/plans',
  ),
  devotions: createBaseAdapter(
    'devotions',
    {
      inspect: true,
      validate: true,
      create: true,
      edit: true,
    },
    '/devotions',
  ),
  bundle: createBaseAdapter(
    'bundle',
    { inspect: true, validate: true, create: false, edit: false },
    '/bundles',
  ),
};

export function getModuleAdapter(type: MyBibleModuleType): ModuleAdapter {
  return MODULE_ADAPTERS[type];
}

export function getAllModuleAdapters(): ModuleAdapter[] {
  return MYBIBLE_MODULE_TYPES.map((type) => MODULE_ADAPTERS[type]);
}
