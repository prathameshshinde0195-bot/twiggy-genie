'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, getStoredToken, setStoredToken } from './api';
import type { AuthUser, CartView } from './types';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  cart: CartView | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    diet: string;
    allergens: string[];
    city: string;
    defaultBudget: number;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshCart: () => Promise<void>;
  setCart: React.Dispatch<React.SetStateAction<CartView | null>>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [cart, setCart] = useState<CartView | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshCart = useCallback(async (overrideToken?: string | null) => {
    const t = overrideToken !== undefined ? overrideToken : getStoredToken();
    if (!t) {
      setCart(null);
      return;
    }
    try {
      const data = await apiFetch<CartView>('/api/cart', { token: t });
      setCart(data);
    } catch {
      // ignore if token invalid
    }
  }, []);

  const refreshUser = useCallback(async (overrideToken?: string | null) => {
    const t = overrideToken !== undefined ? overrideToken : getStoredToken();
    if (!t) {
      setUser(null);
      setToken(null);
      setCart(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch<{ user: AuthUser }>('/api/auth/me', { token: t });
      setUser(data.user);
      setToken(t);
      await refreshCart(t);
    } catch {
      setStoredToken(null);
      setUser(null);
      setToken(null);
      setCart(null);
    } finally {
      setLoading(false);
    }
  }, [refreshCart]);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      token: null,
      body: JSON.stringify({ email, password }),
    });
    setStoredToken(data.token);
    setToken(data.token);
    setUser(data.user);
    await refreshCart(data.token);
  }, [refreshCart]);

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      diet: string;
      allergens: string[];
      city: string;
      defaultBudget: number;
    }) => {
      const data = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        token: null,
        body: JSON.stringify(payload),
      });
      setStoredToken(data.token);
      setToken(data.token);
      setUser(data.user);
      await refreshCart(data.token);
    },
    [refreshCart]
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setStoredToken(null);
    setToken(null);
    setUser(null);
    setCart(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, token, cart, loading, login, register, logout, refreshUser, refreshCart, setCart }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
