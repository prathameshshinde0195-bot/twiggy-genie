'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { apiFetch, CITIES, CUISINES } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { DishCard } from '@/components/DishCard';
import type { DishItem } from '@/lib/types';

export default function MenuExplorerPage() {
  const { user, refreshCart } = useAuth();
  const [dishes, setDishes] = useState<DishItem[]>([]);
  const [q, setQ] = useState('');
  const [city, setCity] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [jainOnly, setJainOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState('');
  const [minSpice, setMinSpice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!user) return;
    setBusy(true);
    try {
      const qs = new URLSearchParams();
      if (q) qs.set('q', q);
      if (city) qs.set('city', city);
      if (cuisine) qs.set('cuisine', cuisine);
      if (jainOnly) qs.set('jainOnly', 'true');
      if (maxPrice) qs.set('maxPrice', maxPrice);
      if (minSpice) qs.set('minSpice', minSpice);
      qs.set('applyProfile', 'true');
      qs.set('limit', '48');
      const data = await apiFetch<{ dishes: DishItem[] }>(`/api/dishes/search?${qs.toString()}`);
      setDishes(data.dishes);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (user) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, city, cuisine, jainOnly]);

  const handleAdd = async (dishId: string) => {
    await apiFetch('/api/cart/items', { method: 'POST', body: JSON.stringify({ dishId, quantity: 1 }) });
    await refreshCart();
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <p className="text-sm text-stone-600">Sign in to browse the safety-filtered menu explorer.</p>
        <Link href="/login" className="mt-4 inline-block rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white">Log in</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-stone-900">Safety-Filtered Menu Explorer</h1>
      <p className="text-sm text-stone-500">
        Every dish shown below passes your <span className="font-semibold text-emerald-700">{user.profile.diet}</span> &amp; allergen guardrails.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void load();
        }}
        className="mt-5 flex flex-wrap items-center gap-2 rounded-2xl border border-stone-200 bg-white p-4"
      >
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search paneer, dosa, biryani…" className="w-56 rounded-lg border border-stone-200 py-2 pl-9 pr-3 text-xs" />
        </div>
        <select value={city} onChange={(e) => setCity(e.target.value)} className="rounded-lg border border-stone-200 px-3 py-2 text-xs">
          <option value="">All Cities</option>
          {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={cuisine} onChange={(e) => setCuisine(e.target.value)} className="rounded-lg border border-stone-200 px-3 py-2 text-xs">
          <option value="">All Cuisines</option>
          {CUISINES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <input type="number" placeholder="Max ₹" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} className="w-24 rounded-lg border border-stone-200 px-2.5 py-2 text-xs" />
        <input type="number" placeholder="Min Spice" min={0} max={5} value={minSpice} onChange={(e) => setMinSpice(e.target.value)} className="w-24 rounded-lg border border-stone-200 px-2.5 py-2 text-xs" />
        <button type="button" onClick={() => setJainOnly((v) => !v)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${jainOnly ? 'bg-emerald-600 text-white' : 'bg-stone-100 text-stone-700'}`}>
          Jain Only
        </button>
        <button type="submit" className="rounded-lg bg-orange-600 px-4 py-2 text-xs font-bold text-white hover:bg-orange-700">
          Apply
        </button>
      </form>

      {busy ? (
        <div className="py-12 text-center text-sm text-stone-500">Filtering 3,000 dishes…</div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {dishes.map((d) => <DishCard key={d.id} dish={d} onAdd={handleAdd} />)}
        </div>
      )}
    </div>
  );
}
