'use client';

import { create } from 'zustand';
import { DEV_PREVIEW_STORAGE_KEY, UI_PREFS_STORAGE_KEY } from '@/lib/utils/constants';
import type { LocalUiPreferences } from '@/types';

export type ToastVariant = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
  createdAt: number;
}

const DEFAULT_PREFERENCES: LocalUiPreferences = {
  defaultSearchMode: 'hybrid',
  defaultIngestionTab: 'link',
  compactDensity: false,
  showInlineHints: true,
};

interface UiState {
  sidebarCollapsed: boolean;
  mobileDrawerOpen: boolean;
  toasts: ToastItem[];
  preferences: LocalUiPreferences;
  devPreviewEnabled: boolean;
  hydrated: boolean;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setMobileDrawerOpen: (open: boolean) => void;
  addToast: (toast: Omit<ToastItem, 'id' | 'createdAt'>) => string;
  dismissToast: (id: string) => void;
  updatePreferences: (patch: Partial<LocalUiPreferences>) => void;
  setDevPreviewEnabled: (enabled: boolean) => void;
  hydrate: () => void;
}

const MAX_VISIBLE_TOASTS = 3;

function persistPreferences(prefs: LocalUiPreferences, sidebarCollapsed: boolean) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      UI_PREFS_STORAGE_KEY,
      JSON.stringify({ preferences: prefs, sidebarCollapsed }),
    );
  } catch {
    // Ignore storage issues
  }
}

export const useUiStore = create<UiState>((set, get) => ({
  sidebarCollapsed: false,
  mobileDrawerOpen: false,
  toasts: [],
  preferences: DEFAULT_PREFERENCES,
  devPreviewEnabled: process.env.NEXT_PUBLIC_ENABLE_DEV_PREVIEW === 'true',
  hydrated: false,

  toggleSidebar: () => {
    const next = !get().sidebarCollapsed;
    persistPreferences(get().preferences, next);
    set({ sidebarCollapsed: next });
  },

  setSidebarCollapsed: (collapsed) => {
    persistPreferences(get().preferences, collapsed);
    set({ sidebarCollapsed: collapsed });
  },

  setMobileDrawerOpen: (open) => set({ mobileDrawerOpen: open }),

  addToast: (toast) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const nextItem: ToastItem = { ...toast, id, createdAt: Date.now() };
    set((state) => ({
      toasts: [...state.toasts, nextItem].slice(-MAX_VISIBLE_TOASTS),
    }));

    // Errors persist until dismissed by user; other toasts auto-dismiss after 5s
    if (toast.variant !== 'error' && typeof window !== 'undefined') {
      window.setTimeout(() => {
        get().dismissToast(id);
      }, 5000);
    }

    return id;
  },

  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),

  updatePreferences: (patch) => {
    const updated = { ...get().preferences, ...patch };
    persistPreferences(updated, get().sidebarCollapsed);
    set({ preferences: updated });
  },

  setDevPreviewEnabled: (enabled) => {
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(DEV_PREVIEW_STORAGE_KEY, enabled ? 'true' : 'false');
        document.cookie = enabled
          ? 'archivora_dev_preview=1; Path=/; SameSite=Lax; Max-Age=86400'
          : 'archivora_dev_preview=; Path=/; SameSite=Lax; Max-Age=0';
      } catch {
        // Ignore storage error
      }
    }
    set({ devPreviewEnabled: enabled });
  },

  hydrate: () => {
    if (get().hydrated || typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(UI_PREFS_STORAGE_KEY);
      const parsed = raw
        ? (JSON.parse(raw) as {
            preferences?: Partial<LocalUiPreferences>;
            sidebarCollapsed?: boolean;
          })
        : null;

      const devRaw = window.localStorage.getItem(DEV_PREVIEW_STORAGE_KEY);
      const envDefault = process.env.NEXT_PUBLIC_ENABLE_DEV_PREVIEW === 'true';
      const devPreviewEnabled = devRaw !== null ? devRaw === 'true' : envDefault;

      if (devPreviewEnabled) {
        document.cookie = 'archivora_dev_preview=1; Path=/; SameSite=Lax; Max-Age=86400';
      }

      set({
        preferences: { ...DEFAULT_PREFERENCES, ...(parsed?.preferences ?? {}) },
        sidebarCollapsed: Boolean(parsed?.sidebarCollapsed),
        devPreviewEnabled,
        hydrated: true,
      });
    } catch {
      set({ hydrated: true });
    }
  },
}));
