import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as devotionsPackageService from '@/application/services/devotionsPackageService';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import i18n from '@/infrastructure/i18n/i18n';
import * as moduleDrafts from '@/infrastructure/persistence/moduleDrafts';
import { DevotionsStudioPage } from '@/modules/devotions/DevotionsStudioPage';

function renderDevotionsStudio() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <DevotionsStudioPage />
        </MemoryRouter>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe('DevotionsStudioPage UI', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });

  it('renders visual WYSIWYG canvas by default, toggles Day/Night theme, and sanitizes HTML', async () => {
    await act(async () => {
      renderDevotionsStudio();
    });

    expect(screen.getByText('Devocionales Diarios')).toBeInTheDocument();

    const canvas = screen.getByTestId('devotions-visual-canvas');
    expect(canvas).toHaveAttribute('contenteditable', 'true');

    fireEvent.click(screen.getByRole('button', { name: /Noche/i }));
    expect(canvas.style.backgroundColor).toBe('rgb(17, 24, 39)');

    // Optional HTML source toggle for advanced users
    fireEvent.click(screen.getByRole('button', { name: /HTML/i }));
    const textarea = screen.getByLabelText(/HTML parcial del devocional/i);
    fireEvent.change(textarea, {
      target: {
        value: '<p><font color="%COLOR_RED%">Alerta</font></p><script>alert(1)</script>',
      },
    });

    fireEvent.click(screen.getByRole('button', { name: /HTML/i }));
    const updatedCanvas = screen.getByTestId('devotions-visual-canvas');
    expect(updatedCanvas.innerHTML).toContain('Alerta');
    expect(updatedCanvas.innerHTML).not.toContain('<script');
  });

  it('adds and shifts days, inserts B: and S: links via modal, and imports structured text', async () => {
    await act(async () => {
      renderDevotionsStudio();
    });

    // Add day 2 and shift it back to day 1
    fireEvent.click(screen.getByRole('button', { name: /Agregar día/i }));
    expect(screen.getByText(/2 día\(s\)/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Mover al día anterior/i }));

    // Open Link Modal and verify BookCombobox works inside the dialog
    fireEvent.click(screen.getByRole('button', { name: /Insertar cita/i }));
    const bookCombo = screen.getByRole('combobox', { name: /Libro/i });
    fireEvent.click(bookCombo);
    const searchBox = screen.getByPlaceholderText(/Buscar libro/i);
    fireEvent.change(searchBox, { target: { value: 'Salmos' } });
    fireEvent.click(screen.getByRole('option', { name: /Salmos/i }));
    expect(bookCombo).toHaveTextContent('Salmos');

    fireEvent.click(screen.getByRole('button', { name: /Insertar enlace/i }));
    const canvas = screen.getByTestId('devotions-visual-canvas');
    expect(canvas.innerHTML).toContain('href="B:230 1:1"');

    // Open Link Modal again and insert a Strong/Dictionary (S:) link
    fireEvent.click(screen.getByRole('button', { name: /Insertar cita/i }));
    fireEvent.click(screen.getByRole('radio', { name: /Strong/i }));
    fireEvent.change(screen.getByLabelText(/Término o código Strong/i), {
      target: { value: 'H1254' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Insertar enlace/i }));
    expect(screen.getByTestId('devotions-visual-canvas').innerHTML).toContain('href="S:H1254"');

    // Import structured text via File ActionMenu
    fireEvent.click(screen.getByRole('button', { name: /Archivo/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /^Importar$/i }));
    const importBox = screen.getByPlaceholderText(/Día 1: El comienzo/i);
    fireEvent.change(importBox, {
      target: { value: 'Día 1: Uno\nTexto uno\nDía 2: Dos\nTexto dos\nDía 3: Tres\nTexto tres' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Importar \(3\)/i }));
    expect(screen.getByText(/3 día\(s\)/i)).toBeInTheDocument();
  });

  it('hydrates pendingDevotions from workspace store without being overwritten by saved draft', async () => {
    const loadDraftSpy = vi.spyOn(moduleDrafts, 'loadModuleDraft').mockResolvedValue({
      id: 'devotions:current',
      moduleType: 'devotions',
      title: 'Old Draft',
      updatedAt: Date.now(),
      payload: {
        abbreviation: 'old-draft',
        info: { description: 'Old Draft', language: 'es' },
        entries: [{ day: 1, devotion: '<p>Old draft content</p>' }],
      },
    });
    const loadPendingSpy = vi
      .spyOn(devotionsPackageService, 'loadDevotionsFromBytes')
      .mockResolvedValue({
        abbreviation: 'from-inspector',
        info: { description: 'From Inspector', language: 'es' },
        entries: [{ day: 1, devotion: '<p>Loaded from inspector payload</p>' }],
      });

    useWorkspaceStore.getState().setPendingDevotions({
      fileName: 'from-inspector.devotions.SQLite3',
      bytes: new Uint8Array([1, 2, 3]),
    });

    await act(async () => {
      renderDevotionsStudio();
    });

    expect(loadPendingSpy).toHaveBeenCalledTimes(1);
    expect(loadDraftSpy).not.toHaveBeenCalled();
    expect(screen.getByText('from-inspector')).toBeInTheDocument();
    expect(screen.getByTestId('devotions-visual-canvas').innerHTML).toContain(
      'Loaded from inspector payload',
    );

    loadDraftSpy.mockRestore();
    loadPendingSpy.mockRestore();
  });
});
