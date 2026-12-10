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

const INCLUDE_COMMENT_RE =
  /<!--\s*INCLUDE\(([^)]+)\)(?:\s+FROM\(([^)]+)\))?(?:\s+TEXTUAL\((true|false)\))?\s*-->/gi;

const ALLOWED_MYBIBLE_URI_RE =
  /^(?:(?:https?|mailto|tel):|B:|S:|C:@|#)/i;

export interface ExpandFragmentsResult {
  html: string;
  missingFragmentIds: string[];
  recursiveFragmentIds: string[];
}

/**
 * Expands `<!-- INCLUDE(id) -->` placeholders using the provided fragments map,
 * guarding against cyclic inclusions.
 */
export function expandContentFragments(
  rawHtml: string,
  fragments: Record<string, string> = {},
  maxDepth = 8,
): ExpandFragmentsResult {
  const missing = new Set<string>();
  const recursive = new Set<string>();

  const expand = (input: string, stack: Set<string>, depth: number): string => {
    if (depth >= maxDepth) return input;
    return input.replace(INCLUDE_COMMENT_RE, (fullMatch, rawId: string, fromModule?: string) => {
      const id = rawId.trim();
      // External module includes (`FROM(...)`) cannot be resolved locally without loading that module
      if (fromModule && fromModule.trim().length > 0) {
        return fullMatch;
      }
      if (stack.has(id)) {
        recursive.add(id);
        return '';
      }
      if (!(id in fragments)) {
        missing.add(id);
        return fullMatch;
      }
      const nextStack = new Set(stack);
      nextStack.add(id);
      return expand(fragments[id] ?? '', nextStack, depth + 1);
    });
  };

  return {
    html: expand(rawHtml, new Set<string>(), 0),
    missingFragmentIds: [...missing],
    recursiveFragmentIds: [...recursive],
  };
}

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
  fragments?: Record<string, string>;
}

export interface RenderedMyBibleHtml {
  sanitizedHtml: string;
  missingFragmentIds: string[];
  recursiveFragmentIds: string[];
}

/**
 * Expands fragments, resolves MyBible theme colors, and sanitizes HTML via DOMPurify
 * so it is safe to render inside React previews.
 */
export function renderMyBibleHtml(
  rawHtml: string,
  options: RenderMyBibleHtmlOptions = {},
): RenderedMyBibleHtml {
  const theme = options.theme ?? 'day';
  const expanded = expandContentFragments(rawHtml, options.fragments ?? {});
  const themed = applyMyBibleThemeColors(expanded.html, theme);

  const sanitizedHtml = DOMPurify.sanitize(themed, {
    ALLOWED_URI_REGEXP: ALLOWED_MYBIBLE_URI_RE,
    FORBID_TAGS: ['html', 'head', 'body', 'script', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus'],
    ADD_TAGS: ['font'],
    ADD_ATTR: ['color', 'face', 'size', 'href', 'target', 'class', 'style'],
  });

  return {
    sanitizedHtml,
    missingFragmentIds: expanded.missingFragmentIds,
    recursiveFragmentIds: expanded.recursiveFragmentIds,
  };
}

export interface HtmlValidationSummary {
  hasForbiddenWrapperTags: boolean;
  hasScriptTag: boolean;
  missingFragmentIds: string[];
  recursiveFragmentIds: string[];
}

/**
 * Checks MyBible HTML content rules (no `<html>`/`<body>`, no `<script>`, no cyclic/missing includes).
 */
export function validateMyBibleHtmlFragment(
  rawHtml: string,
  fragments: Record<string, string> = {},
): HtmlValidationSummary {
  const hasForbiddenWrapperTags = /<\s*\/?\s*(?:html|body)\b/i.test(rawHtml);
  const hasScriptTag = /<\s*script\b/i.test(rawHtml);
  const expanded = expandContentFragments(rawHtml, fragments);
  return {
    hasForbiddenWrapperTags,
    hasScriptTag,
    missingFragmentIds: expanded.missingFragmentIds,
    recursiveFragmentIds: expanded.recursiveFragmentIds,
  };
}
