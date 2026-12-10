import DOMPurify from 'dompurify';
import {
  Bold,
  BookOpen,
  Code2,
  Heading2,
  Italic,
  List,
  Moon,
  Pilcrow,
  Sun,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  MYBIBLE_THEME_PALETTES,
  renderMyBibleHtml,
  scopeAndThemeHtmlStyle,
  type MyBiblePreviewTheme,
} from '@/infrastructure/html/mybibleHtmlRenderer';
import { Button } from '@/ui/primitives/Button';

interface DevotionsVisualEditorProps {
  value: string;
  onChange: (nextHtml: string) => void;
  htmlStyle?: string;
  onOpenBibleModal: () => void;
  /** Incrementing token + snippet pushed from parent (e.g. BibleLinkModal) to insert at cursor */
  pendingInsert: { id: number; html: string } | null;
  onPendingInsertConsumed?: () => void;
}

const COLOR_SWATCHES: ReadonlyArray<{
  key: 'text' | 'red' | 'green' | 'blue' | 'purple' | 'grey';
  token: string;
  labelKey: string;
}> = [
  { key: 'text', token: '%COLOR_TEXT%', labelKey: 'devotions.visualEditor.colors.text' },
  { key: 'red', token: '%COLOR_RED%', labelKey: 'devotions.visualEditor.colors.red' },
  { key: 'green', token: '%COLOR_GREEN%', labelKey: 'devotions.visualEditor.colors.green' },
  { key: 'blue', token: '%COLOR_BLUE%', labelKey: 'devotions.visualEditor.colors.blue' },
  { key: 'purple', token: '%COLOR_PURPLE%', labelKey: 'devotions.visualEditor.colors.purple' },
  { key: 'grey', token: '%COLOR_GREY%', labelKey: 'devotions.visualEditor.colors.grey' },
];

function hexToRgbString(hex: string): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Normalizes browser contentEditable HTML back into clean MyBible partial HTML
 * preserving `%COLOR_*%` tokens instead of hardcoded theme hex/rgb values.
 */
function normalizeEditorHtmlToMyBible(
  rawEditorHtml: string,
  theme: MyBiblePreviewTheme,
): string {
  const palette = MYBIBLE_THEME_PALETTES[theme];
  let html = DOMPurify.sanitize(rawEditorHtml, {
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel):|B:|S:|C:@|#)/i,
    FORBID_TAGS: ['html', 'head', 'body', 'script', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus'],
    ADD_TAGS: ['font'],
    ADD_ATTR: ['color', 'face', 'size', 'href', 'target', 'class', 'style'],
  });

  // Replace theme hex/rgb values back with %COLOR_*% tokens
  for (const swatch of COLOR_SWATCHES) {
    const hex = palette[swatch.key];
    const rgb = hexToRgbString(hex);
    html = html.split(hex).join(swatch.token);
    html = html.split(hex.toUpperCase()).join(swatch.token);
    html = html.split(rgb).join(swatch.token);
  }

  return html;
}

