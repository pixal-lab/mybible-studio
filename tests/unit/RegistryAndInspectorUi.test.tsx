import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { useSessionStore } from '@/application/stores/useSessionStore';
import i18n from '@/infrastructure/i18n/i18n';
import { InspectorPage } from '@/modules/inspector/InspectorPage';
import { RegistryStudioPage } from '@/modules/registry-studio/RegistryStudioPage';

function renderWithProviders(ui: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Hito 1 UI smoke tests', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
    useSessionStore.setState({ tokens: null, account: null, isConnecting: false, authError: null });
  });

  it('shows Dropbox connect prompt in RegistryStudioPage when disconnected (ES & EN)', async () => {
    renderWithProviders(<RegistryStudioPage />);
    expect(await screen.findByText('Conecta tu cuenta de Dropbox')).toBeInTheDocument();

    await act(async () => {
      await i18n.changeLanguage('en');
    });
    expect(await screen.findByText('Connect your Dropbox account')).toBeInTheDocument();
  });

  it('renders Universal Inspector dropzone in Spanish and English', async () => {
    renderWithProviders(<InspectorPage />);
    expect(
      await screen.findByText('Selecciona un archivo .SQLite3 o .zip'),
    ).toBeInTheDocument();

    await act(async () => {
      await i18n.changeLanguage('en');
    });
    expect(
      await screen.findByText('Select a .SQLite3 or .zip module file'),
    ).toBeInTheDocument();
  });
});
