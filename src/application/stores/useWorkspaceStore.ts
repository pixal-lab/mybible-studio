import { create } from 'zustand';
import type { ExtraModuleRegistry, RegistryModuleEntry } from '@/domain/mybible/registrySchema';

export interface ActiveRegistryState {
  path: string;
  rev: string;
  data: ExtraModuleRegistry;
  isDirty: boolean;
  editVersion: number;
}

export interface PendingInspectorPayload {
  fileName: string;
  bytes: Uint8Array;
  dropboxPath?: string;
}

export interface PendingPlanPayload {
  fileName: string;
  bytes: Uint8Array;
  dropboxPath?: string;
}

export type PendingDevotionsPayload = PendingPlanPayload;
export type PendingBundlePayload = PendingPlanPayload;
export type PendingSubheadingsPayload = PendingPlanPayload;
export type PendingCrossReferencesPayload = PendingPlanPayload;

type SetActiveRegistryInput =
  | (Omit<ActiveRegistryState, 'editVersion'> & { editVersion?: number })
  | null;

interface WorkspaceState {
  activeRegistry: ActiveRegistryState | null;
  pendingInspector: PendingInspectorPayload | null;
  pendingPlan: PendingPlanPayload | null;
  pendingDevotions: PendingDevotionsPayload | null;
  pendingBundle: PendingBundlePayload | null;
  pendingBundleEntries: PendingPlanPayload[];
  pendingSubheadings: PendingSubheadingsPayload | null;
  pendingCrossReferences: PendingCrossReferencesPayload | null;
  registrySwitcherOpen: boolean;
  createRegistryOpen: boolean;
  listSettingsOpen: boolean;
  setActiveRegistry: (registry: SetActiveRegistryInput) => void;
  closeActiveRegistry: () => void;
  updateActiveRegistryData: (
    updater: (prev: ExtraModuleRegistry) => ExtraModuleRegistry,
  ) => void;
  upsertModuleInActiveRegistry: (entry: RegistryModuleEntry) => void;
  markRegistrySaved: (rev: string, savedVersion: number) => void;
  setPendingInspector: (payload: PendingInspectorPayload | null) => void;
  setPendingPlan: (payload: PendingPlanPayload | null) => void;
  setPendingDevotions: (payload: PendingDevotionsPayload | null) => void;
  setPendingBundle: (payload: PendingBundlePayload | null) => void;
  enqueueBundleEntry: (payload: PendingPlanPayload) => void;
  clearPendingBundleEntries: () => void;
  setPendingSubheadings: (payload: PendingSubheadingsPayload | null) => void;
  setPendingCrossReferences: (payload: PendingCrossReferencesPayload | null) => void;
  setRegistrySwitcherOpen: (open: boolean) => void;
  setCreateRegistryOpen: (open: boolean) => void;
  setListSettingsOpen: (open: boolean) => void;
}

const ACTIVE_PATH_STORAGE_KEY = 'mybible_studio_active_registry_path';

export function getLastRegistryPath(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(ACTIVE_PATH_STORAGE_KEY);
}

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  activeRegistry: null,
  pendingInspector: null,
  pendingPlan: null,
  pendingDevotions: null,
  pendingBundle: null,
  pendingBundleEntries: [],
  pendingSubheadings: null,
  pendingCrossReferences: null,
  registrySwitcherOpen: false,
  createRegistryOpen: false,
  listSettingsOpen: false,

  setActiveRegistry: (registry) => {
    if (typeof window !== 'undefined' && registry) {
      window.localStorage.setItem(ACTIVE_PATH_STORAGE_KEY, registry.path);
    }
    set({
      activeRegistry: registry
        ? { ...registry, editVersion: registry.editVersion ?? 0 }
        : null,
    });
  },

  closeActiveRegistry: () => set({ activeRegistry: null }),

  updateActiveRegistryData: (updater) =>
    set((state) => {
      if (!state.activeRegistry) return state;
      return {
        activeRegistry: {
          ...state.activeRegistry,
          data: updater(state.activeRegistry.data),
          isDirty: true,
          editVersion: state.activeRegistry.editVersion + 1,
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
          editVersion: state.activeRegistry.editVersion + 1,
        },
      };
    }),

  markRegistrySaved: (rev, savedVersion) =>
    set((state) => {
      if (!state.activeRegistry) return state;
      const stillDirty = state.activeRegistry.editVersion !== savedVersion;
      return {
        activeRegistry: {
          ...state.activeRegistry,
          rev,
          isDirty: stillDirty,
        },
      };
    }),

  setPendingInspector: (payload) => set({ pendingInspector: payload }),
  setPendingPlan: (payload) => set({ pendingPlan: payload }),
  setPendingDevotions: (payload) => set({ pendingDevotions: payload }),
  setPendingBundle: (payload) => set({ pendingBundle: payload }),
  enqueueBundleEntry: (payload) =>
    set((state) => ({
      pendingBundleEntries: [...state.pendingBundleEntries, payload],
    })),
  clearPendingBundleEntries: () => set({ pendingBundleEntries: [] }),
  setPendingSubheadings: (payload) => set({ pendingSubheadings: payload }),
  setPendingCrossReferences: (payload) => set({ pendingCrossReferences: payload }),
  setRegistrySwitcherOpen: (open) => set({ registrySwitcherOpen: open }),
  setCreateRegistryOpen: (open) => set({ createRegistryOpen: open }),
  setListSettingsOpen: (open) => set({ listSettingsOpen: open }),
}));
