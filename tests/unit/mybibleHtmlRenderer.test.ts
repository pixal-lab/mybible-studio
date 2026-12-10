import { describe, expect, it } from 'vitest';
import {
  applyMyBibleThemeColors,
  MYBIBLE_THEME_PALETTES,
  renderMyBibleHtml,
  scopeAndThemeHtmlStyle,
  validateMyBibleHtmlFragment,
} from '@/infrastructure/html/mybibleHtmlRenderer';

describe('mybibleHtmlRenderer', () => {
  it('sanitizes dangerous tags and event handlers while preserving MyBible links', () => {
    const raw =
      '<p>Read <a href="B:10 1:1">Gen 1:1</a> and <a href="S:H1254">H1254</a></p>' +
      '<script>alert(1)</script><img src="x" onerror="alert(2)">';
    const result = renderMyBibleHtml(raw, { theme: 'day' });

    expect(result.sanitizedHtml).toContain('href="B:10 1:1"');
    expect(result.sanitizedHtml).toContain('href="S:H1254"');
    expect(result.sanitizedHtml).not.toContain('<script');
    expect(result.sanitizedHtml).not.toContain('onerror');
  });

  it('resolves %COLOR_*% tokens and <font color="0..5"> for day and night themes', () => {
    const raw =
      '<span style="color: %COLOR_RED%">Alert</span> <font color="3">Note</font>';
    const dayHtml = applyMyBibleThemeColors(raw, 'day');
    const nightHtml = applyMyBibleThemeColors(raw, 'night');

    expect(dayHtml).toContain(MYBIBLE_THEME_PALETTES.day.red);
    expect(dayHtml).toContain(MYBIBLE_THEME_PALETTES.day.blue);
    expect(nightHtml).toContain(MYBIBLE_THEME_PALETTES.night.red);
    expect(nightHtml).toContain(MYBIBLE_THEME_PALETTES.night.blue);
  });

  it('flags forbidden <html>/<body> wrapper tags and <script> in validation', () => {
    const check = validateMyBibleHtmlFragment('<html><body><script>x</script></body></html>');
    expect(check.hasForbiddenWrapperTags).toBe(true);
    expect(check.hasScriptTag).toBe(true);
  });

  it('scopes and themes html_style CSS rules safely', () => {
    const css = 'h3 { color: %COLOR_BLUE%; } @import url("evil"); <script>';
    const scoped = scopeAndThemeHtmlStyle(css, '[data-mybible-preview="true"]', 'night');
    expect(scoped).toContain('[data-mybible-preview="true"] h3');
    expect(scoped).toContain(MYBIBLE_THEME_PALETTES.night.blue);
    expect(scoped).not.toContain('@import');
    expect(scoped).not.toContain('<script');
  });
});
