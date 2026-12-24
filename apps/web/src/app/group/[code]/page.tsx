'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Users, Copy, ShieldCheck, Trash2, Check, AlertCircle } from 'lucide-react';
import { apiFetch, formatInr } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { DishItem, GroupOrderView } from '@/lib/types';

export default function GroupDetailPage() {
  const params = useParams();
  const router = useRouter();
  const code = String(params?.code ?? '').toUpperCase();
  const { user } = useAuth();
  const [group, setGroup] = useState<GroupOrderView | null>(null);
  const [dishes, setDishes] = useState<DishItem[]>([]);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [highValueChecked, setHighValueChecked] = useState(false);

  const load = useCallback(async () => {
    if (!user || !code) return;
    try {
      const g = await apiFetch<GroupOrderView>(`/api/group-orders/${code}`);
      setGroup(g);
      const dishRes = await apiFetch<{ dishes: DishItem[] }>(
        `/api/dishes/search?city=${encodeURIComponent(g.city)}&applyProfile=true&limit=12`
      );
      setDishes(dishRes.dishes);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Group not found');
    }
  }, [user, code]);

  useEffect(() => {
    void load();
  }, [load]);

  const joinGroup = async () => {
    setError(null);
    const g = await apiFetch<GroupOrderView>(`/api/group-orders/${code}/join`, { method: 'POST' });
    setGroup(g);
  };

  const addItem = async (dishId: string) => {
    setError(null);
    try {
      const g = await apiFetch<GroupOrderView>(`/api/group-orders/${code}/items`, {
        method: 'POST',
        body: JSON.stringify({ dishId, quantity: 1 }),
      });
      setGroup(g);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Blocked by group safety guardrail');
    }
  };

  const removeItem = async (itemId: string) => {
    const g = await apiFetch<GroupOrderView>(`/api/group-orders/${code}/items/${itemId}`, { method: 'DELETE' });
    setGroup(g);
  };

  const placeOrder = async () => {
    setError(null);
    try {
      const res = await apiFetch<{ order: { id: string } }>(`/api/group-orders/${code}/place`, {
        method: 'POST',
        body: JSON.stringify({ confirmed: true, highValueConfirmed: highValueChecked }),
      });
      router.push(`/orders/${res.order.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to place group order');
    }
  };

  const copyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <Link href="/login" className="rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white">Log in to join group</Link>
      </div>
    );
  }
  if (!group) return <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-stone-500">{error ?? 'Loading group order…'}</div>;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-stone-900 p-6 text-white">
        <div>
          <div className="flex items-center gap-2 text-xs text-amber-300">
            <Users className="h-4 w-4" /> Group Code: <span className="font-mono font-bold">{group.code}</span> · {group.status}
          </div>
          <h1 className="mt-1 text-2xl font-bold">{group.name}</h1>
          <div className="mt-2 flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-white/10 px-2.5 py-0.5">{group.city}</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" /> Combined Allergen Shield:{' '}
              {group.combinedAllergens.length ? group.combinedAllergens.join(', ') : 'None'}
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={copyLink} className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2 text-xs font-bold hover:bg-white/25">
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Link Copied' : 'Share Link'}
          </button>
          {!group.isMember && group.status === 'OPEN' && (
            <button onClick={joinGroup} className="rounded-xl bg-orange-500 px-4 py-2 text-xs font-bold hover:bg-orange-400">
              Join Group
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-2xl border border-stone-200 bg-white p-5">
            <h2 className="font-bold text-stone-900">Participants ({group.members.length})</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {group.members.map((m) => (
                <span key={m.id} className="rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700">
                  {m.name} ({m.diet}{m.allergens.length ? `, no ${m.allergens.join('/')}` : ''})
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-5">
            <h2 className="font-bold text-stone-900">Add Safe Dishes</h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {dishes.slice(0, 8).map((d) => (
                <div key={d.id} className="flex items-center justify-between rounded-xl border border-stone-200 p-2.5 text-xs">
                  <div className="min-w-0 pr-2">
                    <div className="truncate font-semibold">{d.name}</div>
                    <div className="text-stone-500">{d.restaurantName} · {formatInr(d.price)}</div>
                  </div>
                  <button
                    disabled={group.status !== 'OPEN'}
                    onClick={() => addItem(d.id)}
                    className="shrink-0 rounded-lg bg-orange-600 px-2.5 py-1 font-bold text-white hover:bg-orange-700 disabled:opacity-40"
                  >
                    + Add
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-stone-200 bg-white p-5">
            <h2 className="font-bold text-stone-900">Shared Cart</h2>
            {group.items.length === 0 ? (
              <p className="mt-3 text-xs text-stone-500">No items added yet.</p>
            ) : (
              <div className="mt-3 space-y-2">
                {group.items.map((i) => (
                  <div key={i.id} className="flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2 text-xs">
                    <div>
                      <div className="font-semibold">{i.quantity}× {i.dishName}</div>
                      <div className="text-stone-500">Added by {i.addedBy}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold">{formatInr(i.lineTotal)}</span>
                      {group.status === 'OPEN' && (
                        <button onClick={() => removeItem(i.id)} className="text-stone-400 hover:text-red-600">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 space-y-1 border-t border-stone-200 pt-3 text-sm">
              <div className="flex justify-between"><span>Subtotal</span><span>{formatInr(group.pricing.subtotal)}</span></div>
              <div className="flex justify-between"><span>Delivery + Taxes</span><span>{formatInr(group.pricing.deliveryFee + group.pricing.taxes)}</span></div>
              <div className="flex justify-between font-extrabold text-stone-900"><span>Total</span><span>{formatInr(group.pricing.totalAmount)}</span></div>
            </div>

            {group.isOwner && group.status === 'OPEN' && group.items.length > 0 && (
              <div className="mt-4 space-y-2">
                {group.requiresDoubleConfirm && (
                  <label className="flex items-start gap-2 rounded-xl bg-red-50 p-2.5 text-[11px] font-semibold text-red-800">
                    <input type="checkbox" checked={highValueChecked} onChange={(e) => setHighValueChecked(e.target.checked)} className="mt-0.5" />
                    Confirm group order exceeding ₹2,000.
                  </label>
                )}
                <button onClick={placeOrder} className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700">
                  Owner Confirm &amp; Place Group Order
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
