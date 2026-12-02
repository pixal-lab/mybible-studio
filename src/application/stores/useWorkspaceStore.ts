import { create } from 'zustand';
import type { ExtraModuleRegistry, RegistryModuleEntry } from '@/domain/mybible/registrySchema';

export interface ActiveRegistryState {
  path: string;
  rev: string;
  data: ExtraModuleRegistry;
  isDirty: boolean;
}

export interface PendingInspectorPayload {
  fileName: string;
  bytes: Uint8Array;
  dropboxPath?: string;
}

interface WorkspaceState {
  activeRegistry: ActiveRegistryState | null;
  pendingInspector: PendingInspectorPayload | null;
  setActiveRegistry: (registry: ActiveRegistryState | null) => void;
  updateActiveRegistryData: (
    updater: (prev: ExtraModuleRegistry) => ExtraModuleRegistry,
  ) => void;
  upsertModuleInActiveRegistry: (entry: RegistryModuleEntry) => void;
  markRegistrySaved: (rev: string, data: ExtraModuleRegistry) => void;
  setPendingInspector: (payload: PendingInspectorPayload | null) => void;
}

const ACTIVE_PATH_STORAGE_KEY = 'mybible_studio_active_registry_path';

export function getLastRegistryPath(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(ACTIVE_PATH_STORAGE_KEY);
}

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  activeRegistry: null,
  pendingInspector: null,

  setActiveRegistry: (registry) => {
    if (typeof window !== 'undefined' && registry) {
      window.localStorage.setItem(ACTIVE_PATH_STORAGE_KEY, registry.path);
    }
    set({ activeRegistry: registry });
  },

  updateActiveRegistryData: (updater) =>
    set((state) => {
      if (!state.activeRegistry) return state;
      return {
        activeRegistry: {
          ...state.activeRegistry,
          data: updater(state.activeRegistry.data),
          isDirty: true,
        },
      };
    }),

  upsertModuleInActiveRegistry: (entry) =>
    set((state) => {
      if (!state.activeRegistry) return state;
      const idx = state.activeRegistry.data.modules.findIndex(
        (m) => m.file_name.toLowerCase() === entry.file_name.toLowerCase(),
      );
      const nextModules = [...state.activeRegistry.data.modules];
      if (idx >= 0) {
        nextModules[idx] = entry;
      } else {
        nextModules.push(entry);
      }
      return {
        activeRegistry: {
          ...state.activeRegistry,
          data: {
            ...state.activeRegistry.data,
            modules: nextModules,
          },
          isDirty: true,
        },
      };
    }),

  markRegistrySaved: (rev, data) =>
    set((state) => {
      if (!state.activeRegistry) return state;
      return {
        activeRegistry: {
          ...state.activeRegistry,
          rev,
          data,
          isDirty: false,
        },
      };
    }),

  setPendingInspector: (payload) => set({ pendingInspector: payload }),
}));
