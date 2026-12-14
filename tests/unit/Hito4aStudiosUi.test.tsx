import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import i18n from '@/infrastructure/i18n/i18n';
import * as moduleDrafts from '@/infrastructure/persistence/moduleDrafts';
import { BundlesStudioPage } from '@/modules/bundles/BundlesStudioPage';
import { CrossReferencesStudioPage } from '@/modules/crossreferences/CrossReferencesStudioPage';
import { SubheadingsStudioPage } from '@/modules/subheadings/SubheadingsStudioPage';

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>{ui}</MemoryRouter>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe('Hito 4A Studios UI smoke tests', () => {
  it('renders BundlesStudioPage and updates bundle metadata', async () => {
    await act(async () => {
      renderWithProviders(<BundlesStudioPage />);
    });
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    const abbrInput = screen.getByDisplayValue('mi-bundle');
    fireEvent.change(abbrInput, { target: { value: 'pack-2026' } });
    expect(screen.getByText('pack-2026.bundle.zip')).toBeInTheDocument();
  });

  it('renders SubheadingsStudioPage, adds entry, and switches to metadata tab', async () => {
    await act(async () => {
      renderWithProviders(<SubheadingsStudioPage />);
    });
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();

    const addBtn = screen.getAllByRole('button', { name: /Agregar subtítulo|Add subheading/i })[0];
    if (addBtn) fireEvent.click(addBtn);
    expect(screen.getByText(/2\s+(subtítulo|subheading)/i)).toBeInTheDocument();

    const tabs = screen.getAllByRole('tab');
    fireEvent.click(tabs[1]!);
    expect(screen.getByDisplayValue('nuevos-subtitulos')).toBeInTheDocument();
  });

  it('renders CrossReferencesStudioPage, adds entry, and switches to metadata tab', async () => {
    await act(async () => {
      renderWithProviders(<CrossReferencesStudioPage />);
    });
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();

    const addBtn = screen.getAllByRole('button', { name: /Agregar referencia|Add reference/i })[0];
    if (addBtn) fireEvent.click(addBtn);
    expect(screen.getByText(/2\s+(referencia|cross reference)/i)).toBeInTheDocument();

    const tabs = screen.getAllByRole('tab');
    fireEvent.click(tabs[1]!);
    expect(screen.getByDisplayValue('nuevas-referencias')).toBeInTheDocument();
  });

  it('paginates SubheadingsStudioPage when entries exceed page size', async () => {
    const entries = Array.from({ length: 55 }, (_, i) => ({
      book_number: 10,
      chapter: 1,
      verse: i + 1,
      order_if_several: 1,
      subheading: `Subtítulo ${i + 1}`,
    }));
    const spy = vi.spyOn(moduleDrafts, 'loadModuleDraft').mockResolvedValue({
      id: 'subheadings:current',
      moduleType: 'subheadings',
      title: 'Paginated',
      updatedAt: Date.now(),
      payload: {
        abbreviation: 'paginated-sub',
        info: { description: 'Paginated', language: 'es' },
        entries,
      },
    });

    await act(async () => {
      renderWithProviders(<SubheadingsStudioPage />);
    });

    expect(screen.getByDisplayValue('Subtítulo 1')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Subtítulo 51')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Siguiente|Next/i }));
    expect(screen.getByDisplayValue('Subtítulo 51')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('Subtítulo 1')).not.toBeInTheDocument();

    spy.mockRestore();
  });
});
