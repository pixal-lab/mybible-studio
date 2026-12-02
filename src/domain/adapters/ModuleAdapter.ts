import type { MyBibleModuleType } from '@/domain/mybible/moduleTypes';

export interface ValidationIssue {
  code: string;
  severity: 'error' | 'warning' | 'info';
  messageKey: string;
  params?: Record<string, string | number>;
}

export interface ModuleInspectionSummary {
  moduleType: MyBibleModuleType;
  tables: string[];
  indexes: string[];
  info: Record<string, string>;
  rowCounts: Record<string, number>;
  issues: ValidationIssue[];
}

export interface ModuleAdapter<TModel = unknown> {
  readonly type: MyBibleModuleType;
  readonly suffix: string;
  readonly supportsLanguageCodeInRegistry: boolean;
  readonly capabilities: {
    readonly inspect: boolean;
    readonly validate: boolean;
    readonly create: boolean;
    readonly edit: boolean;
  };
  validateSummary?(summary: ModuleInspectionSummary): ValidationIssue[];
  createEmptyModel?(): TModel;
}
