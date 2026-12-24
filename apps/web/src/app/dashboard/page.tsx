'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Sparkles, Clock, Heart, ShieldCheck, ArrowRight, Utensils } from 'lucide-react';
import { apiFetch, formatInr } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import { DishCard } from '@/components/DishCard';
import type { DishItem, OrderView } from '@/lib/types';

export default function DashboardPage() {
  const { user, loading, refreshCart } = useAuth();
  const [slotInfo, setSlotInfo] = useState<{ label: string; greeting: string; suggestions: DishItem[] } | null>(null);
  const [usual, setUsual] = useState<{ favoriteDishes: any[]; recentOrders: OrderView[] } | null>(null);

  useEffect(() => {
    if (!user) return;
    const tz = -new Date().getTimezoneOffset();
    apiFetch<{ slot: { label: string; greeting: string }; suggestions: DishItem[] }>(
      `/api/suggestions/time-based?tzOffsetMinutes=${tz}`
    )
      .then((d) => setSlotInfo({ label: d.slot.label, greeting: d.slot.greeting, suggestions: d.suggestions }))
      .catch(() => {});

    apiFetch<{ favoriteDishes: any[]; recentOrders: OrderView[] }>('/api/preferences/usual')
      .then(setUsual)
      .catch(() => {});
  }, [user]);

  const handleAdd = async (dishId: string) => {
    await apiFetch('/api/cart/items', { method: 'POST', body: JSON.stringify({ dishId, quantity: 1 }) });
    await refreshCart();
  };

  if (loading) {
    return <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-stone-500">Loading dashboard…</div>;
  }
  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-stone-900">Sign in to view your dashboard</h1>
        <p className="mt-2 text-sm text-stone-600">Personalized time-based picks, usual orders, and safety guardrails live here.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/login" className="rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white">Log in</Link>
          <Link href="/signup" className="rounded-xl border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold text-stone-700">Sign up</Link>
        </div>
      </div>
    );
  }

  const quickPrompts = [
    'Order something spicy under ₹300 arriving in 35 minutes',
    'Kuch light Jain lunch suggest karo under ₹350',
    'Show my previous order',
    'Your usual?',
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      {/* Hero Banner */}
      <div className="overflow-hidden rounded-3xl bg-gradient-to-r from-stone-900 via-stone-800 to-orange-950 p-6 text-white shadow-lg sm:p-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-amber-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              Active: {user.profile.diet.toUpperCase()}
              {user.profile.allergens.length > 0 && ` · Blocking ${user.profile.allergens.join(', ')}`}
              {` · Budget ${formatInr(user.profile.defaultBudget)}`}
            </div>
            <h1 className="mt-3 text-2xl font-bold sm:text-3xl">
              Hey {user.name.split(' ')[0]}, ready for {slotInfo?.label ?? 'a great meal'}?
            </h1>
            <p className="mt-1 text-sm text-stone-300">
              {slotInfo?.greeting ?? 'Ask Genie to find safe, fast dishes tailored to your profile.'}
            </p>
          </div>
          <Link
            href="/chat"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-orange-500 px-5 py-3 text-sm font-bold text-white shadow transition hover:bg-orange-400"
          >
            <Sparkles className="h-4 w-4" /> Launch Genie Chat <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {quickPrompts.map((p) => (
            <Link
              key={p}
              href={`/chat?q=${encodeURIComponent(p)}`}
              className="rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs font-medium text-stone-100 transition hover:bg-white/20"
            >
              “{p}”
            </Link>
          ))}
        </div>
      </div>

      {/* Time-Based Picks */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-orange-600" />
            <h2 className="text-lg font-bold text-stone-900">
              {slotInfo?.label ?? 'Time-Based'} Picks in {user.profile.city}
            </h2>
          </div>
          <Link href="/menu" className="text-xs font-semibold text-orange-600 hover:underline">
            Explore full menu →
          </Link>
        </div>
        {slotInfo?.suggestions?.length ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {slotInfo.suggestions.slice(0, 8).map((d) => (
              <DishCard key={d.id} dish={d} onAdd={handleAdd} compact />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-500">
            No matching dishes found right now for your strict safety budget. Try raising your budget in{' '}
            <Link href="/profile" className="text-orange-600 underline">Profile</Link>.
          </div>
        )}
      </section>

      {/* Usuals & Recent Orders */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="mb-3 flex items-center gap-2">
            <Heart className="h-4 w-4 text-rose-500" />
            <h3 className="font-bold text-stone-900">Your Usuals</h3>
          </div>
          {usual?.favoriteDishes?.length ? (
            <div className="space-y-2.5">
              {usual.favoriteDishes.slice(0, 4).map((f: any) => (
                <div key={f.dishId} className="flex items-center justify-between rounded-xl bg-stone-50 px-3.5 py-2.5 text-sm">
                  <div>
                    <div className="font-semibold text-stone-800">{f.dishName}</div>
                    <div className="text-xs text-stone-500">{f.restaurantName} · ordered {f.orderCount}×</div>
                  </div>
                  <button
                    onClick={() => handleAdd(f.dishId)}
                    className="rounded-lg bg-orange-600 px-3 py-1 text-xs font-semibold text-white hover:bg-orange-700"
                  >
                    + Add {formatInr(f.price)}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-stone-500">
              Place your first order to build preference memory. We always revalidate safety before reordering!
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-stone-200 bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Utensils className="h-4 w-4 text-emerald-600" />
              <h3 className="font-bold text-stone-900">Recent Orders</h3>
            </div>
            <Link href="/orders" className="text-xs font-semibold text-orange-600 hover:underline">
              View all
            </Link>
          </div>
          {usual?.recentOrders?.length ? (
            <div className="space-y-2.5">
              {usual.recentOrders.slice(0, 4).map((o) => (
                <Link
                  key={o.id}
                  href={`/orders/${o.id}`}
                  className="flex items-center justify-between rounded-xl bg-stone-50 px-3.5 py-2.5 text-sm transition hover:bg-orange-50"
                >
                  <div>
                    <div className="font-semibold text-stone-800">{o.restaurant.name}</div>
                    <div className="font-mono text-xs text-stone-500">{o.orderNumber}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-stone-900">{formatInr(o.pricing.totalAmount)}</div>
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      {o.status}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-xs text-stone-500">No orders placed yet. Open Genie Chat to order safely!</p>
          )}
        </section>
      </div>
    </div>
  );
}
