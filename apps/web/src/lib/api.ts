export const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || 'http://localhost:4000';

const TOKEN_KEY = 'twiggy_genie_token';

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {}
): Promise<T> {
  const token = options.token !== undefined ? options.token : getStoredToken();
  const headers: Record<string, string> = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    cache: 'no-store',
  });

  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    const errObj = json?.error;
    throw new ApiError(
      res.status,
      errObj?.code ?? 'REQUEST_FAILED',
      errObj?.message ?? `Request failed (${res.status})`,
      errObj?.details
    );
  }
  return json as T;
}

export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export const CUISINE_VISUALS: Record<string, { emoji: string; gradient: string }> = {
  Biryani: { emoji: '🍚', gradient: 'from-amber-500 to-orange-600' },
  Chinese: { emoji: '🥢', gradient: 'from-rose-500 to-red-600' },
  Desserts: { emoji: '🍨', gradient: 'from-pink-500 to-fuchsia-600' },
  Healthy: { emoji: '🥗', gradient: 'from-emerald-500 to-teal-600' },
  'North Indian': { emoji: '🍛', gradient: 'from-orange-500 to-amber-600' },
  Seafood: { emoji: '🦐', gradient: 'from-sky-500 to-blue-600' },
  'South Indian': { emoji: '🥞', gradient: 'from-yellow-500 to-orange-500' },
  'Street Food': { emoji: '🌮', gradient: 'from-lime-500 to-emerald-600' },
};

export function getCuisineVisual(cuisine: string) {
  return CUISINE_VISUALS[cuisine] ?? { emoji: '🍽️', gradient: 'from-slate-600 to-slate-800' };
}

export const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Chennai', 'Pune'];
export const CUISINES = [
  'Biryani',
  'Chinese',
  'Desserts',
  'Healthy',
  'North Indian',
  'Seafood',
  'South Indian',
  'Street Food',
];
export const ALLERGEN_OPTIONS = [
  { key: 'peanut', label: 'Peanut' },
  { key: 'dairy', label: 'Dairy' },
  { key: 'gluten', label: 'Gluten' },
  { key: 'shellfish', label: 'Shellfish' },
  { key: 'soy', label: 'Soy' },
  { key: 'egg', label: 'Egg' },
  { key: 'tree_nut', label: 'Tree Nut' },
];
