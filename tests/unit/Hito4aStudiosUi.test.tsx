import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import i18n from '@/infrastructure/i18n/i18n';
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
  it('renders BundlesStudioPage and updates bundle metadata', () => {
    renderWithProviders(<BundlesStudioPage />);
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    const abbrInput = screen.getByDisplayValue('mi-bundle');
    fireEvent.change(abbrInput, { target: { value: 'pack-2026' } });
    expect(screen.getByText('pack-2026.bundle.zip')).toBeInTheDocument();
  });

  it('renders SubheadingsStudioPage, adds entry, and switches to metadata tab', () => {
    renderWithProviders(<SubheadingsStudioPage />);
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();

    const addBtn = screen.getAllByRole('button', { name: /Agregar subtítulo|Add subheading/i })[0];
    if (addBtn) fireEvent.click(addBtn);
    expect(screen.getByText(/2\s+(subtítulo|subheading)/i)).toBeInTheDocument();

    const tabs = screen.getAllByRole('tab');
    fireEvent.click(tabs[1]!);
    expect(screen.getByDisplayValue('nuevos-subtitulos')).toBeInTheDocument();
  });

  it('renders CrossReferencesStudioPage, adds entry, and switches to metadata tab', () => {
    renderWithProviders(<CrossReferencesStudioPage />);
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();

    const addBtn = screen.getAllByRole('button', { name: /Agregar referencia|Add reference/i })[0];
    if (addBtn) fireEvent.click(addBtn);
    expect(screen.getByText(/2\s+(referencia|cross reference)/i)).toBeInTheDocument();

    const tabs = screen.getAllByRole('tab');
    fireEvent.click(tabs[1]!);
    expect(screen.getByDisplayValue('nuevas-referencias')).toBeInTheDocument();
  });
});
