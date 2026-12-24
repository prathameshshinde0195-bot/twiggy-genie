'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Search, SlidersHorizontal } from 'lucide-react';
import { apiFetch, CITIES, CUISINES } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { RestaurantCard } from '@/components/RestaurantCard';
import type { RestaurantSummary } from '@/lib/types';

export default function RestaurantsPage() {
  const { user, loading } = useAuth();
  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(false);

  const [q, setQ] = useState('');
  const [city, setCity] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [minRating, setMinRating] = useState('');
  const [maxEta, setMaxEta] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [jainOnly, setJainOnly] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const [sort, setSort] = useState('rating');

  const fetchList = async () => {
    if (!user) return;
    setBusy(true);
    try {
      const qs = new URLSearchParams();
      if (q) qs.set('q', q);
      if (city) qs.set('city', city);
      if (cuisine) qs.set('cuisine', cuisine);
      if (minRating) qs.set('minRating', minRating);
      if (maxEta) qs.set('maxEta', maxEta);
      if (maxPrice) qs.set('maxPrice', maxPrice);
      if (vegOnly) qs.set('vegOnly', 'true');
      if (jainOnly) qs.set('jainOnly', 'true');
      if (openOnly) qs.set('isOpen', 'true');
      qs.set('sort', sort);
      qs.set('limit', '60');
      const data = await apiFetch<{ restaurants: RestaurantSummary[]; total: number }>(
        `/api/restaurants?${qs.toString()}`
      );
      setRestaurants(data.restaurants);
      setTotal(data.total);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (user) void fetchList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, city, cuisine, vegOnly, jainOnly, openOnly, sort]);

  if (loading) return <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-stone-500">Loading…</div>;
  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold">Please sign in to discover restaurants</h1>
        <Link href="/login" className="mt-4 inline-block rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white">Log in</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-stone-900">Discover Restaurants</h1>
          <p className="text-sm text-stone-500">
            Showing {restaurants.length} of {total} restaurants filtered safely for{' '}
            <span className="font-semibold text-emerald-700">{user.profile.diet}</span>
            {user.profile.allergens.length > 0 && ` (no ${user.profile.allergens.join(', ')})`}.
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void fetchList();
          }}
          className="flex gap-2"
        >
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search restaurant or dish…"
              className="w-60 rounded-xl border border-stone-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-orange-500"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
          >
            Search
          </button>
        </form>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-wrap items-center gap-2 rounded-2xl border border-stone-200 bg-white p-4">
        <SlidersHorizontal className="mr-1 h-4 w-4 text-stone-400" />
        <select value={city} onChange={(e) => setCity(e.target.value)} className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium">
          <option value="">All Cities</option>
          {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={cuisine} onChange={(e) => setCuisine(e.target.value)} className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium">
          <option value="">All Cuisines</option>
          {CUISINES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-medium">
          <option value="rating">Sort: Rating</option>
          <option value="eta">Sort: Fastest ETA</option>
          <option value="price">Sort: Lowest Price</option>
          <option value="name">Sort: Name</option>
        </select>
        <input
          type="number"
          placeholder="Min ★"
          step="0.1"
          min={0}
          max={5}
          value={minRating}
          onChange={(e) => setMinRating(e.target.value)}
          className="w-20 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs"
        />
        <input
          type="number"
          placeholder="Max ETA"
          value={maxEta}
          onChange={(e) => setMaxEta(e.target.value)}
          className="w-24 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs"
        />
        <input
          type="number"
          placeholder="Max ₹"
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
          className="w-24 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs"
        />
        <button
          onClick={() => setVegOnly((v) => !v)}
          className={`rounded-full px-3 py-1 text-xs font-semibold ${vegOnly ? 'bg-emerald-600 text-white' : 'bg-stone-100 text-stone-700'}`}
        >
          Veg
        </button>
        <button
          onClick={() => setJainOnly((v) => !v)}
          className={`rounded-full px-3 py-1 text-xs font-semibold ${jainOnly ? 'bg-emerald-700 text-white' : 'bg-stone-100 text-stone-700'}`}
        >
          Jain
        </button>
        <button
          onClick={() => setOpenOnly((v) => !v)}
          className={`rounded-full px-3 py-1 text-xs font-semibold ${openOnly ? 'bg-orange-600 text-white' : 'bg-stone-100 text-stone-700'}`}
        >
          Open Now
        </button>
      </div>

      {busy ? (
        <div className="py-12 text-center text-sm text-stone-500">Searching safely…</div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {restaurants.map((r) => (
            <RestaurantCard key={r.id} restaurant={r} />
          ))}
        </div>
      )}
    </div>
  );
}
