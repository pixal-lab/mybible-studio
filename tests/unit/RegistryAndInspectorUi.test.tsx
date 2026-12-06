import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { useSessionStore } from '@/application/stores/useSessionStore';
import { useToastStore } from '@/application/stores/useToastStore';
import type { CloudFileEntry } from '@/domain/ports/CloudStoragePort';
import { TechSpecsPage } from '@/app/pages/TechSpecsPage';
import i18n from '@/infrastructure/i18n/i18n';
import { PublishToRegistryModal } from '@/modules/inspector/components/InspectorModals';
import { InspectorPage } from '@/modules/inspector/InspectorPage';
import { RegistryStudioPage } from '@/modules/registry-studio/RegistryStudioPage';
import { ToastStack } from '@/ui/primitives/ToastStack';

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
      await screen.findByText('Sube o arrastra un módulo (.SQLite3 o .zip)'),
    ).toBeInTheDocument();

    await act(async () => {
      await i18n.changeLanguage('en');
    });
    expect(
      await screen.findByText('Drop or select a module (.SQLite3 or .zip)'),
    ).toBeInTheDocument();
  });

  it('lets user choose any Dropbox registry in PublishToRegistryModal and updates target folder', async () => {
    const registries: CloudFileEntry[] = [
      {
        id: 'id:1',
        tag: 'file',
        name: 'main.registry.json',
        pathLower: '/mybible/main.registry.json',
        pathDisplay: '/MyBible/main.registry.json',
      },
      {
        id: 'id:2',
        tag: 'file',
        name: 'planes.registry.json',
        pathLower: '/planes/planes.registry.json',
        pathDisplay: '/Planes/planes.registry.json',
      },
    ];
    const onConfirm = vi.fn().mockResolvedValue(undefined);

    renderWithProviders(
      <PublishToRegistryModal
        open={true}
        onOpenChange={() => undefined}
        registries={registries}
        defaultRegistryPath="/MyBible/main.registry.json"
        defaultDescription="Plan Anual 2026"
        isPublishing={false}
        onConfirm={onConfirm}
      />,
    );

    expect(await screen.findByText('Se subirá a la carpeta: /MyBible')).toBeInTheDocument();

    fireEvent.click(screen.getByText('planes.registry.json'));
    expect(screen.getByText('Se subirá a la carpeta: /Planes')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Lista activa: main.registry.json · Se publicará solo en planes.registry.json',
      ),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Nombre / descripción visible en MyBible'), {
      target: { value: 'Plan Anual Editado' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Subir y registrar/i }));

    expect(onConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        registryPath: '/Planes/planes.registry.json',
        description: 'Plan Anual Editado',
      }),
    );
  });

  it('shows empty guidance in PublishToRegistryModal when no registries exist', async () => {
    renderWithProviders(
      <PublishToRegistryModal
        open={true}
        onOpenChange={() => undefined}
        registries={[]}
        defaultRegistryPath={null}
        defaultDescription="Plan 2026"
        isPublishing={false}
        onConfirm={vi.fn().mockResolvedValue(undefined)}
      />,
    );

    expect(
      await screen.findByText(
        'Aún no tienes ninguna lista en Dropbox. Crea una primero en Listas en Dropbox.',
      ),
    ).toBeInTheDocument();
  });

  it('renders TechSpecsPage with diagnostics and official module types table', async () => {
    renderWithProviders(<TechSpecsPage />);

    expect(
      await screen.findByText('Especificaciones técnicas y diagnóstico'),
    ).toBeInTheDocument();
    expect(screen.getByText('Probar SQLite Worker + ZIP + IndexedDB')).toBeInTheDocument();
    expect(screen.getByText('crossreferences')).toBeInTheDocument();
    expect(screen.getByText('plan')).toBeInTheDocument();
  });

  it('triggers toast action callback (Undo) when clicked in ToastStack', async () => {
    const onUndo = vi.fn();
    useToastStore.setState({ toasts: [] });

    renderWithProviders(<ToastStack />);
    act(() => {
      useToastStore.getState().push({
        tone: 'info',
        title: 'Se quitó "Plan 26" de esta lista',
        action: { label: 'Deshacer', onClick: onUndo },
      });
    });

    const undoBtn = await screen.findByRole('button', { name: 'Deshacer' });
    fireEvent.click(undoBtn);
    expect(onUndo).toHaveBeenCalledTimes(1);
  });
});