export function DevotionsVisualEditor({
  value,
  onChange,
  htmlStyle,
  onOpenBibleModal,
  pendingInsert,
  onPendingInsertConsumed,
}: DevotionsVisualEditorProps) {
  const { t } = useTranslation();
  const editorRef = useRef<HTMLDivElement>(null);
  const savedRangeRef = useRef<Range | null>(null);
  const lastEmittedRef = useRef<string>(value);

  const [theme, setTheme] = useState<MyBiblePreviewTheme>('day');
  const [sourceMode, setSourceMode] = useState(false);

  const palette = MYBIBLE_THEME_PALETTES[theme];

  const visualHtml = useMemo(
    () => renderMyBibleHtml(value, { theme }).sanitizedHtml,
    [theme, value],
  );

  const scopedHtmlStyle = useMemo(
    () =>
      htmlStyle
        ? scopeAndThemeHtmlStyle(htmlStyle, '[data-mybible-preview="true"]', theme)
        : '',
    [htmlStyle, theme],
  );

  // Sync external value/theme changes into contentEditable without resetting cursor on user typing
  useEffect(() => {
    if (sourceMode) return;
    const el = editorRef.current;
    if (!el) return;
    if (value !== lastEmittedRef.current || el.innerHTML !== visualHtml) {
      // Only overwrite DOM when editor is not actively focused or when external value changed
      const isFocused = document.activeElement === el;
      if (!isFocused || value !== lastEmittedRef.current) {
        el.innerHTML = visualHtml || '<p><br></p>';
        lastEmittedRef.current = value;
      }
    }
  }, [sourceMode, value, visualHtml]);

  const saveSelection = () => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (editorRef.current?.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  };

  const restoreSelection = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (sel && savedRangeRef.current) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  };

  const emitEditorChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const normalized = normalizeEditorHtmlToMyBible(el.innerHTML, theme);
    lastEmittedRef.current = normalized;
    onChange(normalized);
  };

  const insertHtmlAtCursor = (snippetHtml: string) => {
    if (sourceMode) {
      onChange(`${value}${snippetHtml}`);
      return;
    }
    restoreSelection();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const temp = document.createElement('div');
      temp.innerHTML = snippetHtml;
      const frag = document.createDocumentFragment();
      let lastNode: Node | null = null;
      while (temp.firstChild) {
        lastNode = frag.appendChild(temp.firstChild);
      }
      range.insertNode(frag);
      if (lastNode) {
        range.setStartAfter(lastNode);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      }
      saveSelection();
      emitEditorChange();
    } else if (editorRef.current) {
      editorRef.current.innerHTML += snippetHtml;
      emitEditorChange();
    }
  };

  // Handle pending insertion from BibleLinkModal
  useEffect(() => {
    if (!pendingInsert) return;
    insertHtmlAtCursor(pendingInsert.html);
    onPendingInsertConsumed?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingInsert?.id]);

  const execFormat = (command: string, arg?: string) => {
    if (sourceMode) return;
    restoreSelection();
    document.execCommand(command, false, arg);
    saveSelection();
    emitEditorChange();
  };

  return (
    <div className="space-y-3">
      {/* Visual Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] p-2">
        <div className="flex flex-wrap items-center gap-1">
          {!sourceMode && (
            <>
              <button
                type="button"
                title={t('devotions.visualEditor.paragraph')}
                aria-label={t('devotions.visualEditor.paragraph')}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => execFormat('formatBlock', 'p')}
                className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg px-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <Pilcrow className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                title={t('devotions.visualEditor.heading')}
                aria-label={t('devotions.visualEditor.heading')}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => execFormat('formatBlock', 'h3')}
                className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg px-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <Heading2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                title={t('devotions.visualEditor.bold')}
                aria-label={t('devotions.visualEditor.bold')}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => execFormat('bold')}
                className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg px-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <Bold className="size-4" strokeWidth={2} aria-hidden="true" />
              </button>
              <button
                type="button"
                title={t('devotions.visualEditor.italic')}
                aria-label={t('devotions.visualEditor.italic')}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => execFormat('italic')}
                className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg px-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <Italic className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
              <button
                type="button"
                title={t('devotions.visualEditor.bulletList')}
                aria-label={t('devotions.visualEditor.bulletList')}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => execFormat('insertUnorderedList')}
                className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg px-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <List className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </button>

              <span className="mx-1 h-5 w-px bg-[var(--border-structural)]" aria-hidden="true" />

              {/* Visual Color Swatches */}
              <div
                className="flex items-center gap-1 px-1"
                role="group"
                aria-label={t('devotions.visualEditor.colorsLabel')}
              >
                {COLOR_SWATCHES.map((swatch) => (
                  <button
                    key={swatch.key}
                    type="button"
                    title={t(swatch.labelKey)}
                    aria-label={t(swatch.labelKey)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execFormat('foreColor', palette[swatch.key])}
                    className="inline-flex size-7 items-center justify-center rounded-full border border-[var(--border-structural)] hover:scale-110 transition-transform cursor-pointer"
                  >
                    <span
                      className="size-4 rounded-full"
                      style={{ backgroundColor: palette[swatch.key] }}
                    />
                  </button>
                ))}
              </div>

              <span className="mx-1 h-5 w-px bg-[var(--border-structural)]" aria-hidden="true" />
            </>
          )}

          <Button
            variant="secondary"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              saveSelection();
              onOpenBibleModal();
            }}
            className="min-h-9 px-2.5 py-1 text-xs"
          >
            <BookOpen className="size-3.5" aria-hidden="true" />
            <span>{t('devotions.editor.insertBibleLink')}</span>
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          {!sourceMode && (
            <div className="flex items-center gap-0.5 rounded-lg border border-[var(--border-structural)] bg-[var(--bg-surface)] p-0.5">
              <button
                type="button"
                onClick={() => setTheme('day')}
                className={[
                  'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium cursor-pointer',
                  theme === 'day'
                    ? 'bg-[var(--accent-subtle)] text-[var(--accent-primary)]'
                    : 'text-[var(--text-secondary)]',
                ].join(' ')}
              >
                <Sun className="size-3.5" aria-hidden="true" />
                <span>{t('devotions.preview.dayMode')}</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('night')}
                className={[
                  'inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium cursor-pointer',
                  theme === 'night'
                    ? 'bg-[var(--accent-subtle)] text-[var(--accent-primary)]'
                    : 'text-[var(--text-secondary)]',
                ].join(' ')}
              >
                <Moon className="size-3.5" aria-hidden="true" />
                <span>{t('devotions.preview.nightMode')}</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setSourceMode((prev) => !prev)}
            aria-pressed={sourceMode}
            title={t('devotions.visualEditor.toggleHtml')}
            className={[
              'inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer',
              sourceMode
                ? 'border-[var(--accent-primary)] bg-[var(--accent-subtle)] text-[var(--accent-primary)]'
                : 'border-[var(--border-structural)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            ].join(' ')}
          >
            <Code2 className="size-3.5" aria-hidden="true" />
            <span>{t('devotions.visualEditor.htmlToggle')}</span>
          </button>
        </div>
      </div>

      {/* Editor Surface */}
      {sourceMode ? (
        <textarea
          rows={12}
          value={value}
          onChange={(e) => {
            lastEmittedRef.current = e.target.value;
            onChange(e.target.value);
          }}
          aria-label={t('devotions.editor.htmlInputLabel')}
          className="w-full rounded-xl border border-[var(--border-structural)] bg-[var(--bg-canvas)] px-3.5 py-3 font-mono text-base md:text-sm text-[var(--text-primary)]"
        />
      ) : (
        <>
          {scopedHtmlStyle ? <style>{scopedHtmlStyle}</style> : null}
          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label={t('devotions.visualEditor.canvasAriaLabel')}
            data-testid="devotions-visual-canvas"
            data-mybible-preview="true"
            onInput={emitEditorChange}
            onBlur={() => {
              saveSelection();
              emitEditorChange();
            }}
            onKeyUp={saveSelection}
            onMouseUp={saveSelection}
            style={{
              backgroundColor: palette.background,
              color: palette.text,
            }}
            className="min-h-[300px] w-full rounded-xl border border-[var(--border-structural)] px-4 py-3.5 text-base sm:text-sm leading-relaxed focus:outline-2 focus:outline-[var(--accent-primary)] space-y-2 [&_a]:underline [&_a]:font-medium [&_h3]:text-lg [&_h3]:font-semibold [&_ul]:list-disc [&_ul]:ps-5"
          />
        </>
      )}
    </div>
  );
}
