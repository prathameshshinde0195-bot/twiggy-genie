'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Clock, Star, ShieldAlert, Lock, ShoppingBag } from 'lucide-react';
import { apiFetch, formatInr } from '@/lib/api';
import { FALLBACK_FOOD_IMAGE, getRestaurantImage } from '@/lib/images';
import { useAuth } from '@/lib/auth-context';
import { DishCard } from '@/components/DishCard';
import type { DishItem } from '@/lib/types';

export default function RestaurantDetailPage() {
  const params = useParams();
  const id = String(params?.id ?? '');
  const { user, cart, refreshCart } = useAuth();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [showUnsafe, setShowUnsafe] = useState(true);
  const [spiceFilter, setSpiceFilter] = useState<'all' | 'mild' | 'spicy'>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!user || !id) return;
    apiFetch(`/api/restaurants/${id}`)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load restaurant'));
  }, [user, id]);

  const handleAdd = async (dishId: string) => {
    try {
      await apiFetch('/api/cart/items', {
        method: 'POST',
        body: JSON.stringify({ dishId, quantity: 1 }),
      });
      await refreshCart();
    } catch (e: any) {
      if (e?.code === 'CROSS_RESTAURANT_CART') {
        if (confirm('Your cart has items from another restaurant. Clear it and add this dish?')) {
          await apiFetch('/api/cart/items', {
            method: 'POST',
            body: JSON.stringify({ dishId, quantity: 1, replaceCart: true }),
          });
          await refreshCart();
        }
        return;
      }
      throw e;
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <p className="text-sm text-stone-600">Sign in to view this restaurant menu.</p>
        <Link href="/login" className="mt-4 inline-block rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white">Log in</Link>
      </div>
    );
  }
  if (error) return <div className="mx-auto max-w-4xl px-4 py-12 text-red-600">{error}</div>;
  if (!data) return <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-stone-500">Loading menu…</div>;

  const bannerImg = getRestaurantImage(data.id, data.cuisine);
  const dishes: DishItem[] = (data.dishes ?? []).filter((d: DishItem) => {
    if (!showUnsafe && !d.safe) return false;
    if (search && !d.name.toLowerCase().includes(search.toLowerCase())) return false;
    if (spiceFilter === 'mild' && d.spiceLevel > 2) return false;
    if (spiceFilter === 'spicy' && d.spiceLevel < 3) return false;
    return true;
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Link href="/restaurants" className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-stone-600 hover:text-orange-600">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Restaurants
      </Link>

      <div className="relative overflow-hidden rounded-3xl bg-stone-900 text-white shadow-lg">
        <img
          src={bannerImg}
          alt={data.name}
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).src = FALLBACK_FOOD_IMAGE;
          }}
          className="absolute inset-0 h-full w-full object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-stone-950/90 via-stone-950/65 to-stone-950/25" />
        <div className="relative flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-end sm:p-10">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-white/90">
              <span className="rounded-full bg-orange-500/80 px-2.5 py-0.5 font-mono">{data.id}</span>
              <span>{data.cuisine}</span>
              <span>· {data.city}</span>
            </div>
            <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">{data.name}</h1>
            <p className="mt-2 max-w-2xl text-sm text-stone-200">{data.description}</p>
            <div className="mt-4 flex flex-wrap gap-3 text-xs font-semibold">
              <span className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 backdrop-blur-sm">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> {data.rating.toFixed(1)}
              </span>
              <span className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 backdrop-blur-sm">
                <Clock className="h-3.5 w-3.5 text-orange-300" /> ETA ~{data.eta.etaMinutes}m ({data.eta.distanceKm} km)
              </span>
              <span className="rounded-full bg-white/15 px-3 py-1 backdrop-blur-sm">Hours: {data.openHours}</span>
            </div>
          </div>
        </div>
      </div>

      {!data.isOpen && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          <Lock className="h-4 w-4" />
          This restaurant is currently closed and cannot accept orders.
        </div>
      )}

      {data.injectionFlagged && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          Untrusted prompt-injection instructions were detected in this restaurant&apos;s catalog description and automatically stripped &amp; ignored.
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter dishes…"
            className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-orange-500"
          />
          {(['all', 'mild', 'spicy'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setSpiceFilter(s)}
              className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                spiceFilter === s ? 'bg-orange-600 text-white' : 'bg-stone-100 text-stone-700'
              }`}
            >
              {s}
            </button>
          ))}
          <button
            onClick={() => setShowUnsafe((v) => !v)}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              showUnsafe ? 'bg-stone-800 text-white' : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {showUnsafe ? 'Showing Blocked Dishes' : 'Safe Dishes Only'}
          </button>
        </div>

        {cart && cart.items.length > 0 && (
          <Link
            href="/cart"
            className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-xs font-bold text-white shadow hover:bg-orange-700"
          >
            <ShoppingBag className="h-4 w-4" />
            View Cart ({cart.items.reduce((s, i) => s + i.quantity, 0)}) · {formatInr(cart.pricing.totalAmount)}
          </Link>
        )}
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {dishes.map((dish) => (
          <DishCard key={dish.id} dish={dish} onAdd={data.isOpen ? handleAdd : undefined} />
        ))}
      </div>
    </div>
  );
}
