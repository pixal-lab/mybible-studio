import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n from '@/infrastructure/i18n/i18n';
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

  it('edits day HTML, sanitizes XSS in live preview, and toggles Day/Night theme', () => {
    renderDevotionsStudio();

    expect(screen.getByText('Devocionales Diarios')).toBeInTheDocument();

    const textarea = screen.getByLabelText(/HTML parcial del devocional/i);
    fireEvent.change(textarea, {
      target: {
        value: '<p><font color="%COLOR_RED%">Alerta</font></p><script>alert(1)</script>',
      },
    });

    const preview = screen.getByTestId('devotions-live-preview');
    expect(preview.innerHTML).toContain('Alerta');
    expect(preview.innerHTML).not.toContain('<script');

    fireEvent.click(screen.getByRole('button', { name: /Noche/i }));
    expect(preview.style.backgroundColor).toBe('rgb(17, 24, 39)');
  });

  it('adds days, inserts B: links via modal, manages fragments, and imports structured text', () => {
    renderDevotionsStudio();

    // Add day 2
    fireEvent.click(screen.getByRole('button', { name: /Agregar día/i }));
    expect(screen.getByText(/2 día\(s\)/i)).toBeInTheDocument();

    // Insert Bible link via modal
    fireEvent.click(screen.getByRole('button', { name: /Cita B:/i }));
    fireEvent.click(screen.getByRole('button', { name: /Insertar enlace/i }));
    const textarea = screen.getByLabelText(/HTML parcial del devocional/i) as HTMLTextAreaElement;
    expect(textarea.value).toContain('href="B:10 1:1"');

    // Switch to Fragments tab, create fragment and insert INCLUDE
    fireEvent.click(screen.getByRole('tab', { name: /Fragmentos/i }));
    fireEvent.click(screen.getByRole('button', { name: /Nuevo fragmento/i }));
    fireEvent.click(screen.getByRole('button', { name: /Insertar INCLUDE/i }));
    const updatedTextarea = screen.getByLabelText(
      /HTML parcial del devocional/i,
    ) as HTMLTextAreaElement;
    expect(updatedTextarea.value).toContain('<!-- INCLUDE(fragment_1) -->');

    // Import structured text
    fireEvent.click(screen.getByRole('button', { name: /^Importar$/i }));
    const importBox = screen.getByPlaceholderText(/Día 1: El comienzo/i);
    fireEvent.change(importBox, {
      target: { value: 'Día 1: Uno\nTexto uno\nDía 2: Dos\nTexto dos\nDía 3: Tres\nTexto tres' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Importar \(3\)/i }));
    expect(screen.getByText(/3 día\(s\)/i)).toBeInTheDocument();
  });
});
