import { create } from 'zustand';

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastItem {
  id: string;
  tone: ToastTone;
  title: string;
  description?: string;
  action?: ToastAction;
  isClosing?: boolean;
}

interface ToastState {
  toasts: ToastItem[];
  push: (toast: Omit<ToastItem, 'id' | 'isClosing'>) => string;
  dismiss: (id: string) => void;
}

const EXIT_ANIMATION_MS = 220;
const AUTO_DISMISS_MS = 5000;

export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],

  push: (toast) => {
    const id = crypto.randomUUID();
    set((state) => ({
      toasts: [...state.toasts.slice(-3), { ...toast, id, isClosing: false }],
    }));

    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        get().dismiss(id);
      }, AUTO_DISMISS_MS);
    }

    return id;
  },

  dismiss: (id) => {
    const target = get().toasts.find((item) => item.id === id);
    if (!target || target.isClosing) return;

    set((state) => ({
      toasts: state.toasts.map((item) =>
        item.id === id ? { ...item, isClosing: true } : item,
      ),
    }));

    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        set((state) => ({
          toasts: state.toasts.filter((item) => item.id !== id),
        }));
      }, EXIT_ANIMATION_MS);
    } else {
      set((state) => ({
        toasts: state.toasts.filter((item) => item.id !== id),
      }));
    }
  },
}));
