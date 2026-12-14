import DOMPurify from 'dompurify';

export type MyBiblePreviewTheme = 'day' | 'night';

export interface MyBibleThemePalette {
  background: string;
  text: string;
  red: string;
  green: string;
  blue: string;
  purple: string;
  grey: string;
  link: string;
}

export const MYBIBLE_THEME_PALETTES: Record<MyBiblePreviewTheme, MyBibleThemePalette> = {
  day: {
    background: '#ffffff',
    text: '#1f2937',
    red: '#b91c1c',
    green: '#15803d',
    blue: '#1d4ed8',
    purple: '#7e22ce',
    grey: '#4b5563',
    link: '#0f766e',
  },
  night: {
    background: '#111827',
    text: '#e5e7eb',
    red: '#f87171',
    green: '#4ade80',
    blue: '#60a5fa',
    purple: '#c084fc',
    grey: '#9ca3af',
    link: '#2dd4bf',
  },
};

const COLOR_TOKEN_KEYS: Array<{ token: string; index: string; paletteKey: keyof MyBibleThemePalette }> = [
  { token: '%COLOR_TEXT%', index: '0', paletteKey: 'text' },
  { token: '%COLOR_RED%', index: '1', paletteKey: 'red' },
  { token: '%COLOR_GREEN%', index: '2', paletteKey: 'green' },
  { token: '%COLOR_BLUE%', index: '3', paletteKey: 'blue' },
  { token: '%COLOR_PURPLE%', index: '4', paletteKey: 'purple' },
  { token: '%COLOR_GREY%', index: '5', paletteKey: 'grey' },
];

const ALLOWED_MYBIBLE_URI_RE =
  /^(?:(?:https?|mailto|tel):|B:|S:|C:@|#)/i;

/**
 * Replaces MyBible `%COLOR_*%` placeholders and `<font color="0..5">` indices
 * with theme-appropriate hex colors for Day/Night preview.
 */
export function applyMyBibleThemeColors(
  html: string,
  theme: MyBiblePreviewTheme = 'day',
): string {
  const palette = MYBIBLE_THEME_PALETTES[theme];
  let result = html;

  for (const { token, index, paletteKey } of COLOR_TOKEN_KEYS) {
    const colorValue = palette[paletteKey];
    result = result.split(token).join(colorValue);
    // Replace `<font color='1'>` or `<font color="1">`
    const fontAttrRe = new RegExp(`(<font\\b[^>]*\\bcolor\\s*=\\s*['"])${index}(['"])`, 'gi');
    result = result.replace(fontAttrRe, `$1${colorValue}$2`);
  }

  return result;
}

export interface RenderMyBibleHtmlOptions {
  theme?: MyBiblePreviewTheme;
}

export interface RenderedMyBibleHtml {
  sanitizedHtml: string;
}

/**
 * Sanitizes raw MyBible HTML fragments with the shared DOMPurify policy.
 */
export function sanitizeMyBibleHtml(rawHtml: string): string {
  return DOMPurify.sanitize(rawHtml, {
    ALLOWED_URI_REGEXP: ALLOWED_MYBIBLE_URI_RE,
    FORBID_TAGS: ['html', 'head', 'body', 'script', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus'],
    ADD_TAGS: ['font'],
    ADD_ATTR: ['color', 'face', 'size', 'href', 'target', 'class', 'style'],
  });
}

/**
 * Resolves MyBible theme colors and sanitizes HTML via DOMPurify
 * so it is safe to render inside React previews.
 */
export function renderMyBibleHtml(
  rawHtml: string,
  options: RenderMyBibleHtmlOptions = {},
): RenderedMyBibleHtml {
  const theme = options.theme ?? 'day';
  const themed = applyMyBibleThemeColors(rawHtml, theme);

  return {
    sanitizedHtml: sanitizeMyBibleHtml(themed),
  };
}

export interface HtmlValidationSummary {
  hasForbiddenWrapperTags: boolean;
  hasScriptTag: boolean;
}

/**
 * Checks MyBible HTML content rules (no `<html>`/`<body>`, no `<script>`).
 */
export function validateMyBibleHtmlFragment(rawHtml: string): HtmlValidationSummary {
  const hasForbiddenWrapperTags = /<\s*\/?\s*(?:html|body)\b/i.test(rawHtml);
  const hasScriptTag = /<\s*script\b/i.test(rawHtml);
  return {
    hasForbiddenWrapperTags,
    hasScriptTag,
  };
}

/**
 * Resolves `%COLOR_*%` tokens in a module's `html_style` CSS string and scopes
 * top-level rules inside `scopeSelector` so preview styles never leak to the app shell.
 */
export function scopeAndThemeHtmlStyle(
  rawCss: string,
  scopeSelector: string,
  theme: MyBiblePreviewTheme = 'day',
): string {
  const trimmed = rawCss.trim();
  if (!trimmed) return '';
  // Strip dangerous constructs or tag breakouts
  const cleaned = trimmed
    .replace(/[<>]/g, '')
    .replace(/@import\b[^;]*;?/gi, '')
    .replace(/expression\s*\(/gi, '')
    .replace(/javascript\s*:/gi, '');
  const themed = applyMyBibleThemeColors(cleaned, theme);
  // Scope selector blocks (`h3, p { ... }` -> `${scopeSelector} h3, ${scopeSelector} p { ... }`)
  return themed.replace(/(^|\})\s*([^@{}]+?)\s*\{/g, (_m, brace: string, selectorList: string) => {
    const scoped = selectorList
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => (s.startsWith(scopeSelector) ? s : `${scopeSelector} ${s}`))
      .join(', ');
    return `${brace} ${scoped} {`;
  });
}
