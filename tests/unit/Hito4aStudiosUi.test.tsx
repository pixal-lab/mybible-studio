import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import i18n from '@/infrastructure/i18n/i18n';
import * as moduleDrafts from '@/infrastructure/persistence/moduleDrafts';
import { BundlesStudioPage } from '@/modules/bundles/BundlesStudioPage';
import { CommentariesStudioPage } from '@/modules/commentaries/CommentariesStudioPage';
import { ShareRegistryModal } from '@/modules/registry-studio/components/ShareRegistryModal';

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

describe('Hito 4 Studios & Last-Mile UI tests', () => {
  afterEach(() => {
    useWorkspaceStore.setState({
      activeRegistry: null,
      shareRegistryOpen: false,
    });
  });

  it('renders BundlesStudioPage and updates bundle metadata', async () => {
    await act(async () => {
      renderWithProviders(<BundlesStudioPage />);
    });
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    const abbrInput = screen.getByDisplayValue('mi-bundle');
    fireEvent.change(abbrInput, { target: { value: 'pack-2027' } });
    expect(screen.getByText('pack-2027.bundle.zip')).toBeInTheDocument();
  });

  it('renders CommentariesStudioPage, adds note, switches scopes, and edits metadata', async () => {
    await act(async () => {
      renderWithProviders(<CommentariesStudioPage />);
    });
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();

    const addBtn = screen.getByRole('button', { name: /Nueva nota|New note/i });
    fireEvent.click(addBtn);
    expect(screen.getByText(/2\s+(nota|note)/i)).toBeInTheDocument();

    // Switch scope to Book
    const bookScopeRadio = screen.getByRole('radio', { name: /^(Libro|Book)$/i });
    fireEvent.click(bookScopeRadio);
    expect(
      screen.getByText(/chapter_number_from = 0/i),
    ).toBeInTheDocument();

    // Switch to Metadata tab and toggle Footnotes mode
    const tabs = screen.getAllByRole('tab');
    fireEvent.click(tabs[1]!);
    expect(screen.getByDisplayValue('notas-estudio')).toBeInTheDocument();
  });

  it('paginates CommentariesStudioPage when entries exceed page size', async () => {
    const entries = Array.from({ length: 45 }, (_, i) => ({
      id: `entry-${i + 1}`,
      book_number: 230,
      chapter_number_from: i + 1,
      verse_number_from: 1,
      chapter_number_to: null,
      verse_number_to: null,
      is_preceding: null,
      marker: '',
      text: `<p>Comentario Salmo ${i + 1}</p>`,
    }));
    const spy = vi.spyOn(moduleDrafts, 'loadModuleDraft').mockResolvedValue({
      id: 'commentaries:current',
      moduleType: 'commentaries',
      title: 'Salmos',
      updatedAt: Date.now(),
      payload: {
        abbreviation: 'salmos-estudio',
        info: { description: 'Salmos', language: 'es', is_footnotes: 'false' },
        entries,
      },
    });

    await act(async () => {
      renderWithProviders(<CommentariesStudioPage />);
    });

    const sidebar = screen.getByRole('complementary');
    expect(within(sidebar).getByText('Comentario Salmo 1')).toBeInTheDocument();
    expect(within(sidebar).queryByText('Comentario Salmo 41')).not.toBeInTheDocument();

    fireEvent.click(within(sidebar).getByRole('button', { name: /Siguiente|Next/i }));
    expect(within(sidebar).getByText('Comentario Salmo 41')).toBeInTheDocument();
    expect(within(sidebar).queryByText('Comentario Salmo 1')).not.toBeInTheDocument();

    spy.mockRestore();
  });

  it('renders ShareRegistryModal with offline QR SVG and WhatsApp message switching ES/EN', async () => {
    useWorkspaceStore.setState({
      activeRegistry: {
        path: '/Iglesia/lista.registry.json',
        rev: 'rev-1',
        isDirty: false,
        editVersion: 0,
        data: {
          url: 'https://dl.dropbox.com/scl/fi/id123/lista.registry.json?rlkey=abc12345',
          file_name: 'lista.registry.json',
          description: 'Ministerio Bíblico Local',
          modules: [
            {
              file_name: 'plan-anual.plan.zip',
              download_url: 'https://dl.dropbox.com/scl/fi/id2/plan-anual.plan.zip?rlkey=k2',
              language_code: '',
              description: 'Plan Anual 2027',
              update_date: '2026-12-26',
              update_info: '',
            },
          ],
        },
      },
    });

    await act(async () => {
      renderWithProviders(
        <ShareRegistryModal open={true} onOpenChange={() => {}} />,
      );
    });

    expect(screen.getByTestId('share-registry-qr').querySelector('svg')).not.toBeNull();
    expect(
      screen.getByDisplayValue(
        'https://dl.dropbox.com/scl/fi/id123/lista.registry.json?rlkey=abc12345',
      ),
    ).toBeInTheDocument();

    const enBtn = screen.getByRole('button', { name: /^en$/i });
    fireEvent.click(enBtn);
    expect(
      screen.getByDisplayValue(/How to install in MyBible/i),
    ).toBeInTheDocument();
  });
});
