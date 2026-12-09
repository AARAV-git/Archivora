'use client';

import { create } from 'zustand';
import { AUTH_COOKIE_FLAG, AUTH_STORAGE_KEY } from '@/lib/utils/constants';
import type { AuthTokens, User } from '@/types';

interface StoredAuthSession {
  user: User;
  tokens: AuthTokens;
}

interface AuthState {
  user: User | null;
  tokens: AuthTokens | null;
  isAuthenticated: boolean;
  hydrated: boolean;
  setSession: (user: User, tokens: AuthTokens) => void;
  setTokens: (tokens: AuthTokens) => void;
  setUser: (user: User) => void;
  clearSession: () => void;
  hydrate: () => void;
}

function setSessionCookie(active: boolean) {
  if (typeof document === 'undefined') return;
  if (active) {
    document.cookie = `${AUTH_COOKIE_FLAG}=1; Path=/; SameSite=Lax; Max-Age=2592000`;
  } else {
    document.cookie = `${AUTH_COOKIE_FLAG}=; Path=/; SameSite=Lax; Max-Age=0`;
  }
}

function readStoredSession(): StoredAuthSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredAuthSession;
    if (!parsed?.tokens?.access_token || !parsed?.user?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredSession(session: StoredAuthSession | null) {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      window.localStorage.removeItem(AUTH_STORAGE_KEY);
    } else {
      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota errors in restricted browser contexts
  }
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  tokens: null,
  isAuthenticated: false,
  hydrated: false,

  setSession: (user, tokens) => {
    writeStoredSession({ user, tokens });
    setSessionCookie(true);
    set({
      user,
      tokens,
      isAuthenticated: true,
      hydrated: true,
    });
  },

  setTokens: (tokens) => {
    const currentUser = get().user;
    if (currentUser) {
      writeStoredSession({ user: currentUser, tokens });
      setSessionCookie(true);
    }
    set({ tokens });
  },

  setUser: (user) => {
    const currentTokens = get().tokens;
    if (currentTokens) {
      writeStoredSession({ user, tokens: currentTokens });
    }
    set({ user });
  },

  clearSession: () => {
    writeStoredSession(null);
    setSessionCookie(false);
    set({
      user: null,
      tokens: null,
      isAuthenticated: false,
      hydrated: true,
    });
  },

  hydrate: () => {
    if (get().hydrated) return;
    const stored = readStoredSession();
    if (stored) {
      setSessionCookie(true);
      set({
        user: stored.user,
        tokens: stored.tokens,
        isAuthenticated: true,
        hydrated: true,
      });
    } else {
      setSessionCookie(false);
      set({
        user: null,
        tokens: null,
        isAuthenticated: false,
        hydrated: true,
      });
    }
  },
}));
