import { describe, expect, it } from 'vitest';
import {
  buildModuleFileName,
  MYBIBLE_MODULE_TYPES,
  parseModuleFileName,
} from '@/domain/mybible/moduleTypes';

describe('moduleTypes', () => {
  it('contains all 8 official MyBible module types', () => {
    expect(MYBIBLE_MODULE_TYPES).toHaveLength(8);
  });

  it('parses all 8 module filename conventions including Unicode abbreviations', () => {
    expect(parseModuleFileName('KJV+.SQLite3')).toEqual({
      abbreviation: 'KJV+',
      moduleType: 'bible',
      suffix: '',
      extension: '.SQLite3',
    });

    expect(parseModuleFileName('Лексикон.dictionary.SQLite3')?.moduleType).toBe('dictionary');
    expect(parseModuleFileName('KJV-s.subheadings.zip')?.moduleType).toBe('subheadings');
    expect(parseModuleFileName('OBX.crossreferences.zip')?.moduleType).toBe('crossreferences');
    expect(parseModuleFileName('RCAS.commentaries.SQLite3')?.moduleType).toBe('commentaries');
    expect(parseModuleFileName('26-12-IBBLR.plan.zip')?.moduleType).toBe('plan');
    expect(parseModuleFileName('DCF-d.devotions.SQLite3')?.moduleType).toBe('devotions');
    expect(parseModuleFileName('Aramaic.bundle.zip')?.moduleType).toBe('bundle');
  });

  it('rejects empty abbreviations and invalid filesystem characters', () => {
    expect(parseModuleFileName('.plan.zip')).toBeNull();
    expect(parseModuleFileName('bad/name.plan.zip')).toBeNull();
    expect(parseModuleFileName('')).toBeNull();
  });

  it('builds valid filenames and enforces .zip for bundle modules', () => {
    expect(buildModuleFileName('Génesis', 'plan', '.zip')).toBe('Génesis.plan.zip');
    expect(() => buildModuleFileName('Aramaic', 'bundle', '.SQLite3')).toThrow();
  });
});
