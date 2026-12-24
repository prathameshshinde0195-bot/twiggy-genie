'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Minus, Plus, Trash2, ShoppingBag, ArrowRight, ShieldAlert } from 'lucide-react';
import { apiFetch, formatInr } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export default function CartPage() {
  const { user, cart, setCart } = useAuth();
  const [busy, setBusy] = useState(false);

  const updateQty = async (itemId: string, quantity: number) => {
    setBusy(true);
    try {
      const updated =
        quantity <= 0
          ? await apiFetch<any>(`/api/cart/items/${itemId}`, { method: 'DELETE' })
          : await apiFetch<any>(`/api/cart/items/${itemId}`, {
              method: 'PATCH',
              body: JSON.stringify({ quantity }),
            });
      setCart(updated);
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    setBusy(true);
    try {
      const updated = await apiFetch<any>('/api/cart', { method: 'DELETE' });
      setCart(updated);
    } finally {
      setBusy(false);
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <p className="text-sm text-stone-600">Sign in to view your cart.</p>
        <Link href="/login" className="mt-4 inline-block rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white">Log in</Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-stone-900">
          <ShoppingBag className="h-6 w-6 text-orange-600" /> Your Cart
        </h1>
        {cart && cart.items.length > 0 && (
          <button onClick={clear} disabled={busy} className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline">
            <Trash2 className="h-3.5 w-3.5" /> Clear Cart
          </button>
        )}
      </div>

      {!cart || cart.items.length === 0 ? (
        <div className="mt-8 rounded-3xl border border-dashed border-stone-300 bg-white p-12 text-center">
          <p className="text-sm text-stone-600">Your cart is empty.</p>
          <div className="mt-4 flex justify-center gap-3">
            <Link href="/chat" className="rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white">Ask Genie AI</Link>
            <Link href="/restaurants" className="rounded-xl border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold">Browse Restaurants</Link>
          </div>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 md:grid-cols-12">
          <div className="space-y-3 md:col-span-7">
            {cart.restaurant && (
              <div className="rounded-2xl border border-stone-200 bg-white p-4">
                <div className="font-bold text-stone-900">{cart.restaurant.name}</div>
                <div className="text-xs text-stone-500">
                  {cart.restaurant.cuisine} · {cart.restaurant.city} · ETA {cart.eta?.etaMinutes}m
                </div>
              </div>
            )}
            {cart.items.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-4">
                <div>
                  <div className="font-semibold text-stone-900">{item.name}</div>
                  <div className="text-xs text-stone-500">{formatInr(item.unitPrice)} each · {item.vegType}</div>
                </div>
                <div className="flex items-center gap-2">
                  <button disabled={busy} onClick={() => updateQty(item.id, item.quantity - 1)} className="rounded-lg border border-stone-200 p-1.5 hover:bg-stone-100">
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-6 text-center text-sm font-bold">{item.quantity}</span>
                  <button disabled={busy} onClick={() => updateQty(item.id, item.quantity + 1)} className="rounded-lg border border-stone-200 p-1.5 hover:bg-stone-100">
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="w-20 text-right font-bold text-stone-900">{formatInr(item.lineTotal)}</div>
              </div>
            ))}
          </div>

          <div className="md:col-span-5">
            <div className="rounded-2xl border border-stone-200 bg-white p-5">
              <h2 className="font-bold text-stone-900">Bill Summary (DB-Authoritative)</h2>
              <div className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between text-stone-600"><span>Subtotal</span><span>{formatInr(cart.pricing.subtotal)}</span></div>
                <div className="flex justify-between text-stone-600"><span>Delivery Fee</span><span>{cart.pricing.deliveryFee === 0 ? 'FREE' : formatInr(cart.pricing.deliveryFee)}</span></div>
                <div className="flex justify-between text-stone-600"><span>Taxes (5% GST)</span><span>{formatInr(cart.pricing.taxes)}</span></div>
                <div className="flex justify-between border-t border-stone-200 pt-2 text-base font-extrabold text-stone-900">
                  <span>Total Payable</span><span>{formatInr(cart.pricing.totalAmount)}</span>
                </div>
              </div>

              {cart.safetyStatus.requiresDoubleConfirm && (
                <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs font-medium text-amber-900">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  Total exceeds ₹2,000. Checkout will require an extra explicit confirmation.
                </div>
              )}

              <Link
                href="/checkout"
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 py-3 text-sm font-bold text-white transition hover:bg-orange-700"
              >
                Proceed to Order Confirmation <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
