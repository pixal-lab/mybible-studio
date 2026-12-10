import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as planPackageService from '@/application/services/planPackageService';
import { dropboxClient } from '@/application/stores/useSessionStore';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';
import { createEmptyPlanDocument } from '@/domain/mybible/planSchema';
import i18n from '@/infrastructure/i18n/i18n';
import * as registrySnapshots from '@/infrastructure/persistence/registrySnapshots';
import { PublishPlanPipelineModal } from '@/modules/plans/components/PlanModals';
import { PlansStudioPage } from '@/modules/plans/PlansStudioPage';

function renderPlansStudio() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <PlansStudioPage />
        </MemoryRouter>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

describe('PlansStudioPage UI', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });

  it('renders reading plan editor, adds next reading, and switches tabs cleanly', async () => {
    renderPlansStudio();

    expect(screen.getByText('Planes de Lectura')).toBeInTheDocument();

    // Initial state has 1 reading (Gn 1-3)
    fireEvent.click(screen.getByRole('button', { name: /Asistente/i }));
    const nextBtn = screen.getByRole('menuitem', { name: /Siguiente lectura/i });
    fireEvent.click(nextBtn);
    expect(screen.getByText(/2 lecturas/i)).toBeInTheDocument();

    // Switch to Metadata tab
    fireEvent.click(screen.getByRole('tab', { name: /Metadatos/i }));
    expect(screen.getByLabelText(/Nombre corto del archivo/i)).toBeInTheDocument();

    // Switch to Calendar tab
    fireEvent.click(screen.getByRole('tab', { name: /Calendario/i }));
    expect(screen.getByLabelText(/Fecha de inicio/i)).toBeInTheDocument();
  });

  it('imports structured text into the reading plan', async () => {
    renderPlansStudio();

    fireEvent.click(screen.getByRole('button', { name: /Asistente/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /Importar texto/i }));
    const textarea = screen.getByPlaceholderText(/Día 1: Gn 1-3/i);
    fireEvent.change(textarea, {
      target: { value: 'Día 1: Gn 1-2; Sal 1\nDía 2: Mt 1' },
    });

    const applyBtn = screen.getByRole('button', { name: /Importar \(3\)/i });
    fireEvent.click(applyBtn);

    expect(screen.getByText(/3 lecturas/i)).toBeInTheDocument();
  });

  it('supports BookCombobox search, same-day reading addition, and metadata helpers', () => {
    renderPlansStudio();

    // Open BookCombobox (there are desktop + mobile instances; pick first)
    const bookTriggers = screen.getAllByRole('combobox', { name: /Libro/i });
    fireEvent.click(bookTriggers[0]!);
    expect(screen.queryByText(/Deuterocanónicos/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Tobías/i })).not.toBeInTheDocument();
    const searchBox = screen.getByPlaceholderText(/Buscar libro/i);
    fireEvent.change(searchBox, { target: { value: 'Salmos' } });
    const psalmsOption = screen.getByRole('option', { name: /Salmos/i });
    fireEvent.click(psalmsOption);
    expect(bookTriggers[0]).toHaveTextContent('Salmos');

    // Table should not show explicit Turno or Orden columns
    expect(screen.queryByRole('columnheader', { name: /Turno/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /Orden/i })).not.toBeInTheDocument();

    // Add reading on same day and verify reorder buttons appear
    const sameDayBtns = screen.getAllByRole('button', { name: /\+ Mismo día/i });
    fireEvent.click(sameDayBtns[0]!);
    expect(screen.getByText(/2 lecturas/i)).toBeInTheDocument();
    expect(screen.getByText(/1 días/i)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Subir orden/i }).length).toBeGreaterThan(0);

    // Bottom-of-list quick add actions should include Siguiente lectura
    const bottomNextBtn = screen.getByRole('button', { name: /Siguiente lectura/i });
    fireEvent.click(bottomNextBtn);
    expect(screen.getByText(/3 lecturas/i)).toBeInTheDocument();

    // Lateral insert menu on a row: insert above and shift days (+1)
    const insertTriggers = screen.getAllByRole('button', { name: /Insertar lectura aquí/i });
    fireEvent.click(insertTriggers[0]!);
    const insertBeforeItem = screen.getByRole('menuitem', { name: /Insertar arriba/i });
    fireEvent.click(insertBeforeItem);
    expect(screen.getByText(/4 lecturas/i)).toBeInTheDocument();
    expect(screen.getByText(/3 días/i)).toBeInTheDocument();

    // Metadata QoL helpers
    fireEvent.click(screen.getByRole('tab', { name: /Metadatos/i }));
    const descInput = screen.getByLabelText(/Título del plan/i);
    fireEvent.change(descInput, { target: { value: 'Plan Anual 2026' } });
    fireEvent.click(screen.getByRole('button', { name: /Sugerir desde título/i }));
    expect(screen.getByLabelText(/Nombre corto del archivo/i)).toHaveValue('plan-anual-2026');

    fireEvent.click(screen.getByRole('button', { name: /Añadir fecha de hoy/i }));
    const historyInput = screen.getByLabelText(/Historial de cambios/i) as HTMLTextAreaElement;
    expect(historyInput.value).toMatch(/^\(\d{4}-\d{2}-\d{2}\)\s*$/);
  });

  it('marks the failing pipeline step as error when registry upload fails (e.g. 409 conflict)', async () => {
    useWorkspaceStore.setState({
      activeRegistry: {
        path: '/MyBible/test.registry.json',
        rev: 'rev-1',
        data: {
          description: 'Test Registry',
          file_name: 'test.registry.json',
          url: 'https://dl.dropbox.com/s/test/test.registry.json?dl=1',
          modules: [],
        },
        isDirty: false,
        editVersion: 0,
      },
    });

    const compileSpy = vi
      .spyOn(planPackageService, 'compilePlanPackage')
      .mockResolvedValue({
        sqliteFileName: 'nuevo-plan.plan.SQLite3',
        sqliteBytes: new Uint8Array([1, 2, 3]),
        zipFileName: 'nuevo-plan.plan.zip',
        zipBytes: new Uint8Array([4, 5, 6]),
      });
    const uploadBinSpy = vi
      .spyOn(dropboxClient, 'uploadBinaryFile')
      .mockResolvedValue({
        id: 'id:zip-1',
        name: 'nuevo-plan.plan.zip',
        pathLower: '/mybible/nuevo-plan.plan.zip',
        pathDisplay: '/MyBible/nuevo-plan.plan.zip',
        rev: 'rev-bin',
        size: 3,
      });
    const linkSpy = vi
      .spyOn(dropboxClient, 'getOrCreateDirectLink')
      .mockResolvedValue('https://dl.dropbox.com/s/mock/nuevo-plan.plan.zip?dl=1');
    const snapSpy = vi
      .spyOn(registrySnapshots, 'saveRegistrySnapshot')
      .mockResolvedValue(null);
    const uploadTxtSpy = vi
      .spyOn(dropboxClient, 'uploadTextFile')
      .mockRejectedValue(new Error('HTTP 409 Conflict'));

    const doc = createEmptyPlanDocument();
    render(
      <I18nextProvider i18n={i18n}>
        <PublishPlanPipelineModal
          open={true}
          onOpenChange={vi.fn()}
          doc={doc}
          versification="RVR60"
        />
      </I18nextProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: /Iniciar publicación/i }));

    await waitFor(() => {
      expect(screen.getByText(/HTTP 409 Conflict/i)).toBeInTheDocument();
      // No step should remain stuck with an active spinner; the registry step must show error state
      expect(document.querySelectorAll('.pipeline-step-row .animate-spin')).toHaveLength(0);
    });
    const stepRows = document.querySelectorAll('.pipeline-step-row');
    expect(stepRows[4]?.querySelector('.text-\\[var\\(--status-danger\\)\\]')).not.toBeNull();

    compileSpy.mockRestore();
    uploadBinSpy.mockRestore();
    linkSpy.mockRestore();
    snapSpy.mockRestore();
    uploadTxtSpy.mockRestore();
    useWorkspaceStore.setState({ activeRegistry: null });
  });
});
