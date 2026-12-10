import { describe, expect, it } from 'vitest';
import {
  applyMyBibleThemeColors,
  expandContentFragments,
  MYBIBLE_THEME_PALETTES,
  renderMyBibleHtml,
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

  it('expands content_fragments and guards against cyclic inclusions', () => {
    const fragments = {
      header: '<h2>Title</h2><!-- INCLUDE(sub) -->',
      sub: '<em>Subtitle</em>',
      loopA: '<!-- INCLUDE(loopB) -->',
      loopB: '<!-- INCLUDE(loopA) -->',
    };

    const ok = expandContentFragments('<!-- INCLUDE(header) -->', fragments);
    expect(ok.html).toBe('<h2>Title</h2><em>Subtitle</em>');
    expect(ok.missingFragmentIds).toEqual([]);
    expect(ok.recursiveFragmentIds).toEqual([]);

    const cyclic = expandContentFragments('<!-- INCLUDE(loopA) --><!-- INCLUDE(missing_id) -->', fragments);
    expect(cyclic.recursiveFragmentIds).toEqual(['loopA']);
    expect(cyclic.missingFragmentIds).toEqual(['missing_id']);
  });

  it('flags forbidden <html>/<body> wrapper tags and <script> in validation', () => {
    const check = validateMyBibleHtmlFragment('<html><body><script>x</script></body></html>');
    expect(check.hasForbiddenWrapperTags).toBe(true);
    expect(check.hasScriptTag).toBe(true);
  });
});
