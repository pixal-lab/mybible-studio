import { describe, expect, it } from 'vitest';
import { useWorkspaceStore } from '@/application/stores/useWorkspaceStore';

describe('useWorkspaceStore auto-save version tracking', () => {
  it('clears isDirty when savedVersion matches current editVersion', () => {
    useWorkspaceStore.getState().setActiveRegistry({
      path: '/test/demo.registry.json',
      rev: 'rev-1',
      data: {
        url: 'https://dl.dropbox.com/s/1/demo.registry.json',
        file_name: 'demo.registry.json',
        description: 'Demo',
        modules: [],
      },
      isDirty: false,
    });

    useWorkspaceStore.getState().updateActiveRegistryData((prev) => ({
      ...prev,
      description: 'Demo updated',
    }));

    const afterEdit = useWorkspaceStore.getState().activeRegistry!;
    expect(afterEdit.isDirty).toBe(true);
    expect(afterEdit.editVersion).toBe(1);

    useWorkspaceStore.getState().markRegistrySaved('rev-2', 1);
    const afterSave = useWorkspaceStore.getState().activeRegistry!;
    expect(afterSave.rev).toBe('rev-2');
    expect(afterSave.isDirty).toBe(false);
  });

  it('keeps isDirty true if a newer edit occurred while upload was in flight', () => {
    useWorkspaceStore.getState().setActiveRegistry({
      path: '/test/demo.registry.json',
      rev: 'rev-1',
      data: {
        url: 'https://dl.dropbox.com/s/1/demo.registry.json',
        file_name: 'demo.registry.json',
        description: 'Demo',
        modules: [],
      },
      isDirty: false,
    });

    useWorkspaceStore.getState().updateActiveRegistryData((prev) => ({
      ...prev,
      description: 'Edit 1',
    }));
    const versionInFlight = useWorkspaceStore.getState().activeRegistry!.editVersion;

    // Concurrent edit while rev-1 -> rev-2 upload is still running
    useWorkspaceStore.getState().updateActiveRegistryData((prev) => ({
      ...prev,
      description: 'Edit 2',
    }));

    useWorkspaceStore.getState().markRegistrySaved('rev-2', versionInFlight);
    const afterSave = useWorkspaceStore.getState().activeRegistry!;
    expect(afterSave.rev).toBe('rev-2');
    expect(afterSave.isDirty).toBe(true);
    expect(afterSave.editVersion).toBe(2);
  });
});
