import i18n from '@/infrastructure/i18n/i18n';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/app/App';
import { useSessionStore } from '@/application/stores/useSessionStore';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';

describe('App shell & i18n', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
    useSessionStore.setState({ tokens: null, account: null, isConnecting: false, authError: null });
    useWorkspaceStore.setState({
      activeRegistry: null,
      registrySwitcherOpen: false,
      createRegistryOpen: false,
    });
  });

  it('renders in Spanish and switches dynamically to English', async () => {
    render(<App />);

    expect(
      await screen.findByText(
        'Gestiona tus listas en Dropbox, valida módulos y prepara recursos para MyBible.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Distribución y paquetes')).toBeInTheDocument();
    expect(screen.getByText('Editores de módulos')).toBeInTheDocument();
    expect(screen.getByText('Herramientas generales')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('es');

    const enButton = screen.getByRole('button', { name: 'en' });
    fireEvent.click(enButton);

    expect(
      await screen.findByText(
        'Manage your Dropbox lists, validate modules, and build MyBible resources.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Distribution & Packages')).toBeInTheDocument();
    expect(screen.getByText('Module Editors')).toBeInTheDocument();
    expect(screen.getByText('General Tools')).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
  });

  it('shows no active list state when connected and updates when a list is active', async () => {
    useSessionStore.setState({
      tokens: {
        accessToken: 'test-token',
        refreshToken: 'test-refresh',
        expiresAt: Date.now() + 60_000,
      },
      account: { accountId: 'acc-1', displayName: 'Tester', email: 't@example.com' },
    });

    render(<App />);
    expect(await screen.findByText('Sin lista activa')).toBeInTheDocument();

    act(() => {
      useWorkspaceStore.getState().setActiveRegistry({
        path: '/MyBible/demo.registry.json',
        rev: 'rev-1',
        isDirty: false,
        data: {
          url: '',
          file_name: 'demo.registry.json',
          description: 'Lista Demo',
          modules: [],
        },
      });
    });

    expect((await screen.findAllByText('Lista Demo')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('demo.registry.json').length).toBeGreaterThan(0);
  });
});
